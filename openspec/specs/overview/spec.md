# Project Overview

## Purpose

Fabricate is a system-agnostic crafting module for Foundry VTT.
It enables GMs to define crafting systems, curate managed item libraries, and provide players with consistent crafting workflows.

Fabricate supports:

- GM-defined crafting systems and recipes with explicit resolution modes
- Configurable recipe visibility and knowledge gating
- Multi-step crafting processes
- Optional property macros, the simple-mode dynamic-DC macro, and currency macros
- Optional essences and effect transfer
- Optional time and currency requirements

## Core Principles

### System Agnostic

- No hardcoded game-system mechanics in core logic.
- System integrations are optional adapters or macros.
- Prefer Foundry core APIs before custom integrations.

### Progressive Complexity

- GMs can start simple and enable features incrementally.
- UI hides controls for disabled features.
- Defaults should produce usable baseline behaviour.

### Deterministic and Testable

- Behaviour is driven by explicit settings and contracts.
- Inputs and outputs are validated.
- Failures are surfaced clearly.
- Automated tests protect against regressions.

## Architecture

1. Data layer
   - Stores crafting systems and recipes in world settings.
   - Stores user preferences in client settings.
   - Stores actor-scoped crafting runs in actor flags (active and history).
2. Engine layer
   - Validates requirements.
   - Resolves results by resolution mode.
   - Executes macros.
   - Applies consumption rules and creates results.
3. UI layer
   - GM admin for systems/items/recipes.
   - Player crafting app for actor selection and execution.

## Key Concepts

### Crafting Systems

A crafting system defines:

- one system-wide resolution mode (`simple`, `routedByIngredients`, `routedByCheck`, `progressive`, `alchemy`)
- optional feature toggles
- check behaviour (rollFormula / DC / tier configuration); there is no success/failure macro or hook layer (the lifecycle hooks Fabricate fires are `fabricate.registerPublications` and `fabricate.ready`, and change-notification hooks are specified in their capabilities)
- requirement providers (time/currency)
- recipe visibility mode
- for `alchemy` systems, a system-level alchemy check mode (`alchemy.checkMode`: `none` / `simple` / `tiered`); the retired recipe-level `resultSelection.provider` is gone, and the routed crafting modes derive their routing basis from the system mode and carry no provider

Changing resolution mode is destructive and governed by `destructive-changes-and-migrations/spec.md`.

### Resolution Modes

- `simple`
- `routedByIngredients`
- `routedByCheck`
- `progressive`
- `alchemy`

Mode semantics and validation are defined in `resolution-modes/spec.md`.

### Recipes and Steps

Recipes can be implicit single-step or explicit multistep.
Execution lifecycle semantics are defined in `recipes-and-steps/spec.md`.

### Recipe Visibility and Learning

Visibility and craftability are determined by per-system visibility settings and per-recipe settings.
Item-based knowledge matching is identity-based and supports direct UUID plus source UUID matching (`_stats.compendiumSource` with legacy `flags.core.sourceId` fallback).
Behaviour is defined in `recipe-visibility/spec.md`.

## Data Flow

1. GM defines a crafting system.
2. GM creates recipes scoped to that system.
3. Player selects actor/sources and executes crafting.
4. Engine validates, resolves, applies consumption, and creates results.

## Foundry Integration

### Settings

All settings keys use the literal `fabricate.*` namespace.

World:

- `fabricate.craftingSystems`
- `fabricate.recipes`
- `fabricate.gatheringEnvironments`
- `fabricate.gatheringConfig`
- `fabricate.gatheringParties` for world-level Fabricate-managed gathering parties (excluded from crafting-system import/export)
- `fabricate.currencyConfig` for the world currency configuration — the coin ladder, spend strategy, provider and GM macro set (a crafting system carries only `requirements.currency.enabled`; the config rides along with crafting-system import/export as its own envelope slice)
- `fabricate.travelConfig` for the world travel configuration — the realm library, its reveal mode and its modifier visibility, including each realm's Foundry Scene Region `sceneMappings` (a crafting system carries only `gatheringRealmSettings.enabled`; the config rides along with crafting-system import/export as its own envelope slice)
- `fabricate.characterLibraries` for the world character libraries — the character-prerequisite library and the modifier library, as `{ characterPrerequisites, modifiers }` (a crafting system carries NEITHER, and no participation flag either; the libraries ride along with crafting-system import/export as their own envelope slice)
- `fabricate.componentScope`, `fabricate.essenceScope` and `fabricate.toolScope` for the world-scope entity definitions — each `{ entities, defaults, membership }`, with the WORLD tool-breakage authority carried by `fabricate.toolScope` alone (see `## Scoped Entity Definitions` in `data-models`).
  THREE keys rather than one, because `isSeeded()` cannot be honest per entity type on a shared key: a store writes the whole object, so one entity type's first write persists the others as empty and turns an UNKNOWN Valid Id Basis into a real, empty, prunable one.
  THE `1.30.0` WORLD-SCOPE MIGRATION WRITES THEM, plus one fully-overriding membership record per original definition.
  COMPONENTS AND TOOLS get one world entity per resolved SOURCE ITEM, with every other member re-keyed onto it; AT `1.30.0` ESSENCES group by trimmed `id` instead, and that pass re-keys none of them.
  THE `1.34.0` EQUIVALENT WORLD ESSENCE MERGE DOES: it merges world essences whose canonicalised `(name, macro, effectSource)` triples are equal, re-keys every reference to the ones it retires, carries its own map in `fabricate.worldEssenceMergeMap`, and tombstones every retired id so none is ever reissued.
  It ELECTS each world default from the OLDEST contributing system, and it does NOT shed a crafting system's own `components`, `essenceDefinitions` and `tools`, which stay LIVE AND AUTHORITATIVE for every key they still decide while `## CraftingSystem` requirement 36 in `data-models` holds — every key, that is, except a SECTION the system's membership record marks INHERITING, which resolves to its world default.
  THE THREE SCOPES ARE NOW READ THROUGH ONE SHARED SEAM: every non-UI consumer of a system's components, essence definitions or tools enters through the read union rather than touching the array.
  READING IS NOT AUTHORITY — the in-system arrays still decide every field, every row and the row ORDER, re-derived from them at read time — so a world that has authored no world entity reads exactly as the previous release did.
  Every membership record is created fully OVERRIDING, so resolved behaviour is unchanged and a world default matters only for a system added later.
  All three ride along with crafting-system import/export as their own envelope slices, at schema `6` — but unlike the three world-scope slices above them they are FILTERED BY MEMBERSHIP to the exported system, because here there IS an owning relation and it is membership.
  An import NEVER SEEDS a scope the destination has not already seeded, so an unmigrated destination's three settings stay absent and it behaves exactly as the previous schema does.
- `fabricate.migrationVersion`
- `fabricate.theme` for the active Fabricate UI theme preset (`Fabricate` by default, plus `Mythwright`, `Ironblood Forge`, `Hearth & Herb`, `Starglass Arcana`, and the fixed Foundry-inspired `Foundry Native` preset)
- `fabricate.experimentalFeatures` gates experimental Fabricate surfaces still in development, currently the recipe graph placeholder (no longer the crafting authoring group, which is always available), disabled by default
- `fabricate.premiumIconsAdDismissed` — whether a GM has dismissed the GM Manager's Premium crafting-icons advert for this world (`Boolean`, default `false`; written `true` only by the advert's dismiss control)
- `fabricate.recipeItemFlagStampVersion` (one-shot flag-stamp version)
- `fabricate.componentFlagStampVersion` (one-shot flag-stamp version)
- `fabricate.toolFlagStampVersion` (one-shot flag-stamp version)
- `fabricate.ownedItemComponentStampVersion` (one-shot flag-stamp version)
- `fabricate.worldScopeIdentityFlagVersion` (one-shot flag-stamp version, for the `1.30.0` durable-identity remap)
- `fabricate.worldScopeRekeyMap` — TRANSIENT.
  The `1.30.0` migration's durable decision record, `{ [systemId]: { components: {oldId: newId}, tools: {...} } }`, written as the FIRST leg of its writeback and CLEARED by the one-shot pass that consumes it, once that migration has completed
- `fabricate.worldEssenceMergeMap` — PART-transient, and a SEPARATE setting rather than an essence leg on the map above (see `destructive-changes-and-migrations/spec.md` § Equivalent World Essence Merge requirement 10).
  The `1.34.0` merge's decision record, written as the SECOND leg of its writeback: the per-system old-to-new essence id pairs are CLEARED by the one-shot pass that consumes them, once that migration has completed, while the `retired` TOMBSTONE leg is NEVER cleared, because the authoring surface would otherwise mint a retired id again

Client (per client/device):

- `fabricate.interactionPromptPosition`
- `fabricate.lastCraftingActor`
- `fabricate.lastGatheringActor`
- `fabricate.lastComponentSources`
- `fabricate.lastManagedCraftingSystem`
- `fabricate.managerRailCollapsed`
- `fabricate.lastAlchemySystem`
- `fabricate.favouriteRecipes` (read as an owner's starting favourites until their first change to a character's favourites)
- `fabricate.gatheringHideUnavailableEnvironments`

User (per user, per world):

- `fabricate.progressiveResultOrder` (scope `user`; a replicated document write, not client-local)

### Actor Flags

- `flags.fabricate.craftingRuns.active` for resumable in-progress runs
- `flags.fabricate.craftingRuns.history` for completed/failed/cancelled run history
- `flags.fabricate.salvageRuns.active` for in-progress salvage runs
- `flags.fabricate.salvageRuns.history` for completed/failed/cancelled salvage run history
- `flags.fabricate.gatheringRuns.active` for in-progress time-gated gathering runs
- `flags.fabricate.gatheringRuns.history` for completed/failed/cancelled gathering run history
- `flags.fabricate.sessionSupply` (stored at `flags.fabricate.fabricate.sessionSupply`), each character's sessions to spend per crafting system
- `flags.fabricate.learnedRecipes` for learned recipe records
- `flags.fabricate.discoveredGatheringRealms` for actor-scoped gathering realm discovery (keyed by realm)

Clean-up semantics for stale runs/learned records are defined in `destructive-changes-and-migrations/spec.md`.

## Permissions

- GMs manage systems, managed items, and recipes.
- Players craft with actors they own.
- Foundry ownership and permission rules are respected.

## Versioning

- Semantic versioning for module releases, authored solely by the release automation; versions are never created, renamed, or copied by hand.
- `main` carries prerelease versions; the `release` branch and any hotfix line carry stable versions.
- Foundry compatibility is declared in `module.json` and is hand-maintained.
- Breaking changes to persisted data shapes and public APIs are signalled by a major version bump and governed by `openspec/specs/destructive-changes-and-migrations/spec.md`.
- Distribution channels, release promotion, and the Foundry registry contract are specified in `openspec/specs/release-and-distribution/spec.md`.
