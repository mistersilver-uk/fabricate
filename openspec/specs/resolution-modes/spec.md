# Resolution Modes

## Purpose

Define semantics and validation rules for crafting-system resolution modes.
A crafting system has exactly one mode, and every recipe/step in that system must conform to it.

## Mode Invariant

- `CraftingSystem.resolutionMode` is system-wide.
- Recipes cannot mix resolution modes inside one crafting system.
- Mode changes are **migration-first** and governed by
  `destructive-changes-and-migrations/spec.md`:
  recipes are migrated to fit the new mode wherever possible and a recipe is
  deleted only when a per-recipe *structural* constraint of the target mode cannot
  be satisfied by clearing the result selection, collapsing a multi-set recipe or step, seeding a failure line, or dropping its reserved failure result group.
  System-level gaps (a target mode that needs a check the system has not
  configured, an alchemy signature collision, ...) never delete a recipe; they are
  surfaced as system-validation issues that gate visibility, not deletion.
- **Migratability matrix (normative).**
  The columns are the *target* mode and the rows the *source* mode.
  RI = `routedByIngredients`, RC = `routedByCheck`.
  Migrating *into* alchemy no longer seeds a per-recipe provider (retired):
  it clears any stale `resultSelection` and collapses a multi-INGREDIENT-SET recipe
  to its first set (best-effort, single `console.warn`); the system-level
  `alchemy.checkMode` is seeded separately (defaults to `none`, or via the
  `hasCheckProvider`/`hasTieredShape` reduction on the startup migration).
  "clear" sets `resultSelection` to `null`;
  "carry" keeps the recipe verbatim;
  "reconcile" means the recipe survives but its stale routing is surfaced as a
  re-authoring validation issue, never silently mis-routed;
  "1×1" means the recipe has no explicit steps, exactly one ingredient set and one success result group; a reserved `role: 'failure'` group is not counted;
  "collapse each step" keeps only the first ingredient set of each step, or of a single-step recipe;
  "seed failure line" gives each reserved `role: 'failure'` group with no `producedWhen` the line `{ end: 'failure', rules: [] }`.

  | From \ To             | `simple`                     | `routedByIngredients`        | `routedByCheck`  | `progressive`                | `alchemy`                                              | `iterative`                                       |
  |-----------------------|------------------------------|------------------------------|------------------|------------------------------|--------------------------------------------------------|---------------------------------------------------|
  | `simple`              | —                            | clear                        | clear; reconcile | clear                        | clear; collapse multi-set                              | clear; collapse each step; seed failure line      |
  | `routedByIngredients` | clear if 1×1 else **delete** | —                            | carry; reconcile | clear if 1×1 else **delete** | clear; collapse multi-set; single-step else **delete** | clear; collapse each step; seed failure line      |
  | `routedByCheck`       | clear if 1×1 else **delete** | carry; reconcile             | —                | clear if 1×1 else **delete** | clear; collapse multi-set; single-step else **delete** | clear; collapse each step; seed failure line      |
  | `progressive`         | clear                        | clear                        | clear; reconcile | —                            | clear; collapse multi-set                              | clear; collapse each step; seed failure line      |
  | `alchemy`             | clear if 1×1 else **delete** | carry                        | carry; reconcile | clear if 1×1 else **delete** | —                                                      | clear; collapse each step; seed failure line      |
  | `iterative`           | clear if 1×1 else **delete** | carry; reconcile             | carry; reconcile | clear if 1×1 else **delete** | clear; collapse multi-set; single-step else **delete** | —                                                 |

  Migrating into `iterative` deletes no recipe: it clears each scope's `resultSelection`, collapses each step, keeps `checkOutcomeIds`, `outcomeRouting` and `IngredientSet.resultGroupId` unread, and seeds the failure line.
  Migrating out of `iterative` follows the `routedByCheck` row.
  `CraftingSystem.iterative` is kept unread on the system, and `Recipe.iterative`, `Step.iterative` and `producedWhen` on every surviving recipe, step and result group, so switching back restores them.
  Two exceptions: `progressive` has dropped the reserved failure group, and a failure group that had no `producedWhen` gains the seeded line.
  A change into or out of `iterative` is refused while the system has an active crafting run (`destructive-changes-and-migrations` § Change Crafting System Resolution Mode).

  The only structural delete causes are: narrowing into `simple`/`progressive`
  (which require 1×1) from a recipe with explicit steps, or with more than one
  ingredient set or success result group, and moving a multi-STEP recipe into
  `alchemy` (which has no multi-step support).
Moving a multi-INGREDIENT-SET recipe into `alchemy` is a best-effort
  collapse to the first set, NOT a delete.
  `RI↔RC` never deletes (`carry`); it reconciles stale routing.
  Migrating into `progressive` drops every reserved `role: 'failure'` group, because that mode has none; every other target keeps it, and only `simple` and alchemy's simple check mode select it by role.
  Re-running a `carry` migration with no reconcile pending is a no-op (idempotent).
- Mode *cardinality* checks (e.g. "must have exactly/at least N ingredient set/result group", progressive "requires ordered results") are *completeness* and are waived under structural-only validation (`ResolutionModeService.validateRecipe(recipe, { requireComplete: false })`, used when persisting an authoring incomplete shell); mode *reference-integrity* checks always apply, per mode: `routedByIngredients` checks the invalid `resultGroupId` integrity, and `routedByCheck` checks the reserved/duplicate `ResultGroup.name`. (The routed modes carry no `resultSelection.provider`, so there is no provider value to validate.) (Legacy `mapped`/`tiered` are not live modes; they are accepted only as one-time migration inputs per `destructive-changes-and-migrations/spec.md §Resolution-Model Migration`, which hard-migrates `mapped → routedByIngredients` and `tiered → routedByCheck`.)

## Mode Matrix

| Mode                  | Ingredient Sets | Result Groups               | Check Requirement  | Routing Basis                       |
|-----------------------|-----------------|-----------------------------|--------------------|-------------------------------------|
| `simple`              | exactly 1       | 1 success (+ optional reserved failure group) | optional | single result group                 |
| `routedByIngredients` | one or more     | one or more                 | optional           | `IngredientSet.resultGroupId`       |
| `routedByCheck`       | one or more     | one or more                 | required           | system routed-check outcome         |
| `progressive`         | exactly 1       | exactly 1 (ordered results) | required           | numeric value spending              |
| `alchemy`             | exactly 1       | per `checkMode` (see below) | none / required-when-simple / required-when-tiered | system `alchemy.checkMode`          |
| `iterative`           | exactly 1 per step | zero or more on a step before the last, one or more on the last, each selected by `producedWhen` | required when an allowed action has `check: 'roll'` | `ResultGroup.producedWhen` at the step's end |

## Result-Side Choice Groups

A result carrying `alternatives` is a choice group (`data-models/spec.md` § Result, requirements 8 to 15), and every non-progressive mode awards it in whichever result set the mode routed to, the reserved failure-role set included.
A group's N resolves once, when the group is awarded, through the same roll seam a rolled amount does, floored at zero and capped at 64.
Every roll through that seam records its formula with its `@` references resolved for the crafting character at roll time and its dice as written, or as written where the resolved text does not read as a valid formula; an amount recorded before this reads as it was recorded.
A rolled group rolls its `selectionFormula` once for each alternative it draws, against the crafting character, never reusing the check the craft already made, and reads each roll off its alternatives' ranges as an ordered ladder.
Without repeats each later roll reads only the alternatives not yet awarded; with repeats N is exact.
A group whose chooser is the player awards nothing when the stage resolves: it persists a pending award choice that the player settles once, and the unversioned award paths refuse a recipe carrying one before anything is consumed.
`progressive` carries no choice group, because it awards every ordered entry its roll affords (`data-models/spec.md` § Result, requirement 14).
An All-of Alternative is one alternative under every chooser and award strategy, and awarding it awards every one of its rows; it is offered only in `simple`, `routedByIngredients` and `routedByCheck` recipes.

### Scenario: A failure-role set awards its group

- **WHEN** a failed simple craft routes to a failure-role set holding a rolled choice group
- **THEN** the group awards on the same terms as one in a success set

### Scenario: A rolled group reads its ladder with a clamp and never a gap

- **WHEN** a rolled group awards up to 2 and its count rolls 2
- **THEN** its count is rolled once and its selection twice, each against the crafting character
- **AND** a selection that falls between two ranges awards the alternative whose range starts highest at or below it, and one below every range awards the lowest

### Scenario: Repeats decide whether a draw exhausts the group

- **WHEN** a rolled group without repeats awards up to 5 from three alternatives
- **THEN** it awards each alternative once and rolls its selection three times
- **AND** with repeats it rolls five times and may award an alternative more than once

### Scenario: A group whose chooser is the player awards at the player's pick

- **WHEN** a versioned stage awards a group whose chooser is the player and whose N is at least one
- **THEN** the stage completes holding a pending award choice and awards nothing from the group until it is settled
- **AND** an unversioned craft carrying such a group is refused before it consumes anything

### Scenario: An All-of Alternative counts as one alternative

- **WHEN** a group offers an All-of Alternative of two rows beside one other alternative under any one of, up to N or a rolled chooser
- **THEN** the All-of Alternative is one pick, one rung of the ladder and one draw
- **AND** the most a player may pick under up to 2 is two alternatives, whatever the All-of Alternative holds

### Scenario: Awarding an All-of Alternative awards every row

- **WHEN** a draw or a pick lands on an All-of Alternative
- **THEN** every row is awarded once, each through its own kind and with its own rolled amount
- **AND** with repeats a second draw landing on it awards every row again

### Scenario: A pending All-of Alternative is claimable only when every row is

- **WHEN** a pending choice offers an All-of Alternative one of whose rows cannot be claimed now
- **THEN** the All-of Alternative cannot be picked, for the reason that row gives
- **AND** it does not hold the next stage on its own

## Check Source

- Every mode's check has a single supported source: a GM-authored roll formula (`craftingCheck.simple` / `routed` / `progressive.rollFormula`) that the engine rolls and evaluates natively.
This built-in dice-expression check is the low-complexity path for GMs who do not need dnd5e/pf2e-specific stat integration — no macro and no game-system adapter is required or supported.
- A **Standalone Check Roll** published to a companion (`companion-api/spec.md`) consults **none** of this section: no modifier catalogue, no `defaultModifierPolicy`, no `bySubject` pick, no `maxModifierPicks`, no tool bonus, no authored trigger, no tier stepping and no `failureResultPolicy`.
It has no subject and no crafting system to draw them from, so it is the check-roll mechanics **without** the system-derived terms.
A companion that wants a system's modifiers applied routes a real craft or salvage instead.
- The published member applies the **post-shim** usability test below **before** dispatching to a runner, so a formula the retirement shim empties is refused as `noFormula` rather than reaching `runFormulaPassFail`'s non-blocking `engine: false` branch and passing with the DC ignored.
The same branch remains reachable from a **direct** runner caller and is a known gap; the published member refuses in front of it rather than repairing it.
- A check is **usable** IFF its mode's `rollFormula` is authored.
The historical macro-as-check-source and the `checkSource: "builtIn"` game-system adapter (`builtIn: { ability, skill, dc, advantage }`) were removed in 1.8.0 and are not part of the model; see `data-models` requirement 30 and its *Crafting Check Macro Contract* section.
- Each of the three activity checks carries a **failure-result policy**, `failureResultPolicy` (`'never' | 'perRecord' | 'always'`), answering whether a FAILED check may produce a result at all.
It SELECTS an authored failure output and never fabricates one, so `always` on a record authoring none produces nothing; `perRecord` and `always` therefore share ONE runtime predicate and differ as GM-facing declarations of intent.
A newly-created system defaults to `perRecord`; an absent or unrecognized value normalizes to `perRecord` on read; and the `1.25.0` seed migration writes `never` onto every check block already on disk, so no upgraded world changes behaviour.
Its reach is bounded by what each mode's model can express: real on crafting `simple` and alchemy `simple` and on salvage `simple` (the reserved `role: 'failure'` group, selected BY ROLE and never by index); real on crafting `routedByCheck` and salvage `routed`, where — and only where — the policy permits, failure-marked outcome tiers become assignable in the recipe result-authoring UI, route with a `disposition: 'failure'`, and are PRODUCED by the crafting failure branch (see `recipes-and-steps` §Check and Resolution item 3, including the disposition allowlist that stops a single-group routed recipe awarding its SUCCESS output on a failed check); inert on `routedByIngredients` and `progressive`, which have no tier to mark; and on gathering routed tasks use the same policy through the failure path of the result group that lists the failing tier.
**The policy therefore gates AUTHORING as well as resolution** — the tier picker, the readiness validator and the routing all read the same policy-conditional set, so the editor can never offer a tier the validator calls unroutable or the engine refuses to resolve.
- The legacy `craftingCheck.mode` discriminator has the single valid value `passFail` and drives nothing; the active check sub-object is selected by `resolutionMode` (see `data-models` requirement 29).
- A world carries **ONE named modifier library, at WORLD level**, in the `characterLibraries` setting, of `{id, label, expression, isRollExpression, icon?, min?, max?}` (the gathering character-modifier library is a single world-level list rather than a per-system one, so a WORLD authors modifiers in exactly one place and three crafting systems no longer mean three copies of the same expression).
  A crafting system carries no `modifiers` key and no participation flag over the library; what it still owns is the SELECTION, below.
- **A roll-shaped expression is legal EVERYWHERE, a check included**.
  `isRollExpression` is derived and is a DISPLAY classification only: under active sum/over a check appends a rolling entry to its formula AS DICE, so the authored variance survives to the roll, appears in `roll.dice`, animates and shows on the chat card.
  A check modifier is not modelled on a tool bonus (a scalar), and no blocking `modifierRollExpression` issue id exists, because there is nothing left to report about an entry that rolls.
Each of the three activity checks — `craftingCheck`, `salvageCraftingCheck` and `gatheringCraftingCheck` — still carries its OWN selection over that one library, on the crafting system: a **COMBINATION RULE** (`defaultModifierPolicy`), a default eligible id set (`defaultModifierIds`), an optional pick cap (`maxModifierPicks`) and an optional `highest` count (`highestModifierCount`).
The catalogue is defined once; each activity decides which entries apply and how they combine.
A check roll formula ALWAYS carries the resulting **check-modifier contribution**; the GM authors no placeholder and cannot forget one, so a catalogue that reaches a rolled check always contributes.
The rule states BOTH how the eligible entries combine AND **who selects them**, and it has four values: `addAll` (take the activity's own default set; nobody selects), `highest` (the `highestModifierCount` highest-ranked entries of that same set; nobody selects), **`bySubject`** (the record being resolved selects, at authoring time), and `playerPicks` (the PLAYER selects, at roll time).
Under `highest` the resolver applies the `highestModifierCount` best-ranked eligible entries, reading an absent or invalid count as 1, and applies every eligible entry when the count is at least the eligible count.
The count is stored apart from `maxModifierPicks`, `playerPicks` and `bySubject` never read it, and crafting, salvage and gathering resolve it alike.
**The two RANKING rules — `highest`, and `playerPicks` on every non-interactive path — classify and order entries deterministically**, so no hidden roll is spent to find a winner.
Finite magnitude averages rank first by value, including when every value is negative; transformed quantities fill remaining capacity in eligible-set order.
An expression carrying `cs`, `cf`, `even`, `odd`, `df`, `sf` or `ms` on a die or on a pool, with a comparator, a bare target or neither, transforms the dice total and therefore has no magnitude average or numeric sentinel.
Classification never blocks an entry: an entry is blocked only by a bounds fault, an empty expression, an expression that does not reduce to a finite number, or a fragment that cannot roll, and blocked entries rank after transformed entries, so their placeholder average of zero cannot outrank a valid negative magnitude.
A selected rolling entry retains its dice expression after ranking; active sum/over appends it AS DICE, while other evaluations pre-roll it when activated, so ranking never flattens what it selects.
The average RANKS and never PAYS: it decides which entries apply and nothing about what they contribute.
It is exact for arithmetic, plain dice and keep/drop dice (order statistics — `2d20kh1` averages 13.825, where its plain sum of 21 would win `highest` against anything), and an explicit approximation for a `min`/`max` around a die (Jensen's inequality), for a pool's non-identically-distributed members, and for magnitude-preserving die modifiers such as `x`, `r` and `min`.
Selected output always returns in eligible-set order, including a mixed capped selection that uses transformed entries only after every finite magnitude.
`bySubject` replaces the legacy `byRecipe` because the rule's MEANING is activity-independent while its LABEL is not — it renders "By recipe", "By component" or "By gathering task" from the activity.
`byRecipe` is accepted as a **legacy read alias and is never re-emitted**, exactly as `breakToolsOnFail` reads `consumeCatalystsOnFail`; the `1.22.0` migration rewrites it at the system level.
The **SYSTEM owns both axes outright**: a subject never overrides the rule, and never substitutes its own eligible set except where the rule itself says so.
`bySubject` is therefore a first-class rule, not a delegation of authority — a subject chooses WHICH modifiers apply, never HOW they combine.
- Under `bySubject` the pick lives on the SUBJECT, and there are three of them: **`Recipe.craftingModifier.modifierIds`** (crafting), **`Component.salvage.checkModifierIds`** (salvage) and **`GatheringTask.checkModifierIds`** (gathering).
Each is consulted **only** under `bySubject`.
Under `addAll`, `highest` and `playerPicks` a stored pick is ignored outright and the activity's `defaultModifierIds` is the source.
Under `bySubject` that same `defaultModifierIds` **BOUNDS** the pick rather than merely defaulting it: it is the set the check MARKS selectable — the Checks studio's per-row pill reads "Selectable" / "Not selectable" over exactly this list — so a subject may pick only from it, and `resolveEligibleModifierIds` drops a stored pick the check does not mark before the cap counts it, exactly as it drops an id the catalogue does not know.
The bound is applied ON READ and PRUNES nothing: the subject's stored ids survive un-marking untouched, no authoring surface narrows them, and re-marking the entry restores its contribution with no re-authoring — the same posture the cap's read-time truncation takes, for the same reason.
An EMPTY mark therefore means no eligible modifier at all under `bySubject`, which is the reading an empty default set already has under every other rule; a NON-ARRAY mark is the unknown-basis sentinel and bounds nothing, so only a mark the check actually authored can suppress a pick.
A stored pick is therefore one of three things: eligible (in the Modifiers library and marked), un-marked (in the library but not marked, restored by re-marking), or missing (naming no library entry, restored by nothing).
Every check persisted before this rule carries an empty mark rather than an absent one — `_normalizeCheckModifierSelection` emits the key unconditionally — so the `1.33.0` migration seeds each such `bySubject` mark from the union of what its own subjects already pick and pins that activity's inheriting subjects to an authored pick of nothing, and NO ROLL CHANGES at upgrade (`destructive-changes-and-migrations/spec.md` § Subject Modifier Mark Seed).
This is a **behaviour change** from the earlier resolver, which preferred a recipe's stored set under every rule; a system on a non-selecting rule now rolls its own default set for every recipe, whatever any recipe stored.
An older recipe may still carry a `craftingModifier.policy` key: it is never consulted (`resolveModifierPolicy` reads only `craftingCheck.defaultModifierPolicy`), it stays on disk until the recipe is re-saved through `Recipe._normalizeCraftingModifier`, which drops it, and the invariant lives at the resolver rather than at the authoring control so no hand-built context can smuggle a rule override back in.
An **authored empty** pick (`[]`) is a real pick under `bySubject` — zero eligible modifiers, so the contribution is nothing and no term is appended for that record — distinct from an absent value, which inherits the activity's default set; the two are told apart by `Array.isArray` at the point the pick is authored, not by the filtered array's length, so a malformed entry (e.g. a stray non-string id) does not silently flip an authored empty set back to inherit.
This rule is identical on all three subjects and is enforced by one shared attach (`src/utils/checkModifierPicks.js`), because `GatheringTask` alone is rebuilt THREE times — the two mirrored LIBRARY normalizers plus the engine-facing `_libraryTaskToRuntimeTask` — and a hand-written copy in any of them would drift (`data-models` requirement 34 names each and its distinct failure mode).
- An entry's **`min`** / **`max`** clamp that entry's CONTRIBUTION, and a bound means the same thing under every rule.
For a flat entry it clamps the resolved number before combination.
**For a ROLLING entry it clamps the ROLLED RESULT, expressed IN THE FORMULA as `min(max((1d8), -1), 6)`** — one roll, the dice stay visible on the card, and "never more than +6" means what it says: a roll of 7 contributes 6 and a roll of 3 contributes 3.
A half-bounded entry emits exactly one function (`max((…), min)` or `min((…), max)`) rather than a clamp with an invented other side.
That this holds is VERIFIED against the shipped 14.365 dice stack rather than assumed: `CONFIG.Dice.functions` is `{}` so `min`/`max` fall through to `Math.min`/`Math.max`, `FunctionTerm` EVALUATES a dice argument rather than stringifying it, and `FunctionTerm#dice` bubbles the inner die up into `Roll#dice` — recorded in `tests/helpers/recordedModifierRollShapes.js`.
`Roll.validate` alone is not a sufficient oracle here, for the reason the placeholder rule below states.
Both are **absence-preserving in the same way `maxModifierPicks` is**: only a FINITE number is attached, so `null`, `undefined`, `''` and junk all normalize to key-absent, and absence means unbounded on that side.
A bound of `0` is a real bound, which is why the guard cannot be truthiness: `Number(null)`, `Number('')` and `Number([])` are all `0`, so an unguarded read would mint a bound of `0` every time the editor cleared one.
**An authored `min > max` is a BLOCKING readiness issue (`modifierBoundsInverted`, `critical`) and that entry contributes 0 until it is repaired**, matching the refuse posture `INVALID_CHARACTER_MODIFIER_BOUNDS` already takes for gathering drop modifiers; the pair is PRESERVED verbatim rather than silently reordered, because swapping it would roll a number nobody authored.
**A bound that is finite but NOT expressible as a dice-grammar `Constant` — `1e21`, `1e-7` — is the second blocking fault (`modifierBoundsUnsafe`, `critical`), and that entry likewise contributes 0.**
It is a SEPARATE issue id rather than a second cause folded into the first, because the two repairs are different and `1e21` is not an inversion.
Containing it to the offending entry is the point: the clamp would otherwise carry that value into the COMBINED flat sum — or, on a rolling entry, into a `min(…)`/`max(…)` the grammar cannot parse — and the appended flat term is refused whole for exponent notation — so one entry's bound deleted every other eligible modifier's contribution from the roll — including the contribution of well-formed entries selected by a DIFFERENT activity, since all three select over the one shared catalogue.
The expressibility test is the same `isDecimalSafeTermValue` the term emit asks, not a second derivation, so the clamp and the emit cannot disagree about which numbers a formula can carry.
A STRING bound is TRIMMED before the finite test, for the same reason `''` is guarded explicitly: `Number('   ')` is `0` and `0` is a real bound, so an untrimmed whitespace-only field would mint a floor of zero the GM never authored.
These bounds are a NEW **entry-level** clamp, deliberately system-global rather than per-reference, because a check modifier has no per-subject reference record to hang bounds on; `GatheringCharacterModifierReference`'s reference-level bounds are a sibling concept, not a source.
- **`maxModifierPicks`** bounds how many modifiers a **selecting** rule may pick, on each activity check independently.
It is a positive integer, or ABSENT — and absence means **unlimited**, reported as `Infinity` by `resolveMaxModifierPicks` (`checkModifierResolver.js`), the single point that decides what every unbounded form (absent, `null`, `0`, non-integer) means.
Absence is meaningful rather than a defaulting accident: a check never asked the question must not silently acquire a bound that truncates subject picks already on disk.
It applies to `bySubject` and `playerPicks` only (`policyDefersSelection` is the membership test both authoring surfaces ask rather than re-deriving it) and is meaningless under `addAll`/`highest`, but is stored regardless of the current rule so flipping between the two selecting rules does not destroy it.
**Both selecting rules SUM what was picked**, so a cap of `1` reproduces the historical single-pick behaviour exactly.
Under `bySubject` the cap TRUNCATES the resolved eligible list, keeping the first N in authored order — enforced at `resolveEligibleModifierIds`, not only at the picker, so a GM who lowers the cap below what a subject already picked does not leave that record rolling more modifiers than the system now permits, and its stored picks are not destroyed either.
Under `playerPicks` the eligible list is the full set of OPTIONS OFFERED and is deliberately not truncated; the cap bounds the player's selection from it.
- Each eligible entry's `expression` is a roll-data fragment (e.g. `@abilities.med.mod`) resolved against the crafter's roll data (a missing/failed expression contributes nothing, never NaN).
**The reduction is strict, and that is a behaviour change for existing worlds**: the retired evaluator returned its partial parse with no end-of-input assertion, so `3 nonsense` contributed **3** and `1d4` contributed **1**; the walk now refuses anything it cannot read whole, so both contribute nothing and readiness reports them.
Safer in both cases, and not silent: `modifierExpressionInvalid` names the entry.
Resolution is **deterministic** for `addAll`, `highest` and `bySubject` (by the time the engine rolls, a `bySubject` selection is already made and stored, so the contribution is simply that already-narrowed, already-capped, already-clamped list), and for `playerPicks` whenever the deferred control below is not offered.
- **Under active sum/over, the resolved contribution is APPENDED, not substituted**, by the same placement operation that applies tool bonuses, **before** the string reaches Foundry's `Roll` and feeding **both** evaluation (`checkRoll.js` `evaluateCheckRoll`) and display (`resolveCheckFormulaDisplay`) so the shown formula equals what evaluates.
The FLAT entries collapse into ONE `+ N[Modifiers]` term and each ROLLING entry gets its OWN `+ (…)[Modifiers]` term, in eligible order, with the flat term leading — so a catalogue carrying no dice emits the byte-identical formula it always did.
One term per rolling entry rather than one combined term, because a rolling contribution is a distribution rather than a number: folding two of them together would hide which entry each die came from on the card and in `roll.dice`, and it would let one refused fragment take another entry's contribution with it.
A rolling fragment is ALWAYS parenthesised before its flavour is attached, which is a correctness requirement and not tidiness: an authored expression may carry its own flavour, and `1d4[fire][Modifiers]` is a SYNTAX ERROR on 14.365 where `(1d4[fire])[Modifiers]` parses and rolls.
Each assembled fragment is proven ROLLABLE, by rolling it MAXIMIZED (`new Roll(fragment).evaluateSync({maximize: true})`, then requiring a finite total), and a refusal blocks THAT ENTRY ALONE — appending an unrollable fragment would throw inside `new Roll(...)` as a rolled, therefore CONSUMING, failure where before it merely contributed a number.
**`Roll.validate` is NOT that test and must never be substituted for it.**
It is `evaluateSync({strict: false})`, and `_evaluateASTSync` SKIPS every non-deterministic node — so on a fragment that rolls, which is every fragment reaching this guard, the dice-bearing subtree is never evaluated and no evaluate-time error class is exercised at all.
Measured against the shipped 14.365 stack over 355 emitted formulas, 25 validated `true` and then threw: `MAX(1d4, 2)` (`FunctionTerm#function` resolves `Math[fn]` CASE-SENSITIVELY), `1000d6` (`You may not evaluate a DiceTerm with more than 999 requested results`) and `1d4 + .5` (`Constant` requires a leading digit, so `.5` parses as an unresolved `StringTerm`).
`maximize: true` renders every term deterministic so nothing is skipped, and the finite test is load-bearing rather than decorative: `Roll#total` is `Number(this._total) || 0`, which passes `-Infinity` through, so this predicate also closes the `max(, 2)` empty-head trap BY CONSTRUCTION.
The check fails OPEN with no dice engine (headless, tests), where nothing evaluates the formula anyway.
The FLAT term is **sign-aware** — `Constant` is unsigned in the dice grammar, which is why `appendToolBonusTerms`' `sign` + `Math.abs` split is required and correct (`+ -3[Modifiers]` would not parse; `- 3[Modifiers]` does) — **label-sanitized**, **SKIPPED when the value is `0`**, and **formatted through a decimal-safe formatter that refuses exponent notation and non-finite values**, because `Constant = _ [0-9]+ ("." [0-9]+)?` has no exponent production and `+ 1e-7[Modifiers]` would parse as a `StringTerm` and throw at evaluate.
Ordering: tool bonuses append first, then the modifier term, then the situational bonus, then a bonus-die expression; the keep transform acts afterwards on the constructed `Roll`'s authored first dice group.
- **Under active sum/over, a rolling modifier's dice enter `roll.dice`, and therefore the `diceGroup` trigger DSL's index space.**
Modifier terms are APPENDED, so every die the authored formula declares keeps its existing `groupId` and no working trigger changes meaning.
A trigger whose `groupId` already DANGLED — authored against a formula that has since lost a die — used to match nothing and can now resolve against a modifier's die.
That is accepted rather than guarded: the only available guard is a group count re-parsed from the authored formula, and `parseDiceGroups` does not agree term-for-term with `roll.dice` on every formula, so a slice would sometimes drop an AUTHORED group from trigger matching, which is a worse failure than the one it fixes.
The trigger editor offers only the authored formula's groups, so the state is reachable only by editing a formula after authoring a trigger against it.
- **Advantage is a question about the AUTHORED check, never about what its modifiers appended.**
Whether keep is offered, and which group it rewrites, is decided by `findKeepGroup` on the post-shim authored formula alone.
Tool terms, library terms, the deferred `playerPicks` slot, the situational bonus, a bonus-die expression and `@` substitutions can never supply or become the kept group.
A dice-free authored formula offers no keep, even when a rolling modifier follows it.
The `[Modifiers]` label is a **fixed ASCII literal and deliberately not localized**, because `parsePlainDiceGroups` still backs crit-eligible group parsing and a localized label containing a `\d*d\d+` token would be read as a phantom crit-eligible die group by the same tokenizer.
- **eval == display, even through the keep transform.**
The posted, journaled, companion and handed-off formula is the evaluated `Roll`'s formula after the keep transform and its `resetFormula()`; with no keep transform applied it is the appended string as before.

Both paths build the modifier context through the one shared `buildCheckModifierContext(system, activity, subject)`, so a displayed formula cannot disagree with the rolled one on any axis the context carries.
The `activity` argument is load-bearing: the catalogue is shared but the SELECTION is not, so a two-argument call would resolve one activity's formula against another's rule.

- **The `@craftingmod` placeholder is RETIRED.** The `1.21.0` migration strips it from every stored roll formula and the runtime shim `stripRetiredModifierPlaceholder` (`src/utils/craftingCheckExpression.js`) removes any that survives — hand-edited, imported, or seeded by a fixture — so it can never double-count against the appended term.
The shim's rule is TOTAL, and it is stated as five steps because each one is load-bearing:
(1) a formula carrying no token is returned **untouched, without calling `Roll.validate` at all**, so the majority path takes on no Foundry dependency;
(2) a **NON-ADDITIVE** placement is **neither stripped nor validated**, and the shim answers `''`.
A placement is **ADDITIVE** — and therefore liftable out of the formula and re-appended as a trailing term — IFF all FOUR hold: it sits at **bracket depth 0**; the run of additive operators immediately before it is **at most one**; that run is **empty only when the placeholder is LEADING**, so the nearest non-whitespace character BEFORE it is **absent or a single `+`/`-`**; and the nearest non-whitespace character AFTER it is **absent or `+`/`-`**.
The predecessor clause is not a restatement of the run-length one and omitting it made this predicate FALSE: `1d20 * @craftingmod` has an EMPTY additive run before the placeholder (`*` is not an additive operator), so a three-clause reading calls it ADDITIVE — two lines from where its dangling residue is named as refused.
An empty run after a preceding term means that term binds the placeholder multiplicatively or opens a group.
**Every other placement is REFUSED**, including an additive placement NESTED inside a parenthetical, a function argument, a pool or a dice count.
The reason is ARITHMETIC, not syntax, and stating it as syntax was wrong: the appended `+ N[Modifiers]` term lands at the END of the WHOLE formula, so lifting the placeholder out is sound only where the two positions are interchangeable.
Some refused residues do fail to parse (a dangling `1d20 *`, an empty `()`), but others parse perfectly and are simply WRONG — `(1d20 + @craftingmod) * 2` strips to `(1d20 ) * 2`, halving a modifier that was being scaled, and `(2 + @craftingmod + 4) * 3` goes from 27 to 21 at a scalar of 3 with no notice at all.
The interior cases are why the test is a depth scan rather than an inspection of the two adjacent characters: an interior placement has `+` on both sides and no adjacent bracket to notice.
The decision is POSITIONAL and never delegated to `Roll.validate`: `Roll.validate('max(, 2)')` returns **true** (`FunctionTerm`'s head is `Expression?`, so it parses with zero argument terms, `Math.max()` yields `-Infinity` and `Roll#total`'s `Number(this._total) || 0` lets that through), so a validate-driven rule would roll `-Infinity` against the DC on every craft, forever, silently;
(3) otherwise the token is stripped together with its PRECEDING additive operator, and for a LEADING token the token ALONE — the operator that FOLLOWS it is KEPT, because `Expression` admits a leading `Additive` that carries its sign (`grammar.pegjs:17`, `:89`), so `@craftingmod - 2` must reduce to `- 2` and append to `-2 + 3[Modifiers]` = 1, exactly what `(3) - 2` totalled, where reducing to `2` would append to 5 and silently double the modifier; the word-boundary match leaves a hypothetical `@craftingmodifier` alone, and a residue reducing to empty answers `''`;
(4) the residue is checked STRUCTURALLY — one ending in any binary operator answers `''` — **before any dice engine is consulted**, because the one caller that WRITES TO DISK (the `1.21.0` migration) passes no engine and would otherwise have no residue check at all, and persisting a dangling `1d20 -` makes every later craft throw inside `new Roll(...)` as a rolled, therefore CONSUMING, permanent failure that the shim can no longer notice because no placeholder remains; a LEADING `+`/`-` is deliberately accepted, since `Expression` admits one.
A residue OPENING with `*`, `/` or `%` is refused too, but that half is BELT AND BRACES rather than described behaviour: clause 4 of the additive predicate has already refused every placement that could produce one, so nothing reaches it, and the code labels it as such rather than claiming live protection;
(5) that residue is then validated with `Roll.validate` **called as a METHOD**, never detached — a detached `Roll.validate` returns `false` for every formula — and a rejected residue answers `''`;
(6) with `Roll.validate` unavailable (headless, tests) step 5 **fails OPEN** and the residue is kept, because answering `''` there would report `noFormula` and silently disable an authored check.
Fail-open relaxes VALIDATION only: steps 2 and 4 are positional and structural invariants, identical with or without a dice engine.
- **`planRetiredPlaceholderStrip` is THE decider, and every surface asks it.** It runs the six steps above once and answers `absent` / `stripped` / `refused`; `stripRetiredModifierPlaceholder` is that answer collapsed to a string (`''` for `refused`), the `1.21.0` migration is the one caller that needs the two `''` answers told apart, and the Checks Validation tab splits its issue severity on the same outcome.
The placement classifier `describeRetiredModifierPlaceholder` answers only step 2 and is NOT a substitute for it: `1d20 - @craftingmod -`, `@craftingmod +` and `1d20 * -@craftingmod` are ADDITIVE placements that the decider REFUSES at step 4, so a surface asking the classifier where usability is decided by the decider gives the GM the OPPOSITE instruction on exactly those formulas.
- **All THREE active-check derivations apply the shim BEFORE their emptiness test** — `resolveActiveCraftingCheckFormula`, `resolveActiveSalvageCheckFormula` (which delegates to `resolveSalvageCheck`, the single salvage `(mode, checkUsable)` derivation) and `resolveActiveGatheringCheckFormula` — so readiness and the roll path can never disagree on any activity: a stored `'@craftingmod'` alone reports `noFormula` rather than reporting usable, reaching `evaluateCheckRoll`, stripping to `''` and throwing inside `new Roll('')` as a rolled — and therefore consuming — failure.
All three return the same shape, which is what lets the per-activity inert cause (`noCheck` / `noFormula`) be one derivation rather than three, with gathering `d100` the single documented exception, which reports no cause at all.
`resolveActiveGatheringCheckFormula` takes the mode the gathering task resolves in, the system's Gathering Resolution Mode, as an argument rather than reading it off the crafting system or a task.
- **Salvage and gathering gain a modifier seam they never had.**
Salvage's is live: `salvageCraftingCheck` selects over the system catalogue with the COMPONENT as its `bySubject` subject, tool bonuses append first and the modifier term after them, and all three salvage modes carry it.
Gathering's seam is on the **FORMULA-ROLLED modes only** (`progressive`, `routed`); the `d100` mode rolls no authored formula, so a check-modifier selection kept under it is harmless, reports nothing, and applies again in a formula-rolled mode.
It MUST NOT report `noCheck`: the d100 rolled against each drop's chance IS that mode's check, so a notice denying that the mode rolls one is false, and its remedy ("change to a mode that rolls a check") names the two gathering modes a GM cannot select today.
Gathering's d100 **character modifier** is a DIFFERENT APPLICATION of the same entry — a percentage-point / multiplicative shift on a drop's chance rather than an additive term on a roll — and the two applications never substitute for one another.
It is no longer a separate LIBRARY.
`migrateUnifyModifierLibraries` merges `gatheringConfig.systems[].characterModifiers` into `CraftingSystem.modifiers`, rewrites every reference on drop rows, stamina-cost modifiers and events, and deletes BOTH legacy keys — the gathering one and `CraftingSystem.checkModifiers`, where the check library had lived since `1.22.0` — so one library now serves both applications.
**The partition is stated in both directions, and it partitions APPLICATIONS rather than entries:** the character-modifier application does not participate in `progressive` or `routed`, exactly as the check-modifier application does not participate in `d100`.
One entry may be reached by both, and it is the SELECTION or the REFERENCE that decides which arithmetic applies, never the entry itself.
Gathering composition stamps the system's Gathering Resolution Mode onto each runtime task, so every task of a Routed or Progressive system reaches the formula-check seam.
- **`playerPicks` is the one rule deferred to ROLL time.** CRAFTING and SALVAGE supply a `modifierChoice`, built through one shared derivation (`CraftingEngine._buildInteractiveModifierChoice`), and their dialogs render the modifier fieldset on the same terms.
A versioned GATHERING roll supplies one too: `prepareGatheringModifiers` builds it through `buildCheckModifierChoice` from the run's prepared modifier context, its prompt renders the same fieldset, and the GM re-derives the legal selection from it as below.
It builds none for a blind run, whose prompt shows no modifier chips either, and otherwise checks the last three conditions below but not the first: an attempt that opens no prompt never answers it.
A gathering attempt with no prompt, or whose prompt confirms without a selection, rolls the descriptor's pre-selection, and a blind run rolls the best legal selection, so a gathering `playerPicks` roll appends a resolved contribution unless the player clears every pick.
It is the one rule where the eligible set becomes a selection control inside the interactive roll prompt, and the modifier term is appended only once the player has answered.
`bySubject` also defers the selection, but to the subject author at authoring time, so prompting for it would re-ask a question the record already answered; the engine's gate therefore tests for `playerPicks` specifically rather than for "some rule defers selection".
- The deferred control is offered ONLY when all four of these hold — the call is **interactive** (`interactive === true`), the active mode carries an **authored (post-shim) roll formula**, the system's combination rule is `playerPicks`, and **at least two** modifiers are eligible after catalogue validation.
`CraftingEngine._buildInteractiveModifierChoice` enforces the first three for crafting and salvage, `prepareGatheringModifiers` the second and third for gathering, and `buildCheckModifierChoice` the fourth.
The token condition retired with the token; the formula-usability condition replaces it because a check that rolls nothing has nothing to modify, and the two-modifier condition survives because a control over zero or one option presents no choice at all.
When any one of the four fails, no choice descriptor is built, the roll prompt renders no modifier fieldset, and the contribution resolves through the deterministic path above.
- When the control IS offered, it renders the eligible modifiers as options with a `maxPicks` bound (the resolved cap, clamped to the number of options), and the appended terms carry the flat SUM plus one term per rolling modifier the player selects.
Each option carries BOTH halves of its resolution — the flat `value` (null when it rolls), the clamped roll `formula` (null when it does not), the rankable `average` (null for a transformed quantity), and a `display` chip — because `evaluateCheckRoll` re-derives the legal selection from the descriptor and never trusts what the prompt returns.
**A ROLLING option's chip shows what it will ROLL (`+1d4`, `+min(max((1d8), -1), 6)`), never its average**: the average is a ranking key and `+2.5` beside a `1d4` would be a number the roll can never produce.
The **best legal selection** is pre-selected — finite magnitude averages first by value, then transformed quantities in eligible-set order until `maxPicks` is full — so a player who simply confirms the roll gets exactly what a non-interactive craft would have rolled.
At `maxPicks === 1` that pre-selection is the single highest-ranked modifier, which is the historical behaviour generalized.
- The prompt's cap is a UI affordance, never the invariant: `evaluateCheckRoll` re-derives the legal selection from the descriptor, discarding an id the descriptor never offered, taking the survivors in ELIGIBLE-SET order and truncating them to `maxPicks` (truncating rather than taking the best N, so an over-large selection never pays MORE than a legal one).
Ordering by the descriptor rather than by the returned array makes the outcome independent of the order the prompt happened to report.
A returned answer is read in this precedence: the multi-pick `chosenModifierIds` array, then the historical single `chosenModifierId`, then the descriptor's own pre-selection.
An **empty `chosenModifierIds` array is an answer** ("I picked nothing"), not an absence, so it wins over the pre-selection and contributes 0, appending no term at all; only a `null`/`undefined` single id falls through to the next source.
A descriptor carrying no usable `maxPicks` is reduced as a SINGLE pick rather than as unlimited — the one place absence does not mean unlimited, deliberately, so a descriptor built before the field existed cannot silently widen a roll.
- On any craft where the control is not offered — including every **non-interactive** call (API / macro / headless) — `playerPicks` resolves deterministically to the same **best legal selection**: finite magnitude averages first, then transformed quantities in eligible-set order until `maxModifierPicks` is full.
At a cap of 1 that is exactly `highest` (the historical behaviour), and unbounded it is everything, because picking everything is then legal and optimal.
The contribution is therefore always resolved and API results stay deterministic.
A prompt that confirms without returning a selection (a headless dialog stand-in) falls back to the descriptor's pre-selection, which is that same best legal selection.
- **eval == display holds for the posted roll, with one deliberate pre-roll exception.**
The selection's flat sum and its roll fragments are appended to the working formula **before** the advantage transform, before the situational-bonus append, and before `Roll`, and the displayed formula is recomputed from that same appended string — so the posted roll message and the run journal show exactly what evaluated.
The **pre-roll dialog** is the exception: it renders the deferred slot as a **trailing `+ (modifier)[Modifiers]` term** — the position the resolved term takes — rather than a number, because the value is not knowable until the player picks and Foundry's `cleanHTML` strips the inline handlers a live-updating preview would need.
Showing the pre-selection's number there would misrepresent every non-default pick, so the slot stays neutral; every OTHER `@` placeholder in the dialog formula still resolves to a number, and each option carries its own signed value chip.
- The posted roll's chat flavor is suffixed with the chosen modifiers' labels (`<flavor> · <label>[, <label>…]`) so the chat log records which modifiers were picked.
It is ONE bullet-joined segment however many were picked, so the flavor does not grow a separator per modifier; label-less modifiers contribute nothing, an all-label-less selection leaves the flavor unchanged, and an empty base flavor yields the bare labels with no orphan separator.
- A cancelled prompt aborts with zero mutation and appends nothing.
- A **pre-resolved roll decision** is a **transport** for the player's confirm / bonus / roll-mode / advantage answer and changes nothing about how any mode resolves.
Each item in a batch still evaluates its **own** formula, its own DC or tiers or stages, and its own triggers, in its own crafting system, so a bulk decision never shares a rolled **total** across items.
That is also why a batch spanning crafting systems needs no single check: nothing is shared but the answer to the prompt.
The modifier choice a batch may carry is decided per ACTIVITY, in three readings: CRAFTING and SALVAGE each build one, through the one shared `CraftingEngine._buildInteractiveModifierChoice`, so a salvage batch under `playerPicks` carries a modifier choice exactly as a crafting batch does; GATHERING has no batch, and builds its choice per roll in its own prepared prompt.
A "`playerPicks` is crafting-only, so a salvage batch never carries a modifier choice" reading does not hold: it is contradicted by `CraftingEngine._salvageRollOptions`, which delegates to `salvageRollOptions` and builds one.
- **For salvage**, a check is usable IFF its mode's roll formula is authored **and non-blank**.
A whitespace-only formula is not a check: handing it to `Roll` throws inside the runner and surfaces as a rolled — and therefore consuming — failure, which is the opposite of the "no formula, no check" answer every reader intends.
Trimming brings salvage **into line with** the alchemy check-mode guards and the player salvage projection, which already test the formula trimmed; it is not a new global constraint.
One resolved mode governs salvage check dispatch, breakage-block selection and award-group resolution alike, replacing the independent derivations those readers each carried.
A salvage mode outside the supported set (`simple` / `routed` / `progressive`) is a **misconfiguration with zero mutation**, matching what salvage validation already reports for the same configuration.
Coercing it to `simple` instead would award the first result group for a configuration validation calls invalid — a silent *wrong award*.
This is a defensive guard rather than a fix: legacy salvage tokens are normalized long before they reach these readers, and salvage validation guards the case anyway, which is the precedent being followed.

  *Stated residual:* the three mainline crafting readers (`useSimpleCheck`, `useProgressiveCheck`, `useRoutedCheck`) still test their roll formula with raw truthiness, so the non-blank rule is deliberately **not** asserted globally here.
  Asserting it globally would make this spec claim behaviour the crafting path does not have — the exact divergence class the salvage unification is closing.
  Unifying them is a follow-up.

## Player-Facing Mode Labels

The `resolutionMode` token is system-internal and must never surface raw in player UI.
The player-facing Journal screen (see `ui-journal-app/spec.md` *Journal App*) maps crafting modes through `journalCheckText.js`'s mode label keys and gathering yield modes through their dedicated keys, all resolved against `FABRICATE.App.Journal.Mode.*`.

| Mode                  | Localization key                                 | Player label          |
|-----------------------|--------------------------------------------------|-----------------------|
| `simple`              | `FABRICATE.App.Journal.Mode.Standard`            | Standard (DC)         |
| `simple`, no DC       | `FABRICATE.App.Journal.Mode.StandardCheck`       | Standard check        |
| `routedByIngredients` | `FABRICATE.App.Journal.Mode.RoutedByIngredients` | Routed by Ingredients |
| `routedByCheck`       | `FABRICATE.App.Journal.Mode.RoutedByCheck`       | Routed by Check       |
| `progressive`         | `FABRICATE.App.Journal.Mode.Progressive`         | Progressive           |
| `alchemy`             | `FABRICATE.App.Journal.Mode.Alchemy`             | Alchemy               |
| `iterative`           | `FABRICATE.App.Journal.Mode.Iterative`           | Iterative             |
| `straight` (gathering) | `FABRICATE.App.Journal.Mode.straight` | Direct |
| `simple` (gathering) | `FABRICATE.App.Journal.Mode.simple` | No roll |
| `d100` (gathering) | `FABRICATE.App.Journal.Mode.d100` | d100 roll |
| `routed` (gathering) | `FABRICATE.App.Journal.Mode.routed` | Routed by check |
| `progressive` (gathering) | `FABRICATE.App.Journal.Mode.progressive` | Progressive |

- A gathering run's label names its mode as the gathering mode cards do, and the retired `straight` as Direct; a Simple run that rolls nothing reads "No roll".
- A Simple gathering run that rolled its check is labelled by crafting's `simple` rule, "Standard (DC)" or "Standard check": a live run reads the run's start-snapshot `gatheringCraftingCheck.simple`, and a finished run reads how its recorded check was graded, so editing the live check relabels neither; only a record with no grading, such as a roll that threw, falls back to the current check.
- There is no canonical "Standard" resolution mode.
`simple` (a DC pass/fail check) renders as "Standard (DC)" for players, even though its internal token stays `simple`.
- Only a summed roll-high check against a DC reads "Standard (DC)": a `simple` run whose check counts successes, rolls under its target or reads a character value reads "Standard check".
An active run reads its active check; a terminal run reads its first attempted stage's recorded product and direction and its executed target.
- Active crafting mode labels fall back to `simple` ("Standard (DC)") for an unknown or absent resolved mode rather than emitting a raw token.
- Terminal recipe-backed crafting mode labels MUST use the first attempted stage carrying a captured resolution mode; an absent or unrecognized captured mode yields no mode label, never a fallback inferred from current configuration.
Recipe-less alchemy fizzle history retains its Alchemy label.

## Captured Resolution Evidence

A completed managed write records the resolution it actually executed, so a run's history can be read without consulting live configuration.
See `recipes-and-steps/spec.md` § Captured Execution Evidence for the write-side contract and `data-models/spec.md` for the persisted shape.
An executed, permitted versioned crafting check additionally records the product and direction it actually executed in its snapshot; a later edit to the authored record never changes those executed values.

1. Every applicable completed managed write MUST capture `resolutionSnapshot` as `{kind, mode}`, where `mode` is the resolution mode that executed and `kind` is `check`, `ingredients` or `none`.
Legacy and version-1 immediate and timed crafting, recipe-less alchemy fizzle, native salvage, and Simple, Direct, d100, routed and progressive gathering are all in scope.
2. On crafting and salvage, `kind` is `check` when the canonical active-check derivation reported the check required or usable at execution, `ingredients` for `routedByIngredients` routing, and `none` only for a confirmed no-check resolution.
A `simple` stage on a system with crafting checks disabled resolves to `none`, as do a no-check salvage and an alchemy fizzle.
An iterative step records `{ kind, mode: 'iterative' }` derived from its Iterative Attempts, not from the active-check derivation.
It is `none` at start and becomes `check` at its first checked Iterative Attempt, and finalization keeps the step's own snapshot, never retaining `product` or `direction`, because the step carries no `lastCheckResult`.
Native gathering derives `kind` from the mode the run resolved in instead, the system's Gathering Resolution Mode or a run's recorded start mode: Direct, and Simple with its check off, record `none`, and every rolled mode — Simple with its check on, d100, routed and progressive — records `check`.
Reading gathering history back therefore uses `mode`, not `kind`, to choose the terminal composition.
A recorded `d100` check-result provider overrides the captured mode, because the stored result shape is the stronger evidence of what actually resolved.
A recorded outcome tier reads as `routed` only for a run that captured no mode; a captured mode is never replaced by it.
3. The snapshot is captured from the derivation at execution, never re-derived from configuration at read time.
Editing or deleting the recipe, component, task, system or check configuration afterwards MUST NOT change a captured snapshot, and MUST NOT retroactively supply one.
4. A record with no captured snapshot is **unknown**.
Success alone MUST NOT be read as resolution evidence: an older record whose `lastCheckResult` is `{success: true, reason: 'Success', data: {}}` captured no resolution strategy and MUST read as unknown, never as a confirmed no-check resolution.
Missing check evidence is likewise unknown rather than a confirmed absence of a check.
5. A genuinely unattempted or cancelled resolution fact is **not applicable**, which is distinct from unknown.
A storage or effect failure leaves the affected evidence explicitly **uncertain** under the existing no-replay and no-rollback rules; uncertainty is never resolved into invented certainty.
6. The guarantee covers complete permitted evidence on completed managed writes.
It does not extend to arbitrary external macro effects, and it does not promise certainty after a storage failure.

### Modifier Placement and Pre-roll Evidence

After actor resolution, eligibility, bounds, ranking and selection, one immutable placement plan routes Tool, library, situational, advantage, group and bought-dice contributions by source and by scalar or rolling form.
Sum/over appends in this exact order: authored post-shim formula (its first group kept on the Roll when chosen), numeric Tool terms in Tool order, numeric group terms, combined library scalar, library rolling fragments in eligible order, parenthesized situational bonus, then the bonus-die expression.
Sum/under routes scalars and separately evaluated expressions to the target; count routes them to the pool or threshold according to `pool.modifierDestination`, while count advantage and bought dice always change the pool; bought dice are a count-only scalar contribution placed after advantage.
Under sum/under the keep transform keeps the lowest `n` of the first group for advantage and the highest for disadvantage, for any die size, because a sum that must come in under its target benefits from the lower dice.
The plan retains fractional and negative benefits without rounding; a count check's effective pool floors, with float noise rounded away first, only after every pool benefit aggregates, and its effective threshold stays fractional or out of range without clamping.
`targetDelta`, `thresholdDelta` and `poolDelta` are amounts to add to the effective target, per-die threshold and pool; a count/over threshold benefit is therefore stored negated and a count/under one unchanged.
A pre-roll `destination` is one of `target`, `threshold` or `pool`.
Under sum/over a dice-bearing Tool bonus contributes only its numeric result, appended exactly as before, and adds no pre-roll evidence to the plan, the message or the handoff.
Rolling contributions outside sum/over evaluate once after confirmation with `allowInteractive: false`; their actual totals and ordered evidence settle the plan without changing the main check's total or dice groups.
A valid library pre-roll failure aborts under the runner's roll-error contract before a main roll or message; invalid situational and Tool contributions keep their local failure-to-zero handling and create no fabricated roll evidence.
An already evaluated dice-bearing Tool contribution keeps its scalar benefit paired with its JSON-serialized roll.
A versioned Journal crafting check collects these Tool contributions once, from the stage's validated Tools, when the issuing GM prepares the check, and its execution places that prepared snapshot rather than evaluating the Tools again.
Serialization failure, or reconstruction failure before the main roll posts, aborts before the main check rather than paying a bonus whose evidence was lost.
An entitled handoff reconstructs after GM execution and reports a failed chat post without rerolling or rolling back that check.
The optional executed `data.preRolls` records `{ source, label, expression, total, destination }` in placement order, plus `negate: true` on a disadvantaged bonus die, whose `total` stays the unsigned roll and whose settlement subtracts it; a posted check bundles the main roll first and the pre-rolls after it in one message under the same roll mode, speaker and flavor, with the main total as its content so each viewer sees every roll they may see.
When that bundled post has no explicit roll mode, it reads the posting client's current core mode with the supported-version key (`rollMode` on V13, `messageMode` on V14); an explicit mode takes precedence.
An entitled prepared handoff carries the already evaluated serialized pre-rolls beside its existing `serializedRoll`, and reconstruction does not reroll; secret execution exposes no formula-bearing handoff or pre-roll evidence to its requester.
Crafting and salvage prepare their Tool contributions, and every activity places its modifiers, by the check's own normalized evaluation, so the prepared plan and the grading runner always agree.
Under sum/under the settled `targetDelta` raises or lowers the effective target exactly once, after target resolution and any tier arithmetic, and no benefit term is appended to the rolled formula.

### Advantage and Disadvantage

A check's advantage rule (shape in `data-models/spec.md` § Check advantage record) acts only on the button the player chose, and only when its offer includes that button; any other decision rolls normally, whatever its transport — prompt, bulk `rollDecision`, companion forward or a prepared snapshot — except a forced group disadvantage (§ Forced Group Disadvantage).

<!-- markdownlint-disable markdownlint-sentences-per-line -->
| Evaluation | `keep` | `bonus` | counting |
|---|---|---|---|
| `sum/over` | the authored first dice group `nDS`, when it qualifies, becomes `(n+extraDice)dS kh n` (`kl n` for disadvantage) | `+ (E)` appended after the situational bonus (`- (E)` for disadvantage) | — |
| `sum/under` | `(n+extraDice)dS kl n` for advantage, `kh n` for disadvantage | `E` pre-rolled unsigned; its total raises the target for advantage, lowers it for disadvantage | — |
| `count/*` | — | — | `poolDelta ± countDice`, whatever `modifierDestination` says; the pool floor and `zeroPoolFails` apply after it |
<!-- markdownlint-enable markdownlint-sentences-per-line -->

- The first group qualifies only when it is a literal plain `Die` term with an integer count of at least 1 and integer faces of at least 2, no modifiers, and an additive position in the authored formula.
An additive position is the formula's start, a leading unary `+` included, or a place after a top-level `+`, with only positive literal numbers multiplying the group from the left and multiplying or dividing it from the right; a unary minus, a subtraction before the group, a character value as a factor, and `%` each refuse it.
It is mutated on the constructed `Roll` — `term.number`, a pushed keep modifier, then `resetFormula()` — and never by string rewriting.
- A modified group (`1d6x`, `2d20kh1`) is refused rather than rewritten, because Foundry applies modifiers in array order and ranks a keep by raw face, never by success or `count`, so on a modified group the better keep would follow the comparator rather than the check's direction.
- Later groups are never rewritten when the first is refused: there is no search past the first group, and a non-qualifying first group offers no keep at all.
- The bonus expression must match the dice-and-numbers grammar (dice and numbers joined by `+`/`-`) and be proven rollable by the maximized evaluation (`formulaRolls`), never by `Roll.validate`, which `resolution-modes/spec.md` § Check Source already forbids as an evaluate-time predicate.
- Odds, the simulator and the "avg" reading describe the Roll button only; an advantaged or disadvantaged roll is out of scope for them.
- A versioned check answers by the advantage rule captured at prepare time, exactly as it answers by its other prepared snapshot fields.

## Group Check Rolls

A roll without a `group` option is unchanged: the same dice, in the same order, with the same evidence.
A group roll passes one `group` option to the check engine, and every check roll honours it before any roll, count pool or dice-engine exit.
The option is `{ replacesRoll?, forceDisadvantage? }`, and a `replacesRoll` wins over `forceDisadvantage`; an option with neither, or with a `forceDisadvantage` that is not `true`, rolls untouched.
A prepared check reads it from its preparation's decision policy alone, and a salvage runner from its run options; a check config, a public descriptor, a companion request or a client option does not carry it.

### Group Roll Description

Every group roll is described and evaluated on the active GM for the rolling character:

- with that character's roll data and library modifiers;
- with that character's own held Tools that the subject requires;
- with additional dice bought from that character's own resource;
- graded against the starter's anchor, a DC macro read for the starter.

A roller who may not see the subject is prompted with the generic prompt of any redacted check.

The GM takes a stage's modifier subset and any forced disadvantage from the Open Group Check record, never from the request.
A decision naming a modifier outside the subset, or choosing advantage under forced disadvantage, has no effect.
A help roll or stage roll fires no trigger, uses or breaks no Tool, spends no material, posts to no run history and fires no hook.
A helper or stage roller needs no knowledge of the recipe, no prerequisites and no materials.
Each roll is graded pass/fail against the same anchor with no triggers, and a progressive check keeps its own grading.
A one-roll progressive check takes help by modifier only, so its helpers roll nothing.
A staged progressive check has no helpers, and its stages are rolled as on any staged check.
Help by modifier needs no roll: it adds the helper's library-modifier contribution to the check, chosen by the check's own rule, the best legal choice under `playerPicks`, with only scalar terms counting, floored and at least 0.
The starter's final roll takes the recorded help by modifier, bounded by `help.cap`, as a `group` benefit.
When help by modifier changes after the starter's final roll was prepared, the preparation no longer stands, and the starter is asked again through the prompt's `changed` path.
Any other roll recorded meanwhile leaves the starter's answer standing.

### Check Modifier Subset and Group Benefits

A check context may be narrowed to a modifier subset, given as the array `modifierIdsAllowed`; without an array the context is unchanged, and an empty array allows no modifier.
Under a subset, the library keeps only those modifiers and the check's default modifier list is narrowed to it, so every modifier policy selects inside the subset.
Under `bySubject` the subset narrows the subject's eligible list after the pick cap has applied, so a subset never admits a modifier that the check's own lists or its pick cap leave out.
Under `playerPicks` and `highest` the pick cap and the count still bound the selection inside the subset.
A decision naming a modifier outside the subset has no effect, because the offered choice is built from the narrowed context.
A resolved scalar contribution with source `group` is placed after the Tool contributions, as a Tool bonus is.
Under sum/over it is appended to the rolled formula, after the Tool terms and before the library scalar, under sum/under it raises the target, and on a count check it moves the pool or the threshold by `pool.modifierDestination`.
Under sum/under its executed evidence names a `group` term in the target terms, and on a count check a `group` term in the count terms; a summed roll-under result's Target row names it as `group {value}`.

### Forced Group Disadvantage

Forced disadvantage applies the check's own `advantage` record as disadvantage, without consulting `offerDisadvantage`, `countEnabled` or the roller's choice:

- A summed check whose `mode` is `off` applies it as `keep`, with the record's `extraDice`; `keep` and `bonus` apply as authored.
- A count check removes `countDice` dice.
- When the authored first dice group does not qualify for keep and `mode` is not `bonus`, the roll is made without disadvantage, and any advantage the roller chose is dropped.

A prepared check validates the roller's decision first and applies the forced override afterwards, so choosing advantage under forced disadvantage has no effect.
Every other part of the roller's decision, such as the situational bonus and the roll mode, stands.
The override travels as the roll's decision, so only an interactive roll takes it; a non-interactive roll is made without disadvantage.
A forced roll that was made answers `groupDisadvantage`, `true` when disadvantage applied and `false` when it did not, and every graded result carries it: the prepared result, its secret form, a count result and the salvage runners' results.
A cancelled or refused roll answers neither, and a roll that was not forced carries no `groupDisadvantage`.

A stage forces disadvantage under `sameCharacter: disadvantage` when its roller has already rolled in the check, or the check is `starterOnly`.
System Validation reports a non-blocking `groupDisadvantageUnavailable` warning, once for crafting and once for salvage, when a group subject rolls stages under `sameCharacter: disadvantage` and the check's roll cannot take forced disadvantage, as when its first dice group does not qualify for keep and its advantage is not a usable bonus.

### Group Help

On a one-roll group check, helpers add to the starter's final roll, and the help is read from the check's record.
A helper's pass mark is the check's target, graded against the starter's anchor:

- on a pass/fail check, the target;
- on a relative routed check, the lowest successful tier's threshold;
- on a fixed routed check, the near edge of the lowest successful range: its `start` rolling high, its `end` rolling under;
- on a count check, the successes needed;
- on a progressive check there is none, and every helper passes.

Under `exceed` the pass mark is one past the target, and a fractional total past the target still passes, adding nothing under `margin` when it beats the target by less than one.
Fixed ranges and count checks have no comparison, so `exceed` does not move their pass mark.
A help roll passes when its total reaches the pass mark, even beyond the best fixed range; triggers are ignored, and a zero pool never passes.
Rolling under a fixed range, a fractional total floors as the range match does, so a total below its `end` plus one still passes, adding nothing under `margin`.
Rolling under, the helper's own benefits move the pass mark.
How far a helper beat the pass mark is measured from the pass mark, never from a higher tier the roll reached, and a fraction is kept.

- A failed help roll adds nothing.
- A passing help roll adds `help.amount` under `fixed`, and how far it beat the pass mark, at least 0, under `margin`.
- Help by modifier adds the helper's scalar library contribution, floored and at least 0.
  A help-by-modifier contribution records that value as its `total` and `adds`, with no dice.
- `help.cap` bounds the help total under both methods.
- A public help roll's stored `adds` stands; a private one's is derived again from its total, and, rolling under, with its pass mark moved by its own `target` less the starter's anchor.

### Combined Group Result

A roll carrying a combined result, `replacesRoll: { total, diceGroups?, targetDelta?, zeroPool? }`, replaces the roll: no dice are rolled, nothing is posted to chat, no roll handoff is returned and no additional dice are bought.
A `total` that is not a finite number, or a `targetDelta` that is present and not a finite number, throws a `TypeError`; a missing `targetDelta` is 0.

- Its total is the combined total, and its dice groups are the ones given, none when none are given, so dice triggers see only those dice and total triggers read the combined total.
- On a summed roll-under check a non-zero target delta moves the graded target, and it is evidenced as one `group` benefit term; a roll-high check grades its own anchor, and a count check ignores the delta.
- On a count check the combined total is the net, graded against the rolling character's resolved pool and threshold; a pool that cannot be resolved for that character is refused, and the result is a zero pool only when the combined result says so.

The combined result is graded by the existing pass/fail, routed and progressive graders, so a progressive count check spends max(0, combined).

A complete group check combines its record into one combined result, or answers a stable refusal code:

- A staged result is the sum, or under `average` the unrounded mean, of the stage totals, with no dice; a summed roll-under check always takes the mean, as its effective settings already say.
  - On a count check each stage total is its net, and a zero-pool stage counts 0.
  - Rolling under, the target is the mean of the recorded stage targets, and a stage without one refuses the combine.
- A one-roll result is the starter's recorded final roll with the roll help added, and the final roll's dice when it was public:
  - Rolling under, the help raises the recorded final target, never the total.
  - On a count check the help adds to the net, and a zero-pool final roll stays a zero pool only when no help was added.
  - Help by modifier adds nothing here, because the final roll already placed it.
- A combined target is given as the target delta from the starter's anchor, and an anchor that cannot be read refuses the combine, as do a total or delta that is not finite.
- A fixed-range roll-under check with no DC has an anchor of 0, so its combined target is graded against the range itself.
- A combined count result carries null `successes` and `cancelled`, because it holds a net and no dice of its own.

## Check Evaluation Foundation

Shared comparison accepts meet or strict exceed with over or under direction; ranking returns a new best-first array, ranks non-finite values last, and retains the first authored member of each tie without mutating its input.
Effective margin follows the selected direction and is benefit-positive: `total − target` over and `target − total` under.
The formula runners, the routed classifier and the prepared evaluator grade a summed total over or under a fixed or character-value target; § Structured Count Evaluation below governs a `product: 'count'` record instead.
The Checks Studio preview and odds enumerator grade every record by its own product, agreeing with the runtime: a `sum` record by its authored over-or-under direction and fixed-or-attribute target, and a `count` record per § Structured Count Evaluation.
The authored evaluation record, including fields the selected mode does not read, survives normalization and export/import.
A deterministic expression accepts finite numbers, roll-data paths, arithmetic, parentheses and floor, ceil and round without rolling dice.
A roll-data path reads only the roll data's own keys and resolves a finite number or a decimal numeric string; a missing, null or blank value is an unresolved path, and a boolean, array, object or non-decimal string is refused as non-finite rather than coerced.
A path token is never read as dice, so `@dc` and `@d20` resolve as paths while `1d%` is refused as dice.
It reports unresolved paths, dice syntax, invalid syntax and non-finite results distinctly and never substitutes zero for a missing path.
That strict own-key reader stays the default for every caller that grades a check; `checkTarget.js`, `countEvaluation.js` and the iterative expression evaluator are the three runtime readers that pass the Foundry path mode instead, matched by their own preview and readiness counterparts in the Studio so a previewed reading agrees with a rolled one, and the iterative evaluator grades no check.
The deterministic expression is read by the shared expression reader, which grows only through function and token tables a caller injects into its own reader instance, so the deterministic grammar accepts and refuses exactly what it does today.

### Structured Count Evaluation

A `product: 'count'` evaluation rolls a `pool.die`-sided dice pool sized by `pool.base`, and grades it against `pool.required` rather than any `dc` or `target`.
`pool.base` and `pool.threshold` resolve as deterministic expressions in the Foundry path mode, and an unresolved or non-numeric result never reads as 0.
Each active die, explosion-generated dice included, independently **qualifies** against `pool.threshold` in the check's direction and comparison and independently **cancels** on the worst face or a named face; a die's contribution is qualified minus cancelled, so an overlapping face contributes 0 while carrying both marks.
Net is the sum of every active die's contribution, and grading is always `net >= required` whatever the per-die direction.
`pool.explode` re-rolls an extra die on the best qualifying face for the direction, or a named face onward, once or recursively; a recursive rule that holds on every face refuses `explode-unbounded` before any roll.
A named explode or cancel face beyond the die is a readiness concern, not a refusal: it never explodes, and it cancels every face or no face by direction.
`pool.modifierDestination` sends every applied Check Modifier and benefit to the pool ("Each adds dice") or the threshold ("Each moves the threshold") exactly once each, per § Modifier Placement and Pre-roll Evidence above; the effective pool floors, with float noise rounded away first, only after every benefit aggregates, and the effective threshold stays fractional or out of range without clamping.
An effective pool at or below zero fails automatically under `pool.zeroPoolFails` (the default) with no main Roll constructed; with it off the pool floors to one die instead, and no fraction ever refuses as not-an-integer.
An effective pool above 999 dice, Foundry's own `DiceTerm` limit, refuses `pool-too-large` once a placement has settled and before the main roll.
A malformed `die`, `explode`, `cancel` or the settled pool itself refuses before any Roll is constructed, each naming its own input; nothing unusable is ever read as 0.
The registered count Roll (`FabricateCountRoll`) captures a versioned, reconstructable, rerollable numeric policy on its options, and it refuses `evaluateSync()` and `evaluate({minimize|maximize})` before any RNG, because Foundry skips every Die modifier under those modes.

Routing, ranking, clamping, forcing, stepping and the minimum gate treat a higher net as better whatever the check's per-die direction; the per-die direction never reaches them.
A routed count check's relative threshold is `required + outcome.dc`, has no Otherwise tier and applies no `total − targetDelta` shift.
A progressive count check spends `max(0, net)` as its budget; `progressiveValue` reads that clamped budget while `rollTotal` reads the raw net, so the two can resolve a trigger differently on the same roll, and a count/under progressive slot is valid.
A progressive count check qualifies each die by its own slot's `thresholdMode`, `meet` by default, and can qualify by `exceed` exactly as a simple or routed count check can; each slot keeps its own `thresholdMode`, and a summed progressive check reads no comparison.
Gathering's progressive mode executes a `product: 'count'` evaluation through the same progressive runner as every other activity; its d100 drop roll is untouched.
Every usability gate and the one active-check predicate, `hasActiveCheck` (a count evaluation, or the trimmed post-shim formula each resolver already computes), recognize a structured count as active with no retained formula, and a count check never enters the formula path.
A versioned crafting or gathering descriptor privately captures `decisionPolicy.count = { thresholdSource, die, direction, base, threshold, required, comparison, explode, cancel, zeroPoolFails, modifierDestination }`, plus `additionalDice` (`enabled`, `source`, `path`, `readMacroUuid`, `spendMacroUuid`, `max`, `label`) only while additional dice are enabled, resolved before Tool preparation, with `decisionPolicy.dc` staying null; the prepared evaluator grades from that policy and the settled placement alone, replays its additional-dice policy without re-reading the live configuration and never re-resolves the pool or threshold from the live actor, and the secret projection keeps the count projection and settled placement inside the authority only.
`checkResolutionEvidence` accepts an agreeing count snapshot and result, returning `{ product: 'count', direction }` only when the snapshot and the executed `data` agree and the result carries a finite `total` or `zeroPool: true`.

### Additional Dice

A count check whose `pool.additionalDice.enabled` is true lets the roller buy up to `limit = min(max, floor(available / rolls))` dice per roll, where `max` is an integer from 1 to 20 and each die costs one unit of the resource.
While it is off, no nested field is validated or read at roll time.
On a `sum` check the policy is inert.
The resource is either a finite, non-negative number stored at a document path in the acting actor's `_source`, never prepared data, written with `Actor#update`, or a read/spend macro pair (`data-models/spec.md` § Additional Dice Macro Contract).
A read macro must be free of side effects, because the authority runs it whenever it describes a prepared count check with additional dice enabled.
The budget is read only for an interactive decision or for a request or pre-resolved decision naming a non-zero count.
A pre-resolved decision of 0, or a non-interactive call that omits the choice, reads no budget and runs no read macro, so on a prepared check the describe-time read is the only one.
Additional dice are unavailable, with a stated reason, before the prompt opens when:

- the source is missing (`sourceMissing`);
- the stored value is absent, not a number (a numeric string included) or negative (`resourceUnreadable`);
- an active effect overrides the path (`resourceOverridden`);
- the acting user cannot update the actor (`resourceNotWritable`);
- the read macro is not a script macro, throws or returns no amount (`resourceMacroFailed`); or
- a companion request arrived on a `broadcast` call site (`broadcastCallSite`).

The check still rolls without them, and only a non-zero choice refuses.
A choice refuses `notOffered`, `choiceInvalid`, its unavailable reason or `choiceAboveLimit`, and a spend refuses `resourceChanged`, `spendRefused` or `spendUnconfirmed`; a value is never clamped.
Those twelve reasons are one closed, exported list, `ADDITIONAL_DICE_REFUSALS`, whose first six are the unavailable reasons.
A pre-resolved decision, a bulk row's or a prepared check's, is validated against a fresh read of the resource.
Bought dice always add to the pool, whatever `modifierDestination` says.
They settle with every other pool change, so the pool floor, `zeroPoolFails` and the 999-die limit apply to the total, dice bought below the one-die floor add nothing, and one count Roll carries them.
They are not modifiers, and the pool's modifier terms never include them.
An attempt is unreachable when, even with `limit` bought dice and every pending rolled contribution at its most favourable value, its pool is still a zero pool, or its dice times the most one die can contribute (0, 1, 2 with explode once, unbounded with a recursive explode) is below the needed count.

- The needed count is the graded required count on a simple check, and the lowest succeeding tier's threshold on a routed check: 0 when a clamped relative check's lowest tier succeeds, and none when no tier succeeds.
- A progressive check has none, so only its zero-pool limb applies.
- Neither limb holds for a pending rolled contribution whose most favourable value cannot be computed purely.
- A Tool bonus is rolled when the check is prepared, so the pool already carries its total; a rolled Tool contribution handed to the check runner unsettled is a pending rolled contribution, so it never makes unreachable an attempt that could succeed.
- Each offered advantage action is its own attempt, including its count advantage dice.

The shortfall is the fewest bought dice whose settled pool is no zero pool and holds the needed count, with every pending rolled contribution at its least favourable value.
The interactive prompt disables an action whose attempt is unreachable unless the check has a trigger that can fire in count mode and forces success or, on a routed check, steps or targets a tier.
A zero-pool attempt has no such rescue.
A secret or unentitled prompt never disables an action and never shows the needed count.
A progressive check and a prepared routed prompt never judge or show the needed count, but still disable an action whose pool stays at zero.
A prompt learns all of this from its offer, `additionalDiceOffer = { available, limit, max, resourceLabel, unavailable, reach }`, allowlisted by `publicAdditionalDiceOffer` and carrying no path or macro UUID; `reach` (`{ needed, perDieMost, explode, rescued }`) is `null` for a secret or unentitled prompt, whose pool is redacted, and `reach.needed` is `null` for a progressive check and a prepared routed prompt.
Non-interactive callers are not blocked.
The cost is spent once per roll, immediately before that roll's main dice and after every refusal decidable without them, pre-roll refusals and `pool-too-large` included.
A pool still at zero after bought dice fails as a zero pool and spends nothing.
A path spend re-reads the stored value inside the spend and succeeds only when the update is acknowledged and the stored value fell by exactly the cost.
A refused choice or spend aborts that roll with the dismissed-prompt zero-mutation result plus its reason, and a timed FINISH stays resumable.
Spent resource is never refunded, whatever happens after the spend, a main Roll that throws or a stage that refuses after a GM-evaluated check included.
Any throw after a successful spend, building or evaluating the count Roll included, keeps the spend and records `data.boughtDice` on the result.
Spends on one client are serialized: a path spend per actor and path, and a macro spend by its spend-macro UUID alone, so one macro spending for two actors runs one spend at a time.
Across clients a path spend is not atomic, because Foundry has no compare-and-set.
One bulk choice buys the same number for every roll it covers, offered only while those rolls share one actor and one resource, and spends per roll.
Each bulk footer action is disabled only when every roll the batch rolls would be disabled under it on its own prompt; a roll with no additional dice, or one whose pool a Check Modifier or a Tool could move, keeps every action enabled, and a routed roll is judged by its zero-pool limb alone.
When a spend fails mid-batch, a roll's fresh read no longer affords the choice, or the resource becomes unavailable (`resourceUnreadable`, `resourceOverridden`, `resourceNotWritable` or `resourceMacroFailed`), the batch stops, its remaining rolls are skipped as `resourceExhausted`, and rolls already made stand; the row that stopped it carries its refusal and notice facts, and the batch names an unavailable reason once.
The Checks Studio simulator places simulated bought dice through the same contribution, reading and spending nothing.

### Check Target Resolution

A check's pre-modifier target has a **target source**: `fixed` keeps the activity's anchor DC, and `attribute` reads a character value from the acting actor.
A fixed target keeps its existing precedence: crafting uses the recipe's selected difficulty tier, else the slot's static `dc`, then any dynamic-DC macro; salvage uses a finite `dcOverride`, else the static `dc`, else 15.
Gathering uses a task's finite `dcOverride`, else the DC of the check tier its `checkTierId` names, else the static `dc`, else 15, and the tier also supplies the adjustment and successes needed that the task does not override; a tier since deleted reads as the static number.
A gathering Simple or Routed check whose `dcScope` is `system` uses one DC for every attempt: it reads no task's `dcOverride`, `adjustmentOverride`, `successesOverride` or `checkTierId`, and `gatheringCheckTarget.js` is the one reader of that choice.
An attribute target ignores those DC fields and resolves `target.expression` against `actor.getRollData()`, else `actor.system`, without mutating it.
It then applies one **difficulty adjustment**: crafting takes the selected recipe tier's non-null `adjustment`, salvage the component's non-null `salvage.adjustmentOverride`, and gathering the task's non-null `adjustmentOverride`, else its tier's, each else the evaluation's `target.baseAdjustment`; a null adjustment is identity.
An added adjustment is any finite number and a multiplier is a finite number above zero.
The order is resolve, adjust, then floor (`floor(value + a)` or `floor(value × m)`).

Target resolution reads paths in a **Foundry path mode** that mirrors Foundry's `Roll.replaceFormulaData`.
A path resolves with `foundry.utils.getProperty` semantics: the whole key first, then an `in` walk that stops at a non-object, so a prototype getter resolves.
The found value is read as `String(value).trim()` reads it, so an object whose `toString()` yields a decimal number resolves.
In that mode a null, undefined or blank value is `unresolved-path`, a dice string is `dice`, other text, a boolean, a function, an array, a `Set`, a `Map` or a plain object is `invalid`, and `NaN` or `Infinity` is `non-finite`; an unresolved or non-numeric value never reads as 0.
The reason names therefore differ by mode for a boolean or plain object, which the strict reader refuses as `non-finite`.

A target that cannot resolve is a **target refusal**, one of `expression-missing`, `unresolved-path`, `non-finite`, `dice`, `invalid`, `adjustment-invalid`, `progressive-under` and `formula-empty`.
The refusal is answered before any Fabricate-controlled roll, Tool roll, spend or award, through the misconfigured channel (`success: false, misconfigured: true`) with `data.targetRefusal` set to the reason.
Its message is a localized sentence naming the activity, such as "Crafting check cannot roll: the character value its target reads was not found.", and never the raw reason code.
A versioned crafting or gathering descriptor refuses by throwing its lifecycle error with code `CHECK_TARGET_INVALID` and mutates nothing, and the run authority answers it as `roll-unavailable` with the refusal sentence as its message.
Only a check that reads a target validates one: a progressive check and a fixed-range routed check read no target, so their target source is inert and never refuses.
An empty formula under sum/under refuses `formula-empty` rather than grading a total of 0 as a pass.

The private crafting and gathering versioned check descriptors deep-clone authored `checkConfig.evaluation` beside their prepared formula; the prepared evaluator reads only that descriptor, so subsequent live edits cannot change its inputs.
Each descriptor resolves its target before Tool preparation and captures the resolved pre-modifier target, after any macro, privately as `decisionPolicy.target` beside `decisionPolicy.targetSource`, while `decisionPolicy.dc` names only a fixed target.
The prepared evaluator places by that evaluation and grades against `decisionPolicy.target` plus the settled `targetDelta` under, so a later actor or configuration edit cannot move a prepared target.
The public prompt and semantic `resolutionSnapshot` remain separate from that private authored record.

## Gathering Task Modes

1. A gathering task resolves in its system's Gathering Resolution Mode (`gathering-and-harvesting/spec.md` § Gathering Resolution Mode); a task's own mode and the economy block's mode decide nothing.
   Below the `1.38.0` election a system that stores no mode has none, and its tasks are unavailable rather than `d100`.
2. A `simple` system with its check off, and a run recorded as the retired `straight`, award all Results in exactly one nonempty authored group without a yield or check roll.
   A `simple` system with its check on rolls `gatheringCraftingCheck.simple` as a pass/fail check, awarding that group on a pass and its Failure set, where the failure-result policy permits it, on a failure (`gathering-and-harvesting/spec.md` § Simple Gathering Check).
3. `d100` resolves only drop rows using the shared item-drop roll; hazard rolls remain independent.
4. `routed` uses `gatheringCraftingCheck.routed` and the existing `failureResultPolicy`.
A succeeding tier requires exactly one group other than the Failure set listing its id in `checkOutcomeIds`; none or several are misconfiguration (`gathering-and-harvesting/spec.md` § System routed check resolution).
A failing tier no group lists has no authored failure output and awards nothing under every policy; one listing group is eligible only when the failure policy permits it, and several are misconfiguration.
5. `progressive` retains its distinct accumulated numeric-budget semantics; it is never an alias for routed resolution.
6. Immediate and matured-waiting execution select the same active result source, and production/reference reporting follows that source.
Inactive mode data may remain stored but never contributes awards jointly.
7. A gathering task has no mode of its own, and its editor draws no per-task mode picker.
8. Journal previews MUST distinguish authored possible yields from actual received results.
Simple and Direct display the one result set and never a Failure set, d100 roll displays one shared roll cut against drop chances, and Routed by check displays the complete noninteractive outcome ladder including failure.
The run's mode label reads Direct, d100 roll, Routed by check or Progressive, No roll for a Simple run that rolls nothing, and crafting's `simple` label for a Simple run that rolls.
Progressive retains ordered component costs and accumulated-budget semantics rather than being rendered as drop chances or outcome tiers.
Historical d100 uses recorded high-roll thresholds and cleared/missed evidence, and historical routed gathering uses its recorded check/outcome log rather than the authored preview ladder.
Whether that d100 history shows one shared cut or each row's own recorded roll follows the roll-model rule in `ui-journal-app/spec.md`.
Actual awards and terminal status remain independent evidence: all-miss d100 item rows do not themselves establish a failed run, and a permitted routed failure award does not make a failed run successful.

### Gathering Trigger Conditions

A gathering check's triggers can read two facts that crafting and salvage triggers cannot: the margin and the Applied Modifier.
Simple and Routed slots read both, and Progressive reads only the Applied Modifier, because a progressive roll has no target.
The margin is benefit-signed from the DC anchor and its effective target, so a positive margin always means the roll beat the DC, under either direction.
A Routed check with fixed bands has no margin, and neither has a check whose anchor is not a finite number.
The Applied Modifier is the benefit the library modifiers the roll used gave it: the selection's flat sum plus each rolled library term.
Tools, the situational bonus and advantage never count.
Under sum/over a rolled library term is read off the evaluated roll by its index after the authored formula, and an authored formula that itself carries a `[Modifiers]` term leaves the fact absent.
Under sum/under it is read off the settled library pre-roll.
A count check has neither fact.
An absent fact matches no condition, whatever the operator.
The prepared check's authority computes both facts, and its forced outcome, tier step, tool breakage and check-triggered component complications read them.
They are the GM's: no run record, response, hook, chat card or player socket message carries them.
A legacy unversioned roll and an engine-local roll compute neither, so these conditions never match there.
The "is not" operator (`!=`) applies to every numeric condition in every activity.

## Versioned Check Entitlement

The canonical active-check resolver MUST govern both Journal check labels and completion-preference eligibility.
Alchemy `none` has no check, `simple` reads the simple check slot, and `tiered` reads the routed slot.
Versioned player checks use an authenticated prepare/resolve exchange: the player chooses permitted roll options, while the active GM evaluates the authoritative check.
The private prepared descriptor captures the JSON-safe modifier context with actor expression substitutions and the full permitted player choice before the prompt; the public projection carries only the already-applied display entries or deferred choice display, never the private catalogue or evaluation policy.
The shared resolver supplies both the displayed static contribution and the contribution later appended to the authoritative roll, so a library or actor-data edit after preparation cannot change it.
Only a simple pass/fail check projects a finite single target, its normalized meet-or-exceed comparison and its direction (`over` or `under`) to the public Journal prompt; routed and progressive classification inputs stay private.
Every public prompt — the versioned crafting and gathering descriptors, the ordinary prompt input, the prepared Journal stage prompt and the unentitled public prompt allowlist — carries `offerSituationalBonus` as its own boolean beside `allowsSituationalModifier`, read from the prepared check and never folded into that authority gate; the prepared `decisionPolicy` is unchanged.
Prompts, descriptors, result boxes and chat cards read one immutable display projection (`src/ui/presenters/checkDisplay.js`) rebuilt from an allowlist: the product and direction, the effective target, the comparison, the permitted source terms, where a modifier lands, the executed evidence and the executed visibility, and never the evaluation record, a policy or a path beyond the executed evidence `data-models/spec.md` § CraftingRunStepState requirement 5 records.
A forced or stepped outcome keeps the target and comparison of the tier the roll matched, so its evidence names the threshold the dice were graded against rather than the tier the trigger chose.
Initial secret prompts MUST omit protected subject, artwork, formula, DC and modifier details before transport.
A secret check classifies inside the authority with its full settled modifier placement, so a sum/under `targetDelta` still moves its target, while the answer returned to the requester carries no placement, pre-roll evidence, formula or roll handoff.
Secret checks use GM private posting without serialized roll-data handoff; non-secret roll handoff additionally requires a fresh post-commit entitlement check and never rolls a second time.
Roll delivery and chat posting are separate from run settlement; missing chat delivery MUST NOT authorize replay of spending or awards.
A prepared count check snapshots its additional-dice policy at prepare time.
The authority reads the budget for the attested sender and publishes only an allowlisted offer of numbers, a reason and the resource name, never a path or macro UUID; an unentitled or secret offer carries no reachability, and only an entitled simple check's offer carries the needed count.
It validates the player's choice against that offer and a fresh read, and spends on its own client after the active-authority check, inside request replay deduplication, so a replayed settled request never spends again.
Releasing a prepared check spends nothing.
A refused choice or spend answers `additional-dice-refused` with its reason, and a non-success reply after a non-zero spend carries `boughtDice`, so the initiating client can state what was spent.

## Simple Mode

### Semantics

- One ingredient set and one success result group, plus an **optional reserved `role: 'failure'` result group** (mirroring alchemy's none/simple path).
- Optional pass/fail crafting check.
- On success, produce the single success result group.
- On a failed (enabled) check, produce the reserved `role: 'failure'` group when one is authored; otherwise nothing is produced.

### Validation

- Exactly one `IngredientSet`.
- Exactly one success `ResultGroup` (validation counts only non-`failure` groups); an optional reserved `role: 'failure'` group is tolerated, and a simple recipe carrying one still validates.
- The crafting check is optional: it runs only when `craftingCheck.simple.rollFormula` is authored **AND crafting checks are enabled** (`features.craftingChecks === true` or `craftingCheck.enabled === true`; both default false).
With no authored formula, or with checks disabled, the attempt proceeds with no check; there is no macro-return contract.

## Routed by Ingredients Mode (`routedByIngredients`)

### Semantics

- Multiple ingredient sets and result groups are allowed.
- The routing basis is a property of the **mode** (not a per-recipe provider): routing uses `IngredientSet.resultGroupId`.
The mode carries no `resultSelection`.
- **Single-selection semantics: exactly one result group is selected per craft attempt, determined by the chosen ingredient set.
No other result groups are awarded.**
- The crafting check uses the SAME shared **`craftingCheck.simple`** config slot as `simple`/`alchemy` mode (which backs `simple`, `alchemy`, and `routedByIngredients` — it is not a simple-mode-only slot), but its **run condition differs from simple mode**: routedByIngredients (like alchemy-Simple) rolls on an authored `craftingCheck.simple.rollFormula` alone, **ungated by the crafting-checks toggle**, whereas simple mode additionally requires crafting checks to be enabled (see §Simple Mode Validation).
It runs only when `craftingCheck.simple.rollFormula` is authored; with no formula the attempt proceeds with no check.
It is a pass/fail gate comparing the roll total against the DC (meet/exceed per `thresholdMode`), honouring per-recipe DC tiers (`checkTierId` → `craftingCheck.simple.tiers`), a dynamic-DC macro (`dcMode: 'dynamic'`), and the check's `checkBreakage` triggers.
It never reads outcome tiers and never changes which result group is produced (routing stays `IngredientSet.resultGroupId`).

### Routing

- Routing uses `IngredientSet.resultGroupId`.
- If there is only one result group, explicit mapping may be omitted.
- If there are multiple result groups, every satisfiable ingredient set must resolve to exactly one group.

### Validation

- At least one `IngredientSet`.
- At least one `ResultGroup`.
- Reference integrity (always applies): each `IngredientSet.resultGroupId` must point at a real `ResultGroup` in scope.
- A result group no ingredient set reaches by effective routing — the set's `resultGroupId`, else the set's `resultMapping`, else the scope's first group — raises the readiness warning `unreachableResultGroup`, which never blocks enabling; this mode never awards a `role: 'failure'` group on a failed check, so such a group is held to the same rule.
- This mode never raises `routedCheckNoFormula`: a missing `craftingCheck.simple.rollFormula` simply means no check runs.
It shares the `craftingCheck.simple` config slot with its `simple`/`alchemy` peers, but its run condition matches alchemy-Simple (an authored formula rolls on its own), not simple mode (which also requires the crafting-checks toggle enabled).

## Routed by Check Mode (`routedByCheck`)

### Semantics

- Multiple ingredient sets and result groups are allowed.
- The routing basis is a property of the **mode** (not a per-recipe provider): the system-level routed crafting-check outcome routes to a `ResultGroup`.
The mode carries no `resultSelection`.
- **Single-selection semantics: exactly one result group is selected per craft attempt, determined by the check outcome.
No other result groups are awarded.**
- The crafting check is **required**.
The outcome is produced by the system's configured routed crafting check, whose required field is an authored `craftingCheck.routed.rollFormula`.
- `outcome` is trim-normalized and case-insensitive.
- **Relative tier thresholds follow the check's direction.**
A relative tier's threshold is `anchor + outcome.dc` over and `anchor − outcome.dc + targetDelta` under, where the anchor is the resolved target and `outcome.dc` is the tier's benefit-signed step; an inactive `outcome.adjustment` is ignored for these tiers.
Under an attribute target with a `multiply` adjustment kind, a relative tier's threshold is instead `floor(anchor × outcome.adjustment)`, plus `targetDelta` under.
The best qualifying tier wins.
- **Otherwise tier (attribute/multiply only).**
Under an attribute/multiply check, a relative tier whose `adjustment` is null is the **Otherwise tier**: it applies when no multiplied threshold qualifies, has no threshold, and ranks below every tier with one whatever its own `success` flag.
Exactly one is intended; at runtime several take the first authored, and none falls back to the clamp below.
A null adjustment on a fixed or additive check does not make a tier Otherwise, and a non-finite imported multiplier normalizes to null and so becomes Otherwise.
- **Relative tier clamp:** when the routed check uses **relative** outcome tiers and the rolled total meets no tier's effective threshold, and no Otherwise tier applies, the outcome is the least demanding tier (the lowest threshold over, the highest under) rather than an empty/null outcome, so a recipe tier or dynamic DC that raises the base difficulty never yields a rolled-but-unrouted craft.
The clamp is relative-only; **fixed** tiers keep the "outside every range → no outcome" behaviour (their ranges are authored explicitly).
- **Fixed tiers carry no DC.**
Fixed outcome tiers own explicit, non-overlapping `[start, end]` value ranges and the roll total is matched by range, so the check DC and the meet/exceed `thresholdMode` comparison are unused in fixed mode — DC and the comparison are relative-only.
A fixed-range check therefore reads no target, and its target source is inert: runtime never resolves or refuses it.
Under sum/under the matched value is `total − targetDelta` against the inclusive ranges, so a benefit shifts the match toward the better, lower end; `data.total` stays raw and no threshold or margin is invented, and sum/over fixed ranges still match the raw total.
The matched value floors before matching, in both directions, so a whole-number range `start`–`end` covers `[start, end + 1)`: a fractional appended scalar over, or a fractional `targetDelta` under, routes to the range its whole part lands in, as targets floor.
A sum/over total of 10.5 therefore routes to 1–10, and under a `targetDelta` of 1.5 a total of 12 matches 10.5, which floors to 10 and routes to 1–10.
Adjacent whole-number ranges therefore leave no fractional hole, so every value inside the span of a set readiness reports gap-free routes to a tier.
**A fixed tier set MUST leave no GAP inside its own span**, and a set that does is the BLOCKING readiness issue `rangeGap` (`critical`), alongside the `rangeInvalid` and `rangeOverlap` its two siblings raise.
A gap is a value BETWEEN two authored tiers that no tier claims — Slag 1–9, Rough 11–17, with 10 claimed by nobody — and it is reachable by ordinary authoring: edit one boundary and stop.
It is `critical` rather than a warning because fixed mode has no `clampToNearest` rescue: a roll landing in the hole matches no tier at all, so the attempt is rolled but UNROUTED, which fails it rather than degrading it.
The measurement is SPAN-INTERIOR ONLY: a set that simply does not cover every value the die can roll is not a gap, because `2d20` rolls 2–40 and a GM who authors 7–34 has authored a deliberate window.
Invalid and overlapping ranges are excluded from the measurement first, since both already raise their own `critical` and a `start > end` range would otherwise manufacture a phantom gap.
A fixed tier's bounds are read as authored and never coerced, so a tier with no finite `start` is not placed: it ranks nowhere, no total matches it, and no forced outcome or tier step lands on it, as a tier with no finite `end` (a null one included) holds nothing.
A saved tier always has a finite `start`, since the normalizer stores a missing one as 0, so this reaches only unnormalized or draft input.
The DC still governs `routedByIngredients` (whose pass/fail gate compares the roll against it — that DC now lives on its simple check, `craftingCheck.simple.dc`) and relative-type routed checks (which read `craftingCheck.routed.dc`); only `routedByCheck` with `type: "fixed"` drops it.
- **Per-recipe minimum success tier (fixed only).**
A `routedByCheck` recipe MAY carry an optional `minSuccessOutcomeId` referencing a fixed success outcome tier id; fixed tiers rank by their `start` value in the check's direction, so a lower `start` ranks higher under.
When set, a craft whose **final (post-step) tier** ranks below the required tier — or whose total lands outside every fixed range, so no tier matched at all — fails outright: `success: false`, no outcome routes, and the recipe takes its normal failure/consumption path with no success result.
The gate judges the final tier because tier stepping is applied before it (see *Routed Tier Stepping* below), so a `down` step can drop a craft below the recipe minimum and an `up` step can lift it over.
Because no tier routes on this failure, the blocked tier's own `breakTools` flag is dropped (the per-tier breakage bridge fires only for a routed tier); independent dice-group / roll-total breakage triggers are unaffected.
The default (null/unset) imposes no override, so the outcome is the final tier.
A forced-outcome trigger (a natural crit) bypasses the gate — a natural crit is never downgraded by a recipe minimum.
A stale or unknown `minSuccessOutcomeId` no-ops.
So does one naming a fixed tier with no finite `start`.
The gate is fixed-type only; relative-type routed checks ignore it.
It is enforced in the shared routed-check runner (`runFormulaRouted`) through an optional minimum-tier parameter that is no-op by default, so salvage and gathering routed checks are unaffected.
Runtime scope: the minimum-success-tier gate is `routedByCheck`-only.
The crafting dispatch threads `minOutcomeId: recipe.minSuccessOutcomeId` on the `routedByCheck` path alone; although **alchemy `checkMode: tiered`** is dispatched to the same `_runRoutedCheck` caller, that dispatch forces `minOutcomeId: null` (`applyMinSuccessOutcome: false`), so a `minSuccessOutcomeId` carried on an alchemy tiered brew — authored before a mode switch, or imported — has NO runtime effect.
Alchemy tiered brews already gate success through each outcome tier's own `success` flag, so they need no per-recipe minimum.
This matches the authoring control, which auto-hides outside `routedByCheck` (`resolveRecipeFixedOutcomeTierOptions`): the value the GM cannot see or clear is also the value the runtime ignores.
A persisted alchemy `minSuccessOutcomeId` is left inert by the dispatch guard rather than migrated away.
- **Single-result-group exemption (mirrors `routedByIngredients`):** when a step (or an implicit recipe) has exactly one result group, no outcome/tier mapping is required.
The exemption holds only while no result group in the scope lists a tier id; once one does, an unlisted tier is `unrouted-tier`.
A non-failure outcome produces that single group (`disposition: success`); a failure/miss keyword produces nothing (failure path).
While the exemption holds, resolution never aborts with a misconfiguration for an unmatched success outcome.
- **Routing is success-disposition-gated.**
A check result whose final tier has `success: false` takes the failure/consumption path regardless of the tier's name: under `failureResultPolicy: 'never'` the engine short-circuits on `!checkResult.success` before routing runs, and otherwise the failure branch asks routing only for an authored failure output (`recipes-and-steps`, "A FAILED check resolves an authored FAILURE result group when the policy permits it").
**Invariant:** `data.success` and the final tier's own `success` can never disagree.
Without a forced outcome `data.success` simply IS the final tier's flag; under a forced outcome the disposition is authoritative and tier stepping is confined to that disposition's tier subset (see *Routed Tier Stepping* below), so a forced success can never surface a failing tier's name and a forced failure can never surface a succeeding tier's name.
Routing via `checkOutcomeIds` never gives a `success: false` tier `disposition: 'success'`: a failing tier routes, as `disposition: 'failure'`, only where `craftingCheck.failureResultPolicy` permits results on failure (`recipes-and-steps`, "A FAILED check resolves an authored FAILURE result group when the policy permits it"), and authoring and validation offer a failing tier for assignment on the same condition.
So a relative check's non-keyword-named failure tier (for example "Botch") whose id a GM or import placed in a group's `checkOutcomeIds` never produces a success result, and under `never` it does not route at all.
- Resolution rules (applied per step/scope; "exactly one result group" is evaluated per step for multi-step recipes):
  1. Explicit tier assignment wins: when an outcome resolves to a routed-check outcome tier id — a success tier always, a failure-marked tier only where `craftingCheck.failureResultPolicy` permits results on failure — the result group listing that tier id in `checkOutcomeIds` is selected, as `disposition: 'success'` or `disposition: 'failure'` respectively.
     Where any result group in the scope lists a tier id and none lists the resolved tier, the outcome is `unrouted-tier` and no later rule applies.
  2. If `outcome` is a reserved failure keyword (`fail`, `failed`, `failure`, `f`, `miss`, `missed`, `m`, `nothing`, `none`, `whiff`, `whiffed`, `hazard`, `danger`, `complication`, `trap`, `oops`), execution takes the failure path.
  3. If the scope has exactly one result group and it lists no tier id, that single group is produced for any non-failure outcome (no mapping required).
  4. Otherwise, with multiple result groups, `outcome` must match exactly one `ResultGroup.name` under the same normalization.
  5. If multiple result groups are present and no result-group name matches, execution aborts with a crafting-system misconfiguration error (not a player failure outcome).
     For an instant (non-timed) step this is a zero-mutation abort: it happens BEFORE any consumption, so no ingredients, currency, or tools are consumed or broken, and the craft reports failure (never a player success with zero items).
     A resolved-but-unassigned outcome tier (`unrouted-tier`) is treated identically.
     Timed exception: a time-gated `routedByCheck` step consumes its inputs at START (the check outcome is unknowable until the gate matures), so a routing misconfiguration detected at FINISH cannot un-consume — it records a step FAILURE with no refund and still reports failure (never a false success with zero items), rather than a true zero-mutation abort.

#### Routed Tier Stepping

**Tier stepping** is a per-trigger EFFECT on the unified `checkBreakage.triggers[]` list (`tierStep`), not a check-wide policy.
It is available on every routed check — crafting, salvage AND gathering — in both the `relative` and `fixed` tier types, and it is not gated on the tool-breakage authority (unlike a trigger's `breakTools` effect).
It supersedes the retired `natStepping` boolean, which hard-coded the die (d20), the faces (1 and 20), the magnitude (±1) and the scope (relative crafting and salvage only); a persisted `natStepping: true` converts to an equivalent trigger pair on read (see `data-models`).

**One classifier.**
The whole post-roll resolution of a routed check — forced reroute, then tier stepping, then the recipe minimum-success-tier gate, in that order — is a SINGLE exported function (`classifyCheckTotal` in `src/systems/checkRouting.js`, re-exported by `checkRoll.js`), and `runFormulaRouted` and the prepared evaluator call it rather than restating it.
It takes the resolved anchor as `dc`, the check's `evaluation` for direction and multiply, and the settled `targetDelta`.
That is what makes the Checks Studio's per-outcome odds histogram incapable of disagreeing with a real roll: the histogram buckets each enumerated die face through the same function the engine resolves through, so "they cannot drift" is a property of the code rather than a promise (see `ui-system-studio` §Per-outcome odds histogram).
Any other consumer of routed classification consumes it the same way.

**One rolled formula.**
The same rule governs the INPUT to that classifier.
Two transforms stand between an authored formula and the one Foundry evaluates — the retired check-modifier placeholder is stripped, and the library contribution is placed by the check's evaluation (appended as terms under sum/over) — and both are a SINGLE exported derivation (`deriveCheckRoll`, which returns `{ formula, placement }` for a formula, actor, modifier context, `Roll`, evaluation and Tool contributions) rather than a composition each caller assembles.
`resolveRolledFormula` is its formula half, and it and `resolveCheckFormulaDisplay` take the evaluation as a fifth argument.
The roll path, the display resolver and the Checks Studio's odds enumerator all ask it for the formula, so a change to what the engine rolls moves the histogram with it.
The tool bonus is NOT part of that derivation: it is appended above the runner, by the engine on a real craft and by the preview arg-builder on a preview, and the runner appends none of its own.

**Two named tiers.**
The **rolled tier** is what relative-margin or fixed-range matching produced, after any forced reroute; it is what step CONDITIONS read.
The **final tier** is what remains after stepping; it is what routes to a result group, what the per-recipe minimum-success-tier gate judges, what tool-breakage conditions read, and whose `success` and `breakTools` apply.
A step condition asks about the tier the dice landed on, never about the tier the step produces, so the pass is a pure function of (rolled tier, triggers, roll) with no feedback edge — an `outcomeTier`-conditioned step cannot iterate and no evaluation order can leak into the result.
**Acknowledged limit:** stepping reads the rolled tier while tool breakage reads the final tier, so a single trigger carrying an `outcomeTier` condition, `breakTools: true` and a `tierStep` may step without breaking.

**The three modes.**
`target` names the tier id to land on; `up` and `down` move by `steps` tiers (an integer `>= 1`); `none` is inert.
Composition runs over every trigger whose condition matched and whose mode is not `none`.
Relative steps sum as signed integers (`Σ up.steps − Σ down.steps`), summation being the only commutative composition: two `up 1` triggers make `up 2`, and `up 1` plus `down 1` is a deliberate no-op rather than an order-dependent coin flip.
A `target` trigger is ELIGIBLE only when its `tierId` names a tier present in the ranked array in play; an ineligible target — a dangling id, or one naming the opposite disposition under a forced outcome — is discarded BEFORE the comparison rather than winning and then no-opping, and is not a runtime misconfiguration.
Among the eligible targets the one naming the LOWEST-ranked tier wins, which is order-independent and pessimistic (trigger array order is deliberately not load-bearing).
The winning target sets the base index and the net relative offset applies from there.

**Placement.**
Stepping is applied AFTER any forced reroute and BEFORE the fixed-only minimum-success-tier gate.
Forcing picks an extreme tier while a step is relative, so stepping first would be silently discarded; the gate asks whether the craft reached the recipe's minimum, so it must judge the final tier.
There is no forced-outcome bypass — the retired boolean was a check-wide policy the GM could not scope, whereas a `tierStep` is something the GM opted into on one trigger.

**Stepping is disposition-preserving.**
When a forced outcome is in play, the array in play is the ranked SUBSET of tiers whose `success` matches the forced disposition — the same subset the forced reroute selects from — and every index, "lowest-ranked" and the clamp are computed over that subset.
The forced disposition therefore stays authoritative and `data.success` can never disagree with the final tier's own `success`.
With NO forced outcome the array in play is the whole ranked tier list, and both `success` and `breakTools` follow the final tier across it — including a step that crosses from a succeeding tier onto a failing one, which is the retired boolean's pre-existing behaviour.

**Clamping.**
An out-of-range step clamps to the extremes of the array in play rather than no-opping, so `up 3` from the second-highest tier lands on the highest.
This clamp is explicitly unrelated to the **Relative tier clamp** above: `clampToNearest` decides WHETHER a tier matched at all, whereas the step clamp decides WHERE an out-of-range step lands, and the evidence field is named `stepClamped` so the two never read as one concept.

**Evidence.**
Only a REAL tier change records `data.tierStepApplied` evidence and produces the localized crafting or salvage chat note.
A fully clamped move and a cancelling `up 1` plus `down 1` both leave the rolled tier standing and emit nothing.
Gathering emits the same evidence from the shared runner but threads it to no chat surface.

**No match, no step.**
When no tier matched at all, nothing steps — `target` included — because a routed check that matched nothing is the deliberate "no route" path and a trigger must not conjure a tier there.
On a fixed check whose total falls outside every authored range this is the ordinary outcome; a GM wanting a floor for un-ranged totals authors a covering range, not a step.

**One ranking.**
One ranking rule decides which qualifying tier is best and which tier the clamp picks, and the tier order derived from it in exactly one place (`rankedRoutedOutcomes`) is shared by the forced reroute, the minimum-success-tier gate and the step pass, where "up" is always better.
A fixed range ranks by `start` and a multiply tier by its computed threshold, both in the check's direction; an additive relative tier ranks by its benefit-signed `dc`, which orders exactly as its threshold does in either direction.
An Otherwise tier ranks lowest, any other tier whose rank is not a finite number is dropped, and the FIRST authored tier is kept among equal ranks in both directions.
The minimum-success-tier gate consumes that ranking only to LOCATE the required tier and compares the final and required `start` VALUES as a meet in the check's direction, so two fixed tiers sharing a `start` compare equal and the craft passes.

### Validation

- At least one `IngredientSet`.
- At least one `ResultGroup`.
- **One result group → no mapping required:** a step with exactly one result group that lists no tier id needs no outcome/tier mapping; it is produced on any non-failure outcome and yields nothing on a failure keyword.
Outcome/tier mapping is required only when a step has multiple result groups or any of its groups lists a tier id (each offered success tier must then route to a group), and the `recipe-visibility` readiness warnings (`unroutedResultGroup`, `unproducedOutcomeTier`) do not fire for a single-result-group step in which no group lists a tier id.
- Reference integrity (always applies): `ResultGroup.name` values must be unique under trim-normalized, case-insensitive comparison, and may not be any reserved failure keyword.
- A missing routed crafting check (`craftingCheck.routed.rollFormula` unauthored) is an **unconditional system-level blocker** (`routedCheckNoFormula`), independent of any recipe — every recipe in this mode routes by the check, so no craft can resolve without it (see `recipe-visibility`).
A `routedByCheck` recipe is otherwise structurally valid regardless of the check configuration; the formula requirement is a system-level concern, not a per-recipe validation error.

## Progressive Mode

### Semantics

- Exactly one ingredient set and one result group.
- The result order is meaningful.
- Result entries carry no quantity: awarding spends the budget against each entry once, so the same `Component` may appear multiple times and repetition is how a recipe or a salvage config asks for more of a result.
Each awarded entry grants a single item (any legacy authored quantity is normalized to 1).
This governs **every** progressive award surface, crafting and salvage alike — the rule follows from the award loop, which charges one entry's `difficulty` and awards that one entry, so honouring a count would grant N items for the price of one.
The normalization is enforced at award time on both paths (`ResolutionModeService._resolveProgressive` for recipes, `CraftingEngine._resolveSalvageResultGroups` for salvage), never by a migration: `quantity` remains a stored, normalizer-clamped field and is simply inert in this mode.
The salvage scope is stated explicitly because it was read as recipe-only once and the salvage path shipped honouring the authored count.
- Each result references a `Component` with `difficulty >= 1`.
This `difficulty` IS the component's **progressive DC** — the field the GM component editor labels verbatim "This component's Progressive DC" — and it is stable, per-component authored data.
It is distinct from the progressive **check**, which has **no DC** of its own: the check produces the numeric budget (`value`), and each stage spends that budget against its component's progressive DC.
Player-facing progressive surfaces therefore show both per stage — the component's progressive DC (`DC N`) and the cumulative budget that reaches the stage (`Reach ≥N`).
- Check is mandatory and returns numeric `value`.
- A progressive check reads no target, so its target source is inert.
A summed roll-under (`sum/under`) progressive check refuses `progressive-under` before any roll, Tool roll or modifier pre-roll, because its total is spent as a budget that no target can grade; the refusal applies only to `product: 'sum'`.
The crafting and salvage progressive runners, gathering's progressive evaluation, both versioned descriptors and the prepared evaluator refuse it, and `runFormulaProgressive` refuses it again as a backstop; a gathering start answers it as a misconfigured task before anything is spent.
- Awarding evaluates ordered results using `awardMode`.
- **All result groups whose difficulty threshold is met or exceeded are awarded, not just the highest matching group.
This is the key distinction from the routed modes, which select exactly one result group.**

### Award Modes

Let `remaining = check.value` and `cost = result.component.difficulty`.

- `equal`: award result when `remaining >= cost`; then `remaining -= cost`.
  **Otherwise STOP**: the first stage the budget cannot afford ends the award, and every later stage is left unevaluated.
- `exceed`: award result when `remaining > cost`; then `remaining -= cost`.
  **Otherwise STOP**, on the same terms as `equal`.
  A stage whose cost EXACTLY equals `remaining` therefore stops an `exceed` award where `equal` would have awarded it.
- `partial`:
  - if `remaining >= cost`, award and decrement.
  - else if `remaining > 0`, award the current result (with only partial credit), set `remaining = 0`, stop.
  - else stop.

**All three modes STOP at the first unaffordable stage; none of them skips it and carries on.**
That is stated explicitly because it is the difference between "the player did not receive the later stages" and "the player nearly reached the next stage", and every consumer that classifies stages depends on it.
The one case that CONTINUES rather than stopping is an invalid cost (a `costFor` that is non-finite or below 1), and only under the `skip` policy; under the `fail` policy an invalid cost aborts the whole award as a misconfiguration.
An invalid cost is a GM authoring gap rather than a budget outcome, and it is reported separately for that reason.

### Award Loop Reporting

The award loop is the only place that knows WHY it stopped, so it REPORTS that rather than leaving each caller to re-derive it.
Alongside `awarded`, `remaining` and the misconfiguration `invalidResultId`, it returns three additive facts:

- `partialResult` — the `partial`-mode tail award, or `null`.
  **It is a MEMBER of `awarded`**, so "fully awarded" is `awarded` MINUS `partialResult`; a consumer reading "fully awarded = every member of `awarded`" classifies a partial-only component as both fully awarded and partial at once.
- `haltedResult` — the ONE stage that stopped the loop and was NOT awarded, or `null`.
  A partial tail award and a halt are MUTUALLY EXCLUSIVE, because the `partial` branch awards the tail and only THEN stops; under `partial` a resolution has a halted stage only when the budget reached zero exactly, or started at or below it.
  `haltedResult` is `null` when the budget covered the whole list, and `null` for an aborted `fail` resolution, which is a misconfiguration rather than a budget halt.
- `skippedResults` — every invalid-cost stage in the WHOLE ordered list, not merely in the prefix the loop visited before stopping, so a misconfigured stage sitting after the halt is reported as skipped rather than mistaken for a stage that was never reached.

These three are ADDITIVE: `awarded`, `remaining` and `invalidResultId` are unchanged, and every existing caller reads only those.
Re-deriving any of them in a caller is forbidden rather than merely discouraged.
The break index is not recoverable from `awarded` plus `remaining` once a skipped stage sits between the last award and the halt; and the salvage path does not zero the budget after a partial tail, so "was there a partial" is not inferable from `remaining` there either.
Re-derivation is what makes the crafting and salvage classifiers disagree about the same resolution.

Every progressive resolution PUBLISHES those facts to its engine as one flat, id-list-shaped record — `awardedResultIds`, `remaining`, `partialResultId`, `haltedResultId`, `skippedResultIds` — and the same five keys are published by all three activities, so a consumer learns one shape rather than one per activity.
It is published in full on every branch, including a resolution that awarded nothing: a consumer that reads five keys on one branch and two on another learns two shapes for one fact.
Gathering's "highest step only" (`gathering-and-harvesting/spec.md` § Award Modes) adds a sixth key, `metResultIds`, the steps the value covered that were not granted; `awardedResultIds` then holds the one granted step.
It is present only when that list is not empty, so every other resolution publishes the same five keys as before.

### Component Complications

A `Component` may carry GM-authored **complications** (`data-models/spec.md` § Component requirements 19-25) that fire when that component takes part in a progressive resolution.
Progressive mode is the only resolution mode that has stages, so it is the only mode that can fire one.
Gathering alone may switch this off per system, through `rules.progressiveComplications`.

#### The six stage buckets

Each stage in the ordered list lands in EXACTLY ONE bucket, and the partition is total.

| bucket | definition |
| --- | --- |
| `full` | in `awarded` and NOT `partialResult` |
| `partial` | `partialResult`, the `partial`-mode tail award, which is itself a member of `awarded` |
| `met` | in `metResults`: a step the value covered that gathering's highest step only did not grant |
| `halted` | `haltedResult`: the one stage that stopped the loop and was not awarded |
| `unreached` | every stage after the stop point — the halt, or the partial tail the loop stops on — which the loop never evaluated |
| `skipped` | a stage this classifier must not read as an outcome: an invalid cost, derived over the WHOLE ordered list rather than the visited prefix, OR a stage with no resolvable result id |

Classification order is load-bearing three times: the id-less test runs FIRST OF ALL, because a stage with no resolvable result id is in none of the id sets the other four tests consult and would otherwise fall out of the bottom of the chain; `skipped` is tested next so an invalid cost sitting after the stop point is never read as `unreached`; and `partial` is tested before `full` because the tail award is a member of `awarded`.

**A stage with no resolvable result id is `skipped`, and MUST NOT be `unreached`.**
The partition must be total, so an id-less stage has to land somewhere, and `skipped` is the one bucket that contributes to nothing.
`unreached` is the worst reading available: the award loop pushes a result into `awarded` whatever its id, and only the id set drops the id-less ones, so an id-less stage the loop DID award would classify as `unreached` and fire a `stageMissed` complication naming a component the player is holding.
The loop can and does award a result it cannot name; it is this classifier that cannot recognise it afterwards, and a complication must fail toward silence rather than toward accusing the player of a miss.
`_normalizeSalvageResult` mints an id for every salvage result, so no shipped path reaches this today — but this spec contemplates an id-less progressive result, so the branch is specified rather than left to fall through.

`met` is tested after `full` and before `halted`; it is never `unreached`, because the value did reach it, and no stage clause reads it, so a met step fires neither a "step awarded" nor a "step missed" complication.
`halted` and `unreached` stay DISTINCT even though the `stageMissed` clause below unions them, so a later change can offer "only the stage you nearly reached" without reopening this model, and so an output can say which of the two it was.

#### The per-entry facts

The unit is the RESULT ENTRY, not the component.
A component may legitimately appear several times in one ordered list, and each occurrence is evaluated on its OWN bucket, against nothing else.

| clause | matches when |
| --- | --- |
| `when.stageAwarded` | this entry is `full` |
| `when.stagePartial` | this entry is `partial` |
| `when.stageMissed` | this entry is `halted` OR `unreached` |
| `when.checkTrigger` | the NAMED trigger on the ACTIVE activity's progressive check block matched this check result |

An entry is in exactly one bucket, so at most one of the three stage clauses can match on it.
A component whose first entry was awarded and whose third was missed matches `stageAwarded` on the first and `stageMissed` on the third, and neither fact reaches the other entry: a `stageMissed` complication MUST NOT fire against an award the player received.
The `checkTrigger` and `rollCondition` clauses are per-resolution facts and read the same on every entry, which is what makes a trigger-only complication fire once per entry of the component that carries it.

`skipped` contributes to NOTHING: a GM misconfiguration is not a narrative outcome, and a skipped stage must never appear as one on any output.
That is total rather than clause-by-clause — a `skipped` entry fires nothing at all, including a complication whose only enabled clause is a trigger or a condition roll, because there is no award for the consequence to attach to.
An entry with no resolvable result id is `skipped` and so fires nothing, on the same rule.

`match: 'all'` requires every ENABLED clause; `match: 'any'` requires one; a complication with nothing enabled never fires.
A clause the GM did not enable is absent from the quantification rather than false, so `rollCondition.enabled: false` contributes nothing and can never make `all` unsatisfiable.
The `rollCondition` gate is settled by a live roll and FAILS CLOSED on every uncertainty — no dice engine, a non-finite total, an unparseable comparand, or a comparator the numeric table does not know.
Its comparand is resolved by SUBSTITUTING roll data without rolling, so a comparand that is itself a dice expression fails the gate closed rather than being re-rolled on every evaluation.

#### Once per result entry, never once per component

**A complication fires at most once per RESULT ENTRY per resolution**, deduplicated on `(result entry, complicationId)`.
A component listed five times whose complication matched on three of those entries fires three times, rolls its `1d6` three times, and reports three outcomes.

The reason is what repetition MEANS in a progressive result set.
An entry carries no quantity, so listing the iron ingot five times is the only way to ask for five ingots: each entry is its own award, spent for its own share of the budget, and won or missed on its own.
A player exercises that by reordering, and a GM mandates it by authoring, so a rule that fired once per component would silently charge one consequence for five awards — and would have to invent which of the five to blame it on.

Each firing NAMES the entry that produced it and reports THAT entry's bucket, which is now a direct read rather than a choice: the firing belongs to the entry it was evaluated on.
Without that name a player reading "you missed the iron ingot" against an output that also granted an iron ingot cannot reconcile the two.
There is no `(componentId, complicationId)` firing key anywhere in the runtime, and none may be reintroduced: the delivery de-duplication key (`recipes-and-steps/spec.md`) is `(resolutionId, resultId, complicationId)` and already distinguishes the occurrence.

The only surviving dedupe is WITHIN one entry: a component that authors the same complication id twice fires it once for that entry.

Fire order is the ordered stage list's own order: the order the run holds for crafting, the order captured onto the run at start for salvage, and the order captured on the run at start for gathering, else the authored order.
Firings are emitted in that entry order, and a component's several firings are therefore interleaved with other components' at the positions their entries occupy.

Evaluation and firing are ONE unit, and both readings below are normative on a player surface.
A component staged five times is FORECAST on all five, because a player reordering the list has to see, on each entry, what that entry could cost them.
It is MARKED on exactly the entries that fired — between none and all five — because the fired records name entries, one record per firing.
A surface that collapsed the forecast to one entry per component would hide the cost of the very reordering the list exists for, and one that marked a single occupancy of a component that fired on three would claim one `1d6` was rolled when three were.

Because a complication can now fire more than once in one resolution, an output listing fired complications MAY show the same complication more than once, and MUST NOT de-duplicate those rows: collapsing them under-reports what happened.
Repeated rows are told APART instead of merged.
Every player-facing fired-complication row therefore carries the STAGE POSITION of the entry that produced it: the 1-based place of that entry in the ordered stage list, counting every stage so the numbering keeps its gaps.
It is the same number, meaning the same thing, that a player-facing per-stage list numbers its rows by — the player's own arrangement for crafting, salvage and gathering — because a number that named a row the player cannot find would be worse than no number.

A row states that position when, and ONLY when, another row in the SAME rendered output would draw identically to it.
A complication that fired once is already unambiguous, and a position appended to it is noise.
"Draws identically" is decided over what the row actually renders, so two DIFFERENT complications a GM named and worded alike on one component are disambiguated on the same rule, and rows for different components never collide.
The decision belongs to the output that assembles the final row set, never to the resolution that produced one firing: the aggregate bulk card's rows come from many separate resolutions, none of which can see whether its row is about to collide.
A firing that carries no position — one recorded before positions existed — degrades to an unmarked row rather than to a stated non-number.

The GM-only card deliberately does NOT carry the position.
The number's referent is the run's ordered list, which that card does not draw, so on that surface it would be a number pointing at a list the reader cannot see; and it would add a fourth client-supplied claim to a relay payload specified as addressing-only (`recipes-and-steps/spec.md`).
Its rows are instead distinguished by the acting client's claimed bucket, by the GM-side effect roll, and by the macro outcome, each reported per firing.
The residual case is recorded rather than fixed: two firings of one `gmOnly` complication on one component that share a bucket, author no effect roll and name no macro still render as two identical GM rows, and the `resultId` the payload already carries is the field a future fix would render.

#### Documented consequences

These follow from the model above and are recorded rather than fixed.

- An `outcomeTier` trigger condition can NEVER match a progressive check, because a progressive roll produces a null outcome.
- A trigger condition reading the forced progressive value and one reading the raw roll total can disagree on the same roll.
- `when.stagePartial` can never match under `equal` or `exceed`, because neither mode produces a partial tail.
- Under `exceed`, a stage whose cost exactly equals `remaining` is `halted` where `equal` calls it `full`.
- A resolution the award loop aborted on an invalid cost under the `fail` policy fires NOTHING.

### Player Reorder

Progressive awarding spends the roll down an ordered list, so the order decides what the player actually receives.
Two distinct concepts govern it and MUST NOT be collapsed: the GM-authored **Result Order Permission** (on the aggregate, exported) and the per-user **Player Result Order** (runtime preference, never exported).

#### Result Order Permission (GM-authored)

- The permission lives on the entity whose results are being ordered, and nowhere else: `Recipe.allowPlayerResultReorder` for crafting, `Component.salvage.allowPlayerResultReorder` for salvage, and the gathering task's `allowPlayerResultReorder` for a Progressive gathering task.
- Both default to `true`.
- An absent key reads as `true`, so no migration seeds the field; only an explicit `false` pins the authored order.
- The retired system-level `craftingCheck.progressive.allowPlayerReorder` is gone from all three progressive check blocks (crafting, salvage, gathering).
- When the permission is `false` the authored order is authoritative and any stored player order is ignored.
- `Component.salvage.allowPlayerResultReorder` has its **first UI consumer**: the player Inventory tab's salvage panel (`ui-crafting-app` §Player Salvage Surface).
It was previously modelled, normalized, GM-authorable, captured onto every salvage run, and read at award time — with no surface that let a player exercise it, so the permission a GM set had no observable effect.

#### Player Result Order (per-user runtime state)

- The order is stored as a list of **result ids**, not indices, so it survives a GM editing the recipe.
- Keys are namespaced by scope: `recipe:<recipeId>`, `salvage:<systemId>:<componentId>` and `gathering:<systemId>:<taskId>`.
- The salvage key is system-qualified because component ids are not globally unique (copy-mode import preserves them), so a component-id-only key would let two systems' components share one order.
- The stale-preference sweep removes a `salvage:<systemId>:<componentId>` key only when that system no longer holds that component.
- It also keeps the legacy component-id-only `salvage:<componentId>` key while any system holds that component, and nothing reads or writes that form now.
- It removes a `gathering:<systemId>:<taskId>` key only when that system no longer holds that task, reading the whole gathering library, disabled and switched-off tasks included, and trying every `:` as the separator; a client whose library read fails removes none.
- One key per recipe, not per step.
- The order is a **standing preference**: it applies to every craft of that recipe until the player changes it, and is NOT a per-attempt gesture.
- It is stored per-user **within a world**, not per-account globally: the same player in a second world starts from the authored order.

#### Reconciliation contract

Reconciling a stored order against the authored list MUST satisfy all of the following.

- The result count is preserved exactly: reconciliation never drops a result, because the award loop spends budget down the list and a dropped result silently denies the player an award they were entitled to.
- Ids in the stored order that match no authored result are skipped.
- Authored results the stored order does not name are **tail-appended in authored order**, so an unranked stage can never displace a ranked one: a GM adding a stage cannot silently demote a player's ranked stage, and the new stage is awarded only if budget remains.
- A result with **no id** is never reorderable and always retains its authored position (it matches nothing and tail-appends).
- **Duplicate ids: first match wins.** The editor and `Recipe.validateStructure()` refuse a result id repeated within one recipe or step, so this applies only to stored data that predates the refusal.
  The second copy tail-appends rather than vanishing or doubling.
- An absent or empty stored order yields the authored list unchanged.

#### Cross-step id uniqueness (assumption)

- One flat id list reconciles every step of a multi-step progressive recipe.
- This is correct only while result ids are **unique across a recipe's steps**, which nothing enforces: uniqueness is required within one recipe or step (`data-models/spec.md`, `Recipe._validateResultGroups`), not across steps, and copy-mode import preserves result ids by design.
- A result id colliding across two steps therefore ranks independently in each.
- This is a recorded assumption, not a guarantee.

#### Which user's order is read

- **A versioned crafting run resolves in the order the run holds**, as of its last start or manual continue, so a re-order made while a stage waits is not seen until the next one.
The acting client sends its stored order with a start, a manual execute and a stage begin, at the one command seam every crafting command passes through; the one-call craft's execute leg sends none, because its start has just sent it.
The active GM's client checks the order against the recipe and keeps it on the run, written in the same run write as the stage's plan.
An omitted order keeps the order the run holds, a list replaces it, and an empty list ("Use GM's order") resets the run to the authored order.
A list that names no result the recipe has is treated as omitted; otherwise only the recipe's result ids are kept, each once, so the kept list is never longer than the recipe's own.
A continue pressed by a GM on a run another user started sends no order and the GM's side ignores one it carries, so the run keeps that user's order; any owner of the actor who is not a GM may replace it.
A stage resolved by world time sends no order, and the GM's side ignores one sent with it.
An alchemy brew sends no order: its start names no recipe, and alchemy has no progressive award.
The permission is the stricter of the run's accepted terms and the live recipe, read at resolve time: while either forbids re-ordering the held order is kept but ignored.
A versioned run with accepted terms that holds no order, one made before runs held it included, resolves and previews in the authored order on every client.
- **A legacy crafting run, and a craft that keeps no run, reads the order of the EXECUTING user live, at resolve time** — not the actor owner's.
- A Craft pressed in the crafting window first lands the player's pending order write, a move inside its debounce or a reset still being written, so the start or continue sends the order the player just set; a refused write, already reverted and announced, crafts nothing, as salvage and gathering start nothing.
- **Salvage reads the order captured on its run record at start**, never from settings.
- This asymmetry is deliberate and load-bearing, not drift.
A world-time-resumed salvage is driven by the synced `updateWorldTime` hook, which fires on every client with no ownership filter, so whichever client wins the race executes the resume.
Capturing the order at start makes the executing user irrelevant, which makes that class of defect structurally unreachable on the salvage path rather than merely documented.
- A salvage with **no run record uses the authored order**, and there is deliberately **no settings fallback**; adding one would reintroduce the executing-user read the capture exists to prevent.
- Salvage gates on the permission at **read time, not capture time**, so a GM toggling the permission off mid-run takes effect on that run's award.
The captured order is retained but ignored.
- The player-facing salvage surface writes only the **standing preference** under `salvage:<systemId>:<componentId>` and relies on the existing run-record capture; it MUST NOT thread an order into the salvage call.
The "no settings fallback" rule above is unaffected by that surface existing and MUST NOT be relaxed.
- A pending debounced order write MUST be **flushed before a salvage run starts**: the capture happens once, at start, so a run begun inside the debounce window captures the **stale** order.
- **Gathering reads the order the starting client sent with its start request and the GM stored on the run's start snapshot.**
The active GM executes every gathering start, so the order travels with the request rather than being read from the GM's settings, and a start without one uses the authored order, with no settings fallback.
The starting client flushes its pending order write first.
The permission is read from the snapshot, as every gathering rule is, so turning it off mid-run does not change that run.
Two clients of one user can overwrite each other's stored order, as recipe keys can; this is a recorded limit.

### Validation

- Exactly one `IngredientSet`.
- Exactly one `ResultGroup`.
- The result group contains ordered results.
- Every referenced `Component` has `difficulty >= 1`.
- `CraftingSystem.craftingCheck.progressive.rollFormula` must be authored: the progressive check is required, and the engine rolls that formula to produce the numeric `value` the awarding spends against result difficulties.
- With no authored progressive roll formula the attempt fails loudly (the required-check guard aborts with zero mutation); this surfaces as a system-level blocker, not a per-recipe validation error.

## Alchemy Mode

### Semantics

- Player submits ingredient combinations directly instead of selecting a visible recipe.
- Recipe visibility is **reveal-not-gate** (see `recipe-visibility/spec.md`): the system's `visibilityMode` selects which source REVEALS a recipe in a non-GM's Known list (`item` = a held book/scroll, `knowledge` = learned, Manual/`restricted` = a per-recipe access grant, `global` = brew-discovery), with brew-discovery unioned across all modes; brewing is NEVER gated by visibility (a matched ingredient signature is the sole brew gate, so a non-GM alchemy recipe is always `craftable`). `learnOnCraft` governs only whether a matched brew records the brew-discovery reveal, never craftability.
- An alchemy recipe always has EXACTLY ONE ingredient set and is never routed by ingredients.
- Result-group selection and check-ness are driven by the SYSTEM-level `alchemy.checkMode` (`none` | `simple` | `tiered`), NOT a per-recipe `resultSelection.provider` (retired; this supersedes the earlier "alchemy check optional" behaviour):
  - **None** — one ingredient set + one result group, no check; a matched brew always succeeds and produces that group.
  - **Simple** — the mandatory shared `craftingCheck.simple` pass/fail check (cannot be disabled).
Pass → the success result group; fail → the reserved `role: 'failure'` result group (produced only when non-empty; a matched fail is a genuine outcome, not a fizzle).
In the engine's immediate and timed alchemy reply (the legacy reply), a matched fail that awarded at least one result replies `disposition: 'produced-on-failure'`; one that awarded nothing — the failure group absent, empty, or not permitted by the failure-result policy — replies `disposition: 'failed'`, which `classifyBrewReply` reads as `check-failed`.
A version-1 reply is always `failed` and reads its awards from its created results.
The failure group's absence is tolerated (a settings-only None→Simple flip runs no recipe migration).
This reserved failure-group mechanism is **shared** with plain `simple` resolution mode (see §Simple Mode), which mirrors the same none/simple path; `role: 'failure'` is not alchemy-only.
  - **Tiered** — behaves EXACTLY like `routedByCheck`: the mandatory `craftingCheck.routed` check (cannot be disabled) routes each success outcome to its assigned `ResultGroup` via `checkOutcomeIds`; a failed routed check fizzles before result creation.
Tiered has NO `role: 'failure'` group.
- Multi-step recipes are not supported.
- `consumeOnFail` defaults to true; a matched Simple fail consumes via `alchemy.consumeOnFail`, consistent with a no-match fizzle (NOT the crafting-check consumption policy).
- An alchemy recipe MAY carry a time requirement, in which case the brew is TWO-PHASE: START consumes the submission and arms the world-time gate; FINISH runs the check and produces.
A matured FINISH resolves through the SAME alchemy tail as an immediate brew — brew-discovery (`learnRecipeOnCraft`) and the reserved `role: 'failure'` group on a matched Simple failure — and both are keyed on the RECIPE'S OWN SYSTEM, never on a per-call submission flag.
The brew resumes through `advanceCraftingRun`, which knows only the run, so an `isAlchemyAttempt`-style option cannot reach it; gating on one silently dropped every matured brew's discovery and degraded its Simple failure to a generic fizzle.

### Signature Resolution

- Matching is based on satisfiable signatures from the single ingredient set's groups/options (the multi-group loop degenerates to one set).
- A submitted item's component identity is resolved **exactly once**, scoped by the crafting system's id (`systemId`), durable-flag-first, through the shared list-aware Component Item Matching resolver defined in the `data-models` spec.
Every SIGNATURE/BUCKETING surface that attributes a submitted item to a component — the workbench owned-components palette, the submission collector, signature matching, and the fizzle dead-end multiset — MUST **consume that single attribution**; none may independently re-derive a submission's component from raw source references after it has been bucketed.
The downstream CRAFTABILITY surfaces (the craftability ingredient and essence checks, ingredient selection for consumption, and the essence context built for result effect transfer and property macros) re-derive a submission's component from raw items, but MUST do so through the IDENTICAL tier-4-aware resolver the bucketing surfaces used, so they land on the same component by construction — this is consistent with, not in conflict with, the consume-once rule above (which governs only the bucketing surfaces).
This preserves the existing exclusivity rule (a `roles[systemId].componentId = B` item carrying `_stats.duplicateSource = A.uuid` resolves to B, never A) and the raw source-reference fall-through (load-bearing for unstamped items, MUST NOT be weakened).
- A submitted item is attributed to exactly one component: when its `roles[systemId].componentId` (or the legacy scalar `componentId`) names a component in the system, it resolves exclusively to that component even if it carries a transitive `_stats.duplicateSource` pointing at a different component's source; when no claimed id names a known component, it resolves by the resolver's raw source-reference fall-through.
- A single submission contributes at most one unit to a group even when it matches two or more of that group's components.
- The raw source-reference fall-through remains load-bearing for unstamped (pre-durable-identity) items and MUST NOT be weakened.
- Alchemy craftability and essence attribution MUST resolve a submitted item to the same component the submission collector bucketed it to, including a submission resolvable solely by the bare top-level `registeredItemUuid` tier.
This parity spans the entire alchemy craft path — signature matching, the craftability ingredient and essence checks, ingredient selection for consumption, the essence context built for result effect transfer and property macros, and the timed (time-gated) START/FINISH twin — so a purely-tier-4 submission that matches a signature also passes craftability, is consumed, and contributes its component's essences to both success and reserved-failure crafted results.
An item's own `flags.fabricate.essences` still take precedence over any component-defined essences.
This alchemy-scoped resolution MUST NOT be pushed into the shared `findMatchingComponent`, `resolveComponentForItem`, or `getItemSourceReferences`; gathering, inventory, and standard crafting keep the narrower ladder unchanged, so the same tier-4-only item remains unrecognized in a standard (non-alchemy) craft.
- Alchemy essence attribution and standard-craft essence resolution **agree on one axis and still differ on another**, and the agreement must not be overstated as "the two matchers agree".
They agree that essence requirements share units **with each other**: alchemy credits every submitted unit's essences to every essence requirement, and standard craft resolves an ingredient set's essence options as one joint block over a shared draw (`data-models` §Essence-Alternative Consumption).
They still differ on whether a unit already claimed by a component/tag requirement contributes its essences: alchemy signature matching credits it (the whole submission is pooled with no draw-down, so extras count as essence contributors), while standard craft does not, because that unit has already been spent through the set's `remaining`/`ingredientLedger.commitItemPlan` ledger.
A version-1 brew's start then funds the matched set through that same ledger over the submitted units alone, so a claimed unit funds no essence requirement there, and a match the submission cannot fund that way is refused with nothing spent rather than fizzled.
The same Duskcrystal therefore satisfies `Radiant 2 + Shadow 1` in both paths, but a Duskcrystal consumed by a component/tag requirement contributes its essences only to alchemy signature matching, so a version-1 brew that needs it for both is refused at start.
- A group is satisfied only when one of its options has its required `Ingredient.quantity` met by the available submitted quantity matching that option's components; submitting fewer than the required quantity does NOT satisfy the group and yields a no-signature-match failure.
- Submitted quantity is counted per submission (one submission = one unit), not by reading an item's stack count at the configured stack-quantity path; the workbench is responsible for expanding a stack into one submission per unit, consistent with occurrence-based essence accumulation and submitted-ingredient consumption.
- The runtime matcher resolves a submission to the **most-specific matching set**, not the first authored match.
It collects EVERY enabled set whose every group is satisfied by the submission (superset-tolerant, `>= required`, extras consumed with the brew) and picks the unique maximum under a specificity partial order: set A is MORE SPECIFIC than B when a natural transversal of A also satisfies every group of B (A's required-group structure is a proper superset of B's — required-group containment, NOT units consumed) while no transversal of B satisfies A.
When no unique maximum exists — two incomparable co-matching sets (e.g. an over-submission satisfying both siblings `{S,V,E}` and `{S,V,R}`) — the runtime FAILS SAFE to a no-signature-match fizzle; it MUST NOT pick one by iteration order.
This is the runtime counterpart of the enable-time guard below and consumes the SAME domination predicate, so the two can never disagree about which set is more specific.
- Signature INSEPARABILITY is invalid across all recipes in the system.
Two ingredient sets are inseparable only when they are ambiguous in a way no added or different ingredient can ever resolve: a plausible submission of EACH set also satisfies the OTHER — the **symmetric** transversal condition.
A pair conflicts iff some **transversal** of one set — the natural "the ingredients each requirement calls for" craft, choosing one satisfying option per group and supplying exactly its required quantity of units — satisfies every group of the other set AND vice versa (BOTH directions).
The transversal is quantity-aware: a `quantity: N` option can supply up to `N` DISTINCT components.
Symmetric-transversal inseparability covers exactly: identical signatures; two single-group sets sharing a component that satisfies both (e.g. a `mithril` tagged both `rare` and `metal` for `{rare}` vs `{metal}`); and an OR-option set that fully shadows a narrower one.
A strict subset/superset pair (e.g. `{Water}` vs `{Water},{Herb}`, or a `{metal x2}` group vs its distinct `{iron},{gold}` components) is ONE-directional and is now ALLOWED — the runtime's most-specific pick brews the superset when the extra ingredient is present and the base when it is not.
Incomparable siblings (`{S,V,E}` vs `{S,V,R}`) satisfy neither direction and are ALLOWED; an ambiguous over-submission of both fizzles safely rather than brewing the wrong one.
Merely sharing a common base component (water, reagent, flask) is NOT inseparability when the sets are otherwise distinguishable (e.g. `{Water},{Herb}` vs `{Water},{Mineral}`).
- No-signature-match (a fizzle) is treated as a failed attempt: the player sees a specific failure message and the submitted ingredients are consumed (per `alchemy.consumeOnFail`).
Learning is never granted by a fizzle.
- The matched-but-unroutable **misconfiguration** path applies to **Tiered only** (None/Simple do not route by name): the craft aborts with ZERO mutation BEFORE any consumption (no ingredients, currency, or tools consumed or broken), reports failure (never a player success with zero items), and returns actionable GM diagnostics.
The reserved-keyword "nothing" rule must not collide with Simple's producing failure group.

### Alchemy UI Interaction Model

#### Component Palette

- Grid of all components in selected alchemy system owned by component source actor(s).
- Shows: image, name, available quantity (inventory minus workbench count).
- Zero-quantity components remain visible but visually distinguished.
- Left-click: add one to workbench (decrement palette quantity).
- Right-click: remove one from workbench (increment palette quantity), only if component is in workbench.
- Drag-drop from external sources remains supported.

#### The Workbench

- Session-scoped working set displayed as compact grid with quantity badges (e.g., "Iron Ore x3").
- Each unique component appears once; adding increments the badge count.
- Supports: add from palette, remove (right-click or direct action), clear all, submit.
- Submit triggers signature matching per existing Signature Resolution rules.
- On submit, a quantity badge of N contributes N unit submissions (one per unit), so occurrence-based signature matching and consumption observe the displayed quantity.

#### Workbench Status Model (five modes)

- The bench drives a five-mode status model that governs the status pill, the Produces panel, and the Brew affordance: `empty`; `assembling` (the bench is a strict subset of a selected known recipe's signature); `ready` (the bench matches a known signature — superset-tolerant and resolved to the same MOST-SPECIFIC pick as the engine, so a bench that CONTAINS one known concrete while being a superset of another does not read a false `ready` for the smaller, and a non-unique maximum reads no confident `ready`); `untried` (the bench matches no known recipe AND is not a remembered fizzle); `no-reaction` (the bench matches no known recipe AND IS a remembered fizzle).
- The projected revealed-recipe **signature summary** must be rich enough to display alternatives, per-option quantities, and set-level essence requirements (an alchemy recipe now carries exactly one ingredient set, so multi-set richness no longer applies).
- **Client mode is advisory; the engine is authoritative on brew.** The client resolves TWO signature shapes: a concrete plain-component multiset AND an essence-only requirement (via a projected `essenceRequirement`, using `>=` matching that mirrors the engine's `_matchAlchemySignature`).
It fails safe to `untried` for everything else — alternatives (multi-option groups), tag-based requirements, and mixed group+essence sets (`AlchemyListingBuilder._essenceRequirement` deliberately returns null for those) — and NEVER emits a false `ready`/`assembling`.
- **Brew-result banner status enum.** A brew reports one of nine banner states, styled distinctly: `success` (a passed brew produced its success result set); `tiered-tier` (a passed Tiered brew produced its outcome-tier result set); `produced-on-failure` (a matched brew FAILED its check and produced results — styled with the warning tone, NEVER success-green, and composing with a discovery); `check-failed` (the check ran and failed with nothing produced, styled with the warning tone); `brewing` (a time-gated brew that STARTED and waits on world time; styled informationally, never as a failure, and composing with a discovery); `started` (a brew that started and that the call did not resolve, waiting in the Journal for its check or choices; styled informationally); `interrupted` (a brew whose execute was cancelled or refused after its start; styled with the warning tone); `no-match-fizzle` (a reply with `disposition: 'no-match'`, and nothing else); `refused` (anything else, its localized reason both banner and toast).
`brewing` is identified by the legacy `disposition: 'timed-start'` or by a successful reply whose run status is `waitingTime`.
`started` is a successful reply still `disposition: 'started'` or whose run is `inProgress`, and `interrupted` is an unsuccessful reply that carries the started run, because version-1 runs spend at start.
Both tell the player the ingredients are used and the brew is in the Journal.
Such a reply clears the bench and reloads, and never reads as a refusal that claims nothing was consumed.
A refused execute after the start toasts the fixed interrupted sentence rather than its reason, whose wording may claim nothing was consumed; a cancelled one, or one whose bought-dice warning was already raised, raises nothing.
A brew that throws keeps the bench, reloads the listing, and words its banner and toast without any claim about consumption.
A reply whose check was kept secret from the player names no outcome, so it is read from where its run ended: `succeeded` is `success` and `failed` is `check-failed`, with no refusal toast.
A version-1 `failed` reply that created results is `produced-on-failure`.
A `simple`/`tiered` learned recipe carries a "check gates this outcome" hint; the reserved failure-group result is NEVER surfaced to the player Produces panel (leak invariant).
The same caveat applies to select-to-load auto-fill.
- **Hidden dead-end rule.** Non-revealed recipes and never-tried dead-ends BOTH present as `untried`.
The player projection exposes only revealed recipes plus the **count** of non-revealed recipes; no status text, Produces panel, or styling leaks the existence, result, or signature of a non-revealed recipe.
- **Per-character x system tried-dead-end memory.** `Actor.flags.fabricate.alchemyDeadEnds` is an append-only, deduped array of canonical `componentId:qty|...` keys per system, written on a fizzled brew only when `alchemy.showAttemptHistoryToPlayers === true`.
It is the ONLY thing that flips `untried` -> `no-reaction`; it grants no visibility (a fizzle matches no enabled recipe) and is consumed solely by the client status model.

#### Alchemy System Selection

- Required when multiple alchemy-mode (crafting) systems exist: a chooser presents one card per system (icon, name, `N known . M total`, blurb, Enter).
- A "Switch" affordance returns to the chooser and resets the per-selection workbench state (bench, selection, last-brew, search); it is shown only when more than one alchemy system exists.
- Selector shows only `resolutionMode === "alchemy"` systems and determines which components appear in the palette.
- Auto-enters when exactly one alchemy system exists.
- Persisted in the `fabricate.lastAlchemySystem` client setting (like `lastCraftingActor` and `lastComponentSources`).
Canonical text uses "alchemy (crafting) system"; "discipline" is reserved for player-facing copy only.

#### Discovered Recipes Panel

- Panel is always visible, even when no recipes have been revealed yet.
- Shows an encouraging empty state message (e.g., "No recipes revealed yet — learn or brew recipes to reveal them here").
- Once recipes are revealed, the empty state is replaced by the searchable list.
- Selecting a known recipe **auto-loads** its signature onto the bench (auto-fill is a selection side effect, not a separate per-recipe button), scoped to recipes reducible to a concrete plain-component multiset.
- The "Craftable only" filter is DEFERRED this iteration.

#### Tab Feature Scope

- Includes: component inventory, workbench, and the known-recipes list.
- Recorded run/attempt **history stays a Journal concern** — the tab has NO history panel and NO active-runs surface.
Its only local memory is the internal fizzle dead-end set (which is not run history).
- Excludes: shopping list, recipe browsing, favourites.
- This is a deliberate narrowing from the earlier "active runs, history" scope.

### Validation

- `features.multiStepRecipes` is always `false` in `alchemy`: the system normalizer clamps it, a legacy alias included.
  Leaving `alchemy` leaves it off.
  Crafting Settings and System Overview show the Multi-step switch as Locked off while the saved mode is `alchemy`.
  An alchemy recipe must have no explicit steps.
- Exactly one `IngredientSet` (alchemy is never routed by ingredients).
- Result-group cardinality is per `alchemy.checkMode`:
  - **None / Simple** — exactly one SUCCESS group (`role !== 'failure'`).
Simple additionally tolerates the reserved `role: 'failure'` group, whose ABSENCE is permitted (a settings-only None→Simple flip runs no recipe migration).
  - **Tiered** — at least one result group; reserved/duplicate `ResultGroup.name` integrity is enforced at the service level (`ResolutionModeService._validateRoutedGroupNames`, Tiered only), exactly like `routedByCheck`.
- A Simple- or Tiered-check-mode system requires an authored crafting-check roll formula (`craftingCheck.simple` for Simple, `craftingCheck.routed` for Tiered): a missing formula is an unconditional system-level blocker (`alchemyCheckNoFormula`) surfaced by `systemValidation`, not a per-recipe error.
The retired provider required/enum rules no longer apply.
- All recipes must satisfy alchemy-wide signature separability invariants; a signature collision — now narrowed to an INSEPARABLE (symmetric-transversal) pair, no longer a mere subset/superset — blocks save/import operations system-wide until resolved.
The gate evaluates a candidate as though its activation had already landed, whether or not the recipe is stored yet, so a create or an import that would introduce a collision is refused at that moment rather than at the next reconciliation (see `data-models/spec.md` §Alchemy Signature Uniqueness).

## Iterative Mode

### Iterative Mode Availability

- `RESOLUTION_MODES` (`src/systems/resolutionModeAvailability.js`) lists the six modes the normalizer accepts, and the admin store, `createSystem` and `updateSystem` accept any of them.
- Crafting Settings offers all six (`resolutionModeOptions.js`, `iterative` last), so a GM may select any.
- The admin store refuses, writing nothing, a token that is neither a mode nor a legacy alias (`modeChangeRefusal`); a legacy alias keeps today's path, and re-selecting the saved mode is a no-op that succeeds.
- `updateSystem` refuses a change into or out of `iterative` while the system has an active crafting run.
- The versioned run start and the step start run for a recipe in an `iterative` system.
- The legacy `craft`, the versioned execute, the stage check description and the immediate-execute probe still refuse it before any run, consumption, spend, roll or award, each with `Iterative recipes are worked one action at a time from the Journal.`
  A versioned start therefore never answers `canExecuteImmediately: true` for an iterative recipe, and each Iterative Attempt is its own `takeAction` command.
- `craftAlchemy` and the versioned alchemy start already refuse a system that is not in `alchemy` mode, and salvage keeps its own `salvageResolutionMode`.

### Iterative Expression Grammar and Field Profiles

- An iterative expression accepts the deterministic grammar plus `abs` of one argument, `min` and `max` of one or more, and `NdF` dice with an optional `x` and then an optional `kh` or `kl`.
  The shared deterministic expression never accepts them, and a default reader still refuses `abs(1)` and `2d6`.
- A dice count and a face count are integers of at least 1, and a count defaults to 1.
- `x` explodes on the maximum face unless a comparison is given.
  `xK` explodes on `K`, and `x>=K`, `x>K`, `x<=K` and `x<K` explode on that comparison.
  Each new die is checked in turn, and a term whose base dice come first draws its explosions in the order they are appended.
- `kh` and `kl` keep the highest or lowest results, a count defaults to 1, and a count above the results keeps them all.
  `x` placed after `kh` or `kl`, and every other dice form (`d%`, `dF`, `r`, `xo`, `cs`), is invalid.
- A dice term whose count exceeds 1000 refuses as `explode-limit` before any draw, as does a term whose results would pass 1000.
- A die source returns an integer from 1 to the face count, and any other value or a throw refuses as `roll-unavailable`.
- The reserved roots `@counter.<id>`, `@min.<id>`, `@max.<id>`, `@target.<id>`, `@status.<id>`, `@circumstance.<id>`, `@sessionCount` and `@check.value` resolve before actor roll data and are never shadowed by it.
  A reserved root ends at the first character that cannot continue it, so `@counter.heat-1` is the counter minus one.
  A reserved root in braces or with extra segments, and an unknown id under one, is an unresolved path.
- An unbounded side of `@min` or `@max`, and an absent `@target`, is an unresolved path.
- `@status.<id>` reads a Workpiece Status's stacks while it is active and 0 otherwise; an id the terms do not define is an unresolved path.
- `@circumstance.<id>` is 1 while that circumstance is in force and 0 otherwise, read from the circumstance list whether circumstances are on or off; an id the list does not hold is an unresolved path.
  Every field profile but the start formula reads it, so `@circumstance` in a start formula is `forbidden-root`.
  `@check.value` is the only check fact an expression reads, and any other check form is `forbidden-root`.
- Every other root reads actor roll data in the Foundry path mode, so a roll-data string such as "2d6" refuses as dice.
- Each expression field has a profile.
  A cost reads no dice and no `@check`.
  A start formula rolls its dice once, reads no `@counter`, `@sessionCount`, `@status` or `@check`, and reads `@min`, `@max` and `@target`.
  An effect reads everything, and an Action Adjustment reads no dice.
  A Status Duration (`duration`) reads dice and everything an effect reads, and an Every-session Effect amount (`everySession`) reads dice and every root but `@check`, so a check total never reaches an effect applied between sessions.
  The system's circumstance roll and a follower's roll (`circumstanceRoll`) roll their dice and read `@counter`, `@min`, `@max`, `@target`, `@status`, `@sessionCount` and `@circumstance` (the circumstance in force before the advance), against the state after the session and the status countdown, and never `@check`, because the roll happens between sessions.
- An evaluation returns the value with each dice term's faces, results and value, or one reason: `invalid`, `dice`, `forbidden-root`, `unresolved-path`, `non-finite`, `explode-limit` or `roll-unavailable`.
- An analysis needs no roll data and no dice.
  It reports the same syntax, profile and limit faults, the reserved roots and ids an expression reads, and whether an explosion could never stop.
- A counter's effective bounds are its own under `global`, the Counter Instance's over the counter's under `perRecipe`, and none under `none`.

### Iterative Attempt Resolution

- An Iterative Attempt is resolved by a pure, synchronous function of the step state, the action, the Step Terms, the actor roll data, the check summary and an injected die source.
  It never rolls the check, and it never mutates an input.
- Its phases run in a fixed order: preflight, check, costs, effects, clamp, terminal, every-session effects, reclamp, countdown and routing.
  Every extension phase exists as a no-op until its extension defines it.
- Preflight, costs and effects read the step state, including `sessionCount`, as it stood when the attempt began.
  The terminal check and later phases read the post-clamp draft, whose `sessionCount` already counts this Crafting Session.
- A `previousAction` rule reads the newest log entry before the attempt in preflight, costs and effects, and the current action from the terminal check on.
  An empty log matches no `previousAction` rule.
- Preflight refuses, with nothing spent and in this order, an unsupported version, an ended step, an invalid entry, a disallowed action, an unknown counter, an unmet character prerequisite, an unavailable action, an invalid cost amount and an unaffordable cost.
  An entry is invalid when `counterRuleFault`, `iterativeEntryFault`, `producedWhenLineFault` or `stepIdListFault` faults it, when an action, the step or a counter it uses holds a value outside its enum or a list kept as authored, or when a bound, target, start or state value is `null` or missing.
  An action whose `prerequisiteIds` is present and not a list is invalid, and an Action Adjustment the terms keep as authored refuses as an invalid entry with `{ entryId, kind: 'actionAdjustment' }`.
  An Action Adjustment with a `when` rule `counterRuleFault` faults refuses the same way, whether or not it would match the action, as an Every-session Effect's does.
  A state `statuses` that is not a list is invalid, as is a status row without an id `statusId`, with a `remaining` that is neither `null` nor a positive integer, or with `stacks` that is not a positive integer.
  A status the action's effects, rules or amounts, the step's rules, `producedWhen` lines or a state row names, and that the terms lack or keep as authored, refuses as an invalid entry with `{ entryId, kind: 'status' }`, and a terms `statuses` that is not a list holds no status.
  On a Crafting Session an Every-session Effect kept as authored, a `when` rule of one that does not parse, an `everySession` that is not a list, and a status an Every-session Effect tests or reads that the terms lack also refuse as an invalid entry, before any draw; a free action runs no Every-session Effect, so none of these refuse it.
- Preflight evaluates every cost amount before any check is prepared, and a negative amount refuses as an invalid expression, judged on the authored amount before any Action Adjustment.
  Each `needsEnough` cost refuses on its own when its counter holds less than its amount, so two costs on one counter are each checked alone.
  The refusal names the cost entry, its counter, the amount and the value the counter held, as `{ entryId, counterId, amount, value }`.
  A locked counter ignores every cost and effect aimed at it.
- The check summary is `null` exactly when the action has no check, and otherwise holds a success flag, an outcome id or `null`, and a finite value, or `null` with `landed: true` while the check in the run's accepted terms is off.
  Any other pairing refuses as a mismatched check, so a landed summary refuses while that check is on.
- Effects apply in authored order, `add` and `subtract` accumulate, and `set` replaces.
  An effect is skipped when its `when` fails, and on an attempt with no check summary it is also skipped when its `when` names a check fact or its amount reads `@check`.
  On a landed attempt, a `when.value` condition never holds, and an effect whose amount reads `@check` is skipped, drawing nothing; outcome-id and `success` conditions read the Landing Outcome, so a `combine: 'any'` effect whose other condition holds still applies.
- Every counter is then held to its effective bounds.
- A failed check is not terminal.
  The step ends in success only when it has at least one success rule and every success rule holds, and otherwise in failure when any failure rule holds.
- At a terminal the attempt records the outcome, its attempt number and the selected result group, with an explicit `null` when none matches.
- Dice are drawn in a fixed order: start formulas in Counter Instance order, then each instance's starting-counter contributions from the components that step's start consumes, then effects in authored order (counter amounts and Status Durations alike), then Every-session Effects in authored order, each amount's dice terms left to right, and each term's base dice before its explosions, then a rolled follower's roll and each circumstance roll.
  A skipped effect or Every-session Effect draws nothing, and a cost draws nothing.
- A refused attempt changes no counter, no attempt count and no session count.
  Its reasons are an unsupported version, an ended step, an invalid entry, a disallowed or unavailable action, an unknown counter, an unmet character prerequisite, an invalid expression, an unaffordable cost, a mismatched check and an unavailable die.
- An expression failure refuses as an invalid expression naming the entry and the failing reason, and an unavailable die refuses on its own naming the entry.
- A resolved attempt returns the next state, a log entry and the terminal.
  The next state holds exactly the persisted step-state keys, with its counters, statuses, attempt count, session count and terminal updated and every other key carried unchanged.
  The entry holds the attempt number, the session number (`null` for a free action), the action, the check summary, one total per effect that drew dice (a Status Duration's included), the paid and changed deltas, one `everySession` row per Every-session Effect that ran, one `statusChanges` row per status change, the circumstance record (§ Iterative Circumstances), and, only when an Action Adjustment applied, one `adjustments` row per adjusted cost or effect (§ Action Adjustments).
  Paid deltas are negative, a `set` delta is taken against the draft at that point, and both are recorded before the clamp, per counter in first-touch order with zeros omitted.
  The returned terminal also holds the rules that decided the end, as resolution judged them on the draft before the countdown phase: on a success, every success rule; on a failure, the first failure rule that holds.
  They are cloned from the step's rules.
  The next state's terminal never holds them.
- Start values resolve once per step start, in Counter Instance order, each clamped to its effective bounds, and again after its starting-counter contributions (`recipes-and-steps` § Starting-counter Contributions).
  Each is recorded with its formula value, one dice total per term and whether it was clamped, and a plain start records no formula value and no dice.
- The die source is injected, so the recipe editor's Preview resolves its step starts and Iterative Attempts through this resolution with a die drawn from its own seeded Mersenne Twister, mapped as the runtime source is.
  It never reads, replaces or reseeds `CONFIG.Dice.randomUniform` for those dice.
- The same seed, presses and check outcomes draw the same dice and reach the same states.

### Action Adjustments

- An Action Adjustment (GM label "Adjustment") applies to a cost or to a counter effect's amount when all hold: its `target` is the amount's kind (`cost`, an `add` effect's `increase` or a `subtract` effect's `reduction`); its `counterId` is `null` or the amount's counter; its `from` is `all`, a category the action holds (matched as below), or the action's id; and its `when` rules hold against the step state as it stood when the attempt began.
- A category `from` matches an action category that is the same name ignoring letter case and surrounding space, as the Crafting Action editor groups categories.
  So `Fire` matches `fire` and ` Fire `, but not `Fireball`.
  The match folds only when comparing, and never rewrites the stored `from` or the action's `categories`.
- Validation, the terms snapshot, Preflight, the recipe editor's Preview and the attempt all judge a category `from` by this one match.
- A workpiece already begun judges the adjustments its terms snapshot carries by this same match.
  The snapshot's membership is fixed when the workpiece begins and is never rewritten.
- A `set` effect, a Status Duration and an Every-session Effect are never adjusted, and a locked counter's costs and effects are skipped before any adjustment.
- Every matching `add` and `subtract` applies in authored order, then every matching `multiply` in authored order.
  When at least one adjustment applied the result is floored at 0; an amount no adjustment matches is unchanged, so a negative unadjusted effect amount keeps its sign.
- A cost is judged `negative-cost` on its authored amount before any adjustment, so a negative authored cost refuses whatever adjustment matches, and a positive cost an adjustment takes below 0 pays 0.
- A cost adjustment is evaluated under the `cost` profile, reading no dice and no `@check`, because costs are priced before the check.
  An increase or reduction adjustment is evaluated under the `actionAdjustment` profile with the attempt's check value; on an attempt with no check summary, or a landed one, an adjustment whose amount reads `@check` is skipped and draws nothing.
  Any other evaluation failure refuses as an invalid expression naming the adjustment.
- Preflight prices costs with their adjustments, so a card's cost reads what the attempt pays.
- The entry records `adjustments: [{ kind: 'cost' | 'effect', entryId, adjustmentIds }]`, one row per adjusted cost or effect in pricing order, with the applied ids in application order, and only when one applied; `kind` tells a cost id from an effect id, and compaction folds the rows away.

### Character Prerequisites on Actions

- An Iterative Attempt whose action names a Character Prerequisite the character fails, or one the terms snapshot does not resolve, refuses `prerequisite-unmet` with nothing spent, after `unknown-counter` and before `action-unavailable` and any Session Supply refusal; it is judged against live roll data.
- The refusal's detail is `{ actionId, prerequisiteIds }`: each failing id, then each id the terms do not resolve.
- The definitions are the terms snapshot's `prerequisites`, so a world edit or delete after the workpiece began changes nothing, and a snapshot with none fails every named id closed while an action naming none is unaffected.
- Live roll data is the actor's own `getRollData()` output, never a clone, so a pf2e-shaped `actor.`-rooted path resolves; the recipe editor's Preview passes it beside the copy its expressions read.
- Judging a prerequisite warns nothing, so drawing a card logs nothing; a gated card keeps its cost chips.

### Workpiece Statuses and Every-session Effects

- The status step applies and removes statuses in authored order with counter effects, judging each status effect's `when` against the state before the attempt, as any effect's is.
  A locked counter never affects a status effect, and an Action Adjustment never applies to a Status Duration.
- An apply evaluates its Status Duration under the `duration` profile and rounds it to the nearest integer, a half rounding up; a blank duration lasts until removed, and a duration below 1 applies nothing and adds no stack.
  An inactive status starts with one stack.
  An active one gains a stack up to its `maxStacks`, and keeps the longer of its remaining and the new duration, with until removed the longest.
- A remove deletes an active status, clearing every stack, and does nothing to an inactive one.
- Each apply, a re-apply at the stack cap included, and each remove or end appends a `statusChanges` row: an `applied` row carries the remaining and stacks after the change, and `removed` and `ended` rows the values the status held before it.
  The state's `statuses` keep their first-application order, and a re-apply keeps its position.
- The Every-session step runs only on a Crafting Session that did not end the step.
  It takes one snapshot of the post-effect, post-clamp draft as it begins, in which `@sessionCount` counts this session, the previous action is this action and statuses applied in this attempt are active, and every entry reads that snapshot, never a value an earlier entry wrote.
  Each entry in authored order is skipped, drawing nothing, when the step locks its counter or the recipe does not track it; otherwise its `when` rules are judged, its amount is evaluated under the `everySession` profile, and it is applied, `add` and `subtract` accumulating and `set` replacing.
  Each entry that runs appends `{ everySessionId, counterId, delta, rolled }`, with `rolled` the dice total or `null`, even when its delta is 0.
  An amount that fails at evaluation refuses the attempt as an effect's does, naming the Every-session Effect, with nothing spent.
- After the Every-session Effects, the attempt reclamps and judges the end again.
- The countdown step counts statuses down, by one, on every Crafting Session including the one that ends the step: each status with a numeric remaining that was not applied in this attempt loses one, and ends at 0.
  A free action counts nothing down.
- Routing reads the statuses the end was judged on, before the countdown.
- A later step starts with the statuses the previous step ended with, as its counters carry, and a first step starts with none.

### Iterative Check Slot

- An iterative system rolls `craftingCheck.routed`, and its `checkBreakage` is the routed slot's.
- `success` and `outcomeId` come from the matched Outcome Tier.
  Routing first clamps a relative miss to the least demanding Outcome Tier, as `routedByCheck` does, and a total that still matches no Outcome Tier gives `success: false` and `outcomeId: null`.
- `minSuccessOutcomeId`, `failureResultPolicy` and `breakToolsOnFail` are never read.
- An action's check is measured against its Action Difficulty: the recipe's override for that action, else the action's own pick of a difficulty tier or a custom value, else the recipe's Check tier, else the check's default.
  A difficulty tier is one of `craftingCheck.routed.tiers`, and a custom value is read from the field the check's evaluation reads: `successes` under a count, `adjustment` for a character-value target, else `dc`.
  A custom value for another field is a Dormant Override, ignored and never cleared, and an override whose `difficulty` is empty, or names no tier and holds no value for that field, forces the check's default.
  A `fixed`-type routed check reads no difficulty.
  The prepared check captures the difficulty when the attempt is described, so the take never re-resolves it; a custom value is described as the difficulty tier `iterative-action-difficulty`, named after the action.
- The Landing Outcome is the success Outcome Tier `iterative.check.landingOutcomeId` names, else, when it is unset, the least demanding success Outcome Tier by the check's worst-first ranking (the first authored success Outcome Tier when none can be ranked).
  An id naming no success Outcome Tier of the active outcome list, or a check with no success Outcome Tier, resolves no Landing Outcome.
- While the iterative check in the run's accepted terms is off, an action that rolls the check is not rolled: it lands on the Landing Outcome with `success: true` and no value, and an action with no check is unchanged.
  The switch is read from the accepted terms, never the live system, so a run begun with the check on keeps rolling after it is turned off.
- A landed attempt is not a checked attempt: it latches no `toolBreakOwed` and never promotes the step's evidence to `check`.

### Iterative Terminal Routing

- At a terminal outcome, the step's result groups are read in order, and the first with a `producedWhen` line for that outcome whose counter comparison holds, or that has none (any value), is selected.
- An empty rule list always holds, and nothing is selected when no line matches.
- A step with no result group selects nothing, and a recipe with explicit steps never reads its recipe-level `resultGroups` in its place; a non-final step so ended advances the run and awards nothing.
- A group with no `producedWhen` is never selected, and the failure group is selected only by its `producedWhen`, never by its role.
- A counter rule reads a counter value, the session count, the previous action or the current circumstance, and a rule that does not parse, or names a counter with no value, holds nothing.
  A circumstance rule holds when the current circumstance is (`in`) or is not (`notIn`) listed, so while there is none only `notIn` holds.
- The selected group settles exactly once, through one execution journal whose effects run in this order: `record-attempt`, `apply-tools` when the step has Tools, the versioned award effects (`award-results`, `award-rewards`) over the selected group only, `finalize-iterative-step`, `record-recipe-use` on a success, and `post-chat`.
  A success on a step with a Post-goal Rest instead ends its journal with `hold-rest` after `apply-tools`, and the effects from the award on settle when the rest has passed (`recipes-and-steps` § Post-goal Rest).
- No complication fires, because component complications are progressive-only.
- A terminal success advances the run to its next step, unstarted, or completes it `succeeded`, and records recipe use.
- A terminal failure ends the step and the run `failed`, keeps their inputs consumed, awards only a matching failure group, and never advances.
- A checked terminal attempt rolled in the public roll mode carries its check roll on the craft card.
  A visible roll in any other roll mode cannot ride the public card, so the requester posts it as its own message in that roll mode, and `takeCraftingAction`'s non-interactive default rolls `selfroll`.
  Either way the roll posts once.

### Iterative Circumstances

- While circumstances are on, every Iterative Step State holds the circumstance its next Crafting Session is worked in, and `null` when the step allows none.
- A step allows every listed circumstance under `mode: 'all'`, else the ones its `circumstanceIds` names, and step 1 always allows the start circumstance.
- Step 1 starts in the start circumstance.
  A later step keeps the circumstance the previous step ended in when it allows it, else takes the first allowed one in list order.
  No die is drawn at a step start.
- After a Crafting Session that does not end the step, the countdown phase advances the circumstance once the statuses have counted down:
  - When the current circumstance's follower is allowed, an always-follower is taken; otherwise the follower's roll is drawn and the follower taken when its total lies in the follower's range.
  - Otherwise the circumstance roll is drawn, and the first circumstance of the whole list whose range holds the total is taken when the step allows it.
    A hit the step disallows rolls again, up to 20 rolls, after which the current circumstance is kept.
    A total in no range keeps the current circumstance.
  - A range is inclusive at both ends, a `null` end is open, and a circumstance with no range is never rolled.
- A free action, a resting step and an attempt that ends its step keep the circumstance, and draw no circumstance die.
  The recipe editor's Preview cards resolve with the advance off, so building a card draws no circumstance die.
- Every follow and circumstance roll total is recorded on the attempt, in draw order, after the effect dice.
  A die that cannot answer refuses the attempt `roll-unavailable` with nothing spent; a roll that fails to evaluate refuses `expression-invalid`, naming `circumstanceRoll` for the circumstance roll and the circumstance's id for a follower's roll.
- The attempt's `circumstance` record is `{ id, checkBonus, rolls, nextId }`: the circumstance the session was worked in, the bonus its check applied, the totals, and the circumstance in force after the advance (equal to `id` when it kept the current), `null` only when no advance ran.
  It is `null` while circumstances are off or none is in force, and the next state's `circumstanceId` is `nextId`, else the current one.
- A checked attempt's crafting check takes the current circumstance's check bonus as a `circumstance` contribution placed as a Tool bonus is: appended to a sum/over formula as one term labelled `Circumstance`, never the authored label, on the target under sum/under, and in the pool or threshold of a count check.
  A bonus of 0 contributes nothing, and `@check.value` includes the bonus as it includes Tool bonuses.
  The bonus is captured when the check is described, and the recorded `checkBonus` is the one the prepared check applied; an action with no check, or one landed while the check is off, records 0.
- A circumstance rule holds when the current circumstance is (`in`) or is not (`notIn`) listed, wherever rules are read: availability, effect rules, success and failure.

### Iterative Validation

- Each iterative step has exactly one ingredient set (`stepIngredientSetCountExact`, raised with mode `iterative`), and the check is waived under `requireComplete: false`.
- The structural readiness codes are the recipe-scoped and library codes of `src/systems/iterative/iterativeReadiness.js`, evaluated only for an `iterative` system and added to the system-validation report.
- Recipe-scoped codes are `kind: 'recipe'` and `entityKind: 'recipe'`, `severity: 'critical'` and `blocks: 'enable'`:
  - `iterativeNoCounters`: the recipe has no Counter Instance.
  - `iterativeNoSuccessRule`: a step has no success rule, so it never succeeds vacuously.
  - `iterativeUnknownCounter`: a Counter Instance names no library counter, or a hidden or locked id or a rule names no Counter Instance.
  - `iterativeUnknownAction`: an allowed or `previousAction` id names no library action.
  - `iterativeNoAllowedActions`: a step's `actions.mode` is `only` and its `actionIds` is empty, so the step can't be worked.
  - `iterativeInvalidNumber`: a `null` start, `startFormula`, bound or target.
  - `iterativeBoundsInverted`: a `perRecipe` Counter Instance's effective `min` is above its effective `max`.
  - `iterativeStartOutOfBounds`: a Counter Instance's fixed `start` lies outside its effective minimum or maximum, as Effective Bounds defines them: the instance's bound over the counter's under `perRecipe`, the counter's bound only under `global`, and never under `none`.
    Only a present bound is judged, and it is not raised for a start formula, a `null` start or inverted bounds.
  - `iterativeInvalidRule`: a `CounterRule` kept as authored.
  - `iterativeInvalidEntry`: a `producedWhen` line kept as authored, or an `actions.mode` outside its enum.
  - `iterativeCheckUnavailable`: an allowed action has `check: 'roll'` and the routed crafting check has no active roll, while the live `iterative.check` is on.
  - `iterativeUnknownAction` also fires for an `actionDifficulty` override naming no library action, and `iterativeInvalidEntry` for a non-array `actionDifficulty` or an override `difficulty` kept as authored.
  - `iterativeUnknownDifficultyTier`: an override's `difficulty.tierId` names no difficulty tier of `craftingCheck.routed.tiers`, never an Outcome Tier.
  - `iterativeDifficultyInvalidForKind`: an override's custom `adjustment`, read while the check's evaluation reads an adjustment, is one the live `adjustmentKind` rejects, a multiplier at or below zero.
  - Neither difficulty code is raised under a `fixed`-type routed check, which reads no difficulty.
  - `iterativeMultiStepOff`: the recipe has explicit steps while `features.multiStepRecipes` is off.
  - `iterativeUnknownStatus`: a status rule in a step's success or failure rules names no library status.
  - `iterativeUnknownCounter` and `iterativeExpressionBoundUnset` also judge the amount of each Every-session Effect that parses and whose target the recipe tracks: a reserved root naming no Counter Instance, or a bound or target left unset, raises them as recipe issues.
  - `iterativeUnknownCircumstance`: a step's `circumstances` list or a circumstance rule names an id the circumstance list does not hold, on or off; an Action Adjustment's While rule raises it on the Action Adjustment (`entityKind: 'actionAdjustment'`).
  - `iterativeStepNoCircumstance`: while circumstances are on, a step after the first has an `only` list naming no listed circumstance.
  - `iterativeInvalidEntry` also fires for a step `circumstances` kept as authored, or whose `mode` is outside its enum.
- Two recipe-scoped codes are warnings with no `blocks`:
  - `iterativeSuccessLineOnFailureGroup`: an `end: 'success'` line on the `role: 'failure'` group.
  - `iterativeFinalStepProducesNothing`: no final-step group has an `end: 'success'` line.
  - `iterativeCircumstanceRuleWhileOff`: a step, Action Adjustment While or action rule reads circumstances while they are off; it is raised on the action for an availability or effect rule, and on the Action Adjustment for a While rule.
- Each recipe-scoped issue carries `stepId` and `stepIndex`: the id and zero-based position in `recipe.steps` of the explicit step whose configuration or result groups raise it.
  Both are `null` on a recipe with no explicit steps and on a recipe-wide issue.
  - The step-scoped codes are `iterativeNoSuccessRule`, `iterativeSuccessLineOnFailureGroup`, and a step's `iterativeInvalidEntry`, `iterativeUnknownAction`, `iterativeNoAllowedActions`, `iterativeUnknownCounter`, `iterativeInvalidRule`, `iterativeUnknownCircumstance` (from a step list or rule), `iterativeStepNoCircumstance` and `iterativeCircumstanceRuleWhileOff`.
    `iterativeFinalStepProducesNothing` is addressed to the final step.
  - `iterativeNoCounters`, `iterativeMultiStepOff`, `iterativeCheckUnavailable`, a Counter Instance's codes and the expression codes are recipe-wide.
  - A recipe raises one issue per code and step address, in first-raised order, with every step's configuration codes before any `producedWhen` code.
    A fault repeated in two steps is two issues, and the recipe-wide issues of one code are one.
  - A recipe-scoped issue whose fault is one Counter Instance or counter reference also carries `counterId` and `counterName`, and one whose fault is one action reference carries `actionId` and `actionName`.
    `counterId` belongs to `iterativeUnknownCounter`, `iterativeInvalidNumber`, `iterativeBoundsInverted`, `iterativeStartOutOfBounds` and `iterativeExpressionBoundUnset`, and `actionId` to `iterativeUnknownAction`, `iterativeCheckUnavailable`, `iterativeUnknownDifficultyTier` and `iterativeDifficultyInvalidForKind`; no other code carries an address, `iterativeNoAllowedActions` included.
    The name is the library label, else the stored id, and the address is the first-raised offender of that code and step address, so an issue names one offender at a time.
    Expression roots are read in counter, min, max, target order, and an offender with no readable id leaves the issue unaddressed.
  - Library issues carry neither `stepId`/`stepIndex` nor an address, and no severity, `blocks`, message, `nav` or issue count depends on an address.
- Library codes are `kind: 'system'` with no `blocks`, and `severity: 'critical'` unless their bullet says otherwise, named by the counter's or action's label, else its id.
  Each carries `entityKind: 'counter'`, `'action'`, `'status'` or `'everySession'` for the record it names:
  - `iterativeUnknownCounter`, `iterativeUnknownAction` and `iterativeInvalidRule` over availability rules, effect `when` rules, cost counters and effect targets.
  - `iterativeInvalidNumber`: a counter's `null` `min` or `max`.
  - `iterativeBoundsInverted`: a counter whose `min` is above its `max`, except under `limit: 'none'`, whose bounds are unread.
  - `iterativeInvalidEntry`: a cost, effect, material, material option, `availability`, `availability.rules`, `costs`, `effects`, `materials` or `difficulty` kept as authored, or a `check`, `limit` or `combine` outside its enum.
  - `iterativeUnknownDifficultyTier` and `iterativeDifficultyInvalidForKind`: an action's own `difficulty`, judged as a recipe override's is, but only while the action rolls, because a non-rolling action's difficulty is inert and a recipe override is judged whatever the action does.
  - `iterativeUnknownMaterial`: a material option that parses names a component outside the system's components, or a currency unit outside the world currency ladder.
    A component list or ladder that nothing supplies judges nothing.
  - `iterativeMaterialCurrencyOff`: a material has a currency option while the system's `requirements.currency.enabled` is off.
    It is critical when every option of one of the action's materials is currency, else a warning, and a currency option never covers while currency is off.
  - `iterativeActionCheckUnavailable`: a library action has `check: 'roll'` and the routed crafting check has no active roll, while the live `iterative.check` is on.
    It is raised on the action whether or not a recipe allows it.
  - `iterativeUnknownCheckOutcome`: an effect's `checkOutcomeIds` names an Outcome Tier the routed crafting check does not define.
  - `iterativeUnknownStatus`: a status effect's `statusId`, a status rule's `statusIds` in availability, effect `when` or every-session `when` rules, or an `@status.<id>` read in a cost, effect, Status Duration or Every-session Effect amount, names no library status.
  - `iterativeStatusNameInvalid`, a warning: a status has a blank label, or shares its trimmed, case-insensitive label with another status.
  - `iterativeInvalidEntry` also fires for a status or Every-session Effect kept as authored, and for a `statuses` or `everySession` that is not a list (`entityId: null`).
  - An Every-session Effect raises `iterativeUnknownCounter` when its target or a reserved root of its amount names no library counter, `iterativeInvalidRule`, `iterativeUnknownCounter`, `iterativeUnknownAction`, `iterativeUnknownStatus` and `iterativeUnknownCircumstance` over its `when` rules, and `iterativeCircumstanceRuleWhileOff` as a warning when a circumstance rule there reads circumstances while they are off, and `iterativeInvalidExpression` or `iterativeExplodeUnbounded` for its amount under the `everySession` profile, `@check` included.
    A Status Duration is judged under the `duration` profile as an effect amount is, and a blank one, which lasts until removed, is not judged.
  - `iterativeVersionUnsupported`: the library's `version` is above the build's, reported alone because the block cannot be read, with `entityKind: 'system'` and `entityId: null`.
  - `iterativeSessionSupplyInvalid`: a `sessionSupply` kept as authored (`data-models` CraftingSystem 37), with `entityKind: 'system'` and `entityId: null`.
    It refuses every new start of the system's recipes.
  - `iterativeCheckLandingUnknown`: the live `iterative.check` is off, a library action has `check: 'roll'`, and no Landing Outcome resolves, with `entityKind: 'system'` and `entityId: null`.
    It is not raised while the check is on or when no action rolls, and it refuses every new start of the system's recipes.
  - The circumstance codes carry `entityKind: 'circumstance'` and the circumstance's id, or `entityId: null` for the block, and are listed under the Sessions group.
    They are raised only while circumstances are on, except `iterativeCircumstancesInvalid`:
    - `iterativeCircumstancesInvalid`: the block or an entry kept as authored (`data-models` CraftingSystem 37); a warning while `enabled` is exactly `false`.
    - `iterativeCircumstancesEmpty`: the list is empty, raised alone.
    - `iterativeCircumstanceStartMissing`: `startId` names no listed circumstance.
    - `iterativeCircumstanceUnnamed`: a blank label; `iterativeCircumstanceNameRepeated`: a later label equal to an earlier one, case-insensitively.
    - `iterativeCircumstanceRollInvalid`: the roll, or a rolled follower's roll, fails the `circumstanceRoll` profile, explodes a die it can never leave, or reads a library counter, circumstance or Workpiece Status the library lacks.
    - `iterativeCircumstanceRangeInverted`: a range, or a rolled follower's range, whose `min` is above its `max`; `iterativeCircumstanceRangesOverlap`: a later range sharing a total with an earlier one.
    - `iterativeCircumstanceFollowerMissing`: a `next` names no listed circumstance.
    - Warnings: `iterativeCircumstanceRollGaps` when an exact `NdF ± k` roll can total a whole number no range holds; `iterativeCircumstanceUnreachable` for a range that holds no whole total of an exact roll; and `iterativeCircumstanceNeverChanges` when no circumstance has a range or a follower.
    An always-follower's roll and range are never judged, because they are never rolled.
- `counterRuleFault`, `iterativeEntryFault` and `producedWhenLineFault` judge every rule and entry, for the normalizers and the readiness codes alike.
- Expression codes judge every cost and effect amount, every start formula, every Action Adjustment amount and every Starting Counter Rule amount by the analysis the resolver's evaluator shares, so readiness and resolution agree on what parses.
  - `iterativeInvalidExpression`: a library cost or effect amount fails its profile, as a syntax fault, a die or `@check` in a cost, an unknown function, a forbidden root, a dice count past 1000, or a reserved root in braces or with extra segments.
    A recipe start formula that fails the start profile raises it as a recipe issue.
  - `iterativeExplodeUnbounded`: an amount or start formula explodes a die on a face it can never leave, which is `x` on a die of fewer than two faces or a comparison every face meets.
  - `iterativeUnknownCounter` also fires when a reserved root id names no library counter, and on a recipe when it names no Counter Instance on a step that allows the action or in a start formula.
  - `iterativeExpressionBoundUnset`: a recipe expression reads `@min`, `@max` or `@target` of a Counter Instance that leaves that side unbounded or unset.
  - `iterativeCheckFactWithoutCheck`: a `check: 'none'` action has an effect that reads `@check.value` or whose `when` names `checkOutcomeIds`, `success` or `value`.
  - `iterativeUnknownCircumstance`: an action's cost or effect amount, an Every-session Effect's amount, or an Action Adjustment's amount, reads `@circumstance.<id>` of an id the circumstance list does not hold, on the action, the effect or the adjustment; and `iterativeCircumstanceRuleWhileOff`, a warning, when such an amount reads `@circumstance` while circumstances are off.
  - While circumstances are on, the circumstance roll and each rolled follower's roll are judged on every recipe as its expressions are: a reserved root naming no Counter Instance raises `iterativeUnknownCounter`, and a bound or target left unset `iterativeExpressionBoundUnset`.
    The run's terms snapshot carries the library counters those rolls read.
- Action Adjustments (GM label "Adjustments"), Character Prerequisites and Starting Counter Rules (`data-models` CraftingSystem 37) raise:
  - `iterativeUnknownPrerequisite`: an action's or a recipe's `prerequisiteIds` names an id the live Character Prerequisite union (`resolveCharacterPrerequisiteLibrary`) lacks, on the action or the recipe.
    It is judged only when a character library store resolves; a recipe whose `prerequisiteIds` is present and not a list raises `iterativeInvalidEntry`.
  - `iterativeInvalidAdjustment`: an adjustment, or a rule of its `when`, kept as authored, with `entityKind: 'actionAdjustment'`.
  - `iterativeAdjustmentMatchesNothing`, a warning: no library action matches the adjustment's `from` (§ Action Adjustments) and holds a cost (`cost`), an `add` effect (`increase`) or a `subtract` effect (`reduction`) on its counter, any counter when `counterId` is `null`, or a `when` rule names a counter, action or status the library lacks.
  - `iterativeInvalidStartRule`: on each recipe a component option of which uses them, its override or its component's rules are not a list or hold a rule kept as authored, and on the library row (`entityKind: 'componentRule'`, named by the component's name where known, else its id) for the component's own.
    An alternative uses its component's rules, an override replaces them, and an empty override uses none.
  - A rule a recipe uses that names no library counter raises `iterativeUnknownCounter` on the recipe as a warning, because the rule contributes nothing at runtime and refuses no start, and a rule on a counter the recipe tracks has its amount judged as a start formula; a rule on a counter it does not track contributes nothing and is not judged.
  - An adjustment's amount is judged under the `cost` profile for a `cost` target, so a `@check` read is `iterativeInvalidExpression`, and under `actionAdjustment` otherwise; a reserved root naming no library counter raises `iterativeUnknownCounter` on it.
- A library warning has no `blocks`, and the other new codes follow their kind's severity and blocking above.
- `iterativeNoCounters` and `iterativeNoSuccessRule` form the derived "Needs iterative setup" tier (`needsIterativeSetup`), and no setup marker is persisted.
- Each code carries headless English from `ITERATIVE_READINESS_MESSAGES`, so no `message` equals its code.
- A new iterative run is refused, with nothing spent, while its recipe has a critical iterative readiness issue, while a critical library issue names a counter or action in the subset its terms snapshot would carry, while its system's iterative library version is unsupported, while its system's Session Supply policy is kept as authored, while its check is off with no Landing Outcome, while an Action Adjustment is kept as authored, or one whose `from` matches an action its steps allow has a critical issue, or while any critical circumstance issue stands, because one table serves every recipe.
  A critical Starting Counter Rule library row refuses no start by itself; each recipe using the rules raises its own.
  An active workpiece reads its terms snapshot, so no circumstance issue reaches it.
  An active workpiece keeps its free actions while the policy is unreadable.
  A critical Every-session Effect issue refuses every new start of the system's recipes when it is `iterativeInvalidEntry`, `iterativeInvalidRule`, `iterativeInvalidExpression`, `iterativeExplodeUnbounded`, `iterativeUnknownStatus` or `iterativeUnknownCircumstance`; its `iterativeUnknownCounter` stays critical but refuses no start, because the effect is skipped for a counter the recipe does not track.
  A critical status issue refuses a start only when an action the recipe's steps allow, a rule of its steps, a While rule of an Action Adjustment it carries, or an Every-session Effect applies, removes, tests or reads that status, and any status at all for a `statuses` kept as authored.
  `iterativeStatusNameInvalid` refuses nothing.
  `iterativeStartBlockers(issues, recipe, system)` answers exactly those issues, where a step allows every action unless its `actions.mode` is `'only'`.
  The refusal is `{ success: false, reason: 'iterative-not-ready', detail: { code, message } }` from the first blocker, with no top-level `message`, so the localized reason sentence shows.
- Recipe activation (enabling, bulk enabling and a strict create through `validateRecipeForActivation`) refuses an `iterative` recipe while it has a recipe-scoped issue with `blocks: 'enable'`, adding one `iterativeNotReady` activation issue whose `count` is their number; a library issue never blocks activation.
- An import never refuses a recipe for `iterativeNotReady` alone: `RecipeManager.importRecipes` and `CompendiumImporter.importFromPackData`, creating or overwriting, store it with `enabled: false`.

## Testing Requirements

- Unit tests per mode for cardinality and routing validation.
- Unit tests for mode-specific routed behavior (`routedByIngredients`, `routedByCheck`) and the alchemy check-mode matrix (`none`, `simple` pass/fail incl. the reserved failure-group path, `tiered`).
- Unit tests for reserved failure keyword handling and result-group name matching normalization.
- Unit tests for progressive award modes (`partial`, `equal`, `exceed`).
- Integration tests validating mode-specific behavior in full crafting flow.
- Integration tests for alchemy no-signature failure behavior (failure message + ingredient consumption).
- Integration tests for alchemy routing-mismatch misconfiguration behavior (error + no player-failure consumption).
- Integration tests for alchemy uniqueness blocking semantics in save/import workflows.
- A regression test asserts durable-flag-first, exclusive, bucket-once attribution by driving the **real end-to-end path** — the owned-components palette (`AlchemyListingBuilder`) → `submitAlchemyAttempt` → the collector (`resolveAlchemySubmissions`) → `craftAlchemy` (`_matchAlchemySignature` / dead-end multiset), NOT hand-built submissions or a hand-supplied `systemId`.
It asserts the palette's attribution, the collector's attribution, and the signature matcher all **agree** on component B (and the item is brewable, not dropped as `No ingredients`) for an item stamped `roles[systemId].componentId = B` carrying `_stats.duplicateSource = A.uuid` with no legacy scalar (A a distinct component in the recipe's set whose source ref genuinely overlaps the item's raw refs).
It MUST be RED against any systemId-blind or second-bucketing implementation and green after.
- A regression test asserts one-unit-per-group counting: a single submission that matches two or more of a group's components contributes exactly one unit to that group, not one per matched component.
