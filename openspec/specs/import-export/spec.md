# Complete Authoring Import/Export

## Purpose

Define how Fabricate exports and imports the complete GM-authored model of a crafting system.
This covers crafting authoring (the `system` object plus its recipes), gathering authoring (per-system environments and the per-system `gatheringConfig` slice), and the world currency configuration the system's recipes charge against.
The goal is a clean restore or transfer of a system between worlds without manually rebuilding newer features.

## Scope

This spec governs:

- Which GM-authored record types a system export MUST include.
- The export envelope's explicit schema version and runtime-state marker.
- The authoring-versus-runtime boundary (what is stripped on export).
- Backward-compatible migration of older export payloads.
- Reference classification (internal versus external) and unresolved-reference reporting.
- Copy-mode identifier rebinding rules.
- Round-trip integrity guarantees.

## Data Model References

From `data-models/spec.md`:

- `CraftingSystem` and its `recipeItemDefinitions` and `tools`.
- The `gatheringEnvironments` world setting (per-system environment records).
- The `gatheringConfig` world setting (per-system `rules`, `conditions`, `vocabularies`, `economy`, reusable `tasks`, reusable `events`).
  The modifier library is world scope; it travels in the `characterLibraries` slice.
- The `currencyConfig` world setting (the world coin ladder, spend strategy, provider, and macro set; see `data-models/spec.md` -> CurrencyConfig).
  Currency is world scope; each crafting system carries only `requirements.currency.enabled`.
- The `travelConfig` world setting (the world realm library, its reveal mode and its modifier visibility, including each realm's Foundry Scene Region `sceneMappings`; see `data-models/spec.md` -> TravelConfig).
  Travel is world scope; each crafting system carries only `gatheringRealmSettings.enabled`.
- The `characterLibraries` world setting (the world character-prerequisite library and the world modifier library; see `data-models/spec.md` -> CharacterLibraries).
  Both libraries are world scope; a crafting system carries neither key and no participation flag over them.
- The excluded `gatheringParties` world setting.

## Requirements

### Export completeness

A system export MUST include every supported GM-authored record type for that system.
This spans the `craftingSystems`, `recipes`, `gatheringEnvironments`, `gatheringConfig`, `currencyConfig`, `travelConfig`, `characterLibraries`, `componentScope`, `essenceScope`, and `toolScope` settings.
The per-system `economy` slice (stamina defaults and resource-node/limitation flags) MUST ride along.
The world currency configuration MUST ride along as its own envelope slice even though it is not part of the `CraftingSystem` record, because an exported recipe's currency option and an exported component's salvage currency requirement both name a unit by `id` and are unusable in the destination world unless that unit arrives with them.
Unlike the gathering slices there is no per-system filtering to do: the world has exactly one currency configuration, so the whole of it travels.

The world travel configuration MUST ride along as its own envelope slice for the same reason and on the same terms: an exported environment's `includedRealmIds` / `excludedRealmIds` name realms by `id` and are unusable in the destination world unless those realms arrive with them.
The whole library travels rather than the subset one system's environments happen to cite, because a realm is geography rather than a per-system record and there is no owning system to filter by.

The world character libraries MUST ride along as their own envelope slice, on the same terms and for the same reason: an exported book's `caps.learn.characterPrerequisiteIds`, an exported tool's `prerequisites.ids` and an exported check's `defaultModifierIds` all name entries by `id` and are unusable in the destination world unless those entries arrive with them.
The slice carries BOTH libraries under one key, `characterLibraries`, mirroring the setting — but each is assembled by its own normalizer, and every rule below treats the two independently.
The whole of each library travels, because there is no owning system to filter by.

The three WORLD-SCOPE ENTITY settings — `componentScope`, `essenceScope` and `toolScope` — MUST ride along as their own envelope slices, one per setting, each carrying the three layers `data-models/spec.md` -> Scoped Entity Definitions requirement 13 names: the world entity roster, the world defaults, and the per-`(entity, system)` membership records.

**Unlike currency, travel and the character libraries, these slices MUST be FILTERED BY MEMBERSHIP to the exported system.**
Those three travel whole because there is no owning system to filter by.
That reasoning does not transfer: here there IS an owning relation, and it is membership.
`membership` is filtered to the exported system's id, and `entities` and `defaults` are filtered to exactly the entity ids that filtered set names.
Shipping the unfiltered roster would import a foreign world's ENTIRE component roster into the destination — every entity of every system that world runs — which is the opposite of what a per-system export means.

The consequence is stated rather than left to be discovered: a reference in the exported system naming a world entity the system has NO membership record for does not travel.
That is requirement 3's REFUSAL rather than a prune, and it lands in the destination as an ordinary broken internal reference — reported verbatim and never repaired.

**The WORLD TOOL-BREAKAGE AUTHORITY MUST NOT travel.**
It is `toolScope`'s fourth sub-key, world scope rather than entity scope, and the currency and travel precedent of seeding a scalar into an unconfigured destination MUST NOT be followed for it: the `1.30.0` migration writes NO world authority at all, so that rule would fire on essentially every import and hand a destination world an authority no GM there authored.
Omitting it from the export assembler is necessary but NOT SUFFICIENT, because a HAND-EDITED payload never reaches that assembler and the shared migration preserves every unrecognised key through its extras spread.
It MUST therefore be DROPPED BY THE PAYLOAD UPCAST, and REPORTED.

Completeness is a property of the authoring DATA, not of the key set: an exported recipe carries whatever `Recipe.toJSON()` emits, which omits the flat top-level `results` alias and every field whose absence the constructor rebuilds to the identical value (see `data-models/spec.md` requirement 18).
An export produced after that change is therefore smaller and key-sparser than one produced before it while describing the same system, and MUST NOT be treated as incomplete for the keys it leaves out.
Import MUST keep ACCEPTING both, permanently: the read fallbacks are what let an export authored by any earlier version — or by third-party content that never round-tripped through this module — still import with every result and every authored value intact.

An export carries `CraftingSystem.iterative`, `Recipe.iterative`, `Step.iterative` and `ResultGroup.producedWhen` exactly as their normalizers emit them (`data-models/spec.md` CraftingSystem requirement 37 and Recipe requirement 19).
An absent key stays absent, no envelope slice is added for them, and `schemaVersion` stays `6`, because `iterative.version` versions the iterative keys.

### Explicit schema markers

The export envelope MUST carry an integer `schemaVersion` that is distinct from `fabricateVersion`.
The current schema version is `6`.
Schema `6` added the three envelope-level world-scope entity slices (`componentScope`, `essenceScope`, `toolScope`); schema `5` added the envelope-level `characterLibraries` slice; schema `4` added the envelope-level `travelConfig` slice; schema `3` added the envelope-level `currencyConfig` slice; schema `2` added the explicit version marker and the runtime-state boundary flag.

**Schema `6` is NOT A LIFT, and that breaks with the previous three bumps.**
Schemas `3`, `4` and `5` each moved data OFF the system and reduced or deleted the system's own copy, pairing a hoist with a strip.
Schema `6` has no hoist and no strip half, because the source data has not left the system: the in-system `components`, `essenceDefinitions` and `tools` arrays survive and the in-system record remains AUTHORITATIVE, for every key it still decides, while `data-models/spec.md` -> CraftingSystem requirement 36 holds.
Readers ENTER through the world-scope read union, and that changes nothing here even though an INHERITED section resolves to its world default: **no import path reads the union to build a system**, so what an import carries and what it merges are decided from the persisted records themselves.
The union's answer is a READ, and a read is not a payload.
The invariant is therefore ONE-DIRECTIONAL, and is stated in the only form that is true of the whole upcast: it MUST NOT REMOVE a key from any record of `system.components`, `system.essenceDefinitions` or `system.tools`, nor change the value of a key the input carried.
"Deep-equal to the input" is false for a schema-`1` payload independently of this change, because the first-class tool upcast already ADDS keys to a component-linked tool.
The envelope MUST carry a `runtimeStateIncluded` boolean marker, which is `false` for authoring-only exports.

### Authoring-versus-runtime boundary

Export MUST exclude runtime and world state by default.
Excluded state comprises: per-environment `nodeRuntime`; the current-condition selection at both the top level (`conditions.{weather,timeOfDay}`) and per system (`conditions.<kind>.current`); gathering parties; per-character stamina and blind-task discovery; recent gathering history; active timed runs (including a salvage or gathering run's captured `resultOrder`); the stored per-user progressive result order (`progressiveResultOrder`, a user-scoped runtime preference); and actor or scene state.
No pool's Pool Write Key fields (`poolWriteSeq`, `poolWriteKey`, `poolWriteChange`) are ever exported, since node runtime and stamina are excluded state.
The gathering check's `failureStamina` and `failureDepletesNode` are authoring data and travel with it, and an older export imports with both absent.
The GM-authored reorder **permission** is authoring data and IS exported, via `Recipe.toJSON()`, the salvage definition and the gathering task — only the player's chosen order is excluded.
Export MUST also strip the Checks Studio's progressive PREVIEW SANDBOX (`progressive.preview`) from every check block that can carry one — the crafting, salvage and gathering checks alike.
That list of ordered result difficulties is an experiment a GM types on one authoring screen to see what a progressive check would award: no runtime path reads it and no readiness rule validates it, so a value shipped inside a distributed system would read to the recipient as configuration they are expected to understand.
The strip MUST DELETE the key rather than empty it, because an absent sandbox and an authored empty one are different states and an import must not be able to tell an exported experiment from one that was never run.
When resetting the current-condition selection, export MUST preserve the authoring overrides (`conditions.<kind>.enabled` and `conditions.<kind>.values`) and reset only `current` to defaults.
The `runtimeStateIncluded: false` marker MUST stay honest with this boundary.
A character's discovered results (`data-models/spec.md` § Discovered Results Flag) are actor state, so export never carries them and import never writes them.
The `disclosure` an authored result, ingredient option or All-of part carries, and a recipe's `toolDisclosures`, are authoring data and ARE exported with the recipe.

### Migration of older exports

Import MUST accept exports of any prior `schemaVersion` by upcasting through a migration before validation.
A legacy export carries no `schemaVersion` and is treated as schema `1`.
The migration MUST be idempotent: migrating an already-current payload is a no-op, and migrating a migrated payload equals migrating it once.
A payload's `craftingCheck.maxModifierPicks` MUST be derived by `migrateExportPayload` from the payload's own system, by the same per-system transform the world-side `1.20.0` settings migration applies (stamp `1` onto a system on the `playerPicks` combination rule that carries no usable cap, and leave every other rule — the subject-selecting one included — unbounded), and this derivation MUST run **branch-independently** of the schema-envelope upcast: a bundle already at the current `schemaVersion` still needs it, because the cap is a field added on an OLD schema version and its absence is orthogonal to the envelope version.
An authored cap in the bundle MUST survive the import, which is what makes the derivation idempotent.
A pre-`3` payload carries its currency configuration on the system at `requirements.currency`, and `migrateExportPayload` MUST hoist it to the envelope-level `currencyConfig` and reduce the system's own block to `{ enabled }`, using the SAME union-merge transform the world-side `1.26.0` migration applies (`buildWorldCurrencyConfig` / `stripSystemCurrencyConfig`), not a second implementation of it.
An export carries one system, so the union across systems degenerates here to that system's own ladder — but it is the same function, so the two paths cannot drift on how a unit is carried across.
This hoist MUST also run **branch-independently**, for the reason every other field-level upcast does: `migrateExportPayload` returns early once `schemaVersion` is current, so a derivation reachable only from the schema-bump path would silently skip every payload authored at the current schema.

A pre-`4` payload carries its realm library on the system at `gatheringRealms` (or, pre-`1.1.0`, at `gatheringRegions`), and `migrateExportPayload` MUST hoist it to the envelope-level `travelConfig` and reduce the system's own block to `{ enabled }`, using the SAME transforms the world-side `1.27.0` migration applies (`buildWorldTravelConfig` / `stripSystemTravelConfig`), not a second implementation of them.
This hoist MUST also run branch-independently, and MUST be idempotent: once the envelope carries a library the lift is a no-op, and a system already reduced to `{ enabled }` has nothing left to strip.
It is idempotent: once the envelope carries units the hoist is a no-op, and a system already reduced to `{ enabled }` has nothing left to strip.

**The already-lifted guard on BOTH the currency and the travel hoist MUST key on the envelope slice carrying ANY world configuration, never on its LIST being non-empty.**
A schema-`3` export from a world that chose the macro spend strategy before authoring a ladder carries scalars and an empty `units`, and a schema-`4` export from a world that chose `alwaysVisible` before authoring a realm carries scalars and an empty `realms`; a list-count guard would read either as un-lifted, rebuild over it, and discard the strategy, provider, macro UUIDs, reveal mode and modifier visibility the GM set.
That is the exact opposite of the character-libraries guard above, and the two differ because those two slices carry SCALARS while the character-libraries slice carries none.

**The unified-modifier-library upcast MUST run AFTER the check-modifier catalogue lift, and here the ORDER IS OBSERVABLE** rather than merely symmetrical with the world ladder.
A pre-`1.22.0` bundle still holds its catalogue at the old `craftingCheck.checkModifiers` key while the merge reads only the new system-level one, so the reverse order would merge an EMPTY catalogue and then retire it, dropping every check modifier in the bundle.

A pre-`5` payload carries both character libraries on the system at `characterPrerequisites` and `modifiers`, and `migrateExportPayload` MUST hoist them to the envelope-level `characterLibraries` and DELETE the system's own keys, using the SAME transforms the world-side `1.28.0` migration applies (`buildWorldCharacterLibraries` / `stripSystemCharacterLibraries`), not a second implementation of them.
Nothing is left behind on the system: unlike currency and travel there is no participation flag, so the strip is a deletion rather than a reduction.
This hoist MUST also run branch-independently, for the reason every other field-level upcast does, and MUST be idempotent.
**Its already-lifted guard MUST key on the LISTS being non-empty, not on the slice being present**, because `buildExportPayload` always emits the slice with both keys: a presence check would read every current-schema export as already lifted and then strip the system's copy, losing both libraries outright for any payload whose system still carries them.
Keying on the lists is safe here precisely because this slice has NO scalars — unlike currency and travel, there is no configured-but-empty state an emptiness check could mistake for absence.
The guard MUST be a TWO-LIST DISJUNCTION for the reason the world migration's is: either populated library proves the lift already ran, so an export from a world that authored only modifiers does not get its prerequisite half rebuilt from a system block already stripped.

A payload whose gathering environments carry `forcedTaskIds` / `forcedEventIds` MUST have the world-side `1.29.0` transform applied to `gatheringEnvironments`, using the SAME function that migration applies (`applyManualCompositionForceFold`), not a second implementation of it.
Import is a second ingress for exactly the records that migration rescues: `importReferenceResolver` carries the force lists through untouched, so a bundle exported before the upgrade and imported after it would arrive with a manual environment's composed records sitting in a list the engine no longer honours in that mode (see *gathering-and-harvesting* §12a/§12b).
The MANUAL FOLD is NOT keyed on `schemaVersion` and MUST run branch-independently: the force lists are an old ARRANGEMENT of current fields, so every bundle the shipping build writes carries the current schema and would skip a legacy-branch-only transform.
It is safe unconditionally because after `1.29.0` no manual environment can carry a force list at all — the control that wrote one does not exist in that mode — so a manual force list is pre-upgrade by construction.

**Clearing an AUTOMATIC force list MUST be keyed on the bundle's OWN `schemaVersion`, never on the current marker: it runs, on either branch, only for a bundle whose `schemaVersion` is absent, not an integer, or below `6`.**
A bundle at schema `6` or above was written by a build that already carried `1.29.0`, so clearing it would delete a legitimate automatic-mode force add on every export/import round trip, permanently, for the very affordance `1315` moved into that mode.
Keyed instead on "not the current marker", a bump of `FABRICATE_EXPORT_SCHEMA_VERSION` would clear every bundle written at the outgoing version.
A bundle below schema `6` MUST still be cleared, because its automatic force entries may be the residue `1.29.0` repairs.
The residual case is a schema-`5` bundle exported by a build that carried `1.29.0` but not `1.30.0`: schema `5` spans both sides of the upgrade and no marker separates them, so its legitimate automatic force adds are cleared.
That is accepted as the lesser cost, because the alternative lets pre-`1.29.0` residue silently compose, which `destructive-changes-and-migrations/spec.md` § Manual Composition Force-List Fold requirement 2 forbids.
It is idempotent, because a second pass finds no manual force list to fold and does not clear what it preserved.

A pre-`6` payload carries no world-scope entity slices at all, and `migrateExportPayload` MUST DERIVE all three from the bundle's own system by applying `migrateWorldScopeEntities` — the SAME `1.30.0` function the world-side migration applies — to a synthesized ONE-SYSTEM corpus, not a second implementation of it.
An export bundle IS a one-system corpus, which is the same degeneracy the currency, travel and character-library hoists already exploit.
It MUST run branch-independently, for the reason every other field-level upcast does, and it MUST run AFTER the first-class tool upcast, so a legacy bundle's tools are first class before the grouping reads them.

**It MUST convert the envelope's `defaults` and `membership` ARRAYS to the persisted MAP shape before applying that function, and MUST project them back to arrays afterwards.**
The shared function reads those two sub-keys only as maps and SILENTLY IGNORES an array rather than rejecting it, so passing the envelope's own shape in would discard both layers, defeat the per-`(entityId, systemId)` lift guard, and REBUILD a membership record a GM hand-edited.
The map key MUST be DERIVED from each record — `defaults` by its own `id`, `membership` by `"<entityId>|<systemId>"` — and never carried, because a key that disagrees with its record produces a DUPLICATE record rather than an error: nothing validates a key against its record on the way in.
A record that cannot be keyed, for want of a usable `id`, `entityId` or `systemId`, MUST be dropped before the call.
Passing the payload's own slices in that shape is also what supplies IDEMPOTENCE, so there is no slice-level presence check to get wrong: there is no presence check.

It MUST adopt ONLY the three scope keys from the result and MUST NOT adopt the returned `systems`, `recipes` or `gatheringConfig`.
That discard is LOAD-BEARING rather than defensive: the shared function unions every legacy source-reference spelling into `aliasItemUuids` even for a singleton group and writes the merged identity back onto every in-system record, so adopting the returned systems would rewrite in-system identity through the import door — which the one-directional invariant above forbids.
It MUST NOT hand back a value that ALIASES the shared function's result, because that function answers the ORIGINAL object for a key it did not change and a later in-place reference rewrite would otherwise reach the caller's payload.

For a one-system corpus the `1.30.0` re-key map MUST be EMPTY for every ACCEPTED `(system, entityType)` pair among the RE-KEYABLE types — components and tools — and a pair whose map is non-empty MUST be REFUSED, so no imported bundle has a component or tool id re-keyed.
**The `1.34.0` ESSENCE MERGE MAP is NOT bound by that MUST**: whatever it says MUST be APPLIED rather than REFUSED.
It is confined to the bundle and produces exactly the corpus the world pass produces for the same data, whereas a destination world already at `1.34.0` would never re-run the migration — so refusing here would leave the duplicate in the destination FOREVER (`destructive-changes-and-migrations/spec.md` § Equivalent World Essence Merge requirement 12).
**As shipped that map is always EMPTY for a one-system corpus, and this rule is stated for the day it is not.**
Every candidate in a one-system corpus is a member of that one system by construction, so every group of two or more is an intra-system duplicate and requirement 6 refuses exactly those.
The pass is therefore an OBSERVER on this path: it MUST report the refusal, and it changes no slice.
A REFUSED pair MUST yield an empty slice AND a REPORTED refusal, never a silently empty slice: an empty slice alone is indistinguishable from a system with no world members.

A payload whose activity check sits on the `bySubject` rule with an AUTHORED EMPTY `defaultModifierIds` MUST have the world-side `1.33.0` transform applied to its one system, its recipes and its gathering slice, using the SAME function that migration applies (`applySubjectModifierMarks`), not a second implementation of it.
Import is a second ingress for exactly the records that migration rescues: a bundle exported before the upgrade carries subject picks the destination's empty mark would bound away, and the world migration cannot reach it (see *destructive-changes-and-migrations/spec.md* § Subject Modifier Mark Seed).
It MUST run AFTER the character-libraries lift above, because the seed is intersected with the world modifier catalogue and on a pre-`5` bundle that catalogue exists only as the system's own copy until that lift has run.

**This seed MUST run, on either branch, only for a bundle whose own `schemaVersion` is absent, not an integer, or below `6`.**
It is keyed on that version rather than run branch-independently because its guard is a DATA SHAPE that is a legitimate ANSWER: an empty mark under `bySubject` now MEANS "nothing is selectable", so a GM who un-marks the last row authors exactly the shape the seed keys on.
Seeding a bundle exported since `1.33.0` would restore that mark and PIN every sibling subject of the activity to an authored `[]` on every export/import round trip, permanently — reverting the GM's own answer and breaking the selection triple's round-trip requirement in § Round-trip integrity.
A bundle below schema `6` MUST still be seeded, because it predates `1.33.0` by construction and its empty mark is the un-asked question `1.33.0` repairs.
The residual case is a schema-`6` bundle exported before `1.33.0`: it is not seeded, so its subjects arrive bound by an empty mark and the destination GM must re-mark them.
That is accepted as the lesser cost: it affects only worlds exporting across the upgrade boundary, whereas seeding every schema-`6` bundle would break the rule for every world forever.
Both derivations are keyed on the bundle's own `schemaVersion` against the fixed threshold `6`, never on the current marker, so bumping `FABRICATE_EXPORT_SCHEMA_VERSION` reclassifies no bundle for either.
A bump still cannot remove the seed residual, because a schema-`6` bundle exported before `1.33.0` stays at schema `6`.
A bundle above the current schema, written by a newer build, still takes the legacy branch and is stamped down to the current marker, but neither derivation runs on it.
It is idempotent, because a second pass finds the mark already non-empty and returns at the same test that made it so.

A payload whose gathering slice stores no valid `resolutionMode` MUST have the world-side `1.38.0` gathering mode election applied to its one system, using the SAME per-system function that migration applies (`applyGatheringModeElection`), with the bundle's own environments as the adjustment source.
It runs branch-independently, after every step but the `1.39.0` mapping below, so the bundle reaches the destination exactly as an in-place upgrade of the same data would.
It is keyed on the slice storing no mode, so it is idempotent and needs no schema bump; a bundle without a gathering slice gets its system's check switch and no invented slice, as a slice with no mode reads as `d100` in an upgraded world.
Its report rides the transient `_gatheringModeReport`, which `prepareForImport` turns into references owned by the task: each converted task as a `changed` `gatheringTaskConverted`, and each switched-off task as a reported `gatheringTaskSwitchedOff` with its reason and the mode it was made for.
The import report lists a switched-off task as needing attention, its row giving the task editor's reason and saying to open it to see what it needs, then switch it back on, and a converted task under Changed on import, saying players now roll d100 for the same items, without counting it as needing attention.
Both rows draw their reference as wrapping text with no copy action; neither is persisted.
`game.fabricate.importFromPack` hands `importFromPackData` a raw pack that may never have passed this upcast, so `importFromPackData` first runs the same election on it (`electPackGatheringMode`), and the pack gets the same tasks and report rows as the file import without a change to the API's contract.
An export stamps the gathering mode its system resolves in onto the slice (`readExportSources` reads the world's `migrationVersion`), so a bundle from an upgraded world is never elected again; a slice the exporting world has no mode for yet is left unstamped for the destination to elect.
A payload whose `fabricateVersion` is below `1.39.0`, or records none, MUST then have the world-side `1.39.0` routed tier ids mapping applied to its one system, using the SAME per-system function (`applyGatheringRoutedTierIds`): each Routed set lists the ids of the tiers named after it, and a stored tier with no id is given one (`destructive-changes-and-migrations/spec.md` § Gathering Routed Tier Ids).
It is keyed on the version because a set that lists no tier is a legitimate answer a later bundle may hold; a bundle recording no release is accepted and mapped, which is an accepted limit, since every bundle this release makes records it.
Its report rides the transient `_gatheringRoutedTierReport`, which `prepareForImport` turns into reported references owned by the task: `gatheringRoutedSetUnmatched` for each set named after no tier and `gatheringRoutedTierShared` for each tier several sets are named after, each needing attention and each saying to open the task's Results.
`importFromPackData` maps a raw pack as a file is mapped, when it records a release below `1.39.0` or none; a prepared pack, which `prepareForImport` marks with `worldScopeRefusals`, is not mapped twice.
Tier ids travel with their check, so nothing is remapped on import, a copy included.
A payload whose `fabricateVersion` is below `1.41.0`, or records none, MUST then have its one system's gathering rules settled by the SAME per-system function the world pass applies (`settleSystemRules`, `destructive-changes-and-migrations/spec.md` § Gathering System Rules), after the `1.40.0` Progressive events mark, in both schema branches: a slice that stores no rules takes the values most of the bundle's places and d100 tasks resolved under, and every place and task loses its own.
It is keyed on the version because a bundle made by `1.41.0` or later carries no own rules to settle.
Its report rides the transient `_gatheringSystemRulesReport`, attached only when a place or task now behaves differently, which `prepareForImport` turns into `changed` `gatheringRuleSettled` references, one for each changed rule of a place and one for each changed task, owned by that place or task.
The import report lists them under Changed on import, without counting them as needing attention, each row saying which of its crafting system's rules it now uses, what it was, and that the rule changes for the whole system in Gathering settings › Rules.
A system whose slice already stored rules changes nothing and reports nothing.
`importFromPackData` settles a raw pack as a file is settled; a prepared pack is not settled twice.
The imported gathering slice is written through the client's `gatheringConfig` write queue.

`CompendiumImporter.importFromPackData`, which file and pack imports both reach, MUST refuse an export it cannot read before any write or progress toast, right after its GM gate.
It refuses a system whose `iterative.version` is above the build's (`reason: 'iterativeVersionUnsupported'`).
The refusal is an `Error` whose `message` is plain English that never shows the `reason` code: "This export's iterative settings were made by a newer version of Fabricate."
No mode, legacy alias or unknown token is refused, and each normalizes as before.

An overwrite import that would move an existing system into or out of `iterative` while it has an active crafting run is refused by `updateSystem`, writes no system or recipe, and rethrows that refusal.
The character-library and world-scope roster merges that precede the system write are kept.

A recipe whose only activation issue is `iterativeNotReady` is imported, created or overwritten, with `enabled: false`, whatever the payload or the stored copy said; a recipe with any other activation issue keeps its existing skip or error.
The import reports no extra notice, because the Recipes library row shows 'Disabled' beside its iterative status.

### Currency configuration merge on import

Import MUST merge the payload's `currencyConfig` into the destination world's own configuration NON-DESTRUCTIVELY.
Currency is world scope, so unlike the per-system gathering slice there is no key under which an import may simply replace what is there; overwriting would destroy a ladder the destination GM authored for systems that have nothing to do with this import.

Units MUST merge by `id` with the DESTINATION winning a collision: an id already present in the destination keeps its own definition, and only genuinely new denominations are appended.
That is what makes an import safe to run twice, and it is what keeps the destination's existing recipe currency costs resolving to the units their author meant.
The merge MUST NOT reorder or remove a destination unit.

The scalars — `spendStrategy`, `providerId`, and `macros` — MUST be seeded ONLY into an unconfigured world (one whose ladder is empty).
A world that already has a ladder has already answered "how do actors here store coins", and an imported system does not get to overrule it.

An incoming configuration carrying no units MUST write nothing, and a merge that adds no unit to an already-configured world MUST write nothing, so an import that changes no currency data issues no setting write.
Copy-mode import MUST NOT regenerate currency unit ids: they are cross-referenced by recipe currency options and salvage currency requirements, and regenerating them would orphan every one of those references (see `data-models/spec.md` -> CurrencyConfig requirement 7).

### Travel configuration merge on import

Import MUST merge the payload's `travelConfig` into the destination world's own configuration NON-DESTRUCTIVELY, on exactly the terms the currency merge above uses and for the same reason: travel is world scope, so there is no key under which an import may simply replace what is there, and overwriting would destroy a library the destination GM authored for systems that have nothing to do with this import.

Realms MUST merge by `id` with the DESTINATION winning a collision: an id already present in the destination keeps its own definition — including its `sceneMappings`, which point at the DESTINATION world's Foundry Scenes and would be meaningless if replaced by the source world's — and only genuinely new realms are appended.
That is what makes an import safe to run twice, and it is what keeps the destination's existing environment realm gating resolving to the places their author meant.
The merge MUST NOT reorder or remove a destination realm.

The scalars — `revealMode` and `modifierVisibility` — MUST be seeded ONLY into an unconfigured world (one whose library is empty).
A world that already has realms has already answered how it reveals its places, and an imported system does not get to overrule it.

An incoming configuration carrying no realms MUST write nothing, and a merge that adds no realm to an already-configured world MUST write nothing, so an import that changes no travel data issues no setting write.
Copy-mode import MUST NOT regenerate realm ids: they are cross-referenced by environment location availability, party overrides and the actor discovery flag, and regenerating them would orphan every one of those references (see `data-models/spec.md` -> TravelConfig requirement 4).
Realms are therefore no longer part of what a copy-mode import rebinds at all: a copy that duplicated the world's realms would give the destination two records for one valley.

**The travel merge MUST be persisted BEFORE the imported environments are persisted, and MUST reach the destination THROUGH the realm store rather than behind its cache.**
An imported environment the destination does not already hold under the same id has no persisted counterpart there, so it owns every realm id on it and none of them is prunable (`gathering-and-harvesting/spec.md` -> Gathering Environments requirement 18); the environment store validates those ids against the world realm library on every write, so persisting the environment list first rejects the whole import of a realm-gated system into a world that does not yet have those places.
Writing the setting earlier is necessary but not sufficient: a direct setting write leaves the realm store's cache holding the pre-import library, and the environment store resolves the library through that cache, so the merge MUST refresh the store as part of the write and MUST NOT depend on a replicated-setting hook firing between the two writes.

### Character libraries merge on import

Import MUST merge the payload's `characterLibraries` into the destination world's own NON-DESTRUCTIVELY, on exactly the terms the currency and travel merges use and for the same reason: both libraries are world scope, so there is no key under which an import may simply replace what is there, and overwriting would destroy libraries the destination GM authored for systems that have nothing to do with this import.

**The merge MUST be TWO independent id-keyed merges, one per library, and MUST NEVER be a single object-level merge.**
The two lists share one setting key for persistence economy only and share no invariant (`data-models/spec.md` -> CharacterLibraries requirements 1 and 2).
A single object-level destination-wins merge would let a destination world that has prerequisites but no modifiers win the whole slice and silently discard every incoming modifier — the concrete harm the per-library rule exists to prevent, and one that leaves every imported check, drop row and event citing modifier ids that name nothing.

Entries MUST merge by `id` with the DESTINATION winning a collision: an id already present in the destination keeps its own definition, and only genuinely new entries are appended.
That is what makes an import safe to run twice, and it is what keeps the destination's existing books, tools and checks resolving to the rules their author meant.
The merge MUST NOT reorder or remove a destination entry.
There are no scalars in this slice, so there is nothing to seed and no unconfigured-world special case.

An incoming slice adding no entry to either library MUST write nothing, so an import that changes no character-library data issues no setting write.
Copy-mode import MUST NOT regenerate character-prerequisite or modifier ids: they are cross-referenced by book learning gates, tool requirement gates, all three activity checks' default sets, every subject pick, and every gathering drop row, event and stamina cost, and regenerating them would orphan every one of those references (see `data-models/spec.md` -> CharacterLibraries requirement 7).
They are world scope and already merge destination-wins, so rebinding them would fork the world's own rules once per copy.

**The character-libraries merge MUST run BEFORE the crafting system is created or updated, and MUST reach the destination through the store rather than behind its cache.**
This is the ONE ordering difference between this slice and the currency slice, which is persisted LAST because nothing reads it during crafting-system normalization.
The travel slice is not read during crafting-system normalization either, but the environment writes that follow it are validated against the world realm library, so it carries an ordering rule of its own (see *Travel configuration merge on import*).
Both of these libraries ARE read during normalization: `CraftingSystemManager` derives its Valid Id Basis from them on every system normalize, so a system created while the incoming entries are still only in the payload has every tool prerequisite reference and every default modifier id pruned against a basis that cannot yet see them.
Writing the setting earlier is necessary but not sufficient — a direct setting write leaves the store's cache holding the pre-import libraries, and the manager reads the cache — so the merge MUST refresh the store as part of the write.

### World-scope entity merge on import

Import MUST merge each of the payload's three world-scope entity slices into the destination world's own scope NON-DESTRUCTIVELY, on the terms the currency, travel and character-library merges use and for the same reason: these are world scope, so there is no key under which an import may simply replace what is there.

**Each slice MUST be THREE INDEPENDENT per-layer id-keyed merges, and MUST NEVER be a single object-level merge.**
`entities` merges by `id`, `defaults` by `id`, and `membership` by the `(entityId, systemId)` pair, with the DESTINATION winning every collision and no destination record ever reordered or removed.
A single object-level merge would let a destination holding entities but no defaults win the whole scope and silently discard every incoming default, which is the same harm the two-library rule above exists to prevent.

**The merge MUST be SPLIT across system creation.**
`entities` and `defaults` MUST be merged BEFORE the crafting system is created or updated, because `CraftingSystemManager` derives its Valid Id Basis from the `entities` sub-key on every normalize: a system created while the incoming world entities are still only in the payload has every essence quantity pruned against a basis that cannot yet see them.
`membership` MUST be merged AFTER it, because the destination's system id does not exist until then — copy-mode import removes the payload's id, and a keep-mode overwrite may resolve an existing system by NAME under a different id — and every incoming membership record's `systemId` MUST be REWRITTEN to the resolved destination system id.
The persisted map key follows for free, because it is re-derived from the record on every normalize.

**System creation receives the incoming Essence and Tool membership records as registration seeds**, keyed by entity id with each `systemId` rewritten to the destination's, so the save chokepoint of `data-models/spec.md` -> Scoped Entity Definitions requirement 17 writes them in place of a registration-built shape and the later membership merge finds them already written.
Rows the payload carries no membership for are registered by that chokepoint, and a merge that skipped an unseeded scope does not stop registration seeding it.

The two writes are NOT atomic, and the intermediate state is stated rather than hidden, but in a world that registers at the chokepoint it narrows to Essence and Tool rows whose payload carried no membership and whose registration was reported `conflicting`, plus the component layer: a set of world entities with no membership record for the imported system.
That state is INERT, because requirement 3 makes an absent membership record a REFUSAL and never a prune and the basis union is deliberately not membership-filtered.
Re-running a KEEP-mode import repairs it, because the destination-wins merge makes the second run additive.
A COPY-mode re-run does NOT repair it: it creates a second system rather than completing the torn one, and the torn one keeps its memberless world entities until a GM deletes them.

All of it MUST reach the destination THROUGH THE STORE rather than behind its cache, and **the merge base MUST be the store's own persisted projection** — never an object built from the three sub-keys alone.
Normalization rebuilds a scope's unrecognised keys from the raw argument, so building the merge from the three sub-keys ERASES the destination's WORLD TOOL-BREAKAGE AUTHORITY, which MUST survive an import verbatim.
An ABSENT store seam MUST SKIP the merge rather than construct one, so an import can never write into a synthesized, unseeded destination.

**A merge MUST NOT write into a scope the destination has not already SEEDED**, judged per sub-key on `entities` and never on the aggregate form, which ORs across sub-keys.
Any first write flips that entity type's Valid Id Basis from UNKNOWN to KNOWN across every system in the world, including systems the import never touched.
So an import into an unmigrated world leaves its three settings ABSENT and behaves exactly as the previous schema does; the derived slices are computed and then DISCARDED, and nothing is lost, because when that world later migrates the `1.30.0` pass derives the world entities for the imported system from the in-system arrays the import did land.
That recovery holds only while the world's `migrationVersion` is below `1.30.0`.
A world at or past it never runs that pass again, and a fresh world runs every migration at its first ready while the `1.30.0` pass seeds nothing when there is nothing to lift, so its scopes stay unseeded until their first write while the Valid Id Basis is already decidable (`data-models/spec.md` -> Scoped Entity Definitions requirement 16).
**A publication-scoped import into a world whose `migrationVersion` is at or past `1.30.0`**, compared by semantic version and never as strings, is the one exception: it MAY write into an unseeded scope whose incoming slice carries at least one record, basing that write on the store's normalized default from `get()`, and that write seeds the scope.
An incoming slice with no record in any of its three sub-keys MUST NOT seed the scope, and a publication-scoped import into a world below `1.30.0` and any import without the `publication` option MUST still decline the unseeded scope.
Because the destination is already seeded, or is migrated and empty, whenever a write happens, the merge only ever WIDENS a KNOWN basis or makes a decidable empty one known, and neither can prune anything that was surviving.
A COMPONENT import is not this merge and is not bound by this rule: it brings Items into one system, registers each as a World Component, and can itself seed `fabricate.componentScope` (`data-models/spec.md` -> Scoped Entity Definitions, `### Component scope` requirement 6), after which that scope is a seeded destination for every later import here while the essence and tool scopes stay as they were.

An incoming slice adding no record to any of the three layers MUST write nothing, evaluated INDEPENDENTLY for each of the two writes.

**A publication-scoped import** passes `importFromPackData(packData, { publication: { moduleId, installedEntityIds } })`, where `installedEntityIds` is the Installation Record's `entities` (`data-models/spec.md` § Publication Records), either per entity type or one list applied to every type.
An option without a non-blank `moduleId` is no option.
An import carrying the `publication` option MUST replace entity and default records whose ids appear in its `installedEntityIds`, matched against the ids of both the `entities` and the `defaults` layer, and MUST replace the imported system's membership set.
A replaced default is re-checked like an added one, and a replacement whose every section is declined removes the destination default.
Any other colliding record MUST keep the destination's values, except that each incoming source-link UUID (`originItemUuid`, `registeredItemUuid`, `aliasItemUuids`) the destination lacks MUST be added: the incoming `originItemUuid` replaces the destination's `originItemUuid` when that one starts with `Compendium.<moduleId>.`, with the displaced UUID moved to `aliasItemUuids`, and every other missing UUID is appended to `aliasItemUuids`.
This source-link merge applies to components and tools; a colliding default gets none.
Records the destination lacks MUST be inserted and reported in `summary.worldScope.inserted` as `{ components, essences, tools }` id lists; a default inserted for an entity the destination already held is not reported, so it never makes that entity installed.
Replacing the membership set removes every membership record of the imported system before the incoming ones are written, leaves other systems' memberships untouched, and writes only when the set changed.
Every such change is judged on the form the store persists, independent of key and record order, so a replacement equal to the destination record is no change and an identical re-import writes no world-scope setting.
Without the option, the merge is unchanged and the summary carries no `worldScope`.

### World-default constraint re-check on import

A carried world default that the import would ADD MUST have its constraints RE-EVALUATED against the DESTINATION's merged corpus, per SECTION.
A destination record already present WINS and is never re-examined.
The five constraints (`destructive-changes-and-migrations/spec.md` -> World-Scope Entity Migration requirement 7) are all decided against the SOURCE world at migration time, and none survives a membership-filtered export unexamined: the every-member precondition was decided over systems the export does not carry, and a world-addressable `effectSource`, `onBreak.replacementTarget.componentId` or `repairRequirements` group may name a component absent from the destination entirely.

**The re-check corpus MUST be the LOGICAL UNION of the destination's persisted membership and the INCOMING membership slice, and MUST NOT be persisted state alone.**
The membership layer is written AFTER the defaults layer, so a persisted-only reading makes the every-member precondition VACUOUSLY TRUE for every entity the import mints — and the second write then lands a membership record inheriting a value no system in the destination authored, which is the exact behaviour that precondition exists to prevent.
The incoming records MUST count as ONE system distinct from every destination system, under a SYNTHETIC token and regardless of the payload's own identifier, because that identifier names the destination's system in neither mode.

That union is deliberately CONSERVATIVE and MAY decline a default that was valid against the DESTINATION ALONE, because the union has more members than the destination had.
Over-declining is LOSSLESS; under-declining is not.
The claim is stated against the destination alone rather than as "valid in each world separately", because that stronger form is UNREACHABLE: every predicate here is either universally quantified over the member union or a membership test on a roster that only ever grows, so validity over each half implies validity over the union, and no fixture can exhibit the case.

The every-member precondition binds the three sections a membership record cannot express an empty override for, and at import time it is the SAME PREDICATE the migration applies — literally the same one, not the same rule restated.
It does NOT reduce to whether the merged record carries the section key.
That reduction is sound only for a record the migration's own builder produced, and a HAND-AUTHORED payload is a first-class input here: a `category` of `''` or whitespace carries the key, is coerced to ABSENCE by the store on the way in, and then falls back to the very world default the precondition was asked to decide — handing the imported system a value no GM authored, which is exactly what the precondition exists to prevent.
The three addressability rules and the repair-requirements rule are decided against the merged world component roster and the merged membership.

**When the component scope is not SEEDED in the destination, so no component roster will be written, every section carrying a component reference MUST be DECLINED**, because the roster those rules consult is undecidable.
A section carrying no component reference — a dotted-UUID `effectSource`, an `itemUuid` `onBreak`, a `category`, a `breakage` — is unaffected.
This is not an inversion of the unknown-basis rule for destructive passes: that rule refuses to let an unknown basis license a DELETION, and this one refuses to let it license a DANGLING SEED.

A section that FAILS is DECLINED: its key is dropped from the incoming record before it merges, the world ENTITY and every membership record are untouched, a record left carrying only its `id` is not written at all, and the decline is REPORTED.
Declining is LOSSLESS, because every incoming membership record still overrides every section with its own system's value verbatim — a world default matters only for a system added LATER or an override cleared later, which is exactly the case a destination-blind default would get wrong.

### GM gating

Import MUST be GM-gated and MUST fail fast before any world-scope write.
A non-GM import attempt MUST leave no partial system and no rejected writes.

### Reference handling

Import MUST classify every cross-reference as internal or external.
Internal references are resolvable within the payload: environment-to-task and environment-to-event identifier linkages; drop-row `componentId`; tool `componentId` and `onBreak.replacementComponentId` across both the system tools and the gathering-library tool slice; recipe ingredient-option, result, and catalyst component references including the recursive `alternatives[]` refs, the parts of an All-of Alternative (`options[].allOf[]`) and the rows of an All-of Alternative (`results[].alternatives[].allOf[]`), and the flat `ingredients`/`results` aliases at both top level and per step; component salvage result references and legacy salvage catalysts; recipe `recipeItemId`; essence `sourceComponentId`; and `recipeItemDefinitions[].recipeIds` recipe-book membership.
A broken internal reference is a data-integrity warning that MUST be kept verbatim and reported.
When the payload carries a gathering library, a gathering check trigger's `forceEventId` naming no event in it, on any check slot `d100` included, is reported as a broken event link owned by the trigger (`ownerType: 'trigger'`); copy-mode import keeps event ids, so it is never remapped.
A gathering task's failure tie (`failureEvents[].eventId`) naming no event in that library is reported the same way, owned by the task (`ownerType: 'task'`), and kept as authored.
This classification is unchanged by copy-mode component-id and recipe-id regeneration: after the copy transform (see Copy-mode identifier rebinding) no internal component reference and no recipe-book membership reference points at a pre-regeneration id, so a faithful copy import surfaces zero broken component references and zero broken `RECIPE_ITEM` references.
External references point at world documents that may be absent: component `originItemUuid`, environment `sceneUuid`, realm `sceneMappings[].sceneUuid` and `sceneMappings[].sceneRegionUuid`, drop-row `itemUuid`, and macro UUIDs.
Import MUST accept the pre-`1.16.0` source-reference field names (`sourceUuid` / `sourceItemUuid` / `fallbackItemIds`) on components, recipe-item definitions, and tools, and emit the renamed fields (`registeredItemUuid` / `originItemUuid` / `aliasItemUuids`); an export produced after the rename carries the new names.
Import MUST preserve unresolved references rather than dropping them.
Import MUST return a structured `unresolvedReferences[]` collection, each entry carrying `kind`, `ownerType`, `ownerId`, `ownerName`, `referenceValue`, and a `disposition` of `remapped`, `retained`, or `reported`.
Import MUST surface that collection to the GM in a readable report, grouped by reference kind, with each entry naming its owner and showing the unresolved reference value verbatim.
Every `kind` and every `ownerType` the import can emit MUST have a localized label, including the values that reach the report only through a dynamic pass-through helper; the report MUST never display a raw localization key.
A component's salvage result and catalyst references are owned by that COMPONENT, not by a recipe, and the report MUST label them accordingly.

A component **complication**'s `macroUuid` is an external macro reference and MUST be collected as one, with `ownerType: 'component'` — a type that already carries a localized label — and with the OWNING COMPONENT's id and name.
It is collected by a dedicated walk rather than by the flat one-level-deep collector, for a REPORTING reason as much as a structural one: the flat collector cannot reach a nested list, and a flattened form would take the owner id and name from the complication, so the report would name a record the GM cannot open instead of the component they have to go and fix.
Left uncollected, the uuid is never remapped and the complication runs the WRONG macro in the importing world.

A `Result.propertyMacroUuid` is an external macro reference and MUST be collected, reported and remapped as one: on recipe-level and step result groups, their `alternatives[]` and the rows of an All-of Alternative, and the flat `results` alias on a recipe or step (read only while that owner's `resultGroups` is empty, as the model normalizes), owned by the recipe; on a component's salvage results, owned by the component.
Left uncollected, the uuid is never remapped and the result runs the wrong macro in the importing world.

Import MUST additionally emit five WORLD-SCOPE ENTITY kinds, each carrying the shipped `reported` disposition; the disposition vocabulary is UNCHANGED.

- `worldEntityCollision` — an incoming entity id equals a DESTINATION world entity's id while their source-reference sets prove they are different items.
  It RESOLVES, to the wrong thing, which is why it is reported and not repaired: keep mode must not regenerate anything.
  It applies in keep mode for all three entity types and in COPY mode for tools and essences, whose identifiers copy mode preserves verbatim; components in copy mode are protected by the match-or-mint rule below.
  **The ESSENCE arm of this rule is VACUOUS in practice, and is stated rather than quietly relied on:** `WORLD_IDENTITY_FIELDS.essences` lifts `name` / `icon` / `colorToken` / `description` and NO SOURCE LINK, so no world essence entity carries one, `destination.refs.size` is 0 for every one of them, and the disjointness test can never find the positive evidence it requires.
  The reason is that IDENTITY FIELD LIST and not any claim that an essence id is a stable semantic slug — it is not one, and `1.34.0` re-keys essence ids (`destructive-changes-and-migrations/spec.md` § Equivalent World Essence Merge requirement 1) — so the arm stays vacuous on a ground the merge does not disturb.
  The rule is still stated over all three types, so a world essence that ever acquired a source link is covered without an amendment; it is not a tested arm today.
  It is also the kind under which a copy-mode MULTI-MATCH reports each losing candidate, and under which a copy-mode CONTENTION — two incoming records wanting the same destination entity — reports the contested id against BOTH owners.
- `worldEntityMissing` — a membership record or world default whose entity id names no entity in the MERGED roster.
  It is UNRESOLVED, the class this section already models.
- `worldDefaultDeclined` — a world-default SECTION the destination re-check refused.
- `worldToolBreakageDropped` — an incoming `toolScope.toolBreakage` authority dropped by the payload upcast.
  It is a SEPARATE kind because the authority is not a world default: it is `toolScope`'s fourth sub-key, world scope rather than entity scope, and folding it into `worldDefaultDeclined` would make the kind name assert a falsehood about what it reports.
- `worldEssenceMergeRefused` — an equivalence group the `1.34.0` upcast REFUSED to merge inside the incoming bundle.
  It is reported because a refused group changes no slice, so without a kind carrying it a bundle holding duplicate essences is indistinguishable from one with nothing to merge.
  Its owner is the refused group's SURVIVOR, which is the id a GM can find in the Essence Catalogue; the losers and the refusal reason ride the reference value.

All but `worldToolBreakageDropped` MUST reuse the existing entity-specific `ownerType` values `component`, `tool` and `essence`.
A WORLD-SCOPE entry — one whose subject is a SETTING rather than a record, which `worldToolBreakageDropped` alone is — MUST use the existing `unknown` ownerType and name the SETTING as its owner, rather than introducing a scope-level ownerType.
A generic `worldEntity` or `worldScope` ownerType is the unsearchable generic the domain naming rules reject, and in a report already grouped by kind it would lose the entity type as well.

`worldDefaultDeclined` is an explicit EXCEPTION to the preserve-verbatim rule above, and the reason is what makes it an exception rather than a breach: a world default is a DERIVED SEED rather than authored destination data, and preserving a non-addressable one bakes a dangling ingredient group into every system that later adopts the entity, with no reader that can report it.

### Copy-mode identifier rebinding

Copy-mode import MUST rebind record-container identifiers: the system identifier and environment record identifiers.
Realm identifiers are deliberately NOT among them (see the travel-configuration merge above): they are world scope, and a copy that minted fresh ones would duplicate the world's geography rather than recognise it.
**Copy-mode import MUST bind an incoming component to the destination's existing world entity where their source references say they are the same item, and MUST mint a fresh identifier only where they do not.**
This RETRACTS the previous rule that copy-mode import regenerate every component identifier.
That rule was correct while component ids were per system; once they name WORLD entities it became the duplication epic 1357 exists to end, because re-importing a pack the destination already has created a second world record for every real item in it.

The source-reference set MUST be computed over the IN-SYSTEM record and never over the derived world-entity slice, across the six shipped and legacy spellings — `originItemUuid`, `registeredItemUuid`, `sourceUuid`, `sourceItemUuid`, and `aliasItemUuids` OR, only in its absence, `fallbackItemIds` — with a tool that carries no references of its own deriving through its `componentId`.
The in-system record keeps its legacy spellings, whereas the derived world entity has already canonicalised them into `aliasItemUuids`, so matching over the slice would silently narrow the rule to the modern spellings alone.
An incoming entity whose set INTERSECTS an existing destination world entity's set MUST bind to that entity's id; an unmatched or UNLINKED entity MUST mint.
An incoming set intersecting MORE THAN ONE destination entity MUST bind to the LARGEST intersection with a deterministic first-wins tie-break and MUST REPORT the ambiguity; it MUST NOT merge the destination's entities and MUST NOT mint.
The destination index MUST be supplied by the caller, and a copy-mode call without one MUST FAIL rather than fall back to minting.

**THE BINDING MUST BE INJECTIVE: one destination world entity MUST be claimed by at most ONE incoming record per import.**
The converse of the multi-match rule is the case that loses data, and it is reachable two ways that are both ordinary: two incoming records sharing a source reference outright, and two incoming records sharing NOTHING with each other that both intersect a destination entity whose own set was WIDENED by the `1.30.0` grouping's union.
So "intersects a destination entity" is NOT an equivalence relation over the incoming records and cannot partition them, and a binding that lets two records take one id makes the second one VANISH: a duplicate definition id is last-wins in every index builder and the read union de-duplicates by entity id, so the record disappears from the screen, from the index and from the engine with no error raised anywhere.
The same corpus is REFUSED outright by the migration's output-uniqueness post-condition, and one release must not answer the same question two ways.

The rule is therefore the ID-CLAIM LADDER (`destructive-changes-and-migrations/spec.md` -> World-Scope Entity Migration requirement 4), keyed on the destination id rather than on a group's members: the best intersecting candidate if UNCLAIMED, else the next unclaimed intersecting candidate in the same ranked order, else MINT.
Every contested destination id MUST be REPORTED, naming BOTH the record that claimed it and the record that wanted it, because a contention the GM cannot attribute is not actionable.

**The middle rung is required, not an optimisation.**
Minting as soon as the best candidate is claimed is neither ORDER-STABLE nor IDEMPOTENT: destination roster order is the key order of a persisted setting that nothing in this pipeline sorts, and a record that mints because its preferred candidate was taken mints again on every subsequent import, adding one world entity per import forever — since the entity it minted last time is never the one it prefers this time.
Taking the next unclaimed candidate binds to that previously minted entity instead, so a re-import adds nothing.

The guarantee the previous rule provided survives, restated accurately: two copies share an id only when each INTERSECTS THE SAME destination world entity — so the two would have resolved to that one world entity had they been grouped in one corpus.
It is deliberately NOT stated as "their own sets intersect each other": because a destination entity's set may have been widened by the grouping's union, two incoming records that share no reference at all can each intersect it, and only the injectivity rule above — not the intersection relation — is what keeps them apart.

Copy-mode import MUST atomically remap every within-payload reference to a rebound or minted component id.
The remapped references are: recipe ingredient-option and result component refs including the `systemItemId` alias, the recursive `alternatives[]` refs, the parts of an All-of Alternative (`options[].allOf[]`) and the rows of an All-of Alternative (`results[].alternatives[].allOf[]`), and the legacy flat `ingredients`/`results` aliases; `tool.componentId` in both the system and gathering-library tool slices; tool `onBreak.replacementComponentId`; essence `sourceComponentId`/`associatedSystemItemId`; component salvage result refs; gathering task/event drop-row `componentId`; and legacy `catalysts[]` component refs when present in a legacy or hand-edited payload.
Copy-mode import MUST also regenerate recipe identifiers, and MUST atomically remap every within-payload recipe-book membership reference (`recipeItemDefinitions[].recipeIds` entries) to the regenerated recipe id, so a copy's books resolve to the copy's recipes.
The remap MUST be key-aware and per id class: a value at a non-reference position that coincidentally equals an id MUST NOT be rewritten by that class's remap.
A `recipeIds[]` entry is protected from the component-id remap but IS rewritten by the recipe-id remap; an outcome or salvage-group id, or a scene or macro UUID, is rewritten by no remap.
A membership entry naming a recipe id absent from the payload MUST be preserved verbatim and reported as a broken internal reference.
Copy-mode import MUST remap every `craftingCheck.group.subjectsOff` recipe id to the regenerated recipe id, and every `salvageCraftingCheck.group.subjectsOff` component id to the id the copy binds or mints for that component; an entry naming an id absent from the payload is dropped and reported as a broken internal reference.
After the transform, no within-payload reference may point at a pre-regeneration or absent component id, and no `recipeIds[]` membership entry may point at a pre-regeneration recipe id.
The map MUST additionally rewrite every component reference INSIDE the three world-scope entity slices — each `defaults` record and each `membership` record, on the same section shape the shared walk already visits for a membership record — together with each `defaults` record's own `id`, each `membership` record's own `entityId`, and the incoming world entity roster's own `id`.
A MATCHED entity's roster record MUST be DROPPED from the incoming roster rather than added under its pre-import id, which would create a second world record for an item the destination already holds and would leave every membership record naming a world entity absent from the merged roster.
Dropping rather than re-keying is stated deliberately: re-keying and relying on the merge's destination-wins collision rule is observationally equivalent under a CORRECT merge, and choosing it would make this rule's correctness depend on that one being right.

Tool and essence identifiers are unaffected by COPY-MODE REBINDING — copy mode never regenerated them — and an id collision on either is REPORTED rather than repaired, except the single-exact-source-match Tool rebind below.

**In copy mode only, an incoming Tool whose source references intersect exactly ONE destination world Tool under a different id is rebound to that id**, injectively in incoming order, with every in-payload reference — the system, recipes, gathering slice, and the `toolScope` slice's `defaults` and `membership` records — rewritten key-aware through the same shared walk.
Binding is injective: a destination id already claimed by an earlier incoming Tool, or held by another incoming Tool, is not bound again, and that Tool keeps its incoming id.
Source references are read by the registration accessor (`data-models/spec.md` -> Tool scope requirement 7), so the rebind and the destination's save chokepoint never decide one Tool differently.
A matched incoming Tool's roster record is DROPPED rather than re-keyed, as for a component.
A recipe's `toolDisclosures` is keyed by Tool id, so it is a remapped site of the same walk: its keys follow the Tool rebind.
A Tool group's `allOf[].toolIds` is a remapped site too, at each recipe, step, ingredient-set and gathering-task position where `toolAlternatives[].toolIds` is, and an All-of Tool Alternative round-trips through export and import unchanged.
Where two keys land on one id the first is kept and the collision is REPORTED as `worldEntityCollision` on the recipe, because a second disclosure for one Tool in one recipe has no place to live.
This is the only Tool re-key copy mode performs, and it supersedes the report-only handling of an id collision for that one case, so the collision report runs after it.
Keep and replace modes never re-key a Tool; zero matches keep the incoming id, and a match against several world Tools keeps it and is reported as `worldEntityCollision`.
That is a statement about REBINDING alone: the `1.34.0` upcast may MERGE two equivalent essences inside the bundle BEFORE copy mode runs, and such a merge is REPORTED rather than silent.

Copy-mode import MUST preserve task, event, character-modifier, recipe-item-definition, and salvage-group identifiers so environment-to-library linkages and routing survive.
Character-prerequisite and modifier-library entry identifiers are preserved for a stronger reason: they are world scope, so a copy that minted fresh ones would fork the world's own rules rather than duplicate a per-system record.
Component **complication** identifiers join that preserve list: nothing outside the owning component references one, and every runtime key that names a complication pairs its id with a component id or a result id the component-id remap already rebinds on its own half.
Keep-mode import MUST NOT regenerate component identifiers or any reference; under keep mode the map is the identity map and every one of the targets above is inert.

Counter, action, cost, effect, material, material-option, Action Adjustment, Starting Counter Rule and circumstance identifiers are local to their system, and copy mode preserves them.
A gathering check's task difficulty tier ids are local to their system too: copy and keep mode preserve them, so a task's `checkTierId` still names its tier, and export and system copy keep both.
No remap rewrites any value under `iterative` or `producedWhen`, including a counter id that equals a component id the component remap re-keys, except a component material option's `match.componentId` and a `componentRules[].componentId`, which the component remap rewrites with every other component reference.
A recipe ingredient option's `startingCounterRules` needs no remap, because the option's own `match.componentId` is remapped.
Character Prerequisite ids on an action or `Recipe.iterative` are world scope and preserved.
A material option naming a component the payload does not carry is reported as a component link, owned by its Crafting Action, and a `componentRules` entry naming one is reported as a component link owned by that component.
`iterative.check`, each action's `difficulty` and each recipe's `actionDifficulty` round-trip in keep and copy mode.
`iterative.statuses` and `iterative.everySession` round-trip in keep and copy mode with their ids, as do a status effect's `statusId` and a status rule's `statusIds`, and no remap rewrites them, because they are local to their system and name no component.
`iterative.circumstances`, each step's `circumstances` and each circumstance rule round-trip in keep and copy mode, and no remap rewrites a circumstance id, its `startId`, a `next.circumstanceId` or a step list's ids, even one equal to a component id the component remap re-keys.
No exporter or importer remaps a `craftingCheck.routed.tiers` id or an outcome tier id, so a difficulty `tierId` and the check's `landingOutcomeId` stay valid in copy mode.

### Environment persistence

Environment persistence on import MUST replace only the imported system's environments.
It MUST NOT clobber other systems' environments, and a repeated overwrite MUST NOT accumulate or duplicate stale environments.

### Import persistence batching

Recipe persistence on import MUST issue a single `recipes` world-setting write for the whole imported batch, not one write per recipe.
The batched persistence MUST preserve the per-recipe import outcome: the same skip / overwrite / create classification, the same imported / skipped / error counts, the same `collisions[]` entries, and the same `errors[]` isolation of a per-recipe persistence failure as an unbatched per-recipe import.
The single change hook the writing client emits after the batch is unchanged.
Collapsing the per-recipe writes additionally reduces a replicated player's mid-import refreshes from one per recipe to one at completion, which is a strictly-better consequence and not a behavioural regression.
The single batched write also carries any provenance-matched prune deletions (see Recipe import provenance and pruning), and it fires when at least one recipe was imported OR pruned; an overwrite that imports nothing and prunes nothing writes nothing.
"Single write" scopes the `recipes` world setting only — the actor-flag cleanup following a prune is a separate concern, run as ONE bulk pass across affected actors (not once per pruned recipe), independent of the `recipes` write.

### Recipe import provenance and pruning

Import MUST stamp a durable provenance marker (`Recipe.importSource`, see `data-models/spec.md`) on every recipe it creates or overwrites, identifying the source pack: the payload's `system.id` when present (keep-mode, the pack's own stable identity preserved across reinstalls), else the created system id (copy-mode / id-less payloads).
The marker MUST be re-stamped on each import, so a stale or foreign inbound marker is overwritten and provenance self-heals across re-export/re-import chains.
The marker MUST be absent on GM-authored recipes so pack-shipped and hand-authored recipes are distinguishable.
A GM edit to an imported recipe MUST retain the marker (an edit is still the pack's recipe, tweaked); a GM who wants a customization to survive a later pack drop MUST author a fresh (unprovenanced) recipe instead, which is never auto-pruned.

Under `overwriteExisting`, after the recipe loop import MUST remove recipes that belong to the target system, carry provenance matching the incoming pack, and are absent from the incoming payload.
The absent-set MUST be computed over ALL payload recipe ids, so a payload recipe whose overwrite failed is still "shipped" and is never pruned.
Import MUST NOT auto-remove recipes lacking provenance (GM-authored, or imported before provenance existed) or carrying a different pack's provenance; these MUST be preserved and reported only.
Auto-pruning therefore takes effect from the first provenance-stamping reinstall ONWARD: recipes imported before this feature are unprovenanced on their first post-fix reinstall and resolve via the report-only path.
Pruning MUST persist in the same single batched `recipes` write as the import (a prune-only reinstall still writes once), and the actor-flag cleanup following the prune MUST run as ONE bulk pass across affected actors, not once per pruned recipe.
A copy-mode / fresh-system import mints a new system id and has no persisted recipes to overwrite, so it never enters the prune path.

A provenance-matched orphan candidate that a begun crafting run still resolves against MUST NOT be pruned: it is preserved and reported with `reason: 'activeRuns'`, alongside `unprovenanced` and `foreignProvenance` above.
The held set MUST be computed from every actor's active runs before pruning, over the same actor roster the run manager exposes, so the exception applies regardless of import mode wherever a run persists.
This is a genuine exception, not a delay folded into the absent-set: the recipe IS in the absent-set (it is genuinely missing from the incoming payload), and it is spared anyway because a run resolves it through the accepted terms it captured at start (`recipes-and-steps/spec.md` § A begun run keeps its accepted terms), and deleting the recipe out from under an in-progress craft would discard work the player already committed to.
For example, a reinstall of a pack whose new payload no longer ships a recipe an actor's run is executing leaves that recipe in place, reported rather than removed, while the run resolves and completes against the terms it accepted at start; only once no active run references the recipe does a later import prune it under the rule above.

### Orphan reporting

The import summary MUST include an `orphans[]` collection, each entry carrying the recipe id and name and a `disposition` (`pruned` for auto-removed provenance-matched recipes, `reported` for preserved orphan candidates), plus a `recipes.pruned` count.

### Import progress feedback

A system import MUST surface live progress to the GM while it runs, advancing at phase boundaries and periodically through the recipe phase, so a large import is not indistinguishable from a frozen client.
Progress reporting MUST NOT alter the import's final state, summary counts, or reference reporting.
Progress feedback MUST reach a terminal (dismissed) state on every exit path — successful completion, an already-installed skip, and a thrown failure before completion — so a failed import never leaves a frozen progress indicator on screen until reload.
Terminating the progress indicator on failure MUST NOT suppress, wrap, or alter the error the import propagates to its caller.

### Round-trip integrity

For supported authoring data, a single-store keep-mode `export → import → export` MUST be equivalent modulo the volatile envelope fields `exportedAt` and `fabricateVersion`.
Equivalence is over the RECONSTRUCTED authoring data, not the literal key set: a bundle carrying the flat top-level `results` alias, or carrying a field at the value its constructor rebuilds from absence, MUST come back describing the same recipes even though the re-export omits those keys (`data-models/spec.md` requirement 18 and § Write-Retired Aliases).
Losing a result that reached the payload only through the flat alias would be a round-trip failure, which is why the read fallback is permanent rather than a migration window.
`craftingCheck.maxModifierPicks` MUST round-trip through `export → import → export` under keep mode, and an ABSENT cap MUST stay absent for every rule the derivation above does not stamp — absence is the "unlimited" value, so writing a bound where the source had none would truncate recipe picks the bundle carries.
The world modifier library, with each entry's absence-preserving `min` / `max`, MUST round-trip under keep mode, as MUST each of the three activity checks' `defaultModifierPolicy` / `defaultModifierIds` / `maxModifierPicks` selection triple.
Each activity check's `highestModifierCount` MUST round-trip under keep mode, and an ABSENT count MUST stay absent.
An entry that authored NEITHER bound MUST come back with neither key, because a `min: 0` acquired in transit is a legal-looking library entry that silently zeroes the modifier.
The library round-trips through the `characterLibraries` envelope slice rather than through the system object, and a full export's system object MUST carry NEITHER `modifiers` NOR `characterPrerequisites`.
Every SUBJECT pick MUST round-trip, including an AUTHORED EMPTY array, which is distinct from an absent one: `Recipe.craftingModifier.modifierIds`, `Component.salvage.checkModifierIds` and `GatheringTask.checkModifierIds`.
A bundle carrying the legacy `craftingCheck.checkModifiers`, the legacy `CraftingSystem.checkModifiers`, a gathering-slice `characterModifiers` library, or the legacy `byRecipe` token is upcast by the export-payload transforms (`applySystemCheckModifierCatalogue`, then `applyUnifiedModifierLibrary`) and is NOT required to round-trip in its legacy form.
The two run in that order because it is observable: the merge reads only the system-level key, so running it first would merge an empty catalogue out of a bundle carrying only the per-check catalogue and then retire it.
The gathering slice therefore carries NO `characterModifiers` on export, and a re-keyed entry's references inside the slice are rewritten with it.
A place's own `eventSelectionMode`, `eventLimit`, `eventPolicy` or `hazard*` rule keys, and a task's own `itemSelectionMode`, are settled into the system's rules by the `1.41.0` upcast above and are NOT required to round-trip; a later bundle that still carries them loses them to the environment store and the task normalizers on import.
A legacy recipe-level `craftingModifier.policy` in a source bundle is inert and is not required to round-trip: `Recipe._normalizeCraftingModifier` drops it on read (see `data-models/spec.md` requirement 13a), and no resolver consults it.
A `disclosure` on a result, an ingredient option or an All-of part, and a recipe's `toolDisclosures`, MUST round-trip through `export → import → export` in both keep and copy mode, and an ABSENT one MUST stay absent.
Copy mode rewrites a `toolDisclosures` key only through the Tool rebind above, and a `disclosure` needs no remap because it names no id.
The world `currencyConfig` slice MUST round-trip under keep mode into an UNCONFIGURED destination world — every unit, its `contains[]` breakdown, the spend strategy, the provider, and the macro set.
Into an ALREADY-CONFIGURED destination the round trip is deliberately NOT identity, and that is the merge rule rather than a round-trip failure: a destination unit id wins over the incoming definition and the destination's scalars are left alone, so the re-export describes the destination's ladder.
A bundle carrying the pre-`3` per-system currency block is upcast by the hoist above and is NOT required to round-trip in its legacy form.
The world `travelConfig` slice MUST round-trip under keep mode into an UNCONFIGURED destination world — every realm, its `sceneMappings`, its biomes and modifiers, the reveal mode and the modifier visibility.
Into an ALREADY-CONFIGURED destination the round trip is deliberately NOT identity, on the same terms as currency: a destination realm id wins over the incoming definition and the destination's scalars are left alone.
A bundle carrying the pre-`4` per-system realm library is upcast by the hoist above and is NOT required to round-trip in its legacy form.
The world `characterLibraries` slice MUST round-trip under keep mode into an UNCONFIGURED destination world, and MUST do so PER LIBRARY: a destination configured with one library and not the other MUST receive the whole of the library it lacks, which is the assertion a single object-level merge would fail.
Into an ALREADY-CONFIGURED destination the round trip is deliberately NOT identity, on the same terms as currency and travel: a destination entry id wins over the incoming definition, per library and independently.
A bundle carrying the pre-`5` per-system libraries is upcast by the hoist above and is NOT required to round-trip in its legacy form.
The three world-scope entity slices MUST round-trip under keep mode into an UNCONFIGURED-BUT-SEEDED destination world, PER LAYER, on the character-libraries terms: a destination whose scope has been written but holds nothing MUST receive the whole of every layer.
Into an ALREADY-CONFIGURED destination the round trip is deliberately NOT identity, on the same terms as currency, travel and the character libraries: a destination entity, default or membership record wins over the incoming one, per layer and independently.
The destination therefore holds identity DRIFT by construction — the world record is the destination's while the system arrives carrying the SOURCE's in-system identity — which is the same state the `1.30.0` migration accepts and which the shipped world-identity drift detector is the detector for.

Under COPY mode, and scoped to a SEEDED destination because the seeding gate makes it untrue for an unmigrated one, two copy-imports from one origin MUST resolve every LINKED component to the SAME world entity id and every UNLINKED component to a disjoint id, and the second import MUST mint ZERO world entities for the linked components while minting exactly one per unlinked component.

After ANY import, every membership record the import wrote MUST name the DESTINATION's system id.

A keep-mode `export → import → export` of an `iterative` system MUST be equivalent modulo the volatile fields and the `enabled` flag of a recipe imported disabled for `iterativeNotReady`.
Each iterative key on both exports MUST equal its authored value, and re-normalizing the second export through `_normalizeSystem` and `Recipe.fromJSON().toJSON()` MUST change none of them.
`sessionSupply`, each step's `rest`, `actionAdjustments`, `componentRules`, every `prerequisiteIds` and each ingredient option's `startingCounterRules` round-trip in keep and copy mode, an absent one stays absent, and no remap rewrites them except `componentRules[].componentId`; actors' Session Supply flags are not part of a system export.
A copy-mode import mints a new system id, so its characters start from the policy's `start`.

`CraftingSystem.exportVersion` (`data-models/spec.md` CraftingSystem requirement 38) MUST round-trip through keep-mode `export → import → export` and MUST be kept by copy-mode import, and an ABSENT value MUST stay absent.

`CraftingSystem.img` (`data-models/spec.md` CraftingSystem requirement 39) MUST round-trip through keep-mode `export → import → export` and MUST be kept by copy-mode import, and an ABSENT one MUST stay absent on a newly created system.
An overwrite import of a payload with no `img` keeps the existing system's picture, as it keeps every system field the payload omits.
An imported `img` is untrusted input: it passes through the system normalizer, which keeps a non-blank string trimmed and drops any other value.

#### Scenario: A system picture round-trips

- **WHEN** a system with a picture is exported and imported in keep mode and in copy mode
- **THEN** the imported system carries the same trimmed picture path, and a system with no picture imports with no `img` key

`Component.complications` MUST round-trip under keep mode in full, macro uuids included, and an ABSENT `complications` MUST stay absent — absence and an empty list are the same state by `data-models/spec.md` § Component requirement 20, so a round trip that materialized an empty array would be inventing a key the normalizer refuses to write.

## Out of Scope

- Gathering parties, which remain excluded from system import/export (see `data-models/spec.md`).
- An opt-in "include runtime state" export toggle, which is deferred; the schema is versioned so it can be added additively.
- Cross-world document creation (scenes, macros, source items) by import.
  Fabricate preserves and reports these references.
  Shipping source Items to another world is governed by `system-publication/spec.md`.
