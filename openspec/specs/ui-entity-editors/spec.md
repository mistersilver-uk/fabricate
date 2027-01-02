# UI Entity Editors

## Purpose

Define the GM Manager's per-entity editors: the recipe editor, the component studio and the step editor.
Sibling UI surfaces and the cross-cutting UI rules are indexed by the Surface Map in `ui-integration/spec.md`.

## Recipe Editor

Scoped to a single crafting system.

The Manager recipe-edit view is a **five-tab editor** — Overview, Ingredients, Results, Tools, Validation — over a controlled local draft.
Every edit stages into that draft and commits in one `updateRecipe` call on Save (through the `allowIncomplete` authoring path, which gates on structural validity only); the `enabled` toggle is the single immediate exception, because enabling validates against the persisted recipe.
The shared header carries an `Unsaved` chip, `Back to recipes`, `Delete recipe` and `Save`, and every route exit runs the Manager confirm-discard guard.
A recipe whose ingredients or results are still empty is a persistable _incomplete shell_: it stays non-craftable (the engine gates on completeness) and the browse row shows the derived authoring-state pill for a recipe the activation check would refuse — `Incomplete` while it is on, `Can't enable` while it is off.
In an `iterative` system the browse row also shows "Needs iterative setup", or "N blocking", which counts the blocking iterative issues the editor's Validation tab lists.
It shows "Ready" when it has neither and no structural gap blocks enabling, so "Ready" never sits beside `Incomplete` or `Can't enable`.
The Recipes page lede then says that every recipe in the system resolves as Iterative.
While recipes of an `iterative` system need iterative setup, the Recipes page shows one warning notice, above the filter bar, that counts them over the system (a search does not shrink the count) and states that a recipe switched in kept its ingredients, tools, time and result sets, and that counters, end rules and routes are not guessed, so it cannot be crafted until set up.
It is absent at zero.

### Resolution-mode callout

Overview, Ingredients, Results and Tools — the tabs the mode shapes — each carry in their heading block a neutral callout naming the system's `resolutionMode`, describing it, and offering an action that routes to Crafting Settings; the action gives it `role="note"`.
Resolution mode is a property of the **system**, never of a recipe: the callout reports it and offers no per-recipe control, because the mode dictates the editor's whole shape (one ingredient set or many, tier routing, the alchemy result slots) from outside the recipe.
Access, Books & Scrolls and Validation carry no mode callout.
Its copy and icons come from the canonical `resolutionModeOptions` list that System Settings and Crafting Settings already render, whose iterative entry comes last, so no second, drifting table exists.

### No right rail

The editor has no right rail; Category and Step mode live on Overview, the access roster on the Access tab, and the books that teach the recipe on Books & Scrolls.
The Access tab is read-only; Books & Scrolls offers only the per-book remove described under `### Visibility Form`.
Each renders only when the system's canonical `visibilityMode` asks for it through the `craftingEffect(mode)` matrix: Access under `restricted`, Books & Scrolls under `item` and `knowledge`, and neither under `global`.
Authoring lives on the owning screen: the Access screen owns `recipe.access`, and Books & Scrolls owns book membership.

### Access rosters (restricted mode)

The Access tab's rows are **resolved in the admin store** and handed to the tab as display rows; the tab never resolves an id itself.
Three rules govern that resolution, and each exists because the naive alternative silently misreports who can craft a recipe:

- **A character's controlling players are a SET, not one user.**
  The runtime predicate grants access to any viewer whose **assigned character** is that actor **OR** who holds Foundry `OWNER` on it — a union, not a fallback chain.
  Each resolved character therefore carries `controlledBy: Array<{ id, name, avatar, assigned }>` (assigned-first, then name-sorted), never a singular "played by" field.
- **`ownership.default >= OWNER` reaches the whole table.**
  When it does, the character carries `sharedWithAllPlayers: true` and the Access tab renders **"Shared with all players"** — a distinct string, never "Played by ⟨one name⟩", which would tell the GM that one player got the recipe when in fact everyone did.
  With no controllers at all, the Access tab renders **no** sub-line rather than inventing an attribution.
- **GMs are filtered before ownership is tested.**
  `Document#testUserPermission` short-circuits every GM (Assistant GMs included) to `OWNER`, so the roster is derived from Foundry's non-GM `game.users.players` roster first.
  The same roster now backs the Access tab's grantable **Players** list, which previously offered GMs as targets even though granting one had no effect.

Granted **character** ids resolve over **every world actor**, not the player-character roster: the runtime predicate applies no type filter, so a grant naming a non-player-character actor is still honoured by the engine and must still be displayed.
An id that no longer resolves (a deleted actor or user) is **dropped from display and never persisted away** — rendering the Access tab must not mutate the grant.
The rosters re-project on user CRUD and on actor CRUD, with `updateActor` key-filtered to `ownership` / `name` / `img` changes so an ordinary HP update does not re-project.

### Base Form

- Name (implemented in Manager)
- Description (implemented in Manager)
- Category (always includes reserved `General`) — implemented, on the Overview tab
- Locked toggle — see `### Locked`

In Manager, the recipe-edit identity card additionally edits a player-facing image (via the FilePicker) and an `enabled` on/off toggle alongside Name and Description.
The editor header shows the recipe's image, its name, and a `⟨category⟩ · ⟨resolution mode⟩` sub-line.

The Overview tab additionally offers an optional **Minimum success tier** dropdown, shown only when the selected system runs a `routedByCheck` check whose routed `type` is `fixed`.
Its options are that fixed check's success outcome tiers ranked ascending by `start`, preceded by a default `No override (use final tier)` entry, and it authors the recipe's `minSuccessOutcomeId`.
Selecting a tier makes a craft that rolls below it fail outright (see `resolution-modes/spec.md`); the control is hidden for relative-type checks and for non-`routedByCheck` systems.
Note: alchemy `checkMode: tiered` dispatches through the same routed-check runner but the engine forces `minOutcomeId: null` on that path, so a `minSuccessOutcomeId` carried on an alchemy tiered brew is inert at runtime — matching this control's hiding for alchemy (a value the GM cannot edit or clear here is also one the runtime ignores; see `resolution-modes/spec.md`).

### Category pickers

A category picker offers, after any inherit or leave-unchanged offer, `General` and then every assignable category of its own vocabulary in tree order, a child indented under its parent.
The recipe Overview, the component category card, both bulk edit panels and the import mapping modal are category pickers.
A category is assignable when it and its parent are switched on.
A closed picker shows a child as `Parent › Child`, and the stored value is always the category's own name.
A record whose category is not assignable, or names none in the list, keeps showing that value, marked as switched off, as not offered while its named parent is off, or as not in this system's list.
When the world category a component inherits is switched off in the system, the inherit offer says so.
A picker given no tree reads its vocabulary as a flat list.
Import name matching pre-fills only an assignable category.

### Visibility Form

Per-recipe visibility is authored on the **Access screen** (`recipe.access = { characterIds, playerIds }`), gated by the system's `visibilityMode: 'restricted'`.
The recipe editor itself carries **no** per-recipe visibility editor: the legacy `recipe.visibility { restricted, allowedUserIds }` card (gated on the superseded `recipeVisibility.listMode`) is retired, and `access` is read-forward-seeded from `visibility.allowedUserIds` for legacy systems.
The recipe editor's Access tab shows a **read-only** summary of the grant plus a deep-link to the screen that authors it.

If the system's visibility mode consumes an item or teaches by knowledge (`item` / `knowledge`):

- The recipe editor's Books & Scrolls tab lists **every** book/scroll that teaches it, because recipe↔book membership is **many-to-many** (`RecipeItemDefinition.recipeIds`, projected onto the recipe row as `recipe.recipeItemIds`).
  There is no book/scroll `kind` — `RecipeItemDefinition` manages every recipe item regardless of Foundry item type.
- Each row previews that book's name/image/source status (falling back to the legacy scalar `recipe.recipeItemId` only while the system's membership-basis marker is unset), offers Open item, and offers a per-book **remove**, which removes the recipe from **that** book's membership only and does **not** delete the shared definition.
  A multi-row selection can remove membership the same way from the recipe browser's bulk edit panel.
  A row whose definition's `originItemUuid` no longer resolves shows a missing/stale state and retains the link.
- **Adding** a recipe to a book is authored from the book's side (Books & Scrolls → the recipe-item editor stages `recipeIds` and persists on Save), or, for a multi-row selection, from the recipe browser's bulk edit panel.
  The recipe EDITOR still carries no drop zone and no "link another" affordance: a second SINGLE-recipe authoring path for the same many-to-many is duplication, not a capability.
  The bulk panel is admitted because it expresses an operation neither surface can — one membership change applied across a whole selection — rather than a second way to do what the Contents tab already does.
- Membership changes apply immediately (through `setRecipeBookMembership`), independently of the recipe draft's Save.

Owned copies match by UUID or resolved source UUID of the linked recipe item definition.
If the required linkage is missing, show a validation warning.

### Locked

`recipe.locked` is persisted and engine-honoured (`guardCraftStart` refuses a locked craft), and the Overview tab is where it is written.

A locked recipe stays **visible** to players but only a GM can craft it, a distinct concept that carries its own copy and its own hooks.

The lock write path is **never gated**, in either direction, in explicit contrast with the enable toggle: a GM locks a recipe precisely while it is unfinished, so an enable-blocking validation issue must not also block locking it.
The change persists immediately (like `enabled`), outside the recipe draft's Save.

### What players see

Each component line of a recipe, and each Tool it needs, can say what a player reads about it on the Crafting tab (`ui-crafting-app/spec.md` § Item details).
The settings are a `disclosure` on the line, or a recipe's `toolDisclosures` for a Tool (`data-models/spec.md` § Disclosure), and every edit stages into the recipe draft and commits on Save with the rest.

- **Where they appear.**
  The Ingredients tab offers them on a component option and an All-of part, the Results tab on a component result, a choice member, an All-of part and a progressive stage, and the Tools tab on a Tool and each any-one-of alternative.
  A tag, currency or essence option, and a currency or knowledge result, offer none.
- **Which modes offer them.**
  The controls are drawn only in the modes that read disclosures: `simple`, `routedByIngredients`, `routedByCheck` and `progressive`.
  In `alchemy` and `iterative` they are absent, so a GM who moves a system to one of those modes stops hiding its results.
- **The row's controls.**
  They sit on the row's first line, right after the name field, as two 26px icon buttons.
  "What players see" opens the dialog and reads lit while the line departs from the default (None, Yours or an open Item sheet), and its tooltip summarises the setting.
  On a component result the eye hides it until crafted, carries `aria-pressed`, and names its row.
- **The dialog.**
  "What players see" edits a copy that Done hands back whole and Cancel drops, so nothing reaches the draft before Done.
  A segmented None, Component, Yours chooses the description, and Component is chosen on a line nobody has set: None shows the picture and name, Component shows the component's own text, and Yours shows text written for this recipe.
  Yours with no text leaves Done unavailable rather than disabled, described by "Write a description first.", which the footer status says too.
  A toggle lets players open the Item sheet, and its note names the players who hold Observer access.
  The dialog resolves the Item with async `fromUuid` when it opens, tests each user who is neither a GM nor banned by the rule the player's sheet button follows (`ui-crafting-app/spec.md` § Item details), names their character or, where they have none, the user, and says when nobody qualifies.
  A Tool's dialog never offers hiding, and a hidden result's dialog heads its description "Description once crafted".
- **Hide until crafted.**
  A hidden result opens a body beneath its row with "Call it" and "Describe it", both optional, and a closing line stating what the player sees until the character has made it: "Until it’s crafted, the player sees: {text}", or that there is no description and the player just sees the unknown item.
  Showing the result again keeps its stand-in words in the draft, so turning the eye back on restores them, and saving a shown result stores none.
- **Hiding later.**
  Hiding a result that characters have already made hides it again from them, because only an award made while it is hidden is recorded (`data-models/spec.md` § Discovered Results Flag).
- **Row edits.**
  Picking another component on a row, or retyping it, drops the line's setting, and moving a row into a choice group or an All-of keeps it.

#### Scenario: Yours with no text

- **WHEN** the GM chooses Yours and writes nothing
- **THEN** Done is unavailable and the footer says "Write a description first."
- **AND** Done stays reachable by keyboard

#### Scenario: A system moves to alchemy

- **WHEN** a system's mode changes to `alchemy` or `iterative`
- **THEN** the recipe editor draws no "What players see" control and the stored settings are kept

### Recipe crafting-check modifier control

The Overview tab's per-recipe crafting-check modifier control (`RecipeCraftingModifierField.svelte`) is shown **only** under the system's `bySubject` combination rule — rendered "By recipe" on this activity — and only when the WORLD modifier library resolves non-empty for that system.
`bySubject` is the one rule that defers the selection to the recipe author, so it is the only rule under which this tab has anything to say about check modifiers.
Under `addAll`, `highest` and `playerPicks` the tab is **silent** — no control and no callout: a control the engine will ignore is worse than no control, and a callout explaining its absence would appear on every recipe of every system that never chose `bySubject`.

Under `bySubject` with a catalogue, exactly one of two mutually exclusive dispositions renders, in this priority order:

1. **Inert callout** — shown when the system's active check applies no check modifiers, for one of TWO causes: `noCheck` (this resolution mode rolls no crafting check at all) or `noFormula` (a check slot exists but has no authored roll formula).
The third cause, `noPlaceholder`, is REMOVED together with the roll-formula placeholder it named: the resolved scalar is appended to whatever the GM authored, so "a formula is authored but never references it" is not a reachable state.
`noCheck` and `noFormula` remain, and their copy states the real remaining cause **without naming any placeholder**, because a GM told to reference one would be told to do something that does nothing.
The control gains no new state.
   The control is replaced entirely — nothing authored here could change a roll — and the callout names which cause applies from the recipe's point of view (distinct copy from the Checks card's equivalent notice).
   The callout wins the priority order precisely BECAUSE the rule delegates here: the system asked this recipe to pick, and its picks would reach no roll.
2. **Controls** — the grid renders a picker cell for the eligible-id subset.
   There is **no combination-rule select**: a recipe chooses WHICH modifiers apply, never HOW they combine.

The per-recipe select-row grid's worst case is **three** cells — Category, the picker cell, and _at most one_ of Check tier / Minimum success tier — because the picker cell hosts its own tri-state select (**Inherit system default** / **Custom set** / **No modifiers**) rather than adding a further grid cell.
Check tier and Minimum success tier are mutually exclusive by construction and never render together: `resolveRecipeFixedOutcomeTierOptions` offers a minimum tier only for `routedByCheck` + `fixed`, while `resolveRecipeCheckTierOptions` under that same mode offers tiers only when the routed type is **not** `fixed`.
Under a fixed roll-under target the Check tier options read `{name} (Target {dc})` and `Default target`, and under a character value `{name} (−2)` or `{name} (×½)` and `Default · base adjustment`, never a DC.
Under a counting check the Check tier options read `{name} · {n} successes` (`{name} · 1 success`, or `{name} · — successes` when a tier sets none) and `Default · {required} successes`, and the editor header's check fact names the same count, never a DC.
Selecting **Custom set** seeds the pill row from the recipe's own eligible ids (falling back to the system default set, so "customize" starts from what the recipe was inheriting), TRUNCATED to `craftingCheck.maxModifierPicks` so the seed never shows picks the engine would not roll; selecting **No modifiers** writes an authored empty `modifierIds` array (nothing is appended to that recipe's check roll); selecting **Inherit system default** drops the `modifierIds` key.
Clearing the LAST selected pill under **Custom set** posts an authored empty array (`{ modifierIds: [] }`), never `null` — posting `null` would silently become _Inherit_, which is the defect this control replaces (a GM could not express "this recipe gets no check modifiers" at all).
Under **Inherit system default** the pill row is replaced by a read-only line naming the inherited set through the active language's list formatting (or stating that the system default set is empty, so no check modifier applies to this recipe).

**Deleted-modifier note.**
The control SHALL count a stored pick as eligible, un-marked or missing, through `partitionPickedModifierIds` in `checkModifierResolver.js`.
WHEN a stored pick names a modifier that is no longer in the Modifiers library, the control SHALL show a note that the chosen modifier no longer exists, so it is hidden and does nothing.
The note SHALL say how to clear it, because the deleted pick has no chip to remove: set Eligible modifiers to Inherit system default or No modifiers, which resets the other picks too.
The note SHALL NOT promise that the modifier returns.
The all-hidden placeholder SHALL NOT replace the row text while any stored pick is missing.
The cap SHALL count only eligible picks.
The note SHALL be part of the control's accessible description.
WHEN a stored pick is in the Modifiers library but not marked by the check, the control SHALL show the un-marked note, which promises its return.

**Pick cap disclosure.** When the system's cap is bounded, the picker states it in words beneath the pills ("This system lets a recipe pick one check modifier." at a cap of 1, otherwise "…up to N check modifiers."), and adds an at-cap clause once the recipe has picked that many.
An unbounded (absent) cap renders no sentence at all, because there is nothing to disclose.
The add-menu button is disabled at the cap and an add is refused a second time in the toggle handler, which is what holds when the cap is lowered on the Checks studio while this editor is open — but neither is the invariant: `resolveEligibleModifierIds` truncates on read, so a cap lowered below what a recipe already picked is honoured whatever is on disk, and the recipe's stored picks survive intact.

A legacy `craftingModifier.policy` left on disk by a legacy world is CARRIED FORWARD untouched by every writer on this tab.
This surface no longer authors a rule and must not silently delete one either — dropping a key while editing a neighbouring one is data loss disguised as a set edit — and the key is inert regardless, because the resolver never reads it.

The inert statement is the shared `Callout` (tone `warning`, its Checks action giving it `role="note"`), full-bleed below the modifier grid.
It replaces the control the grid would otherwise hold rather than squeezing into a single grid cell, and it is never the tab's heading-block callout, which the resolution-mode callout already is.

**Five-mode active-check-formula table.** WHICH `craftingCheck` sub-config the active resolution mode actually rolls — the precondition for every disposition above — is resolved by `resolveActiveCraftingCheckFormula(system)` (`checkModifierResolver.js`), which maps `resolutionMode` (and, for `alchemy`, the system's `alchemy.checkMode`) to that sub-config:

| Resolution mode       | Check config                 | Notes                                                        |
|------------------------|-------------------------------|---------------------------------------------------------------|
| `simple`               | `craftingCheck.simple`        | optional                                                       |
| `routedByIngredients`  | `craftingCheck.simple`        | optional; shares the simple slot                               |
| `routedByCheck`        | `craftingCheck.routed`        | required                                                       |
| `progressive`          | `craftingCheck.progressive`   | required                                                       |
| `alchemy`              | per `alchemy.checkMode`       | `none` → no check, `simple` → `simple`, `tiered` → `routed`   |

A library selection can be inert for TWO DISTINCT reasons this selector distinguishes rather than collapsing into one boolean: the mode rolls no check slot at all (`noCheck`), or a slot exists but carries no authored roll formula (`noFormula`); gathering `d100` is neither, because a selection kept under it is harmless and raises nothing — each renders its own remedy-specific copy, both on this tab and on the Checks card.
A third cause, `noPlaceholder`, is REMOVED with the placeholder, together with the remedy-specific copy it drove on both surfaces.
The selector reports `rollFormula` and `checkUsable` POST-shim, so a stored formula whose only content was the retired placeholder reports `noFormula` rather than reporting usable.
**Checks studio — Validation, the retired-placeholder readiness split.** `checksReadiness.js` derives `hasRollFormula` from the POST-shim formula, not the raw field, so the Validation route cannot tick "Has a roll formula" green for a check `checkUsable` reports as unusable — the invariant `resolution-modes/spec.md` states, on the one surface a GM consults to find out whether a check works.
A typed retired placeholder raises one of TWO mutually exclusive issues, and the split is on the STRIP OUTCOME `planRetiredPlaceholderStrip` reports — the same decider `checkUsable` and the `1.21.0` migration reduce — never on the placement classifier alone, because the two disagree and the tab and the migration would then give the GM opposite instructions about one formula:

- `retiredPlaceholderInFormula` (**warning**) when the shim STRIPS the placement.
The removal is lossless, so whatever the GM authored around the placeholder still rolls and the modifiers still apply; only what they believe about WHY is wrong, and the copy says the placeholder is ignored and removed before the roll and to delete it.
- `retiredPlaceholderBreaksFormula` (**critical**) when the shim REFUSES the placement — every non-additive placement, AND every additive one whose residue would be structurally incomplete (`1d20 * -@craftingmod`, `1d20 - @craftingmod -`, `@craftingmod +`, all of which the placement classifier calls additive).
The WHOLE formula is discarded and the check does not roll at all, so the copy says it must be rewritten by hand — echoing the migration notice's untouched-count sentence, which is what this GM already read.
Telling them to "delete the placeholder" would be actively wrong: deleting it out of `1d20 * @craftingmod` leaves a dangling `1d20 *`, and out of `max(@craftingmod, 2)` leaves `max(, 2)`.

A placeholder-ONLY formula (`@craftingmod`) is the one place the warning copy's "the check still rolls" is not literally true: it is STRIPPED — losslessly, to nothing — so it takes the warning, and the separate `hasRollFormula` tick is what reports that there is now no formula to roll.
The two issues are about the placeholder; the tick is about the formula, and they are not merged, because "delete the placeholder" and "author a formula" are different instructions.
The critical case is asserted over the shared refusal corpus rather than a sampled list, because a hand-picked list of non-additive shapes is exactly what let a classifier-driven split ship.

Both predicates also inspect the legacy `routed.rollExpression` alias, and that branch is DEFENSIVE, not load-bearing — it is described that way because describing it as load-bearing was wrong.
`rollExpression` is a READ alias that both `CraftingSystemManager._normalizeRoutedCraftingCheck` and `checks/checkDraftClone.js`'s `cloneRoutedCheck` fold into `rollFormula`, and neither emits the key, so no draft this tab is ever handed carries a live one; the `1.21.0` migration sweeps the alias because it reads the raw SETTING, which is a different input.
It is kept here because `evaluateCheckReadiness` is a pure evaluator over a plain check object with no normalizer of its own, and a placeholder reaching it through the alias must not be the one thing the tab stays silent about.
Both strings NAME `@craftingmod` explicitly rather than saying "a retired placeholder", which is unidentifiable in a formula carrying several `@` tokens.
That is not in tension with the inert-cause copy: those two strings must not name a placeholder because they would be telling a GM to ADD one, and there is none to add.

The catalogue card renders in **every** crafting activity route, including alchemy: it is no longer gated on a single "check usable" boolean, because that gate made two of the three inert causes (`noCheck` / `noFormula` / `noPlaceholder`) unreachable on the surfaces it hid the card from entirely.
The live set is TWO: `noPlaceholder` is retired with the placeholder, and gathering `d100` raises no cause.

**Checks studio — combination rule and pick cap.** `CraftingModifierCatalogueCard.svelte` authors everything the SYSTEM owns here, and the system owns all of it: there is no authority axis and no per-recipe rule override.
It renders the **Combination rule** as one `RadioCardGroup` of four options in `MODIFIER_POLICIES` order — **Apply all**, **Highest**, **By recipe / By component / By gathering task** (`bySubject`, labelled from the activity), **Player picks** — so the two selecting rules sit adjacent and the 2x2 grid reads them as a pair.
`MODIFIER_POLICIES` remains the source of that list and its order, and `normalizeModifierPolicy` validates the selection; neither is re-declared as a local literal, and the latter is what makes a world still carrying the legacy `byRecipe` select the right card.
The 2x2 grid MUST reflow to 1x4 under the container query rather than overflow the real ~700–760px pane: the card declares itself a named container (`container: fabricate-option-host / inline-size`), so the shipped `@container fabricate-option-host (max-width: 620px)` rule for `.fabricate-option-cards` measures the CARD rather than the whole manager shell.

**NO ACTIVITY AUTHORS AN ENTRY.** The card renders each entry READ-ONLY on all three — identity, expression, a signed bounds chip (`-1 to +6`) and a `Rolls dice` chip on a roll-shaped one — with ONE deep link to the surface that does author it, World › Rules & Resources › Modifiers, since the library is world scope.
Crafting used to carry an entry editor here, which made the Checks screen a second editor for a system-level library and made salvage and gathering second-class states of that asymmetry; two editors for one array is how two screens come to disagree about which wrote last.
**Read-only applies to the ENTRIES alone**: the per-entry eligibility control and the combination-rule grid stay fully editable on all three activities, because deciding which entries apply and how they combine is exactly what each activity owns.
The Checks saver carries no library half at all, so the removal is structural rather than a hidden control.

**The eligibility control carries SIX labels over four rules, not one word and not eight**: three selected words — `Applied` (`addAll`), `Considered` (`highest`), `Selectable` (BOTH `playerPicks` AND `bySubject`) — and one NOT-selected word to answer each (`Not applied`, `Not considered`, `Not selectable`).
A single off word is the negation of ONE on word and of no other, so a row reading "Selectable" when on and "Not applied" when off states the two ends of two different sentences.
**`bySubject` SHARES `playerPicks`'s pair rather than owning a fourth**, and that is a requirement rather than an economy: the shipped `By recipe` rule description reads "from the modifiers you mark **selectable**", so a row wearing any other word makes the sentence beside it untrue about its own control.
One word per KIND of rule is the rule — unconditional, entered into a maximum, or offered to whoever the rule defers to — and the two deferring rules differ in WHO is offered the entry, never in whether it is offered.
The GLYPH and the TONE stay constant across every off reading, deliberately: the not-selected state has to read as one state at a glance, and it is the WORD that completes the sentence the rule started.
**Where the state word is drawn TWICE — once in an operable control and once as a badge beside it — exactly ONE of the two is in the accessibility tree, and it is the operable one**: it carries the WHOLE accessible name, the entry's label and the state word, in its own `aria-label`, and the badge beside it is presentational and `aria-hidden`.
Leaving both in the tree reads the state twice, and a badge that merely supplied `aria-labelledby` would still be a second copy of the same words.
One of the two, never both.
This is stated as a rule about ROLES rather than about two component names, because the component names can change: the badge is a `Chip`, and the catalogue card's own pair is a single `aria-pressed` toggle button carrying the whole name — the rule's own limit case, where the badge IS the control and there is nothing beside it to hide.
`SubjectModifierPicker.svelte` still draws the pair, as a `SelectionCheckbox` beside an `aria-hidden` span, and cites this requirement for it.
The checkbox is `aria-describedby` the ACTIVE RULE's eligibility sentence, which is what makes "Applied" mean something to a reader who never sees the rule grid.
The two are adjacent and are NEVER nested — an interactive control inside an interactive pill lands invalid DOM.
The not-selected state differs by more than colour: the checkbox is unchecked and the pill's word AND glyph both change, so the distinction survives a monochrome render.

**The section is named "Modifiers", not "Check modifiers", and that name is the requirement.** The studio's five-section strip names the section **"Modifiers"**, and the two cards inside it are **"Named modifiers"** (the read-only library with the eligibility control) and **"How they combine"** (the rule grid, the pick cap and the Highest count).
The disambiguation that name was carrying is not lost, because it moved to where the two concepts can actually be confused: a drop row and an event still head their references "Character modifiers", the one authoring surface is still plain "Modifiers", and the surviving "Check modifiers" heading names a SUBJECT's pick — its one consumer is the gathering task editor, where a task's check-modifier pick sits on the same screen as its drop rows' character modifiers.
A Checks route needs no such qualifier: the route is already named for the activity whose check it authors.
A gathering On failure section renders the policy only in Routed by check; Simple states its switch, `progressive` says it has no failure result, and `d100` renders its callout in place of the policy (`ui-system-studio` § GM Checks Studio).

Beneath it, a **Maximum picks** stepper authors `maxModifierPicks`.
It renders **only** under a rule `policyDefersSelection` admits (`bySubject`, `playerPicks`), asked of the resolver live against the radio group the GM is clicking rather than re-derived from a local membership test or projected from the last persisted rule.
Its **empty field is a real value — unlimited — not a blank to be defaulted**: the value shown is `resolveMaxModifierPicks`'s answer rendered back (`Infinity` → empty), so a stored `0`, `-2` or `"three"` displays as unlimited exactly as the engine treats it, and clearing the field persists `maxModifierPicks: null` VERBATIM rather than omitting the key, because omitting it would leave the old bound in place.
An accompanying hint states "empty means no limit" and is the input's accessible description, since a blank number field cannot state it; the hint is keyed by rule AND by activity, because the cap bounds the SUBJECT AUTHOR at authoring time under `bySubject` and the PLAYER at roll time under `playerPicks`, and one sentence covering both would say nothing specific about either.

Under `highest` alone, a **How many apply** stepper in the same row box authors `highestModifierCount`, with a minimum of 1 and no maximum, and writes nothing else.
It shows `resolveHighestModifierCount`'s answer, so an absent count reads 1, and its hint is the input's accessible description.
From a count of 2 the Highest rule card's description and the eligibility intro name the count, and The roll section's rule sentence names it too.
Switching rule writes only the rule, so the count and the pick cap both survive a round trip.

The **eligibility intro** copy is keyed by rule for the same reason, in SIX readings: one each for `addAll`, `highest` and `playerPicks`, and one per ACTIVITY for `bySubject`, because the record doing the picking is a recipe, a component or a gathering task and a sentence covering all three could name none of them.
There is no **"Default modifiers"** sub-heading and no standing intro string above the rows: a per-row eligibility control replaces a separate default-modifier pill row, so the rows ARE the default set and there is no separate control for a heading to name.
The intro sits **ABOVE the rows it governs**, not below the rule grid.
It states what switching an entry on MEANS under the rule the GM just chose, so it belongs where that switching happens; below the grid it landed far under the controls it explains and read as a footnote about the pick cap.
The rule grid re-renders it the moment the rule changes, so its position cannot leave it describing a rule the GM is about to change.
The **empty-library state is ONE sentence on all three activities**: it names World › Rules & Resources › Modifiers, because no activity here has an add button and "Add one" would be an instruction this screen cannot carry out.

### The system Modifiers library — the ONE authoring surface

`SystemEditView.svelte`'s settings-list section, internally keyed `'modifiers'` and hooked `data-system-modifiers`, is renamed **Modifiers** and is the ONLY surface that adds, edits, reorders, seeds or deletes a modifier.

**It is NOT gated on the gathering feature.** The old gate was correct while the library only fed d100 drop rows; the same library now carries every CHECK modifier, so gating the only authoring surface on an unrelated feature flag would make a crafting or salvage check modifier unauthorable.
The Character Prerequisites card's **Copy to Modifiers** action loses the same gate for the same reason.

It keeps every convention the settings-list cards already have and the Checks card never had — add, update, delete, whole-section collapse, accessible **Move up / Move down** reorder, opt-in preset seeding, and the row-level **Copy to prerequisites** cross-list copy — and it ABSORBS the check-only fields the Checks card used to own:

- a paired absence-preserving `min` / `max` `Stepper` set with an `Unbounded` placeholder, on its OWN row after the expression input so the row reflows to two lines at a narrow pane rather than compressing the expression field, plus a hint stating that empty is not zero;
- a PLAIN `RollDataExpressionInput`, adopted from the retired Checks editor because this is now the one surface that authors an expression.
  It renders no `@` affix (the component has no affix form), strips nothing for display and re-prepends nothing on write: the stored expression is shown and written byte for byte.
  The affix was correct while an expression was always a roll-data path, and dice retired that premise — a cap that prepends `@` to whatever is typed turns `1d4` into `@1d4`, and an adaptive cap that appears only for a bare path restructures the field as the GM types.
  The leading `@` is therefore the GM's to write, and the surface teaches it: the placeholder reads `@abilities.med.mod` and a hint states that a number or dice expression takes no sigil.
  No stored value changes — the affix only ever supplied the sigil on write, so a persisted path already carries it.
  The summary row reads the stored expression back verbatim for the same reason.
  The open editor passes the active world's suggested terms as the field's tokens, in a row named `Add a term to this expression` between the field and its hint, and the field is named by its `Expression` caption alone and described by the hint;
- the two BLOCKING bounds faults, reported on the COLLAPSED row and named by cause (`inverted` / `unsafe`), because an entry that contributes nothing is a fault a GM scanning the list must be able to see;
- a **roll-shaped expression** note on the open editor, stating that EVERY activity may use it: a gathering drop row applies its rolled result, a check that adds to its total appends the dice to its roll formula so the roll is made once and shows on the card, and a roll-under check rolls them first and raises its target by the result, and that where modifiers compete — `highest`, or `playerPicks` — such an entry is ranked by its average.
  An entry whose expression transforms its dice total (`cs`, `cf`, `even`, `odd`, `df`, `sf` or `ms`, judged by `classifyModifierExpression` with character paths taken as zero) carries the transformed variant of the note instead: where modifiers compete it has no comparable average, so entries with an ordinary average are chosen ahead of it.
  It is a NOTE, not a warning, and it raises no readiness issue of its own: the blocking `modifierRollExpression` is RETIRED, because there is nothing left to report about an entry that rolls.
  A transformed entry that a check ranks is reported on that check's Modifiers readiness instead, as the non-blocking `modifierAverageUnavailable` (`ui-system-studio`).

The section hint describes a modifier as a benefit a check applies the way it applies bonuses — added to the total, raising a roll-under target, or moving a success count's threshold or dice — never as something always added to the roll.
The summary row keeps its `@`-stripped inline expression and its `Roll` chip, and gains the signed bounds chip.
The Checks screens' read-only modifier cards deep-link here, expanding the section and scrolling it into view; the link goes through the same route-exit guard every other manager navigation does, so leaving a dirty Checks draft still prompts.

### Subject check-modifier picker — salvage and gathering

`SubjectModifierPicker.svelte` is the ONE authoring surface for the two NEW `bySubject` subjects, `Component.salvage.checkModifierIds` and `GatheringTask.checkModifierIds`.
It is one component with two hosts — `ComponentEditView` (the component's Salvage tab) and `GatheringTaskEditView` (the task card) — rather than two copies, because the pick's semantics are subtle in exactly the way a copy gets wrong, and because the two hosts disagreeing about them is a defect no screen shows.
The recipe's equivalent control (`RecipeCraftingModifierField`) is deliberately NOT converted onto it; the mismatch is named in the component's own header and is a behaviour decision about the recipe surface, not a refactor.

- **It renders under the activity's `bySubject` rule and a NON-EMPTY system catalogue, and nothing else gates it.**
Each host asks its OWN activity's rule (salvage's from `salvageCraftingCheck`, gathering's from `gatheringCraftingCheck`), never another activity's, because the catalogue is shared and the SELECTION is not.
The salvage host's gate is its own rather than nested inside the DC-override's `simple || routed` one: `progressive` salvage honours the pick at roll time, so nesting made the control unreachable in a mode whose roll reads it.
An empty catalogue draws NOTHING at all — a control whose menu could only ever be empty.
- **Three states, and the two absent-vs-empty ones are different rolls.** An ABSENT pick INHERITS the activity's `defaultModifierIds`; an AUTHORED EMPTY array is a real pick of zero and appends no term; an authored non-empty array is the pick.
The authoredness toggle is the only place a GM moves between the first two: switching it ON emits `[]` and switching it OFF emits `null` (gathering's host patches `undefined`, which is what makes its normalizer drop the key).
Turning it ON deliberately does NOT seed from the activity's default set — a record turning the switch on has stated that it picks its own, and seeding would author picks the GM never made.
This is the one axis on which it differs from `RecipeCraftingModifierField`'s `changeModifierSetMode`, which does seed.
- **Under inheritance the inherited entries are NAMED, not merely announced.**
The pill row has nothing to author, so it is hidden and the note lists the activity's default set, resolved against the catalogue and dropping unknown ids exactly as the resolver drops them — so the line cannot promise a modifier the roll would not apply.
The names are joined by `formatList` (the active language's list conventions) and interpolated into a **`{list}` placeholder** on the sentence; a hand-joined `', '` tail is wrong in English before it is wrong in any other language, and a runtime value concatenated onto a localized string takes the list's position in the sentence away from the translator.
- **An EMPTY inherited set is its own reading, not a blank.** It states that the activity's default set is empty and that no check modifier applies to this record.
That distinction is domain-level rather than cosmetic: "inheriting these two" and "inheriting nothing" are two different rolls, and a picker that rendered a bare label for both would tell the GM the same thing about each.
- **It NAMES THE SUBJECT.** Every sentence is keyed by which record is being edited — a COMPONENT (its salvage check) or a gathering TASK — from the same shape of vocabulary map `CraftingModifierCatalogueCard`'s `SUBJECT_COPY` uses, so the two surfaces name one subject one way.
The internal noun for the abstraction the two share never reaches a screen.
The inherit sentences name the ACTIVITY's check rather than "the system", because the default set is per-activity and a GM reading "the system default set" on the Salvage tab would look for it on the wrong screen.
- **The cap is stated STANDING**, not only once the add button has already gone dead, with an at-cap clause appended when it is reached.
It is read through `resolveMaxModifierPicks`, so a stored `0`, `-2` or `"three"` shows no cap at all — the picker bounds exactly what the engine bounds.
A cap of exactly **1 takes its own singular sentence**, never "up to 1 check modifiers", the same pair `RecipeCraftingModifierField` uses; every other bounded cap interpolates the number into a `{count}` placeholder whose fallback substitutes the count itself, so an unlocalized build reads a number rather than a raw brace.
- **A pick naming a deleted modifier gets its own note.**
The picker SHALL count a stored pick as eligible, un-marked or missing, through `partitionPickedModifierIds` in `checkModifierResolver.js`.
WHEN a stored pick names a modifier that is no longer in the Modifiers library, the picker SHALL show a note that the chosen modifier no longer exists, so it is hidden and does nothing.
The note SHALL say how to clear it, because the deleted pick has no chip to remove: turn off Pick check modifiers and turn it on again, which resets the other picks too.
The note SHALL NOT promise that the modifier returns.
The all-hidden placeholder SHALL NOT replace the row text while any stored pick is missing.
The cap SHALL count only eligible picks.
The note SHALL be part of the picker's accessible description.
WHEN a stored pick is in the Modifiers library but not marked by the check, the picker SHALL show the un-marked note, which promises its return.
- **The accessible control is the `SelectionCheckbox` and it carries the whole accessible name; the visible sentence beside it is `aria-hidden`.** One of the two, never both — the same rule the eligibility pill above follows, for the same reason.

### Tools tab

The recipe editor's Tools tab authors Tool references only.
Each requirement is the Ingredients tab's choice group, drawn with `PickerRow`s of the one kind `tool`: a single Tool is a bare row naming it, and its `or…` appends a second Tool row, turning the requirement into an **Any one of** box ("crafter needs any one of these tools") whose **Alternative** adder appends another.
In the box, a row's `and…` makes it an **All of** option of Tools needed together, the Ingredients tab's All-of box with Tool rows: its **Tool** adder appends a part, **Ungroup** splits it into alternatives, its remove drops the option, and a part removed down to one Tool leaves that Tool as an alternative.
An All-of option is saved as an `allOf` entry of its group, beside the group's own `toolIds`, once it names two or more different Tools; until then it is held by the editor, drawn with the box's invalid edge and caption, and never saved.
The last alternative of a requirement removed, or an All-of option that is its only option ungrouped, leaves its Tools as single Tools, since Tools needed together are singles.
Clearing the Tool of a saved set un-saves the set, which is held again, invalid, until every part is named.
Announcements for making, dissolving and splitting a set speak of tools.
The rows still being named belong to one scope and are dropped when the section is reused for another recipe or step.
A Tool is named once in a scope, so two sets of one group cannot share a Tool, and a set cannot repeat another's Tools; letting sets overlap is not built.
A row still choosing its Tool is not saved; naming it writes the scope's `toolIds` for one Tool and a `toolAlternatives` group for two or more, and a group removed down to one Tool is a single Tool again.
A Tool another row of the scope names is not offered again.
The dashed **Add tool** adder appends a new row and focuses its search; a step's body heads its rows with the **Tools** kicker and the hint "Use “or…” when any one of several tools will do, and “and…” when tools are needed together."
Recipe-wide Tools are available in every resolution mode, and explicit multi-step recipes may author additional Tool references per step; each step body heads its Tool rows with a **Tools** kicker, while the recipe-wide and single-step lists carry none.
Named ingredient sets receive their own Tool card only when the Crafting System uses `routedByIngredients`; unnamed sets and every other resolution mode expose no per-set Tool authoring.
The per-set card is the `SetCard` the Results tab draws, and the set is renamed in it.
An empty name is refused there: the field restores the set's name, and the card notes that an ingredient set needs a name to carry Tools, because an unnamed set's Tool references are inert; they stay saved and apply again once the set is named.
A row and its search suggestions both resolve the Tool's name and image through the single precedence in `data-models/spec.md` `## Tool` requirement 13, so an item-sourced Tool renders its own snapshot rather than a placeholder.
Rows contain Tool identity and removal only: Recipe data exposes no breakage, consumption, prerequisite, or bonus policy control because those behaviors belong to Tool Studio and Crafting System check settings.

### Ingredients tab

Each step body of a multi-step recipe heads its ingredient list with an **Ingredients** kicker, while the single-step list carries none.

#### The requirement row

ONE row shape authors every requirement and every result, on every surface that authors one: the recipe editor's ingredient list, the Tool Breakage tab's repair set and the world Tool entry's copy of that same set, and, on the result side, a recipe's result sets, a gathering task's result sets and a component's salvage result sets.
Its anatomy is the kind FIRST and the value second:

```text
[lead plate] [kind select] [name field] [subject controls] [fixed | rolled] [amount] [or…] [remove]
```

The subject controls are the line's "What players see" button and, on a component result, its hide eye (§ What players see).
They are drawn only on a row that names a component or a Tool, in a mode that reads disclosures, and take no place in a surface that offers none.

Every row stands on one 34px minimum line, the subject cell's height, whatever its kind; a row that draws no subject cell, a tag row among them, keeps that line.
The kind select, and a standing's level select, fill that line, so they are as tall as the name field beside them.

The fixed-or-rolled toggle is drawn on component and currency result rows alone, and a knowledge result row draws no amount, because a recipe is taught once; a progressive result row draws neither the toggle nor an amount, and carries its stage's read-only DC and its Edit link where the remove would be, because a stage's delete is its ordered list's own.
A currency row, on either side, draws its unit's abbreviation, where the unit has one, to the right of its amount, never beneath the name.

- **A result's amount is fixed or rolled.**
Rolled swaps the stepper for a roll expression in the same slot, at the same width and height, so the toggle moves nothing else in the row; Fixed removes the expression from the result and keeps its quantity, and switching back restores what was typed.
Opening Rolled and typing nothing writes a blank roll, and clearing what was typed leaves one; the draft keeps it, and the row stays on Rolled, because a Rolled amount with no roll never turns into a fixed amount unseen.
Such a row is marked invalid with "A rolled amount needs a roll." on a line of its own, and its editor's Save refuses the draft until a roll is typed or the row is set to Fixed, the leave prompt's Save included.
The recipe editor's and the component editor's header Save are unavailable, described by the same words; the recipe editor's Validation tab lists a Results finding on each result set holding one, and the component editor's a Salvage finding.
A gathering task's Save is blocked by a row on its Validation tab in the same words: under Drops on a drop rule holding one, and on a result set holding one under Results, or under Failure for a d100 Failure set.
This holds on every amount that offers Rolled: recipe results, gathering result sets, d100 drop rules, salvage results and a choice group's up-to N.
A component's salvage results refuse the save only while its salvage is on; switched off, they are never awarded, so the draft saves and the blank is stored as the fixed amount beside it.
Stored data is not touched: a blank roll an import or an older world holds loads as the fixed amount stored beside it, as before, and a blank roll sent to the save without the editor saves as that fixed amount.
The expression's placeholder is a dice expression marked as an example, "e.g. 1d4+1", so an empty field never reads as a roll already typed; it names no roll-data path, and its hint says a missing character value counts as 0.
An expression that cannot be rolled, or can never award a positive amount, is marked invalid on the row with its reason on a line of its own, and the save refuses it.
- **A flat result row names its subject and cannot clear it.**
Its name field has no clear: a flat result is re-pointed by removing it and adding another, while a progressive stage swaps its component in place so that it keeps its position in the order.
On a gathering task's or a salvage set's results, adding a component the set already produces raises that row's quantity, unless that row's amount is rolled, in which case a second row is added.
- **A recipe result set adds through one `Result` adder.**
It is a dashed button over the kind menu, headed **"Add a result"** and offering the set's kinds, and it appends directly when the set offers one kind.
A progressive set's adder keeps the label "Add result stage" and appends an unnamed stage.
The button shows "Result" and is named "Add a result", and its menu opens from the button's start edge, so the menu stays over the list it adds to.
The row it appends carries its kind and no value, so it never raises another row's quantity, and focus moves to that row's name field, even where the add moves the adder itself, as a progressive set's first stage does.
Naming a flat result row moves focus to its amount toggle, else to its naming body's first field, else to its next control, and never to the document.
A non-progressive set offers `component`, `currency` where the system takes part in currency and the world has units, and `knowledge` where learned knowledge is observable; a progressive set offers `component` alone.
- **A currency result opens its naming body; a knowledge result states what it teaches.**
Once a currency result names its unit, a body beneath the row offers **"Call it"** and **"Why they get it"**, both optional, and a closing line states what the player sees, or "No description — the player just sees" the unit when both are empty.
No other kind opens a naming body, and an ingredient row never does.
A hidden component result opens its own body, "Call it" and "Describe it" (§ What players see).
A knowledge result draws one help line beneath it saying that crafting teaches the recipe and that a player who cannot already see the taught recipe reads "Unknown recipe" in its place, and the help line describes the row's name field.
The naming body's fields are described by its closing line, so each field's description is the sentence the player will read.
A knowledge result on a system where learned knowledge is not observable is drawn read-only, saying why: its tag reads "Learning off" and its help line gives way to the reason.
A knowledge result whose taught recipe is no longer in its system draws a "Missing recipe" face with the row's remove, and the Validation tab flags the set, because every craft of it would be refused.
A fixed currency amount is a whole number, and a fraction is marked invalid on the row with its reason.
- **A result row too narrow for one line wraps by rule, never by overflow.**
Where its list is narrower than one line needs, a flat row puts its lead plate, kind and name on the first line, and the toggle, the amount at the stepper's width and the remove at its end on the second, with any error across the row below; the 180px subject leaves the first line no room for the remove at the editor's declared floor.
A stage row moves its DC and Edit below rather than squeeze its name under the name's minimum, and moves the name below the kind where even that does not fit.

- **Each kind carries its own tint, on every glyph the row draws for its subject.**
The lead plate, the subject plate's mark and each suggestion's take one colour per kind — component, tag, essence, currency and knowledge are five distinct hues — so a mixed list reads as one list with a mark per kind in it.
The tint is on the MARK and never on the lead plate, the subject plate or the subject cell, which would make four rows of four kinds read as four differently-coloured cards; a tag row's own edge is the one row-level treatment, stated below.
- **An unnamed row's lead plate is untinted.**
Until a value resolves — a named subject, or a tag row's first tag — the lead plate is a dashed neutral outline around a subtle glyph, so a row still waiting for its value reads as unfinished; a missing recipe, a missing component or currency, and a misconfigured row keep their own faces.
- **No row carries a `REQUIRED` badge.**
A choice group states OR in its own `ANY ONE OF` pill, so every row OUTSIDE a group is AND-required by position and a per-row badge restates what the absence of the group already says.
- **The kind is the shared select,** rendered through `components/Select.svelte` at its `inline` rung and never a native `<select>`, carrying the kinds the kind menu offers plus whichever kind the row already IS, so an authored requirement always reads back as what it is even where its kind is no longer offered.
Changing it CLEARS the row's value, because an id belonging to the old kind means nothing to the new one and the new kind's own editor could neither see nor clear it.
- **The name field has two faces.**
Named, it is a neutral bordered subject cell, 34px tall and never narrower than 180px, carrying the subject's image or icon on a 26px subject plate, its name and a real clear BUTTON at the cell's end.
Unnamed, it is an inline search field at that same height and minimum, edged in the accent border at rest — a typeahead combobox, never a trigger that opens a picker — and its suggestion list opens directly BENEATH it, sharing its left edge and at least as wide as the field.
The list's POSITION is the requirement and its DOM parent is not: it is a floating surface under `design-system`, portalled to the nearest application root, because a list positioned inside the row is clipped by the row's scrolling ancestor.
It flips ABOVE the field only where that root has no room below, and in neither placement does it cover the field it completes.
- **A suggestion starts where the query starts.**
The panel shares the left edge of the field it completes, beneath it or flipped above it, so each suggestion's glyph and label are left-aligned against the typed text; a suggestion centred in its panel is not continuing what the GM typed.
This is a declaration the row has to make rather than a default it can rely on: Foundry styles every `button` on the page as a centred flex box, so a suggestion row that names no justification of its own inherits that centring, and `text-align` cannot undo it because the row is a flex container rather than a text one.
- **Losing focus commits NOTHING; Enter commits.**
The DOM fires `change` on a text input on blur as well as on Enter, so a field that committed on `change` committed the raw query the moment a GM clicked a suggestion — and unmounted that suggestion before its own click could run, so the click did nothing and the subject cell showed the blur handler's value.
Tabbing to a suggestion failed identically while the list sat in the row's tab order, which is why suppressing the pointer path alone was half a fix.
The list is no longer in that order, so a suggestion is reached from the field's own keys and never by Tab.
- **What Enter commits is a suggestion, not the typed string.**
`Enter` commits the active option, and with none active the TOP suggestion.
A requirement names a catalogue ENTRY by id rather than carrying a free name, so a query matching nothing commits nothing rather than authoring an unresolvable id.
- **The field drives its list, and focus never leaves it.**
The input is the holder of `design-system`'s listbox contract: `ArrowDown` and `ArrowUp` move the active option, which the field names through `aria-activedescendant`, and a new query starts with none active.
The list is open only while the field holds focus and the query is non-empty, so a blur or a press elsewhere closes it and keeps the query.
`Escape` clears the query, which closes the list.
A row that passes `openOnEmpty` also lists every offered entry, in catalogue order, while its focused query is empty, opening on focus, a click or `ArrowDown`; there `Escape` first closes a shown list and keeps the query, the list stays closed until the next click, down arrow or edit, and `Enter` with no option active and an empty query commits nothing.
- **An empty catalogue DEGRADES the field rather than blocking it.**
The input still renders and is still typeable, and its own placeholder says there is nothing to name yet.
A world with no components and no essences is the state every world starts in, so it is a first-class face of this control rather than an error.

A TAG row is one line.
It reads as the sentence it writes — the chosen tag chips each with their own remove, then `+ Tag`, with no word before them — and the any-of / all-of control that sets how they match stands beside it at every tag count, none included, through the shared segmented-control primitive.
Each chip is the shared chip at its `tag-run` scale in the tag family's lit emphasis, a 28px pill at 11px/600, reading the tag as it is stored after a `#`: `solvent` reads `#solvent`, and no chip capitalizes the stored spelling.
The `#` is drawn and never stored, so a tag's id, the comparison a requirement matches with and `normalizeTag` are unchanged.
There is no second full-width line, no separate match-controls row and no bordered empty state: an unfilled tag row draws `+ Tag` alone in its arm.
The any-of / all-of control is in the TAG family, edged and lit in the same hue the row's own border, the tag chips and the `+ Tag` pill already carry — a neutral track would put the one control that is about tags in a different family from every value it applies to.
It is also the SHORTEST control in the row, and that is a requirement rather than a detail: it is the only thing a tag row carries that the other three kinds do not, so a taller one would be the row's tallest item and would raise every tag row above its siblings.
An unfilled tag row is therefore level with the component row beside it.
The row is rendered at two widths — a recipe tab's full-width column and a Tool inspector's narrower one — and narrower still than either the whole row does not fit on one line.
What must hold there is that the tag ARM stays whole: the chips and `+ Tag` on one line together, with a WHOLE trailing control moving down rather than the arm shredding into one chip per line.

Every surface that draws a tag row supplies its tag counts.
Its catalogue lists each tag as its chip reads it, `#` and the stored spelling, beside that count.
A recipe's ingredients and a system Tool's repair materials count the system's own components by their in-system tags, the set a tag requirement in that system matches against.
A world Tool's repair materials count the world catalogue's components by their default tags, the same list that adder's tag vocabulary is derived from.
That figure describes world authoring and not what the repair will match, because a world Tool's repair materials are a seed copied into each adopting system and matched there against that system's own components.
The tag catalogue's footer offers **New tag “{name}”**, naming the typed query trimmed, lower-cased and less one leading `#`, as it will be stored, while that name matches no tag in the system's own tag vocabulary under the same comparison, whatever the World Vocabulary holds, and is not already on the row.
A recipe's ingredient tag rows offer it: creating adds the tag to the system's tag vocabulary and to the row at once, keeps the panel open with its query, and returns focus to its query field, so the new tag reads checked beneath it.
The vocabulary write is immediate and outside the recipe draft's Save, as a Tags & Categories add is; the row's tag stages into the draft like any other choice, so discarding the draft keeps the new tag in the vocabulary, where it lists with a zero count.
A Tool's repair materials draw no footer: a system Tool's would write the same system vocabulary and is not yet offered, and a world Tool's vocabulary is derived from the world catalogue's component defaults, so it holds no list a tag could be added to.

#### Adding a requirement, and adding an alternative

Every adder creates a row carrying its KIND and no value; the row's own field names it.
No adder chooses a subject, so none can dedupe against a requirement the set already holds — a GM who names one component twice is told so by the Validation tab, which is where a check the adder cannot make belongs; the Validation tab also reports an All-of Alternative with fewer than two parts or an empty part (blocking), a repeated part and more than four parts (advisory), each naming the option and, in a step with more than one ingredient set, the set, by its name or else "Set {n}".
On the result side it reports an All-of Alternative with fewer than two rows or an empty row (blocking), a repeated row and more than four rows (advisory), each naming the option and its result set, and the option's choice group, "reward choice {n}", in a result set holding more than one, and its **Go to** lands on that option's `All of` group.

A requirement's alternatives (`IngredientGroup.options`, satisfied by ANY one of them) are added through ONE kind menu with two triggers.
A bare requirement carries the **"or…"** control; a requirement holding two or more alternatives carries one dashed **`Alternative`** adder at the foot of its box instead, named "Add an alternative", and no row inside the box draws the `or…` control.
In the recipe Ingredients tab, under a resolution mode that accepts an All-of Alternative, each member row of that box, except an essence row, carries an **`and`** menu in that place, which adds a requirement needed with it.
Its trigger's accessible name is its visible word followed by the menu's heading, "Needed with" the row's name, or "Needed with this {kind}" before the row names one, and its tooltip reads "Add a requirement needed with" the row's name.
Its menu widens to fit its heading up to 240px and truncates the heading with an ellipsis past that.
An All-of Alternative already held stays removable and ungroupable under any mode.
An All-of Alternative's **`Requirement`** adder appends a part, and no row inside an All-of Alternative draws `or…` or `and`.
A choice group draws no separator between its alternatives, on either side: its header, each alternative and its 28px adder stand 8px apart, so a result-side choice group awarding up to N of them is not misread as exclusive.
Both triggers open the SAME menu — a single flat **"Accept instead"** list of the ingredient match types the system can honour, Component, Tag, Essence and Currency in that order — and choosing one appends a new OR alternative of that kind for the row's own field to name.
The adder's menu opens from the button's start edge.
A result-side box carries the same one `Alternative` adder, its menu headed **"Add an alternative"** as a standalone result row's convert menu is, offering its set's kinds, and appending directly where the set offers one kind.
An ingredient set adds through one dashed **`Ingredient`** adder over the same kinds, named and headed **"Add an ingredient"**, appending a requirement of the chosen kind and no value.
Choosing a kind from any trigger moves focus to the new row's name field, a tag row's being its `+ Tag`, rather than to the trigger or the document, where Foundry's keybindings take the keys.
Essence is a first-class ingredient match type, so "component OR essence" is a genuine alternative; the old two-heading Accept-instead / Require-as-well split is retired.

The menu is a COMPACT PANEL OF KINDS rather than a picker of records, and its scale says so: a fixed 150px panel inset on its own frame, headed by an uppercase eyebrow, over entries that read from their own left edge.
The eyebrow is the caller's: **"Accept instead"** on a requirement's alternatives, **"Add an ingredient"** on an ingredient set's adder, and **"Add an alternative"** or **"Add a result"** on results.
The header is what lets each entry be the kind's own label alone.
The verb belongs to the panel, so an entry states only the kind it appends — `Component`, `Tag`, `Essence`, `Currency`, or on a result `Recipe knowledge` — and never repeats "Add", "alternative" or a synonym for the row's own vocabulary.
It is the shared action menu, a `role="menu"` of commands named by that eyebrow, and never the shared picker, whose listbox would announce four kinds as values to select.
The width is stated by the caller and not left to the shared menu's own floor, which is sized for a row's overflow commands rather than four one-word kinds.

Each entry's glyph carries its KIND'S OWN TINT, and it is the same declaration that inks the row's lead plate and its subject plate's mark rather than a second table of colours.
One table per kind — glyph, tint and one-word name — is what keeps the menu, the row's kind select and the row's lead plate from naming the same four kinds three different ways; two of them had already drifted to different glyphs for a component and for a tag.

Both of the requirement row's in-row affordances — the `or…` trigger and a tag arm's `+ Tag` — are DASHED OUTLINES with no fill, because each is an affordance for adding standing among controls and chips that are values.
Both are 28px and drawn in two shapes: `or…` is a control among controls at the 7px corner, level with the quantity stepper beside it and with no divider before it, while `+ Tag` is a pill among the tag chips it stands with — a 9px plus and `Tag` at 11px/600 on a dashed tag-hue edge.
Neither may be rendered through the shared chip primitive: that component declares its own border, ink and fill in a scoped block, which the runtime injects UNLAYERED while `styles/fabricate.css` is imported at `layer(modules)`, so a sheet rule naming any of those three properties for such a control is emitted, matches, and is discarded — leaving both affordances painted as the default filled neutral chip with nothing reporting it.

Currency and Essence appear only when the system can honour them, so the menu never offers a choice the system cannot satisfy.
Currency affordances — the kind menu's Currency entry, from every trigger — render only when the system's currency feature is **enabled** (`requirements.currency.enabled === true`) AND the world configures units, not merely when units exist.
Unit presence alone is not authorisation, and it is emphatically not: the ladder is WORLD scope, so a world with a fully authored ladder still has systems that do not charge for anything, and the participation toggle is the only thing that says which do.
Essence appears when the system enables essences.
An essence alternative may repeat across groups, so it is gated on the system HAVING essences (not on system-minus-already-required).
A currency requirement persisted while currency was enabled remains **visible** when the feature is later disabled, but renders read-only (its unit and amount as static text, flagged inactive) rather than being silently hidden.
The per-option `tagMatch` (any / all) control is retained on every tag alternative, and renders through the shared segmented-control primitive rather than a hand-rolled toggle-button pair.
The `Ingredient` adder's Essence entry is retained and appends a single-option essence GROUP (an AND-required requirement), the only way to author a fresh essence-only requirement.
The add-new essence OFFER — withholding a DISABLED essence, while keeping an already-authored one reachable — is applied where an essence is actually CHOSEN, which is the row's own field.
An adder that names nothing cannot leak a disabled essence, so the kind menu gates on the system HAVING essences and the field narrows the list.

#### A result choice group

A recipe's flat reward row carries the `or…` control, headed **"Add an alternative"**, immediately before its remove; choosing a kind converts the row IN PLACE into a choice group whose first alternative is the row's own pick and whose second is an empty row of that kind, and focus moves to that row's name field.
The group keeps the row's id, and it opens on **Any one of** with the player choosing, writing no setting of its own.
A gathering task's bare result in a Simple or Routed set or a d100 task's Failure set carries the same `or…`, offered where the set's result kinds carry `choices`, rather than `reward`, and offers no all-of alternative.
A gathering Progressive step, a d100 drop row, a salvage result and a progressive stage carry no convert control, and the results tab's standing roll-budget strip on a progressive system adds that no stage offers a choice of reward.

The group's header is one `role="group"` described by its help line, and its first line reads left to right as one sentence:

- How many it awards: a `Select` offering **Any one of** and **Up to N of**; up to N opens on a fixed N of two.
- N, under up to N only: the amount slot's Fixed | Rolled control, a fixed N held at two or more, and a rolled N exactly one expression in its place; a rolled N with no roll is held as the amount slot holds one, and counts as the group's missing N.
- Repeats, under up to N by roll only: a quiet status button naming its own state, **Unique** or **Repeats allowed**, after a `···` mark — 26px, on no edge, in secondary ink at 10.5px/500 — defaulting to unique, its slot as wide as its wider word, the shorter word starting where the wider one does so the mark stays one gap from either.
- Who chooses: a segmented control, **Player chooses** | **Rolled**, which moves whole to its own line where the box is too narrow for one.

Under a roll a second line carries the **Selection** expression, and the help line restates the cell in prose.
Switching to rolled writes no range and no expression of its own; switching to the player hides the expression, every range and repeats, which the draft keeps so that switching back restores them and the save does not write; switching to any one of drops N and repeats.
Removing alternatives down to one unwraps the group into that alternative, without the group's settings or its range.
Focus moves to that row's `or…` control, never to the document.
Removing any other result row, or an alternative from a group that stays a group, moves focus to the first control of the row taking its place, else of the row before it, else to the set's adder.

Under a roll each alternative carries a RANGE CELL in its convert control's slot, led by the row's divider, which wraps with the cell when the row breaks: a d20 glyph titled **"Selection roll range"**, then two inline number fields named **"Lowest roll selecting {name}"** and **"Highest roll selecting {name}"**, `{name}` being the alternative's subject or, unnamed, its kind's word.
It is never drawn beside the subject.
A range overlapping another's, one whose lowest roll is above its highest, or one with an end that is not a whole number marks both fields invalid with its reason on a line of its own across the row.
The reason is stated once a field is committed, on its `change` or `blur`, rather than on every keystroke; at a narrow width the cell follows the toggle and the amount on the row's second line.
A rolled group with no rollable expression or a missing range, an up-to group with no N, a group of fewer than two alternatives, and any group in a progressive system's set are flagged by the Validation tab on their set and refused by the save, both reading one set of shape rules.

Multi-set authoring is gated by **`Recipe.complex`** plus the mode's structural constraints (`simple` and `progressive` are one set to one group; alchemy forces a single set) — never by `resolutionMode` alone.

### Duration

Duration unit controls are steppers whose **primary control is a real, typeable number input**, with the −/+ buttons as adjuncts and a clamp at zero.
A click-only stepper is a keyboard regression.

### Step Structure UI

Step mode (Single / Multi-step) is authored from the Overview tab's segmented control, and is offered when the system enables multi-step recipes — or whenever the recipe already has steps, so a multi-step recipe can always be reverted.

If multistep is enabled:

- Step list with add/remove/reorder (drag and drop), on the Overview tab
- One-step editor per step

On the Ingredients, Results and Tools tabs, and on an iterative recipe's Overview Steps card, every step's body is open; the non-iterative Overview steps card opens one step at a time.

If multistep is disabled:

- Show implicit single-step editors at the recipe level

### Iterative Recipe Editor

In an `iterative` system, Overview lists the recipe's Counter Instances in a table with Start, Min, Max, Target and Player sees, and each row can be removed.
Removing a row also removes its counter from every step's hide and lock lists in the same write, once no other row names it, and a rule that names it is kept.
The table sits after the step-mode card, and its Counter Instances carry on across every step.
Start is a fixed number, or a formula that rolls once when the first step starts, and switching back to a fixed number restores the kept start.
Min and Max are editable only for a Per recipe counter, which shows the counter's defaults while unset, and a Global or No limit counter shows its system bound read-only.
A row states each of its faults on its own line under its counter: a minimum above its maximum, a fixed start above the maximum or below the minimum, and a value that is not a number.
Each faulted control is marked invalid and described by its line.
A recipe with no Counter Instances offers to add every library counter, and says so when the library has none, and the adder states when every counter is already used.
A Counter Instance naming no library counter is marked on its row and links to Counters.
Each step card opens with "Rests after the goal is met": the shipped duration steppers, reading "No rest" at zero, then Called and What happens, both disabled at zero.
A rest set to zero is not kept, so its name and what happens are dropped with it.
A rest with no name warns that players see only "Resting", and the warning describes Called.
Each step states its allowed actions as all, or as only those chosen through a staged picker, and choosing none is shown as an error and blocks enabling the recipe.
After its actions, while circumstances are on and listed, each step card lists "Circumstances in this step", or "Circumstances" on a single step, as one box per circumstance named in its colour.
Step 1's starting circumstance stays ticked and cannot be unticked, and the first untick narrows the step to every other circumstance.
A later step that allows none is a blocking issue whose View lands on its list.
A step that authors a list keeps it shown while circumstances are off, so a circumstance that no longer exists can be unticked.
A multi-step recipe's step hides or locks each Counter Instance for that step, and a Counter Instance the player never sees offers no per-step hide.
A single-step recipe shows its hide and lock lists once one is non-empty, and keeps them shown until the Overview tab is left, so clearing the last one keeps its focus.
Each step's Ends when holds success rules, which must all hold, and failure rules, any one of which is enough.
The rules range over the recipe's Counter Instances, Session number and Previous action.
A rule naming a counter that is not a Counter Instance is marked as not tracked.
A step with no success rule says it can never finish, and a step with no failure rule says it can only end in success.
Each multi-step recipe's step header shows that step's blocking count, or else its warning count, and nothing when it has none.
A single-step recipe shows no step header count.
Turning a single-step recipe multi-step makes its ingredient set, result sets and step configuration step 1's in the same edit.
Collapsing to one step keeps step 1 whole as the single step, and removes the other steps with their result sets.
A sole step offers no remove.
With multi-step recipes turned off, an iterative multi-step recipe is never presented as collapsed, and its Steps card warns that it cannot be started.
In an iterative system, Results lists each scope's result sets in a reorderable list, checked top to bottom, and marks the failure set.
Each set states its Produced when lines, each a Success or Failure end with rules that all hold, led by the end and not by a "When" word; the adder after the lines reads "When", and the list's adder reads "Result set" with the name "Add result set".
A set with no line says it is never produced, and a scope with no set says it produces nothing.
While Property macros is on, each result set lists its component results, choice-group members included, each with a script-macro drop zone that links, replaces or unlinks that result's macro.
A zone whose macro no longer resolves is named "Missing macro", shows the macro's uuid under that name, and hints "Drop a script macro here to relink it, or unlink it."
A zone shows the linked macro's current name, so renaming the Macro updates it while the link stays by uuid.
A non-script or missing drop is refused with its reason, announced in that row's live region.
An item name two rows share, two unnamed rows, or two rows whose component is missing carry each row's position among the set's component results.
A set with no component result says so.
While Property macros is off the block is absent and links are kept.
The Validation tab groups the recipe's counter and step checks under Steps, first, with one row per step, which passes when the step has no issue.
The Validation tab names each addressed issue's step and, where the issue carries one, the counter or action it concerns.
Its View on an issue under "Counters are set up" whose address is one of the recipe's Counter Instances focuses that instance's row, at its first faulted control; on a recipe with no counters it focuses the add control; and on any other issue under that check it focuses the counters section.
On an iterative counter fault under a step's check, its View focuses that step's configuration (`iterative-step-<address>`).
It lists the library issues that refuse the recipe's start, using the copy the system Validation tab uses.
A library issue counts as blocking on the Validation tab and in the status, because it refuses the recipe's start, but it does not block enabling the recipe.
The Validation tab's Requirements group passes with "Requires {prerequisites}", naming the recipe's Character Prerequisites in order, or "Any character can attempt it" when it has none.
The row is absent while a prerequisite id is unresolved or the list is unreadable, so it never sits beside a requirements issue.
Its Results group lists one row per result set: "{name}: produced by step {n} route {m}", one source per route, where "route m" is the 1-based position of a well-formed Produced-when line among its step's lines, counted top to bottom across the step's sets, and a recipe without explicit steps reads "route {m}".
A set with no Produced-when line that produces it reads "{name} is never produced" as a warning with no View; it counts in the warnings tile and does not block enabling.
An unnamed set takes the "Set {n}" placeholder.
While active workpieces of the recipe exist in the system, every tab except Preview and Validation states how many there are, and that they keep the terms they started with.
The editor header shows "Needs iterative setup", "N blocking" or "Ready" by the same rule as the library row, and while Ready is withheld it shows the row's own "Incomplete" or "Can't enable"; its subline names the Iterative mode and a multi-step recipe's step count.
After the steps, Action difficulty lists the recipe's overrides, each saying what the action would use without it, adds one for any rolling action the steps allow; when none remains, it shows its adder unavailable, with the reason as visible text, and is hidden while the check is off or fixed.
The Check tier is the base for actions without their own difficulty.
An override of an action that no longer rolls or is no longer allowed stays, with a warning.
After Tools, an iterative recipe's editor offers a Requirements tab, which no other recipe has.
It edits the Character Prerequisites a character must meet to start the recipe, as one checkbox row per world library entry, staged with the recipe, and a multi-step recipe's hint says they are checked when step 1 starts.
An empty world library is stated, and "Manage prerequisites" opens World › Character prerequisites.
A Character Prerequisite the world library no longer holds is a danger notice saying it is no longer a character prerequisite, with Remove, and its Validation row offers "Go to requirements".
"Who can attempt it" lists every player character, by name, as one row of ONE framed list named "Who can attempt it", each stating whether it can attempt the recipe or which requirements it does not meet, judged on that character's live roll data as the start refusal judges it, never on a copy; rows are divided by a rule, never drawn as a card each.
Each row's sub-line names who plays the character as the Access tab does, as a set of players or "Shared with all players"; a character no player controls and not shared with all players has no sub-line, and a world with no player characters says so and draws no list.
A prerequisite list kept as authored but not a list is a danger notice whose Clear is its only fix: the library rows are disabled and every roster row is blocked, as the start refusal is.
Removing a gone prerequisite moves focus to the next gone notice, else to the first library row, else to "Manage prerequisites".
The editor judges a prerequisite as gone against the same Character Prerequisite union the start refusal reads, the world library with the system's legacy copy, in the tab, its Validation rows and its status alike.
Beneath each component option of an iterative recipe's ingredients, a Starting counters line states the rules that option uses: its component's rules, "from the component’s rules", or "No change" when the component has none.
A tag, essence or currency option draws no line.
"Override for this recipe" stages a copy of the component's rules as the option's own, which reads "Set for this recipe" and edits its own rule rows, and an override with no rules reads "No change".
"Use the component’s rules" deletes the option's override rather than leaving an empty list, which would override with no rules.
An empty override of a component that has rules says the component's rules are not used here, and a new override rule names a counter the recipe tracks.
Choosing another component or another kind for the option drops its override.
A rule on a counter the recipe does not track reads "(not tracked here)", and "Component rules" opens the component's editor.

### Iterative Recipe Preview

In an `iterative` system the recipe editor offers a Preview tab, before Validation, that simulates the recipe for one character as a dry run.
The dry run holds the terms a workpiece of the staged draft would start with, and it saves nothing, posts nothing to chat and changes no document.
It starts over on Restart, and when the recipe, the character or those terms change, a rename and a crafting check edit included.
A terms change says so.
It survives switching tabs.
The character is one of the world's player characters, or No actor, which has no character values: its check reads each as 0, and a start, cost or effect amount that reads one refuses.
Before a step starts, the Preview states its goal, what it would produce now, and each counter's start, bounds, target and whether players see it.
The goal states each success and failure rule as the counter, its current value and its threshold, "needs {op} {value}" or "ends at {op} {value}", and whether it holds now; a success's rules all hold together and a failure's rules are alternatives.
An end kind with no rule says so.
Produces marks, for success and for failure, the first result set this step would produce if it ended that way now, and no result set of another step.
A recipe that the start gate refuses cannot be started, and the Preview names the blocking issue and the tab that fixes it.
The Setup card's Requirements row lists, on every step, each Character Prerequisite the recipe requires, judged against the character's live roll data and the live prerequisite library, never a copy; with none it reads "None, so anyone can attempt it."
Each row is a colour-coded chip, three to a row: a met requirement is a positive chip with a check icon and an unmet one a danger chip with a warning icon; each states whether it is met, to assistive technology too, and a prerequisite the library no longer holds reads as an unknown requirement; a prerequisite list that is not a list reads as a fault, never as none.
An unmet Character Prerequisite never blocks the Preview: step 1 starts, and a later step is never blocked either.
While step 1 is ready, a warning callout above the Start button, beside the contributions callout, names the unmet requirements the character lacks and says they would be needed for a real craft; there is no "Treat as met".
Starting resolves the start values as a workpiece's first step does, and a later step starts with the counters the previous step ended with.
A simulated step start applies no Starting Counter Rules: the recipe counts as craftable with its ingredients met, so no component adds to or takes from a starting counter.
While any component option on the recipe's or a step's ingredient sets carries such rules, an info callout above Start says they are not applied.
Action Adjustments apply to a simulated Iterative Attempt as they do to a workpiece's, and the latest session's ledger names each Action Adjustment that applied, as the player journal's ledger does.
While a step runs, each allowed Crafting Action is a card that takes one simulated Iterative Attempt when pressed, and a card that cannot be taken states why.
A card whose Character Prerequisites the character fails, judged on live roll data, reads the player journal's "Needs {names}" note.
A card whose cost the workpiece cannot pay reads the player journal's short-cost note, "Needs {amount} {counter}; the piece has {value}", naming for the GM a counter the players do not see.
A card states its costs, whether it rolls the check and at what difficulty, and what it changes for each outcome.
What a card changes lists its counter deltas ("Shape +8, Finish +8") and then each status effect it applies or removes, in the effect editor's words ("Apply Roaring forge for 2 sessions").
A card the step refuses states the effects it would apply in the same delta form while each is a numeric amount that applies every session, and otherwise in the effect editor's summary, so no formula or condition is lost.
A card's sub-line reads the costs it pays and then whether it rolls, "Costs Heat 5, Integrity 3 · Rolls DC 10", "No cost · No check", and draws no chip for either.
A rolling card reads "Rolls DC {n}" for a roll-over check and "Rolls under {n}" for a roll-under check, with the target its own plan resolves.
A count pool, or a plan that states no target, reads "Rolls the {name}" with the Check Name of the routed check the dry run reads, or "Rolls the crafting check" while that check has none.
A hazard that holds now leads the sub-line and the whole line reads in the danger tone.
A card states the materials its action uses up.
The Preview draws no "Used up" total: a simulation uses nothing.
A checked action's check is rolled for the character, or, in Choose mode, takes the outcome the GM chooses for that press.
An outcome tier is choosable for an action when the action can take it at the difficulty the run would resolve for it.
In Choose mode, pressing a checked action's card asks which of that action's choosable outcomes the press takes, each outcome stating what it changes.
Picking an outcome takes the action at it, and dismissing the question takes nothing.
An action with exactly one choosable outcome takes it without asking.
The choice holds for that press alone, and the next press asks again.
Every outcome tier choosable for an action can be chosen for it, whether or not another action can take it.
The key to the cards' per-outcome amounts names the outcomes only when every rolling action on the step has the same outcomes in the same order.
Without it, a card names each outcome in its own line.
While the key shows and exactly one counter's amount differs between outcomes, the card keys that counter's amounts and appends what every outcome shares, "Shape +5 / +10 / +15, Integrity −8".
A roll states the difficulty it was measured against, resolved as the run resolves it: the recipe's override, else the action's own pick, else the recipe's Check tier, else the check's default.
While the crafting check is off, the setup and the latest session say that every session succeeds, a checked action lands on the Landing Outcome with no roll and no value, and Choose mode is not offered.
A rolled check draws Foundry's own dice, through the Checks Studio's outcome-preview runner, and posts nothing.
Effect and start dice come from a generator the Preview owns, so a dry run never changes Foundry's dice.
A simulated Iterative Attempt is resolved as a workpiece's is, and a refused start or attempt changes nothing and is not listed.
The latest Iterative Attempt states its Crafting Session number (none for a free action), its action and its check, and what it paid, changed and used up.
The latest session states its outcome as its own labelled row, headed "Outcome" and toned by whether it counts as success, after its circumstance and ledger rows, and states none for an action that rolls no check.
Actions taken lists the step's Iterative Attempts newest first, five per page.
In a system with statuses, the active statuses follow the Counters table on every face, as the Workpiece draws them, and the log's Changed appends "· then …"; before a step starts, its rules read the statuses it carries and the circumstance it would start in.
While circumstances are on, the running step card's head offers a Circumstance picker that sets the circumstance of the next session, each option described as players see it, and the pick changes only the dry run.
The dry run advances circumstances as a workpiece does, after each Crafting Session, and the action cards draw no die for it.
A rolled check carries the bonus of the circumstance in force and its ledger states it; Choose mode applies none, so a chosen outcome stands at its band value.
Actions taken names the circumstance each Iterative Attempt was taken in.
When a step ends, the Preview states whether it succeeded or failed, the rule that ended it, and what it produces.
The rule is the one the crafting session judged when the attempt was made: a status that runs out at the end of that same session still counts as active for that judgement.
A success on a step that rests states the rest that would follow, its duration and its name as authored, and the dry run never waits for it.
After a success on a non-final step it offers the next step.
Produced lists, by step, what each ended step's selected result set produces.
A choice between rewards, a rolled amount, a currency amount and a taught recipe read as authored, and the dry run resolves none of them.
While Property macros is on, an ended step whose selected result set links a script macro on a component result or a choice-group member draws one standing note under the produced items for each distinct macro, naming the macro, the items that run it and every labelled counter's final value, hidden ones included, leaving out a counter with no label, and saying that what it changes depends on the macro.
A choice wrapper and a currency or knowledge reward carry no macro, so they add no note.
A note waits until its macro's name resolves, so it never shows a raw uuid, shows the macro's current name after a rename, and a macro that no longer resolves draws a warning note saying it won't run on those items and to relink it under Result macros.
The note is absent while Property macros is off or when no item links a macro, and the dry run never runs a macro.

## Component Studio

The GM component surfaces: the component browser and the component editor.

### Requirements

1. The GM component browser groups and filters by `Component.category`.
   Tags are edited in the component editor and, for a multi-row selection, in the browser's bulk edit panel; they must not be rendered as row chips, and rows show a single-line description, mirroring the Recipe Studio.
   The component browser's category filter, group order, category sort and bulk edit follow the category tree rules of `ui-system-studio/spec.md`.
   Choosing a parent shows the components filed under it and under its children, matched by folded name, and a filter naming a category that no longer exists scopes to that name alone and can be cleared.
   The category sort and the groups share one comparator, which pins `General` last.
   The recipe library, its category filter and the Access filter follow the same rules, with `General` keeping its alphabetical place among unplaced groups in the recipe library.
   A child's group header reads `Parent › Child`, and a record's own chip keeps its own name.
2. The GM component editor is a single scrolling column with no right rail.
   Back sits beside Save in the header.
   Source actions (replace by drop, unlink, open item sheet, copy UUID) are reachable from the identity strip; the component's progressive difficulty is authored in the body.
3. Source actions commit immediately and are never staged into the editor draft.
   Replacing or unlinking a component's source item restamps durable component identity and saves; carrying source fields through the draft's update path would skip that restamping.
4. The component salvage panel derives its presentation from `salvageResolutionMode` plus salvage-check enablement, gated by `features.salvage` and `component.salvage.enabled`.
   The persisted `routed` token is displayed as "Routed by check".
5. The result-set editor remains reachable when salvage is disabled.
   Disabling salvage collapses the mode, DC, routing, and reorder chrome only.
   The per-component enable control is disabled, with a visible explanation, until at least one result set exists; since the add-set control lives in the result-set editor, collapsing that editor would make enabling unreachable.
   The disabled-state copy distinguishes "no result sets authored yet" from "authored but disabled".
   Routed salvage draws its outcome routing as a routing overview: one row per offered outcome with the result set it routes to and a shared marker.
6. The salvage check DC control offers the system's authored check tiers, a system-default option storing `null`, and a `Custom…` option exposing an arbitrary integer.
   A persisted override matching no tier selects `Custom…` and is displayed and round-tripped unchanged.
   A "Manage presets" link routes to the system's Checks screen.
   The control (`component/CheckOverrideField.svelte`, on the component editor only) edits the one field the active check reads.
   Under a roll-under fixed target it edits `component.salvage.dcOverride` as `Target override` (`Replaces the system target for this component. The total must stay {cmp} it.`), its presets reading `{name} — Target n` beside `System default — Target n`.
   Under a character value it edits `component.salvage.adjustmentOverride` as `Difficulty adjustment override`, hinted as added to or multiplied into the character value and rounded down; its presets are the named `salvageCraftingCheck.simple.tiers` whose `adjustment` is valid for the kind, each reading `{name} — {adjustment}` beside `System default — base adjustment`, and a custom multiplier is kept exactly (`×0.7`).
   A roll-high fixed check keeps `Salvage DC override` and its `System default — DC n` wording unchanged.
   System default nulls only the active field, a dormant DC or adjustment override survives with its own notice (`A DC override of {dc} is kept on this component. This system does not read it, so it is not shown for editing.`), and changing the source never rewrites either.
   Player sees reads `Salvage check · stay {cmp} {dc}` for a fixed roll-under target, and `Salvage check · stay {cmp} {target} ({source})` or `Salvage check · reach {target} ({source})` for a character value, naming the Preview-as character's value and the adjustment.
   Under a counting check the control is labelled `Successes needed override` and edits `component.salvage.successesOverride` (0–20); its presets are the named `salvageCraftingCheck.simple.tiers` with non-null `successes`, each reading `{name} — {n} successes needed`, and System default clears only `successesOverride`.
   A kept DC or adjustment override is never rewritten, and each is named in its own dormant notice.
   Player sees reads `Salvage check · {n} successes needed · d{die}s, success on {sym} {threshold}`.
7. The component browser's category group headers obey the shared GM-library group-header rule specified under Recipe Studio: the header pairs what the group renders with the category's total across the filtered rows (`25 of 282 components`) whenever the two differ, reports one number for a wholly-shown group, and localizes both singulars.
8. The component browser preserves the identical view-state across an editor round-trip specified under Recipe Studio, including its **essence** filter alongside category, page, sort, group-by-category, page size, and per-category collapse state; opening a component editor and returning restores exactly what the GM left.
   A genuine crafting-system switch resets category + essence + page + collapse, while keeping sort, group-by-category, and page size as cross-system preferences.
9. The GM component browser supports multi-select bulk editing.
   Each row carries a selection control at its TRAILING edge, after the essence chips and the Edit action, rendered through the shared selection-control primitive.
   A selection toolbar sits directly above the list carrying a tri-state control over the CURRENTLY RENDERED rows, a selected-count readout, a "Select all {N} results" action over ALL filtered rows, and a Clear action.
   The rendered-rows control and the results action are distinct operations and must not be conflated; a collapsed category's rows are not rendered and are never selected by the former.
   The selection is scoped to the selected crafting system, survives an editor round-trip exactly as the browser's other view-state does, is cleared by a crafting-system switch, and never retains an id that no longer resolves to a component.
10. While the selection is non-empty, the component browser's right inspector rail renders the bulk edit panel IN PLACE OF the single-component inspector, from the first selected row.
    The panel stages changes without writing: category (single-valued, overwriting, left unchanged until a row is chosen and un-staged by choosing it again or by the group's Clear), tags (tri-state rows over the system's tag vocabulary cycling leave -> add -> remove -> leave, with the staged run painted above them), essences (one quantity control per system essence, shown only when the system enables essences, with OVERWRITE semantics), and the component progressive DC (shown under the same condition as the single-component control and the row badge).
    **The panel's anatomy is the world Component catalogue's bulk panel's**: a `Bulk edit` head whose action reads `Clear`, a hero naming the system the staged changes are written to, a standing note saying what cannot be bulk-edited, and each of the category, tag and essence axes drawn as an INLINE staging inset — a search well over a fixed window of rows, each row stating how many of the SELECTED components already carry its value as `n/N`, and a pager — rather than as a select, a flat chip run or a card grid.
    The essence rows read as unchanged while the axis is UNSTAGED and read the number the write will set — zero included — once it is staged, because the write replaces the whole map and a row reading "unchanged" beside a staged neighbour would state a consequence the store does not perform.
    The inset offers no `Inherit from world` row and the panel no salvage axis, because the bulk write primitive carries neither verb.
    **A staged essence axis writes an override, which is what makes the panel's own sentence true.**
    The panel says what a GM changes here is this system's own rules, and that would be false of the essence axis on the commonest pair there is if the write landed only on the in-system row: the apply would count it, and the read union would then answer the world map over it, so nothing the GM had just staged would resolve anywhere.
    Recording that in a spec did not make it a usable surface — the escape hatch was the rules editor's switch, one component at a time, over a card that is LOCKED while the section inherits, so the GM's first instinct showed the world's values and no trace of their write.
    Every system-scope writer of the map therefore flips the pair's `inherit.essences` to `false` FIRST and writes the values second, on the rules editor's own flag-before-values order (`data-models/spec.md` `### Component scope` requirement 2a).
    The flag write is per PAIR and not per batch, so a refused pair costs that pair its ESSENCE AXIS ALONE — every other axis it staged still lands on it, and the rest of the cohort lands whole — and a pair the world corpus holds no membership record for is written unchanged because nothing shadows it.
    Dropping a refused pair from the WHOLE edit was an earlier reading, and it let a setting refusal that had nothing to say about categories take a cohort's category change with it; `data-models/spec.md` `### Component scope` requirement 2a states the rule this now follows, and the count of refused pairs is reported beside the updated count because neither answers the other's question.
    The tags note states that world tags are shown on each record and that the system's own list is what the rows change; it never asserts the unconsumed merge (`ui-world-scope/spec.md` `## GM World Component Screens` requirement 1).
    An axis whose staged value cannot be distinguished from its unstaged value — an all-zero essence map, a zero DC — carries a visible staged indicator that also unstages it, so a destructive edit is never indistinguishable from no edit.
    The panel states permanently that applying essences overwrites the values on every selected component, and additionally warns when the staged overwrite would in fact change or remove authored essence values on at least one selected component.
    One action applies every staged axis to every selected component; it names the number of components it will affect and is inert until at least one axis is staged — reading `Stage a change to apply to N components` while inert, `Apply <axes> to N components` for one or two staged axes, and `Edit N components` for more.
    Applying persists through a single set-apply write, then clears the selection and the staged changes, returning the rail to the single-component inspector.
    The set delete specified at requirement 11 is the panel's other exit and ends the same way, so the panel has exactly two terminal actions and both return the rail to the single-component inspector.
11. The component browser's bulk edit panel offers a set DELETE — the in-system remove, worded `Remove N components from {system}…` — rendered INSIDE the panel shell's pinned dock under the primary action with its consequence note beneath it (the reference's foot and the world Component catalogue's bulk panel both pin it there), on the danger treatment so it never reads as a second way of applying the staged edit.
    The set delete exists because the panel swap at requirement 10 otherwise removes the only delete affordance at exactly the moment the GM has selected the rows they want removed; unlink and copy-source-UUID stay inspector-only, because neither is destructive.
    The delete states its impact BEFORE it is armed and recomputes it when the selection changes: the control's label carries how many components will be removed, and the note states that their rules are dropped in this system only with their catalogue entries and every other system untouched, then how many recipes will be rewritten, and how many of those recipes will be left with no ingredient sets or no results (for a recipe with steps, any step left without either) and clamped to disabled, and how many Crafting Actions keep a material naming them.
    It refuses per record on the store's own resolution: a selection this system holds none of reads an uncounted `Remove from {system}…`, arms to `Cannot remove`, and writes nothing, with the note saying why.
    The strip behind those numbers retains a result group that ARRIVED empty and drops only one it emptied itself, so a non-terminal step's deliberately empty group and the reserved `role: 'failure'` group both survive a component delete and neither inflates the disabled count.
    The two recipe numbers are counts of DISTINCT recipes, so neither exceeds what the cascade will touch: a recipe naming two selected components is rewritten once, never counted once per component.
    The disabled number counts only recipes going from enabled to disabled, because it warns about craftability the GM is about to lose rather than restating what was already off, and it is worded as that transition rather than as the resulting state, so its exclusion of already-disabled recipes cannot read as an undercount.
    A recipe number of zero is omitted rather than stated as zero; the scope sentence always renders, because the note is what the armed confirmation is paired with and a control stating nothing has lost that pairing.
    The note is programmatically associated with the armed control rather than merely adjacent to it, and arming — which changes the control's label and accessible name while it holds focus — is announced; a refused or no-op write that leaves the panel mounted is announced through the same region, after focus is returned to the control if it had fallen to the document body.
    Deletion is WARNED, not BLOCKED: no component is refused and no set member is skipped on account of the recipes referencing it, matching the essence rule under Essences Tab.
    The set delete uses the two-step armed confirmation rather than a modal dialog, paired with the impact statement above; the armed token is dropped whenever the selection changes at all, because an arm is a statement about a specific set.
    The set write persists through a single crafting-system write and a single recipes write regardless of set size, then clears the selection and returns the rail to the single-component inspector.
    Because that exit unmounts the panel, the completion message is the surviving on-screen feedback and reports what happened — components deleted, recipes rewritten, and, when non-zero, recipes disabled — while a write that deleted nothing reports no success and leaves the selection intact.
    The keyboard is returned to the studio's toolbar and that same sentence is then announced through the manager's live region, per Emptying a bulk selection above.
    The single-component confirmation states the same count of Crafting Actions from the same computation and names each.
    The single-component delete states the same arithmetic in its confirmation, from the same computation, so the two forms cannot report different numbers for the same component, worded in the FUTURE and gated on its own count so the commonest single delete of all — referenced by no recipe — states neither nought.
12. The component editor carries a **Complications** authoring section (`data-models/spec.md` § Component requirements 19-25), authoring the component's `complications` list.
    Each complication authors its name, severity, audience, description, the activities it applies to, how its conditions combine, the condition set, and the two optional effects — a dice expression rolled to chat, and a script macro.
    Editing one marks the component draft dirty and survives Save and reload, on the component draft's OWN signature rather than on the salvage draft's, because `complications` is a top-level field and a component with salvage disabled must still be able to author one.
    The macro picker's options are the system's already-filtered script-macro list rather than a new projection, and a dropped macro that is not a script macro is REJECTED at the drop with a stated reason rather than stored to fail later.
    The macro zone and the trigger sentence show the linked macro's current name, so renaming the Macro updates them while the link stays by uuid, even where the picker's list still holds the old name.
    A deleted Macro reads missing, and the zone and the sentence then name it by its uuid.
    The section mints client-side complication ids through an INJECTED mint with a Foundry `randomID` fallback, and never through `Math.random()`.
13. **The Complications section has its own visibility gate: it renders only when the SYSTEM resolves at least one activity progressively.**
    A complication has no moment to fire in a system with no progressive resolution anywhere, and offering a GM a consequence that can never happen is worse than offering none.
    The gate is ONE predicate owned by the section, not a prop a host could forget to compute.
    Within the section an activity the system does not resolve progressively is still AUTHORABLE and is annotated as such: the complication is stored and will not fire, and saying so at authoring time is the point of the annotation.
    A check-trigger option is labelled by its OWNING activity, because a trigger id names a trigger in exactly one activity's id space (`data-models/spec.md` § Component requirement 24) and two identically-named triggers would otherwise be indistinguishable.
14. **The trigger sentence is one localization unit.**
    The one-line summary of when a complication fires and what it does — _"When the award is missed, or 1d20 = 1 · rolls 2d6, runs Shrapnel Burst"_ — is generated by a SINGLE shared builder and rendered in two places: the authoring row, and the read-only stage complication list the Component Studio and the Recipe Studio share (requirement 16).
    A call site joining clauses by hand is one more chance to disagree about the conjunction, the operator glyph and the no-trigger case.
    Every clause, the `and` / `or` conjunction, the effect tail and the never-fires sentence are their own localized strings, and the comparator glyph comes from the shared operator table rather than a restated map.
    A check trigger is named by its condition in its mid-sentence form, as the Checks Studio's own summary words it, so a partial stage and a trigger read _"When the award is only partly covered, or the rolled value is at most 5"_.
    A trigger on several outcome tiers lists them joined by "or" mid-sentence, never by the comma that joins the sentence's clauses, so it reads _"When the award is only partly covered, or the outcome tier is Ruined or Standard"_.
    The row clips the sentence rather than wrapping it, so it MUST carry the full sentence as a title, or a longer localized form is invisible past roughly sixty characters.
15. **The section states what a complication fires ON, and discloses what it does not cover.**
    Its copy says a complication fires when the component is PRODUCED as a stage of a progressive result — a progressive craft, salvage or gathering — and that it does NOT fire when the component is itself salvaged or spent.
    That second case is real and is deferred, so the copy discloses it rather than letting a GM author a complication for a moment this build never reaches.
    The copy says nothing about a player's ability to read world data: `visibility: 'gmOnly'` is a DISCLOSURE guarantee rather than a confidentiality one (`data-models/spec.md` § Component requirement 23), and the place to state that limit is the specification and the field documentation, not a line of editor chrome that would read as a warning about this component.
16. **Both GM read-only complication lists read the UNREDACTED authored list, and both studios draw it through one shared component.**
    The Component Studio's progressive salvage stages and the Recipe Studio's progressive stages each show, in the stage row's body, the complications authored on the component the ROW REFERENCES — never the component being edited — fed by the same component projection the row's read-only difficulty badge reads.
    They MUST NOT be fed from the PLAYER forecast projection: that projection filters to `visibility: 'visible'` and the authored default is `gmOnly`, so a GM list fed from it would list nothing for exactly the complications a GM authors by default.
    Each list is filtered to the ACTIVITY its surface represents, because a complication enabled only for crafting says nothing about a salvage stage and listing it there would tell the GM a yield carries a consequence it does not.
    The caller applies that filter once per stage, and that one result both feeds the list and decides whether the stage row draws a body, so the two cannot disagree.
    Both studios render ONE shared component, which introduces the list with the shared muted kicker "Complications" and renders a nested `SortableList` declared non-reorderable and unnumbered, with no remove and no body: each complication is one of that list's rows, showing its name over its trigger sentence, the Player chip when its `visibility` is `visible`, and its severity chip, and drawing no severity tile, grip, rocker, ordinal, delete or other control.
    The component draws no band, fill, accent rule or eyebrow of its own.
    Both studios hand that shared component the selected system's macro-name and trigger-label vocabularies (the system's script-macro and check-trigger options), so the trigger sentence (requirement 14) names the same macro and trigger in each; only a macro the system no longer offers reads the nameless "runs a macro" form, alike in both.
    That vocabulary is the script-macro list as the manager last read it, so a renamed macro can keep its old name in these read-only lists until the manager next refreshes, unlike the authoring zone of requirement 12.
    The nested list is named for its count and its owning component, and it sits inside the stage's own list item, so a screen reader announces it as a separate list without counting one more stage than the award loop spends down.
    The stage row's own Edit link, which opens the referenced component, is the one route to changing a complication, because the complication belongs to that component, whose editor owns its save lifecycle; the list adds no second link, and that link's accessible name and tooltip name complications as well as difficulty.
    Neither list changes the stage row it sits under: a stage whose component authors no complication for the activity draws no body, so it renders exactly as it did before this feature.
17. In an iterative system, the component editor draws a Starting counters card before Complications, and no other system draws it.
    It lists the component's Starting Counter Rules, each its own bordered row of a counter, Add or Subtract, an amount, a checkbox reading "Floor at 0" under Add and "Ceiling at 0" under Subtract, and Once or Per unit, with No limit or Up to a cap in total offered only under Per unit, so choosing Once drops a cap, and the picker rows' subtle remove cross fixed at the row's right end.
    The row keeps its counter, change, amount, checkbox and Once or Per unit on one line while the card has room, the checkbox vertically centred with them, and a limit and its cap wrap together.
    Ticking that checkbox holds a negative amount at 0 rather than letting it flip Add and Subtract, and an unticked rule writes no key.
    A recipe ingredient's override draws the same rows, and no amount field in iterative mode draws a reading beside it, neither "=2" for a constant nor "Resolves each attempt" for the rest.
    An amount that does not parse states its fault under it, and a rule kept as authored or naming a counter the library lacks states its fault under its row while the other rules stay editable.
    A rule list kept as something other than a list is a danger notice whose Clear is its only fix, and a system with no counters says so and opens Counters.
    The rules are library data, so each edit is written at once and never staged in the component draft, and the card's note says changes save at once.
    "Where it is used" counts the system's recipes that name the component, their component options, and how many of those use its rules or set their own, the first tile reading "recipes use it", or says no recipe uses it yet.
    The component browser's row shows a chip naming the component's rule count in an iterative system.

## Step Editor

Per step controls:

- Step name and description
- Time requirement — the inline per-step duration editor renders only when the system's time requirements are enabled (`requirements.time.enabled`, default on); when disabled the step shows a read-only duration chip instead of the editor
- Currency requirement (when enabled)
- Ingredient set editor

Ingredient set editor supports:

- Add/remove ingredient sets
- Ingredient group editor per set:
  - Add/remove groups
  - Add/remove OR options within a group
  - Item placeholder options that match one or more configured system tags
- Essence options authored as OR alternatives within a group (when the system enables essences); the set's `Ingredient` adder appends a single-option essence group

Required tools are **not** authored in the Ingredients tab.
_Catalyst_ is a retired concept — Tools replaced it, and Tool references are authored on the editor's **Tools** tab at recipe and step scope.
When the system uses `routedByIngredients`, each named ingredient set also receives a Tool card on that tab.
Persisted per-set `IngredientSet.toolIds` round-trip unchanged but remain inert and hidden for unnamed sets and every other resolution mode.

Result editor changes by mode.
The UI must expose required data fields from `resolution-modes/spec.md`, but mode logic itself is defined in `resolution-modes/spec.md`.

### Simple UI

- One ingredient set
- Ingredient-group editor within that set (including OR options)
- One result set editor.
  With the crafting check enabled, a single-step recipe draws it as the reserved "On success" set, and the reserved "On a failed check" set and its "Award results on a failed check" toggle follow on the terms Alchemy Simple states below.
  Not yet supported: a step of a multi-step recipe offers no "Award results on a failed check" toggle, so a step's failure set can be neither added nor removed in the editor.

### Routed UI

The routing basis is the system **mode**, not a per-recipe provider: the recipe inspector carries NO result-selection provider selector (it was removed in the routed split — the basis is derived from `routedByIngredients` / `routedByCheck`).

- `routedByIngredients` UI:
  - Ingredient sets map to result sets via `resultGroupId`.
  - Validation enforces deterministic mapping for all satisfiable sets.
  - The crafting check is optional (no provider toggle, no check requirement surfaced here) and is authored via the shared simple pass/fail editor (`SimpleCraftingCheckEditor`, bound to `craftingCheck.simple`).
  - `routedByIngredients` recipes offer the per-recipe "Check tier" (DC-tier) dropdown sourced from `craftingCheck.simple.tiers` when the simple check uses static `dcMode`; they do NOT get the `minSuccessOutcomeId` minimum-success-tier control (which is `routedByCheck + fixed` only).
- `routedByCheck` UI:
  - Routes by the system crafting-check outcome (the system requires an authored `craftingCheck.routed.rollFormula`).
  - Result sets carry the routed-check outcome tier assignment (`checkOutcomeIds`); the outcome also routes by normalized match to `ResultGroup.name`.
    The `checkOutcomeIds` assignment picker offers the tiers the system's `craftingCheck.failureResultPolicy` lets route: success tiers only (`success === true`) under `never`, and failure-marked tiers as well where the policy permits results on failure, as `ui-system-studio` § Routed result-group authoring is policy-conditional specifies.
  - A step with exactly one result set that lists no tier needs no outcome/tier mapping (the single-group exemption): it is produced on any non-failure outcome.
- Validation and helper copy must reserve failure keywords, including compatibility aliases such as former miss/event terms, and forbid them as result-set names.
- Every set drawn as a card is renameable in that card in both routed modes.
  A result set's card names its effective sources: an explicit source is removable, and a fallback source is marked "default" and is not.
  A set nothing reaches reads "Nothing — unreachable" beside its Assign control, and a shared set states how many sources route to it.
  Under `routedByIngredients` this holds for a set with the `failure` role too, since that mode never awards one on a failed check, so the card and the Validation tab's `unreachableResultGroup` row name the same set.
  Under `routedByCheck` a `failure`-role set does not read as unreachable.
  Assign lists every source the system offers, and choosing one routed elsewhere re-points it, with a "now → ⟨set⟩" note naming where it routes today.
  While no result set in the scope lists a tier, the Assign panel warns that assigning one stops the other tiers reaching a result set by default.
  A tier still listed on disk that does not route — not offered under the failure-result policy, listed first by another result set, no longer defined, or a success tier below the recipe's minimum success tier — shows struck, says it does not route, and stays removable.
- The Overview tab ends with a routing card in both routed modes: one routing overview per step scope, each row naming a source and the result set it effectively produces, marked "default" when inherited and "shared · N" when shared, re-pointed in place through the same fields the set card writes.
  Under check routing the card states that the tiers belong to the system and offers "Edit outcome tiers"; a failure tier the policy forbids reads "routing not permitted by this system", a success tier below the recipe's minimum success tier reads "below this recipe's minimum success tier", and a gap between fixed tiers is a blocked row with "Edit outcome tiers".
  Where the recipe sets a minimum success tier, a failure tier the policy permits is marked "only on a forced failure".
  While no result set in a scope lists a tier and more than one success tier is offered, the card warns that assigning one stops the other tiers reaching a result set by default.
  A step with no result sets of its own shows the recipe's, read-only, as the engine would award them, and the recipe cannot be enabled until the step has its own.

### Alchemy check-mode selector

- At the **top of the `checks-crafting` route's The roll section**, shown only when `resolutionMode === "alchemy"`: a native check-editor radio group (`manager-checks-type-options`) for `alchemy.checkMode`, rendered ABOVE the per-mode editor.
  It offers `simple` and `tiered` ONLY.
  `none` remains a persisted value — it is what the rail's Active switch writes when the GM turns the check off — but it is not a mode the selector offers, because the on/off decision belongs to the Active switch and the selector answers only what SHAPE the check is.
- Selecting a mode STAGES it on the studio's draft rather than persisting on click: it swaps the editor below immediately, marks Crafting dirty, and is applied by the shared `Save checks` (through `store.setAlchemyCheckMode`, which spreads the nested `alchemy` block so `learnOnCraft`/`consumeOnFail`/`showAttemptHistoryToPlayers` are preserved).
  Discarding the studio's drafts restores it.
  The staged mode and the check formula staged beside it are saved together, so turning the check on and authoring its formula in one visit persists both.
- The selector is NOT rendered on the Crafting Settings page; that page keeps only the Recipe resolution, Recipe visibility, and (when salvage is on) Salvage resolution cards.
- The three behaviour flags the selector preserves (`learnOnCraft`, `consumeOnFail`, `showAttemptHistoryToPlayers`) are themselves authored by the **Alchemy behaviour-flag controls**, which live on a DIFFERENT SECTION of the same route (**On failure**) and are never on screen with the selector; see that requirement for the sanctioned authoring path.

### Alchemy behaviour-flag controls

- On the **On failure** section of the `checks-crafting` route (shown only when `resolutionMode === "alchemy"`, regardless of `checkMode`): three live-persisting toggle cards editing the system-level alchemy behaviour flags — `learnOnCraft` (default `false`), `consumeOnFail` (default `true`), and `showAttemptHistoryToPlayers` (default `true`).
- Each toggle reflects the stored value (including a stored non-default value) and persists through `store.saveAlchemyConfig`, which spreads the nested `alchemy` block so `checkMode` and the other two flags are preserved.
  Because `saveAlchemyConfig` rewrites all three flags from its argument, the caller sends the current projected values with only the toggled field overridden.
- The controls' semantics are defined by `resolution-modes/spec.md` (consume-on-fail) and `recipe-visibility/spec.md` (learn-on-craft, attempt history); this requirement covers only the authoring surface.
  The failure-consumption toggles of §Crafting Check Controls are the distinct, non-alchemy `craftingCheck.consumption` policy and are NOT shown in alchemy mode.

### Checks studio per-mode behaviour

Which of the five sections renders in each mode.
Crafting: `simple` and `routedByIngredients` render all five with Outcomes as the two-outcome statement; `routedByCheck` renders all five with the band strip and the tier rows; `progressive` renders all five with Outcomes as the `awardMode` selector; `alchemy` follows its `checkMode`, and `none` takes the shared switched-off panel.
Salvage follows the same three-mode pattern.
Gathering: `progressive` and `routed` render all five; `d100` renders Triggers and Modifiers as a callout saying what each means for a roll with no formula, Modifiers with no inert notice, and On failure as in every gathering mode, as `ui-system-studio/spec.md` "GM Checks Studio" states.

- alchemy + `simple` → the simple pass/fail editor rendered below the selector, with a LIVE Active switch: simple is OPTIONAL, and turning it off stages `checkMode: "none"`.
- alchemy + `tiered` → the routed editor below the selector, with the LOCKED always-on reading of the switch and the requiredHint (ungated by `checksEnabled`).
  Tiered cannot be disabled because it routes result sets by outcome tier and so cannot resolve without a roll.
- alchemy + `none` → the shared switched-off panel with its "Turn this check on" action, and a live Active switch reading off.
  Turning it back on stages `checkMode: "simple"`.
- The Crafting checks help copy describes simple/tiered and the off state.

### Alchemy Recipe UI (GM Editor)

- Removes the `resultSelection.provider` selector and the Complex/multi-set toggle (retired).
  Ingredient-set vs result-set rendering is derived from `alchemy.checkMode`, not the single `complex` flag; the ingredient set is ALWAYS single.
  - **None** → single ingredient set + single result set.
  - **Simple** → a reserved "On success" result set, and a reserved "On a failed check" failure result set present only while the recipe carries a `role: 'failure'` group; `Recipe.validate` tolerates its absence.
    Each is drawn in `SetCard`'s reserved form — a lock glyph, its static name, and a Produced-by line stating the passed or failed check in words, with no assignment — and the failure set takes the danger accent.
    An "Award results on a failed check" toggle adds that group empty and removes it, the editor never synthesizes the set, and an edit to the success set never creates it.
    Under a failure-result policy of `never` the toggle cannot add the group, states why and links to the Checks studio, and a group already present stays drawn with that reason and can still be removed.
    The toggle sits below the sets, and an empty failure set draws no "Nothing produced" warning, only a note that a failed check then produces nothing.
    No "add result set" beyond the two.
  - **Tiered** → result sets with routed outcome-tier assignment (reusing the `routedByCheck` UI; `routingProvider === "check"`).
- Shows alchemy-only signature collision diagnostics spanning all recipes in the system.
- Save remains blocked until all collisions are resolved.

### Progressive UI

- Ordered results editor
- Read-only difficulty badge per result item.
  The badge deep-links to the component editor's Difficulty card, and never edits in place: `component.difficulty` is a **Component** property consumed by progressive recipes, progressive salvage, progressive gathering and the system-validation blocker, so an inline editor here would write across an aggregate boundary (or make "Save recipe" silently persist a Component change).
  A component with no authored difficulty reads as unset, not as `0`.
- Drag reorder controls
- **Keyboard reorder controls** alongside them: per-row Move up / Move down buttons, disabled at the ends, whose accessible name names the result they move, with the new position announced through an `aria-live="polite"` region.
  Result order is load-bearing in progressive mode (the award loop spends the check budget down the list), so a drag-only reorder is an accessibility gap, not a convenience one.
- A **reorder-permission toggle card** (`ToggleCard`, `variant="is-info"`) leads the progressive block, above the roll-budget strip and the result sets.
  The card defaults **on** and writes `Recipe.allowPlayerResultReorder`.
  The roll-budget strip is a neutral standing note (`Callout`, `tone="neutral"`), placed directly above the result sets and below the card.
  The card is an info-tinted control over who may reorder, and the strip is a neutral statement of how the list is spent, so the two never read as one block.
  `tests/components/recipe-edit-mounted.test.js`, "progressive: the reorder card leads, and the info strip sits directly above the list", pins this order.
  The salvage editor's `ComponentSalvageCard` inverts it: its neutral strip sits above the info-tinted card, and both sit above the stage list.
  The strip's copy is NOT folded into the card's sub-line, because the strip states an invariant true of every progressive recipe while the card states a conditional the GM can switch off.
- The **salvage editor** renders the same toggle card, gated on `salvageResolutionMode === 'progressive'`, writing `Component.salvage.allowPlayerResultReorder`.
- The progressive **salvage** result list shows **ordinals** and a **read-only difficulty badge** per row.
  These are required alongside the salvage toggle card and not severable from it: progressive salvage spends the roll down the list, so without them the card would govern an order the GM cannot see, and a card reading "players may reorder the stages" above a list of bare selects asserts a model the surface contradicts.
  The badge is read-only because the difficulty belongs to the **result** component, whose own editor owns its save lifecycle.
- A progressive result row — recipe or salvage — renders **no quantity control**, because `resolution-modes` normalizes every awarded progressive entry to a single item; the GM expresses "more of X" by listing X again and ordering the list.
  The `simple` and `routed` salvage rows KEEP their quantity, which those modes award as authored.
- A salvage result row is **the requirement row**: it names its component through the row's name field, whose subject cell carries the component's image and its name, never a native `<select>`.
  An art-less component falls back to a glyph rather than emitting an image element with no source.
