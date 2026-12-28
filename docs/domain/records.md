# Aggregates and Records

## Crafting System

Its `id` must match `/^[A-Za-z0-9_-]+$/` (no dots or spaces) because it is used as a per-Item durable-flag map key segment in `flags.fabricate.roles[systemId].componentId`; `CraftingSystemManager` rejects an unsafe id at creation/import and never rewrites it.

Canonical mapping: `CraftingSystemManager.systems`, normalized system object

Spec reference: openspec/specs/overview/spec.md, openspec/specs/data-models/spec.md

## Module Setting

It is not part of any crafting system's persisted data model.

Canonical mapping: `src/config/settings.js`, `SETTING_KEYS`, `game.settings.register`

Spec reference: openspec/specs/overview/spec.md

## Recipe

Canonical mapping: `Recipe`, `RecipeManager`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Recipe Category

Every recipe normalizes to at least the reserved `general` bucket, so there is no true "uncategorized" state; a custom token is free text surfaced verbatim while only `general` is localized.
Projected onto the player `RecipeListingModel` as `category` (raw filter-match token) and `categoryLabel` (display string), where it drives a per-row badge and a filter dropdown that nests a child under its parent, with a deliberate badge-vs-filter asymmetry: the badge is suppressed for `general` (no redundant "General" chip) but `general` stays a selectable filter option, pinned LAST as the catch-all.

The system's recipe categories form a two-level tree stored as `categoryTree`; a record carries its own category name, a parent filter also matches its children, and a category is assignable only when it and its parent are switched on.
Projected as `categoryParent` and `categoryRank` beside `category`.

Canonical mapping: `Recipe.category`, `CraftingSystem.categoryTree`, `src/systems/categoryTree.js`, `normalizeRecipeCategory`/`getRecipeCategoryLabel` in `src/utils/recipeCategories.js`, `CraftingListingBuilder` `category`/`categoryLabel` projection

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/ui-system-studio/spec.md

## General Recipe Category

It is effective even when no custom categories exist and is not stored as a deletable custom category entry.

Canonical mapping: `general`, `src/utils/recipeCategories.js`, recipe/admin editor category helpers

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-entity-editors/spec.md

## Component Category

A SIBLING of, and independent from, Recipe Category: the two vocabularies are never merged, aliased, or cross-populated, so a component category is never offered as a recipe category and vice versa.
Every component normalizes to at least the reserved `general` bucket, so there is no "uncategorized" state; a custom token is free text surfaced verbatim while only `general` is localized.
Distinct from Item Tags, which are many-valued and do a different job — tags are edited in the component editor and, for a multi-row selection, in the browser's bulk edit panel, and are not rendered as browser row chips.

Its categories form their own two-level tree, stored as `componentCategoryTree`, by the same rules as the recipe tree.

Canonical mapping: `Component.category`, `CraftingSystem.componentCategories`, `CraftingSystem.componentCategoryTree`, `normalizeComponentCategory`/`getComponentCategoryLabel` in `src/utils/componentCategories.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-system-studio/spec.md

## General Component Category

It is effective even when no custom component categories exist and is not stored as a deletable custom entry in `componentCategories`.
Every existing component acquires it by normalization, with no migration.

Canonical mapping: `general`, `src/utils/componentCategories.js`, component editor + browser category helpers

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-system-studio/spec.md

## Component

Salvage, complications and difficulty stay the system's alone, because two systems SHOULD disagree about them and none of them has a world referent to disagree about.
Recipes, Tools, salvage definitions, and gathering results reference components by Fabricate component identity, not by raw Foundry Item identity.
A component's `componentId` is a within-system identity, and Tools carry an identity of their own rather than referencing it.
`CraftingSystemExporter.prepareForImport(…, 'copy')` regenerates every component id and remaps every within-payload component reference, so a copy import cannot collide ids.
Component ids remain per-system-unique only (independently-authored systems, and systems copy-imported by a Fabricate that did not regenerate ids, can still share ids), so `componentId`'s within-system identity role and the `roles[systemId]` scoping stay load-bearing.
When import sees a broken recorded compendium/source UUID, the component uses the live dropped Item UUID as its primary source and keeps the broken UUID in `aliasItemUuids`.
That broken UUID is never a find-existing or adoption reference, so Items sharing one unresolvable entry become separate components.
The import withholds that alias when another component of its system, or a World Component other than the one it adopts, already claims it, compared without a pack uuid's document-type segment, and still reports the fallback it took.
The exception is importing again an Item whose own uuid a component already claims without that compendium source: the import adds no alias and reports no fallback, and replace-source is not excepted.
**AN IMPORTED COMPONENT IS REGISTERED AS A WORLD COMPONENT ITS SYSTEM HOLDS**: every path that brings an Item into a system — a single drop, a pack, a folder and its mapping commit, the Compendium Directory action and `addItemFromUuid` — also writes the world entity and the `(component, system)` membership record, in one `fabricate.componentScope` write per run issued after the run's `craftingSystems` write.
The in-system record's id IS the world entity's id, so a record that ADOPTS an existing **World Component** takes that entity's id instead of minting one, and two systems that import one Item share one id for it.
That does not make ids world-unique: an id match alone binds nothing, and a component whose id a world entity carries without sharing its source is left unregistered.
`createItem` is not an import and registers nothing, and an Item embedded in an actor is imported as before and registers nothing.

Canonical mapping: `_normalizeComponent()` in `CraftingSystemManager`, `normalizeComponent` in `src/systems/normalize/components.js`, `system.components`; `addItemFromUuid` / `addItemsFromPack` (`src/systems/manager/itemSources.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Component Tag

The distinction the name exists to protect: the tag VOCABULARY is authored on the crafting system (`CraftingSystem.itemTags`) and the VALUES are authored on the managed component DEFINITION (`Component.tags`) — never on the Foundry item a character holds.
Fabricate has five readers of `flags.fabricate.tags` and NO writer, so "what tags does this held item carry?" is answered by the UNION of the tags of the component the item resolves to and any item-level tag flag left by a third party or a hand-edited world.
Every seam with system-component context takes that union; the model-only fallbacks that have none (`Ingredient.matches`, and the legacy bare `ingredient.tag` branch) read the flag alone and are reached only when no matcher is injected.
Gated by the system's `enableTags` feature.
Distinct from **Recipe Category** and **Component Category**, which are single-valued grouping labels rather than a matching axis.

Canonical mapping: `Component.tags` and `CraftingSystem.itemTags`.
`tagsHandler.matchesItem` in `src/models/match/matchTypes.js`.
`RecipeManager._matchesTagIngredient`.
`tagsOf` in `src/systems/inventorySnapshot.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/destructive-changes-and-migrations/spec.md

## Step

`Recipe.getExecutionSteps()` returns the ordered steps (synthesizing one implicit step for a single-step recipe); the **first execution step** (entry, `[0]`) is where the player listing reads required materials and craftability, and the **terminal (final) execution step** is where it reads the recipe's product (PRODUCES).
**Only the TERMINAL step must produce.**
Every non-`failure` result group on the terminal step must hold at least one result; a result group on an earlier step MAY be empty, so an intermediate step can cost time, materials and a check while awarding nothing.
An empty intermediate group is AUTHORED DATA, never residue — the same standing the reserved `role: 'failure'` group has — so no strip, cascade or normalizer may prune it.
`progressive` is the exception in both directions: `ResolutionModeService`'s `stepRequiresOrderedResults` still applies to EVERY progressive step, because a progressive stage IS what it awards.
`iterative` is a further exception: a step before the last needs no result set at all (`resultGroupRequired`), and the terminal step produces through its `end: 'success'` Produced When line, whose absence raises the warning `iterativeFinalStepProducesNothing`.
The **product step** is what every PRODUCT read resolves against (`CraftingListingBuilder._productStep`): terminal once a recipe runs more than one step, its only step otherwise, shared by the listing's PRODUCES row and the `routedByCheck` tier table so the two cannot disagree.
`RecipeListingModel.stepCount` is how a body asks that, counting AUTHORED steps regardless of `features.multiStepRecipes`.

Canonical mapping: `recipe.steps[]`, `Recipe.getExecutionSteps()`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md, openspec/specs/ui-crafting-app/spec.md, openspec/specs/ui-entity-editors/spec.md

## Pre-Craft Duration Preview

An implicit recipe projects its positive recipe-level time requirement; a fully revealed `simple` multi-step recipe projects each timed step and a field-wise aggregate over `minutes`, `hours`, `days`, `months`, and `years` without calendar conversion.
The preview is absent for instant, non-positive, time-feature-disabled, and Discovery-Mode-teaser cases.
It is neither persisted recipe/run data nor the in-progress run time gate/countdown.

Canonical mapping: `RecipeListingModel.duration`, `RecipeListingModel.steps[].duration`, `CraftingListingBuilder`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Gathering Environment

It contains one or more Environment Tasks.

Each `nodeRuntime` pool, like each actor stamina pool and an unlinked interactable's own node, may carry the **Pool Write Key** fields `poolWriteSeq`, `poolWriteKey` and `poolWriteChange`, written with the value by a versioned run's keyed write so a reread tells a landed write from one that never ran.
Every other writer keeps them as stored, and an export never carries them.

Canonical mapping: Registered world setting `fabricate.gatheringEnvironments`.
Normalized and validated by `GatheringEnvironmentStore`.
Listed for players through viewer-enforcing `game.fabricate.listGatheringForActor()` backed by an internally constructed `GatheringEngine`.
Backend immediate resolution, timed waiting-run creation, timed world-time completion/resume, bootstrap wiring, and global accessor facade implemented.
GM admin editor supports environment fields, Environment Task list CRUD/base fields, selected Environment Task result-group/tool-reference (`toolIds`)/visibility-gate authoring (routed tasks carry no per-task result-selection provider as of 1.6.0; they resolve via the system-level `gatheringCraftingCheck.routed.rollFormula`), progressive check/award-mode authoring, selected Environment Task time-requirement authoring, and selected Environment Task failure-outcome authoring through store-owned draft callbacks.
Save failures expose structured validation state and keep the dirty draft unpersisted.
Stale scene/macro references remain visible and preserved until changed.
New environment shells remain disabled placeholders until configured and enabled.
Dirty draft discard confirmation protects navigation, replacement, and close.
Dedicated player app shell, app registration, Items Directory entry, active/history rows, terminal feedback surfaces, container-query responsive polish for narrow ApplicationV2 windows, scene-linked runtime integration coverage, hook-driven timed completion coverage, and harvesting boundary regression coverage implemented.
Live Foundry validation remains conditional for future runtime-specific or screenshot-required work.

Spec reference: openspec/specs/overview/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Gathering Rules

They are the only rules a system's places and tasks resolve under, and a system that stores no `rules` object resolves under the defaults.
A place holds no event selection, event limit or event policy of its own, and a task no reward selection: the `1.41.0` upgrade settled each system that stored none from what most of its places and d100 tasks used, and stripped them.

Canonical mapping: `gatheringConfig.systems[systemId].rules`.
Normalized by `normalizeGatheringRules` in `src/systems/gatheringRules.js`, the one normalizer the admin store and `GatheringRichStateService` share.
Edited from Manager V2 Gathering Settings.
Runtime d100 resolution uses `highestRankedDrop`, `allDrops`, `limitedDrops`, `rarestDrop` or `limitedRarestDrops` for rewards and events, plus `successWithEvent` or `failureWithEvent` for event outcome.
`progressiveComplications: false` switches off the component complications of a progressive attempt, and an absent value reads as on.
`progressiveEvents: false` stops a progressive attempt rolling the environment's ordinary events while a trigger-forced event still fires, and an absent value reads as on.
The rarest modes rank the hits of one attempt by `finalDropRate` plus the floor of the hit's recorded roll `modifier`, clamped to `0..100`, so an event's own modifier counts.
Rates are rounded integers, so ties are common, and the lower `rank` wins them; the kept hits are returned in rank order.
"Highest-ranked" is a different idea: it means first in authored order, not lowest chance.

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md

## Gathering Task

Gathering Tasks live in the selected system's task library, can match multiple environments by biome (with weather/time of day as runtime gates) and environment allow/deny lists, and are distinct from legacy Environment Task records embedded in an environment.
Geography is NOT a composition axis (geography is the first-class `GatheringRealm`); the legacy task `region`/`regions` tag (inert-legacy tag name kept verbatim) is stripped by migration and ignored on read.
Task-level availability gates decide whether the task can be attempted; drop rows define component or Item rewards, quantity, base drop chance, and per-drop time/weather modifiers.
Persisted/imported drop rows must resolve to an owning-system component or a Foundry Item UUID.
A task's node pool starts as a copy of its system's Node Pool Defaults, stored at `gatheringConfig.systems[systemId].economy.nodes.defaults` as `{ max, depletionTiming, respawn }`, with no count, anchor or roll.

Canonical mapping: `gatheringConfig.systems[systemId].tasks`; required Tools are `toolIds` and the any-one-of `toolAlternatives` groups.
Normalized by `adminStore`.
Browsed and edited from Manager V2 Gathering Tasks.
Duplicated by `duplicateGatheringLibraryTask()` with fresh task/drop-row ids.
Import/seed/admin save boundaries reject stale reward targets

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-system-studio/spec.md, openspec/specs/ui-gathering-app/spec.md

## Environment Task

D100 reward and event row selection is owned by the system's Gathering Rules; an Environment Task holds no reward selection of its own.
Result-group authoring currently edits group order/name and component-result `componentId`/`quantity`.
Tool authoring references existing system-owned library Tools by id (`toolIds`).
Visibility-gate authoring is formula-only (`formula` + `threshold`, no provider/macro).
Routed tasks carry **no** per-task result-selection provider (as of 1.6.0) and resolve via the system-level `gatheringCraftingCheck.routed.rollFormula`, so there is no routed result-selection authoring on the task.
Progressive authoring currently edits `awardMode` and a formula-only `check` (`formula` + optional `threshold`, no provider/macro).
Time-requirement authoring clears `timeRequirement` for immediate tasks or edits duration units for timed tasks.
Failure-outcome authoring clears to default feedback or edits text/macro outcomes.
Progressive gathering thresholds come from referenced component difficulty, not inline result difficulty.

Canonical mapping: Normalized and validated by `GatheringEnvironmentStore`.
Selected Environment Task visibility gate edits use store-owned draft mutation only after both `formula` and `threshold` are present.
Incomplete visibility input is local UI state, not persisted model state.
Disabled draft shells skip routed/progressive completeness but still validate any present `failureOutcome`.
Validation errors are field-addressable and include result-group/result collection anchors.
The check `threshold` is optional and distinct from the required visibility-gate threshold.
Failure-mode switching clears stale mode fields (routed gathering has no per-task result-selection provider to switch as of 1.6.0).
Listed with visibility and attemptability through viewer-enforcing global methods.
Scene/token, duplicate-run, tool, and other attemptability blockers keep otherwise visible entries listable with localized reasons.
Non-GM blind listings expose a generic action instead of real task identity.
Environment Tasks without `timeRequirement` resolve routed/progressive terminal outcomes immediately, while Environment Tasks with `timeRequirement` create a guarded `waitingTime` run and are completed by the module-private `GatheringEngine.processWorldTime(worldTime)` dispatcher when mature

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Crafting Run

An iterative run carries its step state (`counters`, `log`, `terminal`) on each started step, under `run.steps[i].iterative`; see the [Iterative Step State notes](terms.md#iterative-step-state).
A legacy crafting run whose stage settlement holds `uncertain` can be closed by Native Reconciliation: `reconcileUncertainRun` archives it `cancelled` with `gmReconciliation`, whose `stepIndex` names the closed stage because archiving nulls `currentStepIndex`.

Canonical mapping: `CraftingRunManager`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Phantom-Run `resolved`

It is true for a legitimate wait (`routeGatedExecution`'s collapsed-chain gate outcome and its own time-gate wait), for a completed step (set once `commitCraft` returns), and when a pipeline function already discarded or cancelled the run itself, such as `_startTimedStep`'s `abort`.
It stays false for a zero-mutation refusal and for the settled-failure returns (`resolveCheckFailure`, `resolveModeValidationFailure`, `runResolutionPreflight`).
A false value there is not always observable: `runResolutionPreflight`'s refusal calls `completeStepFailure` after `_beginNativeStage` has already written a truthy `historySettlement` onto the run's in-progress step, so `_discardPhantomRun`'s own guard (no step carries a `historySettlement`) already withholds the discard regardless of `resolved`.

Canonical mapping: `CraftingEngine._discardPhantomRun`.
`CraftingEngine._openCraftContext`.
`craftPipeline.js` (`routeGatedExecution`, `_startTimedStep`'s `abort`, `commitCraft`, `resolveCheckFailure`, `resolveModeValidationFailure`, `runResolutionPreflight`)

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Salvage Phantom Run

`ctx.salvageRunCreatedThisCall` starts `false` (set by `resolveSalvageRunRecord`) and flips `true` only when `openSalvageRun`'s `createRun` branch supplies the run, never when `resolveSalvageRunRecord` reused an active one.
It is read inline, not threaded through a return shape, at the two zero-mutation aborts `runSalvageCheck` can return before any settlement bracket opens — the misconfigured-check abort and the interactive-cancel abort — each of which discards the run and answers `salvageRun: null` when this call created it, and leaves the SAME run untouched, with no `discardRun` call at all, when it did not: a run reused from a prior call is never destroyed by a check this call happens to fail.
There is no `craft()`-style `finally` sweep behind it: `salvage()`'s driver carries no equivalent of `_discardPhantomRun`, so the two `runSalvageCheck` branches ARE the sweep, each re-testing the flag for itself rather than deferring to one shared cleanup step reached on every exit path.

Canonical mapping: `salvagePipeline.js` (`resolveSalvageRunRecord`'s `ctx.salvageRunCreatedThisCall = false`, `openSalvageRun`'s `= true` on `createRun`, `runSalvageCheck`'s misconfigured and cancelled aborts)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Prepared Consumption (START snapshot)

FINISH can use it after source items are deleted, and legacy cancellation can reverse actual spending rather than refunding a planned amount.
Version-1 timed stages instead persist selection intent and defer editable-material and currency spending until execution.

Canonical mapping: `CraftingRunManager.markStepPrepared`.
`CraftingEngine._startTimedStep` / `reverseRunConsumption`.
`CraftingRunStepState.preparedConsumption`

Spec reference: openspec/specs/data-models/spec.md

## Salvage Run

It also carries the **Player Result Order** captured at start (`resultOrder`, a list of result ids) plus the `userId` of the user who started it — see **Result Order Asymmetry**.
The capture is **live**: the player Inventory tab's salvage panel is a UI caller of `CraftingEngine.salvage`, and its store writes the `salvage:<systemId>:<componentId>` order the run captures — so `resultOrder` carries a real order on a player run.
Capturing at start keeps that surface clear of the resume race.
A legacy salvage run whose own settlement holds `uncertain` can be closed by Native Reconciliation, which archives it `cancelled` with `gmReconciliation`; a malformed record is dropped on read.

Canonical mapping: `SalvageRunManager`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/recipes-and-steps/spec.md

## Salvage Target Actor

It exists because an **inventory row and a salvage are scoped to different things**: a row AGGREGATES one component across every owned actor (`sources[]`, and a `quantity` summed over all of them), while `CraftingEngine.salvage` is **single-actor** — it resolves one actor uuid and its `findComponentItems`/`totalAvailable` availability check sums that ONE actor's stacks.
So **a row's aggregated quantity is not a salvageability predicate**: a row reading 5 across three actors can still fail the engine's check if the target actor holds fewer than `ingredientQuantity`.
This is latent rather than live only because `ingredientQuantity` is effectively always `1` (it defaults to `1`, no UI authors it, and only unit tests set it higher — so a true multi-actor split cannot occur today), which is why there is deliberately **no engine-side pooling and no shortfall-blocked UI state**.
Anything that makes `ingredientQuantity` authorable re-opens this gap and must resolve it explicitly rather than by widening the row's quantity read.
A card can aggregate participations across crafting systems, so `salvage.targetActorId` and the salvageable owned quantity are computed **per participation** — over the participation's OWN contributing documents, not the card's cross-system union — and the store salvages the **selected** participation's `(systemId, componentId, targetActorId)`, never the primary.

Canonical mapping: `salvage.targetActorId` in `InventoryListingBuilder`.
`CraftingEngine.salvage`/`CraftingEngine.findComponentItems`.
`game.fabricate.salvageComponent` (`actorId`)

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Inventory Card / System Participation

`InventoryListingBuilder` **aggregates then collapses**: participations whose **contributing-document identity sets intersect** join one card, and the card's `totalQuantity`/`sources` are the **union** of contributing documents **deduped by `item.uuid` alone** (never a compendium/duplicate-source union — those are shared across distinct documents and would undercount) and summed per source actor.
The card carries a `systems[]` participation array the inspector's **system selector** (a native `<select>` drop-down, so it scales past two or three systems) scopes the whole body to.
Display name/img come from the salvageable-biased **primary** participation.
`broken` is a **singular** physical property of the document(s).
Same-component aggregation across stacks/actors is preserved; essence rows and Books & Scrolls rows are NOT collapsed.

Canonical mapping: `InventoryListingBuilder._collapseParticipationsToCards`/`_buildSystemParticipations`.
`documentIdentity`.
`InventorySystemSelector.svelte`.
`inventoryStore.selectedParticipation`

Spec reference: openspec/specs/ui-crafting-app/spec.md, openspec/specs/data-models/spec.md

## Gathering Run

Runtime listing projects UI-safe active/history rows for the selected actor, including empty or blocked browsing states: non-GM blind and missing-environment rows stay generic, while targeted rows can expose useful labels and terminal metadata.

Canonical mapping: `GatheringRunManager`.
Persisted at `Actor.flags.fabricate.gatheringRuns`.
Projected by `GatheringEngine.listForActor()` as `activeRuns` and recent `history`.
The start snapshot a stored run resolves against is taken and read by `src/systems/gatheringRunSnapshot.js`.
A run whose start consumed items records its sources as `componentSourceActorUuids` and what it consumed as `economyEvidence.consumed`, counts only when opaque, through `src/systems/gatheringConsumedRequirements.js`.

Spec reference: openspec/specs/overview/spec.md, openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Run Journal

Its derived, UI-safe projection supports lifecycle-permitted crafting and versioned gathering actions, preserves secret identity redaction without removing otherwise permitted owner actions, and retains a live active-run badge.
Creation stays in the activity flows.
Finished is its history browser; per-user dismissal hides an entry without deleting actor history.
The Run Journal UI is distinct from the persisted Execution Journal and private Run Authority Ledger.

Canonical mapping: `RunJournalBuilder` (`src/ui/presenters/RunJournalBuilder.js`).
`RunModel` / `StepModel` / `JournalListing`.
`journalStore.svelte.js`.
`src/ui/svelte/apps/journal/`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md, openspec/specs/recipes-and-steps/spec.md

## Companion Operation Record

Its stable Foundry-generated id owns one immutable accepted plan, decision and effect evidence, outcome and archive visibility, so retries can observe completion without a separate deduplication flag.
It is distinct from the per-run Execution Journal and the private Run Authority Ledger.

- **Pooled consume evidence.** A `pooledHoldingsConsume` effect charges every item and coin cost of one stage from a group as one subwrite, `take`.
  Its intent, receipt and failure hold a row per cost and a line per actor, document and currency, with every key always present.
  A take over 256 document lines is refused before any write.
- **Claim-lost outcome.** If the run loses its claim between batches, the take stops and gives back what it took.
  The subwrite settles `uncertain` as `claimLostDuringTake`, or `compensationIncomplete` where the give-back fell short, and goes to GM review either way.
  If the server no longer shows the run's claim page by then, nothing is recorded and the subwrite stays `applying` until a recovery pass settles it `uncertain`, so a GM still reviews the give-back.
  The run reports recovery required and keeps its claim until a recovery pass or a GM releases it.
- **Unrecorded-charge outcome.** If the store does not answer `updated` for a settlement after the intent was stored, the run stops with `receiptUnrecorded` and reports recovery required.
  The subwrite stays `applying` until a recovery pass settles it `uncertain`, since nothing on a document proves a pooled take applied, so the take does not run again.
- **`replays`.** Each subwrite carries `replays`, which is `[]` unless the subwrite was run again.
  A non-empty `replays` holds one `{ failure, at }` entry and is valid only for a `currencyCredit` under the `macro` strategy.
- **Macro replay, not request replay.** A macro replay is the one extra run of a credit whose Increment macro threw, and it is recorded in `replays`.
  An equal request replay is a resubmission of the same operation, which finds the stored record and never repeats an `applied` write.
  It also runs a macro replay that is due.
- **Public members.** `submitCompanionOperation`, `readCompanionOperation`, `retryCompanionOperation`, `attestCompanionOperation`, `waiveCompanionOperation` and `registerConsumerEffectHandler` on `game.fabricate`.
  A read is this browser's copy and starts no recovery.
- **Change hook.** `fabricate.companion.operationChanged` (`HOOKS.companion.OPERATION_CHANGED`) fires with `{ operationId }` on a GM's browser when a record page is created or updated, never on a delete.
- **Plan limits.** A plan over 256 writes, 131,072 characters of canonical JSON, or a consumer `data` over its cap is refused `data-too-large`; the caps are published as `features.operations.limits` and are not lowered within a plan schema version.
- **Legacy writers.** `awardComponents`, `creditCurrency` and `consumePooledHoldings` are deprecated for a one-effect operation, keep their behaviour, and warn once per page session for a call that names only world actors.

Canonical mapping: `companionOperationRecord.js`, persisted on a fixed-id page by `companionOperationStore.js`, with the members in `src/bootstrap/companionOperationFacade.js`, the caps in `src/systems/companionPlanLimits.js` and the deprecation notices in `src/bootstrap/companionFacade.js`

Spec reference: openspec/specs/companion-api/spec.md, openspec/specs/data-models/spec.md

## Consumer Effect Handler

A handler is held in a per-page registry (`createConsumerEffectRegistry` in `src/systems/companionConsumerEffects.js`) and is never stored in a record, so a reload empties it and the module registers it again from `setup`.
`registerConsumerEffectHandler` is neither GM-gated nor readiness-checked, writes no document, and refuses `invalidHandler`, `moduleInactive` or `alreadyRegistered`.
Registration cannot be undone, so a module that needs a new behaviour registers a new `version` and leaves the old one for saved operations that name it.
An `apply` or `probe` that never answers holds the claim that runs share, and a reload does not free it: the active GM must wait out the claim's live window and release it from the Journal.

Canonical mapping: `registerConsumerEffectHandler` in `src/bootstrap/companionOperationFacade.js`; `consumerEffectRegistry` in `src/systems/companionConsumerEffects.js`

Spec reference: openspec/specs/companion-api/spec.md § Companion Consumer Effects

## Companion Recovery Pass

It runs only in a browser of the active GM: at the end of start-up, when that browser's User becomes the active GM, when the Run Authority ledger or an operation page's record changes, and once more when a live retained claim's window has passed.
It does nothing when its local copy shows no work.
A pass releases a retained claim only when its request settled `recoveryRequired` and names a companion operation, with `reconciled` and origin `companionRecovery`: at once for the browser that issued the request or another GM, and for another browser of the same GM only after the claim's live window has passed.
A `processing` request, a Journal run claim and a boot-recovery claim are left for a GM, and a pass that meets any other retained claim writes nothing.
Once a GM releases one, a pass continues its operation.
It then settles an interrupted subwrite, `applied` on proof and `uncertain` otherwise, and continues an operation the way an equal resubmission does, including a due macro replay.
A record that is finished, `failed` or `awaitingDecision`, or that waits for review with no replay due, is left unchanged, and invalid stored evidence is reported and never run.
It takes at most 16 operations with work a pass.
A browser also runs a pass when a consumer effect handler is registered after its ready check.

Canonical mapping: `src/systems/companionOperationRecovery.js`, started from `src/bootstrap/hooks.js`; `reconcileJournalRunAuthority` for the release

Spec reference: openspec/specs/companion-api/spec.md § Companion Operation Recovery

## derivedStatus

Terminal status wins; otherwise persisted pause wins over readiness and freezes countdown/progress.
An unpaused active gate is ready when `availableAt <= worldTime`, otherwise waiting; no armed gate is in progress.
Readiness uses world time rather than an asynchronously updated native waiting status.
A ready status does not itself authorize execution: versioned action capabilities also check authority, ownership, inputs and recovery.

Canonical mapping: `RunJournalBuilder`.
`RunModel.derivedStatus`.
`journalRunStatus.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md

## Manual-Advance Asymmetry

Redaction does not remove the crafting owner's otherwise permitted actions.
Version-1 crafting and gathering instead default to manual completion and share the eligible world-time preference contract; `manualAdvance` remains a compatibility signal rather than their authorization predicate.

Canonical mapping: `RunModel.manualAdvance` / `actions`.
`resolveAdvanceSources` (`src/systems/advanceCraftingSources.js`).
`Fabricate.advanceCraftingRun`.
`journalRunCommands.js`

Spec reference: openspec/specs/recipes-and-steps/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-journal-app/spec.md

## Result Order Permission

It lives on the aggregate whose results are ordered — `Recipe.allowPlayerResultReorder`, `Component.salvage.allowPlayerResultReorder` and `GatheringTask.allowPlayerResultReorder`, all default `true` — and is **exported** as authoring data (via `Recipe.toJSON()`'s allowlist, the salvage definition and the gathering task).
It is NOT the player's chosen order; see **Player Result Order**.
There is exactly ONE owner: the former system-level `craftingCheck.progressive.allowPlayerReorder` was retired from all three progressive check blocks by the 1.17.0 migration precisely so no second copy with unstated precedence survives.
An absent key reads `true`, which is why nothing seeds it.
A Progressive gathering task carries its own, read from the run's start snapshot.
The salvage half's UI consumer is the player Inventory tab's salvage panel.

Canonical mapping: `Recipe.allowPlayerResultReorder`.
`CraftingSystemManager._normalizeSalvage`, `normalizeSalvage` in `src/systems/normalize/salvage.js`.
`ToggleCard.svelte` on the recipe Results tab + the salvage editor.
`InventorySalvagePanel.svelte` (its consumer)

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/data-models/spec.md, openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-crafting-app/spec.md

## Player Result Order

It is a **standing preference** applying to every craft of that recipe until changed, NOT a per-attempt gesture.
Its keys are `recipe:<recipeId>`, `salvage:<systemId>:<componentId>` and `gathering:<systemId>:<taskId>`.
They are namespaced because recipe, component and task ids are drawn from different id spaces and can collide.
The salvage and gathering keys are also system-qualified, because component and task ids are not globally unique.
The setting is **`scope: 'user'`**: per user **within a world**, not per account globally, and a replicated document write rather than localStorage.
It is **never exported**: both halves ride on state `import-export` §Authoring-versus-runtime boundary already excludes (a salvage run's captured order is "active timed runs"; the settings map is user-scoped runtime state), so the split between this and **Result Order Permission** lands exactly on the spec's existing authoring/runtime boundary with no new rule invented.
Reconciliation against the authored list is one shared pure rule: never drops a result, tail-appends the unranked in authored order (so an unranked stage can never displace a ranked one), never reorders an id-less result, and first-match-wins on duplicate ids (the editors and the save path refuse a result id repeated within one recipe or step, so only stored data that predates that refusal reaches this rule).

Canonical mapping: `progressiveResultOrder.js` (`progressiveOrderKey`/`applyPlayerResultOrder`).
`SETTING_KEYS.PROGRESSIVE_RESULT_ORDER`.
`craftingStore.svelte.js`.
`inventoryStore.svelte.js` (the `salvage:` writer, which must FLUSH its debounced write before a salvage run starts, or the run captures a stale order).
`ProgressiveBody.svelte` and `SalvageProgressiveBody.svelte`, which render the order through `SortableList` with `ProgressiveStageRow.svelte` and `ProgressiveStageBand.svelte`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-crafting-app/spec.md

## Result Order Asymmetry

The difference is load-bearing, not an oversight: a salvage resume is driven by the synced `updateWorldTime` hook, which fires on **every** client with no ownership filter, so whichever client wins the race executes it — capturing at start makes the executing user irrelevant and that defect class **structurally unreachable** rather than merely documented.
Consequences worth stating: a salvage with **no run record** uses the authored order with **no settings fallback** (adding one would reintroduce the executing-user read), and salvage gates the **permission** at _read_ time, so a GM toggling it off mid-run takes effect on that run.

Canonical mapping: `ResolutionModeService._resolveProgressiveResultGroups` (live read) vs `CraftingEngine._resolveSalvageResultGroups` + `SalvageRun.resultOrder` (captured read); `SalvageRunManager.createRun`

Spec reference: openspec/specs/resolution-modes/spec.md, openspec/specs/recipes-and-steps/spec.md

## Gathering Realm

A Realm is geography, NOT an environment container: it owns no tasks/events/drops.
It carries `enabled`, `secret`, a `biomes` list (terrain/ecology traits drawn from the system biome vocabulary), and `sort`.
`secret` realms affect runtime availability but appear to undiscovered players as placeholders.
**Realm vs Foundry Region:** a Gathering Realm is the Fabricate concept; a Foundry "Region" (`RegionDocument` / Region Behaviour) is a distinct Scene object that maps **many-to-one** onto a Realm through `sceneMappings[].sceneRegionUuid`.
Removing that collision is why the Fabricate concept was renamed from **Gathering Region** to **Gathering Realm** (the Foundry-bridge `sceneRegionUuid`/`sceneUuid` field names are kept verbatim).
**SHIPPED:** normalization, validation, CRUD, import/export ride-along as the world travel slice (merging destination-wins by id, with reveal mode and modifier visibility seeded only into an unconfigured world), and full realm authoring at World > Realms & travel > Realms (name, description, image, enabled, secret, biomes; create/delete with referenced-by confirm).
Deleting a realm never blocks: it is stripped from the realm membership of every environment that cited it first, and a realm id an environment ALREADY carried that the library has since lost is PRUNED on the next environment save rather than rejected, so one deleted realm cannot make every environment in the world unsaveable.
Realm-aware travel is gated by `gatheringRealmSettings.enabled` (default false); World Party CRUD is not.
`sceneMappings` are authored through World > Realms & travel > **Map Region Links** and are **applied at runtime** by live token-derived sensing (Phase 3, SHIPPED); `modifiers` (Phase 4 realm modifiers) normalize/validate and round-trip but are **not yet applied at runtime**, as is `sort`/ordering authoring.

Canonical mapping: `GatheringRealm`.
`normalizeGatheringRealm`/`validateGatheringRealmList`/`normalizeTravelConfig` in `src/systems/gatheringRealms.js`.
Persisted as `TravelConfig.realms[]` in the `fabricate.travelConfig` world setting.
CRUD via `GatheringRealmStore`.
Authored at World > Realms & travel > Realms by `GatheringRealmsTab.svelte`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/import-export/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-gathering-app/spec.md

## Gathering Party

A party drives current-realm resolution for the actors associated with it.
It carries `enabled` (default `false`), `memberActorUuids`, `travelActorUuid`, and one `currentRealmOverride`, because a party is in one place whichever crafting system reads it.
The store migrates the older per-system `currentRealmOverrides` key to that single override on read.
Parties are **excluded from crafting-system import/export** (they reference world-local actors).
The Parties page is a navigation destination, not an aggregate boundary.
A newly created party defaults to disabled; enabling does **not** require a travel actor, because a party without one resolves to no current realm and so leaves its members exactly where an actor in no party stands.
**Composite uniqueness invariant:** an actor may be associated with at most one _enabled_ party in total — as a member, as the travel actor, or both (when both, the same party) — so a selected actor's current realm is unambiguous; membership in disabled parties does not count.

Canonical mapping: `GatheringParty`.
World setting `fabricate.gatheringParties`.
`GatheringPartyStore` (owns the composite invariant, `findEnabledPartyForActor`, stamped override set/clear)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-world-scope/spec.md, openspec/specs/ui-gathering-app/spec.md

## Travel Actor

It is an **Actor UUID** (`travelActorUuid`), NOT a placed Token UUID or prototype-token reference; live realm presence sensing (Phase 3, SHIPPED) resolves the travel actor's placed token(s).
A party has at most one travel actor and is not required to have one in order to be enabled; one travel actor may represent at most one enabled party.
The travel actor may also appear in its own party's `memberActorUuids` (allowed, not a duplicate).

Canonical mapping: `GatheringParty.travelActorUuid`.
Assigned at World > Parties.
Uniqueness enforced by `GatheringPartyStore`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Gathering Realm Settings

The two scalars this record used to carry — `revealMode` (`manual` | `onPartyTokenEntry` | `alwaysVisible`, default `manual`), which controls player discovery of secret realm identities, and `modifierVisibility` (`visible` | `gmOnly`, default `visible`) — moved WITH the realm library to the world **Travel Configuration** in the 1.27.0 migration, which adopts them from the first ENABLED system and falls back to the first system that carried them at all; there, unknown values still coerce to defaults on read and are still rejected at save/import boundaries.
**SHIPPED:** the record, defaults, read/write normalization, and the `enabled` gate (`isGatheringRealmsEnabled(system)` is the single source of truth every gate point — engine, resolver, public API, Manager nav/editor — reads); `revealMode` is consumed by disclosure logic.
`onPartyTokenEntry` automation (Phase 3) and modifier-visibility application (Phase 4) are not yet shipped.

Canonical mapping: `GatheringRealmSettings`.
`normalizeGatheringRealmSettings`/`validateGatheringRealmSettings`/`isGatheringRealmsEnabled` in `src/systems/gatheringRealms.js`.
Persisted on `CraftingSystem.gatheringRealmSettings` as `{ enabled }`.
The two scalars persisted in `TravelConfig` via `normalizeTravelConfig`/`validateTravelConfig`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Current Realm Resolution

Canonical source tokens are `manualOverride`, `travelActor`, and `unresolved` (player-facing labels `GM override`, `Travel actor`, `No current realm`).
**SHIPPED resolution order:** a GM manual override wins (its realm ids are authoritative, INCLUDING an explicitly-included _disabled_ realm as a GM diagnostic/preview; _missing_ realm ids become `staleRealmIds` and do not resolve).
Otherwise resolution falls through to live token-derived Scene-Region sensing (`senseSceneRegions` over the travel actor's tokens matched against `sceneMappings[].sceneRegionUuid`, `source: 'travelActor'`).
A party with no sensed match resolves to `unresolved`.
The `travelActor` source is a live, shipped resolution branch (Phase 3), and the Travel UI renders the live `Travel actor` source label.
A party's current realms can also be read directly, with no crafting system, through `game.fabricate.gathering.getPartyCurrentRealms({ partyId })`.
A GM reads the result unredacted, and a non-GM sees only the realms disclosed through the discoveries of the party members they own (the travel actor is excluded).
It answers `partyNotFound` for an unknown party, and for a party none of whose members the caller owns.

Canonical mapping: `GatheringLocationService.resolveCurrentRealms`/`resolveForActor`/`buildCurrentRealmContext` in `src/systems/GatheringLocationService.js`; constructor-injected into `GatheringEngine`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md

## Listing-Level Realm Context

Shape `{ enabled, realms, systemId }`, using the **store contract keys** (`enabled`/`realms`, deliberately NOT the helper's `realmsEnabled`/`currentRealms`) so the View passes it straight to `setRealmContext` with no remapping.
The active system is derived from the listing's environments by the **system-singularity rule**: it is enabled only when exactly ONE realm-enabled gathering system is present; zero → chip hidden, more than one → ambiguous (a single chip cannot honestly represent two systems' overrides/reveal modes), so it falls back to selection-driven behavior with `enabled: false`.
Disambiguation keys on system identity, not realm-equality.
Realms are resolved through the same `_currentRealmSummary`/`buildRealmDisclosure` path as the per-environment chip, so redaction stays byte-for-byte identical (no secret undiscovered realm leaks via the new field).

Canonical mapping: `GatheringEngine._listingRealmContext()`, `listForActor()` `realmContext`, `_emptyListing` well-formed `realmContext`; consumed by `GatheringView.svelte`/`ActorSelectTopBar.svelte`

Spec reference: openspec/specs/ui-gathering-app/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Environment Location Availability

**Exclusions win** (any current realm in an excluded realm/biome blocks the environment).
Inclusions match when any current realm id/biome is included.
Exclusion-only rules are "globally available except in excluded current realms/biomes".
Empty-after-normalization or absent fields leave the environment **ungated** (legacy behavior preserved).
When inclusion-gated and no current realm resolves, the environment is blocked with `NO_CURRENT_REALM`; a matched-but-excluded or no-match-while-resolved case is `LOCATION_BLOCKED`.
The engine re-evaluates this in the **start-attempt guard**, not just listing, so stale listing state cannot start an invalid attempt.
The whole evaluation is gated by `gatheringRealmSettings.enabled`: when the subsystem is off (the default), `_locationBlockedReasons` early-returns the ungated shape and every environment is available.
The legacy single `region` free-text string is **inert** (not matching, not editor-surfaced; migrated to `includedRealmIds`).
The legacy `biomes` list stays a composition match dimension.
Neither is a `GatheringRealm.id`.

Canonical mapping: `GatheringEnvironment.{included,excluded}{Realm,Biome}Ids`.
`environmentHasLocationRules`/`evaluateLocationAvailability` in `src/systems/gatheringLocation.js`.
Engine listing + start guard via `_locationBlockedReasons`.
Realm-id save-boundary validation in `GatheringEnvironmentStore`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Out-of-Reach (Locked) Environment

It has exactly two engine causes: a **disabled** environment (`ENVIRONMENT_DISABLED`) and a **location-gated** environment the party is not in (out-of-realm or scene-gated: `NO_CURRENT_REALM` / `LOCATION_BLOCKED`); both are `attemptable: false`, identity-only, and task-redacted for all viewers.
This is the internal **"out of reach"** vocabulary (the player-facing toggle is labeled **"Hide unavailable"**), and the set is deliberately **narrower than the everyday sense of "unavailable"**: an in-realm, selectable environment whose individual tasks are merely blocked (stamina, tool, node, weather, time, duplicate-run) is **not** locked (`locked === false`) — it stays visible so the player can open it and read the blocked reasons.
Blind (masked) is orthogonal: a blind-but-reachable environment is `locked === false`; a blind-and-locked one is out of reach.
The player-side, client-persisted "hide unavailable" toggle hides exactly the `locked === true` listings and never the merely task-blocked ones.

Canonical mapping: `locked` on `_playerListingFields`/`_lockedEnvironmentListing` in `src/ui/presenters/GatheringListingBuilder.js`.
`GATHERING_HIDE_UNAVAILABLE` client setting.
`GatheringEnvironmentList.svelte`

Spec reference: openspec/specs/ui-gathering-app/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Realm Disclosure / Travel Guidance

A `GatheringRealmDisclosure` (`{ id, label/labelKey, discovered, secret, placeholder }`) NEVER leaks a secret undiscovered realm's id or name to a non-GM viewer (it returns `id: null` and an undiscovered placeholder key).
Travel guidance for a blocked environment resolves to one of `noCurrentRealm` (ask the GM to set the party's current realm), `excluded`, or `travel`, with known destinations disclosed safely and secret/undiscovered destinations summarized as a count.
The viewer-facing location summary returns raw `realmIds`/`staleRealmIds` only to GMs.

Canonical mapping: `buildRealmDisclosure`/`buildTravelGuidance`/`buildLocationSummaryForViewer` in `src/systems/gatheringLocation.js`; exposed via `game.fabricate.gathering.getLocationForActor`

Spec reference: openspec/specs/gathering-and-harvesting/spec.md, openspec/specs/ui-gathering-app/spec.md

## Discovered Gathering Realms

Logical shape `{ [realmId]: { discoveredAt, source, partyId?, sceneUuid?, sceneRegionUuid? } }` (world-wide), where `source` is one of `manual` | `partyToken` | `import` | `api` (the `sceneUuid`/`sceneRegionUuid` entry members are Foundry-bridge fields and are kept verbatim).
Discovery follows the character across party changes.
**SHIPPED:** the flag helpers and GM reveal/hide mutators (writes validate the realm exists in the world realm library); reads never throw on stale `partyId`, and reads accept the legacy `discoveredGatheringRegions` flag as a fallback while every write force-replaces the whole `discoveredGatheringRealms` map and force-deletes a present legacy key.
Player-facing discovery controls and `partyToken` auto-discovery are later-phase follow-ups.

Canonical mapping: `discoveredGatheringRealms`.
`revealGatheringRealm`/`hideGatheringRealm`/`getDiscoveredRealmIds` in `src/systems/gatheringRealmDiscovery.js`.
`src/config/flags.js`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/gathering-and-harvesting/spec.md

## Full Authoring Import/Export

The **export schema** is a versioned envelope carrying an integer `schemaVersion` (currently `6`, distinct from the provenance-only `fabricateVersion`) plus a `runtimeStateIncluded` marker, and it bundles the `system` object, its recipes, this system's gathering environments, and the per-system `gatheringConfig` slice (rules, conditions, vocabularies, economy, reusable tasks/events, character modifiers).
The **authoring-versus-runtime boundary** exports authoring data (records a GM edits) and strips runtime/world state — per-environment `nodeRuntime`, the current-condition selection (top-level `conditions.{weather,timeOfDay}` and each per-system `conditions.<kind>.current`, resetting only `current` to defaults while preserving `enabled`/`values`), gathering parties, per-character stamina/blind discovery, gathering history, and active runs — keeping `runtimeStateIncluded: false` honest.
Import upcasts older payloads through an idempotent migration, is GM-gated (fail fast before any world-scope write), and classifies every cross-reference as **internal** (rebound within the payload — env→task/event id linkage, drop-row/tool `componentId`, recipe `recipeItemId`, essence `sourceComponentId`; a broken one is reported as a data-integrity warning) or **external** (world documents — component `originItemUuid`, environment `sceneUuid`, realm `sceneMappings[].sceneUuid`/`sceneRegionUuid`, drop-row `itemUuid`, macro UUIDs — preserved verbatim and reported when absent, never nulled).
Each classified cross-reference is an **unresolved-reference** entry (`{ kind, ownerType, ownerId, ownerName, referenceValue, disposition }`) whose **disposition** is `remapped` (external resolved to a new value), `retained` (external resolved unchanged), or `reported` (needs GM attention), surfaced in a post-import GM report grouped by kind.
Recipes carry durable **import provenance** (`Recipe.importSource`, re-stamped on every import with the source pack's identity — the payload's `system.id` in keep-mode, else the created system id — and absent/`null` on hand-authored recipes): under `overwriteExisting` a reinstall auto-prunes ONLY provenance-matched recipes the new payload dropped, and never auto-removes unprovenanced (GM-authored or pre-provenance legacy) or foreign-pack recipes — those are kept and reported.
Every orphan candidate is surfaced in the summary's `orphans[]` with a `disposition` (`pruned` for the auto-removed, `reported` for the kept) plus a `recipes.pruned` count; the prune folds into the single batched `recipes` write (a prune-only reinstall still writes once) followed by ONE bulk actor-flag cleanup pass, and copy-mode never enters the prune path (a fresh system id has no persisted recipes to overwrite).
A GM edit to an imported recipe RETAINS its provenance (an edit is still the pack's recipe), so it IS auto-pruned if the pack later drops it; the escape hatch is to author a fresh (unprovenanced) recipe.
Copy-mode rebinds record-container ids (system and environment; realm ids are NOT rebound, because realms are world scope and a copy that minted fresh ones would duplicate the world's geography rather than recognise it) but PRESERVES task/event/character-modifier ids so environment→library linkages survive.
Since schema `6` the envelope also carries the three **world-scope entity slices** (`componentScope`, `essenceScope`, `toolScope`), FILTERED BY MEMBERSHIP to the exported system, derived by the payload upcast from the bundle's own system through the same `1.30.0` migration the world side applies; the upcast DERIVES and never STRIPS, because the in-system arrays stay authoritative.
Copy mode no longer regenerates every component id: it BINDS an incoming component to the destination world entity its source references name and mints only when nothing matches, which is what stops a re-import creating a second world record for an item the destination already holds.

Canonical mapping: `buildExportPayload`/`assembleGatheringAuthoringBundle`/`assembleScopedEntityBundle` (`CraftingSystemExporter.js`, `authoringExport.js`).
`migrateExportPayload.js`.
`resolveImportReferences`/`rebindCopyComponentIds` (`importReferenceResolver.js`).
`CompendiumImporter.importFromPackData`.
`worldScopeImportMerge.js`.
`buildImportReportContent` (`importReportContent.js`)

Spec reference: openspec/specs/import-export/spec.md, openspec/specs/data-models/spec.md

## Component Bulk Edit

Its **selection set** is the set of selected component ids, scoped to the selected crafting system, cleared by a crafting-system switch, and never holding an id that no longer resolves to a component.
Its **staged draft** is the not-yet-written change the GM is assembling: a single-valued category overwrite, per-tag add/remove/leave, a whole-map essence replacement, and a progressive DC.
A **staged axis** is one the draft will actually write; category and tags carry a natural empty sentinel so their staging is derivable, while essences and difficulty do not (an empty map and a zero are both meaningful values) and therefore carry an explicit staged flag — so "clear this on every selected component" is never mistaken for "leave it alone".
**Apply** writes every staged axis to every selected component through the set-apply write in ONE persist, re-normalizing each written component under the owning system exactly as a single-component write does, then clears the selection and the staged draft.
Salvage is never a bulk axis.
Its selection model, its selection toolbar and its panel chrome are SHARED primitives rather than Component Studio code: **Recipe Bulk Edit** renders the same toolbar, panel shell, section headings, staged single-valued select and Apply action, so the two operations differ only in the axes each stages.
Distinct from a single-component edit, which is authored in the component editor against that component's own draft.
**AND DISTINCT FROM THE WORLD COMPONENT CATALOGUE'S OWN BULK PANEL, which is a DIFFERENT OPERATION OVER DIFFERENT RECORDS and is deliberately not this term**.
This one stages IN-SYSTEM component fields inside ONE selected crafting system; that one stages a MEMBERSHIP DIRECTION (`Add to` / `Remove from`) against a chosen set of systems, a **World Defaults** category, world tags and ESSENCE VALUES written into each selected component's WORLD `essences` section (`updateWorldDefaultSection`, merging per record over its world map), which every crafting system that inherits the section follows at once and an overriding one ignores, over **World Component** records, and offers an armed bulk DELETE of the world records themselves.
Both panels draw their groups on ONE shared staging inset with a row kind (M23–M25), so they share their anatomy as well as their chrome; what they still do not share is the write each row stages.
They share the bulk selection model and the panel chrome and nothing else: neither the axes, nor the records written, nor the scope the selection is cleared by.
The distinction is recorded rather than named, because a second `… Bulk Edit` noun over a different record set is precisely the kind of overload this glossary exists to catch, and the shipped screens supply no authored label for it.

Canonical mapping: `applyBulkEditToComponents` in `CraftingSystemManager`.
`src/ui/model/componentBulkEditModel.js` over the shared `src/utils/bulkSelectionModel.js`.
`bulkSelectedComponentIds` in `createComponentBrowserState()`.
`BulkSelectionToolbar.svelte`/`ComponentBulkEditPanel.svelte` over the shared `BulkEditPanelShell.svelte`/`BulkEditSection.svelte`/`BulkEditSelect.svelte` chrome

Spec reference: openspec/specs/ui-entity-editors/spec.md, openspec/specs/ui-visual-style/spec.md, openspec/specs/data-models/spec.md

## Recipe Bulk Edit

The Recipe Studio sibling of **Component Bulk Edit**: it shares that operation's selection set, selection toolbar and panel chrome, and differs only in the axes it stages.
Its **staged draft** is a single-valued category overwrite, a status intention (leave unchanged / enable / disable), a lock intention (leave unchanged / lock / unlock), a **Recipe Check Tier**, and recipe-book membership.
The book axis is a SEARCH-AND-PICK control, not the tri-state run the Component Studio's tag axis uses: a trigger opens a searchable list of the system's AUTHORED recipe items, each stating its kind and how many of the selected recipes it holds.
Picking one opens a card offering Add and Remove, each labelled with the number of recipes it would actually affect and each unavailable when that number is zero.
And each staged item joins a list stating its operation, its affected count and its own control to leave that item unchanged.
The divergence from the Component Studio is deliberate and confined to this axis — a chip per item stops being readable at the eight-plus recipe items a real system carries — and both panels render the same shared chrome.
Staging accumulates across items rather than being limited to the one on screen.
The check tier is the ONE axis carrying an explicit staged flag.
The other four each own a natural sentinel, while the tier axis's empty value is already spoken for as `Default DC`, so the PRESENCE of the key in the emitted edit is the only thing left that can separate "clear every selected recipe to the default DC" from "leave every selected recipe's tier alone".
**Apply** writes every staged axis to every selected recipe through the set-apply write, in at most ONE `recipes` write and at most ONE `craftingSystems` write.
Those are two different world settings, because recipe-book membership lives on the system while the recipe fields do not, so the pair is not a redundant save to collapse into one.
Every recipe field is written through `updateRecipe`, so normalization, persistence validation and the activation gate stay exactly where a single-recipe write leaves them.
A refused enable is a PARTIAL success: that recipe stays off while its other staged axes still land, and the post-apply report is the authority on how many were refused (see **Recipe Activation Gate**).
Applying then clears the selection and the staged draft.
Distinct from a single-recipe edit, which is authored in the recipe editor against that recipe's own draft, and from the Contents tab, which authors ONE book's membership.

Canonical mapping: `applyBulkEditToRecipes` in `CraftingSystemManager`.
`src/ui/model/recipeBulkEditModel.js` over the shared `src/utils/bulkSelectionModel.js`.
`bulkSelectedRecipeIds` in `createRecipeBrowserState()`.
`adminStore.applyRecipeBulkEdit`.
`BulkSelectionToolbar.svelte`/`RecipeBulkEditPanel.svelte` over the shared `BulkEditPanelShell.svelte`/`BulkEditSection.svelte`/`BulkEditSelect.svelte` chrome, with the book axis on the shared `SearchablePopover.svelte`

Spec reference: openspec/specs/ui-system-studio/spec.md

## Manager Navigation Surface / Provider Seam

On THIS seam a surface is always a Manager route: Core renders one today, `downtime`, and the registry holds at most one provider per surface without enumerating the ids it accepts.
The mount context's `surface` field is a THIRD sense and names the host WINDOW (`'manager'` / `'player'`), never the surface itself, which is `surfaceId`; the overload is kept deliberately, because the context ships at `schemaVersion: 1` and renaming the field would cost a breaking bump for a documentation problem.
A **provider** declares its own tabs — any ids, at least one, in its own order — and Core validates their shape, never their membership.
A tab may carry route chrome (`title`, `subtitle`, `breadcrumb`, `actionsLabel`) and header `actions`; Core falls back to its own string for any field a tab omits.
Core supplies the read-only five-tab **preview** (`tracking`, `activities`, `boards`, `factions`, `settings`) as one implementation of that same interface — its ids are Core CONTENT, not the contract — and neither the preview nor the registry creates, reads, or writes downtime records, settings, flags, actor data, rewards, world-time state, party roles, assignments, mirrors, or references.
A provider mounts into the supplied target with a frozen context (`surface`, `surfaceId`, `route`, `tabId`, `craftingSystemId` or `null`, `isGM`, `revision`, `requestRemount`) and owns its own localization, authorization, domain data, persistence, and resources.
Core retains the Manager shell, GM gate, World rail, route/focus state, target, fallback, and teardown; a mount fault returns the whole surface — panel and rail alike — to the Core preview.
Core publishes observational `fabricate.manager.*` hooks for registration, route mount/unmount, and tab change; a listener changes nothing.
This seam neither extends nor uses the **Gathering Party** aggregate: `GatheringParty`, `fabricate.gatheringParties`, party CRUD/membership/travel-actor validation, and realm resolution remain the separate, sole Fabricate party boundary.
**Provider mode and core-fallback are this seam's two mutually exclusive presentation modes**, the arms of one `{#if}` with no shared path: core-fallback is Core's own read-only preview holding the surface — it keeps Core's `12px 20px 24px` inset, panel scroller, tab strip, and collapsible rail — and provider mode is a registered companion holding it, where Core renders no tab strip (a provider's tabs surface only as rail sub-items) and the panel is a **bare box**, full height with no padding, background, scroller, or containment of its own, the same contract the player seam below carries unconditionally.
In provider mode the Downtime rail group is **locked expanded**: mode-scoped (route AND provider mode together, never the route alone) and **display-only** — it derives what the rail displays and never writes the GM's stored `managerRailCollapsed` client preference, because a collapsed rail hides the submenu outright and with no tab strip that would leave zero reachable tab switchers.
That lock is also the accessible-name seam's own foundation: the panel region's `aria-labelledby` target is a rail sub-item label that exists only while the group is expanded.

Canonical mapping: `game.fabricate.api.managerExtensions.registerWorldNavProvider`.
`src/ui/managerExtensions.js`.
`WorldDowntimeExtensionHost.svelte`.
`WORLD_DOWNTIME_PREVIEW_PROVIDER`.
`CORE_DOWNTIME_PREVIEW_TAB_IDS`.
`MANAGER_HOOKS`

Spec reference: openspec/specs/ui-extension-points/spec.md

## Player Navigation Surface / Provider Seam

It is general and keyed by surface id rather than a downtime feature; Downtime is its first consumer.
A **surface** here is a named group of player navigation tabs, and its id IS the registering provider's own `id` — Core has no player route of its own to name a surface independently, so `surfaceId` and `providerId` are always equal, in the mount context and in every hook payload (both are carried anyway, so the payload shape matches the Manager seam's).
The `surface` / `surfaceId` distinction is the one recorded in the row above.
A **provider** is `{ apiVersion: 1, id, tabs, mount }` and declares its own tabs — any ids, at least one, in its own order; Core validates tab SHAPE only (`id`, `label`, `icon`, optional `accessibleName` and `tooltip`), reads no other field, and recognises NO route chrome and NO header actions, because the player window has no route header, breadcrumb trail or header-action group.
Provider and tab ids match a bounded lowercase alphanumeric-and-hyphen charset, because the composed **route key** `ext:<surfaceId>:<tabId>` is rendered into an HTML `id`, an IDREF token list, a `data-` attribute value and a query parameter — charset validation, never id enumeration, and the key is what makes a collision with a Core tab id structurally impossible.
A provider mounts into the supplied target with a frozen context (`surface`, `surfaceId`, `tabId`, `actorId` or `null`, `isGM`, `revision`, `requestRemount`) carrying no Core store, document or component, and owns its own content, localization, authorization, domain data, persistence and resources.
Core retains the player window shell, nav rail, active-tab state, target and teardown, applies NO visibility or permission gate to a provider tab, and renders NO premium signal in that window in any state.
A mount fault is contained and LEGIBLE: the faulted surface's rail entries stay, the active tab does not move, Core renders its own diagnostic naming the provider, the registration survives, and focus returns to the rail button.
Containment is at the PROVIDER's granularity, keyed on the `(surfaceId, provider)` pair rather than on the tab that threw — so every other tab of that provider renders the diagnostic too.
A record clears on exactly TWO paths: a snapshot carrying a DIFFERENT provider object for the surface (which is why a companion recovering from a fault registers a fresh object rather than the one that threw), or a close-and-reopen of the window, which discards the shell the record lives on — the route the error state itself offers the user.
Re-registering the identical object is neither, and bringing an already-open window to the front is not a reopen.
Core publishes observational `fabricate.player.*` hooks for registration, surface mount/unmount and tab change; a listener changes nothing.
The seam creates, reads and writes no record, setting, flag, actor data or world state of its own.

Canonical mapping: `game.fabricate.api.playerExtensions.registerPlayerNavProvider`.
`src/ui/playerExtensions.js`.
`src/ui/extensionRegistry.js`.
`src/ui/playerNavModel.js`.
`PlayerExtensionHost.svelte`.
`FabricateAppRoot.svelte`.
`PLAYER_HOOKS`

Spec reference: openspec/specs/ui-extension-points/spec.md

## Published UI Component

A presentation primitive, not a record: Fabricate persists nothing for it.
It is unrelated to a **Publication**, the Foundry module that carries crafting systems between worlds.
A companion calls `mount(name, { target, props })` and Fabricate renders the named primitive into **target**, the companion's own element, on Fabricate's own Svelte runtime, returning a frozen `{ update, destroy, slot, value }` handle.
"Seam" names that mount function only; the target is the companion's element, and the component is Fabricate's primitive.
The published set is a frozen data manifest of `{ name, path, version, props, rest, root }` entries, plus `overlays: true` where an entry opens an overlay, plus `restOn` where an entry's rest keys land on a control it draws, which `describe` omits and whose reserved names are fixed for the entry's `version`, plus `standaloneRoot: true` where an entry is drawn under the standalone style root, which is private and which `describe` omits, appended and never interleaved, and a breaking change to one entry bumps that entry's own `version` rather than the seam's `schemaVersion`.
A prop is plain data, a string of text, a content slot, a callback, an ARIA attribute Fabricate writes on a control or a bound value; a snippet that takes arguments is never published.
`describe` returns `{ version, props, rest, root, overlays }`, where `overlays` says whether the entry opens an overlay, and an entry states `overlays: true` in the manifest only where it does.
Only `Select`, `IconPicker`, `ActionMenu`, `Modal`, `Typeahead` and `Popover` state `overlays: true`, and every other entry opens no overlay.
An overlay host and the standalone layer are defined in the glossary, and the host is chosen each time an overlay opens.
A content slot is a place inside a published component where the companion draws its own content, into an element Fabricate owns and returns from `handle.slot`.
An entry's **required ancestor root** says which Fabricate ancestor its target needs.
A **Fabricate root** is a `.fabricate` ancestor of the target that is not a standalone style root.
The **standalone style root** is the private `display: contents` element Fabricate writes in a target that has no Fabricate root, so an entry stating `standaloneRoot: true` is drawn under the module sheet's `.fabricate` rules in a companion's own window or dialog.
It is distinct from the standalone layer, which holds an open overlay's panel, from the manifest's `root` value, and from a component's own root element.
The standalone layer spans its window's viewport and takes no pointer, and the panel it holds takes the pointer.
The panel it holds draws in a Fabricate window's typeface and at Foundry's application size, not in the size Foundry's `<body>` states.
Fabricate removes it with `destroy` and with a fault, and it writes none under a Fabricate root.
The standalone style root paints no ground, so the companion supplies the ground, and an entry drawn under it is refused (M16) where the target has no Fabricate root and its root node is a shadow root.
An entry that states `standaloneRoot: true` states `root: 'any'`, and registration refuses `standaloneRoot` on any other root.
The twenty-two entries drawn this way are `Button`, `IconButton`, `StatusToggle`, `InspectorCard`, `Well`, `Field`, `SearchField`, `Stepper`, `SegmentedControl`, `RadioCardGroup`, `EditorTabs`, `Pagination`, `Select`, `IconPicker`, `ActionMenu`, `Modal`, `ToggleCard`, `SelectionCheckbox`, `Disclosure`, `Typeahead`, `Popover` and `TintSwatches`.
No design-system row scoped `manager-only` is published.
The 31 rows are named in `openspec/specs/ui-extension-points/spec.md`, under Published UI Components.
The published `Rail` is a section primitive, not the Manager rail.
The published `Notice` is the design system's notice, drawn in the companion's element, and is unrelated to a Foundry notification.
The published `Button` is the design system's button; its `role` is a visual role, not an ARIA role.
The published `StatusToggle` is the design system's switch, a button that is on or off; its `on` is the companion's own state, which a press only reports, its `label` is the setting's name, never a reading of the state, and it is unrelated to a Crafting System's feature toggle.
The published `Stepper` is the design system's number field with its two step buttons; the number is the companion's, an edit only reports it, and the input shows what is typed until it loses focus.
The published `ListRow` is the design system's list row, a whole-row button when the companion passes `onOpen`; its `selected` is the companion's own state, which a press only reports.
Its `current` marks the row's place in a sequence and its `busy` the row's work in flight, and without `onOpen` its `selected` draws the face alone.
`load` loads a component's code before it is mounted, and `onFault` tells the companion of a contained fault.
The companion owns the target's placement and box and calls `destroy` on every path that ends the mount; a fault is contained by Fabricate's boundary, reported, and leaves the target empty with an inert handle.

Canonical mapping: `game.fabricate.api.ui`.
`src/ui/publishedComponentSeam.js`.
`src/ui/publishedComponentProps.js`.
`src/ui/publishedComponentCallbacks.js`.
`src/ui/publishedComponentManifest.js`.
`src/ui/publishedComponentOverlays.js`.
`src/ui/publishedComponentStandaloneRoot.js`.
`src/ui/svelte/util/overlayHost.js`.
`src/ui/publishedComponents.svelte.js`.
`PublishedComponentHost.svelte`

Spec reference: openspec/specs/ui-extension-points/spec.md

## Rail Marker Family

Four marks share the family.
`.manager-nav-count` is the RECORD-COUNT vehicle: a bare mono tabular numeral with no fill or border, e.g. "Gathering 69".
`.manager-nav-issue-badge` is the ISSUE-SUMMARY vehicle: a filled warning pill that names its unit in its `aria-label`, e.g. "1 issue", and the one mark of the four that deliberately survives a collapsed rail, because it is a parent group's only remaining signal once its labels and children are hidden.
`.manager-nav-dirty-marker` is a 6px filled dot meaning unsaved changes, distinguished from the issue pill by SHAPE as well as colour.
The `PREMIUM` chip is a distinct gold-keyed identity mark drawn by `.manager-nav-premium`, a VEHICLE OF ITS OWN, not the count vehicle's box (the collapsed-rail hide names each trailing marker itself, so a tier gate is never drawn through the record-count vehicle), prominent while Core's preview holds a surface and MUTED, not removed, while a provider holds it — except while a nonzero Downtime rollup shows, which takes that row's single trailing track for as long as it shows, the one carve-out the chip rule admits.
That vehicle is cited by SELECTOR here and never by a line into the sheet: the chip's own box sits among the rail chrome it neighbours while its tone sits with the other markers, so no single range holds it and any number would go stale the next time either moves.
The comment above `.manager-nav-count` in `styles/fabricate.css`, "A rail count badge is a BARE NUMERAL, not a badge", is a STYLING correction — the record-count vehicle must draw as bare text, never a filled chip — and NOT a vocabulary ban: its own opening clause reads "count badge", using badge as the umbrella the styling note narrows rather than rejects.
A companion's tab badge renders through the ISSUE-SUMMARY vehicle: this family's discriminator between vehicle one and vehicle two is that the second carries a count AND names its unit in its `aria-label`, which a companion's badge does, and the Downtime parent's rollup is the SUM of exactly those badges, so a sum and its addends cannot be different marks.
The `Soon` word on a disabled planned-view row is NOT a member of this family at all and no longer borrows one: it is neither a record count, nor an issue summary, nor an unsaved marker, nor a tier gate, so it draws through `.manager-nav-planned` and claims no membership.
The premium padlock drawn by `.manager-editor-tab-lock` after a label on the shared editor tab strip is NOT a member either: it is a tier gate on a tab, not a rail mark, and it draws through the tab strip's own vehicle.
The Downtime rail parent's rollup renders through that same vehicle, and for the reason every issue-summary mark is amber: **the mark is amber because it asks for attention, not because it reports a fault** — the rollup states how many tabs have something to say, not that anything is wrong.
A tab strip's issue summary follows the same rule: its tone states how much attention the tab asks for, so a PASS mark is neutral.

Canonical mapping: `.manager-nav-count`.
`.manager-nav-issue-badge`.
`.manager-nav-dirty-marker`.
`.manager-nav-premium` (the `PREMIUM` chip, its own vehicle).
NOT a member: `.manager-nav-planned`.
`.manager-editor-tab-lock` (the tab-strip premium padlock).
`src/ui/svelte/apps/manager/checks/checksNav.js`.
`styles/fabricate.css`

Spec reference: openspec/specs/ui-manager-shell/spec.md

## World Component / World Essence / World Tool

Named for what it is, rather than the unsearchable generic "world record".
**PERSISTED, READ AND WRITTEN** from `1.30.0`: each roster is a real world setting — `fabricate.componentScope.entities` and its essence and tool siblings — registered, loaded on every client at boot, one half of a live **Valid Id Basis**, and now populated by the migration.
**COMPONENTS AND TOOLS group by resolved SOURCE ITEM** - one entity per item across every system, taking display identity from the OLDEST contributing system as a UNIT, UNIONING the three source-link fields across the group, and re-keying every other member to the elected id.
**ESSENCES DO NOT**: at `1.30.0` they group by trimmed `id`, that pass re-keys none of them, and its re-key map carries no essence leg.
**`1.34.0` THEN MERGES THEM BY BEHAVIOUR**: world essences whose canonicalised `(name, macro, effectSource)` triples are equal become one, every reference the re-key invalidates in the SETTINGS CORPUS is rewritten, the old-to-new pairs ride in the pass's OWN `fabricate.worldEssenceMergeMap` rather than a leg on the `1.30.0` map, and every retired id is TOMBSTONED there so none is ever reissued.
Not literally EVERY reference: an ambiguous per-item `flags.fabricate.fabricate.essences` override key is deliberately left alone, and a world Item, a compendium Item and an unlinked synthetic token actor are never reached at all — which the tombstone does not repair but makes SAFE, since a key matching no live definition contributes nothing while a reissued id would contribute the WRONG essence.
So a world essence id is OPAQUE and may be RETIRED — never a stable semantic slug, which is the premise `1.30.0` was written on and which was false.
Two unlinked definitions of the same NAME are never merged FOR COMPONENTS AND TOOLS, which have a source item that COULD have proved identity and did not; an essence has no source item at all, so `1.34.0` does merge two same-name essences whose behaviour matches.
**The schema is now stated for anything the migration wrote**: a world component and a world tool carry `name`, `img`, `description` and the source link; a world essence carries `name`, `icon`, `colorToken` and `description` and no source link.
The IDENTITY FLOOR is unchanged and still tolerates a hand-edited roster: a non-object or id-less entry is dropped, ids are trimmed and de-duplicated first-wins, every other authored field is preserved VERBATIM.
A crafting system's own `components` / `essenceDefinitions` / `tools` nevertheless stay LIVE AND AUTHORITATIVE while `## CraftingSystem` requirement 36 holds — see **World Identity Snapshot** — and the roster being READ is not authority over them.
It is the first layer of `## Scoped Entity Definitions`; the second is its **World Defaults** and the third is a **System Membership Record**.
The three shipped world-scope lifts (`CurrencyConfig`, `TravelConfig`, `CharacterLibraries`) moved their SUBSTANCE wholly, because two systems cannot meaningfully disagree about a coin ladder; here they SHOULD disagree, so only identity moves.
**FOUR WRITERS ADD A WORLD COMPONENT, AND THE CATALOGUE'S DROP ZONE IS ONE OF THEM**: the `1.30.0` migration, the world catalogue's create, a crafting-system import merging into a scope that is already seeded, and every component import.
**AN ESSENCE OR TOOL ROW IS REGISTERED AT THE SAVE CHOKEPOINT, NOT BY A WRITER OF ITS OWN**: `CraftingSystemManager.save` plans every system it serialises, so every path that writes a system obeys one rule.
Each distinct id a system holds has exactly one world entity and one `(entity, system)` membership, and the world entity owns identity while the membership owns enablement and overrides.
The planner decides per row: REGISTERED, CREATE (a new entity under the row's own id), ADOPT (a membership joining the same-id entity), or CONFLICTING, which stays unregistered and is reported once per session.
A Tool adopts the same-id entity when the two share a source or are both source-less, and an essence adopts the same-id entity and never matches by name.
CONFLICTING covers an id or source another entity owns, a retired essence id, and a Tool leaving unauthored a section the world default authors, which no membership can express.
The `1.36.0` migration runs the same planner over stored systems, reports a Tool matching two or more entities as AMBIGUOUS, and deletes and re-keys nothing.
Components created directly rather than imported are not held to this rule.

**THE VOCABULARY THAT CHANGE SETTLES.**
A component import REGISTERS the component it brings into a system as a World Component that system HOLDS, where the pair it writes is a world entity under the in-system record's own id, built as that record's lifted identity, and a `(component, system)` membership record.
A system ADOPTS a World Component that already exists: the import matches the Item to it by a shared source reference before the new record's id is minted, the new record takes the entity's id, and no second entity is created, which is the verb the catalogue's `Add to this system` already carried.
A component whose system holds no such pair is A COMPONENT WITH NO WORLD COMPONENT and never "record-less", because it has an in-system record and `data-models` already calls the opposite pair, a membership record with no in-system record, "recordless".
It is the state of a component created in the system rather than imported, of one imported from an Item embedded in an actor, and of one imported by a Fabricate that wrote no World Component or through a world write that failed, and importing the Item again registers only the last of those.
Importing again also leaves unregistered a component whose source a World Component under a DIFFERENT id already shares, because binding it would re-key a component that recipes, salvage results, gathering drop rows, tool links and owned-item identity flags may name; its recovery is to delete that other World Component where no system holds it and import again.
**THREE RULES NOW ANSWER "IS THIS THE SAME WORLD COMPONENT", AND THEY ARE NOT ONE RULE.**
The migration groups by the six-spelling source-reference set, the crafting-system import BINDS through the **World Entity Index** to the largest intersection and keeps that binding injective, and a component import takes the FIRST entity in roster order sharing any of `registeredItemUuid`, `originItemUuid` and `aliasItemUuids`, comparing a pack Item's uuid without its document-type segment.
The imported Item's compendium source that does not resolve is not one of the references that match compares.
An import does not leave a new record unregistered through such a source when the World Component claiming it is already flushed, because it withholds that alias there.
The component import's match reads the World Component's STORED source link, which nothing refreshes when a system re-points its own record.

Canonical mapping: `src/systems/scopedDefinitions.js`.
`componentScope.js` / `essenceScope.js` / `toolScope.js`.
`normalizeWorldEntities` / `createScopedDefinitionStore` (`src/systems/scopedDefinitionStore.js`).
`src/systems/worldScopeStores.js`.
`SETTING_KEYS.COMPONENT_SCOPE` / `ESSENCE_SCOPE` / `TOOL_SCOPE`.
`planWorldComponentRegistration` / `adoptedWorldComponentId` / `flushWorldComponentRegistrations` (`src/systems/manager/worldComponentRegistration.js`).
`sourceReferenceKey` (`src/utils/sourceReferenceUnion.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/overview/spec.md

## World Defaults

The migration ELECTS each default from the OLDEST contributing system — the same donor that wins identity — across SEVEN sections: component `category` and `essences` (the latter from `1.32.0`, and the one section whose membership switches are decided by EQUALITY with the elected map rather than written off, so a system already carrying the donor's values is created inheriting them), essence `effectSource` and `macro`, and tool `breakage`, `onBreak` and the seeded `repairRequirements`.
TWO are excluded for two DIFFERENT reasons: component `tags` because the merge is ADDITIVE with no inherit switch, so a world list is granted to every member system at once whoever the donor is; and the tool-breakage authority because its problem is unknowable PROVENANCE rather than an ambiguous donor.
FIVE constraints can decline an individual SECTION, and a declined section simply gets none and is reported.
FOUR are addressability rules — a `general` category, a non-world-addressable `effectSource` or `onBreak` target, and a `repairRequirements` recipe naming a component some group system is not a member of.
The FIRST, which the migration applies before all of them, is that EVERY LIVE MEMBER of the group must have AUTHORED the section, and it binds the THREE sections a membership record cannot express an EMPTY override for: component `category`, tool `breakage` and tool `onBreak`.
Without it a member that authored nothing carries an ABSENT section, which under an `inherit: false` switch resolves to the WORLD value — so the donor's category, breakage mode or on-break action would silently become that member's behaviour, and the "no resolved value moves at migration time" claim below would be false.
`effectSource` and `macro` need no such precondition because they are NEW section names colliding with nothing on the in-system record, so `{}` and `null` are storable overrides and the membership builder writes both UNCONDITIONALLY; `breakage` and `onBreak` are spelled IDENTICALLY to the in-system `Tool` keys and the **Read Union** spreads resolved sections LAST, so an override of `{}` would erase a live in-system block instead.
No resolved value moves at migration time, because the migration writes every switch OVERRIDING except the component `essences` one, which it decides by equality with the elected map; a world default changes what a system resolves only through a record written inheriting afterwards, by add-from-catalogue or by a component import, or through an override a GM clears later.
Editing one world value changes behaviour in every inheriting system at once, so a world-defaults editor states the **inherit count** before the change lands.
**A WORLD COMPONENT A COMPONENT IMPORT CREATES CARRIES NO WORLD DEFAULT**: the import registers identity alone and elects nothing, so the system's category and essence values stay on its in-system record, and its membership record, inheriting every section, goes on resolving them until a GM authors a world default.
From then on that system is one of the inheriting systems the count states, where a component with no World Component has nothing for a world default to reach.
Every field is ABSENCE-PRESERVING — an unauthored component category in particular must never normalize to the reserved `general` bucket, because that would reset every inheriting system on the first resolve.
A world default carries NO `enabled` flag; disabling world-wide is N membership edits, never a fourth layer.

Canonical mapping: `normalizeWorldDefaults` / `countInheritingSystems` (`src/systems/scopedDefinitions.js`)

Spec reference: openspec/specs/data-models/spec.md

## World Vocabulary

**NOT a fourth layer of `## Scoped Entity Definitions`**: it holds VALUES the scoped entities and the in-system vocabularies draw FROM, never entities, sections or membership, which is why it is modelled here.
An entry is `{id, name}`; `id` is the TRIMMED, LOWERCASED name, derived rather than a `randomID()`, because there is no rename affordance at world scope and an entry's identity IS its name.
De-duplication is on `id`, FIRST-WINS — this DIVERGES from the system-scope rule, where `normalizeCustomComponentCategories` de-duplicates on the case-PRESERVING value so `Reagent` and `reagent` stay two distinct system categories; the world rule is the one the shared icon maps and the reference counter already assume.
Case variants are merged at the DISPLAY layer: the three system row builders de-duplicate on that same normalized key, first spelling wins in stored order, the one row carries a pointer-only `title` naming every spelling, and deleting it removes them all and reassigns their records by one cascade; storage stays case-preserving, component tags never diverged because `normalizeTag` already lower-cases.
Each category vocabulary's reserved `general` bucket is implicit per system, never persisted and refused on add through the two shipped guards; component tags have no reserved bucket.
**KEY ABSENCE IS PRESERVED PER KIND**, which departs from both `CharacterLibrariesStore` and `ScopedDefinitionStore` (both mark every sub-key seeded on any write): `isSeeded(kind)` answers from raw key presence on the persisted payload, `false` and never a throw for an unrecognised kind, so "never authored" and "authored and then emptied" stay distinguishable across a reload.
**Each entry's reference count is COUNTED, never derived from a name** — `buildVocabularyUsage`, the same counter the system-scope Tags & Categories screen uses, run over every crafting system's recipes and components world-wide.
The count is ASYMMETRIC per kind, deliberately: a world component default's `category` is EXCLUDED (a migrated world elects it from a system that already carries it, so counting both would double-count every migrated component), while a world default's `tags` are INCLUDED (the migration deliberately left them unauthored, so an authored world tag is a world-scope grant no membership record mirrors).
The COUNT and the one-click delete GATE are different numbers: an entry deletes in one click only when its reference count is 0 **and** its deletion rewrites nothing anywhere in the world — a conjunction strictly narrower than either alone, computed once by the projection as `silentlyDeletable` and read by every rendering of the affordance (the row's usage chip, the delete control's tone, the gate itself) so none can disagree.
**Deleting an entry CASCADES, gated and ordered**: it clears itself from every world component DEFAULT that carries it (a category is CLEARED, never reassigned to `general`; a tag is dropped from the default's `tags`), that defaults write is issued FIRST and AWAITED, and the vocabulary write itself is issued ONLY once the first succeeds — an abandoned first leg changes nothing, and a `mutedTags` entry naming the deleted tag is left in place, inert.
Nothing else cascades: a crafting system's own `componentCategories`, `categories` and `itemTags` arrays, and its own components and recipes, are untouched.
**AUTHORABLE BUT NOT YET CONSUMED**: until the consumer sweep repoints `componentCategoryOptions` and its siblings to read it, a world vocabulary entry is authored and offered by nothing — the screen states no icon control and no rename affordance for the same reason, because no consumer decides where either would live yet.

Canonical mapping: `src/systems/worldVocabulary.js` (`normalizeWorldVocabularyEntries`, `worldVocabularyEntryId`, `planWorldCategoryClear`, `planWorldTagStrip`).
`src/systems/WorldVocabularyStore.js` (`createWorldVocabularyStore`).
`createWorldVocabularyActions` (`src/ui/svelte/stores/worldScopeActions.js`).
`projectWorldVocabulary` / `WORLD_VOCABULARY_KINDS` (`src/ui/svelte/stores/worldScopeProjection.js`).
`SETTING_KEYS.WORLD_VOCABULARY`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/ui-world-scope/spec.md

## System Membership Record

Its ABSENCE means the entity does not exist in that system — a REFUSAL at use, never a prune.
**That rule is LIVE, and it is what forces TWO unions rather than one.**
A **Read Union** is MEMBERSHIP-FILTERED, so an entity with no record here is absent from that system's list; a **Valid Id Basis** is deliberately NOT, so a reference to that same entity survives normalization and is refused at use.
One function serving both would convert the refusal into a silent, persisted deletion on the first normalize.
The relation is **membership**, deliberately not "rules" (`gatheringConfig.systems[<id>].rules` is already **System Gathering Rules**, and the shipped `Rules & Resources` route owns "Rules" at world scope) and deliberately not "catalogue" (not a domain noun).
`Component Rules` / `Essence Rules` / `Tool Rules` / `Component catalogue` are SCREEN TITLES from the prototype and are not domain nouns.
`enabled` is opt-in per entity and STRUCTURALLY absent on a component.
**ADDING AND REMOVING ONE ARE COMPOSED VERBS, and each is TWO writes** — this record plus the crafting system's own in-system record — because the **Read Union**'s row set is the in-system array's, so a membership record written alone names an entity no reader can see and a membership record deleted alone leaves an in-system record the union pushes through unchanged.
Both are published UNDER the family's existing `addToSystem` / `removeFromSystem` keys rather than beside them, because every membership control in the product reaches the family through those two; a THIRD composed verb, `bulkEditRules(systemId, componentIds, edit)`, sits beside them so the world catalogue's bulk panel can write essence values into a system's in-system records through the same published path.
The ADD path rolls back the record IT wrote when the in-system seed is refused for a duplicate source reference, and leaves a record the GM authored earlier alone.
The REMOVE path's in-system half is the SANCTIONED DELETE CASCADE for components — every recipe in that system naming the id is rewritten, the ones left without a usable ingredient set or result are disabled, and its essence, salvage and alchemy references are reconciled — so `Remove from this system` and `Delete this system's component` leave the same system behind and the world entity is the whole of the difference; a system manager that cannot run the cascade REFUSES the whole removal rather than writing half of it.
**THE REMOVE PATH'S COMPENSATION IS ITS ORDER, NOT A ROLLBACK** (revision 11): the in-system delete runs first and the membership record second, because a row gone with the record left is an INERT membership (the union draws nothing, and an add over it reuses the record) while a record gone with the row left is the ghost — and no rollback could be written, since the family publishes no verb that restores a membership record with its overrides intact and the two failure windows are indistinguishable from the store.
The verb answers whether anything CHANGED rather than whether it succeeded, so a failure that removed the row still republishes, and it reports rather than throws so a bulk run continues.
**That is not the same PRUNE this row refuses above**: absence-is-a-refusal governs NORMALIZATION, where a surviving reference must never be silently deleted, while the cascade is a GM's own armed write, where the rewrite is the point.
**WHAT A RECORD INHERITS FOLLOWS FROM WHICH WRITER MADE IT, SO "EVERY RECORD OVERRIDES" DESCRIBES THE MIGRATION AND NOTHING ELSE.**
The migration writes one record per ORIGINAL definition, each value copied verbatim and each switch written so that no resolved value moves: overriding, except the component `essences` switch, which it decides by equality with the elected map.
Add-from-catalogue writes `{ entityId, systemId, inherit: {} }`, which inherits every section.
A component import writes that same inherit-everything record, with TWO exceptions decided when the write is issued, from the in-system record as the run left it, and only against a world default the World Component already carries.
For a component the system ALREADY HELD, each section the world default authors with a different value is written `inherit: false` carrying the record's own value — its `category`, and its `essences` wherever the two normalized maps differ — so importing again never changes what an existing component resolves.
For a record the run ADDED, a category other than the reserved `general` that differs from an authored world category is written as an override, so the category a folder mapping staged is the one the system resolves, and every other section inherits as it does for a component added from the catalogue.
Neither exception can fire for a World Component the import itself creates, since that entity has no world default; its record inherits every section and resolves the in-system record's own values until one is authored.
**THE IMPORT WRITES THE IN-SYSTEM RECORD FIRST AND THIS RECORD SECOND**, and only for a record the persisted `craftingSystems` setting holds: an in-system record with no membership record is a state the next import repairs, where a membership record naming no in-system record would count the system as a member in the catalogue while its own list could not show the component.
One residual is accepted: when two runs overlap over one system and one saves before the other flushes, the second registers the first's freshly adopted record as one the system already held, so its record keeps the in-system values instead of inheriting the world's.

A registration that CREATES the entity writes a record that inherits every section and carries the row's `enabled`, plus a Tool's `repairRequirements`.
A registration that ADOPTS an existing entity writes a record that overrides only the sections whose world default would change the row, which departs from the fully overriding `1.30.0` shape on purpose.
A record whose `systemId` names no current system is a membership of a deleted system, reported by the `1.36.0` pass and never deleted by it.
`deleteSystem` removes the records naming the system it deletes, so only records that predate it remain.
The sanctioned component delete removes the system's record for each removed id once the persisted `craftingSystems` setting no longer holds the row, and a failed write is logged rather than thrown, leaving only an inert membership.
An inert membership, a record whose system holds no row, draws nothing from the read union, is no membership to the world catalogue (`ui-world-scope/spec.md` `## GM World Component Screens` requirement 12) and never refuses a world component delete.
The `1.36.0` report names such a record (`unresolvedMemberships`) for an Essence or a Tool only; a component's is not reported.
The `1.37.0` pass seeded the row of every component record a world held at upgrade, a torn removal's included, and a record that appears afterwards stays inert until the component is added again, which seeds the row over the existing record.

Canonical mapping: `normalizeMemberships` / `resolveScopedDefinition` (`src/systems/scopedDefinitions.js`).
`unionScopedDefinitions` (`src/systems/scopedDefinitionStore.js`) versus `CraftingSystemManager._scopeEntityBasis`.
`planWorldComponentRegistration` (`src/systems/manager/worldComponentRegistration.js`)

Spec reference: openspec/specs/data-models/spec.md

## World Entity Index

It is the collaborator that makes **match-or-mint** possible: an incoming entity whose SOURCE-REFERENCE SET intersects an index entry's BINDS to that entry's id, and only an unmatched or UNLINKED one mints.
Named for what it is — an index of **World Component** / **World Essence** / **World Tool** records keyed for lookup — rather than "destination corpus", which would suggest a second corpus rather than a read of the shipped one.
It is INJECTED AND REQUIRED, never defaulted: a copy-mode call without one THROWS, because falling back to minting a fresh id for every entity is exactly the duplication world scope exists to prevent and a silent default would reintroduce it at the one call site nobody re-reads.
The set it matches on is the MIGRATION's six-spelling one — `originItemUuid`, `registeredItemUuid`, `sourceUuid`, `sourceItemUuid`, and `aliasItemUuids` OR, only in its absence, `fallbackItemIds` — computed over the IN-SYSTEM record and never over the derived world-entity slice, because the slice has already canonicalised the legacy spellings and matching there would silently narrow the rule.
An incoming set intersecting MORE THAN ONE index entry binds to the LARGEST intersection with a first-wins tie-break and REPORTS the ambiguity; it never merges the destination's entities and never mints.
The converse — TWO incoming records intersecting ONE index entry — is resolved by the **ID-claim ladder**, which makes the binding INJECTIVE: an index entry is claimed by at most one record per import, a record whose best candidate is taken falls to the next unclaimed one and mints only when none remains, and the contested id is reported against both owners.
Both routes into it are ordinary — two records sharing a `registeredItemUuid`, or two records sharing nothing with each other that both intersect an index entry the `1.30.0` union WIDENED — and without the ladder the second record silently disappears from the system, because a duplicate definition id is last-wins in every index builder.
It changes ONE id class: tools and essences keep their ids verbatim under copy mode and their collisions are reported rather than repaired.

Canonical mapping: `prepareForImport` (`src/systems/CraftingSystemExporter.js`).
`rebindCopyComponentIds` (`src/systems/importReferenceResolver.js`).
`sourceReferencesOf` / `toolSourceReferences` (`src/systems/worldScopeEntityGrouping.js`)

Spec reference: openspec/specs/import-export/spec.md, openspec/specs/data-models/spec.md

## Read Union

Replacing the record instead would drop `essences`, `salvage`, `difficulty` and `complications` from every component the union returns, because after `1.30.0` the two share an id by construction.
It exists because a migration runs on the ACTIVE GM alone, so every player and assistant GM spends at least one session reading a setting that has not been written, and before the migration the in-system array IS the corpus.
**It is BOUNDED by `## CraftingSystem` requirement 36 and is never a permanent read-alias** — the `1.22.0` and `1.23.0` relocations refused one, and the name says "union" rather than "fallback" because both halves contribute rather than one standing in for the other.
**Where the world half carries a membership model, the union is MEMBERSHIP-FILTERED and returns RESOLVED values** — which the three entity unions do and the character-library union, having no membership model, does not.
Unfiltered, an entity union would give every system every world entity and delete the **System Membership Record**; over raw world entities, it would hand back **World Defaults** in place of a system's own overrides and bypass **Section Inheritance**.
**It is the exact counterpart of a Valid Id Basis and must never be the same function** — that basis is deliberately NOT membership-filtered, because an absent membership record is a refusal and never a prune, so a world entity a system is not a member of is ABSENT from its read union and PRESENT in its basis.
Memoization keys on the two OBJECTS a union is derived from — the world corpus and the system's live array — and never on a system id, which would alias a deleted-and-recreated system, alias across manager instances, and alias two copy-imported systems that deliberately share ids; the world half needs no revision counter because the corpus is replaced wholesale, so a replicated write invalidates by identity.
The three entity unions have PRODUCTION CONSUMERS: every non-UI reader enters through the **Scoped Entity Read Seam**, and the character-library union is the other shipped instance.
**WHILE `## CraftingSystem` REQUIREMENT 36 HOLDS, WORLD-WINS IS INVERTED FOR THE THREE ENTITY UNIONS** - the union answers every KEY the in-system record carries, the in-system ROW ORDER, and the in-system ROW SET, and the world layer supplies only the keys that record does not carry; a lifted identity field the record does not carry is DELETED from the merged row, because absence is a value.
That inversion is BOUNDED and retires with requirement 36, not with the read repointing.

Canonical mapping: `unionScopedDefinitions` (`src/systems/scopedDefinitionStore.js`).
`CraftingSystemManager.resolveScopedComponents` / `resolveScopedEssences` / `resolveScopedTools`.
`getScopedDefinitionUnion` (`src/utils/definitionIndex.js`).
`resolveModifierLibrary` / `resolveCharacterPrerequisiteLibrary` (`src/systems/characterLibraries.js`)

Spec reference: openspec/specs/data-models/spec.md

## Scoped Entity Read Seam

Three functions over the three corpora, plus the crafting-system manager's four read accessors for the readers that hold a manager rather than a system record; both spellings share ONE body, because several repointed readers are pure leaves that cannot take a manager without the import cycle `matchTypes.js` forbids.
It is **FOUNDRY-FREE**, reading the world corpus through a lazy, fully optional-chained global probe wrapped in `try`/`catch` - the same shape `effectiveToolBreakageAuthority` uses, and for the same reason: importing the settings module into a domain leaf drags the UI theme into its closure.
A store that throws degrades to "no world half" and never takes a craft down.
**AN UNKNOWN WORLD HALF ANSWERS THE IN-SYSTEM ARRAY ITSELF** - the same object, not a copy and not a rebuild - when the store is absent, unloaded, throwing, empty, or the record carries no id: `null` means UNKNOWN and UNKNOWN prunes nothing, a rebuild against a null corpus drops id-less rows and de-duplicates, and object identity is what keeps the definition index and the recipe manager's signature guard warm.
**READING IS NOT AUTHORITY AND IS NOT A SHED**: the arrays are unchanged, and `## CraftingSystem` requirement 36 still decides.
**THE GM MANAGER READS THROUGH A SECOND, NAMED DOOR RATHER THAN THROUGH THIS ONE**: its surfaces are not repointed at the seam, because the authoring accessor must go on answering the persisted record — a merged row offered for editing is a row no writer can save back — so every GM read of a component's ESSENCES overlays this seam's answer onto that one field through ONE shared accessor, and the row projection, the essence library's usage count and roster, the world catalogue's reference figure, the essence delete confirmation's impact and the override rule all consume it.
Two surfaces over one conceptual value reading different fields is the defect that states away, and it was found twice before it was.
Deliberately NOT repointed: `src/ui/**` outside `src/ui/presenters/`, every migration reader, the import and export paths, the manager's authoring surface and `getItems`, the pre-persist alchemy validator, the durable-identity restamp, and every destructive prune basis.

Canonical mapping: `resolvedComponentsFor` / `resolvedEssencesFor` / `resolvedToolsFor` (`src/systems/scopedEntityReads.js`); `CraftingSystemManager.getComponentsForSystem` / `getEssenceDefinitions` / `getEssenceDefinition` / `getToolsForSystem`

Spec reference: openspec/specs/data-models/spec.md

## World Identity Snapshot

**EACH EDITOR'S WRITTEN SET IS ITS OWN AND IS NARROWER THAN THE LIFTED SET**, so "has a writer" is never read as "every field is written": the ESSENCE entry authors `name`, `icon`, `colorToken` and `description`.
The TOOL entry authors the display `name` alone, because the description a Tool has is its linked Item's.
And the COMPONENT entry authors `name`, `img` and `description` for a record with NO source item ONLY — for a LINKED record those three are drawn READ-ONLY from the linked Item, so the field is buffered and no control on the screen can move it.
It is equal to the in-system copy at migration time BY CONSTRUCTION — the migration writes the merged identity back onto every in-system record — and it goes stale on the first identity edit on either side.
A World Component a component import CREATES starts equal for the same reason, being built from the in-system record; one a system ADOPTS is not made equal, because the adopting record keeps the identity the import read from its Item and the entity keeps its stored one, so the detector may name that pair from the next session, and no later import refreshes the entity.
Dual-write is not available: the identity-writer set cannot be enumerated, since `save()` flushes every in-memory mutation including ones made in place by code paths that never called it.
So the mechanism is RE-DERIVATION AT READ TIME, inside the **Read Union**, on every read - never a one-shot boot pass, which cannot hold because the component metadata refresh bound to the item-update hook rewrites `name`, `img` and `description` in place at any point in a session.
A pure detector, EMPTY on the migration's own output, reports the divergence once per session to the ACTIVE GM as a DISCLOSURE; it repairs nothing, and it is blind to BEHAVIOUR drift by design.
**It is NOT the per-tool DISPLAY snapshot the Tool row describes** — that one is PER-SYSTEM, is copied from the tool's own source Item, and feeds a display precedence; this one is WORLD-SCOPE, is copied from the IN-SYSTEM RECORD, feeds no precedence, and is refreshed by nothing.
It is also not **dormant**, which names the retained local override of **Section Inheritance**.

Canonical mapping: `reportWorldIdentityDrift` (`src/systems/worldIdentityDrift.js`); `migrateWorldScopeEntities` (`src/migration/migrateWorldScopeEntities.js`)

Spec reference: openspec/specs/data-models/spec.md

## Equivalent World Essence Merge / Survivor / Retired Id / Tombstone / Merge Refusal / Declined / Orphaned / Merge Map

Two world essences are EQUIVALENT when their canonicalised `(name, macro, effectSource)` triples are equal — `name` trimmed and case-folded, `macro` trimmed with `''` reading as `null`, `effectSource` the three-field block in fixed key order with each value trimmed-or-`null` so `{}`, an absent block and an all-`null` block compare EQUAL.
The key compares the effect-source REFERENCE and never the resolved Item's Active Effects, which live on a document a startup migration cannot read; `enabled` is DELIBERATELY NOT in the key, because no world default carries it and every member keeps its own, so per-system resolved behaviour is unchanged BY CONSTRUCTION.
For the modal essence — no macro, no effect source — the key is therefore THE NAME AND NOTHING ELSE, which is the designed outcome and not a degenerate one.
The **SURVIVOR** is the one world essence a group keeps, ELECTED and RE-DERIVED rather than read off array order: the name-slug the catalogue would mint for the group's case-folded name ranks FIRST, then oldest stored corpus position, and `essenceScope.entities` array position is the FINAL tie-break only, for an essence with no surviving in-system member.
A **RETIRED** id is a loser's; its world entity row is DELETED with its `name`, `icon`, `colorToken` and `description`, while every in-system `essenceDefinitions` row KEEPS its own — so `reportWorldIdentityDrift` will newly report a presentation divergence, and that report is ACCURATE rather than an error.
A **TOMBSTONE** is the `retired` leg recording what each retired id carried; it is NEVER cleared, is published to the shell as the key set `worldScope.essence.retiredIds`, and is what `mintEssenceId` consults as its third argument — it is the reason a reference this pass knowingly left on a retired key can only ever contribute NOTHING and never the WRONG essence.
A **MERGE REFUSAL** drops a WHOLE equivalence group — no merge, no retirement, no map entry — on one of four named reasons (`unresolvedEffectSourceComponent`, `nonDisjointMap`, `outputIdCollision`, `membershipKeyCollision`), and IT IS A THIRD SENSE OF A BADLY OVERLOADED WORD: it is not the normalization rule that absence-is-a-refusal, and not `1.30.0`'s refusal of a `(system, entityType)` PAIR.
**DECLINED** is not refusal: it is a candidate whose live membership records do not all RESOLVE the same `(macro, effectSource)`, reported with the `sections` they disagreed on, and it is a disagreement only the GM can settle.
**ORPHANED** is a world essence with ZERO live membership records — tested explicitly, because unanimity over an empty member list is VACUOUSLY TRUE and would otherwise make it match every same-name essence in the world; it is never a candidate, is left exactly as it is, and reaches the console enumeration alone and no toast.
The **MERGE MAP** is `fabricate.worldEssenceMergeMap`, a setting OF ITS OWN rather than a leg on the `1.30.0` re-key map, with two NESTED and therefore namespace-disjoint legs — `systems` (the per-system old-to-new pairs, TRANSIENT, cleared once the migration has completed) and `retired` (the tombstone, PERMANENT).
A world essence id is consequently OPAQUE AND MAY BE RETIRED: no reader may treat it as a stable slug or derive anything from its spelling, which is the premise `1.30.0` was written on and which was false.

Canonical mapping: `buildWorldEssenceEquivalence` / `ESSENCE_MERGE_REFUSAL_REASONS` (`src/migration/worldEssenceEquivalence.js`).
`mergeEquivalentWorldEssences` (`src/migration/mergeEquivalentWorldEssences.js`).
`worldEssenceMergeLegs` / `mayClearWorldEssenceMergeMap` / `buildWorldEssenceMergeRemapNotice` (`src/systems/remapWorldScopeIdentityFlags.js`).
`buildWorldEssenceMergeNotice` / `describeWorldEssenceMerge` (`src/systems/worldScopeEntityNotice.js`).
`mintEssenceId` / `retiredEssenceIds` (`essenceScoped.js`, `worldScopeProjection.js`).
`SETTING_KEYS.WORLD_ESSENCE_MERGE_MAP`

Spec reference: openspec/specs/destructive-changes-and-migrations/spec.md, openspec/specs/overview/spec.md, openspec/specs/data-models/spec.md

## Publication

A publication carries crafting systems between worlds, where a **Published UI Component** is a Fabricate primitive a companion mounts into its own element, and the two share only the word.
A publication is bound to the source world's game system, because its Item packs load only in worlds of that system.
The module id names it, and the same id with the same systems gives every packaged document the same `_id` on every build, even after a component's backing Item is replaced.
A world installs a publication by enabling the module, and the **Installation Record** gates what is imported.
A world whose **Publication Record** holds the module id is its authoring world, and Fabricate never installs, reconciles or repairs a publication there.
Only Item documents are packaged, so a reference to any other document type is kept and reported, never shipped.
Disabling or uninstalling a publication is out of scope, so an installed system keeps compendium UUIDs that stop resolving while the module is disabled.

Canonical mapping: `buildPublication` / `planPublication` (`src/publishing/publicationBuilder.js`).
`createPublishController` (`src/publishing/publishController.js`).
`PublicationInstaller` (`src/publishing/PublicationInstaller.js`).
`publicationsApi` (`src/bootstrap/publications.js`), exposed as `game.fabricate.api.publications`

Spec reference: openspec/specs/system-publication/spec.md, openspec/specs/ui-manager-shell/spec.md, openspec/specs/companion-api/spec.md

## Publication Manifest

Its shape is `{ formatVersion: 1, moduleId, systems: [{ systemId, exportVersion, payload }], items: { [pack]: Document[] } }`, where `payload` is the system's export envelope and each `items[pack]` deep-equals the parsed `.db` lines of that pack.
The installer fetches it with `cache: 'no-cache'` and aborts a read still pending after a fixed timeout, so a hung request never pins a run.
It reports and skips, and never imports or prompts for, a file that is unreadable (`unreadable`), has a `formatVersion` other than `1` (`unsupportedFormat`), names another module or holds a malformed entry (`invalidManifest`), declares a pack absent from `game.packs` (`wrongGameSystem`), or comes from a module whose version is not MAJOR.MINOR.PATCH (`invalidModuleVersion`).
A refused module is never reconciled.

Canonical mapping: `buildPublication` (`src/publishing/publicationBuilder.js`).
`fetchPublicationManifest` / `validatePublicationManifest` / `manifestPackCollections` (`src/publishing/publicationManifestReader.js`).
`PUBLICATION_FORMAT_VERSION`

Spec reference: openspec/specs/system-publication/spec.md

## Export Version

It is `CraftingSystem.exportVersion`, optional with no default, matching `^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$`, and an absent or invalid value persists no key.
`schemaVersion` and `fabricateVersion` belong to the export envelope and `formatVersion` to the **Publication Manifest**, and the module's `version` is Foundry's own and is what suppresses a declined prompt.
"Greater" compares MAJOR, then MINOR, then PATCH, numerically.
Each selected system needs a valid value or the build is blocked.
The suggestion is the system's current valid value (else `1.0.0`) for a system absent from the **Publication Record**, a patch bump of the greater of the current and recorded values when the content hash changed, and the current value otherwise.
A non-blocking warning fires when the content hash changed and the version is not greater than the recorded one.
On an installed system the value is informational, because the **Installation Record** gates updates.
It round-trips through keep-mode export and import, and copy-mode import keeps it.

Canonical mapping: `CraftingSystem.exportVersion`.
`isExportVersion` / `compareExportVersions` / `bumpExportVersionPatch` (`src/utils/exportVersion.js`).
`suggestExportVersion` (`src/publishing/publicationBuilder.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/import-export/spec.md, openspec/specs/system-publication/spec.md

## Publication Record

The setting is `fabricate.publications`, keyed by module id as `{ module: { id, title, description, authors, version, url }, systemIds, packs: { [pack]: { label, systemIds } }, emittedItemUuids: { [kind:id]: string[] }, systems: { [systemId]: { exportVersion, contentHash } }, publishedAt }`.
An entry is written only after the ZIP bytes are handed to the download seam, then each changed **Export Version** is written, and every write is attempted even when an earlier one fails.
`emittedItemUuids` keeps every compendium UUID a typed key was emitted under, so when a document moves pack its earlier UUIDs ship in the `aliasItemUuids` of the record that links it and its current UUID never does.
The Publish modal prefills the module fields from the entry with the greatest `publishedAt`.
Both publication settings normalize totally, never throw, and drop prototype keys and malformed entries.

Canonical mapping: Registered world setting `fabricate.publications` (`PUBLICATIONS_SETTING_KEY`, `config: false`).
`readPublicationRecords` / `writePublicationRecords` / `normalizePublicationRecords` (`src/publishing/publicationRecords.js`)

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/system-publication/spec.md

## Installation Record

The setting is `fabricate.installedPublications`, keyed by module id as `{ moduleVersion, declined?, entities: { components, essences, tools }, systems: { [systemId]: { status, exportVersion, installedAt } } }`.
`entities` lists the world-entity ids the module inserted, and a publication-scoped import replaces exactly those ids on an update, so an entity the module did not install keeps the destination's values.
`declined` holds the module version a GM declined, and is distinct from the run outcome `declined`.
`moduleVersion` is the version of the last completed run and is informational.
A system is written `pending` before its import and `installed` only when the import does not throw, is not skipped, reports no recipe error and leaves no component or reported reference unresolved under `Compendium.<moduleId>.`, and anything else is `failed`.

Canonical mapping: Registered world setting `fabricate.installedPublications` (`INSTALLED_PUBLICATIONS_SETTING_KEY`, `config: false`).
`readInstallationRecords` / `writeInstallationRecords` / `normalizeInstallationRecords` (`src/publishing/publicationRecords.js`).
`PublicationInstaller._installSystem`

Spec reference: openspec/specs/data-models/spec.md, openspec/specs/system-publication/spec.md

## Installation Status

It is distinct from the **Installation Record**'s recorded state, which it reads.
The window labels `install` as **new**, `update` as **update**, `current` as **up to date**, `missing` as **deleted here, reinstall**, `alreadyPresent` as **already in this world** and `nameCollision` as **another system has this name, not installed**.
A system whose name matches a world system of another id is `nameCollision` before any record is consulted, so it is never overwritten.
With no record entry it is `install`, or `alreadyPresent` when a system with that id exists.
Recorded `pending` or `failed` is `update`, and recorded `installed` is `missing` with no system of that id, `update` with a numerically greater shipped **Export Version**, and `current` otherwise.
`install`, `update` and `missing` are imported on confirm, and `alreadyPresent` is offered only as a Repair opt-in.
When two modules of one run ship the same `systemId`, the later one's system is `alreadyPresent` and is never offered for opt-in.
Repair relabels a `current` system as `update` and a `missing` one as `install`.

Canonical mapping: `INSTALLATION_STATUS` / `classifyShippedSystem` / `repairStatus` (`src/publishing/installationStatus.js`).
`PublicationInstaller._classify`.
`buildPublicationPromptContent` (`src/publishing/publicationPrompt.js`)

Spec reference: openspec/specs/system-publication/spec.md

## Shared Pack

It is a compendium pack of a **Publication**, unrelated to an essence or component a crafting system shares through world scope.
A system's own pack is named from the system id, never its name, as `slug(system.id)-items`, and a system whose id slugs to `shared` or to nothing blocks the build.
Whether a world entity is shared is judged by the selected systems' membership records, and any other document by payload references.
Distinct entities are never merged, so two components with the same name keep two documents.
A document that moves between a system's pack and the Shared Pack keeps its `_id`, and its earlier compendium UUID ships as an alias.

Canonical mapping: `SHARED_PACK_NAME` / `packNameForSystem` / `planPackNames` (`src/publishing/stableIds.js`).
`placeDocuments` (`src/publishing/publicationPlan.js`)

Spec reference: openspec/specs/system-publication/spec.md

## Reference Class

It decides whether a reference is rewritten to a module compendium UUID, kept and reported, or a blocker, and `history` is the class of `aliasItemUuids` entries.
`packaged` is a world Item or an Item in a world compendium, rewritten to its module compendium UUID.
`external` is a document in an active installed package's pack, kept as is with its module owner declared in `relationships.requires`.
`sourceWorldOnly` is any non-Item world document or an Item embedded in an Actor, kept and reported as a warning.
`unresolved` is an Item reference that resolves to nothing, or a pack of an uninstalled or inactive package, and it blocks Download.
`history` entries are rewritten when packaged, kept when external, and dropped with a warning otherwise.
The walker is key-aware, so only whole-string values under a UUID key and links inside known HTML fields are rewritten, and a UUID-shaped name is never touched.
It is unrelated to the **Published UI Component**'s seam and target vocabulary.

Canonical mapping: `createReferenceClassifier` / `createReferenceRewriter` / `UUID_KEYS` (`src/publishing/referenceRewriter.js`)

Spec reference: openspec/specs/system-publication/spec.md

## Pack Reconciliation

It compares the pack's id set and each document's content hash, runs on the active GM's client before systems are classified, and runs again for Repair.
A pack whose id set and every per-id `flags.fabricate.publication.hash` match causes no write.
Otherwise the client records the pack's raw prior `config.locked` value, unlocks it, deletes the stray and changed documents, creates the missing and changed ones in batches with `keepId`, and restores the raw value in a `finally`, deleting the stored override when it was unset.
It never depends on whether the pack's `.db` file still exists, which is why a manual unzip over an older version, or a failed migration, still ends with the right documents.
It runs only on a GM client, and never for a module of the authoring world.

Canonical mapping: `reconcilePublicationPack` / `planPackReconciliation` (`src/publishing/publicationPackRepair.js`).
`PublicationInstaller._reconcile`.
`registerPublicationRepairMenu` (`src/config/publicationRepairMenu.js`)

Spec reference: openspec/specs/system-publication/spec.md
