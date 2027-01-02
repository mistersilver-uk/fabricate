# Fabricate Test Scripts

## Latest Module Versions

`latest-module-versions.mjs` queries the current latest manifest for Fabricate and the premium sibling modules without requiring S3 bucket listing permission.
It reads the root `release.s3.config.json` plus `../fabricate-premium/release.config.json`, then fetches exact keys in the form `modules/<moduleId>/<channel>/latest/module.json`.

```bash
node scripts/latest-module-versions.mjs --profile fabricate-beta
node scripts/latest-module-versions.mjs --profile fabricate-beta --json
node scripts/latest-module-versions.mjs --profile fabricate-beta --include extra-module
```

Useful options:

| Option | Description |
|---|---|
| `--profile <name>` | AWS CLI/shared-config profile; use the local profile that can read the release bucket. |
| `--region <name>` | AWS region; defaults to `eu-west-2`. |
| `--bucket <name>` | Override the manifest bucket. |
| `--channel <name>` | Release channel; defaults to `beta`. |
| `--config <path>` | Fabricate release config path. |
| `--premium-config <path>` | Premium release config path. |
| `--include <moduleId>` | Add an explicit module id; repeatable. |
| `--no-premium` | Skip the sibling premium config. |
| `--json` | Print machine-readable JSON instead of a table. |

## Tester secret rotation

`rotate-tester-secrets.mjs` rotates every tester path segment in one pass, across this repository and the premium sibling.
It reads the root `release.s3.config.json` plus `../fabricate-premium/release.config.json` to derive which repository secret each tester group's segment is written to, then writes those secrets through `gh secret set` over stdin.
A tester group is one cohort holding one URL prefix, so its segment is one value shared by every repository publishing into it, and rotating one repository alone splits that cohort across two prefixes.

```bash
node scripts/rotate-tester-secrets.mjs
node scripts/rotate-tester-secrets.mjs --apply
node scripts/rotate-tester-secrets.mjs --group closed-beta-2026 --apply
```

Useful options:

| Option | Description |
|---|---|
| `--apply` | Write the secrets; without it the run is a dry run that writes nothing. |
| `--group <name>` | Rotate one group's secret alone; refused when that secret also serves groups the flag did not name. |
| `--config <path>` | Fabricate release config path. |
| `--premium-config <path>` | Premium release config path, for when the sibling is not checked out beside this repository. |
| `--no-premium` | Inspect this repository alone; dry run only. |
| `-h`, `--help` | Print the usage summary. |

`--no-premium` is refused together with `--apply`.
Without the premium config every secret looks single-repository, which suppresses both the collapse warning and the ambiguous-narrowing refusal exactly when they matter.

`gh` is resolved to one absolute executable path before it is run, rather than left for `execFile` to search `PATH` at spawn time.
Set `GH_BIN` to an absolute path when the GitHub CLI is not on `PATH` or a non-standard install must be used; a relative `GH_BIN` is refused.

Rotation is a cohort migration, not hygiene.
It deletes nothing and republishes nothing, so a superseded prefix keeps serving its last manifest and the cohort on it stops receiving updates silently rather than failing.
Under `--apply` the script prints one feed URL per rotated group and module.
`gh` cannot read a secret back, so that report is the only record of where each cohort now lives, and every run must be paired with the announcement carrying those URLs.

The script is deliberately absent from `package.json` and from every workflow, and a test asserts that.
It mutates repository secrets in two repositories, so it stays a deliberate local act.

## Icon catalogue

`generate-icon-catalogue.mjs` regenerates `src/ui/svelte/util/foundryIconCatalogue.json` from the Font Awesome bundle a Foundry install ships.
`src/ui/svelte/util/foundryIconCatalogue.js` is a loader over that JSON and is hand-maintained.

```bash
node scripts/generate-icon-catalogue.mjs   "C:/Program Files/Foundry Virtual Tabletop/resources/app/public/fonts/fontawesome"
```

The argument is the bundled `fontawesome` directory, or the `all.min.css` inside it.
`--check` compares against the committed file without writing, which is what to run after a Foundry upgrade to find out whether the bundle moved.

The catalogue is committed rather than built because CI has no Foundry install to read.
It describes ONE Foundry release's bundle, so rerun the generator when Foundry bumps Font Awesome: names are added between releases, and Font Awesome does retire and re-alias names between majors, which can turn an icon a GM chose into an alias of another glyph.

Two things are MEASURED rather than assumed, and both used to be guessed.
Brands are the glyphs whose codepoint only Font Awesome's brands face carries, read from that face's `cmap`, which is why the exclusion list no longer holds a block of company names.
The classic solid and regular faces are compared the same way; they carry an identical set of codepoints today, which is why an entry no longer records whether a regular weight exists.
If a future bundle breaks that, the generator says so on stderr rather than emitting a header claim that has quietly stopped being true.

## Foundry Integration Smoke Test

The smoke test (`foundry-test-run.mjs`) verifies that Fabricate loads and functions correctly in a live Foundry VTT instance.
It uses Playwright to drive a headless Chromium browser through the full crafting lifecycle.

### Running

```bash
# Full pipeline: build, start Docker, run test, stop Docker
npm run test:foundry

# Individual steps
npm run test:foundry:install   # Install Playwright Chromium
npm run test:foundry:up        # Start Foundry Docker container
npm run test:foundry:run       # Run smoke test (requires running Foundry)
npm run test:foundry:down      # Stop Docker container and keep cached install

# Full reset when the cached Foundry container should be discarded
node scripts/foundry-test-down.mjs --clean

# Against an already-running Foundry instance
node scripts/foundry-test-run.mjs

# The narrow boot-and-assert arm: boot, join, confirm Fabricate loads,
# assert a few version-sensitive API shapes, exit. Roughly a minute, not the full walk.
npm run test:foundry:v13       # Foundry 13.351 + dnd5e 5.2.5
npm run test:foundry:v14       # the default 14.365 build, same assertions
```

The two arms share one container identity (the felddy licence binds to the hostname), so they must never run at the same time in one worktree.
See "Smoke arms" in `CONTRIBUTING.md`.

### Environment Variables

Every variable the Foundry harness reads, grouped by what it controls.
Read `docker-compose.foundry.yml` alongside this: the container-identity and credential rows are consumed there, not in JavaScript.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

#### Credentials and licensing

Loaded from `.env.foundry` when present; CI sets them directly.

| Variable | Default | Description |
|---|---|---|
| `FOUNDRY_USERNAME` | required | Foundry account username. `test:foundry:up` exits 1 without it. |
| `FOUNDRY_PASSWORD` | required | Foundry account password. |
| `FOUNDRY_LICENSE_KEY` | empty | Optional license key forwarded to the container. Credential-only activation can intermittently leave the instance unlicensed (it then boots to the License Key Activation page and the harness fails before the EULA step), so CI forwards the key for a deterministic activation. |
| `FOUNDRY_ADMIN_KEY` | `fabricate-test-admin` | Admin password for the setup/auth page. Set in the compose file; the harness reads the same value to fill the form. |

#### Which Foundry boots

| Variable | Default | Description |
|---|---|---|
| `FOUNDRY_SMOKE_ARM` | `v14` | Which Foundry generation the harness boots — `v14` or `v13`. Resolved by `scripts/lib/foundrySmokeArms.js` into an image, a dnd5e release and the world manifest's `coreVersion`. `--arm=<id>` on `foundry-test.mjs` sets it. |
| `FOUNDRY_IMAGE` | the selected arm's image (`v14` reads the pin in `docker-compose.foundry.yml`) | Docker image used by the compose harness. The default arm's pin lives in the compose file and is read rather than restated — the CI archive cache key hashes that file, and the View Lab harvests whatever archive this image downloads. **A non-default arm reaches Docker through this variable only; do not edit the compose pin to switch generation.** |
| `FOUNDRY_VERSION` | derived | Overrides the Foundry build used to name the cached release archive. Normally derived from the image's `com.foundryvtt.version` label, falling back to the arm's image tag. |
| `FOUNDRY_RELEASE_URL` | unset | Optional explicit Foundry release URL. When unset, `test:foundry:up` points the container at a matching local cached zip if one exists (an offline install). |
| `FOUNDRY_RECREATE` | unset | Set to `1` before `npm run test:foundry:up` to discard and recreate the cached container. Not needed for an arm switch — `up` recreates automatically when the cached container's image differs from `FOUNDRY_IMAGE`. |

#### Container identity and endpoint

Derived per worktree by `scripts/lib/foundryRunIdentity.js`; override only to pin a run.

| Variable | Default | Description |
|---|---|---|
| `FOUNDRY_URL` | `http://localhost:<derived port>` | Base URL Playwright targets. Reconciled with `FOUNDRY_HOST_PORT` so the two can never name different ports. |
| `FOUNDRY_HOST_PORT` | derived, in `[30100, 30500)` | Host port the container binds. The base is 30100 (not 30000) so the smoke can coexist with a developer's local Foundry; `foundry-test.mjs` scans upward for a free port when neither this nor `FOUNDRY_URL` is pinned. |
| `FOUNDRY_CONTAINER_NAME` | `fabricate-foundry-<hash>` | Container name, hashed from the worktree root so worktrees do not collide. |
| `FOUNDRY_CONTAINER_HOSTNAME` | `fabricate-<hash>` | Container hostname. **The felddy licence binds to this**, so a new value consumes a Foundry activation; it is stable per worktree, and shared by every arm, for exactly that reason. |
| `COMPOSE_PROJECT_NAME` | `fabricate-foundry-<hash>` | Compose project, so `down` tears down this worktree's container and never a sibling's. |
| `FOUNDRY_HOST_UID` / `FOUNDRY_HOST_GID` | `1000` on Windows, else `id -u`/`id -g` | User the container runs as, so bind-mounted volumes are writable. |

#### What runs, and for how long

| Variable | Default | Description |
|---|---|---|
| `FOUNDRY_SMOKE_PROFILE` | `full` | Walk profile for the full smoke — `full`, `rc`, `ci` or `screenshots`. `--profile=<id>` sets it. Ignored by the narrow version arm. |
| `FOUNDRY_RUN_TIMEOUT_MS` | profile-derived | Wall-clock budget for the run phase, so a CI job timeout can never preempt teardown and artifact upload. **A check that declares its own budget wins over this** — `--check=version` is always 360000. That reverses the usual precedence on purpose: this variable's documented use is to *enlarge* the long walk's budget (`FOUNDRY_RUN_TIMEOUT_MS=1500000`), so in a shell where it is exported the one-minute version arm would otherwise silently inherit 25 minutes and a hang would stop looking like a hang. Every run prints the budget it chose and where it came from. |
| `FOUNDRY_SKIP_BUILD` | unset | Set to `1` to skip the `npm run build` step `foundry-test.mjs` performs before `up`. CI builds in its own cached step. A stale `dist/` silently tests old code, so only skip when you have just built. |
| `FOUNDRY_SMOKE_THEMES` | unset | Set to `1` (or pass `--themes`) to regenerate the two 7-theme screenshot sweeps, which are off by default because the 14 frames are unasserted and unmapped. |
| `FOUNDRY_SCREENSHOT_TARGET_LABELS` | empty | CSV of smoke screenshot labels to scope the `screenshots` profile to. `--target-labels=<csv>` sets it; empty captures the full catalogue. |
| `FOUNDRY_SCREENSHOT_HEAD_SHA` | `git HEAD` | Exact-head override stamped into screenshot evidence. |
| `FOUNDRY_ALLOWED_CONSOLE_ERROR_PATTERNS` | empty | CSV of extra console/`pageerror` waiver patterns, **appended** to the in-source defaults (never replacing them). `--allowed-console-error-patterns <csv>` does the same. Reach for it last: the canvas-priority default that lived in-source for a year was suppressing a real harness defect. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

`GITHUB_SHA` and `GITHUB_STEP_SUMMARY` are read when present but are set by GitHub Actions, not by a developer.

### Foundry Download Cache

The harness first looks for `.foundry-e2e/cache/foundryvtt-<version>.zip`.
When the archive exists, `test:foundry:up` passes it to the container as a local `FOUNDRY_RELEASE_URL`, which avoids requesting a presigned release URL from Foundry during clean installs.

The harness also preserves the stopped Docker container between normal smoke-test runs.
This keeps the extracted Foundry application cached in the container filesystem, so reruns do not repeat installation work.

Use `node scripts/foundry-test-down.mjs --clean` or `FOUNDRY_RECREATE=1 npm run test:foundry:up` when you need to refresh the cached container after changing Docker image, port, or container-level configuration.

### Test Phases

The smoke test executes 6 phases:

| Phase | Name | What It Does |
|---|---|---|
| A | Setup | Navigates to Foundry, accepts license, authenticates, launches the world, and joins as Gamemaster |
| B | Create Actors & Items | Cleans stale data, imports the dnd5e **Starter Heroes** pack (`dnd5e.heroes`) as the demo actors and creates the world items, then seeds inventories on the crafter + travel-party hero |
| C | Create Crafting System | Creates "Arcane Forge" system, registers 7 components, creates 3 recipes |
| D | Screenshot Recipe Manager | Opens Recipe Manager, selects system, screenshots all 5 tabs |
| E | Craft an Item | Opens Crafting App, crafts a Healing Potion, verifies inventory |
| F | Cleanup | Deletes all test data (recipes, system, actors, items) |

### Screenshot Catalog

All screenshots are written to `test-results/` with auto-incrementing numeric prefixes.
The stable part of each filename is the trailing label, not the numeric prefix.

| File label | Contents |
|---|---|
| `license`, `license-accepted`, `auth-complete`, `setup-ready`, `worlds-tab`, `world-launching` | First-run setup and world-launch checkpoints |
| `join-ready` | Join form with the Gamemaster selection confirmed before submission |
| `world-loaded` | Foundry canvas after joining the game session |
| `items-sidebar` | Items sidebar with 7 crafting items (`.webp` icons) |
| `actor-sheet-*` | Actor sheets for every imported dnd5e Starter Hero; the crafter + travel-party hero also carry embedded test items |
| `recipe-manager-default`, `recipe-manager-systems`, `recipe-manager-items`, `recipe-manager-recipes`, `recipe-manager-rules`, `recipe-manager-graph` | Recipe Manager checkpoints across the admin tabs |
| `recipe-manager-environments`, `gm-environments-*` | GM Environments tab and responsive validation/authoring checkpoints |
| `crafting-app-opened`, `post-craft`, `crafter-post-craft-inventory` | Crafting flow checkpoints after opening the app and completing the craft |
| `join-selection-failed`, `join-submit-failed`, `craft-failure`, `screenshot-failure.png` | Failure diagnostics captured when the harness aborts |

### Test Data

The smoke test creates the following Foundry documents:

**Actors:**

All actors are imported from the dnd5e **Starter Heroes** compendium (`dnd5e.heroes`) and tagged `flags.fabricate.smokeSeed` for idempotent cleanup.
The two heroes' ids are recorded at seed time, and Travel seeding selects the party's crafter and travel member by those stable ids rather than by name-sort position, so grant-only actors can never displace the intended party.
Grant-only actors seeded for the Access-tab grid are additionally namespaced with `flags.fabricate.smokeSeedRole = 'access-grant'` to distinguish them from the two hero fixtures; cleanup still keys solely on `smokeSeed` so both cohorts are torn down.
Sorted by name, the first two heroes are used by current flows; the rest fill the gathering actor-selection bar:

- crafter — first hero alphabetically (inventory: 3x Mystic Herb, 3x Empty Vial, 1x Dragon Scale); owned by the Fabricate Gatherer user and remembered as the default gathering actor
- travel-party member — second hero alphabetically (inventory: 3x Iron Ore, 1x Dragon Scale)

**World Items (7):** Iron Ore, Mystic Herb, Dragon Scale, Empty Vial, Iron Sword, Healing Potion, Dragon Scale Armor

**Crafting System:** "Arcane Forge" with all 7 items registered as components

**Recipes (3):**

| Recipe | Ingredients | Result |
|---|---|---|
| Forge Iron Sword | 2x Iron Ore | 1x Iron Sword |
| Brew Healing Potion | 1x Mystic Herb + 1x Empty Vial | 1x Healing Potion |
| Craft Dragon Scale Armor | 2x Dragon Scale + 1x Iron Ore | 1x Dragon Scale Armor |

### Artifacts

| File | Description |
|---|---|
| `test-results/summary.json` | Machine-readable pass/fail with step details |
| `test-results/console.log` | Full browser console output |
| `test-results/screenshot-*.png` | Screenshots at key checkpoints |

### Foundry API Patterns

The smoke test uses `page.evaluate()` to interact with Foundry APIs.
Key patterns, verified against V13.351 and still current on the pinned V14.365:

- **Document types are arrays, not Sets:** `game.documentTypes.Item` comes from `Object.keys(types)` in `Game#setupPackages`, so `.includes()` works directly.
  The defensive `Array.from()` in this harness is harmless and stays; the note that called it a `Set` was wrong.
- **Tab switching:** `actor.sheet.changeTab('inventory', 'primary')` — DOM clicks on `[data-tab]` don't trigger Foundry's tab management
- **Embedded item source tracking:** Set `flags: { core: { sourceId: worldItem.uuid } }` on embedded copies so the crafting engine can match them to registered components
- **Admin store initialization:** Pre-set `lastManagedCraftingSystem` setting before opening the Recipe Manager to ensure the correct system is selected
- **Stale data cleanup:** Always delete crafting systems/recipes (via `csm.getSystems()` and `rm.getRecipesForSystem()`) before actors/items — the manager method is `getSystems()`, not `getAllSystems()`
- **Property macros receive `context` as `MacroExecutor`'s own parameter:** the executor compiles the macro's command with `context` as a named argument, so it does not arrive through `Macro#execute` and a probe macro reads `context.iterative` directly.
- **A macro-less award stacks onto an existing Item:** in a smoke probe, an award with no macro adds to a held Item of the same component instead of creating a new one.
  Read the produced Item from the run's archived created result and delete it once judged, so the next craft starts clean.
- **Read multi-document create replies by name, never by position:** Foundry does not guarantee that `createDocuments` returns documents in the order they were submitted.
  Pick each created document with `pickCreatedByName` (`scripts/foundry-smoke/pageOps/createdByName.mjs`) in Node, or `globalThis.__fabricateSmokePickCreated` inside `page.evaluate()` (installed by `installCreatedPicker`).

- **Restore a world setting a store caches from its raw value, never through the store:** when a smoke step writes a world setting that a store has cached, capture the raw setting first, as a deep clone of `game.settings.get(namespace, key)` taken before the store is touched.
  Restore it with `game.settings.set` followed by the store's synchronous `load()`, because the store's own save path normalises and can mark the data as seeded.
  A setting that was never written restores as `{}`.
  Run the restore in a `finally`, and catch its error so it never masks the error the walk threw.

### CI Integration

The smoke test gates releases via the `foundry-integration.yml` workflow:

- Runs on push to main, PRs to main (on `src/`, `scripts/`, `module.json` changes), weekly, and as part of `release.yml`
- Uploads `test-results/` as a build artifact on every run
- Opens a GitHub issue with `foundry-smoke-failure` label on failure

## Foundry performance profile

`npm run test:foundry:perf` measures Fabricate at scale **inside a real Foundry**.

It is the `perf` arm of the harness above, not a second harness: the same `docker-compose.foundry.yml`, the same per-worktree container identity, the same `up` → `run` → `down` lifecycle, the same disposable world.
Only the thing that runs against the booted container is different — `foundry-perf-run.mjs` instead of `foundry-test-run.mjs`.

```bash
npm run test:foundry:perf                          # seed, measure, record
npm run test:foundry:perf -- --arm=v13             # the same profile on Foundry 13
node scripts/foundry-perf-run.mjs --preflight      # preconditions only; starts nothing
node scripts/foundry-perf-run.mjs                  # against an already-running container
```

### It is opt-in, and it must stay that way

The profile appears in **no** GitHub Actions workflow and in no required check.
It needs licensed Foundry credentials and local Docker, and `docker-compose.foundry.yml` documents credential activation as intermittently flaky.
`tests/foundry-perf-profile.test.js` asserts that no workflow invokes it, so wiring it into CI fails `npm test` rather than surfacing as a red required check on somebody else's pull request.

The run also **refuses rather than fetches**.
A missing Docker CLI, missing credentials, a Foundry image that is not already in the local image store, or a checkout without the headless scale fixtures each exits 2 with the command that fixes it — before the build, before `up`, and without pulling anything.
An image pull is hundreds of megabytes and a container boot activates a licence against the container hostname; neither should be a side effect of asking for a measurement.

### The two measurement classes

Inherited from the headless harness and not re-invented.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| | Class 1 | Class 2 |
|---|---|---|
| What | Corpus counts, rendered row counts, serialized payload bytes, hook-delivery counts, seed fidelity | Wall clock, heap, long-task durations |
| Where | Inside the run record, for forensics | Inside the run record, `.foundry-perf/runs/` — **gitignored** |
| Asserted | **No.** Nothing this profile produces is a CI assertion | **Never** |
| Portable | Only within one Foundry build, game system and fixture | Meaningless off the machine that produced it |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Note the difference from the headless harness: there, class 1 is measured at the base commit and at head, and asserted by a drift test.
Here it is not, and cannot be.
A count taken inside a live Foundry is invariant only *given the Foundry build and the game system*, because those decide document schemas, what a `create` call preserves and which hooks fire.
The cross-machine guard is the headless one; this profile is the instrument that tells you whether the headless model still resembles reality.

**Report ratios, never absolute milliseconds.**
`scripts/lib/foundryPerfRecord.js` refuses to compare two runs whose Node version, CPU model, architecture, arm, Foundry build, image, game system, browser build, fixture profile or fixture seed differ, naming every field that does.

### What it measures

Every measurement is declared in `scripts/lib/foundryPerfMeasurements.js` with its class and its status, and the run record reconciles the walk's output against that registry — so a measurement that produced nothing is reported by name rather than being indistinguishable from one that measured zero.

Startup attribution is not a stopwatch around the `ready` hook.
`src/utils/startupMarks.js` opens explicit `performance.mark` boundaries around `Fabricate.initialize()` and around three spans nested inside it — migrations, corpus load, and startup maintenance — so the profile reports what Fabricate cost rather than what the whole boot cost.
The remainder (`initialize` minus its three children) is reported too: it is collaborator construction and hook registration, and a remainder that grows is a finding a single total would hide.

Two declared measurements are **deferred**, each carrying what blocks it:

- `propagation-unhydrated` — the profile wants both a hydrated and an un-hydrated receiver.
  That distinction belongs to a Documents backend; on the shipped **settings** backend every world setting replicates in full to every client at connect, so there is no un-hydrated receiver to time and a number reported here would be the hydrated one under a second name.
- `persistence-experiments` — the persistence prototypes do not exist yet.
  The settings arm is measured by `definition-edit`, which is the control any later prototype is compared against.

### Seeding

The corpus is written as **three writes, whatever its size**: one `fabricate.craftingSystems` setting, one `fabricate.recipes` setting, and one batched `Actor.createDocuments` carrying every seeded actor with its held items nested.
Seeding through `createRecipe()` would be one whole-corpus save per recipe — quadratic, hours long, and a measurement of the defect rather than a setup for measuring it.

The fixtures belong to the headless harness, imported rather than re-generated, so the Foundry and headless layers measure the same corpus.
`FOUNDRY_PERF_FIXTURE` selects one (`simple-corpus`, `held-inventory`, …).

Measured against those fixtures, the three writes hold at every scale:

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Fixture | Recipes | Components | Actors | `craftingSystems` bytes | `recipes` bytes | Writes |
|---|---|---|---|---|---|---|
| `simple-corpus` | 10,000 | 5,000 | 2 | 1,973,024 | 7,177,534 | 2 settings + 1 actor create |
| `held-inventory` (point 0) | 6 | 5,000 | 3 | 1,973,024 | 4,183 | 2 settings + 1 actor create |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

**The held-inventory axis is a series, and `FOUNDRY_PERF_INVENTORY` picks the point.**
`held-inventory` varies 100 / 500 / 1,000 held stacks against the same 5,000-component library, and a bare `fixture.inventory` is only its *first* point.
Seeding that unconditionally would run the whole profile at 100 stacks while reporting it under the axis's name — the cheapest point of the axis, named after the axis.
The chosen point and the series length are recorded on every run.

The chosen inventory point's composition is recomputed from the translated payloads rather than copied from the fixture's own declaration, so a translation bug that dropped every flag shows up as a mix that disagrees with the fixture instead of being masked by the fixture restating what it intended.

The seeded world is then **reloaded** before anything is timed, so the startup measurement is taken against the seeded corpus rather than the empty world the container booted into.

One thing the seeder cannot assume: `_stats.compendiumSource` is core-managed, so Foundry may ignore a value supplied to `create`.
If it does, every source-reference stack silently becomes an unmatched one and the run reports an inventory composition it does not have.
The run therefore takes a census against the **created documents** and prints the drift.

### Capturing a Chrome trace

```bash
FOUNDRY_PERF_TRACE=1 npm run test:foundry:perf
```

The run opens a CDP `Tracing` session over the GM page for the whole walk and writes the raw Chrome DevTools trace to `.foundry-perf/traces/`.
Load it with **chrome://tracing**, or via the Performance panel's *Load profile* button in any Chromium DevTools.
A trace failure never fails the run: a diagnostic aid is not worth losing a walk that costs a container boot to reproduce.

Long tasks are captured separately and always, through a `PerformanceObserver` installed by `addInitScript` **before any page script runs** — an observer added after `game.ready` would miss the boot, which is the densest stretch of the run.
Each task is attributed to the scenario open at the time; one landing between scenarios is reported as `unattributed` rather than charged to whichever ran next.

### Comparing two commits

```bash
git switch <baseline-commit>
npm run test:foundry:perf                 # writes .foundry-perf/runs/<stamp>-<sha>-<arm>-<fixture>.json
git switch <candidate-commit>
npm run test:foundry:perf
```

Then compare the two records with `assertFoundryComparable` / `compareTimings` / `compareInvariants` from `scripts/lib/foundryPerfRecord.js`.
Run both on **one machine, one arm and one fixture**, back to back, and quote the ratio.
A ratio is the only form that survives being pasted into an issue by someone who did not run it.

`compareInvariants` is the half worth reading first.
A moved class-1 value — `recipesBytes`, a row count, a hook-delivery count — is a fact about the code and is reported as a finding.
A moved duration may only be a fact about the machine.

### Environment

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Variable | Default | Meaning |
|---|---|---|
| `FOUNDRY_PERF_FIXTURE` | `simple-corpus` | Which headless-harness scale profile to seed. |
| `FOUNDRY_PERF_SEED` | the headless harness's default | Fixture seed; the fixture is reproducible from `{profile, seed}` alone. |
| `FOUNDRY_PERF_INVENTORY` | `0` | Which point of a held-inventory series to seed (100 / 500 / 1,000 stacks). Ignored by corpus-axis fixtures, which have no series. |
| `FOUNDRY_PERF_IMPORT_LIMIT` | `200` | Recipes the import scenario imports. Bounded because import is quadratic today. |
| `FOUNDRY_PERF_TRACE` | unset | `1` exports a Chrome DevTools trace. |
| `FOUNDRY_PERF_SECOND_CLIENT` | unset | `0` skips the cross-client propagation scenario. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The arm is selected the same way as everywhere else — `--arm=v13` reaches compose through `FOUNDRY_IMAGE` and never edits `docker-compose.foundry.yml`.

### Baseline runs are a maintainer step

An agent can write the profile, the seeding, the capture and this documentation.
The baseline run itself needs licensed credentials and local Docker and must be performed and attested by a maintainer.

## Foundry operations check

`npm run test:foundry:operations` drives several real browser sessions against one Foundry world and injects faults on the wire, to prove that a saved companion operation pays exactly once when browsers race, reconnect or lose the election.
It is the `operations` check of the harness above: the same container identity, arms, world lifecycle and teardown, with its own run budget of 30 minutes.
Like the performance profile, it runs by hand and in no workflow.

```bash
npm run test:foundry:operations                         # every scenario, on V14
npm run test:foundry:operations -- --arm=v13            # the same scenarios on V13
npm run test:foundry:operations -- --only ops.two-tabs-one-claim   # a narrowed local run: always exits 2
node scripts/foundry-operations-run.mjs --preflight     # inputs only; starts nothing
```

The outer harness forwards every argument it does not know to the check, and passes the check's exit 2 through.
The check writes `test-results/foundry-operations/summary-<arm>.json` and prints each scenario's result.
Beside it, `wire-<arm>.jsonl` keeps every frame each session saw, one line each without document bodies, the closed sessions' included.

### Results and exit codes

Each scenario ends `passed`, `failed` or `notRun`, with a reason.
A scenario passes only with a witness, recorded from the wire or the server copy, that its fault really happened.
If its expectations hold but the witness is missing, it is `notRun`, and if its expectations fail, it is `failed` whether or not the witness was recorded.

- Exit 0: every scenario passed.
- Exit 1: a scenario failed, or logged a console error it did not declare.
- Exit 2: the run could not check: missing credentials, an unknown scenario name, a running Foundry whose major version is not the arm's, a module missing or at the wrong version, a world that already holds Run Authority work, a failed preparation or reset, a missing witness, a run stopped by its budget, or a run narrowed with `--only`.

When a reset between scenarios fails, every remaining scenario is `notRun`.
A scenario that already failed keeps exit 1 even when the reset after it fails.
The previous summary is deleted when the run starts, so a run that crashes leaves no summary at all.
On SIGTERM from the run budget the check still writes its summary, even before the browser has started.
A page call that fails after its scenario has moved on is counted in the summary's `strayRejections`, with the first five messages, and the printed lines name the count.
Unless the scenario running then, or the one before it, threw, such a call means the run cannot check, so it never exits 0.
Console errors during the reset after a scenario are judged on their own: the reset allows one claim-page notice on A1 or A2, from the boot race below, and any other fails that scenario.

### Sessions

`scripts/lib/foundrySessions.js` opens the sessions, each on its own routed websocket and without a canvas.

- `A1` and `A2` are two tabs of the world's Gamemaster in one browser context; `A2` opens the game page directly, because the join page would log the shared login out of the world.
- Each page's signed-in user is checked after it opens or reloads, so A1 and A2 are always A, and B is always the observer.
- `B` is a second full Gamemaster with an id that sorts after A's, so A stays elected; B observes, and every server read and broadcast count goes through B's socket.
- `C`, a Gamemaster whose id sorts before A's, joins only to move the election.
- `P` and `Q` are Players; a scenario joins them when it needs one or both.

Before the first scenario the check refuses a world that already holds Run Authority work, seeds one crafting system with one component, and waits until every page holds the one Run Authority ledger that the elected GM's boot creates, so no scenario's first write is the ledger itself.
After each scenario it clears every wire's holds, dropping any socket that still holds frames, closes C and the Players, reopens A's closed tabs and reloads any that hung, held frames, or belonged to a scenario that threw, waits until every page elects A, and requires the server to show no claim and no `processing` request.
When the election comes back to A, both of A's tabs run their boot recovery, so the reset allows that claim up to 15 seconds to clear.
If anything is still there, the reset reports which claim, who created it and for which request, then waits one live window and its margin to say whether it cleared with nobody acting.

### The wire gate

`scripts/lib/foundryWireGate.js` parses every Engine.IO and Socket.IO text frame of each page's game websocket and classifies document writes, broadcasts, acknowledgements (linked to their request) and module messages.
`wire.hold(direction, predicate)` holds the next matching frame together with every later frame in that direction on that socket, pings included; `release()` lets them go up to the next held frame, and `drop()` closes the socket.
`wire.waitFor(predicate, { from, timeoutMs, kind })` is a barrier on a captured frame, and `wire.reset()` withdraws every unmet hold and drops every socket still holding frames.
A refused acknowledgement carries the server's message as `errorMessage`.
A barrier that times out with `kind: 'infrastructure'` leaves the scenario `notRun`, and one with `kind: 'product'` fails it.

### Writing a scenario

A scenario is `{ id, run(ctx) }`, listed in `scripts/foundry-operations/registry.mjs`.
`run` answers `{ failures, witness, observations, declaredErrors }`: the unmet expectations, the witness, anything worth keeping in the summary, and the console errors it expects as `{ label?, includes, max?, from?, to? }`.
A declaration covers at most `max` errors, one when it names none; `label` may be a list of pages, and `from` and `to` are console cursors that bound it to one phase of the scenario.
`ctx` gives:

- `sessions`: `A1`, `A2`, `B` and, when open, `C`, `P` and `Q`, each with its `page` and `wire`;
- `freshId()`, `createActor(name)` and `awardPlan({ actorId, effectId })`, for fresh operations and actors;
- `submit(label, input)`: the page's `submitCompanionOperation`, held in the page and polled, so it never rejects: a page that closes settles it as `{ thrown }`, and one that reloads as `{ lost: true }`, so a scenario says which of lost, hung or closed it expects;
- `join(label)`: opens the late user `C`, `P` or `Q`, whom the reset closes again;
- `submissionState(label, operationId)`: that page-held submission as `{ settled, answer }`;
- `readLedger()`: the server copy of the one Run Authority ledger, read on B's socket;
- `consoleCursor()`, `consoleErrorsSince(from)` and `waitForConsoleError(predicate, options)`;
- `closeWindow({ submissions, claimWasLive })`: waits for the submissions, declaring one hung after a minute, runs one recovery pass on every GM page whose own submission settled, through the module's internal recovery entry (a page without it, or a pass that answers nothing, stops the run with exit 2), and waits out the claim live window plus 15 seconds when a claim was left live, then runs one more pass on the same pages so a change the expired claim allows shows.

`scripts/foundry-operations/serverReads.mjs` also counts effect-marker changes at B, one per changed document (`markerCountProblem`), and finds the writes a browser sent to an operation record or an effect target in a window (`writesTouching`).
`serverAward` reads an actor's server copy on B's raw socket, so no Actor is built there: the operation's markers, and every item with its quantity, since a second payment can land as a doubled stack under one marker.

### Scenarios

- `ops.two-tabs-one-claim`: both of A's tabs submit one operation, in each order; the server refuses the second claim create, and the actor holds one item of quantity 1 under one marker.
- `ops.relay-two-gms`: B relays a submission that both of A's tabs receive, and only one runs it, paying one item of quantity 1; then a Player sends a request whose payload names A as its sender, and A's tabs make no record from it.
- `ops.handoff-dropped-write`: A's effect write is lost with both of A's tabs; once B, the GM left, releases the claim, B's own pass settles the write unproven and nothing is paid.
- `ops.late-write-after-handover`: A's effect write lands after C was elected; A stores that write's settlement once and starts nothing new, tab 1 answers with that settlement and A's request is settled, and C completes the record with no press.
- `ops.late-write-after-release`: as above, but C releases A's claim through the facade while the write is held, which Core's screens never offer that early; A then stores nothing, tab 1 answers that recovery is required, A's request is reconciled and the ledger keeps C's record of the release, and C's probe settles the write from the server copy.
- `ops.lost-acknowledgement`: the answer to A1's effect write is lost and A1 reconnects without a reload; nothing changes by itself through the live window, and one release from A2 settles the record with one payment.
  One of A's tabs may delete the claim just before the other: A1 reaping it once A2 has finished its request, or the reverse.
  The wire must prove it: the winner's delete removed the claim, and the loser's delete was refused, sent either while its copy still showed that claim or after it had received the winner's delete broadcast, in that order.
  Only then may the losing tab show one "does not exist" notice, after the release began, and only then is the releasing tab's one refused delete, so beaten, not counted as its own when its copy no longer showed the claim, while the server shows the claim gone; a second refused delete fails.
  No other claim-page notice is allowed.
- `ops.lost-acknowledgement-alone`: the same with A2 closed; A1 reloads, waits out the live window, and releases the claim itself; when the reload has already cleared the claim, the summary says so and counts no release.
- `ops.consumer-handler-after-ready`: with no tab of A holding the fixture's handler, tab 1 submits a consumer effect, which waits with nothing written; tab 1 then reloads and registers the handler once Fabricate announces `fabricate.ready`, after Fabricate's ready check has run, and the handler's registration wakes a check that applies the effect once.
- `ops.consumer-handler-at-ready`: the same, but the handler is registered in the fixture's own `ready` hook; Fabricate's ready check runs after it, sees the handler, and applies the effect once.
- `ops.group-check-open-finish-cancel`: P opens a crafting group check, and P and Q each roll help for a character of their own at the same moment.
  Q is refused P's final roll, the finish and the cancel, and P's roll crafts one blade.
  P opens a second check; C then joins and is elected, and the check is helped and finished through C.
  P cancels a third check, which adds its two ore back to the stack they came from.
  Each check reads `finished` or `cancelled` on the server copy of the character, and the ledger is left idle.
- `ops.group-finish-interrupted`: both of A's tabs close after P's final roll is saved and before the craft begins.
  B is elected and releases the claim; the check is open and complete, and P's `finish` crafts one blade with no new roll.
- `ops.group-craft-cut-off`: both of A's tabs close while the craft's write of the blade is held, so it never reaches the server.
  P can neither finish nor cancel the check; B cancels it, which reports the close as uncertain, returns none of the ore the craft spent, and keeps the craft's journal beside its own.

Both consumer handler scenarios require the record completed, the effect applied with the handler's receipt, that receipt equal to the mark on the server copy of the actor, one mark seen at B, and the mark written by tab 1 alone.

### The fixture module and sibling inputs

`tests/foundry-operations/fixture-module` is a test-only module, never built into the shipped module.
It registers one consumer effect handler, `markActor`, which writes a flag on an actor, and only when its world setting `registration` says when: in its `ready` hook, or on `fabricate.ready`.
It keeps what it saw in `globalThis.fabricateOperationsFixture`: the times of both hooks, and its registration with the answer and tab 1's own read of the operation just before it.

Data preparation copies the fixture module, and any sibling's, into the world's data before the container starts.
Before any other session joins, the check enables them in the world's module configuration and reloads A1; every page must then show each module active at its expected version.

A sibling repository reuses the check with four inputs, all forwarded by the outer harness:

```bash
npm run test:foundry:operations -- \
  --module my-module=../my-module/dist \
  --expect my-module@2.1.0 \
  --scenarios ../my-module/tests/operations.mjs \
  --require ops.two-tabs-one-claim,my.scenario
```

- `--module <id>=<dir>`: a module directory to copy; it must hold a `module.json` for that id, and cannot replace Fabricate or the fixture.
- `--expect <id>@<version>`: the version the run requires, once for each `--module`.
- `--scenarios <file>`: a module that exports `scenarios`, a list of descriptors as above, run after Core's.
- `--require <ids>`: the scenarios the run walks and requires; without it, every scenario. `--only` still narrows a run, which then exits 2.

Any problem with these inputs, or a plan that leaves no scenario to run, stops the run with exit 2 before anything starts.
The scenario file is loaded twice, once while the inputs are checked and again for the run, so it must have no effects at the top level.
The summary names modules by id and version only, never by path, URL or credential, and the check replaces each sibling module directory with its id, and the scenario file's path with "the scenario file", throughout the summary and in every crash report.
A scenario file that does not load is reported by the error's class name alone.

## Svelte Render Comparison

`compare-svelte-render.mjs` answers one question a source diff cannot: did a change to a `.svelte` file change what it RENDERS?

Whitespace between elements is significant in Svelte markup and whitespace inside an attribute list is not, so a reformat and a real markup change look alike in a diff.
This compiles every `src/**/*.svelte` on both sides and compares the compiler's output — all generated template literals, every DOM-writing statement (`set_text`, `set_class`, `set_attribute`, `set_style`, …), and the compiled CSS — with code whitespace and quote style normalised away.
It reports the compiler warning count for the working tree in the same pass.

```bash
node scripts/compare-svelte-render.mjs
node scripts/compare-svelte-render.mjs --base <ref> --filter manager/tools
node scripts/compare-svelte-render.mjs --json --fail-on-drift
```

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Option | Description |
|---|---|
| `--base <ref>` | Ref to compare against. Defaults to `origin/main`. |
| `--filter <text>` | Only compare components whose path contains `<text>`. |
| `--json` | Emit the full record as JSON instead of a summary. |
| `--fail-on-drift` | Exit 1 when any render drift is found; the default reports and exits 0. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Drift is a finding, not a verdict: it means a whitespace text node appeared or disappeared in the DOM, which no other gate in this repository can see.
Read the reported window, decide whether it matters, and pin it with a test where it does.

## Svelte Compiler Warning Sweep

`check-svelte-warnings.mjs` fails on any Svelte compiler warning, across every component under `src/` — not just the reachable ones.

`svelte.config.js` carries an `onwarn` hook, so `npm run build` fails on a warning too, and that is the fast local signal.
It is not sufficient on its own: a Vite build compiles the entry graph, and this repository has components nothing imports (`RowDisclosure.svelte`), whose warnings would never reach it.
So this walks the tree directly with `lib/svelteComponentFiles.js` — the same walker `compare-svelte-render.mjs` uses — and compiles each component with the build's own options, read out of `svelte.config.js` by `lib/svelteCompilerWarnings.js`.
That shared read is what makes a disagreement between the two halves diagnostic: it can only be graph reachability, never drift in `compilerOptions`.

A disagreement in which the sweep is the clean one is a bug in the sweep, not grounds to override `onwarn`.

```bash
npm run lint:svelte:warnings    # what CI runs, as its own step of the lint job
node scripts/check-svelte-warnings.mjs --json
```

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Option | Description |
|---|---|
| `--root <dir>` | Source root to walk, resolved against the repository root. Defaults to `src`. Exists so `tests/svelte-warning-scope.test.js` can drive the real command against a fixture tree. |
| `--json` | Emit the findings as JSON instead of the human report. |

| Exit code | Meaning |
|---|---|
| `0` | Every component compiled with no warning. |
| `1` | At least one warning, or a component that failed to compile (reported as a synthetic `compile_error` finding rather than skipped). |
| `2` | The run could not check — bad arguments, an unreadable root, or NO COMPONENTS FOUND. Finding nothing is a failure, not a clean sweep. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The first line of the report is byte-identical in shape to the `svelte_compiler_warnings=N over M files` line `compare-svelte-render.mjs` prints, so two runs can be diffed without reading past it.
The bar is zero: fix the code rather than suppressing the warning, or suppress it at its site with a
`<!-- svelte-ignore <code> -->` comment and a stated reason.
There is deliberately no allowlist.

## View Lab window chrome

`scripts/view-lab-screenshots.mjs` renders whole Fabricate application windows in Chromium with no Foundry, no Docker, and no world, and writes one PNG per registry case into `ui-screenshot-artifact/apps/`.
The chrome those windows wear is Foundry's own, harvested from the release archive `npm run test:foundry:up` already caches.
Cases render concurrently, `VIEW_LAB_CONCURRENCY` at a time (by default the machine's core count, at most 8), each in its own browser context over one browser, and nothing written depends on which render finishes first.

```sh
npm run viewlab:chrome:harvest     # extract chrome + core art into the gitignored .foundry-chrome/
npm run viewlab:chrome:status      # what is cached, and whether it is intact
node scripts/view-lab-screenshots.mjs apps            # every case
node scripts/view-lab-screenshots.mjs apps <id,id>    # a subset
node scripts/view-lab-screenshots.mjs apps --clean    # wipe ui-screenshot-artifact/apps/ first
VIEW_LAB_CONCURRENCY=1 node scripts/view-lab-screenshots.mjs apps <id,id>  # one case at a time
npm run viewlab:index              # regenerate the index without a capture
```

### Where the chrome comes from, and which source may attest

Two sources, only one of them authoritative.

```sh
npm run viewlab:chrome:harvest                       # the release archive (default)
npm run viewlab:chrome:harvest -- --from-dir "C:\Program Files\Foundry Virtual Tabletop"
```

The archive is what CI harvests, so it is the only source `--write-provenance` accepts.
`--from-dir` reads an unpacked desktop installation instead, which needs neither Docker nor credentials and renders identical frames.
It may not record provenance, because the two hold the same Foundry as different bytes: the Windows installer ships `client/applications/api/application.mjs` with CRLF line endings where the release archive uses LF, so their digests differ.
A record written from an installation would pin digests CI could never reproduce, and the frame-builder drift gate would fail on every later pull request.
The harvest refuses rather than letting that happen.

### Keeping the smoke and the lab on one Foundry

The lab has no Foundry of its own.
It harvests whatever archive the smoke's container downloaded, which is the right coupling: the live smoke is the fidelity authority, and drawing from the same build is what makes a lab frame and a smoke frame comparable.
`docker-compose.foundry.yml` pins an exact build, `scripts/foundry-test-up.mjs` reads that pin rather than restating it, and `tests/view-lab-chrome-version-lock.test.js` fails when the committed provenance names a different build from the pinned image.
Bumping Foundry therefore means bumping the pin, the smoke world fixture, and the provenance record together.
Re-recording provenance is deliberately a human act: someone re-reads `client/applications/api/application.mjs` and confirms `scripts/lib/foundryChromeSpec.js` still transcribes it.
`tests/view-lab-chrome-drift.test.js` names anything that moved.

Nothing harvested is ever committed.
`tests/view-lab-chrome-license.test.js` enforces that against the whole tracked tree and never skips.
Captured PNGs are ordinary evidence and stay publishable.
The restriction is on redistributing Foundry's assets, not on frames drawn with them.

A capture accumulates rather than replacing the directory.
Each frame's manifest entry records the head sha it was drawn at, and a rerun merges into the existing manifest instead of wiping it.
Pass `--clean` to force a full reset instead.

Every capture writes `ui-screenshot-artifact/apps/index.html` when it finishes, a self-contained evidence index grouped by application and area with a multi-tag filter.
`npm run viewlab:index` regenerates it on its own from whatever manifest and PNGs are already on disk, without capturing anything.
It shows the lab's own frames only.
Smoke labels are deliberately not shown, because this page is the lab's evidence, not a comparison against the smoke.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

## What a case claims

Every entry in `scripts/lib/view-lab-cases/` declares `reaches`, which is the registry's honesty field — an approximate case that does not say it is approximate is worse than no case at all.

| `reaches` | Meaning | `smokeLabels` |
|---|---|---|
| `exact` | The frame lands on the smoke counterpart's own condition. Directly comparable. | one or more |
| `window` | The frame reaches the right application window but not that counterpart's condition — known remaining work, accounted for by the register below. | one or more |
| `beyond` | A condition the live smoke never walks, so there is no counterpart to fall short of. | empty, always |

`beyond` exists because the smoke is not a coverage ceiling worth inheriting: it visits one crafting system per window, so two of the three visibility modes, both routed recipe resolution modes, and Foundry's light application theme appear in no frame it produces.
The lab carries a fixture system per canonical **recipe** resolution mode (`simple`, `routedByIngredients`, `routedByCheck`, `progressive`, `alchemy`) precisely so those paths can be photographed.
Salvage has its own separate mode enum and is not covered by that claim — see the register below.

A `window`-reach case does not carry its own written excuse.
Near-identical case comments would rot, so the shortfalls are recorded once per **class** in the known-gaps register below, which is where a reviewer can actually find them.

A lab state map key is held to the same honesty by `tests/view-lab-state-coverage.test.js`.
Each check state must be named by a case `query` on every screen that renders it, and every other audited map's key by some case, unless it carries a reasoned waiver in that test.
A new `LAB_*STATES` map must be audited there or excluded with a reason.
Adding a state to a map in `tests/view-lab/world/` therefore means adding its case, or its waiver, in the same change; refresh the matching `tests/view-lab/case-ids/*.golden.txt` when a case id is added.

## Fidelity gap

A green View Lab render is trustworthy for the window, its cascade, its typography, and its content.
It is NOT the fidelity authority — the live smoke is.
Where the two disagree about the same view, the smoke is right.

| Gap | Why it exists |
|---|---|
| No canvas backdrop, sidebar, scene-control rails, or chat bar | The lab draws one application, not the Foundry desktop around it. |
| No tooltips, context menus, ProseMirror, drag-and-drop, resize, or minimize | A confirm or prompt dialog is the one exception to "no live Foundry JS". See the row below. |
| No system stylesheet | `dnd5e.css` (production: `layer(system)`) is not loaded. Low risk today — every dnd5e `.application` rule is scoped under `.dnd5e2`/`.sheet` — but re-verify on a dnd5e major. |
| No other modules | A real world loads other modules at `layer(modules)` alongside `fabricate.css`. |
| Fixture world, not the smoke world | Six crafting systems rather than ten, with different names and counts. Structure matches. Content does not. |
| Salvage resolution mode | Progressive and both Simple salvage bodies are covered on the player side (`player-salvage`, `player-salvage-no-check`). Routed salvage's working body is covered only on the manager authoring side (`manager-component-edit-salvage`). No player case reaches a working routed panel yet, and `player-salvage-misconfigured` reaches routed's misconfigured reason instead of the smoke counterpart's Simple-mode one. Recipe resolution modes are all five covered on the player side. The two enums are separate. |
| A confirm or prompt dialog is real; one import path still is not | `DialogV2.confirm` and `.prompt`, transcribed from the harvested `client/applications/api/dialog.mjs`, let a case leave the dialog open (`query: { dialog: 'open' }`), press its default button (`'enter'`, the lab default), or press a named button action. This is what moved the multistep-disable confirmation, the player crafting run/roll cases, and `manager-import-report` — which uploads a real export envelope and drives the import end to end — to `exact`. `input` and `query` are not wired. `manager-import-folder-mapping` remains out of reach: its modal opens only from a drag-and-drop carrying a folder or compendium-pack payload, and the runner has no `drop` verb. |
| Operations needing real Foundry documents | `game.fabricate` is the REAL runtime facade (`labWorld.js` installs it after `initialize()`), so service calls through it do run — that is how the import case reaches its report. What is not drivable is anything needing document or compendium behaviour past what the shim models: `Item` supports creation and uuid resolution, not the full document API. Those END states are fixture-able; the operations are not. |
| Legacy set-level essence requirements | `RecipeManager.initialize()` migrates a stored `ingredientSet.essences` map into a first-class essence group, so the pre-migration shape cannot be reached from settings-seeded data at all. The smoke escapes it only because it authors that recipe through `createRecipe` after init. |
| Chrome is one Foundry build | Frames carry the harvested version in their manifest; a reviewer on a newer Foundry may see small differences. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

### Fidelity of the Primitive Lab

The Primitive Lab (`npm run lab`, below) is a developer harness and not a normative artifact.
It proves that each catalogued component mounts as the real Svelte component, styled by the real `styles/fabricate.css` inside Foundry's harvested chrome.
It does not prove behaviour under a Foundry runtime: there is no booted `game`, no documents and no hooks.
Props are plain JSON, so a member that needs a function, an element or live state cannot be mounted and stays in `AWAITING_SPECIMEN` in `tests/design-system-lab-coverage.test.js`, each line with its reason.
Where the lab and the live smoke disagree, the smoke is right.

## The Primitive Lab (`npm run lab`)

A second page in the View Lab's Vite app, at `/tests/view-lab/primitives.html`, renders `openspec/specs/design-system/library.html` and stands each catalogued drawing up as the real component it ships.
It is not a capture surface and publishes no frame.
CI does capture the units a PR changes, by the separate `npm run lab:capture`, and publishes them as supplementary library frames.

```sh
npm run lab          # open the page in a browser
npm run lab:check    # mount every catalogued row; fail on any console, page or request error
npm run lab:capture -- --base origin/main --output <dir>   # capture the units the diff selects (what CI publishes)
npm run lab:parity   # compare every unreplaced element with library.html opened bare
```

<!-- markdownlint-disable markdownlint-sentences-per-line -->

| Fact | Detail |
|---|---|
| It renders `library.html` rather than reimplementing it | `tests/view-lab/primitives/library.js` fetches the file through the raw `/@design-library/` mount and adopts its body, and `inject.js` swaps individual drawings for live components. Prose, captions, notes, deltas and cites render as authored, and a drawing with no catalogue row stays a drawing. |
| The raw mount is not optional | Vite's HTML transform rewrites any `.html` under the dev root, so reading the spec artifact through it would read a rewritten copy. |
| The library's palette is stripped on purpose | Its `:root` `--fab-*` block is removed and `styles/fabricate.css` supplies the tokens, so drift between the palette the library hardcodes and the one that ships shows on the page. |
| Each specimen is its own iframe | The page links no Foundry stylesheet, so core cannot repaint the library's drawings. Each specimen document loads `foundry2.css`, Font Awesome and `fabricate.css` in the game view's order and builds `.application > .window-content > .fabricate-manager` around one component; a row without a `slot` sets that subtree to `display: contents`. |
| `lab:check` and `lab:parity` are maintainer gates, not CI | Both call `resolveChromeCache` and refuse without a harvest, the fail-closed rule this file records for the View Lab: a missing harvest answers 503, and a `<link>` that 503s neither throws nor logs. |
| It does not boot the runtime | Each specimen installs `installFoundryShim` over `createMinimalLabWorld()` rather than `buildLabWorld()`, so `src/main.js` and its migrations never run. |

<!-- markdownlint-enable markdownlint-sentences-per-line -->

## Hero demo GIF (`scripts/demo-capture.mjs`)

The README hero (`docs/img/fabricate-demo-v3.gif`) is captured from the View Lab's demo world (`world=demo`) and encoded locally.
Capture needs the harvested chrome (`npm run viewlab:chrome:harvest`) and no Docker:

```sh
node scripts/demo-capture.mjs tmp/demo-frames
```

The driver writes `0001.png` onwards and a `manifest.json` carrying each frame's `durationMs`, and replaces only those files in the directory it is given.
It refuses the repository root, an ancestor of it, and any directory holding files it did not write.
A run stages its frames in a `.demo-capture-*` directory inside the output directory and removes it on exit.
Every scene draws a 1200x750 window, and `--scale` sets the device pixel ratio (default 4/3), so a default frame is 1600x1000.
The journey runs ten scenes in order: GM authoring in the recipe editor (an "any one of" grip and a Masterwork flourish the player picks, each check tier routed to a result set), the forge craft with the player's grip pick and a routed check, the flourish claimed in the journal, the crafting inventory, the theme cut, essences in the regular crafting view (one pool of earth and fire funded from ore, charcoal and slag), the still's reagents gathered at the tarn (a d100 task whose roll and find the Journal records), an alchemy experiment by a smith who knows no recipe and learns one, the GM Knowledge view, and salvage.
Every beat holds long enough to read; a new beat needs a hold of about two seconds or more.
Every scene draws in the default `fabricate` theme; only the theme cut changes palette, through all seven, naming each in the caption.
If the forge roll no longer reaches Masterwork, or a brew no longer passes its check, after a product change, it fails and names `--seed` for re-tuning `DEMO_SEED`.
Each beat carries a caption from the driver's `CAPTIONS` table, drawn into the page in Fabricate's own Spectral and JetBrains Mono faces and the active palette's tokens.
The run fails if either face falls back.
Pass `--only <scene,...>` (`editor, forge, choice, pack, palettes, essences, gathering, alchemy, knowledge, salvage`) to re-tune scenes that open their own page: `choice`, `pack` and `palettes` carry on the page `forge` leaves.
Pass `--no-captions` for a caption-free set; `manifest.json` records which one it holds under `captions`.

The GIF's filename carries a version suffix (`fabricate-demo-v3.gif`).
A change that merges a new cut bumps the suffix once, from the cut it replaces on `main`, and updates the README reference with it, so GitHub's image proxy never serves the previous cut from its cache.
Recaptures while the change is still open keep the suffix.

Encoding uses Pillow (`pip install pillow`), a local tool and not a repository dependency.
It quantizes every frame of one theme against one shared palette, so a pixel that did not change keeps its index and each later frame stores only the rectangle that did.
A palette per frame would store every frame whole, more than doubling the file.
The GIF must stay at or under 10 MB; the snippet fails rather than write a larger one:

```python
import json
from pathlib import Path
from PIL import Image

src = Path("tmp/demo-frames")
out = Path("docs/img/fabricate-demo-v3.gif")
manifest = json.loads((src / "manifest.json").read_text())
rgb = [Image.open(src / f["file"]).convert("RGB") for f in manifest["frames"]]
palettes = {}
for theme in {f["theme"] for f in manifest["frames"]}:
    members = [im for im, f in zip(rgb, manifest["frames"]) if f["theme"] == theme]
    width, height = members[0].size
    sheet = Image.new("RGB", (width, height * len(members)))
    for index, im in enumerate(members):
        sheet.paste(im, (0, index * height))
    palettes[theme] = sheet.quantize(colors=256, method=Image.Quantize.MEDIANCUT)
frames = [
    im.quantize(palette=palettes[f["theme"]], dither=Image.Dither.NONE)
    for im, f in zip(rgb, manifest["frames"])
]
frames[0].save(
    out,
    save_all=True,
    append_images=frames[1:],
    duration=[f["durationMs"] for f in manifest["frames"]],
    loop=0,
    optimize=True,
    disposal=1,
)
assert out.stat().st_size <= 10 * 1024**2, f"{out} is over 10 MB; trim holds or pass --scale 1"
```

## Foundry integration (smoke) tests

The smoke harness boots a real Foundry VTT instance in Docker, loads the built module, and walks the Crafting System Manager UI and the unified Fabricate shell end-to-end with Playwright.
It catches regressions the JS-level unit suite can't — actual layout, DOM events, real Foundry APIs.

### Prerequisites

- Docker and Docker Compose installed and running.
- A Foundry VTT account (needed to pull the `felddy/foundryvtt` image, which activates via username and password).
- Node.js 20 or later.

### First-time setup

Copy the credentials template and fill in your Foundry account details:

```bash
cp .env.foundry.example .env.foundry
# Edit .env.foundry and set FOUNDRY_USERNAME and FOUNDRY_PASSWORD
```

Never commit `.env.foundry`.
It is listed in `.gitignore`, but double-check before pushing.

Install the Playwright browser used by the smoke test:

```bash
npm run test:foundry:install
```

Build the module so the Docker container has a `dist/` directory to mount:

```bash
npm run build
```

### Entrypoints

- `npm run test:foundry` — full pipeline: `up` → `run` → `down`. ~7–8 minutes including docker boot.
- `npm run test:foundry:up` — start the Foundry container and wait for it to be healthy; leave it running (useful when iterating on the harness itself).
- `npm run test:foundry:run` — run the Playwright smoke test against an already-running container.
- `npm run test:foundry:down` — stop and remove the container (preserve the image).
- `npm run test:foundry:rc` — release-candidate profile.
- `npm run test:foundry:screenshots` — scoped PR screenshot evidence: full real-Foundry frames for only the views a PR affects (pass `-- --target-labels=<csv>` from `npm run screenshots:ui:targets` to scope it; empty captures the full catalogue).
- `npm run test:foundry:v13` — the narrow **V13 boot-and-assert arm**, about a minute on a warm container; see "The narrow V13 arm" below.
- `npm run test:foundry:v14` — the same narrow arm against the default (14.365) build.

To run the release-candidate CI profile locally:

```bash
npm run test:foundry:rc
# or
FOUNDRY_SMOKE_PROFILE=rc npm run test:foundry      # POSIX
$env:FOUNDRY_SMOKE_PROFILE='rc'; npm run test:foundry  # PowerShell
```

To do a full clean reset including volumes:

```bash
node scripts/foundry-test-down.mjs --clean
```

Scripts live in `scripts/foundry-test-*.mjs`.
The main harness is `scripts/foundry-test-run.mjs` (~230 lines).
It boots the browser, builds the run context, drives the scenario registry and runs the cleanup from its `finally`; the walk itself lives in `scripts/foundry-smoke/`, where `registry.mjs` lists the scenarios in walk order, `runScenarios.mjs` drives them, `scenarios/` holds one module per walk section, `pageOps/` holds the page primitives they share, and `profile.mjs`, `context.mjs` and `cleanup.mjs` hold the run-scoped state.

### Smoke arms: which Foundry generation boots

`module.json` declares `minimum: "13"` and `verified: "14"`, and the harness can boot either.
Which one is an **arm**, selected with `--arm=<v14|v13>` (or the `FOUNDRY_SMOKE_ARM` environment variable) and defined once in `scripts/lib/foundrySmokeArms.js`.
An arm bundles the three things that must agree: the Docker image, the dnd5e release, and the world manifest's `coreVersion`.

| Arm | Foundry | dnd5e | Selected by |
|-----|---------|-------|-------------|
| `v14` (default) | the pin in `docker-compose.foundry.yml` (14.365) | 5.3.3 (`verified: "14"`) | nothing — it is the default |
| `v13` | 13.351 | 5.2.5 (`verified: "13"`) | `--arm=v13` / `FOUNDRY_SMOKE_ARM=v13` |

Three properties of that design are load-bearing, and `tests/foundry-smoke-arms.test.js` pins each of them.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- **The non-default arm is env-only.** It reaches Docker through `FOUNDRY_IMAGE`, and nothing writes it into `docker-compose.foundry.yml`. Editing that pin to boot 13 would red `tests/view-lab-chrome-version-lock.test.js` (which holds the View Lab's harvested window chrome to the build the smoke boots), rotate the CI `foundry-binary-*` cache key, and leave the lab attesting a build nothing runs.
- **There is one committed world fixture.** `.foundry-e2e/worlds/fabricate-smoke-ci/world.json` targets the default arm; `scripts/foundry-setup-data.mjs` stamps `coreVersion`, `systemVersion` and `compatibility` onto the *runtime copy* for whichever arm is booting. A second committed fixture would drift, and the drift presents as a world-launch timeout that names nothing.
- **Every arm shares one container identity.** The felddy licence binds to the container **hostname**, so a per-arm hostname would burn a second Foundry activation per worktree. Both arms therefore use the same container name, hostname, host port and data directory — which means **two arms can never run at the same time in one worktree**. Switching arms recreates the container (the felddy image extracts Foundry into the container filesystem, so a reused container would keep booting the previous generation); `foundry-test-up.mjs` detects the image mismatch and does this for you.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

Downloaded game systems are kept per version under the gitignored `.foundry-e2e/systems-cache/`, so switching arms is a local copy rather than a repeat ~50 MB download.

An arm switch installs a different dnd5e release, so Foundry migrates package data on the world's first launch afterwards.
That is a one-off that can run past the compose healthcheck's grace period, and Docker then reports the container `unhealthy` — a state it clears again on the very next passing probe.
`foundry-test-up.mjs` therefore treats `unhealthy` as "not answering yet" and waits for its own deadline rather than aborting, which is what it used to do; a run that hits this says so and carries on.

### The narrow V13 arm (`npm run test:foundry:v13`)

`scripts/foundry-version-assert.mjs` boots the arm's Foundry, launches the smoke world, joins as Gamemaster, confirms Fabricate loads, asserts a handful of version-sensitive API shapes, and exits.
It is deliberately **not** the full walk (its expected length is `EXPECTED_WALK_MS_BY_PROFILE.full` in `scripts/lib/foundryRunBudget.js`): it answers "is Fabricate broken on V13?" in about a minute, which is the question that otherwise goes unanswered between releases because V13 is unexercised everywhere else.

It writes `test-results/version-arm-<arm>.json` (`{ arm, expectedFoundryVersion, image, passed, failure, assertions[], pageErrors[], consoleErrors[] }`) and `test-results/version-arm-<arm>-console.log`.
A run fails on any failing assertion, any `pageerror`, or any non-waived console error; the waiver list is one entry (`/favicon/i`) on purpose.

The assertions, and why each is there, are documented at the top of that script.
In summary: `core-build` (the container really is running the arm's Foundry — without it a mis-set image tests 14 twice and reports a V13 pass), `fabricate-ready`, `compendium-directory`, `compendium-context` (the modern `{label, icon, visible, onClick}` entry shape, exercised against a really-rendered Item pack row **and** a non-Item control row), `settings-round-trip`, `region-subtype`, `region-sheet`, `scene-control`, `app-renders`.

Two properties of that list are deliberate and worth preserving.

<!-- markdownlint-disable markdownlint-sentences-per-line -->

- **Every entry is a check some build could fail.** An observation no verdict rests on goes in the summary's `reportedOnly` instead — which is where the `CompendiumCollection` namespace probe lives, because both supported builds expose the namespaced path *and* the bare global, so any assertion over it would pass by construction. A check that cannot fail is worse than no check: it buys confidence it has not earned and inflates the pass count a reader uses to judge coverage.
- **`compendium-directory` is a named precondition, not padding.** `compendium-context` exercises Fabricate's `visible()` against a really-rendered sidebar row, so it needs one row of each kind to exist; the arm waits for them explicitly and reports the wait under its own name. Without that, a slow or unrendered Compendium Directory reported `compendium-context: FAIL` — that is, "Fabricate is broken on V13" — and the arm's whole value is that a red result is believable.

<!-- markdownlint-enable markdownlint-sentences-per-line -->

The `compendium-directory` wait was verified by mutating its predicate to demand an impossible document type: the run went red on `compendium-directory` with a message naming the sidebar, and `compendium-context` reported `blockedBy: compendium-directory` rather than sending anyone to debug `visible()`.

The arm never touches the canvas and adds no console-error waiver keyed on a render-flag queue name.
`Canvas##activateTicker` builds `pendingRenderFlags` with two queues on 13.351 and three on 14.365, so a placeable created before the first scene draw throws `reading 'OBJECTS'` on V13 and `reading 'INTERFACE'` on V14 — the same defect under two names.
The full smoke carries no such waiver either; anything needing a drawn canvas belongs in the full walk, which waits properly via `scripts/lib/foundryCanvasReadiness.js`.

The setup → license → auth → launch → join path is shared with the full smoke through `scripts/lib/foundryBrowserBoot.js`, so both harnesses log in the same way and the join-control select-vs-tile fallback exists once.
That module takes a Playwright `page` but never imports Playwright, and reporting (step records, screenshots, progress output) is injected by the caller.
`scripts/lib/foundryReadyWorld.js` composes it into the one "joined, Fabricate-ready Gamemaster" boot this arm and the roll-terms recorder share.

### Recording Roll terms (`--check=roll-terms`)

`node scripts/foundry-test.mjs --check=roll-terms [--arm=v13]` boots the arm's Foundry and runs `scripts/foundry-roll-terms-record.mjs`, which records `new Roll(formula, data).terms` for every formula in `scripts/lib/rollTermsCorpus.js`, plus keep-transform probes that read every formula surface before and after `resetFormula()`.
It writes `tests/fixtures/recorded-roll-terms/foundry-<version>.json`, already Prettier-formatted.
After recording, it rolls the Applied Modifier term probes in `scripts/lib/foundryModifierTermProbes.js` (GA90) and fails if the library term locator misreads any of them.
It also records, under `fragments`, each check-modifier fragment in `FRAGMENT_VALIDITY_CORPUS`: its `Roll.validate` verdict, its maximized evaluation, and whether a real roll completes; `tests/check-modifier-dice.test.js` fails when `RECORDED_FRAGMENT_VALIDITY` disagrees with the 14.365 recording.
The test doubles replay those recordings (`tests/helpers/termBearingRoll.js`), and `tests/roll-terms-recording.test.js` fails when a corpus formula lacks a recording on either build, so a formula added to the corpus has to be recorded on both arms.

### Phases

The run walks several phases in order; if an earlier phase fails, later phases are skipped:

- **boot-and-join** — health-poll the container, log in as Gamemaster.
- **Phase B** — create test actors and items, screenshot sheets.
- **Phase C** — create a crafting system + sample recipes.
- **Phase D0** — open the Crafting System Manager, exercise its surfaces, screenshot (the `screenshot-manager` step).
  **This is where most drift shows up** when manager markup changes.
  After the default-selection capture it can also re-theme the real manager via the `data-fabricate-theme` attribute (exactly as the theme setting's `applyFabricateTheme` onChange does) and capture `manager-theme-<themeId>` for every Fabricate theme, then restore the default.
  These are real, Foundry-rendered themed captures — theme fidelity is not validated via hand-authored mocks.
  The theme sweep (and the matching player-alchemy `player-alchemy-theme-<themeId>` sweep in Phase E) is OFF by default because those 14 frames are unasserted and are not mapped to any PR view; set `FOUNDRY_SMOKE_THEMES=1` (or pass `--themes` to `node scripts/foundry-test-run.mjs`) to regenerate them when auditing theme fidelity.
- **Phase E** — API-driven crafting flow, then open the unified Fabricate shell (`#fabricate-app`) from the Craft Item and Gathering sidebar buttons and assert the four-tab left nav (`fabricate-app-shell` screenshot).
  The shared actor-selection top bar mounts with the shell; the phase waits for it to flip `[data-actor-bar-state]` from `loading` to `ready` before capturing.
  The full profile also walks staged player gathering screenshots: environment list, event inspection, ready attempt detail, post-attempt refresh, missing-tool block, timed-run ready and active states, blind gathering, realm-locked listing, and stacked narrow-window layout.
  Every profile also gathers a Simple task whose own check is on with real dice (`phase-e-simple-gathering.mjs`): a pass, a failure, an unreadable formula refused before any run, and the check switched off.
- **Phase F** — cleanup.

The former standalone player-facing Crafting and Gathering app phases (D2/D3/E2) and standalone Recipe Editor were removed when those surfaces were retired; both sidebar buttons now open the unified Fabricate window.

The `full` profile also captures seven demonstration frames whose purpose is to show an in-flight PR's fix once it rebases, not to satisfy the screenshot gate.
Each is full-profile only, leaves the world as it found it, and rides an existing manager or player session.

- `manager-experimental-off` — the selected-system rail with `fabricate.experimentalFeatures` disabled (the world-scoped flag is restored afterward).
- `manager-checks-crafting-consumption` — the Checks → Crafting tab scrolled to the failure-consumption controls.
- `manager-alchemy-settings` — the Crafting → Settings surface of the minimal "Smoke Alchemy Bench" alchemy-mode system seeded in Phase C.
- `fabricate-journal-craft-detail` — the Journal with a crafting history run selected so the run-detail requirements card is visible.
- `player-crafting-roll-result` — the crafting run summary's roll-result box (awarded pills and outcome) after a UI craft.
- `chat-craft-card` — the chat sidebar clipped to the crafting result card posted by the Phase E craft.
- `manager-tags-categories-tags-tab` — the Tags & Categories screen's Item tags rows (the three seeded tags).
  The id predates the retirement of the tabs and is kept for golden and evidence-map stability; there is no tab to open, the band is addressed by `[data-vocabulary-panel="componentTags"]`, and its direction toggle is clicked first so the frame shows the vocabulary sorted descending, as the View Lab case of the same id does.

Phase D0 ends with the `iterative` section, on a `Smoke Iterative Studio` seeded in `routedByCheck` with Iterative's counters and actions, a start-ready recipe, a two-step recipe and a plain one.
It presses Iterative on Crafting Settings (`manager-crafting-settings-iterative-switch-in`), saves, and lands on Counters; then it captures the iterative settings, the Recipes setup notice counting the two recipes without iterative setup (the two-step and the plain one), Counters, Actions, the action editor, and the start-ready recipe's Overview and Results.
It opens the iterative Multi-step disable confirm from Features and keeps Multi-step on, starts a workpiece through `game.fabricate.craft` and captures the switch out blocked by it, then removes the workpiece and captures the switch out offered; Save is never pressed while blocked, and Keep leaves Iterative saved.
The section deletes the studio before phase E, so no player frame lists it.
Phase E's Iterative Attempts then capture the player's own workpiece, `player-journal-iterative-cards` and `player-crafting-iterative-in-progress`, from the joined player's client.
The same forge's library adds a `feed` action whose one material, Fuel, is one Smoke Iterative Coal the crafter holds once, so the shared fixture and the studio never see it; the `iterative-attempts-materials` step has the player take it with a `materialChoices` pick, reads the Coal gone, the log's `used` row and the journal's `consume-materials` receipt on both pages, and has a second take refused `material-short` with nothing written.
The library also adds a free `steady` action that spends no session, and two more steps from the player's client, both in `phase-e-iterative-supply-rest.mjs`.
The `iterative-attempts-supply` step swaps the forge to a GM-granted `{ mode: 'gm', start: 1 }` session supply and restores the prior policy before it returns; it has the player spend the one session in the same `updateActor` diff as the run write, refuses a second take at zero as `session-supply-empty` with nothing written or posted, takes `steady` at zero, and sees a GM top-up of two live.
The `iterative-attempts-rest` step crafts a one-step recipe whose goal rests an hour, reads the run resting with no result yet, then has the GM advance world time by that hour and reads it settled into one result Item and one card; world time is read relatively and never pinned.
The `iterative-attempts-difficulty` step, in `phase-e-iterative-difficulty.mjs`, puts a relative routed check with an `impossible` tier at DC 100 on the forge and adds two rolling actions, `hammerDefault` and `hammerImpossible`, restoring the prior check and library before it returns.
From the player's client, a run started with the check on takes `hammerDefault` on a success tier and `hammerImpossible` on `miss`, each with one player-posted roll; with the iterative check then switched off, a second run's `hammerImpossible` take lands on the least demanding success tier with no value and nothing posted, while the first run still rolls.
The `iterative-attempts-circumstance` step, in `phase-e-iterative-circumstance.mjs`, seeds its own forge, ingot and recipe, appends their ids to the cleanup and restores nothing; its library starts every run in Steady (+3) and rolls a constant `75`, which picks Hot.
From the player's client, the checked `strike` posts one roll whose formula carries `+ 3[Circumstance]`, answers the Steady circumstance with that one roll and Hot next, moves the run to Hot, and reaches the GM as exactly one run write (an `updateActor` diff under the runs flag); the free `pause` then leaves the run in Hot.
The `iterative-attempts-macros` step, in `phase-e-iterative-macros.mjs`, runs before statuses because it starts, ends and forges runs from the player's client, and the statuses step reloads that client.
It links a GM-created script macro on a fresh one-step recipe's result and reads three crafts on the GM page: the linked craft's Bar carries the macro's flags with the step's final Heat, which the macro cannot write back; the feature-off craft's Bar carries none; and a run record whose result the player rewrote to a foreign macro runs nothing and logs a `[warning]` on the GM page.
Each craft's Bar is read from the archived run's created result and deleted once judged, because an award stacks onto a held Bar of the same component.
The `iterative-attempts-prerequisites-and-start-rules` step, in `phase-e-iterative-prerequisites.mjs`, runs after macros and before statuses; it seeds its own forge, two one-step recipes through the shared seed and their ingots, and appends their ids to the cleanup.
Its library has `stoke` costing 2 fuel, which the `bellows` Modifier halves, and `temper`, which requires a world Character Prerequisite (a Strength score of 99) the crafter fails; the first recipe's ingot adds 2 heat per unit consumed.
The GM captures the raw `characterLibraries` world setting, then seeds the prerequisite through `getCharacterLibrariesStore().saveCharacterPrerequisites` before any start, so the run's terms hold it.
The fresh start records the ingot's contribution in `startedWith`; from the player's client, `temper` is refused `prerequisite-unmet` with the run's revision, log and flag unchanged and no message the take posted, and `stoke` pays 1 fuel with `bellows` named on its cost.
A start of the second recipe, which requires the prerequisite, is refused `recipe-prerequisite-unmet` with no run created.
A `finally` writes the captured raw setting back and calls the store's `load()`, because a save through the store marks both libraries seeded; world time is read only relatively, and the walk must not move it.
The statuses step runs last because it reloads the player client, so the order after circumstance is macros, prerequisites and start rules, then statuses.
The `iterative-attempts-statuses` step, in `phase-e-iterative-statuses.mjs`, merges a status patch into the forge library (a one-stack `glowing`, an every-session `cool` taking one Heat, `stoke` applying `glowing` for two sessions and a cost-free session action `tend`) and restores the prior library before it returns.
On a fresh one-step recipe with a goal it cannot meet, the player takes `stoke`, `tend`, the free `steady` and `tend`, and each take is read on the GM page: `glowing` has two sessions left, then one, `steady` neither counts it down nor logs an every-session row, and the last `tend` ends it with an `ended` row.
The player's read equals the GM's, the main run begun before the patch carries no status and none of the patch in its terms, and the player's page reloads and still reads the ended status gone; no world time is read.
Each take is read on the GM page against the walk, then the player's and the GM's reads are compared until they match, and the reloaded player (the same user, with Fabricate's managers initialized) must read the same state with `statuses: []`.
The restored library is read back on both pages and must equal the prior one.

Phase E also crafts the success-counting cards on a dedicated `Smoke Counting Forge`, each rolled publicly and deterministic by construction: `chat-craft-card-count-pass`, `chat-craft-card-count-fail`, `chat-craft-card-count-botch`, `chat-craft-card-count-zero` and the summed `chat-craft-card-over-control`.
Their assertions bind to the card each craft created and to its count Roll's own die flags, and run in every profile; only the frames wait on `RUN_SCREENSHOT_PHASES`.
On Foundry 14 the same forge then buys the additional die, `chat-craft-card-count-bought`: two d20s at or under 20 need three successes, so only the die bought from the crafter's stored `system.resources.primary.value` can pass.
It asserts that the resource fell from 3 to 2 before the card was posted, that the one count Roll rolled three dice, and that the card marks the last original tile bought and states the `Additional dice` row; the V13 arm records the step as skipped.
The roll-under cards follow on a `Smoke Roll-Under Forge`, each decided by construction whatever the dice show: `chat-craft-card-under-pass` (the crafter's Strength raised by a typed situational `1d4`), `chat-craft-card-under-fail` (a fixed target), `chat-craft-card-under-otherwise` (a routed multiplied Strength that no tier admits) and `chat-craft-card-under-misconfigured`, compared against `chat-craft-card-over-control`.
The rolled cases assert the card's pill, dice line and evidence rows against the posted roll and pre-roll; the refusing case asserts that the craft refuses before any prompt, posts no message, leaves the chat log's crafting card count unchanged, and that the Crafting tab's check card shows the refusal.

### Test artifacts

After any run (success or failure), results are written to `test-results/`:

| File | Description |
|------|-------------|
| `summary.json` | Machine-readable `{ passed, steps[], errors[], consoleErrors[], stepFailures, consoleErrorCount, degraded, rendererCrashed, phaseTimings[], viewTimings[] }` — pass/fail result, the split `stepFailures`/`consoleErrorCount` signals, the `degraded`/`rendererCrashed` flags, smoke profile, timings, and list of errors |
| `console.log` | Full browser console output captured during the test |
| `screenshot-*.png` | Per-step screenshots captured by the selected profile |
| `screenshot-failure.png` | Captured only when a step throws (last DOM state) |

When debugging a smoke failure, read `summary.json` first: the failing step's `error` field plus the surrounding successful steps usually point straight at the broken selector.

At the end of every run the harness prints a phase-timings table followed by a "Slowest views" table.
The per-view timings record the wall-clock spent reaching each captured frame (elapsed time between the previous captured frame, or the current phase start, and this frame) and are also persisted to `summary.json` as `viewTimings[]`.
Use the slowest-views list to target future harness speedups at the views that actually cost time.

### What the smoke test checks

Every profile boots a real Foundry instance, joins the `fabricate-smoke-ci` world, and verifies the load-bearing crafting and gathering paths:

1. Navigates to the Foundry setup page and authenticates as admin.
2. Launches the `fabricate-smoke-ci` world (auto-wiped from the fixture under `.foundry-e2e/worlds/fabricate-smoke-ci/` on every `test:foundry:up`).
3. Waits for `game.ready` and `game.fabricate.ready`.
4. Verifies the Fabricate module is active (`game.modules.get('fabricate')?.active === true`).
5. Opens the unified Fabricate shell from the sidebar actions, verifies the shared navigation/actor bar, and completes one successful **Gather Meadow Herbs** task on Alara the Alchemist.
6. Crafts one **Healing Potion** through the runtime API, verifying it lands in Alara's inventory.
7. Executes and asserts craft coverage across every resolution mode through the runtime API: a `simple` craft, a `routedByCheck` craft on a recipe with two result groups on different outcome tiers (the selected tier's item is produced and the sibling's is not), a `routedByIngredients` craft across two ingredient sets mapped to different groups (the chosen set's item is produced and the other's is not), and a `progressive` craft completed in a single deterministic advance.
8. Executes and asserts a `breakageChance` and a `limitedUses` tool breakage (the backing tool item ends flagged broken with the localized " (broken)" name suffix), one salvage run (the result components land in inventory), a negative tool-gating craft (returns `success: false` when the required tool is absent), and one guaranteed-success gather (the actor's inventory increases).
9. Fails if any non-ignored browser console errors were captured during the session.

The `full` profile additionally captures Crafting System Manager v2 screenshots, exercises the blocked / failure / timed gathering states, the non-GM redaction path, the no-selectable-actors state, asserts the seeded 0%-drop and scene-blocked gathers plus the hazardous "Bramble Snare" event firing, and runs document cleanup.

### Smoke profiles (`rc`, `full`, `screenshots`)

A single orchestrator (`scripts/foundry-test.mjs`) and run script (`scripts/foundry-test-run.mjs`) handle every profile.
The profile is selected by `FOUNDRY_SMOKE_PROFILE` (or `--profile=<value>` on `node scripts/foundry-test.mjs`).

| Profile | When | Phases | Target |
|---------|------|--------|--------|
| `rc` | Release-candidate CI | Phase B → C → E (unified shell, one Gathering success, Healing Potion craft) → console-error check | < 25 min including cold setup |
| `ci` | Deprecated alias for `rc` (removed after one release) | same as `rc` | same |
| `full` (default) | Local and visual-regression runs | + Phase D0 (manager screenshots), extended Gathering states, non-GM redaction, no-selectable actors, Phase F (cleanup) | ~10–15 min locally |
| `screenshots` | Scoped PR screenshot evidence | Same rendering path and budget as `full`, but captures only the labels a PR's changed files affect and skips a view-bearing phase whose labels are all off-target; the full-only behavioral assert phases do not run | Modestly faster for a manager-only PR (phase E skipped, ~25% off) but ≈no win yet for player PRs since phase D0 still fully navigates — the per-view within-D0 scoping that yields the larger win is a follow-on |

The `rc` profile captures a pinned screenshot budget (`world-loaded`, `fabricate-app-shell`, `post-craft`, `alara-post-craft-inventory`, plus `screenshot-failure.png` on failure) — every other `screenshot(page, label)` call is a no-op under `rc`, but the surrounding behavioral assertions still run.

The `screenshots` profile is the PR-evidence producer: it renders the same real-Foundry app windows as `full` but scopes the captured set to the views a PR touches.
Its target label set comes from `mapChangedFilesToViews` — derive it with `npm run screenshots:ui:targets -- --base origin/main` (or `--changed-files <file>`) and pass it via `--target-labels=<csv>` / `FOUNDRY_SCREENSHOT_TARGET_LABELS`; an empty set (no UI change) means capture the full catalogue.
Phase E (the player/craft/journal frames) is skipped when no target label maps to it, so a manager-only PR drops that whole phase.
The label → phase registration lives in `scripts/lib/screenshotCaptureMap.js` (a pure, playwright-free module the harness and the unit tests share).

The orchestrator gives the in-browser run its own wall-clock budget (`FOUNDRY_RUN_TIMEOUT_MS`).
When unset, the default is **profile-derived**: the expected walk duration for the resolved profile plus a fixed finalization grace (`scripts/lib/foundryRunBudget.js`), so the budget always clears a legitimately-passing walk *plus* its post-verdict `summary.json` write rather than SIGTERM-killing finalization on a green run.
`defaultRunTimeoutMs(profile)` there answers each profile's budget from `EXPECTED_WALK_MS_BY_PROFILE`, and `screenshots` gets the same budget as `full` — so the `full` walk no longer needs a manual `FOUNDRY_RUN_TIMEOUT_MS` override to finish teardown and write `summary.json`.
On overrun, the run process is sent `SIGTERM` and the orchestrator proceeds to Docker teardown + artifact upload, so the 25-minute Actions budget can never preempt cleanup.
An explicit `FOUNDRY_RUN_TIMEOUT_MS` (for example CI's pinned value) always wins; override locally if you need a longer or shorter cap:

```bash
FOUNDRY_RUN_TIMEOUT_MS=600000 npm run test:foundry:rc          # POSIX (10 minutes)
$env:FOUNDRY_RUN_TIMEOUT_MS='600000'; npm run test:foundry:rc  # PowerShell
```

Every run prints a phase-timing table to stdout at the end and writes timings into `summary.json` under `phaseTimings` and `bootTimings`, so slow phases jump out in CI logs.
Use `full` whenever you need fresh visual references for design review.

### Interpreting `passed: false`

`summary.json.passed` is false if **either** a phase step fails **or** `consoleErrors[]` is non-empty.
These are very different signals:

- A failed **step** (an entry in `steps[]` with an `error`) is a real regression — a broken selector, a thrown assertion, a surface that didn't render.
- A non-empty **`consoleErrors[]`** can be benign.
  The fixture world routinely emits browser `404 (Not Found)` loads for missing tiles, portraits, or sounds, and any such console error flips `passed` to false even when every step passed.

So before treating a run as broken — or discarding its captured screenshots — confirm whether `steps[]` contains an actual failing step.
A `passed: false` driven purely by `404` console noise with zero failed steps means the walk succeeded and the `screenshot-*.png` artifacts are valid evidence.
(Example seen in practice: all phases B–F passed and `fabricate-app-shell` captured correctly, but `passed: false` came solely from 12 generic `404` console errors.)

### Tolerated transient renderer teardown (`degraded` / `rendererCrashed`)

A long `full` run can hit a transient Chromium renderer/page teardown at the tail — the message class `Target page, context or browser has been closed` (or `disconnected`/`crashed`).
This is the same infra flake the Phase E Journal step and the process-level `unhandledRejection` guard already absorb.
The Phase D0 manager walk now absorbs it too, but only after its last load-bearing capture (the milestone: the last label of the last `D0_SKIPPABLE_SECTIONS` entry in `scripts/lib/screenshotCaptureMap.js`).

`d0RequiredCapturesComplete` flips true immediately after the screenshot of that last label — the last genuine D0 capture, taken by the walk's last section.
A section added after it must take the milestone over, which `tests/foundry-smoke-scenarios.test.js` checks.
A teardown after that milestone records the `screenshot-manager` step skipped (not failed) and the run continues.
A teardown before it still records `screenshot-manager: false` and fails the run, because the later frames were genuinely never captured and a PR relying on them must not go green.
The tolerated window is deliberately minimal, so any earlier teardown fails loudly.

`degraded: true` means a transient teardown was tolerated (a `screenshot-manager` or `player-journal` step is `skipped: true` with a `transient page teardown (skipped): …` error), so the run still exits 0 but is distinguishable from a clean pass.
`rendererCrashed: true` means Playwright fired a page `crash` event (canonically an OOM) — the causation-bearing renderer-crash signal that `page.isClosed()` cannot distinguish from an intentional close — so a crash-flagged tolerated run stays exit 0 but warrants a confirming re-run.
A real Fabricate JS error surfaces as a `pageerror`/`console.error` in the independent `consoleErrors[]` gate, not through the teardown path, so a tolerated teardown coincident with any non-waived console error still fails the run.
The tolerance can therefore only ever mask a post-captures renderer process crash, never a JS regression.
A persistent `rendererCrashed`/`degraded` pattern across runs is actionable (a systematic tail OOM), not cosmetic.
When `npm run screenshots:ui` refuses a run on any of these, it prints which of the five evidence conditions tripped, the value each one measured, an excerpt of the failing steps and un-waived console errors behind them, and how to check whether the same fault is already present at your PR's base — read that refusal rather than re-deriving it from `summary.json` by hand.

### Known drift pattern: Phase D0 selectors

`exerciseManagerEnvironmentPointerTargets` in `scripts/foundry-smoke/pageOps/pageLifecycle.mjs` and the env-edit checks in the same file pin many selectors by class, child index (`.nth(N)`), and visible button text.
When the manager UI evolves, these go stale silently — the harness only fails when the next smoke run hits the broken locator.

Hit list seen historically:

- `.manager-environment-row` button `.nth(3)` / `.nth(4)` — expected move-up / move-down buttons that were dropped when reordering moved to drag-and-drop.
- `.manager-environment-edit-view.is-placeholder` and `.manager-environment-placeholder-card` — gone since the real composition editor replaced the placeholder.
- "Return to environments" button text — renamed to "Back to environments" and rewired through `confirmRouteExit`.
- `.manager-environment-details-band` — CSS rule survived in `styles/fabricate.css`, but the Svelte usage was removed; the harness kept waiting on it.
- `.manager-travel-party-row` / `.manager-travel-member-row` — the **singular** classes from a retired combined Travel view.
World > Parties renders `GatheringPartiesTab` (`.manager-travel-parties-row`, **plural**) and `PartyExpandedBody` (`.manager-party-member-row`); the harness `waitFor` timed out until the selectors were repointed.

**Workflow rule:** Whenever editing manager UI markup (env browser row, env-edit view, CompositionList, header actions, Travel tabs, etc.), grep `scripts/foundry-smoke/` for the changed classes / text BEFORE declaring the change done.
Prefer running `npm run test:foundry` locally at least once on UI-touching PRs.
If the harness asserts on something the new markup no longer has, update the harness in the same PR.

**CI blind spot:** PR CI runs a reduced profile that skips full-only steps (e.g. the Travel screenshot).
A selector that only the **full** profile exercises rots invisibly until someone runs `npm run test:foundry` locally.
Don't assume green PR CI means the full smoke walk passes.

### Running it locally (gotchas)

- Needs Docker Desktop running and `.env.foundry` with `FOUNDRY_USERNAME` / `FOUNDRY_PASSWORD` (the `up` script loads it; CI sets the vars directly).
The container is cached between runs, so re-runs boot in ~5s.
- Running smoke from a disposable worktree needs a few extras the main checkout has already.
Copy `.env.foundry` from the main checkout (a fresh worktree does not carry it).
The container identity (name, hostname, compose project, host port) is now derived deterministically from the worktree root by `scripts/lib/foundryRunIdentity.js`, so it is unique per worktree and no longer collides — the old pre-run/post-run `docker rm -f fabricate-foundry-test` dance is superseded and unnecessary.
Tear a disposed worktree down with `npm run test:foundry:down -- --clean` so its per-worktree container and compose network are removed; that is a cleaner reclaim than the periodic `docker network prune -f` guard (which stays safe, since it only frees networks with no attached container — preserved stopped containers keep theirs in use).
The default run budget is now profile-derived, so a local `full` walk (`npm run test:foundry`, no `FOUNDRY_RUN_TIMEOUT_MS`) already gets `defaultRunTimeoutMs('full')` and no longer needs a manual headroom override to finish teardown and write `summary.json`.
On a branch that predates this profile-derived default, still give the run `FOUNDRY_RUN_TIMEOUT_MS` headroom so the older flat 18-minute default does not trip the watchdog on an otherwise-passing full walk.
- The `run` phase **wipes `test-results/`** at startup.
Do **not** redirect run logs into `test-results/` (e.g. `... | Tee-Object test-results/x.log`) — on Windows the open log file can't be unlinked and the run dies with `EBUSY`.
Tee to a path outside `test-results/` if you need a copy.

### Documentation screenshot source

A new or replaced screenshot on the documentation site is generated from a named View Lab case.
Nothing on the site is hand-captured from a browser any more, because a curated frame has no producer and goes stale with nothing to say so.

A page declares an image slot by naming a case id.
The generator fills the slot, and both halves are gated, so neither can move without the other.

```sh
node scripts/docs-screenshots.mjs plan   # what a run would rewrite, without starting a browser
npm run docs:screenshots                 # render, encode what changed, update the map
npm run docs:screenshots:check           # re-render, and compare every committed frame against it
```

Three files make up the mechanism.

- `docs/_data/screenshots.json` is the committed map.
  It carries a provenance header and one entry per case, each with the alternative text the site publishes and the SHA-256 of the source frame the committed image was encoded from.
  That digest is provenance and only provenance: it records WHICH render produced the committed asset, and it moves only when a frame is actually rewritten.
  Nothing re-derives it, and nothing can.
  The renderer is not byte-deterministic, so a fresh render of the same case yields a different source PNG and therefore a different digest while showing the identical view.
  `docs:screenshots:check` compares pixels, not digests.
  `tests/docs-screenshot-map.test.js` checks the digest's shape and uniqueness, which is all that can be checked without rendering.
  The asset path is derived from the case id and never stored, so there is only ever one name for a frame.
- `docs/_includes/screenshot.html` is the slot.
  Write `{% raw %}{% include screenshot.html case="manager-recipe-edit-normal" %}{% endraw %}` on a page, optionally with `alt` to override the map's text or `caption` to add a visible one.
- `docs/img/screenshots/lab/` holds the generated images, one per mapped case.

The generated set has a directory of its own, and that is load-bearing rather than tidiness.
`docs/img/screenshots/` still holds a hand-curated frame that predates the generator, five case ids share the `fabricate-` prefix with it, and mixed together the only available test for "did the generator produce this" would be "is it in the map".
That reduces the reverse gate to the map restating itself.
`tests/docs-screenshots.test.js` owns the flat directory and `tests/docs-screenshot-map.test.js` owns `lab/`, and each says in its own comments which facts keep them apart.

What is left of that pre-existing population stays exactly as it is.
It remains valid documentation evidence and is not migrated, because retiring evidence that is still accurate buys nothing.
The rule applies to a new or replaced screenshot.
The population is also closed and may only shrink, and `tests/docs-screenshots.test.js` now enumerates what is in it and why no view case can reach it, so adding to it is a visible act rather than a silent one.

`npm run docs:screenshots` rewrites only the frames whose view actually moved, and reports which ones it left alone.
Run it after any change that alters one of the mapped views, and read what it reports before committing.
Then run `npm run docs:screenshots:check` to confirm every committed frame still matches a fresh render.
Both verbs decide with the same comparison, so a `check` failure means the same thing a `generate` rewrite would have.

That comparison is perceptual rather than byte-equal, and the reason is measured rather than assumed.
This renderer is not byte-deterministic: two clean renders of the identical set of mapped cases differ in a handful of frames, and the differing set moves between runs rather than settling, so it is per-run timing and not a property of any case.
Byte equality would therefore report roughly a tenth of the set as changed on every run forever, which is the churn the selective rewrite exists to prevent.

So a frame is compared like this.
The fresh render is encoded with the same `cwebp` settings the committed asset uses, and the two WebP files are compared byte for byte.
Identical means unchanged, and that is the fast path.
Only on a mismatch are both decoded with `dwebp -ppm` and compared pixel by pixel.
Comparing WebP against WebP keeps both sides under identical encoder treatment, so nothing but a genuine render difference survives.
Comparing a fresh PNG against the committed WebP would fold the encoder's own preprocessing into every measurement.

The tolerance has two rules, because a difference can be loud or it can be broad, and this renderer's noise is neither.

The first rule is amplitude, and it was derived from the measurement rather than chosen.
Four full renders of the forty-six mapped cases give six pairings, which is 276 frame comparisons.
Nineteen of those frame pairs differed at all.
The worst carried 2116 differing pixels, and the largest per-channel difference any pair reached anywhere was sixteen levels, on three pixels.
Not one noise pixel reached twenty-four, so the budget is zero: one pixel differing by twenty-four levels or more is a changed view.
The other side was measured the same way.
Changing one character of one recipe name in the View Lab world fixture, between two letters of equal advance width so nothing reflowed, put forty-seven pixels past twenty-four levels in the smallest of the three places that name appears on screen, reaching sixty levels.
So the threshold sits eight levels above a noise population that never reaches it and well below the weakest real signal, and every scrap of margin the rule has is in amplitude rather than in a pixel budget.

The second rule is area: more than five percent of a frame differing at all, at any amplitude, is a changed view.
Amplitude alone cannot see a shallow change that covers a lot of frame, and that is not a hypothetical shape.
Lightening every pixel of a real committed frame by twenty-three levels puts no pixel past twenty-four, and was reported unchanged.
That is a Fabricate colour token changing across a panel, which is the sort of change documentation exists to show.
The worst noise measured touched 2116 pixels of a 1280x860 frame, which is 0.19% of it, so five percent sits about twenty-six times above the measurement.

What still passes is a difference under twenty-four levels on every pixel AND under five percent of the frame: a subtle recolour of something small.
That is the residual cost of a tolerance wide enough to absorb this renderer's jitter at all.
The cost runs the other way too.
A libwebp release that changes `-near_lossless` preprocessing would move many pixels a little, trip the area rule, and rewrite the set once with no visual change to review.

`tests/docs-screenshot-frames.test.js` holds every one of these numbers against committed fixtures, and its header records where they came from and which of them are synthesized.
Do not widen any of them without repeating that measurement.
A tolerance that cannot separate renderer jitter from a changed character is not a tolerance, it is a blindfold.

Generation fails closed.
Without the harvested Foundry chrome it aborts naming the harvest command, and without `cwebp` and `dwebp` on `PATH` it aborts naming libwebp.
The decoder is required even by a run that encodes nothing, because without it the only available comparison is byte equality.
This renderer's own jitter fails byte equality.
A case the renderer failed on this run is refused even when an earlier run left a frame for it on disk, because the renderer accumulates output and republishing that frame would ship an older commit's picture as current documentation.
A run whose renderer died before it produced anything is refused whole, on the modification time of the manifest rather than on its contents: the renderer writes that file last, so a throw before its render loop leaves an earlier run's manifest in place, and every frame in it agrees with its own recorded head by construction.
Without that, a `check` could report that every committed frame matches a fresh render having rendered nothing.
A run that refused any case leaves the provenance header alone, because stamping it would certify frames that run never rendered.

There is no CI job that regenerates any of this.
Generation needs the harvested chrome, which never leaves your machine, so CI builds and deploys what is committed.

A Foundry chrome rotation or a Playwright resolution change rewrites the whole set with no visual change to review.
The map's provenance header makes that identifiable, and such a rewrite lands as its own commit, separate from any content change.

## Tutorial videos (`scripts/tutorials/`)

Each tutorial is one episode module, such as `craft-first-item.mjs`, holding its captions, its cards and the journey it drives.
Capture needs the harvested chrome (`npm run viewlab:chrome:harvest`) and no Docker, and composing needs a few Python packages, local tools and not repository dependencies:

```sh
pip install -r scripts/tutorials/requirements.txt
node scripts/tutorials/capture.mjs craft-first-item
python scripts/tutorials/compose.py tmp/tutorials/craft-first-item tmp/out/craft-first-item.mp4
```

`capture.mjs` drives the View Lab's tutorial world (`world=tutorial`, in `tests/view-lab/demo/tutorialWorld.js`, `tutorialDepth.js` and `tutorialWorkshop.js`) and writes window stills, the lettering and a timeline.
That world is separate from the hero GIF's, so a tutorial never changes the GIF.
`compose.py` animates the stills at 1080p and 30 fps, adding the cursor, clicks, camera moves and captions, then adds the logo sting and the music.
Captions sit in a band above the app window, so they never cover it.
The sting is in `scripts/tutorials/media/`.
The music is licensed and never committed, so put your own copy beside it, named `the-last-dragon.mp3`; `--sting` and `--music` try others.
The capture stops when anything the episode clicks, or any menu that opens, is outside the framed part of the window, so nothing a caption mentions happens out of sight.
After a change of wording alone, `capture.mjs <episode> --lettering` redraws the captions and cards over the stills already there.
A title names the feature in general terms, and the subtitle names the example.
`--sting-cut full` plays the whole sting instead of the short cut, and `--preview` encodes fast for checking.
Finished videos are never committed.

The View Lab has no map, so the canvas episodes (those with a `world`) are filmed in the smoke harness's throwaway Foundry.
Draw their maps, start it with `npm run build` and `npm run test:foundry:up`, and give its address:

```sh
python scripts/tutorials/maps.py
node scripts/tutorials/capture.mjs craft-and-gather-on-the-map --foundry http://localhost:30000
```

Capturing one deletes that world's scenes, actors, items, journals and folders, replaces its Fabricate settings and adds a player.
It therefore refuses any world but the smoke harness's `fabricate-smoke-ci`.
The map is drawn on the graphics card through Direct3D 11, so these two episodes film on Windows only.
