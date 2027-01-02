# Destructive Changes and Migrations

## Purpose

Define destructive operations, required confirmations, clean-up behaviour, and migration policy.

## Principles

- Destructive actions must be explicit and confirmed.
- Clean-up must be deterministic and idempotent.
- Invalid references should be removed or marked stale immediately.
- An empty result group is AUTHORED DATA, not residue, so a cascade may prune only a group it emptied ITSELF.
  A group that arrived empty — the reserved `role: 'failure'` group, or a non-terminal step's deliberately empty group — is retained by every cascade, the component-reference strip (`stripComponentsFromRecipeJson`) included, because pruning it would turn a valid recipe into one missing a step's result group.

## Destructive Operations

### Change Crafting System Resolution Mode

A resolution-mode change is **migration-first**, not delete-all.
A change into or out of `iterative` is refused, with nothing written, while the system has an active crafting run: `CraftingSystemManager.updateSystem` throws an `Error` with `reason: 'modeChangeRunsActive'`, `count` and `direction`, and the admin store notifies its message.
While runs are active, Crafting Settings states the block on each card it refuses and in the warning, and disables Save.
The count covers the cached active runs of world actors, and is a check, not a lock: Foundry has no transaction and a write is invisible until acknowledged, so a start whose run is not yet written, a start acknowledged after the count but before the system write lands, a player client not yet on the new mode, and a start during the recipe migration that follows the system write are not counted.
A run stranded that way is recovered by cancel, which reads no mode and refunds it.
Out of `iterative`, `sessionSupply`, every `rest`, the Action Adjustments, Starting Counter Rules and their recipe overrides, Character Prerequisite ids and the actors' Session Supply entries are kept but inert; a resting workpiece is active, so the change is refused while one rests.
The check switch, each action's `difficulty` and each recipe's `actionDifficulty` are kept but inert too.
So are `circumstances`, each step's `circumstances` and every circumstance rule.
When `CraftingSystem.resolutionMode` changes:

1. Require explicit GM confirmation, unless the change has nothing to confirm.
   On Crafting Settings, pressing a mode stages it and shows, as its own card directly after the Recipe resolution mode card, a warning, and nothing is written until the GM presses its Save button, "Switch to {mode}".
   A change has nothing to confirm when the system has no recipe to migrate or delete, it does not turn Multi-step recipes off, and no active crafting run refuses it.
   Pressing such a mode writes it at once with no warning, and a refused write leaves the saved mode selected.
   "Keep {current mode}", pressing the saved mode, or Discard in the route-exit prompt discards the selection, and leaving the page with one asks to save, discard or stay.
   The warning reports accurate counts from a dry run: how many recipes will be migrated to the new mode and, only when any cannot be migrated, how many will be deleted and their names.
   When no recipe will be deleted the warning must not mention deletion.
   When a surviving recipe loses part of its shape, the warning names what is lost: each ingredient set after the first, with its recipe and step, when collapsed into `alchemy` or `iterative`, and each recipe whose reserved failure result set is dropped when moved into `progressive`.
   It mentions neither when there is none.
   Into `iterative` it reports the recipes kept, how many are marked Needs iterative setup, each step's dropped ingredient sets, how many outcome-tier assignments are kept unused, and that result sets stay, a failure result set with no line being given a failure line so it is produced when a step fails, and any other result set being produced only once it has a line.
   Into `alchemy` it reports that Multi-step recipes are turned off.
   Out of `iterative` it reports the counters and actions kept unused, that each step's counters, end rules and routes are kept unused, how many recipes become Incomplete, the migrate and delete counts, and the workpieces in progress.
2. Persist the merged system (with its new mode) before migrating recipes, so recipe migration and validation read the new mode.
3. For each recipe in the system, migrate it to fit the new mode per the migratability matrix in `resolution-modes/spec.md § Mode Invariant` (clear the routed selection, collapse a multi-ingredient-set recipe into alchemy, drop the reserved failure result set when moving into progressive, or carry it verbatim).
   Migrating *into* `alchemy` seeds NO per-recipe provider (retired): it clears any `resultSelection` and collapses a multi-INGREDIENT-SET recipe to its first set; the system-level `alchemy.checkMode` is seeded separately (defaults to `none`).
   Migrating into `iterative` collapses each step to its first ingredient set and seeds each reserved failure group with no `producedWhen` with `{ end: 'failure', rules: [] }`.
   Migrated recipes are persisted on structural validity alone.
4. Delete a recipe only when a per-recipe *structural* constraint of the target mode cannot be met: narrowing into `simple`/`progressive` from a recipe that is not 1×1 (a recipe with explicit steps is never 1×1), or moving a multi-STEP recipe into `alchemy` (a multi-INGREDIENT-SET recipe is collapsed, not deleted).
5. System-level gaps other than alchemy signature collisions (for example a target mode whose required check is unconfigured) never delete or disable a recipe here; they are surfaced as system-validation issues that gate visibility (see `recipe-visibility`), not deletions.
   An alchemy signature collision is the exception, handled by item 7 below: migrating *into* `alchemy` disables (`enabled = false`) the colliding recipes rather than deleting them or hard-blocking the switch.
   Migrating into routed `check` seeds the provider but does NOT author outcome tiers or mark any tier `success`, so a migrated routed system produces no result until a GM authors at least one Success outcome tier and routes a result group to it; this is surfaced as a validation issue, never auto-healed.
6. Apply the standard clean-up for any recipes that were deleted: remove in-progress runs, learned-recipe entries, and per-user progressive ordering preferences referencing them.
7. When the new mode is `alchemy`, re-run the alchemy signature reconciliation: colliding migrated recipes are disabled (`enabled = false`) to gate them out of craftable visibility rather than blocking the mode switch.
   Disabling does not resolve the collision in the persisted data (disabled recipes still participate in signature validation), so any later edit to the now-`alchemy` system remains blocked per §"Alchemy Uniqueness Revalidation" until the GM deletes or de-collides those recipes — there is no separate reconciliation on alchemy component-list edits, which are handled by that revalidation block, not here.
8. Emit aggregated notifications: one summary of migrated recipes, one warning listing deleted recipes only when any were deleted, and a single `recipesChanged` emission for the whole pass (never one notification per recipe).

### Delete Crafting System

1. Delete all recipes in the system.
2. Apply the same clean-up as mode change.
   This clean-up covers all three actor- and user-scoped stores keyed by the deleted system: crafting runs (both active and history) via the runs clean-up; learned-recipe flags via the learned-recipes clean-up; and per-user progressive-ordering and stale-reference preferences via the preferences clean-up.
   It also removes each actor's Session Supply key for the system, in the same write as its runs' clean-up, or alone when it has no runs to clean.
   For performance and reliability, once all recipes have been deleted this clean-up is performed as a single bulk pass per store across the actors the deleting client may write, not a per-recipe sequential clean-up that fans out to one flag write per recipe per actor.
   Batching how the clean-up runs does not narrow which categories it covers.
   The deliberately-orphaned per-actor `discoveryProgress` flag remains out of scope.
3. Remove the system from persisted settings.
4. Delete every component, essence and tool System Membership Record naming the deleted system once the persisted crafting-system setting no longer holds it, with one write per scope that holds one.
   This prune names its subject and is not gated on a Valid Id Basis.
   A failed write is logged and the rest of the cleanup continues.
   Records left by earlier deletions are not swept.
5. Emit one summary notification that includes the deleted crafting system name and the number of related entities removed; do not emit one notification per deleted recipe.
6. A failure to delete an individual recipe must not abort the deletion: the remaining recipes are still deleted, the system is still removed from persisted settings, and clean-up still runs.
   Each failed recipe deletion is logged with its recipe id so a GM can locate and manually remove orphaned recipe data, and the summary notification reflects how many recipes could not be auto-deleted.

### Delete Recipe

Deleting a recipe is a confirmed destructive record rewrite across recipe items and characters, not a silent orphaning.
It has both a single-recipe and a SET form, and the two perform the same cascade.

1. Remove recipe from persisted recipes.
2. Remove run records referencing the recipe.
3. Remove learned flags for that recipe from the actors the deleting client may write, and with them the recipe's discovered results (`data-models/spec.md` § Discovered Results Flag), which go through a forced deletion of `discoveredResults.<recipeId>`.
4. Remove recipe-specific UI preference data.
5. Remove the deleted recipe's id from every recipe item definition whose `recipeIds[]` contained it, so no membership entry points at a recipe that no longer exists.
   The basis is explicit rather than inferred: on a system whose `membershipResolvesByRecipeIds` marker is unset, membership resolves through the recipe's own legacy scalar and therefore dies with the recipe, so no definition is rewritten and none is left dangling.
   The prune's WRITE neither sets that monotone marker nor consults it to decide what to rewrite — an unauthored, irreversible basis flip is not an acceptable side effect of a deletion the GM authored for another reason — while the basis-aware figure in clause 6 does read it, which is why clause 5 is a statement about the write and not about the capability.
6. Both forms state their impact before the GM commits, and both report the same arithmetic: how many recipes will be deleted, how many recipe items will no longer contain them, and how many characters will lose the learned knowledge.
   The recipe-item figure counts DISTINCT recipe items — two selected recipes in one recipe item is one recipe item — and it is basis-aware, so it may exceed the number of definitions the write actually rewrites.
   The character figure counts DISTINCT actors resolved through the same writable-actor scope clause 3 cascades over.
   It counts the actors THIS deletion makes forget something; clause 3's clean-up removes every learned entry naming a recipe that no longer exists, so on a world carrying pre-existing orphans it touches a superset of them.
7. Deletion is WARNED, not BLOCKED: no recipe is refused or skipped on account of the recipe items containing it or the characters who have learned it.
8. Every GM-initiated recipe deletion routes through one shared body, so the entry points cannot disagree about what deleting a recipe reaches.
   Two paths are exempt and both are recorded on the leaf delete itself: deleting a whole crafting system, where the recipe items go with the system that holds them, and the compendium importer's orphan-prune phase, where the pack owns the whole definition set it has just written and the phase deliberately batches to a single recipes write.
   An overwrite import that changes a system's resolution mode still cascades, transitively through the resolution-mode migration.
9. A recipe item's `caps.learn.prerequisiteIds` and a teaser's `fragments[].recipeIds` are deliberately NOT pruned: both are authored content an unrelated delete must not silently rewrite, and the Required Knowledge gate fails open on a dangling prerequisite.
   The accepted consequence is recorded rather than discovered later — because that gate SKIPS a dangling prerequisite rather than clearing it, a retained id re-arms if a keep-mode pack reinstall re-mints a recipe under the same id.

### Delete a Referenced Category or Tag

Deleting a vocabulary entry that records still reference is a confirmed destructive record rewrite, not a silent orphaning.

1. A category delete is confirmed in the category inspector's armed row, which states how many records move, the category they move to, and which children move to the top level.
   A referenced tag delete requires explicit GM confirmation via the Tags & Categories screen's inline confirm strip, and an unreferenced tag may be removed without a cascade.
2. Deleting a recipe category reassigns every recipe carrying any spelling of it to the destination the GM chooses, `general` by default, which must be assignable once the deletion is done, before the category, its icon and its tree entries are dropped.
3. Deleting a component category reassigns every component carrying any spelling of it to the chosen assignable destination in the same way, before the category, its icon and its tree entries are dropped.
4. Deleting a referenced item tag strips the tag from the `tags` of every component carrying it, and from every recipe tag-placeholder ingredient (`match.type === 'tags'`) that names it, before the tag is dropped from the vocabulary.
   A placeholder emptied by the strip is persisted as an incomplete ingredient rather than left naming the deleted tag.
5. Within a system's own records nothing is left dangling: no recipe or in-system component row retains a `category` or tag value that no longer exists in the system vocabulary.
   Neither a category delete nor a rename writes a world component default or a membership record, so a component inheriting an authored world category keeps resolving that value, which may name no category in the system's list, and the GM is told how many do before confirming.
6. Every component rewrite of a category delete or rename, and the strip of a deleted tag from every carrying component, persist in the single crafting-systems write that changes the vocabulary; every recipe rewrite of a category delete or rename persists in one `recipes` write made before it.
   The system is read again after the `recipes` write and the vocabulary change re-applied to it, so a change made between the two writes survives.
   If any recipe cannot be saved, or the re-applied change is refused, the vocabulary is not changed and the recipes already saved are filed under their old category again.
   If the second write fails, repeating the action converges without a further recipe write.
   One vocabulary's category writes run one at a time, each from the system the one before it left.
7. **The unit of deletion is the NORMALIZED key and not the authored spelling**.
   A system's category vocabularies store case-preserving values, so `Reagent` and `reagent` can both be stored; the screen collapses them to one row, and deleting that row drops EVERY stored spelling folding to its trimmed lower-cased key in the same write.
   Dropping only the clicked spelling would still reassign the records under both, because every planner in `src/ui/model/vocabularyCascade.js` matches on that same folded key, and would leave the survivor behind as an entry nothing references — which is clause 5's dangling case arriving from the vocabulary side instead of the record side.

### Rename a Category

Renaming a recipe or component category is a record rewrite with the same write order as a delete (`Delete a Referenced Category or Tag` clause 6).

1. A rename is refused for an empty name, for a name folding to `general`, and for a name another category of the same vocabulary folds to.
   A change of case alone is accepted.
2. Every in-system record carrying any spelling of the category is rewritten to the new name, whether a component row overrides or inherits its category.
3. The category's icon, its `disabled` and `order` entries, its own `parents` entry and every `parents` entry naming it move to the new key.
4. No world component default or membership record is written, so a component inheriting an authored world category keeps resolving that value.

### Delete Essence Definition

Deleting an essence is a confirmed destructive record rewrite across components and recipes, not a silent orphaning.
It has both a single-essence and a SET form, and the two perform the same cascade.

1. Require explicit GM confirmation.
   Deletion is WARNED, not BLOCKED: component usage never refuses a delete, because the cascade strips the essence from every carrying component, so neither the single delete nor a set member is ever excluded or skipped on account of the components carrying it.
   Both forms state their impact before the GM commits: the single delete's confirmation states how many components the essence is removed from and how many recipes are rewritten, and the set delete states, before it is armed, how many essences will be deleted, how many components carry them, and how many recipes will be rewritten.
   Both carrier numbers are counted over DISTINCT carriers, never summed per essence: the cascade rewrites each referencing recipe once for the whole selection and strips every deleted essence from a carrying component in one pass, so a component or recipe naming two selected essences is one carrier, not two.
2. The essence is removed from `essenceDefinitions` and from the derived `essences` id array.
3. Every component still carrying the essence has that quantity stripped, so no component is left naming a deleted essence.
4. Every recipe referencing the essence — through either the legacy per-set essences map or a first-class essence ingredient option, at recipe level or step level — is rewritten to drop it.
   A group left with no options is dropped, and a set left with no ingredient groups, ingredients or essences is dropped.
5. A recipe left with no ingredient sets or no results is clamped to disabled.
   A recipe with explicit steps is clamped when any step is left with no ingredient set or no result group, the explicit multi-step contract of `recipes-and-steps` § Validation Contracts.
   The component delete cascade applies the same clamp through the same predicate.
   A result group that was ALREADY empty when the cascade ran is retained rather than pruned — the reserved `role: 'failure'` group and a non-terminal step's deliberately empty group are authored data, not residue — so the cascade never prunes an authored empty group.
6. Each rewritten recipe is re-saved as an INCOMPLETE authoring shell (`allowIncomplete`), because a recipe stripped of its only requirement is deliberately persisted rather than deleted.
7. The rewrites run BEFORE the crafting-system write.
   That ordering is only safe because the disabled-essence blocker is an ACTIVATION-only validation and never a persistence one: a persistence-level blocker would abort the cascade partway through, with the essence definitions and component essence maps already mutated in memory and nothing persisted.
8. The set form issues exactly ONE crafting-systems write and ONE recipes write for the whole operation, computing each recipe's union rewrite once, so a recipe referencing two deleted essences is written once rather than twice.
9. A single summary notification is emitted, never one per rewritten recipe.
10. Alchemy signature uniqueness is reconciled once after the cascade, because stripping essences collapses signatures and can create collisions that did not exist before.
11. No run clean-up applies: a crafting run records component ingredients and a resolved-essence snapshot, neither of which is invalidated by the definition's removal.

### Realm Deletion Cascade

Deleting a realm that environments reference is a confirmed destructive record rewrite, not a silent orphaning.

1. Deletion is WARNED, not BLOCKED: the confirm dialog reports how many environments cite the realm and how many party overrides name it, and the GM may always proceed.
2. Every environment citing the realm has it stripped from `includedRealmIds` and `excludedRealmIds` before the realm leaves the world library, so no environment is left naming a realm that no longer exists.
3. The strip persists as the SINGLE environment-list write that precedes the realm write, never one write per environment; a per-environment fallback exists only for a seam that offers no list write.
4. A failure to rewrite the environments must not abort the deletion: the realm is still removed, the failure is logged, and the environment store prunes the remaining stale ids on the next environment save.
5. `currentRealmOverride.realmIds` is deliberately NOT pruned: a stale override id resolves to no current realm rather than gating anything, and the party card surfaces a control to clear it, so it stays as repair evidence.

### Disable Multi-step Feature

Disabling `features.multiStepRecipes` is a **non-destructive collapse**, not a destructive migration and not an information-hiding gate.
Turning the feature off does not hide multi-step recipes: each multi-step recipe instead **collapses to a single-step presentation** whose behaviour is that of an **atomic chain execution**, while its authored steps are preserved untouched so turning the feature back on restores everything.

When `features.multiStepRecipes` is disabled for a system that has multi-step recipes (recipes carrying more than one explicit step in `steps[]`):

1. Existing multi-step recipes are **retained verbatim** in persisted data.
   No recipe is deleted, migrated, reverted, or rewritten, and no active run, learned flag, or per-user preference is cleaned up.
2. Each such recipe stays **listed and craftable** for every viewer — it is never hidden from the player listing and the crafting guard never rejects it on multi-step grounds.
   Its player-listing PRODUCES row still resolves the recipe's product step (`ui-crafting-app`, Multi-Step Recipe Presentation), because the projected step count reads AUTHORED structure rather than the feature flag, and the collapsed chain does award that step's results.
3. A collapsed recipe executes as an **atomic chain**: one craft action runs the authored steps sequentially, back-to-back, in a single call, with no step-triggering UX and no between-step waiting.
   Each step keeps its own consumption, crafting check, tool, and result-creation behaviour, so the chain reuses the existing per-step machinery.
4. **Time requirements sum into one gate.** When time requirements are enabled, the single atomic action waits behind one gate whose duration is the **sum** of every step's duration; the chain then executes all steps at maturity.
   Per-step gates are not armed individually while collapsed.
5. **Mid-chain failure follows the existing per-step failure policy.** A step that fails mid-chain records its failure per the run model and stops the chain; components consumed by already-completed prior steps stay consumed (no rollback).
6. The run record **may keep per-step detail**, but the Journal renders a collapsed run as a **single-step run** (`multiStep` is `false` in the projection while collapsed); re-enabling the feature restores the multi-step projection from the same untouched record.
7. **GM editing collapses too.** With the feature off, the recipe editor presents the recipe as single-step: step authoring (steps, per-step ingredients and tools) is shown read-only with an "enable multi-step recipes to edit steps" note, and the normal results surface edits the chain's **effective results — the final step's result groups — writing edits through to that final step**.
   The per-step data is never touched, so re-enabling the feature restores the full step editor with all steps intact.
8. **Toggling the feature off is gated by a warning/confirm dialog** when the system has multi-step recipes: the dialog states that existing multi-step recipes will run as one combined action and show only their final results for editing, that their steps are kept and restored on re-enable, and that no recipe data is deleted.
   In every system the dialog is titled "Disable multi-step recipes?", and its buttons read "Disable multi-step" and "Keep on".
   The toggle persists only on confirm; declining leaves everything untouched.
   Turning the feature **on** needs no dialog.
   In `alchemy` the feature is always off (`resolution-modes` § Alchemy Mode), so the admin store refuses turning it on, with no write and no dialog.

In an `iterative` system no recipe collapses: a recipe with explicit steps keeps them and raises `iterativeMultiStepOff`, which refuses new starts and re-enabling and never blocks the system, and an active workpiece keeps working from its terms snapshot.
The Journal keeps projecting such a run's authored steps (`multiStep` stays `true`).
Its confirm dialog lists those recipes with their step counts in place of the collapse statement, and states that they cannot be started until multi-step recipes are turned back on.

The collapse behaviour is realized at the engine and editor seams (`CraftingEngine.craft` atomic-chain execution, the recipe editor's final-step results write-through, and the Journal projection), not only at the UI toggle, so every writer that produces a multi-step recipe under a feature-off system — including import, copy, and migration — collapses on the same invariant.

### Change Visibility Knowledge Mode

When switching `recipeVisibility.listMode` or `knowledge.mode`:

- Existing learned flags are retained.
- Access behaviour changes immediately according to `recipe-visibility/spec.md`.
- UI must hide controls that are no longer applicable.

### Delete Recipe Item Definition

When deleting a `RecipeItemDefinition` from a crafting system:

- Require explicit GM confirmation.
- Remove the deleted definition's membership entries (its `recipeIds[]`), per the many-to-many recipe↔book membership model in `data-models/spec.md`; the retired `recipe.recipeItemId` reverse ref no longer participates.
- Warn in the recipe editor.
- Learned recipe flags remain stored.
- Access behaviour changes immediately according to `recipe-visibility/spec.md`.

### Recipe Item Source Template Deletion

If a recipe item's linked world/compendium source item is deleted:

- Keep `RecipeItemDefinition.originItemUuid` unchanged.
- Warn in the relevant admin/editor UI.
- Runtime matching may still succeed via source UUID resolution (`_stats.compendiumSource`, legacy fallback `flags.core.sourceId`) on owned copies.

### Import Recipes into Crafting System

On recipe import:

1. Import is partial by design:
   - non-conflicting recipes are imported,
   - conflicting recipes are rejected.
2. If target system mode is `alchemy`, signature uniqueness collisions are treated as conflicts.
   A recipe not yet held by the manager is evaluated as though it were already stored and enabled, so a collision an import would INTRODUCE is caught at import rather than only by the next reconciliation (see `data-models/spec.md` §Alchemy Signature Uniqueness).
   Such a recipe is skipped and reported under its own conflict reason rather than throwing, and the recipes around it still import.
3. The import operation must emit one aggregated conflict report at completion.
4. The import operation must emit one terminal notification summary and must not emit per-recipe create or update notifications.

### Alchemy Uniqueness Revalidation

For systems in `alchemy` mode:

1. Signature uniqueness is validated across all recipes in the system.
2. Any detected collision blocks saves globally until resolved, including saves from unrelated recipe edits.
3. Editing an already-`alchemy` system (for example changing its component list, essences, or recipe-item definitions) revalidates signature uniqueness against the proposed system before persisting, and blocks the update with actionable diagnostics naming the conflicting recipes when a collision is detected, so a rejected update never persists the colliding state.
4. This system-level revalidation applies only to edits of a system that is already in `alchemy` mode; a resolution-mode change *into* `alchemy` instead follows the resolution-mode migration policy in §"Change Crafting System Resolution Mode" (recipes are migrated and colliding recipes are disabled — `enabled = false` — to gate them out of craftable visibility, rather than hard-blocking the mode switch).
5. Disabling colliding recipes on a mode change gates visibility but does NOT resolve the collision: the disabled recipes still participate in signature validation, so the next edit covered by clause 3 (or any colliding-recipe edit) stays blocked until the GM deletes or de-collides them.
   This is how the mode-change disable path and clause 2's "blocks saves globally until resolved" reconcile — the mode switch is the one save permitted to land a collision (a mode switch cannot be refused wholesale), after which the global block resumes.
6. Non-`alchemy` system updates are not signature-validated.

### Delete Counter

1. Deleting a Counter requires GM confirmation through the Manager confirmation dialog.
2. When Crafting Actions, or recipes through a Counter Instance, use the Counter, the confirmation names each use, a Crafting Action with whether it uses the Counter as a cost, an effect, both, or only in a rule, and states that each will need another Counter and that workpieces in progress are not affected.
   It also names each Action Adjustment whose counter, amount or While rule names the Counter, and each component whose Starting Counter Rules name it or read it, and counts them among the uses.
   It also names each every-session effect that targets the Counter or whose rules or amount read it.
   A Counter nothing uses is confirmed with no list.
3. Deletion is WARNED, not BLOCKED.
   References are deliberately NOT rewritten, because an authored expression or rule is content an unrelated delete must not silently edit.
   Each remaining reference becomes a blocking iterative readiness issue on its action or recipe, never `blocks: 'system'`.
   An Action Adjustment naming it as its counter or in a While rule raises the non-blocking `iterativeAdjustmentMatchesNothing`, and one whose amount reads it raises `iterativeUnknownCounter` on the Action Adjustment.
   A Starting Counter Rule naming it raises `iterativeUnknownCounter` on each recipe using the component.
4. Active workpieces keep working from their accepted terms.
5. The accepted consequence is recorded rather than discovered later: the id is freed, so a Counter created later whose derived id equals it satisfies every reference that still names it.

### Delete Status

1. Deleting a status requires GM confirmation through the Manager confirmation dialog, which names each Crafting Action that applies or removes it, holds a rule naming it or has an amount that reads it, each recipe step whose rules name it, and each Action Adjustment or every-session effect whose rules or amount name it.
   A status nothing uses is confirmed with no list.
2. Deletion is WARNED, not BLOCKED.
   References are NOT rewritten; each surviving reference becomes a blocking `iterativeUnknownStatus`, and active workpieces keep the statuses they started with.

### Delete Crafting Action

1. Deleting a Crafting Action requires GM confirmation through the Manager confirmation dialog.
2. The confirmation names each recipe step that allows the Crafting Action by name, each `previousAction` rule in any other action's availability or effects, or in a recipe, that names it, and each recipe whose `actionDifficulty` override names it; a Crafting Action is never listed as its own use.
   A Crafting Action nothing names is confirmed with no list.
   A recipe override left naming it raises `iterativeUnknownAction` on that recipe.
   It also names, and counts among the uses, each Action Adjustment whose `from` or While rule names it; such an Action Adjustment then raises the non-blocking `iterativeAdjustmentMatchesNothing`.
3. Deletion is WARNED, not BLOCKED.
   References are deliberately NOT rewritten, because an authored rule or step allow-list is content an unrelated delete must not silently edit.
   Each remaining reference becomes a blocking iterative readiness issue on its action or recipe, never `blocks: 'system'`.
4. Active workpieces are unaffected.
5. The accepted consequence is recorded rather than discovered later: the id is freed, so a Crafting Action created later whose derived id equals it satisfies every reference that still names it.

### Delete Character Prerequisite

1. Deleting a world Character Prerequisite rewrites no iterative reference.
2. An iterative action or recipe that requires it raises the blocking `iterativeUnknownPrerequisite`, judged against the live Character Prerequisite union, and so blocks new workpieces until it is removed there.
3. Workpieces in progress keep the definitions their accepted terms hold.

### Delete Circumstance

1. Removing a circumstance is WARNED, not BLOCKED, and the confirmation names its references: the start, each follower naming it, each step list and each rule.
2. References are deliberately NOT rewritten or re-pointed, because an authored follower, list or rule is content an unrelated delete must not silently edit.
   A `startId` or a `next` left naming it raises `iterativeCircumstanceStartMissing` or `iterativeCircumstanceFollowerMissing`, and a step list or rule raises `iterativeUnknownCircumstance` on its recipe or action; each blocks, and none is `blocks: 'system'`.
3. Active workpieces read their terms snapshot and are unaffected.

### Delete Check Difficulty Tier

1. Removing a difficulty tier from `craftingCheck.routed.tiers` is staged with the rest of the check, so discarding the check edit undoes it.
2. Once saved, each action `difficulty` or recipe override whose `tierId` names it raises the blocking `iterativeUnknownDifficultyTier`, and a recipe whose Check tier names it falls back to the default.
3. Active workpieces keep the tiers their accepted terms hold.

### Delete Component and Action Materials

1. Deleting a component runs the cascade of `data-models/spec.md` § Component scope requirement 5, which does not rewrite a Crafting Action's material options.
   It removes the component's iterative Starting Counter Rules (`iterative.componentRules`) in the same `craftingSystems` write, which invalidates resolution configuration, because the rules belong to the component; a recipe override leaves with its stripped option.
2. The confirmation names each Crafting Action with a material option naming the component and states that each will need another component, and that workpieces in progress keep the materials their terms snapshot holds.
3. Deletion is WARNED, not BLOCKED.
   Each remaining option raises the blocking `iterativeUnknownMaterial` on its action, never `blocks: 'system'`.
4. An active workpiece's attempt refuses `material-unavailable` when it chooses that option, or when every option of a material names a missing component, an unconfigured currency unit or currency while it is off; otherwise the option never covers, so a material whose other options the sources do not cover refuses `material-short` (`recipes-and-steps` § Action Materials on Iterative Attempts).

## Clean-up Rules

### Runs Clean-up

- Remove run entries that reference missing recipe IDs.
- Remove run entries for recipes in deleted systems.
- Runs cleanup should be executed after every destructive operation and during startup migration.
- During a Delete Crafting System operation this clean-up runs as one bulk pass across the actors the deleting client may write, not once per deleted recipe; this batches how the clean-up executes without changing its scope.

### Learned Recipes Clean-up

- Remove learned entries for missing recipe IDs, from the actors the running client may write.
- Remove the discovered results of those recipe IDs in the same pass, through forced deletions and never through the `discoveryProgress` reader, whose marker field they share.
- Keep valid learned entries even if the visibility mode changes.
- During a Delete Crafting System operation this clean-up runs as one bulk pass across those actors, not once per deleted recipe; this batches how the clean-up executes without changing its scope.

### Preferences Clean-up

- Remove stale `fabricate.lastManagedCraftingSystem` references.
- Remove stale progressive-order preferences for missing recipes.

### GM Item-Data Repair

- The GM maintenance action is named **Repair Item Data**, and its code, module, localization namespace, and registered menu entry carry that name.
- Its remit is reconciling every projection of a definition's resolved source document — durable identity and derived display snapshots (name, image, description) alike; it is not limited to repairing identity flags.
It resolves each definition's own source reference, including sources in locked compendium packs, and reports description outcomes in a summary bucket distinct from the identity-repair counts.
Descriptions are refreshed for components and recipe-item definitions; tools are excluded, as they carry no description.
- Worlds created before this behaviour carry stored descriptions captured under the previous rules; bringing them forward is the GM's explicit action.
There is no silent load-time rewrite and no automatic migration.
The action's stated purpose and its confirmation prompt must name description refresh so the GM's consent covers it.

## Migration Policy

### Migration State Storage

- `fabricate.migrationVersion` is a world-scoped setting (type: String, default: `"0.0.0"`).
- It stores the semver version string of the last successfully applied migration.
- Registered under the `fabricate` namespace via `SETTING_KEYS.MIGRATION_VERSION`.

### Migration Registry

- Migrations are registered in an ordered array (`MIGRATIONS`), each entry containing: `version` (semver string), `label` (human-readable description), and a `migrate(data)` function.
- Each migration receives a thirteen-key `{ recipes, systems, gatheringConfig, environments, gatheringParties, currencyConfig, travelConfig, characterLibraries, componentScope, essenceScope, toolScope, worldScopeRekeyMap, worldEssenceMergeMap }` data payload (built from the `RECIPES`, `CRAFTING_SYSTEMS`, `GATHERING_CONFIG`, `GATHERING_ENVIRONMENTS`, `GATHERING_PARTIES`, `CURRENCY_CONFIG`, `TRAVEL_CONFIG`, `CHARACTER_LIBRARIES`, `COMPONENT_SCOPE`, `ESSENCE_SCOPE`, `TOOL_SCOPE`, `WORLD_SCOPE_REKEY_MAP` and `WORLD_ESSENCE_MERGE_MAP` settings) and returns the transformed payload **or a subset of its keys**.
- The payload GROWS as world-scope settings are added, and every statement of its size below counts the settings the runner actually threads: `1.26.0` took it from five to six, `1.27.0` from six to seven, `1.28.0` from seven to eight, `1.30.0` from eight to twelve, and `1.34.0` from twelve to thirteen.
  Threading a setting is one row of `WRITEBACK_LEGS` in `src/migration/migrationWritebackLegs.js`; the runner reads, snapshots, change-detects and writes back every row, in array order, and that order is a requirement.
- A migration may return a payload containing only the keys it mutates; the runner spread-merges the return over the accumulated payload so untouched keys pass through intact.
This is what makes partial returns (e.g. the 0.1.0 migration returning only `{ recipes, systems }`, or a gathering migration returning only `{ gatheringConfig }`) safe.
- Migrations must be idempotent -- running the same migration twice on the same data must produce identical output.
- A migration MUST NOT depend on corpus order.
`data-models/spec.md` § Destructive Pass Safety already declares corpus order non-semantic; this states the consequence for migrations.
A migration MUST derive nothing from record position, and any cross-record reconciliation MUST produce a set-equal result under permutation.
A migration that accumulates references into a list MAY produce a permuted list; that list is a set and no consumer may depend on its order.
- **A migration MAY derive an ordering fact from stored corpus POSITION, but only under three conditions, all three declared.**
  The exception exists because the corpus holds no other age fact: crafting systems carry no timestamp, `randomID()` is not time-ordered, and `createSystem` appends — so array position is the only thing a "which of these came first" rule can be built on.
  The conditions are that the exception is DECLARED IN THAT MIGRATION'S OWN SPEC SECTION, that the migration's output is still SET-EQUAL under permutation apart from that one fact, and that every consequence of the choice is REPORTED BY NAME to the GM.
  `1.30.0` is the first migration to take it: it groups definitions by source item, which is permutation-invariant, and then elects the OLDEST contributing system's identity for the group, reporting every rename with both systems.
- **The writeback order encodes a PER-MIGRATION source/destination DIRECTION, and two migrations may want opposite orderings of the same pair.**
  `0.7.0` treats `gatheringConfig` as the SOURCE and `craftingSystems` as the DESTINATION — it lifts tools off the config and then DELETES the config copy — while `1.30.0` needs the reverse.
  Both run in one pass for a world upgrading from below `0.7.0`, so no single leg order satisfies both, and the shipped order is not reordered: `0.7.0`'s invariant wins because reordering it would destroy a pre-`0.7.0` world's tool library outright.
  A migration whose direction the shipped order contradicts MUST therefore carry its OWN order-independent recovery record rather than reordering the legs.
  `1.30.0`'s is the persisted `fabricate.worldScopeRekeyMap`, written as the FIRST leg of the writeback and holding the old-to-new id pairs, so a re-run can finish the rewrite whichever legs landed.
- Migration metadata SHOULD include a `downgradeTo` (Fabricate module version string) used for GM recovery guidance when migration aborts.

### Startup Migration Flow

**Precondition — primary-GM gate.** The startup migration pass runs only on the client where `game.users.activeGM.id === game.user.id`.
All other clients — including assistant GMs, who also hold `SETTINGS_MODIFY` — skip the pass entirely, because an `isGM` gate would let the full GM and every assistant GM transform-and-write the world-scoped settings concurrently (last-writer-wins), whereas `activeGM` fires on exactly one client.
Two consequences follow: non-primary clients never migrate and rely on read-time legacy fallbacks until the primary GM loads, and a world session with no GM connected migrates nothing.
This precondition is distinct from the primary-GM `autoStampToolSources` ready-body pass described later in this document (that pass is not a `MigrationRunner` entry).

On module initialization (on the primary-GM client):

1. Read `fabricate.migrationVersion` (defaults to `"0.0.0"` if unset).
2. Filter the migration registry for entries where `migration.version > migrationVersion` using numeric semver comparison.
3. Sort pending migrations by ascending semver order.
4. If no pending migrations exist, exit early (no data reads or writes).
5. Read all thirteen current settings, listed in writeback-leg order: `fabricate.worldScopeRekeyMap`, `fabricate.worldEssenceMergeMap`, `fabricate.recipes`, `fabricate.currencyConfig`, `fabricate.travelConfig`, `fabricate.characterLibraries`, `fabricate.componentScope`, `fabricate.essenceScope`, `fabricate.toolScope`, `fabricate.craftingSystems`, `fabricate.gatheringConfig`, `fabricate.gatheringEnvironments`, `fabricate.gatheringParties`.
6. Snapshot the original data (JSON serialization) as rollback baseline.
7. Execute each pending migration sequentially, passing the accumulated data payload.
8. Before each migration, capture a per-migration checkpoint of the last known-good transformed payload.
9. If an unusable-document migration error is detected, stop immediately, restore the last known-good checkpoint, and mark the migration pass as aborted.
10. If the pass is aborted:
    - Persist no migrated recipe/system data.
    - Do not update `fabricate.migrationVersion`.
    - Emit GM-facing recovery guidance in console (see "Migration Abort Recovery Guidance").
    - Present a GM decision prompt, defaulting to `Keep existing data`.
11. If the pass completes successfully, compare final data against the original snapshot.
12. Persist each of the thirteen settings only if its serialized value changed against the snapshot (`fabricate.recipes`, `fabricate.craftingSystems`, `fabricate.gatheringConfig`, `fabricate.gatheringEnvironments`, `fabricate.gatheringParties`, `fabricate.currencyConfig`, `fabricate.travelConfig`, `fabricate.characterLibraries`, `fabricate.componentScope`, `fabricate.essenceScope`, `fabricate.toolScope`, `fabricate.worldScopeRekeyMap`, `fabricate.worldEssenceMergeMap`).
13. Each of the thirteen write-on-change comparisons is independent, so an unchanged setting is never rewritten.
    Every DESTINATION of a world-scope lift is written BEFORE the `craftingSystems` SOURCE it was lifted from, so a tear between the two legs is recoverable rather than destructive; `currencyConfig`, `travelConfig`, `characterLibraries`, `componentScope`, `essenceScope` and `toolScope` are all written ahead of it.

    **`fabricate.worldScopeRekeyMap` and then `fabricate.worldEssenceMergeMap` are the two legs written ahead of `recipes`**, and therefore ahead of every other leg.
    `worldScopeRekeyMap` is the `1.30.0` pass's durable DECISION RECORD rather than a migrated setting, so writing it first is what makes a tear at ANY later leg recoverable — including the `craftingSystems`-then-`gatheringConfig` tear, where `craftingSystems` no longer holds the old ids and a re-derived map would answer EMPTY.
    Writing it ahead of `recipes` is strictly safer than the ordering constraint the recipes-first rule below records, because it touches neither `recipes` nor `systems`, and a rejection there abandons everything under the same deferral disposition.
    `worldEssenceMergeMap` is the second leg (see § Equivalent World Essence Merge (`1.34.0`) requirement 10).
    Every writeback leg and the version bump carries its own containment, and an escaping rejection out of the async `ready` callback fires no error hook and no notification, leaves the readiness promise unsettled and the module with no managers.
14. Update `fabricate.migrationVersion` to the highest version among successfully executed migrations.
15. Log a summary of how many migrations ran.

**The recipe writeback is ordered first.**
The 0.6.0 migration writes `toolIds` onto recipes and the tool bodies onto systems, so a systems write issued after a failed recipes write leaves a dangling reference the re-run cannot reconstruct: the source fields have already been consumed.
A tear in the recipes leg MUST therefore abandon the remaining writes rather than continue.
The ordering exists to minimise the set of cross-setting states a tear can produce, not to protect the version: the version bump is unconditionally last in every ordering.

**The corpus read and writeback MUST be error-contained.**
The pass MUST contain a read or write failure, persist nothing further, leave `fabricate.migrationVersion` un-advanced, and report to the GM.
It MUST NOT let the rejection escape the module's readiness callback: the hook dispatcher's error handling is synchronous, so a rejection from an asynchronous callback fires no error hook, shows no notification, and leaves the readiness promise unsettled with no managers constructed.
A write-failure report MUST instruct a reload, because the migrations have already transformed the session's own setting values while nothing was persisted; a read failure MUST NOT, because it refuses before any migration runs.

### Per-Migration Error Handling

- If an individual migration throws an error, log a warning with the migration label and error message: `Fabricate | Migration "<label>" failed: <message>`.
- If the error indicates unusable migrated documents (for example: invalid required fields after transform, unresolved hard references that violate spec invariants, or malformed macro references required for execution), migration is **fatal** for the current startup pass.
- On fatal migration error, the runner must abort immediately and roll back to the last known-good transformed checkpoint in memory.
- The runner must not persist partially migrated data from an aborted pass.
- `migrationVersion` must remain unchanged when a pass aborts.
- Non-fatal warnings may be logged, but they must not mutate persisted data unless the migration pass completes.

### Migration Abort Recovery Guidance

When a migration pass aborts, Fabricate must provide explicit GM guidance:

1. Print a clear console header scoped to the pass that aborted: `Fabricate | Migration aborted. This pass saved nothing: your stored data is exactly as it was before this startup. Reload Foundry to discard this session's partly-migrated copy.`
The assurance states that THIS PASS persisted nothing.
It MUST NOT be phrased as a claim that a failed migration leaves data unchanged — a non-fatal migration error is logged and the pass continues, advancing the version past the failed migration and writing — and MUST NOT be phrased so it reads as an assurance about the multi-setting writeback or a storage conversion, neither of which is all-or-nothing.
It is a claim about STORED data: a setting's value is initialized once and handed back by reference, so an in-place migration transforms the session's own copy and a reload is what discards it.
The assurance and the downgrade advice MUST be changed together and MUST NOT be split across revisions: "your data is unchanged" beside "downgrade to keep using it" reads as "safe to go back", when on a converted world the truth is "intact, and unreadable by the build you are going back to".
2. Print a recommended downgrade action: downgrade to the recorded `downgradeTo` version to keep using the existing data without manual remediation.
It MUST be a complete localized sentence rather than a template with a value interpolated into a GM-facing string, and the console guidance and the GM dialog MUST select it from the same source so the two cannot drift apart.
3. Print explicit, per-document fix instructions for each failure:
   - document type (`recipe` or `craftingSystem`)
   - document ID/name
   - exact validation or transform error
   - required fix action
4. When applicable, include macro-oriented remediation suggestions in console output (for example, suggested macro payload shape or required return keys).
5. Show a GM-only interactive prompt (`foundry.applications.api.DialogV2`) with choices:
   - `Keep existing data` (the pre-selected default button)
   - `I will manually fix or delete failed documents, then retry migration`
6. If the GM keeps existing data, no additional migration writes occur during that startup session.
7. If the GM opts to fix/delete and retry, retry is explicit and user-initiated (never automatic in the same aborted pass).
Because `migrationVersion` is unchanged on abort, the pending migrations re-run automatically on the next world reload after the GM fixes or deletes the failed documents; the fix/retry choice is informational and triggers no same-pass retry.

The prompt's DialogV2 configuration (window title, content mirroring the console guidance, both choices, and the `Keep existing data` default) is produced by a pure builder (`src/migration/migrationRecoveryPrompt.js`) so the default choice is unit-testable without Foundry.
The runner exposes a `promptRecovery` seam invoked with `{ downgradeTo, documents, label }` on abort; `src/bootstrap/migrations.js` wires the thin Foundry edge that opens DialogV2 from that config.
The layout reaches both surfaces from the value the pass already resolved, never from a second read: a re-read at guidance time can report a layout a remote conversion moved mid-pass, and the message must describe the pass that just failed.

### Migration Notices

Every data-migration GM notice is a concise toast plus a console detail, because Foundry's `.notification` has no `max-height` and no overflow and a permanent paragraph covers the canvas.

1. **The toast says what happened in short count sentences.**
   It names essences, recipes, entries and ids only under a cap, as the `1.34.0` merge names five essences and then an overflow count; a crafting-system list is short enough to name in full.
   Every toast string under `FABRICATE.Migration` in `lang/en.json` is at most 160 characters before interpolation, which `tests/migration-notice-detail.test.js` enforces; the recovery dialog's `Recovery.*` strings, every `…Detail` string and the console-only `IdentityDrift` strings are exempt.
2. **The explanation, every remedy and every uncapped enumeration are the console detail.**
   Each lives in a `…Detail` sibling of its toast key, and a toast that has a detail ends with the one shared pointer `FABRICATE.Migration.ConsoleDetails`.
   A notice whose detail would only repeat its toast has no detail and no pointer.
3. **The detail is logged at `console.info` through `logMigrationNoticeDetail`**, as one console entry per notice, from `src/migration/migrationNoticeDetail.js`.
   The write is an optional call, because `vite.config.js` marks `console.info` pure and the minifier deletes a bare `console.info(...)` statement from the release bundle; `tests/release-build.test.js` asserts the call reaches a file the entry script loads statically.
   It is `info` rather than `debug`, which Chromium's default level filter hides, and rather than `warn`, which the View Lab treats as a failed capture.
4. **Splitting a notice changes nothing else about it.**
   Severity, permanence, GM and primary-GM gating and the silence rules are exactly those each migration's own section states.
   A deferred pass carries its detail on the `console.error` line that already reports the deferral, and the aborted-pass toast has no detail because the runner already logs the per-document recovery guidance.

### Write-on-Change Persistence

- Each of the thirteen migrated settings (`recipes`, `systems`, `gatheringConfig`, `environments`, `gatheringParties`, `currencyConfig`, `travelConfig`, `characterLibraries`, `componentScope`, `essenceScope`, `toolScope`, `worldScopeRekeyMap`, `worldEssenceMergeMap`) is persisted only when its own JSON-serialized output differs from that setting's pre-migration snapshot; the comparison is per-setting, not a single all-or-nothing check.
- This avoids unnecessary setting writes that would trigger Foundry change hooks and potential re-renders.
- On successful migration passes, `migrationVersion` is updated to the highest successfully executed migration version even when data is unchanged.
- On aborted migration passes, `migrationVersion` is unchanged.

### Versioning

- Migrations are keyed by module version.
- Version comparison uses numeric semver (major.minor.patch) with zero-padding for missing segments.

### Canonical-Write and Legacy-Read Policy

The migration framework supports the canonical-write / legacy-read compatibility policy defined in `data-models/spec.md § Canonical-Write and Legacy-Read Compatibility Policy`.

- Migrations MUST rewrite legacy field names to their canonical equivalents (e.g., `systemItemId` -> `componentId`, `managedItems` -> `components`).
- Migration output payloads SHOULD be canonical-first and SHOULD remove retired legacy keys where safe.
- Runtime constructors and normalization functions continue to accept legacy aliases as read fallbacks to handle data that has not yet been migrated (e.g., data from external imports, manual JSON edits, or worlds that skipped a migration version).
- Transitional write aliases (dual-emit in `toJSON()`) are temporary compatibility outputs for runtime writers and UI paths.
They are deprecated and must not be introduced for new fields.
- During the transitional window, persisted settings MAY still include documented transitional aliases when written by runtime managers.
This does not invalidate migration correctness.
- Each migration entry in the registry should document which legacy aliases it retires from persisted data.
- **Retiring an alias from the WRITE path requires no migration and no registry entry when its READ fallback is retained.**
  Every normalizer in this codebase is an allowlist rebuild, so a key it stops emitting is dropped from a record the next time that record is saved: the persisted shape converges lazily with no pass over the world, and a record never re-saved keeps the alias and keeps being read through the fallback.
  Such a change is not downgrade-lossy either — an older build reads the canonical field it always preferred — so it MUST NOT be declared `downgradeLosesData`, which would put a false loss warning in front of a GM at the Keep/Downgrade prompt.
  The retirement of the Recipe flat `results` alias is the worked example: no migration, no registry entry, no downgrade loss, and a permanent inbound shim (`data-models/spec.md § Write-Retired Aliases (Read Permanently)`).
- The same holds for a payload that stops emitting a field whose absence its constructor rebuilds to the identical value: absence and the written default already mean the same thing, so there is nothing to migrate and nothing a downgrade can lose.
  The obligation moves to the audit instead — a reader that distinguishes absent from the default is a defect the omission would expose, and it MUST be found before the field is omitted rather than after (`data-models/spec.md` requirement 18).
- **A NEW additive field whose ABSENCE is meaningful requires no migration and no registry entry either, and it inherits the audit obligation rather than the write-side-reduction rule.**
  The write-side-reduction rule above governs a key an earlier build DID write and a later build stops writing.
  A field no build ever wrote has no persisted state to reduce: every normalizer in this codebase is an allowlist rebuild, so a component, recipe or system that authored none simply carries no key, its persisted bytes are unchanged, and an older build reads the same absence it always read.
  Such a field MUST NOT be declared `downgradeLosesData`, and it MUST NOT be given a seeding migration, because seeding would write the key onto every record in the world to express the state that absence already expresses.
  What DOES apply is the audit: where absence and the field's empty or default form are declared to mean the same thing, no reader may distinguish them, and that must be verified per reader before the field ships.
  `Component.complications` is the worked example — a new top-level array, absent for every component that authored none, an authored empty list normalized to absent, no migration, no registry entry, no downgrade loss, and a per-reader audit that absent and empty are indistinguishable (`data-models/spec.md` § Component requirements 20 and 25).
  `GatheringTask.biomeCheckTerms` follows the same rule: a task with no row carries no key, and no migration seeds one (`gathering-and-harvesting/spec.md` § Biome Check Terms).
  An older build's allowlist normalizer drops the field the next time it saves that task, which then rolls no biome check term.
- Cross-reference: full alias tables are maintained in `data-models/spec.md § Canonical-Write and Legacy-Read Compatibility Policy`.

### Resolution-Model Migration (Pre-Release)

The pre-release migration path retires the legacy crafting modes `mapped`/`tiered`
AND the interim single `routed` mode, landing every system on the two first-class
routed modes `routedByIngredients` / `routedByCheck`.
The routing basis is now a property of the system MODE (not a per-recipe
`resultSelection.provider`), so the migration — not the read-time normalizer — must
make the system-level basis decision.
`routed` is no longer a landing token for the read-time normalizer.

1. Legacy `mapped`/`tiered` system migration (the clean, per-system tokens):
   - `mapped` -> `routedByIngredients`
   - `tiered` -> `routedByCheck`
2. Legacy `mapped`/`tiered` recipe migration:
   - former mapped recipes are carried verbatim (mapped routing is byte-identical to `IngredientSet.resultGroupId` ingredient routing — no provider, no reshaping).
   - former tiered recipes run the group-name reconciliation below, then carry.
2a.
For former `tiered` recipes, each `outcomeRouting[outcome] -> groupId` entry is reconciled by renaming the target `ResultGroup.name` to `outcome` (so canonical check name-matching reproduces the legacy routing), then `outcomeRouting` is removed.
Fan-in (multiple outcomes -> one group) splits the group into per-outcome clones; an outcome with no resolvable group is logged and left as a craft-time misconfiguration; an unroutable group keeps its name; a reserved-keyword outcome drops to the failure path without renaming any group; an unavoidable normalized `ResultGroup.name` collision makes the recipe unmigratable (hard cleanup per item 4).
Each per-outcome clone takes a fresh id from `src/utils/randomId.js`.
3. One-time `routed` system migration (a `routed` system has no system-level provider constraint and may mix `ingredientSet`- and `check`-routed recipes, so a per-system mode is chosen and disagreeing recipes reconciled):
   - **Majority provider wins.** The system becomes the mode matching the provider used by the majority of its recipes; ties — including a system with NO routed recipes — break to `routedByIngredients` (the optional-check, lower-friction mode).
   - **Minority reconciliation.** Recipes whose old provider disagrees with the chosen system mode keep their result data but have their now-meaningless `resultSelection` dropped; the stale routing is surfaced by system validation as a re-authoring issue — never silently mis-routed.
   - **Provider drop.** Every recipe of a migrated system has its `resultSelection` cleared (agreeing recipes lose only a redundant field); the routed modes derive their basis from the system mode.
   - A `routedByCheck` system that lacks `craftingCheck.routed.rollFormula` is the new unconditional system blocker (visibility), not a recipe deletion.
4. Mode and recipe migration is best-effort with hard cleanup on invalid documents:
   - recipes that cannot be migrated are deleted,
   - cascading cleanup is applied immediately (runs, learned flags, UI prefs, and stale references),
   - migration logs JSON for removed objects to console.
5. Because this is pre-release, legacy-mode compatibility shims are not retained.

The salvage `salvageResolutionMode: "routed"` and the gathering economy
`resolutionMode: "routed"` are unrelated routing concepts on separate enums and are
explicitly untouched by this split — they keep the `routed` token.

### Alchemy Check-Mode Migration (`1.14.0`, best-effort, per system)

The per-recipe alchemy `resultSelection.provider` is retired for the system-level
`alchemy.checkMode` (`none` | `simple` | `tiered`).
Per ALCHEMY system
(`resolutionMode === "alchemy"`, incl. the legacy `cauldron` alias):

1. Reduce over the system's alchemy recipes: `hasCheckProvider` = any recipe with
   `resultSelection.provider === "check"`; `hasTieredShape` = any such `check` recipe
   carrying MORE THAN ONE result group with a non-empty `checkOutcomeIds` (the tiered
   routing shape).
Seed `alchemy.checkMode = hasCheckProvider ? (hasTieredShape ?
   "tiered" : "simple") : "none"`, but only when the system does not already carry a
   valid `checkMode` (idempotency).
2. Strip `resultSelection` from every alchemy recipe.
A former `ingredientSet`-provider
   recipe with a usable `craftingCheck.simple` that maps to `none` intentionally stops
   running that check — `checkMode` is now the sole authority, not data loss.
3. Collapse any multi-INGREDIENT-SET alchemy recipe to its first set (alchemy requires
   exactly one set) with a single `console.warn`.
This is DISTINCT from a multi-STEP
   alchemy recipe, which stays unsupported (delete-on-migrate), not collapsed here.
   Stale `checkOutcomeIds` on a Tiered→Simple/None reduction are left intact (inert,
   preserved for round-trip).
4. Idempotent once no alchemy `resultSelection` remains and each alchemy system has a
   `checkMode` (re-run ⇒ no mutation, no duplicate warn, stable `checkMode`).

### Tools First-Class Migration (`1.15.0`, per system, idempotent)

This migration makes a Tool a first-class registered kind carrying its OWN source references plus a `name` + `img` display snapshot, so tool matching no longer routes through a managed component.
The `1.15.0` settings-data migration (`migrateToolsToFirstClass.js`) reads and writes the `craftingSystems` payload as pure data.

1. For each `system.tools[]` entry that holds a `componentId` but no own source references, copy the referenced component's `registeredItemUuid` / `originItemUuid` / `aliasItemUuids` (reading the pre-`1.16.0` `sourceUuid` / `sourceItemUuid` / `fallbackItemIds` when a not-yet-renamed component is encountered) and its `name` / `img` snapshot onto the tool (`deriveToolSourceFromComponents`), so a world that matched a tool yesterday matches it today.
`componentId` is PRESERVED as a non-load-bearing link for `onBreak.replaceWith` resolution and the UI's linked-component display; the pre-existing user-authored `label` is NEVER written.
2. A tool already carrying its own source references, or one whose `componentId` no longer resolves, is left as-is (the dangling case degrades to presence-by-name / componentId display, exactly as a dangling component reference does today); the migration never throws.
3. The same `deriveToolSourceFromComponents` derivation runs on every `_normalizeSystem` load, so a component-linked tool authored after the migration (for example by dropping a managed component) and a copy-imported tool acquire their source references and snapshot without a re-run.
4. Durable identity is a SEPARATE Item-flag concern.
The migration cannot stamp `flags.fabricate.roles[systemId].toolId` (it has no Item handle), so the one-shot `ready`-body `autoStampToolSources` pass — gated by `TOOL_FLAG_STAMP_VERSION`, primary-GM only, NOT a `MigrationRunner` entry — stamps existing tools' source Items AFTER the migration has persisted the source references it reads.
A bulk-imported tool is not stamped by that one-shot (version-gated to run once per world) and matches by raw source-reference intersection until a manual **Repair Item Data**, identical to imported components.

This migration was authored as `1.14.0` in the change plan and renumbered to `1.15.0` when the alchemy check-mode migration took the `1.14.0` slot first.

### Source-UUID Field Rename Migration (`1.16.0`, per system, idempotent)

This migration renames the three source-reference fields borne by every registered-entry kind so their names say what they mean.
The `1.16.0` settings-data migration (`migrateRenameSourceUuidFields.js`) reads and writes the `craftingSystems` payload as pure data, with no behaviour change: the identity and matching semantics are frozen, only the field names change.

The rename mapping is `sourceUuid` → `registeredItemUuid`, `sourceItemUuid` → `originItemUuid`, and `fallbackItemIds` → `aliasItemUuids`.

1. For every entry of each of the three stored entry-array kinds — `system.components[]`, `system.recipeItemDefinitions[]`, and `system.tools[]` — map each old key to its new key only when the old key is present and the new key is absent, then delete the old key.
2. Idempotent: after a run no old keys remain, so a second run is a no-op; an entry already carrying only new names is untouched.
3. Both-shape tolerant: an entry with only old names, only new names, or both (the new name wins and the old is dropped) all normalize correctly, and the migration never throws.
4. A world that matched an item before the migration matches it identically after.

The essence definition's own `sourceItemUuid` pointer and the `fabricate.interactable` RegionBehaviour `sourceUuid` DataModel field are DIFFERENT field families outside this migration's scope and are left unchanged.

### Essences → Ingredient Groups Migration (`1.17.0`, per recipe, destructive, irreversible)

This migration supersedes the per-set `IngredientSet.essences` map with first-class essence ingredient options (`match.type === "essence"`).
The `1.17.0` settings-data migration (`migrateEssencesToIngredientGroups.js`) reads and returns the `recipes` payload as pure data.
It mints each new group id through `src/utils/randomId.js`: Foundry's `randomID` when loaded, else 16 base-36 characters from `crypto.getRandomValues`.
Both work on an insecure origin, where `crypto.randomUUID` is absent, and both satisfy the Sonar S2245 no-`Math.random` gate.
The migration never reads `crypto.randomUUID`.
A group id is opaque: groups minted by an earlier run of this migration keep their UUID ids, and nothing reads an id's shape.
It additionally reads the `systems` payload READ-ONLY for each alchemy system's components (the ingredient sets live under the recipes setting; `systems` carries zero ingredient sets).

1. For each recipe, walk recipe-level `ingredientSets[]` AND step-level `steps[].ingredientSets[]` (a step-level `set.essences` would orphan when the back-compat read is later removed).
2. Rewrite each positive `set.essences[essenceId]` entry into a single-option essence group `{ id, name, options: [{ quantity: 1, match: { type: "essence", essenceId, amount } }] }` appended to `ingredientGroups`, then delete `set.essences`.
Because all groups in a set are AND-required, one single-option essence group per essence preserves the old "in addition to" AND semantics exactly.
3. Drop empty / non-positive essence entries (already runtime no-ops) — behaviour-preserving.
4. Idempotent: guarded on a non-empty `essences` map, so a set already lacking it (re-run, or authored post-migration) is untouched.
5. One-way and irreversible: this framework has no reverse-migration mechanism; `downgradeTo` is only GM-guidance printed on abort.
6. `IngredientSet` constructors keep the back-compat READ of `data.essences` for one release; nothing new writes it.

**Post-migration alchemy-collision reconciliation.**
Folding per-set essences into `ingredientGroups` makes them signature-bearing, so a required essence group grows a set's transversal coverage and can silently introduce new alchemy signature collisions.
Because `SignatureValidator.validateSystem` is enabled-scoped and every migrated recipe starts enabled, one pass over the all-enabled migrated set finds every collision; the migration DISABLES both participant recipes of each conflict (mirroring the runtime `disableSignatureConflicts` policy at the data level — it never hard-blocks) so the enabled residual is collision-free and the system loads without a `blocks:'system'` gate.
A post-load GM notification names the disabled recipes.

### Progressive Reorder-Flag Retirement Migration (`1.18.0`, per system, idempotent)

This migration moves the progressive reorder permission off the system's check and onto the entities it describes (`Recipe.allowPlayerResultReorder` and `Component.salvage.allowPlayerResultReorder`, both defaulting to `true`), leaving exactly one owner.
The `1.18.0` settings-data migration (`migrateRetireProgressiveAllowPlayerReorder.js`) reads and writes the `craftingSystems` payload as pure data.

1. For every system, delete `allowPlayerReorder` from all three progressive check blocks that can carry it: `craftingCheck.progressive`, `salvageCraftingCheck.progressive`, and `gatheringCraftingCheck.progressive`.
2. Sibling keys on the same object (`awardMode`, `rollFormula`, `checkBreakage`) are untouched — this is a targeted delete, not a rebuild.
3. Idempotent: the key is deleted, so a second run finds nothing and is a no-op.
4. Tolerant and non-throwing: a malformed system, check, or progressive block is skipped rather than repaired (normalization is the normalizer's responsibility, not this migration's).

This migration is a **defensive strip of stored settings data, not an export fix**.
`_normalizeProgressiveCraftingCheck` is an allowlist literal that never spreads its source; `getSettings()` returns the normalized in-memory map and the exporter reads from that map, so the normalizer already drops the field on read and it can never reach an export.
What the normalizer does not do is rewrite the stored payload, which keeps the dead key until an unrelated save happens to rewrite that system.
The same allowlist shape is a safety property: because the normalizer enumerates its keys rather than spreading them, **importing a legacy payload cannot reintroduce the flag**.

The migration deliberately does **not seed** `allowPlayerResultReorder` onto recipes or salvage configurations.
The `Recipe` constructor and `_normalizeSalvage` both read an absent key as `true`, which is exactly the value a seed would write and exactly the pre-migration implicit behaviour (the retired flag was never honoured at runtime, so the authored order always won).
Seeding would churn stored JSON for zero observable change, so the omission is a decision rather than an oversight.

### Recipe Item Library Migration (Pre-Release)

The pre-release migration path replaces legacy recipe-level `linkedRecipeItemUuid` values with system-owned recipe item definitions.
Recipe↔book membership was subsequently **inverted** by the `1.13.0` migration (`src/migration/migrateInvertRecipeItemLink.js`): membership now lives on `RecipeItemDefinition.recipeIds[]` (a recipe may belong to many books), and the recipe-level reverse ref `recipe.recipeItemId` is retired (see `data-models/spec.md` and `recipe-visibility/spec.md`).
The sections below describe the shipped behaviour, not the retired `recipeItemId`-as-canonical-output model.

1. Group recipes by `craftingSystemId`.
2. For each distinct legacy `linkedRecipeItemUuid` inside one crafting system:
   - create one generated `RecipeItemDefinition`,
   - set `originItemUuid` to the legacy UUID,
   - derive `name`/`img` from the resolved source item when available, otherwise use deterministic fallback metadata.
3. Record membership by pushing the recipe id onto the generated definition's `recipeIds[]`.
The `1.13.0` inversion drops the book-only `recipe.recipeItemId` reverse ref unconditionally.
4. If a legacy UUID is unresolved, the migration derives deterministic fallback metadata for the generated definition and keeps the stale `originItemUuid`; the `1.13.0` inversion does not emit a migration warning for this case.
5. When multiple recipes in one system share the same legacy UUID, they must reuse the same generated `RecipeItemDefinition`.
6. `linkedRecipeItemUuid` is dropped **only** when it was itself the alias that resolved to a book; it is **preserved** when it links a standalone alchemy formula item (never unconditionally removed).

The surviving init-time reconciler `_migrateLegacyRecipeItems` (`src/systems/CraftingSystemManager.js`, delegating to `migrateLegacyRecipeItems` in `src/systems/manager/itemSources.js`) reconciles legacy recipe-item links on read.
It matches on the trigger "no valid `recipeItemId` and a non-empty `linkedRecipeItemUuid`", generating or reusing a definition, silently deriving fallback metadata for an unresolved UUID (no migration warning), and — transitionally — still writing the retired reverse ref `recipe.recipeItemId = definition.id`.
Treat that reverse-ref write as a transitional shim, not canonical output.
A post-`1.13.0` **preserved alchemy-formula** `linkedRecipeItemUuid` still satisfies the reconciler's trigger; the current, intended behaviour is that the reconciler may re-process such preserved formula links (they are not exempt from the trigger).

### Modifier Pick Cap Migration (`1.20.0`, `downgradeTo: '1.19.0'`, pure, clone-first, idempotent)

This migration generalizes the crafting-check combination rule.
`craftingCheck.defaultModifierPolicy` keeps **four** rules (`addAll`/`highest`/`byRecipe`/`playerPicks` — the third renamed `bySubject` by `1.22.0`), each stating both how the eligible values reduce AND who selects them, and the new `craftingCheck.maxModifierPicks` bounds the two SELECTING rules, which both SUM what was picked.
`resolveMaxModifierPicks` reads an ABSENT cap as UNLIMITED.
The `1.20.0` settings-data migration (`src/migration/migrateMaxModifierPicks.js`) reads and returns both the `craftingSystems` and `recipes` payloads as pure, clone-first data — it mutates only its own clones, never the runner's payload, so even a hypothetical throw would leave the pre-migration checkpoint untouched — and throws no `FatalMigrationError`.

1. **Stamp `craftingCheck.maxModifierPicks = 1` onto pre-existing `playerPicks` systems only.** Before this change `playerPicks` meant "the player picks EXACTLY ONE modifier": the roll prompt was a radio group and the non-interactive fallback was `max(...)`.
   Every system already on that rule carries no cap, because the field did not exist when it was authored, so without this stamp the upgrade would silently widen each one from "pick one" to "pick everything" and jump its check-modifier scalar from `max(...)` to the full sum.
   The migration writes back the bound those systems always had, exactly once.
2. **The other three rules are deliberately left absent, i.e. unlimited.** `addAll` and `highest` do not select at all, so a cap means nothing to them and stamping one would only leak a bound into any later switch to a selecting rule.
   `byRecipe` (renamed `bySubject` by `1.22.0`) is the other selecting rule, but its historical behaviour was NOT single-pick: a record already on disk may legitimately have picked several modifiers, and `resolveEligibleModifierIds` TRUNCATES a subject's pick to the cap, so a stamp of `1` here would silently discard picks the GM authored.
   Unlimited is the only value that preserves them, and a GM who wants a bound can set one.
3. **`byRecipe` is NOT mapped or retired BY THIS MIGRATION, at either level — and that was the correct call for this release.** The rule was first-class then and had no activity-independent name — the recipe author selecting at recipe-edit time, the parallel of the player selecting at roll time — so a persisted `byRecipe` was valid data that had to survive untouched.
   **The `1.22.0` *System Check-Modifier Catalogue Migration* below supersedes this deliberately, not by oversight**: once salvage and gathering select over the same catalogue the rule's label stopped being "Recipe picks", so the token is renamed to `bySubject` and `normalizeModifierPolicy` accepts the old spelling as a never-re-emitted READ alias.
   `1.20.0` still leaves it alone: rewriting it here as well would make two gates answer differently about one field, and this one runs first.
4. **The stamp is conditional on purpose.** It fires only where the cap is still unbounded (`resolveMaxModifierPicks` reports `Infinity`), so an authored cap always wins.
   That is what makes the migration idempotent under re-run without relying on the version gate, and the View Lab depends on it directly: the lab boots the real runner over fixtures that seed no `migrationVersion`, so `lastRunVersion` is `0.0.0` and every migration runs on every lab build — an unconditional write would overwrite an authored cap and corrupt the exact frame that case exists to capture.
5. **It does not seed a missing `craftingCheck` block.** At this point in the ladder the library still lives inside `craftingCheck` — `1.22.0` below moves it to `CraftingSystem.checkModifiers` and `1.23.0` merges that into `CraftingSystem.modifiers` — so a system without that block has no library, no modifiers to pick from and no cap to observe; it also cannot be on `playerPicks`, since the rule is persisted in the very block that is missing.
   **The reasoning survives the move unchanged**, and `1.22.0` follows it for salvage and gathering for the same reason: an absent selection normalizes to `addAll` with an empty id set, which is a no-op.
   Precedent: the *Progressive Reorder-Flag Retirement Migration* above makes the same call for the same reason — no storage churn for zero observable change.
6. **The recipe payload is read and returned unchanged, on purpose.** Recipes are the other half of this feature's data, so returning them makes the deliberate no-op explicit rather than leaving a reader to wonder whether they were forgotten; the runner compares each setting's JSON against its pre-pass snapshot before writing, so an unchanged clone persists nothing.
   In particular a recipe's legacy `craftingModifier.policy` is NOT stripped here: the resolver no longer consults it, so it is inert, and leaving it on disk is what keeps the downgrade below lossless.
   `Recipe._normalizeCraftingModifier` drops the key on read, so it disappears the next time that recipe is saved (see `data-models/spec.md` requirement 13a).
7. **Mutated setting key:** `craftingSystems`, and only it.
8. **Lossless downgrade.** `downgradeTo: '1.19.0'` is lossless: `maxModifierPicks` is a key the pre-change build never knew, and its `_normalizeCheckModifierConfig` is an allowlist literal that never spreads its source, so it silently drops the key on read — and that build's `playerPicks` already means "pick one", which is exactly what the dropped cap encoded.
   No other field is touched, so a downgraded world lands on that release's own schema and behaviour with no data loss.
   The later `highestModifierCount` needs no migration of its own: an older build drops it the same way, so a downgraded world reads every `highest` check as applying one modifier.

**Mirrored on import.** `migrateExportPayload` applies the identical per-system transform (`applyMaxModifierPicks`, shared with the settings-data migration, not a second implementation of it) to an imported bundle, branch-independently — it runs whether or not the payload's envelope `schemaVersion` needed upcasting, because the cap is a new field on an OLD schema version and its absence is orthogonal to the envelope version.
An export bundle carries exactly one system, so the shared per-system transform is applied directly with no grouping.
It is idempotent for the same reason as the settings-data migration: an authored cap in the bundle always survives the import, and a bundle's `byRecipe` rule is left exactly as authored at both levels by THIS transform (the `1.22.0` upcast, which runs after it, is what rewrites the token).

**A recipe's picks are never destroyed by a cap.** Lowering `maxModifierPicks` below what a recipe already picked leaves that recipe's stored `craftingModifier.modifierIds` exactly where it was — only how many of them the resolver HONOURS changes, `resolveEligibleModifierIds` keeping the first N in authored order.
Raising the cap again re-applies the rest immediately, with nothing to re-enter.
Switching the system away from the subject-selecting rule likewise leaves every recipe's stored pick intact and simply stops consulting it.
The recipe editor's picker truncates its own seed to the cap and refuses an add at the cap, but that is a UI affordance layered on top of the resolver's truncation, never the invariant.

### Check-Modifier Placeholder Retirement Migration (`1.21.0`, `downgradeTo: '1.20.0'`, pure, clone-first, idempotent)

This migration retires the Fabricate-owned `@craftingmod` roll-formula placeholder.
The resolved check-modifier scalar is now APPENDED to the check roll as one flavoured `+ N[Modifiers]` term, exactly the way `appendToolBonusTerms` appends tool bonuses, so a GM authors no placeholder and cannot forget one.
The `1.21.0` settings-data migration (`src/migration/migrateRetireCraftingModToken.js`) reads and returns the `craftingSystems` payload as pure, clone-first data — it mutates only its own clones, never the runner's payload — and throws no `FatalMigrationError`.

1. **Strip the placeholder from every stored roll formula.** `craftingCheck.{simple,routed,progressive}.rollFormula`, `salvageCraftingCheck.{simple,routed,progressive}.rollFormula` and `gatheringCraftingCheck.{progressive,routed}.rollFormula`, plus the legacy `routed.rollExpression` read alias, which is still consulted as a fallback and would otherwise keep the placeholder reachable.
The token is removed together with its PRECEDING additive operator; a LEADING token is removed ALONE, KEEPING the operator that follows it, because that operator carries the sign of the next term and `Expression` admits a leading `Additive` (`grammar.pegjs:17`, `:89`) — so `<token> - 2` becomes `- 2` and preserves the total the retired substitution produced, where dropping the operator too would silently double the modifier.
The word-boundary match leaves a hypothetical `@craftingmodifier` untouched.
2. **Salvage and gathering are swept DEFENSIVELY.** Neither ever authored the placeholder and neither passes a modifier context to its runner, so stripping changes no total there — but an imported bundle can carry one, a survivor would be stripped by the runtime shim anyway, and leaving it on disk would only mislead a GM reading the field.
3. **A placement that is not TOP-LEVEL ADDITIVE is left UNTOUCHED on disk and REPORTED.**
A placement is **ADDITIVE** — and therefore liftable out of the formula and re-appended as a trailing term — IFF all FOUR hold: it sits at **bracket depth 0**; the run of additive operators immediately before it is **at most one**; that run is **empty only when the placeholder is LEADING**, so the nearest non-whitespace character BEFORE it is **absent or a single `+`/`-`**; and the nearest non-whitespace character AFTER it is **absent or `+`/`-`**.
The predecessor clause is not a restatement of the run-length one and omitting it made this predicate FALSE: `1d20 * @craftingmod` has an EMPTY additive run before the placeholder (`*` is not an additive operator), so a three-clause reading calls it ADDITIVE — two lines from where its dangling residue is named as refused.
An empty run after a preceding term means that term binds the placeholder multiplicatively or opens a group.
**Every other placement is REFUSED**, including an additive placement NESTED inside a parenthetical, a function argument, a pool or a dice count.
The reason is ARITHMETIC, not syntax, and stating it as syntax was wrong: the appended `+ N[Modifiers]` term lands at the END of the WHOLE formula, so lifting the placeholder out is sound only where the two positions are interchangeable.
Some refused residues do fail to parse (a dangling `1d20 *`, an empty `()`), but others parse perfectly and are simply WRONG — `(1d20 + @craftingmod) * 2` strips to `(1d20 ) * 2`, halving a modifier that was being scaled, and `(2 + @craftingmod + 4) * 3` goes from 27 to 21 at a scalar of 3 with no notice at all.
The interior cases are why the test is a depth scan rather than an inspection of the two adjacent characters: an interior placement has `+` on both sides and no adjacent bracket to notice.
The multiplicative, function-argument, dice-count and lone-parenthetical contexts named in earlier drafts are EXAMPLES of this predicate, not the rule itself.
Some of those residues throw in the dice grammar, but **`max(, 2)` does not**: `FunctionTerm`'s head is `Expression?`, so it parses with ZERO argument terms, `Math.max()` yields `-Infinity`, and `Roll#total`'s `Number(this._total) || 0` lets that through — so `Roll.validate` ACCEPTS it and a rule that guessed would hand that world a permanent, silent automatic failure on every craft.
A **structural** residue check runs before any dice engine is consulted, so a residue that ends in a binary operator is refused on this path too; the migration passes no engine, so that check is the only guard on what it writes.
The decision is therefore POSITIONAL and STRUCTURAL, and it is ONE decider — `planRetiredPlaceholderStrip` — shared by the migration, the runtime shim and the Checks Validation tab, so no two of them can disagree about a placement.
It is not the placement classifier alone: `describeRetiredModifierPlaceholder` answers only the first half (is this placement additive), and a formula such as `1d20 - @craftingmod -` or `@craftingmod +` is ADDITIVE by that classifier yet REFUSED by the decider, because its residue would be structurally incomplete.
A surface that asked the classifier where usability was decided by the decider would give the GM the opposite instruction on exactly those formulas.
The shim answers `''` for a refused formula so the usability readers report `noFormula`, and the migration's job is to TELL THE GM rather than to repair.
4. **TWO BEHAVIOUR CHANGES are recorded here as behaviour changes, not no-ops.**
   - **The inert go live.** A system with an authored catalogue whose active check formula never spent the placeholder was INERT — that is exactly why the `noPlaceholder` inert cause and its two notice surfaces existed.
After this migration every such world starts adding those modifiers to every crafting roll.
   - **Sign inversion and multiple-occurrence collapse.** The retired `substituteCraftingModifier` substituted `(${value})`, parenthesised precisely so a negative stayed valid arithmetic, so `1d20 - @craftingmod` rolled `1d20 - (3)`.
The same world now rolls `1d20 + 3[Modifiers]`: −3 becomes +3, a 2×scalar swing in the crafter's favour.
A formula carrying the placeholder twice moves from double-counting to counting once.
5. **The migration counts and tells the GM.** Per system it counts formulas that were inert for want of the placeholder (scoped to the ACTIVE check slot, and gated on the RESOLVED ELIGIBLE SET being non-empty — `resolveEligibleModifierIds`, not merely a non-empty catalogue, because ids absent from the catalogue are dropped and a system whose set already resolves to nothing has had nothing start applying, so counting it would state a change that did not happen and prescribe a remedy already in force), formulas that placed it subtractively, formulas that carried it more than once, and formulas left UNTOUCHED — which is every formula the decider REFUSES, both the non-additive placements and the additive ones whose residue would be structurally incomplete.
Those counts ride a transient `data._retiredCraftingModCounts` field that `MigrationRunner.run()` captures and `delete`s before any settings write — a migration cannot add a summary key by returning it, because the pass loop spread-merges a returned value into the DATA payload — and reach the one-time GM notice channel in `src/bootstrap/migrations.js`, fired only when a count is non-zero and following the shape of the `0.6.0` catalyst and `0.9.0` realm notices.
The notice's COMPOSITION is not in `src/bootstrap/migrations.js`: `buildRetiredCraftingModNotice` (in the migration module, beside the counts it reports) owns the totals, the systems list, the clause selection, the join and the severity, and `src/bootstrap/migrations.js` keeps only the Foundry edge — the GM gate, the localizer, and which notification channel the composed severity selects.
The lift is not cosmetic: the notice's arithmetic is unit-tested where it lives, while the edge that dispatches it is covered by source-text greps, which can pin a dispatch but not a sum — three semantic mutations to that arithmetic survived a green suite while it lived inline.
The edge now sits in `src/bootstrap/migrations.js`, a module a unit test can import directly, so those greps (`tests/world-scope-gm-notice.test.js`) are a repointed residual rather than the only coverage reachable.
`_runMigrations` is gated on `game.users?.activeGM?.id !== game.user?.id`, so the notice is **primary-GM-only**: exactly one client in a multi-GM world posts it, and an assistant GM (who holds `isGM`) never does.
The toast carries the lead naming the affected systems and, only when a formula was left untouched, the warning that those checks will not roll until rewritten; every non-zero clause is in the console detail (§ Migration Notices).
**The remedy is spelled out in that console detail, and it names ONE action:** a GM who authored a catalogue and deliberately never spent the placeholder must CLEAR the Default modifiers set (`defaultModifierIds`) on those systems to preserve the previous total.
An earlier draft also offered "move to a rule whose set resolves to 0", which names no rule that does that — every combination rule reduces the same eligible set, so switching between them cannot zero it — and that clause is gone from both the notice copy and this entry.
6. **It does not seed a missing check block**, the same call the `1.20.0` and Progressive Reorder-Flag migrations make for the same reason: a block that does not exist carries no formula, so there is no storage churn to spend for zero observable change.
7. **Mutated setting key:** `craftingSystems`, and only it.
8. **Idempotent.** A second pass finds no placeholder and changes nothing, including on a formula left untouched for a non-additive placement — which is reported again, because it is still on disk exactly as authored, and rewritten never.
9. **The downgrade is DATA-lossless but BEHAVIOUR-lossy, and this is stated rather than glossed.** A world downgraded to `1.20.0` finds its formulas intact and its catalogue intact — nothing was deleted but a placeholder that release no longer needs — yet that build resolves check modifiers ONLY through the placeholder it now lacks, so they stop contributing to any roll until a GM types it back into each formula by hand.
No previous entry in this registry carries that shape of caveat, and it **must not** be described as "lands on that release's own schema".

**Mirrored on import.** `migrateExportPayload` applies the identical per-system transform (`applyRetireCraftingModToken`, shared with the settings-data migration, not a second implementation of it) to an imported bundle, branch-independently — it runs whether or not the payload's envelope `schemaVersion` needed upcasting, because the placeholder is an OLD field on a CURRENT schema version and its presence is orthogonal to the envelope version.
The per-system counts are discarded there on purpose: the GM notice reports what a WORLD migration changed under the GM's feet, whereas an import is an act the GM just performed against a bundle they chose.

**The runtime shim is the fail-safe, not a second migration.** `stripRetiredModifierPlaceholder` (`src/utils/craftingCheckExpression.js`) removes any placeholder that survives — hand-edited, imported, or seeded by a fixture — at the head of `evaluateCheckRoll` and `resolveCheckFormulaDisplay`, and inside `resolveActiveCraftingCheckFormula` and `resolveSalvageCheck` BEFORE their emptiness test.
Its rule is normative in `resolution-modes/spec.md` §Check Source.

### System Check-Modifier Catalogue Migration (`1.22.0`, `downgradeTo: '1.21.0'`, pure, clone-first, idempotent)

This migration lifts the check-modifier catalogue out of `craftingCheck` and up to the system, so salvage and gathering can select over the same entries, and renames the `byRecipe` combination rule to its activity-independent name `bySubject`.
The `1.22.0` settings-data migration (`src/migration/migrateSystemCheckModifierCatalogue.js`) reads and returns the `craftingSystems` payload as pure, clone-first data — it mutates only its own clones, never the runner's payload — and throws no `FatalMigrationError`.

1. **It moves an ARRAY-valued `craftingCheck.checkModifiers` to `CraftingSystem.checkModifiers` and deletes the old key.** The old key is deleted rather than aliased, so there is exactly one location and nothing to keep in sync.
   The deletion is **conditional on the legacy value being an `Array`**, and deliberately so: a non-array value there is not a catalogue, so moving it is impossible and deleting it would be a REPAIR — this migration destroying data it has decided it cannot read, on the one code path where the GM has no surviving copy.
   It is left exactly as authored instead, which also keeps the migration's no-throw guarantee resting on one rule ("a malformed system or check is skipped rather than repaired — normalization is the normalizer's job") rather than on an exception to it.
2. **The move is GUARDED.** An authored system-level catalogue always wins and is never clobbered; an array-valued legacy key is still deleted, so a half-migrated system converges rather than carrying two catalogues that could disagree.
   **A skipped non-array legacy value converges too, by a different route:** `_normalizeCraftingCheck` is an allowlist rebuild that no longer emits `checkModifiers` at all, so the residue is dropped the next time that system is saved, and nothing reads it in the meantime.
   Convergence therefore does not depend on this migration deleting it.
   The guard is also what makes the migration idempotent without relying on the version gate, and the View Lab depends on it directly: the lab boots the real runner over fixtures that seed no `migrationVersion`, so every migration runs on every lab build, and `tests/view-lab/world/labContent.js` deliberately GOES ON authoring its catalogue at the OLD location so the lab build IS a live exercise of this transform and its frames render post-migration data.
3. **It rewrites `craftingCheck.defaultModifierPolicy === 'byRecipe'` to `'bySubject'`**, independently of the move — a system may carry the rule with no catalogue at all, and the token must still stop being re-emitted.
   `normalizeModifierPolicy` accepts `byRecipe` as a never-re-emitted READ alias, so a world that somehow misses this migration still behaves correctly; rewriting it here is what stops the alias becoming permanent.
4. **It deliberately seeds NOTHING onto a salvage or gathering check that has no block**, matching the no-storage-churn decisions `migrateMaxModifierPicks` and the *Progressive Reorder-Flag Retirement Migration* already record: an absent selection normalizes to `addAll` with an empty id set, which resolves to a scalar of 0 and appends no term.
5. **The per-system transform is SHARED with the export-payload upcast** (`applySystemCheckModifierCatalogue`), not reimplemented; `migrateExportPayload` applies it branch-independently, and AFTER the `1.21.0` transform, whose inert count reads the catalogue at its pre-move location.
6. **Mutated setting key:** `craftingSystems`, and only it.
7. **The runner's ordering is load-bearing and stated, not assumed.** `_runMigrations()` runs before any manager loads persisted data (`src/bootstrap/composeServices.js` orders the phases; the pass itself is `src/bootstrap/migrations.js`) and is gated to the primary GM.
   `_normalizeCraftingCheck` is an ALLOWLIST REBUILD that no longer emits `checkModifiers`, so had any save run first, the catalogue would have been DELETED rather than relocated — silently, with no error and no recoverable copy.
8. **The downgrade LOSES the catalogue.** `1.21.0`'s `_normalizeCheckModifierConfig` is an allowlist that never saw a system-level `checkModifiers`, so a downgraded world drops it on the first read and every check modifier stops contributing to every roll until a GM re-authors it.
   It is **the first entry in this registry whose downgrade is not lossless**, and the warning is carried in the registry entry's **`label` STRING** — the one string a GM ever reads about this migration, rendered by `migrationRecoveryPrompt` beside the very Downgrade button it is about.
   A source comment would state the same fact to the wrong reader at the wrong moment.
9. **A world upgraded but not yet re-saved has a stated GAP, and it is ACCEPTED rather than closed.** The migration is GM-gated and runs at init, so a PLAYER who loads the world before the primary GM's pass reads a system whose catalogue still sits at `craftingCheck.checkModifiers`; `buildCheckModifierContext` reads only `system.modifiers`, so that client resolves a scalar of `0` and appends no term.
   There is deliberately NO runtime read alias for the old location, and the properties that make that acceptable are stated rather than assumed: the state **cannot be persisted** (a player writes no system settings), it **self-heals** the moment the GM's migration lands and `updateSetting` propagates, and it is **the same shape every earlier RELOCATING migration in this registry has** — none of them carries a read alias either.
   It is deliberately **asymmetric with `1.21.0`**, which DOES carry a runtime backstop (`stripRetiredModifierPlaceholder`), and the asymmetry is the point: an unstripped `@craftingmod` makes a formula fail to roll AT ALL and is reachable from hand-edits, imports and fixtures that no migration ever sees, whereas an unrelocated catalogue only under-applies a bonus and is reachable only in the window before one GM-gated pass.

### Unified Modifier Library Migration (`1.23.0`, `downgradeTo: '1.22.0'`, pure, clone-first, idempotent)

This migration merges the TWO modifier libraries a crafting system authored into one.
`CraftingSystem.checkModifiers` (put there by `1.22.0`) and `gatheringConfig.systems[systemId].characterModifiers` differed only in which optional fields each consumer honoured, and nothing in the domain distinguished them — "a named actor-driven expression" is one concept — so authoring it twice let a GM define Medicine as two unrelated records that could silently disagree.
The `1.23.0` settings-data migration (`src/migration/migrateUnifyModifierLibraries.js`) reads and returns the `craftingSystems` and `gatheringConfig` payloads as pure, clone-first data — it mutates only its own clones, never the runner's payload — and throws no `FatalMigrationError`.

**It is a NEW forward migration, not an amendment to `1.22.0`.** `1.22.0` is released and may already have run in a GM's world, so rewriting it would leave `migrationVersion` at `1.22.0` with the OLD transform applied and the new one unreachable.

1. **It merges both libraries into `CraftingSystem.modifiers` and deletes BOTH old keys**, in ONE order: check entries first in their authored order, then gathering entries in theirs.
   The check library's order was already meaningful to a rolled check, and appending is the only merge that preserves both source orders.
2. **AN ID AUTHORED IN BOTH LIBRARIES IS RESOLVED DETERMINISTICALLY, never by last-write-wins.**
   The CHECK entry keeps the id; the colliding gathering entry is re-keyed to `<id>-gathering`, then `<id>-gathering-2`, `-3`, … until one is free.
   The rule is **"rename the side whose every reference is in scope"**, which is a fact about the data rather than a preference between the two libraries: the gathering library's ids are referenced only from `tasks[].dropRows[].characterModifiers[]`, `tasks[].staminaCostModifiers[]` and `events[].characterModifiers[]` — all inside the same `gatheringConfig` block this migration is already rewriting, so renaming it is a CLOSED rewrite — while the check library's ids are referenced from `Recipe.craftingModifier.modifierIds` in the separate `recipes` world setting, which this migration never sees.
   The suffix search reads only the set of ids already taken, and entries are visited in their authored array order, so the output is a pure function of the input: re-running on the same world yields the same ids, and two GMs upgrading the same world land in the same place.
3. **EVERY reference to a re-keyed entry is rewritten in the same pass.** A rename with a missed reference site is not a partial success — the row would name an id the library no longer carries, and the gathering runtime reports that as a misconfigured attempt.
4. **The per-system collision COUNT is reported to the GM** through the transient `_unifiedModifierCollisions` field, which the runner captures for the one-time notice and strips before persisting.
   A re-key is a visible rename in the authoring surface, so the GM is told which systems it happened in rather than discovering it.
   A clean merge is silent.
5. **A malformed legacy value is SKIPPED, not deleted**, the same call `1.22.0` makes and for the same reason: deleting a value the migration has decided it cannot read is a REPAIR, on the one code path where the GM has no surviving copy.
   The allowlist rebuilds drop the residue on the next save anyway.
6. **The merge is GUARDED.** An authored `CraftingSystem.modifiers` always wins and is never clobbered; the legacy keys are still retired, so a half-migrated system converges rather than carrying libraries that could disagree.
   That is what makes the migration idempotent without relying on the version gate, and the View Lab depends on it directly: `tests/view-lab/world/labContent.js` deliberately goes on authoring BOTH libraries at their pre-migration locations — including a real id collision — so every lab build is a live exercise of this transform.
7. **It seeds NOTHING onto a system carrying neither library**, matching the no-storage-churn decisions `1.22.0` and `migrateMaxModifierPicks` already record.
8. **The per-system transform is SHARED with the export-payload upcast** (`applyUnifiedModifierLibrary`), not reimplemented; `migrateExportPayload` applies it branch-independently and AFTER `applySystemCheckModifierCatalogue`.
   That order is **observable, not merely symmetrical**: a pre-`1.22.0` bundle carries its catalogue at `craftingCheck.checkModifiers` and this transform reads only the system-level key, so running it first would merge an empty catalogue and then retire it, silently dropping every check modifier in the bundle.
9. **Mutated setting keys:** `craftingSystems` and `gatheringConfig`.
10. **The runner's ordering is load-bearing and stated, not assumed.** `_runMigrations()` runs before any manager loads persisted data (`src/bootstrap/composeServices.js` orders the phases; the pass itself is `src/bootstrap/migrations.js`) and is gated to the primary GM.
    Both `CraftingSystemManager._normalizeModifierLibrary` and the gathering config normalizer are ALLOWLIST REBUILDS that no longer emit the old keys, so had any save run first, BOTH libraries would have been DELETED rather than merged — silently, with no error and no recoverable copy.
11. **The downgrade LOSES BOTH libraries**, and is declared `downgradeLosesData: true` with the loss named in the registry entry's **`label` STRING** — the one string a GM ever reads about this migration, rendered by `migrationRecoveryPrompt` beside the very Downgrade button it is about.
    `1.22.0`'s normalizers are allowlists that never saw `CraftingSystem.modifiers`, so a downgraded world drops the merged library on the first read: every check modifier stops contributing to every roll AND every gathering drop row, event and stamina cost loses the entry it references.
    That is strictly more loss than `1.22.0`'s own lossy downgrade, which is why it is declared and named again rather than inherited.
12. **The pre-save window is the same ACCEPTED gap `1.22.0` records**, with the same properties: a player loading the world before the primary GM's pass reads a system whose libraries still sit at their old keys, resolves a check-modifier scalar of `0`, and reports a gathering drop-row reference as missing; the state cannot be persisted by a player, self-heals when the GM's pass lands, and carries no runtime read alias for exactly the reasons `1.22.0` states.

### Failure-Result Policy Seed Migration (`1.25.0`, `downgradeTo: '1.24.0'`, pure, clone-first, idempotent)

This migration gives every activity check a `failureResultPolicy` whose normalize-on-read default is `perRecord` — a value that PERMITS a failed check to produce an authored failure result.
The `1.25.0` settings-data migration (`src/migration/migrateSeedFailureResultPolicy.js`) writes `failureResultPolicy: 'never'` onto every `craftingCheck`, `salvageCraftingCheck` and `gatheringCraftingCheck` block that already exists on disk.

1. **Its entire purpose is that NO UPGRADED WORLD CHANGES BEHAVIOUR**, and the hazard is concrete rather than theoretical.
   A salvage component may legally persist a reserved `role: 'failure'` result group carrying results — `_normalizeSalvage` tolerates one whenever the Simple salvage check has an authored roll formula — and before the failure-result policy existed it awarded **nothing**, in every world, always.
   Without the seed, the upgrade would silently turn it on and every failed salvage would start handing out loot the GM authored for a capability that did not exist.
   Only NEWLY-CREATED systems get the `perRecord` default; the GM opts in deliberately, per activity, per system.
2. **It seeds NOTHING onto a check block that does not exist**, matching the no-storage-churn decisions `migrateMaxModifierPicks`, `migrateRetireProgressiveAllowPlayerReorder` and the `1.22.0` catalogue migration already record.
   An absent block has no authored failure output to award and no surface to observe the policy on; it picks up the read-time default the first time the GM authors that check, which is a system they are creating rather than one they are upgrading.
3. **An already-present value always wins**, and the guard is key PRESENCE rather than validity: deciding the absent case is this migration's only job, so a value this build would normalize away is still not overwritten.
   That is what makes it idempotent without relying on the version gate, and the View Lab depends on it directly — it boots the real runner over its fixtures with no `migrationVersion`, so every migration runs on every lab build.
4. **The per-system transform is SHARED with the export-payload upcast** (`applySeededFailureResultPolicy`), applied branch-independently, so an imported bundle lands exactly where a migrated world does — and a bundle written by a build from after this migration already carries an authored policy, which the guard above is what stops a round trip from resetting.
5. **It reports nothing and therefore adds no key to the runner's three return literals.** Unlike `1.21.0` it needs no GM notice, because its entire observable effect is that nothing observable changes.
6. **Mutated setting key:** `craftingSystems`, and only it.
7. **The runner's before-any-load ordering is load-bearing**, as it is for `1.22.0` and `1.23.0`: all three check normalizers are ALLOWLIST REBUILDS, so a save running first would emit the `perRecord` default onto every check — and this migration would then correctly decline to overwrite it, permanently locking in the very behaviour change it exists to prevent.
8. **The downgrade is CLEAN, and is deliberately NOT declared `downgradeLosesData`.**
   `1.24.0`'s normalizers do not emit `failureResultPolicy`, so the key is dropped on the next save — and since that release has no failure-result capability at all, nothing changes behaviourally.
   It is the first entry since `1.21.0` of which that is true, and the rule `1.22.0` established is about naming a REAL loss in the label rather than about every entry claiming one.

### Currency World-Scope Migration (`1.26.0`, `downgradeTo: '1.25.0'`, pure, non-mutating, idempotent)

This migration moves the whole currency configuration — the coin ladder, the spend strategy, the selected provider and the GM macro set — off every crafting system's `requirements.currency` block and into the `currencyConfig` WORLD setting, leaving each system only `requirements.currency.enabled`.
The `1.26.0` settings-data migration (`src/migration/migrateCurrencyToWorldScope.js`) reads the `craftingSystems` and `currencyConfig` payloads and returns both; it mutates neither input, and it throws no `FatalMigrationError` — every level is guarded, and a malformed system, requirements block or unit is SKIPPED rather than repaired, because repair is the normalizer's job.

1. **Without it, every upgraded world silently loses its currency**, which is why it is not optional cleanup.
   The reader (`getCurrencyRequirementConfig`) no longer looks at the system block at all, so an unmigrated world would present an empty ladder and every authored currency cost would stop resolving.
2. **Units are UNION-MERGED across every system, keyed by unit `id`, first system wins a collision.**
   The union is not arbitrary: recipe currency options (`match.unit`) and salvage currency requirements store unit **ids**, so a dropped unit orphans every reference to it and taking the union preserves the most references.
   Keying by `id` rather than by label is what makes the merge reference-preserving at all.
   On an id collision the earlier system's definition wins, because choosing either is arbitrary and "first" is at least deterministic and order-stable across re-runs.
3. **The scalars cannot be unioned, so they are ADOPTED from the first system that had currency ENABLED.**
   A system with currency switched off never configured `spendStrategy` / `providerId` / `macros` deliberately, so preferring an enabled system's choice is the one signal available.
   If no system has currency enabled, the first system carrying any currency block supplies them, so a world where every system is switched off still keeps the strategy its GM configured rather than reverting to `actorProperty`; failing that, the normalizer's defaults apply.
   The legacy `provider` / `systemAdapter` / `inventoryMode` inputs are carried across verbatim rather than resolved here, because the shared normalizer (`normalizeWorldCurrencyConfig`) already knows how to map them forward.
4. **It is genuinely lossy when two systems disagree, and the label says so.**
   Only one strategy, provider and macro set survives, so the registry entry's **`label` STRING** — the one string a GM ever reads about this migration — names that outcome and tells them to check World > Currency afterwards.
5. **Every system's block is rewritten to `{ enabled }`, with no guard of its own.**
   That leg needs none, because it is already idempotent: a system reduced to `{ enabled }` has nothing left to strip, and the transform returns such a system BY REFERENCE rather than rebuilding an equal copy, so the runner's per-setting change detection stays honest.
6. **The world-config leg IS guarded, and the guard is load-bearing.**
   Once the world ladder carries units it is authoritative and is never re-merged, because a second pass must not re-impose stale system blocks over a ladder the GM has since edited — they may have deliberately deleted a unit.
7. **It seeds NOTHING onto a world that never used currency**, matching the no-storage-churn decisions `migrateMaxModifierPicks`, `1.22.0` and `1.25.0` already record.
   When there was nothing to lift the migration returns the ORIGINAL stored object rather than a freshly-built `{ units: [] }`, because the runner detects change by JSON comparison and emitting the latter over a stored `{}` would register as a change and write the setting in every world that has never used currency — churn showing up as an unexplained write in an otherwise no-op upgrade.
8. **The runner's before-any-load ordering is load-bearing**, and more sharply here than for `1.22.0`, `1.23.0` or `1.25.0`.
   `CraftingSystemManager._normalizeCurrencyConfig` is now an ALLOWLIST REBUILD emitting `{ enabled }` and nothing else, so had any system save run before the pass, the ladder, strategy, provider and macros would have been DELETED rather than lifted — silently, with no error and no recoverable copy.
9. **The transforms are SHARED with the export-payload upcast** (`buildWorldCurrencyConfig` and `stripSystemCurrencyConfig`), not reimplemented; `migrateExportPayload` applies them branch-independently.
   An export carries one system, so the union degenerates there to that system's own ladder — but it is the same function, so a world upgrade and an imported bundle cannot drift on how a unit is carried across.
10. **Mutated setting keys:** `currencyConfig` (created) and `craftingSystems` (shrunk).
    This is the migration that took the runner's payload from five settings to six; `currencyConfig` is read, snapshotted, passed, change-detected and written back exactly like the five that preceded it.
11. **The `currencyConfig` writeback MUST precede the `craftingSystems` writeback**, and the ordering is load-bearing in the same way requirement 8's is.
    Systems are the SOURCE of the lift and `currencyConfig` is the DESTINATION, and a rejected leg abandons every leg after it.
    Write the source first and a tear between the two destroys the configuration irrecoverably: `migrationVersion` stays behind, the re-run finds systems already reduced to `{ enabled }`, `buildWorldCurrencyConfig` lifts nothing, and requirement 7's no-churn guard correctly declines to write — so the ladder, strategy, provider and macros are gone with no error and no recoverable copy.
    Writing the destination first makes the identical tear fully recoverable, because the re-run finds a populated world ladder, requirement 6's guard keeps it, and the shrink it re-applies is idempotent by construction.
12. **The downgrade is NOT lossless**, and is declared `downgradeLosesData: true` with the loss named in the `label` string beside the very Downgrade button it is about.
    `1.25.0` reads currency only from the crafting system, so a downgraded world would find no configuration at all and every authored currency cost would stop resolving until the GM re-authored it per system.
    A GM who downgrades, re-authors per system, and then upgrades AGAIN does not get a second lift: `migrationVersion` is already `1.26.0`, so the pass does not re-run, and `CraftingSystemManager._normalizeCurrencyConfig`'s allowlist rebuild discards the re-authored ladder on that system's next save.
    The re-upgrade path is therefore re-authoring at World > Currency, not re-authoring per system.

### Travel World-Scope Migration (`1.27.0`, `downgradeTo: '1.26.0'`, pure, non-mutating, idempotent)

This migration moves the whole travel configuration — the realm library, the reveal mode, the modifier visibility and the Foundry Scene Region links nested inside each realm as `sceneMappings[]` — off every crafting system and into the `travelConfig` WORLD setting, leaving each system only `gatheringRealmSettings.enabled`.
It also collapses each party's per-system realm override into one.
The `1.27.0` settings-data migration (`src/migration/migrateTravelToWorldScope.js`) reads the `craftingSystems`, `gatheringParties` and `travelConfig` payloads and returns all three; it mutates none of them, and it throws no `FatalMigrationError` — every level is guarded, and a malformed system, party or realm is SKIPPED rather than repaired, because repair is the normalizer's job.

1. **Without it, every upgraded world silently loses its realms**, which is why it is not optional cleanup.
   No reader looks at the system block any more, so an unmigrated world would present an empty library, every environment's realm gating would stop resolving, and every Scene Region link would be gone.
2. **Realms are UNION-MERGED across every system, keyed by realm `id`, first system wins a collision.**
   The union is not arbitrary: environments (`includedRealmIds` / `excludedRealmIds`), party overrides and actor discovery flags all store realm **ids**, so a dropped realm orphans every reference to it and taking the union preserves the most references.
   Keying by `id` rather than by name is what makes the merge reference-preserving at all, and is why two systems that both authored "Northreach Vale" keep both records rather than being silently fused.
3. **A collision is REPORTED, never re-keyed.**
   Ids are `randomID()`, so a collision can only arise from a hand edit or a copy-import that skipped id rebinding — but re-keying the loser would orphan every reference to it, which is the precise harm requirement 2 exists to prevent, so the first wins and the discarded copy is reported.
4. **The scalars cannot be unioned, so they are ADOPTED from the first system that had travel ENABLED.**
   A system with the toggle off never configured `revealMode` / `modifierVisibility` deliberately, so preferring an enabled system's choice is the one signal available.
   If no system has travel enabled, the first system carrying any settings block supplies them, so a world where every system is switched off still keeps the reveal mode its GM configured rather than silently reverting to `manual` — which would start hiding realm names from players with no error anywhere.
5. **Parties collapse to ONE override, keeping the entry with the highest `updatedAt`.**
   A party is one set of tokens standing in one place, so a per-system map modelled it as being in several places at once.
   Unlike `1.26.0`, which had to settle for "first wins because picking either is arbitrary", there is a real signal here: the most recent entry is the GM's latest statement of where the party is.
   A `mode: "none"` entry records that the GM CLEARED the override for one system, which is not a statement about where the party is, so a real manual placement outranks a cleared one however recently it was cleared.
6. **Environments are deliberately untouched.**
   Under first-wins every realm id survives, so `includedRealmIds` / `excludedRealmIds` need no rewrite and adding one would be pure churn.
   One consequence is worth naming: an environment citing a realm that belonged to a DIFFERENT system was previously invalid-but-inert, because validation ran only at save boundaries and only against the owning system.
   It becomes valid and live, so it starts gating.
   That is reachable only by hand edit or copy-import, but it is a real behaviour change on upgrade.
7. **Every system's block is rewritten to `{ enabled }`, with no guard of its own.**
   That leg needs none, because it is already idempotent: a system reduced to `{ enabled }` has nothing left to strip, and the transform returns such a system BY REFERENCE rather than rebuilding an equal copy, so the runner's per-setting change detection stays honest.
   The legacy pre-`1.1.0` `gatheringRegions` and `gatheringRegionSettings` keys are dropped by the same leg, so they cannot resurrect the library.
8. **The world-config leg IS guarded, and the guard is load-bearing.**
   Once the world library carries realms it is authoritative and is never re-merged, because a second pass must not re-impose stale system blocks over a library the GM has since edited — they may have deliberately deleted a realm.
   This is reachable in normal use: a legacy export re-imported over an already-migrated world resets the systems, because the import path does not re-run migrations inline.
9. **It seeds NOTHING onto a world that never used travel**, matching the no-storage-churn decisions `migrateMaxModifierPicks`, `1.22.0`, `1.25.0` and `1.26.0` already record.
   When there was nothing to lift the migration returns the ORIGINAL stored object rather than a freshly-built `{ realms: [] }`, because the runner detects change by JSON comparison and emitting the latter over a stored `{}` would register as a change and write the setting in every world that has never used travel.
10. **The runner's before-any-load ordering is load-bearing**, in the same way requirement 8 of `1.26.0` is, and with more to lose.
    `CraftingSystemManager._normalizeSystem` is an ALLOWLIST REBUILD that no longer emits `gatheringRealms` at all, so had any system save run before the pass, the whole library AND every `sceneMappings` entry would have been DELETED rather than lifted — silently, with no error and no recoverable copy.
    This is also why the change lands as one atomic commit: the normalizer change and the migration cannot be separated by even one release.
11. **The transforms are SHARED with the export-payload upcast** (`buildWorldTravelConfig` and `stripSystemTravelConfig`), not reimplemented; `migrateExportPayload` applies them branch-independently.
    An export carries one system, so the union degenerates there to that system's own library — but it is the same function, so a world upgrade and an imported bundle cannot drift on how a realm is carried across.
12. **The actor discovery flag CANNOT be migrated here, and the reason is structural rather than a choice.**
    The runner reaches two corpora and four world settings and has no actor access at all, so `flags.fabricate.discoveredGatheringRealms` is re-keyed LAZILY on read instead.
    That is the same mechanism the `1.1.0` region-to-realm rename used, and it is specified in `data-models` (*Discovered Gathering Realms Flag*).
13. **Mutated setting keys:** `travelConfig` (created), `craftingSystems` (shrunk) and `gatheringParties` (overrides collapsed).
    This is the migration that took the runner's payload from six settings to seven; `travelConfig` is read, snapshotted, passed, change-detected and written back exactly like the six that preceded it.
14. **The `travelConfig` writeback MUST precede the `craftingSystems` writeback**, and the ordering is load-bearing in the same way requirement 11 of `1.26.0` is.
    Systems are the SOURCE of the lift and `travelConfig` is the DESTINATION, and a rejected leg abandons every leg after it.
    Write the source first and a tear between the two destroys the configuration irrecoverably: `migrationVersion` stays behind, the re-run finds systems already reduced to `{ enabled }`, `buildWorldTravelConfig` lifts nothing, and requirement 9's no-churn guard correctly declines to write — so the library and every Scene Region link are gone with no error and no recoverable copy.
    Writing the destination first makes the identical tear fully recoverable, because the re-run finds a populated world library, requirement 8's guard keeps it, and the shrink it re-applies is idempotent by construction.
15. **Each of those four legs is mutation-checked** — suppressing the payload read, the writeback, the writeback ORDER, or requirement 8's idempotence guard must each turn a test red.
    A silent leg is the failure mode that destroys worlds, and it is not detectable by a green suite that never exercised the leg at all.
16. **The downgrade is NOT lossless**, and is declared `downgradeLosesData: true` with the loss named in the `label` string beside the very Downgrade button it is about.
    `1.26.0` reads realms only from the crafting system, so a downgraded world would find no library at all, every environment's realm gating would stop resolving, and every Scene Region link would need re-authoring per system.
    A GM who downgrades, re-authors per system, and then upgrades AGAIN does not get a second lift: `migrationVersion` is already `1.27.0`, so the pass does not re-run, and the allowlist rebuild discards the re-authored library on that system's next save.
    The re-upgrade path is therefore re-authoring at World > Realms & travel, not re-authoring per system.

### Character Libraries World-Scope Migration (`1.28.0`, `downgradeTo: '1.27.0'`, pure, non-mutating, idempotent)

This migration moves BOTH character libraries — the character-prerequisite library (`characterPrerequisites`) and the modifier library (`modifiers`) — off every crafting system and into the `characterLibraries` WORLD setting.
Unlike `1.26.0` and `1.27.0`, NOTHING stays on the crafting system: there is no participation flag, because an unreferenced entry already costs nothing and there is no meaningful "off" state to model.
The `1.28.0` settings-data migration (`src/migration/migrateCharacterLibrariesToWorldScope.js`) reads the `craftingSystems` and `characterLibraries` payloads and returns both; it mutates neither input, and it throws no `FatalMigrationError` — every level is guarded, and a malformed system or entry is SKIPPED rather than repaired, because repair is the normalizer's job.

1. **Without it the move is incomplete rather than broken, which is what distinguishes this pass from `1.26.0` and `1.27.0`.**
   The runtime readers resolve the UNION of the world library and a system's own surviving legacy copy (`data-models` -> CharacterLibraries requirement 9), so an unmigrated world still resolves every reference.
   What it does NOT have is one library: the GM would be editing a world pool no crafting system had contributed to, so the migration is what actually completes the move.
2. **Entries are UNION-MERGED across every system, keyed by entry `id`, first system wins a collision — and the union is PER LIBRARY, never across both.**
   Books and scrolls, tool requirement gates, complications, recipes, components, gathering tasks, drop rows, events and stamina costs all store ids, so a dropped entry orphans every reference to it and taking the union preserves the most references.
   Keying by `id` rather than by label is what makes the merge reference-preserving at all.
3. **COLLISIONS ARE THE NORMAL CASE HERE, and that changes what the harm IS.**
   Preset ids are stable semantic slugs on both libraries — `smithsTools`, `proficientArcana`, `expertCrafter`; `strength`, `perception`, `survival` — and presets are explicitly editable once seeded, so a GM who seeded presets into two systems collides on every seeded entry.
   Elsewhere a bad merge orphans a reference, which is visible; here the reference still RESOLVES, to a different rule.
   If system B edited its `smithsTools` to require rank 2 and system A's copy wins, system B's books silently start gating at the easier threshold, with no error and nothing on screen to notice.
4. **A collision is REPORTED, never re-keyed, and only a CONTENT-DIFFERING collision is reported.**
   Re-keying the loser would orphan every reference to it, which is the precise harm requirement 2 exists to prevent.
   Two systems seeded from the same preset bundle collide on every entry while agreeing exactly about what each one means, and reporting those would bury the one collision that changed a rule under dozens that changed nothing.
   Sameness is judged on the NORMALIZED entry, through each library's own normalizer, so a difference in key order or in an absent-versus-undefined bound is not mistaken for a disagreement.
   The report rides the payload as a transient `_characterLibraryCollisions` key, is normalized to a fixed `{ library, entryId, keptFrom, discardedFrom }` shape by the runner, and is STRIPPED before persistence so the diagnostic never reaches the setting.
5. **The idempotence guard is a TWO-LIST DISJUNCTION, and so is the lifted-anything predicate.**
   Either populated library proves the lift already ran, so a world whose GM authored only modifiers is not re-merged on every boot and a second pass never re-imposes stale system blocks over a library the GM has since edited — they may have deliberately deleted an entry.
   Symmetrically, the pass returns the ORIGINAL stored object when there was nothing to lift, because a freshly-built `{ characterPrerequisites: [], modifiers: [] }` over a stored `{}` registers as a change under the runner's JSON comparison and would write the setting in every world on upgrade, matching the no-storage-churn decisions `1.22.0`, `1.25.0`, `1.26.0` and `1.27.0` already record.
6. **Every system's copy is stripped unconditionally, and an ALREADY-STRIPPED system is returned BY REFERENCE.**
   The strip needs no guard of its own because it is already idempotent, but the reference identity is load-bearing: the runner detects change by JSON comparison over the whole corpus, so rebuilding every system into an equal copy would report the crafting systems as changed in every upgraded world and rewrite the entire corpus for nothing.
7. **The runner's before-any-load ordering is load-bearing**, in the same way requirement 8 of `1.26.0` and requirement 10 of `1.27.0` are.
   `_normalizeSystem` is an ALLOWLIST REBUILD that no longer emits either key, so a system save running before the pass would DELETE both libraries rather than lift them.
   This is why the normalizer change and the migration cannot be separated by even one release.
8. **The transforms are SHARED with the export-payload upcast** (`buildWorldCharacterLibraries` and `stripSystemCharacterLibraries`), not reimplemented; `migrateExportPayload` applies them branch-independently.
   An export carries one system, so the union across systems degenerates there to that system's own libraries — but it is the same function, so a world upgrade and an imported bundle cannot drift on how an entry is carried across.
   One system cannot collide with itself, so the export path discards the diagnostic rather than persisting it into an envelope no reader would consult.
9. **Mutated setting keys:** `characterLibraries` (created) and `craftingSystems` (shrunk).
   This is the migration that took the runner's payload from seven settings to eight; `characterLibraries` is read, snapshotted, passed, change-detected and written back exactly like the seven that preceded it, and omitting any one of those four threading points is silent — omit the read and the idempotence guard never sees the GM's edits, omit the snapshot and the setting is written on every boot.
10. **The `characterLibraries` writeback MUST precede the `craftingSystems` writeback**, and the ordering is load-bearing in the same way requirement 11 of `1.26.0` and requirement 14 of `1.27.0` are.
    Systems are the SOURCE of the lift and `characterLibraries` is the DESTINATION, and a rejected leg abandons every leg after it.
    Write the source first and a tear between the two destroys both libraries irrecoverably: `migrationVersion` stays behind, the re-run finds systems already stripped, the build lifts nothing, and requirement 5's no-churn guard correctly declines to write — so every prerequisite and every modifier in the world is gone with no error and no recoverable copy.
    Writing the destination first makes the identical tear fully recoverable, because the re-run finds a populated world library, requirement 5's guard keeps it, and the strip it re-applies is idempotent by construction.
11. **The pass is NOT what protects an unmigrated client**, and reading it as such is the mistake this requirement exists to foreclose.
    Migrations are primary-GM-gated, and a pass may DEFER or a preceding pass may ABORT while startup continues normally, so a player, an assistant GM holding `SETTINGS_MODIFY`, or the primary GM on a deferred pass all boot against an unmigrated setting.
    What protects them is the Valid Id Basis on the read and prune paths (`data-models` -> CharacterLibraries requirements 4 and 9), which is derived from the CORPUS and never from `migrationVersion` — gating on the migration version is forbidden outright by ### Valid Id Basis.
12. **The downgrade is NOT lossless**, and is declared `downgradeLosesData: true` with the loss named in the `label` string beside the very Downgrade button it is about.
    `1.27.0` reads both libraries only from the crafting system, so a downgraded world would find neither: every learning gate and every tool requirement would stop resolving, and every check modifier would contribute nothing until the GM re-authored them per system.
    A GM who downgrades, re-authors per system, and then upgrades AGAIN does not get a second lift: `migrationVersion` is already `1.28.0`, so the pass does not re-run, and the allowlist rebuild discards the re-authored libraries on that system's next save.
13. **The `label` string is the one string a GM ever reads about this migration**, so it names the collision outcome, tells them to check the two library editors afterwards, and says what the downgrade costs.

### Manual Composition Force-List Fold (`1.29.0`, `downgradeTo: '1.28.0'`, pure, copy-on-write, idempotent)

This migration gives every gathering environment ONE list that decides what it composes: force add becomes an override of AUTOMATIC mode's biome-and-danger filter — the only mode that has a filter to override — and MANUAL mode composes exactly the records the GM picked in `enabled*Ids`, matching or not (*gathering-and-harvesting* §12a, §12b).
Both halves of that rule move records, so the `1.29.0` settings-data migration (`src/migration/migrateManualCompositionForces.js`) exists to make sure none are lost: it reads the `environments` payload, folds and clears, and returns it.
It mutates no input, throws no `FatalMigrationError`, and skips a malformed environment rather than repairing it, because repair is the normalizer's job.

1. **The FOLD applies to `compositionMode === 'manual'` environments only.**
   Every id in `forcedTaskIds` is appended to `enabledTaskIds` and every id in `forcedEventIds` to `enabledEventIds`, de-duplicated by normalized id, existing entries left byte-identical and in place and new ids appended in the order the force list held them.
   `taskOrder` and `eventOrder` are DISPLAY order and are untouched, so composed order does not move.
   Without the fold those records would simply stop composing: force add RENDERED in manual mode until this change — the defect this fold repairs — so a real world holds manual environments whose entire composed set lives in a force list.
2. **The CLEAR applies to EVERY environment, manual and automatic alike.**
   Force add has never rendered in automatic mode in any released version (`09d8e5f1`, the environment editor's first commit, already gated those branches on the mode their own enclosing section excludes) and `setEnvironmentCompositionMode` clears nothing when a GM flips a mode, so an automatic force entry is residue from a manual editing session or from an imported bundle.
   It composed nothing before this migration and it must compose nothing after it, which is the ONLY thing keeping `docs/gathering/environments.md`'s documented guarantee true: switching from manual to automatic does not silently make force-added non-matching records available.
   Activating those entries instead would have been the reverse of a repair — it would make every world that ever edited an environment in manual mode gain composed records at upgrade, silently.
3. **NO ENVIRONMENT LOSES OR GAINS A COMPOSED RECORD**, which is the property the whole pass is shaped around and the one an acceptance test states directly.
   A manual environment composes the union of its prior picked and forced lists, which is what it composed before; an automatic environment composes what its filter and `disabled*Ids` already gave it; and a record disabled in the library never composed and still does not, because the library-enabled gate precedes both modes.
4. **The mode predicate is STRICT `=== 'manual'`**, matching `resolveGatheringCompositionMode` and the store's own gate.
   An absent, `undefined`, wrong-case (`'Manual'`, `'MANUAL'`) or garbage (`42`, `{}`) mode is automatic everywhere else in the module, so reading any of them as manual here would fold force entries into a list automatic mode ignores — a silent loss dressed as a rescue.
5. **A cleared list is a DELETED KEY, not `[]`.**
   `GatheringEnvironmentStore._normalizeEnvironment` emits `forced*Ids` only when it is non-empty, so absence is the shape the world's own next save produces; writing `[]` would invent a shape this module never writes for itself, and — because the runner detects change by `JSON.stringify` — would rewrite the whole environment list of every world that has no force lists at all.
   Both shapes exist in the wild regardless, and every consumer reads through `normalizeIdList` or `gatheringComposition`'s `idList`, which map an absent key and an empty array to the same `[]`.
6. **An already-empty force list is left exactly as found, key and all**, and its environment is returned BY REFERENCE and counts as unmigrated.
   The reference identity is load-bearing for the same reason it is in `1.28.0` requirement 6: the runner compares JSON over the whole corpus, so rebuilding every environment into an equal copy would report a change in every world and rewrite the corpus for nothing.
   An untouched corpus returns the INPUT ARRAY itself with `migratedCount` 0.
7. **Idempotence is proven twice**: the pure function re-run is byte-identical with `migratedCount` 0 because there is no force list left to find, AND the runner's version gate blocks re-entry.
   Neither depends on the other, which is what makes a regression in either one visible.
8. **The transform is SHARED with the export-payload upcast** (`applyManualCompositionForceFold`), not reimplemented, and `migrateExportPayload` applies it branch-independently, with the CLEAR keyed on the bundle's own `schemaVersion` (*import-export*).
   Import is a second ingress for the very records this pass rescues, because `importReferenceResolver` carries `forcedTaskIds` and `forcedEventIds` through import untouched; see *import-export*.
9. **Mutated setting keys:** `environments` (rewritten in place).
   The runner's payload does not grow: `environments` is already one of the settings it threads, so unlike `1.26.0`, `1.27.0` and `1.28.0` this pass adds no read, snapshot, pass or writeback point.
10. **The downgrade is NOT lossless**, and is declared `downgradeLosesData: true` with the literal string `DOWNGRADING IS NOT LOSSLESS` in the `label` beside the very Downgrade button it is about.
    `1.28.0` filters a manual environment by match and reads an empty force list, so after the fold every non-matching record this migration rescued vanishes from its environment again — exactly the records it rescued, and with no force list left to re-express them.
    The `enabled*Ids` entries themselves survive the downgrade; what is lost is their COMPOSITION, silently, because the old engine drops a picked record that no longer matches rather than reporting it.
11. **The `label` string is the one string a GM ever reads about this migration**, so it states the new rule in both modes, says the fold is what stops a manual environment composing nothing after the upgrade, says the clear is what keeps the manual-to-automatic guarantee, and names the downgrade cost.

### Equivalent World Essence Merge (`1.34.0`, `downgradeTo: '1.33.0'`, pure, non-mutating, idempotent)

This migration gives the world ONE record per essence BEHAVIOUR, repairing the duplication `1.30.0` left behind when it grouped essences by an id that is not the semantic key it was assumed to be.
The pass (`src/migration/mergeEquivalentWorldEssences.js`) merges world essences whose canonicalised `(name, macro, effectSource)` triples are equal, re-keys every reference to the ones it retires, and reports every group it merged, refused or declined.
It mutates no input, throws no `FatalMigrationError`, and returns the ORIGINAL object for any key it did not change.

1. **WHY IT IS A FOURTH PASS RATHER THAN A WIDER `1.30.0`.**
   § World-Scope Entity Migration requirement 1 grouped essences by trimmed `id` on the premise that an essence id is a stable semantic slug, and THAT PREMISE IS FALSE.
   An essence id was MINTED PER SYSTEM by one of two routes — `crypto.randomUUID()` in the system-side essence create, since removed, or a name-derived slug from `mintEssenceId` (`src/ui/svelte/apps/manager/scoped/essenceScoped.js`) — and `_normalizeEssenceDefinition` then lowercases and per-system-uniquifies whatever it finds (`src/systems/normalize/essences.js`).
   So two systems' equivalent essences share no id at all on the commonest authoring route, each was lifted to its OWN world essence, and the duplication is exactly what `1.30.0` left behind.
   `1.30.0`'s grouping, its id-claim ladder, its refusal fixed point and its donor election are NOT changed here, and a world that has already migrated needs the repair whether or not they ever were — so the repair is a SEPARATE pass, exactly as `1.31.0` and `1.32.0` are.
2. **THE EQUIVALENCE KEY IS THE CANONICALISED TRIPLE `(name, macro, effectSource)`**, read from the world essence's identity snapshot and from the unanimous RESOLVED value requirement 4 establishes.
   `name` is trimmed and CASE-FOLDED, matching the already case-insensitive same-name guard the authoring surface applies.
   `macro` is trimmed, with `''` reading as `null`, because an empty string and an absent macro are the same statement.
   `effectSource` is the three-field block `{sourceComponentId, sourceItemUuid, associatedSystemItemId}` in FIXED KEY ORDER with each value trimmed-or-`null`, so `{}`, an absent block and an all-`null` block compare EQUAL rather than three ways.
   The key compares the effect-source REFERENCE and NEVER the resolved Item's Active Effects, which live on a document this pass cannot read.
   **`enabled` IS DELIBERATELY NOT IN THE KEY.**
   No world default carries it, `resolveEssence` (`src/systems/essenceScope.js`) answers it from the membership record alone, and every member keeps its own across a merge — so per-system resolved behaviour is unchanged by a merge BY CONSTRUCTION rather than by fixture choice.
2a. **NAME ALONE IS NEVER THE KEY, AND YET FOR THE MODAL ESSENCE THE KEY IS THE NAME AND NOTHING ELSE — DELIBERATELY, AND THIS IS STATED RATHER THAN GLOSSED.**
    A normalized essence with no property macro and no active-effect source canonicalises to `(name, null, all-null)`, and `_normalizeEssenceDefinition` always emits all four of those fields defaulted to `null` (`src/systems/normalize/essences.js`), so that is the commonest essence there is and the commonest case this pass will meet.
    It is the OPPOSITE of what § World-Scope Entity Migration requirement 2 does for two unlinked same-name definitions, and the ASYMMETRY IS THE POINT: that requirement governs components and tools, which HAVE a source item that COULD have proved identity and did not, whereas an essence has no source item at all (requirement 1 of that section) and carries no substance beyond this triple.
    For an essence the triple is the WHOLE OF WHAT THE RECORD IS, not a guess about what it might refer to.
    A canonical section must not be silently false about its own dominant case, which is why the modal case is named here instead of being left to be discovered.
3. **`1.30.0`'S COMPONENT RE-KEY ORDERING IS LOAD-BEARING HERE.**
   Its requirement 8 re-keys the component ids inside `effectSource` BEFORE the scope payloads are built, so two systems naming the same MERGED world component compare equal at this key.
   Two essences whose AE-source components did NOT merge stay DISTINCT, on the same refusal-to-guess rule, subject to requirement 2a.
   **AND THE REFUSED CASE CAN MERGE TOO MUCH**, which is why it is refused rather than trusted: `sourceComponentId` is SYSTEM-SCOPED, and for a `(system, 'components')` pair `1.30.0` REFUSED it was never re-keyed into world space at all — `partition` excludes a refused pair outright (`src/systems/worldScopeEntityGrouping.js`) — so two refused systems carrying a coincidentally equal raw id would merge on a guess.
   A member whose `sourceComponentId` is NOT a WORLD component id therefore makes its group UNPROVABLE, and the group is REFUSED with reason `unresolvedEffectSourceComponent`.
4. **CANDIDACY REQUIRES UNANIMITY OVER THE RESOLVED VALUE, AND IS NOT VACUOUS AT ZERO.**
   Every live membership record of a world essence must resolve — through the shipped `resolveEssence`, never through its stored keys — to the SAME `(macro, effectSource)`.
   A GM who cleared a switch resolves through the world default, so reading the stored key would compare a value nobody resolves; an ABSENT world default reads as NO OPINION rather than as an empty answer.
   A world essence with ZERO live membership records is NOT a candidate, is left exactly as it is, and is reported as `orphaned`: unanimity over an empty list is VACUOUSLY TRUE, so the predicate tests the member count explicitly rather than inheriting the trivial answer.
   One whose members disagree is reported as `declined`, with the `sections` they disagreed on — a LIST, because one candidate can disagree on `macro` and on `effectSource` at once.
   Every `declined` row also carries a `reason` from `ESSENCE_DECLINE_REASONS`, because member disagreement is not the only way a candidate declines: a world essence whose `name`, or a member whose `macro` or `effectSource`, cannot be canonicalised at all declines as `uncanonicalisableKey` rather than `sectionDisagreement`.
   That second reason is NOT a disagreement a GM can settle, so a reader must branch on the reason rather than assume the first.
5. **SURVIVOR ELECTION IS RE-DERIVED, NEVER READ OFF ARRAY ORDER.**
   An id equal to the name-slug the world catalogue would mint for the group's case-folded name is PREFERRED FIRST, so a merge never retires a readable `iron` in favour of a `kTz9QpLm2xR4vB1a`.
   Then OLDEST STORED CORPUS POSITION, under the same declared corpus-order exception § World-Scope Entity Migration requirement 3 takes and on the same three conditions § Migration Registry states.
   `essenceScope.entities` array position is the FINAL tie-break ONLY, for a world essence with no surviving in-system member, because a persisted array survives GM edits, store writes and copy-import appends and is the weakest age fact of the three.
6. **THE MAP IS PER SYSTEM, AND A GROUP IT CANNOT APPLY SAFELY IS REFUSED ENTIRELY.**
   THREE invariants decide it, and the last two are POST-conditions rather than pre-conditions.
   DISJOINTNESS of the map's image from its key set, or a single simultaneous lookup is not idempotent.
   OUTPUT UNIQUENESS of the ids the `(system, 'essences')` pair emits, because disjointness alone does not forbid an output id colliding with an id in the same pair that was not re-keyed.
   MEMBERSHIP-KEY UNIQUENESS over the REBUILT membership map, and this third one is not redundant: the first two are evaluated over the IN-SYSTEM definition array — `findRefusals` reads exactly that (`src/systems/worldScopeEntityGrouping.js`) — and cannot see a world essence holding a membership record for a system with no definition row.
   An intra-system collision is reachable only through imported or hand-edited data, because the same-name guard lives in the authoring store and NOT in the normalizer.
7. **EVERY REFERENCE THE RE-KEY INVALIDATES IS REWRITTEN, THROUGH THE ONE SHARED WALK** (`src/systems/worldScopeReferenceRewrite.js`), so this pass and the component walk beside it cannot drift.
   LEAF-VALUE sites: `match.essenceId` at every recipe ingredient-group option and its `alternatives[]` recursion, the same two under `steps[]`, the flat `ingredients[]` alias, and tool `repairRequirements` options in the system slice, the gathering slice AND BOTH HALVES OF THE TOOL SCOPE — `toolScope.membership[].repairRequirements` and `toolScope.defaults[].repairRequirements`.
   **THE TOOL SCOPE IS NOT AN OPTIONAL FOURTH COPY OF THE SYSTEM SLICE, AND IT IS NAMED HERE BECAUSE IT ONCE WAS NOT.**
   `1.30.0` populates both positions itself: `buildMembershipRecord` clones an in-system tool's `repairRequirements` onto every membership record it writes, and § World-Scope Entity Migration's world-default election lifts the donor's whole group array under a CONSTRAINT 4 whose guard checks COMPONENT ids only, so an essence-typed option reaches world scope untouched.
   The MEMBERSHIP half is the ONLY copy the repair check reads — `resolveTool` answers `repairRequirements` from the membership record alone and never falls back — so a missed id there does not merely go stale beside a re-keyed in-system copy, it silently disagrees with it.
   The DEFAULTS half is worse than stale: `seedToolRepairRequirements` copies it into every membership record minted when a tool is added to a system, which is the SEED that same constraint says is "copied once and never re-read, so a dangling group is baked silently into a future system's repair recipe".
   A retired id left there PROPAGATES into systems that do not exist yet.
   THE `catalysts[]` FAMILY IS ON THE WALK TOO AND IS NAMED HERE FOR COMPLETENESS — every `match.essenceId` under `recipes[].catalysts[]`, `ingredientSets[].catalysts[]`, `steps[]`'s two depths of the same, and `systems[].components[].salvage.catalysts[]` — because an essence match folds into the SHARED `rewriteIngredientRef` a catalyst entry is walked with, which is the sharing that stops the essence leg drifting from the component leg.
   `1.7.0` deletes `catalysts` everywhere it can reach, so no shipped producer emits the array and these sites are unreachable from a derived fixture; they are enumerated rather than omitted so a reader does not conclude the walk misses them.
   DEFINITION AND DERIVED sites: `systems[].essenceDefinitions[].id` and `systems[].essences[]` — AND THESE TWO ARE THE ONE PART OF THIS REQUIREMENT THE SHARED WALK DOES NOT DO.
   They are re-keyed by `rekeySystemEssenceIds` in the pass itself, immediately BEFORE it calls the walk, because the walk rewrites REFERENCES to an entity and these two are the entity's OWN identity and the system's roster of them — the boundary `rewriteSystemReferences` already keeps for a component's and an essence's own `id`, where re-keying a definition is the CALLER's decision.
   So neither appears in `WORLD_SCOPE_ESSENCE_REFERENCE_SITES`, and a reader who expects to find them there is reading the wrong list rather than finding a gap.
   KEY-POSITION sites: `systems[].components[].essences`, `componentScope.defaults[].essences`, `componentScope.membership[].essences`, and the legacy `ingredientSets[].essences` at BOTH depths.
   **THE COMPONENT KEY-POSITION REWRITE IS NOT OPTIONAL**: `_normalizeEssenceQuantities` prunes a key that is not in the Valid Id Basis (`src/systems/normalize/essences.js`), so a missed key is a SILENT DELETION on the next save rather than a dangling reference a reader could report.
   Every other authored key on `essenceScope` is PRESERVED, on the same round-trip promise `readScopePayload` already keeps for the tool scope's fourth sibling.
8. **A RE-POINTED INHERITING RECORD IS FROZEN AT THE VALUE IT RESOLVES TO TODAY, AT BOTH SCOPES, AND BOTH HALVES ARE REQUIRED.**
   Changing a membership record's `entityId` changes its WORLD PARENT, so a section it was inheriting would otherwise resolve to a different value — or to nothing at all — the moment the re-key lands, and the loser's own world default is deleted with the loser.
   THE MEMBERSHIP RECORD takes that resolved value as an explicit override with `inherit.<section>` flipped to `false`.
   This is § World-Scope Entity Migration requirement 6's "every section overridden" applied at the one moment the parent MOVES, and it is what `resolveEssence` answers from — the world catalogue's per-system rows (`worldScopeProjection.buildSystemRow`) and this pass's own unanimity walk on a re-run both read it there.
   **AND THE IN-SYSTEM `essenceDefinitions` ROW TAKES THE SAME VALUE ON ITS SHIPPED FIELD NAMES — `propertyMacroUuid` for `macro`, and the three `ESSENCE_EFFECT_SOURCE_FIELDS` for `effectSource` — WHICH IS WHAT ACTUALLY KEEPS THE MERGE BEHAVIOUR-NEUTRAL FOR A RECORD THAT AUTHORED NOTHING OF ITS OWN.**
   THE MEMBERSHIP FREEZE ALONE DOES NOT, AND THAT IS STATED HERE BECAUSE THIS REQUIREMENT ONCE CLAIMED IT DID.
   While `## CraftingSystem` requirement 36 holds, the production read is `unionScopedDefinitions` (`src/systems/scopedDefinitionStore.js`), which builds `{...entry, ...entity, ...resolved, ...entry}` — the IN-SYSTEM record `entry` spread LAST, so it wins every key it carries — and then calls `applyInheritedSections`, whose first guard is `if (inherited?.[section] === false) continue`.
   So the world value reaches the shipped field ONLY while the record still marks that section INHERITING, and flipping the switch to `false` is the very act that stops the row taking the frozen value: it falls back to the in-system record's own, which for a record that authored nothing is `null`.
   The pre-state is production-reachable and the field is load-bearing — `worldScopeActions.setSectionInherited` flips the membership switch alone and never touches `essenceDefinitions[].propertyMacroUuid`, and `CraftingEngine._runEssencePropertyMacros` reads `definition.propertyMacroUuid` off `resolvedEssencesFor`, which is this exact union — so without the in-system half the essence's property macro SILENTLY STOPS RUNNING for that system, and the same mechanism silently drops Active Effect transfer through the three `effectSource` fields.
   Because the in-system record is spread LAST, writing it is precisely what makes the union answer identically before and after.
   **AN ABSENT PREVIOUSLY-RESOLVED VALUE IS WRITTEN AS THE CANONICAL EMPTY ON THE MEMBERSHIP RECORD — `macro: null`, `effectSource: {}` — AND AS NOTHING AT ALL ON THE IN-SYSTEM ROW.**
   The two rules are opposite and each is right for its own scope.
   `resolveScopedDefinition` falls back to the world value for an ABSENT local section even under `inherit: false`, so an absence-preserving membership write would silently hand the record the SURVIVOR's macro or effect source; `buildMembershipRecord` writes both sections unconditionally for exactly this reason.
   `applyInheritedSections` instead SKIPS an `undefined` world value, so a record inheriting a section its old world parent never authored was ALREADY reading its own in-system field before the re-key and still is after it — and writing that same canonical empty there would DESTROY the authored value and be the only behaviour change this pass made.
   **THE IN-SYSTEM WRITE IS BOUNDED TO A SECTION THE RECORD WAS INHERITING, AND EVERY ONE IS RECORDED.**
   A section the record already OVERRODE is untouched at both scopes, so every record `1.30.0` itself wrote through `buildMembershipRecord` — every section `false` — is wholly unaffected, and the only world exposed is one whose GM has since flipped a switch to inheriting.
   It is nevertheless a write to a row the GM authored rather than to world-scope bookkeeping, which is the one place this pass changes an authored field's VALUE, so every one is RECORDED in the transient report's `inSystemFreezes` leg (requirement 13) rather than made with no record at all.
   **THAT RECORD IS NOT A GM-FACING DISCLOSURE TODAY, AND THE DIFFERENCE IS STATED RATHER THAN BLURRED.**
   `describeWorldEssenceMerge`'s uncapped console enumeration reads the leg and names every freeze, because writing a value a GM authored is the one substantive edit this pass makes and it must not be silent.
   The TOAST `buildWorldEssenceMergeNotice` composes does NOT render it: the toast is capped and names merged groups, and a freeze is a consequence of a merge the toast already reports rather than a separate event a GM must act on; the enumeration reaches the GM only as the tail of that notice's console detail.
   The leg is therefore a REVIEW and TEST surface — it is what makes the write assertable and what a future channel would render — and any requirement that called it a disclosure to the GM would be claiming a channel that does not exist.
   **AND THE FREEZE IS THE ONE THING A TEAR CAN LOSE PERMANENTLY, WHICH IS AN ACCEPTED BOUND RATHER THAN A GAP.**
   `essenceScope` is written BEFORE `craftingSystems`, so a tear between the two lands the MEMBERSHIP half alone; on the re-run the landed record already names the SURVIVOR, is therefore not a key of the map, is not re-pointed, and the in-system half never lands.
   The union then answers that row's own `propertyMacroUuid` and the essence's property macro silently stops for that system.
   NO REPAIR ARM IS ADDED, because none can be correct: the torn state is byte-indistinguishable from the state `worldScopeActions.setSectionInherited` produces on every world where a GM flipped a switch and left the in-system row alone, so an arm that wrote the membership value onto the row would destroy that GM's authored field on every re-run of every world that never tore.
   The rewrite half still recovers from the persisted map, so the loss is bounded to the frozen VALUE and never to the re-key.
8a. **THE SURVIVOR'S WORLD IDENTITY WINS AND THE LOSER'S WORLD ENTITY ROW IS DELETED WITH ITS `name`, `icon`, `colorToken` AND `description`** — the four `WORLD_IDENTITY_FIELDS.essences` lifts, and a downgrade does not bring them back.
    **THE IN-SYSTEM RECORDS KEEP THEIRS**, deliberately: while `## CraftingSystem` requirement 36 holds, the in-system copy is the source of truth every reader resolves through, so overwriting a re-keyed system's authored icon or description would destroy authored data this pass has NO BEHAVIOURAL EVIDENCE ABOUT — the triple it merged on says nothing about presentation.
    The consequence is STATED rather than discovered: `reportWorldIdentityDrift` will report a divergence for every re-keyed record whose `name` case, `icon`, `colorToken` or `description` differs from the survivor's.
    That disclosure is CORRECT — the systems really do disagree about presentation — so it is left to fire, and the `1.34.0` `label` says IN ADVANCE that it will.
9. **THE ACTOR- AND ITEM-FLAG REMAP IS NOT A REGISTRY ENTRY**, on the same ground `1.30.0` requirement 13 states: `MigrationRunner` reads and writes settings payloads only and holds no Actor or Item handle.
   The site list is a SECOND, INDEPENDENT one rather than an extension of that requirement's: `flags.fabricate.fabricate.craftingRuns` and `.salvageRuns`, `flags.fabricate.gatheringRuns` AT ITS SINGLE-SCOPE DEPTH, and the system-less item override at the DOUBLY-nested `flags.fabricate.fabricate.essences` under a whole-corpus unambiguity tie-break.
   Crafting writes operational `resolvedEssences` and `essenceEnabled` through both `CraftingRunManager.markStepPrepared` and `CraftingEngine._versionedConsumptionReceipt`, including applied execution-journal receipts.
   Their remapping MUST survive fresh-manager hydration and applied-prefix reconstruction without re-consuming physical Items.
   Captured `selectedRequirementSnapshot` and `essenceSpend` MUST remain an internally consistent historical account: retain their requirement IDs, labels, contribution IDs and quantities together rather than rewriting one half.
   Fresh preparation MUST use the live selected set and physical allocations; historical captures MUST NOT be treated as current authoring inputs.
   The walker visits all three anyway and re-keys every essence-keyed map it finds AT ANY DEPTH, which is deliberate FUTURE-PROOFING rather than a description of the current corpus — a salvage or gathering run that starts snapshotting essences later is covered without a second edit to this list, and the site list is the wrong place to learn that it was not.
   `alchemyDeadEnds` is EXCLUDED here because its signature keys hold COMPONENT ids only — a different reason from the one that excludes `learnedRecipes`, which stays excluded because recipe ids are never re-keyed.
   On a key collision, quantity maps SUM and `essenceEnabled` takes the logical AND.
   **AND THE REWRITTEN CONTAINER IS WRITTEN WITH A FORCED-REPLACEMENT UPDATE — a forced replacement built by `forcedReplacementEntry` (`src/config/flags.js`), which V13 spells as the `==<key>` prefix Foundry reads as REPLACE-WHOLESALE (not the check-trigger comparison operator of the same spelling) and V14 as a `foundry.data.operators.ForcedReplacement` at the bare key — AND NEVER WITH A PLAIN MERGE WRITE.**
   `Document#update` merges inner objects recursively by default and performs NO DELETIONS, so a plain write of a rebuilt map leaves every retired key in place: exactly the case `remapWorldScopeIdentityFlags.js`'s own "No key is ever REMOVED by this pass" docblock (`src/systems/remapWorldScopeIdentityFlags.js`) explicitly excludes itself from.
   **THE WORKED EXAMPLE IS THE ITEM OVERRIDE AND NOT A RUN CONTAINER**, and the difference is stated because it is ACCIDENTAL rather than designed.
   `flags.fabricate.fabricate.essences` is a plain `{[essenceId]: quantity}` map sitting directly under its container key, so writing `{'fire-b': 3}` over a stored `{'fire-a': 1, 'fire-b': 2}` persists `{'fire-a': 1, 'fire-b': 3}` and the retired key SURVIVES.
   Crafting's prepared-step and execution-effect containers include arrays that are replaced wholesale, but the remapper MUST use its forced-replacement boundary independently of those incidental shapes.
   THAT SHIELDING IS INCIDENTAL AND IS NOT RELIED ON: `active` one level up is already a plain map, `steps` could become one, and a single container-shape change would turn a passing write into the corruption below with nothing to signal it.
   A stale key in a CONSUMED `resolvedEssences` snapshot makes a resumed run transfer essences it never consumed, so this is DATA CORRUPTION rather than untidiness.
   **THE PASS REACHES OWNED ACTOR ITEMS ONLY**: the same override on a world Item, a compendium Item or an unlinked synthetic token actor is never seen and is left stale PERMANENTLY, which the merge notice's console detail states rather than implies, and which the toast points at.
   **AND THE REMAP HAS ITS OWN GM NOTICE, SEPARATE FROM THE MIGRATION-TIME ONE**, built from the pass summary and posted permanently exactly as the `1.30.0` sibling's is.
   The migration-time notice describes what MERGED; this one describes what the remap could NOT repair, and the two are not substitutes.
   The reachable case is a merged essence id that is not a safe flag-path segment: the map is derived from the RAW settings corpus, so a hand-edited or imported id trips `isSafeFlagKeySegment`, the WHOLE group is refused, and the world is then merged in its SETTINGS and un-merged in its ACTOR FLAGS — a consumed `resolvedEssences` snapshot keeping a retired key, which this requirement already calls data corruption.
   Its toast counts the refused groups, the `lockedSkips` that are a standing condition, and the `skippedErrors` that withhold the map clear; its console detail names the offending ids and the remedies; and it is SILENT on a clean pass.
10. **THE MAP IS ITS OWN SETTING, NOT A LEG ON `fabricate.worldScopeRekeyMap`**, and the three reasons are structural rather than stylistic.
    `normalizeRekeyMap` drops any leg outside `REKEYABLE_ENTITY_TYPES`; widening that list would newly REFUSE a `1.30.0` pair on a world carrying a native duplicate essence id, which is a behaviour change to a shipped pass; and `mayClearWorldScopeRekeyMap` is read by two unrelated `1.30.0` source-Item stamp gates that have no business consulting an essence decision.
    `fabricate.worldEssenceMergeMap` is therefore written as the SECOND writeback leg, immediately after `worldScopeRekeyMap` and before `recipes`, with its own containment, on the same order-independent-recovery-record rule § Migration Registry states.
    **NO STARTUP PRUNE WITHHOLD IS ADDED.**
    No pass gated by the `componentIdentityRemap` kind reads an essence id, and no essence id set exists anywhere in the startup composition, so a fail-closed gate would suppress housekeeping FOREVER in exchange for protecting nothing.
11. **THE CLEAR OF THE PER-SYSTEM MAP AND THE VERSION ADVANCE SHARE ONE GATE AND ARE WITHHELD TOGETHER**, on `compareSemver(migrationVersion, '1.34.0') >= 0` and NEVER a bare JavaScript `>=` over a string setting, which is a LEXICOGRAPHIC compare — the trap `1.30.0` requirement 17 already names.
    A second, independent withhold applies on a non-zero `skippedErrors`, because a partial remap must stay repairable on the next boot.
    The `retired` leg of requirement 17 is OUTSIDE that clear and SURVIVES it.
12. **`migrateExportPayload` APPLIES THIS PASS BRANCH-INDEPENDENTLY** to a synthesised ONE-SYSTEM corpus, ordered AFTER the `1.30.0` slice derivation whose component re-key requirement 3 depends on.
    An imported or hand-edited bundle really can carry two equivalent same-name essences inside one system, because the same-name guard is an AUTHORING-STORE guard rather than a normalizer guard.
    **AND THE PASS IS NEVERTHELESS AN OBSERVER ON THIS PATH, NOT A REWRITER — THIS REQUIREMENT ONCE CLAIMED THE OPPOSITE AND WAS WRONG.**
    In a ONE-SYSTEM corpus every candidate is a member of that one system by construction — a world essence with no live membership record is not a candidate at all (requirement 4) — so every group of two or more is an INTRA-SYSTEM duplicate, and requirement 6 refuses exactly those: OUTPUT UNIQUENESS when both carry an `essenceDefinitions` row, MEMBERSHIP-KEY UNIQUENESS over the rebuilt membership map when one does not.
    Both refusals are correct, so a one-system bundle's merge map is always EMPTY and no slice changes.
    What the call produces is the REFUSAL REPORT, which is a real and GM-useful fact about a bundle carrying duplicate essences, and the call stays for that and for the day the decision core can safely merge an intra-system pair — at which point this path must merge it rather than have to be found.
    The map is still APPLIED rather than REFUSED, unlike the `1.30.0` re-key map, and that rule is stated in `import-export/spec.md` for the day it has something to apply.
    **THE BUNDLE CALL IS NARROWED TO THE ESSENCE AND COMPONENT SLICES, AND THE OMISSION IS DISCLOSED BECAUSE IT IS ONLY SAFE WHILE THE MAP IS EMPTY.**
    `mergeEquivalentBundleEssences` hands the pass `systems`, `recipes`, `gatheringConfig`, `essenceScope` and `componentScope` and adopts `essenceScope` and `componentScope` back; it passes NO `toolScope`, even though the bundle carries one — `deriveWorldScopeEntitySlices` writes all three slices from `SCOPE_ENTITY_TYPES`.
    So BOTH TOOL-SCOPE HALVES requirement 7 names are outside this path's reach, and an `essenceId` inside a bundled `toolScope.membership[].repairRequirements` or `toolScope.defaults[].repairRequirements` would not be re-keyed here.
    That costs nothing today for the reason above — the map is always empty, so nothing is re-keyed on this path at all — but it is exactly the gap the day requirement 6 can accept an intra-system group, so the widening belongs with that change and is named here so it is not discovered then.
13. **THE TRANSIENT REPORT** carries merged groups with their losers, survivors and systems; refusals with their reasons; declined candidates with the `sections` they disagreed on; orphans; and the `inSystemFreezes` requirement 8 wrote, each naming a system, the surviving essence id and the sections frozen onto that system's own `essenceDefinitions` row — through a `_worldEssenceMergeReport` field the runner captures and DELETES, so it is never persisted.
    `inSystemFreezes` is the one leg that is not a product of the equivalence derivation, and it is here for a reason the other four do not need: it names the only writes this pass makes to a value the GM authored, so the pass holds a record of them rather than making them with none.
    It is the one leg the TOAST does not render, per requirement 8: the console enumeration names every freeze, and the capped toast reports the merge it followed from instead.
    It is EMPTY on a merely-upgraded world by construction, because every record `buildMembershipRecord` wrote is fully overriding.
14. **Mutated setting keys:** `worldEssenceMergeMap`, `recipes`, `essenceScope`, `componentScope`, `toolScope`, `craftingSystems`, `gatheringConfig`.
    This is the migration that took the runner's payload from twelve settings to THIRTEEN, stated here as `1.26.0` through `1.28.0` state their own growth: `worldEssenceMergeMap` is read, snapshotted, passed in the `data` literal, change-detected and written back, and § Migration Registry's ledger counts the same thirteen.
    It is the FIRST of those four threading points that carries this pass's whole idempotence story — the read is what lets a re-run APPLY the persisted map rather than re-derive a map against a corpus it has already re-keyed, which would answer EMPTY.
15. **THE DOWNGRADE IS LOSSLESS FOR DATA and is declared `downgradeLosesData: false`**, checked rather than copied.
    The merge is a loss at MIGRATION time rather than one the downgrade causes; `1.33.0` reads every touched key with UNCHANGED normalizers; and the new setting survives as an orphaned `Setting` document that a re-upgrade finds intact, on the same terms `1.30.0` requirement 22 states for the three scope settings.
    The `label` states the irreversibility caveat beside the Downgrade button anyway, because "no data is lost by downgrading" and "the merge can be undone" are different claims and only the first is true.
16. **THE `label` IS THE STRING A GM READS WHEN THE PASS ABORTS, AND IT IS NOT THE STRING THEY READ WHEN IT SUCCEEDS.**
    This is stated precisely because the obvious reading is wrong in both directions.
    The `label` reaches a GM through ONE surface — `migrationRecoveryPrompt`'s abort dialog, where it names the migration that failed right beside the Downgrade button — plus the runner's `console.warn`; on a SUCCESSFUL pass nothing renders it at all.
    It is authored at registry time, so it can state the RULE and the COST but can never name an essence.
    It therefore says what makes two essences one, that the merge is IRREVERSIBLE, that a refused group is left untouched and not retried, that each system keeps its own name, icon and description so the catalogue may newly report a presentation disagreement that is ACCURATE rather than an error, that two component essence values landing on one id are ADDED, and what the downgrade does and does not cost.
    Where it says every merged essence is listed by name with the systems it came from, it is making a PROMISE ABOUT ANOTHER CHANNEL rather than a statement about itself.
    **THREE RUNTIME CHANNELS CARRY THE SUCCESS PATH, AND THEY ARE NOT SUBSTITUTES FOR EACH OTHER.**
    A permanent GM `warn` toast built by `buildWorldEssenceMergeNotice` names the merged, refused and declined groups under a cap of five, ends with the console pointer, and is SILENT when only `orphaned` is non-empty.
    That builder's console `detail`, logged at `console.info` through `logMigrationNoticeDetail` (§ Migration Notices), carries each group's explanation and remedy, the item-override scope bound requirement 9 states, and finally the uncapped `describeWorldEssenceMerge` enumeration of the IDS the toast caps and folds — including the `orphaned` leg the toast never mentions — because most ids this pass retires are `crypto.randomUUID()` values and an id wall in a corner toast is unreadable.
    And requirement 9's own remap notice is the third, describing what the ACTOR-FLAG repair could not fix rather than what merged.
    So no single string covers this migration, and a requirement that named one would send a reader to fix the wrong file.
17. **A RETIRED ESSENCE ID IS NEVER REISSUED.**
    `fabricate.worldEssenceMergeMap` carries a `retired` leg — the loser id mapped to a snapshot of its `name`, `icon`, `colorToken`, `description` and member systems — and that leg is NEVER CLEARED.
    The authoring surface mints a new world essence id by slugging a name and suffixing the collision (`mintEssenceId`), and against the LIVE roster ALONE it would hand a retired id straight back on the next essence named after a merged one.
    The shipped sequence makes that the ORDINARY case rather than the unlucky one: the create path mints from a FIXED placeholder name, so the ids run `new-essence`, `new-essence-2`, … and are densely reclaimable the moment the merge opens a hole in them.
    **SO THE TOMBSTONE IS WIRED, NOT MERELY PERSISTED, AND THE PATH IS PART OF THIS REQUIREMENT.**
    `mintEssenceId` takes the retired ids as a THIRD argument and treats live and retired as one taken-set; the projection publishes the key set alone as `worldScope.essence.retiredIds`, never the snapshots behind it, so no screen can draw an essence that no longer exists; and the create action passes that leg.
    The leg is attached on EVERY publish, so a world that never merged reads as an empty array rather than an absent one and no caller has to tell the two apart.
    Reissuing one turns requirement 9's deliberately-unremapped `flags.fabricate.fabricate.essences` key from a reference that contributes NOTHING into one that contributes the WRONG ESSENCE, which is the one outcome the decision to leave an ambiguous key alone was safe because of.

### Alchemy Break-Tools-on-Fail Default (`1.35.0`, `downgradeTo: '1.34.0'`, pure, clone-first, idempotent)

The decision is to add a switch and keep the old default: before this release a failed simple or tiered alchemy check unconditionally broke every required tool, ignoring `craftingCheck.consumption.breakToolsOnFail`.
That setting now genuinely gates alchemy breakage the same as crafting (`data-models/spec.md` requirement 13, `resolution-modes/spec.md` § Alchemy Mode), so an existing alchemy system with no explicit value for it would silently switch from always-break to never-break the moment this release lands.
The `1.35.0` settings-data migration (`src/migration/migrateAlchemyBreakToolsOnFail.js`) stamps `breakToolsOnFail = true` onto every such system, keeping its brews breaking tools on a failed check exactly as they always did.

1. **An "alchemy system" is `resolutionMode === 'alchemy'`, OR an `alchemy.checkMode` of `simple` or `tiered` left behind by a mode switch.** The second arm exists because a system can carry a live alchemy check-mode config while its `resolutionMode` has since moved elsewhere, and that config still governs a reachable failure path.
   A system whose `alchemy.checkMode` is `none` is still stamped when its `resolutionMode` is `alchemy`, defensively: the field is inert today (no check ever runs under `none`), but a GM can flip `checkMode` to `simple` or `tiered` later without any further migration running.
2. **The stamp is conditional on the field's PRESENCE, not its value.** It fires only when `craftingCheck.consumption.breakToolsOnFail` is absent, so an alchemy system that already authored `false` — meaning a GM deliberately turned it off before this release shipped the switch that reads it — is left exactly as authored, and a system already authored `true` is a no-op write.
   A non-alchemy system is never touched, whether or not it carries a `consumption` block.
3. **`craftingCheck` and `craftingCheck.consumption` are seeded when absent**, unlike the Modifier Pick Cap Migration above: that migration's absent block meant "no library, nothing to pick from and no cap to observe," but an alchemy system with no `craftingCheck` block still runs its check off the shared `craftingCheck.simple` slot (`data-models/spec.md` requirement 26) and still needs the old always-break behaviour preserved.
4. **Mutated setting key:** `craftingSystems`, and only it.
5. **Mirrored on import**, the same as the Modifier Pick Cap Migration: `migrateExportPayload` applies the identical per-system transform (`applyAlchemyBreakToolsOnFailDefault`, shared with the settings-data migration) to an imported bundle, branch-independently, for the same reason — the field's absence is orthogonal to the export envelope's schema version.
6. **Lossless downgrade.** `downgradeTo: '1.34.0'` is lossless: the pre-change build never read `breakToolsOnFail` for an alchemy check at all, so the stamped value is inert on downgrade and simply survives, unread, for a re-upgrade.

### Scoped Identity Reconciliation (`1.36.0`, `downgradeTo: '1.35.0'`, pure, non-mutating, idempotent)

This migration makes every distinct Essence and Tool id a crafting system holds own exactly one world entity and one `(entityId, systemId)` membership (`data-models/spec.md` § Scoped Entity Definitions requirement 17), and the save chokepoint enforces it only from `1.36.0`.
The pass (`src/migration/reconcileOrphanedScopedIdentities.js`) registers the rows that predate the chokepoint, and reports what it did and what it could not do.

1. **ONE PLANNER.** The pass runs the chokepoint's own planner (`src/systems/manager/worldScopeIdentityRegistration.js`) over `systems`, `essenceScope`, `toolScope` and `worldEssenceMergeMap`, in stored corpus order, so a row decided earlier counts as registered for every later one.
   A Tool row's source keys are the chokepoint's own `toolRowReferences`: `toolSourceReferences(tool, system.components)`, as `1.30.0` grouping reads them, minus embedded Item uuids, so a row this pass reports `conflicting` stays `conflicting` at the next save.
2. **IT REGISTERS, AND NOTHING ELSE.** It re-keys, merges and deletes nothing; it never reissues an id in `worldEssenceMergeMap`'s `retired` leg; and it registers into an unseeded scope that has rows, which only widens the Valid Id Basis.
3. **REFUSAL.** A row the planner reports `conflicting` stays unregistered; a Tool whose sources match two or more world entities is refused as `ambiguous`.
   A membership with no in-system row is reported, never deleted: under `unresolvedMemberships` when its system still exists, and under `orphanedSystemMemberships` when no current system has its `systemId`.
   No equivalence merge runs: equivalent-looking essences this pass created are reported as candidates.
4. **AN UNCHANGED LEG IS RETURNED BY REFERENCE**, so a rerun or a world with nothing to reconcile writes no setting.
5. **THE TRANSIENT REPORT** `_scopedIdentityReconcileReport` carries `created`, `adopted`, `conflicting`, `ambiguous`, `unresolvedMemberships`, `orphanedSystemMemberships` and `equivalentEssenceCandidates`; the runner captures it as `summary.scopedIdentityReconcileReport` and deletes it.
   The GM notice (`src/systems/scopedIdentityReconcileNotice.js`) is silent when all seven are empty, informational when only `created`, `adopted` or `orphanedSystemMemberships` is non-empty, and a permanent warning otherwise, with counts in the toast and names in the console detail.
   A link to a deleted system needs no GM action, so it never raises the warning.
6. **Lossless downgrade.** `downgradeLosesData: false`, because `1.35.0` reads the added entities and memberships under unchanged rules.

### Component Row Reconciliation (`1.37.0`, `downgradeTo: '1.36.0'`, pure, non-mutating, idempotent)

A world component could hold a membership record in a system that holds no in-system row for it, for two reasons: a join before the in-system seed wrote the membership alone, and a removal that tore between its two writes (`data-models/spec.md` `## Scoped Entity Definitions`, component removal) left the inert half.
The stored data cannot tell the two apart, so the pass seeds both, and a removal torn before the upgrade is undone by it; the GM removes the component again.
A removal torn after the upgrade stays inert.
The read union iterates the in-system rows, so such a component answered `componentNotFound` to the companion reads and the take while the world catalogue listed it as a member.
The pass (`src/migration/seedMissingComponentRows.js`) seeds each missing row.

1. **THE JOIN'S OWN SEED.** For each membership record whose entity is in `componentScope.entities` and whose system exists and holds no row with that id, the pass appends the row the join writes (`worldComponentAdoptionSeed` in `src/systems/componentScope.js`): the entity's id, name, image, description and its three source-link fields.
   Rows are appended in stored membership order after the system's existing rows.
2. **IT SEEDS, AND NOTHING ELSE.** A row the system already holds is never rewritten, and no membership, entity or row is deleted.
   A membership naming no current system or no world entity is left as it is.
3. **A SOURCE ANOTHER ROW CLAIMS IS DECLINED.** A seed whose source references a row of the same system already claims is not written, because the manager's per-system source uniqueness would refuse that system's next save; the membership stays, and the world catalogue does not count it (`ui-world-scope/spec.md` `## GM World Component Screens` requirement 12).
4. **AN UNCHANGED ROSTER IS RETURNED BY REFERENCE**, so a rerun or a world with nothing to seed writes no setting.
   The pass runs once, on the active GM, as every startup migration does; it reports nothing: a seed declined under item 3 is reported to no one, and the GM meets it as an add the join refuses.
   It is not mirrored on import: an imported row-less record stays inert, uncounted, and is healed by adding the component.
5. **Lossless downgrade.** `downgradeLosesData: false`, because `1.36.0` reads the added rows as ordinary in-system rows.

#### Scenario: a component joined before the in-system seed

- **WHEN** a world at `1.36.0` holds a component membership in a system that has no row for it, beside healthy memberships
- **THEN** the active GM's startup pass appends that system's row from the world entity and leaves every other row untouched
- **AND** `readPooledHoldings` resolves the component by name in that system
- **AND** a second pass writes no setting, and a client that is not the active GM runs no pass

### Gathering Resolution Mode Election (`1.38.0`, `downgradeTo: '1.37.0'`, pure, non-mutating, idempotent)

Each gathering task used to resolve in its own mode; from this release a crafting system has one Gathering Resolution Mode, stored on its slice (`gathering-and-harvesting/spec.md` § Gathering Resolution Mode).
The pass (`src/migration/migrateGatheringSystemModes.js`) gives every system that mode and decides what happens to each task authored for another one.

1. **EVERY SYSTEM ELECTS ONCE.** For each system in `craftingSystems` whose slice stores no valid mode, the pass counts every task in its library, disabled ones included, an absent or unknown task mode counting as `d100`, a task-level `simple` included.
   Older builds ran a task-level `simple` as `d100`, so it counts as what it ran as, not as `straight`.
   The most common mode wins; a tie goes to `d100`, then `routed`, `progressive` and `straight`, and a `straight` win is stored as `simple`.
   A system with no tasks or no slice stores `d100`.
   A slice that already stores a valid mode is left exactly as it is, which is what makes a second pass change nothing; a slice whose system no longer exists is left alone.
2. **THE CHECK SWITCH IS ALWAYS WRITTEN.** The system's `gatheringCraftingCheck.enabled` is written `false` for `simple` and `true` for every other mode.
   A check written where none was stored keeps the failure-result policy an absent one reads as, so the `1.25.0` seed cannot change it later.
3. **PER-TASK MODES ARE REMOVED.** Each task's `resolutionMode` and the slice's `economy.resolutionMode` are deleted.
4. **A NO-ROLL TASK IN A `d100` SYSTEM CONVERTS WHEN ITS AWARDS STAY THE SAME.** A `straight` task in a system that elects `d100` becomes one enabled 100% drop row per result, in result order, when every result fits a drop row, the system's reward rule keeps every row that hits, and the task has no negative gathering modifier.
   A drop row holds a component or item result with a whole quantity of at least one and no quantity formula, property macro, disclosure or recipe; a stray `unit` is ignored, as the award ignores it.
   The reward rule is the slice's own rules when it stores a `rules` object, otherwise the task's legacy `itemSelectionMode`.
   The awards stay the same only until `1.41.0` (§ Gathering System Rules): in a system that stored no `rules` object, a converted task then votes on the reward selection as any d100 task does, so one its siblings outvote is named to the GM and awards its best row alone.
   Each row id is `<task id>-drop-<result id>`, the result's position standing in for a missing or repeated id, suffixed until it is clear of the task's kept rows and of every stored drop-rate adjustment key, so a disabled adjustment never reaches a converted row.
   Drop rows the task already had, including ones stored under the legacy `itemDrops` key, are kept after the new rows, turned off; an entry that is not an object is left out with a console warning naming the system, since it would read as an enabled empty row.
   The result groups are kept, unused, and a kept or switched-off task keeps its stored rows untouched.
5. **EVERY OTHER TASK IN ANOTHER MODE IS SWITCHED OFF.** It gets `enabled: false` and `modeSwitchOff: { mode, reason }`, keeping everything authored on it.
   The reasons are `otherMode`, `limitedRewards`, `gatheringModifier`, `choiceGroup`, `unsupportedResult`, `emptyResults` and `severalResultSets`.
   A task in the elected mode is kept as it is, whatever key its drops are stored under.
   A task switched off for `choiceGroup` can be switched back on once its system's stored mode is Simple or Routed, whose sets hold a choice group; under d100 only a group in its Failure set is allowed.
6. **THE GM IS TOLD.** The pass reports each system's mode, check switch, counts and tie, every converted task and every switched-off task, through the transient `_gatheringModeReport`.
   The active GM sees one toast that names no task.
   When an active task was switched off it is a permanent warning holding only the one-mode lead, the count of switched-off tasks and the console pointer, since a conversion needs no action; otherwise it is an informational toast counting the active tasks converted.
   The console detail carries the mode each system took and each task's name, system and reason, unescaped, the conversions included (§ Migration Notices).
   The detail sends the GM to Show them in the system's gathering tasks to open each switched-off task and switch it back on, and never asks for a task to be rebuilt or deleted.
   Mode names and reasons are the task editor's own: "d100 roll", "Routed by check", "Progressive", "Simple" and "Direct" for the retired `straight`, and the switch-off callout's reason sentences.
   A world where no active task changed sees nothing.
7. **UNTIL THE VERSION MOVES, GATHERING WAITS.** A system whose slice stores no mode has no mode while the world is below `1.38.0`, so on a client that loads before the pass finishes, or in a world whose `gatheringConfig` write failed after its `craftingSystems` write, every task is listed as unavailable until the world is upgraded and every start is refused, never resolved as `d100`.
   Each task keeps its own authored mode for the next pass to elect from.
   A failed write leaves the version unchanged, and the next pass finishes the world as one clean pass would.
   A pass whose version write failed after its `gatheringConfig` write finds every mode stored and reports nothing again.
   That is an accepted limit: no data is lost and each switched-off task still shows its state in validation and on its row, but the GM is not told which tasks were converted.
7a. **EVERY LATER STARTUP ELECTS A SYSTEM THAT STORES NO MODE.** A world at or above `1.38.0` can still hold such a system: one a released `1.37.0` made after a downgrade, or one whose mode write failed when it was created.
   On each startup the active GM, after the migration pass and through the gathering-config write queue, runs the same per-system election over every system whose slice stores no valid mode (`src/migration/gatheringModeStartupElection.js`), with the same report, notice and check-switch write; a slice that keeps its mode is left byte for byte.
   A slice with no stored mode and no task-authored mode stores `d100` and says nothing.
   A startup with nothing to elect writes nothing; a failed write is logged and tried again at the next startup.
   Until that pass runs, and while no GM is online, the resolver answers such a system as `d100` from the `system` source with its stored check switch, and nothing on a task marks the window: a player is offered each task as a `d100` task, refused with the check-off reason when the switch is off, and otherwise rolled as `d100` against whatever drop rows it holds, its run recorded as a `d100` run.
   The trace is the election itself: the first GM startup after the window stores the mode its tasks used and tells the GM, in the notice above, which tasks were converted or switched off.
   A system made by this release stores its mode when it is created, so this window opens only after a downgrade or a failed creation write.
8. **RUNS IN PROGRESS FINISH IN THEIR START MODE**, timed and blind, whatever the pass did to their task.
   A run with a start snapshot resolves against it.
   A run with none resolves against its live task: a kept task in the mode the system elected, which is its own, and a converted task as `d100` with the same awards.
   Below the version, while its slice stores no mode, it resolves its library task in that task's own authored mode, so it matures and awards what it would have while the pass has yet to run.
   A switched-off task's snapshotless run reads that task from the system's library, which composition no longer offers, in the mode its `modeSwitchOff` names with the check read as on, so it matures and awards what it would have; the task stays switched off for new attempts.
   Snapshotless runs exist in released versions: through `v1.9.10` a targeted timed run took a snapshot only when its task was `d100` or its environment or task carried rich gathering data, as a blind one did through `v1.6.0`; every targeted run takes one from `v1.10.0`, and an opaque-blind run has kept one in its GM-only record since `v1.7.0`.
9. **IMPORT SHARES IT.** `migrateExportPayload` applies the same per-system election to a bundle whose slice stores no mode, in both schema branches, after every other step (`import-export/spec.md` § Migration of older exports).
   `game.fabricate.importFromPack` runs the same election on the pack it is handed before it imports, so a raw old pack gets the same tasks and the same import report rows as the file import, without a change to its published contract.
   In the import report a converted task is told under Changed on import and does not count as needing attention; a switched-off task needs attention, and its row gives its reason and says to open it to see what it needs, then switch it back on.
10. **THE DOWNGRADE LOSES DATA.** `downgradeLosesData: true`.
    The released `1.37.0` reads each system's stored mode and keeps its switched-off tasks switched off, so a downgraded world runs as it did; a system it makes stores no mode, and rule 7a elects one at the next upgraded startup.
    The narrower early-access `1.37.0` builds made before the gathering mode resolver read each task's own mode, which this pass removes, so there every task of a Routed, Progressive or Simple system resolves as `d100`.
    Converted tasks keep working as `d100` everywhere.
    The registry label names this loss.

#### Scenario: an ordinary d100 world

- **WHEN** a world at `1.37.0` holds only `d100` tasks
- **THEN** the active GM's pass stores `d100` and the check on for each system, and keeps every task enabled with only its own mode removed
- **AND** the GM sees no notice

#### Scenario: a mixed system

- **WHEN** a system holds two `d100` tasks, a `straight` task whose two results fit drop rows under an all-drops rule, and a `routed` task
- **THEN** the system stores `d100`, the `straight` task awards the same items through two 100% rows, and the `routed` task is switched off with `otherMode`
- **AND** the GM's toast counts the one switched-off task, as a permanent warning, and the console detail names the converted one

#### Scenario: a system a downgrade made

- **WHEN** a world downgraded to the released `1.37.0` gains a system whose tasks are `routed`, and upgrades again
- **THEN** the next startup's election stores `routed` for that system and the check on, and leaves every system that kept its mode byte for byte
- **AND** a later startup with nothing to elect writes nothing

### Gathering Routed Tier Ids (`1.39.0`, `downgradeTo: '1.38.0'`, pure, non-mutating, idempotent)

A Routed gathering result set used to receive the check outcome named like it; from this release it receives the outcomes its `checkOutcomeIds` lists, as a crafting recipe's does (`gathering-and-harvesting/spec.md` § System routed check resolution).
The pass (`src/migration/migrateGatheringRoutedTierIds.js`) writes those ids so that every tier routes by id exactly as it routed by name.

1. **EVERY STORED TIER HAS AN ID.** A tier of either routed list stored with no id is given `<fixed|relative>-tier-<n>`, its place in its list, suffixed until it is clear of every id in both lists, in the same write as the system.
   The gathering check normaliser gives a tier read without an id the same id, never a random one, so a tier stored without one later still keeps the id its sets list.
2. **EVERY SET LISTS THE TIERS NAMED AFTER IT.** For each task of each system, whatever its mode, each result set other than the Failure set lists the id of every tier, in both the fixed and the relative list, whose trimmed, case-folded name equals its own.
   A tier several sets are named after is written onto each of them, so it stays ambiguous and stays refused, and a tier with no name is listed nowhere and still fails plainly.
   A set named after no tier lists nothing and is still never awarded.
   When a tier of the active list and one of the other list hold the same id, only the active tier's name is written, so the active tier never reaches a set named after the other one.
3. **IDS A SET HELD BEFORE ARE REPLACED.** A release before `1.39.0` kept `checkOutcomeIds` on a gathering set but routed by name alone, so the pass replaces what a set held with the ids of the tiers it is named after.
   The same names give the same ids, so a second pass changes nothing.
   A pass that cannot finish throws a `FatalMigrationError`, so the runner rolls back and the version stays below `1.39.0`.
4. **THE GM IS TOLD.** The pass reports, for each Routed task, each set named after no tier and each tier several sets are named after, counting the active tier list alone, through the transient `_gatheringRoutedTierReport`.
   A task of another mode is mapped but not reported, since it routes nothing.
   The active GM sees one toast counting both, a permanent warning when several sets are named after one tier, since a roll on it is refused, and an informational toast otherwise; the console detail names each set or tier with its task and system (§ Migration Notices).
   A world where every set lists one tier sees nothing.
5. **RUNS IN PROGRESS END AS THEY WOULD HAVE.** A start snapshot taken by this release records `routing: 'tierIds'`.
   One without it lists its Routed sets by name against its start check when it is read, as this pass would, so a run in flight at the upgrade routes as it did.
   A run with no snapshot reads its live task, which this pass has mapped.
6. **IMPORT SHARES IT.** `migrateExportPayload` applies the same mapping, after the mode election, to a bundle whose `fabricateVersion` is below `1.39.0` or records none, in both schema branches.
   A bundle that records no release is accepted and mapped, so a set its maker deliberately left unlisted, but named after a tier, is listed on it: an accepted limit, since every bundle this release makes records it.
   `game.fabricate.importFromPack` maps a raw pack as a file is mapped, when it records a release below `1.39.0` or none; a pack `prepareForImport` prepared, which carries `worldScopeRefusals`, was mapped then and is left as it is.
   The import report lists each set named after no tier and each tier several sets are named after as needing attention.
   Tier ids travel with their check, so nothing is remapped, a copy included.
7. **THE DOWNGRADE KEEPS DATA.** `downgradeLosesData: false`.
   The released `1.38.0` ignores `checkOutcomeIds` on gathering sets and routes by the unchanged names, so the downgraded world routes as it did before the upgrade.
   A set renamed, a check outcome renamed, or an outcome listed or unlisted, after the upgrade routes differently there.
   Upgrading again runs no pass, since the stored version is already `1.39.0`, so nothing made or changed on `1.38.0` is reassigned.
   A set renamed there keeps the outcomes assigned to it before, and is awarded on those, not on the outcome it is now named after.
   A set added there has no outcome assigned, and an outcome added there is assigned to no set, so a success roll on it is refused and a failing one awards nothing.
   This is an accepted limit with no standing report, since after this release a set may rightly have a name that differs from the outcomes assigned to it.
   The registry label states both directions under the `DOWNGRADE_LOSSLESS_FOR_DATA` and `REUPGRADE_KEEPS_EARLIER_ASSIGNMENTS` caveats.

#### Scenario: a world routed by name

- **WHEN** a world at `1.38.0` holds a Routed task whose sets are named for its check's tiers, and one set named for none
- **THEN** each named set lists its tier's id, the task awards what it did, and the GM is told of the set named after no tier
- **AND** renaming the tier in the Checks Studio afterwards changes which set it awards to nothing

### Gathering Progressive Events (`1.40.0`, `downgradeTo: '1.39.0'`, pure, idempotent)

Progressive gathering used to roll no ordinary environment event; from this release it rolls them as every other mode does, unless the system's rules store `progressiveEvents: false` (`gathering-and-harvesting/spec.md` § Gathering Rules).
The pass (`src/migration/migrateGatheringProgressiveEvents.js`) keeps them off where a system already resolves progressively, so its tasks behave as before.
Its version is the one constant `GATHERING_PROGRESSIVE_EVENTS_VERSION`, which the registry entry and the import gate both read.

1. **WHICH SYSTEMS ARE MARKED.** The pass writes `progressiveEvents: false` on a slice whose rules store no value and that either stores the mode `progressive`, or stores a mode and holds a task whose `modeSwitchOff.mode` is `progressive`, since such a task comes back once the system is switched to Progressive.
   A stored value is never rewritten, so a second pass changes nothing.
   Every other rule reads as it did: a slice with no `rules` object stores the switch alone, which authors no rules, and an empty one is written out as the defaults it read as.
   A pass that cannot finish throws a `FatalMigrationError`, so the runner rolls back and the version stays below `1.40.0`.
2. **THE GM IS TOLD.** The pass reports each system it marked through the transient `_gatheringProgressiveEventsReport`, and the active GM sees one informational toast that opens by saying that Progressive gathering now rolls environment events and then names each system whose Progressive tasks keep events off, with where to turn them on.
   A world where no system was marked sees nothing.
   Import and the startup election report no such line.
   Gathering settings › Readiness still lists an optional finding for every Progressive system whose rules keep events off, however they came to, so an imported or elected system is pointed to its switch too (`ui-system-studio/spec.md`).
3. **RUNS IN PROGRESS END AS THEY WOULD HAVE.** A start snapshot taken by this release records `progressiveEvents: true` only for a Progressive run that rolls its ordinary events, and records no key otherwise.
   One that records no `true` reads it as `false`, so a run started before the upgrade rolls no ordinary event when it matures.
4. **IMPORT SHARES IT.** `migrateExportPayload` marks a slice the same way, after the mode election, in both schema branches, when the bundle's `fabricateVersion` is below `1.40.0` or records none; `game.fabricate.importFromPack` marks a raw pack as a file is marked, and leaves a pack `prepareForImport` prepared as it is.
   An export stamps the resolved value, `true` or `false`, on a slice that holds Progressive as item 1 reads it, so a bundle that records no release but carries a stamped `true` imports with events on; store-time normalization then drops the `true`.
   A slice that stores no mode, in a world whose migrations stopped below `1.38.0`, is exported unstamped, so a bundle of it recording `1.40.0` or later imports with events on if the import elects it Progressive.
5. **THE STARTUP ELECTION MARKS WHAT IT ELECTS.** A system the startup election elects (§ Gathering Resolution Mode Election) was made by a release that rolled no Progressive events, so each slice it elects is marked as item 1 reads it.
6. **THE DOWNGRADE LOSES DATA.** `downgradeLosesData: true`.
   The released `1.39.0` rolls no Progressive event, and a save of gathering settings there drops the stored `progressiveEvents`.
   It also reads a marked system that stored no rules as holding the default ones, where each of its places kept its own legacy selection mode, limit and event policy.
   Upgrading again runs no pass, since the stored version is already `1.40.0`: such a system, and a Progressive system made or imported on `1.39.0`, then rolls events in Progressive, so its Rules need checking after upgrading again.
   The registry label states both directions under the `REUPGRADE_TURNS_PROGRESSIVE_EVENTS_ON` caveat.

#### Scenario: a world resolving progressively

- **WHEN** a world at `1.39.0` holds a Progressive system whose rules store no `progressiveEvents`, and a timed Progressive run started there
- **THEN** its rules store `progressiveEvents: false`, the GM is told, and the run matures with no ordinary event
- **AND** turning events on in its Rules removes the key, and the next attempt rolls its events

### Gathering System Rules (`1.41.0`, `downgradeTo: '1.40.0'`, pure, idempotent)

Before this release a place could hold its own event selection, event limit and event outcome, and a d100 task its own reward selection, and they applied only while the place's crafting system stored no `rules` object.
A weather or time-of-day change, or any gathering edit in the Manager, wrote default rules for every system and silently switched them off (#3867).
From this release a crafting system's gathering rules are the only rules its places and tasks resolve under (`gathering-and-harvesting/spec.md` § Gathering Rules).
The pass (`src/migration/migrateGatheringSystemRules.js`) settles each system once, from what its places and tasks resolved under, so they keep behaving as they did where most of them agreed.
Its version is the one constant `GATHERING_SYSTEM_RULES_VERSION`, which the registry entry and the import gate both read.

1. **WHICH SYSTEMS ARE SETTLED.** A system whose slice stores no `rules` object, or one holding the Progressive events switch alone, is settled.
   A system whose slice stores any other `rules` object keeps it byte for byte, since those rules already overrode every place's and task's own.
   A system with places but no slice gets no slice, and reads the default rules.
2. **HOW THE RULES ARE CHOSEN.** Each place votes with the event selection and event outcome `1.40.0` resolved for it: its own value as its store read it, the `hazard*` spellings and the old `successWithHazard` and `failureWithHazard` names included, and an unknown value read as the default.
   Each task votes with its own reward selection, `allDrops` or else `highestRankedDrop`, when the slice stores `d100`, when the slice stores no mode and the task's own mode is d100, or when the task was switched off from d100, since such a task comes back with the mode.
   Each rule takes the value most votes hold; a tie, or no vote, takes the default.
   Rules the defaults already give are not written, so a system whose votes all fall on the defaults reads as before with no `rules` object; written rules keep a stored Progressive events switch exactly as stored.
3. **EVERY PLACE AND TASK IS STRIPPED.** Every place, one whose system no longer exists included, loses `eventSelectionMode`, `eventLimit`, `eventPolicy`, `hazardSelectionMode`, `hazardLimit` and `hazardPolicy`, and every library task loses `itemSelectionMode`.
4. **THE GM IS TOLD ONLY WHAT CHANGED.** The transient `_gatheringSystemRulesReport` names each system the pass settled with the rules it took, and each place and task of a settled system whose rules now differ from those it resolved under, with each rule's old and new value.
   The active GM then sees one permanent warning toast, and the console lists each of them.
   A world where nothing behaves differently sees no toast.
   In a system that stored rules nothing changes, because `1.40.0` wrote the defaults on every save, so a stored default is no sign of a GM's choice; there the console alone names an own value that was not the default and differed from the system's rule, as one the rules already overrode.
5. **A HALF-FINISHED PASS IS SAFE TO REPEAT.** The rules are written in the gathering config leg, before the environments leg.
   When the config leg is saved and a later leg or the version bump fails, the deferred pass still carries the report and the GM is told on that pass, since places already follow the stored rules and the next pass cannot name them again.
   The next pass finds the rules stored, keeps them, and strips what is left.
   When the config leg itself fails nothing was saved, the GM is told only of the deferral, and the next pass runs in full, because no write before it reaches `1.41.0` spoils what it votes on.
   A pass is deferred by a corpus it cannot read, a leg that fails to write, or a fatal error in an earlier pending pass, and Fabricate still loads and saves meanwhile.
   So the keys follow the world's version (`awaitsGatheringRulesUpgrade`, beside `awaitsGatheringModeUpgrade`): while the stored `migrationVersion` is below `1.41.0`, every write keeps a place's six keys and a task's `itemSelectionMode` as stored, neither defaulted nor validated, and leaves a slice that stored no `rules` without them, or with its Progressive events switch alone.
   A rule the GM edits in that state is stored, as the GM's own, and the next pass keeps that system's rules as they stand and takes no vote for it.
   A value that is no version, which only a missing setting reads, counts as upgraded; a fresh world reads `0.0.0`, and waits only until its first load has run every pass.
   Nothing at runtime reads a kept value: a composed place carries none of them, and the runtime task projection never carries `itemSelectionMode`.
   So the `1.38.0` election reads the same slice before and after such a write.
   A pass that cannot finish throws a `FatalMigrationError`, so the runner rolls back and the version stays below `1.41.0`.
6. **RUNS IN PROGRESS END AS THEY STARTED.** A start snapshot records the rules the run resolved under.
   One taken before this release that recorded no `rules` keeps the event selection, limit and outcome it recorded of the place's own, and one that recorded that the task's own reward selection was used keeps that selection.
   A run with no snapshot task resolves against its live place, so it follows its system's rules.
7. **IMPORT SHARES IT.** `migrateExportPayload` settles a bundle's one system the same way, after the Progressive events mark, in both schema branches, when the bundle's `fabricateVersion` is below `1.41.0` or records none; `game.fabricate.importFromPack` settles a raw pack as a file is settled, and leaves a pack `prepareForImport` prepared as it is.
   The import report lists each changed place and task under "Changed on import", out of the attention count (`import-export/spec.md`).
8. **WRITERS THAT STILL SEND THE OLD KEYS.** From `1.41.0` the environment store drops the six place keys from every record it normalizes, and a write through its API that carries any of them logs one console warning naming them, once the write is accepted; a refused write warns of nothing.
   Both task normalizers drop `itemSelectionMode`.
   Before `1.41.0` the keys follow item 5, and the warning stays silent for the stored ones a write keeps.
9. **THE DOWNGRADE LOSES DATA.** `downgradeLosesData: true`.
   The released `1.40.0` reads each system's stored rules, or the defaults where none were stored, so every place and task behaves as upgraded, but the places' and tasks' own values are gone.
   Upgrading again runs no pass, since the stored version is already `1.41.0`: a place or task imported on `1.40.0` with its own rules then follows its system's rules, so its Rules need checking after upgrading again.
   The registry label states this under the `REUPGRADE_DROPS_PLACE_EVENT_RULES` caveat, and the listing under `CHANGED_PLACES_AND_TASKS_LISTED`.
   The `1.38.0` election (§ Gathering Resolution Mode Election) still reads a task's own `itemSelectionMode` for a slice that stores no rules, which after this pass happens only for a slice with no mode, that is after a downgrade and a re-upgrade; a stripped task reads as the default there.

#### Scenario: places that kept their own event outcome

- **WHEN** a world at `1.40.0` holds a d100 system with no `rules` object, two of its places storing `eventPolicy: "failureWithEvent"` and one storing the default
- **THEN** the system's rules store `eventPolicy: "failureWithEvent"`, no place keeps a value of its own, and the GM is told, the console naming the one place that changed
- **AND** a later weather change leaves every place resolving `failureWithEvent`

### Subject Modifier Mark Seed (`1.33.0`, `downgradeTo: '1.32.0'`, pure, clone-first, idempotent)

Records the mark that keeps every existing subject check-modifier pick rolling, now that under `bySubject` an activity check's `defaultModifierIds` BOUNDS the subject's pick rather than merely defaulting it (`resolution-modes/spec.md`).

1. **WHY IT EXISTS.**
   `CraftingSystemManager._normalizeCheckModifierSelection` emits `defaultModifierIds` unconditionally, so a check whose GM never toggled a single catalogue row "Selectable" is persisted as an EMPTY ARRAY rather than as an absent key — and an empty mark bounds every pick away.
   The resolver's absent-mark branch is therefore unreachable for persisted data, and without this pass the upgrade would silently stop applying every pick those worlds authored, on the one rule whose whole purpose is to let a record pick its own.
2. **THE MARK IS SEEDED FROM THE SUBJECTS, PER ACTIVITY.**
   For each of the three activity checks under `bySubject` whose mark is an AUTHORED EMPTY array, the mark becomes the union of what that activity's OWN subjects already pick — recipes for `craftingCheck`, component salvage for `salvageCraftingCheck`, gathering tasks for `gatheringCraftingCheck` — in first-seen authored order, de-duplicated, and INTERSECTED with the world modifier catalogue (the union of the world library and any surviving in-system copy, exactly as the resolver reads it).
   The intersection DECLINES to write an unknown id and never prunes one: `resolveEligibleModifierIds` drops an id the catalogue does not know, so such an id contributed nothing before the pass and must contribute nothing after it.
3. **EVERY INHERITING SUBJECT OF THAT ACTIVITY IS PINNED TO AN AUTHORED PICK OF NOTHING, AND THIS HALF IS NOT OPTIONAL.**
   Under `bySubject` a subject with no authored pick resolves the MARK itself, so a record that never opened the picker rolled nothing while the mark was empty and would start rolling the whole seeded union the moment the seed landed — a larger behaviour change than the one this pass prevents, and one landing on the majority of records.
   An authored `[]` is a real pick of zero (`src/utils/checkModifierPicks.js`), which is exactly what those records were already rolling.
   This is the same trade the `1.29.0` force-list fold makes: explicit state is written so a semantic flip changes no outcome.
   It is NOT the seeding that `### Canonical-Write and Legacy-Read Policy` forbids, because the written `[]` and the absence it replaces do NOT mean the same thing once the mark is non-empty — that is precisely why it must be written.
4. **BOTH HALVES FIRE TOGETHER OR NOT AT ALL.**
   When the union is empty there is no mark to seed, no subject is pinned, and the world is left byte-identical — so a world that never used the rule, and one whose subjects picked only ids the catalogue no longer knows, are both untouched.
5. **NOTHING ELSE IS TOUCHED.**
   An authored NON-EMPTY mark is the GM's own answer and is never widened, because a pick the check refuses is exactly the state this migration repairs.
   A NON-ARRAY mark is the unknown-basis sentinel and bounds nothing already.
   The other three rules read the mark as the SOURCE rather than as a bound, so an empty one already means "nothing rolls" there and seeding it would ADD modifiers to every roll.
6. **IDEMPOTENT**, guarded by the seeded mark itself: a second pass finds a non-empty mark and returns at the same test that made it non-empty.
7. **THE EXPORT-PAYLOAD UPCAST RUNS THE SAME PER-SYSTEM TRANSFORM ONLY ON A BUNDLE BELOW SCHEMA `6`** (an absent or non-integer `schemaVersion` included), on either branch, over the bundle's one system with its own recipes and gathering slice, ordered AFTER the `1.28.0` character-libraries lift so the catalogue the intersection needs is known.
   It is keyed on the bundle's own version rather than run branch-independently, because its guard is the DATA SHAPE this change turned into an answer: seeding a bundle exported since `1.33.0` would restore a mark the GM deliberately emptied and pin every sibling subject on every export/import round trip, breaking the selection triple's round-trip requirement (`import-export/spec.md` § Round-trip integrity).
   A bundle below schema `6` predates the upgrade by construction, so only there is the empty mark the un-asked question this pass repairs; a schema-`6` bundle exported before the upgrade is the accepted residual.
8. **THE DOWNGRADE IS LOSSLESS**, in data and in behaviour, and is declared `downgradeLosesData: false`.
   Nothing is removed: the pass only adds ids to a mark and an empty pick to a record that had none.
   `1.32.0` reads the mark as a plain default rather than as a bound, so a subject with its own picks rolls exactly those picks there, and one carrying the authored `[]` resolves to no eligible modifier — which is what it resolved to under the empty mark it used to inherit.

Mutated setting keys: `craftingSystems`, `recipes` and `gatheringConfig`.

### Component Essence Sections (`1.32.0`, `downgradeTo: '1.31.0'`, pure, idempotent)

Elects each world component's `essences` map and marks every existing component membership record's `inherit.essences` switch, now that `essences` is a component world-default section (`## Scoped Entity Definitions` `### Component scope` requirement 2a).

1. **WHY IT IS A THIRD PASS RATHER THAN A WIDER `1.30.0`.**
   `1.30.0` has already run in every world that has upgraded, and it wrote each component membership record with an `inherit` map naming `category` alone.
   Adding `essences` makes `normalizeInherit` read an ABSENT key as INHERITING, so the moment a world map existed every one of those records would follow it whatever its own crafting system authored.
   `1.30.0` cannot be widened retroactively: its per-pair guard never rewrites a membership record a previous pass already wrote, precisely so a re-run cannot overwrite a GM's later edit.
2. **THE WORLD MAP IS ELECTED FROM THE DONOR** — the OLDEST system, by stored corpus position under the `1.30.0` exception, that still holds an in-system row for the component — as that row's normalized `essences`.
   An EMPTY donor map elects NOTHING, on the absence-preserving rule `category` follows: the world saying nothing is not the world saying "none".
   A world default already carrying a map is kept and never re-elected.
   No constraint applies: the map carries no reference, and `{}` is a storable override, so the section is not fallback-exposed.
   A malformed payload, system or record is SKIPPED rather than repaired, with one stated exception: an unusable `defaults` map is REPLACED with an empty one, because the election needs somewhere to land; the per-entity records inside it are not repaired.
3. **EVERY MEMBERSHIP RECORD IS MARKED BY EQUALITY**, absence reading as empty: a record whose system's own row equals the elected map is marked `inherit.essences: true`; one that differs is marked `false` and carries its own map on the record, exactly as `category` carries its own token.
   A record with no in-system row left has nothing to preserve and is marked inheriting, so a later re-add starts from the world map — the read union draws nothing for it until then.
   **THE TWO ABSENCES ARE DIFFERENT AND THE PASS MUST NOT CONFLATE THEM**, which is stated because the first implementation did.
   "No row LEFT" is the branch above; a row that EXISTS and carries no `essences` key is a system that authored NONE, so it reads as the empty map and therefore OVERRIDES a non-empty elected map rather than following it.
   Conflating them handed such a system another system's values, which is the one thing this rule exists to prevent, and it is unreachable from the module's own writes — the normalizer always emits the key — while reachable through the export upcast, a third-party bundle and a hand-edited payload, which is exactly the corpus this pass is written to survive.
   Resolution at migration time is therefore unchanged BY CONSTRUCTION: an inheriting record equals the world map it now follows, and an overriding one answers its own in-system row.
   **THE PAIR IS NORMALIZED ONCE, AT THE GROUPING, AND READ BACK FROM NOWHERE ELSE.**
   Both ids are trimmed where the records are grouped and the trimmed pair is what every later lookup uses, because a donor looked up by an untrimmed id finds nothing — and the failure is silent and wrong rather than skipped: no map is elected and every record is marked inheriting.
   A padded id is unreachable from the module's own writes, which trim on load, and reachable from a GM repair macro that writes the setting by hand.
4. **IDEMPOTENT PER ENTITY.**
   An entity ANY of whose records already carries a boolean `inherit.essences` has been decided — by this pass, by `1.30.0`, or by a GM — and is left alone, world map and records both.
   The guard is per entity rather than per record because the election is per entity: re-electing a map an earlier run declined, from a donor whose row has since changed, would move every system that run marked inheriting.
   A record added to a decided entity afterwards keeps the omitted switch "add to system" gave it.
5. **THE `1.30.0` PASS APPLIES THE SAME RULE TO THE RECORDS IT WRITES**, through the one exported marker, so a world reaching both passes in one run and a world that ran `1.30.0` long ago converge on the same corpus, and this pass then finds nothing to do.
   **THE EXPORT-PAYLOAD UPCAST RUNS IT TOO**, over the one-system corpus after the shared `1.30.0` transform: a bundle exported between `1.30.0` and `1.32.0` already carries membership records the per-pair guard leaves untouched, so without it they would reach the destination with no switch and follow whatever world map the destination elected.
6. **THE DOWNGRADE IS NOT LOSSLESS**, and is declared `downgradeLosesData: true` with the literal string `DOWNGRADING IS NOT LOSSLESS` in the `label`.
   The elected map is a copy of in-system data and its loss costs nothing, but a world map a GM edits after this pass is authored data `1.31.0`'s `COMPONENT_SECTIONS` does not name: `normalizeWorldDefaults` drops the key on read and the next world-scope save drops it from the setting, while the inheriting systems' in-system rows still hold the pre-edit values — so the edit stops reaching them and is then gone.
7. **The `label` string is the one string a GM ever reads about this migration**, so it says which values each component now carries, which systems inherit them and which keep their own, that no system changes behaviour, and what a downgrade costs.

Mutated setting keys: `fabricate.componentScope` (`defaults` and `membership`).

### Tool Requirement Sections (`1.31.0`, `downgradeTo: '1.30.0'`, pure, idempotent)

Records every existing tool membership record's OWN `prerequisites` and `bonus` as an override, now that both are world-default sections (`## Scoped Entity Definitions` `### Tool scope` requirement 1a).

1. **WHY IT IS A SECOND PASS RATHER THAN A WIDER `1.30.0`.**
   `1.30.0` has already run in every world that has upgraded, and it wrote each tool membership record with an `inherit` map naming only the two sections that existed then.
   Adding two more makes `normalizeInherit` read an ABSENT key as INHERITING, so every one of those records would claim to inherit a world default for a value its own crafting system authored.
   `1.30.0` cannot be widened retroactively: its per-pair guard deliberately never rewrites a membership record a previous pass already wrote, precisely so a re-run cannot overwrite a GM's later edit.
2. **THE VALUE COMES FROM THE IN-SYSTEM `Tool` RECORD OF THAT PAIR'S SYSTEM**, which is the value that system resolves today while `## CraftingSystem` requirement 36 makes the in-system record decide every key it carries.
   Copying it onto the membership record with the switch OFF is therefore behaviour-preserving BY CONSTRUCTION rather than by fixture choice.
   An absent in-system value is filled with the canonical empty gate or empty bonus, on the same rule requirement 6 above states for the same reason.
   A membership record whose system or tool is gone still gets the canonical empty and both switches off: leaving it inheriting is the one state this pass exists to prevent, and there is no system left whose value could be preferred.
3. **IDEMPOTENT PER SECTION.**
   A record already carrying an authored `inherit` entry for a section is left alone, switch and stored value both.
   That is what makes a re-run, and a run after `1.30.0` already wrote the pair, a no-op — and what stops the pass undoing a GM who has since flipped a section back to inheriting.
4. **NO WORLD DEFAULT IS WRITTEN**, on the unknowable-provenance rule requirement 7 above records for the pair.
5. **DOWNGRADE IS DATA-LOSSLESS IN BOTH DIRECTIONS.**
   The pass only ADDS membership-record keys, and `1.30.0`'s `TOOL_SECTIONS` does not name them, so `normalizeMembership` drops them on read there and the crafting system's own values keep deciding.
   Nothing a GM authored is removed or rewritten by either direction.

Mutated setting keys: `fabricate.toolScope` (membership records only).

### World-Scope Entity Migration (`1.30.0`, `downgradeTo: '1.29.0'`, pure, non-mutating, idempotent)

This migration gives the world ONE record per component, essence and tool instead of one per crafting system.
The pass (`src/migration/migrateWorldScopeEntities.js`) creates a WORLD ENTITY per resolved source item across every system, re-keys every other member of the group to that id, rewrites every reference the re-key invalidates, and writes one fully-overriding SYSTEM MEMBERSHIP RECORD per original definition.
It mutates no input, throws no `FatalMigrationError`, and returns the ORIGINAL object for any key it did not change.

**The identity divergence this migration accepts is REPAIRED BY THE READ UNION, not by a second pass.**
The world entity and the in-system record are equal at migration time by construction, and they diverge on the first post-migration identity edit, because every shipped identity writer writes the in-system copy.
While `## CraftingSystem` requirement 36 holds, the read union re-derives world IDENTITY FROM the in-system record at READ TIME — a clause kept verbatim when the blanket key rule beside it was retired — so the divergence is resolved on every read by the same mechanism that answers it — never by a boot-time rewrite of the three settings, which could not hold anyway: the component metadata refresh bound to the item-update hook rewrites `name`, `img` and `description` in place at any point in a session.
The divergence is also REPORTED once per session to the active GM, as a disclosure; nothing is written by that report.

1. **GROUPING: components and tools by TRANSITIVE CLOSURE over source-reference sets; essences by trimmed `id`.**
   The key is deliberately not a single canonical field, because two systems that registered the same Item by different routes carry different ones — so the pass unions over `{originItemUuid, registeredItemUuid, ...aliasItemUuids}` and their legacy `sourceUuid`/`sourceItemUuid` aliases.
   Union-find is permutation-invariant, so the entity PARTITION is set-equal under a shuffled corpus.
   A tool with no source references of its own resolves through its `componentId`, applying the same derivation the crafting-system normalizer applies on load; the migration must do it itself, because it runs on raw settings before any manager load.
   An essence has no source item, so there is no reference set to close over; its id is instead a PER-SYSTEM MINTED IDENTIFIER whose shape depends on the authoring route — a `crypto.randomUUID()` from the admin store's system-side create (since removed), or a name-derived slug from `mintEssenceId`, either one lowercased and per-system-uniquified by `_normalizeEssenceDefinition`.
   **THIS PASS THEREFORE GROUPS ONLY THE IDS THAT LITERALLY COINCIDE AND RE-KEYS NONE OF THEM**, so no essence reference is rewritten here and this pass's re-key map carries no essence leg.
   Behavioural equivalence ACROSS systems — two systems' `fire`, which on the commonest authoring route were never going to share an id — is not decided here at all: § Equivalent World Essence Merge (`1.34.0`) resolves it, and its requirement 1 states why the stable-slug premise this requirement used to assert had to be retracted.
2. **AN UNLINKED DEFINITION BECOMES ITS OWN WORLD ENTITY AND IS NEVER MERGED** — not with another unlinked definition of the same name, and not with a linked one.
   Two unlinked "Ash Salt"s in two systems are not provably the same thing, and merging on a name would be a silent irreversible content change made on a guess.
   **THIS IS A RULE ABOUT COMPONENTS AND TOOLS, AND SINCE `1.34.0` IT IS SCOPED RATHER THAN TYPE-GENERAL.**
   Its force comes from the SOURCE ITEM: a component or a tool HAS one, so a definition that left it unset withheld the one fact that could have proved identity, and a name is a guess standing in for evidence that was available and not given.
   An essence has no source item at all (requirement 1), so there is no withheld evidence to respect and nothing a name stands in for — which is why § Equivalent World Essence Merge DOES merge two same-name world essences whose canonicalised `(name, macro, effectSource)` triples match, and why that is not an exception to this requirement but a consequence of the asymmetry its own requirement 2a states.
3. **"OLDEST" IS STORED CORPUS POSITION, and this is a DECLARED exception** to § Migration Registry's rule that a migration MUST NOT depend on corpus order, taken under the three conditions that rule states.
   Systems carry no timestamp and `randomID()` is not time-ordered, so array position is the only age fact the corpus holds.
   On a disagreement the OLDEST contributing definition wins every DISPLAY identity field AS A UNIT, never field-by-field, so no chimera identity is minted
   **The THREE SOURCE-LINK fields are UNIONED across the group instead, because donor-wins would DELETE data there.**
   Union-find guarantees only that a group is CONNECTED, not that every member shares a reference with the donor: in a chain A-B-C where C shares a uuid with B and nothing with A, taking A's links as a unit deletes the uuids only C claimed, and an owned Item sourced from one of them stops resolving at the source-reference tier.
   The donor's `originItemUuid` and `registeredItemUuid` stay the primaries and every member's references are collected into `aliasItemUuids`, so the set may only ever WIDEN.
   EVERY rename is reported by name with both systems, while a byte-identical group produces none.
4. **The ID-CLAIM LADDER is deterministic**, so a re-run chooses identically: the oldest contributing id if unclaimed, else the next-oldest if unclaimed, else `<oldestId>-w<n>` with the smallest unclaimed `n >= 2`.
   Steps 2 and 3 exist because component and tool ids are NOT globally unique — copy-import preserves them.
   **The SAME ladder governs COPY-MODE IMPORT's binding of an incoming entity to a destination world entity**, with the ranked intersecting candidates in place of the group's members: it is what makes that binding INJECTIVE, and its middle rung is what makes a re-import idempotent rather than adding one world entity per run (`import-export/spec.md` -> Copy-mode identifier rebinding).
5. **The map is built and applied PER SYSTEM, and a pair that cannot be re-keyed safely is REFUSED ENTIRELY**: no lift, no re-key, no membership, and the pair's own definitions are byte-identical to their input.
   **"Byte-identical" is scoped to the refused pair's own definitions and their ids, and this qualification is load-bearing.**
   Refusal is per `(system, entityType)`, so a system whose COMPONENTS pair is refused while its TOOLS pair is accepted still has its `component.salvage.toolIds` rewritten — those are TOOL references, and the tools pair was not refused.
   What the refusal withholds is the component pair's own lift, re-key and membership.
   A refusal is also not always caused by this migration: a system carrying a NATIVE duplicate definition id fails the output-uniqueness invariant on its own.
   Because a refusal removes that system's definitions from every group they belonged to, it can change ANOTHER system's elected identity donor — which is reported by name like any other identity change, and named with the refusal reason in the GM notice's console detail.
   TWO invariants decide it, and the second is a POST-condition rather than a pre-condition.
   DISJOINTNESS: the map's image must not intersect its key set, or a single simultaneous lookup is not idempotent.
   OUTPUT UNIQUENESS: the ids the pair emits must be unique, because disjointness alone does not forbid an output id colliding with an id in the same pair that was NOT re-keyed, and such a duplicate is silently last-wins in both index builders — making a definition unreachable with no error.
   Refusing a pair removes its definitions from every group they belonged to, which can change another group's identity donor, so the derivation is iterated to a FIXED POINT; the refusal set only grows and is bounded by the number of `(system, entityType)` pairs.
6. **Every membership record is created with EVERY SECTION OVERRIDDEN**, each value copied verbatim from that system's own definition, so nothing inherits at migration time and every system's resolved behaviour is unchanged.
   A component record carries `category` verbatim — `general` is a legitimate stored token on an override — and its own `tags` with no `mutedTags`.
   **Its `essences` switch is the ONE exception to "every section overridden"** (`1.32.0`): it is decided by EQUALITY with the elected world map through the marker `### Component Essence Sections` owns, so a system whose map equals the donor's is created INHERITING it — which changes nothing, because the two are equal — and one that differs is created overriding with its own map.
   An essence record carries `effectSource` and `macro` and its `enabled` flag; a tool record carries `breakage`, `onBreak`, `prerequisites`, `bonus`, the seeded `repairRequirements` and its `enabled` flag.
   `prerequisites` and `bonus` joined at `1.31.0` and are written UNCONDITIONALLY, defaulting an unauthored one to the canonical empty gate and empty bonus rather than leaving the section absent — `Tool` mints both on construction, so a raw record without them ALREADY resolves to exactly those values, and an absent section under an `inherit: false` switch would fall back to the world value instead.
7. **WORLD DEFAULTS ARE ELECTED FROM THE DONOR** - the OLDEST contributing system, the same donor that wins identity, extending the oldest-wins rule from identity to behaviour.
   SIX sections took one at `1.30.0`: component `category`, essence `effectSource` and `macro`, and tool `breakage`, `onBreak` and the seeded `repairRequirements`.
   A SEVENTH, the component `essences` map, joined at `1.32.0`: elected here for a world that has not yet reached `1.30.0`, and by `### Component Essence Sections` for one that has, on the same donor rule; it carries no reference and needs no constraint, and an empty donor map elects nothing.
   **TWO are excluded, for two DIFFERENT reasons.**
   Component `tags` is excluded because the tag merge is ADDITIVE with no inherit switch, so a world tag list is granted to EVERY member system at once - a hazard independent of who the donor is.
   The world tool-breakage authority is excluded because its problem is unknowable PROVENANCE rather than an ambiguous donor: the pre-flip normalizer minted a concrete `toolSpecific` on every save, so `### Tool scope` requirement 5's every-existing-value-is-AUTHORED rule applies and there is nothing to lift.
   Tool `prerequisites` and `bonus` are excluded at `1.31.0` on that same provenance rule and for the same structural cause: `Tool#toJSON` emits both keys on EVERY save, so a persisted `{enabled: false}` is the normalizer's mint and a GM's deliberate "nothing required" written identically (`### Tool scope` requirement 1a).

   **FIVE CONSTRAINTS can decline an individual SECTION**, and a declined section simply gets no world default and is reported.
   Nothing is lost by a refusal, which is why refusing is always the safe answer: every membership record still OVERRIDES every section with its own system's value verbatim, so resolution at migration time is unchanged either way and a world default only ever matters for a system added LATER or an override cleared later.
   (0) **EVERY LIVE MEMBER OF THE GROUP MUST HAVE AUTHORED THE SECTION** - `worldScopeDefaults.js` names this CONSTRAINT 0, and it is numbered from zero because it is applied BEFORE the four addressability rules and can decline a section every one of them would have accepted.
   It is what makes the paragraph above true BY CONSTRUCTION rather than true only of the corpora that happened to be tested, and it binds the THREE FALLBACK-EXPOSED sections: component `category`, tool `breakage` and tool `onBreak`.
   A membership record cannot express an EMPTY override for any of the three, so a member that authored nothing carries an ABSENT section, and an absent section under an `inherit: false` switch resolves to the WORLD value (`## Scoped Entity Definitions` requirement 2).
   Electing a donor value for a section some member left unauthored would therefore hand that member the donor's category, breakage mode or on-break action at migration time, which is the exact condition this election was granted on.
   **Why an empty override is inexpressible differs between `category` and the two tool sections, and both reasons are stated because only one of them generalizes.**
   For `category` it is the shape rule: `coerceComponentSection` coerces `''` to ABSENCE, so an empty category cannot be stored at all.
   For `breakage` and `onBreak` it is a NAME COLLISION with the surviving in-system record rather than a normalizer quirk - both are spelled identically at world scope and on the shipped `Tool`, so an override of `{}` would ERASE a live in-system block instead of meaning "no breakage".
   **That erasure is LIVE for an INHERITING member and DORMANT for an OVERRIDING one, so the decline is kept rather than relaxed.**
   `## Scoped Entity Definitions` requirement 15's clause 1a answers an INHERITING section from the world default and applies it onto the shipped field name, so a `{}` override DOES reach a live in-system block for a system whose switch is on.
   That is what makes this decline load-bearing rather than precautionary, and it is also what makes the 1372 transition safe: no world default is written for a section any member left unauthored, so a later inherit switch has nothing to fall back INTO.
   An OVERRIDING section is still answered by the in-system record, so that block is still where a GM's post-migration edits land.
   `effectSource` and `macro` are exempt for exactly the converse reason: they are NEW section names that collide with nothing the in-system record carries, so `{}` and `null` are storable overrides, both are written UNCONDITIONALLY onto every membership record, and no member is ever left falling back.
   `repairRequirements` is exempt because it is not a resolver section at all - `### Tool scope` requirement 2 answers it from the membership record alone and never reads the world defaults.
   (a) `category` is NEVER the reserved `general` (`### Component scope` requirement 2), because an absence-preserving world category that mints it resets every inheriting system on the first resolve.
   (b) `effectSource` may name only a WORLD-ADDRESSABLE referent (`### Essence scope` requirement 5) - a document UUID, or a component id in the world roster; a non-addressable donor value stays on the system side as an override with the switch off, which that requirement already mandates.
   (c) `onBreak` carries the same addressability rule for a `replaceWith` COMPONENT target; an `itemUuid` target is globally addressable.
   (d) `repairRequirements` is lifted ONLY when every referenced component is a world component that EVERY member system of the group is a member of.
   It is a SEED, copied once when a tool is added to a system and never re-read, so a dangling group is baked silently into a future system's repair recipe with no reader that can report it.
   The alternative - lift freely and validate at add-to-system time - puts the check inside an action that does not exist yet, so it would ship a world default no shipped code can validate; the chosen rule is decidable from the corpus alone and can never produce a dangling seed.
   It is not restrictive in practice, because a single-member group always satisfies it.

   **ALL FIVE ARE DECIDED AGAINST THE SOURCE CORPUS HERE, AND ARE RE-DECIDED AT IMPORT**.
   A membership-filtered export cannot carry the facts three of them rest on: constraint (0)'s every-live-member test was decided over systems the export does not carry, and (b), (c) and (d) may name a component absent from the destination entirely.
   So a carried world default the import would ADD has every section re-evaluated against the DESTINATION's merged corpus, and that corpus is a LOGICAL UNION that includes membership records not yet persisted, because the membership layer is written after the defaults layer (`import-export/spec.md` -> World-default constraint re-check on import).
   Constraint (0) there applies THIS constraint's own authored-section predicate rather than a second one, because the import's inputs include hand-authored payloads whose blank or whitespace `category` carries the key while storing as an ABSENCE — so a key-presence reading of it admits exactly the fallback the constraint forbids.
   Declining at import is lossless for the reason declining here is: every incoming membership record still overrides every section with its own system's value verbatim.

   **The `defaults` SUB-KEY IS WRITTEN whether or not it holds a record**, because seededness keys on key PRESENCE rather than content and the persisted shape must round-trip through the store unchanged.
8. **THE REWRITE RUNS BEFORE THE THREE SCOPE PAYLOADS ARE BUILT**, and the order is load-bearing.
   Three lifted values contain component ids this same pass re-keys — essence `effectSource`, tool `onBreak.replacementTarget.componentId` and tool `repairRequirements` — so a payload built pre-rewrite would ship a membership record naming a retired id in every migrated world, and the per-pair lift guard is keyed on the NEW pair, so a re-run would skip it and the stale ids would persist permanently.
   The shared walk then runs over the three payloads as a FOURTH target as a belt-and-braces check; on a correctly ordered pass it finds nothing to change.
9. **The REFERENCE WALK is ONE shared enumeration**, used by this migration and by copy-mode import alike, so the two cannot drift.
   It covers every component-id and tool-id position across `recipes`, `craftingSystems` and `gatheringConfig`: ingredient, catalyst and repair-option refs and their `alternatives`, result refs, salvage result groups, recipe / step / ingredient-set / salvage `toolIds`, essence `sourceComponentId` / `associatedSystemItemId` / legacy `sourceItemUuid`, tool `componentId`, `onBreak.replacementTarget.componentId` and `repairRequirements[].options[]`, gathering task and event drop rows and `toolIds`, and the legacy pre-`0.7.0` gathering tools copy.
   It is KEY-AWARE: recipe ids, outcome ids and salvage-group ids are NEVER rewritten, and a value at a non-reference position is never touched even if it coincidentally equals a component id.
   It is IDEMPOTENT by construction, because every site performs ONE simultaneous lookup and requirement 5's disjointness makes an already-rewritten value not a key.
   **Under COPY-MODE IMPORT it additionally covers the three scope payloads' `defaults` records, on the same SECTION SHAPE it already walks for a `membership` record, and the world entity roster's own identifiers**.
   A world default carries component references exactly as a membership record does, so driving the walk over `membership` alone — which is all this migration needs, because it elects defaults from records the walk has already rewritten — would leave a copy-imported world default naming a pre-import component id.
10. **The pass writes SEVEN legs, and `fabricate.worldScopeRekeyMap` is the FIRST of them.**
    The map is `{ [systemId]: { components: { [oldId]: newId }, tools: { ... } } }`, and it is the pass's durable DECISION RECORD rather than a migrated setting — see § Migration Registry for why the leg order is not reordered and why this record is what replaces reordering it.
    The three scope keys are DESTINATIONS and are written before the `craftingSystems` SOURCE, as `currencyConfig`, `travelConfig` and `characterLibraries` already are.
11. **The GUARDED LIFT half and the UNGUARDED REWRITE half are separated, and that separation is what makes a torn pass recoverable.**
    The LIFT/CLAIM half is gated PER `(entityId, systemId)` on a CORPUS-DERIVED predicate — the world corpus already holds a membership record for that pair — and NEVER on `migrationVersion`.
    `1.28.0`'s "this key has entries" disjunction is not reusable here: any GM edit seeds a key, and migrations run on the active GM alone, so key presence does not prove this pass ran.
    The REWRITE half runs UNCONDITIONALLY, driven by the persisted map alone.
    **The in-system identity WRITE-BACK belongs to the REWRITE half**, not the LIFT half: a tear between the three scope legs and `craftingSystems` would otherwise make the re-run skip it, leaving world entities holding merged identity while in-system records keep their original identity.
    On a re-run its source is the PERSISTED SCOPE PAYLOADS, keyed by the mapped NEW id, because the map carries old-to-new IDS and no identity VALUES.
12. **The residual window is named rather than glossed.**
    Between an abandoned pass that tore at the `craftingSystems`-to-`gatheringConfig` boundary and the next boot, `gatheringConfig` holds old ids while `craftingSystems` holds new ones.
    `migrationVersion` is unadvanced, so the next boot repairs it — but only because the map CLEAR is gated on `migrationVersion`; without that gate the same-boot `ready` pass destroys the map and the next boot cannot repair anything.
    The window is bounded to one abandoned pass on one client, and the deferral already posts a permanent GM-facing notice instructing a reload.
13. **The Item- and actor-FLAG remap is NOT a registry entry, and the existing restamp cannot serve.**
    The runner reads and writes only settings payloads and has no Actor or Item handle, and `restampOwnedItemComponentIdentity`'s planner returns EARLY for any item that already carries a durable identity flag — precisely the population the re-key invalidates.
    It is a NEW one-shot `ready`-body pass keyed by its own NUMBER setting, on the shipped `*_FLAG_STAMP_VERSION` precedent.
    Source Items are covered by bumping the component and tool flag-stamp targets, because the source-side writer overwrites when the stored value differs.
    **BOTH OF THOSE STAMP PASSES WITHHOLD THEIR OWN VERSION ADVANCE on requirement 17's gate**, which is not the shipped one-shot pattern and is deliberate: bumping the target makes each of them a pass that CONSUMES this migration's output, and a DEFERRED migration returns NORMALLY, so on a torn boot they run against the OLD ids, change nothing, and an unconditional advance would gate them off FOREVER.
    Nothing else repairs a source Item — the actor-flag remap never touches one — so every later drag would copy the stale flag onto an owned item that the owned-item restamp then refuses because it already carries a durable identity flag.
    They still RUN on their own Number version; it is only the advance that waits.
14. **The complete actor-flag site list**, or the reason for exclusion:
    `roles[<systemId>].componentId` and `roles[<systemId>].toolId` on owned Items; the LEGACY FLAT SCALAR `flags.fabricate.fabricate.componentId`, remapped only when the old id is a key in exactly ONE system's component map across the whole corpus or in several that agree, and otherwise left untouched; `craftingRuns` and `salvageRuns` at their DOUBLY-nested depth and `gatheringRuns` at its SINGLE-scope depth, the two depths differing so a pass that assumes one silently misses the other; and `alchemyDeadEnds`, whose signature keys embed component ids SORTED LEXICALLY, so a re-key changes the sort order and the remap must PARSE, remap, RE-SORT and re-join rather than substitute.
    `learnedRecipes` is EXCLUDED, because it holds recipe ids and recipe ids are never re-keyed.
    **THE ESSENCE MERGE ADDS A SECOND, INDEPENDENT SITE LIST** — § Equivalent World Essence Merge requirement 9 — rather than widening this one, because the two passes remap different key families and one of them reaches a site the other must not.
    `alchemyDeadEnds` is EXCLUDED there for a DIFFERENT reason than `learnedRecipes` is excluded here: its signature keys hold COMPONENT ids only, so an essence re-key cannot reach them at all, whereas `learnedRecipes` is excluded on recipe ids never being re-keyed by any pass.
    Leaving the legacy scalar is behaviour-PRESERVING rather than lossy: a stale scalar makes tiers 1-2 miss and resolution falls through to the unchanged source-reference tier.
15. **The dotted-`systemId` guard applies to every `roles.<systemId>` write.**
    A role leaf is written through a flattened `Document#update` key, which Foundry expands on every dot, so a dotted `systemId` nests one level deeper than any reader indexing `roles[systemId]`.
    An unsafe segment is SKIPPED and counted in the report.
    The `alchemyDeadEnds` `systemId` is a VALUE-side object key rather than a dotted update-path segment, so the guard does not apply to it.
15a. **The remap is also available as a GM RECOVERY ACTION**, `game.fabricate.remapWorldScopeIdentityFlags()`.
    It is ACTIVE-GM only, matching the boot pass, because it writes across every actor in the world and `game.fabricate` is bound on every client; it performs the remap alone and never clears the map or advances the one-shot version.
    It is reachable exactly when the boot pass WITHHELD itself — a torn migration, or a partial remap — because both leave the map pending, and once the map is cleared it answers `null`.

16. **Between the settings write and the remap, resolution degrades to the SOURCE-REFERENCE tier**, which this change does not touch.
    A source Item in a LOCKED pack is skipped and stays in that tier permanently — accepted, stated, and counted in the report.
17. **The map CLEAR is gated on the PRODUCING MIGRATION HAVING COMPLETED, and whenever the clear is withheld the pass withholds its own version advance too.**
    Gating for the pass to RUN is corpus-derived plus its own Number version; gating for it to DESTROY the decision record is `compareSemver(migrationVersion, '1.30.0') >= 0` and NEVER a bare JavaScript `>=`, which is a LEXICOGRAPHIC compare and is TRUE for `'1.4.0'` through `'1.9.0'` — all six registered migration versions, and the worlds running the longest multi-migration pass.
    The version advance shares that gate because the shipped one-shot precedent writes its version unconditionally: a pass that skips the clear but advances its version short-circuits on every later boot and NEVER clears, orphaning the setting permanently.
18. **The pass REPORTS every reference that resolves to nothing, and does NOT delete any of them.**
    They are listed under `flaggedForReview`, counted in the GM toast and named in its console detail.

    **The report is not a predicted deletion, and this is stated because an earlier form of this requirement said it was.**
    Measured across the whole acceptance set, ten references resolve to nothing before the migration and ZERO disappear after the round-trip save.
    Two independent facts explain that: the crafting-system normalizer consumes the component basis at exactly ONE site — the essence source-uuid retention — and prunes no recipe ingredient, salvage result, gathering drop row or tool link against it; and the basis was ALREADY known for any system with a non-empty in-system array, which after this migration is every system, because `1.30.0` does not shed those arrays.
    The newly-decidable case is a system whose in-system array is EMPTY, and that becomes the common case only when the CONSUMER SWEEP sheds them.
    So these references become prunable AT THE SWEEP; the value of reporting them here is that this is the one moment the whole corpus is walked.
19. **The TRANSIENT REPORT** carries entities created per type, groups merged, every rename with its two systems, transitively-formed groups, refusals with reasons, the references that ALREADY RESOLVE TO NOTHING, and the world-default sections a constraint declined, through a `_worldScopeEntityReport` field the runner captures and DELETES so it is never persisted.
    The reference list is `flaggedForReview` and it is NOT a list of newly-prunable references: requirement 18 establishes that nothing is pruned at this release and that they become prunable only at the CONSUMER SWEEP.
    The GM toast COUNTS the renames, the refusals and the references that resolve to nothing, and its console detail names every one with its systems or reason, alongside the merged and transitive groups (§ Migration Notices).
    `refusedDefaultSections` is a DIAGNOSTIC and is deliberately NOT in the GM notice, because requirement 7's constraint (0) makes decline the DOMINANT class - a notice enumerating it would fire on nearly every migrated world - and because a declined section has no observable consequence until a reader resolves through the world layer.
20. **`migrateWorldScopeEntities` ITSELF is SHARED with the export-payload upcast**, not reimplemented; `migrateExportPayload` applies it branch-independently to a synthesized ONE-SYSTEM corpus, exactly as the four world-scope lifts before it apply theirs.
    An export bundle IS a one-system corpus, so the union across systems degenerates there to that system's own definitions — but it is the same function, so a world upgrade and an imported bundle cannot drift on how a world entity is derived.

    **This one differs from all four predecessors in three ways, each of which is a rule the upcast has to keep.**
    First, the upcast DERIVES and never STRIPS: there is no `stripSystemScopedEntities` half, because the shed is deferred to the consumer sweep and the in-system arrays stay authoritative, so writing one would perform that shed through the import door.
    Second, the upcast adopts ONLY the three scope keys and DISCARDS the returned `systems`, `recipes` and `gatheringConfig`; that discard is load-bearing rather than defensive, because requirement 1's source-link union is written back onto every in-system record and adopting it would rewrite in-system identity on every import.
    Third, this function reads `defaults` and `membership` ONLY in their PERSISTED MAP shape and IGNORES an array rather than rejecting one, so ANY caller holding the export envelope's array form must RE-KEY BEFORE CALLING IT (`data-models/spec.md` -> Scoped Entity Definitions requirement 13).

21. **Mutated setting keys:** `worldScopeRekeyMap`, `recipes`, `componentScope`, `essenceScope`, `toolScope`, `craftingSystems`, `gatheringConfig`.
22. **The downgrade is LOSSLESS FOR DATA and is declared `downgradeLosesData: false`**, checked rather than copied.
    The merged identities are a loss at MIGRATION time, not one the downgrade causes; and the three scope settings are PRESERVED as orphaned `Setting` documents that `1.29.0` neither reads nor writes, so a re-upgrade finds them intact — "stranded and unreadable there" is accurate, "lost" is not.
    ONE real caveat is stated in the `label` without being claimed as data loss: `1.29.0`'s crafting-system normalizer RE-MINTS a concrete `toolSpecific` authority onto a system that authored none, which pins that system out of a world authority only a later release can create.
    That is DATA-lossless and BEHAVIOUR-relevant, which this registry already treats as a different fact.

### Catalyst → Tool Migration (`0.6.0`)

The `0.6.0` migration (`src/migration/migrateCatalystsToTools.js`) retires the Catalyst concept by converting recipe-side catalysts into shared library **Tools** referenced by `toolIds`.
It is automatic, versioned, idempotent, and by-reference.

1. Walk **recipe**-level, step-level, ingredient-set-level, and salvage-definition catalysts.
Dedupe them into per-system library Tools written onto the crafting system (`system.tools`, the `craftingSystems` setting) and replace the inline catalyst arrays with `toolIds` references.
2. The gathering `task.catalysts` field is **dead/vestigial** — never authored, only read, always empty.
The `0.6.0` migration does **not** walk it and does not mutate `gatheringConfig`; the residual field is stripped later by the `1.7.0` migration (below).
3. Catalyst → Tool mapping:
   - `degradesOnUse: false` (presence-only, never consumed) → `breakage { mode: breakageChance, breakageChance: 0 }` + `onBreak { mode: flagBroken }`.
This is a deliberate modeling choice (a 0% break chance writes NO item usage flag), preserving the never-consumed behavior.
The migration is **behavior-preserving**, not strictly structurally lossless, for this case.
   - `degradesOnUse: true`, `maxUses: N`, `destroyWhenExhausted: true` → `breakage { mode: limitedUses, maxUses: N }` + `onBreak { mode: destroy }`.
   - `degradesOnUse: true`, `maxUses: N`, `destroyWhenExhausted: false` → `breakage { mode: limitedUses, maxUses: N }` + `onBreak { mode: flagBroken }`.
4. Dedup keys on the **full** catalyst shape (componentId + degradesOnUse + maxUses + destroyWhenExhausted) so semantically different catalysts are NOT merged into one library Tool.
5. Recipes whose crafting system is missing are **skipped, not thrown** — log and continue.
6. Mutated setting keys are `recipes` and `craftingSystems` (`systems[id].tools`); `gatheringConfig` is untouched.
7. **Item-flag fallback (migrated `limitedUses` tools only).** At runtime, tool usage reads `flags.fabricate.toolUsage` and falls back to the legacy `flags.fabricate.catalystItemUsage` (and the bare-number `catalystUses`, coerced to `{ timesUsed }`) when `toolUsage` is absent, so in-flight per-item usage counters survive the cutover without an item-flag rewrite.
The first post-migration `applyUsage` writes `toolUsage` (authoritative thereafter); the legacy flag is never back-filled or cleared.
This fallback is meaningless for presence-only (`breakageChance: 0`) tools, which never read or write usage.
8. After the pass, a one-time GM `ui.notifications` notice states that recipe catalysts moved to the Tools library, including a count of migrated entries and a pointer to the Tools tab.
The migrated count is surfaced through the runner (`_migratedCatalystCount`) and is never persisted as a setting.

### Tools-to-System Reconciliation (`0.7.0`)

Tools are **system-owned**: every consumer reads `system.tools`.
The `0.7.0` migration (`src/migration/migrateToolsToSystem.js`) reconciles any UI-authored gathering-scoped tools — persisted under `gatheringConfig.systems[id].tools` before tools became system-owned — onto the matching crafting system's `tools`, the single canonical source.
It is pure, idempotent, and version-gated.

1. For each `gatheringConfig.systems[id].tools` array, MOVE its tools onto the matching `system.tools` and clear the gathering-config copy (`delete systemConfig.tools`).
2. Dedupe by tool `id`: when the same id exists on both the system and the gathering config, the **existing system tool wins** (the gathering copy is dropped, not merged), so a re-author on the system is never clobbered.
Tools without an `id` are skipped.
3. A gathering-config tools array whose `systemId` has **no matching crafting system** is left in place rather than dropping authored data.
4. Mutated setting keys are `craftingSystems` (`systems[].tools`) and `gatheringConfig` (`systems[id].tools` cleared).
Idempotent: once the config arrays are emptied/removed a re-run is a no-op.

### Gathering Limitation Toggles (`0.8.0`)

The gathering economy limitation moved from a single mutually-exclusive `mode` enum (`none` | `stamina` | `nodes`) to two independent boolean toggles (`stamina.enabled` / `nodes.enabled`).
The `0.8.0` migration (`src/migration/migrateGatheringLimitationToggles.js`) rewrites the legacy `mode` into the toggles.
It is pure, idempotent, by-reference, and version-gated.

1. For each `gatheringConfig.systems[id].economy` still carrying a legacy `mode`, write `stamina.enabled = (mode === 'stamina')` and `nodes.enabled = (mode === 'nodes')`, then delete `mode`.
2. Already-migrated economies (no `mode`, toggles present) are left untouched, so a re-run is a no-op.
3. Mutated setting key is `gatheringConfig` (`systems[id].economy`).
A read-time normalizer applies the same `mode → toggles` mapping (gated on the toggle KEY being absent) so an un-migrated world behaves identically before the migration runs.

### Legacy Result-Selection Provider Removal (`1.6.0`)

The legacy routed result-selection providers `macroOutcome` and `rollTableOutcome` are removed; result routing is canonicalized on the `check` provider.
The `1.6.0` migration (`src/migration/migrateRemoveResultSelectionProviders.js`) rewrites persisted recipes onto `check` and drops the now-unsupported roll-table mechanism.
It is pure, idempotent, by-reference, and version-gated.

1. Recipes — rewrite `resultSelection.provider` `macroOutcome | rollTableOutcome → check` at the recipe level, on every `steps[].resultSelection`, and on alchemy recipe-level (no-`steps[]`) recipes.
   `macroOutcome → check` is behaviourally equivalent (lossless): both route by the crafting-check outcome name.
2. `rollTableOutcome → check` is lossy: the table-draw mechanism is gone, so `rollTableUuid` is DROPPED from every selection.
   Each recipe/step whose `rollTableUuid` was dropped is collected into a recovery-warning payload listing the affected recipes/steps for manual reconfiguration.
3. Gathering routed tasks (`gatheringConfig.systems[*].tasks[*]`) lose their now-unsupported per-task `resultSelection`; the stripped tasks are collected into the same recovery-warning payload, which instructs the GM to populate the system `gatheringCraftingCheck.routed.rollFormula` so routed gathering resolves via the system check formula.
4. The recovery-warning payload is surfaced through the runner's transient-field pattern (mirroring `_migratedCatalystCount`): captured in the runner's summary, surfaced as a one-time GM `ui.notifications` notice, then stripped so it is never persisted as a setting.
5. Idempotent: once no `macroOutcome`/`rollTableOutcome` provider, no `rollTableUuid`, and no gathering-task `resultSelection` remain, a re-run is a no-op.
6. Recovery from the dropped `rollTableUuid`: the table-draw routing mechanism no longer exists, so a former `rollTableOutcome` recipe must be reconfigured by the GM — name its `ResultGroup`s to match the system crafting-check outcomes the `check` provider routes by (the recovery-warning notice lists the affected recipes/steps).

### Break-Tools-on-Fail Rename (`1.7.0`)

The failure-consumption key `consumption.consumeCatalystsOnFail` — retained by its catalyst-era name only to defer a persisted-key migration, but governing **Tool** breakage on a failed craft or salvage since `0.6.0` — is renamed to `consumption.breakToolsOnFail` to match the domain language (Tools *break*, they are not *consumed*).
The same migration strips residual dead `catalysts` arrays that `0.6.0` could not reach.
The `1.7.0` migration (`src/migration/migrateBreakToolsOnFail.js`) is pure, idempotent, by-reference, and version-gated.

1. Rename `consumeCatalystsOnFail → breakToolsOnFail` on `system.craftingCheck.consumption` and `system.salvageCraftingCheck.consumption`.
   The rename guards on "old key present AND new key absent", so a stale legacy key beside an existing new key is left inert.
2. Strip residual dead `catalysts` arrays.
   `0.6.0` converts catalysts to `toolIds` and deletes the inline arrays everywhere it can reach, so any survivors are inert dead data the engine never reads.
   Stripped sites: recipe-level, step-level, step-ingredient-set, and recipe-ingredient-set `catalysts`; `system.components[].salvage.catalysts`; and the dead `gatheringConfig.systems[*].tasks[*].catalysts`.
   For recipes whose crafting system was missing at `0.6.0` (skipped, never converted) this is a deliberate drop of permanently-dead data.
3. Mutated setting keys are `craftingSystems`, `recipes`, and `gatheringConfig`.
4. A read-time normalizer reads `breakToolsOnFail` then falls back to the legacy `consumeCatalystsOnFail`, so an un-migrated import/export behaves identically before the migration runs.
5. Idempotent: once every consumption block carries `breakToolsOnFail` and no `catalysts` arrays remain, a re-run is a no-op.

## Testing Requirements

- Unit tests for each destructive operation clean-up path.
- Unit tests for the 6×6 matrix, the round trips into and out of `iterative`, and the active-run refusal.
- Unit tests for idempotent migration behaviour: running a migration twice on the same data produces identical results.
- Unit tests for fatal migration abort: unusable-document failure aborts the pass, no partial data is persisted, and `migrationVersion` remains unchanged.
- Unit tests for rollback behaviour: data after abort equals the last known-good checkpoint.
- Unit tests for GM guidance output: console output includes downgrade recommendation and explicit per-document remediation steps.
- Unit tests for GM prompt defaults: `Keep existing data` is pre-selected/default.
- Unit tests for write-on-change: verify no setting writes occur when data is unchanged.
- Unit tests for pending migration selection: only migrations newer than `migrationVersion` are selected, ordered by ascending semver.
- Unit tests for pre-release mode migration (`mapped -> routedByIngredients`, `tiered -> routedByCheck`; no per-recipe provider seeded) and the one-time `routed -> routedByIngredients`/`routedByCheck` split (majority-provider system mode, ties → `routedByIngredients`, minority reconciliation).
- Unit tests for pre-release recipe-item migration and the `1.13.0` inversion (`linkedRecipeItemUuid` -> `recipeItemDefinitions`, membership on `RecipeItemDefinition.recipeIds[]`, retired `recipe.recipeItemId`, preserved standalone alchemy-formula links).
- Unit tests for unmigratable recipe deletion with cascade cleanup and JSON logging output.
- Unit tests for provider-switch stale-config cleanup.
- Unit tests for the `1.6.0` legacy-provider removal migration: recipe-level, per-step, and alchemy recipe-level `macroOutcome | rollTableOutcome → check` rewrite; `rollTableUuid` drop; gathering-task `resultSelection` stripping; the surfaced-then-stripped recovery-warning payload; and the chained `1.4.0 → 1.6.0` catch-up path.
- Unit tests for the `1.7.0` break-tools-on-fail rename: `consumeCatalystsOnFail → breakToolsOnFail` on crafting and salvage consumption; residual `catalysts` stripping across recipes, component salvage, and gathering tasks; idempotency; both-keys-present left inert; and the normalization read-fallback to the legacy key.
- Unit tests for partial import conflict handling and aggregated conflict reporting.
- Unit tests for alchemy global save blocking when any system collision exists.
- Integration tests for mode changes, recipe deletion, and startup migration.
