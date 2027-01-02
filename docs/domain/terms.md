# Acquisition, Knowledge, and Resolution Terms

## Gathering

Every gathering attempt happens within exactly one environment.
The **Resource nodes switch** is a system's `economy.nodes.enabled`: while it is off, node pools are neither enforced nor respawned.
**Node Pool Defaults** are the stored `economy.nodes.defaults` a system keeps.
They are copied into a task once, when the GM presses Add node pool, and never read for that task again.
They are distinct from World Defaults, which are read live, and from a task's own node rules, which every environment pool reads live.
A **biome check term** is a task's per-biome roll expression, DC shift, or both, stored as `biomeCheckTerms`, which helps or hinders its formula-rolled check in a place with that biome.
It is not a library Check Modifier: the check's modifier selection does not govern it, it is never offered as a pick, and a player sees only whether each biome helps, hinders or varies.
Its system's Biome modifiers rule (`biomeModifierAggregation`) combines the rolled totals into one benefit and the DC shifts into one shift, and `dropModifierMode` never reads it.

Canonical mapping: `features.gathering`, `GatheringEnvironment`, `GatheringTask`, `biomeCheckTerms` and `placedBiomeCheck` in `src/systems/gatheringBiomeCheckTerm.js`, `withBiomeTerm` in `src/systems/gatheringBiomeCheckRoll.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-gathering-app/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Harvesting

Canonical mapping: Boundary rule only; no standalone aggregate

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Salvage

Salvage is a **GM feature toggle that defaults ON**, not an always-present capability: `_normalizeFeatures` reads `salvage: has('salvage') ? features.salvage === true : true`, so an **absent** key defaults to `true` (backward compatibility — existing systems persisted `salvage: true`) but an **explicit `false` is honoured**, and the toggle is authored in the GM Features list (`SystemEditView.svelte`, `FABRICATE.Admin.Manager.Feature.Salvage`).
Salvageability is therefore gated **twice**: the system-level `features.salvage`, then per-component `salvage.enabled`.
When the feature is off the salvage subsystem — Checks tab, resolution-mode card, component editor, validation, and runtime — is hidden/skipped, while authored component salvage config is **preserved** (`_normalizeComponent`), which is what makes the toggle reversible.
Because an explicit `false` is honoured, `updateSystem`'s feature-disable branch (`oldSalvageEnabled && !newSalvageEnabled` → `_cleanupSalvageRunsForSystem`) is **live, reachable code** — do not read it as dead.
Its resolution surface is the GM-configurable `salvageResolutionMode` (valid set `simple | routed | progressive`, default `simple`; canonical token `routed`, display name "Routed by check").
`simple` awards **exactly one success result group** at `resultGroups[0]` under an optional pass/fail salvage check — on SUCCESS the engine (`CraftingEngine._resolveSalvageResultGroups`, under its default `disposition: 'success'`) awards `allGroups.slice(0, 1)` with **no role filter**.
**The claim that salvage never awards or routes to a `role: 'failure'` group is RETRACTED (issue 1098), and the reserved group is now a LIVE capability** governed by **Failure Result Policy**: it is still tolerated at index 1 only when `salvageCraftingCheck.simple.rollFormula` is authored, but when the policy permits results on failure the failure branch resolves it through `_resolveSalvageResultGroups(…, 'failure')`, which selects it **BY ROLE and never by index** — the retain-one clamp guarantees index 0 is the SUCCESS group, so an index-based failure selection would award the full success salvage output on a failed check — and the award is reported on the run record, the chat card and the returned `results` alike.
The `1.25.0` migration seeds `never` onto every existing system, so a world that authored such a group before this release goes on awarding nothing until the GM opts in (issue 764 for the clamp; issue 1098 for the capability).
The invariant — one success group at index 0, at most one reserved failure group — is enforced for **every** writer by `_normalizeSalvage`'s **success-first retain-one clamp** (a failure-first `[failure, success]` input from import/copy/migration is re-ordered so the success group lands at index 0; a failure-only config has no success group and clamps `enabled` to `false`), NOT by any UI control; the Simple editor caps authoring at one success group as UX only.
Because salvage has exactly one ingredient, ingredient-set routing is meaningless, so the GM card offers `simple`, `progressive`, and `routed` but never `alchemy`.
The persisted mode is the selected radio, defaulting to `simple` when `simple`/absent; changing the mode is non-destructive for recipes and runs (it deletes none and reversibly disables salvage on incompatible components), but switching **into** `simple` drops a component's surplus result groups via the clamp and emits a naming `ui.notifications.warn` disclosing the drop.

Canonical mapping: `Component.salvage`, `salvageResolutionMode`, `salvageCraftingCheck`, `adminStore.setSalvageResolutionMode`, `CraftingSystemManager._disableInvalidSalvageConfigs`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/ui-integration/spec.md

## Bulk Salvage

It **executes immediately and stages nothing** — no draft to assemble, no Apply step, and no way to inspect the change before it lands beyond the pre-commit preview.
That is what separates it from the GM **authoring** operations **Component Bulk Edit** and **Recipe Bulk Edit**, which stage a draft and then apply it in one write; the shared word "bulk" names the multi-select gesture, not a shared mechanism.
**Bulk** is the one noun in code and machine ids (`BULK_MAX_ITEMS`, `skipReason: 'bulkLimit'`); "batch" is prose only.
The selection is bounded at **25 at SELECTION level**, so **Bulk Destroy** inherits the same bound rather than leaving the destructive path unbounded; execution is strictly sequential (tool breakage, shared stack depletion and read-modify-write run records all require it); and the outcome vocabulary is `succeeded | failed | waiting | misconfigured | skipped | notPermitted | cancelled | error`, rolled up on the card as `succeeded | mixed | failed` — `mixed`, because `partial` already names a progressive award mode.
The GM bulk-edit **selection model and panel chrome are deliberately NOT reused**: `bulkSelectionModel.js`, `BulkSelectionToolbar` and `BulkEditPanelShell` are manager-scoped, and `SelectionCheckbox` — which is area-agnostic and would render correctly here — is left unused because the design rules out a toolbar and checkboxes in favour of shift-click alone.
The player panel adopts the inventory inspector's own shell instead.

Canonical mapping: `Fabricate#salvageComponents`; `src/systems/BulkSalvageService.js` (`BULK_MAX_ITEMS`, `classifySalvageOutcome`, `BULK_SALVAGE_SKIP_REASONS`); `src/ui/presenters/BulkSalvageChatCard.js`; `bulkSelectedKeys`/`toggleBulkSelection`/`bulkEntries` in `inventoryStore.svelte.js`; `src/ui/svelte/apps/inventory/bulk/**`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Bulk Destroy

**Destroy carries ONE meaning across all three of its trigger contexts** — a Tool's `onBreak: 'destroy'`, a Recipe Item "destroyed when spent", and this player action: _the document is removed permanently and nothing replaces it_. **"Scrap" is reserved as a salvage RESULT-GROUP name** — what a salvage GIVES you, which is how Fabricate's own authored content uses it — and **must never name a destructive action**; the collision is recorded here so it is not re-derived from an issue that will be closed.
Bulk Destroy is deliberately **not** gated on `features.salvage` or `Component.salvage.enabled`, because a player can already delete their own owned Items from the Foundry sheet, so it adds ergonomics rather than capability and a blocked-for-salvage row is often exactly the row a player wants gone.
It posts **no chat card** (a result card reports what an activity produced, and this produces nothing), deletes whole stacks because the gesture carries no quantity control and `salvage.ingredientQuantity` has no destroy analogue, resolves documents through the **same matcher salvage uses**, and reports the units the delete actually **returned** — so a `preDeleteItem` veto is reported to the player rather than counted as destroyed, and a stale id is reported as its own distinct story.
Its confirmation names **both** the row count and the unit count and executes against the snapshot it named.

Canonical mapping: `Fabricate#destroyComponents`; `src/systems/BulkDestroyService.js` (`BULK_DESTROY_SKIP_REASONS`); `CraftingEngine.findComponentItems`; `readStackQuantity`; `Tool.onBreak: 'destroy'`; `RecipeItemDefinition` destroyed-when-spent

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Run Completion Hook

The public `fabricate.crafting.runCompleted` Foundry hook, which announces at most once each crafting or salvage run that ends succeeded or failed.
It fires after the run's side effects commit, and a run that owes a **Pending Award Choice** fires when its last choice settles.
A choice forfeited when a prune removes its run's deleted content announces nothing.
Delivery is at most once: a client that stops between a run's commit and its announcement leaves that run unannounced, so a subscriber reconciles from run history on ready.
A versioned run publishes on the active GM's client, so the requesting player's client never publishes it.
The payload names the run, actor, crafting system, recipe or salvaged source, outcome and created items, and never carries check formulas or modifiers.

Canonical mapping: `CRAFTING_HOOKS.RUN_COMPLETED`, `CraftingHookPublisher`

Spec reference: openspec/specs/recipes-and-steps/spec.md

## Ingredient Set

Its `toolIds` are active only when the set has a non-blank authored name and its Crafting System uses `routedByIngredients`; elsewhere those ids round-trip but remain runtime-inert.

Canonical mapping: `IngredientSet`, `ingredientSetToolsAreActive`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Ingredient Group

All groups in an ingredient set must be satisfied.
A gathering task's Consumed Requirements are Ingredient Groups too, limited to component, tag and essence options, and spent once at the start of an attempt.

Canonical mapping: `IngredientGroup`

Spec reference: openspec/specs/data-models/spec.md

## Choice Group

A result-side choice group is something an existing result row BECAME, through the convert control that row carries; there is no adder that creates an empty one.

A gathering result set may hold one too, in a Simple or Routed task's sets and a d100 task's Failure set, never on a Progressive stage or a d100 drop row.

Canonical mapping: `IngredientGroup`, `Result.alternatives`, `gatheringSetShape`

Spec reference: openspec/specs/design-system/spec.md, openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## All-of Alternative

On the ingredient side it has no id of its own and is addressed by its position among the group's options, and a one-part All-of is stored as that part.
Its parts are component, tag or currency ingredients that never nest, and it is valid only in a recipe ingredient set under the `simple`, `routedByIngredients` and `routedByCheck` modes.
On the result side it has an id of its own and is named by that id in a pending choice and in a `groupAwards` selection, while each reward entry it awards names its row, and a one-row All-of is stored as that row, which keeps its own id and takes the range.
Its rows are plain results that never nest and carry no selecting range, so the range sits on the All-of Alternative, and it counts as one alternative under every **Award Strategy**.
It is valid only in a result set of a recipe under the same three modes.
A GM authors one on the ingredient side with the `and` menu on a choice-group member, and the editor draws it as an All of group.

Canonical mapping: `IngredientAllOf`, `{ allOf: Ingredient[] }`, `Result.allOf`, `{ id, allOf: Result[], selectionRange? }`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Award Strategy

Where the ROLL is the **Chooser**, `up to N` additionally states whether repeats are allowed — unique awards, or the same alternative more than once, which makes N exact.
A repeated draw is NOT a third strategy: it is `up to N` under a roll with repeats allowed, and modelling it separately would be two ways to author one behaviour.
It is called a STRATEGY and never an award mode, because `awardMode` already names the progressive `equal` / `partial` / `exceed` policy deciding how a check-value budget is spent across an ordered result list — a different closed set, over a different object, at a different level.
A reader who conflates the two reaches for the wrong three values.

Canonical mapping: `Result.awardStrategy`, `Result.awardCount`, `Result.withReplacement`

Spec reference: openspec/specs/design-system/spec.md, openspec/specs/data-models/spec.md

## Chooser

It is deliberately NOT `playerPicks`, and the two are never unified: `playerPicks` is one of four values of a crafting check’s `defaultModifierPolicy`, deciding who selects a check MODIFIER at roll time, while the chooser is two-valued, belongs to one choice group, and decides which REWARD is handed over.
The same question, asked of different objects.
No **Award Strategy** pins the chooser: a repeated draw is not a strategy of its own but `up to N` under a roll with repeats allowed, so either chooser is authorable under either strategy.
The dependence runs ONE way only — repeats are a setting of the single cell where `up to N` meets the roll, and allowing them makes N exact rather than a ceiling — so the chooser constrains the count while no strategy ever constrains the chooser.
Beware the overload: the design library's `RequirementChooser` entry and a requirement slot's open chooser are the PLAYER-side rail and its disclosure, never this field, which the GM authors on a result-side group alone.

Canonical mapping: `Result.chooser`, `Result.selectionFormula`, `Result.selectionRange`

Spec reference: openspec/specs/design-system/spec.md, openspec/specs/resolution-modes/spec.md

## Selection Roll

A roll expression authored only where the ROLL is the **Chooser**, and validated as a rolled amount is: it must roll, and it must be able to total more than 0.
Each alternative awarded takes one Selection Roll.
Without repeats an alternative drawn once leaves the ladder for the rest of that award, so `up to N` stops rolling once every alternative is drawn.

Canonical mapping: `Result.selectionFormula`; `drawRolledAwards` (`src/systems/choiceGroupAward.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/design-system/spec.md

## Selection Range

The alternatives' ranges form a ladder ordered by where each range starts.
A gap is legal and never leaves a roll unanswered: a roll selects the alternative whose range starts highest at or below it, and a roll below every range selects the lowest.
A setting lives only in the cell that reads it, so ranges persist only on the alternatives of a rolled group; the editor keeps them while the GM switches to the player and drops them on save.

Canonical mapping: `Result.alternatives[].selectionRange`; `selectionLadder` and `selectFromLadder` (`src/systems/choiceGroupAward.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-entity-editors/spec.md

## Pending Award Choice

A choice group whose chooser is the player that has been awarded but awaits settlement, persisted in `pendingAwardChoices`.
The player must pick one or more alternatives according to the **Award Strategy** to settle the choice exactly once.
An unsettled choice blocks later stage execution with the `awardChoicePending` blocker.

A gathering run holds its pending choices at its top level, the run standing as the one record crafting's steps would be, and the history limit never evicts a run that owes one.

Canonical mapping: `CraftingRunStepState.pendingAwardChoices`, `GatheringRun.pendingAwardChoices`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Claimable

An alternative in a pending award choice that can be awarded at settle time.
Claimability is determined at settle time: an alternative is claimable if its component or source item exists, its world credit writer would accept it, or (for knowledge results) its recipe is available, observable, and not already known to the actor.

Canonical mapping: settlement-time evaluation of `CraftingRunStepState.pendingAwardChoices[].alternatives`

Spec reference: openspec/specs/data-models/spec.md

## Forfeited

A pending award choice that settles because no alternative remains claimable.
A forfeited choice persists in the step's `pendingAwardChoices` with `outcome: "forfeited"` and no selections recorded.
When a run is cleaned up while owing an unsettled choice, the choice settles forfeited instead of being deleted.

Canonical mapping: `CraftingRunStepState.pendingAwardChoices[].outcome`, `CraftingRunStepState.groupAwards`

Spec reference: openspec/specs/data-models/spec.md

## Rolled Amount

Presence of `quantityFormula` IS the mode: absent or empty leaves the amount fixed at `quantity`, which stays the AUTHORED amount, is never omitted from disk, and is what a cleared formula returns to.
The RESOLVED amount is a different value from the authored one and only it may be zero — an **empty award**, which creates no item, is still stated on a craft's chat card with the roll that produced nothing, and writes no award receipt, because there was no Item write to acknowledge.
Validation is rollability and never parsability: `Roll.validate` passes expressions that cannot evaluate, so the floor is a maximised evaluation of the formula AS AUTHORED, applied by the authoring surface and by the gathering data boundary alike.
A craft is also refused before anything is consumed when a non-progressive result's formula cannot total finitely against the crafting character's roll data, maximised and minimised (`validateCraft`, `src/systems/rolledAmountResolver.js`).
A progressive system skips that check, because its award drops every formula.
A non-progressive salvage is refused the same way before anything is consumed, and saving an enabled salvage with a non-rollable formula is refused (`validateSalvage`, `assertSalvageAmounts`); a progressive salvage skips both.
A gathering d100 drop row's amount is an award and follows the same model: `quantityFormula` beside its `quantity`, the same floor, one roll when the award is planned, and a start refused before anything is spent when the character's roll data cannot total it.
A requirement amount is always fixed, and a progressive or salvage-progressive award strips the formula and awards 1.

Canonical mapping: `Result.quantityFormula`, `Result.quantity`, `quantityFormulaErrors` (`src/models/Result.js`); `resolveRolledAmount` (`src/systems/rolledAmountResolver.js`); `maximisedTotal` (`src/utils/rollFormulaRollability.js`); drop rows: `authoredQuantityFormula`, `dropFormulaErrors` (`src/utils/dropRowAmount.js`), `gatheringAmountRefusals` (`src/systems/gatheringAmountRefusal.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/design-system/spec.md

## Contention Component

Groups in different components cannot alter each other's available quantities, so each component is resolved on its own and a component of one group that does not carry the block is answered by that group's FIRST choice without entering the search at all.
It is an implementation freedom and never an outcome change: the selection MUST stay byte-identical to the unscoped search wherever that already succeeded, for every observable field.
Beware the overload — "component" here is graph connectivity and NEVER the managed **Component** aggregate, which is what `component/tag group` means inside the same docblock; always write the phrase in full.

Canonical mapping: module-private `contentionComponents`, `resolveContentionComponent` and `unionFind` (`src/models/ingredientAssignment.js`)

Spec reference: openspec/specs/recipes-and-steps/spec.md

## Ingredient Assignment Cost (`searchStats`)

The distinction it exists to draw is between bounding NODES and bounding WORK: the 200,000-node safeguard bounds the search TREE, and before issue 1083 every node copied and restored the whole shared no-double-count ledger, so per-node cost was proportional to held inventory and a bound stated in nodes said nothing about elapsed time — which is what made "adversarial fixtures stay within the safety cap" an unfalsifiable claim.
The canonical rule is therefore that per-node cost MUST NOT grow with held-stack count, and that any index derived to achieve it is per resolve pass and NEVER retained across calls (nothing mints a revision token when an actor's items change, so a retained index would describe stacks a craft had already consumed).
`nodes` is the tree-size term ONLY and MAY be `0` — the observable form of "an ordinary direct-component recipe does not search".
The per-node term is measured by deterministic operation counts (ledger operations, matcher invocations, essence probes) in tests rather than published here, and a wall clock — being the product of both terms — is recorded and never asserted.

Canonical mapping: `INGREDIENT_SEARCH_NODE_CAP`, `undoLedger` (`src/models/ingredientLedger.js`); `createIngredientSolver`, `buildPassIndexDefault` and module-private `searchAssignment` (`src/models/ingredientAssignment.js`); `tests/ingredient-set-solver-cost.test.js`

Spec reference: openspec/specs/recipes-and-steps/spec.md

## Slot

A slot IS an `IngredientGroup` — the same record, named for how the player meets it — so "slot" and "ingredient group" are never two different things.
A slot is **fixed** when its group authors exactly one option, a **choice** when it authors more than one, and an **essence** slot when the option resolved for it is an essence alternative.
Slot state is `met` / `partial` / `short`, and the rail keeps at most one slot's chooser open at a time.
An unchosen choice slot is `partial`, a to-do rather than an error, and its tile is drawn open with an empty ring; a chosen choice that falls short is `short`; a partly delivered essence is `partial` and paints the slot tile's own partial face, on the warning ground rather than the danger one, in the crafting rail and the Journal alike.
A short alternative is dimmed but still offered, and its shortfall is stated in words beside it.
A choice group of two or more component, currency or All-of options draws instead as a **Choose one band** of option frames, one tile per part, and is never unchosen; a group with a tag or essence option keeps its slot.
A band part reads **used above** when the stock spare after the claims of the requirements above it falls short of its need.
A candidate is **claimed elsewhere** when it is held in full but the stock the stage's other fundable requirements claim leaves its **spare** (held less claimed) below the need; it is the only reason a candidate is disabled, apart from a pending selection command.
The shared requirement chooser draws every slot as a slot tile, and the crafting rail is its adopter.

Canonical mapping: `IngredientGroup`, `requirementSlots.js`, `RequirementChooser.svelte`, `SlotTile.svelte`, `SlotRow.svelte`, `RequirementRail.svelte`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Tier Stepping

**Two named tiers:** the **rolled tier** is what tier matching produced after any forced reroute, and is what step CONDITIONS read; the **final tier** is what remains after stepping, and is what routes to a result group, what the recipe minimum-success-tier gate judges, what breakage conditions read, and whose `success`/`breakTools` apply.
A step condition asks about the tier the dice landed on, never about the tier the step produces, so the pass is a pure function of (rolled tier, triggers, roll) and cannot iterate.
**Composition:** relative steps sum as signed integers (`Σ up.steps − Σ down.steps`); among ELIGIBLE `target` triggers the one naming the lowest-ranked tier wins (a dangling `tierId`, or one naming the opposite disposition under forcing, is discarded BEFORE the comparison rather than winning and then no-opping); the winning target sets the base index and the net offset applies from there; and an out-of-range result CLAMPS to the extremes of the array in play rather than no-opping (`stepClamped` — unrelated to `clampToNearest`, which decides whether a tier matched at all).
**Placement:** after a forced reroute and before the fixed-only recipe minimum-success-tier gate, so the gate judges the final tier; there is no forced-outcome bypass.
**Disposition-preserving:** under a forced outcome the step moves only within that disposition's ranked tier subset and clamps there, so `data.success` can never disagree with the final tier's own `success`; with no forced outcome, `success` and `breakTools` follow the final tier across the whole ranked list.
A `null` matched tier steps nothing, `target` included.
Only a REAL tier change records `data.tierStepApplied` evidence (whose `steps` is the REALIZED magnitude, the absolute index delta, with `stepClamped` carrying that the author asked for more) or renders a chat note; gathering emits the evidence but threads it to no chat surface.
A persisted `natStepping: true` converts ON READ into the equivalent `natstep-up` / `natstep-down` trigger pair (stable literal ids, `allDice == 20` / `== 1` on the first d20 group, and only while the check is not `fixed` at conversion time) with no versioned migration; the key is stripped from the output, so the conversion runs once and is idempotent.

Canonical mapping: `applyTierStepTriggers`/`rankedRoutedOutcomes` in `src/systems/checkRoll.js`; `CraftingSystemManager._normalizeTierStep`/`_convertNatSteppingToTriggers`, `normalizeTierStep`/`convertNatSteppingToTriggers` in `src/systems/normalize/craftingCheck.js`; `CheckTriggers.svelte`; `data.tierStepApplied`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Tool

A Tool has its own id, durable `roles[systemId].toolId` identity, source UUIDs, and `name`/`img`/`description` snapshots captured on registration or relinking and never auto-refreshed; `label` is an author override, `componentId` is an optional non-load-bearing link, and there is no Tool Kind.
It may retain a legacy gathering formula `requirement`, shared-prerequisite settings (`enabled`, ids, and `bonus | usability` gate mode), and a numeric check bonus.
Tool-specific breakage retains exactly one of `limitedUses`, `breakageChance`, or `diceExpression`; `checkBreakable` independently controls check-driven immunity.
`onBreak` chooses `destroy`, `flagBroken`, or `replaceWith`; `flagBroken` may carry Recipe-compatible repair Ingredient Groups, while replacement targets exactly one managed Component or direct Item UUID.
New Tool Studio replacement authoring selects a managed Component so repair routes keep first-class Component identity.
Persisted direct Item targets remain normalized and executable for backward compatibility, but the Tool Studio does not create or edit them.
Replacement is lossless: create the quantity-one replacement with the target's correct identity before deleting the original, and preserve the original on any resolution or creation failure.
**Presence vs usage/breakage matching is asymmetric:** the wide presence matcher may accept a durable role, source reference, transitive duplicate source, or snapshot-name fallback, but destructive usage/breakage selection requires the Tool's own durable role or direct UUID/compendium-source identity.
A presence-only match is spared, and the durable match wins when both exist.
Tools are referenced by id from recipe, step, ingredient-set, salvage, and gathering-task scopes.
A recipe, step, ingredient set or gathering task may also hold any-one-of `toolAlternatives` groups beside its `toolIds`, each satisfied by any one of its Tools; gathering uses only a group's members that are in the library and enabled, and refuses a task whose group has none.
Every item the gatherer holds that a task's required Tool, or any member of one of its any-one-of groups, matches is never consumed by that task's Consumed Requirements; a companion's copy may be.
**Replaces the retired Catalyst concept** (migrated by 0.6.0; gathering-scoped copies reconciled by 0.7.0; legacy component-linked Tools converted to first-class by 1.15.0).

Canonical mapping: `Tool`, `system.tools`, `CraftingSystemManager._normalizeSystem`/`upsertTool`/`addToolFromUuid`/`autoStampToolSources`, `src/systems/SourceIdentityService.js` (`autoStampToolSources`), `resolveToolForItem`/`itemIsToolByDurableIdentity`, `RecipeManager`, `src/toolBreakageRuntime.js`, `src/gatheringToolRuntime.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Tool-Breakage Authority

Under `toolSpecific`, each Tool's retained `breakage.mode` decides and check triggers never break Tools.
Under `checkDriven`, the active check's **Check Breakage** triggers decide whether all required Tools with `checkBreakable !== false` break; Tool-specific modes remain stored but are not evaluated, and retained Tool-specific usage counters do not change.
Forced check outcomes still apply under both authorities.
The governing rule is: **authority decides WHETHER; Check Breakage decides WHEN under `checkDriven`; `checkBreakable` decides participation; the Tool's `onBreak` decides WHAT happens.**
Crafting, salvage, and gathering route through the same evaluator.
**SCOPE decides where authority is authored; AUTHORITY still decides WHETHER** — issue 1358 lifts this same switch to world scope with the per-system value as an ABSENT-PRESERVING override (`system.toolBreakage.authority ?? worldToolBreakage.authority`), carrying the SAME two tokens and leaving `checkBreakable` as the per-tool control.
That is a MODIFICATION of the shipped switch and NOT a fourth breakage control.
The world half is **PERSISTED AND LIVE** as of `1.30.0` (persisted at issue 1359, made reachable at issue 1363): it lives on `fabricate.toolScope` alone, absence-preservingly, with no per-system home beside the shipped one.
It was INERT until `1.30.0`, because this switch's own normalizer substituted `toolSpecific` for anything missing or unrecognised on EVERY normalize, so `system.toolBreakage.authority ?? world` could never fall through; the flip that makes that normalizer ABSENCE-PRESERVING is what made it live, and it treats every existing stored value as AUTHORED rather than defaulted, since the corpus cannot tell the two apart.
**FOUR non-Svelte readers are routed through the resolver** — `createToolBreakageRuntime`'s evaluator, both `CraftingEngine` breakage decisions and `InventoryListingBuilder`'s exhaustion projection — because a reader that re-defaults locally re-creates the unreachability at its own call site.
**The UI readers are routed at ONE point rather than five** (issue 1374), and NOT through that seam: the manager's selected-system projection (`adminSystemInspectorProjection.js`) calls the pure resolver, with the world block handed to it explicitly by `adminStore`, and every manager surface that draws or gates on the authority reads that published value.
They were once deferred to the world tool-breakage editor, which cannot discharge the obligation — four of the five sit in `CraftingSystemManagerRoot.svelte`, a file `ui-world-scope/spec.md` `## GM World Scoped Entity Routes` requirement 7 closes to that lane, and the fifth IS the projection the other four read.
Routing at the projection is what keeps the reader count from growing with the screens, so a manager surface that re-defaults locally is a DEFECT, not a duplicate.
The projection publishes the AUTHORING SCOPE beside the resolved token as `system`/`world`/`default`, one value per branch of `resolveToolBreakageAuthority`, because a control offering "inherit" as a third choice cannot recover that from the resolved value — `checkDriven` looks identical whether the system authored it or the world did — and `ToolsBrowserView` carries it on its own `breakageSource` prop.

Canonical mapping: `CraftingSystem.toolBreakage.authority`, `Tool.checkBreakable`, `effectiveToolBreakageAuthority` (`src/systems/toolBreakageAuthority.js`), `resolveToolBreakageAuthority` (`src/systems/toolScope.js`), `evaluateCheckBreakage`/`createToolBreakageRuntime`, `CraftingEngine._applyToolBreakage`, `CraftingSystemManager._normalizeSystem`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md

## Section Inheritance

The `1.30.0` migration writes its membership records so that no resolved value moves, while a record written by add-from-catalogue or by a component import (issue 2218) inherits every section from the start — and an inheriting section really does resolve: the **Read Union** applies each inheriting section from the **World Defaults** AFTER the in-system re-spread, on the shipped field names, so the answer changes when the world default moves.
**THE COMPONENT `tags` CLAUSE BELOW IS THE EXCEPTION AND STAYS INERT**: `tags` is not a section, carries no writer in the union's inherited-section table, and the in-system record emits it unconditionally, so the additive merge is the RESOLVER's contract and the union's trailing in-system re-spread discards it.
**AND THE MUTE HALF OF THAT CLAUSE HAS NO AUTHORING SURFACE AT ALL as of issue 1371's prototype-parity rebuild**: `mutedTags` is persisted, normalized, read back and displayed, and the `setMutedTags` leg that writes it is published on the component family alone and called from nowhere in `src/` — so a mute reaches the corpus only through the `1.30.0` migration, an import or a hand edit, and a GM can see one and neither make nor clear it.
`dormant` keeps its meaning HERE, for the retained local override a re-inherited section leaves on disk, which is why the world identity copy the migration writes is called a **World Identity Snapshot** and never a dormant one.
An overriding switch over an ABSENT section is not an override and still resolves to the WORLD value, because absence is not a partial block and no field inside a stored block ever falls back; the switch is still reported AS AUTHORED rather than repaired.
Turning a switch OFF SEEDS the local block from the current world value; turning it back ON flips the switch ONLY and **RETAINS the dormant override**, which re-overriding RESTORES rather than re-seeding — nothing is lost, so the copy stays "fall back" and no confirmation is required.
An `inherit` map that OMITS a section reads as inheriting it, because that is the state a record created by "add to system" or by a component import is in.
Three fields depart from the plain pattern, each with its own named helper: the component `category` (the world value wins IF AUTHORED, otherwise the local value falls through), the component `tags` (ADDITIVE — world minus muted plus system-only, with no switch at all), and the tool `repairRequirements` (named for the shipped `Tool.repairRequirements` it seeds; a SEED copied once on add, never a live parent).
**A SYSTEM-SCOPE WRITE OF AN INHERITABLE SECTION IS AN OVERRIDE, NOT A SHADOWED WRITE** (issue 1371 r19, first stated at component `essences`): every system-scope writer flips that pair's switch to `false` BEFORE the values land, on the same flag-before-values order the editors' own inherit controls use, so what a GM stages is what that system resolves — and **A DELETE IS ONE OF THOSE WRITERS** (issue 1371 r21), which is the least obvious of them: deleting an essence from a system strips it from that system's own rows, which an inheriting pair does not resolve, so the strip changed nothing the GM had just been told it would.
The delete's flip carries an addition the other writers do not need: the row is SEEDED from what the pair RESOLVED before the flip, because an inheriting pair's own row is dormant and EMPTY for anything adopted after the migration, so flipping onto it and stripping would have answered `{}` and taken every other essence with the one deleted.
The world map is untouched, because a delete is scoped to one system — a write that landed under the switch would be masked by the world value on the next read and counted as a success by the surface that made it.
The one exemption is a save that merely RESTATES THE BASELINE ITS OWN EDITOR WAS SEEDED FROM: an editor sends the section whether or not the GM touched it, so turning that into an override would flip a switch nobody touched and overwrite the dormant local block the section falls back to.
**THE BASELINE IS THE CALLER'S TO STATE, NOT THE RULE'S TO ASSUME** (issue 1371 r20): comparing against what the system RESOLVES is sound only for an editor seeded from the read union, and a second editor seeded from the persisted row read its own untouched values as an authored override — so a caller states the map an untouched save of its own rendered rows would produce, and only a caller that states none is taken to have been seeded from the union.
Two further conditions bound the flip: it fires only where the write would in fact be SHADOWED — a pair inheriting a section the world record never authored already resolves its own row, and flipping there would opt it out of a world default it has not yet received — and a flip that lands ahead of a value write that then FAILS is rolled back TO THE RECORD'S PRE-STATE rather than to the switch's old value, because the flip is a durable replicated write made first and leaving it standing would opt those pairs out of every later world edit while the GM is told the write failed.
Restoring the value alone does not compensate: moving a switch OFF SEEDS a local block from the world map, and moving it back ON leaves that block dormant on disk, where it silently becomes the GM's next genuine override — so the rollback clears a block its own flip seeded, and a compensation that reads as closed while leaving a residue is worse than none.
A pair whose flag write is refused loses its ESSENCE axis alone, not the rest of the edit.
**The component `essences` section (issue 1371 r18-store, maintainer ruling M31; `1.32.0`) is a PLAIN-pattern section** — a map `essenceId -> quantity` over the world essence catalogue, `{}` an authored "none", a non-object absence — and the SECOND section authored at component scope: the world entry and the catalogue's bulk `Essence values` group write it, the rules editor's inherit choice switches it, and its migration marks each existing record inheriting only where the system's own map equals the elected world map, so nothing resolves differently on the day it lands.

Canonical mapping: `setSectionInheritance` / `isSectionInherited` (`src/systems/scopedDefinitions.js`); `resolveComponentCategory` / `resolveComponentTags`; `seedToolRepairRequirements`

Spec reference: openspec/specs/data-models/spec.md

## Tool Check Bonus

A failed `usability` prerequisite gate makes the Tool absent; a failed `bonus` gate preserves presence but suppresses its bonus.
Crafting and salvage add every distinct enabled eligible Tool's finite non-zero contribution once; gathering never applies numeric Tool bonuses.
A versioned Journal crafting check applies them too, collected once from the stage's validated Tools when the issuing GM prepares the check and retained in the prepared descriptor.
Recipe data stores Tool references only and owns no bonus policy.

Canonical mapping: `Tool.prerequisites`, `Tool.bonus`, `evaluateToolCheckContribution`, `CraftingEngine._prepareToolCheckBonuses`, `planModifierPlacement`, `appendToolBonusTerms`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Check Breakage (`checkBreakage`)

Each `UnifiedTrigger` is `{ id, condition, outcome, tierStep, breakTools }` and carries THREE effects, not two: a matched trigger whose `breakTools === true` breaks **all** required tools for the attempt (v1 never targets a single named tool), its `outcome` forces a disposition (see **Forced Outcome**), and its `tierStep` moves a routed check's outcome tier (see **Tier Stepping**).
Triggers are ORed.
`condition` is one of: `rollTotal` (raw roll total `data.total`, with `==/!=/<=/>=/</>` operator + `value`); `progressiveValue` (the awarding `value`, meaningful only on progressive checks — absent → never matches; **distinct** from `rollTotal` because a forced outcome can overwrite `value` while `data.total` keeps the raw roll); `outcomeTier` (resolved tier/outcome in `tierIds[]`/`outcomeKeys[]`, routed checks only); and `diceGroup` (`groupId` = index into the evaluated `roll.dice` term order, an aggregate `total`/`anyDie`/`allDice`/`lowestDie`/`highestDie` over active-only raw faces, plus operator + value; **plain-die eligible only** — modified pools are not).
Gathering triggers add `margin` (the DC margin, see [Check Margin](#check-margin)) and `appliedModifier` (see [Check Modifier](#check-modifier)), each with an operator + a finite `value` that may be negative; crafting and salvage drop both.
Each gathering slot keeps only the kinds its roll can answer: Simple keeps `diceGroup`, `rollTotal`, `margin` and `appliedModifier`; Routed keeps those and `outcomeTier`; Progressive keeps `diceGroup`, `rollTotal`, `progressiveValue` and `appliedModifier`.
A condition on an absent fact never matches, whatever its operator.
A gathering trigger may also carry world effects, the **Gathering Trigger Effects**: `stamina` (`{ mode: 'refundAll' }`, or `{ mode: 'change', amount }` with a non-zero whole amount, positive spending more) and `depletesNode: true`, each stored only when set; crafting and salvage keep neither.
The stored `change` is cost-signed, the opposite of the `refund` amount and of the `staminaAdjusted` hook's pool-signed change, so a label for it reads "spends N more" or "returns N", never a bare "change".
A trigger with an effect and neither `outcome` nor `breakTools` breaks no tool; only an entry with no effect keeps the old break-only reading.
`firedTriggerEffects` evaluates each trigger once on the final check result and sums what fired, and the terminal settlement turns the sum into one signed stamina write and at most one node unit; the effects never reach the check result, the run or a player.
The `breakTools` effect is authored and applied **only under `checkDriven`** authority (`showBreakTools={checkDriven}`); under `toolSpecific` a check never breaks tools, though forced outcomes still apply.
The shared evaluator additionally reads a routed tier's `data.breakTools` as an implicit always-on trigger (the only remaining legacy bridge), and force-breaks only for engine-evaluated checks (`engineEvaluated !== true` is skipped, preserving the macro/built-in guard).
Legacy per-die `DiceCrit` rows migrate ON READ into triggers (`diceGroup`+`total`+`==`; `success`→`outcome`; carried `breakTools`; ineligible non-plain-die crits dropped).
**Distinct from the per-realm gathering `toolBreakagePolicy`** (`failureOnBreak | successDespiteBreak`), which governs what a _broken_ tool does to the gather outcome, not when tools break.

Canonical mapping: `check.checkBreakage`, `resolveForcedOutcome`/`rolledDiceGroups` in `src/systems/checkRoll.js`, `evaluateCheckBreakage`/`evaluateCheckBreakageCondition`/`createToolBreakageRuntime` in `src/toolBreakageRuntime.js`, `CraftingSystemManager._normalizeUnifiedTriggers`/`_convertDiceCritsToTriggers`/`_normalizeUnifiedTrigger`/`_normalizeTierStep`/`_convertNatSteppingToTriggers`, `normalizeUnifiedTriggers`/`convertDiceCritsToTriggers`/`normalizeUnifiedTrigger`/`normalizeTierStep`/`convertNatSteppingToTriggers` in `src/systems/normalize/craftingCheck.js`, `normalizeGatheringTrigger`/`normalizeTriggerStamina` in `src/systems/normalize/gatheringTriggers.js`, `firedTriggerEffects`/`terminalTriggerEffects` in `src/systems/gatheringTriggerEffects.js`, `planTerminalSettlement`/`refundReceipt` in `src/systems/gatheringFailureSettlement.js`, `CheckTriggers.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md

## Preset Polarity

`presetPolarity(evaluation)` answers `'low'` when `evaluation.direction === 'under'`, else `'high'`: which end of a die the **Add a common trigger** row's two presets treat as best.
The `high`-id preset always fires on the best face and `low` on the worst, so under a roll-under evaluation `high` names the LOWEST face on the die and `low` the highest, while a roll-over evaluation keeps the familiar natural-20/natural-1 pairing.
`presetFace(presetId, sides, evaluation)` resolves the actual face number from the polarity, and `EFFECT_COPY` then names what the fired preset does per check `kind`: force success/failure on a simple check, step a routed tier up/down, or award all/nothing on a progressive check.
A count check's own direction qualifies which face of its pool's die is best the same way, but never reverses the net-successes ranking a trigger's `Net successes` condition reads.
A preset produces an ordinary trigger, with no marker field surviving it, so the polarity affects only which face a NEWLY authored preset names, never a trigger already on the check.

Canonical mapping: `presetPolarity`/`presetFace`/`EFFECT_COPY` in `src/ui/svelte/apps/manager/checks/checkTriggerPresets.js`; consumed by `CheckTriggers.svelte`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Provider (vocabulary boundary)

The 1.6.0 provider enum was `ingredientSet` | `check` — the legacy `macroOutcome` and `rollTableOutcome` providers (and the `rollTableUuid` field) were **removed** and persisted recipes migrated onto `check`; issue 554 then retired the per-recipe result-selection provider entirely (alchemy — the last provider-routed mode — moved to the system-level `alchemy.checkMode`, and the `1.14.0` migration strips `resultSelection` from every alchemy recipe).
It is **retired** for visibility gates, gathering checks, tool requirements, character modifiers (all now **formula-only**), and stamina (now a `maxReadOnly` boolean).
The old **currency** discriminator `requirements.currency.provider` (`system` | `macro`) is **legacy**: it was replaced by the **Currency Spend Strategy** model (three peer top-level strategies `spendStrategy` ∈ { `actorProperty`, `actorInventory`, `macro` } + a `providerId` for the `actorInventory` strategy), where "provider" now means a _preconfigured inventory provider_ (a coin-adapter bundle), not a check/spend discriminator.
The legacy `provider`/`systemAdapter`/single-macro-UUID fields are read-compatible on normalization but never re-emitted.
Documentation must not reintroduce a `dnd5e`/`pf2e`/`macro` provider for the retired surfaces, nor the removed `macroOutcome`/`rollTableOutcome` result-selection providers.

Canonical mapping: `resultSelection.provider`; legacy `requirements.currency.provider` (normalized away); `GatheringGateAndCheckEvaluator` (formula-only); `GatheringRichStateService` stamina `maxReadOnly`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/data-models/spec.md

## Currency Unit

It carries `{ id, label, abbreviation, icon, actorPath, denomination?, contains[] }`.
`id` is the stable reference a salvage `currencyRequirement.unit` stores; `actorPath` locates the numeric balance under the `actorProperty` strategy; `denomination` (a pf2e coin key) locates it under the `actorInventory` strategy.
A unit with an empty `contains[]` is a **terminal base unit** (value 1 in its branch).

Canonical mapping: `CurrencyUnit`, `normalizeCurrencyUnit`/`validateCurrencyProfile` in `src/systems/currencyProfile.js`; `requirements.currency.units[]`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-system-studio/spec.md

## Denomination / Sub-unit (`contains`) breakdown

Each Currency Unit's `contains[]` lists `{ unitId, amount }` pairs naming the child denominations one unit breaks down into (e.g. one `gp` _contains_ 10 `sp`).
The graph forms a **denomination DAG** that must be acyclic and resolve every connected branch to exactly one **terminal base unit**.
A single unit's decomposition must reach each descendant by exactly one path: a sub-unit `S` is eligible for parent `P` only when `reachable(P) ∩ reachable(S) = ∅` (each set being the unit plus everything transitively reachable through `contains`), which rejects self-containment, an already-direct child, a cycle, and the descendant/diamond cases that would give `P` two conversion paths to the same node; a profile where any unit reaches a descendant via two distinct paths is a validation error (conflicting conversion paths).
A node legitimately shared by two **different** parents (`gp -> sp` and `ep -> sp`) is allowed.
The recursive resolver multiplies the ratios back to integer base values (cp=1, sp=10, ep=50, gp=100, pp=1000 on the seeded ladder) used for affordability and change-making.
`contains` is **only relevant to the `actorProperty` strategy** (which makes its own change across configured sub-units); under `actorInventory` the provider/system or the macros own coin breakdown, so the ladder is informational there.
The seeded preset is a parent-linked ladder (cp base; sp→cp; ep→sp; gp→sp; pp→gp).

Canonical mapping: `CurrencyUnit.contains[]`, `buildUnitResolver`/`buildCurrencySpendUpdates` in `src/systems/currencyProfile.js`; preset ladder in `src/config/currencyPresets.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Currency Spend Strategy

It is a world setting, not a crafting-system field, and `requirements.currency.spendStrategy` and `requirements.currency.macros` are stale names that documentation never reintroduces.
`CraftingEngine._spendCraftCurrency` drives the deduction on every craft path and `_refundCraftCurrency` drives the player-cancel refund, and component-level currency spending remains a deferred follow-up.
One of **three peer top-level strategies**: `actorProperty` — a flat numeric actor data path per unit (e.g. dnd5e `system.currency.gp`), read/spent via batched `actor.update(...)` with Fabricate-owned change-making; `actorInventory` — coins held in the actor inventory and resolved through a preconfigured **inventory provider** (filtered by `game.system.id`); or `macro` — the GM's own currency macros (the macro receives the actor and does whatever it needs).
Macro is **not inventory-specific**, so it is its own peer strategy rather than a sub-mode of `actorInventory` (the retired nested `inventoryMode` field is mapped forward on normalization and never re-emitted).
A consumer resolves a symmetric **coin spender** per strategy behind a common `{ check, spend, refund }` interface and drives the up-front affordability check, the deduction, and the player-cancel refund uniformly.
Defaults to `actorProperty`; any unknown value normalizes to it.

Canonical mapping: `CurrencyConfig.spendStrategy` (world `fabricate.currencyConfig` setting, `CurrencyConfigStore`, issue #1278); `ActorPropertyCoinSpender`/`ActorInventoryCoinSpender`/`MacroCoinSpender` in `src/systems/CoinSpenders.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Inventory Provider (currency)

A provider knows how to read and spend coins from a Foundry actor's inventory and owns its own (frozen, read-only) denomination ladder, so the engine's affordability/baseValue math tracks the system's real coin values.
The registry is pure and Foundry-free; the only registered provider is **pf2e inventory** (`Pf2eInventoryCoinAdapter`, which reads `actor.inventory.coins` and spends via `actor.inventory.removeCoins(...)`, letting pf2e make its own change and report insufficient funds).
`providerId` is stored and selectable but the runtime still resolves the adapter by `game.system.id` (one provider per system today); it becomes load-bearing only when a system gains a second provider.
Systems with no registered provider (e.g. dnd5e) show an empty-provider callout steering the GM to the **Macro strategy**, and `actorInventory` provider units are **provider-owned and read-only** in the editor.

Canonical mapping: `requirements.currency.providerId`; `getCurrencyProvidersForFoundrySystem`/`getDefaultProviderId`/`resolveProvider`/`getProviderCanonicalUnits` in `src/config/currencyProviders.js`; `Pf2eInventoryCoinAdapter` in `src/systems/Pf2eInventoryCoinAdapter.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-world-scope/spec.md

## Custom Currency Macro Strategy

Because the macro receives the actor and does whatever it needs, macro spending is **not inventory-specific** and is a peer strategy (not a sub-mode of `actorInventory`).
`MacroCoinSpender` runs `canAfford` for the affordability gate and `decrement` for the deduction; `increment` is **invoked by `MacroCoinSpender.refund`** on the player-cancel reversal — the refund flow it was always reserved for — and stays optional, so a system with no `increment` macro simply cannot refund a macro-mode cancel (the reversal reports that failure rather than aborting).
Validation requires `canAfford` and `decrement` (increment optional) and requires each unit to have a non-empty `abbreviation` (not a denomination/actorPath).
The macro strategy is GM-only config with no separate feature flag.

Canonical mapping: `CurrencyConfig.macros` (world `fabricate.currencyConfig` setting, issue #1278), `MacroCoinSpender`/`interpretMacroSpendResult` in `src/systems/CoinSpenders.js`; drag-drop zones in `SystemEditView.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-world-scope/spec.md

## Currency Macro Contract

Fabricate runs it through `MacroExecutor.run` (not `Macro#execute`), passing a context `{ actor, cost: [{ abbreviation, amount }], units: [{ id, abbreviation, label }], requirement, recipe, craftingSystem, caller }` (`cost` keys the requirement by the unit's abbreviation so a macro matches coins by the same abbreviation the GM configured).
A return of `true`, or an object with a truthy `success` or `canAfford`, passes; `false`/`null`/a thrown error (or a falsy `success`/`canAfford`) fails, surfacing the macro's `message` to the player. **"A thrown error propagates loudly" was documented here and is FALSE against shipped code** (found false on inspection, issue #1289): `MacroCoinSpender._runMacroKey` **catches** every thrown error and, before this change, returned the exact same `{ valid: false, message }` shape a genuine shortfall returns — nothing downstream could tell "this macro is broken" from "this actor is poor".
The craft path tolerates that collapse, because either answer correctly refuses the craft either way, but the companion contract's `game.fabricate.checkAffordability({ actorId, unitId, amount })` (issue 1289), the world-scoped affordability answer this member enables, REPORTS its result to a companion and a GM, and reporting a well-funded actor as unable to pay because a craft-shaped macro dereferenced a null `recipe` is a lie.
Two fields close that gap, both additive and both read only by the new affordability path (every existing craft caller reads only `valid`/`message` and is unaffected): **`caller`** (`'craft' | 'award'`, on both `ctx` and the macro's own `context` — REQUIRED and NEVER DEFAULTED, because defaulting it to `'craft'` would make a forgotten award call site indistinguishable from a craft, the exact confusion the field exists to remove) and **`thrown: true`**, stamped on `_runMacroKey`'s catch branch only, so a caller can discriminate a broken macro from a genuine refusal.
On an `'award'` call, `recipe` and `craftingSystem` arrive `null` (the question belongs to no recipe and no crafting system), which is why a macro written for crafts that dereferences `context.recipe.name` used to throw silently on that path; a macro can now test `caller` before touching anything craft-shaped instead of inferring the call kind from a `null` it might not check.
(`currencyAffordance.buildSpendContext` builds this context on every check, spend and refund today; component-level currency spending remains a deferred follow-up.)
**A FOURTH macro key, `balance`, ships with issue 1342, and it is the only one that ASKS rather than acts.**
It reports how much one actor holds and is what lets a `macro` world answer a **Pooled Holdings** read at all — without it Fabricate can spend a macro world's coins but cannot see them, so every pooled currency reading answers "cannot see".
Its return is interpreted by its OWN interpreter (`interpretMacroBalanceResult`) and NEVER by `interpretMacroSpendResult`, because a bare number is an ANSWER here where the spend interpretation reads `250` as a refusal: a returned NUMBER is the balance — `0` meaning provably none — and anything else (including `true`) means UNKNOWN, i.e. `null`.
The number is denominated in the ladder's TERMINAL BASE UNIT (the coin whose own `baseValue` is `1`), which is the same denomination the other two spenders' `readCoins` answer in, so N actors' answers sum without any conversion.
It is OPTIONAL on the `increment` precedent, and needs NO migration: `CURRENCY_MACRO_KEYS` is iterated by the normalizer and by `MacroCoinSpender`'s constructor, and normalization runs on every read, so `macros.balance: ""` backfills in every existing world for free.
The `caller` discriminator gains a third token with it — `consume`, covering BOTH halves of the pooled pair (the read runs `balance`, the debit runs `decrement`), named for the ACT as `craft` and `award` are and not for the thing being paid.
`increment` under the caller `award` may run once more, only after it threw; an answer that is not a clean success goes to GM review and is not run again (see Companion Operation Record).
One `(macro key, caller)` cell is NOT unique and that is declared rather than discovered: a pooled consume unwinding a currency cost it already settled routes through the published **Currency Credit**, so `increment` + `award` names the credit AND that unwind, while `increment` + `consume` names the currency leg's own intra-call restore.

Canonical mapping: `interpretMacroSpendResult`/`MacroCoinSpender._runMacroKey` in `src/systems/CoinSpenders.js`; `MacroExecutor.run` in `src/utils/MacroExecutor.js`; `interpretMacroBalanceResult`/`MacroCoinSpender.readCoins` in `src/systems/CoinSpenders.js`; `CURRENCY_MACRO_KEYS` in `src/systems/currencyProfile.js`; `CURRENCY_SPEND_CALLERS`/`buildSpendContext`/`checkWorldCurrencyAffordability` in `src/systems/currencyAffordance.js`; `Fabricate.checkAffordability` (`src/bootstrap/companionFacade.js`)

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md

## Canvas Interactable

A GM drags an entry from the GM-only scene-control browser (or a tool-linked Item) to spawn a Region + behaviour + linked Tile, or a **region-only** interactable with no visible marker.
**Activation is token presence**: a controlled token entering the region offers the controlling player a non-blocking interact prompt.
**No synthetic actor or proxy token is ever created.**
A **Tool** interactable opens the **Crafting** tab with a session-scoped `activeCanvasTool` (virtual-present).
A **Gathering-Task** interactable opens the gathering UI scoped to that environment + task (auto-selecting both); it is either **linked** to the gathering task or **unlinked** (independent), gated by `taskNodeLink` — by default (`linked`) it reads/decrements the **environment's `nodeRuntime[taskId]`** as the single source of truth (depletion/respawn follow the task; `node` null), and when `taskNodeLink === 'unlinked'` (issue 302) it owns its OWN independent pool in `behavior.system.node` with an independent lifecycle (capacity/current/depletion/respawn).
The behaviour carries source identity, a resolved `environmentId`, `taskNodeLink`/`node`, presentation, linked-visual config, and `state{enabled,consumed,locked,uses,cooldown}`.

Canonical mapping: `src/canvas/*` (`InteractableManager`, `interactableSpawner` (drop-to-spawn transaction), `regionEnterPrompt` (enter/exit prompt), `interactableGrant` (activation request/validate/grant), `interactablePredicates` (geometry + containment predicates), `interactableResolution`, `environmentResolution`, `interactableSocket`); `src/canvas/regions/*` (`FabricateInteractableRegionBehavior`, `interactableRegionFlags`, `interactableRegionActivation`, `interactableRegionNodeAdapter` (pure ref resolver; link selected by `GatheringRichStateService._resolveNodeSource`), `interactableConfigSheet`); `src/canvas/linkedVisuals/linkedInteractableVisual.js`; `behavior.system`; module manifest `documentTypes.RegionBehavior.interactable` + `"socket": true` + `CONFIG.RegionBehavior.dataModels`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Extension Interactable

It is stored on the same `fabricate.interactable` behaviour as a Tool or Gathering-Task interactable, so it stays a valid document when its companion is off.
Its `sourceUuid` and `systemId` hold the fixed sentinels `Fabricate.extension` and `extension`, which carry no id.
It holds no `toolId`, `taskId`, `environmentId` or node pool, and a row with any of its three ids blank is unconfigured.
It is never treated as a Tool or a Task: it prompts only through its kind, is never granted by the active GM, and is never re-sourced.
The behaviour sheet hides its identity fields, and an update guard keeps a row from becoming, or ceasing to be, an Extension Interactable.

Canonical mapping: `src/canvas/regions/extensionInteractableIdentity.js`, `buildExtensionBehaviorSystem`/`readInteractableBehaviorSystem`/`isUnconfiguredInteractable` in `interactableRegionFlags.js`, `mayApplyInteractableBehaviorUpdate` in `interactableCreationGuard.js`, `filterInteractableSheetFields` in `interactableConfigSheet.js`

Spec reference: openspec/specs/data-models/spec.md

## Interactable Kind

A kind names its `label` and lists entries, each with a name, a group, a picture, the made region's name, a marker texture and whether the marker is GM-only.
Place interactables draws one section per kind, and a placed entry is stored as an Extension Interactable with the kind's three ids.
It has nothing to do with Tools, which have no kind of their own (see Tool).
A kind whose entries cannot be read lists nothing, and an entry no longer listed cannot be placed.
It also names a placed entry's prompt (`describePrompt`) and opens the entry when a player presses it (`onInteract`).

Canonical mapping: `src/canvas/interactableExtensions.js` (`registerInteractableKind`, `normalizeKindEntry`, `groupKindEntries`), `src/ui/svelte/apps/interactables/InteractableKindSections.svelte`

Spec reference: openspec/specs/data-models/spec.md

## Interactable Kind Registry

It is built on the shared `createExtensionRegistry`, keyed `providerId:kind`, emits no hooks, and refuses a duplicate key.
A provider that throws is logged once per page session for each callback that failed, and read as no answer.
It also lists a kind's placed rows for a GM (`listInteractables`), each with what Fabricate's delete would remove (`planExtensionRemoval`), and removes one row through that delete (`removeInteractable`).
It is published to companions as `game.fabricate.api.interactableExtensions`, holding only `registerInteractableKind`, `refreshInteractables`, `listInteractables` and `removeInteractable`.

Canonical mapping: `createInteractableExtensions` and the `interactableExtensions` singleton in `src/canvas/interactableExtensions.js`, the `hookPayload` option of `src/ui/extensionRegistry.js`

Spec reference: openspec/specs/data-models/spec.md

## Linked Visual

It carries only reverse flags (`isInteractableVisual`, `linkedRegionUuid`, `linkedBehaviorId`) — it **never OWNS interactable state**.
**Deleting the visual does NOT destroy the interactable** (recovery governed by `linkedVisual.missingPolicy`: `ignore`/`warn`/`recreate`); a missing visual is a clean no-op.
The marker is presentation-only in the sense that it holds no node pool/state of its own, but it now **reflects two GM-controlled facts** about its owning behaviour: (1) **node depletion** — when the active node is depleted (`current <= 0`) and the task/node configures `depletedBehavior.swapImage`, the linked **Tile** marker swaps its texture to that image and flips back on recharge (SHIPPED — `interactableMarkerDepletion.js`, active-GM sync; the available image is stashed at `flags.fabricate.markerAvailableImg` and restored).
The depleted state is read from the shared `environment.nodeRuntime[taskId]` for a task-linked interactable, or from the behaviour's OWN `system.node.current` for an unlinked one (issue 302); and (2) **concealment** — when the interactable is DISABLED (`state.enabled === false`) or explicitly HIDDEN (`presentation.hidden === true`), the linked Tile or Drawing marker is hidden from players (`hidden = true`, GM-only).
A LOCKED interactable's marker stays visible.
The reflection is driven by the active node + concealment state.

Canonical mapping: `behavior.system.linkedVisual`, `src/canvas/linkedVisuals/linkedInteractableVisual.js`, `buildLinkedVisualFlags`/`readLinkedVisualRef`, `src/canvas/regions/interactableMarkerDepletion.js` (`resolveMarkerImage`/`syncInteractableMarkers`), `resolveMarkerHidden` in `interactableRegionActivation.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Made Marker

Placement, promotion, recreate and the region-only upgrades each create one, with `hidden` already matching the interactable.
Fabricate's own delete reads it first, deletes the region or behaviour, and removes the marker only when that succeeded and its link round-trips.
A Token, a marker the GM relinked (`madeMarker: null`) and one made before the stamp are never removed.
A Region deleted through Foundry's own controls leaves its marker on the scene.

Canonical mapping: `buildMadeMarkerFlags` in `linkedInteractableVisual.js`, `findMadeMarker`/`isRemovableMadeMarker`/`executeInteractableRemoval` in `interactableDeletion.js`

Spec reference: openspec/specs/data-models/spec.md

## Gathering-Task Interactable Shortcut

It is either **linked** to the gathering task or **unlinked** (independent), gated by `behavior.system.taskNodeLink` — much like an FVTT token↔actor link: by default (`linked`) node counts, depletion, and respawn follow the task, owned by the **environment's `nodeRuntime[taskId]`** (the single source of truth read/decremented by a normal gathering attempt; `node` null); when `taskNodeLink === 'unlinked'` (issue 302) the behaviour owns its OWN independent pool in `behavior.system.node` with an **independent lifecycle** (capacity, current, depletion timing, respawn policy incl. non-regenerating) — depleting it never touches the env node and vice-versa, and a dedicated primary-GM world-time pass respawns independent pools (sibling of `respawnNodes`).
The link is resolved by `GatheringRichStateService._resolveNodeSource`, which falls back to the environment branch whenever there is no ref / the behaviour is task-linked / the behaviour is gone; it is switchable post-placement and non-destructive (re-linking clears `node`, re-seeding reuses a node still carried on the behaviour).
A timed run persists its `interactableRef` so maturity decrements the SAME independent pool.
**SHIPPED — node-driven marker swap:** when the active node depletes (`current <= 0`) and `depletedBehavior.swapImage` is configured, the linked Tile marker swaps its texture (and flips back on recharge), via an idempotent active-GM sync.

Canonical mapping: `behavior.system.{environmentId,taskId,taskNodeLink,node}`, `environment.nodeRuntime[taskId]`, `GatheringRichStateService._resolveNodeSource`/`respawnInteractableNode`, `GatheringEngine._processInteractableNodeRespawn`, `InteractableManager.openGrant`, `src/canvas/regions/interactableMarkerDepletion.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Depleted Behavior (task/node config; node-driven marker swap)

The depleted state is read from the shared `environment.nodeRuntime[taskId]` (linked) or the behaviour's `system.node.current` (unlinked, issue 302).
A **refill** rule (`gainMode: 'refill'`) fills a resource-node pool once one interval has elapsed and still moves its accrual anchor by every elapsed interval; a **restock** is the GM's own action and never happens by time.

Canonical mapping: `depletedBehavior`, `src/systems/gatheringNodeConfig.js`, `src/ui/svelte/stores/adminStore.js`, `src/ui/svelte/apps/manager/gathering-task/GatheringTaskNodesCard.svelte`, `src/ui/svelte/apps/InteractableConfigRoot.svelte`, `src/canvas/regions/interactableMarkerDepletion.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Active Canvas Tool

Activating a Tool interactable opens the **Crafting** tab (`describeGrant` returns `{ tab: 'crafting' }`; the Crafting tab is a shipped player surface — recipe browse/detail/shopping list/craft/run summary — and the injected tool feeds tool-availability checks, with the active-tool chip in the header as the visible marker).
The payload is **system-scoped** (`presentTools = { systemId, componentIds, toolIds }`, keyed by the station's library `toolId` and any linked `componentId`) so a system-A station tool cannot satisfy a system-B prerequisite sharing a `componentId` or `toolId`.
Set on the `SvelteFabricateApp` instance by `show('crafting', { activeCanvasTool })`, replaced on every show, and cleared by a plain `show(tab)` and by close.
It is carried per call — to recipe detail, selected-set evaluation, craft submission, the step advance, the Journal listing, the shopping list and alchemy submission — and per Journal run command as that crafting or gathering command's own `payload.presentTools`, which the active GM applies to that command alone (a per-command presence view for crafting, the execute's own Tool consult for gathering).
It is never persisted to a run record, a stage's `selectionPlan` or the run authority's ledger.
It does not reach salvage or companion pooled holdings.
The chip names the Tool by the Tool display-name precedence (Display label, then name snapshot, then linked component name), falling back to the generic localized label.
**UI placement:** the active station tool is surfaced as an accent-pill status chip in the tab header bar's right-side context cluster (alongside gathering's weather/time/realm), implemented in `ActorSelectTopBar` (`.actor-bar-tool-chip`); the chip appears on whatever tab is active (gathering next to the conditions; crafting/alchemy in the otherwise-empty right).
When the Crafting and (conditional, feature-gated) Alchemy tabs gain their own header/context bars, the chip should move into that bar's right side next to the tab's own context info.

Canonical mapping: `activeCanvasTool`, `presentTools`, `SvelteFabricateApp.svelte.js`, `src/systems/stationPresence.js` (`withStationPresence`/`engineWithStationPresence`), `gatheringToolRuntime.resolvePresentComponentIds`, `ActorSelectTopBar.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Interactable Activation Pipeline

**Visibility is split from eligibility.**
_Concealment_ (pure rule `shouldPromptOnEnter` / `resolveMarkerHidden`): when the interactable is DISABLED (`state.enabled === false`) OR explicitly HIDDEN (`presentation.hidden === true`) it is **concealed from players** — the on-enter prompt does NOT fire and the linked Tile marker is hidden from players (`tile.hidden = true`, GM-only).
A **LOCKED** interactable is the opposite: it stays **visible** (marker shown, prompt fires) but pressing Interact is **denied** with `FABRICATE.Canvas.Interactable.Denied.Locked` ("This is locked.").
A region `tokenEnter` (behaviour event handlers run on EVERY client) that passes the concealment check raises a non-blocking prompt on the **mover's** client AND on the **owning non-GM player's** client (a GM moving a player's token prompts both; the GM is not spammed for players' autonomous moves).
On Interact an activation request routes to the **active GM**, which re-validates (behaviour/region exist; user controls the actor; token inside; source + environment valid; eligibility) and emits a grant; `evaluateActivationEligibility` still gates the actual activation (precedence DISABLED → LOCKED → CONSUMED → USES_EXHAUSTED → COOLDOWN — there is **no NODE_DEPLETED gate** in activation eligibility; node depletion is checked by the gathering engine when the session opens, against whichever node the interactable uses — the environment's `nodeRuntime[taskId]` (default, linked) or the behaviour's own independent `system.node` when `taskNodeLink === 'unlinked'`) and a **denied** activation sends the specific localized reason (`FABRICATE.Canvas.Interactable.Denied.*`) back to the requesting player.
A `controlToken` hook + keybinding re-raise the prompt for a token already inside on scene load.
No active GM ⇒ fails cleanly.

Canonical mapping: `behavior.system.state`/`activation`, `src/canvas/regions/interactableRegionActivation.js` (`evaluateActivationEligibility`/`buildActivationRequest`/`validateActivationRequest`/`describeGrant`/`activationDenialMessageKey`), `src/canvas/interactableSocket.js`, `InteractableManager`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Drop-Time Environment Resolution

Holding **Alt** forces the dialog.
This drop-time placement use of an environment id is distinct from `environment.sceneUuid`, the runtime gathering gate.

Canonical mapping: `task.defaultEnvironmentId`, Scene Region `flags.fabricate.environmentId`, `src/canvas/environmentResolution.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Result

Canonical mapping: `Result`

Spec reference: openspec/specs/data-models/spec.md

## Result Group

In routed and alchemy flows, it is the routing target.
The interface names it a **result set** throughout `lang/en.json`; engine-authored validation messages and the persisted default name `Result Group N` still say result group.

Canonical mapping: Plain object `{ id, name, results[] }`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Essence

Essence is a **first-class ingredient match option** (`match.type === "essence"`, `{ essenceId, amount }`): an `IngredientGroup` option that expands to every component carrying the essence, so "component OR essence" is authorable.
It is NOT satisfied by drawing essence-carrying items down per group: every essence option in an ingredient set resolves inside that set's single **Essence Block**, sharing one pool of consumed units, and each requirement reports what the block **delivers** to it rather than what the actor holds.
An `EssenceDefinition` may carry an optional GM-authored `colorToken` from the `--fab-tag-*` palette; unset renders in the theme accent, and the colour is drawn WHEREVER the essence is drawn as a chip or a tile, at world scope and system scope alike, through one shared essence chip (issue 1371, maintainer ruling M29) — the world entity's colour wins where one is authored, because the GM sets it once in the world Essence Catalogue and expects to see it everywhere.
**THAT PRECEDENCE IS A READ OVERLAY AND IS NEVER WRITTEN BACK**: it is computed in the GM manager's own refresh over a projection several editors seed from, so an editor sends `colorToken` only where the GM touched it and the bulk colour axis is withheld where the world owns the essence — an overlaid value an editor persists is a second authority over one field wearing the first one's clothes.
Its reach is the manager's alone; the recipe editor and the player surfaces still answer the read union's in-system colour.
**AND WITHHOLDING A CONTROL IS NOT WITHHOLDING A WRITE**: a staged bulk instruction outlives the selection that made it, so the condition that withdraws the colour axis DISARMS the staged colour rather than only hiding the control.
**HOW MUCH OF AN ESSENCE A COMPONENT CARRIES IS A WORLD FACT BY DEFAULT** as of `1.32.0` (issue 1371, maintainer ruling M31): the quantity map is a **World Defaults** section on the world component record, inherited by every system that has rules for that component until one overrides it, so a GM authors a component's essence contribution once rather than per system — see **Section Inheritance** and the **Component** row.
The per-set `IngredientSet.essences` map is now a **legacy read-only** field superseded by essence options — the `1.17.0` migration folds each positive entry into a single-option essence group; constructors keep reading the map for one release and nothing new writes it, and because it is threshold-only and never consumed it never enters an **Essence Allocation**.

Canonical mapping: `essenceDefinitions` (incl.
`colorToken`), `match.type === "essence"` ingredient options, legacy read-only `IngredientSet.essences`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-system-studio/spec.md

## Essence Block

It is placed last — after every component/tag group has claimed from the set's shared `remaining` ledger — and within it a consumed unit credits every essence it carries to every essence requirement in the block, so one dual-essence carrier can fund two requirements at once.
Its scope is exactly one ingredient set: it never spans sets or steps and never reaches across the component/tag boundary, because an occurrence-based requirement (component/tag) claims a unit exclusively while amount-based essence requirements share the units claimed for the block.
Joint resolution is a strict relaxation of the former per-group draw-down, so no authored recipe becomes uncraftable, and being a backtrackable node (not a post-pass) is what lets a block that cannot fund force an earlier group to re-branch.

Canonical mapping: `resolveEssenceBlock` (`src/models/ingredientEssenceBlock.js`), `src/utils/essenceAllocation.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Essence Carrier

A carrier is identified by its ledger `itemKey` (an index into the already-resolved ledger, never a uuid the model resolves) and reports `perUnit` (the essence map one unit contributes), `ownedUnits` (units still available AFTER the set's non-essence plan has claimed, never the raw stack count at the configured stack-quantity path) and `allocatedUnits` (units the current **Essence Allocation** draws from it).

Canonical mapping: `craftability.essencePool.carriers[]`, `EssencePoolPanel.svelte`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Essence Allocation

It is the player's control over essence requirements: `optionOverrides` answers "which option does this group use", while an allocation answers "which held items pay for the block".
It is clamped against the ledger, honoured whether or not it satisfies the block, NEVER topped up from unallocated carriers when short, and returned on `selection.essenceAllocation` — which is what makes the displayed tiles equal to what the craft consumes.
It is scoped to one ingredient set on one step; only the active step's allocation is interactive, and the engine drops an allocation whose step does not match the step it resolved.

Canonical mapping: `resolveIngredientSelection({ essenceAllocation })`, `selection.essenceAllocation`, `craftRecipe({ ingredientEssenceAllocation })`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md

## Consumption Plan

The **Essence Block** contributes AT MOST ONE entry per item key: a component/tag group MAY still contribute its own entry for the same item key (those draws are disjoint and compose correctly under the engine's live read of the configured stack-quantity path), but two entries for the same _shared_ unit do not compose and the second delete throws mid-consumption on Foundry V13/V14 rather than silently overspending.
Each block entry carries `essenceGroupIds` naming every requirement it funds alongside the back-compat `ingredient`, and a reader resolving an essence requirement's consumed item MUST prefer `essenceGroupIds`.
Plan entries are not persisted, so their shape needs no migration.

Canonical mapping: `ingredientLedger.commitItemPlan`, `selection.plan[]`, `CraftingEngine._consumeIngredients`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Delivered

It is deliberately NOT `owned` (the essence amount held across every matching carrier) and NOT the component/tag `have` (which is not net of the consumption plan).
Delivered is assigned by a per-essence-id partition: for each essence id, the requirements naming that id settle in author order, each taking `min(need, remaining delivered of that id)`; the partition runs whether or not the block is short and is independent across essence ids.
Because every take is capped at `need`, a satisfied essence requirement always reports `delivered === need`, and unit-granular overshoot is visible only in a carrier's `allocatedUnits`.

Canonical mapping: `ingredientStates[essence].delivered`, `essencePool.requirements[].delivered`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md

## Signature

Alchemy signature matching is **quantity-aware**: a group is satisfied only when one of its OR-alternative options has its required `Ingredient.quantity` met by the available submissions matching that option's components.
Submitted quantity is counted **per submission (one submission = one unit)**, not by reading a stack's count at the configured stack-quantity path — the workbench expands a stack into one submission per unit, consistent with occurrence-based essence accumulation and `_consumeSubmittedAlchemyItems`.
An essence OR-alternative (`match.type === "essence"`) is instead satisfied by **amount**: the accumulated essence for its `essenceId` across submissions must meet `match.amount` (not occurrence), and for uniqueness it expands to every component carrying that essence, with `computeGroupOptions` capacity `min(amount, ids.size)`.
Uniqueness is enforced wherever a save could land an ambiguous match: recipe create/update, and (as of #99) an edit to an **already-`alchemy`** system (components, essences, recipe items), which is **hard-blocked before persist** via `CraftingSystemManager._assertNoAlchemySignatureCollisions`.
The gate scans only **enabled** recipes — `SignatureValidator.validateSystem` is the exact complement of the runtime matcher's `if (!recipe.enabled) continue;` skip — so the invariant is _"the set of enabled recipes is collision-free"_ and every consumer (`blocks:'system'`, the save-block, the disable-reconciliation) agrees.
A resolution-mode change _into_ `alchemy` is the sole exception — it **disables** colliding recipes rather than blocking; because the gate is enabled-scoped, disabling all participants of a conflict genuinely clears it (re-enabling a disabled collider is re-caught at that mutation) (openspec 007 §"Alchemy Uniqueness Revalidation").

Canonical mapping: `SignatureValidator`, `CraftingEngine._matchAlchemySignature`, `CraftingSystemManager._assertNoAlchemySignatureCollisions`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Simple

Canonical mapping: `resolutionMode: "simple"`

Spec reference: openspec/specs/resolution-modes/spec.md

## Routed by Ingredients

Exactly one result group is produced per attempt, determined by the satisfied ingredient set.
The routing basis is a property of the **mode**, not a per-recipe provider — the mode carries no `resultSelection`.
The crafting check is the SAME **optional** pass/fail check as `simple`/`alchemy` mode, stored in the shared **`craftingCheck.simple`** slot (the shared optional pass/fail crafting-check slot that backs `simple`, `alchemy`, AND `routedByIngredients` — not a simple-mode-only slot).
It runs only when `craftingCheck.simple.rollFormula` is authored and never changes which group is produced; a missing simple formula simply means no check runs, so this mode **never** raises `routedCheckNoFormula`.
With one result group, explicit `resultGroupId` mapping may be omitted; with multiple, every satisfiable ingredient set must resolve to exactly one group.
The GM authors `simple | routedByIngredients | routedByCheck | progressive | alchemy` and nothing else.
**Cross-activity asymmetry (deliberate, not drift):** crafting **retired** the `routed` token, but salvage (`salvageResolutionMode`) and gathering (the system's Gathering Resolution Mode, and the retired `economy.resolutionMode` / per-task `GatheringTask.resolutionMode`) are unrelated routing concepts on separate enums and **keep** their `routed` token untouched by this split.

Canonical mapping: `resolutionMode: "routedByIngredients"`

Spec reference: openspec/specs/resolution-modes/spec.md

## Routed by Check

Exactly one result group is produced per attempt.
The routing basis is a property of the **mode**, not a per-recipe provider (no `resultSelection`).
The crafting check is **required**: a `routedByCheck` system with no authored `craftingCheck.routed.rollFormula` is an **unconditional** system-level blocker (`routedCheckNoFormula`), independent of any recipe — even with zero recipes — because every recipe routes by the check.
**Single-result-group rule:** a recipe/step with exactly one result group that lists no tier id needs no outcome/tier mapping — the single group is produced on any non-failure (success) outcome and nothing on a failure outcome (it uses only the success/failure aspect of the roll, mirroring routed-by-ingredients' single-group exemption); each success outcome must map (by tier assignment or name) once the step has multiple result groups OR any group lists a tier id (the engine's `recipeUsesTierRouting`), and resolution does not abort for an unmatched success outcome only while the exemption holds — once a group lists a tier id, an unlisted tier is `unrouted-tier`.
A reserved failure keyword as a `ResultGroup.name` is rejected and group names must be unique under trim/case normalization — enforced at the service level via `ResolutionModeService._validateRoutedGroupNames` (reference integrity, always applied).

Canonical mapping: `resolutionMode: "routedByCheck"`

Spec reference: openspec/specs/resolution-modes/spec.md

## Routing Overview

A routing overview lists every source of a routed scope in one row each, naming the result set it effectively produces, and lets the GM re-point routing without opening a set.
It ships as `RoutingOverview` (`src/ui/svelte/components/RoutingOverview.svelte`), drawn once per step scope by `RecipeRoutingCard` on the recipe Overview tab and by the component Salvage card for its outcome routing.
The sources are the ingredient sets under `routedByIngredients` and the system's outcome tiers under `routedByCheck`, so the card states that the tiers belong to the system and the recipe chooses each one's result set.
A row reads the scope's routing model, so its target is the EFFECTIVE one: marked "default" when inherited (`resultMapping`, a lone group, the scope's first group, or a tier's name matching a result set) and "shared · N" when N sources reach the same set.
Choosing a row's explicit target writes nothing, choosing a default target writes it, and the only writes are `IngredientSet.resultGroupId` and `ResultGroup.checkOutcomeIds`, through the fields the set card writes.
Under `routedByCheck` a tier the system does not offer is a `policy`-blocked row, a success tier below `minSuccessOutcomeId` is a `below-minimum` row, a gap between fixed tiers is a row whose action opens the Checks Studio, and a failure tier the policy permits is marked "only on a forced failure" while a minimum is set (a forced failure skips the minimum and lands on the lowest-ranked failure tier; a roll below it otherwise fails outright).
`routingScopes` defines the scopes: a collapsed chain is its final step, and a step with no result sets of its own is a read-only `borrowed` scope showing the recipe's.
Salvage rows stay neutral and keep "Unrouted", because an unrouted salvage outcome awards nothing where an unrouted recipe tier aborts as `unrouted-tier`.

Canonical mapping: `RoutingOverview`, `RecipeRoutingCard`, `routingOverviewRows.js` (`routingScopes`, `overviewRows`), `buildRoutingModel`, `routedCheckFacts`

Spec reference: openspec/specs/ui-entity-editors/spec.md, openspec/specs/design-system/spec.md

## Unreachable Result Set

A result set (`ResultGroup`) is unreachable under `routedByIngredients` when no ingredient set reaches it by effective routing.
The routing is the set's `resultGroupId`, else its `resultMapping`, else the scope's first group.
The recipe-readiness warning `unreachableResultGroup` is raised once per step for the first such group, with a `results` target and a focus tag on the group, and never blocks enabling.
It carries the check `routedResultGroupsReachable` and is built from `buildRoutingModel`'s `unreachable`, the reading the set card's "Nothing — unreachable" line and warning edge also use, so a `role: 'failure'` group is held to the same rule because this mode never awards one on a failed check.
`systemValidation`'s `collectRecipeIssues` derives `routingProvider = 'ingredientSet'` under `routedByIngredients`, so the System Overview lists the warning with a headless message too, and a gap between fixed tiers raises nothing there.

Canonical mapping: `collectUnreachableGroupIssues` in `recipeReadiness.js`; `CHECK_TO_ISSUES.routedResultGroupsReachable`; `READINESS_ISSUE_MESSAGES.unreachableResultGroup` in `src/systems/systemValidation.js`

Spec reference: openspec/specs/resolution-modes/spec.md

## Progressive

`runFormulaProgressive` (`src/systems/checkRoll.js`) reports `success: true` for every completed roll that reaches a dice engine, however low the total, because a progressive award spends the rolled value against result difficulties rather than gating pass/fail on a DC; there is no low-roll failure branch to hit.
The ONLY reachable progressive failure — for crafting, salvage or gathering alike — is `success: false` from the roll itself rejecting, in the dice-engine `catch` (the `catch` around `evaluateCheckRoll` in `runFormulaProgressive`, `src/systems/checkRoll.js`).
A "progressive failure" test scenario must therefore be driven by a dice-engine rejection, never by an authored low roll, and this holds equally for progressive salvage.
A gathering task's Progressive stages are called award steps in its copy.
A rolled step reads Granted (bucket `full`), Partial (`partial`), Skipped (`met`: covered but not granted under highest only) or Not reached (`halted` or `unreached`).
The UI word Skipped is not the bucket `skipped`, an invalid-cost skip, which gathering never produces because it refuses an invalid cost.

Canonical mapping: `resolutionMode: "progressive"`; `runFormulaProgressive` in `src/systems/checkRoll.js`

Spec reference: openspec/specs/resolution-modes/spec.md

## Alchemy

Routing + check-ness are driven by the SYSTEM-level **`alchemy.checkMode`** ∈ { `none`, `simple`, `tiered` } (issue 554 — the retired per-recipe `resultSelection.provider` is gone).
**None**: one set + one result group, no check, always succeeds.
**Simple**: mandatory `craftingCheck.simple` pass/fail — pass → success group, fail → the reserved `ResultGroup.role: 'failure'` group (produced only when non-empty; a matched fail is a genuine outcome + a discovery, NOT a fizzle; consumes via `alchemy.consumeOnFail`; learns regardless of pass/fail when `learnOnCraft`).
**Tiered**: identical to `routedByCheck` (mandatory `craftingCheck.routed`; success tiers route via `checkOutcomeIds`; a fail fizzles; no failure group).
Alchemy recipes always have exactly one ingredient set — the editor forces a single set, so `Recipe._deriveComplex` never fires for alchemy and there is no Complex/multi-set toggle.
The reserved failure-group result is NEVER surfaced to the player workbench Produces panel (leak invariant).
**Visibility is reveal-not-gate** (issue 563): the system `visibilityMode` selects which source REVEALS a recipe in the player's **Known recipes** panel ("Known" ≈ _revealed to you_) — `global` = brew-discovery, `item` = a held book/scroll, `knowledge` = learned, **Manual** (alchemy's display name for the stored `restricted` mode, distinct from the respawn/override/revealMode/learn/restock/stamina uses of "Manual") = a per-recipe GM access grant — with brew-discovery (`learnOnCraft`) unioned across all modes; but brewing is NEVER gated by visibility (a matched ingredient signature is the sole brew gate, so `guardCraftStart` returns `craftable: true` for a non-GM regardless of reveal).
Non-revealed recipes stay count-only (`undiscoveredCount = valid − revealed`).

Canonical mapping: `resolutionMode: "alchemy"`, `alchemy.checkMode`, `visibilityMode`; `ResolutionModeService._resolveAlchemyResultGroups`; `CraftingEngine._resolveAlchemySimpleFailure`; `RecipeVisibilityService.evaluateRecipeAccess` (alchemy branch); `AlchemyListingBuilder`; `migrateAlchemyCheckMode.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/ui-entity-editors/spec.md

## Iterative

Each step has exactly one ingredient set, and its result groups are selected by **Produced When** at the step's end.
It is not **Progressive**: Progressive spends one rolled value against ordered thresholds, while Iterative repeats player-chosen Crafting Actions against Counters.
It reuses the routed crafting check only for an action with `check: 'roll'`, reading the check's outcome tiers in an effect's `when` and never routing on them.
`minSuccessOutcomeId`, `failureResultPolicy` and `breakToolsOnFail` are never read, and Tools are used at every step end.
`RESOLUTION_MODES` holds the mode, so the system normalizer accepts it on read and write.
Every mode write path and the importer accept it, and Crafting Settings offers it as the last of its six resolution-mode cards, staged and written on Save.
The versioned run start and the step start run for an iterative recipe, and each later move is an **Iterative Attempt**.
The legacy craft, the versioned execute, the stage check description and the immediate-execute probe refuse it before anything is created, consumed, spent, rolled or awarded.
A start is refused, with nothing spent, while the recipe has a critical iterative readiness issue, while a critical library issue names a counter or action its terms snapshot would carry, or while the library version is unsupported.
Iterative data is kept, inert, in a system of any other mode.
Its structural readiness runs only for an iterative system, and no iterative issue blocks the system or visibility, so a recipe stays listed and refuses a start.
A recipe with no Counter Instance or a step with no success rule is in the derived "Needs iterative setup" tier, and no setup marker is persisted.
A recipe-scoped iterative issue carries `stepId` and `stepIndex`, the explicit step that raises it, and is `null` for both on a recipe-wide issue, so a recipe has one issue per code and step address.
`iterativeStartOutOfBounds` is a recipe-scoped blocking issue for a fixed start outside its effective bounds, and `iterativeNoAllowedActions` is one for an "Only these" step that allows no action.
In the GM recipe editor an iterative recipe's status is one of "Needs iterative setup", "N blocking" or "Ready", and its Recipes library row shows the same status by the same rule.
"Ready" means `iterativeStartRefusal` is `null`, and it is withheld while a structural gap still blocks enabling, when the editor header draws the row's own "Incomplete" or "Can't enable" pill instead.
A library issue counts as blocking in that status and on the recipe's Validation tab, because it refuses the recipe's start, but it carries no `blocks`, so it never blocks enabling the recipe, and activation enforces only a recipe-scoped `blocks: 'enable'` issue.
The recipe editor offers a Preview tab before Validation that runs the staged draft as a dry run for one character, saving, posting and changing nothing, and the Recipes page lede says that every recipe in the system resolves as Iterative.
For an iterative system the Crafting rail adds Counters and Actions entries after Recipes.
Checks › Crafting shows the routed check editor with an Iterative callout reading Check · Optional, Outcomes · {n} tiers and Difficulty · Per action.
The callout says that actions that roll the check roll it once per session, and that the outcome decides which of their effects apply.
Its tiers card is "Action difficulty tiers", and each tier names the actions, recipe overrides and recipe Check tiers that use it, or "Not used yet" only when nothing does.
Its sections are The roll, Outcomes, Triggers and Modifiers, and it draws no On failure section, because those policies are inert for an iterative check.
The rail's switch stages and saves the library's iterative check with Save checks, and beneath it "When off, every session lands on" stages the **Landing Outcome**, disabled while the check is on.
While the check is off the shared off pane replaces the editor, says every session succeeds and keeps the difficulty and outcome tiers.
The system's iterative issues are grouped under Counters, Actions, Sessions and Statuses and adjustments in the Crafting › Validation report (a shared validation surface that opens with a ready / ready with warnings / blocked verdict, lists blocking rows above warnings and shows a kind with no issue as a passing group), which the Crafting submenu of an iterative system opens, with a badge counting blocking issues only, and none of them blocks the system.
While the saved mode is `iterative`, Crafting Settings adds a read-only Crafting check summary, which edits nothing and reads the saved mode, so a staged mode does not draw it.
A change into or out of `iterative` is refused while the system has an active run, and Crafting Settings states that on each card the refusal applies to and disables Save.

Canonical mapping: `resolutionMode: "iterative"`, `RESOLUTION_MODES`, and the gate `modeChangeRefusal` (an unknown mode token) and `importModeRefusal` (an iterative block newer than the build) (`src/systems/resolutionModeAvailability.js`), `iterativeCraftRefusal`, `iterativeStartRefusal` and `ITERATIVE_CRAFT_REFUSAL` (`src/systems/iterative/iterativeCraftGate.js`), `evaluateIterativeReadiness` and `needsIterativeSetup` (`src/systems/iterative/iterativeReadiness.js`), `iterativeStartBlockers` (`src/systems/iterative/iterativeStartBlockers.js`), `iterativeRecipeIssues` and `iterativeRecipeStatus` (`src/ui/model/iterativeRecipeIssues.js`), `ITERATIVE_STATUS` (`src/ui/svelte/apps/manager/iterative/iterativeStatusCopy.js`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md, openspec/specs/import-export/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-entity-editors/spec.md

## Counter

A counter is `{ id, label, description?, limit, min?, max? }`, and its id matches `^[a-z][A-Za-z0-9]*$`, is unique within the library and is never minted or rewritten by a normalizer.
`limit` decides how its bounds are read: `none` reads no bounds, `perRecipe` reads `min` and `max` as defaults a **Counter Instance** overrides, and `global` reads them as fixed bounds.
`min` and `max` are kept under every limit, so switching the limit back restores them.
A counter with a missing, malformed or repeated id is dropped, the first one winning, because every reference to it then reports `iterativeUnknownCounter`.
A Counter is configuration, and a recipe gives it a start value through a Counter Instance.
It is distinct from a Tool's usage counter, the per-item `flags.fabricate.toolUsage.timesUsed` that `limitedUses` breakage reads, and from a **Count Check**, which counts dice successes.
Counter ids are local to their system, and a copy-mode import preserves them even when one equals a component id.
The manager, not a normalizer, mints a Counter's id once, when the GM creates it: the label it has then in camelCase, `counter` when the label has no ASCII letter or digit, and a numeric suffix until it is unique.
The id is never changed afterwards, so renaming a Counter rewrites no expression.
The GM authors Counters on the Counters screen of the Crafting rail, which edits as it goes with no Save, refuses an empty or duplicate name and writes a minimum above a maximum as a blocking issue.
Deleting one is WARNED, not BLOCKED: the confirmation names each use, no reference is rewritten, each becomes a blocking readiness issue, and its freed id satisfies any later Counter whose derived id equals it.

Canonical mapping: `CraftingSystem.iterative.counters[]`, `COUNTER_LIMITS` and `normalizeIterativeLibrary` (`src/systems/normalize/iterativeLibrary.js`), `deriveIterativeId` (`src/ui/model/iterativeLibraryNames.js`), `createIterativeLibrarySection` (`src/ui/svelte/stores/adminIterativeLibrarySection.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Counter Instance

A Counter Instance is `{ counterId, start, startFormula?, min?, max?, target?, visible }`, unique by `counterId`, with `start` defaulting to `0` and `visible` to `true`.
When present, `startFormula` replaces `start`, which is kept so switching back to a fixed start restores it, and an empty `startFormula` normalizes to absent.
Its `min` and `max` override the counter's only under `perRecipe`, and are kept but unread under `none` and `global`.
A present start, start formula, bound or target that cannot be read normalizes to `null` and raises the blocking `iterativeInvalidNumber`.
An instance with a missing, malformed or repeated `counterId` is dropped, and one naming no library counter raises `iterativeUnknownCounter`.
A step's `hiddenCounterIds` and `lockedCounterIds` name Counter Instances, and a recipe with none raises `iterativeNoCounters`.
A present fixed `start` outside the instance's effective bounds raises the blocking `iterativeStartOutOfBounds`, and a start formula, a `null` start or inverted bounds do not.
The recipe editor lists the instances in a Counters table on Overview, with Start, Min, Max, Target and Player sees, and its start amount shows `null` as an unset "—".
A multi-step recipe's step hides or locks each instance, and a single-step recipe shows its hide and lock lists once one is non-empty and keeps them until the Overview tab is left.
Removing an instance prunes its id from every step's hide and lock lists in the same write, once no other instance names it, and a rule that names it is kept and reads "not tracked".

Canonical mapping: `Recipe.iterative.counters[]`, `normalizeRecipeIterative` (`src/models/iterativeStepConfig.js`), `counterRemovalPatch` (`src/ui/svelte/apps/manager/recipe/iterative/iterativeCounterRows.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/ui-entity-editors/spec.md

## Crafting Action

An action is `{ id, label, description?, icon?, categories, usesSession, availability, costs, check, effects, materials? }`, and its id follows the Counter id rules.
`usesSession` defaults to `true`, and an action with `usesSession: false` is a free action.
`availability` is `{ combine, rules }` over Counter Rules, defaulting to `{ combine: 'all', rules: [] }`.
A cost is `{ id, counterId, amount, needsEnough }`, with `needsEnough` defaulting to `true`.
`check` is `'roll'` or `'none'` (the default), and a `'roll'` action reads the routed crafting check, so it raises `iterativeActionCheckUnavailable`, and a recipe that allows it `iterativeCheckUnavailable`, when that check has no active roll.
An effect changes one counter by `add`, `subtract` or `set` with an `amount`, under an `EffectWhen` that may read check outcomes, the check's success, a rolled value and Counter Rules.
A step allows every action under `actions.mode: 'all'` and only the named ones under `'only'`, so `{ mode: 'only', actionIds: [] }` allows none and raises the blocking `iterativeNoAllowedActions`.
A cost, effect, material or material option that does not parse is kept as authored and raises the blocking `iterativeInvalidEntry`, and is never dropped.
An action's categories are grouped in the Actions browser filter ignoring case and surrounding space, and an action with no non-blank category is under "No category".
The fold is a browsing and authoring convention, and an Action Adjustment's category `from` matches an action's categories on the same basis, so `Fire` matches `fire` and ` Fire ` but not `Fireball`.
Stored spellings are kept and never rewritten, and Recipe and Component categories stay case-preserving and are not folded.
The term is always written in full, because a bare "action" already names UI and run-control actions.
The GM-facing screens shorten it to "action" inside the Actions screen and the Crafting Action editor, where the context removes the collision, and still say "Crafting Action" wherever it could be mistaken for a UI action.
An action's and its cost's and effect's ids are minted once, at creation, by the same rule as a Counter's and are never rewritten.
In the GM editor a "blocking" issue is a critical readiness issue only: the header pill, the notice and the browser chip count critical issues, a warning shows only as its field mark, and the browser's "Has issues" filter matches any issue.
A blocking action still saves, and players cannot take it until it is fixed.
Choosing No check clears every effect's outcomes, check success and check-value comparison from the staged edit, and discarding the edit restores them.
An effect that still reads a check fact on an action with no check raises the warning `iterativeCheckFactWithoutCheck`.
Deleting an action is WARNED, not BLOCKED, and follows the Counter delete rule: the confirmation names each recipe step that allows it and each `previousAction` rule that names it, never the action itself.

Canonical mapping: `CraftingSystem.iterative.actions[]`, `ACTION_CHECKS`, `EFFECT_OPS`, `normalizeEffectWhen`, `iterativeEntryFault` and `actionEntryFaults` (`src/systems/normalize/iterativeLibrary.js`), `Step.iterative.actions` (`src/models/iterativeStepConfig.js`), `createIterativeActionDraft` (`src/ui/svelte/apps/manager/iterative/iterativeActionDraft.svelte.js`); `unmetAvailabilityRules` (`src/ui/presenters/iterative/iterativeCards.js`), `prerequisitesOf` and `withPrerequisiteStatus` (`src/ui/presenters/iterative/iterativeCraftingFace.js`), `PrerequisiteGlyph.svelte` and `previewPrerequisites` (`previewSetupModel.js`) in `src/ui/svelte/apps/manager/recipe/iterative/`, `PreviewOutcomeChooser.svelte` in its `preview/`, `toggledOutcomes` (`src/ui/svelte/apps/manager/iterative/effectDraftEdits.js`), `libraryOutcomeIds` (`src/systems/iterative/iterativeReadiness.js`), `CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET` (`src/ui/presenters/craftingBrowseStatus.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-manager-shell/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Landing Outcome

The Landing Outcome is the success outcome, the iterative name for an Outcome Tier, that an iterative step's rolling Crafting Action lands on while the system's iterative check is switched off.
It is `iterative.check.landingOutcomeId`, and when that is unset it is the least demanding success outcome of the routed check.
An id naming no success outcome, or a check with no success outcome, resolves no Landing Outcome, and readiness then raises the blocking `iterativeCheckLandingUnknown` while an action rolls.
A landed action is not rolled: it records `success: true` with no value, and an action with no check is unchanged.
The check in the run's accepted terms decides whether a take lands, so switching the check afterwards does not change a started run.
On Checks › Crafting the Landing Outcome is chosen under "When off, every session lands on", and the choice is staged and saved with the switch.
**Check-off reading.** While the check is off, the recipe Preview's setup and latest session say every session succeeds, a checked action lands on the Landing Outcome with no roll and no value, and Choose mode is not offered.
While the check in the run's accepted terms is off, the Journal draws no Check tag on any card, a landed session reads "No check" in its notice and in Actions taken, and the step's Check fact reads "No check"; each reading follows the accepted terms, never the live switch.

Canonical mapping: `iterative.check.landingOutcomeId`; `iterativeLandingUnknown` and `iterativeCheckOff` (`src/systems/iterative/checkLanding.js`); `CheckLandingField` (`src/ui/svelte/apps/manager/checks/iterative/CheckLandingField.svelte`); the `no-check` reply class (`src/ui/svelte/stores/iterativeAttempt.svelte.js`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-journal-app/spec.md

## Action Difficulty

An Action Difficulty is what a rolling Crafting Action's check is measured against.
It is the recipe's override for that action, else the action's own pick of a difficulty tier or a custom value, else the recipe's Check tier, else the check's default.
A difficulty tier is one of the routed check's tiers, shown on Checks › Crafting as an "Action difficulty tier" with a "Used by" line.
A custom value is read from the one field the check's evaluation reads, and a value held for another field is a **Dormant Override**.
In the Action editor a rolling action on a usable relative check that is on picks Default, a difficulty tier or Custom, and only Custom enables the number.
A pick writes either a tier or a custom value, never both, and every write keeps the values the check ignores, so a Dormant Override is never cleared.
A recipe overrides it per action from an Action difficulty card on the recipe, one row for each rolling action the recipe's steps allow, through one shared allow rule that readiness and the iterative terms also read.
An override row's Default forces the check's base difficulty, while the action's own Default falls back to the recipe's Check tier first.
The card is hidden while the check is off or fixed, and an override of an action that no longer rolls or is no longer allowed stays with a warning.
The prepared check captures the difficulty when the attempt is described, so a take never re-resolves it.
The recipe Preview resolves each roll's difficulty as the run does and states what the roll was measured against, and the Journal's iterative Check fact names the check's formula and no recipe-wide DC, because each action resolves its own.
**Choosable.** An outcome is choosable for a Crafting Action when the action can take it at its Action Difficulty, the difficulty the run would resolve for it.
Outcomes are therefore choosable per action, not per step: a custom pick that needs fewer successes can make an outcome unreachable for that action while another action still takes it.
**Choose note.** In the recipe Preview's Choose mode the outcome is chosen on each press, from the pressed action's own choosable outcomes.
An action with one choosable outcome takes it without asking, and one with none is refused.
The choice holds for that press only, and Roll mode and the check-off Landing Outcome are unchanged.
A `fixed`-type routed check reads no difficulty.
Distinct from a **Recipe Check Tier**, which is a recipe's own pick in the other routed modes: here it is only the third fallback.

Canonical mapping: `craftingCheck.routed.tiers`; the action's `difficulty`; `Recipe.iterative.actionDifficulty[]`; `src/systems/iterative/actionDifficulty.js`; the described tier `iterative-action-difficulty`; `tiersWithCustomPick` (`src/systems/runTerms.js`); `journalCheckAnchor` (`src/ui/presenters/journalCheckText.js`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-journal-app/spec.md

## Action Material

A material is `{ id, options }` in a Crafting Action's `materials`, which is emitted only when non-empty, and a material past the 32nd does not parse and is kept as authored.
An option is a component and a positive whole quantity, `{ id, quantity, match: { type: 'component', componentId } }`, or a currency amount, `{ id, quantity: 1, match: { type: 'currency', unit, amount } }`.
Each Iterative Attempt of the action uses up one option of every material from the run's component sources and the crafting actor's currency, and never an Item serving as one of the step's Tools.
The option is the attempt's `materialChoices` entry, else the first option in authored order, whatever its kind, that the sources and the purse cover once earlier materials have taken their picks, so materials naming one component or paying one purse share it.
Preflight decides materials before any check is prepared and refuses, material by material: `material-choice-invalid` for a choice naming nothing or a short pick while another option covers, `material-unavailable` for a chosen option, or with no choice every option, naming a missing component, an unconfigured unit or currency while it is off, and `material-short` when no option covers.
A material attempt settles through the run's execution journal as `consume-materials`, then `spend-materials`, then `record-attempt`, and an uncertain consumption or spend leaves the run requiring recovery.
Each Attempt Entry's `used` rows name the option, its `match` and its quantity, which for currency is its amount.
It is an attempt cost, distinct from an ingredient, which a step consumes once at its start, and from a counter cost, which an action pays from a counter; it is never refunded, by a cancel, `refundOnPlayerCancel` or a terminal failure.
Deleting a component leaves each option naming it as the blocking `iterativeUnknownMaterial`, never a cascade, and copy-mode import and every world-scope rekey remap its `componentId`.
The material basis is the known component ids, the currency unit ids and the currency-enabled flag that material options are judged against, so an option naming an unknown component or a disabled currency is unavailable.
Bare "materials" elsewhere, such as the `missingMaterials` status and the stage `material` blocker, still means a recipe's inputs.

Canonical mapping: `CraftingSystem.iterative.actions[].materials`, `ACTION_MATERIAL_LIMIT` and `iterativeEntryFault` (`src/systems/normalize/iterativeLibrary.js`), `ITERATIVE_MATERIAL_REFUSALS` (`src/systems/iterative/iterativeRefusals.js`), `chooseMaterialOptions`, `materialUse` and `materialIngredientSet` (`src/systems/iterative/attemptMaterials.js`), `resolveAttemptMaterials` and `materialEffects` (`src/systems/iterative/attemptMaterialEffects.js`), `materialBasisOf`, `materialAvailable` and `unknownMaterialOption` (`src/systems/iterative/materialBasis.js`), `worldMaterialBasisOf` (`src/systems/iterative/worldMaterialBasis.js`), `rewriteIterativeMaterialReferences` and `reportIterativeMaterialReferences` (`src/systems/iterativeMaterialReferences.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/import-export/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Action Adjustment

An Action Adjustment is `{ id, name, op, target, counterId, from, amount, when }` in `CraftingSystem.iterative.actionAdjustments`, emitted only when the list holds an entry, and the GM-facing screens call it an "Adjustment".
`op` is `add`, `subtract` or `multiply`, and `target` is the `cost` of an action, or the `increase` or `reduction` an effect makes to a counter.
`counterId` is one Counter or, when null, every Counter.
`from` is `{ kind: 'all' }`, `{ kind: 'category', category }` or `{ kind: 'action', actionId }`, and a category matches ignoring case and surrounding space.
`amount` is an iterative expression, and `when` is `{ combine, rules }` over Counter Rules that read the step as the attempt began, so no rule means it always applies.
Adjustments apply in authored order, the adds and subtracts first and then the multiplies, and an amount an adjustment changed is floored at zero.
An effect that sets a counter, a status effect and an every-session effect are never adjusted, and an amount that reads `@check` is skipped when the action has no check value.
Each Attempt Entry records the ids of the adjustments that changed each cost or effect, and the Journal ledger names them after the amount.
An adjustment that does not parse is kept with only its known keys, raises the start-blocking `iterativeInvalidAdjustment` and holds nothing; one that matches no action raises the warning `iterativeAdjustmentMatchesNothing`.
It is distinct from a **Check Modifier**, which adds a term to a check's roll, from a **Difficulty Adjustment**, which changes a check's target and never an amount, and from a Session Supply adjustment, which changes how many sessions a character holds; GM copy calls only an Action Adjustment an "Adjustments".

Canonical mapping: `CraftingSystem.iterative.actionAdjustments`, `actionAdjustmentsEntry`, `actionAdjustmentFault` and `fromMatchesAction` in `src/systems/normalize/iterativeAdjustments.js`, `adjustAmount`, `adjustmentFault` and `recordAdjustments` in `src/systems/iterative/actionAdjustments.js`, `adjustmentReadiness.js`, `actionAdjustmentWriters` in `src/ui/svelte/stores/adminActionAdjustmentsSection.js`, `ActionAdjustmentsSection.svelte`, `ActionAdjustmentRowBody.svelte` and `actionAdjustmentCopy.js` in `src/ui/svelte/apps/manager/iterative/sessions/`, `FABRICATE.Admin.Manager.Iterative.Adjustments.*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md

## Iterative Step State

It is `{ version, counters, statuses, attemptCount, sessionCount, startedWith, log, compacted, labels, toolBreakOwed, terminal, rest, circumstanceId }`, present only on a started step of an iterative run.
Starting a step consumes its inputs once through the shared stage-start commit, arms its gate when it has an honoured time requirement, and writes the state in that commit.
The first step's `counters` and `startedWith` come from the Counter Instances' start values, resolved once against live actor roll data before anything is consumed.
A later step carries the previous step's final counter values verbatim, records each as a plain start, and restarts `attemptCount` and `sessionCount` at 0.
Every write rebuilds the closed key set, and `compacted`, `labels`, `toolBreakOwed`, `terminal`, `terminal.resultGroupId`, `rest` and `circumstanceId` are explicit `null` when empty.
`statuses` holds the active Workpiece Statuses ([Notes](#workpiece-status)), and `circumstanceId` is the **Circumstance** the next Crafting Session is worked in, written at the step start and moved only by the countdown phase, after the status countdown.
Foundry's flag merge replaces the `steps` array whole, so a key the writer drops is never resurrected.
`readIterativeStepState` drops unknown keys, and a state whose `version` is above the build's is kept verbatim, never trimmed, and refuses every Iterative Attempt.
A version-1 state reads as version 2 with `used: []` on every entry and on a non-null `compacted`, a version-2 one as version 3 with `rest: null`, and every supported write stamps the build's `ITERATIVE_STEP_STATE_VERSION`.
`toolBreakOwed` is `{ attempt }` from the first checked Iterative Attempt whose `checkBreakage` trigger fires under `checkDriven`, and it never moves, so the Tools break once, at the step's end.
Hidden counters are stored unfiltered, and presentation decides what a non-GM viewer sees.
**Evidence bound.** While the run is active, `log` keeps the newest 25 Attempt Entries, oldest first, and each older one folds into `compacted = { attempts, sessions, paid, changed, used }`.
`sessions` counts the folded entries whose `sessionNumber` is not `null`, `paid` and `changed` sum per counter in first-touch order, and `used` sums per material option the same way, so `log` and `compacted` together equal the unbounded totals.
At archive each supported state is trimmed to its newest 10 entries the same way, and `labels` is written once from the terms snapshot, which the archive then deletes.
Each Iterative Attempt's flag write resends the whole `steps` array, so one write carries up to about 8 KiB per started step.
A `previousAction` rule reads the newest log entry, which compaction always retains.

Canonical mapping: `CraftingRunStepState.iterative`, `ITERATIVE_STEP_STATE_VERSION` (`src/systems/iterative/preflightAttempt.js`), `createIterativeStepState`, `readIterativeStepState`, `appendAttemptEntry`, `archiveRunTerms`, `ITERATIVE_LOG_LIMIT` and `ITERATIVE_ARCHIVE_LOG_LIMIT` (`src/systems/iterative/iterativeStepState.js`), `prepareIterativeStepStart` (`src/systems/iterative/iterativeStepStart.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Iterative Attempt

**Attempt pipeline.** An Iterative Attempt is the `takeAction` journal command, executed by the active-GM command authority, and `Fabricate#takeCraftingAction` sends the same command.
The authority first answers a replayed Attempt id from the run's log, active or archived, once none of the run's execution journals is uncommitted, and otherwise refuses `recoveryRequired`.
It then refuses a stale `expectedRevision` before any roll, re-reads the run under its claim, re-checks the step, its gate, the action, Tool presence, preflight and the action's materials, and rolls the routed check only for an action with `check: 'roll'`.
A prepared check is keyed to its action, so a roll leg for another action refuses `check-mismatch`.
The **Step Terms** come from the run's `termsSnapshot.iterative` and its recipe terms, while actor roll data is read live at every attempt.
`resolveAttempt` is a pure, synchronous function of the step state, the action, the Step Terms, the actor roll data, the check summary and an injected die source, and it never rolls the check or mutates an input.
A non-terminal attempt whose action uses no material is one guarded run write that advances `runRevision` by one; an attempt that uses materials, and every terminal attempt, settles once through one execution journal, advancing `runRevision` once per journal write.
A refused attempt changes no counter, count, Tool, item or currency, and a refusal found after the check is evaluated returns no roll for the player to post.
A committed attempt answers `success: true` even when its step failed, so `success: false` from `takeAction` is a refusal, except an answer carrying `recoveryRequired: true`, whose confirmed consumption or spend stands.
**Evaluation order.** `ATTEMPT_PHASES` freezes the phases: preflight, check, costs, effects, clamp, terminal, every-session effects, reclamp, countdown and routing.
Preflight, costs and effects read the step state as it stood when the attempt began, and the terminal check and later phases read the post-clamp draft, whose `sessionCount` already counts this Crafting Session.
Preflight prices every cost before any check is prepared, so a negative, invalid or unaffordable cost refuses with nothing spent.
Effects apply in authored order, `add` and `subtract` accumulate, `set` replaces, and a locked counter ignores every cost and effect aimed at it.
A failed check is not terminal: the step succeeds only when it has a success rule and every success rule holds, and otherwise fails when any failure rule holds.
The resolver returns the deciding rules on its non-persisted terminal, judged on the draft before the countdown phase, while the persisted `terminal` stays `{ kind, attempt, resultGroupId }`.
The countdown phase counts the Workpiece Statuses down and then advances the **Circumstance**, and a phase whose extension is absent is a no-op, so the order never changes.
Dice draw in a fixed order: start formulas in Counter Instance order at step start, then effects in authored order, then Every-session Effects in authored order, each amount's terms left to right, and each term's base dice before its explosions, then a rolled follower's roll and each Circumstance Roll.
A skipped effect or Every-session Effect draws nothing, and a cost draws nothing.
**Reserved expression roots.** A cost, effect or start amount is an iterative expression: the deterministic grammar plus `abs`, `min`, `max` and `NdF` dice with an optional `x` and then an optional `kh` or `kl`.
The reserved roots `@counter.<id>`, `@min.<id>`, `@max.<id>`, `@target.<id>`, `@status.<id>`, `@circumstance.<id>`, `@sessionCount` and `@check.value` resolve before actor roll data and are never shadowed by it, and every other root reads roll data.
A reserved root ends at the first character that cannot continue it, so `@counter.heat-1` is the counter minus one, because an id never holds a hyphen.
`@status.<id>` reads a Workpiece Status's stacks while it is active and 0 otherwise, and `@circumstance.<id>` is 1 while that Circumstance is in force and 0 otherwise; every field profile but the start formula reads both.
`@check.value` is the only check fact an expression reads.
A cost reads no dice and no `@check`, a start formula rolls once and reads only `@min`, `@max` and `@target` of the reserved roots, and an effect reads everything.
A dice term of more than 1000 dice, or one whose explosions would pass 1000 results, refuses as `explode-limit`.
At runtime the die source is `Math.ceil((1 - u) * faces)` for `u = CONFIG.Dice.randomUniform()`, built at the bootstrap edge, and effect dice post no chat roll.
**Terminal routing.** At a step end the step's result groups are read in order, and the first with a **Produced When** line for that end whose rules all hold is selected, otherwise none.
The selected group settles once, in the order `consume-materials` and `spend-materials` when the action uses materials, `record-attempt`, `apply-tools`, the award effects, `finalize-iterative-step`, `record-recipe-use` on a success, and `post-chat`.
The `post-chat` card of the step end that ends the run lists every step's start inputs, summed by Item, and every Tool any step used, once, read from each step's `consumedIngredients` and `toolsUsed`; any other step end's card lists its own step's.
A terminal success advances the run to its next step, unstarted, or completes it `succeeded`.
A terminal failure ends the step and the run `failed` with `failureReason: 'iterativeFailure'`, keeps the inputs consumed, awards only a matching failure group, and never advances.
No complication fires, because component complications are progressive-only.
The term is always written in full, because a bare "attempt" already names gathering and alchemy attempts, and an Iterative Attempt is neither a stage start nor a stage resolution.

Canonical mapping: `takeAction` in `MUTATING_ACTIONS` and `CHECKED_ACTIONS` (`src/systems/journalRunCommandActions.js`), `withIterativeOperations` (`src/systems/iterative/iterativeJournalOperation.js`), `takeIterativeAttempt` (`src/systems/iterative/IterativeAttemptExecutor.js`), `ATTEMPT_PHASES` and `resolveAttempt` (`src/systems/iterative/resolveAttempt.js`), `resolveStartedWith` (`src/systems/iterative/iterativeStepStart.js`), `preflightAttempt` (`src/systems/iterative/preflightAttempt.js`), `ITERATIVE_ATTEMPT_REFUSALS` (`src/systems/iterative/iterativeRefusals.js`), `evaluateIterativeExpression` and `ITERATIVE_EXPRESSION_PROFILES` (`src/systems/iterative/expression.js`), `selectProducedGroup` (`src/systems/iterative/routing.js`), `settleJournalledAttempt` (`src/systems/iterative/iterativeTerminalOperation.js`), `createFoundryRollDie` (`src/bootstrap/iterativeRollDie.js`), `takeCraftingAction` (`src/bootstrap/craftingFacade.js`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/ui-journal-app/spec.md

## Step Terms

Step Terms are the per-step view of a recipe's terms that an Iterative Attempt and its readiness read.
`buildStepTerms` gathers it from the system's `CraftingSystem.iterative` block, which may be live or a terms snapshot, and the recipe's Counter Instances, for one step index.
A step index past the last step gives `step: null` and no result groups.

Canonical mapping: `buildStepTerms` (`src/systems/iterative/stepTerms.js`)

Spec reference: openspec/specs/resolution-modes/spec.md

## Attempt Entry

An entry is `{ attempt, sessionNumber, actionId, requestId, check, rolls, paid, changed, used, everySession, statusChanges, circumstance }`.
`attempt` restarts at 1 on each step, and `sessionNumber` is `null` for a free action.
`requestId` is the Attempt id, which the command and `takeCraftingAction` call `attemptId`, so a retry with the same id is answered from the log and never pays twice.
The stored `check` is `null` or the check summary `{ success, outcomeId, value }`, and a reply hides it as `null` from a sender who cannot see a secret check's recipe.
`rolls` holds one `{ effectId, total }` per effect whose amount drew dice, and the individual dice are not kept.
`paid` and `changed` are per-counter deltas taken before the clamp, in first-touch order with zeros omitted, and a paid delta is negative.
`used` holds one `{ materialId, optionId, match, quantity }` per Action Material the attempt used up, its quantity a currency option's amount, and is `[]` for an action with none; each row carries its `match`, so a closed run still names the component or unit.
`circumstance` is `{ id, checkBonus, rolls, nextId }` for the **Circumstance** the session was worked in, and `null` while circumstances are off or none is in force.
The resolver builds the entry without `requestId`, and the executor stamps it and appends it to the log.

Canonical mapping: `AttemptEntry`, `appendAttemptEntry` and `findAttemptEntry` (`src/systems/iterative/iterativeStepState.js`), `ATTEMPT_ID_MAX_LENGTH` (`src/systems/iterative/iterativeJournalOperation.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md

## Attempt Log

The Attempt Log is a started step's persisted, bounded record of its Iterative Attempts: the `log` of Attempt Entries plus the `compacted` fold of the older ones.
It lives in the Iterative Step State and is bounded as described there: `log` keeps the newest 25 entries while the run is active and the newest 10 once it is archived, and `compacted` folds the rest.
Its player view is the attempt table, headed "Actions taken", which draws the entries newest first and says how many earlier actions are not listed.
The Attempt Log is the stored record, never the table, and the Preview reuses the same table for its own dry-run state.
It is distinct from an **Attempt Entry**, which is one record in it.

Canonical mapping: `log`, `compacted`, `appendAttemptEntry`, `ITERATIVE_LOG_LIMIT` and `ITERATIVE_ARCHIVE_LOG_LIMIT` (`src/systems/iterative/iterativeStepState.js`); the player view `attemptRows` in `src/ui/presenters/iterative/iterativeAttempts.js`, `attemptCheckKind` in `src/ui/presenters/iterative/attemptCheckKind.js` and `AttemptTable.svelte` in `src/ui/svelte/apps/journal/iterative/`; `FABRICATE.App.Journal.Iterative.Attempts.*` in `lang/en.json`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md

## Crafting Session

Its Attempt Entry carries `sessionNumber`, one above the `sessionCount` before the attempt.
The extensions that add every-session effects, statuses, circumstances and session supply advance only on a Crafting Session.
A Crafting Action with `usesSession: false` makes a free action, which counts in `attemptCount` and not in `sessionCount`.
It is distinct from a client session, the sense the command authority already gives the bare word, so no persisted field, enum value or reserved root is a bare `session`.

Canonical mapping: `usesSession` (`CraftingSystem.iterative.actions[]`), `IterativeStepState.sessionCount`, `AttemptEntry.sessionNumber`, `@sessionCount`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Circumstance

The system authors one list in `CraftingSystem.iterative.circumstances` (`{ enabled, startId, roll, list }`), and an absent block reads as off.
Each listed circumstance has a label, an optional inclusive range of Circumstance Roll totals, a check bonus and an optional follower.
A step narrows the ones it allows with `circumstances: { mode, circumstanceIds }`, and an absent narrowing allows them all.
**Start circumstance.** `startId` names the circumstance step 1 starts in, and step 1 always allows it whatever its narrowing says.
A later step keeps the circumstance its predecessor ended in when it allows it, else takes the first allowed one in list order, and no step start draws a die.
**Circumstance Roll.** The system's `roll`, under the `circumstanceRoll` expression profile, drawn after a Crafting Session that does not end the step, once its statuses have counted down.
The first circumstance in the whole list whose range holds the total is taken when the step allows it, a disallowed hit rolls again up to 20 times, and a total in no range keeps the current circumstance.
**Follower.** A circumstance's `next`, the circumstance taken ahead of the Circumstance Roll when the step allows it: always, or, when `always` is false, only when the follower's own roll lands in its own range.
A free action, a resting step and an attempt that ends its step keep the circumstance and draw nothing.
**Check bonus.** A checked Iterative Attempt's crafting check takes the current circumstance's `checkBonus`, captured when the check is described, as a `circumstance` contribution placed as a Tool bonus is.
Under sum/over it is one formula term labelled `Circumstance`, never the authored label, and it lands on the target under sum/under and in the pool or threshold of a count check.
It is distinct from the Situational Bonus a player types at the roll prompt, and turning the **Situational Bonus Offer** off never removes it.
**Gate.** A Counter Rule with `source: 'circumstance'` holds while the current circumstance is (`in`) or is not (`notIn`) listed, wherever rules are read.
An Attempt Entry records the circumstance, the bonus its check applied, every follower and Circumstance Roll total in draw order, and the circumstance in force after the advance.
The word replaces the prototype's "condition", because a bare _condition_ already names the gathering current conditions and a Check Breakage trigger's `condition`.

Canonical mapping: `CraftingSystem.iterative.circumstances`, `step.iterative.circumstances`, `IterativeStepState.circumstanceId`, `AttemptEntry.circumstance`, `@circumstance`; `stepStartCircumstanceId`, `advanceCircumstance`, `circumstanceRecord` and `CIRCUMSTANCE_REROLL_LIMIT` (`src/systems/iterative/circumstanceAdvance.js`), `circumstanceCheckContributions` and `appliedCircumstanceBonus` (`src/systems/iterative/circumstanceCheckBonus.js`), `CIRCUMSTANCE_TERM_LABEL` (`src/systems/toolCheckBonus.js`), `circumstanceLibraryRows` (`src/systems/iterative/circumstanceReadiness.js`)

Spec reference: openspec/specs/resolution-modes/spec.md (### Iterative Circumstances), openspec/specs/data-models/spec.md

## Every-session Effect

An Every-session Effect is a `CraftingSystem.iterative.everySession[]` entry, `{ id, description?, when: { combine, rules? }, target: { kind: 'counter', counterId }, op, amount }`, with `op` one of `add`, `subtract` and `set`.
It runs after each Crafting Session that does not end the step, in authored order, and never on a free action.
Its `when` holds only Counter Rules, so it reads no check fact, and its amount is judged under the `everySession` profile, which reads dice and every reserved root but `@check`, because a check total never reaches an effect applied between sessions.
**One post-effect snapshot.** Every entry reads one snapshot taken as the phase begins: the post-effect, post-clamp draft, in which `@sessionCount` counts this session, the previous action is this action and statuses applied in this attempt are active.
No entry reads a value an earlier entry wrote, so two entries on one counter both read the same value, and none reads the state from before the attempt or the counted-down statuses.
**Skips and refusals.** An entry whose counter the step locks or the recipe does not track is skipped silently and draws nothing, because the effect is system-wide and a recipe may not track its counter.
An amount that fails at evaluation refuses the whole attempt with nothing spent, as an action effect's does.
**Records.** Each entry that runs appends `{ everySessionId, counterId, delta, rolled }` to the Attempt Entry's `everySession`, a delta of 0 included, with `rolled` its dice total or `null`.
Its delta is never part of the entry's `changed`, and a folded log sums the rows per counter into `compacted.everySession`.
The persisted key is `everySession`, never `then`, because an object with a `then` key is thenable.
The terms snapshot carries every Every-session Effect whole, so a mid-run edit changes no begun workpiece.

Canonical mapping: `CraftingSystem.iterative.everySession`, `everySessionEntry` and `everySessionFault` (`src/systems/normalize/everySessionEffects.js`), `everySessionPhase` (`src/systems/iterative/everySessionPhase.js`), `AttemptEntry.everySession`, `compacted.everySession`, `ITERATIVE_TERMS_EXTENSION_KEYS` (`src/systems/iterative/iterativeTerms.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/import-export/spec.md

## Session Supply

A Session Supply is the number of Crafting Sessions one character may still spend in one crafting system, stored on the actor per system and replenished by game time, GM adjustments or both, as the system's policy says.
The Sessions screen's source label "GM grants" names the GM-adjustment source.
The policy is `CraftingSystem.iterative.sessionSupply`, `{ mode, start, every, unit, bankLimited, bankLimit }`, emitted only when authored, and an absent policy reads as `mode: 'none'`, which means no limit.
`mode` is `none`, `time`, `gm` or `both`, `unit` is `hours` or `days`, and the defaults are `start: 3`, `every: 8`, `unit: 'hours'`, `bankLimited: true` and `bankLimit: 5`.
A policy with a present field outside its range is kept whole as authored, because coercing it would hand out sessions the GM never granted.
It raises the library issue `iterativeSessionSupplyInvalid`, refuses a new run's start, and leaves an active workpiece its free actions.
A library of version 2 reads as version 3 with no policy, a library of version 3 reads as version 4, and the built library version is 4.
**Bank limit.** The bank limit is the most a character's supply reaches by accrual.
The persisted fields are `bankLimited` and `bankLimit`, and the words "cap" and "capped" name no field.
Lowering `bankLimit`, or turning the limit on above it, never reduces what a character holds.
**Start.** The policy's `start` is the sessions a character holds before any entry is stored, and it is distinct from a Counter Instance's `start`, which is a counter's first value in a recipe.
A changed `start` moves only characters with no entry, and a copy-mode import mints a new system id, so its characters begin from the policy's `start` again.
**Accrual anchor.** The stored `accruedThrough` is the world time the supply has accrued through.
It is an accrual anchor of the World-Time Anchor taxonomy, so a world clock at or behind it freezes accrual, and it never moves backwards.
It is seeded at its first write, by a spend or an adjustment, and never at a read, because a read computes the accrual without persisting it.
A character with no stored anchor reads the **derived anchor**, the earliest `startedAt` of the actor's active iterative runs in that system, and with no such run it begins at the current world time with no backlog.
Under `gm`, a write keeps the later of the stored anchor and the current world time.
**Adjustment.** An adjustment is a signed whole-number delta, which a positive one adds and a negative one removes, and the result is floored at zero and never capped by the bank limit.
The word "grant" survives only in the refusal reasons and the `gm` mode name.
A Session Supply adjustment is distinct from an **Action Adjustment**; GM copy calls only the latter "Adjustments".
A frozen anchor under `time` has no GM remedy, and that remedy is the existing issue 894.
The policy is read live, so a changed `every` or `unit` re-reads the elapsed time under the new period.
**What the player sees.** The Journal's top bar draws, left of the world clock, one Crafting Sessions chip per enabled iterative-mode crafting system whose policy limits sessions, whether or not the character has begun a workpiece in it.
The chip reads "{n} Crafting Sessions", "{n}/{bankLimit} Crafting Sessions" under a bank on game-time accrual, and "Sessions can't be counted" when the policy cannot be read, and it names the system only when two or more show.
Under `time` or `both`, and short of a full bank, it ends "Next in {span}", the time until the next session to the nearest whole day, hour, minute or second.
An empty pool marks the run "No sessions" and disables every action card except a free action, which stays takeable, and an unreadable policy disables them the same way.
Cards re-enable as game time accrues sessions, with no actor write.
Durations in the supply, the chip and a rest use a fixed 24-hour day, because Foundry's time components carry no day length.

Canonical mapping: `CraftingSystem.iterative.sessionSupply`, `normalizeSessionSupply`, `sessionSupplyFault` and `SESSION_SUPPLY_DEFAULTS` (`src/systems/normalize/iterativeSessionSupply.js`), `ITERATIVE_LIBRARY_VERSION` (`src/systems/normalize/iterativeLibrary.js`), `supplyPolicyOf`, `accrue`, `derivedSupplyAnchor`, `spendPatch`, `adjustPatch` and `SESSION_SUPPLY_FLAG_PATH` (`src/systems/iterative/sessionSupply.js`), `iterativeSessionSupplyInvalid` (`src/systems/iterative/iterativeReadiness.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/import-export/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Post-goal Rest

A Post-goal Rest is a step's game-time wait between meeting its success goal and the award of its result group.
It is `Step.iterative.rest`, `{ time: { years, months, days, hours, minutes }, label, description }`, emitted only when its units sum above zero.
Each unit is a non-negative integer, a fractional one is truncated, and `label` and `description` are trimmed strings.
A malformed rest is coerced rather than kept as authored, because it can only lose a wait, so a non-object one or one whose units sum to zero emits no key.
`rest` in code and copy always means a Post-goal Rest, and it never means a game system's short or long rest.
The persisted key is a bare `rest`, so the word needs this entry to stay unambiguous.
The step's Tools are used at the goal, the rest does not hold them, and a Crafting Session cannot shorten it.
**Step state.** An Iterative Step State carries `rest: null | { readyAt }`, where `readyAt` is a world-time second, and a version-2 state reads as version 3 with `rest: null`.
A present `rest` is rebuilt as `{ readyAt }` alone.
`readyAt` is a **commitment deadline** of the World-Time Anchor taxonomy: it is an absolute maturity instant for work in flight, and a world-time rewind never moves it.
A run whose step rests is active, so a change out of `iterative` is refused while one rests.
**Settlement.** The goal's journal records the attempt, uses the Tools and ends with `hold-rest`, which records them on the step; when world time reaches `readyAt`, the active GM's scan sends `settleRest`, which awards the selected group, completes the step, records recipe use and posts the card with no roll.
The rest scan and `worldTimeDueStep` never take one run, because the latter skips iterative steps.
**What the player sees.** A resting step shows a resting verdict with the ready moment and the time left in game time, a "Resting" badge and a step tag, and it shows neither a time-remaining box nor yield chips.
The verdict says sessions cannot speed the rest up, and once the rest is due it reads "is over" until the GM's client settles it.
The rest's name is shown exactly as the GM authored it, never lowercased, and with no name the player sees only "Resting".
Action cards on a resting step read "{name} until {when}", and "Start step" stays hidden.
Cancel is hidden while the rest is pending and returns once it is due, so a player is never held by a settlement that waits on the GM's client.
A rest's wait and the verdict's time left use a fixed 24-hour day.

Canonical mapping: `Step.iterative.rest`, `normalizeStepIterative` and `REST_TIME_UNITS` (`src/models/iterativeStepConfig.js`), `IterativeStepState.rest`, `readIterativeStepState`, `createIterativeStepState` and `pendingRestOf` (`src/systems/iterative/iterativeStepState.js`), `settleRestedStep` (`src/systems/iterative/iterativeRestSettlement.js`), `createIterativeRestScan` and `dueRest` (`src/systems/iterative/iterativeRestScan.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Workpiece

A Workpiece is a Crafting Run whose system is in `iterative` mode, and no record, field or enum is named for it.
Player copy uses it, for instance in the unaffordable-cost refusal, and a mismatched check states that the workpiece is unchanged.
GM copy uses it in the Counters subtitle, in the delete confirmations, which say workpieces in progress are not affected, in the recipe and Crafting Action editors' in-progress notices, in Crafting Settings' run block and its out-of-Iterative warning, and in the multi-step disable dialog.
Those notices count the system's active iterative runs, read from a store-owned memo (`activeIterativeRuns`), and say each workpiece keeps the terms it started with, so an edit applies only to workpieces started after the save.
It is distinct from the alchemy **Workbench**, which holds submitted components rather than a run.
**What the player sees.** The Journal's Active list row reads "Ready" only while an attempt can be taken, counts the focus step's completed sessions, and reads "No sessions" on an empty supply or the rest's name and ready moment while resting.
The Workpiece view is the run detail: the header with "Step N of M" and the next session, one notice, per-step progress, the step browser, the viewed step's card with its counters, results and one card per allowed Crafting Action, Actions taken, This run and guidance.
A card commits on press, so the view offers no primary or pause while a step is worked, and its one notice is ranked recovery, unsupported version, other blockers, the Iterative Attempt notice, then the shipped reward, choice and paused notices.

Canonical mapping: no persisted name; the `IterativeCostUnaffordable`, `IterativeCheckMismatch`, `IterativeActionNotFound` and `IterativeNotReady` sentences (`FABRICATE.App.Journal.Reason.*` in `lang/en.json`), the `MidRunTitle` and `ActionInProgress` sentences (`FABRICATE.Admin.Manager.*`), `activeIterativeRuns` and `createActiveRunsMemo`

Spec reference: openspec/specs/ui-journal-app/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-system-studio/spec.md

## Workpiece Status

A Workpiece Status is a `CraftingSystem.iterative.statuses[]` entry, `{ id, label, description?, maxStacks }`, that a workpiece holds for a Status Duration or until removed, and UI copy calls it a "Status".
Only an action effect whose `target` is `{ kind: 'status', statusId }` applies or removes it, with `op` `apply` or `remove`.
A status rule, `{ source: 'status', op: 'in' | 'notIn', statusIds }`, tests whether any named status is active, and `@status.<id>` reads its stacks while it is active and 0 otherwise.
**Not the other statuses.** It is never a run or step `status`, the recipe's iterative status (`ITERATIVE_STATUS`), `derivedStatus`, Crafting Browse Status, Workbench Status Mode or `StatusToggle`.
In persisted data it is always `iterative.statuses`, and its modules are named `workpieceStatus*`.
**Status Duration and stacks.** A Status Duration is the number of Crafting Sessions a status lasts, written as the status effect's `amount`, and a blank one lasts until removed.
It is never a recipe's or step's game-time crafting duration, the one a Pre-Craft Duration Preview shows.
It is judged under the `duration` profile, rounded to the nearest integer, and a result below 1 applies nothing.
Stacks count how many times an active status has been applied, up to its `maxStacks`, and they never lengthen its duration.
A re-apply adds one stack up to `maxStacks` and keeps the longer remaining duration, with until removed the longest, and a remove clears every stack.
**Countdown.** After each Crafting Session, the one that ends the step included, every active timed status loses one, and it ends at 0.
A fresh status, one applied in this attempt, skips its first countdown, so a status applied for 3 sessions is still active for the next 3.
A free action counts nothing down, and routing reads the statuses the step's end was judged on, before the countdown.
**Step state.** The Iterative Step State holds the active statuses as `statuses: [{ statusId, remaining, stacks }]` in first-application order, with `remaining: null` until removed.
Each apply, remove or end appends a `statusChanges` row to the Attempt Entry, and a later step starts with the statuses the previous step ended with, as counters carry.
The terms snapshot carries every status whole, so deleting one changes no begun workpiece.

Canonical mapping: `CraftingSystem.iterative.statuses`, `statusesEntry` and `workpieceStatusFault` (`src/systems/normalize/workpieceStatuses.js`), `applyStatusEffect`, `countDownStatuses` and `statusFault` (`src/systems/iterative/workpieceStatusPhase.js`), `statusLibraryRows` and `statusStartBlocks` (`src/systems/iterative/workpieceStatusReadiness.js`), `IterativeStepState.statuses`, `AttemptEntry.statusChanges`, `@status`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/import-export/spec.md

## Start Rule

A Start Rule adds or subtracts an amount on one Counter when a step's start consumes a component.
A component's rules sit in `CraftingSystem.iterative.componentRules`, and an ingredient option's `startingCounterRules` replaces them for that option, even when it is empty.
An amount is a number or a formula whose dice roll once, a rule counts once or per unit used, and a per-unit rule may cap its total after the multiplication.
A step's contributions come only from the components that step's start consumes.
Earlier steps' contributions persist only through the carried counter values and are never re-applied.
A rule on a counter the recipe does not track does nothing, and the value is held to the counter's bounds afterwards.
The GM edits a component's rules on its Starting counters card, and a recipe overrides them on its Ingredients tab.

Canonical mapping: `componentRules` (`src/systems/iterative/iterativeTerms.js`), `Ingredient.startingCounterRules` (`src/models/Ingredient.js`, `src/models/componentStartRules.js`), `ruleSources` (`src/systems/iterative/startContributions.js`), `iterativeStepStart` (`src/systems/iterative/iterativeStepStart.js`)

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Counter Rule

A Counter Rule is a persisted rule `{ source, ... }` that holds or does not against a step's facts.
`source: 'counter'` is `{ counterId, op, value }` and `source: 'sessionCount'` is `{ op, value }`, with `op` one of `>=`, `<=`, `>`, `<` and `=`.
`source: 'previousAction'` is `{ actionIds }` and holds when the previous action is listed.
`source: 'status'` and `source: 'circumstance'` are list rules, `{ op, statusIds }` and `{ op, circumstanceIds }`, with `op` `in` or `notIn` and an absent `op` reading `in`.
A rule that does not parse is kept with only its known keys and holds nothing, so it blocks.
A counter with no value, and `previousAction` with no previous action, also hold nothing, and with no circumstance only `notIn` holds.
Counter Rules appear in availability, effect `when`, Every-session Effect `when`, success and failure rules and **Produced When** lines.

Canonical mapping: `CounterRule`, `counterRuleFault`, `normalizeCounterRule`, `COUNTER_RULE_OPS` and `LIST_RULE_OPS` (`src/systems/normalize/iterativeCounterRule.js`), `evaluateCounterRule` (`src/systems/iterative/counterRule.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Produced When

`producedWhen` is `[{ end: 'success' | 'failure', rules: CounterRule[] }]` on a recipe or step result group, and it is the iterative routing basis.
A line's rules are **Counter Rules** of any of the five sources, `counter`, `sessionCount`, `previousAction`, `status` and `circumstance`, the last two being list rules `{ source, op: 'in' | 'notIn', statusIds | circumstanceIds }` whose absent `op` reads `in`.
It is normalized on recipe and step groups only, salvage and gathering normalizers drop it, and it is emitted only when it holds a line.
In iterative mode the reserved `role: 'failure'` group is selected only by its `producedWhen`, never by its role.
A line that does not parse is kept as authored and raises the blocking `iterativeInvalidEntry`.
An `end: 'success'` line on the failure group raises the warning `iterativeSuccessLineOnFailureGroup`, and a final step with no `end: 'success'` line raises `iterativeFinalStepProducesNothing`.
The recipe editor's Results tab lists each scope's result sets in checked order, marks the failure set, and says a set with no line is never produced.

Canonical mapping: `ResultGroup.producedWhen`, `PRODUCED_WHEN_ENDS`, `normalizeProducedWhen`, `producedWhenLineFault` and `iterativeStepsOf` (`src/models/iterativeStepConfig.js`), `CounterRule` and `counterRuleFault` (`src/systems/normalize/iterativeCounterRule.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/ui-entity-editors/spec.md

## Route (Iterative)

A route's ordinal counts only the lines `producedWhenLineFault` accepts, restarts at each step, and runs across the step's sets in authored order: sets top to bottom, then each set's lines.
It is the authored position, not the order the Preview ladder draws.
A set with no such line has no route, and the Validation tab warns that it is never produced without blocking enabling.

Canonical mapping: `iterativeReadinessInput` (`src/ui/model/iterativeRecipeIssues.js`), `iterativeRecipeReadiness` (`src/ui/svelte/apps/manager/recipe/iterative/iterativeRecipeReadiness.js`)

Spec reference: openspec/specs/ui-entity-editors/spec.md

## Result Macro

A Result Macro is a result's own property macro, the GM-authored script Macro a component result links through `propertyMacroUuid` to rewrite the item it makes before creation.
"Property macro" stays the umbrella for it and the essence property macro (`EssenceDefinition.propertyMacroUuid`), and the GM-facing copy names the iterative block "Result macros".
It is meaningful only on a `component` result, runs only while the system's `features.propertyMacros` is on, and while the feature is off the stored uuid is kept, inert and not validated.
It runs only when its uuid resolves to a `script` Macro with a string command; otherwise it is logged and skipped silently, as an essence property macro is, and only a body that throws raises the `Property macro failed` notification, the item being created either way.
There is one per result and no step-level macro field, by the maintainer's "Reuse per-Result macro" and "One per result" rulings.
**Iterative mode.** An iterative award is a GM-authority execution, so its Result Macros and essence property macros run on the active GM's client, and each receives the step's **Iterative Macro Facts**.
Every award path hands them over: the terminal attempt, a settled **Post-goal Rest** and an award choice picked later.
In iterative mode `checkResult` takes three shapes: the evaluated roll plus `resolutionMeta` for an unrested checked terminal, `{ resolutionMeta }` with no roll keys after a rest or an unchecked terminal, and `null` for a choice settled later.
A macro therefore reads `iterative.check`, never `checkResult.success`, whose missing roll reads `undefined` and looks like failure, and reads `iterative.terminal.kind` for how the step ended, because `resolutionMeta.disposition` reads `success` whenever a group is selected.
**Authoring.** While Property macros is on, the iterative Results tab gives each result set a "Result macros" block with one script-macro drop zone per component result and component choice-group member, never a choice wrapper or a currency or knowledge reward.
The Result macros zone is a **Macro Zone**.
A zone links, replaces or unlinks that result's macro, names a macro that no longer resolves, and refuses a non-script or missing drop with its reason in the row's live region; a result retyped away from component drops its uuid.
While the feature is off the block is absent and links are kept, and in an iterative system the Crafting Settings Property macros sub-line reads "Adds a Result macros section to each recipe, where each item a step makes can run a script macro, using the step’s final counter values." (iterative only, the non-iterative copy is unchanged).
**Preview.** An ended step's dry run draws one note per distinct macro its selected set links, naming the macro, the items it runs on and every labelled counter's final value, hidden ones included, and saying that what it changes depends on the macro; it never runs a macro.
A macro that no longer resolves draws a warning note that it won't run on those items and to relink it under Result macros.
The note shows the macro's current name after a rename.
**Import.** A Result Macro uuid is an external macro reference, collected, reported and remapped on recipe and step result groups, their `alternatives[]` and the flat `results` alias (read only while the owner's `resultGroups` is empty), owned by the recipe, and on a component's salvage results, owned by the component.
The uuid is collected trimmed, as `Result` stores it.
Left uncollected, the uuid would never be remapped and the result would run the wrong macro in the importing world.

Canonical mapping: `Result.propertyMacroUuid`; `resultMacroRuns` (`src/systems/resultMacroTrust.js`); `runResultPropertyMacro` (`src/systems/resultPropertyMacro.js`); `buildPropertyMacroContext` and `iterativeMember` (`src/systems/propertyMacroContext.js`); `collectResultMacroDescriptors` (`src/systems/resultMacroReferences.js`); `macroSlots` and `macroRows` (`src/ui/svelte/apps/manager/recipe/iterative/resultMacroRows.js`); `IterativeResultMacros.svelte`; `previewMacroLines` (`src/ui/svelte/apps/manager/recipe/iterative/preview/previewMacroLines.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-system-studio/spec.md

## Iterative Macro Facts

The Iterative Macro Facts are `context.iterative` of the Property Macro Contract, present only when an iterative step's result group is awarded: `{ counters: { [counterId]: number }, terminal: { kind, attempt, resultGroupId }, check }`.
`counters` holds the step's final counter values, `terminal` is how the step ended, and `check` is the terminal attempt's logged check, cloned whole, `null` when that action rolls no check and carrying a `null` value on a landed check.
They carry no Workpiece Status, Circumstance or Action Adjustment.
Each Result Macro and essence property macro call receives its own copy, so a macro cannot change the run or another macro's view, and facts that cannot be copied skip that one macro with a console warning while the award goes on.
The facts are read from actor flags the owning player can write, so they are bounded first: at most 64 counters whose id matches `[\w-]+` and is no prototype key and whose value is finite, a string `terminal.kind`, a `terminal.attempt` that is a finite number or a numeric string read as its number, and `0` otherwise, a string or `null` `terminal.resultGroupId`, and a `check` over 16,384 serialised characters reads `null`.
They remain player input, so a macro looks a counter up by an id it knows and never builds a returned path from a counter id.

Canonical mapping: `iterativeMacroFacts` (`src/systems/iterative/iterativeMacroContext.js`), read by `iterativeTerminalOperation.js`, `iterativeRestSettlement.js` and `awardChoiceSettle.js`; `iterativeMember` (`src/systems/propertyMacroContext.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Live-Recipe Macro Bound

The Live-Recipe Macro Bound is the exception, for macros, to a begun run keeping its accepted terms: the terms and a pending award choice's member snapshot live on actor flags the owning player can write, while their awards run on the elected GM's client.
A Result Macro read from a run's `termsSnapshot` or a member snapshot runs only when the live recipe, looked up by the recipe's own `id`, links that same uuid on one of its results, so a deleted recipe links none.
A dynamic-DC or additional-dice macro in the accepted crafting check is dropped unless the live system's crafting check links the same uuid under the same field.
The live recipe's `craftingSystemId`, not the terms' own, selects the system whose `propertyMacros` gate, essence property macros and check apply.
The bound is a provenance mark set where a run record is read, so every award built from one inherits it and fails closed; a skipped or dropped macro is never run, logs a console warning and notifies a GM in text naming only live data: once per skipped result macro, and once per run's accepted check for a dropped check macro, which is nulled in place.
A GM who relinks or removes a result's macro while a run of the recipe is active therefore makes that run skip the old macro.
Salvage results read their uuids from live world data and are not affected.

Canonical mapping: `markRunRecord`, `isRunRecord`, `linkedResultMacros`, `resultMacroLinked`, `trustedSystem`, `dropUnlinkedCheckMacros` and `reportSkippedMacro` (`src/systems/resultMacroTrust.js`); the mark is set in `src/systems/runTerms.js` and `awardChoiceSettle.js`

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md

## Legacy Resolution Mode (`mapped` / `tiered`)

They are **not live modes** and have no runtime, editor, or validation branch: they are accepted **only as one-time migration inputs**.
The `1.4.0` hard migration converts persisted/imported `mapped → routedByIngredients` (carried verbatim — mapped routing is byte-identical to `IngredientSet.resultGroupId`, so **no provider is seeded**) and `tiered → routedByCheck` (**no provider seeded** either — the routing basis is now a property of the mode), and for former-`tiered` recipes reconciles routing by renaming each routed `ResultGroup.name` to the `outcome` that mapped to it (fan-in splits the group into per-outcome clones; an orphaned outcome is logged and left as a craft-time misconfiguration; an unrouted group keeps its name; a reserved-keyword outcome drops to the failure path without renaming any group), then **drops `outcomeRouting`**. (Before the routed split this migration seeded `resultSelection.provider` — historically the now-removed `macroOutcome` alias, later `check`; the split drops per-recipe routed providers entirely, and any upgrading world whose earlier pass already wrote a stray provider is reconciled by the one-time routed-split migration — see **Resolution Mode Change (migration-first)** and **Legacy Result-Selection Provider Removal**.)
A normalized `ResultGroup.name` collision that cannot be avoided makes the recipe **unmigratable** — it is removed (with the established startup cleanup passes and a JSON log) rather than cascaded through the live `deleteRecipe`, because a pure JSON-payload migration cannot call the live-document cascade.
A narrow read-time **token** normalizer also maps un-migrated/imported data to a first-class mode — bare `routed → routedByIngredients`, `mapped → routedByIngredients`, `tiered → routedByCheck` (`routed` is no longer a landing/output token, matching the one-time migration's tie/zero default); no legacy routing algorithm is retained.
The migration is pure, idempotent, and version-gated.

Canonical mapping: `migrateLegacyResolutionModes.js` (`1.4.0` in `MigrationRunner`); `_normalizeResolutionMode` in `src/systems/normalize/system.js` token alias

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Legacy Result-Selection Provider Removal (`1.6.0`)

It rewrites `resultSelection.provider` `macroOutcome | rollTableOutcome → check` at the recipe level, on every `steps[].resultSelection`, and on alchemy recipe-level (no-`steps[]`) recipes.
`macroOutcome → check` is lossless (both route by the crafting-check outcome name); `rollTableOutcome → check` is **lossy** — the table-draw mechanism is gone, so `rollTableUuid` is DROPPED and the affected recipes/steps are collected into a recovery-warning payload for manual reconfiguration.
Routed gathering tasks (`gatheringConfig.systems[*].tasks[*]`) lose their now-unsupported per-task `resultSelection`; the stripped tasks join the same payload, which instructs the GM to populate `gatheringCraftingCheck.routed.rollFormula` so routed gathering resolves via the system check formula.
The payload rides the runner's transient-field pattern (mirroring `_migratedCatalystCount`): captured in the summary, surfaced once to the GM, then stripped so it is never persisted.
Pure, idempotent, by-reference, version-gated.

Canonical mapping: `migrateRemoveResultSelectionProviders.js` (`1.6.0` in `MigrationRunner`); recovery notice via `migrationRecoveryPrompt.js` in `src/bootstrap/migrations.js`

Spec reference: openspec/specs/destructive-changes-and-migrations/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Resolution Mode Change (migration-first)

A GM stages the mode on Crafting Settings, and the warning under the option cards runs a pure **dry-run** (`summarizeModeChange` over `classifyModeChange`, no mutation) and reports accurate migrate/delete counts.
Nothing is written until the warning's Save, and no confirm dialog opens.
When nothing will be deleted the copy must not mention deletion (two distinct lang keys: `ResolutionModeChangeContent` vs `ResolutionModeChangeContentDelete`).
It also names what a SURVIVING recipe loses, each in its own paragraph that is omitted when empty: the ingredient sets an alchemy collapse drops (each recipe with its sets, an unnamed set read "Set N") and the recipes that lose their failure set on a move into `progressive`.
The merged system (new mode) is **persisted FIRST**, so recipe migration/validation read the new mode through the in-memory `systems` map, then each recipe is run through `migrateRecipeForModeChange(recipeJSON, fromMode, toMode, system)` per the normative **6×6 migratability matrix** (rows = source, columns = target `simple` / `routedByIngredients` (RI) / `routedByCheck` (RC) / `progressive` / `alchemy` / `iterative`): no target seeds a per-recipe `resultSelection.provider` (retired for the system-level `alchemy.checkMode`, issue 554) — migrating _into_ `alchemy` `clear`s any stale `resultSelection` and collapses a multi-**ingredient-set** recipe to its first set (best-effort, single `console.warn`), while the system-level `alchemy.checkMode` is seeded separately by the startup migration (default `none`); `clear` sets `resultSelection` to `null` for every other target too (a no-op for the routed modes, which never carry one); `carry` verbatim into a structurally-identical target (`RI↔RC`, or alchemy↔routed survival); `reconcile` (a `reconcile: true` flag on `ModeChangeResult`) when a carried/cleared recipe's routing data is stale for the new basis — entering `routedByCheck` from any source, or `RC → RI` or `iterative → RI` — so the recipe survives but is surfaced as a re-authoring validation issue, never silently mis-routed.
**`RI↔RC` never deletes** (`carry`, with `reconcile` for the stale direction).
The `iterative` column deletes nothing: each scope's `resultSelection` clears, each scope keeps its first ingredient set, and each reserved failure group with no `producedWhen` gains the failure line, while `checkOutcomeIds`, `outcomeRouting` and `resultGroupId` stay, unread.
The `iterative` row follows `routedByCheck`'s row, so a recipe with steps, or with more than one ingredient set or success group, is deleted on a move into `simple` or `progressive`, and one with more than one step on a move into `alchemy`.
Migrating into `progressive` drops every reserved `role: 'failure'` group, because that mode has none, so a `[success, failure]` recipe survives the narrowing and persists without the failure group; every other target keeps it.
A recipe is **deleted ONLY** for a per-recipe **structural** constraint of the target mode: narrowing into `simple`/`progressive` (which require **1×1** — exactly one ingredient set and one SUCCESS result group; a reserved `role: 'failure'` group is not counted) from a non-1×1 recipe (a recipe with explicit steps is never 1×1), or moving a multi-step recipe into `alchemy` (no multi-step support).
**System-level gaps never delete or disable** here — they are surfaced by the System Validation aggregator as `blocks:'system'` issues that gate visibility, not deletion.
Migrated recipes persist on structural validity alone (`updateRecipe(..., { allowIncomplete: true })`).
Standard clean-up (runs, learned entries, progressive ordering prefs) applies only to deleted recipes, and a stale-preference sweep runs after every mode change; in alchemy the signature reconciliation (disable colliding recipes) re-runs **only** on mode-into-alchemy.
An edit to an already-`alchemy` system that would introduce a collision is **hard-blocked before persist** (the #99 behavior, `_assertNoAlchemySignatureCollisions`), not reconciled-after — so there is no longer a separate component-list-edit reconcile branch.
Notifications are aggregated (one migrated summary, one deleted-recipes warning when any were deleted) with a single `recipesChanged` emission.
The migration helper is pure and reuses the `_clone` idiom from `migrateLegacyResolutionModes.js` (it no longer seeds an alchemy provider; `_seedProvider` survives only for the recipe editor's per-recipe seeding path, retained but off the mode-change pass).

Canonical mapping: `migrateRecipeForModeChange`/`classifyModeChange` in `src/systems/migrateRecipeForModeChange.js`; `CraftingSystemManager.updateSystem`/`_migrateRecipesForModeChange`/`_assertNoAlchemySignatureCollisions`; `summarizeModeChange` in the same file; `modeChangeWarning` in `src/ui/svelte/apps/manager/crafting-settings/modeChangeWarning.js`, whose rows the staged switch draws on Crafting Settings, written on Save by `adminStore.setResolutionMode` with no confirm dialog after `modeChangeRefusal` in `src/systems/resolutionModeAvailability.js` has refused an unknown mode token; `prepareModeChange`, `modeChangeRunRefusal` and `modeChangeRunsMessage` in `src/systems/manager/resolutionModeChange.js`, which refuse a change across `iterative` while the system has an active run

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md, openspec/specs/recipe-visibility/spec.md

## System Validation

`evaluateSystemValidation(system, { recipes, environments, components })` → `{ issues, counts, blocksSystem }`.
Each issue is `{ kind: 'recipe'|'environment'|'task'|'event'|'salvage'|'system', entityId, entityName, severity: 'critical'|'warning'|'info', blocks: 'enable'|'visibility'|'system'|undefined, code, message, nav: { view, tab? } }`.
It **composes** the existing per-entity readiness evaluators (recipe / environment / salvage / signature) — rebuilding the admin-store **projected** shapes the editors pass (so #431's routed `unroutedResultGroup`/`unproducedOutcomeTier` warnings surface) — and **re-tags** each issue with `kind`/`entityId`/`nav`, then adds the NEW **system-blocker** checks keyed on system fields (each `blocks:'system'`): a `routedByCheck` system with no usable crafting check (unconditional — every recipe in the mode routes by the check, so the blocker holds even with zero recipes, computed with no recipe scan); progressive mode with no progressive check or no component with `difficulty >= 1`; and (subsuming **#99**) any `SignatureValidator.validateSystem` alchemy signature collision.
These system-blockers are **distinct** from #431's per-recipe routed _warnings_ (those stay `severity:'warning'` with no `blocks`).
`blocksSystem` is true iff any issue is `blocks:'system'`.
Pure: no `game`/`ui`/`Hooks`, no store reads, no I/O — reusable from both the synchronous visibility hot-path and the GM overview view.

Canonical mapping: `evaluateSystemValidation`/`computeSystemVisibility` in `src/systems/systemValidation.js`; composes `evaluateRecipeReadiness`/`evaluateEnvironmentReadiness`/`ResolutionModeService.validateSalvage`/`SignatureValidator.validateSystem`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/resolution-modes/spec.md

## Recipe Activation Gate (`enableBlocked`)

The clone is load-bearing rather than defensive, because the signature scan reads only enabled recipes, so scanning the stored disabled recipe would filter the candidate out of its own scan and answer "not blocked" for a recipe the write then refuses.
Projected onto every GM recipe browser row as `enableBlocked`, and NOT derivable from `incomplete` (`validate()` false while `validateStructure()` true): a structurally broken recipe reads `incomplete: false` and still cannot be enabled, and a dangling essence reference, a tag placeholder, an unmet resolution-mode requirement and a signature conflict move it no further.
An iterative recipe's critical readiness issue (`iterativeNotReady`) also makes `enableBlocked` true.
ONE predicate (including `iterativeNotReady`) feeds the row's `Can't enable` pill, the row's `Incomplete` pill, the bulk panel's pre-flight count and the bulk write itself, so no two surfaces can disagree about one recipe.
`Can't enable` and `Incomplete` differ ONLY in whether the recipe is currently off, because the gate runs on a transition INTO the enabled state and an already-enabled recipe is therefore never refused anything.
EXACT for the persistence and completeness blockers.
A LOWER BOUND for the alchemy signature collisions a BATCH creates itself: two selected recipes that collide only with each other both answer "not blocked" against the pre-batch list, while the write enables the first and refuses the second, so a pre-flight count is worded as a lower bound and the post-apply report is the authority.
The recipe editor's enable TOGGLE is gated by a DIFFERENT predicate, `enableToggleBlocked` (`RecipeEditView.svelte`), and the two are INCOMPARABLE — neither bounds the other.
`enableToggleBlocked` is `!enabled && blocksEnable(readiness.issues)`, a FORECAST computed from `evaluateRecipeReadiness` rather than this gate itself, and readiness raises the blocking ids `noName`, `noIngredientSet`, `noResultGroup`, `duplicateAlternative`, `duplicateRequirement`, `missingTaughtRecipe`, `resultDuplicate`, the six `choiceGroup*` ids, `alchemyResultSelection` and `signatureCollision`, and, in an iterative system, each recipe-scoped critical iterative issue, which activation reports as the one `iterativeNotReady`.
It UNDER-reports: readiness does not run `_validateEssenceReferences`, `_validateTagPlaceholders`, `_validateResolutionMode` or `_validateEnabledEssenceReferences`, so a dangling essence reference, a tag placeholder, an unmet resolution-mode requirement or a DISABLED essence reference blocks activation while leaving the editor toggle live, in every resolution mode and not only alchemy (the ONE readiness counterpart to any of these is `alchemyResultSelection`, which independently mirrors alchemy's None/Simple single-success-group rule).
It also OVER-reports: `duplicateAlternative` and `duplicateRequirement` disable the toggle for a recipe this gate accepts, because no activation validator implements duplicate-match detection — a DEFECT tracked by #1067, and this sentence retires with it.
A third divergence, likewise an UNDER-report, is a DEFECT rather than design: readiness receives signature conflicts precomputed by `adminStore.getRecipeSignatureConflicts`, which substitutes the live draft into the enabled-scoped `SignatureValidator.validateSystem` WITHOUT forcing `enabled: true`, so — because `enableToggleBlocked` is consulted only while the recipe is off — the draft is filtered out of its own scan and the collision branch never reaches the toggle, the same self-exclusion the `enabled: true` clone above exists to prevent; tracked by #1066, and this sentence retires with it.

Canonical mapping: `RecipeManager.canActivateRecipe` over `_validateRecipeForActivation`; `RecipeActivationError`; `enableBlocked` on the GM recipe row projection in `adminStore`; `countBlockedRecipeEnables` in `src/ui/model/recipeBulkEditModel.js`; `enableToggleBlocked` in `src/ui/svelte/apps/manager/RecipeEditView.svelte` (the editor's enable-TOGGLE gate, a DIFFERENT predicate)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-entity-editors/spec.md

## System Visibility Gate (two-tier)

It **never mutates any entity's stored `enabled` flag** (hiding is computed and **auto-restores** the moment the gap is fixed).
`computeSystemVisibility(system, { recipes, environments, components })` → `{ blocksSystem, hiddenEntityIds }` is the lightweight hot-path read (no localized messages / full overview rebuild).
**Tier 1 (system):** a `blocks:'system'` issue means the system exposes **NO** recipes to non-GM users in any list mode and the crafting guard rejects every craft against it.
**Tier 2 (entity):** otherwise only entities marked `blocks:'visibility'` (or an `enable`-disabled entity) are excluded for non-GM viewers; the rest stays listed/craftable.
**GM bypass:** a GM bypasses BOTH tiers — they must still see and reach a broken system/entity to fix it — gated on `game.user?.isGM` (an explicit bypass branch was added; none existed before).
The decision is computed at most **once per listing call (cached per system)**, not per entity, because listing is a synchronous per-render read.
Wired at `RecipeManager.getAvailableRecipes`, `game.fabricate.getAvailableRecipes`, and the gathering listing chokepoint (keeping the prior gathering `enabled` parity + GM bypass).

Canonical mapping: `computeSystemVisibility` in `src/systems/systemValidation.js`; `RecipeManager.getAvailableRecipes`/`_isSystemBlockedForRecipes`; `game.fabricate.getAvailableRecipes`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## GM System Overview

A separate **system-blocker banner** (a GM-only, full-width `role="note"` callout above the identity card in `SystemEditView`) appears only when `blocksSystem === true`. (Shipped in PR #452.)

Canonical mapping: `SystemOverviewView.svelte`, system-blocker banner in `SystemEditView.svelte` (PR #452)

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/data-models/spec.md

## Environment Selection Mode

Canonical mapping: `GatheringEnvironment.selectionMode`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Task Resolution Mode (retired)

Retired by the `1.38.0` gathering mode election, which reads it to elect its system's mode and then deletes it; a write keeps it only on a slice that stores no system mode, as the election's input.
No task resolves in it, except that a run a released build started before the upgrade with no start snapshot finishes in it while the world is below the election.

Canonical mapping: `GatheringTask.resolutionMode`, `authoredTaskMode` in `src/systems/gatheringTaskModes.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Gathering Resolution Mode

It is distinct from `CraftingSystem.resolutionMode` (recipe) and from the retired per-task `GatheringTask.resolutionMode`, which only the `1.38.0` election and a run started before it still read.
Below the election a system that stores no mode has none: the resolver answers the `none` source, the listing blocks every task with `GATHERING_NOT_UPGRADED`, and the start gate refuses it, never falling back to `d100`.
The election stores each system the mode most of its tasks used, converts a no-roll task in a `d100` system whose awards stay the same, and switches off every other task authored for another mode with `modeSwitchOff`.
The GM changes it on the Gathering settings mode cards; the old `economy.resolutionMode` copy is read by nothing, and the election and every economy write delete it.
It is GM configuration and is not part of the player gathering listing payload.

Canonical mapping: `gatheringConfig.systems[systemId].resolutionMode`, `resolveGatheringResolution` in `src/systems/gatheringResolutionMode.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Simple (gathering)

The mode card's label is Simple; a Simple run that rolls nothing reads No roll in the Journal, and one that rolls reads crafting's Standard (DC) or Standard check.
Simple rolls `gatheringCraftingCheck.simple` only while the check is switched on and that slot is active, a count check or a formula that is not blank; switched on with no formula, it warns and awards with no roll.
A stored run rolls only when its own start snapshot stamped the check on.
Unlike crafting `simple`, whose pass/fail check is mandatory, Simple gathering's check is optional and off unless authored.
A **Failure set** is a result set with `role: 'failure'`: a failed Simple roll or a failed d100 attempt awards it, and only where the failure-result policy permits it.
Like a Simple task's other sets and a Routed task's sets, it may pay a currency as well as components, credited to the gatherer.
The retired per-task `straight` is named Direct.
A task-level `simple` was never a no-roll mode: older builds ran it as `d100`, and the election counts it as `d100`.

Canonical mapping: `gatheringConfig.systems[systemId].resolutionMode: "simple"`, `resolvesWithoutRoll` in `src/systems/gatheringTaskModes.js`, `simpleCheckActive` in `src/systems/gatheringResolutionMode.js`, `src/systems/gatheringSimpleCheck.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Switched-off Task

The task editor's callout, the task library's chip and notice, Validation, the import report and the election notice all read the marker's reason from the same keys.
Switching it on is one store action that refuses a task that does not yet validate under the system's mode.

Canonical mapping: `GatheringTask.modeSwitchOff`, `src/systems/gatheringSwitchOffMarker.js`, `src/ui/svelte/stores/adminGatheringSwitchOnActions.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Result Selection Provider

The two routed crafting modes derive their routing basis from the system **mode**, not a per-recipe provider (see **Routed by Ingredients** → `IngredientSet.resultGroupId` and **Routed by Check** → system routed-check outcome), and carry no `resultSelection`.
Alchemy now routes on the SYSTEM-level `alchemy.checkMode` (`none` | `simple` | `tiered`, issue 554), not a per-recipe provider (see **Alchemy** and **Resolution Mode Change**); `resultSelection` survives only as an un-migrated read fallback that the `1.14.0` migration strips from every alchemy recipe.
The same engine-evaluated check-routing machinery is shared by `routedByCheck` **mode** and alchemy **`tiered`** check-mode — both key on the system's routed crafting-check outcome NAME (explicit `checkOutcomeIds` tier assignment wins).
As of #431 this check routing is **engine-evaluated at craft time** (no longer authoring-only): when the system's routed config carries a `rollFormula`, `CraftingEngine._runRoutedCheck` rolls it (via `runFormulaRouted`) and the final (post-step) tier NAME drives routing through `ResultGroup.checkOutcomeIds` (else name fallback); a usable routed check requires `routed.rollFormula`, and with no routed `rollFormula` there is no routed check path (the deprecated macro/builtIn routed resolution has been removed).
The **unrouted-tier diagnostic** (`ResolutionModeService._routeByTierAssignment`): when the routed outcome resolves to an authored success tier **and the recipe opts into tier routing** (at least one group declares `checkOutcomeIds`) but no group lists THAT tier's id, resolution surfaces a distinct `disposition:'unrouted-tier'` (empty groups) rather than silently falling through to name matching — disambiguating it from generic `misconfiguration`.
A purely name-routed recipe (no group declares any `checkOutcomeIds`), or an outcome that resolves no success tier, still falls back to outcome-name matching.
**Check-mode authoring safety (#431):** two non-blocking recipe-readiness _warnings_ (`recipeReadiness.collectRoutedCheckIssues`, fired only when `routingProvider === 'check'` — now **derived from the system mode**: `routedByCheck → 'check'`, `routedByIngredients → 'ingredientSet'`, with alchemy deriving `'check'` only in its `tiered` check-mode) flag a check-mode result group assigned no valid outcome tier (`unroutedResultGroup`) and an authored success tier no group produces (`unproducedOutcomeTier`, the backstop for the craft-time `unrouted-tier`), **but only for steps that use tier routing, meaning MULTIPLE result groups or any group listing a tier id** — a single-result-group step in which no group lists a tier id routes on the routed-by-check success/failure exemption and raises neither warning (a single group listing one of two tiers is therefore no longer exempt: it raises `unproducedOutcomeTier`, because the engine aborts the unlisted tier as `unrouted-tier`); each surviving warning carries a paired checklist entry and `target:'results'` deep link; and deleting a routed outcome tier strips its now-dangling id from every recipe's `ResultGroup.checkOutcomeIds` on save (`adminStore.saveCraftingCheckRouted` → `_stripDeletedRoutedTierIds`) with a GM notification of the count of result groups changed.
Gathering routed tasks carry **no** per-task result-selection provider: routed gathering is **system-check-formula only**, resolving via `gatheringCraftingCheck.routed.rollFormula` → outcome tier → result-group name match.

Canonical mapping: `resultSelection.provider`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Failure Outcome

Absence means default feedback; authored values may be text or macro outcomes.
Invalid failure-outcome configuration is task misconfiguration, not a terminal player failure outcome.
It is **emitted by all THREE gathering-task rebuilds** — both library whitelist normalizers AND the engine-facing `_libraryTaskToRuntimeTask`, which is the object `_applyFailureFeedback` reads — where before issue 1098 it was emitted by none, so a GM-authored value was dropped on save and unread at roll time alike; the Checks Studio gathering On-failure section cross-references it read-only.
Distinct from **Failure Result Policy**, which answers whether a failed check PRODUCES an item at all: this one owns the text/macro feedback and nothing else.

Canonical mapping: `GatheringTask.failureOutcome`, `SpecialOutcome`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Reserved Failure Keyword

The canonical set spans three families: **fail** (`fail`, `failed`, `failure`, `f`), **miss** (`miss`, `missed`, `m`, `nothing`, `none`, `whiff`, `whiffed`), and **hazard** (`hazard`, `danger`, `complication`, `trap`, `oops`).
The hazard family now takes the failure path at runtime (it is no longer a tolerated-but-inert alias).
The **same single shared keyword set** drives `routedByCheck` mode's failure routing in crafting (and alchemy `tiered` check mode) and the routed-gathering equivalent (system-check-formula tier names), so the set must not be forked; a reserved keyword is also forbidden as a `ResultGroup.name` under `routedByCheck` mode and alchemy `tiered` check mode.
`fail` remains the preferred authored keyword for new content.
Distinct from **Failure Result Policy** and from an outcome TIER whose `success` is false: this is a tier-NAME convention, whereas the policy is what makes a failure-marked tier assignable at all.

Canonical mapping: `FAIL_KEYWORDS`/`MISS_KEYWORDS`/`HAZARD_KEYWORDS` + `isReservedRoutedName`/`normalizeRoutedName`/`isFailKeyword`/`isMissKeyword` in `src/utils/routedOutcomeKeywords.js` (the single source of truth); consumed by `Recipe.js` (via `isReservedRoutedName`) and wrapped as `_isFailKeyword`/`_isMissKeyword` in `ResolutionModeService`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Failure Result Policy

A newly-created system defaults to `perRecord`; an absent or unrecognized value normalizes to `perRecord` on read (the **Tool-Breakage Authority** precedent); and the `1.25.0` migration seeds `never` onto every check that already exists, so no upgraded world changes behaviour.
It **SELECTS an authored failure output and never fabricates one**, so `always` on a record authoring none produces nothing — which is why `perRecord` and `always` share ONE runtime predicate and differ as GM-facing declarations of intent rather than as a second branch.
It is orthogonal to the failure CONSUMPTION axis (`recipes-and-steps` §Failure Consumption and Failure-Result Policy), which answers whether a failed attempt consumes; gathering carries the produce axis and no consume axis, and **Failure Outcome** continues to own its text/macro feedback through `_applyFailureFeedback`.
Its reach is bounded by what each mode's model can express: real on crafting `simple` and `alchemy simple` and on salvage `simple` (the reserved `role: 'failure'` group, selected BY ROLE and never by index — the retain-one clamp guarantees index 0 is the SUCCESS group); real on crafting `routedByCheck` and salvage `routed`, where — and only where — the policy permits, failure-marked outcome tiers become assignable in the recipe result-authoring UI and route with a `disposition: 'failure'`; inert on `routedByIngredients` and `progressive`, which have no tier to mark; and on gathering it applies in Routed by check, in Simple when its check rolls, and in d100, whose failed attempt awards the task's Failure set; Progressive has no failure result to produce.
On a single-step crafting `simple` or `alchemy simple` recipe the opt-in is the PRESENCE of its `role: 'failure'` group: the editor adds it empty and removes it, with its results, through the "Award results on a failed check" toggle, and never synthesizes it, so an edit to the success set cannot create it (a step of a multi-step recipe has no toggle, issue 2523).
Under `never` that toggle is disabled while the group is absent and still removes a group already present, which stays drawn with a note that it awards nothing; an empty failure group draws an "Optional" note rather than a "Nothing produced" warning.
**The policy therefore gates AUTHORING as well as resolution** — the tier picker, the readiness validator and the routing all read the same policy-conditional set.
Distinct from the **Reserved Failure Keyword**, a tier-NAME convention, and from an outcome TIER whose `success` is false: the policy is what makes the latter assignable.
Gathering's spend axis sits beside it on `gatheringCraftingCheck`: **Failure Stamina** (`failureStamina`, `full` | `half` | `none`) and **Failure Node Depletion** (`failureDepletesNode`) say what a failed attempt still spends, read from the run's start snapshot, absent reading as `full` and `true`.
A refund is figured from **Charged Stamina** (`charged`), what really left the pool at start, which a short pool makes less than the task's cost (`spent`).
The **Terminal Settlement** is an attempt's one signed stamina write and at most one node unit, settled on its final status by the failure policy and its fired triggers.
A **Pool Write Key** is the `poolWriteKey` a versioned run's keyed pool write stores in the same document update as the value, with `poolWriteSeq` (how many keyed writes the pool has taken) and `poolWriteChange` (what the write moved), so a reread tells a landed write from one that never ran.
Distinct from an execution-journal effect's applied state and from the prefix rule of applied effects: the key lives on the pool, never on the journal.
Every other writer, regeneration, a GM set, respawn and restock included, leaves the three fields as stored.

Canonical mapping: `CraftingSystem.craftingCheck.failureResultPolicy` (and the salvage/gathering siblings); `CraftingSystemManager._normalizeFailureResultPolicy`, `normalizeFailureResultPolicy` in `src/utils/failureResultPolicy.js`; `CraftingEngine._produceCraftingFailureResults` / `_isFailureAwardDisposition`; `CraftingEngine._resolveSalvageResultGroups(…, disposition)`; `ResolutionModeService._resolveRoutedTierId`; `GatheringEngine._terminalSideEffectPlan` / `_commitTerminalSideEffects`; `gatheringPoolWriteKey.js`, whose keyed writes the seams `refundGatheringStamina` and `restoreGatheringNode` make for the effects `refund` and `nodeRestore`; `routedSuccessTierOptions` / `routedOutcomeTierOptions` / `routedTierOptionsForPolicy`; `migrateSeedFailureResultPolicy`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Complication

It names what goes wrong, how severe it is, whether the player is told, which activities it applies to, the conditions that fire it, and two optional effects: a dice expression rolled to chat and a script Macro.
It is persisted TOP-LEVEL on the component beside `difficulty` and deliberately NOT under `salvage`, because the concern spans all three activities and `salvage` is one activity's sub-record — and because `salvage` is only valid when the salvage feature is on, which a crafting-output complication must not depend on.
Its conditions read the six stage buckets a progressive award produces (`full`, `partial`, `met`, `halted`, `unreached`, `skipped`), it fires AT MOST ONCE per component per resolution, and it is strictly DOWNSTREAM of the award: it never influences what was granted.
`met` is a step that gathering's "highest step only" covered but did not grant; no condition reads it, and in gathering it causes no complication of any kind.
`visibility: 'gmOnly'` is a **disclosure** guarantee across every Fabricate surface and NOT a confidentiality one — `craftingSystems` is a world setting and replicates unfiltered, and the GM-only chat card does not narrow that: Foundry broadcasts a whispered `ChatMessage` in full to every client and `visible` is presentational only, exactly as it is for core's own Private GM Roll.
So a GM authoring a secret must understand the limit.
**`Complication.severity` (`minor` | `major` | `severe`) is a NARRATIVE-GRAVITY axis and is distinct from the two existing `severity` fields**: the System Validation report's `critical` | `warning` | `info` authoring diagnostics, and the startup notice channel's `warn` | `info`.
It must never be projected through a generic severity helper shared with either.
Distinct from a **Gathering Event** (next row), and distinct from the `complication` token in the four reserved routed failure-keyword sets, which governs result-group NAME matching only and is untouched: GM-facing copy therefore says "component complication" in full.
Complications on the salvaged or crafted SOURCE component are a separate, deferred concern (issue 1287).

Canonical mapping: `Component.complications`; `authoredComplications`; `planComplications` / `publicComplications` / `forecastComplications`; `fireComplications` / `gmComplications`; `createComplicationDeliveryWriter` / `routeComplicationDeliveryMessage`; `complicationSummary`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/ui-entity-editors/spec.md

## Gathering Event

A **Complication** is COMPONENT-scoped, attached directly to one component with no composition step, selected by the stage outcome a progressive award produced for that component, and fires across all three activities.
An Event answers "what else happened while you were out there"; a Complication answers "what went wrong with THIS thing".
Neither is a special case of the other, they are never merged, and a system may author both — which is exactly why the two rows sit adjacent: a GM seeing "Event" and "Complication" in one system must be able to tell them apart.
The 1.0.0 hazards-to-events rename moved the gathering vocabulary toward "Event" deliberately, and this feature does not reclaim it.
A **Forced Event** is a library event that a fired gathering trigger's `forceEventId` makes happen on that attempt, skipping its chance.
It joins after the ordinary event selection, outside `eventLimit`, read from the run's start snapshot, and only while that snapshot holds it enabled with its weather and time open; the event rule then reads it as any other.
"Forced event" names this trigger effect only: an environment's composition `forcedEventIds` force-add an event to its set and still leave it to its chance, and a **Forced Outcome** forces a check's disposition, not an event.
No player screen, chat card, response or public hook states that an event was forced; only the actor's stored run marks it `forced` with `roll: null`.
A trigger whose event cannot happen where its check is rolled raises the Checks warning `unreachableForcedEvent` and stays stored.
A **Failure Tie** is one entry of a d100 task's `failureEvents`: on an attempt that failed before its events roll, by the failure rule or a trigger, it forces an event (`forced`) or adds a signed chance from -100 to 100 to it under the system's Modifier mode (`chance`).
Ties are world-side, read on versioned runs only, and never reach a player; the stored run marks a tie-forced event `forcedBy: 'failure'` and keeps a chance tie's signed value as `failureChance`.

Canonical mapping: `GatheringEventDefinition`; `gatheringConfig.events`; `migrateRenameGatheringHazardsToEvents`; forced events: `forceEvents`/`withForcedEvents` in `src/systems/gatheringOutcomeEvents.js`, `withoutForcedMarks` in `src/systems/gatheringEventVisibility.js`, `unreachableForcedEventIds` in `src/ui/svelte/apps/manager/checks/forcedEventReadiness.js`; failure ties: `normalizeFailureEvents` in `src/utils/gatheringFailureEvents.js`, `d100FailureTies`/`tieFailureEvents`/`withFailureForcedEvents` in `src/systems/gatheringFailureEventTies.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md

## Visibility Gate

Canonical mapping: `GatheringVisibilityGate`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Gathering Time Requirement

Absence means immediate resolution during `startAttempt`; presence means a timed active `waitingTime` run that completes after world time reaches the derived gate.

Canonical mapping: `GatheringTask.timeRequirement`, `GatheringRun.timeGate`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Global Current Condition

Written by `setConditions`, `setWeather` and `setTimeOfDay`; a system with no persisted `conditions` block inherits it directly.
It never gates on its own: composition reads the owning system's current.

Canonical mapping: `gatheringConfig.conditions`; `GatheringRichStateService.setConditions`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## System Current Condition

A system whose options do not offer a newly set global tag keeps its current unchanged.
The public `updateGatheringConditions({ environmentId, conditions })` branch writes an `environment.conditions` value that composition overwrites with this one, so it is inert.

Canonical mapping: `gatheringConfig.systems[systemId].conditions[kind].current`; `GatheringRichStateService.composeEnvironment`, `buildListingMetadata`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Required Tool Display State

A tool is `damaged` when the only matching items carry `flags.fabricate.toolBroken === true`, or when no working item matches and the actor holds the tool's `onBreak.replaceWith` broken-variant target: either an item matching the Component identified by `replacementTarget: { type: "component", componentId }` (with legacy `replacementComponentId` read forward as that form), or an item whose live/source UUID references include the direct-Item `replacementTarget: { type: "item", itemUuid }`.
Holding both the working tool and a broken variant yields `present` (working-item precedence).
The `flagBroken` on-break action that sets `toolBroken` also appends a localized `" (broken)"` suffix to the owned item's display name (display-only; applied idempotently — never double-appended and never appended to an item already `toolBroken`-flagged; not auto-cleared by Fabricate).
The flag (not the name) stays the authoritative gate disqualifier, so this rename does not change classification on its own; but a managed component matched purely by name (no `registeredItemUuid`/fallback ids) stops matching its component once renamed, so a GM clearing the flag must also restore the original name to regain `damaged`-tier recognition.
This classification is **display-only**: it never relaxes the start-attempt tool gate, so an actor holding only the broken variant still fails attempt validation and the attempt stays blocked with `TOOL_BLOCKED`.

Canonical mapping: `classifyGatheringToolStates()` in `src/gatheringToolRuntime.js`; tool-state label `FABRICATE.App.Gathering.Detail.ToolState.damaged` = "Broken" in `lang/en.json`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Ingredient Display State

The essence variant reports `delivered`/`owned` in place of `have`, because an essence requirement is amount-based and not net of the consumption plan (issue 917) — the same rule the set's `essencePool.requirements` follow.
On every other variant `have` is re-derived by re-matching `availableItems` against the chosen option (`matchesItem` + `readStackQuantity`), NOT read from the solver's own plan/ledger, so it can diverge from what the plan actually reserves.
`hasChoice`/`choiceCount` are NOT produced by the state builder: `evaluateCraftability` tags them on afterward from the sibling `ingredientChoices` build, keyed by `groupId`.

Canonical mapping: `buildIngredientState()` / `buildEssenceIngredientState()` in `src/systems/recipeDisplayStates.js`, delegated through `RecipeManager._buildIngredientStates()` (`src/systems/RecipeManager.js`); `hasChoice`/`choiceCount` tagged by `evaluateCraftability()` from `_buildIngredientChoices()`'s output

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipes-and-steps/spec.md, issue #917

## No-Image Sentinel

The SAME literal is `resolveComponentImg`'s fallback for an unresolvable component — `GENERIC_ITEM_IMG` in `recipeDisplayStates.js`, `FALLBACK_COMPONENT_IMG` in `RecipeManager.js`, split across files by #1702 but each carrying a one-line comment naming the other.
The two MUST stay byte-equal: `resolveIngredientVisual`'s component branch composes them as `materialImg(componentImg(...))`, so an unresolvable component resolves to the fallback literal, which `materialImg` then recognises as the sentinel and nulls out — drift between the two constants would make the tile draw a literal bag icon instead of its glyph.
Pinned behaviourally, not by string comparison, in `tests/systems/recipe-display-states.test.js`.

Canonical mapping: `materialImg()`, `GENERIC_ITEM_IMG` (`src/systems/recipeDisplayStates.js`); `FALLBACK_COMPONENT_IMG`, `resolveComponentImg()` (`src/systems/RecipeManager.js`)

Spec reference: openspec/specs/ui-crafting-app/spec.md

## Inventory Broken Verdict

It answers **usability, not salvageability**, and deliberately does **NOT** gate the salvage surface — a broken salvageable tool is still salvageable, and recycling it is the most useful thing left to do with it.
It reads **TWO** sources, because brokenness has two: (1) the persisted past fact `flags.fabricate.toolBroken` — mode- and authority-agnostic, read through the shared `gatheringToolRuntime.isToolBroken`, and the source that matters most, since `flagBroken` is the only on-break action that leaves a broken item in an inventory at all (`destroy`/`replaceWith` remove it) and a `breakageChance`/`diceExpression` tool carries the flag with **no usage counter**; and (2) a projection of `limitedUses` usage exhaustion (`timesUsed >= maxUses`), **gated on `toolBreakage.authority !== 'checkDriven'`** — under `checkDriven` the active check decides breakage, per-tool modes are ignored, and their retained usage counters remain unchanged.
Reading source 2 alone renders nearly every visible broken tool intact; reading it ungated inverts the verdict on a usable one.
**Distinct from Required Tool Display State**, which answers a different question on a different surface and must not be collapsed into it: that one is per-tool-across-all-matching-items (any non-broken match ⇒ `present`) and adds a `replaceWith` broken-variant tier but projects **no** exhaustion; this one is computed from the row's single representative item and does project exhaustion.
Both are display-only and neither relaxes any engine gate.

Canonical mapping: `broken` in `InventoryListingBuilder._isToolBroken`; `isToolBroken` (`src/gatheringToolRuntime.js`); `FABRICATE.App.Inventory.Detail.BrokenBanner`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Gathering Evaluator Result

Check results may be neutral value-only results, terminal success/failure results that still retain the numeric value, or diagnostics for provider/configuration problems.
Diagnostics are not terminal player failure outcomes.

Canonical mapping: `GatheringGateAndCheckEvaluator`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Terminal Attempt Resolution

Each entry path supplies its own policy for every stage, built fresh per call rather than shared; a stage answering a refusal ends the pipeline through the shared `refuse` collaborator.
The domain distinguishes four refusal dispositions, not one: **blocked** (the general task-misconfiguration and run-creation-failure response), **cancelled** (an immediate attempt whose interactive roll prompt was dismissed), **cleared** (a matured run discarded with no terminal history written), and **cancelled-run** (a matured run discarded with terminal history written, which shares the word with the immediate disposition but is not it).
A blocked task-misconfiguration reason carries `data.errors` (the task-configuration messages) on the start path and `data.diagnostics` (diagnostic codes and message keys, never raw messages) on the resolution path, and only a GM's client shows either in the refusal notification.
A persistence failure is never a refusal: it is reported as an error on the caller's own result (the matured paths throw and the caller collects the throw; the immediate path refuses only on a thrown write and passes a falsy return through unguarded), so the two failure families stay distinct.
A cancelled outcome can reach the pipeline only on the immediate path: on the matured path the policy throws instead of clearing the run, because a dismissed interactive roll on a timed run never reaches the engine at all (a cross-module invariant in `src/systems/journalRunCommands.js` filters a cancelled check result out beforehand), so the throw exists to fail loudly should that invariant ever break rather than to handle a reachable case.

Canonical mapping: `createGatheringAttemptResolution` (`src/systems/gatheringAttemptResolution.js`), driven by a matured policy (`GatheringEngine._prepareMaturedAttempt` / `_validateMaturedTask` / `_writeMaturedTerminalHistory` / `_commitMaturedTerminal` / `_refuseMaturedAttempt`) and an immediate policy (`_checkTerminalRunCreation` / `_composeRichTerminalHistory` / `_createTerminalRunHistory` / `_refuseImmediateAttempt`), sharing `_resolveTaskOutcome` and `_respondTerminalAttempt`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Environment Validation State

It contains localized summary text, field-addressable errors, a first-invalid target, and an attempt counter used to move focus after failed saves.
Save failures are validation or misconfiguration boundaries: draft edits remain dirty and are not persisted until corrected.

Canonical mapping: `adminStore.environmentValidationState`, `EnvironmentsTab.validationState`

Spec reference: openspec/specs/ui-system-studio/spec.md, issue #179

## Dirty Environment Draft

It is protected by discard confirmation before navigation, replacement by another environment/new/duplicate/system selection, gathering feature disable, or app close.
Declining preserves the dirty draft; accepting intentionally discards it or proceeds with the replacement/close.
Concurrent navigation shares one in-flight discard confirmation.
Persisted environment delete uses delete confirmation instead; unsaved new drafts use discard confirmation because no persisted environment exists to delete.

Canonical mapping: `adminStore.environmentDraftDirty`, `confirmDiscardDirtyEnvironmentDraft()`, `SvelteRecipeManagerApp.close()`

Spec reference: openspec/specs/ui-system-studio/spec.md, issue #179

## Player Gathering Store

It owns selected-actor UI state, `lastGatheringActor` preference writes, listing refresh state, start-in-flight state, `activeRuns`/`history` display state, and `lastResult` terminal feedback state; it delegates listing and attempts to runtime APIs and must not duplicate gathering domain rules or act as a domain service.
Immediate failed terminal attempts rely on runtime/configured failure feedback, so the store does not emit a second generic failure warning.

Canonical mapping: `createGatheringStore()`, `SvelteGatheringApp`, `GatheringAppRoot`

Spec reference: openspec/specs/ui-gathering-app/spec.md, issue #179

## Check Modifier

The library is reduced over an eligible id set under a **COMBINATION RULE** persisted as **`defaultModifierPolicy`**, and the selected contribution reaches the check automatically (issue 1094): there is no placeholder for a GM to author and none to forget.
Since issue 1308 the LIBRARY is a **world** record (`characterLibraries.modifiers`) while the SELECTION stays on the crafting system — crafting, salvage and gathering each select over the SAME library through their own `{defaultModifierPolicy, defaultModifierIds, maxModifierPicks?, highestModifierCount?}` selection, so what a system owns is which entries apply and how they combine, never the entries themselves — and since issue 1117 that library is ALSO the one gathering drop rows and events reference (see **Character Modifier**: the same entries, applied as a percentage-point / multiplicative shift on a d100 chance rather than as an additive term).
A ROLL-SHAPED expression is legal EVERYWHERE, a check included (issue 1118): active sum/over appends it AS DICE to the check formula, while other evaluations pre-roll the selected expression and place its actual total as a benefit when those evaluations activate.
The blocking `modifierRollExpression` issue 1117 raised is RETIRED, because there is nothing left to report about an entry that rolls.
**The SYSTEM owns both axes outright** (issue 1055): a recipe never overrides the rule, and never substitutes its own eligible set except where the rule itself says so.
**The rule states BOTH how the values reduce AND who selects them, at four values** — `addAll` (sum the system's own `defaultModifierIds`; nobody selects), `highest` (the `highestModifierCount` highest-ranked entries of that same set, one when the count is absent; nobody selects), **`bySubject`** (the record being resolved selects, at authoring time — labelled "By recipe" / "By component" / "By gathering task" from the activity), `playerPicks` (the PLAYER selects, at roll time).
**SELECTION TIME is the distinction the rule name carries and no separate field records**: `bySubject` and `playerPicks` are the two _selecting_ rules (`policyDefersSelection`), differing only in who is asked and when — which is why `bySubject` is a first-class rule and not a delegation of authority (a subject chooses WHICH modifiers apply, never HOW they combine), and why only `playerPicks` ever prompts (by roll time a `bySubject` selection is already made and stored, so prompting would re-ask an answered question).
The pre-1095 spelling `byRecipe` is a legacy READ alias accepted by `normalizeModifierPolicy` and NEVER re-emitted; the `1.22.0` migration rewrites it.
**The SUBJECT's pick** — `Recipe.craftingModifier.modifierIds` on crafting, `Component.salvage.checkModifierIds` on salvage, `GatheringTask.checkModifierIds` on gathering (see **Modifier Pick Subject**) — is consulted **only** under `bySubject`; under the other three rules a stored pick sits on disk unread — a real behaviour change from the pre-1055 resolver, which preferred a recipe's own set under every rule.
An AUTHORED EMPTY pick (`[]`) is a real pick under `bySubject` — zero eligible modifiers, so nothing is added to the roll — distinct from an absent one, which inherits; the two are told apart by `Array.isArray` at the point of authoring, never by the filtered array's length.
A legacy recipe-level `policy` key is never consulted (`resolveModifierPolicy` reads only the system field), is dropped by `Recipe._normalizeCraftingModifier` on read, and is left on disk by migration until then.
**`maxModifierPicks`**, carried by each activity check independently, bounds the two selecting rules and is inert under the other two: a positive integer, or ABSENT meaning UNLIMITED (`Infinity` at `resolveMaxModifierPicks`, the single point that decides what absence means, so a check never asked the question cannot silently acquire a bound that truncates subject picks already on disk).
**`highestModifierCount`**, carried the same way, is how many entries `highest` keeps: stored only as a whole number of at least 2, read as 1 when absent or invalid at `resolveHighestModifierCount`, never read by the two selecting rules, and kept apart from `maxModifierPicks` so switching rule never turns one into the other.
It is a property of those two rules, not an orthogonal axis over them — it names no new party and bounds one already named by the rule — and it is stored system-wide regardless of the current rule so flipping between them does not destroy it.
**The two RANKING rules, `highest` and `playerPicks` on every non-interactive path, classify and order entries deterministically**, so no hidden roll is spent to find a winner.
Finite magnitude averages rank first by value, including negative values, and transformed quantities fill any remaining capacity in eligible order.
Expressions with `cs`, `cf`, `even`, `odd`, `df`, `sf` or `ms` on a die or a pool, with a comparator, a bare target or neither, transform their dice totals and therefore have no comparable approximate average.
Magnitude-preserving die modifiers such as `x`, `r` and `min` retain a magnitude approximation.
Classification never blocks an entry: blocking stays with a bounds fault, an empty or unreducible expression, or a fragment that cannot roll.
Blocked entries rank last and contribute nothing, so their zero placeholder cannot outrank a valid negative magnitude.
Selected rolling entries keep their dice expression through ranking; active sum/over appends it AS DICE, so ranking never pays an average in place of a roll.
The average is exact for arithmetic, plain dice and keep/drop dice (order statistics), and an explicit approximation for a `min`/`max` around a die and for a pool's members.
It RANKS and never PAYS.
**Both selecting rules SUM what was picked**, so a cap of 1 reproduces the historical single-pick behaviour exactly; under `bySubject` the cap TRUNCATES the resolved list (first N in authored order, enforced at `resolveEligibleModifierIds` and not only at the picker, so lowering it neither over-rolls nor deletes a subject's stored picks), while under `playerPicks` the eligible list is the full menu OFFERED and the cap bounds the player's selection from it.
`addAll`, `highest` and `bySubject` select **deterministically**; under active sum/over the contribution is **APPENDED** **before** the formula reaches Foundry's `Roll`, as ONE flavoured `+ N[Modifiers]` term carrying the FLAT sum plus one `+ (…)[Modifiers]` term per ROLLING entry in eligible order (the flat term leads, so a library with no dice emits the byte-identical formula it always did; one term per rolling entry keeps the dice attributable and contains a refused fragment to its own entry).
The flat term uses the same `appendToolBonusTerms` emit that applies tool bonuses — sign-aware (`Constant` is unsigned, so the `sign` + `Math.abs` split is required), label-sanitized, SKIPPED at a value of 0, and formatted decimal-safe so an exponent-notation or non-finite value skips the term rather than emitting something the grammar cannot parse.
A rolling fragment is ALWAYS parenthesised before its flavour is attached, because an authored expression may carry its own (`1d4[fire][Modifiers]` is a syntax error on 14.365 where `(1d4[fire])[Modifiers]` rolls), and each assembled fragment is rolled maximized to prove it can evaluate so a refusal blocks THAT ENTRY alone rather than throwing inside the main `new Roll(...)` as a rolled, therefore consuming, failure.
The `[Modifiers]` label is a fixed ASCII literal and deliberately NOT localized, because `parsePlainDiceGroups` tokenizes on flavour brackets and a localized label containing a `\d*d\d+` token would be read as a phantom crit-eligible die group.
Both paths build the context through the one shared `buildCheckModifierContext(system, activity, subject)`, so the eval path (`checkRoll.js` `evaluateCheckRoll`) and the display path (`resolveCheckFormulaDisplay`) cannot disagree, and a missing/failed expression contributes 0, never NaN.
The `activity` argument is load-bearing: the library is shared but the SELECTION is not, so an arity-2 call resolves one activity's formula against another's rule.
`playerPicks` is the one rule deferred to roll time: the engine builds a choice descriptor (`{modifiers: [{id,label,icon,value,formula,average,display}], maxPicks, defaultSelectedIds, defaultSelectedId}`, where a rolling option carries `value: null`, the exact clamped roll `formula`, an `average` of `null` when transformed, and a `display` chip showing what it will ROLL) only when the call is interactive AND the active mode carries an authored (post-shim) roll formula AND the rule is `playerPicks` AND at least two modifiers are eligible, and the deferred slot renders in the interactive roll prompt as a radio group at `maxPicks === 1` or a capped checkbox group above it, whose picks SUM into the appended term before the advantage transform, the situational-bonus append, and `Roll`.
The pre-selection is the **best legal selection**: finite magnitude averages first by value, then transformed quantities in eligible order until `maxPicks` is full.
Simply confirming the prompt reproduces the deterministic contribution exactly.
Every other case falls back to that same best legal selection (`highest` at a cap of 1, everything when unbounded).
Those cases include a non-interactive/API/macro/headless craft, an unauthored formula, fewer than two eligible modifiers, and a prompt confirmed without a selection.
The contribution is always resolved.
Selected output stays in eligible order, and an unbounded selection includes every eligible entry.
The prompt's own cap is a UI affordance re-imposed by `evaluateCheckRoll`, never the invariant.
The pre-roll prompt itemises resolved contributions as chips beside a formula that omits their terms; a deferred `playerPicks` choice and any entered situational bonus join the posted roll only after submission.
On a direct runner the formula ends in a neutral `+ (modifier)[Modifiers]` slot for that deferred choice; a versioned Journal prompt shows its prepared formula without the slot or any flavour label and offers the choice beneath it.
The posted roll, chat flavor and run journal then carry the chosen contribution and labels.
The prompt renders in Fabricate's shared modal chrome, the `Modal` component, mounted by `rollPromptHost.js` over the Fabricate window the roll was started from (the one its starting control recorded, else the one holding focus or, when focus is nowhere, the one under the pointer), or otherwise on a themed standalone layer, and unmounted on every exit, including its host window closing.
For a versioned Journal check, the issuing GM captures the JSON-safe modifier context and permitted choice with the private prepared evaluation before showing the prompt.
The entitled prompt displays applied entries from that snapshot, or offers the deferred choice; later library or actor-data edits cannot change the prepared contribution.
The world authority ledger carries only safe token coordination, while the prepared evaluation and cached recipient-specific reply stay in the issuing authority instance and disappear on consume, release or expiry.
Placement keeps **source** (`tool`, `library`, `situational`, or `advantage`) separate from **form** (scalar or rolling expression): eligibility, selection, actor resolution and bounds happen first, then the same plan sends benefits to the formula, target, threshold or pool according to the evaluation.
For sum/under, a positive benefit raises the target; for count, a positive pool benefit raises the pool while a threshold benefit changes the threshold in the direction that helps the check, retaining signed and fractional totals until the count-mode integer policy is defined by its behavior child.
An authored Advantage Rule decides how Advantage and Disadvantage reach the roll: `keep` mutates the constructed `Roll`'s own first dice-group `Die` term rather than any string, `bonus` appends or pre-rolls a separate expression, and a count check moves `poolDelta` by `±countDice` whatever `modifierDestination` says; an average can rank a library entry but never supplies its benefit.
Outside sum/over, unresolved rolling contributions evaluate once after confirmation; evaluated dice-bearing Tool bonuses retain their actual roll and are not rerolled.
Under sum/over a dice-bearing Tool bonus appends only its numeric result, as before, and adds no roll evidence.
An invalid situational contribution or ordinary Tool evaluation failure contributes zero, while a valid library pre-roll failure aborts before the main check roll or message.
A Tool roll-evidence serialization failure aborts check preparation before the main roll uses its numeric bonus.
A reconstruction failure before the main roll likewise aborts preparation.
An entitled handoff reconstructs only after GM execution and answers with a failed chat post without rerolling or rolling back that executed check.
Prepared descriptors keep JSON-safe contributions and roll evidence, and execution uses that snapshot rather than current configuration.
The main check total and dice groups exclude separately evaluated modifiers; their ordered `{ source, label, expression, total, destination }` evidence appears only on an executed result and is withheld from a secret requester.
When an interactive check with pre-rolls posts, one chat message carries the main roll first and the pre-rolls after it under the same visibility mode, with the main total as its content; an entitled non-secret handoff retains serialized pre-rolls beside the existing main serialized roll, and reconstruction never evaluates them again.
**The `@craftingmod` placeholder is RETIRED** (issue 1094): the `1.21.0` migration strips it from every stored roll formula, and `stripRetiredModifierPlaceholder` removes any survivor at roll time and inside the usability readers, deciding a NON-ADDITIVE placement positionally rather than by `Roll.validate` — which ACCEPTS `max(, 2)` and would roll `-Infinity`.
**`min` / `max` clamp ONE entry's contribution**, and a bound means the same thing under every rule: the resolved value for a flat expression, and the ROLLED result for a rolling one, the latter expressed IN THE FORMULA as `min(max((1d8), -1), 6)` — one roll, dice still visible on the card, and a maximum of +6 meaning exactly that.
Verified against the shipped 14.365 dice stack (`CONFIG.Dice.functions` is `{}` so `min`/`max` reach `Math.min`/`Math.max`, `FunctionTerm` evaluates a dice argument rather than stringifying it, and `FunctionTerm#dice` bubbles the inner die into `Roll#dice`), recorded in `tests/helpers/recordedModifierRollShapes.js`.
Both are absence-preserving exactly as `maxModifierPicks` is (only a FINITE number is attached, and `null` / `''` / `[]` are guarded explicitly because `Number()` reads all three as `0` and `0` is a real bound); absence means unbounded on that side.
An authored `min > max` is preserved verbatim rather than reordered, is the BLOCKING readiness issue `modifierBoundsInverted`, and makes that entry contribute exactly 0 until it is repaired — deliberately the same refuse posture `INVALID_CHARACTER_MODIFIER_BOUNDS` already takes for gathering drop modifiers.
**CRAFTING and SALVAGE build a choice** under `playerPicks`, through the one shared `_buildInteractiveModifierChoice`; **GATHERING builds its own** in `prepareGatheringModifiers`, for every formula-rolled run but a blind one, which rolls the deterministic best-legal-selection, and its `d100` mode rolls no formula, so a selection kept there is harmless and raises nothing — the d100 against each drop's chance IS that mode's check, and the selection applies again in a formula-rolled mode.

**The Applied Modifier** is what the library modifiers a roll used moved it by, benefit-signed: the selection's flat sum plus each rolled library term, with Tools, the situational bonus and advantage left out.
It is one number for the whole roll, not one of the chosen entries that `appliedModifierIds` lists.
Under sum/over a rolled term is read off the evaluated roll, located by index after the authored formula's own terms, so an authored `[Modifiers]` label leaves it absent rather than guessed; under any other destination it is the settled library pre-roll, and a count check has none.
Only a gathering check computes it, as a GM-only trigger fact (see **Check Margin**).

Canonical mapping: `checkModifierResolver.js` (`isRollExpression`, `classifyModifierExpression`, `resolveCheckModifierContribution`, `resolveSelectedCheckModifiers`, `resolveEligibleModifierIds`, `partitionPickedModifierIds`, `resolveMaxModifierPicks`, `resolveHighestModifierCount`, `resolveModifierBounds`, `clampModifierValue`, `policyDefersSelection`, `appendResolvedCheckModifier`, `resolvedLibraryContributions`, `appendPlannedLibraryTerms`, `buildCheckModifierContext`, `buildCheckModifierChoice`, `normalizeModifierPolicy`, `MODIFIER_POLICIES`, `resolveActiveSalvageCheckFormula`, `resolveActiveGatheringCheckFormula`), `checkModifierRouter.js` (`planModifierPlacement`, `settlePlacement`, `SUM_OVER_EVALUATION`), `checkModifierRolls.js` (`resolveModifierPreRolls`, `postBundledCheckRoll`), `checkRollDecision.js` (`resolveCheckDecision`), `CraftingSystem.modifiers`, `craftingCheck` / `salvageCraftingCheck` / `gatheringCraftingCheck` `.defaultModifierPolicy` / `.defaultModifierIds` / `.maxModifierPicks` / `.highestModifierCount`, `Recipe.craftingModifier`, `Component.salvage.checkModifierIds`, `GatheringTask.checkModifierIds`, `normalizeModifierLibrary` in `src/systems/modifierLibrary.js`, `CraftingSystemManager._normalizeCheckModifierSelection` / `._characterLibraryBasis`, `normalizeCheckModifierSelection` in `src/systems/normalize/craftingCheck.js`, `resolveModifierLibrary` in `src/systems/characterLibraries.js`, `src/utils/checkModifierPicks.js`, `src/migration/migrateSystemCheckModifierCatalogue.js`, `src/migration/migrateUnifyModifierLibraries.js`, `src/migration/migrateMaxModifierPicks.js`, `CraftingEngine._buildInteractiveModifierChoice`, `prepareGatheringModifiers`, `CraftingListingBuilder`, `toolCheckBonus.js` `appendCheckModifierTerm` / `appendCheckModifierRollTerms`, `src/utils/rollExpressionAverage.js` `reduceRollExpression`, `craftingCheckExpression.js` `stripRetiredModifierPlaceholder`, `src/migration/migrateRetireCraftingModToken.js`, `checkRoll.js` `evaluateCheckRoll` / `postCheckRollHandoff`, `appliedLibraryModifier.js`, `promptCheckRoll` `modifierChoice`, `CraftingModifierCatalogueCard.svelte`, `RecipeOverviewTab.svelte`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-world-scope/spec.md

## Modifier Library

It is authored on exactly ONE surface (System settings › Modifiers, relocating to a World route in the follow-up to issue 1308) and read by every consumer: each of `craftingCheck`, `salvageCraftingCheck` and `gatheringCraftingCheck` decides which entries apply and how they combine through its own selection triple, and every gathering drop row, event and stamina cost references entries by `modifierId`.
**The pairing this row used to carry is RETIRED** (issue 1117): it named a "Check Modifier Catalogue" against a "Gathering Character Modifier" as two libraries told apart by name, and that was the absence of a home rather than a design — the two shapes were near-identical, nothing in the domain distinguished them, and a GM could define Medicine twice as unrelated records that silently disagreed.
**What survives is a distinction of APPLICATION, not of library**: a check appends its eligible entries as ADDITIVE `[Modifiers]` terms on a roll formula, while a gathering reference applies a percentage-point delta or a multiplicative factor to a d100 drop chance.
Those arithmetics stay incompatible, so an entry is a shared definition and never a shared application, and the SECTIONS keep distinct names for that reason — "Check modifiers" on a Checks route (it authors a selection), "Character modifiers" on a drop row or event (it authors a reference), and plain "Modifiers" on the library itself (it is neither).
**A ROLL-SHAPED expression is legal for BOTH consumers** (issue 1118): a drop row evaluates it and shifts a chance, and a check appends the dice to its roll formula.
`isRollExpression` is therefore a DISPLAY classification and never a gate; the blocking `modifierRollExpression` readiness issue is RETIRED.
The list has moved THREE times: `craftingCheck.checkModifiers` before `1.22.0`, `CraftingSystem.checkModifiers` between `1.22.0` and `1.23.0`, and `CraftingSystem.modifiers` between `1.23.0` and `1.28.0` — the last move being to WORLD scope (issue 1308), because an expression evaluated against the acting character is not a fact about a crafting system and three systems meant three copies of Medicine that could drift apart.
**ABSENT IS NOT EMPTY since that move**: an unwritten world setting reads back as the registered default, so emptiness alone cannot say whether the GM emptied the library or never wrote it, and the store's raw-key-presence predicate (`isSeeded()`) is what makes the difference decidable — see **Valid Id Basis**.
A read RESOLVES the union of the world library and a crafting system's surviving legacy copy, so an unmigrated player or assistant GM still resolves every `modifierId`; that union is bounded by the `1.28.0` migration and is not a permanent read-alias — it is the shipped instance of a **Read Union**.
The UI names it the Modifiers library.

Canonical mapping: `characterLibraries.modifiers`, `normalizeModifierLibrary` in `src/systems/modifierLibrary.js`, `CharacterLibrariesStore`, `resolveModifierLibrary` in `src/systems/characterLibraries.js`, `checkModifierResolver.js` (`isRollExpression`, `classifyModifierExpression`, `buildCheckModifierContext`), `src/utils/rollExpressionAverage.js`, `GatheringRichStateService._systemModifierLibrary`, `SystemEditView.svelte`, `src/migration/migrateSystemCheckModifierCatalogue.js`, `src/migration/migrateUnifyModifierLibraries.js`, `src/migration/migrateCharacterLibrariesToWorldScope.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Modifier Pick Subject

The rule's meaning is activity-independent — "the record being resolved picks, at authoring time" — which is why the token is `bySubject` and only its LABEL varies ("By recipe" / "By component" / "By gathering task").
All three obey ONE authoredness rule: an AUTHORED EMPTY array is a real pick of zero (nothing is appended), an ABSENT one inherits the activity's `defaultModifierIds`, and the two are told apart by `Array.isArray` AT ENTRY rather than by the filtered array's length — so a malformed member cannot flip an authored empty set back to inherit.
All three are truncated to `maxModifierPicks` at the resolver, not only at the picker.
`GatheringTask` alone is normalized by THREE whitelist rebuilds and ALL THREE must emit the key: the two mirrored LIBRARY rebuilds plus the engine-facing `_libraryTaskToRuntimeTask`, whose failure mode is distinct — the pick persists correctly and both library rebuilds agree, but it is never read at roll time, so `bySubject` can be silently and wholly broken on gathering even when the two-rebuild reading is satisfied.
A stored pick is eligible (in the Modifiers library and marked by the check), un-marked (in the library but not marked, so it returns if the check marks it again) or missing (naming no library entry, so nothing returns it).
`partitionPickedModifierIds` is the one definition of that split, and a missing pick gets its own note because the un-marked note promises a return a deleted modifier cannot make.

Canonical mapping: `src/utils/checkModifierPicks.js`, `Recipe._normalizeCraftingModifier`, `CraftingSystemManager._normalizeSalvage`, `normalizeSalvage` in `src/systems/normalize/salvage.js`, `normalizeStoreTask`, `normalizeLibraryTask` and `projectRuntimeTask` in `src/systems/gatheringTaskNormalizer.js`, `resolveEligibleModifierIds`, `partitionPickedModifierIds`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Recipe Check Tier

A recipe carries NO numeric DC of its own.
It names a tier or it names nothing, and naming nothing is the real instruction "use the check slot's default DC" rather than an absence.
Distinct from an **Outcome Tier**, which bands a routed check's roll RESULT: the check tier is an input to the roll while the outcome tier reads its output, and the bulk panel states that on screen because the two are easy to conflate.
The axis exists only where the system's check has recipe-level tiers to offer, and where it does not the surface names WHICH of four reasons applies instead of hiding the control: a progressive system puts difficulty on each result component, a dynamic simple DC is resolved at craft time, a fixed-type routed check takes per-recipe difficulty from the recipe's minimum success tier instead, and a check that authors no tiers leaves every recipe on the default DC.
None of those four is the same fact as the system having no usable crafting check at all, which the recipe row's own check pill reports, and the two are never conflated.
A bulk write REJECTS a tier id this system does not author, before it mutates anything; the single-recipe editor write tolerates a dangling id and falls back to the default DC at resolution time, because one recipe is a smaller blast radius than a whole selection.
Under a counting check (issue 2006), a tier names no `dc` at all: the same tier instead names `successes` (0 to 20), and a recipe's picked tier then supplies the successes needed in place of the check's own, exactly as a DC tier replaces the check's own DC (see **Count Check**, **Extra Successes**).
A Simple or Routed gathering check authors the same tiers for its tasks (issue 3676), and a **Gathering Task** picks one by its own `checkTierId`.
Gathering names the same tier a task difficulty tier.
The task's own override is read before its tier, a tier since deleted reads as the check's own number and raises a readiness warning, and under one DC for every attempt neither is read.

Canonical mapping: `Recipe.checkTierId`; `craftingCheck` slot `tiers[]`/`tiers[].successes`; gathering task `checkTierId` and `gatheringTaskDifficulty` in `src/systems/gatheringCheckTarget.js`; `resolveRecipeCheckTierOptions` in `src/utils/routedOutcomeKeywords.js`; `describeRecipeCheckTierAxis` in `src/ui/model/recipeBulkEditModel.js`; `resolveBulkCheckTierId` in `src/systems/manager/bulkEdits.js`; `RecipeOverviewTab.svelte`; `CheckRecipeTiers.svelte`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-entity-editors/spec.md

## Player Crafting Projection

A `CraftingListingBuilder` (the crafting analogue of the gathering listing builder) projects the existing crafting backend (`RecipeManager`/`RecipeVisibilityService`/`ResolutionModeService`/`CraftingSystemManager`) into `RecipeListingModel`s.
It is one-directional and Foundry-global-free: it never mutates state and resolves GM and player viewers through ONE code path, so the visibility service's GM bypass is honoured everywhere.
It projects only `access.visible === true` recipes; each model carries `modeToken` + a localized `modeLabel` (the raw `simple` token is never surfaced), a `browseStatus`, per-set `ingredientSets[].craftability` (essences + per-set Tools + actor-bound currency probe, folded by `evaluateCraftability`), an optional `check` descriptor (`usable` derives from an authored `rollFormula`, not the `enabled` flag), `outcomeTiers` (populated only for `routedByCheck`, success tiers only), and `result`.
Under Discovery Mode (`listMode === 'teaser'`) an undiscovered recipe shown to a non-GM is teaser-redacted: every `teaserState.hiddenFields` field (default `ingredients`/`results`/`description`) is dropped and only a generic identity + the `discovery` status surfaces.
Since issue 1091 this is the DETAIL PHASE of a two-phase read side (see **Crafting Read Phases**): the cheap **Summary Projection** is what a browse surface pages, filters and counts, and the two MUST agree about teaser redaction and about a row’s **Crafting Browse Status** — a recipe that is a teaser in the list and not in the inspector is a disclosure either way round.
Since issue 1075 it is NOT what `game.fabricate.listCraftingForActor()` returns: that seam serves **Summary Projection** rows, and a rich model is reached only through the per-recipe detail seam `game.fabricate.hydrateCraftingRecipe()` → `CraftingListingBuilder.buildRecipeDetail`, one recipe at a time.
Because that seam takes a recipe id supplied by a client, it re-resolves every gate the summary phase applied — the system block for a non-GM, the `enabled` gate and the visibility evaluation — and answers `null` rather than a redacted model for a recipe the viewer may not see.

Canonical mapping: `CraftingListingBuilder`, `RESOLUTION_MODE_LABEL_KEYS`, `CRAFTING_BROWSE_STATUS`; `RecipeVisibilityService.isKnowledgeItemExhausted`; `CraftingListingBuilder.buildRecipeDetail` behind `game.fabricate.hydrateCraftingRecipe()` — NOT `listCraftingForActor()`, which serves summaries since issue 1075

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## Player Gathering Projection

`gatheringTaskProjection.js` builds every task row the gathering listing sends, from one of two allowlist branches that never spread each other, so a field added to a task reaches no viewer until the projection names it.
`blindView()` in `gatheringBlindView.js` chooses the branch: a task is opaque when it is an unrevealed task of a blind environment seen by a non-GM, and a discovered task takes the transparent branch.
`blindIgnoringReveals()` beside it ignores reveals, and the start, run and history paths read it, because a reveal never names the task a blind attempt draws.
An opaque row carries no task's stamina cost, time, node state, tool, drop or event data, and keeps only the blocked reasons about the world, the environment, the system or the player's own selection, the rest collapsing to one `BLIND_NO_CANDIDATE`.
The same module sanitises an opaque run at every exit a player's client reads: no character modifier contribution, not even a sum, no event, the place's risk, and a node only as the place's own depletion; the player's own stamina stays, and stored records keep their shape.
A transparent Simple row also carries its check card and outcomes from `gatheringTaskCheckCard.js`, whose target is read through `gatheringCheckTarget` alone, so under one DC for every attempt (`dcScope` `system`) it sends no task override and no task difficulty tier, only the system's own number.
The boundary is integrity, not secrecy (see `openspec/specs/gathering-and-harvesting/spec.md` §Player Environment Listing).
Distinguish from the **Player Crafting Projection**, which serves the Crafting tab.

Canonical mapping: `gatheringTaskProjection.js` (`projectOpaqueTask`, `projectClearTask` for the transparent branch, `opaqueReasons`, `opaqueRunEvidence`, `opaqueRun`); `blindView`, `blindIgnoringReveals` in `gatheringBlindView.js`; `simpleTaskCard` in `gatheringTaskCheckCard.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-gathering-app/spec.md

## Crafting Browse Status

`discovery` is the Discovery-Mode teaser-redacted state (player copy "Undiscovered"); `incomplete` is deliberately NOT a player status, because an unfinished recipe is either visible-and-projected or filtered out upstream.
Precedence (highest first): teaser → `discovery`, locked → `locked`, unlearned knowledge → `unknown`, recipe-item uses exhausted → `exhausted`, a check that would refuse the acting character before any roll → `checkUnrollable` (issue 2139), materials missing → `missingMaterials`, else `available`.
The `exhausted` status reads `RecipeVisibilityService.isKnowledgeItemExhausted` (item-limited knowledge owned but every matching item capped); owning no matching item is `unknown`, not `exhausted`.
Since issue 1091 the vocabulary AND the precedence rule live in ONE import-free leaf, `src/ui/presenters/craftingBrowseStatus.js`, so the detail model and the **Summary Projection** the page rows are built from cannot label the same recipe differently; `CraftingListingBuilder` re-exports the vocabulary and delegates the rule.
`materialsAvailable` is a TRISTATE there — `false` is a material check that ran and came back short, `null`/absent is no check at all, and only `false` yields `missingMaterials` — so a surface holding no inventory (the GM browser projects definitions, not one actor’s view of them) does not paint every row short of materials.
Exhaustion is a PLAYER-only term: a GM bypasses the knowledge gate, so a GM-audience row is never `exhausted`.

Canonical mapping: `CRAFTING_BROWSE_STATUS` and `deriveBrowseStatus` in `src/ui/presenters/craftingBrowseStatus.js` (re-exported as `CRAFTING_BROWSE_STATUS` from `src/ui/presenters/CraftingListingBuilder.js`, which delegates `_deriveBrowseStatus` to it; `craftingStore.svelte.js` still keeps a private `'available'` literal)

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## Summary Projection

It is derived, in-memory, per-client state of exactly the kind the runtime read indexes are: it changes no persisted shape, is never serialized to a setting or a flag, and is rebuildable in full from the authoritative definitions plus one inventory snapshot.
There is ONE shape per entity — the recipe summary and the component summary — and the player crafting listing (#1075) and the GM manager browsers (#1081) both consume it rather than each growing a DTO.
The contract is **one derivation per shared field**, NOT one identical DTO: the two audiences MAY differ in which FIELDS they carry and MUST NOT differ in how a SHARED field is derived.
That difference list is executable rather than prose — `RECIPE_SUMMARY_FIELDS`/`COMPONENT_SUMMARY_FIELDS` enumerate `shared`/`gmOnly`/`playerOnly`, and a projection emits exactly `shared` ∪ `<audience>`, so a field added to one surface and not the manifest fails a test rather than quietly forking the shape.
On a recipe summary `locked` and `enabled` are `gmOnly` (authoring state, which does not cross to a player client) and `favourite` is `playerOnly` (a preference of the viewed character, which the GM manager has no character to read).
The component summary has NO audience split, and that is a FINDING rather than an omission: a component carries no teaser gate, no knowledge gate and no per-viewer state, so the two surfaces have nothing to disagree about.
A summary carries no exact craftability, no redacted content, no localized text (tokens only — a localized summary would key a GM row’s sort on the active language) and no Foundry documents; building any number of summaries invokes `evaluateCraftability()` and `resolveIngredientSelection()` ZERO times, a counter-asserted invariant held STRUCTURALLY because the projections take VALUES and never a manager, engine or listing builder.
Distinguish from the **Player Crafting Projection**, which is the DETAIL PHASE of the same read side and which issue 1075 made per-selected-recipe rather than corpus-wide, and from the many field-level `*Summary` descriptors already nested inside models (`checkSummary`, `salvageSummary`, `accessSummary`), which are unrelated.
KNOWN GAP, recorded rather than guessed, and deliberately NOT closed by the surface it was written for: the GM browsers’ SORT keys — activation-blocked state, check DC, ingredient count, result count, salvage result-group count — are still not served by this manifest, and sorting runs over the whole filtered cohort before pagination, so they cannot be deferred to a page-row **Projection Tier**.
Issue 1081 was expected to bring that amendment back and chose not to: it made all five cheap on the GM browsers’ OWN row projection instead — the two structure counts as an arithmetic fold over the execution steps, the system half of the DC resolved once per cohort, the salvage result-group count already arithmetic, and `enableBlocked` demand-scoped behind its own memo slot.
The consequence is the one worth writing down: the five sort keys now have TWO potential derivations — this manifest’s (unwritten) and the GM row projection’s (shipped) — so a future amendment here MUST adopt the shipped derivations rather than author new ones, or the “one derivation per shared field” rule this entry states is broken the day the manifest grows them.

Canonical mapping: `projectRecipeSummary`, `projectComponentSummary`, `RECIPE_SUMMARY_FIELDS`, `COMPONENT_SUMMARY_FIELDS`, `summaryFieldsFor` in `src/ui/presenters/summaryProjection.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Summary Audience

An OMITTED audience defaults to `player`, the REDACTING one, so a caller that forgot the argument fails safe rather than shipping an unredacted teaser.
It is DERIVED from the viewer (GM or not) but is not the **viewer**: the viewer is the Foundry user the visibility service evaluates against, while the audience is the shape contract the row satisfies.
Note the deliberate homonym: the Canvas Interactable `activation.audience` (`players` | `all`) is a different concept on a different axis — WHO may activate a region, not WHICH row contract was built — and the two vocabularies must not be conflated (`player` singular here, `players` plural there).

Canonical mapping: `SUMMARY_AUDIENCE` in `src/ui/presenters/summaryProjection.js`; the unrelated `ACTIVATION_AUDIENCES` in `src/canvas/regions/interactableRegionFlags.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Cheap Availability Projection

It reads a snapshot’s per-system tallies — component quantities, per-tag quantities, essence totals — and NOTHING else, resolved once per system per snapshot, so projecting a page walks the held inventory once and performs one component-identity resolution per held document rather than one per row.
It is an UPPER BOUND and says so in its own shape: `optimistic` is always `true`, `available: true` means “nothing rules this out” and MUST be presented as “looks makeable” rather than “you can make this”, while `available: false` is definitive (a requirement the totals cannot cover cannot be covered by any assignment of them either).
Tools, checks, knowledge and currency are not consulted at all, which is what keeps it an upper bound — each can only ever make a recipe LESS craftable.
Demand for one component is totalled across a set’s single-option groups before it meets what is held, so stock two groups share is never counted twice; only a group of several options, a tag option or an essence option can still draw on stock another group holds.
`null` is NOT ASKED, deliberately distinct from unavailable, and is what a surface with no actor in view receives.
A multi-step recipe is read from its FIRST execution step — never the actor’s active step, which would make the row disagree with the inspector opened from it — because such a recipe leaves its top-level ingredient sets empty and a raw read would call every stepped recipe makeable against an empty inventory.
Naming: #1077 called it the _indexed availability projection_ and #1091’s canonical text calls it the _cheap-availability rule_; ONE rule, one implementation, two phrasings.
Distinguish from `evaluateCraftability()`, which is EXACT and remains authoritative immediately before consumption, and from **optimistic** in the UI stores, where it means an unacknowledged write rather than an upper bound.

Canonical mapping: `projectRecipeAvailability` in `src/systems/inventorySnapshot.js`; `projectSummaryAvailability` in `src/ui/presenters/summaryProjection.js`

Spec reference: openspec/specs/data-models/spec.md

## Requirement Gap

It is the one answer to “what is this row still missing?”, read from the same materials answer the browse status reads, so the label and the status cannot disagree.
Its `kind` is `none`, `component`, `components`, `essence`, `mixed` (components and essences both short), `tool` or `tools`, with `count`, `componentId`, `name`, `quantity`, `toolId` and `almost` as data; the surface words the kind, and the summary never holds localized text.
The closest set is the one with the fewest short groups, then the fewest units.
When any set has all its Tools the gap comes from those sets alone; otherwise it is a Tool gap, and a Tool that any one of several would satisfy carries no name.
A redacted summary carries `null` and nothing is derived for it, including a partial teaser that hides only the description.

Canonical mapping: `deriveRequirementGap` in `src/ui/presenters/craftingRequirementGap.js`; the `shortage` list of `projectRecipeAvailability` in `src/systems/inventorySnapshot.js`; the Tool side from `createToolReadySetsProbe` in `src/ui/presenters/summaryToolPresence.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md

## Almost Craftable

It is a cheap upper bound, like the row’s **Craftable** reading: currency, checks and contention settle in the details pane.
Essences, Tools and tag-only gaps never count, and a recipe whose status is anything but `missingMaterials` is never almost craftable.

Canonical mapping: `almost` on `requirementGap` in `src/ui/presenters/summaryProjection.js`

Spec reference: openspec/specs/ui-crafting-app/spec.md

## Summary Redaction

It applies the SAME test the detail model applies — not a GM AND the recipe’s access reason is `teaser` — and the hidden-field list is the recipe’s authored `teaserState.hiddenFields`, falling back to the documented default (`ingredients`, `results`, `description`).
A redacted summary carries NO availability and MUST NOT compute one: availability is derived from the recipe’s INGREDIENTS, which the default teaser configuration hides, so an answer there would disclose the shape of a requirement the player has not discovered — refreshable once per inventory change, across a whole corpus.
The guard sits at the DERIVATION, not the write-out; blanking a computed value is equivalent for today’s shape and wrong the first time a “why not?” field is added beside it.
Identity and grouping metadata are NOT redacted: a teaser is shown to the player deliberately, so `name`, `img`, `category` and `category`’s display form `categoryLabel` are the part they are meant to see (issue 1075 added the last of those, and it needs no separate judgement: a total function of `category` and the active language can disclose nothing `category` does not).
`tags` is likewise not redacted, and that is a NEW decision rather than an inherited one — no player-facing surface has carried recipe tags before, so it does not follow from the `category` precedent — taken because a tag is GM grouping metadata of exactly the same kind as a category, because `teaserState.hiddenFields` cannot name it (the authored vocabulary is ingredients, results, description, tools, essences), and because withholding it would break the filtering a summary exists to serve.
The projection performs no visibility gating of its own: it redacts a teaser it is TOLD about, and building a player summary for a recipe the visibility evaluation did not make visible is the calling surface’s defect, not something this contract catches.

Canonical mapping: the `redaction` field and private `redactionOf` in `src/ui/presenters/summaryProjection.js`; `access.teaserState.hiddenFields` from `RecipeVisibilityService`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## Crafting Read Phases

The **summary phase** is corpus-wide: `game.fabricate.listCraftingForActor()` → `CraftingListingBuilder.buildListing` answers `{ summaries, total, counts, components }`, to which the facade adds `recentlyCraftedIds` — one **Summary Projection** per browsable recipe, over ONE inventory snapshot built for that pass and discarded with it.
The **detail phase** is per-recipe: `game.fabricate.hydrateCraftingRecipe()` → `buildRecipeDetail` answers the **Player Crafting Projection** for the ONE recipe an inspector is about to render, or `null`.
All browse state — search, the favourite/craftable/system/category filters and the A→Z sort — runs over summary rows in `craftingStore`, so the list is chosen before any exact work happens: building N summaries invokes `evaluateCraftability()` and `resolveIngredientSelection()` ZERO times (the counter-asserted invariant recorded under **Summary Projection**), opening the app hydrates only the selection (falling back to the first visible row), and the work is independent of corpus size.
Splitting the read SPLITS THE GATE, which is the security content of this term: a recipe id is whatever a client sent, so the detail phase re-resolves the system block, the `enabled` gate and the visibility evaluation from scratch and answers nothing rather than a redacted model — and re-evaluating ONE recipe is not a second corpus-wide candidate collection.
The two phases may disagree about materials in ONE direction only: a row carries the **Cheap Availability Projection**’s upper bound, so it can read available where the inspector refuses, and can NEVER read unavailable for a recipe exact evaluation would allow; craft-time validation is untouched and stays authoritative.
A hydrated detail never outlives the read pass that produced it — it carries exact craftability derived from live `actor.items`, so it is dropped wholesale whenever the listing is refetched, which is the same invalidation rule the snapshot behind the summary phase obeys, for the same reason.
The store therefore holds `selectedSummary` (the ROW the browser highlights, which survives a failed or pending hydration) beside `selectedRecipe` (the hydrated model every exact-craftability consumer reads); the two are not substitutable, since a summary has no `ingredientSets`, no `check` and no `defaultSetId` to stand in with.
Say PHASE, never "tier": **Recipe Check Tier** and routed outcome tiers already own that noun.

Canonical mapping: `buildListing`/`buildRecipeDetail` in `src/ui/presenters/CraftingListingBuilder.js`; `listCraftingForActor`/`hydrateCraftingRecipe` in `src/bootstrap/craftingFacade.js`; `selectedSummary`, `selectedRecipe` and the per-pass `hydratedDetails` memo in `src/ui/svelte/stores/craftingStore.svelte.js`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## Projection Tier (`summary` / `detail`)

**The qualifier is mandatory, because a bare “tier” is already taken.**
In Fabricate’s domain vocabulary an unqualified _tier_ is an **Outcome Tier** — the check band a **Recipe Check Tier** points at, the thing `checkTierId` names and `tiers.find()` resolves — so “the detail tier” and “the DC tier” are different axes that happen to share a noun, and the cost axis must always be spoken as a _projection tier_.
The membership rule is mechanical, not editorial: a field is SUMMARY-tier iff the pure browser model reads it — a filter field, a category, or a SORT KEY — because filtering, counting and sorting all run over the whole filtered cohort BEFORE pagination.
Demoting a sort key to the detail tier does not slow anything down; it renders **name order under the label of the key the GM chose**, silently and with no empty state to notice.
Everything else is DETAIL-tier: the recipe’s `toJSON()` deep clone and everything derived from it, the requirements preview, the completeness verdict, and the component’s linked source document.
On a recipe row the detail fields are ENUMERABLE ACCESSORS over one shared memoized producer, so the row’s key set, `Object.keys`, spread, `JSON.stringify` and `deepEqual` are all unchanged and only WHEN the work happens differs; on a component card the detail half sits behind a NON-ENUMERABLE `hydrate()` because it is asynchronous (see **Card Hydration**).
`enableBlocked` holds its OWN memo slot rather than joining either bundle: it is the `attention` sort key so it must be answerable cohort-wide, but it is the most expensive field on the row, so sorting by attention pays N activation checks and nothing else while every other sort pays for the page plus the bulk selection.
Distinguish from **Summary Projection**, which is the systems-layer manifest of a shared row SHAPE: a projection tier is a per-surface scheduling decision about one row object and mints no shape.

Canonical mapping: `RECIPE_DETAIL_FIELDS`, `_defineLazyFields`, `_buildRecipeRowDetail` in `src/ui/svelte/stores/adminRecipeRowProjection.js`; `_createItemCard` in `src/ui/svelte/stores/adminComponentRowProjection.js`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Card Hydration

A card is projected CHEAPLY for the whole cohort, carrying the reading derivable without I/O — the stored description, and a source origin inferred from the linked uuid’s SHAPE alone — which is the right answer for the overwhelming majority of components, so an un-hydrated card renders correctly rather than blankly.
`hydrate()` resolves the linked source document and corrects the two cases the shape cannot know: an empty stored description falls back to the document’s enriched prose, and a document that has been DELETED flips the accent origin pill (`Compendium` / `Items Directory`) to the amber `Missing`.
It is idempotent and memoized per card so a render effect may call it every render; a REJECTION is deliberately NOT memoized, because the callers swallow it and a cached rejection would leave that one card unable to hydrate for the life of the projection.
**Identity is what makes the correction visible, and this is the load-bearing rule.**
The fill lands IN PLACE, which is a private staging step and NOT how the answer reaches the screen: the store publishes through a `writable`, which does not proxy, so Svelte compares by `===` at every hop — `$derived`, the filter/sort/paginate chain, and a keyed `{#each}` — and a card whose identity did not move stops at the first of them.
The card must therefore be REPUBLISHED as a fresh object carrying the same own property descriptors (a spread would drop the non-enumerable `hydrate`), selected by IDENTITY rather than by id, since a refresh landing between the fill and the republish has already published a different card under the same id with its own fill still to come.
Preserving card identity looks like it keeps the row, the inspector and the editor from diverging; it keeps all three wrong together, which is the issue 676 / 800 regression.
The corollary is a boundary obligation: EVERY route that resolves a card from the whole cohort rather than from a rendered page — the inspector’s default and held selection, the component editor, and the gathering task picker — must ask for hydration itself, because the browser only ever asks for the page it renders.

Canonical mapping: `hydrate` / `onHydrated` in `_createItemCard`, `hydrateItemCards`, `republishHydratedItemCards` in `src/ui/svelte/stores/adminComponentRowProjection.js`; `_scheduleItemCardRepublish` in `src/ui/svelte/stores/adminStore.js`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Visibility Mode

`global` = every recipe visible; `restricted` = per-recipe/character grants (Access tab); `item` = craft only while holding the linked book (use cap applies, no Learn); `knowledge` = learn the recipe from the book (learn cap applies).
The `1.12.0` migration (`migrateVisibilityModeEnum.js`) seeds it from the legacy fields (`global`→`global`, `player`→`restricted`, `knowledge`+`item`→`item`, `knowledge`+`learned`/`itemOrLearned`→`knowledge`, `teaser`→`global` with `teaserConfig` preserved, absent/invalid→`knowledge`).
A stored value is normalized on read (unknown/absent→`knowledge`, `_normalizeVisibilityMode`); the visibility runtime instead derives from the legacy pair only for a raw/un-normalized system that carries none (`player`→`restricted`, `knowledge`+`item`→`item`, `knowledge`+learning→`knowledge`, else `global`).
Switching it is non-destructive (migrates no recipes).
Changing it can remove the Crafting nav entry the GM's active route belongs to — including cross-client, since a world-setting change replicates to every connected client; the manager reconciles rather than stranding the GM on an entry-less route, redirecting to the first mode-conditional entry the system still offers in rail order (`Access` → `Books & Scrolls` → `Knowledge`) or to `Recipes` when none remain, and this cross-client path is the one case where that redirect silently discards a dirty `recipe-item-edit` draft with no confirm-discard prompt (issue 1151).

Canonical mapping: `CraftingSystem.visibilityMode`; `craftingEffect()` / `VISIBILITY_MODES` in `src/ui/svelte/apps/manager/crafting/craftingVisibility.js`; `RecipeVisibilityService._getVisibilityMode`; `migrateVisibilityModeEnum.js`; `adminStore.setVisibilityMode`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-integration/spec.md

## List Mode

It is read only as a fallback when a system carries no `visibilityMode`, and it is no longer UI-authorable — the crafting Settings page writes `visibilityMode` instead.
`teaser` is a legacy runtime value (still honoured for Discovery Mode) that should be eliminated.

Canonical mapping: `recipeVisibility.listMode` (legacy) → `CraftingSystem.visibilityMode`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Knowledge Mode

It is still read as a runtime fallback and preserves a migrated `learned`-only system's semantics; the flat enum collapses authoring to `item` (item-access only) and `knowledge` (item + learning / `itemOrLearned`).

Canonical mapping: `recipeVisibility.knowledge.mode` (legacy) → `CraftingSystem.visibilityMode`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Recipe Item Definition

It is distinct from components and, like a component, is backed by a **union** of source references — `registeredItemUuid` (the registered live document), `originItemUuid` (the canonical compendium/source uuid), and `aliasItemUuids` (issue 555) — so a compendium-imported book resolves owned copies dragged from either the compendium item or the imported world item.
Its identity-of-record is the durable, system-scoped, transferable flag `flags.fabricate.roles[systemId].recipeItemDefinitionId` (issue 567 — the third `roles` sibling after `componentId` #556 and `toolId` #561, retiring the #555 single scalar `flags.fabricate.recipeItemDefinitionId` which lingers only as a transitional read-only fallback tier); `originItemUuid` is a best-effort pointer.
It **owns the canonical recipe↔book membership** as a `recipeIds[]` list (issue 511, PR-B many-to-many — a recipe may belong to several books), authored on the Books & Scrolls item **Contents** tab.
It also owns that item's use/learn `caps` (`caps.item` craft charges, `caps.learn` learn cap, `learnScope`, and `consumeOnLearn`) — per recipe item, no longer one system-wide config; the `1.11.0` migration seeds each definition's caps from the old `recipeVisibility.knowledge.item`/`.learn` values.

Canonical mapping: `CraftingSystem.recipeItemDefinitions[]`, `RecipeItemDefinition.recipeIds`, `RecipeItemDefinition.caps`, `CraftingSystemManager._normalizeRecipeItemCaps`/`updateRecipeItemDefinition`, `normalizeRecipeItemCaps` in `src/systems/normalize/recipeItems.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Recipe↔Book Membership

Canonical storage is each definition's `recipeIds[]` (many-to-many); the scalar reverse ref `recipe.recipeItemId` is **removed** by the `1.13.0` migration (`migrateInvertRecipeItemLink.js`), which resolves each recipe's former book the way the old runtime did and pushes the recipe id onto that definition's `recipeIds`.
The migration strips `recipe.recipeItemId` unconditionally and strips `recipe.linkedRecipeItemUuid` **only** when that uuid itself resolved a book — a `linkedRecipeItemUuid` that instead links a standalone alchemy formula item is preserved.
Membership is authored book-side (the Contents tab, `adminStore.updateRecipeItemDefinition({ recipeIds })`) or, for a multi-row selection, from the recipe browser's bulk edit panel (**Recipe Bulk Edit**); the recipe editor still writes no book link.
`RecipeVisibilityService._getRecipeItemDefinitions` reads `recipeIds[]` and falls back to the legacy reverse ref only while the system's monotonic `membershipResolvesByRecipeIds` marker is unset (issue 1010, absorbing issue 1011).
The marker is set by the first write to any definition's `recipeIds` — which first seeds every definition in the system from the legacy scalars, so switching basis carries membership across rather than orphaning it — is backfilled on load as a monotone OR over the persisted value, and is never cleared.
The retired system-wide inference (`definitions.some(d => d.recipeIds?.length > 0)`) flipped in both directions and is forbidden.
Six readers consult the marker: `CraftingSystemManager.getRecipeItemDefinitionsContaining` and `_getRecipeObjectsReferencingRecipeItemDefinition`, `RecipeVisibilityService._getRecipeItemDefinitions`, `InventoryListingBuilder`, and the `adminStore` recipe-row projection and `_enrichRecipeItemLibrary`.
The FORWARD question — which definitions contain this recipe — has one implementation, `utils/recipeItemMembership.js` (issue 1155), which the manager, the visibility service, the recipe-row projection and the delete impact leaf all ask; before that it was written out five times, and the row projection copy had no `linkedRecipeItemUuid` leg, so on an un-migrated world the browser row and the delete card could name different books.
That gate does not stop the scalar from reappearing, though: `CraftingSystemManager._migrateLegacyRecipeItems` runs un-gated on every `initialize()`, and for a recipe whose standalone-alchemy `linkedRecipeItemUuid` survived the `1.13.0` migration it mints/finds a recipe item definition from that uuid and rewrites `recipe.recipeItemId` **without** ever adding the recipe id to that definition's `recipeIds[]`.
The four image resolvers that then lived under `src/systems`, named in `data-models/spec.md` `## Recipe` requirement 16, read `recipe.recipeItemId` directly rather than through `_getRecipeItemDefinitions`, so they pick up that reappeared scalar and borrow the book's image even in an otherwise fully migrated system — the asymmetry behind the GM/player image divergence for the alchemy cohort (issue 884, closing deferred to issue 887).

Canonical mapping: `RecipeItemDefinition.recipeIds`; `CraftingSystem.membershipResolvesByRecipeIds`; `migrateInvertRecipeItemLink.js`; `RecipeVisibilityService._getRecipeItemDefinitions`; `CraftingSystemManager._seedMembershipFromLegacyScalars`/`_migrateLegacyRecipeItems`; `InventoryListingBuilder`; `recipe.recipeItemId` / `recipe.linkedRecipeItemUuid` (legacy)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-system-studio/spec.md

## Recipe Display Image

A book's or scroll's artwork is never substituted, whatever the membership — many-to-many membership (`RecipeItemDefinition.recipeIds[]`, see **Recipe↔Book Membership**) makes "the containing book" ill-defined, and a borrowed icon would track definition resolution order rather than anything the GM authored.
An unset image — empty, whitespace, or Foundry's generic `icons/svg/item-bag.svg` sentinel — resolves to `DEFAULT_RECIPE_IMAGE`, never to a book-shaped fallback.
The book keeps its own artwork on its Item sheet and in inventory; only the recipe stops borrowing it.
Shipped code meets that rule at every user-visible surface as of issue 887, which retired the borrow from the four resolvers that then lived under `src/systems` — `InventoryListingBuilder`'s used-by index (reduced to the class's single `_resolveRecipeImg`), the inline block in `CraftingListingBuilder`, `CraftingEngine._resolveRecipePromptImg`, and `RunJournalBuilder._resolveCraftingRunImg` — and removed the injected `getRecipeItemImg` port that fed the last of them.
Two paths that once armed those resolvers are also closed: issue 978 stopped the GM manager persisting a projection-derived `recipeItemId` onto any recipe linked to a book (the ordinary-cohort path, far wider than this row previously recorded) and clears already-leaked scalars, while `CraftingSystemManager._migrateLegacyRecipeItems` still repopulates `recipe.recipeItemId` from a standalone alchemy `linkedRecipeItemUuid` the 1.13.0 migration preserved (see **Recipe↔Book Membership**) — which is now harmless, because no image resolver reads the scalar.
`RecipeManager.resolveRecipeIcon`/`resolveRecipeIconAsync` still live under `src/systems` and order it the OTHER way — an authored non-default `img` wins outright and the borrow is consulted only when `img` is unset or still the default — and both are caller-less in production code, so no surface resolves through them; `docs/api/recipe-manager.md` documents that reversed chain as the behaviour of those two methods, which is still accurate.
The one place inside `src/ui` that re-derives the rule instead of routing through one of the two chokepoints is `buildRecipeGraph`: it borrows nothing, but does not treat the bag sentinel or a whitespace `img` as "no image", which carries no user impact today because the Graph surface is an unimplemented placeholder gated behind `fabricate.experimentalFeatures` (issue 442).

Canonical mapping: `resolveRecipeImage` / `DEFAULT_CRAFTING_IMAGE` / `GENERIC_ITEM_IMAGE` (`src/ui/svelte/util/craftingImageDefaults.js`); `DEFAULT_RECIPE_IMAGE` (`src/models/Recipe.js`); `InventoryListingBuilder._resolveRecipeImg`; `CraftingSystemManager._migrateLegacyRecipeItems`; `RecipeManager.resolveRecipeIcon` / `resolveRecipeIconAsync`; `buildRecipeGraph` (`src/ui/svelte/util/recipeGraphBuilder.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-integration/spec.md

## Owned Copy

It is the unit every RUNTIME knowledge fact hangs off — `recipeItemUsage.timesUsed`/`inert` (craft charges) and `recipeItemLearning.learnedCount` (learn budget) are per-**document** counters shared by every unit in a stack, which is why a stacked copy is deleted whole rather than quantity-decremented: a partial decrement would leave one set of counters attached to fewer units and silently falsify every derived remaining figure.
An owned copy is never a definition — definitions are authored on Books & Scrolls, owned copies are only ever audited and mutated on the **Knowledge Surface** — and a **Learned Recipe** is INDEPENDENT of it, surviving the copy's deletion with a permanently dangling `sourceItemUuid`.
Deleting a copy frees no learn budget and never touches `learnedRecipes`.

Canonical mapping: `matchRecipeItemDefinition` in `src/utils/sourceUuid.js`; `RecipeVisibilityService._applyRecipeItemUse` / `_getActorOwnedItemById` / `expendRecipeItemUse`; `projectOwnedCopyRow` in `src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js`; `_buildKnowledgeSnapshot` in `src/ui/SvelteCraftingSystemManagerApp.svelte.js`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md

## Learned Recipe

**Deletion is a first-class supported lifecycle** (issue 773): the shared `forgetLearnedRecipes` primitive serves three grains from one path — **erase one** learned recipe, **reset one system**, and **reset all systems** — via a reload-safe per-id forced deletion (V13 `-=`, V14 operator) under the doubly-nested `flags.fabricate.fabricate.learnedRecipes` path (never a merge-blind `setFlag` map rebuild).
`freeLearnBudget` (default on for reset/erase, off for the recipe-deletion cleanup path) refunds one consumed learn slot per cleared entry against a still-held source copy (`perInstance` → the item's `recipeItemLearning.learnedCount`; `total` → the `recipeItemPartyLearnPool` key); orphan entries free nothing.
The reset grains also clear the recipe's scoped `discoveryProgress`, and the deliberate asymmetry — an erase is an un-learn, a reset is an amnesia — means the **Knowledge Surface** per-row erase explicitly DECLINES `clearDiscovery` while both reset grains pass it.
GM-only `game.fabricate.resetActorKnowledge({ actorId, systemId, freeLearnBudget })` is the API the Knowledge Surface's per-character reset routes through (both grains, with and without `systemId`), also usable from macros and the console.
A learned entry is INDEPENDENT of currently-owned copies: it survives deletion of the **Owned Copy** it was learned from, its `sourceItemUuid` then dangles permanently, and no learn budget is freed — so a surface presenting both lists must never couple them, and MUST NOT promise slot recovery on a row whose erase will free nothing.

Canonical mapping: `Actor.flags.fabricate.learnedRecipes`; `RecipeVisibilityService.forgetLearnedRecipes`/`forgetSystemLearnedRecipes`/`forgetAllLearnedRecipes`; `Fabricate.resetActorKnowledge` (`src/bootstrap/companionFacade.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Recipe-Item Learn Cap

Caps are per recipe item, not one system-wide config, so a one-recipe scroll and a three-recipe tome in the same system differ; they are resolved from the recipe's member book(s) (`RecipeItemDefinition.recipeIds` → that definition's `caps`; the learn/use path anchors caps on the SELECTED owned book via `_matchDefinitionForItem`) and FAIL CLOSED to uncapped when no definition resolves.
The learn cap has a **scope** (`caps.learn.learnScope`): `perInstance` (default) counts against each physical item **document** — a **learn budget** count (`recipeItemLearning.learnedCount`, mirroring `recipeItemUsage.timesUsed`) with **remaining budget** = `maxRecipes − count`, accumulating across every holder and not reset on transfer — while `total` draws every actor's learns from ONE GM-authoritative shared world pool keyed `system::defId` (`recipeItemPartyLearnPool`).
A capped recipe item never auto-learns on drop — the player learns one recipe at a time via the item-sheet picker, surfaced regardless of `dragDropEnabled`; `consumeOnLearn` is ignored (hidden in authoring) and `destroyWhenSpent` governs removal instead.
**`destroyWhenSpent` (learn) is deliberately NOT the same flag as `destroyWhenExhausted` (craft-charges)** — never normalize the two names.
A recipe item with `limitRecipes` on but an invalid `maxRecipes` fails closed to the uncapped learn path.
The `1.11.0` migration (`migrateRecipeItemCapsPerItem.js`) seeds each definition's `caps` from the system's old `knowledge.item`/`.learn` and strips those fields; caps are authored per item on the Books & Scrolls item page via `adminStore.updateRecipeItemCaps`.

Canonical mapping: `RecipeVisibilityService._getRecipeItemCaps`/`getLearnableRecipesFromItem`/`learnOneRecipeFromItem`; `RecipeItemDefinition.caps.learn.limitRecipes`/`maxRecipes`/`destroyWhenSpent`; `Item.flags.fabricate.recipeItemLearning.learnedCount`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md, issue 511

## Recipe-Item Use Cap

`RecipeVisibilityService._applyRecipeItemUse(item, itemCaps)` is the SINGLE decision point for the increment, the exhaustion test and the `whenSpent` disposal, shared by the recipe-driven craft path and the GM-driven Expend action so the two can never diverge.
An uncapped book performs ZERO writes (not a zero-delta write) and an already-spent copy performs zero writes too, reported as distinct outcomes, so a surface offering Expend renders it **disabled** rather than as a silent no-op.
The core re-reads the current count from the document instead of trusting a caller snapshot, and that read MUST collapse a non-numeric `timesUsed` to `0` — a `NaN` would force the exhaustion test false and strand a copy that can never reach any `whenSpent` branch.
Caps resolve only through `_getRecipeItemCaps` (definition-only via `_capsForDefinition`), never a raw `definition.caps` read, so the legacy `destroyWhenExhausted` derivation stays applied.

Canonical mapping: `RecipeVisibilityService._applyRecipeItemUse` / `_getRecipeItemUsage` / `_capsForDefinition` / `applyRecipeItemUseOnCraft` / `expendRecipeItemUse`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md

## Spent

It is DERIVED, never stored, and is the exact complement of `_filterNonExhausted`.
A non-finite or non-positive `maxUses` reads as UNLIMITED (fail-open), which is why derived remaining charges of `null` mean "Unlimited" and must never render as "0 left".
Any projection must match the predicate on BOTH axes, the `Number(timesUsed || 0)` coercion included, or a row claims a copy is spent while the runtime still grants craftability from it.
Only `spent` disables Expend; **Inert** does not.

Canonical mapping: `RecipeVisibilityService._filterNonExhausted`; `isRecipeItemSpent` / `recipeItemRemainingUses` / `canExpendRecipeItemUse` in `src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js`

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-system-studio/spec.md

## Inert

Item-based access filters on `timesUsed >= maxUses` alone and never reads the flag, so raising `maxUses` leaves a copy simultaneously `inert: true` and craftable, while lowering it below a copy's `timesUsed` makes that copy **Spent** while carrying no `inert` flag it can ever acquire.
`inert` is therefore projected as an INDEPENDENT row fact, never folded into the uses chip and never a gate on the GM Expend action (disabling there would apply a gate the engine does not).
Contrast `toolBroken`, which shares the escape-hatch shape but IS a real gate.
Do not confuse it with an inert membership, a **System Membership Record** whose system holds no in-system row: the read union draws nothing for it and the world catalogue does not count it as a member.
The `1.36.0` report names it (`unresolvedMemberships`) for an Essence or a Tool only; a component's was repaired once, by the `1.37.0` pass.
No Fabricate writer clears it — a merge write cannot remove a key — so it is sticky until force-deleted (V13 `-=`, V14 operator); a GM clears it through the Foundry flag editor pending a repair flow (known gap, issue 785).

Canonical mapping: `RecipeVisibilityService._markRecipeItemInert`; `projectOwnedCopyRow` in `src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js`; `KnowledgeOwnedCopyRow.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-system-studio/spec.md

## Knowledge Surface

It is the play-state counterpart to the Books & Scrolls surface (which AUTHORS recipe item definitions) and the Access surface (which GRANTS visibility), and it operates on owned copies only, never on definitions. "Surface" is deliberate: "tab" is reserved for its two inner tabs (Recipe items / Learned recipes).
The name is NOT the `knowledge` **Visibility Mode** — the entry is shown when `craftingEffect(visibilityMode).showBooksScrolls` is true OR `resolutionMode === "alchemy"`, deliberately wider than the Books & Scrolls gate, because `learnRecipeOnCraft` writes `learnedRecipes` under EVERY visibility mode and under `global` + alchemy those entries are the sole reveal source.
Its three mutations (Expend one use, Delete one owned copy, Erase one learned recipe) are `isGM`-gated at the manager service seam — single-client, user-initiated GM actions, so `isGM` and never `activeGM`, which would lock out the assistant GMs the application already admits — and add no player-reachable facade; the per-character reset routes through the existing GM-only `game.fabricate.resetActorKnowledge`.
The projection is surface-gated on `knowledgeActive`, published as an always-new top-level `viewState.knowledge`, and never joins the shared admin-store `refresh()`.
Until it holds a snapshot it publishes `loading`, or `error` after a failed read, and only the latest read settles either.

Canonical mapping: `KnowledgeView.svelte` and `src/ui/svelte/apps/manager/knowledge/`; `knowledgeStudio.js`; `refreshKnowledge` / `setKnowledgeActive` in `src/ui/svelte/stores/adminStore.js`; `adminKnowledgeSection.js` (`createKnowledgeReadTracker`); `_buildKnowledgeSnapshot` in `src/ui/SvelteCraftingSystemManagerApp.svelte.js`; `buildCraftingNavItems` in `src/ui/svelte/apps/manager/crafting/craftingNav.js`

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/recipe-visibility/spec.md

## Character Prerequisite

The GM authors a library of them on the System Settings **Character prerequisites** accordion — a world record edited on a system-framed page until the follow-up change relocates the editor, which is why the card carries an "every system" scope chip and a delete confirmation naming that reach; each is `{ id, name, icon, path, op, value }` stored in `characterLibraries.characterPrerequisites[]`.
`path` is a dotted key into `actor.getRollData()` (stored WITHOUT its leading `@`; e.g. `skills.arc.value` in dnd5e, `actor.skills.crafting.rank` in pf2e — the per-system root difference is the GAME SYSTEM's choice, not Fabricate's: `dnd5e` spreads `system` onto its roll data and `pf2e` returns `{ actor }` alone), `op` is a word-token comparison, and `value` is the comparand (null for the valueless operators).
The operator vocabulary is `eq`/`neq`/`gt`/`gte`/`lt`/`lte`/`isTrue`/`isFalse`/`exists`; the last three are valueless (they force `value` to `null` and hide the editor's value field), and an unknown token normalizes to `gte`.
A book/scroll references a subset of them by id through `RecipeItemDefinition.caps.learn.characterPrerequisiteIds` (authored on the Limits tab's "Learning prerequisites" typeahead picker), gating that book **per-book**: a reader must pass **ALL** referenced prerequisites (AND semantics) to learn any of the book's recipes.
Both this gate and the Required Knowledge gate are only enforced when the book's `caps.learn.limitLearning` is on (issue 544); with Limited learning off, neither is enforced.
Resolution is a pure, Foundry-free module: an unknown/missing `path` degrades to `0`/`false` (never throws; single `console.warn`), and a `characterPrerequisiteIds` entry that no longer resolves to a library definition is **skipped (fail-open)**.
**THE CONCEPT HAS TWO OPPOSITE FAILURE POLARITIES, one per gate, and the asymmetry is the thing to know about it.**
The LEARNING gate fails **OPEN**: an unresolvable id is skipped, so a book with one broken reference still gates on the rest and stays learnable.
The TOOL gate fails **CLOSED**: `toolCheckBonus` passes only when `resolved.length > 0 && unresolvedIds.length === 0`, so ONE unresolvable id leaves the gate unpassed — and under `gateMode: 'usability'` that makes the Tool unusable, blocking every craft, salvage and gathering attempt that requires it, which can take a whole gathering task offline.
Each direction is defensible on its own (knowledge that cannot be checked is granted; a tool whose gate cannot be checked is withheld), but the pair is why an id-losing prune is a nuisance on one side and an outage on the other, and it is what makes the tool prune's **Valid Id Basis** load-bearing rather than tidy.
It is enforced at every learn entry point (`learnRecipe`, `learnOneRecipeFromItem`, `learnRecipeFromOwnedBook`) with the `FABRICATE.Knowledge.CharacterPrerequisiteNotMet` message, silently filters blocked recipes out of the drop-learn preview and the item-sheet picker, silently skips the craft-time auto-learn, and drives the inventory `learnBlocked`/`learnBlockedReason` chip that disables the Learn button.
The inventory builder evaluates both gates once per book in `InventoryListingBuilder._evaluateBookRequirements` (Required Knowledge folded into `learnBlocked`, `reason` = unmet names) and emits a per-book `requirements` array (`{ kind, id, name, icon, met }`) that the book detail renders as read-only "Needs: &lt;name&gt;" chips reflecting met/unmet; the GM recipe-item editor mirrors the same as "Needs:" rows in Effective rules + preview-card chips — all only when Limited learning is on.
**Three-way `prerequisite` disambiguation:** a **Tool** is a _presence/consumable_ prerequisite (the actor must hold the item and optionally pass its formula gate); a recipe item's `caps.learn.prerequisiteIds` (**Required Knowledge**) is a _prior-knowledge_ gate (the reader must have **already learned ALL** the named recipes); a **Character Prerequisite** is an _actor-roll-data_ gate (a stat/flag comparison).
All three simply block; none carries a policy field.
The word-token `op` vocabulary is a deliberate parallel to the **Check Breakage** condition's symbolic operators (`==`/`!=`/`<=`/`>=`/`<`/`>`) — same comparison intent, different surface.

Canonical mapping: `characterLibraries.characterPrerequisites`, `PREREQUISITE_OPERATORS`/`evaluatePrerequisites`/`prerequisitePreview`/`normalizeCharacterPrerequisiteList` in `src/systems/characterPrerequisites.js`; `CharacterLibrariesStore`; `resolveCharacterPrerequisiteLibrary` in `src/systems/characterLibraries.js`; `RecipeItemDefinition.caps.learn.characterPrerequisiteIds`; `Tool.prerequisites.ids` and `src/systems/toolCheckBonus.js`; `RecipeVisibilityService._meetsCharacterPrerequisites`; `InventoryListingBuilder._evaluateBookRequirements`; `CharacterPrerequisitesCard.svelte`; `src/migration/migrateCharacterLibrariesToWorldScope.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-system-studio/spec.md

## Recipe Access Grant

It replaces the legacy `visibility.allowedUserIds` player list, which `Recipe._normalizeAccess` reads-forward into `playerIds` when both grant lists are empty.
A non-GM sees a restricted recipe when their user id is in `playerIds` OR they **control** an actor in `characterIds` — controlled meaning the viewer's assigned character or an actor they hold Foundry `OWNER` on (`RecipeVisibilityService._isRecipeVisibleByAccessGrant` / `_viewerControlsCharacter`, wired at `getVisibleRecipes`).
Both lists empty (no legacy fallback) hides the recipe from every non-GM; the GM always sees it.

Canonical mapping: `Recipe.access`, `Recipe._normalizeAccess`; `RecipeVisibilityService._isRecipeVisibleByAccessGrant` / `_viewerControlsCharacter`; `adminStore.saveRecipeAccess` / `getPcRoster`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-system-studio/spec.md

## Knowledge Access Grant

A GM is granted _access only_ — the grant's `hasLearned`/`hasMatchedItem: true` flags signal "always granted for a GM", not the GM actor's real learned state or item ownership, and its `matchedItems` collection is intentionally empty because no inventory is scanned.
Callers that need the actor's actual owned, matching recipe items (selecting an item to consume on learn, deciding whether to track a limited use on craft) must collect candidates directly against the actor's inventory rather than reuse this output for a GM.
Learning therefore requires an actually-owned matching recipe item for every viewer, GM included: a GM who genuinely owns one can learn it, while any viewer who owns none is rejected with the no-matching-item outcome.

Canonical mapping: `RecipeVisibilityService.evaluateKnowledgeAccess`/`learnRecipe`

Spec reference: openspec/specs/recipe-visibility/spec.md, issue #86

## Knowledge Grant

It is a downtime reward's write path: "you learned this by doing the work", no book involved, no copy consumed, no learn budget spent.
It is a **free function** (`companionKnowledgeGrant.grantRecipeKnowledge`), never a method on `RecipeVisibilityService`, because that service is handed out **live and ungated** through the published `getRecipeVisibilityService()` accessor, and an unbounded write placed there would make `grantRecipeKnowledge({ recipe, actor: myOwnCharacter })` a fully authorised, self-benefiting write any player could make from the console; `resetActorKnowledge` is self-harm, a grant is self-benefit, and that asymmetry is why the two writes live in different places despite both clearing through the facade's shared GM-actor preamble.
It refuses `knowledgeNotObservable` and performs **zero writes** where **Learned-Knowledge Observability** answers false for the recipe's system, so a grant can never land an entry no player could ever see.
It is **idempotent**: an already-known recipe (read through the entry-boundary reader, never a bare index, so a dot-expanded legacy id is not re-granted) answers `success: true` with outcome `alreadyKnown` and zero writes, because the caller is an automation tick that may legitimately re-run and a bare `success: false` would make a correct re-run read as a failure.
The written entry is five scalars — `{ learnedAt, learnedAtWorld, sourceItemUuid: null, granted: true, grantedBy }` — spread over the raw persisted map exactly as `learnRecipeOnCraft` already does, so no second write shape is introduced.
`granted` is the **display discriminant**: stamped `true` and never `false` (absence means not granted, so no migration touches the existing corpus), and kept separate from the presence of a label because a label-less grant — the likely common case, a macro with nothing meaningful to say — must still render as a grant rather than falling through to "Learned by crafting".
`grantedBy` is an optional, caller-supplied provenance label — a trimmed string of at most 64 characters, or `null` — **refused, never coerced or truncated**, on the reasoning `normalizeGrantedBy` states and the **Alignment Findings** table records.
It is named `grantedBy` and not `source`, because a learned entry's `source*` family (`sourceItemUuid`, `sourceOwned`, `sourceItemName`, `sourceDefinitionName`, `sourceCapped`, `sourceKind`, `sourceName`) already means the book a copy was learned from.
A bare `source` beside those would read as a sixth book-provenance field on an entry that has no book at all, reintroducing at the field-naming level the false provenance this write path removes.
Distinct from the pre-existing **Recipe Access Grant** and **Knowledge Access Grant** terms, both of which name **read-side** visibility/access evaluation; this term names the one **write** path a companion or a GM macro reaches with no book in play.

Canonical mapping: `grantRecipeKnowledge` (`src/systems/companionKnowledgeGrant.js`); `Fabricate.grantRecipeKnowledge`/`Fabricate._requireGmActor` (`src/bootstrap/companionFacade.js`); `game.fabricate.api.companion`; `normalizeGrantedBy`/`GRANTED_BY_MAX_LENGTH` (`src/systems/companionContract.js`)

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/data-models/spec.md, issue #1289

## Learned-Knowledge Observability

It is a **sibling predicate derived from the reveal evaluator**, never expressed in terms of `_isLearnModeEnabled` and never described as that gate plus a disjunct: the predicate is built arm-by-arm from `evaluateRecipeAccess`'s reveal switch, and it is left standing beside the learn gate rather than layered onto it because the two answer different questions and **disagree in both directions**.
Two earlier revisions of this predicate's own design got exactly this wrong, specifying it as "the existing learn-mode gate **or** `resolutionMode === 'alchemy'`" — a widening that reads as a superset and is not one, because the disjunct is simultaneously too narrow and too broad.
**Too narrow:** a system carrying a flat `visibilityMode: 'knowledge'` with a residual `recipeVisibility.knowledge.mode: 'item'` — exactly the state a migrated world reaches the moment a GM clicks "Knowledge" on the radio, since `migrateVisibilityModeEnum` deliberately leaves the legacy block in place and `setVisibilityMode` writes only `{ visibilityMode }` — **is** observable, because the non-alchemy reveal arm forces the `itemOrLearned` sub-mode whenever a flat enum is authored and `hasLearned` grants, while a flat widen-by-disjunct predicate would still read the residual `'item'` and answer false, exactly as `_isLearnModeEnabled` does.
**Too broad:** an alchemy system set to `item` or `restricted` with `alchemy.learnOnCraft` off is **not** observable, because neither of those two reveal arms ever consults the learned map and the only other route back in, brew-discovery, requires `learnOnCraft === true`; a blanket "learn mode OR alchemy" widening would have reported a **successful grant onto an entry no player could ever see**, a false-success case the learn gate alone never had.
`_isLearnModeEnabled` is untouched by this predicate's addition — body and comment both, pinned byte-identical by a source-contract test — because it answers "may a reader learn this from a book here", a question this predicate does not extend, narrow, or stand in front of.
`game.fabricate.grantRecipeKnowledge` (**Knowledge Grant**) refuses with outcome `knowledgeNotObservable` when this predicate answers false, reporting the refusal's `visibilityMode`/`resolutionMode` as **authored** on the system rather than resolved through the private methods this predicate reaches internally, so a GM reads the same words their own system editor shows.

Canonical mapping: `RecipeVisibilityService.isLearnedKnowledgeObservable` (`src/systems/RecipeVisibilityService.js`); `RecipeVisibilityService._isLearnModeEnabled` (untouched)

Spec reference: openspec/specs/recipe-visibility/spec.md, issue #1289

## Component Award

It **resolves its stack targets** through the published `findComponentItems` matcher — so what an award stacks onto and what salvage consumes can never disagree — and performs the stack write ITSELF; the shared create-or-stack seam is consumed as the **create** primitive alone, and never as this member's stack.
It inherits that matcher's veto-less, case-SENSITIVE name fallback, which fires whenever no owned item resolved to the component by durable identity, so in an unmigrated world the fallback is the ordinary path rather than a legacy edge.
Three neighbours it is deliberately NOT.
**Award Item Stacking** is the _gathering_ award's own stacking rule set (`gathering-and-harvesting/spec.md`), whose fallback is shared raw source references rather than a name match at all — two capabilities one word apart, and the cross-reference each way is what stops the wrong rule being applied to either.
`awardMode` (the progressive gathering `equal` / `partial` / `exceed` policy, in the gathering lifecycle notes below) decides how much a progressive roll awards; it is a QUANTITY concept a reader of a member that takes `quantity` will reach for, and it is not this.
And `CURRENCY_SPEND_CALLERS.award` is a **currency-path caller scope** meaning "this currency question came from the companion path" — true of a **Currency Credit** and of `checkAffordability`, and NEVER produced by a Component Award, the one member actually named for it.
It is named `award` rather than `grant` or `place`.
`grant` is bound to the knowledge domain and to a different write shape (**Knowledge Grant**, with `granted`, `grantedBy` and `alreadyKnown`), so one verb for two unrelated published writes would be exactly the collision the **Alignment Findings** table exists to prevent.
`place` mints a verb with no precedent in the tree and orphans the `awarded` outcome token the member answers with.

Canonical mapping: `awardComponents` (`src/systems/companionComponentAward.js`); `Fabricate.awardComponents` (`src/bootstrap/companionFacade.js`); `COMPONENT_AWARD_MESSAGE_KEYS` / `COMPONENT_AWARD_ENTRY_OUTCOMES` / `AWARD_ENTRIES_MAX` (`src/systems/companionContract.js`)

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/gathering-and-harvesting/spec.md, issue #1301

## Currency Credit

It is the first world-scoped currency member that WRITES: it resolves the denomination through the same resolution `checkAffordability` uses, so the check and the credit cannot disagree about what a unit is; it requires a positive safe-integer amount rather than truncating one; and it reaches the configured coin spender's `refund` directly, never `refundCurrencySpends`, which for a recipe-less request returns a silent `{ valid: true, groups: [] }` success that credits nothing.
Its `credited` scalar carries THREE values across four outcomes: the amount when Fabricate observed the credit, `0` for `creditNotConfigured` and for every refusal taken before any mechanism ran, and `null` for `creditFailed` and `creditUnavailable` alike — `0` means Fabricate can PROVE nothing moved and `null` means it cannot say.
Under `spendStrategy: "macro"` it runs the GM's `increment` macro with `caller: "award"`, the first companion-reachable occasion for that key and the second occasion for that macro.
It is named `credit` rather than `award`, because `CURRENCY_SPEND_CALLERS.award` is already set by `checkAffordability` (`currencyAffordance.js`).
An `awardCurrency` member would make `caller: 'award'` true of a member named `checkAffordability` and of one named `awardCurrency`, distinctive of neither and a live overload of a token a GM's macro branches on.
`creditCurrency` also keeps the rule that every `stable` member's success outcome is its own verb (`granted`, `affordable`, `rolled`, `decided`).

Canonical mapping: `creditWorldCurrency` (`src/systems/currencyAffordance.js`); `Fabricate.creditCurrency` (`src/bootstrap/companionFacade.js`); `CURRENCY_CREDIT_MESSAGE_KEYS` / `currencyCreditResult` (`src/systems/companionContract.js`)

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/data-models/spec.md, issue #1301

## Pooled Holdings

The two words are one letter apart in intent and must never be swapped.
Published as the companion pair `game.fabricate.readPooledHoldings({ actorUuids, costs })` and `game.fabricate.consumePooledHoldings({ actorUuids, callSite, costs })` (issue 1342).
The consume is GM-gated and the read admits a GM or the owner of every actor in the set; both address their actors by **UUID**, not id, because `game.actors.get()` cannot distinguish an unlinked token actor from its world prototype — a tolerable ambiguity for every member that GIVES and a corrupting one for the first that DELETES.
The READ takes human-written NAMES or ids on all four cost axes (`component`, `currency`, `tool`, `tag`), answers the canonical ids each resolved to, reports `ambiguous` rather than silently first-matching, writes nothing, and is **exact at read time and NOT a reservation** — nothing stops an item moving before the consume.
The CONSUME takes RESOLVED IDS only, serves `component`, `tag` and `currency` (a `tool` cost answers `costTypeUnsupported`; tool WEAR is out of scope), settles components FIRST, tags from the stock they leave, and coin LAST because a deleted component has an exact inverse (`toObject()` snapshot, re-created `{ keepId: true, keepEmbeddedIds: true }`) while a currency give-back may be absent or lossy, refuses a currency cost UP FRONT as `creditNotConfigured` in a world that has published no way to return coin, is **all-or-nothing** and **NOT idempotent**, and answers a `ledger` naming which document on which actor paid.
`null` means Fabricate CANNOT SEE and `0` means it can PROVE none, on the **Currency Credit** rule; a tool answers a **Required Tool Display State** and its `sufficient` is `state === 'present'` and nothing else.
A tag cost's stacks are those whose own tag flag carries the system's tag id, or that `findComponentItems` answers for one of the system's components carrying it, never by a case-insensitive name, drawn in actor order and then item order; a tag reading counts what the request's component costs leave, so the read predicts the consume.
A read does not take one tag reading's stock from another, so overlapping tag costs are judged by the consume alone.
A non-GM reader in a `macro` world sees its currency as `null` and runs no `balance` macro.
A currency row's `requested` echoes the caller's own unit while its `consumed` is in the TERMINAL BASE UNIT — a 2 gp cost reads `requested: 2, consumed: 200` — because a payer's share converted back is fractional and a collapsed take discards per-actor attribution.

Canonical mapping: `readPooledHoldings` (`src/systems/companionPooledHoldings.js`); `consumePooledHoldings` (`src/systems/companionPooledConsumption.js`); `pooledItemOrder`/`planFirstFitDrain` (`src/systems/pooledAllocation.js`); `planTagDrain`/`drainComponentBuckets` (`src/systems/companionPooledTagAllocation.js`); `_requireOwnerActors` (`src/bootstrap/companionFacade.js`); `readPooledCurrencyBalance`/`consumePooledCurrency` (`src/systems/currencyAffordance.js`); `POOLED_COST_TYPES` / `POOLED_HOLDINGS_READ_MESSAGE_KEYS` / `POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS` / `POOLED_ACTORS_MAX` / `POOLED_COSTS_MAX` (`src/systems/companionContract.js`)

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/data-models/spec.md, issue #1342, issue #3546

## Recipe Fragment

This replaces the legacy `TeaserFragment` name.

Canonical mapping: Domain decision; runtime still uses `FragmentDiscoveryHook` / `teaserConfig` aliases

Spec reference: issue #119

## Discovery Mode

This replaces the legacy `teaser` naming family.

Canonical mapping: Domain decision; runtime still uses `teaserConfig` / `Recipe.teaser` aliases

Spec reference: issue #119

## Hidden Result

A GM marks a component result as hidden until crafted, and may give it a stand-in name and a hint.
Until a character has made it through the recipe, a player reads the stand-in, the question glyph and the quantity, and nothing of the component.
The stand-in is the name, hint and question glyph a player reads in place of the component; its name defaults to "Unknown item", in chat as well as in the Crafting tab.
Showing a hidden result again keeps its stand-in words in the draft until the recipe is saved, and a saved shown result stores none.
A disclosure is what a recipe line tells players about its component, Tool or result, of which hiding is one part; it is unrelated to **Realm Disclosure**.
Only a component result can be hidden, and it is offered only in the modes whose recipes the Crafting tab's standard body draws: simple, both routed modes and progressive.
Hiding is a disclosure guarantee in Fabricate's own windows and projections and is not confidentiality, because the recipe definitions and each character's discoveries replicate to every client.

Canonical mapping: `Result.disclosure.hidden`, `hiddenName` and `hiddenHint`; `normalizeDisclosure` and `readsDisclosure` (`src/models/disclosure.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-entity-editors/spec.md

## Result Discovery

The record that this character has made this component through this recipe.
The secret is that the recipe makes the component, and not what the component is, so the key is the recipe and the component and never a result id: a character may own the component from elsewhere, and converting a row to a choice group mints a new id for the same reward.
Recording happens in every resolution mode, wherever an award runs, and only for an award made while the result is hidden, so hiding a result later hides it again from a character who made it before.
A knowledge reset that clears discovery clears these entries, and erasing one recipe leaves them.
The flag is keyed by recipe id, then component id, and each entry holds a `discoveredAt` time.
It is not recipe discovery: **Discovery Mode** and `discoveryProgress` decide whether a character can see a recipe, and nothing here does.

Canonical mapping: `Actor.flags.fabricate.discoveredResults`; `recordDiscoveredResults` (`src/systems/discoveredResults.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Veiled

A **Hidden Result** is veiled for one reader when the reader's character has not made it through this recipe, the reader is not a GM and the system's mode reads disclosures.
A veiled row carries the stand-in only, with no id, name, image, tags, essences, complications, description or uuid of the component.
One predicate decides it for the Crafting tab, the Journal and the Inventory tab.
A chat card has no single reader, so it names the stand-in for any hidden result the craft did not award.
The reader that answers the question fails closed: a projection built without one veils every hidden result.

Canonical mapping: `resultIdentityReader` (`src/ui/presenters/resultIdentity.js`)

Spec reference: openspec/specs/recipe-visibility/spec.md, openspec/specs/ui-crafting-app/spec.md

## Source UUID

`getCompendiumSourceUuid()` resolves only the **compendium source** (`_stats.compendiumSource`, with the legacy `flags.core.sourceId` fallback).
It is distinct from the **world-duplicate source** (`_stats.duplicateSource`), which Foundry stamps when a world Item is duplicated from the sidebar.
Whether a drag into an actor also stamps it depends on the core build: core 14.365 does not, so an owned copy there carries no back-reference to the world Item it was dragged from, and resolves through the durable `roles[systemId]` leaf it inherits or through its **Source UUID**.
A shared **Source UUID** proves descent from one compendium entry, not that two Items are the same thing; see **Derivative Source**.

Canonical mapping: `getCompendiumSourceUuid()` in `src/utils/sourceUuid.js`

Spec reference: openspec/specs/recipe-visibility/spec.md

## Item Source Reference Chain

An owned item is resolved to the single component it IS through the shared, list-aware, **system-scoped** resolver `resolveComponentForItem(item, components, systemId)` (boolean companion `itemResolvesToComponent`): its durable identity tier — `flags.fabricate.roles[systemId].componentId`, then the legacy scalar `flags.fabricate.componentId` — matches a named component **exclusively** when that id is present in the system's candidate set (siblings fail closed); otherwise it falls through to the raw-reference intersection of this chain against the component's declared references (`registeredItemUuid`, `originItemUuid`, `aliasItemUuids`), unchanged.
`systemId` is threaded because component ids are not globally unique (copy-import preserves them), so identity is scoped per system.
The resolver serves every source-reference consumer — crafting ingredients, crafting/gathering Tool presence, essence/used-by resolution, owned-item repair, gathering award-stacking, alchemy signature matching, and canvas Item→Tool drop — so a drag/duplicate copy of a component's source world item is recognized everywhere, while a copy carrying a distinct durable identity is NOT mis-attributed via a transitive `duplicateSource`.
The separate **name fallback** some callers apply after the resolver returns null is not part of this matcher and is deferred to issue #557.
**Identity decisions use narrower sets, and never `_stats.duplicateSource`.**
Import de-duplication (`addItemFromUuid`) keys on the source's own uuid plus its compendium **Source UUID** (`getItemIdentityReferences()`), and drops the **Source UUID** too when the source is a clone or a **Derivative Source**.
Source-metadata propagation (`refreshComponentMetadataForUpdatedItem`) keys on the edited Item's own uuid alone (`getOwnSourceUuids()`): the edited Item's compendium and duplicate sources name sibling Items, so a sidebar duplicate, a derivative, an unregistered world copy and an actor-owned copy never rewrite a component they are not registered to.
A pack Item's own uuid is read in both spellings, with and without the document-type segment.
This keeps a world Item duplicated from another world Item (the sidebar Duplicate stamps `duplicateSource` on the copy) as a distinct component instead of merging it with — or rewriting — the original.
`flags.fabricate.mythwrightId` and similar importer/pack bookkeeping ids are never matching keys.

Canonical mapping: `getItemSourceReferences()` / `getItemIdentityReferences()` / `getOwnSourceUuids()` / `getDuplicateSourceUuid()` / `resolveComponentForItem()` / `itemResolvesToComponent()` in `src/utils/sourceUuid.js`; `RecipeManager.toolMatchesItem`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Derivative Source

Whether a source is a derivative is decided by a name comparison, trimmed, whitespace-collapsed and case-insensitive.
The source's stored name (`_source.name`, else `name`) is compared against the compendium document's stored name and, when the Babele translation module recorded one on that document, its `flags.babele.originalName`.
The source's own `flags.babele.originalName` is never read, because an Item built from a translated entry inherits that entry's flags and would always match it.
A source whose **Source UUID** does not resolve, or a comparison in which either side has no name, is not a derivative.
The unresolvable-source rule then keeps Items sharing that entry apart, as set out below.
The motivating case is the dnd5e spell scroll (issue 2217): dnd5e builds every scroll of one level from that level's template entry, so scrolls registered from freshly built Items shared one **Source UUID** and each overwrote the component the last one registered.
The test errs toward a separate definition: a renamed copy of a compendium entry is a derivative, so it does not claim the entry, and an owned Item dropped straight from the pack does not resolve to it by source reference; the GM hands out copies of the registered Item instead.
It is told apart from a clone by the absence of `_stats.duplicateSource`, and from a double import (two world copies of one entry that keep its name, which still de-duplicate to one definition) by its name.
Unlike a clone's stripped provenance, a derivative's `_stats.compendiumSource` stays on the Item.
The gate decides only what a new definition claims.
Find-existing prefers the definition claiming the source's own uuid, and re-registering such a source neither adds nor releases a compendium-source claim: a registered derivative renamed back to its entry's name stays on its own uuid, and one registered before the gate moves its `originItemUuid` to its own uuid on its next import and keeps the entry's uuid in `aliasItemUuids`.
For a recipe item and a tool, a durable `roles[systemId]` leaf a derivative inherited from a stamped entry is an inherited marker, passed over and (on a world source) overwritten, when the definition it names claims none of the source's own uuids and does not carry its stored name; a component's find-existing reads no durable leaf.
The same leaf test applies to a source whose compendium source does not resolve, so its leaf is honoured only when the named definition claims the source's own uuid or carries the source's stored name.
The **unresolvable-source rule** is separate from the derivative gate: for every kind, find-existing does not match through a compendium source that does not resolve, because the registration records it only as an alias.
Such a source matches only a definition claiming its own uuid, so Items sharing the entry register separately as components, recipe items and tools, and importing one again finds its definition by its own uuid.
A source does not resolve when its pack is missing (its module or system is disabled or uninstalled, or held back by a core compatibility gate), its entry was deleted, or the server lookup failed.
A component records the alias only when no other component of its system, and no World Component other than the one it adopts, claims it, compared without a pack uuid's document-type segment.
A first import that withholds the alias still reports its `sourceFallbacks` entry.
The split is permanent once made: restoring the entry does not rejoin the Items, and the recovery is to delete the extra definition, then either restore the entry and import again or, for a component, replace-source the Item onto the original component.
Replace-source keeps refusing an Item whose unresolvable source another component of its system claims.
Neither the gate nor the unresolvable-source rule un-merges: a component that absorbed several derivatives, or several Items sharing an unresolvable entry, before it holds each one's uuid in `aliasItemUuids` and still matches them, and the recovery is to delete that component and import the Items again.
The derivative gate is a registration and source-replacement rule only, and the unresolvable-source rule is a registration rule only: the runtime matchers have neither, so an owned copy with no leaf whose only source reference is an unresolvable compendium source resolves to the first definition claiming it.
Repair Item Data applies own-uuid precedence and the clone-gate alone, so an unregistered derivative whose **Source UUID** a definition still claims is stamped with that definition's id.

Canonical mapping: `isDerivativeOf` / `resolveImportedComponentSourceData` in `src/systems/manager/itemSources.js`; `storedMatchName()` / `normalizeMatchName()` / `getOwnSourceUuids()` / `findRegisteredDefinition()` / `settleCompendiumClaim()` in `src/utils/sourceUuid.js`; `resolveSourceRepairOwner` in `src/systems/SourceIdentityService.js`

Spec reference: openspec/specs/data-models/spec.md (Registration Source Identity; Component requirement 9), openspec/specs/recipe-visibility/spec.md, issue #2217

## Recipe Item Match Tiers

The list-aware `identity` tier is evaluated first: the durable per-system `flags.fabricate.roles[systemId].recipeItemDefinitionId` leaf (the third `roles` sibling after `componentId` and `toolId`), then the legacy scalar `flags.fabricate.recipeItemDefinitionId`, a transitional read-only fallback.
Each names a definition in the candidate set exclusively and otherwise falls through.
Among the source tiers the first match wins with no fall-through: `uuid` is the item's own uuid in the definition's union refs, `compendium` is the item's compendium **Source UUID** in the union, and `duplicate` is the item's `_stats.duplicateSource` in the union.
Definition ids are NOT globally unique (generated per system), so `systemId` scopes the identity tier exactly like components; a dotted/unsafe id degrades to the legacy-scalar + source-uuid tiers (warn once), never throws.
There is **no clone-gate** and no derivative gate at match time (tier 3 is always trusted).
The clone-gate is a **registration, source-replacement and source-repair** rule: a world source Item carrying `_stats.duplicateSource` at registration is a duplicate and keys on its own uuid only (excluding the inherited compendium source), so a registered duplicate becomes a NEW definition instead of overwriting the original.
The derivative gate is a **registration and source-replacement** rule that keys a **Derivative Source** on its own uuid in the same way; source repair applies the clone-gate and own-uuid precedence only.
Registration stamps the durable flag and strips a clone's stale `_stats`, and leaves a derivative's `_stats.compendiumSource` on the Item.
A primary-GM one-shot auto-stamp backfills the flag on existing sources; its recipe-item arm reads `originItemUuid` alone, with NO `registeredItemUuid` fallback, unlike the component and tool arms which read `originItemUuid || registeredItemUuid` (`autoStampRecipeItemSources` vs `autoStampComponentSources` and `autoStampToolSources` in `SourceIdentityService.js`) — a recipe item's `registeredItemUuid` is set once at registration and never refreshed on re-registration, unlike a component's (`CraftingSystemManager.js:1288-1291` vs `:2552`), so falling back to it here would risk stamping a document the flag no longer names; the GM **Repair Item Data** action reconciles both kinds across world items, packs, and actor inventories, with a guardrailed name-assisted re-point.
Within that reconciliation, the tools kind alone filters out any tool with neither `originItemUuid` nor `registeredItemUuid` (`buildRepairKinds`, `SourceIdentityService.js`); an alias-only tool is genuinely representable (`normalizeTool` preserves `aliasItemUuids` whether or not a primary ref is present, `src/systems/normalize/tools.js:46-59`) and matchable by the same resolver the component and recipe-item kinds use, so the exclusion is a deliberate narrowing rather than a no-op, pinned as intended behaviour by issue #1699's revision — no comment, spec or issue history states why a tool must clear that bar before the component and recipe-item kinds are asked to.
Its remit is every PROJECTION of a definition’s resolved source document, not identity alone: the same action also refreshes each component’s and recipe-item’s stored **description** by resolving that definition’s own source reference through Foundry’s enricher (issue 800), which — unlike the identity walk — reaches sources in LOCKED packs.
The bulk on-drop auto-learn path refuses a tier-4-only match **only for a registered definition** (one with an `id`).
A recipe linked solely by the legacy `linkedRecipeItemUuid` — an un-migrated book or a standalone alchemy formula item — resolves through an id-less synthetic entry (`{ id: null, originItemUuid }`) that the auto-stamp can never reach (it iterates `system.recipeItemDefinitions`), so tier 4 is the only signal it can ever produce; refusing it would disable that item's on-drop learning permanently rather than transitionally, so the guard checks `definition.id` and lets an id-less link auto-learn.

Canonical mapping: `matchRecipeItemDefinition()` / `getItemMatchUuids()` in `src/utils/sourceUuid.js`; `resolveImportedSourceData` in `src/systems/manager/itemSources.js`; `CraftingSystemManager` `_stampSourceIdentity` / `autoStampRecipeItemSources` / `repairItemData`; `src/systems/SourceIdentityService.js` (`stampSourceIdentity`, `autoStampRecipeItemSources`, `repairItemData`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md

## Component Source Actor

Fabricate searches the selected component source actors for ingredients and, when visibility rules allow, recipe-item matches.
The crafting actor receives created results, but ingredient consumption may come from any selected component source actor.
This is distinct from a component's `originItemUuid` or an owned item's source UUID.
Component source actors apply to crafting and recipe-knowledge evaluation, and pay a gathering task's Consumed Requirements after the gatherer; they are not the source of gathering Tools.

Canonical mapping: `componentSourceActors`, `componentSourceActorUuids`, `lastComponentSources`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/recipe-visibility/spec.md

## Gathering Actor

Gathering _attempt authorization_ is based on actor resolution and Foundry ownership/permission only; Fabricate does not exclude actor document types such as NPCs or groups by type.
Gathering Tools and results are resolved against this actor, not against component source actors.
The remembered `lastGatheringActor` preference is cleared only when the actor no longer resolves or is no longer selectable for the current user, and that startup cleanup stays ownership-based (it does not narrow by the Player Character concept).

Canonical mapping: `lastGatheringActor`, `isGatheringActorSelectableByUser()`, `cleanupStalePreferences()`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-gathering-app/spec.md

## Player Character

`'character'` always counts and cannot be removed; a GM may add further actor types the active game system declares, through a settings-menu picker, and `resolvePlayerCharacterTypes()` unions the additions with `'character'` by construction.
The concept now governs FOUR surfaces: the actor-selection top bar, the GM gathering-stamina roster, the manager's Access and Knowledge rosters, and the party member picker.
A _selectable_ Player Character on the bar and the stamina roster is such an actor the user owns (non-GM) or any such actor (GM); the Access roster, Knowledge roster, and party picker apply the type filter alone with no ownership narrowing, since those are GM-only admin views.
It is deliberately distinct from three predicates it must NEVER be narrowed to match: gathering attempt authorization (ownership-based, unaffected by actor type), write permission (`selectWritableActors`), and access-grant resolution (which resolves granted character ids over every world actor with no type filter).
An unknown or stale configured type id is inert (matched by no actor) and is never auto-pruned.

Canonical mapping: `isPlayerCharacterActor()`, `isSelectableBarActor()`, `getBarSelectableActors()`, `game.fabricate.listSelectableActors()`, `resolvePlayerCharacterTypes()`; distinct from `isGatheringActorSelectableByUser()`, `selectWritableActors()`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-integration/spec.md

## Selectable Actor Listing API

`game.fabricate.listSelectableActors()` returns redaction-safe display records of the form `{ id, uuid, name, img }` (and no other actor internals) for the calling user's selectable Player Characters — owned for non-GM, all for GM, narrowed by `isPlayerCharacterActor` against the GM-configured player-character actor types (`resolvePlayerCharacterTypes()`).
It does not reuse or expand gathering attempt authorization.

Canonical mapping: `listSelectableActors()` in `src/bootstrap/gatheringFacade.js`, `getBarSelectableActors()` in `src/bootstrap/gatheringRuntime.js`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Remembered Gathering Actor

It reads and writes the existing `lastGatheringActor` client setting through `game.fabricate.getSelectedGatheringActorId()` / `setSelectedGatheringActorId(id)`; no new persistence key is introduced.
`listGatheringForActor(options)` defaults `rememberedActorId` to this persisted value (or `null` when unset) while an explicit `rememberedActorId` in `options` overrides it.
The listing resolves a remembered id against its **ownership** selectable list (not the Player Character list), so a legacy persisted owned non-PC id MAY be honored on the first fetch; the actor-bar store converges it by falling back to the first Player Character and re-persisting, after which the store and persisted setting agree (the "single source of truth" guarantee holds _after convergence_).

Canonical mapping: `lastGatheringActor`, `getSelectedGatheringActorId()`/`setSelectedGatheringActorId()`, `listGatheringForActor()` `rememberedActorId` default

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-gathering-app/spec.md

## Actor Selection Top Bar

Its left side is a portrait + caret trigger opening a searchable popover of selectable Player Characters; its right side carries tab-specific context (current weather + time-of-day + current-realm context on the `Gathering` tab only).
The realm chip is driven by the **listing-level realm context** (a party/system property surfaced independent of environment selection), NOT by a selected environment, so it appears whenever the realm subsystem is enabled for the active gathering system — including the all-environments-locked / no-current-realm state, where it shows a "No current realm" placeholder.
It carries an accessible name and announces value changes through a polite live region; it is omitted (selection-driven fallback) when more than one realm-enabled gathering system is present.
Selection and realm/conditions state flow through a single shared store (`services.actorBar`) read and written by both the shell and the gathering tab, never per-tab prop drilling.

Canonical mapping: `ActorSelectTopBar.svelte`, `createActorBarStore()` (`services.actorBar`), `src/ui/svelte/stores/actorBarStore.svelte.js`

Spec reference: openspec/specs/ui-gathering-app/spec.md

## Shopping List

It is derived state, not a persisted aggregate.

Canonical mapping: `shoppingListAggregator.js`, `craftingStore`

Spec reference: issue #11, issue #12

## Workbench

Displayed as compact entries with quantity badges.
Components move between the component inventory and the workbench.
Derived state, not persisted.
Owned by the new `alchemyStore` (NOT `craftingStore`).
Submitting brews via the engine (`submitAlchemyAttempt` -> `executePublicBrew` -> `craftAlchemy` start, then execute when ready), which is authoritative; a matched version-1 brew spends every submitted unit at start, from the submission only.

Canonical mapping: `alchemyStore.workbench` (`src/ui/svelte/stores/alchemyStore.svelte.js`); `src/ui/svelte/apps/alchemy/Workbench.svelte`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## Workbench Status Mode

Advisory + engine-authoritative: `ready`/`assembling` are scoped to learned recipes reducible to a concrete plain-component multiset; a rich signature (alternatives/tags/essences/multiple sets) fails safe to `untried`.
Undiscovered recipes and never-tried dead-ends both present as `untried`.

Canonical mapping: `alchemyStore` mode resolution; `canonicalSignatureKey` (`src/utils/alchemySignatureKey.js`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## Alchemy Dead-End Memory

It is the ONLY thing that flips a bench from `untried` to `no-reaction`, is leak-safe (a fizzle matches no enabled recipe), and is distinct from run history.
Read/written via `getFabricateFlag`/`setFabricateFlag` (doubly-nested `flags.fabricate.fabricate.alchemyDeadEnds`).

Canonical mapping: `Actor.flags.fabricate.alchemyDeadEnds`; `CraftingEngine._recordAlchemyDeadEnd`; `AlchemyListingBuilder` fizzle-key projection

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipe-visibility/spec.md, openspec/specs/recipes-and-steps/spec.md

## Component Palette

Each entry shows image, name, and available quantity (inventory minus workbench).

Canonical mapping: Derived from actor inventories + system components

Spec reference: openspec/specs/resolution-modes/spec.md

## Entity Tint

Other wording for the same concept, such as tint, preset, colour token or tag token, names the `colorToken` value and is not a second term.
The wording "palette key" is not canonical: say tint or tag token.
Do not call it a palette: `Component Palette` is the unrelated grid of components, so say tint or tag token.
A tint colours a glyph, a badge ink and a bar fill, and it is never a chip background.
The offered set follows a stated rule: a tint is pickable unless it is a neutral that would read as body text or a disabled state, or it is bound to a fixed brand site.

Canonical mapping: `MANAGER_COLOR_TOKENS` (the ten offered tokens in render order), `ESSENCE_COLOR_TOKENS` (the essence vocabulary), `BIOME_COLOR_TOKENS` and `GATHERING_BIOME_COLOR_TOKENS` (the biome vocabulary, with `customColor` as the biome-only sibling)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/design-system/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Auto-Fill

Scoped to recipes reducible to a concrete plain-component multiset; rich signatures are shown but not auto-filled (client fails safe to `untried`).
Not a separate per-recipe button.
Reuses the ingredient expansion logic from signature matching.

Canonical mapping: `alchemyStore.selectRecipe`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/recipe-visibility/spec.md

## Check

One roll engine (`src/systems/checkRoll.js`) exposes three runners: `runFormulaPassFail` (roll vs a target met or strictly exceeded according to `thresholdMode`, over or under by the check's **Check Evaluation** → `pass`/`fail`), `runFormulaProgressive` (roll total IS the numeric value progressive awarding spends against result difficulties — **no DC**), and `runFormulaRouted` (map the total onto a named **Outcome Tier** whose name routes to a result group).
A `label` (`Crafting`/`Salvage`/`Gathering`) only customises failure-message wording; the result shape is identical across activities.
The persisted system keys are `craftingCheck`, `salvageCraftingCheck`, and `gatheringCraftingCheck` — the `*CraftingCheck` naming is kept **verbatim for back-compat** even though the model is now activity-agnostic, so `gatheringCraftingCheck` is the gathering check, NOT misplaced crafting config.

Canonical mapping: `runFormulaPassFail`/`runFormulaProgressive`/`runFormulaRouted`/`evaluateCheckRoll` in `src/systems/checkRoll.js`; `system.{craftingCheck,salvageCraftingCheck,gatheringCraftingCheck}`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Check Evaluation

Each of the eight normalized check subobjects (crafting and salvage simple, routed and progressive; gathering routed and progressive) retains an `evaluation` record, even when its selected mode does not read some of its product, direction, target or pool settings.
The record defaults to `sum/over`; the activity runners and the prepared evaluator grade a summed total over or under a fixed or character-value target, while the Checks Studio preview and odds still grade every record as `sum/over`.
Recipe tiers retain nullable `adjustment` and `successes` siblings beside `dc`, and relative outcome tiers retain a nullable `adjustment`; under a character-value target the tier `adjustment` is the **Difficulty Adjustment**, and under a multiplier a relative tier's `adjustment` is its multiplier.
The private crafting and gathering prepared check descriptors clone that authored record beside the prepared formula, and capture the resolved pre-modifier target as `decisionPolicy.target` beside `decisionPolicy.targetSource`, with `decisionPolicy.dc` naming only a fixed target.
They stay in the issuing authority instance and are neither the public executed `resolutionSnapshot` nor a replicated ledger flag.

Canonical mapping: `normalizeCheckEvaluation`/`normalizeNullableAdjustment`/`normalizeNullableSuccesses` in `src/systems/normalize/checkEvaluation.js`; `activeCheckEvaluation` in `src/systems/checkTarget.js`; `sumGrading` in `src/systems/checkRouting.js`; `system.{craftingCheck,salvageCraftingCheck,gatheringCraftingCheck}`; `CraftingEngine.describeVersionedStageCheck`, `GatheringEngine._versionedCheckDescriptor`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Situational Bonus Offer

`offerSituationalBonus` normalizes to `true` unless the stored value is exactly `false` (`normalizeSituationalBonusOffer` in `src/systems/normalize/craftingCheck.js`), and is carried beside `evaluation` on all eight normalized check sub-objects.
It survives `checkDraftClone.js`'s clone functions, the Studio's save wiring, schema-6 export/import, and `copyPassFailCheckFields`'s crossing of the routed-by-ingredients boundary in `src/systems/manager/resolutionModeChange.js`.
It is a display flag only: the Studio's `CheckPromptOptions.svelte` toggle writes it, and the roll prompt (`RollPrompt.svelte`, `rollPrompt.js`) reads it to decide whether the interactive roll prompt's **In the roll prompt** group shows a **Situational bonus** field at all, and with it `false` the prompt shows no bonus field, caption or help text, so the shared `Modal`'s initial focus falls through to the Roll button.
`allowsSituationalModifier` (threaded from each activity's own usability check, read at `checkRoll.js:501`) is the SEPARATE authority gate a decision's typed bonus is checked against, and it is never derived from the offer: a Tool bonus, an eligible named modifier, and a programmatic bonus a Macro or companion module supplies all keep applying while the offer is off.
A bulk prompt hides its bonus field only when every usable subject's check has the offer off, and a companion call through `rollActorCheck`/`resolveBulkCheckDecision` always offers the field regardless of any system's own offer.

Canonical mapping: `normalizeSituationalBonusOffer` in `src/systems/normalize/craftingCheck.js`; `CheckPromptOptions.svelte` (writes); `RollPrompt.svelte` and `rollPrompt.js` (read); `allowsSituationalModifier` in `src/systems/checkRoll.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-crafting-app/spec.md

## Advantage Rule

The `advantage` record (issue 2007): `mode: 'off' | 'keep' | 'bonus'` for summing (default `keep`, an unknown token reads `keep`), integer `extraDice` 1-4 (default 1), string `bonusExpression` (default `'1d6'` when absent or not a string, any string including `''` kept verbatim), `offerDisadvantage` (true unless explicitly `false`), `countEnabled` (true unless explicitly `false`), and integer `countDice` 1-5 (default 1).
It is normalized once by `normalizeCheckAdvantage` and carried beside `evaluation`, NEVER inside it, on all eight normalized check sub-objects; an out-of-range integer clamps and a non-integer takes its default, and all six keys are retained whatever the evaluation, though summing reads only the first four and counting only the last two.
It survives `checkDraftClone.js`'s clone functions, schema-6 export/import with no migration, and the prepared descriptor's `checkConfig` snapshot.
A **Standalone Check Roll** authors no rule of its own and rolls under the untouched default record (`mode: 'keep'`, one extra die, disadvantage offered), by maintainer ruling R2.

Canonical mapping: `normalizeCheckAdvantage` in `src/systems/normalize/checkAdvantage.js`; spread in `src/systems/normalize/craftingCheck.js`, `checkDraftClone.js` and `copyPassFailCheckFields` (`src/systems/manager/resolutionModeChange.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/companion-api/spec.md

## Keep (Roll Extra, Keep One)

Under an **Advantage Rule**'s `mode: 'keep'`, the offer and the roll both key off `findKeepGroup`, the one eligibility predicate reading the post-shim AUTHORED formula alone: it never reads Tool terms, library fragments, the deferred `playerPicks` slot, a situational bonus, or a bonus-die expression, and it never searches past the formula's first top-level dice group.
That group qualifies only as a literal plain `NdS` with no modifier of its own, in an additive position; a modified group (`1d6x`, `2d20kh1`), a nested group (`(1d20+2)*2`, `max(1d20,10)`), a dynamic count or face, or a non-additive position (`10 - 1d20`, `1d20 * -1`) all refuse, and refusal offers no keep at all.
When it qualifies, `checkKeepTransform.js` mutates the CONSTRUCTED `Roll`'s own `Die` term rather than rewriting any string: it sets `term.number` to the group's count plus `extraDice`, pushes a `kh{n}`/`kl{n}` keep modifier where `n` is the group's original count, and calls `roll.resetFormula()`, because the chat context, `toJSON`, `Roll.fromData` and `clone`/`reroll` all read the cached `_formula`.
Advantage keeps the highest dice on `sum/over` and the lowest on `sum/under`; Disadvantage keeps the opposite.
Refusing a modified group is deliberate: Foundry applies modifiers in array order and ranks a keep by raw face, never by success or `count`, so the better keep on a `cs`/`cf`/`x` group would follow the comparator rather than the check's own direction.

Canonical mapping: `findKeepGroup` in `src/utils/craftingCheckExpression.js`; `src/systems/checkKeepTransform.js` (`locateKeepTerm`, `applyKeepTransform`, `evaluateKeptRoll`)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md

## Bonus Die

Under an **Advantage Rule**'s `mode: 'bonus'`, the check's own dice never change; instead `bonusExpression` (grammar: dice and numbers joined by ASCII `+`/`-`, proved rollable by a maximized evaluation, NEVER `Roll.validate`) contributes a separate dice expression.
A `sum/over` check appends `+ (E)`/`- (E)` to the working formula after the situational bonus, joining the main roll under the next free dice-group id, so no authored group moves.
A `sum/under` check pre-rolls `E` once, UNSIGNED, and lets Disadvantage's `negate` flag lower the target by its total rather than posting a negated roll, so the card and Dice So Nice show the unsigned expression.
A count check ignores `bonusExpression` entirely: its own **Advantage Offer** always answers `kind: 'count'`.

Canonical mapping: `isBonusExpression`, `bonusOffer` in `src/systems/checkAdvantage.js`; `advantageContribution`, `appendAdvantageBonus` in `src/systems/checkRollDecision.js`

Spec reference: openspec/specs/resolution-modes/spec.md

## Advantage Offer

`resolveAdvantageOffer` is the one derivation every prompt producer, descriptor transport and the engine's authority gate read, answering `{ advantage, disadvantage, kind: 'keep'|'bonus'|'count'|null, detail }` from an **Advantage Rule**, the check's evaluation, and its authored formula.
A count check offers both buttons whenever `countEnabled`, whatever its formula; a summing check offers a keep only when `findKeepGroup` proves the first dice group, and a bonus only when `bonusExpression` passes the grammar and, with a `Roll` injected, proves rollable.
`intersectAdvantageOffers` answers one offer for a batch: a button is offered only when every usable subject's own offer includes it, and `kind`/`detail` are kept only when every subject agrees, else `kind: 'mixed'` with no detail so no sub-label renders.
Every transport — the versioned descriptors, `publicPrompt`, the Journal adapter, the token `decisionPolicy`, and `safePrepareRecord` — carries the allowlisted `advantageOffer` `publicAdvantageOffer` produces, NEVER the raw rule, and the engine's authority gate enforces both directions from that same offer: a decision naming a choice the offer excludes rolls normally, whatever its transport.

Canonical mapping: `resolveAdvantageOffer`, `intersectAdvantageOffers`, `publicAdvantageOffer`, `offeredDecision` in `src/systems/checkAdvantage.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/companion-api/spec.md

## Count Check

`evaluation.product === 'count'` rolls a dice pool of `pool.die`-sided dice sized by `pool.base`, counts how many individually qualify against `pool.threshold` in the check's `direction`, subtracts any the cancel rule removed, and grades that net **successes** count against `pool.required`, reading neither `dc` nor `target`.
A zero-or-negative pool fails outright under `pool.zeroPoolFails` (the default) with no `Roll` constructed, distinct from a pool that rolls and comes up short.
`pool.explode` re-rolls an extra die when the best qualifying face for the check's `direction` comes up, or a named face onward (once or every time), and `pool.cancel` removes a success on the worst face instead, or a named face onward; the player-visible copy is "best face explodes" and "worst face cancels".
`pool.modifierDestination` routes every applied Check Modifier and situational bonus to the pool ("Each adds dice") or the threshold ("Each moves the threshold"), never onto a summed total, because a count check keeps none.
A **Standalone Check Roll** names an unresolved or non-numeric `pool.base`/`pool.threshold` `poolUnresolved`, and an invalid `die`, `explode`, `cancel`, or the settled pool itself `evaluationInvalid`; every other activity resolves the same failure through its own misconfigured **Target Refusal** answer instead, naming the input in `data.refusedInput`.

Canonical mapping: `resolvePool`/`countFacePredicates`/`projectCountResults`/`describedFaceRules` in `src/systems/countEvaluation.js`; `evaluateCountCheckRoll` in `src/systems/countCheckRoll.js`; the registered `CountRoll` in `src/systems/countRoll.js`; `countPromptFields` in `src/systems/checkRollDecision.js`; `FABRICATE.Check.CountRoll.*`/`FABRICATE.Check.CountRefusal.*`/`FABRICATE.App.RollPrompt.Count*` in `lang/en.json`

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## Evaluation Product

`evaluation.product` (`'sum'` default, or `'count'`) is the "What the roll produces" axis: which of the two grading engines — a summed total against a **Target Source**, or a **Structured Pool** against `pool.required` — a record's authored formula, target, pool, tiers and triggers feed.
A switch is lossless: `normalizeCheckEvaluation` retains every field of the inactive side, so `rollFormula`, `dc`, tier `dc`/`successes`, adjustments, `target`, `pool`, `thresholdMode` and every override survive both ways, and an authored `pool` survives a switch to `sum` and back.
It is offered on every check editor route except gathering's immediate d100 mode and an inactive Alchemy check, because neither reads an evaluation at all.

Canonical mapping: `evaluation.product` in `normalizeCheckEvaluation` (`src/systems/normalize/checkEvaluation.js`); the axis control in `CheckFormulaFields.svelte` (`data-checks-evaluation-product`); `FABRICATE.Admin.Manager.Checks.Count.Product*` in `lang/en.json`

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/data-models/spec.md

## Structured Pool

`evaluation.pool` is the record a **Count Check** grades in place of a formula and target: `die` (an integer at least 2), `base` and `threshold` (each a number literal or a character-value expression resolved the same way a **Target Source** is), `required` (0-20, the successes needed), `modifierDestination` (`'pool'` default or `'threshold'`), `zeroPoolFails`, and the `explode`/`cancel` face rules, each `{ enabled, faces: { kind: 'best'|'worst'|'from', value }, once? }`.
Every field is retained while `product` is `sum` and survives an **Evaluation Product** switch in both directions.
Stepper bounds constrain editing only: a stored value outside them (a fractional pool, a face beyond the die, a non-standard die) is read and rolled exactly as stored, never clamped on load, convert or save.
Choosing a `from` face seeds the pool's current best (explode) or worst (cancel) face, so the UI itself never writes a null face; an imported or API record can still carry one, which the **`countFaceMissing`** readiness issue then blocks on.

Canonical mapping: `evaluation.pool` in `normalizeCheckEvaluation`/`normalizeFaces` (`src/systems/normalize/checkEvaluation.js`); `resolvePool`/`countFacePredicates` in `src/systems/countEvaluation.js`; authored by `CheckCountPoolFields.svelte`, `CheckCountInputField.svelte` and `CheckCharacterValueField.svelte`

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/data-models/spec.md

## Free-Text Counting Formula

The `freeTextCountingFormula` readiness warning: raised while `product` is `sum` and the trimmed `rollFormula` has a die term whose modifier run carries `cs`, `cf`, `even` or `odd`, case-insensitively, with a roll-data path neutralised to `0` first so a path is never misread as a modifier run.
It never fires while `product` is `count`, and is never counted by the enable gate.
It is the one Checks warning whose row can carry an `action` (a **Counting Formula Conversion**) instead of View alone.

Canonical mapping: raised by `checksReadiness.js` (`pushIssue(result.issues, 'freeTextCountingFormula', 'warning', data)`); the lexer `formulaCountsSuccesses` in `src/ui/svelte/apps/manager/checks/countFormulaConversion.js` (shares `src/utils/rollExpressionAverage.js`'s path neutralisation); `FABRICATE.Admin.Manager.Checks.Validation.IssueFreeTextCountingFormula*` in `lang/en.json`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Counting Formula Conversion

The staged `Convert to count successes` row action a **Free-Text Counting Formula** warning offers only for a sum/over, fixed-target check (simple or routed, the only summed grading that measures its count against a DC) whose formula matches exactly: one die term, a directional `cs`, an optional same-side explosion, and an optional worst-side `df` that never overlaps a qualifying face (Foundry's own `_applyDeduct` scores an overlapping face −1 where a **Structured Pool**'s cancel scores it 0), with every copied required count an integer fitting 0-20.
Converting stages `product: 'count'` with the pool, direction and per-die test parsed from the formula, and copies the check's `dc` and every tier `dc` that has no authored `successes` into `pool.required`/`tiers[].successes`, each plus 1 where the check graded `exceed` (ruling: the converted check must pass on exactly the same rolls as the summed one did).
`rollFormula`, every `dc`, and every component or task override are retained verbatim; only `thresholdMode` is rewritten, to the per-die test.
`cf` is never mapped to `cancel`, because it is a positive count of failures, never a deduction (see **Die Qualification Marks**).
Nothing is written until the draft is saved, and Discard restores the summing check.

Canonical mapping: `planCountConversion`/`convertCountingFormula`/`parseCountingFormula` in `src/ui/svelte/apps/manager/checks/countFormulaConversion.js`; grammar verified against Foundry V13.351 and V14.367 dice sources (`.agents/docs/foundry-and-architecture.md`)

Spec reference: openspec/specs/ui-system-studio/spec.md

## Extra Successes

On a counting check's relative outcome tiers, the column labelled `Extra successes` edits the same `outcome.dc` field a summing check calls its DC delta, now read as successes above the check's required count rather than roll total above a DC.
The read-only count band strip draws each relative tier's threshold at `required + outcome.dc`, the best-met tier winning exactly as the runtime routes, and, while `cancel` is enabled, a `Botch` band below zero net successes stands first, ahead of every other tier.

Canonical mapping: `outcomeThresholdLabels(type, 'successes', text)` in `src/ui/svelte/apps/manager/checks/checksCopy.js`; `countGradedBands`/`countTierAt`/`countBandsFor` in `src/ui/svelte/apps/manager/checks/checkBandModel.js`

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-visual-style/spec.md

## Die Qualification Marks

The marks one rolled die in a **Count Check**'s projection can carry, combined on a single tile rather than one tile per mark: `qualified` (met the threshold), `cancelled` (matched the cancel face), and `exploded` (matched the explode face and rolled again, its explosion die its own tile immediately after).
Foundry's `df` deducts a failing face as −1, including one that also qualifies, where a **Structured Pool**'s own cancel rule nets that overlap to 0; `cf` counts failing dice as a positive addition to `DiceTerm#total` and never becomes a mark at all, and neither is ever produced by Fabricate's own count projection.
Rendered by the one shared `DiceTiles` primitive — a pure tile model plus the Svelte component and an escaped-HTML chat renderer share it — glyphed with `aria-hidden` Font Awesome Free icons, capped at 40 tiles with a `+{n} more` overflow, and never a core Foundry dice CSS class.

Canonical mapping: `DICE_TILE_MARKS`/`tileModel`/`tileOf`/`tileLabel` in `src/ui/presenters/countDiceTiles.js`; `DiceTiles.svelte`; `countResult` in `src/ui/presenters/checkDisplay.js`; Foundry `DiceTerm._applyDeduct`/`Die.countFailures` (`client/dice/terms/{dice,die}.mjs`, V13.351 and V14.367)

Spec reference: openspec/specs/design-system/spec.md, openspec/specs/ui-crafting-app/spec.md

## Count Display Evidence

The allowlisted `count` projection `buildCheckDisplay` folds onto every non-secret executed **Count Check**'s `checkDisplay`, from the engine's own unpersisted `countDisplay` and never re-derived from the live check or actor: `die`, `tiles` (a **Die Qualification Marks** tile model), `qualified`, `cancelled`, `net`, `required`, `margin`, `zeroPool`, and the settled `pool`/`threshold` each as `{ base/anchor, terms, rolled/effective }`, `threshold` also carrying the enumerated `source` (`'fixed'`/`'character'`).
It holds literal numbers and those two enumerated words only, never an expression, path, label or policy, so a card that renders it can never leak a hidden formula or DC.
The one exception is a public roll's `boughtDice: { count, marked, resourceLabel }` (issue 2008): the persisted **Bought Dice** count, the original dice the roll marked, and the **Resource Name**, made inert by breaking `[[` and `@` exactly as a check label is; a non-public roll folds no `boughtDice` at all.
Folding it onto the projection is not the same gate as showing it: a chat card states it only for `isPublicCheckDisplay` (a public, non-secret roll), while a result box and a salvage summary withhold it only for a blind or a secret roll, so a gmroll or a selfroll still states it there.
It is handed to the card builders at post time beside **Executed Check Evidence**'s own visibility gate, and, like that evidence, is never written into `data`, run history, `rollHandoff`, or ChatMessage flags.

Canonical mapping: `countProjection`/`boughtProjection`/`inertLabel`/`countResult`/`countTerms`/`buildCheckDisplay` in `src/ui/presenters/checkDisplay.js`; `reportedCountDisplay`/`countRollReport` in `src/systems/countDisplayEvidence.js`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Additional Dice

`evaluation.pool.additionalDice` is `{ enabled, source: 'path'|'macro', path, readMacroUuid, spendMacroUuid, max, label }`, with `max` an integer 1–20 (default 1) and `label` the **Resource Name**; every field is retained while the policy is off or the source switches, so turning it off or changing the source loses nothing.
It applies only to an enabled `count` evaluation: while it is off, or on a `sum` check, no nested field renders, validates or is read at roll time.
The roller may buy 0 up to `limit = min(max, floor(available / rolls))` dice, where `available` is the integer the resource reads, `rolls` is 1 or the number of rolls one bulk choice covers, and each die costs one unit; any other exchange rate is the spend macro's to apply.
A **path** source reads a finite, non-negative number at a stored document path such as `system.resources.momentum.value` in the acting actor's `_source`, never prepared data and never a roll-data `@path`, and writes it back with `Actor#update`; a module flag scope such as `flags.my-module.momentum` is a stored path.
A **macro** source names a read macro and a spend macro under the data-models Additional Dice Macro Contract: both must be `script` macros, they read the payload rather than the globals, and a read macro must be free of side effects because the GM authority runs it whenever it describes a prepared count check.
The budget is read only for an interactive decision or for a decision naming a non-zero count, so a call that buys nothing runs no read macro.
Additional dice are **unavailable**, with a stated reason, when the source is missing (`sourceMissing`), the stored value is absent, not a number or negative (`resourceUnreadable`), an active effect overrides the path (`resourceOverridden`), the acting user cannot update the actor (`resourceNotWritable`), the read macro fails (`resourceMacroFailed`), or a companion request arrived on a `broadcast` call site (`broadcastCallSite`); the check still rolls without them, and only a non-zero choice refuses.
They are **unaffordable** when readable and writable but `limit` is 0.
A choice refuses `notOffered`, `choiceInvalid`, its unavailable reason or `choiceAboveLimit`, and a spend refuses `resourceChanged`, `spendRefused` or `spendUnconfirmed`; a value is never clamped, and those twelve reasons are the one closed list `ADDITIONAL_DICE_REFUSALS`.
The cost is spent once per roll on the client that executes it — the acting player's for an immediate roll and bulk salvage, the claim-holding GM authority for a prepared check, and the executing GM for a **Standalone Check Roll** — after every refusal decidable without the main dice and immediately before them.
A path spend re-reads the stored value inside a per-client queue keyed by actor and path, and succeeds only when the update is acknowledged and the value fell by exactly the cost; a macro spend is queued by its spend-macro UUID alone.
A refused choice or spend aborts that roll with the dismissed-prompt zero-mutation result plus `additionalDiceRefusal`, never a thrown failure.
Spent resource is never refunded: not on a failed or botched check, a later run cancel, a main Roll that throws after the spend, or a stage that refuses after a GM-evaluated check.
Across clients a path spend is not atomic, because Foundry has no compare-and-set, so two clients spending one resource at once can lose a decrement; a macro source can serialize itself.
There is no actor relay for a GM-owned actor: a party resource the player cannot update is reached through the macro pair.

Canonical mapping: `pool.additionalDice` in `normalizeCheckEvaluation` (`src/systems/normalize/checkEvaluation.js`); `ADDITIONAL_DICE_REFUSALS`/`boundAdditionalDice`/`readStoredResource`/`publicAdditionalDiceOffer` in `src/systems/additionalDiceReach.js`; `resolveAdditionalDiceBudget`/`spendAdditionalDice`/`withAdditionalDiceRefusal` in `src/systems/additionalDice.js`; authored by `CheckAdditionalDiceFields.svelte`; `FABRICATE.Check.AdditionalDiceRefusal.*` and `FABRICATE.Admin.Manager.Checks.AdditionalDice.*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/companion-api/spec.md

## Bought Dice

The dice one roll bought under **Additional Dice** are one count-only scalar contribution, `{ source: 'additionalDice', form: 'scalar', value: n }`, placed after advantage and always sent to the pool, whatever `pool.modifierDestination` says.
They are not modifiers: the pool's modifier terms never count them, so they never read as "pool grown by modifiers".
They settle through the same `resolvePool` as every other pool change, so the one-die floor, `zeroPoolFails` and the 999-die limit apply to the total, dice bought below the floor add nothing, and one count Roll carries them, so explosion, cancellation and Dice So Nice treat them like base dice.
A pool still at zero after them fails as a zero pool and spends nothing.
The **marked** dice are the last original dice in roll order that the purchase added to the settled pool; an explosion a bought die rolls is a generated die, not a bought one.
An executed result records `data.boughtDice = { count, source }` — the integer dice paid for, at least 1, and `'path'|'macro'` — omitted when none were bought and never naming the path, a macro UUID, the **Resource Name** or an amount; a main Roll that throws after the spend, Foundry's explosion limit included, keeps it on its refusal because the spend stands.
A non-success Journal reply after a non-zero spend carries a top-level `boughtDice`, and a companion executed answer carries `boughtDice` (`0` when none), so each caller can state what was spent.
Under the public, non-secret gate the chat card's summary reads `{pool}d{die} ({unbought} + {bought} bought)`, the chat cards, the crafting result box and the salvage roll summary add an `Additional dice` row, `{count} bought · spent {count} {resource}`, and the tiles dash the border of each marked die, marked `bought`; a legend, where one is drawn, ends `dashed = bought`.

Canonical mapping: the `additionalDice` source in `src/systems/checkModifierRouter.js`; `boughtEvidence`/`mainRollRefusal` in `src/systems/countCheckRoll.js`; the replay `bought` in `countReplayPolicy` (`src/systems/countRoll.js`); `reportedCountDisplay` in `src/systems/countDisplayEvidence.js`; `tileModel` in `src/ui/presenters/countDiceTiles.js`; `FABRICATE.Check.BoughtDice.*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/design-system/spec.md

## Resource Name

`pool.additionalDice.label` is a trimmed string, default `''`, retained whatever `enabled` or `source` is; it amends decision 22's fixed key set by one optional key (issue 2008 ruling R2), and the companion schema accepts it additively.
The Studio authors it, for both sources, in a plain `Resource name` field whose hint (`FABRICATE.Admin.Manager.Checks.AdditionalDice.LabelHint`) tells the GM that a blank name shows the amount alone.
Labelled copy names it (`Momentum 2 available · Spends 1 Momentum`, `Not enough Momentum to buy a die.`, `1 Momentum spent; the roll could not be completed.`), and unlabelled copy drops the noun rather than rendering an empty one (`2 available · Spends 1`).
It is the only authored string the allowlisted offer and the **Count Display Evidence** carry, inert, and no player surface ever shows the stored path or a macro UUID in its place; the Studio alone shows the authored path, in mono.
Rows in one batch sharing a resource under different names take the unlabelled copy.

Canonical mapping: `label` in `normalizeCheckEvaluation` (`src/systems/normalize/checkEvaluation.js`) and the companion schema (`src/systems/companionCheckEvaluation.js`); the offer's `resourceLabel` in `publicAdditionalDiceOffer` (`src/systems/additionalDiceReach.js`); `additionalDiceCopy` in `src/ui/presenters/additionalDicePrompt.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/companion-api/spec.md

## Shortfall

The least `n ≥ 0` bought dice for which the pool, settled through `resolvePool` with every pending rolled contribution at its least favourable value, is not a zero pool and holds at least the needed count of dice; it is never computed as `needed − dice`, because the floor and `zeroPoolFails` change what a bought die adds.
The **needed** count is the graded required count on a simple check, and on a routed check the lowest succeeding tier's threshold (0 when a clamped relative check's lowest tier succeeds, none when no tier succeeds); a progressive check has none.
The roll prompt opens at 0 and states the shortfall as a warning, `At least {shortfall} additional dice needed to be able to succeed.` (`…to succeed without exploding dice.` when the pool explodes), then as a success once enough are chosen; it never pre-selects it, so opening the prompt and pressing Enter spends nothing.
None is stated where the prompt may not show the needed count: on a secret or unentitled prompt, whose offer carries `reach: null`, nor on a progressive or prepared routed prompt, whose offer carries `reach.needed: null`.

Canonical mapping: `shortfallOf`/`resolveAdditionalDiceReach` in `src/systems/additionalDiceReach.js`; `describeAdditionalDice` in `src/ui/presenters/additionalDicePrompt.js`; `FABRICATE.App.RollPrompt.AdditionalDice.Short*`/`Enough*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## Unreachable Attempt

Each offered footer action — Roll, Advantage, Disadvantage, or the single Roll judged as `normal` — is its own attempt, including that action's count advantage dice (issue 2008 ruling R1).
An attempt is unreachable when, with `limit` **Bought Dice** and every pending rolled contribution at its most favourable value, its pool is still a zero pool (ruling R4), or its dice times the most one original die can contribute — 0, 1, 2 under explode `once`, unbounded under a recursive explode — stay below the needed count; that second limb never holds for a recursive explode, a needed count of 0 or none, and neither limb holds while a pending contribution's most favourable value cannot be computed purely.
A Tool bonus is rolled when the check is prepared and is already in the pool; a rolled Tool contribution handed to the runner unsettled is a pending contribution, so an attempt it could carry to success is never disabled.
The prompt disables an unreachable action unless a **rescuing trigger** exists — one that can fire in count mode and forces success or, on a routed check, steps or targets a tier — and a zero-pool attempt is never rescued; a rescued attempt keeps its danger message and every action enabled.
Pool size is monotone across the actions, so the disabled set is Disadvantage alone, Disadvantage and Roll, or all three, each with its block note; a disabled action keeps its place with `aria-disabled`, and neither Enter nor a click rolls it.
A secret or unentitled prompt never judges an attempt (ruling R3); a progressive or prepared routed prompt judges only the zero-pool limb.
A bulk footer action is disabled only when every covered roll would be disabled under it on its own prompt (driver decision D3), and a row that no offered action can reach is marked `· cannot reach` rather than blocked.
Blocking is a prompt affordance, never an engine refusal: a non-interactive caller or a pre-resolved decision is never blocked.

Canonical mapping: `resolveAdditionalDiceReach`/`buildAdditionalDiceReach` in `src/systems/additionalDiceReach.js`; `countTriggerRescues`/`poolCanFire` in `src/systems/countTriggerReach.js`; `describeAdditionalDice` in `src/ui/presenters/additionalDicePrompt.js`; `RollPromptFooter.svelte`; `FABRICATE.App.RollPrompt.AdditionalDice.Unreachable*`/`Blocked*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## Target Source

`evaluation.target.source` is `fixed` or `attribute`.
A fixed target keeps the existing DC precedence: crafting uses the recipe's selected difficulty tier, else the slot's static `dc`, then any dynamic-DC macro; salvage and gathering use a finite `dcOverride`, else the static `dc`, else 15.
An attribute target ignores those DC fields and resolves `target.expression` against `actor.getRollData()`, else `actor.system`, with Foundry `replaceFormulaData` path semantics (a `getProperty` walk that reaches prototype getters, and a value read through `String(value).trim()`), then applies the **Difficulty Adjustment** and floors.
An unresolved or non-numeric value is a **Target Refusal** and never reads as 0.
A progressive check and a fixed-range routed check read no target, so their target source is inert.
The crafting dynamic-DC macro runs after validation, receives the anchor (the adjusted character value under an attribute source) as `anchorDc` with a cloned `evaluation`, and its result replaces that anchor.

Canonical mapping: `evaluation.target.source`/`expression`; `resolveCheckTarget`/`resolveActivityTarget`/`actorRollData` in `src/systems/checkTarget.js`; the `pathMode: 'foundry'` option of `resolveDeterministicExpression` (`src/systems/checkEvaluation.js`), read through `readFoundryPath` in `src/systems/expressionReader.js`; `resolveCraftingCheckTarget` in `src/systems/craftingCheckRefusal.js`, `resolveSalvageTarget` in `src/systems/salvageCheckTarget.js`, `gatheringCheckTarget` in `src/systems/gatheringCheckTarget.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md

## Difficulty Adjustment

`target.adjustmentKind` is `add` or `multiply`.
Crafting takes the selected recipe tier's non-null `adjustment`, salvage the component's non-null `salvage.adjustmentOverride`, and gathering the task's non-null `adjustmentOverride`, each else `target.baseAdjustment`; a null adjustment is identity.
An added adjustment is any finite number, and a multiplier is a finite number above zero, so a multiplier at or below zero refuses `adjustment-invalid`.
The value floors after adjusting: `floor(value + a)` or `floor(value × m)`.
A relative multiply tier floors again (`floor(anchor × tierMultiplier)`), and a sum/under `targetDelta` is added last, so a harder tier never halves a flat bonus.
Only a character-value target reads an adjustment; a fixed target ignores it.

Canonical mapping: `evaluation.target.adjustmentKind`/`baseAdjustment`; `Recipe` difficulty tier `adjustment`; `salvage.adjustmentOverride`; `GatheringTask.adjustmentOverride`; `selectTargetAdjustment`/`isValidTargetAdjustment`/`multiplyTierThreshold` in `src/systems/checkTarget.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md

## Target Refusal

The reasons are `expression-missing`, `unresolved-path`, `non-finite`, `dice`, `invalid`, `adjustment-invalid`, `progressive-under` and `formula-empty`, shared by every activity.
`progressive-under` refuses a summed roll-under progressive check, whose total is spent as a budget, and `formula-empty` refuses a sum/under check with no formula rather than grading a total of 0 as a pass.
A refused check returns `success: false, misconfigured: true` with `data.targetRefusal`, and its message is a localized sentence such as "Crafting check cannot roll: the character value its target reads was not found."; it records no **Executed Check Evidence**.
`craft()`, a timed FINISH and `salvage()` carry `misconfigured: true` and `data.targetRefusal` to their callers; a timed FINISH refusal leaves the run resumable.
Gathering answers a routed refusal with the `CHECK_TARGET_INVALID` misconfigured outcome and a progressive one with a `CHECK_TARGET_INVALID` diagnostic, and both versioned descriptors throw a `CHECK_TARGET_INVALID` lifecycle error with zero mutation.
A gathering start refuses the same unworkable target earlier with `CHECK_UNAVAILABLE`, and a Progressive setting no roll can satisfy earlier with `TASK_MISCONFIGURED`, both before anything is spent.
A **Standalone Check Roll** instead answers `targetUnresolved`, or `evaluationInvalid` for an invalid multiplier.

Canonical mapping: `CHECK_TARGET_REFUSALS`/`checkTargetRefusal`/`checkRefusalMessage`/`refusalData`/`progressiveTargetRefusal` in `src/systems/checkTarget.js`; `misconfiguredCheckResult` in `src/systems/craftPipeline.js`; `FABRICATE.Check.TargetRefusal.*` in `lang/en.json`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-crafting-app/spec.md

## Definite Effect Refusal

It is the error `definiteEffectRefusal` builds, with code `HISTORY_EFFECT_REFUSED`.
`isDefiniteEffectRefusal` also accepts the stack-path guard's `STACK_QUANTITY_PATH_REFUSED`, which refuses before any write.
Before dispatch it refuses an Item no longer on the actor, or one whose quantity is unreadable, and writes nothing.
After dispatch it refuses a write that threw or resolved nothing while the live Item still holds its pre-write stack quantity.
Confirmation reads the live Item's `_source`, never the returned object's identity alone.
A returned document or a `fromUuidSync` resolution counts only when it is the same embedded Item, its id under the same parent, so an origin Item answering to the UUID is ignored.
A `null` from `fromUuidSync` is not absence, and only the parent's `items` collection proves the Item gone.
A short decrement, a delete that resolved nothing, and any failure after an earlier item of the batch was consumed stay uncertain, as `HISTORY_EFFECT_UNCERTAIN`.
A terminal stage records the refused consumption complete-empty, and an active stage, at a timed start or at commit, restores its pre-attempt settlement.
Salvage returns `{ success: false, refused: true, message }` naming the item, discards a run that call created, and completes a reused run `failed`.
A bulk salvage row reports the `refused` outcome, labelled "Not consumed" on the report and the chat card, and the report counts it as neither recovered nor empty-handed.
On a consume-on-failure path the attempt still happened, so tool breakage, and on a crafting path the currency spend, still apply.
Contrast **Target Refusal**, a check that cannot grade its target, and an uncertain consumption, which blocks the run until **Native Reconciliation** or manual recovery closes it.
The accepted risk is a socket disconnect after the server commits a write, which can read as definite.

Canonical mapping: `definiteEffectRefusal` / `isDefiniteEffectRefusal` / `confirmItemConsumption` / `failedFizzleSettlement` in `src/systems/runHistoryEvidence.js`.
Also `CraftingLifecycleExecutor.isDefiniteRefusal` and `BulkSalvageService.classifySalvageOutcome`.

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md

## Executed Check Evidence

An executed formula result records raw `data.total` and the existing `data.dc` alongside the actual product, direction, comparison, target, margin, successes and cancelled-success count.
In a summed execution the direction is the executed `over` or `under`, and successes and cancelled-success count are null.
`data.dc` names only a fixed target, so a character-value result carries `dc: null` and its number in `data.target`.
Simple checks target their effective target, which under sum/under includes the settled `targetDelta`; relative routed checks target the effective threshold of the roll-matched tier, including the tier a below-every-threshold total is clamped to, before forcing or stepping, or null when no tier is matched or clamped to; fixed routed, **Otherwise Tier** and progressive checks have no single target or margin.
A non-null margin is benefit-positive — raw total minus target over, target minus raw total under — regardless of any forced disposition.
An unrolled, prompt-cancelled, no-engine, empty-formula or errored evaluation does not gain executed fields.
Optional `data.preRolls` preserves the ordered source, label, expression, actual total and destination of separately evaluated modifiers; the main `data.total` and `data.diceGroups` remain the main check roll's evidence.
The result's `data.cancelled` is distinct from the top-level `cancelled` flag that aborts a prompt.
Only a permitted executed versioned crafting check may carry its executed product and direction into its historical `resolutionSnapshot`, and only when snapshot and result agree.
Outside sum/over/fixed a summed result also carries **Target Terms** at `data.targetTerms`, plus `data.targetSource` (`'fixed'`/`'attribute'`), and, under an attribute target, `data.targetExpression` (the typed formula, trimmed) and `data.targetActor` (the rolling character's name), each present only when the resolver recorded it; `data.resolvedFormula` names the executed dice expression for a card's dice line.

Canonical mapping: `executedSumEvidence` in `src/systems/preparedCheckGrading.js`; the formula runners in `src/systems/checkRoll.js`; `craftingStepHistoryEvidence` in `src/systems/CraftingRunManager.js`; `checkResolutionEvidence` and `historyEvidenceFields` in `src/systems/runHistoryEvidence.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md

## Target Terms

`data.targetTerms` is the ordered list of terms a summed check outside sum/over/fixed records on execution, one entry per step the target passed through: one leading `anchor` (the fixed difficulty, or the resolved character value after any macro), then zero or more `adjustment`/`multiplier` steps, then zero or more `benefit` entries (the settled under scalar contributions, one per router `source`: `tool`, `library`, `situational`, or `advantage`).
An `adjustment` or `multiplier` term carries a `label` only when a recipe's selected check tier or the relative tier the roll matched supplied one; an `anchor` or `benefit` term never carries a `label`, and only a `benefit` term ever carries a `source`.
They carry no expression, path, or policy beyond a tier's own name, and they are omitted for a legacy record, a **Target Refusal**, and a secret projection.
`sanitizeTargetTerms` (`checkDisplay.js`) rebuilds them from the allowlist, dropping anything that is not a well-formed term, and `foldTargetTerms(terms, preRolls)` folds the anchor, then each adjustment (added and floored) or multiplier (applied and floored) in order, then each benefit, then each pre-roll whose `destination` is `'target'`, reproducing the executed `data.target` exactly.

Canonical mapping: `targetTerm`/`sanitizeTargetTerms`/`foldTargetTerms` in `src/ui/presenters/checkDisplay.js`; recorded by the sum runners in `src/systems/checkRoll.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/resolution-modes/spec.md

## Check Display Projection

`buildCheckDisplay` (`src/ui/presenters/checkDisplay.js`) rebuilds one deep-frozen plain-data record from an allowlist: `evaluation` (only `product` and `direction`), `target`, `comparison`, `terms` (sanitized **Target Terms**), `destination` (`'target'` for a summed under check, `'append'` for over, `null` for a count), `evidence` (an **Executed Check Evidence** projection or `null`), `visibility`, and, for a count, `count` (the **Count Display Evidence** projection).
`executedCheckDisplay(checkResult)` builds one from a posted check result's `data`, `visibility` and `countDisplay`, and is the only site that ever supplies `evidence`.
`isPublicCheckDisplay` is the one gate a chat card consults before stating any evidence or its roll total (issue 2054): `visibility.rollMode === 'publicroll'` and `visibility.secret !== true`, because Foundry sends a ChatMessage's `content` to every client whatever its whisper, so an unknown visibility is never treated as public.
A result box and a salvage summary read the same projection but apply their own narrower withholding rule instead (see **Executed Check Evidence** and **Count Display Evidence**): they withhold only for a blind or a secret roll, so a gmroll or a selfroll still states it there.
`evaluation` is never spread into the projection, so a hidden `target.expression` or policy field can never leak through it.

Canonical mapping: `buildCheckDisplay`/`executedCheckDisplay`/`isPublicCheckDisplay` in `src/ui/presenters/checkDisplay.js`; consumed by `src/systems/craftCardFields.js`, `src/ui/presenters/CraftingChatCard.js`, `CheckEvidenceRows.svelte`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Standalone Check Roll

It is therefore NOT a **Check**: a Check is taken on a subject inside a Crafting System and carries that system's **Check Modifier** catalogue, combination rule, tool bonuses, **Check Breakage** triggers, **Tier Stepping** and failure-result policy, none of which a Standalone Check Roll has a system or a subject to derive.
A companion wanting those routes a real craft or salvage instead.
Its optional evaluation is strictly validated after the existing authorization and roll-decision gates: malformed records refuse `evaluationInvalid`, and valid modes absent from `game.fabricate.api.companion.features.checkEvaluation` refuse `evaluationUnsupported` before rolling or prompting.
The version-1 capability descriptor advertises `sum/over/fixed`, `sum/over/attribute`, `sum/under` and both directions of `count`, each with either target source and every row interactively too; an interactive `count` request that forwards Advantage or has additional dice enabled still refuses `evaluationUnsupported`.
On the `sum/over/fixed` row the evaluation only selects the mode: the roll still grades `formula` against `dc` through `compare`, so `target.expression` and the pool settings are validated but never change the roll.
An attribute row ignores `dc` and resolves its **Target Source** from the actor, answering `targetUnresolved` when it cannot, and a `sum/under` fixed request without a finite `dc` refuses `evaluationInvalid`.
A `count` row ignores both `dc` and `target` and grades a **Count Check** exclusively against `evaluation.pool.required`, answering `poolUnresolved` for an unresolved pool `base`/`threshold` and `evaluationInvalid` for any other invalid pool setting, both before a `Roll` is constructed, and a zero pool answers `checkFailed` with no `Roll` at all.
A graded answer against a resolved target reports through the auxiliary `PassedTarget`/`FailedTarget` message keys with `{ label, total, target }`, while `sum/over/fixed` keeps `Passed`/`Failed` with `{ dc }`, and a graded count row reports through `PassedCount`/`FailedCount` with `{ label, total, required }`, or `FailedZeroPool` with `{ label }` alone for a zero pool.
A rolled standalone answer projects **Executed Check Evidence** from the shared runner, while every refusal omits those execution fields.

Canonical mapping: `src/systems/companionCheckRoll.js` (`rollActorCheck`, `resolveBulkCheckDecision`); `src/systems/companionCheckEvaluation.js`; `src/systems/companionContract.js` (`COMPANION_CONTRACT`); published as `game.fabricate.rollActorCheck` / `game.fabricate.resolveBulkCheckDecision` on the `companion` contract (issue 1293)

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/resolution-modes/spec.md, openspec/specs/ui-crafting-app/spec.md

## System Check Reference

The slot is the one the system's resolution mode rolls for that activity: crafting reads `resolveActiveCraftingCheckFormula`, salvage `resolveActiveSalvageCheckFormula`, and gathering `resolveActiveGatheringCheckFormula` under the system's Gathering Resolution Mode.
`describeSystemCheck` answers what the slot is, whether it rolls by reference, and which library entries it offers, without writing anything.
A slot rolls by reference when it is a pass/fail or routed slot with a usable check, and on an iterative system only while its check is switched on.

Canonical mapping: `describeSystemCheck` and `rollSystemCheck` in `src/systems/companionSystemCheck.js`; `SYSTEM_CHECK_KINDS` and the key tables in `src/systems/companionSystemCheckContract.js`

Spec reference: openspec/specs/companion-api/spec.md

## System Check Roll

A simple slot answers a pass or a fail and a **Check Margin**, and a routed slot answers the matched tier's `outcomeId` and the margin against that tier, leaving the caller to grade the tier.
An override of the slot's difficulty applies only under its own target source, and one supplied under another source is a **Dormant Override**, ignored as an Action Difficulty's is.
The roll runs through the shared formula runners, so it inherits their prompt, roll mode and chat path, and it posts to chat only when it is interactive.
On an owner's client the owner evaluates the roll, unlike a versioned player check, which the GM evaluates.
That client also chooses the overrides, modifiers and roll decision, so the grade, the tier, the margin and the evaluation snapshot are all player-reported.
An explicit modifier list is only a source set, from which the system's combination rule still selects.

Canonical mapping: `rollSystemCheck` in `src/systems/companionSystemCheck.js`; the owner predicate `_requireOwnerActor` and `rollSystemCheck` in `src/bootstrap/companionFacade.js`; `COMPANION_CALL_SITES.ownerAction` in `src/systems/companionContract.js`

Spec reference: openspec/specs/companion-api/spec.md

## Check Margin

The margin is the one **Executed Check Evidence** records: [Executed Check Evidence](#executed-check-evidence) states when it is `null` and that it ignores any forced disposition.
Under a meet or an exceed comparison the sign is the same, so a result exactly at its target has a margin of `0` whether or not it passed.
Under a count the margin is the net successes less the required count, while the snapshot's target is the per-die threshold.
A gathering trigger's `margin` condition reads a separate fact, the DC margin (`dcMargin`): the same benefit sign, measured from the DC anchor and its effective target rather than from the tier a Routed roll reached.
It is absent on Routed fixed bands, on Progressive and under a count, and, like the **Applied Modifier**, it is the GM's alone: the authority computes it, triggers read it, and no run record, hook, chat card or player message carries it.

Canonical mapping: `effectiveMargin` in `src/systems/checkEvaluation.js`; `executedSumEvidence` and `gradingFacts` in `src/systems/preparedCheckGrading.js`; `splitTriggerFacts` and `conditionView` in `src/systems/gatheringTriggerFacts.js`

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/resolution-modes/spec.md

## Outcome Tier

Two banding types, never mixed in one check: **relative** tiers carry a benefit-signed `dc` step from the resolved anchor (`threshold = anchor + outcome.dc` over, `anchor − outcome.dc + targetDelta` under), or under a character-value multiplier a multiplied threshold (`floor(anchor × outcome.adjustment)`, plus `targetDelta` under), and among matching tiers the best qualifying tier wins; **fixed** tiers own a non-overlapping `[start, end]` value range and match when `start <= total <= end`, where under sum/under the matched value is `total − targetDelta` so a benefit shifts toward the better, lower end.
The **final** tier's `name` is the routing key: a **Tier Stepping** trigger effect may move the rolled tier before anything routes (issue 975).
**Clamp (relative only):** a total that meets no relative threshold, where no **Otherwise Tier** applies, routes to the least demanding tier (the lowest threshold over, the highest under) rather than a null outcome, so a rising base DC never leaves a rolled attempt unrouted — opted into by all three activity runners (crafting, salvage, gathering) via `clampToNearest`; **fixed** mode keeps the null "no match" behaviour (its ranges are authored explicitly).
The clamp routes to the closest tier, it does not force success — a below-lowest roll adopts that tier's own `success`/`breakTools` flags, so a failing lowest tier still fails.
**No DC in fixed mode:** because fixed tiers match by explicit range, the check DC and the meet/exceed `thresholdMode` are unused for `routedByCheck` + `type: fixed` (DC is relative-only), so the Checks editor hides both and no `DC N` chip renders on the player check card or the interactive roll prompt; `routedByIngredients` (a pass/fail gate) and relative tiers still use the DC.
**Per-recipe minimum success tier (fixed only):** a `routedByCheck` recipe may carry `minSuccessOutcomeId` (a fixed success-tier id); when the **final** (post-step) tier ranks below it (by `start` in the check's direction), the craft fails outright (`success:false`, no outcome routes, the recipe's normal failure/consumption path runs, no success result), the default null = the final tier, a forced (crit) outcome bypasses it, and a stale/unknown id, or one naming a tier with no finite `start`, no-ops.
It is threaded only by the crafting `_runRoutedCheck` caller through `runFormulaRouted`'s optional `minOutcomeId`, so salvage and gathering routed checks are unaffected; on a blocked craft the tier it blocked is recorded as `data.blockedOutcomeId`.
**One ranking (issue 975):** tier ORDER is derived in exactly one place, `rankedRoutedOutcomes`, shared by the forced reroute, this minimum gate and the tier-step pass, and the same ranking rule picks the best qualifying tier and the clamp's tier — a fixed range by `start` and a multiply tier by its threshold, both in the check's direction, an additive relative tier by its benefit-signed `dc`, an **Otherwise Tier** lowest, other non-finite ranks dropped, and the FIRST authored tier kept among equal ranks in both directions.
A fixed tier with no finite `start` is therefore unplaced: it ranks nowhere, no total matches it, and no forced outcome or tier step lands on it, which only unnormalized or draft input can author, since a saved tier always has a finite `start`.
The gate consumes it only to LOCATE the required tier and still compares `start` VALUES as a meet in the check's direction, so two fixed tiers sharing a `start` compare equal and the craft passes, where an index comparison would strictly fail it.
After a crafting or salvage roll the player sees the reached tier, a failing one included, marked **Your roll**, read from the recorded `outcomeId`; a secret or blind roll marks no tier.

Canonical mapping: `classifyCheckTotal` and its private `matchRoutedOutcome`/`routeCritOutcome`/`rankedRoutedOutcomes`/`applyTierStepTriggers` in `src/systems/checkRouting.js` (re-exported by `src/systems/checkRoll.js`); `relativeOutcomes[]`/`fixedOutcomes[]` from `_normalizeRoutedCraftingCheck`, `normalizeRoutedCraftingCheck` in `src/systems/normalize/craftingCheck.js`; `Recipe.minSuccessOutcomeId`; `resolveRecipeFixedOutcomeTierOptions` in `src/utils/routedOutcomeKeywords.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-integration/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Otherwise Tier

It exists only under a character-value target whose adjustment kind is `multiply`, and only among **relative** tiers.
It has no threshold: it applies when no multiplied threshold qualifies, before any clamp, and ranks below every tier with a threshold whatever its own `success` flag, so it takes part in forcing and stepping as the lowest tier and has null target and margin in **Executed Check Evidence**.
Exactly one is intended; at runtime several take the first authored and none falls back to the clamp.
A null `adjustment` on a fixed or additive check does not make a tier Otherwise, and a non-finite imported multiplier normalizes to null and so becomes Otherwise.

Canonical mapping: a `relativeOutcomes[]` entry with `adjustment: null` under an attribute/multiply evaluation; `isOtherwise` and `rankedRoutedOutcomes` in `src/systems/checkRouting.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md

## Forced Outcome

`resolveForcedOutcome` reuses the shared `evaluateCheckBreakageCondition` and ignores `outcomeTier` conditions as circular, because the routed tier is not known at forcing time, so an `outcomeTier` trigger pins `outcome` to `'none'`.
That pin is scoped to forcing, and the same trigger stays live at the two later seams where a tier is known, so it can still drive a **Tier Stepping** effect and still break tools.
Triggers are ORed and a matched **failure takes precedence over a matched success**.
The forced disposition differs by runner: **simple** forces pass/fail; **progressive** forces award-all (`MAX_SAFE_INTEGER`) or award-none (`0`); **routed** REROUTES — a forced success routes to the best succeeding tier and a forced failure to the worst failing tier, and when no tier of that disposition exists the match is **dropped entirely** (no outcome).
A **Tier Stepping** effect may then move that rerouted tier, but stepping is **disposition-preserving**: it moves only within the ranked subset of tiers sharing the forced disposition and clamps there, so a forced success never surfaces a failing tier's name and `data.success` never disagrees with the final tier's own `success`.
Stepping has no forced-outcome bypass — the retired `natStepping` boolean had one because it was a check-wide policy the GM could not scope, whereas a `tierStep` is something the GM opted into on that trigger.
A `diceGroup` condition is **plain-die eligible only**: **modified pools (keep/drop/explode/reroll)** are not eligible, and the editor shares the `parsePlainDiceGroups` classifier with normalization so UI eligibility and persistence cannot drift.
Forced outcome applies under **both** tool-breakage authorities; only the trigger's separate `breakTools` effect is gated to `checkDriven` (see **Check Breakage**).
The macro/built-in guard is preserved: a macro/built-in check passes its `data` through verbatim and is never engine-forced (`engineEvaluated !== true`), so a macro result cannot force an outcome — forcing is an authored-trigger concept absent from the macro contract.
Legacy per-die `DiceCrit` rows migrate ON READ into triggers (`success:true`→`outcome:'success'`, `success:false`→`outcome:'failure'`, carried `breakTools`, converted to a `diceGroup`+`total`+`==` condition; ineligible non-plain-die crits dropped; idempotent).

Canonical mapping: `resolveForcedOutcome`/`rolledDiceGroups` in `src/systems/checkRoll.js`; triggers normalized by `CraftingSystemManager._normalizeUnifiedTriggers`/`_convertDiceCritsToTriggers`/`_normalizeUnifiedTrigger`, `normalizeUnifiedTriggers`/`convertDiceCritsToTriggers`/`normalizeUnifiedTrigger` in `src/systems/normalize/craftingCheck.js`; plain-die classifier `parsePlainDiceGroups` in `src/utils/craftingCheckExpression.js`; `evaluateCheckBreakageCondition` in `src/toolBreakageRuntime.js`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/data-models/spec.md

## Check Name

It includes its noun ("Smithing check", "forge-sense pool"), so copy reads "Rolls the {name}" without adding one; its normalization rules are stated once, in openspec/specs/data-models/spec.md § Check evaluation record.
It is crafting-only: `normalizeRoutedCraftingCheck` keeps it only under `keepName`, which only the crafting check passes in every resolution mode, so a salvage or gathering routed check drops it; the Name field is offered only on an iterative system's crafting check.
The Checks Studio's crafting draft clone keeps the raw typed string when it is non-blank, and persistence normalizes it on save.
It renders as text; with none, every surface reads the `FABRICATE.App.Journal.Iterative.Card.CheckName` lang key ("crafting check") as the fallback noun, so its earlier copy is unchanged.
No migration adds it, and a version that predates it drops it on its next save.
The key is cleared by omission: for settings-array-backed crafting data, `updateSystem` runs `_normalizeSystem`, which rebuilds the record, and `game.settings.set` replaces the whole stored value, so an optional key left out is gone, where `Document.update` is a merge and needs `-=key`.

Canonical mapping: `normalizeCheckName` in `src/systems/normalize/checkName.js`; `normalizeRoutedCraftingCheck` in `src/systems/normalize/craftingCheck.js`; `cloneCraftingRoutedCheck` in `src/ui/svelte/apps/manager/checks/checkDraftClone.js`; `CheckNameCard.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-journal-app/spec.md

## System Salvage Check

A per-component `salvage.dcOverride` shifts the resolved DC.
**Routed → result-group routing is explicit:** the final (post-step) tier NAME is looked up in `component.salvage.outcomeRouting` (outcome name → result-group id).

Canonical mapping: `system.salvageCraftingCheck`, `_normalizeSalvageCraftingCheck`, `normalizeSalvageCraftingCheck` in `src/systems/normalize/craftingCheck.js`; `resolveSalvageDc`/`resolveSalvageTarget` in `src/systems/salvageCheckTarget.js`; `_runSalvageSimpleCheck`/`_runSalvageRoutedCheck`/`_runSalvageProgressiveCheck` in `CraftingEngine`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## System Gathering Check

A per-task `dcOverride` shifts the resolved DC unless the check's `dcScope` is `system`.
**Routed → result-group routing:** gathering routes as crafting does, by `checkOutcomeIds`: the final (post-step) tier's id, `data.outcomeId`, goes to the one success set listing it, so a set's name is only its label.
Unlike crafting, a tier several sets list is refused, a failing tier no set lists fails plainly, and there is no single-set default.
The engine consults the system progressive/routed formula only when one is configured.
Its `d100` block is the **d100 failure rule**: `failureRule` is `none`, `natural1` or `threshold`, and `failureBelow` is a whole number from 2 to 99, read as 5 otherwise.
The rule fails an attempt on the raw face, before any bonus; a failed attempt awards no drop rule, only the task's Failure set where the failure-result policy permits it, and its events still roll, and each row's listed chance is capped at the faces that do not fail.
A system made in the manager starts with `natural1`; any other system reads `none`.
The block's `checkBreakage.triggers` are d100's check triggers, each on a `d100Face` condition, the d100 face as rolled.
A fired one raises or lowers every drop chance above 0% by a number of points (`dropChanceShift`), which do not follow Modifier mode, and a 0% row is not shifted; events and the failure rule read the face as rolled.
A fired failure trigger is a d100 attempt's Forced Outcome, recorded as `failedBy.rule: 'trigger'` with the d100 face.

Canonical mapping: `system.gatheringCraftingCheck`, `_normalizeGatheringCraftingCheck`, `normalizeGatheringCraftingCheck` in `src/systems/normalize/craftingCheck.js`; `normalizeD100Rule` and `d100Rule` in `src/systems/gatheringD100Rule.js`; `withD100Triggers` in `src/systems/normalize/gatheringTriggers.js`, `prepareD100Triggers`/`applyD100TriggerFailure` in `src/systems/gatheringD100Triggers.js`; `newSystemPayload` in `src/ui/svelte/stores/adminGatheringModeActions.js`; `_resolveRoutedFormulaOutcome` in `GatheringEngine`; `gatheringBaseDc`/`gatheringCheckTarget` in `src/systems/gatheringCheckTarget.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Check DC Override

A per-component `salvage.dcOverride` and a per-task gathering `dcOverride` replace the check sub-object's default `dc` (else fallback 15) when finite, unless the check's `dcScope` is `system`; a gathering task's `checkTierId` supplies it when it has no override.
Progressive checks have **no DC**, so an override is irrelevant to (and ignored by) progressive salvage and progressive gathering: it is not a universal knob.
Each `dcOverride` has two sibling overrides, `adjustmentOverride` (a finite number or null) and `successesOverride` (an integer clamped to 0–20, or null), both defaulting to null.
They hold the per-record **Difficulty Adjustment** for a character-value target and the required success count for a count check, and the runtime reads each only under that evaluation; normalization, the component salvage save, the admin gathering task save and the gathering runtime task projection all retain them.

Canonical mapping: `salvage.dcOverride`, `GatheringTask.dcOverride`; `resolveSalvageDc` in `src/systems/salvageCheckTarget.js`, `gatheringBaseDc` in `src/systems/gatheringCheckTarget.js`; `salvage.adjustmentOverride`/`salvage.successesOverride` via `normalizeSalvage` in `src/systems/normalize/salvage.js`; `GatheringTask.adjustmentOverride`/`GatheringTask.successesOverride` via `normalizeStoreTask` and `normalizeLibraryTask` in `src/systems/gatheringTaskNormalizer.js`

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/data-models/spec.md

## Dormant Override

A salvage component's `dcOverride`/`adjustmentOverride` pair (and a gathering task's own pair) is edited one at a time: `checkOverrideField(evaluation)` names the one field the check's active target source (and, for `successesOverride`, its `count` product) reads, and the other is DORMANT rather than deleted.
Switching **Fixed difficulty** ↔ **Character value** never rewrites the dormant field.
`keptOverrides` names every set field that is not the active one, as `{field, value}`, and the editor turns that into a plain callout naming the kept value and stating that the active target source does not read it, so a value authored under one target source is exactly what comes back when the record switches back to it.
A kind switch (`add` ↔ `multiply`) can leave a kept `adjustmentOverride` invalid for the new kind (a multiplier at or below zero, say); `overrideInvalidForKind` flags that on the ACTIVE field alone, without touching the dormant one (issue 2078).
An action's `difficulty` and a recipe's `actionDifficulty` override keep the same principle: a pick rewrites only the active field or tier and leaves every value the check ignores in place.
Converting a summed check to counting keeps the same principle in the other direction: the record's `dcOverride`/`adjustmentOverride` survives unread while `successesOverride` takes over, and switching back to a summed product restores it exactly as authored.
A check whose `dcScope` is `system` leaves every task's override ignored rather than dormant: it stays stored and editable, and a callout says the check ignores it.

Canonical mapping: `checkOverrideField`/`keptOverrides`/`overrideInvalidForKind` in `src/ui/svelte/apps/manager/component/overridePlayerSees.js`; `CheckOverrideField.svelte`; `taskOverrideCopy.js`; **Check DC Override**

Spec reference: openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/data-models/spec.md

## Character Modifier

Since issue 1117 the entries themselves live in the ONE **Modifier Library**, and since issue 1308 that library is WORLD scope (`characterLibraries.modifiers`); a character modifier is the drop row's or event's REFERENCE into it, by `modifierId`, with an operator (`+`/`-`) and its own optional `min`/`max` caps — independent of the entry's own check-side bounds.
The additive-vs-multiplicative application mode is NOT set per modifier: it is a single global system setting `gatheringConfig.systems[systemId].rules.dropModifierMode` (one of `additive`/`multiplicative`, defaulting to `additive`; the legacy `characterModifierMode` key is read-compatible) and cannot be overridden or subverted per modifier.
That global mode selects whether each clamped value applies as an additive percentage-point delta or as a multiplicative factor `(1 ± V/100)`, and it governs ALL drop-chance modifiers uniformly — character modifiers AND condition modifiers (weather, time of day, biome).
Under additive mode every contribution is summed onto the base; under multiplicative mode every contribution is a factor: additive deltas apply to the base first, then the product of every multiplicative factor, then the rate is clamped and rounded once; biome modifiers are aggregated by the system biome aggregation under the global mode (additive subset into one delta, multiplicative subset into one factor); stamina-cost adjustments stay additive regardless of mode.
Character modifiers adjust the **threshold side** of the d100 comparison; the existing `task.gatheringModifier` and `event.eventModifier` continue to adjust the **roll side**, and the two surfaces are evaluated independently.
A per-row `expressionOverride` lets a single row substitute its own expression in place of the library entry's expression.
**The "two libraries" pairing is RETIRED** (issue 1117): there is one library, and what differs is how each consumer APPLIES an entry.
Character modifier references are `d100` ONLY — they **do not participate in progressive or routed gathering resolution**, which roll an authored formula and carry the check selection's additive `+ N[Modifiers]` term instead — so the two applications never both apply to one roll.
The SECTIONS keep distinct names for that reason: "Character modifiers" on a drop row or event, "Check modifiers" on a Checks route, "Modifiers" on the library.
An entry whose expression rolls dice is legal here AND on a check (issue 1118), which appends it to its roll formula as dice.
Presets for `dnd5e` and `pf2e` ship as opt-in seedable bundles (keyed on `game.system.id`, supplying system-specific roll expressions); nothing is added without explicit GM action.

Canonical mapping: `characterLibraries.modifiers`; `resolveModifierLibrary` in `src/systems/characterLibraries.js`; `normalizeDropCharacterModifiers`/`normalizeEventCharacterModifiers`, `applyDropModifierContributions`/`matchingConditionModifierEntries`/`matchingBiomeModifierEntries` in `src/systems/gatheringDropChance.js`; `_systemModifierLibrary` and `resolveD100Attempt` in `GatheringRichStateService`; `DND5E_CHARACTER_MODIFIER_PRESETS`/`PF2E_CHARACTER_MODIFIER_PRESETS` in `src/config/gatheringCharacterModifierPresets.js`; admin store actions `addSystemModifier`, `seedSystemModifierPresets` (both retain a `System` in their names while writing the WORLD library, and are named for renaming with the editor relocation), and the row/event-scoped add/update/delete actions

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## World-Time Anchor

Governing principle, stated once and applying to all three families: _a rewind must neither re-grant an entitlement nor re-impose a restriction resolved in the discarded timeline; a commitment still in flight is simply not yet due._
**Accrual anchor** — a resource-node pool's `respawn.lastEvaluatedWorldTime`, an actor stamina pool's `lastRegenWorldTime` — is a high-water mark of entitlement already granted: monotonic non-decreasing, so a backward `now` FREEZES it (writes nothing for that resource, and it may legitimately sit ahead of `now`, including from a foreign-timeline actor import, not only a rewind); an ABSENT anchor (missing key, or `null`) is SEEDED at `now` and persisted instead of frozen — seeding establishes an anchor that never existed and is not itself a re-anchor.
The absent predicate is **nullish or non-finite, never falsy**: world time `0` is a legitimate anchor, and `Number(null) === 0` is finite, so a bare finiteness check reads a `null` anchor as anchored at epoch.
A GM re-anchor remedy for a frozen accrual anchor is deferred (issue 894), and it covers a frozen Session Supply anchor under `time` too, while today only the stamina side has one (`game.fabricate.rollGatheringStamina`, lossy).
A character's Session Supply `accruedThrough` is an accrual anchor with one departure from the seeding rule above: it is seeded at its first write, by a spend or an adjustment, never at its first read, because a Session Supply read persists nothing.
Its seed is the **derived anchor**, the earliest `startedAt` of the actor's active iterative runs in the system, else `now`, so a character does not lose the time a workpiece has already run.
**Restriction anchor** — an interactable's cooldown `state.cooldown.lastUsedWorldTime` — measures a penalty running FROM a recorded instant, so its rule is the INVERSE of accrual: clamp forward to `now` when the anchor sits ahead, since leaving it in place would re-impose a penalty resolved in a discarded timeline.
Specified here for taxonomy completeness only; NOT implemented (issue 891).
**Commitment deadline** — a gathering run's `timeGate.availableAt` — is an absolute maturity instant for work already in flight and is never adjusted in either direction, since a rewound world genuinely has not reached it yet; it is normatively specified in the recipes-and-steps and data-models specs, and this row is its cross-subsystem taxonomy home rather than a second normative source.
A step's Post-goal Rest `rest.readyAt` is a commitment deadline too, and a world-time rewind never moves it.
**Record** (not an anchor at all) — `startedAtWorldTime`, `completedAtWorldTime`, `updatedAtWorldTime`, and the `worldTime` stamped onto a history event — nothing is gated on it, a world-time move never adjusts it, and it may legitimately read as later than the current world time.

Canonical mapping: `nodeRespawnMath.js` `respawnNodeOnce` (node accrual anchor, all three call paths — environment pools, interactable-scoped pools, and `GatheringRichStateService.commitAcceptedAttempt`'s seed); `GatheringStaminaService.regenerateActorStamina` (stamina accrual anchor); interactable `state.cooldown.lastUsedWorldTime` (restriction anchor, unimplemented — issue 891); run `timeGate.availableAt` in `CraftingRunManager`/`CraftingEngine` (commitment deadline); `accrue` and `derivedSupplyAnchor` in `src/systems/iterative/sessionSupply.js` (Session Supply accrual anchor); `IterativeStepState.rest.readyAt` (commitment deadline).
**Trap:** `numberOrNull` names two different null policies.
`src/utils/scalars.js` exports both — `numberOrNull` answers `null` for `null`, `undefined` and `''`, while `laxNumberOrNull` collapses `null` and `''` to `0` because `Number(null)` and `Number('')` are `0`, and of those three only `undefined` still answers `null` — and every importer now uses the canonical name for the policy it wants, with no hub re-publishing either under the other's name.
An accrual-anchor absent-check must consume the `null`-preserving one: the lax (`0`-collapsing) one would make the seed branch unreachable in production even though hand-built unit fixtures still pass against it.

Spec reference: openspec/specs/gathering-and-harvesting/spec.md (## World-Time Anchors and Rewind Policy; Gathering Resource Nodes Requirement 14; Gathering Economy and Stamina Requirement 27), openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md

## Time-of-Day Start Hour

Each time-of-day value names a **period** of the day; `startHour` places it on the world calendar's day, and periods run in day order (ascending start hour), the latest wrapping past the day's end.
The UI labels it **Starts at**; the manager's time-of-day bar draws the periods and edits start hours through its dividers, and the steppers on the value pills are the authoritative editor.
**Descriptive, not a gate.** Nothing gates, matches or selects on a start hour: the current time of day stays GM-selected or provider-supplied, so the world-clock line and the current-time dot may legitimately sit in different periods; following the world clock is issue 2434.
**Not a world-time anchor.** It is a position within one calendar day, not a world-time instant, so a world-time rewind never adjusts it.
**Defaults are resolved, not stored.** `dawn` 4, `day` 8, `dusk` 17 and `night` 21 apply only where an option of that id has none authored; normalization never writes them back, so untouched worlds and their exports are unchanged.
**Trap:** `0` is midnight and is authored data; an absence test must not coerce, because `Number(null)` and `Number('')` are `0`.

Canonical mapping: `normalizeTimeOfDayStartHour` and the default resolver in `src/systems/normalize/gatheringConditionOptions.js`, consumed by both the service and manager-store normalizers; `src/ui/svelte/apps/manager/environment/timeOfDayBandModel.js` (rotation, tiling verdict).

Spec reference: openspec/specs/gathering-and-harvesting/spec.md (## Global Gathering Conditions, Requirements 25–27), openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-visual-style/spec.md (#### Threshold band strip)

## Valid Id Basis

The rule is one line: **a destructive pass runs only when its Valid Id Basis is known-complete**, because a pass that cannot see a live record concludes the thing naming it is stale and deletes durable state that never was.
Scoped to the KIND of prune rather than to the moment it runs: a CORPUS-DERIVED prune infers a deletion from an ABSENCE and is governed wherever it runs, while a SUBJECT-TARGETED prune names ids the caller just removed and needs no basis.
Every id set a corpus-derived pass is given MUST be derived from the corpus and never defaulted away — a pass handed an empty set for one entity class prunes every key scoped to that class on every run, which is this rule's own failure mode reached by an omitted ARGUMENT rather than by an incomplete corpus.
A pass that rewrites ONE store keyed by several classes is declared on the UNION of them and MUST NOT be decomposed. "This client did not run the migration" is NOT an input: it is true on every non-primary client on every boot, so it would omit the passes permanently on a healthy world, and `progressiveResultOrder` is `user`-scoped, so no GM can prune it on another user's behalf.
**THE GATE HAS TWO ENFORCEMENT SHAPES.**
The FIRST and default is to OMIT the pass from the pass list, never to throw from inside it, because `runStartupMaintenance` catches every throw only after the destructive work has already landed; it is available whenever a pass exists only to prune, so not running it is a complete outcome.
The SECOND (issue 1308) is for a prune that is one step inside a pass that MUST still run: `CraftingSystemManager._normalizeSystem` is a whitelist rebuild that PRODUCES the persisted crafting-system record, and `upsertTool` exists to save a Tool, so omitting either declines to emit a record rather than declining to prune.
There the UNKNOWN basis is carried to the prune site as a SENTINEL and only the prune is skipped: the pass runs, every non-destructive derivation still happens, and the unfiltered reference lists pass through.
Three rules keep that safe.
The sentinel must be distinguishable from an EMPTY basis by TYPE and never by size, because an empty basis is a real prunable answer AND is exactly what an omitted argument produces (`null`, tested with `instanceof Set`, so a caller who supplies nothing gets the safe direction).
Every prune site that can receive it must test for it, argument defaults included — an argument default of `new Set()` IS this rule's failure mode reached by an omitted argument.
And the basis must be THREADED AS A PARAMETER rather than dug out of a collaborator inside the pass, so the pass stays a function of its arguments and can be handed, and tested with, an unknown one.
**A SEEDEDNESS PREDICATE MUST BE ASKED ABOUT THE SUB-KEY THE ID SET IS DRAWN FROM** (issue 1359): a store holding several sub-keys under one setting answers an aggregate `isSeeded()` by ORing across them, so an aggregate answer reports seeded on the strength of a SIBLING and hands the basis a real, empty, prunable id set derived from a sub-key that is simply absent.
That is also why the three world scope settings are three KEYS and not one — on a shared key the predicate cannot be honest per entity type at all, because one entity type's first write persists the others as empty.
**A COMPONENT IMPORT IS A SEEDING WRITER** (issue 2218): its first registration flips `isSeeded("entities")` for `fabricate.componentScope` on a world the migration never wrote, as the world catalogue's create does and as a crafting-system import never does, so a system whose own component array is EMPTY goes from an unknown basis to a known one, which no longer vouches for a component id in neither half: an essence source there naming such an id keeps its `sourceComponentId` and loses its `sourceItemUuid` on the next normalize.
**THE LEGACY HALF COUNTS ONLY WHEN IT IS NON-EMPTY:** an empty in-system array is a legacy KEY rather than a legacy corpus, so it vouches for nothing while licensing a full prune, and the answer is UNKNOWN only when the store is unseeded AND that array is empty — deriving it from seededness alone returns UNKNOWN on every unmigrated client for every system and silently disables every prune in the corpus for a release.
**A VOCABULARY IS A BASIS TOO:** an icon map or category tree is pruned only against a known-complete vocabulary and only against ITS OWN (`componentCategoryIcons` and `componentCategoryTree` against `componentCategories`, `categoryIcons` and `categoryTree` against `categories`, never the other's), with an unknown one falling back to the map's own keys so shape rules still apply and nothing is dropped.
**A DEGRADED ARGUMENT IS THIS RULE'S BLIND SPOT:** a defect that keeps the derivation call and corrupts only what it is derived FROM passes any site-counting census, so the change that first reads an id set rather than only its known/unknown state owns behavioural coverage for the prune's OUTCOME.
The second shape relaxes nothing about what makes a basis known-complete and reports nothing, because the pass itself did run; what the first shape reports as an omission, this one leaves visible as unpruned references the next known-complete normalize resolves.
_Neighbour disclosed:_ the UI surface specs already use _basis_ as an ALWAYS-QUALIFIED noun — **membership basis** (`ui-system-studio/spec.md` _Books & Scrolls Surface_, "Which basis resolves membership is recorded on the system, not inferred per read"), **routing basis** (`ui-entity-editors/spec.md` _Step Editor_), **disabled-action basis** (`ui-crafting-app/spec.md` _Player Salvage Surface_) — and in every one of those it names the RULE by which something is resolved, whereas _Valid Id Basis_ names the DATA a decision rests on; the senses differ, so the qualifier is mandatory and the bare noun is never used for this concept, but it FITS that established always-qualified pattern rather than colliding with a single term, which is why it is preferred to a fresh coinage.
_Definition Corpus Completeness_ was rejected because `DOMAIN.md` (**Projection Tier**) already uses "the completeness verdict" as a PER-RECIPE authoring field, and per-record versus per-corpus is exactly the confusion that must not be introduced here.

Canonical mapping: `buildStartupPassList`, `WHOLE_CORPUS_ID_BASIS` and `componentIdsBySystem` (the per-system component-id map that `cleanupStalePreferences` takes as `validSalvageComponentsBySystem`) in `src/systems/startupMaintenance.js`; `cleanupStalePreferences` in `src/config/preferencesCleanup.js`; `CraftingSystemManager._characterLibraryBasis` (the sentinel shape) with `_normalizeToolPrerequisites` (`normalizeToolPrerequisites` in `src/systems/normalize/tools.js`), `_normalizeCheckModifierSelection` (`normalizeCheckModifierSelection` in `src/systems/normalize/craftingCheck.js`) and `_normalizeEssenceQuantities` (`normalizeEssenceQuantities` in `src/systems/normalize/essences.js`) as its prune sites, and `CharacterLibrariesStore.isSeeded()` as the never-written-versus-emptied predicate; `CraftingSystemManager._scopeBasis` / `_scopeEntityBasis` / `_vocabularyBasis` and `_iconAllowance` (in `src/systems/normalize/system.js`) with `_normalizeSystem`, `createItem`, `addItemFromUuid` and `replaceItemSource` (both in `src/systems/manager/itemSources.js`), `updateItem` and `applyBulkEditToComponents` (in `src/systems/manager/bulkEdits.js`) as its six derivation sites, and `ScopedDefinitionStore.isSeeded(subKey)` as the per-sub-key predicate

Spec reference: openspec/specs/data-models/spec.md (### Valid Id Basis)

## Invalidation Domain

Seven, closed: `labelling`, `narrative`, `materials-and-yield`, `resolution-config`, `component-definitions`, `access-and-knowledge`, `held-inventory`.
Two other senses of "domain" are live in this repository and neither is this one.
It is NOT a **Bounded Context** (see below): a bounded context is a region of the ubiquitous language, while an invalidation domain classifies FACTS and exists only to decide what to rebuild.
It is also NOT the **entity scope** of a revision token — `recipes` / `systems`, which `revisionTokens.js` once called "the domain scope" and no longer does, precisely so one frozen constant does not carry both senses.
A domain composes into a token scope as `facts:<domain>:<systemId>`.
Which stores CONSUME each domain is authored once and transposed; the transpose is derived, never written by hand.
Attribution accompanies every mutation, and saying nothing means EVERY domain — over-broad, never stale.

Canonical mapping: `INVALIDATION_DOMAINS`, `DOMAIN_CONSUMERS`, `STORE_DOMAINS` (`src/systems/invalidationDomains.js`); `REVISION_SCOPES.facts` (`src/systems/revisionTokens.js`); `tests/invalidation-domains.test.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md

## Item Receipt

Its quantity is an acknowledged DELTA derived from stored source quantities — never a final stack total and never a defaulted authored amount.
An explicit zero stays zero; an invalid or missing amount stays unknown.
For a rolled amount the receipted quantity is the RESOLVED integer and never the authored `quantity`, and an empty award writes no receipt at all.
One invocation owns its receipts, so repeated awards onto the same document cannot borrow a later row's or run's amount, and an unacknowledged, short or throwing write yields uncertainty rather than a positive receipt.

Canonical mapping: `itemReceipt` / `createItemReceiptCollector` / `writeItemAward` in `src/systems/runHistoryEvidence.js`; used by the gathering result creator, `createOrStackComponentItem`, crafting consumption, alchemy fizzle and native salvage

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Evidence State

Five states stay distinct and never collapse into one another: **unknown** (nothing was captured), **withheld** (evidence exists but the current viewer is not entitled to it), **not applicable** (`notApplicable` — the fact was genuinely never attempted), **complete-empty** (`complete` beside an explicitly empty receipt, a decided zero), and **uncertain** (`uncertain` — an invoked effect whose outcome was never acknowledged).
Missing evidence is never rendered as "No check", as zero, or as an award; withheld evidence is never encoded as complete-empty; and a historical fallback never supplies a quantity.

Canonical mapping: `historySettlement.{consumption,awards}` via `historyEvidenceFields` for the last four; withheld is the entitlement gate in `RunJournalBuilder` (`historyEntitled`, redacting to "Hidden recipe"); rendered by `historyPresentation.js` / `HistoricalRunDetail.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/ui-journal-app/spec.md

## Recorded Roll Model

Only an explicit root roll establishes sharing — equal row values do not — and a missing root roll is never synthesized from the first row.
This is a legacy-history presentation exception; current gathering execution semantics are unchanged.

Canonical mapping: `gatheringHistoryEvidence()` → `gatheringYield.rollModel`; the `rollModel` prop on `YieldScale.svelte`

Spec reference: openspec/specs/ui-journal-app/spec.md, openspec/specs/design-system/spec.md

## No-Op Effect

The proof is a synchronous `noop()` on the effect definition, evaluated when the sequence reaches the effect and never at plan time; it answers the receipt, or `undefined` when the seam must run.
An effect whose `applying` marker already rides on the plan write runs its seam.

Canonical mapping: `noop()` effect definitions in `GatheringEngine.js`, `createJournalEffectSequence().recordNoop` (`src/systems/journalEffectSequence.js`)

Spec reference: openspec/specs/data-models/spec.md

## Progress Acknowledgement

It is sent once the GM holds the execution claim, then at a fixed interval and as the command's ledger and run writes resolve, and never after the reply or a silent end.

Canonical mapping: `JOURNAL_RUN_SOCKET_KIND.PROGRESS`, `createJournalRunProgress` (`src/systems/journalRunReplyWaiter.js`)

Spec reference: openspec/specs/data-models/spec.md

## Liveness Wait / Maximum Wait / Late Reply

Canonical mapping: `createJournalRunReplyWaiter`, `JOURNAL_RUN_COMMAND_MAX_WAIT_MS`, `JOURNAL_RUN_LATE_REPLY_WINDOW_MS`, `journalLateReplyNotifier`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md

## Ledger Retention

Canonical mapping: `pruneJournalRunAuthorityState` (`src/systems/journalRunLedgerRetention.js`)

Spec reference: openspec/specs/data-models/spec.md

## Visual Style

Normative for every screen and owned by no one screen, which is why it is a domain rather than a section of one.

Canonical mapping: `styles/fabricate.css`, the `--fab-*` token set

Spec reference: openspec/specs/ui-visual-style/spec.md

## Manager Shell

Named separately so a route cites the shell's return-to-list, selection and marker rules instead of restating them.

Canonical mapping: `CraftingSystemManagerRoot.svelte`, the Manager nav rail

Spec reference: openspec/specs/ui-manager-shell/spec.md

## System Studio

The per-system half of the Manager, as against the world-scoped entity rows below.

Canonical mapping: `src/ui/svelte/apps/manager/`, `adminStore`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Entity Editors

Their inspector, dirty-draft and save patterns are one shared contract, not three.

Canonical mapping: `src/ui/svelte/apps/manager/recipe/`, `src/ui/svelte/apps/manager/component/`

Spec reference: openspec/specs/ui-entity-editors/spec.md

## Extension Points

Both are contribution, never consumption.

Canonical mapping: `src/ui/managerExtensions.js`, `src/ui/playerExtensions.js`

Spec reference: openspec/specs/ui-extension-points/spec.md

## Macro Zone

A Macro Zone is a drop zone, card or well that names a linked Macro.
The zones are the essence property macro card and its inspector card, the DC macro zone, the additional-dice read and spend wells, the complication macro zone, the four currency macro zones (`canAfford`, `increment`, `decrement` and `balance`) and the iterative Result macros zone.
The property, DC, read, spend, complication and currency macros are each linked by uuid.
The uuid is the link, and the name is only displayed, read from the Macro and followed through a rename, so a rename changes no stored value.
A deleted Macro reads missing, except on the read-only essence inspector, whose card shows the last segment of the uuid.

Canonical mapping: `watchMacroName`, `watchMacroDoc` and `resolveMacroName` (`src/ui/model/macroReference.js`)

Spec reference: openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-entity-editors/spec.md
