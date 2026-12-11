# System Publication

## Purpose

A publication is a Foundry module that ships one or more crafting systems, with the Item documents they reference, to other worlds of the same game system.
This capability specifies how such a module registers itself with Fabricate, how its systems are installed and updated in a world that enables it, and how its compendium packs are kept equal to the documents it ships.

## Scope

This spec governs:

- The registration API and hook a generated module uses.
- The Publication Manifest (`publication.json`) an installing world reads.
- Installation and update, gated per system by its Export Version and recorded in the Installation Record.
- Pack Reconciliation and the Repair menu.

Publishing a module from selected systems is specified by the publisher change, and is added here when it lands.
The Publication and Installation Record shapes are specified in `data-models/spec.md` § Publication Records.
The publication-scoped import merge is specified in `import-export/spec.md` § World-scope entity merge on import.
Disabling or uninstalling a publication is out of scope: an installed system keeps compendium UUIDs that stop resolving while the module is disabled, and nothing is cleaned up.

## Terminology

- **Publication Manifest** — the module's `publication.json`, holding every shipped system's export payload and every pack's documents.
- **Installation Status** — how one shipped system stands against the world: `install`, `update`, `current`, `missing`, `alreadyPresent` or `nameCollision`.
  It is derived on each run and never stored.
- **recorded state** — the Installation Record's stored per-system `status`: `pending`, `installed` or `failed`.
  It is distinct from the Installation Status, which reads it.
- **Export Version** — the `MAJOR.MINOR.PATCH` version a publisher gives one system's published content (`data-models/spec.md` § CraftingSystem).
  It is distinct from the export envelope's `schemaVersion` and `fabricateVersion` and from the manifest's `formatVersion`.
- **Publication Record** — the world setting listing the modules this world published (`data-models/spec.md` § Publication Records).
- **Installation Record** — the world setting recording, per publication module, what this world installed from it (`data-models/spec.md` § Publication Records).
- **Pack Reconciliation** — making a module pack hold exactly the documents its Publication Manifest bundles.
- **authoring world** — a world whose Publication Record holds the module's id.

## Requirements

### Requirement: A generated module registers itself

The generated `scripts/register.js` MUST call `api.publications.register({ moduleId, publication })` from `Hooks.once('fabricate.registerPublications', …)`.
Fabricate MUST fire `fabricate.registerPublications` once per page load, with `game.fabricate.api`, after its `ready` startup sequence and before `fabricate.ready`.
It MUST then start the installer without awaiting it, so `fabricate.ready` never waits on a manifest fetch or a prompt.
`register` MUST never throw, and MUST answer `{ ok: true }` or `{ ok: false, outcome }`:

- `invalidRequest` when `moduleId` is not a package id, or `publication` is not a relative path (it is empty, rooted, holds a `..` segment, a `%` or a scheme);
- `moduleInactive` when the module is not enabled;
- `duplicate` when the same `moduleId` was registered with a different `publication`.

A repeat call with the same `moduleId` and `publication` MUST answer `{ ok: true }`.
A registration made after the installer has read the registry MUST take effect on the next load.
The registry MUST be a page-session singleton, so the `ready` rebind of `game.fabricate.api` keeps it.
`api.publications.settled` MUST be a promise that never rejects and resolves to the run summary `{ modules: { [moduleId]: { outcome, systems } }, packWrites, recordWrites }`.
It MUST also resolve, to a summary with no modules, on a client that skips the run, including one whose `ready` startup sequence throws first.
Each module's `outcome` is one of:

- `authoringWorld` — the world's Publication Record holds the module, so nothing was done;
- `unreadable`, `unsupportedFormat`, `invalidManifest`, `wrongGameSystem` or `invalidModuleVersion` — the manifest or module was refused;
- `nothingToOffer` — the module was reconciled and classified, and no system needed a prompt;
- `suppressed` — the module had something to offer, and the GM declined at its current version;
- `declined` — the GM declined or closed the prompt;
- `completed` — the GM confirmed and the module's systems were imported;
- `aborted` — this client stopped being the active GM before the module finished;
- `failed` — preparing the module threw.

The run outcome `declined` is distinct from the Installation Record's `declined` field, which holds the declined module version.
Each `systems[systemId]` entry holds `status`, the system's Installation Status in this run, and `result`: `installed`, `failed`, or `null` when the system was not imported.
`packWrites` counts the documents reconciliation deleted and created, and `recordWrites` the Installation Record writes.

#### Scenario: self-registration

- **Given** an enabled generated module
- **When** the world loads
- **Then** the registry holds its id before the installer runs

#### Scenario: a fetch that never answers

- **Given** a registered module whose `publication.json` request never completes
- **When** the world loads
- **Then** `fabricate.ready` still fires, and the read is reported `unreadable` once it times out

### Requirement: The Publication Manifest is versioned

`publication.json` MUST hold `{ formatVersion: 1, moduleId, systems: [{ systemId, exportVersion, payload }], items: { [pack]: Document[] } }`.
`payload` is the system's export envelope, and its `system.id` MUST equal `systemId`.
Each `items[pack]` holds that pack's documents, each with a unique 16-character alphanumeric `_id`.
The installer MUST fetch the file from `modules/<moduleId>/<publication>` through `foundry.utils.getRoute`, with `cache: 'no-cache'`, and MUST abort a read still pending after a fixed timeout, so a hung request never pins a run.
It MUST report and skip, never import and never prompt for:

- an unreachable or unparsable file, as `unreadable`;
- a `formatVersion` other than `1`, as `unsupportedFormat`;
- a `moduleId` other than the registered one, or a malformed system or pack entry, as `invalidManifest`;
- any declared pack absent from `game.packs`, as `wrongGameSystem`;
- a module version that is not `MAJOR.MINOR.PATCH`, as `invalidModuleVersion`, since a decline could never be recorded against it.

A publication made for another game system is unavailable in Foundry's module list, so it never registers and Fabricate reports nothing; `wrongGameSystem` is a defensive check.
A refused module MUST NOT be reconciled.

### Requirement: Installation is gated per system by its Export Version

Only the active GM's client MUST install, and it MUST re-check that it is the active GM before each pack is reconciled, before the prompt and before each system is written.
A run MUST read the registry once, and a second run started while one is in flight MUST answer the first run's summary, except a Repair requested during a load run, which MUST run once after it.
A module whose id the world's Publication Record holds MUST NOT be prompted, imported or reconciled.
Each shipped system MUST be classified against its Installation Record entry and the world's systems, resolving an existing system by id and then by name:

| Status | When | Action |
|---|---|---|
| `nameCollision` | no system with that id, and a system with that name under another id | reported, never imported |
| `install` | no record entry, and no system with that id | import |
| `alreadyPresent` | no record entry, and a system with that id | none (Repair opt-in only) |
| `update` | recorded `pending` or `failed`, or recorded `installed` with a numerically greater shipped Export Version and a system with that id | import with `overwriteExisting` |
| `missing` | recorded `installed`, and no system with that id | import |
| `current` | recorded `installed`, a system with that id, and a shipped Export Version that is not greater | none |

`nameCollision` MUST be decided before any record is consulted, so a same-name system with another id is never overwritten.
When two modules of one run ship the same `systemId` and the earlier module's system is `install`, `update` or `missing`, the later module's system MUST be classified `alreadyPresent` and is never offered for opt-in.
When any system is `install`, `update` or `missing` and the record's `declined` is not the module's current version, one `DialogV2` prompt MUST list every system of every offered module with its status.
Every interpolated string in the prompt MUST be HTML-escaped, the prompt MUST pass `rejectClose: false`, and its controls MUST carry `data-fabricate-publication-*` attributes or a `data-action`.
The prompt MUST say that updating replaces the components, essences and tools the module installed, including the GM's changes to them, and MUST warn that a system record is overwritten whenever a row is `update` or an opt-in.
Declining or closing the prompt MUST record `declined` as the module version, and MUST write nothing else.
On confirm, each system MUST be written `pending`, validated, prepared in keep mode against the world's entity index, and imported with `targetPackIds` set to the module's pack collection ids, `overwriteExisting` on `update`, the `publication` option and a silent progress reporter.
A system MUST be recorded `installed` only when the import does not throw, is not skipped, reports no recipe error, and leaves no component or reported reference unresolved under `Compendium.<moduleId>.`; anything else MUST record `failed`.
After each import, `installed` or `failed`, the Installation Record MUST append the entity ids the import reports as inserted, so a retried update replaces them.
The completed module MUST record its version and clear `declined`.
A rejected settings write MUST be reported as a failure, never surfaced as an unhandled rejection, and a system whose `pending` write is rejected MUST NOT be imported.
The run MUST end with one localized notification counting each module's installed, failed and colliding systems and naming each refused module.

#### Scenario: one version bumped

- **Given** an installed two-system module
- **When** a new module version raises one system's Export Version
- **Then** the prompt lists it as `update` and the other as `current`, and only the first is re-imported

#### Scenario: quiet reload

- **Given** every system is `current`
- **When** the world reloads
- **Then** no prompt appears and nothing is written

#### Scenario: name collision

- **Given** a world system with the same name and a different id
- **When** the module loads
- **Then** that system is reported as `nameCollision` and nothing is recorded

#### Scenario: deleted locally

- **Given** an installed system the GM deleted
- **When** the module loads
- **Then** it is offered as `missing`

#### Scenario: declined

- **Given** the GM closes the prompt
- **When** the world reloads at the same module version
- **Then** no prompt appears

### Requirement: An update reaches the entities the module installed

On an `update`, world entities and defaults whose ids the Installation Record lists MUST be replaced, and the system's membership set MUST be replaced.
Entities the module did not install MUST keep their destination values, apart from the additive source-link merge in `import-export/spec.md`.
An installed world entity no longer shipped by a newer version stays in the world.

#### Scenario: changed component definition

- **Given** a module-installed component whose definition changed
- **When** the update imports
- **Then** the installed world holds the new definition

#### Scenario: moved-pack alias

- **Given** a component moved to `shared-items`
- **When** the update imports
- **Then** the world entity resolves the new UUID and keeps the old one as an alias

### Requirement: Module packs are reconciled with the bundled documents

On every load, before its systems are classified, the active GM's client MUST compare each module pack's index, read with the `flags.fabricate.publication.hash` field, against the pack's bundled documents.
A pack whose id set and every per-id hash match MUST cause no write.
Otherwise the client MUST record the pack's raw prior `config.locked` value, unlock it, delete the stray and changed documents, create the missing and changed documents in batches with `keepId`, and restore that raw value in a `finally`, even when a write fails.
Restoring an unset value MUST delete the stored override, so a module pack returns to its default lock.
Reconciliation MUST NOT depend on whether the pack's `.db` file still exists, and MUST run only on a GM client.

#### Scenario: manual unzip over an old version

- **Given** a module unzipped over its previous version
- **When** the GM loads the world
- **Then** each pack holds exactly the new bundled documents

### Requirement: Repair reinstalls from the bundled documents

The "Repair / reinstall publications" settings menu MUST reconcile every registered pack, then prompt with every recorded system as `update` and every `missing` system as `install`, ignoring `declined`.
Repair relabels the Installation Status: a `current` system is offered as `update` and a `missing` one as `install`.
It MUST offer each `alreadyPresent` system that no other module of the run imports only as an unchecked opt-in row, and MUST list `nameCollision` systems, and systems another module imports, without importing them.
An opted-in `alreadyPresent` system MUST import with `overwriteExisting: true` and an empty `installedEntityIds`, replacing the system record while world-scope entities the module did not install keep their destination values apart from the additive source-link merge.
Cancelling Repair MUST record nothing.
Repair MUST do nothing for a module of the authoring world, and only the active GM MAY run it.
Repair MUST always give feedback: a notice when no publication is registered, a line for each authoring-world module, and a warning for a client that is not the active GM.

#### Scenario: damaged pack

- **Given** a pack missing one document and holding one stray
- **When** the GM runs Repair
- **Then** the pack holds exactly the bundled ids
