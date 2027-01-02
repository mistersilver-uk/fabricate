# Gathering and Harvesting

## Tool Eligibility, Bonuses, and Replacement

Gathering resolves `task.toolIds` and each `task.toolAlternatives` group against the owning Crafting System's canonical Tool library and preserves the existing gathering-only Tool formula gate for backward compatibility.
A group uses its first alternative, in authored order, that the actor holds or a station supplies and that passes its formula and prerequisite gates, as crafting counts a Tool available only when its gate passes.
When some alternatives are held and none passes, the first held one's gate failure refuses the attempt.
The start, completion re-check, usage and breakage all use that same alternative.
An enabled shared-prerequisite `usability` gate additionally evaluates all selected prerequisite ids with AND semantics against the matched owned Item's actor.
A virtual-present Tool uses the primary acting actor, and an unresolved enabled prerequisite reference fails closed.
Gathering does not evaluate or apply numeric Tool bonuses.

Damaged/broken Tool projection and execution recognize both replacement discriminators: `{ type: "component", componentId }` and `{ type: "item", itemUuid }`.
The shared target-aware creator resolves a direct UUID asynchronously and accepts only a returned Document whose `documentName` is `Item`.
It creates exactly one quantity-one replacement before deleting the original.
Managed Component targets receive that Component's durable identity, while direct Item targets preserve the source Item identity without receiving fabricated Component identity.
Stale or non-Item resolution, a missing creation API, a thrown creation, or a null/empty creation result is a failure that preserves the original and is not reported as `replaced`.

## Purpose

Define Fabricate's environment-based gathering workflow and clarify the domain boundary for harvesting.
This spec introduces environmental resource acquisition without introducing a separate harvesting subsystem.

Related specifications:

- the UI surface specs indexed by the Surface Map in `ui-integration/spec.md` for UI surfaces and workflows (the player app is `ui-gathering-app/spec.md`)
- `resolution-modes/spec.md` for shared routed/progressive concepts
- `recipes-and-steps/spec.md` for recipe and salvage lifecycle
- `destructive-changes-and-migrations/spec.md` for clean-up and destructive-change principles

## Terminology

This spec uses the following terms exactly:

- **Gathering**: acquiring resources from the environment.
- **Harvesting**: breaking down a monster, corpse, plant, or other component into smaller parts.
Harvesting is not its own feature; it is expressed through recipes or salvage for that specific component.
- **Environment**: a location where gathering occurs.
An environment defines what can be gathered there and how gathering attempts are resolved.

To avoid collision with `CraftingSystem.resolutionMode` from `resolution-modes/spec.md`, this spec uses:

- **Environment selection mode** for `targeted` vs `blind`
- **Gathering Resolution Mode** for a crafting system's one gathering mode, `simple`, `d100`, `routed` or `progressive` (§ Gathering Resolution Mode)
- **Task resolution mode**, retired, for the `straight`, `d100`, `routed` or `progressive` mode a task authored for itself before the `1.38.0` election; only the election reads it, and a snapshotless run started before the upgrade
- **Switched-off Task** for a task the gathering mode election, in a world or on import, switched off because it was authored for another mode; it keeps everything authored on it and carries a `modeSwitchOff` marker until the GM switches it back on

## Scope

This spec governs:

- environment records, rich place metadata, reusable library composition, and gathering-task structure
- targeted vs blind gathering selection
- scene, pause, visibility, and permission gating
- gathering time requirements and active-run behavior
- optional resource-node availability, respawn, risk, encounters, and stamina
- global gathering conditions and condition-sensitive runtime gates
- routed and progressive gathering-task resolution
- gathering-native d100 drop-row resolution
- failure outcomes and special failure feedback
- gathering hooks, public APIs, and chat message boundaries
- persistence for active and historical gathering runs
- the boundary between gathering and harvesting

This spec does not introduce:

- a standalone harvesting subsystem
- ingredient-set-based gathering
- map authoring or travel simulation
- mandatory encounter automation beyond selecting or reporting configured outcomes
- hardcoded system-specific skill logic in core

## Domain Boundary

### Gathering

All gathering occurs within an environment.
An actor does not gather from an abstract global pool; they gather from a specific configured environment.

### Harvesting

Harvesting a specific thing already in hand or already defeated is not modeled as environment gathering.
Examples:

- carving a basilisk corpse into eyes, glands, and hide
- stripping bark from a felled treant branch
- breaking down a monster trophy into alchemical parts

These workflows must be expressed as one of the following:

1. A recipe whose ingredient is the harvested component.
2. A salvage definition on the harvested component.

UI copy or GM-provided description/name may still use the verb "harvest" for flavor, but the underlying model remains recipe or salvage data, not a separate harvesting feature.

## Data Model References

This spec reuses the following structures from `data-models/spec.md`:

- `CraftingSystem`
- `Component`
- `Tool`
- `ResultGroup`
- `Result`

Gathering tasks have no `IngredientSet` objects.
Gathering resolves from environment/task configuration only.

All settings keys in this specification use the literal `fabricate.*` namespace.

## GatheringEnvironment

### Purpose

Represent one configured place where gathering can occur for one crafting system.

### Properties

```js
GatheringEnvironment = {
  id: string,
  craftingSystemId: string,
  name: string,
  description?: string,
  img?: string,  // default is 'icons/environment/wilderness/terrain-forest-gray.webp'
  enabled: boolean,
  selectionMode: "targeted" | "blind",
  compositionMode?: "automatic" | "manual",
  sceneUuid?: string | null,
  region?: string, // INERT legacy single-region free-text string: not a composition input, not editor-surfaced; migrated to includedRealmIds. NOT a GatheringRealm id — kept verbatim.
  biomes?: string[],
  includedRealmIds?: string[], // opt-in location availability (Gathering Realm ids); was includedRegionIds
  includedBiomeIds?: string[],
  excludedRealmIds?: string[], // was excludedRegionIds
  excludedBiomeIds?: string[],
  dangerLevel?: string,
  dangerTags?: string[], // legacy compatibility-read fallback for dangerLevel
  risk?: string, // legacy compatibility-read fallback for dangerLevel / player-facing risk evidence
  eventSelectionMode?: "highestRankedDrop" | "allDrops", // legacy compatibility-read only
  eventPolicy?: "successWithEvent" | "failureWithEvent", // legacy compatibility-read only
  enabledTaskIds?: string[],
  disabledTaskIds?: string[],
  enabledEventIds?: string[],
  disabledEventIds?: string[],
  forcedTaskIds?: string[],
  forcedEventIds?: string[],
  taskOrder?: string[],
  eventOrder?: string[],
  taskDropRateAdjustments?: Record<string, Record<string, number>>, // taskId -> dropRowId -> signed percentage-point delta
  taskDropRateAdjustmentsEnabled?: Record<string, boolean>, // taskId -> false disables applying stored drop-row deltas; absent/true means enabled
  eventDropRateAdjustments?: Record<string, number>, // eventId -> signed percentage-point delta
  eventDropRateAdjustmentsEnabled?: Record<string, boolean>, // eventId -> false disables applying stored event delta; absent/true means enabled
  blindSelection?: {
    weights: Record<string, number>, // keyed by task id
  },
}
```

The environment carries no persisted inline `tasks` field: the store normalizer emits none, and a legacy inline `tasks` list on an imported/older record is dropped on the next save without conversion.
Runtime tasks are composed exclusively from the system task library (via `enabledTaskIds` in manual mode, or the automatic-mode biome match plus `forcedTaskIds`).

### Requirements

1. `craftingSystemId` must reference an existing `CraftingSystem`.
2. `selectionMode` must be either `"targeted"` or `"blind"`.
3. A gathering environment may be **saved** without any task source so a GM can persist a partially-authored place and return to it later.
It may only be **enabled** when it has at least one composed task source (in automatic mode, a library task that matches or is listed in `forcedTaskIds`, and is not listed in `disabledTaskIds`; in manual mode, an `enabledTaskIds` entry), in either `targeted` or `blind` selection mode.
A disabled environment with no task source persists fine; enabling it (via the editor toggle or a save with `enabled: true`) is rejected until a task source exists.
This gates enable, not save.
3a. **The enable gate carries no mode-blind guard.**
It asks each mode its own question — manual for a non-empty `enabledTaskIds`, which is exactly what manual composes, and automatic through `environmentComposesRecord`, which is exactly what automatic composes.
A mode-blind gate fails permissively in two ways: it accepts a non-empty `enabledTaskIds` in automatic mode, which ignores that list, and a non-empty `forcedTaskIds` in manual mode, which ignores that list.
The gate refuses an automatic environment whose only matching task is excluded, because it composes nothing.
4. If `selectionMode === "blind"`, the environment composes one or more hidden tasks from the system task library (`enabledTaskIds` in manual mode, or the automatic-mode biome match plus `forcedTaskIds`); there is no inline task definition.
Non-GM listings expose a generic gather action unless a configured reveal state makes one or more tasks visible.
5. `img` is an optional player-facing environment image independent of any linked scene.
When absent, surfaces fall back to the shared default `'icons/environment/wilderness/terrain-forest-gray.webp'`.
6. If `sceneUuid` is present, it references the scene where player self-service gathering is allowed.
7. Scene linkage is optional.
If `sceneUuid` is absent, the environment is not scene-gated by default and may still be player-visible when other guards pass.
8. Disabled environments are never attemptable by non-GM users and surface no task content to them.
Disabled environments are surfaced as **locked identity-only listings to all viewers** in the player listing (players and GMs alike): a **locked identity-only teaser** (`locked: true`, `attemptable: false`, an `ENVIRONMENT_DISABLED` blocked reason, and no `tasks` or composition internals); it must never expose task identity, weights, drop data, or other composition internals.
See *Player Environment Listing*.
9. `dangerLevel` is a single-select tag value; `biomes` is a multi-select tag list.
The legacy single `region` string is **inert**: it is no longer a composition input, is not surfaced in the editor, and is superseded by `includedRealmIds` (multiple `GatheringRealm` ids).
The region-as-composition-axis vocabulary has been removed.
10. `dangerLevel` is the canonical environment danger ceiling used for reusable event matching.
Legacy `dangerTags` and `risk` values remain compatibility-read fallback inputs when `dangerLevel` is absent; canonical writes should use `dangerLevel`.
10a. `risk` may remain as optional player-facing risk evidence for older data, but new matching behavior must not depend on `risk` when `dangerLevel` is present.
11. Weather and time of day are not environment fields.
They are gathering conditions the GM sets globally (see *Global Gathering Conditions* requirement 15); a validated change sets each configured system's own current where that system offers the tag.
They act as **runtime gates** through the crafting system's own current condition (`systems[systemId].conditions[kind].current`, inherited from the global value when the system has no persisted `conditions` block) — a Gathering Task or event whose required `weather` / `timeOfDay` values are not satisfied by that system's current conditions stays in the environment's composition (it still matches by biome/danger) but is **inactive** at runtime: tasks become `visible: true` / `attemptable: false` with a `CONDITIONS_BLOCKED` reason, and events are skipped during d100 event selection.
A start re-reads the conditions and refuses such a task with the `CONDITIONS_BLOCKED` reason before anything is spent, carrying the listing's data for a task that is not blind and no data for a non-GM's blind task, revealed or not; a run that has already started finishes whatever the conditions do later.
Matching itself is decided by biome (and, for events, danger) only — geography (`GatheringRealm`) is not a composition axis.
The public `updateGatheringConditions({ environmentId, conditions })` branch persists an `environment.conditions` value with no vocabulary validation, and composition always overwrites that field with the system current condition, so the write is inert for gating and the listing.
12. `enabledTaskIds`, `disabledTaskIds`, `enabledEventIds`, and `disabledEventIds` store environment-level composition toggles for reusable library records without rewriting the library definitions.
12a. `compositionMode` controls reusable task/event composition, and each of the three id lists belongs to exactly one mode.
In **automatic** mode, the environment composes every library-enabled record matching its biome (and, for events, danger) context, minus the records listed in `disabledTaskIds` / `disabledEventIds`, plus the records listed in `forcedTaskIds` / `forcedEventIds`; stale `enabled*Ids` entries are ignored.
In **manual** mode, the environment composes exactly the library-enabled records listed in `enabled*Ids`, with no match filter at all, so a listed record composes whether or not it still matches; stale `disabled*Ids` and `forced*Ids` entries are ignored.
The library-enabled gate precedes **both** modes: a record with `enabled === false` composes in no environment in either mode, so "exactly `enabled*Ids`, and nothing else" over-claims — it is exactly the library-enabled members of `enabled*Ids`.
`environmentComposesRecord` in `src/systems/gatheringComposition.js` is the one implementation of this rule, and every layer that answers "does this environment compose this record" reads it from there.
12b. `forcedTaskIds` / `forcedEventIds` are GM "force-add" overrides of **automatic** mode's match filter, and are honored in that mode alone: a record listed there is composed into the environment even when it does not match the environment's biome/danger context (composition state `forceIncluded`).
Manual mode has no match filter and therefore nothing for a force-add to override, so it ignores the lists entirely and offers no force-add control.
Force add and exclude are automatic mode's two overrides of its own filter and can name the same record; **exclude wins**, so a record listed in both `forced*Ids` and `disabled*Ids` does not compose.
A force-add cannot revive a library-disabled record either, because the library-enabled gate in §12a precedes both overrides.
A force-added record remains force-included until removed even if later environment edits make it match normally.
Weather and time-of-day remain runtime gates for force-included records, so a force-included record can still be condition-blocked and inactive at runtime.
Removing a forced task or event in automatic mode clears it from `forced*Ids` without adding it to `disabled*Ids`.
The `1.29.0` migration folded every **manual** environment's force lists into its `enabled*Ids` and then cleared `forced*Ids` on **every** environment, manual and automatic alike, so an upgraded world's force lists are empty by construction and a non-empty one is a force add the GM made in automatic mode after the upgrade.
12c. `taskOrder` and `eventOrder` provide deterministic ordering for composed reusable records. `eventOrder` applies to every composed/included event, including automatic mode's `forcedEventIds`.
Records absent from the order list retain library order after ordered records.
12c.1.
GM authoring UI exposes event reorder controls only when the selected system's event selection mode is `highestRankedDrop`.
In that mode, every included event can occupy any rank, including matching, explicitly included, force-included, and currently condition-blocked included events.
Other event selection modes do not expose reorder handles or move actions.
12d.
GM authoring UI for manual task and event composition shows only two record groups: **Included in this environment** and **Available to add**.
Available to add includes matching addable rows first, then enabled non-matching rows, then library-disabled rows; it does not show a separate Excluded or Non-matching section.
Matching and non-matching rows alike present a plain **Add**, because manual mode composes what the GM picks without filtering it, and library-disabled rows present an "enable in library first" note instead of an action.
Removing an included manual record returns it to Available to add with its normal candidate/not-matching/library-disabled state instead of showing it as Excluded.
Automatic composition retains its Excluded and Non-matching sections, and its Non-matching section is the only place a **Force add** is offered.
12e. `taskDropRateAdjustments` and `eventDropRateAdjustments` store environment-local signed percentage-point deltas for reusable library task drop rows and events.
Task adjustments are keyed first by task id and then by drop-row id.
Event adjustments are keyed by event id.
Values must be integers from `-100` to `100`; zero values are omitted.
Adjustments affect only this environment and must not rewrite reusable library records.
12f. `taskDropRateAdjustmentsEnabled` stores task-level apply switches for environment-local task drop-row adjustments.
Missing task ids and `true` values mean enabled; `false` preserves configured per-drop deltas but prevents them from applying to composed runtime drop rates.
12g. `eventDropRateAdjustmentsEnabled` stores event-level apply switches for environment-local event adjustments when the runtime keeps the event adjustment toggle.
Missing event ids and `true` values mean enabled; `false` preserves the configured event delta but prevents it from applying to composed runtime event rates.
13. Environment metadata exposed to non-GM users must not leak hidden task identity, hidden result details, provider diagnostics, or GM-only notes.
14. Legacy environments without rich metadata remain valid and load with neutral defaults.
15. `eventSelectionMode` and `eventPolicy` are legacy compatibility fields.
New Manager authoring and d100 runtime behavior use system Gathering Rules once they are authored.
16. `blindSelection` (optional) stores the per-task `weights` map used when a blind environment resolves its generic gather.
Selection is always a weighted random draw over the gated candidate pool: `weights[taskId]` defaults to `1`, and a non-positive weight excludes the task.
There are no other strategies and no per-environment configuration of the selection algorithm.
GM authoring UI for blind environments shows each included task's calculated selection share as `weight / sum(included task weights) * 100`; the displayed percentage is informational and does not change the persisted weight shape.
17. Reveal behaviour is set at the system level only — the system Gathering Rules `revealPolicy` / `revealScope` apply to every environment.
Environments do not override them.
18. `includedRealmIds`, `includedBiomeIds`, `excludedRealmIds`, and `excludedBiomeIds` are optional, opt-in location availability rules evaluated against the party's resolved current realms (see *Location-Aware Gathering*). `includedRealmIds` is the realm membership (multiple `GatheringRealm` ids) authored from World > Realms & travel > Realms / the environment editor.
They are distinct from the inert legacy `region` string: `region` is a free-text tag string, is NOT a `GatheringRealm` id, no longer participates in composition matching, and is not editor-surfaced.
The legacy `biomes` tag list remains a composition match dimension.
An environment with none of the location fields (or only empty-after-normalization arrays) is not location-gated and preserves existing behavior.
The entire location-availability evaluation is additionally gated by `gatheringRealmSettings.enabled`: when the subsystem is disabled (the default), every environment is treated as ungated regardless of these fields.
`includedRealmIds`/`excludedRealmIds` are validated against the WORLD realm library, and only at save boundaries; load paths never throw on, and never prune, stale ids.
A save boundary is every write that persists the environment list and not only an authoring save: a runtime `nodeRuntime` write from node depletion, restock or respawn and a runtime `conditions` write go through the same store write, and so prune, warn once, and return the record as persisted on exactly the terms that follow.
Every environment write on one client is one turn in the environment store's queue, which reads the list as persisted after every earlier turn, so overlapping writes in one tab all land.
This covers authoring saves, the enable toggle, realm membership, a realm delete's strip, import, condition changes and node state.
Two clients are not ordered by this queue, and the last whole-list write wins.
`update` merges a partial patch onto the stored record.
The enable toggle, the realm membership control and a biome removal send only the fields they change.
An authoring save sends its draft without the node pools, and sends a pool's count only when the GM changed it, so a stale draft cannot undo a depletion.
A save rejects a realm id that names no realm only when that write introduces it.
The baseline a write is measured against is the record as persisted under the same id (for `duplicate`, the persisted source record); `create`, and a list-level save of a record with no persisted counterpart, own every id on the record.
A stale id the baseline already carried — in whichever of the two lists carried it — is PRUNED instead of rejected, even when the write re-sends it; because environments persist as one world list, a successful environment save prunes every persisted environment's stale ids in the same write and logs, once, the environments and ids it dropped.
Pruning is keyed to a resolved realm library: when the library cannot be read, nothing is pruned and nothing is rejected.
So a deleted realm never blocks saving an environment; an environment the prune leaves with no realm ids is simply no longer realm-gated, and the prune never deletes or disables it.
A save RETURNS the record as persisted rather than as submitted, so a caller that re-sends what it was handed cannot re-introduce an id the write pruned.
Environment realm membership is pruned where a party's `currentRealmOverride.realmIds` is kept as stale repair evidence, because the party card exposes a control to clear a stale override and the environment editor cannot show, let alone remove, an id that names no realm.

## Location-Aware Gathering

### Purpose

Make **Gathering Realm** a first-class per-crafting-system geography concept and add Fabricate-managed world-level **Gathering Parties** whose current realm can gate gathering availability.
Realm authoring stays lightweight geography — a Realm owns no tasks, events, or drops — so the same environment can be reused across many named places.
A **Gathering Realm** is the Fabricate geography concept; it is distinct from a Foundry **Scene Region** (`RegionDocument` / Region Behaviour), the canvas object that a realm maps to many-to-one through `sceneMappings[].sceneRegionUuid`.
This distinction is the reason the Fabricate concept was renamed from **Region** to **Realm**.

This section specifies the shipped manual override and live token-derived Scene Region behavior.
Realm modifier application and the full player travel/discovery UI remain later-phase follow-ups; the reserved fields below leave room for them without changing the contract.

The entire realm/travel/availability subsystem is gated by a per-system `gatheringRealmSettings.enabled` toggle that defaults to `false` (see *Gathering Realm Settings*).
When disabled, every runtime gate point — the engine location-block choke point, current-realm resolver, location-aware public API, selected-system Travel navigation, and environment realm selectors — behaves as if no environment is location-gated.
World Party CRUD remains available.
In Manager, parties are always reached through world-level `World > Parties`, and realm/map
authoring through world-level `World > Realms & travel`, which carries the `Realms | Map Region Links`
tab strip.
Both are reachable without a selected crafting system, because neither is a property of one.
Ownership follows the navigation: the party list, the realm library and every Map Region Link are
world-global, and a party has ONE current-realm override rather than one per system.
What remains per crafting system is the participation toggle alone.
Realm is geography only and is NOT a composition axis (composition uses biome + danger); the legacy region vocabulary that previously conflated geography with composition tagging has been removed.

### Gathering Realm

```js
GatheringRealm = {
  id: string,
  name: string,
  description?: string,
  img?: string | null,
  enabled: boolean,   // default true
  secret: boolean,    // default false
  biomes: string[],   // terrain/ecology traits from the system biome vocabulary
  sort?: number,
  sceneMappings?: GatheringRealmSceneMapping[], // bridge to Foundry Scene Regions; member field names NOT renamed; authored via World > Realms & travel > Map Region Links, applied at runtime by live sensing
  modifiers?: GatheringRealmModifier[],         // reserved for Phase 4 realm modifiers
}
```

#### Requirements

1. `id` must be unique within the world's realm library; duplicate realm ids are rejected at save boundaries (and keep the first occurrence on read).
Realm ids are STABLE and must never be re-keyed by a merge or a migration: environments, party overrides and actor discovery flags all reference realms by id, so re-keying one orphans every reference to it.
2. A realm has no owning crafting system. `craftingSystemId` is not emitted on normalization, and a stored or imported realm carrying one has it dropped rather than rewritten.
3. Realms are geography; they must not own environment, task, event, or drop records.
4. `biomes` are terrain/ecology traits resolved through the system's biome vocabulary and normalize to a de-duplicated, lower-cased list.
5. Secret realms may affect runtime availability, but their identity must not be disclosed to a non-GM viewer until the selected actor has discovered the realm or `GatheringRealmSettings.revealMode === "alwaysVisible"`.
6. Disabled realms must not satisfy environment availability for non-GM users, except when a GM manual override explicitly includes a disabled realm for diagnostic/preview purposes.
7. Stale realm ids in environments, party overrides, or discovery flags are ignored at runtime and surfaced to GMs as repair evidence.
8. `sceneMappings` normalize, validate (unique ids, known enums, finite values), and round-trip; they are authored via World > Realms & travel > Map Region Links (single-valued per scene region, `adminStore.setMapRegionLink`) and are **applied at runtime** by shipped live token-derived sensing.
Because one Foundry Scene Region maps to at most one realm, pointing a region at a realm both attaches it there and detaches it from wherever it was, and the store performs that as a SINGLE write: a read-modify-write loop over the realm list would lose every iteration but the last against a setting-backed store.
`modifiers` normalize, validate, and round-trip but are **not yet applied at runtime** — realm modifier application is not shipped.
The `sceneMappings[].sceneRegionUuid`/`sceneUuid` fields name Foundry `RegionDocument` objects and are **not** renamed.

### Travel Configuration

The world's realm library and the behaviour that governs it.

```js
TravelConfig = {                                                // world setting `fabricate.travelConfig`
  revealMode: "manual" | "onPartyTokenEntry" | "alwaysVisible", // default "manual"
  modifierVisibility: "visible" | "gmOnly",                     // default "visible"
  realms: GatheringRealm[],
}
```

#### Requirements

1. The travel configuration is WORLD scope, because realms are geography: the same valley is the
same valley whichever crafting system a character is there to serve.
Every crafting system that participates shares one library, one reveal mode and one modifier visibility.
2. Missing configuration normalizes to `revealMode: "manual"`, `modifierVisibility: "visible"` and an empty `realms` list.
Unknown values are rejected at save/import boundaries and coerced to defaults when read from existing data.
3. The configuration carries no `enabled` flag.
Participation is a crafting system's answer, not the world's, and a reader that takes it from here is reading the wrong object.
4. A missing `revealMode` coerces to `"manual"`, which SILENTLY hides realm names rather than failing.
So a normalizer must not emit the key onto a record that no longer owns it: a stale per-system read must be structurally absent and fail loudly rather than quietly reverting an `alwaysVisible` world.
5. `manual` reveal mode means only GM/API reveal actions add actor discovery for secret realms. `alwaysVisible` discloses realm identities to players (while still allowing discovery history). `onPartyTokenEntry` automatic discovery is not yet active; that follow-up is distinct from the shipped live token-derived realm sensing used for current-realm resolution.

### Gathering Realm Settings

The per-crafting-system participation answer, and nothing else.

```js
GatheringRealmSettings = {
  enabled: boolean,   // default false; whether THIS system participates in travel
}
```

#### Requirements

1. Settings are scoped to one crafting system (`CraftingSystem.gatheringRealmSettings`) and carry the participation flag alone.
The realm library, the reveal mode and the modifier visibility are world scope (see *Travel Configuration*).
2. Missing settings normalize to `enabled: false`.
3. Unknown values are rejected at save/import boundaries and coerced to defaults when read from existing data. `enabled` must be a real boolean when present; only an explicit `true` enables the subsystem, and any non-boolean coerces to `false` on read.
4. `enabled` decides CONSUMPTION, never authoring, and has exactly three jobs: whether the party's current location gates this system's environment access and availability in the engine, what this system's UI shows, and whether this system's environments offer the realm controls.
When `false` (the default, including for all migrated systems), every environment in that system behaves as ungated (no location blocking), the location-aware public API returns null/false for it, and the Manager hides its environment realm selectors.
It does NOT gate authoring: World > Realms & travel and World > Parties stay reachable, current-realm resolution still runs, and Party CRUD remains available.
A shared `isGatheringRealmsEnabled(system)` helper is the single source of truth every gate reads.
5. Because the library is world scope, more than one participating system is no longer ambiguous: there is one honest answer to "which realm is the party in", so the engine reports it rather than giving up.

### Gathering Party

```js
GatheringParty = {
  id: string,
  name: string,
  enabled: boolean,              // default false; a travel actor is NOT required to enable
  memberActorUuids: string[],
  travelActorUuid: string | null,
  currentRealmOverride?: {                                     // was currentRealmOverrides[systemId]
    mode: "none" | "manual",
    realmIds: string[],                                        // was regionIds
    updatedAt: number,
    updatedByUserId: string,
  },
}
```

#### Requirements

1. Parties are world-level Fabricate records (world setting `fabricate.gatheringParties`) because the same party can interact with multiple crafting systems.
A party has at most ONE `currentRealmOverride`: a party is one set of tokens standing in one place, and realms are world geography, so a per-system map would model a party as being in several places at once.
2. Parties are excluded from crafting-system import/export.
Overrides referencing missing systems or realms persist as stale repair evidence.
3. `travelActorUuid` identifies the single Actor that represents the party on a campaign map — the **Travel Actor**.
It is an Actor document UUID, not a placed Token UUID or prototype-token reference; shipped realm presence sensing resolves the travel actor's placed token(s).
4. A party has at most one travel actor, and a newly created party defaults to `enabled: false`.
Enabling does **not** require a travel actor: a party without one senses no scene regions, so Current Realm Resolution req 3 already resolves it to `unresolved` and its members gather exactly as an actor in no party at all does.
That equivalence is to the no-party case and **not** to realms being disabled: with realms enabled an unresolved current realm still blocks an environment that declares included realms or biomes (`NO_CURRENT_REALM`), so enabling such a party leaves its members exactly where they already were rather than making every environment ungated.
A downtime party that never stands on a map is therefore a supported configuration rather than a rejected one, and realm gating is opted into by assigning a travel actor.
5. **Composite uniqueness invariant:** an actor may be associated with at most one *enabled* party in total — as a member, as the travel actor, or both (when both, it must be the same party).
The travel actor may also be a member of its own party.
Membership in disabled parties does not count toward the invariant.
This keeps a selected actor's current-realm resolution unambiguous.
6. A selected actor resolves to the unique enabled party that references the actor's UUID in `memberActorUuids` or as `travelActorUuid`; if the actor is in no enabled party, realm-aware gathering falls back to no current realm.
7. Party membership is actor-based, not user-based, and must not depend on a game-system-supplied party/group actor type.
8. Existing blind-task `revealScope: "party"` is not redefined by this change.
9. Party create, select, rename, enable/disable, delete, membership, and travel-actor operations are available without a selected crafting system.
Reading or writing `currentRealmOverride` through Manager requires a selected system that is Gathering-enabled and opted into Travel & Realms; otherwise Manager explains the prerequisite and the store performs no override write.
That remains an AUTHORING gate on the Manager surface rather than a statement about the data: the override itself is world scope, and a system opting out does not clear or hide where the party is.

### Current Realm Resolution

Current realms are resolved per `partyId` alone.
A party is somewhere, and that is not a property of a crafting system: resolution runs regardless of which systems participate, and the per-system toggle applies only on the CONSUMPTION side, deciding whether that system's environments are gated by the resolved location.
The party read of requirement 7 is the one exception: it resolves only while any crafting system has realms on, and it is never gated on a single system.
Canonical source tokens: `manualOverride`, `travelActor`, `unresolved` (player-facing labels `GM override`, `Travel actor`, `No current realm`).

#### Requirements

1. A GM manual override (`currentRealmOverride.mode === "manual"`) is authoritative and resolves to `manualOverride`.
A manual override that explicitly includes a *disabled* realm id still resolves that realm (GM diagnostic/preview inclusion).
Realm ids referencing *missing* realms become `staleRealmIds` and do not resolve.
2. When no manual override resolves, resolution falls through to **live token-derived sensing**: `senseSceneRegions` is called over the party's travel-actor tokens and matched against each realm's `sceneMappings[].sceneRegionUuid`, resolving to `source: 'travelActor'` with no stored state (`GatheringLocationService.resolveCurrentRealms`).
3. `mode: "none"`, an absent override, or a disabled / travel-actor-less party where sensing yields no match resolves to `unresolved` (no current realm).
The `travelActor` source token slots between the override and unresolved branches without changing the resolver contract.
4. Clearing an override is a stamped mutation: it sets `mode: "none"`, empties `realmIds`, and updates `updatedAt`/`updatedByUserId`.
5. Changing current realm refreshes gathering listings but must not retroactively rewrite completed gathering history.
6. The live `senseSceneRegions` collaborator is injected into `GatheringLocationService` in `src/bootstrap/composeServices.js`; the runtime implementation (`senseTravelMarkerRegions` in `src/gatheringBootstrapAdapters.js`) prefers V13 `TokenDocument#regions` membership with a position hit-test fallback.
Sensing walks the travel actor's concrete tokens on **every** scene (`Actor#getDependentTokens`), never only the evaluating client's viewed canvas: a player's attempt is evaluated on the active GM's client, so the answer must not depend on which scene that GM happens to be viewing.
The service itself stays Foundry-free, defaulting the collaborator to `() => []`.
7. `game.fabricate.gathering.getPartyCurrentRealms({ partyId })` (facade member `getGatheringPartyCurrentRealms`) is the party read any caller may make.
It takes no `systemId`, runs no per-system gate and writes nothing.
It runs `resolveCurrentRealms` and answers `buildLocationSummaryForViewer`'s summary (`resolved`, `source`, `realms`, `realmIds`, `staleRealmIds`).
A GM caller receives the summary unredacted.
For a non-GM caller, the discovered realms are the union of `getDiscoveredRealmIds` over only the party's member actors that caller owns (`memberActorUuids` only; the Travel Actor's discoveries are not read, although requirement 6's actor path finds a party through its members or its travel actor); each member UUID resolves inside a `try`/`catch`, and a member that fails to resolve is skipped.
That answer carries each disclosed realm's `realms[].id`, and its `realmIds` and `staleRealmIds` are empty.
8. An unknown party answers `{ outcome: 'partyNotFound' }`, and so does a party whose `memberActorUuids` include none of the actors a non-GM caller owns (the Travel Actor is not a member and does not count); this member's answer does not tell the two apart.
A disabled party, or a world where no crafting system has `gatheringRealmSettings.enabled`, answers `source: 'unresolved'`.
These requirements describe this member's answer only: party and realm records are world settings that every client receives, so the member makes no secrecy claim about them.

### Environment Location Availability

```js
GatheringEnvironmentAvailability = {
  includedRealmIds?: string[],   // was includedRegionIds
  includedBiomeIds?: string[],
  excludedRealmIds?: string[],   // was excludedRegionIds
  excludedBiomeIds?: string[],
}
```

#### Requirements

1. Explicit realm exclusions win: any current realm in `excludedRealmIds` blocks the environment.
2. Biome exclusions win when any current realm carries a biome in `excludedBiomeIds`.
3. Explicit realm inclusions match when at least one current realm id appears in `includedRealmIds`.
4. Biome inclusions match when at least one current realm carries a biome in `includedBiomeIds`.
5. An environment with exclusions but no inclusions is globally available except in matching excluded current realms/biomes.
6. An environment with no inclusion or exclusion fields (or only empty-after-normalization arrays) is not location-gated and is never location-blocked, preserving existing worlds.
7. When inclusion-gated and no current realm resolves, the environment is blocked with `NO_CURRENT_REALM`; an inclusion-gated environment whose current realms resolve but do not match, or any environment matched by an exclusion, is blocked with `LOCATION_BLOCKED`.
Exclusion-only and ungated environments are not blocked by missing current-realm context.
8. Location availability is re-evaluated freshly in the **start-attempt guard** (not only in listing), so a stale listing — e.g. an override cleared between list and start — cannot start a location-gated attempt.
9. Availability evaluation must not leak hidden blind task identity, hidden results, hidden events (those that have not fired, as a fired event is an outcome of the attempt and stays named), GM-only notes, or secret undiscovered realm names.
10. All of the above is short-circuited when `gatheringRealmSettings.enabled` is `false` (the default): the engine location choke point (`_locationBlockedReasons`) early-returns the ungated shape before any location-rule check, so every environment is available and the listing `location` field reports `{ gated: false, available: true, source: "unresolved", currentRealms: [], guidance: null }`.
The same gate disables the start-attempt location guard.

### Realm Disclosure and Travel Guidance

#### Requirements

1. Player-facing realm labels are produced through a disclosure-safe model `{ id, label | labelKey, discovered, secret, placeholder }`.
For a non-GM viewer, a secret undiscovered realm resolves to `{ id: null, labelKey: <undiscovered placeholder>, placeholder: true }` and must not expose its id or name in visible text, `title`, `aria-label`, filter options, or DOM `data-*` attributes.
2. Travel guidance for a blocked environment resolves to one of: `noCurrentRealm` (no current realm resolved — ask the GM to set the party's current realm), `excluded` (an explicit exclusion applies), or `travel` (inclusion-gated, not matched).
Known destinations are disclosed safely; secret/undiscovered destinations are summarized as a count, never named.
3. The viewer-facing current-realm summary returns raw `realmIds`/`staleRealmIds` only to GM viewers.

### Actor Realm Discovery

Realm discovery is tracked on actor flags under the module flag namespace via the bare key `discoveredGatheringRealms`, with logical shape `{ [realmId]: { discoveredAt, source, partyId?, sceneUuid?, sceneRegionUuid? } }` (world-wide) where `source` is one of `manual` | `partyToken` | `import` | `api`.
The `sceneUuid`/`sceneRegionUuid` entry members are Foundry-bridge fields and are not renamed.

#### Requirements

1. Discovery is actor-scoped so realm knowledge follows the character across party changes.
2. Discovery writes must validate that the realm exists in the world realm library; reads never throw on stale `partyId` references.
3. GM reveal/hide mutators add or remove discovery entries. `partyToken` auto-discovery and player-facing discovery controls are later-phase follow-ups.
4. Because this is an actor flag (not a world setting), it is not rewritten by the `1.1.0` migration runner: reads accept the legacy `discoveredGatheringRegions` flag as a fallback, and writes persist only the new `discoveredGatheringRealms` key by forced replacement of the whole flat map, force-deleting a present legacy key in the same update, upgrading each actor lazily (see `data-models`).

### Reserved Records (Not Yet Applied)

```js
GatheringRealmSceneMapping = { id: string, sceneUuid: string, sceneRegionUuid: string } // shipped live-sensing Foundry bridge — member field names NOT renamed
GatheringRealmModifier = {
  id: string, enabled: boolean,
  kind: "eventChance" | "dropRate" | "yield" | "difficulty" | "staminaCost" | "attemptLimit" | "custom",
  operation: "add" | "multiply" | "set" | "min" | "max",
  value: number, visibility: "visible" | "gmOnly", note?: string,
} // Phase 4
```

These records normalize, validate (unique ids, known enums, finite values, stale uuids stay readable for repair), and round-trip through realm persistence and import/export.
Fabricate resolves Scene Region mappings through shipped live token sensing, but does not yet apply realm modifiers to listing/attempt calculations.
When implemented, modifiers must adjust gathering behavior only and must not rewrite source environment, task, event, drop, or component records.

## System Gathering Rules

### Purpose

Represent the selected crafting system's gathering rules for reward and event selection, event outcome and visibility, biome modifiers, blind reveal, and progressive component complications.
These rules apply to every gathering environment in that crafting system.

### Properties

```js
GatheringRules = {
  rewardSelectionMode: "highestRankedDrop" | "allDrops" | "limitedDrops" | "rarestDrop" | "limitedRarestDrops",
  rewardLimit: number,
  eventSelectionMode: "highestRankedDrop" | "allDrops" | "limitedDrops" | "rarestDrop" | "limitedRarestDrops",
  eventLimit: number,
  eventPolicy: "successWithEvent" | "failureWithEvent",
  toolBreakagePolicy: "failureOnBreak" | "successDespiteBreak",
  biomeModifierAggregation: "strongestOfEach" | "cumulative" | "dominant",
  blindCandidateGate: "attemptableOnly" | "allMatching",
  revealPolicy: "never" | "onSuccess" | "onAttempt",
  revealScope: "actor" | "user" | "party" | "global",
  dropModifierMode: "additive" | "multiplicative",
  eventVisibility: "dangerLevelOnly" | "encounterChance" | "full",
  progressiveComplications?: boolean,
  progressiveEvents?: boolean,
}
```

### Requirements

1. Rules are stored under `gatheringConfig.systems[systemId].rules`.
2. Missing rules normalize to reward mode `highestRankedDrop`, reward limit `1`, event mode `allDrops`, event limit `1`, event policy `successWithEvent`, tool breakage policy `failureOnBreak`, biome aggregation `strongestOfEach`, blind candidate gate `attemptableOnly`, reveal policy `never`, reveal scope `actor`, drop modifier mode `additive`, and event visibility `encounterChance`.
Missing `progressiveComplications` reads as `true`, which is the behaviour before the switch existed, and normalization stores the key only when it is `false`.
Only a literal `false` switches complications off.
Missing `progressiveEvents` reads as `true`, and normalization stores the key only when it is `false`.
A run's start snapshot records `progressiveEvents: true` only for a Progressive run with events on and no key otherwise, and a snapshot without `true` reads as `false`, so a run started before `1.40.0` rolls no ordinary event.
A run whose snapshot holds no task resolves against its live place, so it reads the live switch.
An export stamps the resolved value for a system whose mode is Progressive or that holds a switched-off Progressive task.
A system with no authored rules keeps complications on.
An older Fabricate ignores `progressiveComplications` and reads `rarestDrop` and `limitedRarestDrops` as its default mode; its next save of gathering settings writes those defaults and drops the switch.
It also ignores `progressiveEvents` and drops it on that save, so upgrading again rolls Progressive events in that system (`destructive-changes-and-migrations/spec.md` § Gathering Progressive Events).
A `rules` object holding `progressiveEvents` alone authors no rules: each place keeps its own legacy selection mode, limit and event policy, as with no `rules` object, and the switch still applies.
The manager and the runtime read rules through one normalizer, which reads the legacy `hazardSelectionMode`, `hazardLimit`, `hazardPolicy` and `hazardVisibility` keys where their `event*` key is absent, and maps the legacy `successWithHazard` and `failureWithHazard` policies onto their event names.
2a. `dropModifierMode` is the single global application mode for ALL drop-chance modifiers — character modifiers AND condition modifiers (weather, time of day, biome).
It governs drop chances only: a biome check term (§Biome Check Terms) ignores it.
It is applied uniformly and cannot be overridden per modifier.
It is one of `additive` or `multiplicative` and an unknown value normalizes to `additive`.
On read, the new `dropModifierMode` key is honored first, then the legacy `characterModifierMode` key (read-time backwards compatibility), then the default; normalization emits only `dropModifierMode` and never re-emits the legacy key.
See the d100 Resolution and Per-System Character Modifier Library sections for how additive and multiplicative contributions are resolved and aggregated.
2b. `eventVisibility` is a three-tier player-facing redaction rule (`dangerLevelOnly` | `encounterChance` | `full`) whose stored default is `encounterChance`.
Its effective value is resolved per viewer: a GM viewer always sees the effective tier `full`; a non-GM viewer sees the stored tier, defaulting to `encounterChance` when unset or unknown (`resolveEventVisibility` in `src/systems/gatheringEventVisibility.js`).
Except for events that fired, the tier governs every payload that names an event to a player: the environment listing, each task's metadata, and the evidence of listed runs, including runs recorded before the tier applied to them.
Task metadata and run evidence name a targeted environment's events only at the effective tier `full` and otherwise carry an empty list.
What a non-GM receives of a blind environment carries an empty list at every tier, for a discovered task too; only a blind run's stored record keeps one `matched` placeholder per event, and no player exit sends it.
Below `full`, a listed run also omits its per-event modifier contributions, which identify events that did not fire.
A run's evidence is recorded at the tier of the viewer who started it, as a blind run's is, so it lists no candidate events to a GM when a player started it below `full`; this is the one exception to a GM always reading `full`.
An event that fired is an outcome of the attempt, so the check result and the gathering chat card name it at every tier.
The legacy `hazardVisibility` key is read as a fallback for `eventVisibility` (a rename migration converted authored data); normalization emits only `eventVisibility`.
2c. `rarestDrop` and `limitedRarestDrops` select among the rows or events that dropped in this attempt by effective chance, the lowest first.
Effective chance is the real chance this attempt: `finalDropRate` or `finalEventRate`, after condition, character and environment modifiers, plus the whole part (the floor) of the roll modifier recorded on the hit, clamped to `0..100`.
The d100 face is a whole number, so a fractional modifier moves the real chance only by its floor.
A row's roll modifier is the task's gathering modifier and the shared roll bonus, and an event's is its own event modifier and the shared roll bonus.
A non-finite rate counts as the commonest.
Ties go to the lower authored rank.
`rarestDrop` keeps one hit, and `limitedRarestDrops` keeps the `rewardLimit` or `eventLimit` rarest hits, returned in authored rank order.
`limitedDrops` and `limitedRarestDrops` share the one stored limit, and a limit at or above the number of hits keeps them all.
The legacy `task.itemSelectionMode` and `environment.eventSelectionMode` never take a rarest value.
3. Unknown selection modes normalize to their defaults.
4. Unknown event policies normalize to `successWithEvent`.
5. Unknown tool breakage policies normalize to `failureOnBreak`.
6. Limits normalize to positive integers.
7. These rules are authoritative for d100 reward selection, event selection, event outcome, and tool breakage outcome once authored.
8. Existing worlds without a system `rules` object may read legacy task/environment selection fields for backwards-compatible d100 behavior.
9. `blindCandidateGate` controls the blind candidate pool: `attemptableOnly` (default) excludes tasks the character cannot currently attempt (unmet tool, consumed item, resource, visibility, weather or time-of-day gates) so the generic gather never resolves to a doomed task; `allMatching` keeps every matching task in the pool.
Unknown values normalize to `attemptableOnly`.
10. `revealPolicy`/`revealScope` control revealing a blind task after an attempt terminates for every environment in the system.
Environments do not override them.
Unknown values normalize to `never`/`actor`.

## Global Gathering Conditions

### Purpose

Represent the current weather/time-of-day state used by gathering listing context and runtime attempt gates.

### Properties

```js
GatheringConditionConfig = {
  conditions: {
    weather: string,
    timeOfDay: string,
  },
  vocabularies: {
    // NOTE: the legacy `regions` vocabulary dimension was removed — it is no
    // longer a composition axis. Geography is the first-class `GatheringRealm`.
    biomes: string[],
    danger: string[],
    weather: string[],
    timeOfDay: string[],
  },
  systems: {
    [systemId: string]: {
      conditions: {
        weather: { enabled: boolean, current: string, values: ConditionOption[] },
        timeOfDay: { enabled: boolean, current: string, values: ConditionOption[] },
      },
    },
  },
}

ConditionOption = {
  id: string,
  label: string,
  icon: string,
  startHour?: number, // time-of-day options only (requirement 25)
}
```

### Requirements

1. Default weather is `"clear"` and default time of day is `"day"`.
2. There is no region vocabulary (removed: geography is not a composition axis — it is the first-class `GatheringRealm`).
Default biomes are `forest`, `grassland`, `mountain`, `cave`, `coastal`, `swamp`, `desert`, `urban`, `ruins`, and `wasteland`.
3. Default danger levels are `safe`, `unsafe`, `hazardous`, `dangerous`, `deadly`, and `extreme`.
4. Default weather tags are `clear`, `cloudy`, `rain`, `storm`, `snow`, `fog`, and `wind`.
5. Default time-of-day tags are `dawn`, `day`, `dusk`, and `night`.
6. GM-customized vocabularies are preserved.
Defaults are seeded only when a custom list is absent or empty.
6a. `vocabularies.{biomes,danger,weather,timeOfDay}` normalize to a de-duplicated list of ids.
Entries persisted as condition-option or biome-option records are accepted and normalized to their id; a biome-option record in `vocabularies.biomes.values` keeps its authored label, icon, colour token and custom hex, and one that omits its label, icon or colour token takes the id's default on read; a colour token outside the ten offered tints (`sage`, `mist`, `lavender`, `rose`, `peach`, `butter`, `aqua`, `mauve`, `verdant`, `azure`; see `design-system`, the entity-tint offering rule) folds to `sage`, the withheld `ember`, `bone` and `slate` included, and a custom hex that is not six-digit `#RRGGBB` is dropped.
GM-authored option metadata lives in the per-system `conditions[kind].values` and `vocabularies.biomes.values` records.
An entry whose normalized id is the lower-cased stringification of a plain object — `[object object]`, or `object-object` once condition-id normalization has stripped the brackets — is not a tag and is discarded.
`weather` and `timeOfDay` ids are condition-option ids and are kebab-cased; `biomes` and `danger` ids are tags and are lower-cased only.
7. Each `gatheringConfig.systems[systemId].conditions` entry owns selected-system weather and time-of-day condition settings with `enabled`, `current`, and `values` fields. `current` stores a condition option id.
8. Condition option values store stable normalized ids, GM-facing labels, and Font Awesome icon classes, and a time-of-day option may also store a start hour (requirement 25).
9. Missing per-system weather settings default to enabled, current `clear`, and values `clear`, `cloudy`, `rain`, `storm`, `snow`, `fog`, and `wind` as option records.
10. Missing per-system time-of-day settings default to enabled, current `day`, and values `dawn`, `day`, `dusk`, and `night` as option records.
11. Per-system string condition values and `vocabularies.weather` / `vocabularies.timeOfDay` remain backward-compatible inputs for normalizing missing per-system settings.
Top-level `conditions` is not legacy: it is the **global current condition** the GM sets (requirement 15), and it supplies the current of any system with no persisted `conditions` block.
12. Deleting a per-system condition value removes it from Gathering Tasks and events in that system only.
13. Deleting the last value of an enabled per-system condition dimension must be rejected; GMs may disable that dimension instead.
14. `game.fabricate.gathering.getConditions()` returns the **global** current conditions and available tag vocabularies for GM and player-facing callers.
15. `game.fabricate.gathering.setWeather(weatherTag)`, `setTimeOfDay(timeOfDayTag)`, and `setConditions({ weather, timeOfDay })` require a GM user, validate tags against the configured vocabularies, persist the setting, dispatch `fabricate.gathering.conditionsUpdated`, and refresh gathering listings.
A validated change also sets `systems[systemId].conditions[kind].current` for every configured system whose own `values` contain that id, so the global setter, and the manager's current-condition controls, which apply the same rule, drive the per-system current condition the runtime gates on.
A system whose values do not contain the id keeps its current unchanged; per-system `values` are never modified; `enabled: false` does not exempt a dimension: it is updated on the same values-membership condition, because `enabled` governs runtime gating (requirement 19), not storage.
A crafting system with no persisted `conditions` block continues to inherit the global current directly, so propagation is what keeps systems that do carry a block in step with it.
16. Player-facing callers may read conditions but may not mutate them.
The player app's header names the selected environment's own current weather and time of day by that system's labels, and the global current conditions while no environment is selected.
17. Condition values are authored or selected by the GM unless an approved integration provider supplies them.
18. Weather and time-of-day are runtime gates only; they never affect whether a Gathering Task or event matches an environment, and player environment browse filters must not expose weather/time as environment filters.
19. Disabled per-system weather or time-of-day dimensions are ignored at runtime (records with constraints on a disabled dimension are not condition-blocked by it).
20. Condition state may modify task availability, result yield, check difficulty, stamina cost, risk, or encounter chance through declarative or provider-driven configuration.
21. Fabricate core must not hardcode game-system-specific weather, time, skill, or stamina formulas.
22. A gathering attempt should snapshot relevant condition state when the attempt starts so active runs and history can explain what conditions affected the attempt.
23. Player-facing UI may show beneficial or harmful condition notes only when those notes are not hidden by blind task or visibility rules.
24. Changing current global conditions must not retroactively rewrite completed gathering history.
25. Each time-of-day option names a period of the day and may carry a `startHour`, the whole hour of the world calendar's day at which that period begins.
The normalizers keep a `startHour` only when it is a whole number at or above zero, given as a number or a digit-only string; `0` is midnight and is kept.
They treat an absent, `null`, empty-string, boolean or any other value as not set, never as `0`.
Weather options never carry one.
An option with no start hour of its own stores none.
Wherever a start hour is read, an option whose id is a default id takes that id's default (`dawn` 4, `day` 8, `dusk` 17, `night` 21), and any other option has none.
Normalization never writes a default back.
26. Start hours are descriptive: they place each period on the day and never gate, match or change the current time of day, which stays GM-selected (requirement 17).
Day order is ascending start hour.
Each period runs from its start hour to the next period's in day order, and the latest wraps past the day's end to the earliest.
The periods tile the day when every period has a start hour and the start hours are distinct and below the calendar's hours per day, which is 24 when the world calendar defines none.
Otherwise they do not tile, and no surface infers the missing hours.
27. Adding, deleting or relabelling a time-of-day value leaves every other value's start hour unchanged, so a deleted period's hours pass to the period before it in day order, wrapping.

## Gathering Task Library

### Purpose

Represent GM-authored Gathering Tasks that can be composed into multiple environments for a crafting system.
The persisted schema currently uses `GatheringTaskDefinition`.

### Properties

```js
GatheringTaskDefinition = {
  id: string,
  name: string,
  description?: string,
  img?: string,
  enabled: boolean,
  biomes?: string[],
  weather?: string[],
  timeOfDay?: string[],
  dropRows: Array<{
    id: string,
    componentId?: string,
    itemUuid?: string,
    quantity: number,
    quantityFormula?: string, // trimmed, attached only when non-empty; its presence makes the amount rolled
    dropRate: number,
    conditionModifiers?: {
      timeOfDay?: Array<{ id: string, conditionId: string, value: number }>,
      weather?: Array<{ id: string, conditionId: string, value: number }>,
      biome?: Array<{ id: string, conditionId: string, value: number }>,
    },
    characterModifiers?: Array<{
      id: string,
      modifierId: string,
      operator: "+" | "-",
      min?: number,
      max?: number,
      expressionOverride?: string,
    }>,
    enabled: boolean,
  }>,
  itemSelectionMode: "highestRankedDrop" | "allDrops", // legacy compatibility-read only
  staminaCost?: number,
  gatheringModifier?: ModifierProvider,
  dcOverride: number | null,        // default null; per-task override of the system-level gatheringCraftingCheck default DC at gather time; kept but unread under dcScope "system"
  biomeCheckTerms?: Array<{ biomeId: string, formula: string | null, dcShift: number | null }>, // §Biome Check Terms; a DC shift is kept but unread under dcScope "system"
  adjustmentOverride: number | null, // default null; per-task adjustment for an attribute target, else the evaluation's baseAdjustment
  successesOverride: number | null,  // default null; retained per-task required count, clamped 0–20
  checkTierId: string | null, // default null; names one of the gathering check's tiers, read after the task's own override; kept but unread under dcScope "system"; a deleted id reads as the check's own number
}
```

### Requirements

1. Gathering Tasks are scoped to one crafting system.
2. Disabled Gathering Tasks never match for player gathering.
3. Empty match tags mean "matches any" for that dimension.
Geography is NOT a match dimension — geography (`GatheringRealm`) is not a composition axis.
A task no longer carries a `region`/`regions` match tag (the inert legacy tag name is kept verbatim); any legacy value is stripped by migration and ignored on read.
4. Biomes match when omitted or at least one task biome is present on the environment.
5. Weather and time of day are runtime availability gates, not environment composition match criteria.
A task whose required `weather` or `timeOfDay` values are not satisfied by the current enabled condition dimensions remains composed by biome, but is not attemptable until the condition gate passes.
6. Persisted, imported, or seeded drop rows require a `dropRate` integer from 0 to 100, a positive quantity, and a reward target that resolves at the data boundary. `componentId` targets must match a component in the owning crafting system. `itemUuid` targets must resolve through Foundry UUID lookup to an Item document.
Unresolved editor rows may omit component references while a GM is still authoring the row, but they must not be saved or imported until assigned a valid component or item reference.
A drop row's amount follows the Rolled Amount model of a result: `quantity` is always stored and is the fixed amount, and a `quantityFormula` beside it makes the amount rolled.
The formula must clear the same rollability floor a result's amount clears, at save, import, seeding and the start gate, and the row's `quantity` keeps its own positive check.
A row without the key is fixed, so an older row is unchanged and needs no migration; an older build drops the key on save and awards the fixed `quantity`.
A selected dice row is rolled once against the gathering character when the award is planned, the plan and the award reading that one roll; a total of zero creates no item, and the run records the roll.
A start is refused before anything is spent when a dice amount the task can award, its enabled drop rows, whatever their drop chance, and its Failure set under d100 and its result sets under every other mode but Progressive, cannot total finitely against the character's roll data.
7. Drop row condition modifier values are signed integer percentage-point adjustments.
Every drop-row condition modifier (time-of-day, weather, biome) applies under the single global `rules.dropModifierMode`; the mode is NOT selectable per entry.
In additive mode matching modifiers are summed into the final drop chance; in multiplicative mode matching modifiers scale it.
Biome modifiers are aggregated by the system biome aggregation (`strongestOfEach`/`cumulative`/`dominant`): in additive mode their signed values aggregate into one additive delta (preserving prior additive-only behavior for every aggregation); in multiplicative mode their signed percents aggregate over the SAME aggregation into one combined signed percent that becomes a single biome factor (`1 ± percent/100`, floored at 0).
The same aggregation combines a task's biome check terms, the rolled totals into one check benefit and the DC shifts into one shift (§Biome Check Terms).
Gathering modifiers affect the d100 roll instead.
8. `itemSelectionMode` is a legacy compatibility field.
New Manager authoring and d100 runtime behavior use system Gathering Rules once they are authored.
9. Row order decides which rows `highestRankedDrop` and `limitedDrops` keep.
In `rarestDrop` and `limitedRarestDrops` it only breaks ties between equal effective chances.
10. Drop rows may reference per-system character modifiers.
Character modifiers adjust the threshold side of d100 resolution and do not replace task visibility, pass/fail gates, stamina gates, node gates, or tool gates.
11. A Gathering Task may declare stamina cost, node availability, risk overrides, encounter hooks, and condition or roll modifier providers where the selected gathering economy uses them.
12. Per-environment overrides remain associated with the environment and must not rewrite the Gathering Task.
13. A result-group result's rolled amount resolves through the shared result-amount resolver ONCE per attempt, in `plan()`, against the gathering character.
`create()` awards the planned integer and never resolves again, so the journalled plan and the awarded stack are one roll rather than two.
An award that reaches `create()` with no parked plan to read resolves there instead, still once.
A planned amount of zero awards nothing, and the plan still records the roll that produced it.

## Gathering Tools Library

### Purpose

Represent reusable Tools authored once per crafting system and referenced by gathering tasks through `toolIds` and `toolAlternatives[].toolIds`.
Tools are **system-owned** (`system.tools`): this is the single canonical Tool library shared with crafting (recipe/step/ingredient-set/salvage `toolIds`), not a gathering-scoped store.
It uses the unified `Tool` data model defined in `openspec/specs/data-models/spec.md`.

### Properties

```js
GatheringToolLibraryEntry = Tool
```

The persisted shape is the canonical `data-models` Tool, including source identity and description snapshots, `prerequisites`, `bonus`, the three retained tool-specific breakage modes, separate `checkBreakable`, repair `IngredientGroup`s, and the discriminated Component/direct-Item replacement target.

### Requirements

1. Tools are **SYSTEM-OWNED**: the single canonical library is `system.tools` (the `craftingSystems` setting, normalized by `CraftingSystemManager._normalizeSystem`).
There is **no** gathering-scoped tools store; the 0.7.0 migration (`migrateToolsToSystem.js`) reconciled any legacy UI-authored `gatheringConfig.systems[id].tools` onto the matching `system.tools` (dedupe by id, the system tool wins) and cleared the gathering-config copy.
2. Library tools follow the existing `Tool` validation contract (`src/models/Tool.js`); persistence layer normalisation never rejects, but Save in the editor blocks until every tool passes `Tool.validate()`.
3. Crafting systems without a `tools` array normalize to `tools: []` on load.
4. The Manager authors tools into the system-owned library; the same library backs the recipe/step/ingredient-set/salvage tool gate, the canvas interactable browser, and gathering.
5. The runtime `composeEnvironment` (`GatheringRichStateService`) sources the library from `system.tools` and exposes it as a non-enumerable `__libraryTools` Map keyed by tool id on the composed environment, alongside `__libraryCharacterModifiers` — which is sourced from the WORLD modifier library through `resolveModifierLibrary`, unioned with any surviving legacy in-system copy.
The live registry lookup by crafting-system id that used to serve a caller holding no system is RETIRED: it existed only because the library was per system, and there is nothing system-specific left to look up.
Gathering runtime consumers resolve task `toolIds` and `toolAlternatives` through this map before actor inventory checks, terminal breakage planning, terminal breakage application, and `usedTools` evidence.
6. The library is per crafting system.
Tools are not shared across crafting systems.

## One Library, Two Arithmetics

A WORLD authors modifiers in exactly ONE place: the `characterLibraries` world setting's `modifiers[]`, edited in System settings › Modifiers and relocating to a World route in the follow-up change.
A gathering system has ONE named-modifier library shape, because "a named actor-driven expression" is one concept and authoring it twice let a GM define Medicine as two unrelated records.
The LIBRARY is one per world rather than one per crafting system, for the same reason at the next scope up: an expression evaluated against the acting character is not a fact about a crafting system, so three systems would mean three copies of Medicine that could drift apart.

**What remains distinct is how each CONSUMER reads an entry, and that distinction is real.**
A **gathering drop-row or event reference** (§Gathering Character Modifiers below) applies to the **d100** path only, is authored per drop row and per event, and contributes a percentage-point delta or a multiplicative factor of the drop chance.
A **check-modifier selection**, made by `gatheringCraftingCheck`'s own `{defaultModifierPolicy, defaultModifierIds, maxModifierPicks?}` triple over the same library, applies to the **formula-rolled** modes and contributes additive `[Modifiers]` terms on the roll — one flat `+ N` term and one `+ (…)` term per rolling entry; it does not apply in `d100`, whose check IS the d100 rolled against each drop's chance and has no formula; a selection kept there is harmless, raises no issue, and applies again in a formula-rolled mode.
The two arithmetics stay incompatible — unifying the LIBRARY does not unify them — so an entry is a shared definition, never a shared application.

**A ROLL-SHAPED expression is legal for BOTH consumers**.
A drop row evaluates the expression and applies the result; a check appends the DICE of a selected library entry to its roll formula, so the authored variance survives to the roll.
A biome check term is not a library entry: its expression is rolled before the check and only the combined total joins the roll (§Biome Check Terms).
The two consumers still read an entry differently — a delta on a chance, against a term in a formula — but neither refuses a roll.
The blocking `modifierRollExpression` readiness issue is retired; the two BOUNDS faults are unaffected, and for a rolling entry they clamp the rolled result rather than a resolved number.

**The disambiguation is now a naming requirement about SECTIONS, not libraries.**
The GM-facing section label on a Checks route is **"Check modifiers"** because what that route authors is a selection; the drop-row and event sections keep **"Character modifiers"** because what they author is a reference with its own arithmetic; and the one authoring surface is labelled simply **"Modifiers"**, because it is neither — it is the library both read.

The check-modifier seam applies to the formula modes, `routed` and `progressive`, when a task resolves in one as its system's Gathering Resolution Mode.
These formula checks use the shared modifier placement plan, placed by the check's own evaluation: sum/over still appends the selected library terms to the check roll, and sum/under moves the target instead.
The separate drop-row and event chance references, the `d100` situational-bonus path, and gathering's absence of numeric Tool bonuses retain their own behavior.
Both library normalizers preserve `GatheringTask.checkModifierIds` and `resultGroups`, and a task's own `resolutionMode` only on a slice that stores no system mode, as the election's input; `_libraryTaskToRuntimeTask` forwards them to the engine.
A task resolves in its system's Gathering Resolution Mode, and nothing but the election reads a task's own.

## Biome Check Terms

A gathering task may store `biomeCheckTerms`, one row per biome it lists: a roll expression, a whole DC shift from -30 to 30, or both.
The store keeps the first row for each listed biome, trims the expression, truncates and clamps the shift, and drops a row that names an unlisted biome or holds neither value.
A task without the field behaves, records and is drawn exactly as before it existed.
An older build drops the field on its next save (`destructive-changes-and-migrations/spec.md`).

The runtime task for one place carries only the rows of the biomes that place has, with its system's Biome modifiers rule (`biomeModifierAggregation`).
The filter runs when the task is projected, so a stored run reads the rows its start snapshot holds, and a snapshot taken before the field existed holds none.
A run with no start snapshot reads the live projected task, except one whose task resolves switched off or awaiting the upgrade, which places none.
A blind place's runtime task marks its rows blind, so a roll there names no biome.

A biome check term applies to the formula-rolled checks, Simple, Routed and Progressive, whatever the check's modifier selection allows.
It is not a library Check Modifier: it is never offered as a pick and Player picks cannot remove it.
`d100` never reads it.
Each placed expression is rolled once, after the check's decision and before its own roll, and the totals combine under the system's Biome modifiers rule into one mandatory `biome` benefit.
A prompted roll asks with the formula as authored, so the prompt never shows the term, and a cancelled prompt rolls nothing.
A prepared check rolls it at the authority, after the player's decision.
The check's own router places that benefit as it places a Tool bonus: sum/over appends the signed total to the formula, sum/under moves the target, and a count check reads it on its pool or threshold.
A total the dice grammar cannot write as a constant, such as 0.5 or 1e-7, is skipped as a Check Modifier's is.
No message is posted for the term.
After a public roll its formula carries the total as `+ N[Biome]`, which is the roll's result.
A secret check's roll posts GM-private, so a player reads neither its total nor a biome, and its formula carries the total with no label.
A placed expression that reads a value the acting character lacks refuses the start with `CHECK_UNAVAILABLE` before anything is spent, on immediate and timed starts alike, as an unreadable check formula does, and the listing blocks the row for the same reason.
An expression that still rolls no finite total refuses the check before it rolls, and the refusal names no biome.

The placed DC shifts combine under the same aggregation into one shift.
Only a relative Routed check whose summed total meets a fixed DC from above, under `dcScope` `task`, reads it, and the bands it lists include it.
Simple, a fixed Routed check, Progressive, a roll-under check, an attribute target and a count check ignore it, and `dcScope` `system` keeps it stored but unread.

A player sees, for each placed biome that moves the check, its name and whether it helps, hinders or varies, and never the expression; a player reads them as "bonus", "penalty" and "varies".
An expression whose range covers both signs, or that reads a character value the viewer's character cannot supply, varies.
A positive DC shift hinders.
The roll prompt shows the same lines unless the check is secret, and an opaque row shows none.
Neither the card's formula nor the prompt's, nor a count check's pool line, includes the term before the roll.
The expressions are GM world data that any client can read: the UI hides them from a player, not a permission.

A start is refused before anything is spent when a placed expression cannot be rolled, as an unreadable check formula is.

## Gathering Character Modifiers

### Purpose

Represent a d100 drop row's or event's REFERENCE into the world's one modifier library, with its own operator and bounds.

### Properties

The library entry itself is the world `characterLibraries.modifiers[]` (§data-models → ModifierLibrary); this section owns only the reference shape and the arithmetic it drives.

Character modifier row references use this shape:

```js
GatheringCharacterModifierReference = {
  id: string,
  modifierId: string,
  operator: "+" | "-",
  min?: number,
  max?: number,
  expressionOverride?: string,
}
```

### Requirements

1. References resolve against the ONE WORLD library, `characterLibraries.modifiers`, read through `resolveModifierLibrary` — which unions the world library with any surviving legacy in-system copy, so an unmigrated client still resolves every `modifierId`.
Neither the gathering config nor the crafting system carries a library of its own: `gatheringConfig.systems[systemId].characterModifiers` is retired by the `1.23.0` migration and `CraftingSystem.modifiers` by the `1.28.0` migration, and both normalizers — allowlist rebuilds — no longer emit their key.
2. A new WORLD's library is empty, and creating a crafting system does not create one.
Presets are never seeded automatically.
3. Fabricate may provide opt-in preset seeding for recognized Foundry systems such as `dnd5e` and `pf2e`; seeding skips existing ids and leaves seeded entries editable.
It seeds into the one system library, from the one authoring surface.
4. Drop row and event references resolve against the selected gathering actor using the effective expression — the row `expressionOverride` when present, otherwise the library entry `expression`.
Character modifiers are formula-only: there is no provider discriminator and no macro support on this surface.
5. Operators are restricted to `+` and `-`; the operator defines the direction of the contribution.
Each reference applies as either a signed percentage-point delta (additive mode) or a multiplicative factor of `(1 + V/100)` for `+` and `(1 - V/100)` for `-` (multiplicative mode), where `V` is the min/max-clamped resolved value.
The application mode is NOT selectable per reference — it is the single system-wide `rules.dropModifierMode` applied uniformly to every drop/condition/character modifier.
5a.
The application mode is a single global system setting `gatheringConfig.systems[systemId].rules.dropModifierMode`, one of `"additive"` or `"multiplicative"`, defaulting to `"additive"`.
It governs EVERY character-modifier reference AND drop-row condition modifier (weather/time-of-day/biome) and cannot be overridden or subverted per modifier.
The default is back-compatible: configs with no mode set resolve as pre-feature additive behavior.
The legacy `rules.characterModifierMode` key is still honored on read and mapped onto `dropModifierMode`.
6. Row `min` and `max` bounds clamp the resolved numeric VALUE before the operator and mode are applied. `min > max` is misconfigured.
A multiplicative `-` reduction whose clamped value exceeds 100 yields a factor guarded to 0 (never negative).
7. Missing referenced library entries, non-finite resolution results, and invalid bounds are misconfigured attempts.
They must abort before result creation, event application, history side effects that imply success, or player-visible reward output.
8. Multiple character modifier references on the same row or event are evaluated independently.
Aggregation is deterministic: the additive deltas are applied to the base (drop rate plus condition/biome modifiers) FIRST, then the running result is multiplied by the PRODUCT of all multiplicative factors, then the result is clamped to the 0–100 range and rounded exactly once.
9. Timed d100 runs snapshot referenced library entries and resolved evidence at start time so later library edits do not alter completion behavior.
10. GM-facing evidence records the modifier id, effective expression, raw resolved value, signed contribution, effective application `mode`, and clamp information.
11. Non-GM blind gathering history redacts expressions, hidden row identities, and hidden event identities.

## Reusable Gathering Event Library

### Purpose

Represent GM-authored event outcomes that can be composed into environments by tag matching.

### Properties

```js
GatheringEventDefinition = {
  id: string,
  name: string,
  description?: string,
  img?: string,  // default is 'icons/magic/time/day-night-sunset-sunrise.webp'
  enabled: boolean,
  dangerTags?: string[],
  biomes?: string[],
  weather?: string[],
  timeOfDay?: string[],
  dropRate: number,
  eventModifier?: ModifierProvider,
  characterModifiers?: GatheringCharacterModifierReference[],
}
```

### Requirements

1. Definitions are scoped to one crafting system.
2. Disabled definitions never match for player gathering.
3. Empty match tags mean "matches any" for that dimension.
Geography is NOT a match dimension (geography — `GatheringRealm` — is not a composition axis); an event no longer carries a `region`/`regions` match tag (inert legacy tag name kept verbatim) and any legacy value is stripped by migration and ignored on read.
4. Danger matches when omitted or when the event's danger tags are within the environment's canonical `dangerLevel` ceiling.
5. Biome matching uses the same rules as Gathering Tasks.
5a.
Event `dangerTags` match against the environment's canonical `dangerLevel` ceiling, with environment `dangerTags` / `risk` used only as legacy fallback when `dangerLevel` is absent.
5b.
Weather and time-of-day are runtime event gates, not environment composition match criteria.
A composed event whose required `weather` or `timeOfDay` values are not satisfied by the current enabled condition dimensions is skipped during d100 event selection.
6. `dropRate` must be an integer from 1 to 100.
7. Events may reference per-system character modifiers. `eventModifier` adjusts the d100 roll; `characterModifiers` adjust the threshold.
The two surfaces are evaluated independently.
8. Event output must respect blind task and GM-only redaction rules.
9. **A Gathering Event is NOT a component Complication, and the two must never be merged.**
   They are Fabricate's two GM-authored consequence records and they sit adjacent, so the difference is stated rather than left to be inferred.
   An **Event** is ENVIRONMENT-scoped, composed into an environment by TAG matching, selected by the d100 roll against its own `dropRate`, and exists only in gathering.
   A **Complication** is COMPONENT-scoped, attached directly to one component with no composition step, selected by the stage outcome a progressive award produced for that component, and fires across all three activities — progressive crafting, progressive salvage and progressive gathering.
   An Event answers "what else happened while you were out there"; a Complication answers "what went wrong with THIS thing".
   Neither is a special case of the other, and a system may author both.
10. A gathering check trigger's `forceEventId` makes that event happen when the trigger fires on a resolved versioned attempt, a **Forced Event** (`docs/domain/terms.md`, Gathering Event).
    It is not the composition's `forcedEventIds` (GatheringEnvironment requirement 12b), which only force-add an event to an environment's set and leave it to its chance.
    Several fired triggers naming one event force it once, and an event the attempt already selected is not added again.
    Forced events join after ordinary event selection in Simple, Routed, Progressive and d100, the modes whose checks carry triggers.
    A Progressive system rolls its ordinary events unless its rules store `progressiveEvents: false`, which stops that roll and never a forced event.
    A forced event skips its chance and does not count against `eventLimit`; it is ranked among the enabled, open events as a rolled one is, and the event policy then applies to it as to a rolled event, so `failureWithEvent` fails the attempt.
    It is forced only while the run's start snapshot composes it, it is enabled, and its weather and time gates are met, each only while that condition dimension is enabled; otherwise nothing is forced and nothing is thrown.
    A run forces from its start snapshot, so an event deleted or disabled after the run started is still forced on that run, and a run started after the edit does not force it.
    A legacy unversioned run forces nothing.
    A forced event is not keyed: recovery never replays it, and a crash once its effects have started leaves the run `recoveryRequired` for the GM.
    No player screen, chat card, response or public hook states that an event was forced: each carries a forced event without `forced` or `roll`, and only the actor's stored run keeps `forced: true` and `roll: null`.
    A forced event is named at every `eventVisibility` tier, as any event that happened is.
11. A d100 task's `failureEvents` ties events to its failure, a **Failure Tie** (`docs/domain/terms.md`, Gathering Event).
    Each tie is `{ id, eventId, mode, value? }`: `forced` makes the event happen as a Forced Event does, and `chance` adds its whole signed `value`, which the save path clamps to -100 through 100, to the event's chance as one more contribution under the system's `dropModifierMode`.
    A task keeps one tie per event, drops a tie with no event or an unknown mode, and carries no `failureEvents` key when it has no tie, so an older task is unchanged.
    The ties are read inside the d100 attempt, after the failure rule and before its events roll, only when the attempt has failed by then: by the failure rule or by a fired trigger.
    An attempt its events fail never reads them, and neither does an attempt that passes.
    They are world-side event effects read on a versioned run only: a legacy run, and a Simple, Routed or Progressive task, ignores them.
    A tie's event is forced or thrown only while the run's start snapshot composes it, as for a Forced Event, and the event policy then reads it as any other event.
    The actor's stored run marks a tie-forced event `forcedBy: 'failure'` beside `forced: true`, and records a chance tie's signed `value` as the event's `failureChance`, apart from its character modifiers.
    No player screen, chat card, response, listing or public hook carries a task's ties, `forcedBy` or `failureChance`, nor the roll, final chance and threshold of an event a chance tie moved.
    The Checks sandbox reads the ties as a real attempt does, so its event row names a tie-forced event as forced.

## EnvironmentTask

### Purpose

Represent one attemptable gathering activity — a **library-task** record (`GatheringTask`) authored once in the system task library and composed into environments at runtime (via `enabledTaskIds` in manual mode, or the automatic-mode biome match plus `forcedTaskIds`), not an inline-within-environment record.

### Properties

```js
GatheringTask = {
  id: string,
  name: string,
  description?: string,
  img?: string,  // default is 'icons/containers/bags/pouch-leather-brown-green.webp'
  enabled: boolean,

  resolutionMode?: "straight" | "d100" | "routed" | "progressive", // retired: the 1.38.0 election reads it, then deletes it
  modeSwitchOff?: { mode: string, reason: string }, // a Switched-off Task's marker (§ Gathering Resolution Mode)

  toolIds: string[],  // references the system-owned Tools library (system.tools[].id, the craftingSystems setting); legacy tasks default to []
  toolAlternatives?: ToolAlternatives[],  // any-one-of Tool groups beside `toolIds` (data-models § IngredientSet requirement 4); omitted while empty
  consumedRequirements?: IngredientGroup[], // items each attempt uses up at its start (§ Gathering Consumed Requirements); absent consumes nothing
  allowPlayerResultReorder?: false, // a Progressive task's Result Order Permission (§ Award Modes); absent reads true, so only false is stored
  defaultEnvironmentId?: string | null,  // NEW optional field; drop-time env-resolution middle tier (placement hint only; see data-models Canvas Interactables)
  visibility?: GatheringVisibilityGate,
  timeRequirement?: {
    minutes?: number,
    hours?: number,
    days?: number,
    months?: number,
    years?: number,
  },
  check?: GatheringCheck,
  nodes?: GatheringNodeConfig,
  staminaCost?: number,
  risk?: string,
  encounterHooks?: GatheringEncounterHook[],

  // Used by straight, routed and progressive modes; inactive for d100.
  // Routed resolution routes a system-check outcome tier to the result group
  // whose `checkOutcomeIds` lists that tier's id (see the routed-resolution
  // requirement below); a routed task carries no per-task result-selection provider.
  resultGroups: ResultGroup[],

  // Present only when resolutionMode === "progressive".
  progressive?: {
    awardMode: "partial" | "equal" | "exceed",
  },

  failureOutcome?: SpecialOutcome,

  // d100 only, versioned runs only; absent when empty (Reusable Gathering Event Library, requirement 11).
  failureEvents?: Array<{
    id: string,
    eventId: string,
    mode: "forced" | "chance",
    value?: number, // chance ties only, a whole signed number from -100 to 100
  }>,
}
```

### Requirements

1. A task resolves in its system's Gathering Resolution Mode whenever the resolver answers the system with the `system` source (§ Gathering Resolution Mode), and has no mode while it answers with the `none` source.
A task-level `resolutionMode` governs no resolution, and nothing reads an economy block's mode.
Both task-library normalization paths and runtime composition preserve canonical `ResultGroup` / `Result` data across save, reload, export and import, and keep a task's own `resolutionMode` only on a slice that stores no system mode.
Only the active mode's source produces awards: `dropRows` for d100 and authored `resultGroups` for the other modes.
Inactive source data may remain stored.
2. Gathering tasks have no ingredients.
Any configuration that depends on `IngredientSet` or `ingredientSet` routing is invalid.
3. `failureOutcome` is optional, but task failure must still be supported at runtime by applying default failure feedback when no special outcome is configured.
4. `failureOutcome` applies whenever routed or progressive resolution ends in failure, including when a provider returns compatibility aliases from the former miss-family or event-family keyword sets.
5. Invalid `failureOutcome` configuration must abort start-attempt validation before provider resolution, terminal history, result creation, tool usage, or failure feedback side effects.
6. GM-facing helper text should document `fail` as the canonical special outcome keyword.
Older aliases remain accepted for compatibility but are not the preferred authored form.
7. Disabled tasks are ignored for normal player listing and may not be attempted.
8. Optional node, stamina, risk, and encounter configuration is applied only when the selected gathering economy and authored task settings enable it.
9. Required-but-reusable, breakable prerequisites for a gathering task are expressed solely through **Tools** referenced by `task.toolIds` and `task.toolAlternatives` (resolved against the **system-owned** Tools library `system.tools`, composed onto the environment as `__libraryTools` by `GatheringRichStateService.composeEnvironment`).
There is no gathering-side catalyst concept and no gathering-scoped tools store.
10. `defaultEnvironmentId` is a **new optional field** (`string | null`) and a **placement hint only**.
Tasks previously carried no environment reference (they are composed into environments many-to-many via `enabledTaskIds` in manual mode, or the automatic-mode biome match plus `forcedTaskIds`).
It normalizes to a trimmed string or `null` (empties dropped) in `adminStore._normalizeGatheringTask` and is preserved by `GatheringEnvironmentStore`.
It serves as the middle tier of **drop-time** environment resolution for a canvas Gathering-Task Interactable; a stale id (no matching environment) falls through to the GM dialog rather than throwing.
It does **not** participate in environment composition and is unrelated to `environment.sceneUuid` (the runtime gathering gate).

## Versioned Gathering Run Lifecycle

New applicable gathering runs use lifecycle version 1 and the revision, pause, completion-preference and execution-journal contracts in `data-models/spec.md`.
Missing-version records retain legacy automatic completion; unsupported present versions refuse mutation without being rewritten as legacy.

- New runs default to manual collection when their time gate is ready.
Eligible waiting stages may retain world-time completion, but player checks remain manual.
Manual collection and automatic completion enter the same authoritative, revision-guarded operation.
Every versioned start and mutation requires the active GM and the world’s single private authority ledger, which the active GM provisions automatically as specified in `data-models/spec.md`.
The run records the attested initiating user rather than the executing GM as its owner.
- A start that names no lifecycle version is refused with `LIFECYCLE_VERSION_REQUIRED` and writes nothing, so every start runs on the active GM under the world-wide claim.
`startGatheringAttempt` always names version 1.
- Pause freezes remaining world time and retains the run's choices; resume reanchors readiness.
Paused runs do not advance through world-time processing.
- Stamina spending, node depletion and reservations, start-time runtime/economy snapshots, independent hazards, blind storage and Tool timing remain at their established lifecycle points.
The lifecycle does not change the shared d100 item-drop resolver or independent event rolls.
Versioned start effects, including blind-store, reservation and economy writes, MUST carry execution-journal evidence rather than being hidden inside an unrecorded aggregate effect.
- Every stored run, waiting or ready, targeted or blind, takes a start snapshot holding the task with its Task Resolution Mode, the system's whole gathering check (formula, DC, mode rules, failure-result policy and modifier selection), and the environment's rules, events, event-selection settings and conditions.
It also holds the order a player sent for a Progressive task, as `resultOrder`, when the task allows re-ordering.
The run's check prompt, its validation at completion and its outcome all read that snapshot, so no edit made after start changes a run in progress.
The actor's own data, the system's components and modifier catalogue values, item documents, Tools and node pools stay live.
Stamina needs no copy, because the start commit spends and records it, and an immediate attempt resolves within its start call and stores no snapshot.
A snapshot taken before the check was recorded reads the check live and the mode from the task it holds, and a run with no snapshot resolves entirely against live configuration.
A run with no snapshot whose task carries a `modeSwitchOff` marker resolves that task from the system's library, which composition no longer offers, in the marker's mode with the check read as on; the Journal names its mode the same way.
In a world below `1.38.0` whose slice stores no mode, a run with no snapshot resolves its library task in the task's own authored mode with the check read as on, so a run a released build started before the upgrade still finishes as it would have.
The snapshot never reaches a player: start results, run responses and listings strip it, and an opaque-blind run keeps it only in its GM-only blind record.
- The terminal history record, including its planned execution journal, is persisted before terminal side effects.
Applying phases and actual receipts are updated in that same history record by run ID.
Versioned Journal history MUST prefer the applied createGatheredResults receipt over pre-effect planned createdResults, including failure awards; missing or opaque receipts MUST NOT establish itemized awards.
Recorded d100 roll, threshold and cleared/missed evidence remains usable when individual awarded quantities cannot be attributed; the Journal retains unknown per-row amounts and shows the unattributed actual receipt once.
A failed d100 attempt's awards are its task's Failure set, which the Journal lists under that set rather than as unattributed receipts.
Native d100 item rows clear when `effectiveRoll >= 101 - finalDropRate`; historical presentation MUST honor recorded outcomes rather than reinterpret them as a low-roll check.
The drop preview MUST carry each row's `threshold` from the same expression the roll evaluation uses, so the preview and the roll cannot disagree.
The drop breakdown of a visible d100 task carries `failureRule`: `{ rule, below }`, the normalised rule (`natural1` or `threshold`) and the bar below which a face fails, read through the shared d100 rule, or `null` when the rule is `none`; no other mode's breakdown carries it.
The d100 resolver's status is independent of item hits: it returns failed when the d100 failure rule fails the shared roll (requirement 2a), when a fired check trigger forces failure (requirement 2b) or when selected events exist under `failureWithEvent`, otherwise succeeded, including an all-miss item result.
Subsequent engine failure rules still apply; the Journal MUST use the recorded terminal status rather than derive success or failure from item quantities.
Stale, duplicate or ambiguous operations cannot repeat spending or awards; uncertain writes require recovery.
A gathering pool effect is the exception: recovery re-reads its pool and settles it once under its Pool Write Key (see §Gathering Terminal Settlement and Pool Write Keys, requirement 12), and applies a refund or restore only because it was planned, since uncertainty never creates one.
Recovery MUST retain blind-task redaction and expose only permitted receipt evidence, never the private task snapshot or arbitrary journal payloads.
A retained global authority claim can also block unrelated versioned runs until the active GM records its manual disposition; releasing that claim does not replay the old attempt.
- Versioned cancellation forfeits elapsed time and retains costs already incurred and awards already delivered.
It releases applicable reservations without refunding sunk costs or touching unconsumed materials.
A cancellation is not a failure, and a cancelled attempt resolves no outcome, so none of its triggers fires and it returns no stamina and no node unit.
Stamina is settled only at a final status, by the failure policy and fired triggers (Gathering Terminal Settlement and Pool Write Keys).

## Native Gathering History Settlement

Native (unversioned) gathering retains its existing terminal-history-before-effects ordering and introduces no new execution-policy deviation.
The terminal record is persisted first with an empty planned `createdResults`, `historySettlement.awards` of `pending`, and an applicable `resolutionSnapshot` naming the resolution the task actually executed.
The existing terminal effects then run in their existing order, and the actual receipts MUST settle into that same terminal record, by run id, on the same actor, through the run manager's document-coherent persistence.

- Settlement MUST NOT append a second terminal record, discard concurrently written history, or overwrite settled evidence with a stale pending copy.
Every gathering persistence path, not the settlement method alone, MUST preserve a settled same-id record against a stale in-memory copy.
Settling a record whose awards are already `complete` or `uncertain` MUST return the stored record unchanged rather than settle it twice.
- The terminal response, the posted chat card and the completion publication MUST report the settled actual receipts rather than the pre-effect plan.
- A failed or partially applied terminal effect MUST record `uncertain` awards, retain its confirmed receipt prefix, and authorize neither replay nor an automatic refund.
Confirmed legacy cancellation and refund behaviour is unchanged, and uncertainty never triggers one.
- Pending and uncertain awards project as unknown rather than as zero.
An existing legacy reported array keeps its existing meaning, so an empty `createdResults` on a succeeded record still reads as zero.
An older FAILED record is the exception: earlier normalization erased its award refs, so its empty array proves nothing and remains unknown unless an explicit `complete` awards settlement says otherwise.
- A versioned deliberate no-award branch MUST record an applied empty result receipt without invoking item creation, so a decided zero stays distinguishable from an absent effect.
- An opaque blind record settles with redacted evidence: it records no itemized receipts and no awards settlement, so its withheld awards remain withheld rather than becoming a confirmed empty.

### Row and Source Linkage

- Every evaluated result row MUST receive a stable `resultRowId` on the evaluated input, before route selection or row filtering, so duplicate component or source rows stay distinct.
Rendering order MUST NOT reconstruct that identity.
- History MUST preserve the evaluated rows, which of them were selected, and the linkage between a selected row and its actual receipt.
- An actual award ref MUST carry the `sourceItemUuid` creation actually used, distinct from the owned destination `itemUuid`.
- Result creation and shared component stacking MUST require the matching Item document's acknowledgment and derive each delta from the stored source quantity rather than from prepared data.
An undefined or wrong document return, a short create, or a throw MUST NOT produce a positive receipt.
Each invocation owns immutable receipts captured at the write, including repeated awards onto one document, so no cumulative mutable award tag can supply a later row's or run's amount.
- Recorded d100 rows retain their native high-roll semantics, and the resolver's status stays independent of award presence, exactly as specified above.

## Gathering Currency Results

A gathering result set may award a currency: `kind: 'currency'`, a `unit`, an optional `label` and `reason`, and a fixed or rolled amount.
A Simple task's sets, a Routed task's sets and a d100 task's Failure set may hold one; a d100 drop row and a Progressive stage award components alone.
A knowledge result is refused in any set, and Save, the start gate and the data boundary refuse alike.
A choice group stands where [Gathering Choice Groups](#gathering-choice-groups) says, and its currency members are credited as a currency result is.

- The amount is resolved once, when the terminal is planned, through the rolled-amount resolver an Item's amount uses, and the credit records the roll, with its `@` references resolved for the gatherer at roll time.
- The credit goes to the gatherer, never to a Component Source that paid the costs, through the world currency strategy's writer and crafting's reward plan.
- The credit is an execution-journal effect of its own, `rewards` of kind `awardRewards`, directly after the `results` effect.
Its planned field holds each credit due, `{ resultId, unit, amount, rolled }`, stored with the terminal history before any effect runs, and the credit pays that stored plan; its receipt holds `currencyCredits`.
It is planned only while the awarded sets hold a currency, and on an opaque blind run wherever an award is made, so its presence tells nothing.
- Recovery never replays it: a credit cut short leaves the run `recoveryRequired` for the GM with the stored plan stating what was due, and a repeated command answers the committed outcome.
- A currency the world cannot credit refuses the attempt as misconfigured: currency off for the system, a unit the world lacks, a fractional fixed amount, or the writer refusing this character.
The start gate refuses before anything is spent, a timed run's maturity checks again, and the terminal plan checks again before the `results` effect; each refusal awards nothing.
A Failure set's currency is checked only while the failure-result policy lets a failed attempt award results.
- An attempt with no execution journal, an unversioned start or a legacy run, refuses a currency.
- On an opaque blind run the credit effect plans nothing and its receipt is `{ applied: true }`, naming no amount, unit, result or count.
Its credits due are stored in the run's GM-only blind record before the terminal history is written, and the credit pays them from there; a record that will not take them refuses the terminal before anything is written.
A failed effect on an opaque blind run is reported without naming the effect.
- The Journal's effect projection lists the credits as it lists crafting's.

The start gate checks every set the task's branch can award.
A Routed task's are every set but its Failure set, including a set that no active outcome is assigned to.

The readers state a credit only once its `rewards` effect is applied, from that effect's receipt:

- The chat card lists each credit under the gathered results, amount first with its unit's name and how a rolled amount was rolled, with the coin glyph; a run that awarded only a currency found something.
- The Journal's run history lists each credit as a reward row, in a d100 run beside its drop table too, and closes a run that credited one as having brought its results back.
- The Journal's yield previews and the player's task card name a currency result by its label, else its unit's name in the world's currency settings, else its unit's abbreviation, then its id, with the unit's glyph, and write its amount first with the unit's short name, as crafting's reward rows do.

An opaque blind run names no credit anywhere, and its chat card and Journal read alike whether it paid a currency or nothing.
Its chat card leaves out the "nothing was found" line whenever its haul lists nothing, and its Journal history says its details are missing rather than that nothing was awarded.

The task editor offers a Currency kind in a set that may hold one while the system takes part in currency and the world has units; a d100 drop row and a Progressive step offer a component alone.
A currency row the system or world can no longer credit, currency switched off or its unit gone, stays drawn, read-only while currency is off.
The task's Validation then warns on that row, names its set and says no attempt can start until it is fixed, and its View lands on the row; the task still saves.
The Gathering Resolution Mode confirmation counts such a task as needing changes, and system validation lists it beside the tasks that cannot start.
A fixed amount that is not whole blocks Save, and a Progressive step that is a currency is refused by name.

## Gathering Choice Groups

A gathering result set may hold a choice group, crafting's result-side group: alternatives the player picks between, or that a selection roll draws, under one of the two award strategies, any one or up to N.
A Simple task's sets, a Routed task's sets and a d100 task's Failure set may hold one; a Progressive stage and a d100 drop row may not.
`gatheringSetShape(mode)` is the one rule, and Save, the task listing and the start gate read it alike.
An alternative awards a component or a currency; a knowledge alternative and an all-of alternative are refused in every gathering set.
In the task editor a bare row of a set that may hold a group carries crafting's `or…`, which turns it into a group in place; the sets' lead says so in one sentence, and a Progressive step and a d100 drop row offer no `or…`.
The group is drawn by crafting's `ChoiceGroup`, with its strategy, who chooses, the selection roll and the ranges, and offers no all-of alternative; Validation lists what the one rule refuses in it, and Save is blocked as for any other result error.
The rail words a group as a choice of its count of alternatives, the player picking or rolled; the task library's inspector chips a set that holds one **Choice**; a set's result count and badges count a group as one result.
Duplicate, export and import keep a group whole, its alternatives' references rewritten as any result's are.

- The terminal plan draws each group once, before any effect runs, and the draw is written with the terminal history in the same write.
A rolled group's draws become rows of their set, each with its own `resultRowId`: crafting's `carrier:member` for a member's first draw and `:2`, `:3` for each repeat a draw with replacement makes.
Their amounts are rolled once there, and the `results` effect awards exactly those rows; it refuses a group it was not handed drawn, so a replay never draws again.
- The run records crafting's `groupAwards` and `pendingAwardChoices` at the top level of the gathering run, each only when it holds an entry, so a run without a group is stored as before.
- A drawn currency member joins the stored currency plan and is credited by the `rewards` effect; a member the roll did not draw is never planned.
- A group the player picks awards nothing at the attempt and stays pending on the run.
A timed run's choice is created when it matures, never at its start.
A waiting run with no execution journal whose task has since gained a choice closes at maturity as any other misconfigured run does, and keeps what its start cost.
- A voided success, a tool broken under `failureOnBreak`, draws nothing, and a Failure set's group is drawn only while the failure-result policy lets a failed attempt award results.
- An attempt with no execution journal, an unversioned start or a legacy run, refuses a task whose awardable sets hold a group, before anything is spent and again at a timed run's maturity.
- On an opaque blind run the player's own pending choice is written to the run once the attempt is over, naming its alternatives, and a settle adds what was picked and awarded; no other result detail is in its history.
A rolled group's draws and their rolls are not written there, as no other award of that run is.

The Journal's `chooseAward` settles a gathering run's pending choice as it settles a crafting step's.

- The gathering run is the one record that holds its choices, at index 0 where crafting names a step.
- The owner of the gatherer or a GM may send it, and the award goes to the run's gatherer whoever sends it.
An Item is created or stacked through the gathering result creator and its stack guard; a currency is credited through the run's system's currency seams.
- The pick rules, the `awardChoiceJournal` lane, the replay of a request by its `requestId` and the refusal of a second request for a settled choice are crafting's.
The attempt's own `executionJournal` is left as it was.
- A choice is not settled while the run's other awards need recovery.
- A settle cut short is reconstructed after a reload as crafting's is.
- A write from a stale copy cannot reopen a choice another client has settled.

## Gathering Resolution Mode

### Requirements

1. A crafting system's gathering slice may store `gatheringConfig.systems[id].resolutionMode`, one of `simple`, `d100`, `routed` and `progressive`.
One resolver returns a system's mode, whether its gathering check is on, and the source of both.
2. A slice that stores a valid mode is the `system` source.
Every task of that system resolves in that mode, whatever mode the task itself authors.
The check is on only when the crafting system's `gatheringCraftingCheck.enabled` is not `false`.
Under `simple` it is on only when Simple's own check is also active: a count check, or a roll formula that is not blank once the retired modifier placeholder is stripped.
A `simple` check that is switched on with no formula resolves with the check off.
A normalized crafting system stores `enabled: true` when the flag was never set, so an absent flag reads as on everywhere.
3. A slice with no valid stored mode, in a world whose `migrationVersion` is below `1.38.0`, the gathering mode election (`destructive-changes-and-migrations/spec.md` § Gathering Resolution Mode Election), is the `none` source, with no mode and the check off.
It never falls back to `d100`, and no task's own mode stands in for it.
The listing blocks each of its tasks with `GATHERING_NOT_UPGRADED`, whose reason says gathering is unavailable until the GM opens the world and finishes upgrading it to the new Fabricate version, and the start gate refuses each start with it before anything is spent.
The listing's chip reads "Pending", and it is that row's only chip, because no other reason can be acted on before the upgrade; the task detail's callout reads "World upgrade pending" and its requirements give the whole reason.
4. In a world at or above `1.38.0`, a slice with no valid stored mode is the `system` source in `d100`.
A crafting system created in the manager stores `d100` on its slice, its check switch on, and the `natural1` d100 failure rule (§ D100 Gathering Resolution, requirement 2a).
A creation whose mode write fails still selects the made system and tells the GM that its mode was not saved; the system reads as `d100` and the next GM startup stores it (`destructive-changes-and-migrations/spec.md` § Gathering Resolution Mode Election, rule 7a).
5. Both gathering config allowlists carry a valid stored mode through unchanged, drop an invalid one, and never write a default.
6. Composition stamps the resolved mode and check onto each runtime task as `resolutionMode` and `checkEnabled`, so the start snapshot captures both; a `none`-source task is stamped with a null mode and the check off.
An absent `checkEnabled` reads as on.
7. A task whose mode is `d100`, `routed` or `progressive` while its stamped check is off is refused with `GATHERING_CHECK_OFF`.
The start gate refuses it before anything is spent, and the listing shows the same reason in place of a Start action, with the reason data a blind listing gives its other task blocks.
8. The companion System Check reports a switched-off gathering check as `enabled: false` and refuses to roll it.
9. The Checks studio reads a `simple` system's gathering check from its switch and its own `simple` slot, and its Active switch stages the check's `enabled` flag.
10. A task may store a switch-off marker `modeSwitchOff: { mode, reason }`, both nonempty strings.
While the marker is present, the store and library projections keep it and read the task as `enabled: false`.
11. For a system the resolver answers with the `system` source, Gathering settings opens with the four mode cards, the resolved mode badged Current.
For any other system Gathering settings shows no mode cards, and nothing writes a mode to its slice.
In their place the mode section draws a neutral callout (`FABRICATE.Admin.Manager.GatheringMode.NotUpgraded`) saying the world has not finished upgrading to the new gathering modes, that reloading Foundry finishes it, and to check the console (F12) if the message stays.
12. Pressing a card stages a mode and writes nothing.
A staged mode other than the saved one shows a confirmation, and only its Save writes.
13. The confirmation counts every task of the system, and grades each enabled task without a switch-off marker by what the start gate does after the save.
A task is ready only when it holds results for the staged mode, passes the engine's task validation, can land its awards, and the start gate under the saved check switch would let it start.
Routed awards land only through a success tier exactly one result set lists in checkOutcomeIds; a Progressive result needs a difficulty.
A task with no results for the staged mode needs results; any other failing task needs changes, named with a pointer to Validation.
When the system check has no roll formula for a Routed or Progressive mode, the confirmation shows one row naming the formula and blames no task for it.
When the check stays off and the staged mode needs it, no task is called ready.
A marked task is named, as one that can be switched on again, only when it would be ready but for the check.
Runs in progress for the system are counted across every world actor: a run with a start snapshot keeps its mode, and a run started before snapshots existed is counted apart, as finishing in the staged mode.
14. Saving writes only the slice's `resolutionMode`, into the setting as it stands at the write, so switching to another mode and back leaves every task deep-equal.
15. Saving also sets the system's gathering check switch: choosing `simple` turns it off unless Simple's own check is active, which keeps the switch, choosing `d100` or leaving `simple` turns it on, and a change between `routed` and `progressive` keeps it.
The switch is turned on before the mode is written and turned off after it, so a save that fails part-way never leaves a mode that needs the check with the check off.
A failed check-off puts the old mode back, so the same save can be repeated.
A failed write is notified, and a refused or failed save keeps the confirmation open while the saved mode is unchanged.
Only a GM may save, and every refused save tells the GM why.
The cards and the save read one predicate, so a system the cards show for can be saved.
16. Every writer of the `gatheringConfig` setting on a client runs in one queue: the mode save, the economy writes, the Gathering settings and library edits, the world conditions, the removal of a deleted system and a system import.
Each writer reads the setting inside its turn and applies its change to that read, so no writer loses another's change.
A turn holds no user wait: a delete asks before its turn, and its turn removes the record from the setting as it stands then, keeping any edit made while it asked.
Deleting a vocabulary value prunes it from the environments before its turn, so a refused or failed prune leaves the library holding the value for a retry.
A change that asks for another write only queues it, so nesting never deadlocks.
A failed write reaches its caller as before, and the writes queued behind it still run.
A write that never settles holds every later write on that client.
The startup migration writes outside the queue, since it runs before any other writer exists on the client.
The save reads the saved mode, and writes the check and the mode, in the same turn.
Two GMs saving on two clients at once are not serialised; the last write wins.
17. The task editor draws no per-task mode picker, and the Gathering settings subtitle names the system's resolution mode.
Until the world is upgraded, a system with no mode shows no mode cards, and its tasks' Results tab draws no result editor; each draws the same callout as rule 11, so a failed upgrade is never a blank page.
18. Staging a mode scrolls the confirmation into view, without smooth motion under reduced motion, and announces its title without moving focus; Crafting settings' confirmation does the same.
19. A change to the world `gatheringConfig` setting announces `resolution-config` only for the crafting systems whose stored mode changed since that client last read the setting.
A world with no stored mode never announces, and stamina, node, condition, rule and task writes announce nothing.
The announcement reloads open gathering listings and the Journal, and refreshes open mode cards on every other client.
20. A task carrying a well-formed switch-off marker (a nonempty `mode` and `reason`) in a system the resolver answers with the `system` source shows a "Switched off" chip beside its name in the task library and in its inspector.
Its library and editor switches stay off and unavailable until the saved task validates under the system's mode, graded by the same post-switch grading the mode change confirmation uses.
The library switch is described by the reason and shows it on hover; pressing it while unavailable does nothing.
A marked task in a system with no mode shows nothing new, and a malformed marker is ignored by the screens, validation and the switch-on alike.
21. The task library shows a notice counting the marked tasks, whose action ("Show it" for one, "Show them" for many) sets the Status filter to "Switched off", an option offered only while a task is marked; once none is left, the filter reads "All".
22. The task editor's Overview tab opens with a warning callout for a marked task that names no elected mode: it says the task was switched off when gathering moved to one mode for the whole system and which mode the system uses now.
While the task does not validate, the callout gives the reason (`otherMode`, `limitedRewards`, `gatheringModifier`, `choiceGroup`, `unsupportedResult`, `emptyResults` or `severalResultSets`) and a next step that fixes it; it calls the old results kept and unused only when the mode pair keeps separate results, as the confirmation does.
Once the task validates, it says the saved results now fit the mode and to switch it on in Task Identity.
The switch is described by its short hint only, and the Validation tab lists the marked task as a warning that opens the switch.
23. Switching a marked task on, from its library row or its editor, is one store action with no dialog, run as one turn of the `gatheringConfig` write queue that reads the setting inside that turn.
It refuses a non-GM, a missing task, an unmarked task, a system with no mode and a task that does not validate, each with a notice.
Otherwise it removes the marker and enables the task, and the write reaches open listings as any enable of a task does.
The editor runs its Save and the switch-on one after the other and drops the marker from its draft once switched on, so a Save cannot restore the marker.
Two GMs switching on or saving on two clients at once are not serialised; the last write wins.
24. Duplicating a marked task copies its marker.
25. System validation lists each marked task as a warning that opens its editor, and a gathering check that is off while the system's mode needs it as a blocking issue that opens Checks › Gathering; a system with no mode raises neither.
A `simple` system whose check is switched on with no active check is listed as a warning, `simpleCheckNoFormula`, that opens Checks › Gathering, because its attempts award with no roll.
26. In the Checks studio a `simple` system's check is optional: with it on, the page edits Simple's own check, and with it off the page states that an attempt awards the Success set with no roll and offers to turn the check on.
A Simple task whose system's check is on draws a reserved Success set on its Results tab, and below it the reserved Failure set while the failure result policy permits it or while the task holds one, as a d100 task draws it; a held set awards nothing while the policy is `never`, and says so.
With the check off it lists its success set alone, and a Failure set it holds is a notice that the set awards nothing, with an action that removes it, never a set it awards.
Removing a Failure set's last result removes the set, in Simple and in d100, so a task holds a Failure set only while it has a result.
Scenario: a Simple system whose check is on and whose failure result policy is `never` has a task holding a Failure set with one result; its Results tab draws the Success set and the Failure set below it, the hint says the Failure set awards nothing, its Validation row passes as unread by the switch, and a failed attempt awards nothing.
For a system the resolver answers with the `system` source, the roll section's mode callout offers a "Resolution mode" action that opens Gathering settings.
27. For a system the resolver answers with the `system` source in a mode needing the gathering check, `d100` included, an off check's page states that no gathering task can be attempted and offers to turn it on, and the rail's switch hint and digest say the same.

## Straight Gathering Resolution

### Requirements

1. A straight task requires exactly one nonempty authored result group, and at most one Failure set beside it: a result set with `role: 'failure'`.
Invalid cardinality or an empty group blocks start before spending or awards.
A Failure set is exempt from the reserved failure names, and is never awarded by a task that does not roll.
2. Immediate and matured-waiting attempts award all Results in that group through the existing award pipeline without a yield or check roll.
`Result` has no enabled field; inactive d100 rows never contribute awards.
3. Stamina, node reservations, hazards, tools, blind storage, terminal-history ordering, chat and hooks retain their existing timing.
Straight resolution does not introduce lifecycle version fields or change legacy automatic completion.
4. A task in a `simple` system that resolves with its check off resolves exactly as a straight task does and records `simple` as its resolution mode.
A run recorded as `straight` keeps that mode.

## Simple Gathering Check

### Requirements

1. A task in a `simple` system whose stamped check is on rolls Simple's own check, `gatheringCraftingCheck.simple`, through the shared pass/fail runner, against the task's DC override, else its difficulty tier, else the check's own target.
A task's difficulty tier is the check's `tiers` entry its `checkTierId` names; a tier since deleted reads as the check's own target.
Under Simple's `dcScope` `system`, one DC for every attempt, it reads no task override or tier and keeps each one stored.
Simple never reads a biome DC shift (§Biome Check Terms).
A stored run reads `dcScope` from its start snapshot with the rest of the check, so switching it never changes a timed run already started.
The outcome reads the roll's `success` alone, a forced outcome included, and records `{ kind: 'check', mode: 'simple' }` with no tier.
2. A pass awards the success set.
A failure awards the task's Failure set only when the gathering check's failure-result policy permits it, and awards nothing otherwise or when the task has no Failure set.
An attempt that a broken tool voids awards nothing.
A roll that throws leaves no roll evidence: the attempt fails, starts and spends as a Routed attempt whose roll throws does, and awards nothing under any failure policy.
Under `routed` and `progressive` a Failure set is kept and never read: routed tiers match, and progressive counts, only the success sets.
Under `d100` a failed attempt reads it (requirement 2a of the d100 rules).
The start gate and Save check a rolling Simple task's Failure set: at most one, each result with a positive fixed quantity or an amount Foundry can roll, while an empty one passes.
The task editor's Validation tab blocks with Save's own errors, and an error that names the Failure set leads to that set.
A Failure set its task never awards, under a Simple check that does not roll, `routed` or `progressive`, is checked by neither.
3. A rolling `simple`, `routed` or `progressive` task whose check formula Foundry cannot read is refused with `TASK_MISCONFIGURED` before anything is spent, and so is a Simple task stamped to roll whose system has no active Simple check when the attempt starts.
A start is also refused with `CHECK_UNAVAILABLE` before anything is spent or a run is made, on every start path, when the check it rolls cannot be worked out for the acting character: its formula, read as the player's check card reads it with the attempt's modifiers, a placed biome expression (§ Biome Check Terms), or, outside Progressive, its target.
An undiscovered blind place is refused with a `TASK_MISCONFIGURED` that carries no data, so the cause never reaches it.
A Progressive setting no roll can satisfy, a summed roll-under check or a count whose die or explode is invalid, is refused at the start with the code and message a misconfigured task gets, `TASK_MISCONFIGURED`, before anything is spent or a run is made; outside a blind place the listing shows the same refusal as `PROGRESSIVE_CHECK_REFUSED`, Attempt off.
A timed run whose check becomes unreadable after its start matures as it did before, a placed biome expression that no longer rolls refuses the check at its roll (§ Biome Check Terms), and a target refused at its roll still answers `CHECK_TARGET_INVALID`.
An unreadable formula still reads as on, because the switch reads only whether a formula is authored.
A formula is unreadable when its maximized roll throws or has no finite total, both with every character reference at 0 and with each distinct reference at its own non-zero value, so dividing by a character value, or by the difference of two, is not refused.
A count check rolls its pool, so a formula it still stores is never read.
A ready run in any of those modes whose formula can no longer be read is refused at its describe with that blocked reason, so its prompt is not skipped.
4. A timed Simple run that rolls waits for its player and rolls at its execution, as a routed run does, and its events roll on a pass and on a failure.
5. A stored run rolls only when its own start snapshot's task carries `checkEnabled: true`.
A run with no start snapshot, or whose snapshot task carries no stamp, resolves with no roll, whatever the live check says.
6. A hidden task's prompt and chat flavor name no DC, formula or task, and its Journal entry shows no mode or check.
A hidden run whose task can no longer start describes no check, whatever its mode, and its execution clears the run and awards nothing.

## D100 Gathering Resolution

### Purpose

Resolve gathering-native Gathering Task drops and composed events through ordered d100 rows.

### Runtime Requirements

1. Before any player attempt starts, Fabricate rejects gathering if Foundry is paused.
2. For every enabled item row in the selected Gathering Task, resolve row character modifier references and the matching condition modifiers (weather, time of day, biome), then calculate the final drop rate in **two clamp stages**: first fold the environment adjustment into the base at environment-compose time as `foldedBase = clamp(dropRate + environmentDropRateAdjustment, 0, 100)` (this is where `environmentDropRateAdjustment` is applied; it is carried onward only as evidence), then in the mixer compute `finalDropRate = round(clamp((foldedBase + additiveTotal) * multiplicativeFactor, 0, 100))`, where `additiveTotal` is the sum of every additive-mode contribution across BOTH character and condition modifiers, and `multiplicativeFactor` is the product of every multiplicative-mode factor across BOTH character and condition modifiers (`1` when none; each factor is `1 + value/100` for `+` and `1 - value/100` for `-`, floored at 0).
Every modifier's mode is the single global system `rules.dropModifierMode`; there is no per-entry override.
The additive total is applied before the multiplicative product.
Because the environment adjustment is clamped into the base before the modifier mix, the pipeline clamps twice (once at compose time, once in the mixer); when `dropRate + environmentDropRateAdjustment` leaves `[0, 100]` and later modifiers pull back toward the range, the compose-time saturation is observable (e.g. base 90, env +20, additive -30 yields `clamp(110) = 100` then `70`).
The attempt then rolls a SINGLE `d100`, and every enabled item row is tested against that same roll: add the gathering modifier and drop the row when `effectiveRoll >= 101 - finalDropRate`.
Each row's marginal chance is unchanged by this — a row at 40 still drops on 40 of the 100 faces — but rows are not independent draws: within one attempt they succeed and fail together in rarity order, so a low roll yields only the commonest rows and a high roll yields the rare ones too.
That is what makes a gathering attempt one reportable check; per-row draws could only ever be published as a pool whose total is the sum of unrelated checks.
The roll is drawn only when the task has at least one enabled item row, except that a prompted attempt's `1d100` is drawn and posted when its answer is evaluated (requirement 21) and is the item-row roll only when an item row reads it.
`environmentDropRateAdjustment` is zero when the selected environment disables task drop-rate adjustments for that task.
An additive system mode yields `multiplicativeFactor === 1` and is byte-identical to the prior flat sum.
2a. `gatheringCraftingCheck.d100 = {failureRule, failureBelow}`, the system's d100 failure rule, can fail the attempt on its shared roll before any item row is read.
`failureRule` is `none`, `natural1` or `threshold`; an absent or unknown rule reads as `none`.
`failureBelow` is a whole number from 2 to 99, and any other value reads as `5`.
`none` fails no face, `natural1` fails a face of 1 exactly as `threshold` with `failureBelow` 2 does, and `threshold` fails every face below `failureBelow`.
The rule reads the raw face before the situational bonus or any roll-side modifier is added, so no bonus rescues a failing face.
A task with no enabled drop rule rolls no d100 for its rows, so no face can fail it.
A failed attempt's status is `failed`; every item row is recorded as not dropped and no item row reward is selected; events still roll and are selected as in requirements 3 and 8.
A failed d100 attempt, whatever failed it (this rule, a trigger, or an event under `failureWithEvent`), awards the task's Failure set while the failure result policy permits it, and nothing otherwise or when the task has no Failure set (Failure-Result Path).
Its groups replace the outcome's, so no item row the attempt found is awarded, and a timed run reads the policy from its start snapshot.
The start gate and Save check a d100 task's Failure set as Simple's: at most one, each result with a positive fixed quantity or an amount Foundry can roll.
The run record keeps `failedBy = {rule, below, face}`, except for an opaque blind run, whose record keeps only its status.
A row's listed chance is `min(finalDropRate, 100 - failingFaces)`, and its threshold is unchanged; the task's "at least one find" chance reads the listed chances.
A Tool that breaks on its own still breaks.
A crafting system created in the manager stores `natural1`; any other new or imported system stores none and reads `none`.
2b. `gatheringCraftingCheck.d100.checkBreakage.triggers` is d100's check trigger list, stored only when it holds a trigger.
Each trigger's condition is `{type: 'd100Face', operator, value}`, the attempt's face as rolled, a whole number from 1 to 100; a trigger with any other condition or face is dropped.
Its `outcome` is `none` or `failure`, and a stored `success` reads as `none`.
`dropChanceShift`, a whole number from -100 to 100 other than 0, is kept only on a trigger whose outcome is `none`; it is the number of points the trigger raises or lowers every drop chance by, and an effect, so a trigger carrying one breaks no Tool unless it says so.
A trigger also carries the world effects every gathering trigger does (`stamina`, `depletesNode`, `forceEventId`).
With a trigger and an enabled item row, the attempt draws its face before any row is thrown: a prompted attempt's answered face as is, otherwise one d100 roll, which the item rows then read, so no face is drawn twice.
With no enabled item row no face is drawn and no trigger fires; with no trigger the attempt draws and records exactly as it does without the list.
The fired triggers' points are summed and clamped to -100 to 100, and each item row whose `finalDropRate` is above 0 drops when `effectiveRoll + points >= 101 - finalDropRate` and records them as `dropChanceShift`.
A 0% row is not shifted: it drops, or not, and records exactly as it would with no trigger.
The points are added to the chance whatever the system's Modifier mode, which governs only character and condition modifiers.
A row's listed chance and the task's "at least one find" chance do not count a trigger, since no trigger has fired before the roll.
The Journal shows a shifted row's effective roll with its points added, against its unchanged threshold.
Events, which roll their own d100 (requirement 3), and the failure rule (requirement 2a) read the face as rolled.
A fired `failure` trigger fails an attempt the failure rule did not already fail: its status is `failed`, every item row is recorded as not dropped, no item row reward is selected, the task's Failure set is awarded as in requirement 2a, and events still roll; the record keeps `failedBy = {rule: 'trigger', face}`, and the Journal says a trigger on this check failed the attempt on that face.
The check result of an attempt with a trigger is engine-evaluated and records `data.d100Face`, so under `checkDriven` authority a fired trigger with `breakTools` breaks the task's breakable Tools, and on a versioned run its world effects apply as on any gathering check.
The shift, forced failure and Tool breakage are check effects and also apply on a legacy unversioned run; world effects do not.
The face and `failedBy.rule` are public; which trigger fired is not, and a targeted run's item row shows its shift beside its throw, as it shows its modifier.
3. For every enabled composed event in the environment whose runtime condition gates are satisfied, resolve event character modifier references and matching condition modifiers, calculate `finalEventRate = round(clamp((foldedBase + additiveTotal) * multiplicativeFactor, 0, 100))` where `foldedBase = clamp(dropRate + environmentDropRateAdjustment, 0, 100)` is folded at compose time, using the same two-clamp additive-then-multiplicative-then-round aggregation (over both character and condition modifiers) as item rows, roll `d100`, add the event modifier, and drop the event when `effectiveRoll >= 101 - finalEventRate`.
Each event rolls its OWN `d100`, independent of every other event and of the attempt's item-row roll.
Events are environment hazards rather than part of the gathering check, and one shared roll would fire every matched event together on a high roll and none at all on a low one.
4. System Gathering Rules select rewards after item rows roll once rules are authored.
5. Reward `highestRankedDrop` awards the first dropped item row in authored row order.
6. Reward `allDrops` awards every dropped item row.
7. Reward `limitedDrops` awards the first `rewardLimit` dropped item rows in authored row order.
7a. `rarestDrop` for rewards awards the dropped item row with the lowest effective chance, the lower authored row order winning a tie.
7b. `limitedRarestDrops` for rewards awards the `rewardLimit` dropped item rows with the lowest effective chance, in authored row order.
8. System Gathering Rules select events after events roll once rules are authored.
9. Event `highestRankedDrop` keeps the first dropped event in composed event order after applying `eventOrder`; condition-blocked events are skipped before event rolling and selection.
10. Event `allDrops` keeps every dropped event.
11. Event `limitedDrops` keeps the first `eventLimit` dropped events in composed event order after applying `eventOrder`; condition-blocked events are skipped before event rolling and selection.
11a. `rarestDrop` for events keeps the dropped event with the lowest effective chance, the lower composed event order winning a tie.
11b. `limitedRarestDrops` for events keeps the `eventLimit` dropped events with the lowest effective chance, in composed event order.
Condition-blocked events are skipped before event rolling and selection in every mode.
12. Event policy `successWithEvent` reports a successful gathering outcome with event evidence when events drop.
13. Event policy `failureWithEvent` reports a failed gathering outcome with event evidence when events drop; it awards no selected reward row, and awards the task's Failure set as any failed d100 attempt does (requirement 2a).
14. Legacy `task.itemSelectionMode`, `environment.eventSelectionMode`, and `environment.eventPolicy` fields may be read only when a system has no authored `rules` object; authored system rules override them.
15. If no events are enabled or matched, the environment is mechanically safe even when danger tags are present.
16. Attempt history and player-facing output must redact d100 rows, events, provider diagnostics, and task identity when the environment is blind and the viewer is not allowed to inspect the underlying task.
17. D100 resolution must write roll, roll-side modifier, threshold-side modifier, selected item rows, selected events, condition snapshot, character modifier evidence, and event policy evidence where safe to reveal.
18. Timed d100 runs must snapshot the start-time task, events, conditions, character modifier library evidence, rules, mode, and gathering check so later configuration changes do not alter completion.
19. D100 resolution must preserve history-before-side-effects ordering.
20. Routed and Progressive remain valid Gathering Resolution Modes.
21. An interactive immediate d100 attempt — one whose run started with no time requirement — opens the roll prompt before its stage resolves.
The prompt is a versioned player check (`resolution-modes/spec.md` § Versioned Check Entitlement): it names the task, states the `1d100` it rolls, and offers the situational bonus and the roll mode.
It shows no target and no modifier, because every item row and every event is graded against its own threshold with its own roll-side modifier.
d100's check has no formula and no bonus setting, so its prompt always offers and permits the situational bonus.
When the answer is evaluated the active GM rolls the attempt's `1d100` and resolves the bonus once to a number: a plain number as typed, any other entry rolled against the actor's roll data, and a malformed entry `0`.
The stage then resolves with that face as the shared item-row roll, and adds that flat bonus to the item-row roll and to every event's own roll, so a positive bonus makes each event likelier as well as each item row.
The evaluation grades nothing itself: requirements 2 and 3 grade every row and event, and requirement 17 records the bonus inside the roll-side modifier.
Nothing resolves, spends or awards between the prompt opening and the answer.
A non-secret roll is handed back, subject to the post-commit entitlement recheck, for the requesting client to post, so a dice-animation module animates it.
An opaque blind attempt's check is a secret check (`data-models/spec.md`): its prompt is generic and names no formula, and its roll posts GM-private.
A bonus entered as anything other than a plain number posts its dice in the same message as the `1d100`, under the same visibility, and the message's flavor states the resolved bonus.
A dismissed prompt executes nothing: the run stays ready in the Journal with its start-time costs, and its ready action prompts again.
A caller that is not interactive settles the check without a prompt and with no bonus; nothing is posted from its client, while a secret check still posts GM-private.
22. A timed d100 run is not a player check: it opens no prompt at start or collection, completes manually or at world time as before, and applies no bonus.
Whether an attempt is immediate or timed is fixed when its run starts, so a later edit to the task's time requirement never adds a prompt to a started run or removes one.

## Natural Gathering Expressions

### Purpose

Allow supported system expressions to configure gathering checks, condition modifiers, stamina formulas, character modifiers, and per-row character modifier overrides without hardcoding system-specific logic in Fabricate core.

### Requirements

1. Expression fields must allow natural system roll/formula syntax with actor data references where the selected game system supports those data paths.
2. Expression evaluation runs the free-text expression through Foundry core (`new Roll(expression, actor.getRollData())`) with no system-specific branching, so a `dnd5e` and a `pf2e` actor each resolve against their own roll-data shape.
3. Expression evaluation uses the selected gathering actor as the primary actor context.
4. Expression fields support roll terms, not only static numeric expressions.
5. Fabricate core must not invent a parallel replacement formula language for the game system.
6. Visibility gates, gathering checks, the legacy Tool requirement, and character modifiers are formula-only: each carries a free-text `formula`/`expression` with no provider discriminator and no macro support.
Tool shared-prerequisite gates are the separate id-referencing contract defined above.
7. Diagnostics from invalid expressions, unsupported data paths, missing required fields, or malformed return values are GM-fix-required diagnostics, not normal player failure outcomes.
8. Player-facing UI must show safe failure/blocking copy for these diagnostics without exposing expression source or GM-only data to non-GM users.
9. Fabricate core must not hardcode game-system-specific actor paths for character modifiers.
Known system paths may be shipped only as editable opt-in preset data.

## Gathering Resource Nodes

### Purpose

Allow gathering tasks to represent resource-node availability independently from result quantity.

### Properties

```js
GatheringNodeConfig = {
  max?: number,
  current?: number,
  depletionTiming?: "onStart" | "onSuccess",
  respawn?: {
    policy: "manual" | "overTime" | "nonRegenerating",
    gainMode: "guaranteed" | "chance" | "expression" | "refill", // when policy is overTime
    gainAmount?: number,        // whole, above 1, used only by gainMode "guaranteed"; absent means 1
    intervalUnit: "minutes" | "hours" | "days" | "weeks", // day/week lengths are calendar-derived at runtime
    intervalAmount: number,
    chance?: number,            // 0..1, for gainMode "chance"
    amountExpression?: string,  // dice expression, for gainMode "expression"
    // legacy: nodes authored before the unit/amount schema may carry a raw
    // intervalSeconds instead; the runtime honours it until migrated.
    // A `nonRegenerating` pool normalizes to a bare `{ policy: "nonRegenerating" }`:
    // the gain/interval/chance/expression and respawn-timing fields are dropped
    // because a pool that never regrows needs none of them.
  },
}
```

### Requirements

1. A task may define maximum and current available node counts.
2. Available node count controls whether additional attempts may start; it does not directly define result quantity.
3. Result quantity remains governed by routed, progressive, or d100 task resolution and result/drop-row data.
4. A task with node gating and `availableCount <= 0` is blocked for non-GM start attempts unless a GM override is explicitly used.
5. Node availability is evaluated after environment/task visibility and before terminal resolution.
6. Node depletion occurs only after an attempt is accepted according to the configured depletion timing.
7. Supported depletion timing includes at least `onStart` and `onSuccess`.
Depletion timing selects WHEN in a run the single unit is consumed, not how many are consumed: a run consumes at most one unit regardless of how many times its outcome is committed.
A timed run commits twice — once when the wait starts and once when it matures — so `onStart` consumes at the start commit and `onSuccess` at the maturity commit; an immediate attempt has one commit and consumes there.
8. A non-GM sees no node count for an undiscovered blind task, only the environment's own active node's depletion, and sees the counts of a discovered task as a targeted task shows them.
9. GM users can inspect and manually adjust node availability.
10. A respawn policy may be `manual`, `overTime`, or `nonRegenerating`. `manual` means only a GM restock action changes available node count; `overTime` restores nodes once per elapsed world-time interval; `nonRegenerating` is a permanently depletable pool that never regrows over world time AND cannot be restocked, so once its `current` reaches 0 it is permanently exhausted (model a larger starting reserve with a bigger authored `max`, since `current` seeds to `max`).
Legacy pre-0.4.0 auto-respawn policies (`elapsedTime`, `probability`, `manualAndElapsedTime`) are mapped to `overTime` at read time (matching the 0.4.0 migration), so a world whose node data was never migrated still respawns instead of silently degrading to `manual`; the legacy `none` token and any unknown policy remain `manual` (NOT `nonRegenerating`).
11. An `overTime` policy selects one of four rules by `gainMode`, which the GM sees as Add nodes (`guaranteed`), Refill to full (`refill`), Dice expression (`expression`) and Chance to add one (`chance`).
`guaranteed` adds `gainAmount` nodes per elapsed interval, capped at `max`, and an amount above `max` fills the pool.
`refill` fills the pool to `max` once at least one whole interval has elapsed.
Neither rolls anything nor changes the persisted roll.
`expression` rolls a dice expression per elapsed interval, up to the pool's room, and adds the rolled totals; `chance` adds one node per interval whose roll hits a configured 0..1 probability, persisted as a roll.
`gainAmount` is read as a whole number of at least 1, fractions rounded down and anything unreadable read as 1, and is stored only above 1.
It is kept when another rule is chosen, as `chance` and `amountExpression` are, and only `guaranteed` reads it.
12. The respawn interval is authored as `intervalUnit` (`minutes` | `hours` | `days` | `weeks`) + `intervalAmount`.
A unit of `days` or `weeks` resolves its length from the active Foundry world calendar (`game.time.calendar`) at runtime so it tracks custom calendars; `minutes`/`hours` are fixed (60s/3600s); with no calendar the lengths fall back to 86400s/604800s.
Nodes authored before this schema may persist a raw `intervalSeconds`, which the runtime honours until a migration rewrites it to unit+amount.
13. `chance`-mode respawn persists the evaluated roll/outcome so repeated listing refreshes do not reroll the same interval.
14. Respawn advances its `lastEvaluatedWorldTime` anchor by every whole elapsed interval under each rule, `refill` included, even when fewer were needed to fill the pool, so a same-tick refresh never re-applies and the fractional remainder accrues toward the next interval.
That anchor is an accrual anchor (see "World-Time Anchors and Rewind Policy") and is monotonic non-decreasing: a backward world-time delta leaves it untouched and writes no node state at all, so a rewind neither reduces a node count nor re-anchors the pool, and the anchor may legitimately sit ahead of the current world time.
Because the backward branch performs no write, the library-config reconciliation that rides along on a write — including the clamp of a stored `current` down to the library `max` — does not run on a rewind either.
This applies identically to a per-environment pool and to an interactable's OWN independent pool, which share the same respawn arithmetic, apart from the two rules item 26 names.
A pool carrying no anchor — a missing value or a persisted `null` — is seeded at the current world time on its first evaluation, granting no backlog, and accrues normally from that instant.
15. Respawn evaluation is deterministic from persisted state once evaluated.
16. Respawn must not exceed the task's configured maximum node count unless a GM override explicitly changes the maximum or applies an overstock action.
17. Respawn and restock events should be visible in GM logs or audit-style UI where practical.
18. Player-facing UI should show availability and next respawn hints only when those hints do not violate hidden/blind environment rules.
19. A per-environment node runtime entry persists only STATE — the current count, a GM-overridable `max`, and the respawn timers (anchor/roll).
The respawn CONFIG (policy, gain mode, interval, depletion timing) is sourced from the current library task at evaluation time and is never frozen at first depletion, so editing a task's respawn config takes effect in every environment, including pools already depleted to zero.
20. All resource-node mechanics (availability gating, depletion, and respawn) apply only when the owning crafting system's economy `nodes.enabled` flag is set (see "Gathering Economy and Stamina").
When `nodes.enabled` is false, per-task node configuration is inert and node pools are neither enforced nor respawned, regardless of per-task `nodes` data.
The per-task node mechanics above are otherwise unchanged.
21. A `nonRegenerating` pool is skipped by the world-time respawn pass exactly like `manual` (the pass only advances `overTime` pools), so it never regrows over world time; and a GM restock action is a no-op for it — the restock API returns the pool unchanged without writing state or firing the restock event — so an exhausted `nonRegenerating` pool stays at 0 permanently.
A `nonRegenerating` node config normalizes to a bare `{ policy: "nonRegenerating" }`: the respawn-timing/gain fields (`gainMode`, `gainAmount`, `intervalUnit`/`intervalAmount`/`intervalSeconds`, `chance`, `amountExpression`, and the `lastEvaluatedWorldTime`/`nextEvaluationWorldTime`/`lastRoll` timing fields) are never persisted for it, since a pool that never regrows needs none of them.
A `nonRegenerating` Node Pool Default is bare in the same way.
22. A permanently-exhausted `nonRegenerating` pool (`current <= 0`) blocks non-GM start attempts like any depleted pool, but surfaces a distinct *exhausted* state (a derived player-safe flag and a dedicated blocked reason/copy) rather than the "depleted — replenishes over time" copy, since it will never come back.
23. Because a `nonRegenerating` pool can never be restocked, the GM admin UI REMOVES (does not merely disable) the restock/step controls for it and shows a read-only `current / max` count with a permanence hint; the regenerating policies keep the step controls.
24. Environment node runtime state is world-scoped shared state that a non-GM client cannot write, so an accepted depletion from a player is applied by the active GM rather than by the acting client.
The applier recomputes the single unit from its own stored state instead of accepting a node count from the requesting client, so concurrent gatherers are additive rather than last-write-wins, and a forged request can consume at most one unit of the pool it names.
A client that did not apply the write must not report the resulting count as authoritative, since its own view can be stale.
Where no GM is connected to apply it, the depletion is reported as unapplied rather than silently dropped.
The player-facing detail UI surfaces a permanence line ("This resource will not replenish.") for a `nonRegenerating` pool BEFORE exhaustion (scarcity messaging while `current > 0`), and the exhausted permanence copy ("Exhausted — this resource will not replenish.") at `current <= 0`, kept visually distinct from the regenerating "depleted — replenishes over time" treatment and carrying no respawn ETA.
Neither line repeats the node count, which is already shown on the available-nodes line.
The rich-state listing payload exposes a player-safe `nonRegenerating` policy flag (no extra counts beyond the existing current/max) to drive this copy.
25. Every node-state write on one client — depletion, restock, respawn and a GM edit of an interactable's own pool — is one turn in the queue of the document that holds the pool: the environment store's single queue for an environment pool, and one queue per behaviour for an unlinked interactable's own pool.
The turn reads the pool as stored inside itself and writes the change in one document update.
A respawn rolls its amounts before its turn, one per elapsed interval up to the pool's room, then applies them to the pool as stored, so a depletion that lands during the roll is kept.
If that depletion left the pool more room, the shortfall is rolled outside the turn and the turn runs once more; a full pool rolls nothing.
A depletion reports the remaining count and units consumed as stored, so two overlapping depletions report distinct counts.
A depletion that writes nothing reports no units consumed, and its count is not authoritative.
The respawn, restock and condition hooks fire after the write, and a condition change for an environment that is gone writes nothing and fires no hook.
Two clients are not ordered by these queues.
Only the active GM depletes a pool, so the `gatheringNodeDeplete` socket action is retired: the active GM applies none and warns about each sender at most once a minute.
An interactable behaviour update from a non-GM sender, which only an older tab's start sends, is refused the same way, so no player's copy of a pool can set back its count or Pool Write Key.
26. The `refill` rule and a stored `gainAmount` are lossless forward and lossy backward.
An older build turns `refill` into one node per interval and drops `gainAmount` the next time it saves gathering config or a canvas pool, and a return to this build does not restore them.
An interactable's own pool takes neither new rule: it reads `refill` as one node per interval and ignores `gainAmount`, and every canvas reader and writer stores it that way.
While `nodes.enabled` is false the world-time pass skips the system and its anchors stay where they were, so the first tick after nodes are switched on again grants every interval that elapsed while they were off.
A system's Node Pool Defaults are copied into a task once, when a GM adds the task's pool, so changing them changes no task and no pool, while a task's own respawn rule reaches every environment pool live.
A future migration of respawn data must also cover `economy.nodes.defaults` and canvas pools, which `respawnTraversal.js` walks neither of.
27. A failed attempt's node use follows its system's `failureDepletesNode` (Gathering Economy and Stamina, Requirement 15).
With it on, an `onStart` task keeps the unit it took at start, and a blind `onStart` task takes its unit at maturity.
With it off, an `onStart` task gets its start unit back, and a blind `onStart` task takes none and releases its reservation.
An `onSuccess` task never takes a unit for a failed attempt.
A returned unit never lifts the pool above its current maximum.
A fired gathering trigger with `depletesNode` overrides these: the attempt keeps the unit its start took, or takes one at its terminal commit when its start took none, so it uses exactly one unit whatever its timing, at any resolved status.
An opaque blind run takes that unit under its blind record's `nodeWriteKey`, and the effect follows the nodes switch when the run ends: with nodes off then, it does nothing.

## Gathering Attempt Limits (removed)

> Removed by the gathering-attempt-limitation change.
The per-scope attempt-count
> limiter (`GatheringAttemptLimitConfig`, `task.attemptLimit`, and its recharge)
> was scaffolded but never enforced and has been deleted.
Pacing is provided by
> the per-system economy limitation toggles (`stamina.enabled` / `nodes.enabled`)
> instead.
The original
> requirements are retained below for historical context only and are no longer
> normative.

### Purpose

Allow gathering tasks to limit accepted attempts separately from node availability.

### Properties

```js
GatheringAttemptLimitConfig = {
  scope: "actor" | "environment" | "task" | "user" | "global",
  maxAttempts: number,
  windowSeconds?: number,
  rechargePolicy?: "manual" | "elapsedTime" | "probability" | "manualAndElapsedTime" | "none",
  rechargeChance?: number,
}
```

### Requirements

1. A task may define a maximum number of accepted attempts per actor, per environment, per task, per user, or globally, as selected by GM configuration.
2. A task may define an attempt-limit time window such as per hour, per day, per rest period, or a custom world-time duration.
3. A task may define probabilistic attempt recharge triggered by elapsed world time.
4. A task may define manual GM recharge of attempts.
5. A task may define both manual and elapsed/probabilistic recharge.
6. Attempt limits are evaluated after visibility and access guards but before stamina spend, node depletion, provider execution, terminal history, or result creation.
7. Probabilistic attempt recharge persists evaluated recharge outcomes so repeated UI refreshes do not reroll the same recharge interval.
8. Attempt-limit counters and recharge state are scoped according to the configured limit scope.
9. GM users can inspect and manually adjust attempt counters and recharge state.
10. Player-facing UI should show remaining attempts or generic exhausted/recharging copy when doing so does not violate blind or hidden-task rules.
11. Attempt limits do not replace node availability.
A task may have node limits, attempt limits, both, or neither.

## Gathering Economy and Stamina

### Purpose

Allow crafting systems with gathering enabled to independently toggle two pacing limitations — actor-scoped stamina and finite resource nodes — and to optionally combine them.

### Properties

```js
// Stored per crafting system at gatheringConfig.systems[systemId].economy.
// Two independent boolean toggles select the limitation models; there is no
// single mutually-exclusive `mode` field.
GatheringEconomyConfig = {
  resolutionMode?: "d100" | "progressive" | "routed", // retired: the 1.38.0 election and every economy write delete it
  stamina: {
    enabled: boolean,                   // actor stamina limitation toggle
    max: string,                        // expression template (number or formula), blank ⇒ start full at max
    start: string,                      // expression template; blank ⇒ start at max
    regen: {
      policy: "none" | "overTime",        // "overTime" = regenerate once per elapsed world-time interval
      unit: "minutes" | "hours" | "days" | "weeks", // day/week lengths are calendar-derived at runtime
      amount: string,                   // expression: plain number or character-referencing formula, per unit
      lastRoll: object | null,          // persisted evaluated regen roll
    },
  },
  nodes: {
    enabled: boolean,                   // resource-node limitation toggle
    defaults?: {                        // Node Pool Defaults, copied into a task's new pool
      max: number,                      // whole, at least 1
      depletionTiming: "onStart" | "onSuccess",
      respawn: GatheringNodeConfig.respawn, // authoring fields only; no anchor or roll
    },
  },
}
```

### Requirements

1. The stamina and resource-node limitations are each toggled independently per crafting system via `stamina.enabled` and `nodes.enabled`; there is no single mutually-exclusive limitation mode.
A system may also store Node Pool Defaults in `nodes.defaults`, which every economy write keeps unless it names them, `null` clearing them, and which are read with each missing or unreadable field taking its built-in value of 1 node, used on start, restocked by the GM.
2. When neither toggle is enabled, no limitation applies (legacy behaviour); timed attempts via `timeRequirement` remain available regardless of either toggle and are orthogonal to the limitation toggles.
3. Task availability/depletion/respawn is the resource-node limitation model; node enforcement applies only when `nodes.enabled` is set.
4. Actor stamina spend/regeneration is the stamina limitation model; stamina enforcement applies only when `stamina.enabled` is set.
5. A task's stamina cost may be adjusted per actor by character-modifier references resolved against the per-system character modifier library, floored at zero.
Character-modifier stamina adjustments are always applied additively (the signed contribution is summed onto the base cost) regardless of the system `rules.dropModifierMode`; multiplicative mode applies only to drop and event rates.
6. The two toggles independently show or hide their own GM authoring controls: each limit has a card on the Economy tab with its own switch, and the card's settings show only while its switch is on; both cards' settings show together when both are on, and neither shows when both are off, when each card says what the limit does while off and keeps its settings and pools.
No single "selected mode" decides which controls are primary or hidden.
7. When both toggles are enabled, both limitations apply simultaneously: at start both gates are evaluated, and one accepted attempt both depletes the node pool and spends the actor's stamina (in that order).
This is the anti-dogpiling combination — finite resource nodes cap total pulls regardless of how much collective stamina the party has, until the nodes respawn over world time.
8. Read-time legacy compatibility: an economy block that still carries a legacy `mode` string maps it to the toggles ONLY when neither the `stamina.enabled` nor the `nodes.enabled` KEY is present (`stamina → stamina.enabled`, `nodes → nodes.enabled`, `none`/absent → both false).
When either flag key is present it wins over `mode`, so a stale `mode` can never resurrect a toggle that has been explicitly disabled.
This keeps an un-migrated world behaving identically on every read.
9. A back-compat accessor (`economyMode`) derives a string from the two toggles for external/API consumers and may return `'both'` (both enabled), `'stamina'`, `'nodes'`, or `'none'`; no internal enforcement relies on it.
10. Migration history: a 0.3.0 migration removed the legacy per-environment `economyMode` field and the unused per-task `attemptLimit`, mapping a non-`time` legacy value onto a system-level `mode` (`hybrid → stamina`).
A 0.8.0 migration then rewrites that legacy `mode` into the two toggles (`stamina.enabled = mode === 'stamina'`, `nodes.enabled = mode === 'nodes'`) and drops `mode`; it is pure, idempotent, and leaves already-toggle-shaped economies untouched.
A 1.2.0 migration unifies the stamina-regen policy name, rewriting persisted `economy.stamina.regen.policy: "elapsedTime"` → `"overTime"` (matching the node-respawn term); it is pure, idempotent, by-reference, and leaves already-`overTime` or regen-less economies untouched.
Existing gathering systems without either toggle behave as no-limit.
11. Gathering stamina is optional and actor-scoped.
12. When stamina is enabled, a gathering task may define a stamina cost.
13. A start attempt is blocked if the selected actor lacks the required stamina and no GM override is used.
14. Stamina spend occurs only after start guards pass.
An accepted gathering attempt spends its stamina cost exactly once, at its start commit.
A later commit of the same run, at maturity or at terminal resolution, spends none, and the run keeps the start commit's stamina evidence.
A failed attempt may then get part of that charge back, and a fired trigger may return it or charge more, by Requirement 15.
15. What a failed attempt still spends is set on the system's gathering check and read from the check its run started with: `failureStamina` (`full`, `half` or `none`) and `failureDepletesNode` (a boolean).
An absent or invalid field reads as its default, `full` and `true`, so a run started before the fields existed keeps its charge and its node loss.
The policy reaches every attempt whose final status is `failed`, whether a roll, an event or a breaking tool ended it, and never a success, a cancellation, invalid-run cleanup, a misconfigured task or a legacy run.
`full` returns nothing, `half` returns the charge less its larger half (`charged − ceil(charged / 2)`), and `none` returns the whole charge.
The charge is what left the pool at start (`charged`), which a short pool can make less than the task's cost (`spent`).
A refund goes back to the pool that was charged and never lifts it above its current maximum.
`failureResultPolicy` decides what a failed attempt produces; these two fields decide what it spends.
A gathering trigger's `stamina` effect then changes what any resolved versioned attempt spends, success or failure, read from the triggers its run started with on the final check result.
`refundAll` returns the whole charge, and `change` amounts from every fired trigger add up, a positive amount spending more.
The attempt's terminal settlement is the base return, the whole charge under `refundAll` and otherwise the failure refund, less the summed change, and never returns more than the charge.
An extra charge stops at an empty pool.
With stamina off, a task cost of 0 or a pool with no maximum, the start charges nothing and no trigger moves the pool; the stored effects stay.
Switching stamina off after the start does not change what a started run settles.
16. A crafting system lets the GM choose whether stamina regenerates over time, regenerates from explicit rest/provider events, is manual-only, or uses a hybrid of manual and automatic regeneration.
17. Manual-only stamina means stamina changes only through explicit GM adjustment, approved API calls, or provider events configured by the GM.
18. Automatic over-world-time regeneration (`regen.policy: "overTime"`) defines an interval and amount, or a provider expression/macro that calculates amount from actor and world-time context. `overTime` is the single term naming "advance one step per elapsed world-time interval" across both economy features — it matches the resource-node respawn policy of the same name (Resource Node section, Requirement 10).
Legacy persisted `regen.policy: "elapsedTime"` is mapped to `"overTime"` at read time (matching the 1.2.0 migration), so a world whose stamina data was never migrated keeps regenerating instead of silently degrading to `"none"`; an unknown policy falls back to `"none"`.
18a.
The regeneration interval `unit` of `days` or `weeks` resolves its length from the active Foundry world calendar (`game.time.calendar`) so it tracks custom (non-24h-day / non-7-day-week) calendars; `minutes` (60s) and `hours` (3600s) are fixed.
With no calendar configured the lengths fall back to 86400s (day) and 604800s (week), reproducing the pre-calendar behaviour.
The interval length is resolved per evaluation so a mid-session calendar change is honoured.
19. Rest/provider-event regeneration identifies the provider event or hook contract that grants stamina.
20. GMs can manually set current stamina for an actor when they have permission to manage that actor's gathering state.
21. A persisted stamina pool exposes a `maxReadOnly` boolean rather than an ownership enum.
GMs can manually set or override maximum stamina for a writable pool (`maxReadOnly: false`).
A pool with `maxReadOnly: true` locks `max` after seed, so a later GM edit cannot change the maximum (only the current value and override).
A legacy pool persisted under the former `provider: "external"` value reads back as `maxReadOnly: true` at read time, and that lock is preserved on the next write.
22. System-specific stamina formulas are provider-driven or configured; Fabricate core does not hardcode system-specific resource paths.
23. Actor stamina state may be stored in Fabricate actor flags when no external provider owns stamina.
24. Actor stamina display includes current and maximum values when known.
25. Stamina history should record enough evidence for players and GMs to understand spend, manual adjustment, and regeneration events.
26. The economy block's `resolutionMode` is retired: the `1.38.0` election deletes it, the economy read and the `economyUpdated` hook never report it, and every economy write drops it.
It is not part of the player gathering listing payload and nothing reads it.
Straight or Simple, d100 and routed resolution execute through distinct result sources; progressive retains its separate accumulated-budget runtime contract.
27. A stamina pool persists a `lastRegenWorldTime` accrual anchor (see "World-Time Anchors and Rewind Policy") recording the instant up to which regeneration has already been granted.
A backward world-time delta leaves that anchor untouched and writes no actor state at all, so rewinding refunds no spent stamina, grants no regeneration, and mints none on the way forward again.
A rewind never settles a failure refund either, which only a final `failed` status does.
A pool materialized without an anchor — for example by a GM `setGatheringStamina` on an actor with no prior pool, which persists no `lastRegenWorldTime` key — is seeded at the current world time on its first evaluation and regenerates normally thereafter.
28. Every change to an actor's `gatheringState` on one client — a stamina seed, set, adjustment, spend or regeneration, and a task reveal or its removal — is one partial flag update in that actor's write queue.
The turn reads the state inside itself and writes only the pool or reveal it changes, deleting a retired pool key (`maxOverride` when cleared, the legacy `provider`) in the same update, and rebuilding `history` from fresh state as one whole list.
A system id containing a dot, which Foundry splits into nested keys, is written as before without the deletion, and logs one warning per id.
Two clients are not ordered by this queue, and a write from a second client can still replace a pool, though it no longer replaces the whole flag.

## Gathering Terminal Settlement and Pool Write Keys

### Purpose

Make the stamina and node a versioned gathering attempt spends one keyed write each, so a reread of the pool tells whether that write landed, and recovery settles each of those writes exactly once after a crash where its pool proves it.
Every other effect a crash interrupts still needs the GM.

### Properties

```js
// On each stamina pool (flags.fabricate.gatheringState.stamina[systemId]) and each node pool
// (environment.nodeRuntime[taskId], or an unlinked interactable's own node).
PoolWriteKeyFields = {
  poolWriteSeq?: number,    // count of keyed writes the pool has taken; absent reads as 0
  poolWriteKey?: string,    // the latest keyed write's key
  poolWriteChange?: number, // the signed amount that write really moved
}

// The planned value of a versioned run's `economy` effect.
EconomyPlan = {
  phase: "immediate" | "waitingStart" | "timedMaturity",
  stamina: { systemId: string, cost: number, base: number, seq: number } | null,
  node: { scope: "environment" | "interactable", environmentId, taskId, interactableRef, units: 1, seq: number } | null,
  startStamina?: { spent: number, base: number, charged: number } | null, // a clear terminal: the stamina its start charged
  startNode?: { taskId, scope, consumed: number, remaining: number, authoritative: boolean } | null, // a clear terminal: the node its start took
}
```

### Requirements

1. A versioned start runs `consume` first, planned only when its task has Consumed Requirements, then `blind` when opaque, then `economy`, which takes the node and then the stamina.
A versioned terminal runs `economy`, `refund` (seam `refundGatheringStamina`), `nodeRestore` (seam `restoreGatheringNode`) and then `results` and the effects after it.
`refund` is the attempt's terminal stamina settlement, signed, so a negative amount charges more, and is planned only when it is not zero; `nodeRestore` is planned only when its amount is above zero.
An immediate run settles its stamina and node at its terminal commit, and a timed run at maturity.
2. The stamina cost and node unit are resolved before the run's journal is written and recorded in the `economy` effect's `planned`, with the write sequence each pool held then.
The start charges the cost its gate already checked, so a rolled modifier cannot check one cost and charge another.
A refund plans `{ systemId, amount, seq }` and a node restore plans the pool, its `units` and its `seq`, both from the run's start receipt and the policy in its start snapshot.
A fired trigger's effects are evaluated once, after the outcome and before this plan, and the plan carries only their sum, so neither the run, its check result nor any response names a fired trigger.
3. A keyed write moves a pool by its planned amount and writes `poolWriteSeq` one higher, its key as `poolWriteKey` and what it moved as `poolWriteChange`, in the same document update as the value.
A keyed environment write needs a GM who may change world settings; an assistant GM without that right gets a rejected effect, not a lost one.
4. A pool answers for a keyed write by its three fields: its key equal to ours means applied, with `poolWriteChange` as the receipt; its sequence unchanged since the plan means not applied; anything else, or a pool that is gone, is undetermined.
On the live path only a rejected keyed write to an interactable's own pool is re-read (requirement 6); an effect a crash interrupts is settled by recovery (requirement 12), and an undetermined one stays recovery-required.
An environment with no stored pool for the task holds an unwritten pool at sequence 0, which a keyed write starts from the library config.
5. Every other writer leaves the three fields as stored: regeneration, seeding including a forced reset, a GM set or adjust, respawn, restock, a scoped-node edit, a draft count save, a condition change and an import over an existing environment.
They only move the value, and a keyed write applies its change to the value it reads in its own turn, so the sequence answers one question: has any keyed write landed since the plan.
The environment store carries each pool's stored fields onto every write that is not a keyed patch, so a stale whole-list save keeps them with the value it restores.
Unknown fields of a stored node pool also survive every writer that keeps the pool.
6. A keyed write to an unlinked interactable's own pool goes through a strict behaviour update that rejects on any failure.
A rejected keyed write re-reads its pool once: our key there means it landed, and anything else leaves the effect for recovery, with no automatic retry.
7. An opaque-blind run's node is taken at maturity under a random `nodeWriteKey` held in its GM-only blind record, with the planned move recorded there just before the terminal record is written, so the actor-readable journal never names the pool and no setting holds the operation id beside a task id.
8. Run responses and presenters never hand a player a pool's key fields or a planned pool.
The actor's own flags still reach its owner as Foundry syncs them, with its stamina pool's key fields and a clear run's stored plan; neither is secret, and an opaque-blind run's stored journal names no node.
Run responses keep only each pool plan's amount, which may be negative, and an opaque run's journal also drops the node restore, since a returned unit is never stated.
Chat shows the net stamina an attempt cost, `charged − refundedAmount + extraCharged`, or `spent` on older evidence, including 0.
9. The economy receipt's stamina evidence keeps `spent`, the task's cost, and adds `charged`, what left the pool; the refund's receipt is `{ refundedAmount }`, what came back, plus `extraCharged` when the settlement took more.
A clear run's terminal plan records its start's stamina evidence as `startStamina`, since the terminal journal replaces the start's, so a recovered terminal receipt equals the live one.
A finished run records the node its start took the same way, as `startNode` in the plan and the receipt, null when the start took none.
A run seen blind or started blind records neither, so its receipt stays `{ applied: true }`; a run that started blind stays blind whoever finishes it and however its place has changed since.
A run Fabricate cancels for a missing reference commits no economy, so its closing plan's reservation release records its start's stamina and node as `startStamina` and `startNode`, under the same rule.
Invalid-run cleanup of a run whose start consumed items does the same; a cleanup of a run whose start consumed nothing leaves no history entry to record it on.
A Progressive award report lists its steps in the order the total spent them, as `resolutionMeta.steps`, each with its result id and component id.
A blind or blind-started attempt's report lists none.
10. Correctness rests on the world-wide claim, which runs one command at a time, and on the key landing with its value; it never rests on the active-GM election or on a client's write queue.
`activeGM` is each client's own view, and two tabs of one GM both count.
Two tabs can both regenerate or respawn a pool, which can lose an update but never doubles a keyed effect.
A GM change made from another client can overwrite a concurrent pool change, since changes from a second client are not queued behind pool effects.
A player's listing can seed a stamina pool before the GM's charge reads it, and a charge on a pool that does not yet exist starts from the seeded one.
Awards, consumed items, tool wear, macros and chat have no keyed write, so a crash during them still needs the GM, and invalid-run cleanup keeps its behaviour, which departs from the epic's "settles through the same journal", except for a run whose start consumed items (§Gathering Consumed Requirements).
11. Pool Write Key fields are never exported: an export empties `nodeRuntime`, and stamina lives on actors.
12. Recovery runs on the GM holding the run claim, at boot reconstruction and when a retained claim is reconciled, before the gathering run manager marks a journal, in the same operation or orphan scope.
Boot reconstruction is a load that finds no claim held, since a retained claim waits for the GM's release.
Recovery checks the claim is still held before each pool write and each journal write, and once it is lost writes nothing more for that run or any later one, and the gathering run manager marks no journal in that pass.
For each current-contract run whose journal stopped with an effect applying, it settles `economy`, `refund` and `nodeRestore` from that effect on, in order, each under its own key and planned amount, and records each receipt.
Recovery never evaluates a trigger: a signed refund is replayed from its planned amount and records the receipt the live path records.
An applied key writes nothing, an unchanged sequence applies the planned move once, and anything else leaves the run `recoveryRequired`, as does a pool that is gone or an opaque run whose blind record is gone.
When only these effects remained it commits the run with `recovered: true`, so the run carries on as an ordinary committed one.
When any other effect remains, such as `consume`, `blind`, `results`, tool wear, macros or chat, it writes `recoveryRequired` and never runs that effect.
Recovery never replays the original request, and an opaque run's recovered receipts name no task and no node.
A run that recovery cannot settle, or a recovery that fails before its runs, logs a console warning with the run id and error code, and the run manager still marks what remains.
13. A journal write that would begin an effect and fails leaves the run `recoveryRequired`, with every effect before it recorded and that effect and the rest still planned, since an effect never begun is neither replayed nor recovered.
On an opaque blind run the failure names no effect.

## Gathering Consumed Requirements

### Purpose

Let a gathering task use up items on each attempt, such as bait, paid from the Component Sources, which always include the gatherer, searched first, spent once at the start and never returned.

### Properties

```js
GatheringTask.consumedRequirements?: [{
  id: string, // "consumed-<n>", in authored order
  options: [{ quantity: number, match: ComponentMatch | TagsMatch | EssenceMatch }],
}]

// A run whose start consumed items.
GatheringRun.componentSourceActorUuids?: string[] // the gatherer first, then each Component Source
GatheringRun.economyEvidence.consumed?: { items: ConsumedIngredientRef[] } | { count: number }
```

### Requirements

1. A task may hold `consumedRequirements`, Ingredient Groups whose options match a component, a tag set or an essence total, and absence means the task consumes nothing.
Every task projection keeps the field only when a group is left, so a task without one is stored and read exactly as before.
The normalizer drops currency, item-uuid and All-of options, incomplete matches, quantities below 1 and groups left empty; an essence option's quantity is 1 and its `amount` is the total.
2. The Component Sources pay, each actor once: the gatherer first and always, then each source named at the start.
The start command refuses, for any sender, a named source that is missing or lies in a compendium, and only then checks that the sender owns every source; an unlinked token's actor is a source like any other, and without any named the gatherer alone pays.
Tools stay the gatherer's own: every item the gatherer holds that a required Tool or any member of an any-one-of group matches is never consumed, whichever one the start uses, while a companion's copy of a Tool may be.
In a blind place, only the gatherer's own items pay for a task the player cannot read by name, whatever sources the start names: a blind draw, for any viewer, and a task the player starts by id that the actor has not revealed.
A task the player reads by name, a clear one or one discovered in a blind place, takes the sources as any other does.
3. The option each group uses is the one crafting's ingredient assignment picks: authored order, unless a later option is needed so every group is covered.
An essence total draws across carriers, and a tag option with `tagMatch: "all"` needs one item carrying every tag.
4. The listing checks the gatherer and the Component Sources its request names (the gatherer alone until a request names any, and for an opaque blind row), and blocks a task they cannot cover with `CONSUMED_BLOCKED`, so the blind draw under `attemptableOnly`, which checks the gatherer alone, passes it over.
A blind place's own answer, its `attemptable` and the reasons its Attempt names, checks the gatherer alone for every viewer, as the draw it starts does, while each row a viewer reads by name keeps its sources, as a start by id takes them.
The player's request names crafting's Component Sources; the listing leaves out a source the viewer cannot select, as crafting's listing does, while the start refuses it.
A clear or discovered task row that consumes items carries `consumes`, its groups as a player reads them, and the listing carries `consumesItems`, whether any row does; an opaque blind row carries neither.
Groups read as the locale's "and" list of each group's options in its "or" list; among several groups, a group with a choice reads "any one of {options}" and follows the groups without one, so a choice cannot be read as spanning the groups.
5. A start of such a task without `lifecycleVersion` is refused with `LIFECYCLE_VERSION_REQUIRED` before anything is spent.
6. A start the sources cannot cover is refused with `CONSUMED_BLOCKED` and spends nothing.
Its data is `{ taskId, items, missing: [{ groupId, have, need, label }], allShort }`, where `label` names the group's options in the locale's "or" list, `items` reads the short groups as `consumes` reads groups, and `allShort` says whether they are every group; an opaque blind task's refusal carries the code without data.
7. The items are consumed once, by the start's first effect `consume` (kind `consumeIngredients`), for immediate and timed runs alike, and are not checked again at completion.
Before any write the effect checks each Item holds the summed quantity planned from it; a shortfall is a Definite Effect Refusal, which clears the run in one write, spends nothing and answers `CONSUMED_BLOCKED`.
The clear is tried twice, and a run that still will not clear is left `recoveryRequired` for the GM while the start still answers `CONSUMED_BLOCKED`.
A failure after the first write leaves the run `recoveryRequired` with its confirmed receipts, which on an opaque blind run are their count alone, `{ count, uncertain: true }`, from the first write on.
8. The run records its sources as `componentSourceActorUuids` and what its start consumes under `economyEvidence.consumed`, which its history entry keeps.
A player's run of a task only the gatherer pays for records `{ count }` only, in its run and in its journal, and no sources, not even their number: this is intended, as the count of actors who paid could narrow the hidden task.
9. Nothing consumed is returned by a failed roll, a fired trigger, the failure-cost policy, a cancel or invalid-run cleanup, and editing the task does not change what a run consumed.
Invalid-run cleanup of a run that consumed items, as for every versioned run (§ Completion Flow step 3), writes a `cancelled` history entry, its journal intent `cleared` for reason `misconfigured`, in place of clearing the run.
The Journal says of that entry that Fabricate closed it because it was unable to finish and that nobody cancelled it, never the copy of a player's cancel.
10. A consumed reference to a component or essence that no longer exists stays on the task and is never covered, so the task stays blocked with `CONSUMED_BLOCKED` until the GM fixes it.
A component's "Required by" lists every task that consumes it, and a copy-mode import remaps the component and essence ids of each option.

## World-Time Anchors and Rewind Policy

### Purpose

Define how gathering state anchored to world time behaves when world time moves backward, so that a rewind can neither re-grant an entitlement nor re-impose a restriction that was already resolved in the discarded timeline.

### Requirements

1. Gathering state anchored to world time belongs to one of three families — accrual anchor, restriction anchor, or commitment deadline — classified by what the anchor RECORDS rather than by which subsystem owns it.
Any new time-anchored gathering field must be classified into one of these families explicitly when it is introduced, so the rules cannot drift apart per field.
2. The governing principle behind the three families is that a rewind must neither re-grant an entitlement nor re-impose a restriction resolved in the discarded timeline, while a commitment still in flight is simply not yet due.
3. An accrual anchor is a high-water mark of entitlement already granted.
A resource-node pool's `respawn.lastEvaluatedWorldTime` and an actor stamina pool's `lastRegenWorldTime` are accrual anchors.
4. An accrual anchor is monotonic non-decreasing.
A world-time delta that runs backward, or that does not move the anchor's own clock forward at all, leaves it untouched and performs no persisted write for that resource, because moving it back would re-grant every interval between the rewound instant and the anchor once world time runs forward again.
5. An accrual anchor may therefore legitimately sit ahead of the current world time.
That is a valid state rather than corruption, and every consumer must tolerate it: the resource accrues nothing until world time passes the anchor again, at which point it resumes normally.
6. An ABSENT accrual anchor is seeded, not frozen.
A pool whose anchor is missing or persisted as `null` is anchored at the current world time on its first evaluation, granting no backlog, and accrues normally from that instant onward.
Seeding is distinct from re-anchoring: it establishes an anchor that never existed, rather than moving an existing one backward.
7. A restriction anchor measures a penalty running FROM a recorded instant, such as an interactable's cooldown `lastUsedWorldTime`.
A restriction anchor that sits ahead of the current world time is measuring a penalty imposed in a discarded timeline, so the rule for this family is the inverse of the accrual rule: clamp it forward to the current world time rather than leave it to re-impose itself.
The cooldown clamp is specified here for taxonomy completeness and is tracked separately; it is not applied by the accrual-anchor behaviour described above.
8. A commitment deadline records an absolute maturity instant for work already in flight, and its classification implies no adjustment for a world-time move in either direction, since a rewound world genuinely has not reached that instant yet.
This family exists for completeness of the taxonomy only.
A gathering run's `timeGate.availableAt` is named here purely as an illustrative contrast; it is normatively specified in `openspec/specs/recipes-and-steps/spec.md` and `openspec/specs/data-models/spec.md`, and this section asserts no rule over it.
9. A field that merely RECORDS when something happened is not an anchor at all and sits outside the taxonomy.
`startedAtWorldTime`, `completedAtWorldTime`, `updatedAtWorldTime`, and the world time stamped onto a history event are records: nothing is gated on them, a world-time move never adjusts them, and they may legitimately read as later than the current world time.
10. Rewinding world time is not an undo of what happened in the rewound interval.
Spent stamina is not refunded, consumed nodes are not restored, attempts completed inside the interval are not reversed, and tools broken inside it are not repaired.
11. Because a backward tick writes nothing, a rewind also emits no respawn or regeneration signal and performs no persisted document write for the affected pools, including the interactable-scoped pools whose respawn would otherwise write their region behaviour document.
12. A deliberate large rewind, or an actor imported from a world whose timeline ran further ahead, leaves that pool's accrual anchor ahead of the current world time, and the pool accrues nothing until world time catches up.
Restoring accrual is a GM remedy rather than something the rewind performs automatically.

## Gathering Risk and Encounters

### Purpose

Allow environments and tasks to define player-facing risk and optional encounter hooks.

### Requirements

1. An environment may define a default risk level.
2. A task may override the environment risk level.
3. Risk level is player-facing unless hidden by blind/visibility rules.
4. Risk level may modify encounter chance, failure outcome, check difficulty, stamina cost, or result yield through declarative modifiers or providers.
5. A task or environment may define one or more encounter table hooks.
6. Encounter hooks should support attempt, success, failure, critical failure, node depletion, and high-risk event points where those event points are available.
7. Encounter table resolution is optional.
A gathering attempt without encounter configuration behaves normally.
8. Encounter outcomes are persisted or reported consistently enough that UI refreshes do not duplicate the same encounter.
9. Encounter automation beyond selecting/reporting an outcome may be delegated to integrations or macros.
10. Non-GM player-facing encounter feedback respects blind-task redaction and visibility rules.

## TimeRequirement

### Purpose

Define the duration a gathering task requires before it completes.

### Properties

```js
TimeRequirement = {
  minutes?: number,
  hours?: number,
  days?: number,
  months?: number,
  years?: number,
}
```

### Requirements

1. `timeRequirement` is a duration declaration, not an absolute timestamp.
2. If present, at least one of `minutes`, `hours`, `days`, `months`, or `years` must be a positive number.
3. Runtime execution normalizes duration fields to a world-time target timestamp for gate evaluation.
4. A gathering task with no `timeRequirement` is an immediate-resolution task.
After start guards and selected-task configuration validation pass, Fabricate resolves its routed or progressive terminal outcome during `startAttempt`.
5. Immediate-resolution tasks do not create active runs.
Terminal outcomes are written directly to acting-actor history as `succeeded` or `failed`: planned `createdResults`, `usedTools`, and `checkResult` are persisted in terminal history before post-history commits; success then creates result items; failure creates no result items and then applies terminal tool behavior plus configured or default failure feedback.
If terminal history persistence fails, result creation, tool usage, and failure feedback must not commit.
6. A gathering task with `timeRequirement` creates an active `waitingTime` gathering run after start guards pass.
Backend terminal completion is processed when the module-private `GatheringEngine.processWorldTime(worldTime)` receives a world time at or after the run's `timeGate.availableAt` through guarded ready/updateWorldTime dispatch; player-facing active-run and history presentation is provided by the dedicated Gathering app.

## GatheringVisibilityGate

### Purpose

Define whether a task is visible to a given actor before an attempt begins.

### Properties

```js
GatheringVisibilityGate = {
  formula: string,
  threshold?: string,
}
```

### Requirements

1. A configured gate requires both `formula` and `threshold` for a meaningful gate.
2. Visibility evaluation resolves to a boolean for the chosen actor.
3. When no `visibility` gate is configured, the task is visible to any actor that can otherwise access the environment.
4. The gate is formula-only: there is no provider discriminator and no macro support on this surface.

`formula` and `threshold` use the same actor-aware formula/expression syntax the active game system already exposes to users.
Fabricate must not invent a parallel formula language.

Evaluation contract:

1. Resolve `formula` to a numeric value using the selected actor as context.
2. Resolve `threshold` to a numeric value or boolean comparison using the same system-native syntax and actor context.
3. Convert the gate to a final boolean result.

If `threshold` resolves to a numeric value, visibility is granted when `formula >= threshold`.
If `threshold` resolves to a boolean comparison expression, that boolean result is authoritative.

The exact parsing and execution details remain implementation-defined, but they must stay within the native expression capabilities of the active game system and must not require user-authored core patches.

## GatheringCheck

### Purpose

Define the actor-based check used by a gathering task when its resolution mode needs one.

### Properties

```js
GatheringCheck = {
  formula: string,
  threshold?: string,
}
```

### Requirements

1. `resolutionMode === "progressive"` requires `check`.
2. A configured `check` requires `formula`; `threshold` is optional.
3. Progressive checks must resolve to a numeric value and may additionally carry a terminal status (`success` or `failure`).
4. Routed tasks resolve through the system-level routed gathering check
   (`system.gatheringCraftingCheck.routed.rollFormula`); they carry no per-task
   result-selection provider.
5. A routed task with no system routed `rollFormula` is misconfigured and reports
   a GM-fix-required diagnostic rather than resolving.
6. A check result with a numeric value and no terminal status is neutral.
The runtime must use the value for progressive award evaluation and must not treat the result as success or failure by itself.
7. Check evaluator diagnostics for missing required fields or malformed return values are GM-fix-required diagnostics, not terminal player failure outcomes.
8. The check is formula-only: there is no provider discriminator and no macro support on this surface.

`formula` and optional `threshold` use the same actor-aware formula/expression syntax the active game system already exposes to users.
Fabricate must not invent a parallel formula language.

Evaluation contract:

1. Resolve `formula` to a numeric value using the selected actor as context.
2. If `threshold` is absent, use the resolved numeric value directly as the gathering check result.
3. If `threshold` is present, resolve it using the same system-native syntax and actor context.
4. If `threshold` resolves to a numeric value, compare `formula` against it and derive check success from `formula >= threshold`, while still retaining the numeric value for progressive award evaluation.
5. If `threshold` resolves to a boolean comparison expression, that boolean determines success while the resolved numeric `formula` value remains the check value for progressive award evaluation.

## SpecialOutcome

### Purpose

Define how a task reports a failure outcome when no gathered results are awarded.

### Properties

```js
SpecialOutcome = {
  mode: "text" | "macro",
  text?: string,
  macroUuid?: string,
}
```

### Requirements

1. `mode === "text"` requires `text`.
2. `mode === "macro"` requires `macroUuid`.
3. If a special outcome is omitted, Fabricate must still produce default user feedback for that outcome state.
4. Failure outcomes never create gathered result items.
5. Invalid special outcome configuration is a GM-fix-required task misconfiguration, not a terminal player failure.

## Selection Semantics

### Targeted Environments

In `targeted` mode:

- the environment exposes one or more gathering tasks
- the player chooses which visible task to attempt
- task visibility gates determine which options appear for the selected actor
- the chosen task determines required tools, time requirement, and resolution behavior

Targeted gathering is for intentional seeking, such as "forage for mooncap mushrooms" or "search for iron-rich ore".

### Blind Environments

In `blind` mode:

- the environment may contain multiple hidden gathering tasks
- the player does not choose between unrevealed hidden targets
- non-GM player listings present a generic gather action or equivalent environment-level action unless progressive discovery has revealed one or more tasks to the selected actor
- on start, the engine builds a candidate pool from the environment's visible, enabled tasks, then applies the system `blindCandidateGate`: under `attemptableOnly` (default) tasks the character cannot currently attempt are excluded so the generic gather never resolves to a task that would immediately fail; under `allMatching` the full matching set remains eligible
- the candidate is selected from that pool by a weighted random draw over the environment's `blindSelection.weights` (per-task value, default `1`, non-positive excludes); this is the only selection algorithm
- if the gated pool is empty, the attempt is blocked with an opaque "nothing you can gather here" reason (`BLIND_NO_CANDIDATE`) and no task identity is leaked
- the start path is the same under both gate settings; under `allMatching` a refusal names the drawn task's own reason, because the player has then made the attempt, and it carries that reason's code but not its data
- one projection decides what a non-GM viewer receives about each task of a blind environment, and an unrevealed task seen by a non-GM is opaque (see *Player Environment Listing*)
- revealed blind tasks may become visible as named task rows for the configured reveal scope, while unrevealed tasks remain hidden
- blind task active runs, history, chat messages, and duplicate blockers use generic labels until the task is revealed for that viewer or the viewer is a GM

Blind gathering simulates gathering from a place without player certainty about which hidden resource the environment will yield.

### Blind Run Secret State

Blind redaction is a persistence rule and not only a projection rule.
A gathering run is stored in `flags.fabricate.gatheringRuns` on a gathering actor the player owns, and Foundry pushes an owned Actor's full source — flags included — to that client, so redacting a task identity only on the read path leaves it readable in clear text and, worse, writable by the player before any reveal policy discloses it.

The boundary this specification draws is **integrity, not confidentiality**.
Foundry performs no server-side read authorization, so no store exists that a player's client never receives; a determined player with a console can still read blind state.
What they must not be able to do is **forge** it.

1. The secret state of an in-flight blind run — the resolved task, its start-time snapshot, and its resource-node reservation — is held in world-scoped state keyed by run id, which only a GM may write.
2. The actor-scoped run record carries an environment-scoped blind marker in place of the resolved task id, the time gate, and the non-secret economy evidence only; once the attempt is over it also carries the player's own award choice, where the task held one.
It carries no task identity, no start-time runtime snapshot, and the **environment's** risk rather than the task's `riskOverride`.
3. Because the marker is environment-scoped, an actor holds at most one active blind run per blind environment, and a second attempt there is blocked with the generic `DUPLICATE_ACTIVE_RUN` reason.
4. The task is resolved **at start**, not at maturity, and is recorded with the start snapshot every stored run takes (see Versioned Gathering Run Lifecycle).
A matured blind run resolves against that snapshot, so a task edited or deleted mid-run still completes as it was when the attempt began.
5. A blind run **reserves** its resource node at start rather than decrementing the pool.
Its record also holds a random `nodeWriteKey`, minted at start, and the node move its terminal commit will make (`nodePlan`), written just before the terminal record.
The reservation is provisional: it never mutates `nodeRuntime`, so no "reserved but not consumed" limbo state appears in the pool, and a run that is cancelled, cleared, or orphaned releases it with nothing to give back.
At maturity the reservation is converted into the single real decrement the run is owed, subject to the task's ordinary `onStart`/`onSuccess` depletion rule.
6. Start-time node availability counts outstanding reservations against the pool, so a party can never hold more in-flight blind runs than the pool can pay out.
A candidate whose pool is fully reserved is excluded from the blind candidate draw.
7. Because only a GM may write world-scoped state, and because the draw must not run on a client the acting player controls, a player's blind start runs as a versioned start on the active GM.
The GM runs the whole attempt with the requesting user as the viewer — evaluating actor authorization, scene, visibility, tool, stamina, and reservation-aware node availability against that user — then resolves the task, takes the reservation, and writes both records.
The requesting user is the server-attested socket sender, never a value carried in the request.
The older `gatheringBlindStart` socket action is retired: the active GM starts nothing from it and warns about each sender at most once a minute.
Every one of those gates must be answered about the **requesting user's own document permissions**, never about the applying client's ambient identity: a GM holds owner permission on every document in the world, so a gate that consults the applying client is satisfied for a requester who owns nothing and authorizes nothing at all.
The run is owned by the **requesting user** rather than by the GM that ran it, because a matured run resolves its viewer from the run's owning user — and a GM viewer would write the drawn task's identity into the player-readable actor record this whole rule exists to keep it out of.
8. Where no GM is connected the start is refused before anything is written, rather than silently dropped.
9. A GM's run listing shows the real task behind an in-flight blind run, explicitly marked as a secret preview the acting player cannot see.
Player-facing listings continue to show the generic blind label and no task identity.
10. Runs persisted with a real task id and their own runtime snapshot — those written before this rule — keep resolving from their own record, need no world-scoped record, and are not charged a second node at maturity.
No migration is required.

Structurally player-observable channels remain outside this rule: a task-dependent wait duration, a task-dependent stamina cost, and a world-scoped node pool decrement are each visible to the acting player whatever the run record says.

### Blind Gathering Discovery

1. A blind environment may enable progressive task reveal.
2. Reveal is governed by a `revealPolicy` (`never` default | `onSuccess` | `onAttempt`) and `revealScope` (`actor` | `user` | `party` | `global`), set on the system Gathering Rules.
Environments do not override these.
3. After a blind attempt terminates (immediate or timed completion), the engine reveals the resolved task when the effective policy is `onSuccess` (success only) or `onAttempt` (success or failure); `never` is a no-op.
Reveal is best-effort and never blocks the attempt result.
Targeted environments never auto-reveal.
4. Reveal scope determines who learns the task: just the actor, the controlling user, the party/source group, or everyone.
Additional triggers (specific result, encounter outcome, GM manual reveal, API call, or macro/provider decision) may also drive reveal.
5. Revealed task history preserves enough evidence to keep the task visible for the configured reveal scope unless the GM clears or resets discovery.
6. GM users can inspect all blind tasks, reveal state, reveal triggers, and reset/revoke reveal state.

## Scene and Permission Gating

### Pause Rule

Gathering cannot occur while the game is paused.
If Foundry is paused, Fabricate must reject new gathering attempts before run-start, tool, or resolution logic are applied.

### Scene Association

If `environment.sceneUuid` is set:

1. Any user — **including GMs** — may only attempt gathering while viewing that scene.
This presence gate is additive with the realm/travel and stamina/node gates (which also apply to GMs); it is NOT one of the visibility/inspection restrictions GMs bypass.
"Viewing" is judged for the **requesting** user (`User#viewedScene`, which Foundry replicates to every client), not for the client evaluating the attempt: a player's start runs on the active GM's client, and the GM's own viewed scene is irrelevant to it.
The local user, and a remote viewer that has broadcast no scene, fall back to the evaluating client's current scene.
2. For a non-GM user the selected actor must be player-owned by the acting user.
3. The selected actor must have at least one token present on the associated scene.
Presence is read from that scene's token documents (`Actor#getDependentTokens`), so it is judged on that same scene regardless of which scene the evaluating client's own canvas currently views.
4. If any of the above checks fail, the environment is not attemptable by that user.

If `environment.sceneUuid` is absent, the environment is not scene-gated by this specification.

### GM Permissions

- GMs may view and configure all environments and tasks.
- GMs may bypass player-facing **visibility** restrictions (hidden tasks, secret realm names, event tiers) for inspection, testing, and administration.
- GMs are NOT exempt from **attemptability** gates: the scene/token presence requirement, realm/travel availability, and stamina/node limits all apply to a GM attempting to gather, the same as for any player.
- Non-GM users may gather only with actors they own and only when all scene and visibility guards pass.
- Gathering actor selectability is based on actor resolution and Foundry ownership/permission, not actor document type.
Fabricate must not exclude Actor types such as `npc`, `group`, or `character` by type.

## Task Visibility

For a given `viewer`, `actor`, and `environment`:

1. If the environment is disabled, return no player-visible tasks.
2. If the viewer is GM, all enabled tasks are visible.
3. If a task is disabled, it is not visible.
4. If a task has no `visibility` gate, it is visible.
5. If a task has a `visibility` gate, evaluate it for the selected actor.
6. If the gate evaluates truthy, the task is visible.
7. If the gate evaluates falsy, the task is hidden from normal player selection.
8. Listing output separates visibility from attemptability so scene/token, duplicate active run, and tool blockers can keep otherwise visible entries listable with localized blocked reasons.

In `blind` environments, if no task is visible, revealable, or selectable by configured blind-selection logic for an actor, that actor cannot gather from the environment.
For non-GM users, unrevealed blind tasks remain opaque in listing output: generic localized labels replace task identity, images, visibility diagnostics, resolution metadata, and tool details.
GMs may inspect the real blind task metadata.

A disabled environment returns no player-visible tasks (requirement 1 above), but is surfaced as a locked identity-only listing to all viewers (players and GMs alike), carrying zero tasks.
See *Player Environment Listing*.

## Player Environment Listing

### Purpose

Define the redaction-safe per-environment fields the player listing API surfaces to a non-GM actor, alongside the existing visibility/attemptability/blocked-reason output.

### Requirements

1. Each environment entry in a non-GM listing carries identity and player-facing metadata (name, description, image, biome(s), danger/risk, selection mode, scene linkage) plus `visible`, `attemptable`, and localized `blockedReasons`, in addition to the fields below.
The inert legacy `region` free-text string is NOT echoed to the player listing (the player-facing geography pip was removed); player geography surfaces read resolved current realms, not the inert `environment.region`.
2. `locked` (boolean) marks an entry that is a disabled-environment teaser.
Disabled environments are surfaced as locked identity-only listings to all viewers in the player listing (players and GMs alike).
A locked entry is `attemptable: false`, carries an `ENVIRONMENT_DISABLED` blocked reason, exposes no `tasks` and no composition internals (weights, drop data, hidden task identity), and is non-interactive for the player.
3. `revealPolicy` is the **effective system-level** reveal policy (`never` | `onSuccess` | `onAttempt`) resolved from the system Gathering Rules.
It is system-level only; environments never override it (see *System Gathering Rules* requirement 10).
4. `composedTaskCount` is the number of the environment's composed tasks that the requesting viewer's visibility gate lets through (every composed task for a GM), and is the denominator (`y`) for a blind `(x/y)` discovery display.
It is distinct from any GM-runtime "available right now" count.
A locked entry reports `0`.
5. `discoveredTaskCount` is the number of those tasks the requesting actor has revealed at the effective reveal scope — the numerator (`x`), so it never exceeds `composedTaskCount`.
It is `0` when the entry is locked or when the effective `revealPolicy === 'never'`.
6. `discoveredTasks` is an array of transparent, individually-attemptable task models for the tasks a non-GM viewer has revealed in a `blind` environment, restricted to the intersection of revealed tasks with the entry's currently-visible tasks.
Each model carries `discovered: true` and the same player-facing fields and localized `blockedReasons` as a normal targeted task row (real `requiredTimeOfDay` / `requiredWeather` / missing-tool data, not the redacted opaque form).
It is always `[]` when the effective `revealPolicy === 'never'`, for targeted environments, for locked entries, and for GM viewers (who already receive the full transparent `tasks` list).
It is built only from the already-computed visible-task set intersected with the revealed-id set, never from a fresh visibility pass, so it can never leak the identity of an unrevealed or hidden task.
`discoveredTaskCount` counts the same revealed visible tasks, so for a non-GM viewer of a `blind` environment it equals `discoveredTasks.length`.
For a non-GM viewer of a `blind` environment the `tasks` array collapses to a single opaque `blindGather` action entry; the individually-attemptable revealed rows live only in `discoveredTasks`.
7. Each transparent task model carries `successChance`: a `0`–`1` fraction OR `null`.
It is a STATIC approximation, meaningful only for `resolutionMode === 'd100'`, and `null` for progressive/routed resolution modes and when there are no enabled drop rows (so the UI hides the success-chance bar).
It is the chance the attempt finds something, which is the highest listed chance among the task's enabled drop rows, because every row reads the attempt's one shared d100 roll and a roll that drops any row drops the likeliest one; each listed chance is already capped by the system's d100 failure rule, so a failing face is never counted as a find.
It still ignores condition and character modifiers, attempt, node, stamina and tool gates, and event policy.
It is absent from the opaque `blindGather` entry, which must not leak any aggregate drop information.
7a. `duration` and `check`: each transparent task model also carries `duration`: `{ seconds }`, the wait its normalised `timeRequirement` takes, reading a month as 30 days and a year as 365 as the run manager does, or `null` when it takes no time.
A transparent task model whose `resolutionMode` is `simple` carries `check: { rolls }`, `true` exactly when its stamped check switch rolls the system's Simple check; a `routed` or `progressive` model carries `check` with `rolls: true` and `ladder`, `outcomes` or `steps`, what the roll is graded against; a `d100` model carries no `check`.
When `rolls` is `true`, `check` also carries the crafting check card's facts: `dc` for a fixed check, `target` for a check against a character value, or `successesNeeded` for a count check, each read through the one gathering check target, so under a `dcScope` of `system` no task override or task difficulty tier is sent; a fixed check's `dc` comes with `comparison`, the words the roll prompt compares the roll with, such as "meet or beat" or "beat"; then `rollFormula`, `resolvedFormula` and `formulaResolved`, read with the modifier context the attempt rolls with, and `skill`, `mandatory`, `optional` and `usable`.
When the formula, a placed biome expression or the target of the check a transparent Simple, Routed or Progressive task rolls cannot be worked out for the acting character, the row also carries the reason `CHECK_UNAVAILABLE` and `attemptable` is `false`, so the listing offers no attempt the engine would refuse because the character lacks a value; a Routed or Progressive row keeps its `check`, as a Simple row does.
A Routed model's `check` states its target as the tiers are measured from it: `dc` with no `comparison` for a relative check, including the place's biome DC shift where the check reads one, `successesNeeded` for a count check, `target` for a character value, and neither for fixed bands.
A Progressive model's `check` states no target.
A transparent `progressive` task model outside a blind place also carries the reason `PROGRESSIVE_CHECK_REFUSED`, with `attemptable` `false`, when the start gate refuses its check before any roll, a summed roll-under check or a pool the selected character's data makes invalid, read by the one function the start gate reads; its `message` is the gate's rule for a GM and the player's own sentence otherwise, and a blind place, a discovered task's included, adds nothing.
The start's other static causes, a task whose configuration is invalid (no resolution mode, no result set, or a result that cannot be awarded), an amount the character cannot roll and a currency the world cannot credit, are not read by the listing and are refused on Attempt alone.
It is added to the transparent row alone, so it never reaches an opaque row or its place.
A transparent Simple task model also carries `outcomes`: `success`, its Success set's results, and `failure`, its Failure set's results, sent only when the check rolls, the gathering failure policy permits failure results and the task has a Failure set; each result is a yield with its component's name and art and its amount, a rolled amount as its expression.
A transparent Routed task model carries `outcomes: { tiers }`, one per outcome of the system's active Routed list in authored order, each `{ id, name, band, fail, yields }`, from the one builder the Journal's yield preview reads through the engine's router: a tier the router refuses carries `refused`, holding the router's code (`ROUTED_TIER_UNROUTED` or `ROUTED_TIER_AMBIGUOUS`), and no yields, and a failing tier carries none while the gathering failure policy forbids failure results; a count check that can botch adds its Botch row as the Journal does.
No other mode carries `outcomes`, and an opaque row carries neither `check` nor `outcomes`.
A transparent Simple, Routed or Progressive task model carries `biomeTerms` when a placed biome moves its check, one `{ biomeId, name, effect }` each (§Biome Check Terms), and an opaque row never does.
8. `biomeTags` carries resolved biome display metadata (id, label, icon, and color token/custom color) so player biome chips render consistently with GM authoring.
The per-system biome vocabulary supplies authored display metadata and takes precedence; the global vocabulary contributes biome *membership* only (its entries are ids), so metadata for a biome not overridden per system is derived from the defaults.
9. These listing fields are additive and redaction-safe: they must not leak hidden task identity, hidden result details, weights, provider diagnostics, or GM-only notes.
Computing reveal/biome metadata is best-effort and must degrade to safe defaults (`0` / empty) rather than failing the listing.
10. `eventChance` is the aggregate static "chance of encountering an event", a `0`–`1` fraction computed as `1 − ∏(1 − dropRate_i/100)` over the environment's enabled events (ignoring actor/condition/character modifiers and event selection-mode/limit).
It is `0` when no events are enabled.
It is emitted for the `encounterChance` and `full` effective tiers, so the player UI can show the event meter even when individual events are redacted; under the `dangerLevelOnly` tier it is redacted to `null`.
11. `events` is an array of read-only event models the player UI lists alongside the tasks and inspects in a detail view.
Each model carries player-facing identity (`id`, `name`, `description`, `img`), the event's `dangerTags` and a derived `risk` tier (the first danger tag, or `safe`), a static per-event `chance` (`dropRate/100`, clamped to `0`–`1`), the event's matching criteria (`weather`, `timeOfDay`, `biomes` — each a string array where empty means "any"; region is no longer a composition axis, so the model carries no `regions` field), resolved `biomeTags` display metadata (id/label/icon/colour, like the environment's biome tags) so biome chips render consistently, and an optional `linkedSceneUuid`.
Modifier internals (event/condition/character modifiers) are NOT surfaced.
Only enabled events are surfaced.
Event redaction follows the effective `eventVisibility` tier for the viewer (§System Gathering Rules req 2b): the full `events` list is emitted only under the `full` tier, and is `[]` (redacted) under `dangerLevelOnly` and `encounterChance`.
Because a GM viewer always resolves to `full` and a non-GM viewer defaults to `encounterChance`, by default a non-GM viewer of a **targeted** environment receives `events: []` while a GM viewer receives the full list; `[]` is also emitted for locked entries.
The listing additionally emits the effective `eventVisibility` tier as a field so the player UI can render the appropriate event affordance.
Event models are informational only: they carry no attempt action and no provider diagnostics.
12. A task row's `rich.conditions` (`{ weather, timeOfDay }`) is the owning crafting system's current condition — `systems[systemId].conditions[kind].current`, falling back to the global current only when the system has no persisted `conditions` block — the same value the runtime gate and the environment-level `conditions` read, never the global value alone.
It names no task, weight or drop data and is emitted unchanged on an opaque blind row.
The same value is recorded as `economyEvidence.conditions` for a new attempt.
13. One projection decides what a viewer receives about a task, and each of its two branches is an allowlist that builds its own object, so a field added to a task reaches no viewer until the projection names it.
A task is opaque when it is an unrevealed task of a `blind` environment seen by a non-GM; a discovered task, and every task a GM sees, takes the transparent branch.
The opaque `blindGather` row carries exactly `action`, `name` (`null`), `label`, `description` (empty), `blind`, `visible`, `attemptable`, `blockedReasons`, `visibility` (`reasonCode` and `diagnostic` `null`, `description` empty) and `rich` with `risk` (the environment's), `conditions` and `events` (`[]` at every event tier).
`rich.nodes` appears only when the pool is the environment's own active node (an interactable), and then as a depleted flag with no counts.
It carries no task's stamina cost, time requirement, node state, tool, drop, result, event or check data, so the generic attempt says nothing about stamina or time.
Its `attemptable` is the environment's: each task's is computed from its own reasons, the environment's follows, and the opaque row takes it.
14. An opaque row that is attemptable carries no `blockedReasons`.
A blocked one keeps, in their existing order, the reasons about the world, the environment, the system or the player's own selection: `GAME_PAUSED`, `SCENE_TOKEN_BLOCKED`, `LOCATION_BLOCKED`, `NO_CURRENT_REALM`, `ENVIRONMENT_DISABLED`, `SYSTEM_DISABLED`, `GATHERING_NOT_UPGRADED`, `GATHERING_CHECK_OFF`, `DUPLICATE_ACTIVE_RUN`, `NO_SELECTABLE_ACTORS`, `ACTOR_NOT_SELECTABLE`, `INVALID_REMEMBERED_ACTOR`, `NO_VISIBLE_TARGETED_TASKS`, and the generic `BLIND_SOLE_TASK_HIDDEN` and `BLIND_NO_CANDIDATE`.
`NODE_DEPLETED` and `NODE_EXHAUSTED` are kept only when the pool is the environment's own active node.
Every other code collapses, `CONDITIONS_BLOCKED`, `TASK_HIDDEN`, `MISSING_REFERENCE`, `TASK_MISCONFIGURED`, `TOOL_BLOCKED`, `STAMINA_BLOCKED` and an opaque task's `NODE_*` included, so a new code collapses by default.
The collapsed reasons become at most one `BLIND_NO_CANDIDATE`, sent only when no kept code explains the block.
The environment's `blockedReasons` are its opaque row's.
A non-GM's transparent row's `TOOL_BLOCKED` data carries the task id and the missing and disabled tool ids only, never the provider's records, which a GM keeps.
15. An opaque run, history entry or response carries no character modifier contribution at all, neither its rows, its events nor a sum, because a sum still tells how many rows and events the drawn task has.
Its evidence carries no event, the environment's `risk` in place of the drawn task's, and `nodes` only as the environment's own active node's depleted flag, else none; the run's `riskLevel` and the completion hook's `riskLevel` are the environment's too.
`stamina` stays: after an attempt the player sees what it cost them, so the cost may appear in the response and history of the actor who paid it, and nowhere before an attempt.
The listing's run models and the start, waiting, ready, terminal, timed completion and cancellation responses all use that same sanitiser; the stored records do not change.
This boundary is integrity, not secrecy: a player with a console can still read what Foundry sends their client (see *Blind Run Secret State*).

## Tool Usage Semantics

Gathering required-but-reusable prerequisites are **Tools** (the retired gathering-catalyst concept is fully removed; the dead/vestigial `task.catalysts` field carried no authored data — see *Destructive Changes and Migrations*).
Tool usage/breakage semantics for terminal gathering attempts:

- A task may reference zero or more required Tools via `toolIds`, and zero or more any-one-of groups via `toolAlternatives`.
- A group's usage and breakage apply only to the alternative it uses, the first in authored order that the actor holds or a station supplies and that passes its gates; the other alternatives are untouched.
A timed run chooses that alternative at terminal settlement, from the items held then, because completion re-checks Tools.
- A Tool's usage/breakage is applied only for a **terminal** attempt (`succeeded` or `failed`).
- Blocked or misconfiguration-aborted attempts do not apply tool usage/breakage.
- Usage tracking and breakage follow the Tool's retained `limitedUses`, `breakageChance`, or `diceExpression` configuration and its `onBreak` action.
- Under check-driven authority a Tool with `checkBreakable: false` is excluded from forced breakage while its inactive tool-specific configuration is retained.
- Gathering tasks do not draw Tools from component source actors; tool presence and terminal tool usage/breakage are both evaluated against the selected acting actor.
- Terminal tool usage/breakage is applied only after the gathering outcome has resolved to `succeeded` or `failed`.
- A virtual-present Tool injected by a canvas Tool station (`presentTools`, system-scoped) satisfies the gate without an owned item and is excluded from usage/breakage.
- A required tool resolves to a first-class per-system library Tool carrying its OWN source references and durable `flags.fabricate.roles[systemId].toolId` identity; tool matching resolves the owned item against the Tool's own identity, not through a managed component.
- Tool **presence** uses the wide shared matcher (durable `roles[systemId].toolId`, the Tool's own source references, then its snapshot-name fallback), but terminal tool **usage/breakage** applies only to an owned item matching the required tool by **durable-identity matching** per `data-models` (the Tool's own `roles[systemId].toolId`, or the item's own uuid/compendium source — never a transitive `_stats.duplicateSource` reference and never name alone).
A presence-only match is spared from usage/breakage and recorded as skipped, and where an actor owns both, the durable-identity item is the one used or broken.
- Under `CraftingSystem.toolBreakage.authority === "checkDriven"`, the active gathering check's `checkBreakage` triggers decide whether **all required Tools with `checkBreakable !== false`** break for the attempt via the single shared evaluator (`evaluateCheckBreakage`), reaching parity with crafting and salvage; each Tool's own `breakage.mode` is ignored.
This is orthogonal to the realm rule `toolBreakagePolicy` (`failureOnBreak | successDespiteBreak`), which still governs whether a broken tool fails the gather outcome and is applied independently.
Crafting and gathering route the same trigger + roll through the same evaluator, so the break decision cannot drift between surfaces.
- A `d100` task reads its rule block's own trigger list (§ D100 Gathering Resolution, requirement 2b), whose `d100Face` conditions read the face as rolled, so under `checkDriven` its required tools break when a fired trigger says so; with no list, no per-attempt force-break occurs.

## Gathering Task Tools

### Purpose

Tools are the unified required-but-reusable, breakable prerequisite primitive (shared with crafting; the retired Catalyst concept folded into it).
Gathering tasks reference **system-owned** library Tools (`system.tools`, the single canonical library) via `toolIds` and `toolAlternatives`; there is no separate gathering-scoped tools store (the 0.7.0 migration reconciles any legacy `gatheringConfig.systems[id].tools` onto the system).
Composition exposes the library to the engine as the `__libraryTools` map on the composed environment.
Tools may break across attempts and may use the legacy gathering formula gate plus shared character-prerequisite usability gates.
The full `Tool` model and validation matrix are defined once in `openspec/specs/data-models/spec.md`.

### Properties

```js
GatheringTask.toolIds = string[] // references canonical system.tools[].id entries
GatheringTask.toolAlternatives = ToolAlternatives[] // { id, toolIds, allOf? }: any one alternative satisfies it
```

### Requirements

1. A task may reference zero or more required tools via `toolIds: string[]`.
Each id references an entry in the system-owned library `system.tools[]` (the single canonical Tools library); the composed environment's `__libraryTools` Map (sourced from `system.tools` by `GatheringRichStateService.composeEnvironment`) resolves each id to a `Tool` object at runtime.
References whose id is no longer in the library, or that resolve to a disabled library tool, block start with `TOOL_BLOCKED` because the task's required equipment is misconfigured.
Task authoring UI lets the GM add and remove tool ids and any-one-of groups; inline `Tool` authoring on tasks is not supported — the per-system library is the single source of truth.
All resolved Tools are required; the start-attempt gate blocks with `TOOL_BLOCKED` when one is missing, broken, fails the legacy formula gate, or fails an enabled shared-prerequisite usability gate.
`toolAlternatives` normalizes as on a recipe (`data-models` § IngredientSet requirement 4) in the store, library and runtime projections alike, and is omitted while empty, so a task without groups reads byte-identical.
A group uses only its alternatives whose every Tool is in the library and not disabled, so an All-of Tool Alternative (`data-models` § IngredientSet requirement 4) with one Tool gone or switched off is dropped whole.
With none it is a blocked reference under the id `alternatives:<groupId>`: the start blocks with `TOOL_BLOCKED` and completion clears the run as invalid.
With one it is that alternative, an All-of Tool Alternative's Tools each required, and with more it is one requirement satisfied when the actor holds, or a station supplies, any one alternative whose every Tool passes its gates.
A chosen All-of Tool Alternative is matched, gated and worn through every one of its Tools, each once, and a Tool of an alternative not chosen takes no wear.
A breakage plan is kept per Tool and Item, so two Tools sharing one Item each keep their own, and an Item one Tool's breakage destroyed or replaced is recorded as `spared` for every later Tool, never written again.
This differs deliberately from crafting, which drops a group none of whose Tools resolves: a gathering task never starts while a group its author required cannot be met.
The listing shows one required-Tool entry per group, named for its usable members, `A or B`, in the state and with the image of the alternative an attempt would use.
The task detail's hint for a group names the Tool an attempt would use, "You'll use {name}." or "{name} is broken.", and says the character has none of them when no alternative is held; a reference no item can meet, a lost Tool or a group with no usable member, reads Unavailable.
For a group the listing makes the start's own gate-aware choice, so its entry names and pictures the alternative the start will use; when every held alternative fails its gates, it names the first held one, and the start's refusal says why.
A gate formula that rolls dice is rolled again at the start, so there the start may use another alternative.
A single Tool's state reads presence only, so a held Tool whose gate fails reads as present until the start refuses it.
A blocked group is listed under the names of its members the library still holds, switched off or not, else as an unavailable tool, never under its `alternatives:<groupId>` reference.
Authored order decides the alternative, as in crafting: a presence-only match on an earlier member is used, and so spared from usage and breakage, before a durable-identity match on a later one.
A group that names a usable Tool the task also requires in `toolIds` is met by that requirement and adds no entry of its own.
A Tool that two groups both choose is one entry in the match, so its item takes usage and breakage once; neither group looks for a different alternative.
The refusal's `missing` lists the group, never one of its members, and the completion hook's `usedTools` keeps its shape, one entry per Tool that was used.
2. Owned items with `flags.fabricate.toolBroken === true` do not satisfy tool presence; the gate must treat them as not-present until a GM clears the flag.
3. The optional legacy `requirement` remains formula-only and is evaluated against the selected acting actor through the existing system-agnostic expression adapter.
A truthy resolved value (non-zero number, non-empty string, `true`) satisfies the requirement.
There is no provider discriminator and no macro support on this surface.
An enabled Tool `prerequisites` gate resolves its shared ids with AND semantics and fails closed on an unresolved id.
The same matched owned Item's actor supplies presence and prerequisite evaluation; virtual presence binds to the primary acting actor.
`gateMode: "usability"` blocks gathering on failure, while `gateMode: "bonus"` does not; gathering never evaluates the Tool's numeric bonus expression.
4. Exactly one of `limitedUses`, `breakageChance`, or `diceExpression` is retained in `breakage`; `checkBreakable` separately controls check-driven immunity.
5. Exactly one `onBreak.mode` is configured per Tool.
`destroy` deletes the owned Item, and `flagBroken` flags it and appends the idempotent localized broken suffix.
`replaceWith` accepts either a managed Component or direct Item target and uses the shared create-before-delete, lossless replacement contract above.
6. Tool breakage is planned before result creation so the system-level `toolBreakagePolicy` can override the outcome.
The `failureOnBreak` policy (default) flips a successful attempt to `failed` and clears `outcome.resultGroups` when any tool breaks.
The `successDespiteBreak` policy leaves the outcome untouched.
Either way, tool destruction/flagging/replacement always commits.
7. The terminal response includes a `usedTools` array describing each matched tool's breakage decision and on-break action.
8. Legacy tasks without a `tools` field normalize to `tools: []` on load; no migration runner entry is required.
9. Tool authoring uses the complete validation contract in `data-models`, including source identity, enabled prerequisite/bonus settings, repair-group completeness, replacement discriminator validity, and breakage mode-specific fields.

## Canvas Gathering-Task Interactables

### Purpose

A Gathering Task may be placed on the Foundry canvas as a **Scene Region** carrying a `fabricate.interactable` Region Behaviour; a linked Tile (or Drawing / existing Token) is a marker that holds no state of its own but **reflects** the active node's depleted state (image swap) and the interactable's concealment (hidden marker) — region-only is also supported.
There is no synthetic actor or proxy token.
Activation is **token presence**: a controlled token entering the region offers the controlling player a non-blocking interact prompt (unless concealed); on Interact the gathering app opens scoped to that task and resolved environment, **auto-selecting both**. **Closing the gathering session re-shows the interact prompt when the activating token is still inside the originating region** (so the player need not leave and re-enter a large region, and an accidental close is recoverable); the re-prompt reuses the same in-region hit-test, ownership guard, and prompt ref-matching as the token-enter path, so a token that has since left the region (or no longer exists) is not re-prompted.
The behaviour `system` schema (including the task-node link — `taskNodeLink`/`node`), env-resolution precedence, linked-visual model (including the node-driven marker swap + concealment/lock visibility rules), and session-scoped tool injection are defined in `openspec/specs/data-models/spec.md` (Canvas Interactables).
A gathering-task interactable defaults to **linked** — a pure `(environment, task)` shortcut whose node follows the task — but may be **unlinked** to own its own independent resource node — the gathering-runtime rules it imposes are:

### Requirements

1. **Task-node link — linked by default, optionally unlinked/independent.** A gathering-task interactable is either linked to the gathering task or unlinked (independent), selected by a `behavior.system.taskNodeLink` discriminator — much like an FVTT token↔actor link. **`linked` (default)** uses the environment's `nodeRuntime[taskId]` as the single source of truth for node counts, depletion, and respawn (`behavior.system.node` is null); activating it reads/decrements that environment node exactly like opening gathering directly, so depletion and respawn follow the task. **`unlinked`** makes the interactable own its OWN independent node pool, carried verbatim on `behavior.system.node` (capacity `max`, live `current`, `depletionTiming`, and respawn policy — including the non-regenerating mode), with an independent lifecycle: depleting the independent pool never touches the environment node and vice-versa.
The link is resolved by `GatheringRichStateService._resolveNodeSource({ environment, task, interactableRef })`, which returns the environment branch whenever `interactableRef` is null, the behaviour is `taskNodeLink === 'linked'`, or the behaviour/node cannot be resolved (a safe fallback).
The link is switchable post-placement and non-destructive — re-linking clears `behavior.system.node` and re-seeding an independent pool reuses any node still carried on the behaviour.
Only a `gatheringTask` may carry an independent node; a `tool` is always linked with a null node.
Tool requirements resolve from `task.toolIds` and `task.toolAlternatives` against `system.tools` at attempt time.
2. **GM-routed activation; independent-node writes route through the active GM.** Activation routes the request to the active GM, which validates and grants.
For a task-linked interactable the depletion/respawn happen in the normal gathering attempt against the environment; for an unlinked node the independent pool's `current`/respawn timers are written back onto the behaviour `system.node` through the active-GM behaviour-update edge (players cannot write a behaviour they do not own).
When a player interacts and no active GM is connected, surface a graceful "a GM must be online to gather here" message rather than silently failing.
A **denied** activation returns a localized reason (`FABRICATE.Canvas.Interactable.Denied.*`) to the requesting player.
The validating GM's token-presence re-check is canvas-independent (it may run against a scene that GM is not viewing) and is defined in `openspec/specs/data-models/spec.md` (Canvas Interactables requirement 6).
3. **Player-facing depleted state comes from the active node.** Depleted + calendar-aware respawn-ETA state is whatever the active node reports through the normal gathering listing — the environment's `nodeRuntime[taskId]` for a task-linked interactable, or the behaviour's independent `system.node` for an unlinked one.
The interactable adds nothing to the listing on top of it.
3a. **Node-driven linked-Tile marker swap (SHIPPED).** When the active node for a gathering task is depleted (`current <= 0`) AND the task/node configures a `depletedBehavior.swapImage`, the linked Tile marker swaps its texture to that image; when the node recharges (respawns above `0`) it flips back to the available image (stashed at `flags.fabricate.markerAvailableImg` on the first swap, restored on recharge).
The depleted state is read from the **SHARED** `environment.nodeRuntime[taskId]` for a task-linked interactable, or from the behaviour's OWN `system.node.current` for an unlinked one (read independently, no env/task resolution).
An idempotent, no-throw, active-GM sync (`syncInteractableMarkers` in `src/canvas/regions/interactableMarkerDepletion.js`) reconciles the markers on the `gatheringEnvironments` setting change (gather decrement + world-time respawn) and `canvasReady`; the pure decision is `resolveMarkerImage`.
The behaviour-schema/linked-visual contract for this is defined in `openspec/specs/data-models/spec.md`.
3c. **Unlinked-node world-time respawn.** On each world-time advance the primary GM scans every scene region behaviour for `fabricate.interactable` gathering tasks that own an independent node (`taskNodeLink === 'unlinked'`) in a nodes-enabled system, advances each `overTime` pool through the same calendar-aware respawn arithmetic the environment pass uses (`nonRegenerating`/`manual` pools never gain), and writes the changed `system.node` back through the active-GM edge — firing `fabricate.gathering.nodeRespawned` with the interactable ref.
This is the unlinked-node sibling of the per-environment `respawnNodes` pass; the two are independent.
3b. **Concealment vs Lock visibility (SHIPPED).** A **DISABLED** (`state.enabled === false`) OR explicitly **HIDDEN** (`presentation.hidden === true`) gathering-task interactable is **concealed from players**: the on-enter prompt does not fire and the linked Tile marker is hidden (`tile.hidden = true`, GM-only) in the same active-GM reconcile (`resolveMarkerHidden`).
A **LOCKED** (`state.locked === true`) interactable is **visible** — marker shown, prompt fires — but pressing Interact is **denied** with `FABRICATE.Canvas.Interactable.Denied.Locked`.
The pure rules (`shouldPromptOnEnter` / `resolveMarkerHidden`) and the Interact-time eligibility gate are defined in `openspec/specs/data-models/spec.md`.
4. **Drop-time environment resolution.** The interactable's `environmentId` is resolved at drop by the precedence chain (tagged Scene Region `flags.fabricate.environmentId` → task `defaultEnvironmentId` → GM dialog; Alt forces the dialog).
This is a placement-time decision distinct from the runtime `environment.sceneUuid` gate.
5. **Timed/waiting-run maturity decrements the same node it gated.** For a timed task started from an interactable, nothing decrements at start (correct for `onSuccess`); at maturity the decrement lands on the same node the attempt gated against.
A task-linked interactable decrements the **environment** node (`environment.nodeRuntime[taskId]`), identical to a timed task started from the gathering app directly.
An unlinked node persists its `interactableRef` (`{sceneId, regionId, behaviorId}`) on the waiting-run record and re-resolves it at maturity so the decrement lands on the SAME independent pool; if the behaviour no longer resolves at maturity, `_resolveNodeSource` falls back to the environment branch (the decrement is never dropped).

## Routed Task Resolution

### Purpose

Resolve exactly one result group, or a special outcome, without ingredients.

### Provider

Routed gathering resolves exclusively through the system-level gathering check.
A routed task carries no per-task result-selection provider; resolution rolls the
system routed check formula and routes its outcome tier to the result group that lists it.

### Semantics

- A routed task may define one or more `resultGroups`.
- Exactly one terminal state is chosen per attempt:
  - success with one selected result group
  - failure
- `ingredientSet` routing is invalid for gathering.

### System routed check resolution

The system routed gathering check
(`system.gatheringCraftingCheck.routed.rollFormula`, with the routed check's
threshold/outcome-tier configuration) drives resolution:

1. Resolve the routed target through `gatheringCheckTarget` (`src/systems/gatheringCheckTarget.js`),
   then roll the routed `rollFormula` against it in the check's direction (over or under).
   A fixed target is the effective DC — the task's `dcOverride` when finite, otherwise the
   DC of the difficulty tier its `checkTierId` names in the routed check's `tiers`, otherwise the
   routed check's own `dc` (default 15).
   A tier also supplies the adjustment and the successes needed that the task does not override,
   and a tier since deleted reads as the check's own number.
   When the routed check's `dcScope` is `system`, one DC for every attempt, the check reads none
   of the task's `dcOverride`, `adjustmentOverride`, `successesOverride`, `checkTierId` or biome DC shift, and keeps them stored.
   An attribute target reads the gathering actor's character value and applies the task's
   non-null `adjustmentOverride`, else the evaluation's `target.baseAdjustment`, with no macro
   (see `resolution-modes/spec.md` § Check Target Resolution).
   A target refusal answers `misconfiguredOutcome` with code `CHECK_TARGET_INVALID` and the
   check result's `data.targetRefusal`, before any roll, so it resolves nothing
   (a start whose check cannot be worked out, or whose Progressive setting no roll can satisfy,
   is refused earlier; see Simple outcome rules item 3).
   A fixed-range routed check reads no target, so its target source is inert, and no task override decides its outcome.
2. The roll yields a named outcome tier and a success disposition.
   With **relative** outcome tiers, a total that meets no threshold routes to the
   Otherwise tier of an attribute/multiply check, else clamps to the least demanding
   tier rather than yielding no tier name, so a `dcOverride` that raises the difficulty
   never leaves a rolled task unrouted.
   **Fixed** tiers keep the "outside every range → no tier name" behaviour.
3. A trigger's `tierStep` effect may then move that rolled tier — routed gathering
   checks step exactly as crafting and salvage do, in both tier types.
   See `resolution-modes/spec.md` § Routed Tier Stepping for the modes, the
   composition rule and the disposition-preserving constraint.
   The tier that resolves the result group below is the **final** (post-step) tier, read by its id from the check result's `data.outcomeId`, and its `success` flag is the disposition, so a step changes which result group a gather produces.
   Stepping records `data.tierStepApplied` evidence on a real tier change; gathering
   threads that evidence to no chat surface today.
4. A failing tier, or a tier with no name, takes the failure path.
   A failing tier carries the one success set that lists it, if any, which the failure result policy may award.
5. Gathering routes by `checkOutcomeIds`, the field crafting routes by: a succeeding tier must be listed by exactly one success set (a `ResultGroup` that is not the Failure set), and that set is awarded.
   A set's name is only its label, so renaming a tier or a set changes no routing.
   Gathering differs from crafting in four ways: the tier's id comes from `data.outcomeId` after any tier step; a tier that several sets list is refused; a failing tier that no set lists fails plainly; and there is no single-set default, so a task with no listed set routes nothing.
6. A succeeding tier that no success set lists resolves to `ROUTED_TIER_UNROUTED`.
   Any named tier, succeeding or failing, that more than one success set lists resolves to `ROUTED_TIER_AMBIGUOUS`, whatever the failure result policy.
   Both are misconfiguration, never terminal failure.
   Reporting them as misconfigured surfaces the drift on the first roll and — because a misconfigured outcome becomes a blocked
   start before any commit — costs the player nothing for an immediate attempt; a timed run rolls when it finishes, so the stamina and items its start spent are not returned.
   Saving the routed gathering check removes each tier id that neither of its tier lists still holds from every result set of the system's tasks.
   The set stays, listing no outcome, and so names what it lost: Save and the task inspector mark it until the GM lists an outcome on it.
   Both lists count, so switching the check between fixed and relative tiers removes nothing.
   **A misconfigured outcome never participates in failure awarding**: under
   `always` the stale "terminal failure" reading would have turned authoring drift into
   failure loot.
   Save, the mode change's grading, the task inspector, the Results tab's tier list and the Journal's tier ladder read items 4 to 6 through the one router the engine reads (`gatheringRoutedGroups.js`), which routes by id alone.
   A run's start snapshot records `routing: 'tierIds'`.
   A snapshot without it was taken before `1.39.0`, when sets routed by name, so its Routed task's sets list the start check's tiers by name, as the `1.39.0` migration lists them, and a run in flight at the upgrade ends as it would have; the engine and the Journal read it so (`runStartTask` in `gatheringRunSnapshot.js`).
   So Save blocks exactly the tiers an attempt refuses, an ambiguous failing tier whatever the failure result policy, and asks no set for a tier with no name, which never awards.
7. A routed task with no system routed `rollFormula` reports a GM-fix-required
   misconfiguration diagnostic and does not resolve.
8. A `product: 'count'` routed check reads no target and no `rollFormula`; it rolls the
   structured count pool instead (see `resolution-modes/spec.md` § Structured Count Evaluation)
   and grades its required count from the task's non-null `successesOverride`, else `pool.required`.
   A count refusal — an unresolved pool, an invalid die, explode, cancel, or the settled pool
   itself — answers `misconfiguredOutcome` with code `CHECK_TARGET_INVALID`, exactly as a sum
   target refusal does, before any roll
   (a start whose check cannot be worked out, or whose Progressive setting no roll can satisfy,
   is refused earlier; see Simple outcome rules item 3).
   Gathering's progressive mode supports `product: 'count'` the same way, through the
   shared progressive runner; the d100 drop roll is unaffected either way.

### Failure-Result Path

What a failed attempt spends is a separate setting (Gathering Economy and Stamina, Requirement 15); this path decides only what it produces.

`gatheringCraftingCheck.failureResultPolicy` governs whether a failed gathering check may
produce a result, and gathering has the path that makes it meaningful:
`_resolveRoutedFormulaOutcome` carries a matched FAILURE tier's result group through
instead of returning bare.

The policy applies in Routed by check, in Simple when its check rolls, and in d100.
Checks › Gathering's failure result card and Gathering Settings › Rules both write it, through the
same store method: Rules' Map failure tiers in a Routed system, and its Award gathering results on
failure in a Simple system, unavailable until then, and in a d100 system (`ui-system-studio`).
Turning either off writes `never`; turning it on writes `perRecord` from `never` and keeps
`always`.

**The award gate is MIRRORED, and BOTH halves are policy-gated together.**
`_terminalSideEffectPlan` carries an `outcome.status === 'succeeded'` gate around result
PLANNING and `_commitTerminalSideEffects` carries the identical gate around result
CREATION; both run in sequence on both flows, and the plan's `createdResults` is what
feeds the run record, the API response and the chat card.
Gating only the commit half creates items on the actor that the run record, the response
and the chat card all report as zero — a state an item-count-only assertion cannot detect.

**Three dispositions never participate in failure awarding, whatever the policy:**

1. A `failureOnBreak`-flipped attempt — the tool-breakage realm rule sets
   `status = 'failed'` and clears `resultGroups`.
   That is a VOIDED SUCCESS, not an authored failure.
2. A `null` outcome name — a fixed-tier total outside every authored range.
   There is no tier, so there is no authored failure output to select.
3. A `ROUTED_TIER_UNROUTED` misconfigured outcome (item 6 above).

A `failureOnBreak` void also empties the Failure set of a d100 attempt that had already failed.
Only an opt-in marker, never the presence of groups or a failed status, admits an outcome to this path: the routed failure seam's, and a failed d100 outcome's.
A failed d100 outcome, whatever failed it, carries the task's Failure set as its result groups and sets the marker while it holds a set, replacing the rows a `failureWithEvent` outcome reports.
Task failure feedback still runs on a failed d100 outcome.
The default feedback, which a task with no `failureOutcome` shows, says the attempt brought back its failure results when its Failure set was awarded with at least one result, and that nothing was produced otherwise, in every mode.

Gathering has no consumption block and gains none; `task.failureOutcome` dispatches
through `_applyFailureFeedback` exactly as before and **is emitted by ALL THREE
gathering-task rebuilds** — both library whitelist rebuilds AND the engine-facing runtime
task builder — where it was emitted by none, so the field was unpersisted AND unread at
roll time.
The Checks Studio's gathering On-failure section cross-references it read-only.

Task normalization and composition preserve routed mode and authored result groups, so this path executes for routed tasks.
A policy-permitted failure result requires exactly one success set listing the failing tier.
No listing set means the record authors no failure output and produces nothing, including under `always`; several resolve to `ROUTED_TIER_AMBIGUOUS` misconfiguration.
The task-authoring controls are separate from this contract.

### Reserved Keywords

Reserved failure keywords (an outcome tier name in this set takes the failure
path, and a `ResultGroup.name` may not collide with any of them):

- `f`
- `fail`
- `failed`
- `failure`
- `miss`
- `missed`
- `m`
- `none`
- `nothing`
- `whiff`
- `whiffed`
- `hazard`
- `danger`
- `complication`
- `trap`
- `oops`

### Validation

1. The selected system must configure a routed gathering check `rollFormula`.
2. `resultGroups` must contain at least one entry.
3. `ResultGroup.name` values must be unique under trim-normalized, case-insensitive comparison.
4. `ResultGroup.name` may not collide with any reserved failure keyword.
5. A straight or routed gathering task's result ids MUST be unique across all of the task's result groups, and the task editor refuses to save such a task that repeats one, because its result rows are addressed by result id.

## Progressive Task Resolution

### Purpose

Resolve ordered gathering results from a numeric check value.

### Semantics

- A progressive task has exactly one `resultGroup` whose ordered `results` are evaluated by the referenced `Component.difficulty`.
- Result rows do not carry their own progressive difficulty; inline result-level difficulty is invalid drift from the component-canonical validation model.
- The task must have a `check` capable of returning a numeric `value`.
- The task may optionally return a terminal `status` of `success` or `failure`.
- If `status === "failure"`, no gathered results are created and the failure path is taken immediately.
- If no results are awarded and no explicit success path is taken, the attempt is treated as a failure.

### Award Modes

Progressive gathering reuses the award semantics from `resolution-modes/spec.md`:

- `equal`
- `exceed`
- `partial`

A Progressive task's Result Order Permission, `allowPlayerResultReorder` (absent reads `true`), decides whether a player's order replaces the authored one.
The starting client sends the order with its start; the GM keeps its string ids that name the task's results, once each, and drops it for an opaque start, a task that forbids re-ordering, or a task that is not Progressive.
The order is stored on the run's start snapshot, and the award spends the steps in that order, reconciled as `resolution-modes/spec.md` § Reconciliation contract states, recording it as `resolutionMeta.resultOrder`.
An attempt with no snapshot, and a blind draw, spend in authored order.
The permission is read from the start snapshot, so turning it off mid-run leaves that run's order in place, unlike salvage.

Gathering alone adds `gatheringCraftingCheck.progressive.awardStages`, `all` or `highest`, which decides which of the steps the value covered are granted.
`all` grants every awarded step, as the award loop reports them, and is what an absent or unknown value reads as.
`highest` grants only the last step of the awarded prefix; the earlier steps still spend the value, and the run's award report lists them as `metResultIds`.
`partial` with `highest` reads as `all`, because a partial award grants every step it reaches.
A value that covers no step grants nothing under either.
The award report carries `metResultIds` only when a step was met and not granted, so a system that stores no `awardStages` records every run exactly as before.
A timed or blind run reads `awardStages` from its start snapshot, as it reads the rest of the check.
Under `highest`, the granted step is the last covered one in the order spent, the player's where it applies.

| Checks card | `awardMode` | `awardStages` |
| --- | --- | --- |
| Award every step met | `equal` or `exceed` | `all` |
| Award the highest step only | `equal` or `exceed` | `highest` |
| Allow a partial award | `partial` | `all` |

Leaving the Partial card for another card restores `equal`, the comparison The roll shows as Meets or beats; moving between the other two keeps the comparison.

### Check Contract

A formula-only progressive check resolves to a numeric result, optionally carrying a terminal status:

```js
{
  status?: "success" | "failure",
  value: number,
  description?: string,
}
```

The check is formula-only — there is no provider discriminator and no macro support on this surface; the `formula` is evaluated against the selected actor through the system-agnostic expression adapter to produce the numeric `value`.
Value-only check results are neutral and remain eligible for progressive award evaluation.
They do not force a terminal success or failure status.
Diagnostics from the check evaluator (missing formula or a malformed numeric result) abort resolution as misconfiguration/evaluation errors; they do not create failed gathering history, failure feedback, tool usage, or result items.
A summed roll-under progressive check refuses before any roll, and a start refuses it before anything is spent as a misconfigured task, `TASK_MISCONFIGURED`, which the listing shows outside a blind place, Attempt off; a run that reaches its roll answers through the same diagnostic path, with `reasonCode` and diagnostic code `CHECK_TARGET_INVALID` and the check result's `data.targetRefusal` (`progressive-under`); a progressive target source is otherwise inert.
The shared d100 drop roll is never graded by a check evaluation.

### Validation

1. `check` must be present.
2. `progressive` config must be present.
3. `resultGroups` must contain exactly one group.
4. The single result group must contain at least one ordered result.
5. Every referenced `Component` must have `difficulty >= 1`.
6. If a check resolves to `failure`, progressive awarding is skipped.
7. A start refuses with `TASK_MISCONFIGURED`, before anything is spent, a task with a step whose component has no finite difficulty of at least 1; a difficulty changed after start is still refused at resolve as `INVALID_PROGRESSIVE_DIFFICULTY`.

### Component Complications

A progressive gathering attempt fires the component complications its committed award earned, on the contract `resolution-modes/spec.md` § Component Complications defines, unless the system's `rules.progressiveComplications` is `false`.

1. The firing point is inside the terminal side-effect commit, WITHIN the guard that decides whether the outcome awards results at all, and immediately AFTER the award.
   An outcome that guard refuses awarded nothing, so its stages never happened and it fires nothing.
   An attempt an event fails is such an outcome: it awards nothing, its `resultGroups` are cleared, its `resolutionMeta` records `voidedBy: 'event'`, and it fires no complication, `stageMissed` included.
   The chat card is posted by the caller, after this.
2. The order the award spent is fire order: the order on the run's start snapshot where the task allows re-ordering, else the authored order, the same rule § Award Modes states for the award itself.
   Under `highest`, a step covered but not granted is bucket `met`: it causes no complication, whatever that complication's conditions are.
   The rule is read when the run ends, not from its start snapshot, so a run started before the rule existed fires nothing for its met step either.
3. **An attempt aborted by the `fail` invalid-cost policy fires NOTHING.**
   Progressive gathering is the one activity that treats an invalid progressive difficulty as a hard misconfiguration rather than a skip, and it aborts before the award, so the firing point is never reached.
   That is the same rule the crafting misconfiguration gate states, and for the same reason: a GM authoring gap is not a narrative outcome.
4. **The macro contract is CROSS-ACTIVITY and is defined in `recipes-and-steps/spec.md` § Complication Macros**, which this domain references rather than restates.
   Everything there applies unchanged to a gathering-fired complication: GM-authoritative execution, the addressing-only relay payload, the attested-sender and actor re-authorization rules, the drop when no GM is connected, and the tolerate-running-twice rule.
5. `rules.progressiveComplications` is the gathering-only switch for this contract, and crafting and salvage have no such switch.
   When it is `false` the attempt fires nothing and runs no complication macro, whatever the award earned.
   The value is read from the rules the attempt resolves against, which for a run with a start snapshot is the snapshot's, so editing it mid-run does not change that run.
   Gathering Settings › Rules sets it as Component complications, the component complications of a progressive attempt, in a Progressive system (`ui-system-studio`).
   Task normalization and composition preserve the progressive mode; straight and routed never substitute for its accumulated-budget resolution.
   Progressive gathering's tests MUST drive the progressive outcome resolution and the terminal commit DIRECTLY: an end-to-end gathering test of this passes VACUOUSLY, asserting that nothing fires on a d100 attempt, which is true whether or not any of it works.

## Execution Lifecycle

Gathering is a single-attempt, single-step workflow.
There is no multi-step gathering state in this phase.

### Start Flow

1. Resolve the environment, task, crafting system, and actor.
2. Reject if the game is paused.
3. Reject if the environment or task is disabled.
4. Enforce scene access rules when `sceneUuid` is present.
5. Evaluate task visibility for the selected actor.
6. For blind environments with unrevealed tasks, resolve the selected task through the configured blind-selection logic before task-specific spend, provider, or terminal resolution.
7. Reject if the actor already has an active gathering run for the same `taskId`.
8. Validate required Tools (`task.toolIds` and `task.toolAlternatives`) against the selected acting actor.
9. Evaluate node availability after visibility/access/tool guards and before stamina spend, provider execution, terminal history, or result creation.
10. Resolve condition modifiers before check/provider execution when they affect check difficulty, yield, stamina cost, risk, encounter chance, or availability.
11. Validate and spend stamina only after all earlier start guards pass and before accepted terminal or timed run creation.
12. Validate the selected task's configuration for the chosen resolution mode, including `failureOutcome`, before invoking providers or writing terminal side effects.
13. Snapshot economy-relevant data for the attempt, including current conditions, risk level, stamina cost/spend, node depletion, and encounter hook state where those features are enabled.
14. If `task.timeRequirement` is absent:

- return `accepted: true`,
- return `started: true`,
- resolve the routed, progressive, or d100 terminal outcome,
- do not create an active run,
- plan `createdResults`, `usedTools`, and `checkResult` before post-history commits,
- write exactly one terminal history entry for `succeeded` or `failed` outcomes with those planned refs,
- abort without result creation, tool usage, or failure feedback if terminal history persistence fails,
- create gathered result items on the selected actor only when the outcome is `succeeded` after terminal history persists,
- do not create gathered result items when the outcome is `failed`,
- apply tool usage/breakage for the terminal attempt after the outcome is known, terminal history persists, and only against the selected actor,
- apply configured or default failure feedback on failed outcomes after terminal history persists,
- apply accepted node depletion and encounter reporting only after the relevant state transition is persisted enough to avoid duplicate or uncommitted output; the command that takes a unit runs on the active GM and writes it there, so no depletion is relayed,
- for non-GM blind attempts, redact task identity, result details, tool details, provider diagnostics, check internals, and sensitive encounter details from player-facing responses and persisted terminal history.

1. If `task.timeRequirement` is present after all start guards and task validation pass:

- create exactly one active gathering run,
- set run status to `waitingTime`,
- persist a time gate derived from the declared duration,
- persist the condition/economy snapshot needed to resolve or explain the run at completion,
- return the in-progress run state to the UI,
- do not pass `usedTools` or `createdResults` into waiting-run creation,
- do not write terminal history,
- do not apply tool usage/breakage,
- do not create result items.

### Award Item Stacking

These rules govern the **gathering** award, and only it.
The companion-facing `awardComponents` member stacks by rules of its own, stated in `companion-api/spec.md`; two capabilities one word apart must cross-reference each other, or the wrong rule gets applied to one of them.

A fresh award may stack onto an existing owned item carrying a value at the configured stack-quantity path, only through the list-aware Component Item Matching resolver named in the data-models spec, supplied the awarding system's resolved component set and system id.
The stack-quantity path is tested for presence, not numericality: a stored non-numeric value still counts as stackable, so a system that stores the count as a string does not silently stop stacking.
An award must never be folded into an owned item that resolves to a different component than the award source.
The award source may be a resolved Foundry Item or a bare component; an Item's identity is resolved through the resolver, a bare component's identity is itself, and never a source Item's Foundry document `.id`.
A candidate is skipped only when both the source and the candidate resolve to components and those components differ; if either does not resolve, stacking falls back to shared raw source references exactly as today.
Residual: when neither side resolves (an un-stamped or cross-system world where claimed ids name nothing in the set), stacking uses raw source references, so a flagless unrelated stack sharing a `duplicateSource` can still stack — the intended load-bearing fallback.

Immediate terminal outcome resolution is current `startAttempt` behavior for non-timed tasks.
Timed backend completion/resolution, timed result creation, timed tool side effects, timed terminal history writes, timed cancellation for missing references, and misconfiguration cleanup are current module-private `GatheringEngine.processWorldTime(worldTime)` behavior.
Module bootstrap constructs and loads the gathering runtime internally after systems load, wires environment-store cleanup callbacks to `GatheringRunManager`, exposes the store/run/evaluator getters plus narrow viewer-enforcing `listGatheringForActor(options)` and `startGatheringAttempt(options)` methods, and dispatches ready/updateWorldTime processing to `processWorldTime(worldTime)` with error isolation.
The raw engine instance is not public.
The current GM admin `Environments` editor is gated by the selected system's `features.gathering`, lists cloned environment records from the store, exposes a cloned selected draft, edits name, description, enabled state, selection mode, and scene UUID, tracks selected-draft dirty state, provides visible save/cancel actions, and falls back to a valid active tab when the environment tab is no longer visible.
Creating an environment persists a disabled draft shell; task content is composed from the system task library — the environments editor authors the environment's library-task composition (`enabledTaskIds` in manual mode, `forcedTaskIds` in automatic mode) rather than any inline task list, and inline Environment Tasks no longer exist (task authoring lives in the system Task Library editor).
Duplicate, delete, and reorder use environment-store methods, and delete requires confirmation before the store cleans referenced gathering runs.
A finished run that still owes an award choice is kept once by that clean-up, as § Destructive Change and Clean-up Rules says.
The editor's per-environment overrides (drop-rate adjustments, event ordering, blind-selection weights) are wired from the root into the tab, and the tab delegates those mutations to the admin store; base task fields, result groups, tool references, visibility gates, progressive/check config, time requirements, and failure outcomes are authored on the library task in the Task Library editor, not inline on the environment.
Managed item options are prepared by the admin store/root and passed into the environments tab; the tab does not perform Foundry lookups.
Progressive difficulty is displayed from selected managed component difficulty and is not persisted inline on result rows because canonical store validation uses managed component difficulty.
Dirty environment draft confirmation, save-blocking validation/accessibility presentation, the player-facing gathering app, the Items Directory `Gathering` action, dedicated gathering app registration, scene-linked runtime integration coverage, hook-driven timed completion coverage, and harvesting boundary regression coverage are implemented.
Live Foundry validation remains conditional for future runtime-specific or screenshot-required work.

### Completion Flow

When world time advances to or past a run's `timeGate.availableAt`, the backend gathering runtime resumes matured `waitingTime` runs through `GatheringEngine.processWorldTime(worldTime)`:

0. Resume matured runs on exactly one client.
`updateWorldTime` is a synced hook that fires everywhere and the matured-run scan is not restricted to the acting client's own actors, so resumption is gated to the primary GM.
Resumption is not a read: it writes run flags, creates gathered result items, applies tool usage, posts chat, and depletes nodes, and a terminal-history write returning "already completed" is a race against a server round-trip rather than a lock, so an ungated scan double-applies every one of those effects.
Where no GM is connected, matured runs stay waiting and resolve when one joins and world time next advances.

1. Re-resolve the environment, task, crafting system, and actor.
For a run persisted under the blind marker, the task and the start-time snapshot come from the world-scoped blind run record rather than the actor flag; a run whose record is gone resolves nothing and is cancelled through the missing-reference path with blind redaction, rather than resolving against an arbitrary task.
2. If required references are missing, cancel the run and move it to history with a terminal status, with blind redaction where an opaque blind environment can still be resolved.
3. If the task, as its start snapshot holds it, is misconfigured at resume time, or a Tool it requires is gone from the library or disabled, close the run without result items, tool usage, or failure feedback, and require a fresh manual start after the task is repaired.
   A run with an execution journal closes to a `cancelled` history entry, its journal intent `cleared` for reason `misconfigured`, whether the Journal's Finish or world time reached it, and whatever its start consumed.
   An untimed attempt refused at its roll, as on a Routed success outcome with no result set, closes the same way and has spent nothing.
   Its one effect, the release of its blind reservation, is planned with what its start spent, `startStamina` and `startNode`, so the Journal reads it as closed by Fabricate and shows that spend; nothing is returned.
   A run kept blind is stored as the generic blind entry, with the blind marker for its task and no spend, as every other blind ending is.
   A crash inside the close leaves the entry in history flagged `recoveryRequired`, and recovery never replays the release.
   A run with no execution journal is cleared without terminal player history, as before.
   A run an older release left with its clean-up effect `clearInvalidGatheringRun` applying stays active and flagged `recoveryRequired`, with no way to close it (#3902).
4. Resolve completion-time condition/economy behavior from the persisted run snapshot unless the GM explicitly configured completion-time conditions.
5. Resolve the terminal outcome:
   - routed result group
   - progressive awarded results
   - d100 drop rows and events
   - failure
6. Plan terminal `createdResults`, `usedTools`, `checkResult`, stamina/node evidence, and encounter evidence where enabled.
7. Remove the run from `active`, prepend it to `history`, and return the terminal result by calling `GatheringRunManager.completeRun()`.
8. If `completeRun()` returns `null` or throws, report a completion error and do not create result items, apply tool usage, run failure feedback, or emit terminal chat.
9. If the outcome is `succeeded`, create the resolved result items on the actor only after terminal history persists.
10. If the outcome is `failed`, do not create gathered items, and execute configured special-outcome text or macros only after terminal history persists.
11. Degrade or destroy used tools for the terminal attempt only after terminal history persists.
12. For non-GM blind timed completions and cancellations, redact real task identity, result details, tool details, provider diagnostics, check internals, and sensitive encounter details from player-facing responses and persisted terminal history; persisted terminal history may use a generic blind marker instead of the real `taskId`.

### Rich Lifecycle Evidence

1. Start guards evaluate node availability and stamina after existing environment/task/scene/visibility/tool guards pass and before terminal resolution begins.
For blind runs, node availability is net of outstanding reservations.
2. Timed runs preserve the condition/economy snapshot needed to resolve or explain the run at completion.
For blind runs that snapshot is preserved in world-scoped state a player may not write, not on the actor's own run record.
3. If conditions are intended to affect completion rather than start, that behavior must be configured explicitly and visible to the GM.
4. History entries should include redaction-safe summaries of stamina spent, node availability changes, condition modifiers, risk, and encounter outcomes.
5. Blind environments continue to redact real task identity, hidden results, provider diagnostics, and sensitive encounter details for non-GM users.
That redaction applies to what is written as well as to what is read: a persisted blind run must not name its task, its result rows, or its tools.

## Rich Gathering APIs and Hooks

### Requirements

1. Fabricate exposes documented APIs for listing rich gathering environments for an actor, starting a gathering attempt, inspecting GM-only environment state, manually restocking nodes, manually setting stamina, and revealing or clearing blind-task discovery where permissions allow.
2. Fabricate exposes `game.fabricate.gathering.getConditions()` for current global conditions and tag vocabularies.
3. Fabricate exposes `game.fabricate.gathering.setWeather(weatherTag)`, `setTimeOfDay(timeOfDayTag)`, and `setConditions({ weather, timeOfDay })` for authorized GM/API callers.
3a.
Fabricate exposes location-aware gathering APIs: `getPartyStore()`, `getRealmStore()`, and `getLocationService()` (support seams); the player-callable `getLocationForActor({ actorId | actor, systemId })` returning a redaction-safe current-realm summary; and the GM-only mutators `setPartyRealmOverride({ partyId, systemId, realmIds })`, `clearPartyRealmOverride({ partyId, systemId })`, `revealRealmForActor({ actor | actorId, systemId, realmId, source?, partyId? })`, and `hideRealmForActor({ actor | actorId, systemId, realmId })`.
The old `*Region*` helper names (`getRegionStore`, `setPartyRegionOverride`, `clearPartyRegionOverride`, `revealRegionForActor`, `hideRegionForActor`) are retained as deprecated delegates that warn once and forward. `getLocationForActor` returns raw realm ids only to GM viewers and routes every realm label through the disclosure-safe model.
The GM mutators reject non-GM callers, and `revealRealmForActor` validates that the realm exists in the world realm library before writing; `systemId` only gates whether realms are enabled for that system.
3b.
Fabricate exposes a **player-safe selectable-actor listing API** for the unified-window Actor selection bar.
For the calling user it returns the **player-character** actors — the actor type(s) a system designates as player characters — that the user owns (non-GM) or all such actors (GM), as redaction-safe display records of the form `{ id, uuid, name, img }` and no other actor internals. "Player character" is a CONCEPT whose actor-type set is GM-configurable per world through the predicate `isPlayerCharacterActor`: `'character'` always counts, and a GM may add further actor types the active game system declares (`resolvePlayerCharacterTypes()`) through a settings-menu picker.
This selection predicate combines ownership (player owns / GM sees all) AND the player-character concept; it is **distinct from gathering attempt authorization** and must not reuse, modify, or narrow the ownership-based attempt-authorization predicate.
An owned non-player-character actor therefore remains attempt-authorized but does not appear in this list, and the API must not leak GM-only actor state.
3c.
The selected gathering actor persists across reloads and tab switches through the existing `fabricate.lastGatheringActor` client setting; no new persistence key is introduced.
A remembered-actor accessor reads and writes that setting, and `listGatheringForActor(options)` defaults `rememberedActorId` to the persisted last-gathering actor (or `null` when unset) while an explicit `rememberedActorId` in `options` overrides the persisted default.
The listing resolves `rememberedActorId` against the **ownership** selectable list, not the player-character list, and remains authoritative for a given fetch; a persisted owned non-player-character id MAY therefore be resolved and gathered as that actor on the first fetch, after which the shared selection store converges by falling back to a player character and re-persisting.
The single-source-of-truth guarantee for the selected gathering actor holds **after convergence**, not necessarily on the very first fetch when a legacy non-player-character id is persisted; startup preference cleanup stays ownership-based and does not clear an owned non-player-character id.
The unified-window gathering view passes the live shared-store selection as `rememberedActorId`, and on first load (empty shared selection) adopts the listing's resolved `selectedActorId` **at most once and only when that id is present in the shared store's player-character selectable list**, idempotently and without re-adoption or ping-pong on subsequent fetches.
4. Condition mutation APIs reject unauthorized player callers and invalid tags before persistence.
5. Public player APIs enforce the same visibility, scene/access, blind redaction, stamina, node, and provider-diagnostic secrecy rules as the UI.
6. GM APIs may expose full diagnostic and hidden task state when called by an authorized GM context.
7. Hook points should exist before and after major lifecycle events: environment listing, task visibility evaluation, condition modifier resolution, stamina calculation, stamina spend, node availability evaluation, node depletion, attempt start, provider resolution, encounter resolution, result creation, history write, chat message creation, respawn, manual restock, manual stamina adjustment, and blind reveal.
8. Hooks can observe or modify only the phases explicitly documented as mutable.
Read-only phases must not allow mutation.
9. Hook payloads include stable ids and redaction-safe display data for player-facing hooks, plus full GM data only for GM-authorized hooks.
10. Hook and API errors are isolated and reported as diagnostics without corrupting gathering state.
11. APIs that mutate stamina, node counts, condition state, or reveal state validate permissions and write auditable history or GM log evidence where practical.
12. Developer-facing contracts avoid direct dependency on Foundry globals from presentational Svelte components; Foundry access remains in runtime/service boundaries.

## Public Gathering Hook Publication

### Purpose

Fabricate publishes a documented, stable set of Foundry hooks on gathering completion so other module authors can react to gathering outcomes (successes, failures, and triggered encounters) without depending on Fabricate internals.
This realizes the integration surface promised by `Rich Gathering APIs and Hooks` requirement 7 for the attempt-completion and encounter-resolution phases as a versioned public contract.
It complements `Integrations` (`openspec/specs/integrations/spec.md`), which governs graceful, opt-in companion-module behaviour.

### Properties

- `fabricate.gathering.attemptCompleted` — fired once for every terminal gathering attempt.
- `fabricate.gathering.eventTriggered` — fired once per encounter/event the attempt triggered.
- The published hook names are exposed for reference on `game.fabricate.api.HOOKS.gathering`.

### Requirements

1. Fabricate fires `fabricate.gathering.attemptCompleted` once per terminal gathering attempt (subject to the publishing-client rule in requirement 9), covering both success and failure and both immediate resolution and matured timed runs.
2. The hook fires after the attempt's side effects (result creation, tool usage, failure feedback, chat output) have been committed, so subscribers observe the final, authoritative state.
3. The completion payload is a cloned, JSON-serializable object carrying a `schemaVersion`, the `status` (`succeeded` | `failed`), the resolution origin (`initiatedBy`: `immediate` | `timed`), the world time, stable identifiers and display names for the actor, crafting system, environment, and task, the run id and status, the risk level and condition snapshot, the gathered items, the used tools, the triggered events, and the normalized check result.
It also carries `realmIds`, the ids of the realms the character was in when the attempt was made, read from the same current-realm resolution and viewer disclosure that location eligibility uses.
A timed attempt records them on its run when it begins, so the payload names where it began, wherever the party is when it matures.
A secret realm the initiating viewer has not discovered is left out, as it is from that viewer's gathering view, and adding the field leaves `schemaVersion` at `1`.
`realmIds` is `[]` when the character was in no realm, only in such hidden realms, or realms are off for the crafting system, so an empty list never hints at a secret.
It is `null` for a stored run recorded without it, which loads unchanged, and when the realm reading throws, which never fails the attempt.
A matured run does not read the realms again.
It also carries `blind`, `true` when the attempt's environment is blind whoever is viewing, the redacted payload of requirement 6 included.
A timed attempt is blind when its environment is blind as it finishes, or when its run carries the `blind:` task marker of a player's blind start, and a player's payload for such a run is redacted as requirement 6 describes.
4. Fabricate fires `fabricate.gathering.eventTriggered` once per triggered encounter, with the event and the shared attempt context (actor, crafting system, environment, task, run, status) so a subscriber reacting to a single encounter has full context.
5. Publication is always-on (no setting gates it), mirroring Foundry's own document hooks, and is harmless when no subscriber is registered.
6. Published hook payloads respect blind-task redaction: for an opaque blind attempt (a non-GM viewer of a blind task) the completion payload omits the task identity, `realmIds`, gathered items, used tools, events, and check result, and no per-encounter hook is fired.
7. Hook publication never throws into the gathering flow; payload construction and emission are guarded so a malformed source object or a subscriber error is caught, logged, and does not affect the attempt outcome or the response returned to the caller.
8. The published hook names and payload shape are a public, backwards-compatible contract within a major version; the payload carries `schemaVersion` to signal future evolution.
The payload exposes a public projection of gathered items and used tools and does not leak internal breakage diagnostics (`evidence`, `mode`).
Under `checkDriven` authority a tool-breakage entry may carry a human-readable `reason` (e.g. "1d20 group rolled 1"); the `reason` is public-safe and may surface in run/chat output, but `evidence` and `mode` stay stripped from the public projection.
9. Publication occurs on the client that resolved the attempt: immediate attempts publish on the acting client, while matured timed runs publish exactly once, on the primary GM client, to avoid multi-client duplication.
Matured runs are themselves resolved only on the primary GM (see "Completion Flow"), so this is defence in depth rather than the sole guard.

## Party Change Signals

### Purpose

Fabricate publishes two Foundry hooks that tell a companion when to read a gathering party again, so it need not poll the party store or the realm resolution.
They carry identifiers only, never anything the reader could not already read.

### Properties

- `fabricate.gathering.partyMembershipChanged` carries `{ partyIds: string[], actorUuids: string[] }`.
- `fabricate.gathering.partyRealmsChanged` carries `{ partyId: string }`.
- Both names are exposed on `game.fabricate.api.HOOKS.gathering` as `PARTY_MEMBERSHIP_CHANGED` and `PARTY_REALMS_CHANGED`, and both payloads are frozen.

### Requirements

1. Both hooks SHALL fire with `Hooks.callAll` on every connected client after ready, each client computing its own payload for what its user may read; no socket message carries them.
2. A GM's client SHALL hear about every party, and a player's client only about a party with a member that player owns.
A player SHALL NOT be told that a party they have no character in changed, moved or exists, and a party they left is named only in the change that removed their character.
3. `partyMembershipChanged` SHALL fire once per replicated change to the `gatheringParties` setting that moves any actor between enabled parties, after that client's party store has reloaded.
Membership counts enabled parties only, so disabling or enabling a party with members moves them, and a party's travel actor is not a member.
`partyIds` names the touched parties the user may read before or after the change, in party order, and `actorUuids` names the actors who joined or left those parties.
A change that moves no actor, such as a rename, fires nothing.
4. `partyRealmsChanged` SHALL fire once per party whose realms, as this user reads them through `getGatheringPartyCurrentRealms`, or whose members' discoveries readable by this user, have changed.
It is compared after a party change, a change to `travelConfig` or `craftingSystems`, a settled move of the party's travel actor, a member actor's creation or deletion, and an update to a member's discovery flag or ownership in any update form (set, replace `==` or delete `-=`), or a replace or delete of `flags`, `flags.fabricate` or `flags.fabricate.fabricate`.
A Scene Region created, edited or deleted in a world with a travel marker is compared once, `REGION_SETTLE_MS` (250 ms) after the last edit of a burst, because a region edit cannot cheaply be traced to the markers under it.
A token that is no party's travel marker is tested before its move is awaited, and is never compared.
The comparison alone decides whether the hook fires: a change that leaves the user's reading the same, such as a marker moving within one realm, fires nothing.
5. `partyRealmsChanged` SHALL NOT carry realm ids or names, so a payload never reveals a secret realm; a reader reads the realms again and is answered what it may see.
6. Every client SHALL reload its party store from the replicated `gatheringParties` setting, so the realms and party reads on a player's client follow the GM's edits.
7. A signal SHALL never throw into Foundry's hook dispatch or the setting bridge; a failure is caught and logged.

- Scenario: a GM moves a character from party A to party B, and every GM client fires `partyMembershipChanged` with `{ partyIds: ['A', 'B'], actorUuids: [<the character>] }`; a player owning a character in B alone hears `{ partyIds: ['B'], ... }`, and a player in neither hears nothing.
- Scenario: a party's travel marker settles in a secret realm, and its member's player hears `partyRealmsChanged` with only the party id.

## Gathering Chat Messages

### Requirements

1. A crafting system or gathering environment should allow GMs to configure whether gathering attempt chat messages are created.
2. Chat output may be configured for attempt started, immediate success, immediate failure, timed completion, cancellation, encounter outcome, node depletion/restock, stamina spend/regeneration, and blind discovery.
3. Chat messages respect blind task redaction and non-GM information disclosure limits.
4. Chat messages should include actor, environment, task label or blind-safe generic label, condition summary, stamina spend where visible, risk where visible, and result/failure/encounter summary where visible.
5. GM-only diagnostics may be whispered or otherwise restricted to GMs.
6. Chat message creation occurs only after the relevant state transition is accepted or persisted enough to avoid announcing events that later fail to commit.
7. Chat output is customizable by localization and may be customizable by macro/provider where approved.
8. A gathering result card adds the run's own facts, read from the run as its record reads them:
   - a failed card names its reason in player words, by its cause (the check, its Routed outcome, a total outside every outcome, no award step, a broken tool, an event, a trigger or the d100 rule), and never names a trigger or says an event was forced;
   - a Routed card names the outcome its roll landed on;
   - a successful Progressive card says how many award steps it awarded of all its steps, counting the steps reached and the one partly reached; a failed card names no steps, since the run keeps none when it fails;
   - a card lists what the attempt's start used up under one "Consumed" section, whatever the verdict, while a broken tool stays under "Tools Broken" and an unbroken tool is never listed;
   - a failed card that brought nothing back says so.
9. None of the lines in 8 appear on the card of a run in an opaque blind place, a run whose task identity is hidden, or a run that started blind, whose check was secret.
   The verdict, the generic task label, the events that fired, the complications and the broken tools stay as they are.
10. Every gathering result card, whether 9 hides its facts or not:
    - names each item on it, used up, brought back or broken, by the name and picture the run recorded, then its item's, then its component's, as the Journal reads them;
    - draws neither a failed card's "nothing brought back" nor a success's "nothing found" while the run still owes the player a pick.

## Misconfiguration Errors

The following are GM-fix-required errors, not player-facing failure outcomes:

- invalid provider configuration
- unresolved result-group name routing
- invalid component references
- invalid progressive difficulty configuration
- invalid `failureOutcome` configuration

Misconfiguration-aborted attempts:

- do not create or advance active runs
- do not degrade tools
- do not create history entries as terminal player attempts

Resume-time misconfiguration for an existing waiting run additionally removes the active run so the actor is not permanently blocked by one-active-run-per-task semantics.
After the GM repairs the task, the player must start a fresh gathering attempt; the cleared run is not resumed.

A start-path `TASK_MISCONFIGURED` blocked reason carries `data.errors`, the task-configuration messages, and a resolution-path one carries `data.diagnostics`, which holds diagnostic codes and message keys and never raw messages.
Both are `null` for a non-GM viewer of a blind environment.
Only a GM's client surfaces them in the refusal notification.

## Run Tracking and Persistence

### Actor History

Gathering history is stored on the acting actor:

```js
Actor.flags.fabricate.gatheringRuns = {
  active: {
    [runId: string]: GatheringRun,
  },
  history: GatheringRun[],
}
```

```js
GatheringRun = {
  id: string,
  actorUuid: string,
  userId: string, // the user who REQUESTED the run, never the client that applied it
  craftingSystemId: string,
  environmentId: string,
  taskId: string,
  status: "inProgress" | "waitingTime" | "succeeded" | "failed" | "cancelled",
  startedAtWorldTime: number,
  updatedAtWorldTime: number,
  completedAtWorldTime?: number,
  timeGate?: {
    requiredSeconds: number,
    availableAt: number,
    initiatedAt: number,
  },
  checkResult?: object,
  usedTools?: Array<{
    actorUuid: string,
    itemUuid: string,
    quantity: number,
  }>,
  createdResults?: Array<{
    actorUuid: string,
    itemUuid: string,
    quantity: number,
  }>,
}
```

### History Retention

- `gatheringRuns.active` contains only non-terminal runs (`inProgress` or `waitingTime`).
- `gatheringRuns.history` is ordered most-recent-first.
- `gatheringRuns.history` is capped at **50** entries per actor, on every read and write.
- When a terminal entry beyond the 50th is written, the oldest entry that owes no award choice is discarded immediately.
- A run that still owes an award choice is never evicted by the cap, which counts only the other runs, so history holds one entry past 50 for each such run.
A clean-up that would drop it settles the choice `forfeited` and keeps the run until the next clean-up.
- For non-GM blind immediate and timed attempts, persisted terminal history must avoid real task identity, result details, tool details, provider diagnostics, and check internals.
GM-started blind attempts may retain real task/result details for inspection.
The one exception is the player's own award choice: once the attempt is over it names its alternatives, and once settled, what was picked and what that awarded; nothing else the run gave is written.

### Active Run Constraints

- Within one actor's `gatheringRuns.active`, at most one active run may exist for a given `taskId`.
- Different task IDs may run concurrently unless a future spec adds stricter environment-level concurrency rules.
- A run with `status === "waitingTime"` still counts as active for this constraint.

## Destructive Change and Clean-up Rules

This spec follows the principles of `destructive-changes-and-migrations/spec.md`.
Deleting a crafting system, an environment or a task removes the actor runs that reference it, active and finished.
A finished run that still owes an award choice is the exception: it is kept once, its choice settled `forfeited`, and the next clean-up drops it.

### Delete Environment

When an environment is deleted:

1. Remove actor active runs and history entries referencing the deleted `environmentId`.
2. Remove or ignore any stale task references nested under that environment.
3. This environment-store cleanup is destructive record cleanup, not terminal player cancellation history.

### Delete Task

When a task is deleted from an environment:

1. Remove actor active runs and history entries referencing the deleted `taskId`.
2. This task cleanup is destructive record cleanup, not terminal player cancellation history.

### Resume Missing References

If a waiting run reaches its time gate and the backend runtime can no longer resolve the actor, crafting system,
environment, or task needed to complete it, that runtime completion path treats the run as terminal cancellation:

1. Remove the run from `active`.
2. Prepend a `cancelled` history entry.
3. Do not resolve results, apply tool usage, or run failure feedback.

This cancellation path is distinct from deliberate environment-store destructive cleanup, which removes records for deleted
systems, environments, or tasks.

### Change Selection Mode

When switching between `targeted` and `blind`:

- switching to `targeted` does not by itself block save; a targeted environment with no task source still persists while disabled and is only blocked from being enabled until a task source exists
- blind save must allow one or more tasks and must require valid blind-selection/redaction configuration when more than one task can be selected
- automatic deletion of extra tasks is not allowed by default

### Linked Scene Deletion

If a linked scene is deleted:

- keep `sceneUuid` unchanged
- warn in environment-editing UI
- runtime scene-gated player access fails closed until the link is corrected or removed

## Testing Requirements

- Unit tests for environment validation:
  - an environment (`targeted` or `blind`) requires a composed task source to be enabled, but may be saved without one while disabled; automatic library composition can satisfy the source via matching Gathering Tasks not listed in `disabledTaskIds`
  - `blind` allows multiple tasks and validates blind-selection/redaction configuration
- Unit tests for default tag seeding and preservation of GM-customized tags
- Unit tests for task/event composition matching by biome and danger (geography — `GatheringRealm` — is not a composition axis), plus runtime condition gating by global weather and global time of day
- Unit tests proving weather/time do not appear as player environment browse filters
- API tests for `getConditions`, `setWeather`, `setTimeOfDay`, `setConditions`, permission checks, validation, persistence, and hook dispatch
- Unit tests for formula-only visibility-gate evaluation (numeric and boolean-threshold comparisons)
- Unit tests for pause-state rejection
- Unit tests proving paused player gathering creates no stamina spend, rolls, chat, history, or item awards
- Unit tests for scene gating and actor/token presence checks
- Unit tests for start-attempt guard ordering: rejected starts create no runs, immediate accepted starts write terminal history only after guards pass, terminal history persistence failures prevent post-history side effects, and timed accepted starts create `waitingTime` runs only after guards pass
- Unit tests for immediate terminal gathering resolution when `timeRequirement` is absent, including success result creation, failed terminal history without result creation, terminal tool usage, configured/default failure feedback, invalid `failureOutcome` aborts, selected-task result-group validation, and blind non-GM terminal redaction
- Unit tests for d100 item/event resolution, modifiers, all-drops mode, highest-ranked mode, and validation
- Unit tests for node availability, depletion timing, manual restock, elapsed/probabilistic respawn persistence, and blind-safe node display
- Unit tests for stamina spend/blocking/regeneration/manual adjustment and history evidence
- Unit tests for risk and encounter hook redaction and duplicate-prevention evidence
- Unit tests for time-gated gathering run creation when `timeRequirement` is present
- Unit tests for world-time completion of `waitingTime` gathering runs
- Unit tests confirming misconfiguration-aborted attempts do not create active runs or history entries
- Unit tests for one-active-run-per-actor-per-task concurrency enforcement
- Unit tests for routed outcome resolution:
  - result-group name matching
  - failure keyword handling
  - compatibility alias handling for former miss/hazard keywords
  - misconfiguration on unmatched outcomes
- Unit tests for progressive gathering:
  - `equal`, `exceed`, and `partial` award modes
  - explicit failure short-circuit
  - zero-award failure behavior
- Unit tests for tool degradation on terminal attempts only
- Unit tests confirming gathering tool availability and terminal usage are scoped to the selected acting actor only
- Unit tests for non-GM blind terminal redaction and GM blind terminal inspectability
- Unit tests for cleanup of active gathering runs when tasks or environments are deleted
- Unit tests for actor history ordering and 50-entry retention
- Integration tests for player gathering from a scene-linked environment
- Integration tests for blind gathering showing generic unrevealed actions, progressive reveal state, and targeted gathering showing multiple visible tasks
- Regression tests confirming harvesting remains modeled as recipe or salvage data rather than a separate runtime path
