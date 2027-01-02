# Recipes and Steps

## Tool Eligibility and Check Bonuses

Every recipe and step resolves its required Tool ids against the Crafting System's canonical `system.tools` library.
An ingredient set contributes its own Tool ids only when the Crafting System uses `routedByIngredients` and the set has a non-blank authored name.
Recipe-wide Tools apply to every step, active step Tools apply to that step, and active ingredient-set Tools apply only when that set is selected.
Legacy recipe `toolBonusModes` data is ignored and omitted from canonical Recipe writes; Recipe data never owns Tool behavior.

An enabled Tool shared-prerequisite gate resolves every selected id against the WORLD character-prerequisite library and evaluates the resolved definitions with AND semantics.
Unlike the learning gate, it fails CLOSED: an id that resolves to nothing leaves the gate unpassed, so under `gateMode: "usability"` the tool is unusable and the attempt is blocked.
An unresolved selected id fails closed.
For an owned Tool, presence matching, prerequisite evaluation, and bonus-expression evaluation bind to the same matched Item's owning actor, so multiple actors cannot collectively satisfy one Tool.
A virtual-present Tool binds those evaluations to the primary acting or check actor.

A failed `usability` gate makes the Tool absent at recipe, step, ingredient-set, salvage, and gathering availability gates and uses the existing missing-Tool feedback.
A failed `bonus` gate preserves presence and suppresses only that Tool's numeric bonus.
Crafting and salvage evaluate every distinct enabled eligible Tool's bonus expression once and compose every finite non-zero value additively.
A versioned Journal crafting check applies the same bonuses: the issuing GM evaluates them once from the stage's validated Tools when preparing the check, the prepared descriptor retains the contributions, and the prompt and execution use that Tool-appended formula.
Under the active sum/over evaluation, the resulting non-zero terms are appended to simple, routed, progressive, and alchemy formulas with bracket/control characters removed from their Tool labels.
Under sum/over a dice-bearing Tool bonus appends only its numeric result, as before, and adds no roll evidence to the check's message, result or handoff.
Under any other evaluation each Tool's resolved benefit is routed to its target, threshold, or pool instead; an evaluated dice-bearing Tool bonus retains its actual roll evidence and is never rolled again.
Tools are prepared by the check's own normalized evaluation, and only after its target has resolved, because preparation rolls dice-bearing Tool bonuses.
The supplying actor, distinct-Tool deduplication, prerequisite gates, evaluation timing, and failure-to-zero behavior are the same in every evaluation.
A dice-bearing Tool bonus whose roll cannot be serialized aborts check preparation before its numeric benefit can be used.
If its evidence must be reconstructed before a main check rolls, failure likewise aborts before that roll.
An entitled handoff instead reports a failed chat post after GM execution, without rerolling or rolling back that check.
Apart from those evidence failures, a missing evaluator, thrown evaluation, non-finite result, or otherwise failed bonus evaluation contributes zero without aborting the attempt.
Gathering never applies numeric Tool bonuses.

## Purpose

Define recipe structure, step execution lifecycle, and recipe-run behaviour.
This spec does not redefine mode semantics; mode-specific resolution is defined in `resolution-modes/spec.md`.

## Recipe Structure

- Recipes belong to exactly one crafting system.
- If `features.multiStepRecipes === false`, a recipe behaves as one implicit step backed by recipe-level fields.
- If `features.multiStepRecipes === true`, a recipe has explicit ordered `steps` and must keep at least one step.

### Multi-Step Recipe Field Precedence

When `features.multiStepRecipes === true` and `recipe.steps.length > 0`, the recipe is an **explicit multi-step recipe**.
The following rules apply:

- Recipe-level `ingredientSets` and `resultGroups` MAY be empty arrays or absent entirely.
- Runtime resolution MUST use the active step's fields: `ingredientSets`, `resultGroups`, `toolIds`, and `timeRequirement`.
- Recipe-level fields serve as fallback ONLY for implicit single-step recipes (where `steps` is empty and the recipe-level fields form one implicit step).
- Step-level fields always take priority.
Recipe-level fields are never merged into or combined with step-level fields.
- Recipe-level `toolIds` defined outside any step are additive: they apply to every step in addition to each step's own `toolIds`.

### Validation Contracts

Validation rules differ between single-step and explicit multi-step recipes:

**Single-step (implicit) contract** (`steps` is empty):

- Recipe-level `ingredientSets` MUST have at least one entry.
- Recipe-level `resultGroups` MUST have at least one entry.
- Recipe-level fields define the single implicit step.

**Explicit multi-step contract** (`steps.length > 0`):

- `steps` array MUST have at least one entry.
- Each step MUST have at least one `ingredientSet` with at least one `ingredientGroup`.
- Each step MUST have at least one `resultGroup`, except a step before the last of a recipe in an `iterative` system, which MAY have none and produces nothing when it ends.
  It MAY still author groups, which are selected by `producedWhen`.
`Recipe.validate({ iterative: true })`, the Manager's `hasResultGroup` check and its `noResultGroup` issue, and the system validation report apply this rule through one predicate, `resultGroupRequired` (`src/models/iterativeStepConfig.js`), so the editor, the report and the start gate agree.
Every non-`failure` result group on the **terminal** step MUST contain at least one result.
A result group on any earlier step MAY be empty, so an intermediate step can cost time, materials and a check while producing nothing; the run advances through it and awards nothing.
Progressive mode is the exception: every step's single ordered result group MUST be non-empty (`resolution-modes/spec.md`, `stepRequiresOrderedResults`), because a stage is defined by what it awards.
- Recipe-level `ingredientSets` and `resultGroups` are NOT validated and MAY be empty or absent.
- Recipe-level `resultGroups` requirement is waived when explicit steps are present.

**Authoring incomplete-shell contract** (GM authoring path):

- The single-step and multi-step completeness rules above (at least one ingredient set / result group / ordered result) are the *craftability* contract enforced by `Recipe.validate()`.
- The GM authoring path MAY persist a structurally consistent recipe that does not yet satisfy completeness — an *incomplete shell* (e.g. created by "+ New recipe" then edited for identity only).
Persistence gates on structural validity (`Recipe.validateStructure()`) only; structural-integrity errors still block persistence.
- A shell is NOT craftable: `CraftingEngine.craft()` rejects it with the completeness error from `Recipe.validate()` — the load-bearing gate for every incomplete shape, including a shell that has ingredient sets but no result groups. `RecipeManager.evaluateCraftability` additionally returns `canCraft: false` for shells with no ingredient sets (its empty-ingredient-set guard), but that guard alone does not catch a shell whose only gap is missing result groups; `craft()`'s `Recipe.validate()` does.
Completing the recipe (adding the missing ingredient sets/result groups) is what makes it craftable.
- Incompleteness is *derived* from the recipe's structure, not stored: an implicit recipe is incomplete when it has no ingredient sets or no result groups; an explicit multi-step recipe is incomplete when any step is missing an ingredient set or a result group it requires.
A step whose result group is EMPTY is not an incomplete shell — it HAS a result group — so `validateStructure()` never reports it, and `validate()` reports `resultGroupEmpty` for it only on the terminal step.

## Step Structure

Each step can define:

- `ingredientSets`
- `resultGroups`
- optional `timeRequirement`

## Ingredient and Tool Semantics

- A recipe/step is craftable when at least one `IngredientSet` is satisfied (OR across sets).
- Within an `IngredientSet`, all `ingredientGroups` must be satisfied (AND across groups).
- Within an `IngredientGroup`, any one option in `options` satisfies the group (OR within group).
- **Order-independence (the user-facing guarantee):** an ingredient set is satisfiable iff there EXISTS an assignment of items to its AND-groups that satisfies every group (one option each, respecting per-option quantity and the shared no-double-count ledger, and, when the caller supplies a currency-spends predicate, whose currency spends the crafting actor can afford together (`data-models` §Currency-Alternative Spend clause 2)).
The resolver finds such an assignment whenever one exists — including reassigning a dual-purpose item (one that could satisfy more than one group) away from the group that would strand another — so craftability does NOT depend on inventory or group iteration order.
- **Items strictly beat currency (the ordering MECHANISM):** a currency option is chosen for a group only when no item/essence assignment across the set can satisfy that group; currency options (free — no ledger draw) are considered only after every item/essence branch is exhausted.
This guarantee is **preserved** under essence-block resolution and is restated here because block resolution puts it squarely in play: moving every essence option out of its group's in-place branches into a single last-placed node moves it after the other item branches, never after currency.
A group authored `[essence, currency]` therefore still tries the block branch before any currency option, and a block that cannot fund must backtrack into that group's currency option rather than stranding the group.
- **Deterministic pick:** the greedy author-order assignment whenever one satisfies, otherwise the first satisfying assignment found by an item-level search under a fixed traversal: the set's non-essence groups in author order, followed by the set's essence options as a single last-placed backtrackable **essence block** (per non-essence group, non-currency options in author order then currency; per option, the greedy item subset first then alternatives).
With a currency-spends predicate supplied, the greedy pass charges currency in two passes, each in author order: first every group with exactly one option, then every other currency spend (chosen currency options and the currency parts of a chosen All-of Alternative).
A spend the remaining purse cannot cover is short, and its group falls through to its next ranked option.
The search skips any choice whose spends do not fit together with those already committed.
An All-of Alternative with no currency part is ordered as a non-currency option in its author position.
One with a currency part is ordered with the currency options, in author order among them.
The search is bounded by a generous node/subset safeguard; on the rare bound-hit it degrades to the greedy author-order pass (never worse than the greedy pass, never a double-count) — an implementation safeguard, not user-facing behaviour.
The byte-for-byte equivalence with the greedy pass (zero churn) claims only sets with **no** essence group; a set carrying one resolves its essence options last by design, which is a strict relaxation and can never make a previously satisfiable set unsatisfiable.
Resolution order is not emission order: `selectedIngredients` is still emitted one entry per non-missing group in **author-group order**, so a caller reading it back by running index (`RecipeManager._chosenOptionByGroup`) stays aligned with the authored groups even when an essence group is authored ahead of a component/tag group.
- **Contention scoping (an implementation freedom, never an outcome change):** the resolver MAY partition a set's groups into independent **contention components** — maximal sets of groups whose candidate held stacks can overlap, with the essence block treated as one further member that contends both by membership (every group carrying a still-satisfiable essence option) and by draw (every group whose candidates include a block carrier), and, when a currency-spends predicate is supplied, the purse, one further member contended by every group with an option that ranks with currency — resolve each component separately, and skip the search entirely for a component of one group that does not carry the block.
It MAY likewise skip an essence option whose requirement exceeds what the whole untouched ledger could deliver for that essence.
Each of these MUST leave the selection byte-identical wherever the unscoped search already succeeded, for every observable field: `selectedIngredients` and its positional group alignment, `plan` order and per-stack draws, `currencySpends`, `missingGroups` have/need, and the essence allocation.
Groups in different components cannot alter each other's available quantities, so this changes only how much of the space is walked.
- `IngredientSet.resolveIngredientSelection` MUST report the cost of the search that produced its answer, as `searchStats: { nodes, capHit }`, on BOTH exits — the assignment found by the search and the greedy author-order fallback.
`nodes` is the number of search nodes explored and `capHit` records whether the safeguard bound was reached.
`nodes` MAY be `0`: a set whose groups do not contend is resolved directly and enters no search at all, and reporting that honestly is what makes "an ordinary direct-component recipe does not search" observable rather than asserted.
This is diagnostic only and changes no resolution outcome: it reports what the resolver already computed rather than altering what it decides.
It is REQUIRED because the node cap bounds nodes, not work, and an operation count is the only deterministic measure of assignment cost — a wall-clock reading of a resolve is the product of tree size and per-node cost and cannot separate the two terms.
- `IngredientSet.resolveIngredientSelection` MUST also report `essenceCeiling` on BOTH exits, as specified in `data-models` §Essence-Alternative Consumption.
It is diagnostic only and changes no resolution outcome, so a display can state an essence alternative's fundability in the resolver's own terms.
- **Per-node cost MUST NOT grow with held-stack count.** The shared no-double-count ledger is reverted on backtrack by an undo journal recording only the keys a node overwrote, never by copying and restoring the whole ledger, and the stacks matching an option are resolved once per resolve pass rather than re-matched per node.
Without both, the node cap bounds the search TREE while leaving the work it implies unbounded in inventory size, which is the failure that made "adversarial fixtures remain bounded by the safety cap" an unfalsifiable claim about elapsed time.
Any index used for this is derived per resolve pass and MUST NOT be retained across calls: nothing mints a revision token when an actor's items change, so a retained index would describe stacks a craft had already consumed.
- A player MAY override which option a multi-option group consumes, and — for a tag option matching more than one held stack — which specific held item, via `IngredientSet.resolveIngredientSelection`'s `optionOverrides` argument (keyed by `group.id` → `{ optionIndex, heldItemId? }`).
An override is honoured whether satisfiable or not: a satisfiable option wins; an insufficient option reports that option's have/need and blocks the craft with the missing-materials message (it is never silently redirected to a different option).
An explicit override MAY select a currency alternative over an available item option (routing to `currencySpends` when the actor can afford it together with the selection's other currency spends); with no override the default items-first resolution is byte-for-byte unchanged.
The same override threads through both the display (`RecipeManager.evaluateCraftability`) and the engine consumption (`CraftingEngine`), so the ingredient tiles always reflect the option/stack the craft consumes.
- AND-across-ingredient-sets is not supported.
- OR groups are always enabled and are not feature-toggled.
- Tag-placeholder ingredients (`Ingredient.match.type === "tags"`) are always supported, including simple recipes, when their tag IDs exist in the crafting system's `itemTags` list.
An owned item's craft-time tag membership derives from its resolved managed component's authored `tags` (unioned with any item-level `flags.fabricate.tags`), NOT from the item's own flags alone — so the display, shopping, and consumption paths match tagged ingredients against the same component tags the editor links them by.
- An `IngredientGroup` option MAY be an essence alternative (`Ingredient.match.type === "essence"`), consuming essence-carrying items to meet `match.amount`, and participates in `optionOverrides` like any other option — so "component OR essence" is authorable.
An essence option is resolved inside the ingredient set's single essence block rather than in its own author position, so every essence requirement in the set draws from one shared pool of consumed units (see `data-models` §Essence-Alternative Consumption).
A multi-option group stays in place on its component/tag branches and enters the block only on the branch where its essence option is taken.
The player steers the block through `essenceAllocation`, which selects **items** rather than options: `optionOverrides` answers "which option does this group use", while `essenceAllocation` answers "which held items fund the block, and how many units of each".
The legacy per-set `IngredientSet.essences` map is a back-compat read for one release (the 1.17.0 migration folds each positive entry into a single-option essence group); it is threshold-only and never consumed, so it never enters an allocation.
- An `IngredientGroup` option MAY be an **All-of Alternative** (`{ allOf: Ingredient[] }`, see `data-models` §IngredientGroup), whose parts are all spent when it is used.
It is valid only in an ingredient set of a recipe whose `resolutionMode` is `simple`, `routedByIngredients` or `routedByCheck`.
`alchemy`, `progressive` and `iterative` recipes refuse it.
- An override selecting an All-of Alternative spends every part.
An unsatisfied part blocks the craft and reports that part's have and need.
`heldItemId` is ignored for it.
- A component deletion removes the whole All-of Alternative.
- A tag strip that leaves one of its tag parts with no tags also removes the whole All-of Alternative.
- **Tools** are the reusable, potentially-breakable prerequisite primitive (replacing recipe-side catalysts).
They are referenced by id at recipe and step level via `toolIds`.
Named ingredient sets may additionally reference Tools when the Crafting System uses `routedByIngredients`; those same stored ids are inert for unnamed sets and every other resolution mode.
The applicable set is the distinct union of the recipe-wide ids, the active step's ids, and the selected set's active ids, resolved against the per-system Tools library (`RecipeManager.getToolsForSet`).
Every applicable Tool must be present (matched via the shared tool matcher) and pass its optional `requirement` before the recipe is craftable; `RecipeManager.evaluateCraftability` returns `toolStates` and `missing.tools`.
- One physical owned Item document cannot satisfy an ingredient or salvage-source consumption and a Tool requirement in the same attempt.
Ingredient and salvage-source selection reserve the concrete Item documents in their consumption plans before Tool matching.
When the same managed component can serve both roles, the attempt requires a distinct matching Item document for the Tool; with only one matching document craftability and execution fail before mutation, while a second copy remains reusable and receives any Tool usage or breakage.
Virtual-present Tools are unaffected because no owned Item document backs them.
- `CraftingEngine` validates Tools (`_validateTools`) and, on a committed craft, applies tool usage/breakage through the shared breakage runtime (`src/toolBreakageRuntime.js`), recording `usedTools` evidence.
Tool usage/breakage is tracked on owned item instances.
- A `toolIds` entry resolves to a first-class per-system library Tool that carries its OWN source references and durable `flags.fabricate.roles[systemId].toolId` identity; tool presence and breakage selection match the owned item against the Tool's own identity, not through a managed component.
- The shared **missing-tool diagnostic** (`CraftingEngine._validateTools` / `_formatMissingItems`, used by both `craft()` and `salvageComponent`) names the tool by its human-readable `label`/`name`, then its resolved managed-component name, falling back to the component id (or tool id) only when no name is resolvable.
The raw `componentId: X` form is not preferred for component-linked tools: a Tool's registration `name`/`img` snapshot is null by default, so the raw-id form leaked whenever a component-linked tool carried no snapshot.
A wired `RecipeManager` resolves an orphaned component-linked tool to the localized "Unknown Component" rather than the raw id; the bare id/tool-id tail is reached only for a manager that cannot resolve component names.
- Tool **presence** validation matches via the wide shared tool matcher (durable `roles[systemId].toolId`, the Tool's own source references, then the Tool's snapshot-name fallback), but the item **selected for usage or breakage** must additionally match the tool by **durable-identity matching** per `data-models` (the Tool's own `roles[systemId].toolId`, or the item's own uuid/compendium source — never a transitive `_stats.duplicateSource` reference and never name alone).
A presence-only match is spared from usage/breakage and recorded as skipped, and where an actor owns both, the durable-identity item is the one used or broken.
- A **virtual-present** Tool injected by a canvas Tool station (keyed by its library `toolId` and any linked `componentId`, system-scoped; `data-models/spec.md` § Session-Scoped Active Canvas Tool) satisfies a Tool prerequisite without the actor owning the item and is excluded from usage and breakage.
A version-1 crafting command applies it only when that command itself carries it.

## Execution Lifecycle

### Versioned Run Execution

New applicable crafting and alchemy runs use lifecycle version 1, as defined in `data-models/spec.md`.
Only an absent version selects the legacy contract; unsupported present versions are preserved and refuse mutation.
The versioned rules in this section supersede legacy arming and cancellation behaviour for those new runs alone.

Public `Fabricate.craft`, the global crafting helper and `/craft` MUST preserve one-call execution when the stage is ready and all choices are supplied.
New public starts MUST select version 1 and use the same active-GM authority for start and execution; this convenience does not bypass ownership, validation, checks or execution receipts.
One-call execution also binds `submitAlchemyAttempt`, with the caller's `interactive` flag threaded into the execute as `executePublicCraft` threads it.
A matched brew whose stage can execute immediately resolves in that call.
A time-gated or otherwise unresolved brew starts and resolves later from the Journal.
A stage that has not started keeps its choices editable in the Journal and has spent nothing; only a later stage of a multi-step run can be in that state, because run start commits the first one.
Journal start controls may create a run for later manual completion rather than promising immediate execution.

- A stage with a positive honoured time requirement MUST be STARTED before it can resolve, and that start is a single irreversible commit.
Starting it persists the scoped choices and the full selected authored-requirement snapshot, LOCKS them, consumes the stage's materials and settles its currency, and arms the gate.
Run start is the first stage's start, so every versioned run spends its materials when it starts.
A later stage of a multi-step run is started by its own explicit begin operation; a manual execute on an unstarted stage is refused rather than silently starting it.
An automatic world-time advance MAY start an unstarted stage it is otherwise permitted to complete, after its conservative blocker has decided, so a blocked automatic stage still spends nothing.
A stage armed by a release that consumed at execute carries a gate and no start-phase consumption record, and nothing backfills it.
Every reader of "has this stage started" — the begin operation, the roll-readiness rule, the execute guard and the projection alike — MUST treat such a stage as STARTED, so a run already in flight resolves on the pre-consumption path instead of deadlocking between a begin that refuses it as already started and an execute that refuses it as unstarted.
- Once a stage has started its selection is authoritative: a caller-supplied selection plan is IGNORED rather than refused, so a redundant resend can never fail a craft the player already committed to.
A started stage's check, resolution and awards read the start snapshot rather than re-resolving inventory the consumption has emptied.
- A stage check MUST NOT be describable or rollable until every other stage requirement is met, elapsed time included; the projected actions withhold the roll and the engine refuses it.
- An iterative stage always has a separate start, timed or not, so neither the one-act rule below nor an automatic world-time start applies to it.
`Fabricate.craft` and `/craft` start an iterative run and return it, and each Iterative Attempt is a separate `takeCraftingAction`.
A manual or world-time execute of an iterative step is refused with nothing spent.
- A stage with no honoured time requirement has no waiting window, so beginning and resolving it remain one act that still consumes as part of that act.
This governs a LATER stage of a multi-step run, which is reached only by resolving the stage before it.
Run start is different: it CREATES a run, so the first stage commits at run start whether or not it has an honoured time requirement.
A first stage whose materials cannot be met refuses the start and leaves no run record, rather than creating an active run that has taken nothing and can be started again against the same stock.
A start that THROWS is such a refusal: unless one of its effects applied, the run it created MUST be discarded too, because a run left active carrying uncertain evidence refuses every control it has — cancel included — and so cannot be cleared by the player at all.
An effect that refused DEFINITELY, establishing that nothing reached the database, MUST NOT record uncertain evidence; its plan is discarded and the operation stays retryable.
No versioned run may therefore be active with an unstarted first stage.
- Execution re-resolves the current run, revision, source actors, selected ingredient set, inventory, Tools and requirements under the authoritative operation when the stage did not start separately.
Fixed ingredients, alternatives and essence carriers share the canonical physical-item allocation, so one unit cannot fund two requirements.
- A stale route, option or held-item reference MUST remain blocked instead of selecting a surviving alternative implicitly.
Explicit route changes replace the previous route's option overrides and shared essence allocation.
Several stale selections MAY be repaired incrementally, but execution MUST wait for the whole stage to validate.
The selected authored-requirement snapshot MUST be resolved by the authority from the actual selected set, not accepted as client-supplied evidence.
It includes route, component, tag, essence and currency requirements and remains distinct from actual spending receipts in history.
- Each irreversible spending, award and publication operation persists its applying phase before invocation and its actual receipt before the next operation.
Versioned physical-item consumption MUST be confirmed by the consumed Item's persisted post-write state — read from a returned other instance of that same embedded Item (its id under the same parent), otherwise from the Item resolved live by UUID or from its parent's `items` collection: absent after a delete that resolved a result, or its `_source` stack quantity reduced by exactly the planned amount from its live pre-write value after an update — before recording confirmed spending or proceeding to awards.
A write that threw is never confirmed, another document answering to the Item's UUID is not evidence, and the returned object's identity decides only when no live Item can be resolved.
Ambiguous writes preserve recovery evidence and cannot be replayed or automatically compensated.
History distinguishes authored requirements, actual spending, actual rolls and actual awards.
Successful and failed stage finalization MUST retain the optional permitted historical evidence defined in `data-models/spec.md`, including captured purpose, executed resolution meaning, carrier contributions and settled currency amounts.
Future-stage previews remain authored possibilities rather than captured execution or selected intent.
- New runs default to manual completion.
An actively counting-down stage without a player check may retain a world-time completion preference even while editable requirements remain unresolved.
Automatic execution uses the same guarded operation as manual execution and stops without spending when the stage requires material, choice, currency, essence, Tool or player-check input, or validation fails.
Selecting materials in advance does not authorize automatic material spending; eligible no-input stages alone may complete automatically.
The preference survives that blocker; world-time jumps cannot bypass a check or execute a stage twice.
A client's startup catch-up MUST NOT request an automatic execution before that client can receive the authority's reply.
- Pausing freezes remaining world time and retains choices; resuming reanchors readiness.
Paused runs cannot advance manually or through world-time processing, but may be cancelled.
- Pausing never refunds: the run keeps both the time it has run and the choices it has made.
- Versioned cancellation forfeits elapsed time and preserves completed-stage spending and awards.
It reverses a started-but-unresolved stage's consumption through the same shared reversal the legacy cancel uses, honouring the system's `features.refundOnPlayerCancel` flag, except on a run holding a group check (`data-models/spec.md` § Group Check Materials), and reporting the ACTUAL outcome rather than the policy intent.
A stage START is not an attempt, so a cancelled run's started-but-unresolved stage records no attempted stage.
An Iterative Attempt is neither a stage start nor a stage resolution.
Versioned cancellation of an iterative run reverses only the current step's started inputs, per `features.refundOnPlayerCancel`, and never refunds counter state.
Legacy consumption and refund behaviour and salvage remain unchanged, except that the active GM executes a legacy crafting cancel under the command authority.
A legacy cancel therefore requires an active GM, honours `features.refundOnPlayerCancel` with no caller override, and restores only onto the crafting actor or the run's recorded component sources.
Two cancels of one legacy crafting run restore its consumption at most once, because the authority refuses a cancel whose run is already archived.
- A recipe-less alchemy fizzle persists its versioned terminal-history execution journal before recording a dead end or consuming submitted items.
It honors the existing consume-on-failure policy and history visibility rules without revealing a recipe or replaying uncertain effects.
- A matched version-1 alchemy start MUST carry a complete selection plan derived by the authority from the canonical submission: for every multi-option group, an option under which the submitted units fund the matched set when one exists, and an essence allocation scoped to the matched set's stage over the submitted carriers.
Foundry dot-expands the persisted allocation's UUID keys when it writes the run, so no decision after the start commits re-reads it: a started stage is locked and resolves from its start-time consumption record.
A caller-supplied selection plan is ignored.
A non-GM start of an undiscovered alchemy recipe that no alchemy match attests is refused with nothing spent, so discovery is reached only by brewing; a revealed one may still be started as a craft.
- A version-1 alchemy start MUST draw consumption only from the submitted units, and MUST consume every submitted unit the plan does not draw.
When the derived plan cannot be funded from the submission, the start is refused with nothing spent and no run left.
- Version-1 alchemy execution MUST apply the alchemy tail, identified from the run's recipe crafting system, never from command context: brew-discovery per `learnOnCraft`, and, on a matched Simple failure, the reserved `role: 'failure'` group and `alchemy.consumeOnFail`.
On such a failure `consumeOnFail` keeps the start spend, or, when `false`, returns it through the shared refund; a Tiered or None brew keeps the generic failure consumption policy.

### A begun run keeps its accepted terms

A begun run MUST persist the recipe and crafting-check terms it accepted at start (`termsSnapshot`, `data-models/spec.md` § CraftingRun requirement 5), and every resolution site — describing the check, beginning a stage, executing a stage, reversing consumption on cancellation, the Journal's step-selection command, the Journal's run projection, and the crafting window's selected-set craftability — MUST resolve the run's recipe from those accepted terms in preference to the live recipe.
The owning crafting system's crafting-check configuration accepted at start travels with the recipe resolved this way, so a check description, roll and grading all apply the accepted check rather than whatever the live system currently configures.
Roll data — ability scores, proficiency and any other actor-derived value the check's formula reads — MUST still be read from the live actor at roll time; the accepted terms fix WHAT is rolled and against WHAT target, never the actor's own current values.

1. A recipe replaced or overwritten after a run begins MUST NOT change what that run produces, except a GM delete, which removes the run.
   The run's check and resolution continue to route through the result groups, outcome-tier assignments and progressive ladder captured at start, not the live recipe's current ones, even where the live recipe has been overwritten by a later import (`import-export/spec.md` § Recipe import provenance and pruning) or edited by the GM.
2. Roll data resolves from the live actor.
   A mid-run change to the crafting actor — an ability score increase, a proficiency change — MUST be honoured at roll time even though the accepted check's own formula, DC and outcome mapping are not; only the DATA the formula reads is live, never the formula or its targets.
3. A run begun before this field existed persists no `termsSnapshot`.
   Resolution for such a run MUST fall back to resolving the live recipe by id, exactly as it did before this requirement, so a run already active when this feature ships is unaffected.
4. The snapshot MUST be removed from the run record when the run completes, before the record is archived to history, so a completed run's history entry never carries `termsSnapshot` and the accepted-terms exception applies only to a run that is still active.
5. An Iterative Attempt resolves its actions, Counter Instances and step configuration from the terms snapshot, and reads actor roll data live.
   An action's and recipe's prerequisite ids, and the resolved definitions of the actions' prerequisites, are part of the terms, as are the Action Adjustments that can match a reachable action.
6. A macro uuid is an exception to requirement 1, because the terms live on actor flags the owning player can write and their awards run on the elected GM's client.
   A result macro read from the accepted terms, or from a pending award choice's member snapshot, MUST run only when the live recipe (looked up by the recipe's own `id`) links that same uuid on one of its results; a deleted recipe links none.
   A dynamic-DC or additional-dice macro uuid in the accepted crafting check MUST be dropped unless the live system's crafting check links that same uuid.
   The live recipe's `craftingSystemId`, not the terms' own, selects the system whose `propertyMacros` feature gate, essence property macros and crafting check apply; a deleted recipe runs no result or essence macro and links no check macro.
   A dropped check macro is linked only by the same macro field of the live check, so a forged read macro cannot name the live dynamic-DC macro.
   A skipped or dropped macro is never executed: it logs a console warning, once per operation (each begin, start, execute or attempt that reads the run), and notifies a GM client once per operation.
   The console line may name what the run record claims; the notification names only live data, the recipe's live name (else its id) and the result's id, never the macro's content.
   So a GM who relinks or removes a result's macro while a run of the recipe is active makes that run skip the old macro.
7. A run record's crafting system is the other exception to requirement 1: it is the live recipe's, because the terms' own `craftingSystemId` is as player-writable as the rest of the terms.
   Resolving a begun run's recipe MUST set its `craftingSystemId` to that of the live recipe (looked up by the recipe's own `id`), and keep the terms' own only when the live recipe is gone, so a deleted recipe still resolves its component ids against the system the run began under.
   Every system gate the award or an iterative take reads therefore answers to the live system: the effect-transfer feature, the currency credit toggle, the knowledge reward's same-system check, the resolution mode, the session supply policy and its bank, and the player-cancel refund setting.
   The player-cancel refund setting and the session-supply bank read the run's own top-level `craftingSystemId` only when the live recipe is gone.
   The run record's top-level `craftingSystemId` selects no gate while the live recipe exists.
   It is read directly only to restore consumed ingredients to the system they were consumed under, as the session-supply accrual anchor, and to count a system's active runs for a resolution-mode change; a forged value shifts only that anchor or count.
   A GM who moves a recipe to another crafting system while a run is active moves that run's gates with it, so an award naming component ids the new system lacks requires recovery rather than awarding under the system the terms name, and like any recovery-required run it refuses execution and cancellation (`data-models/spec.md` § Versioned Run Lifecycle requirement 4) until a GM deletes the recipe.
   `preparedConsumption.essenceEnabled` stays the START snapshot (`data-models/spec.md` § CraftingRunStepState requirement 8) and is not re-read from the live definition: an honest mid-run essence toggle and a forged snapshot are indistinguishable, and a forged one reaches only the GM-linked behaviour of an essence the run consumed.

### Iterative Step Lifecycle

- Every iterative step has an explicit start.
  An iterative step has no leading time requirement: its only wait is the Post-goal Rest after its goal is met, and an authored `timeRequirement` on an iterative recipe or step is ignored by the engine and never drawn.
  Run start starts the first step, and the begin operation starts each later step.
- Starting an iterative step consumes its inputs once through the shared stage-start commit, arms no gate, and writes its Iterative Step State in that commit.
- Counter Instance start formulas, and every step's starting-counter contributions, resolve against live actor roll data after the stage's consumption is prepared and before anything is consumed, and one that cannot resolve refuses the start with nothing spent; a preparation refusal comes first.
- A step start writes the circumstance its first Crafting Session is worked in, carried from the previous step when the step allows it (`resolution-modes` § Iterative Circumstances), and the circumstance a session advances to is written in the same run write as the attempt.
- A new iterative run is refused, with nothing spent, while its recipe has a critical iterative readiness issue, while a critical library issue names a counter or action in the subset its terms snapshot would carry, while its system's iterative library version is unsupported, or while its system's Session Supply policy is kept as authored.
- A started iterative step is `inProgress` and takes Iterative Attempts at once, and world-time processing never executes an iterative step.
- An Iterative Attempt is the `takeAction` journal command, executed by the active-GM command authority, and the public `Fabricate#takeCraftingAction` uses the same authority.
- The authority answers a replayed Attempt id from the run's attempt log, active or archived, once none of the run's execution journals is uncommitted.
  It then refuses a stale revision before any roll, re-reads the run under its claim, asserts the revision, checks Tool presence, whether the step has ended, the action's Character Prerequisites against the character's live roll data, the character's Session Supply, the rest of preflight and the action's materials, prepares and rolls the routed check only for an action with `check: 'roll'`, resolves the Iterative Attempt, and persists.
- A prepared check is keyed to its action, so a roll leg for another action refuses `check-mismatch`.
- The check described for a `takeAction` is pinned to the command's expected revision: the describe re-reads the live run and refuses `stale-run` before any roll when it has moved past that revision, so the circumstance and its check bonus come from the revision the attempt executes under.
- A landed attempt, taken while the check in the run's accepted terms is off, prepares and posts no roll; an unresolvable landing refuses `roll-unavailable` with nothing spent.
- A non-terminal Iterative Attempt whose action uses no material is one run write that advances `runRevision` by one.
- A refused Iterative Attempt changes no counter, count, Tool, item, currency or Session Supply.
  An attempt whose material consumption or spend leaves the run requiring recovery is not a refusal, and what its receipts confirm stands.
  A refusal found after the check is evaluated returns no `check` and no `rollHandoff`, so the player posts no roll, and a secret check's GM-only roll, which the authority posts at evaluation, still stands as the record of a roll that changed nothing.
- A committed checked Iterative Attempt whose visible roll does not ride the craft card answers a `rollHandoff`, which the requesting client posts once, and `takeCraftingAction` with `interactive: false` posts it itself.
  Effect dice post no roll.
- Tools are checked for presence when the step starts and at every Iterative Attempt's preflight, and their check bonuses apply to every checked Iterative Attempt.
- A terminal Iterative Attempt records the attempt, uses Tools, awards the selected result group at most once, whose property macros receive the step's final counters, end and terminal check (`data-models` § Property Macro Contract), completes the step, and advances or ends the run, all through one execution journal.
- After a terminal success, the run advances to its next step, unstarted, or completes `succeeded`.
- After a terminal failure, the step and run end `failed`, the step's inputs stay consumed, only a matching failure group is awarded, and the run never advances.
- Tools are used and broken once per step, at its end, whether it succeeded or failed.
- Under `checkDriven`, a `checkBreakage` trigger on any checked Iterative Attempt latches `toolBreakOwed`, which breaks the Tools at the step's end.
- Every step end posts a craft card, and completing a step records its `toolsUsed`: each Tool it used with an Item, once, as its card names it.
- The card of a step end that does not end the run lists only that step's start inputs and Tools.
- The card of the step end that ends the run, a success on the last step or a failure on any step, lists every step's start inputs, summed by Item, and every Tool any step used, once.
  Inputs of one Item, or failing that of one name and image, share a row, rows keep their first appearance's order, and Tools are one row per component, else per Item.
  The lists are read from the steps' history and carried on the `finalize-iterative-step` receipt, so a re-applied `post-chat` posts the same card.
  A step recorded without `toolsUsed` contributes no Tool.

### Starting-counter Contributions

1. A step's contributions come only from the component options that step's own start consumes, each adding, per its rules or the recipe's override, to the starting value of each counter the recipe tracks.
   Step 1 adds to the resolved start, a later step to the carried value.
   Contributions from earlier steps persist only through the carried counter values and are never re-applied.
   An option that consumed no units contributes nothing, once rules included.
2. An option's `startingCounterRules`, even an empty list, replaces its component's rules for this recipe (`source: 'recipe'`); otherwise the component's rules in the terms snapshot apply (`source: 'component'`).
   Tag, essence and currency options contribute nothing.
3. A per-unit rule's amount is evaluated once, under the `start` profile with live roll data, then multiplied by the units consumed and capped in magnitude; a once rule adds its amount a single time.
   `op: 'subtract'` gives the delta its sign, and an amount that evaluates negative is signed through it like any other, so adding it lowers the counter and subtracting it raises the counter.
   A rule with `floorAtZero` holds the evaluated amount at 0 first, before the units multiply it, so a subtract of -2 subtracts nothing.
4. Each Counter Instance, in authored order, takes its contributions in consumption order and then rule order, and its value is then held to bounds once more.
   A rule on a counter the recipe has no instance of contributes nothing and draws no die; a locked counter still receives contributions.
5. Dice roll once, at the start: every start formula's dice in instance order, then each instance's contributions' dice.
   A replayed start rolls nothing again.
6. A contribution that does not evaluate refuses the step start `expression-invalid`, and one that comes to an infinite amount refuses it with `expressionReason: 'non-finite'`; a negative amount is no fault; a rule list or rule kept as authored refuses `invalid-entry`.
   Each refusal comes before anything is consumed.
7. The Recipe Preview passes no consumption, so its dry run shows no contributions.

### Recipe Requirements

1. A new workpiece of a recipe with Character Prerequisites (`Recipe.iterative.prerequisiteIds`) starts only when the character meets them all, judged against live roll data and the live Character Prerequisite library.
2. Otherwise the start is refused `recipe-prerequisite-unmet` with `detail.prerequisiteIds` naming each failing id and each id the library does not resolve, after the readiness refusals; no run is created and nothing is spent.
3. Later steps do not re-check them.

### Action Materials on Iterative Attempts

- An Iterative Attempt of an action with materials uses up one option of each material from the run's component sources and the crafting actor's currency.
- The option is the attempt's `materialChoices` entry for that material, else the first option, in authored order and whatever its kind, that the sources and the purse cover once the action's earlier materials have taken their picks.
- A material never uses up an Item that serves as one of the step's Tools.
- Preflight refuses with nothing spent, before any check is prepared, the first of these, material by material in authored order: a choice naming no material or option of the action (`material-choice-invalid`); the chosen option, or with no choice every option, names a component the system lacks, an unconfigured currency unit, or currency while it is off (`material-unavailable`); no option the sources and the purse cover (`material-short`); a chosen option the sources and the purse do not cover while another does (`material-choice-invalid`).
- Such an attempt runs through the run's execution journal, planned at the revision the command asserted.
  It uses up the items, then spends the currency, then records the attempt, and each consumption and spend counts only once its receipt confirms all of it: an item consumption is confirmed from each Item's persisted state, and a currency spend whose settlement is not valid or falls short is refused, definitely when nothing was written.
  A terminal attempt then settles in the same journal as any terminal attempt.
- Such an attempt advances `runRevision` once per journal write, not by one.
- A stale revision refuses the attempt with nothing written.
  A consumption or spend that changed nothing, with nothing applied before it, refuses the attempt and discards the plan.
  Any other failed, partial or unconfirmed consumption or spend leaves the run requiring recovery.
- A replayed Attempt id uses up nothing.
- Materials an Iterative Attempt used up are never returned: not by a later refusal, a terminal failure, a cancel or `refundOnPlayerCancel`.
  The step's history lists only the inputs it consumed at its start, and no craft card lists a used-up material.

### Session Supply on Crafting Sessions

- A Crafting Session spends one of the crafting actor's sessions for the run's system unless the system's supply mode is `none`; a free action spends none.
- The system's supply policy is read live at every Crafting Session and is not part of a run's accepted terms.
- An empty supply refuses `session-supply-empty` after `version-unsupported` and `step-ended` and before every other preflight refusal, before any check is prepared.
- An unreadable policy, a library above this build's version or an unsafe system id refuses `session-supply-unavailable`.
- The inspection under the claim reads the world time once, and the spend uses that time.
- The spend and the attempt's run write succeed or fail together; a replayed Attempt id spends nothing; sessions are never refunded.
  Inside an execution journal the spend the inspection authorized floors at zero instead of refusing.
- `Fabricate#adjustCraftingSessions({ systemId, requestId?, adjustments: [{ actorId, delta }] })` adds each delta under the active-GM authority, per actor, and answers each row's outcome; a non-GM caller is refused `gm-required`, another GM's request is relayed to the active GM, a repeated `requestId` applies once, and it refuses `session-grants-off` unless the mode is `gm` or `both`.

### Post-goal Rest

- A step whose configuration has a `rest` and that ends in success rests: its state records `rest.readyAt`, the inspection's world time plus the rest's duration, converted as a timed step's.
  A success that selects no group still rests and gates the next step; a failure never rests, and its `rest` stays `null`.
- `readyAt` is a commitment deadline: a world-time rewind never moves it.
- A rest's duration, a supply period and the journal's time left all count a day as a fixed 24 hours, because Foundry's time components carry no day length.
- The attempt that met the goal is recorded with its session spent, then uses the step's Tools, then `hold-rest` records the Tools it used on the step; the result group is not awarded and the step does not complete until the rest has passed, so the run and step stay in progress.
- The run's accepted terms carry the rest, so a begun workpiece keeps the rest it started with.
- When world time reaches `readyAt`, the active GM sends `settleRest`, which awards the selected group, if any, once, completes the step, records recipe use and posts the craft card, as a terminal success does.
  Its card shows no roll, and a result macro's `checkResult` carries no roll; the macro reads the terminal attempt's check through `iterative.check`.
  The active GM requests it at startup, as world time passes, when it becomes the active GM, and when a run flag changes, once per due rest; a paused run, or one with an uncommitted journal, is not requested.
  Only the active GM's client scans.
  A refusal that says nothing about the run, such as `rest-not-due` or an authority recovery refusal, is requested again at the next trigger; a run-level refusal holds the run until its revision moves.
- `settleRest` is a GM sender's command only; it refuses `gm-required` for any other sender, `rest-not-due` before `readyAt` and `rest-not-pending` when nothing rests.
- Sessions cannot shorten a rest; attempts on a resting step refuse `step-ended`.
- Cancelling a resting workpiece forfeits its held result and follows `refundOnPlayerCancel` for the step's started inputs; sessions and materials stay spent.

### Captured Execution Evidence

A completed managed write — a legacy or version-1 crafting stage, a recipe-less alchemy fizzle, or a native salvage run, each persisted through its own run manager — MUST capture the permitted evidence below.
Capture is gated by initiating-viewer entitlement at write time and by current-viewer entitlement at projection time; an unknown or failing entitlement evaluation is never affirmative.
The evidence records what that write actually did, so deleting the recipe, component, task or system configuration afterwards cannot change it.

- **Executed resolution.** Every such write MUST record `resolutionSnapshot` as `{kind, mode}` for the resolution it executed, derived from the canonical active-check derivation at execution rather than from configuration read back later.
An executed versioned crafting `kind: "check"` snapshot additionally retains validated `product: "sum"` and the executed `direction` (`"over"` or `"under"`) from the check result; neither field is inferred from authored future configuration or copied onto no-check, ingredient-routed, fizzle, legacy or gathering d100 records.
A legacy timed crafting stage captures it on the finishing write rather than on the arming write, because the resolution is unknowable while the gate is still running.
- **Physical effects.** Consumption and awards MUST be captured at the actual update or delete boundary: require the matching document's acknowledgment for awards, confirm each consumption write from the consumed Item's persisted post-write state, derive each decrement from the captured source quantity, and capture name, image and actor-qualified identity before deletion.
A requested plan, a swallowed failure, or a calculated after-value alone MUST NOT establish complete consumption.
A Definite Effect Refusal — a consumption that dispatched nothing, or whose write Foundry answered without changing the Item, with nothing earlier in its batch consumed — records no `pending` or `uncertain` consumption: a terminal stage records it complete-empty, and an active stage restores its pre-attempt settlement and stays retryable.
Native salvage `consumedComponents` additionally carry `actorUuid`, `name` and `img` while preserving their existing `itemUuid`, `quantity`, lifecycle and public signatures.
A fizzle record MAY carry permitted `consumedIngredients` and `createdResults` and its explicit no-match, no-check meaning, without a synthetic crafting stage, recipe id or signature.
- **Settlement state.** `historySettlement.consumption` and `historySettlement.awards` each take `pending`, `complete`, `uncertain` or `notApplicable`, as defined in `data-models/spec.md`.
A genuinely unattempted fact — a consume-on-failure policy that consumes nothing, a stage armed and waiting — is `notApplicable`, which is neither unknown nor zero.
A confirmed prefix is retained separately from an uncertain remainder; `pending` and `uncertain` prove no award and authorize no replay, rollback or automatic compensation.
A further invocation on the same native run MUST refuse while an invoked effect is pending or uncertain or a settlement has failed, through the existing lifecycle and signatures; ordinary timed waiting is not an invoked pending effect.
A settlement holding `uncertain` qualifies for Native Reconciliation even if its other field is `pending`, because uncertainty is recorded only after the operation has ended.
The active GM MAY close such a legacy run by recording a `reconciled` or `abandoned` disposition.
It archives the run `cancelled` with `gmReconciliation`, its settlement and receipts unchanged, and replays, refunds or rolls back nothing.
- **Five distinct states.** Unknown, withheld, not applicable, complete-empty and uncertain are five separate states, decided per row and per field.
Missing evidence MUST NOT be rendered as a confirmed no-check resolution, as zero, or as an award.
Withheld evidence MUST NOT be encoded as a complete empty receipt.
- **No inference from success.** An older record carrying no captured `resolutionSnapshot` is unknown, whatever its recorded check result says.
A `lastCheckResult` of `{success: true, reason: 'Success', data: {}}` carries no captured resolution strategy and MUST read as unknown, never as a confirmed no-check resolution.
- **Identity fallbacks never supply a quantity.** A historical metadata fallback MAY supply a missing name or image under the precedence in `data-models/spec.md`, and MUST NOT supply, copy or scale a quantity, contribution or operational state.

These fields are optional on older records and allowlisted before persistence.
They change no existing contract: the crafting and gathering economies, legacy cancellation and refund behaviour, permitted failure awards, execution authority, the no-replay rule, and the native salvage lifecycle, except a Group Salvage Run, and public signatures all remain as specified elsewhere in this spec.

### Start or Resume

1. Resolve recipe and active step.
2. Re-check visibility/knowledge guards from `recipe-visibility/spec.md`.
3. Validate actor and component sources.

### Pre-Resolution Validation

1. Validate ingredient/tool availability, including essence-option requirements inside ingredient-set resolution (an essence option is satisfied by consuming essence-carrying items to meet `match.amount`).
2. Honor the legacy per-set essence map for one release (back-compat read) alongside the essence options.
3. Validate step-level time requirements when enabled.

### Check and Resolution

1. If a crafting check is required or enabled, run it to produce a check result
   (`{ success, outcome, value, data }`).
   The check is **engine-evaluated** when the system's check config for the active mode
   carries a roll formula:
   the engine rolls the formula, resolves the base DC,
   maps the roll to the configured per-mode outcome, and surfaces an authored-crit/tier
   `breakTools` flag.
   - **Simple / alchemy**: roll the simple pass/fail formula and compare against the resolved DC
     (meet-or-exceed / exceed), yielding `success`.
   - **Routed by check (`routedByCheck` mode)**: roll the routed formula and map the total onto a configured
     outcome tier (relative DC deltas or fixed value ranges);
     the matched tier's NAME is the `outcome` that drives result routing.
     The base DC is resolved the SAME way as the simple check
     (the recipe's selected tier or a dynamic-DC macro, not a flat configured DC),
     so a recipe tier or dynamic DC shifts every relative threshold.
   - **Routed by ingredients (`routedByIngredients` mode)**: the result group is selected by the chosen
     ingredient set, so the check is OPTIONAL — when `craftingCheck.simple.rollFormula` is authored it runs
     as a pass/fail layer that never changes which result group is produced; with no formula no check runs.
     (It uses the shared `craftingCheck.simple` slot, not `craftingCheck.routed`.)
   - **Progressive**: roll the progressive formula;
     its total is the numeric `value` spent against ordered result difficulties.

   A simple or routed check grades in its evaluation's direction against its resolved target
   (`resolution-modes/spec.md` § Check Target Resolution).
   A fixed target is the resolved DC above; an attribute target reads the crafting actor's
   character value, adjusted by the selected recipe tier's non-null `adjustment`, else the
   evaluation's `target.baseAdjustment`, and is kept separate from the DC fields.
   The target resolves and validates before Tool preparation and before any dynamic-DC macro.
   A target refusal aborts the attempt as misconfigured before any roll, consumption or award:
   `craft()` returns `{ success: false, results: null, message, misconfigured: true }` with
   `data.targetRefusal` naming the reason.
   Every misconfigured required check carries that additive `misconfigured: true`
   discriminator, as salvage already does, including a sum/over check with no roll formula;
   `success` and `message` are unchanged.
   A timed FINISH refusal returns the same shape, rolls nothing, awards nothing and leaves the
   run resumable, its inputs having been consumed at START.
   Anything an arbitrary configured macro does cannot be rolled back.

   A crafting check is not optional-by-absence.
   Simple mode always carries a system-level check that is either active or deactivated;
   `routedByCheck` and progressive modes REQUIRE a configured check, while `routedByIngredients` (like simple) has an OPTIONAL check.
   A check is **usable** iff the active mode's check config carries an authored roll formula
   (`simple.rollFormula` / `routed.rollFormula` / `progressive.rollFormula`) or an active
   `product: 'count'` evaluation, in which case it is engine-evaluated as above; `craftingCheck.enabled` (or `features.craftingChecks`) is only the on/off toggle
   gating the OPTIONAL **simple**-mode check, not a proxy for "the check works" — `routedByIngredients` and
   alchemy-Simple run on an authored formula or an active count evaluation alone, ungated by that toggle.
   The deprecated macro / built-in adapter check sources (root `macroUuid`, `successMacroUuid`,
   `failureMacroUuid`, `checkSource`, and the `builtIn` adapter config) were removed in 1.8.0;
   there is no longer a `checkSource` axis. (The dynamic-DC macro on `simple.macroUuid` is a
   different feature and is retained.)
   A mode that requires a check but has neither a roll formula nor an active `product: 'count'`
   evaluation configured is a system misconfiguration
   surfaced by system-level validation (and a loud runtime failure), not a silent no-op.
   A `breakTools` flag is honoured for forced tool breakage ONLY from engine-evaluated
   roll-formula checks (`engineEvaluated === true`).

   The check/tier/trigger data-model shapes (`RoutedCheck`, `CheckBreakage` triggers, `thresholdMode`,
   `breakTools`, recipe tiers, dynamic DC) are defined in `data-models/spec.md`;
   the per-mode routing rules (including `ResultGroup.checkOutcomeIds` tier→result-group
   assignment) are defined in `resolution-modes/spec.md`.

2. Resolve the result group by active mode rules in `resolution-modes/spec.md`.
   For `routedByCheck` mode, an authored success-outcome tier that resolves by name but
   that no result group assigns via `checkOutcomeIds` (when the recipe otherwise uses tier
   assignment) yields a distinct **unrouted-tier** diagnostic rather than silently falling back
   to outcome-name matching;
   a recipe that uses no `checkOutcomeIds` assignment still falls back to name matching.
   A matched attempt whose outcome resolves to NO valid result group — an unrouted tier
   (above) or an unmatched success outcome name — is a crafting-system misconfiguration:
   for an instant (non-timed) step the craft aborts BEFORE any consumption (a zero-mutation
   abort — no ingredients, currency, or tools consumed or broken) and reports failure, never
   a player success with zero items.
   Legacy timed exception: an unversioned time-gated step consumes at START (the check outcome is unknowable until the gate matures), so the same misconfiguration detected at FINISH records a step FAILURE with no refund and still reports failure — never a false success with zero items.

3. **A FAILED check resolves an authored FAILURE result group when the policy permits it**
   (`craftingCheck.failureResultPolicy`, `data-models` requirement 35).
   Both crafting failure branches do this — the immediate one in `craft()` and the timed
   recorder in `_finishTimedStep` — through ONE producer, because a delay is a scheduling
   property and not a different set of outcomes.
   Under `never` the branch short-circuits BEFORE resolution is asked at all, so a failed
   craft walks no result model and nothing can observe a selection that was never made.

   **The award is an ALLOWLIST over the resolution disposition, never a fall-through.**
   Only `fail` (the reserved `role: 'failure'` group of `simple` / alchemy-`simple`,
   selected BY ROLE) and `failure` (the group a `routedByCheck` recipe assigned to a
   failure-marked outcome tier) may be produced on a failed check.
   This is not a formality: under `routedByCheck` a step with exactly ONE result group takes
   the single-group exemption, which was written for the success path and returns that group
   with `disposition: 'success'` for any non-keyword outcome — including the `null` outcome a
   failed check carries — so producing on anything else hands a failed craft its full SUCCESS
   output. `routedByIngredients` is excluded on the same grounds: it routes by the chosen
   ingredient set and reports no disposition, so a failed craft would award the set's normal
   result.
   A routed failing tier that no result group lists resolves to `unrouted-tier`, which is not
   on the allowlist: it produces nothing, and it does NOT convert the craft into a
   misconfiguration abort, because the failure consumption policy has already been applied
   and there is nothing left to abort cleanly.

   **The award is REPORTED on every seam the success award is**: the created records are
   threaded into the run record's `createdResults` through the SAME mapper the success path
   uses (that record persists into the actor's run-container flag, so an empty list beside
   real items is a durable contradiction), passed to the crafting chat card — whose failure
   branch gained a results section shared with salvage — and returned as `results` rather
   than `null`, with the additive `disposition: 'produced-on-failure'` discriminator attached
   only when something was produced, so a failure awarding nothing is unchanged in every
   observable way.

   **It decides nothing about COST.** Consumption and tool breakage are governed by
   `craftingCheck.consumption` and are applied BEFORE the award; a failure AWARD and a
   failure COST are separate decisions, and a recipe may award on failure while returning
   its ingredients.

### Apply Effects

1. Consume ingredients and apply tool usage/breakage (destroying or flagging-broken exhausted tools) according to success/failure policy.
2. Build result item payloads, resolving each result's amount through the one resolver first, so a rolled amount is rolled ONCE per result per award and the payload carries the integer it rolled.
3. Apply property macros per result item when enabled: every contributing essence's own property macro runs first, in essence-library order, and then the result's own macro, so a recipe-specific macro is the last writer at any path the two share.
4. Create result items, except where a resolved amount is zero: that EMPTY AWARD creates nothing and is stated on the chat card as its own row.
   It writes no award receipt, because no item was created, so it does not reach the run record.

### Component Complications (progressive crafting)

A progressive craft fires the component complications its committed award earned (`data-models/spec.md` § Component requirements 19-25, condition semantics in `resolution-modes/spec.md` § Component Complications).

1. The firing point is AFTER the award is committed — the result items exist and the run record is written — and BEFORE the crafting chat card is posted, so the card can report what fired.
   Both crafting paths carry the site: the immediate path and the timed FINISH path, each classifying against the award report its OWN result creation published rather than against a re-resolution.
2. Firing happens **once per STEP resolution**, not once per `craft()` call.
   A collapsed multi-step chain recurses into the crafting flow per step, so a three-step chain fires three times; three steps are three progressive resolutions with three separate awards.
3. **Result-group resolution is NOT a firing site and must not become one.**
   Result groups are resolved up to THREE times for one craft — the pre-consumption misconfiguration gate, the failure-award preflight, and again where the result items are actually created — and the engine may ask that many times only because the resolution is PURE, so asking twice agrees with itself.
   Firing there would fire more than once, and would fire on a craft that then aborts having consumed nothing, because the first of those calls runs before any consumption precisely so a misconfigured recipe can abort cleanly.
   Resolution PUBLISHES the stage facts; the engine fires.
4. The crafting FAILURE-award path needs no firing site and has none.
   A progressive resolution publishes no `disposition`, so the failure-award predicate is false for it and a progressive craft awards nothing there.
5. Complications are strictly DOWNSTREAM of the award and never influence it.
   A macro runs arbitrary code, and one that mutated the actor mid-award would corrupt the consumed-item and created-record bookkeeping the run depends on.
6. Error isolation is three nested guards: per complication, so one bad complication does not cost the resolution its others; per effect, so a failed effect roll still lets the macro request be made; and a whole-call guard at the engine site, so a complication can never turn a committed craft into a thrown one.
   A complication that cannot fire is a lost narrative beat; a throw here would be lost items.

### Run Progression

- On step success, advance to the next step.
- When the last step succeeds, mark run complete and clean up run state.
- On step failure, mark run failed and clean up run state.

#### Player-Initiated Advance

This subsection describes legacy crafting advance; version-1 crafting and gathering use the authoritative execution contract above and in `gathering-and-harvesting/spec.md`.
A matured legacy crafting step — one whose `timeGate.availableAt` has been reached, or that never carried a time gate — does NOT auto-advance: it requires a manual player trigger.
The player-facing Journal exposes this as its primary advance button (Complete stage, Complete on the final stage, Roll check for a disclosed check, Brew for alchemy), which routes a legacy run to `advanceCraftingRun` (see `ui-journal-app/spec.md` *Journal App (Player)*).

- Triggering re-invokes the crafting flow for the run's id (`advanceCraftingRun({ actorId, runId, recipeId, presentTools })` re-enters `craft(actor, recipe, { runId, componentSourceActors })`), so the same engine path that started the run advances it.
- On step success the engine advances `currentStepIndex` to the next step, or marks the run `succeeded` and cleans up run state when the last step succeeds.
- On step failure the engine fails the WHOLE run (`failed`) and cleans up run state; there is no per-step retry.
- Advancing requires ownership of BOTH the crafting actor (the craft writes results to it via `createEmbeddedDocuments`) AND every component-source actor (resolved from the run's persisted `componentSourceActorUuids`; an empty resolution falls back to the crafting actor's own inventory).
An unknown crafting actor is likewise blocked.
A non-owner is told to ask an owner or GM rather than the run advancing silently, because the craft writes directly to the actors with no socket-to-GM relay.

#### Maturity Asymmetry Between Run Types

A matured legacy crafting step waits for the manual trigger above.
By contrast, matured legacy gathering and salvage runs **auto-resolve** on world time: their timed-completion path resolves them without any player action (see *Salvage Execution* below and `gathering-and-harvesting/spec.md`).
The Journal therefore offers legacy gathering and salvage no trigger button, while version-1 crafting and gathering default to manual completion and expose their eligible actions explicitly.

## Alchemy Execution Lifecycle

Applies only when `CraftingSystem.resolutionMode === "alchemy"`.

### Preconditions

1. `features.multiStepRecipes` must be `false`.
2. Candidate recipes must satisfy alchemy signature uniqueness invariants from `data-models/spec.md` and `resolution-modes/spec.md`.

### Attempt Flow

1. Collect submitted ingredients from actor/component sources.
2. Resolve a unique matching signature.
3. If no signature matches:
   - return user-facing failure message,
   - consume submitted ingredients only when `alchemy.consumeOnFail !== false` (default true), consistent with `resolution-modes/spec.md` §Alchemy Mode,
   - record the attempt as failed run history.
4. If signature matches:
   - resolve the target recipe + ingredient set,
   - execute provider-specific routing (`ingredientSet` or `check`),
   - if routed output does not resolve to a valid result group, abort with a crafting-system misconfiguration error BEFORE any consumption — no ingredients, currency, or tools are consumed or broken — and report failure (never a player success with zero items),
   - if routing returns a reserved failure keyword, apply alchemy failure policy: consume ingredients per `alchemy.consumeOnFail` (default true), and apply tool breakage per `craftingCheck.consumption.breakToolsOnFail` (default false),
   - on success, consume inputs and create outputs normally.
5. Learn flow:
   - recipes are learned only on successful completion,
   - learning runs only when `alchemy.learnOnCraft === true`.
6. Visibility flow:
   - when `learnOnCraft === false`, recipes remain hidden to non-GM users.

### History Recording

1. Completed crafts and failed attempts are recorded.
2. Failed attempts include no-signature failures and failed checks.
3. Player history visibility is controlled by `alchemy.showAttemptHistoryToPlayers`.
4. A no-signature fizzle records a failed, recipe-less run-history entry (`recipeId: null`, `isFizzle: true`, `status: "failed"`).
   The entry is archived straight to history and never enters the active-runs container.
   Recording is unconditional; the entry is player-visible only when `alchemy.showAttemptHistoryToPlayers` is enabled.
   It carries no recipe or signature information, so it can never leak an undiscovered recipe, and is pruned only when its crafting system becomes invalid (not as an unknown-recipe run).

The `alchemy.showAttemptHistoryToPlayers` flag now governs two distinct concepts:

- Its existing role gates player **visibility** of the always-recorded run/attempt history (default true).
- Additionally, it gates **recording** of the per-character workbench dead-end memory (`Actor.flags.fabricate.alchemyDeadEnds`) — an append-only, deduped array of canonical `componentId:qty|...` signature keys per crafting system, written on a fizzled brew.

The dead-end memory is distinct from run history: it is leak-safe (a fizzle matches no enabled recipe, so it grants no recipe visibility) and is consumed only by the workbench status model to flip an `untried` bench to `no-reaction`.

## Time and Currency Requirements

- If the system-level requirement toggle is disabled, step-level values are ignored.
- `timeRequirement` stores duration fields (`minutes`, `hours`, `days`, `months`, `years`) to capture GM intent.
- Runtime execution normalizes duration fields to a world-time target timestamp for gate checks.
- A step with time gating is incomplete until world time reaches the target completion timestamp.
- Fabricate listens to the `updateWorldTime` hook, and checks game time on startup, to mark recipes and steps with a time requirement as completed, and subsequently notify users.
- A craft blocked because the world's currency configuration cannot be resolved MUST report that configuration reason, not a missing-materials shortfall.
  This holds on the path where no currency spend was ever selected — the misconfiguration prevents selection, so a gate that only inspects selected spends never runs and the player is otherwise told they cannot afford a cost the system could not price.
- A currency requirement's failure message MUST state the cost and MUST NOT state a have/need ratio, because those numbers count ingredient occurrences rather than coins.

## Effect Transfer Semantics

Effect transfer runs only when all three conditions hold: `recipe.transferEffects === true`, `CraftingSystem.features.effectTransfer === true`, and `CraftingSystem.features.essences === true`.

1. Determine contributing essence IDs from resolved ingredients using the same item-flag-first, component-definition-fallback essence resolution used by craftability checks.
2. Skip any contributing essence whose definition is DISABLED (`EssenceDefinition.enabled === false`), before its source is resolved.
   A disabled essence carries no behaviour onto a crafted result, so its effects are not collected; its quantities still match, accumulate and are consumed.
   A contributing essence with no definition at all — one deleted between a timed craft's START and FINISH — is skipped without throwing.
3. For each remaining contributing essence, resolve the essence source from `EssenceDefinition.sourceComponentId` when present, then from that component's `originItemUuid` or compatible source evidence when available.
4. If no source component is configured, use legacy `EssenceDefinition.sourceItemUuid` as compatibility input when it resolves directly to a Foundry item.
5. Skip stale source components, missing source item UUIDs, and unresolved legacy source UUIDs without throwing.
6. Transfer collected effects to created result items using the standard effect-transfer pipeline.

Transfer scaling by essence quantity is out of scope for this phase.

The anti-stacking veto stays FLAG-derived and is deliberately not made essence-aware.
It is computed from `recipe.transferEffects` and `features.effectTransfer` BEFORE the contributing-essence walk, so a result whose every contributing essence is disabled still declines to stack onto an existing plain item — exactly as a result whose every essence source is unresolvable already does.
Narrowing it would make stacking depend on a mid-session GM toggle, which is the hazard the behaviour gate exists to prevent.
There is therefore no symmetry with the property-macro veto described below, which IS an OR across the macros that actually applied a path.

## Essence Property Macros

The sibling essence-carried behaviour to effect transfer: it walks the same contributing-essence set and shares the same `features.essences` gate.

An `EssenceDefinition.propertyMacroUuid` names a script Macro run against the item data of every result the essence contributed to, before that item is created.
In addition to the shared property-macro context (`data-models/spec.md` *Property Macro Contract*), each essence macro's context carries `essence` (the resolved `EssenceDefinition`) and `essenceQuantity` (that essence's resolved quantity for this result), so a macro shared across essences can identify its own contribution.

1. Two gates apply, and both are read explicitly: `CraftingSystem.features.propertyMacros === true` (which defaults to false) AND `CraftingSystem.features.essences === true`.
   Essence contributions are resolved regardless of the master switch, so the macro loop cannot inherit that gate from the contribution walk.
2. The contributing set is the resolved-essence map for the craft; an essence contributing nothing does not run.
3. A DISABLED essence's property macro does not run, per the essence behaviour gate.
4. Macros run in ESSENCE-LIBRARY order — the system's `essenceDefinitions` order, filtered to the contributing set — and never in resolved-essence map order, which is accumulated over consumed items and is neither stable nor GM-authorable.
5. Every essence macro runs BEFORE the result's own `propertyMacroUuid`, so a recipe-specific macro is the last writer.
6. Each macro returns a flat map of property PATH to value; `null` or `undefined` is a no-op and a non-object or array return is warned about and ignored.
   Returns are applied per macro, in loop order, immediately after that macro returns — never merged into one map first, because a subtree return and a leaf return are not order-equivalent under a merge.
   Two essences writing one path is supported, resolves last-writer-wins, and is not an error.
7. Each macro is isolated: a throw fails that essence only, and every later macro still runs and still applies.
   Isolation covers APPLYING a macro's return as well as running its body, because writing a returned path can itself throw when an intermediate segment of that path is `null` or a primitive — shapes that are ordinary in real item data — and the macro loop runs after ingredient consumption, currency deduction and tool wear, so an escaping throw would destroy the inputs and produce no result item at all.
   A path that cannot be written is logged and skips the remaining paths of THAT macro only, without a user-facing notification.
   A `propertyMacroUuid` that does not resolve to a `script` Macro carrying a string command is likewise logged and skipped SILENTLY, because a per-essence-per-result notification would report a GM-side authoring defect on the crafting player's screen on every craft in the system.
   Only a macro BODY throw raises a user-facing notification.
   The `script` type is checked at craft time and not only where the macro is linked: `command` is a required string on chat macros too and the Macro type defaults to `chat`, so a chat macro whose command is not valid JavaScript would otherwise be compiled and throw, and imported systems and hand-edited settings never pass through the editor's drop handler at all.
8. A result that ANY macro — essence or result — mutated must never merge into an existing stack, because stacking discards the mutated item data wholesale.
   The stacking veto is the OR across every macro that applied at least one path.
   A macro that applied some of its paths before one of them failed to write counts as having applied, because the item data really was mutated.
9. Essence property macros also run for SALVAGE awards, live, with the salvaged component's own essences as the contributing set, consistent with effect transfer already running at that seam.
   Salvage never transfers effects (its synthetic recipe view sets `transferEffects: false`), so the macro half is the only essence-carried behaviour reachable there.
10. A time-gated craft evaluates the disabled-essence gate from the enabled-ness snapshot taken at START (see `data-models/spec.md` *CraftingRunStep*), never from the live definitions.

## Complication Macros

A component complication may name a `macroUuid` (`data-models/spec.md` § Component requirements 19-25 and § Property Macro Contract).
The contract is CROSS-ACTIVITY — it governs progressive crafting, progressive salvage and progressive gathering alike — and it is defined ONCE, here.
`gathering-and-harvesting/spec.md` references this section rather than restating it, which is what keeps the cross-activity argument for the record's placement from being contradicted at the spec level.

This section is not in `integrations/spec.md`, deliberately.
That spec governs INBOUND third-party integration and its first principle is that users must never be required to write, paste or maintain macros; recording a GM-authored macro hook there would read as an exception to the principle it exists to state.
The codebase's convention is that a macro contract lives with the surface that owns it, deferring the shared payload shape to `data-models/spec.md` § Property Macro Contract, exactly as § Essence Property Macros does.

### Extend, never constitute

A macro may EXTEND a Fabricate capability; it may never CONSTITUTE one.
A complication satisfies that rule and adopts every condition a future macro seam attaches:

1. The complication is a complete, authorable Fabricate capability WITHOUT a macro.
   Its name, description, severity, audience, conditions and effect roll all work with no macro attached, and the macro is a strictly optional second effect.
2. Nothing in Fabricate's behaviour is delegated to the macro.
   No award, no consumption, no run state, no chat visibility and no player-facing outcome depends on a macro running, or on what it returns; a complication's macro return is not read and nothing is applied from it.
3. A world that never authors a macro loses no capability, and a macro that never runs — because none is connected, because it does not resolve, or because it throws — leaves the resolution exactly as it was.

### GM-authoritative execution

**Every complication macro executes on a GM client**, so its authority does not depend on whether the activity was time-gated.
The elected executor is Foundry's own designated active GM, which is a pure function of replicated user state that every client evaluates identically; a hand-rolled "first active GM by id" would elect an assistant over a gamemaster and is wrong.

The acting client commits the award, posts the player-facing card itself, and RELAYS the complication to the elected GM.
There is no new socket: Foundry registers exactly one socket event per package, so this is a new action on the module's existing channel, dispatched from the single router inside its own guard, because a throw on one payload must never starve the others sharing the channel.
The module manifest's socket opt-in is a hard prerequisite of this whole section; removing it would silently discard every emit with no error anywhere.

### The relay payload carries ADDRESSING ONLY

The payload names the crafting system, the component, the authored complication, the stage occurrence, the resolution and the acting actor, plus the outcome facts an output echoes.
**It carries no `macroUuid`, no `visibility`, and no name, description, severity, chat content or speaker.**

- The elected GM RE-READS the authored complication from its OWN copy of the `craftingSystems` world setting and takes every executable and disclosure decision from that lookup.
  A payload naming a component or a complication that does not exist there is DROPPED.
  A forged payload can therefore do no more than fire a complication the GM themselves authored.
- The sender is the SERVER-ATTESTED socket sender, never a value carried in the request.
  A blank or absent sender is refused fail-closed.
- The GM RE-AUTHORIZES the addressed actor against that attested sender's own permission, directly.
  **Any ownership predicate whose first disjunct reads `isOwner` is INERT on a GM-side apply path**, because `isOwner` resolves against the ambient user and is unconditionally true for a GM on every document in the world; such a predicate would pass for a sender who owns nothing and would never consult the sender at all.
- The speaker and the acting actor are resolved GM-side from the addressing, never read from the payload.
- Inbound deliveries are rate limited per sender, applied LAST so a malformed or unauthenticated message never consumes a sender's budget, and charged per MESSAGE rather than per complication.
- **A message is addressed to ONE crafting system and ONE actor, so the unit of relay is the addressed `(craftingSystemId, actorUuid)` pair, not the run.**
  Both are authorization inputs — the GM re-reads the authored complication from that system's record and re-authorizes that actor against the attested sender — so neither can be carried per entry without moving the authorization decision onto the wire.
- ONE resolution is therefore always exactly ONE message, however many complications it carries.
  A **bulk salvage** relays one message per distinct addressed pair, which is exactly one for the ordinary run and is bounded above by the **25-target selection cap** (`ui-crafting-app/spec.md` § Bulk Salvage Execution) in the worst case, where every selected row names a different actor or system.
  What is forbidden is the PER-ROW emit: a run of N rows against one pair must relay once, not N times, or a long run silently loses its tail on a path the player never sees.
- **The per-sender bound is sized against that worst case, not against the ordinary one.**
  The legitimate ceiling in one window is the selection cap times the number of fully fanned-out runs a window can hold, plus headroom for deliberate one-at-a-time resolutions and for a collapsed crafting chain, which relays once per step.
  A bound sized on "a bulk salvage of any size is one message" reopens exactly the silent tail loss this requirement exists to close, because two selection-capped multi-actor runs inside one window legitimately spend fifty units.
  The refusal is silent to the player by construction — it is a GM-side drop of a narrative beat — so the bound must not be reachable by ordinary play; making a scripted flood useless is the only thing it is for.

The residual abuse surface is stated precisely: an authenticated player can ask the GM to fire complications their own actors are eligible for, at the limiter's bound.
That is a self-inflicted nuisance rather than privilege escalation.
The stage bucket, the result id and the effect-roll total are client-supplied outcome facts the GM cannot verify, so a GM-facing output presents them as the acting client's CLAIM rather than as GM-attested.

### The `script` gate is a call-site check, at the site where the macro RUNS

The `type === 'script'` check stays a CALL-SITE check for the reason § Essence Property Macros requirement 7 gives: `command` is a required string on chat macros too, the Macro type defaults to `chat`, and imported systems and hand-edited settings never pass through an editor's drop handler at all.
The shared macro runner is UNCHANGED by this feature; centralising the gate into it would turn a chat-type essence property macro's deliberate silent skip into a per-essence-per-result error notification.

That call site is the **GM-side apply body**, not the acting client.
Compendium ownership is GM-configurable per role, so an acting player's resolution of a uuid can miss a macro the GM resolves fine; gating on the acting client would silently drop a valid macro and make the "report the miss on the GM-facing output" rule incoherent.
The uuid is resolved at the gate AND again inside the runner, deliberately: settling "is this a script macro at all" before entering the try is the only way to distinguish a broken GM link, which is silent, from a macro that blew up, which is reported.
A uuid that does not resolve to a script macro is skipped and reported on the GM-facing output, because pack ownership is a real GM-facing case.
That report rides the GM-only complication card, which is posted for a skipped or failed macro even when the addressed system's `features.chatOutput` is off and then carries the faulted complications alone, because that toggle suppresses the result narration Fabricate composes and never the report of a configuration only the GM can repair.

### No GM connected: DROP, not block

With no elected GM:

- The award, the player-facing card and the run record are UNAFFECTED, because the award commits on the acting client before the relay.
- A GM-only output is not created and is dropped.
  It cannot be created locally: a player may not author a message as the GM, and one they did author would render in their own sidebar.
  It must not be written to the run record either, because that record is an actor flag the player can read.
- No macro runs.
  A player-client fallback is FORBIDDEN: it would reintroduce the authority split this design removes, on exactly the path where no GM is watching.
- Player-visible complications are unaffected, because they ride the card the acting client builds and posts.
- The drop is reported as a local warning on the acting client and never to the player.

This deliberately DIVERGES from a blind gathering start, which BLOCKS when no GM is connected (`gathering-and-harvesting/spec.md` § Blind Gathering).
A complication is strictly downstream of a committed award, so blocking it would strand a completed craft.
There is deliberately no "delivered when a GM next connects" promise: a non-GM client may not author a GM message, must not write the run record and cannot write a world setting, so there is no store such a promise could be kept from.

### Delivery is at-most-once, may be silently lost, and is not ordered

The relay is fire-and-forget: an elected GM reloading, disconnecting or erroring mid-handler drops the message with no retry and no persistence.
**This is accepted**: the award is already durable, and a lost complication is a missing narrative beat rather than a lost item.
A far-side failure is contained by the executing client's own guards and never propagates back to the acting client, which has already returned.

Only the EMISSION is ordered — after the award commits, before the chat card is posted.
A GM-side macro executes asynchronously and may complete after the card; complication macros are not ordered relative to each other or to the card, and a macro must not assume it can mutate the card it was fired alongside.

**A complication macro must tolerate running more than once.**
Deliveries are de-duplicated per executing context on `(resolutionId, resultId, complicationId)` in a bounded, non-persistent set, and every one of the three parts is load-bearing: `complicationId` alone repeats across components, `resultId` is what keeps two legitimate firings of one complication on two occurrences of one component apart (`resolution-modes/spec.md` § Once per result entry, never once per component), and `resolutionId` is what keeps two legitimate resolutions apart.
Foundry elects a USER rather than a client, and a user may hold several sockets, so an elected GM with the world open in two tabs is two contexts with two empty sets: the duplicate that case produces is a STATED, ACCEPTED residual rather than a defect.
The addressing-only contract bounds it — a duplicate can only re-run the macro the GM themselves authored.

### Per-complication isolation

One complication's failure must not cost the resolution its others, at any layer: the condition roll, the effect roll, the macro resolve and the macro body are each isolated, and a macro that throws costs neither the award nor the next complication.

### An imported system cannot ship an executable body

`import-export/spec.md` § Reference handling classifies macro UUIDs as EXTERNAL references: an export carries the uuid, never the Macro document, so an imported system can only reference a macro the destination world already has.
That bounds the surface but does not close it — an import can still re-point a complication at a macro the destination GM already owns — which is why every complication macro uuid is surfaced to the GM at import time with its owning COMPONENT named.

## Persistence and Run State

- In-progress runs may be stored under `Actor.flags.fabricate.craftingRuns`.
- Run records should include recipe ID, current step index, selected ingredient data, and time-gate state.
- Runs must be cleaned up when recipe/system destructive operations invalidate them (see `destructive-changes-and-migrations/spec.md`).

## Run-History Retention

The `craftingRuns` actor-flag shape is defined in `data-models/spec.md` (*Crafting Runs Flag*); the `salvageRuns` shape is defined in this spec (see *SalvageRun Actor Flag* below).

### Retention Limit

- Both `craftingRuns.history` and `salvageRuns.history` are capped at a maximum of **50** entries per actor.
- The limit is a fixed module constant, not user-configurable.
- The default value is **50**.

### Ordering

- History arrays are ordered **most-recent-first** (newest entry at index 0).
- When a run reaches a terminal status (`succeeded`, `failed`, or `cancelled`), it is removed from `active` and prepended to `history`.
- The terminal transition is **durable under concurrent and multi-client writes**.
  A terminal run persisted to `history` by one writer is never lost to a later stale-cache write by another writer, another session, or the primary-GM world-time resume path.
  Persistence reconciles against the currently-persisted actor document (union `history` by run `id`; apply `active` add/remove against the fresh document) rather than overwriting from a stale in-memory cache.

### Truncation Behaviour

- After prepending a new entry, if `history.length` exceeds the retention limit, the array is truncated to the limit length by discarding the oldest entries (those at the highest indices).
- Truncation is applied immediately on every terminal-state transition; no deferred cleanup.

## Salvage Execution

### Purpose

Define the lifecycle and semantics for salvage operations — the inverse of crafting.
Instead of combining ingredients into a result, salvage decomposes a single component into one or more results.

### Prerequisites

- `CraftingSystem.features.salvage` must be true.
- `Component.salvage.enabled` must be true.
- `CraftingSystem.salvageResolutionMode` must be one of: `"simple"`, `"routed"`, `"progressive"`.
Alchemy is not supported for salvage because salvage always operates on one known component, not blind ingredient submission.

### Implicit Ingredient

Salvage has a single implicit ingredient: `N × this component`, where `N = Component.salvage.ingredientQuantity`.
The actor must own at least `N` instances of the component's source item.

### Lifecycle

Salvage is a single-step operation (no multi-step salvage):

1. **Validate**: Confirm the actor owns sufficient quantity of the component and all required Tools (`salvage.toolIds`).
2. **Time Gate** (if `Component.salvage.timeRequirement` is present): Create an active salvage run in `waitingTime` status and defer completion until the required world time has elapsed.
3. **Check**: Roll the salvage check for the active `salvageResolutionMode`.
A salvage check is usable only when its mode has an authored roll formula (`salvageCraftingCheck.simple|routed|progressive.rollFormula`); the optional simple check runs only when `salvageCraftingCheck.simple.rollFormula` is authored.
Routed and progressive salvage require their roll formula and fail loudly (with zero mutation) when it is missing.
A simple or routed salvage check grades against its resolved target in its evaluation's direction: a fixed target is the component's finite `salvage.dcOverride`, else the slot's `dc`, else 15, and an attribute target reads the actor's character value adjusted by the component's non-null `salvage.adjustmentOverride`, else the evaluation's `target.baseAdjustment`, with no macro and no recipe tier.
A target refusal, a progressive `sum/under` check included, aborts as misconfigured with zero mutation before any roll, and `salvage()` returns `misconfigured: true` with `data.targetRefusal` naming the reason.
4. **Resolve**: Determine result group by `salvageResolutionMode` rules (same as recipe resolution per `resolution-modes/spec.md`, but using salvage-specific settings).
5. **Consume**: remove N = `Component.salvage.ingredientQuantity` instances (default 1, any positive integer) of the component from the actor's inventory, matching §Implicit Ingredient and `data-models/spec.md`.
Apply tool usage/breakage as applicable.
A Definite Effect Refusal aborts the salvage, returning `{ success: false, refused: true, message }` that names the item and the reason.
It discards a run created by that call, completes a reused run `failed` with consumption complete-empty (a time-gated run forfeits its wait), and never blocks a later salvage.
On the consume-on-failure path, tool breakage still applies and consumption records complete-empty.
6. **Create**: Create result items on the actor.
7. **Complications**: fire the component complications a committed PROGRESSIVE award earned (see § Component Complications (progressive salvage) below).
8. **Chat**: when `features.chatOutput` is enabled, post a salvage result card on resolved success or rolled failure only (never on cancelled, misconfigured, or time-gated outcomes); card creation failures are non-fatal.
See the `ui-crafting-app` chat card contract.

If `Component.salvage.timeRequirement` is absent, salvage resolves immediately.
If it is present, the run must resume automatically when world time reaches the derived completion timestamp, following the same startup and `updateWorldTime` re-check pattern used for crafting time gates.

### Resolution Mode Application

- **Simple**: Exactly one success result group, plus a tolerated but inert reserved `role: 'failure'` group when a Simple salvage check formula (`salvageCraftingCheck.simple.rollFormula`) exists.
Additional groups are invalid and are dropped by normalization (see `data-models/spec.md` Component Requirement 5).
Optional pass/fail check.
On SUCCESS the engine awards `slice(0, 1)` — the first success result group, by index and with no role filter.
**Salvage routes to a failure group.**
`_resolveSalvageResultGroups` takes an explicit `disposition` argument.
Under `disposition: 'failure'` — reached only when `salvageCraftingCheck.failureResultPolicy` permits results on failure — `simple` selects the single reserved `role: 'failure'` group **BY ROLE, never by index** (the retain-one clamp guarantees index 0 is the SUCCESS group, so an index-based selection would award the full success salvage output on a failed check) and returns nothing when none is authored; `routed` selects by `component.salvage.outcomeRouting[outcome]` for the failing tier's name; `progressive` returns nothing, having one success group against a budget and no tier to mark.
Under `disposition: 'success'` — the default — every branch is unchanged.
**The failure award is REPORTED on every seam the success award is**: the created records are threaded into `completeRun`'s `createdResults` in the success branch's shape (that record persists into the actor's run-container flag, so an empty list beside real items leaves a durable contradiction), passed to the salvage chat card — whose failure branch gained a results section of its own, having previously read neither `model.results` nor rendered one — and returned as `results` rather than `null`, which is what the bulk-salvage surfaces read.
The failure branch builds the salvage recipe view the success branch builds.
- **Routed**: Check is mandatory and requires an authored `salvageCraftingCheck.routed.rollFormula`.
  The engine-evaluated routed salvage check rolls the configured formula and maps the total onto
  an outcome tier whose NAME is the `outcome`; with no authored formula the salvage fails loudly
  (zero mutation).
  `Component.salvage.outcomeRouting` maps outcomes to result groups.
- **Progressive**: One result group with ordered results.
  Check is mandatory and requires an authored `salvageCraftingCheck.progressive.rollFormula`.
  The engine-evaluated progressive salvage check rolls the configured formula to produce the
  numeric `value`; with no authored formula the salvage fails loudly (zero mutation).
  Awards are evaluated using `salvageCraftingCheck.progressive.awardMode`.
  The order the awards are spent down is governed by `Component.salvage.allowPlayerResultReorder`
  (default `true`) — see `resolution-modes` §Player Reorder for the full contract.
  The order is read from the run record's captured `resultOrder`, never from settings, and a
  salvage with no run record uses the authored order with no settings fallback.
  The permission is gated at read time, so a GM toggling it off mid-run takes effect on that run.
  The Inventory tab's salvage panel (`InventorySalvagePanel.svelte`) is the first UI caller of
  `CraftingEngine.salvage`: players reorder Progressive stages via the store's reorder/reset
  actions persisted under the `salvage:<systemId>:<componentId>` scope, honouring
  `Component.salvage.allowPlayerResultReorder` (cross-reference `ui-crafting-app` §Player Salvage Surface).
  The GM toggle is authored policy, exported and honoured.

### Component Complications (progressive salvage)

A progressive salvage fires the component complications of its YIELD components — the components the ordered stages produce — on the same contract progressive crafting uses (`resolution-modes/spec.md` § Component Complications).

1. **The firing point is between the award and the card**: after the result items are on the actor and the run is completed, and before the salvage chat card is posted.
   The ORDERING is award, then complications, then chat, and it is fixed: the card reports what fired, and a complication is a consequence of an award that already happened.
2. The ordered stage list and the award report are captured BESIDE the resolution they must agree with, and held until the firing point.
   Completing the run reassigns the run record, and the ordered list is read off the run's captured `resultOrder`, so re-deriving the list after the completion write would silently fall back to the AUTHORED order for a run whose completed record does not carry the capture — and a complication would then name a different stage from the one the award actually spent against.
   The runless invariant of § Resolution Mode Application is unchanged: no run manager means no run, no captured order, and the authored order, with no settings fallback.
3. **The FAILURE branch fires nothing, and needs no site.**
   Progressive salvage returns no result group on a failed check, so a failed progressive salvage has no stages, no award and no candidates.
   This is a stated requirement rather than an implementation consequence, so that adding a failure-award path to progressive salvage later cannot silently acquire complication firing.
4. A component appearing several times in the ordered list contributes several stage occurrences, each with its own result id and each its own award, so each fires its complications independently and every firing names the occurrence that produced it.
   Neither the engine nor any surface may collapse those firings onto one occurrence, and none may mark every occurrence of a component from a single firing.
5. **`firedComplications` is written onto the salvage run record**, as `[{ resultId, componentId, complicationId, buckets }]`.
   `resultId` is REQUIRED and is the same id class the awarded-result ids use, because firing is per stage OCCURRENCE and so is the player's per-stage surface: keying on `componentId` alone would mark every occurrence of a component fired, or none, and would make several genuine firings indistinguishable from one another.
   The list MAY therefore hold several records differing only in `resultId`, and a writer MUST NOT de-duplicate them.
   `buckets` is a LIST for the persisted shape's sake; a firing belongs to one entry, so it carries that entry's one bucket, and a record written before the per-entry firing rule may still hold several.
6. **The run record is REDACTED at write time.**
   It is written through the player-safe projection, never through a role-aware filter: the salvage run record is an actor flag replicated to every client with permission on that actor, so a projection parameterised on the acting user's role would write `gmOnly` complications into a player-readable document every time a GM was the acting user.
   No `gmOnly` complication, and no `when`, `rollCondition`, `effectRoll` or `macroUuid`, may reach that record.
   The same rule governs every engine return a player-facing surface reads.
7. **Bulk salvage batches delivery.** Each row is its own resolution and fires its own complications, but the whole run's GM requests are delivered as ONE message alongside the aggregate card rather than one per row (see § Complication Macros).

### Failure Consumption and Failure-Result Policy

Two ORTHOGONAL axes, and a system may author any combination of them: what a failed attempt COSTS, and what it PRODUCES.

**The produce axis** is `salvageCraftingCheck.failureResultPolicy` (`'never' | 'perRecord' | 'always'`, see `data-models` requirement 35 and `resolution-modes` §Check Source).

**The consume axis** is the pair below, both GM-authorable on the Salvage route's On-failure section, persisted since 1.7.0.
**Both defaults are traps, and BOTH must be mirrored by any projection of them.**
`consumeComponentOnFail` defaults **TRUE** via `!== false`, so a projection that drops it INVERTS a system authored `false` rather than merely losing it.
`breakToolsOnFail` is read as `(consumption?.breakToolsOnFail ?? consumption?.consumeCatalystsOnFail) === true` — a **legacy alias**, default FALSE — so a projection reading the new key alone silently flips a pre-1.7.0 system's break-tools setting from ON to OFF the first time a GM opens the section and saves.
The store projection mirrors the normalizer's new-then-legacy read exactly, as the crafting projection already does.

- `salvageCraftingCheck.consumption.consumeComponentOnFail`: if true (default), the component is consumed even on failure.
- `salvageCraftingCheck.consumption.breakToolsOnFail`: if false (default), Tools are not broken on failure.
It was renamed from the legacy `consumeCatalystsOnFail` by the 1.7.0 migration (normalization still reads the legacy key as a fallback).

When `Component.salvage.timeRequirement` is present, these policies are evaluated when the timed salvage run completes, not when it is first started.

### SalvageRun Actor Flag

Active and historical salvage runs are stored alongside crafting runs:

```js
Actor.flags.fabricate.salvageRuns = {
  active: {
    [runId: string]: SalvageRun,
  },
  history: SalvageRun[],
}
```

```js
SalvageRun = {
  id: string,
  actorUuid: string,
  userId: string,           // the user who STARTED the run
  craftingSystemId: string,
  componentId: string,

  // The player's progressive result order, CAPTURED at run start (a list of result ids,
  // or null when there was none). The award path reads the order from here and never
  // from settings, so a world-time resume awards down the starting user's order however
  // wins the resume race. See resolution-modes §Player Reorder.
  resultOrder?: string[] | null,

  status: "inProgress" | "waitingTime" | "succeeded" | "failed" | "cancelled",

  startedAt: number,
  updatedAt: number,
  finishedAt?: number,

  timeGate?: {
    requiredSeconds: number,
    availableAt: number,
    initiatedAt: number,
  },

  // Persisted field is `checkResult` (no `reason` key); the failure text is the
  // separate top-level `failureReason` below.
  checkResult?: {
    success: boolean,
    outcome?: string, // routed mode
    value?: number,   // progressive mode
    data?: object,
  },
  failureReason?: string, // top-level failure text (null on success)

  consumedComponents?: Array<{
    itemUuid: string, // no `actorUuid` on either salvage path
    quantity: number,
  }>,
  // Flattened tool-breakage evidence shared with crafting (written by
  // `_applyToolBreakage`). `componentId` and `broken` are load-bearing for the
  // salvage chat card and the Run Journal.
  usedTools?: Array<{
    actorUuid: string | null,
    itemUuid: string | null,
    quantity: number,
    componentId: string | null,
    broken: boolean,
    // checkDriven-only evidence and skip/marker fields, as in the crafting
    // CraftingRunStepState.usedTools shape (data-models):
    authority?: string,
    reason?: string,
    triggerId?: string,
    checkId?: string,
    virtual?: boolean,
    spared?: boolean,
    skippedImmune?: boolean,
  }>,
  createdResults?: Array<{
    itemUuid: string,
    // the producing component id, or `null` for pre-fix historical runs
    componentId: string | null,
    quantity: number,
    name?: string | null, // captured at award time; absent on pre-capture historical records
    img?: string | null,  // captured at award time; absent on pre-capture historical records
  }>,

  // Native Reconciliation's record, present only on history; a malformed value is dropped on read.
  gmReconciliation?: {
    disposition: "reconciled" | "abandoned",
    userId: string,
    userName: string | null,
    note?: string, // trimmed, at most 500 characters, omitted when blank
  },
}
```

### Destructive Change Rules

- **Mode change** (`salvageResolutionMode`): Disables any `Component.salvage` definitions that are invalid under the new mode (e.g., switching from routed to simple invalidates salvage defs with outcome routing).
Affected components have `salvage.enabled` set to false.
- **Feature disable** (`features.salvage = false`): Cancels all active salvage runs.
Salvage definitions on components are preserved but inert.
- **Component deletion**: Cleans up any active salvage runs referencing the deleted component.

## Public Crafting Hook Publication

### Purpose

Fabricate publishes a documented, stable Foundry hook when a crafting or salvage run ends, so other modules can react to crafting outcomes without depending on Fabricate internals.
It complements `Public Gathering Hook Publication` in the gathering spec, which governs the gathering hooks.

### Properties

- `fabricate.crafting.runCompleted` fires at most once for each crafting or salvage run that ends succeeded or failed, on the one client that resolved it.
- No single client sees every completion: a player's client sees only its own legacy crafts and immediate salvages, and the active GM's client sees every versioned run, timed salvage and group check but not a player's immediate salvage; a group check publishes once, at its finish, and a cancelled or expired one, or one a GM closes after an interruption, publishes nothing.
- The hook names are also exposed on `game.fabricate.api.HOOKS.crafting` once Fabricate is ready, so a listener registered earlier names the hook by its string.

### Requirements

1. The hook fires at most once per run, when the run reaches its terminal `succeeded` or `failed` state.
A rejected check, a misconfiguration, a refused salvage, a cancel and a stage that leaves the run in progress fire nothing.
A run that still owes an award choice fires when its last choice settles.
A choice forfeited when a prune removes its run's deleted content announces nothing.
An iterative run fires at its run terminal, not per attempt or rest.
An alchemy attempt that matches no recipe is a failed craft.
A bulk salvage fires for each item it salvages, as a salvage of its own.
A client that stops between a run's commit and its announcement, and a command that throws after its run reached its terminal, leave that run unannounced.
A subscriber that must count every run reconciles from the actors' run history when Fabricate is ready.
2. The hook fires after the run's side effects are committed, so subscribers observe the final state.
Runs that the startup world-time catch-up resolves fire before `fabricate.ready`, so a subscriber registers in its own module's `init` or `setup` hook.
3. The payload is a frozen, cloned object with these fields.
   - `schemaVersion`, currently `1`.
   - `kind`, which is `craft` or `salvage`.
   - `resolutionMode`, the crafting system's resolution mode for a craft and the salvage check mode for a salvage.
   - `status`, which is `succeeded` or `failed`.
   - `initiatedBy`, which is `timed` when world time ended the run and `immediate` otherwise.
   - `userId`, the user who started the run, and `viewerId`, the user whose client published the hook.
   - `actorId` and `actorUuid`, the crafting actor.
   - `craftingSystemId`.
   - `recipeId` and `recipeName`, which are `null` for a salvage and when redacted.
   - `sourceComponentId` and `sourceItemUuid`, the salvaged component and item, present on a salvage only.
   - `outcomeId`, the outcome tier of the check that ended the run, or `null`.
   - `secretCheck`, which is `true` when, as the hook publishes, the run's initiator is not a GM and cannot see the run's recipe, and always `false` for a salvage.
   - `createdItems`, a list of `{ itemUuid, componentId, quantity }` for every item the run created.
   - `runId` and `worldTime`.
`initiatedBy` is read from the trigger the request carried, so it is informational and not an authority.
4. The payload carries no check formulas, modifiers, dice or other check detail.
5. A run's checks are secret when its initiator is not a GM and cannot see its recipe, the visibility rule the check evaluator rolls by, applied to the run's initiator as the hook publishes.
That is read after the run commits, so a brew that its own craft discovers reads `false`, and the field can differ from how the check was rolled.
Recipe visibility is judged for the initiator, with the crafting actor and the run's component source actors, when the hook publishes.
A failed alchemy attempt and an alchemy attempt whose recipe its initiator has not discovered are redacted on every client.
A run whose `secretCheck` is `true` is redacted on a client that is not a GM's.
A redacted payload has `null` for `recipeId`, `recipeName` and `outcomeId`, and an empty `createdItems`.
A GM client's payload keeps a secret check's recipe, outcome and created items, so a module that relays payloads to players must not forward them when `secretCheck` is `true`, and a `false` does not prove the check was public.
6. Each path publishes on one client.
   - A craft that runs without a lifecycle version publishes on the client that called it.
   - A versioned craft publishes on the active GM's client, inside the GM's execution of the command that ended the run, and the requesting client never publishes.
   - A versioned run that world time matures publishes on the active GM's client.
   - An immediate salvage publishes on the client that started it, and a timed salvage on the primary GM's client when world time resumes it.
No single client sees every completion: a player's client sees only its own legacy crafts and immediate salvages, and the active GM's client sees every versioned run, timed salvage and group check but not a player's immediate salvage; a group check publishes once, at its finish, and a cancelled or expired one, or one a GM closes after an interruption, publishes nothing.
Two tabs of one GM user share that identity, and only the tab that executes the command publishes.
7. The hook is called with `Hooks.callAll`, so it fires only on the publishing client and is not sent to other clients.
The active GM that publishes a versioned run need not be the client that a premium module elects to write its own records.
8. Publication never throws into the crafting or salvage flow.
Payload construction and emission are guarded beyond Foundry's own listener guard, so a synchronous subscriber error is logged and does not change the run or the result returned to the caller.
A rejection from an `async` listener is caught by neither guard, so an async subscriber handles its own errors.
9. The hook name and payload shape are a public, backwards-compatible contract within a major version, and `schemaVersion` signals future change.

## UI Rendering for Multi-Step Recipes

When recipe-level `ingredientSets` or `resultGroups` are empty:

- The recipe detail/summary view MUST NOT render empty ingredient or result sections.
If recipe-level sets are absent, display the active step's sets or a step overview instead.
- Recipe list views SHOULD derive summary information (e.g., total ingredient count, result count) from the aggregate of all steps when recipe-level sets are empty.
- The recipe editor for multi-step recipes MUST present step-level editing controls and MUST NOT require recipe-level `ingredientSets` or `resultGroups` to be populated.
- Step navigation and status indicators MUST remain functional regardless of whether recipe-level sets are populated.

## Testing Requirements

- Unit tests for single-step and multistep behaviour.
- Unit tests for ingredient set/group semantics:
  - OR across ingredient sets
  - AND across groups within a set
  - OR within group options
- Unit tests for routed resolution per mode (`routedByIngredients`, `routedByCheck`) and the alchemy check-mode matrix (`none`, `simple` pass/fail incl. the reserved failure-group path, `tiered`).
- Unit tests for time/currency gate checks.
- Integration tests for end-to-end multistep crafting, resume, and completion.
- Unit tests for alchemy no-signature handling (failure + ingredient consumption + history entry).
- Unit tests for alchemy routing-mismatch handling (misconfiguration error + no player-failure consumption).
- Unit tests for alchemy failure consumption defaults and overrides.
- Unit tests for no-multi-step enforcement in alchemy mode.
- Integration tests for alchemy learn-on-success visibility behavior.
- Unit tests for salvage lifecycle (validate, check, resolve, consume, create).
- Unit tests for salvage resolution modes (simple, routed, progressive).
- Unit tests for salvage time-gated runs when `Component.salvage.timeRequirement` is present.
- Unit tests for timed salvage completion after world-time advancement.
- Unit tests for salvage destructive change handling.
- Unit tests for validation accepting empty recipe-level `ingredientSets` and `resultGroups` when explicit steps are present.
- Unit tests for validation rejecting empty step-level `ingredientSets` or `resultGroups` within explicit steps.
- Unit tests for `getExecutionSteps()` returning step-level data and ignoring empty recipe-level fields for multi-step recipes.
- Regression test: an explicit multi-step recipe with empty recipe-level sets and fully populated steps passes validation and crafts successfully end-to-end.
- UI render tests: recipe detail view does not render empty sections when recipe-level sets are absent and steps are present.
- Unit tests for run-history ordering: the newest terminal run appears at index 0 in `history`.
- Unit tests for retention-limit boundary: inserting the 51st entry causes the oldest entry to be discarded, and `history.length` never exceeds 50.
- Unit tests confirming truncation applies identically to both `craftingRuns.history` and `salvageRuns.history`.
