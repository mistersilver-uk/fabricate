/**
 * Phase D0's publish-module walk, full profile only: two crafting systems are published as a
 * module from the authoring world in three versions, then installed, reloaded, updated twice and
 * repaired in a clean world of the same game system, and the walk returns to the authoring world.
 * Each part records its own step; a failure still returns the page to the authoring world.
 */

import assert from 'node:assert/strict';

import fixture from '../../../tests/foundry-smoke/fixtures/publish-module.json' with { type: 'json' };
import { getPathname } from '../../lib/foundryBrowserBoot.js';
import { installNotificationHidingCss } from '../pageOps/pageLifecycle.mjs';
import {
  applyPublishEdit,
  emptyPublishFixture,
  removePublishFixture,
  seedPublishFixture,
} from '../pageOps/publishModuleFixture.mjs';
import {
  awaitRunSummary,
  confirmPrompt,
  damagePack,
  editSystemLocally,
  pressRepairMenu,
  promptIsOpen,
  readInstalledWorld,
  readPrompt,
} from '../pageOps/publishModuleInstall.mjs';
import { publishThroughModal } from '../pageOps/publishModuleModal.mjs';
import { packIdDifferences, payloadOf, projectEnvelope, readBundle } from '../publishBundle.mjs';
import {
  createWorld,
  enableModules,
  extractModuleZip,
  joinCreatedWorld,
  launchAndJoin,
  reloadIntoWorld,
  replaceModuleFolder,
  resetPackages,
  returnToSetup,
  setupKnowsModule,
} from '../worldLifecycle.mjs';

const MODULE = fixture.module;
const INSTALL_WORLD = fixture.installWorld;
const SHARED_PACK = 'shared-items';

/**
 * How a new version reaches `Data/modules`. `faithful` is Foundry's own package update, which
 * removes the module folder before extracting, so the packs arrive fresh and the reconcile writes
 * nothing. `manualUnzipOver` keeps the earlier version's LevelDB, which masks the new `.db`, so
 * Fabricate's reconcile must bring the packs level and writes documents.
 */
const UPDATE_VARIANTS = Object.freeze({
  faithful: { write: replaceModuleFolder, packWrites: (writes) => writes === 0 },
  manualUnzipOver: { write: extractModuleZip, packWrites: (writes) => writes > 0 },
});

const moduleFields = (version) => ({
  id: MODULE.id,
  title: MODULE.title,
  authors: MODULE.authors,
  description: MODULE.description,
  version,
});

/** The Export Version each system is published at in `edition` (`first`, `second` or `third`). */
function exportVersions(made, edition) {
  return Object.fromEntries(
    Object.entries(fixture.systems).map(([key, system]) => [
      made.systemIds[key],
      system.exportVersions[edition],
    ])
  );
}

/** Every pack the bundle carries holds documents, and the shared pack is there when `shared`. */
function assertBundlePacks(bundle, { shared }, label) {
  const names = Object.keys(bundle.packIds);
  assert.ok(names.length > 0, `${label}: the bundle carries no pack`);
  for (const name of names) {
    assert.ok(bundle.packIds[name].length > 0, `${label}: pack ${name} holds no document`);
  }
  assert.equal(names.includes(SHARED_PACK), shared, `${label}: the shared pack presence`);
}

/** Publish one edition from the authoring world's Publish modal and read the ZIP back. */
async function publishEdition(page, made, edition) {
  const typed = exportVersions(made, edition);
  const download = await publishThroughModal(page, {
    fields: moduleFields(MODULE.versions[edition]),
    versions: typed,
    selected: Object.values(made.systemIds),
  });
  assert.equal(download.filename, `${MODULE.id}-${MODULE.versions[edition]}.zip`);
  assert.ok(
    download.footerStatus.includes(download.filename),
    `${edition}: the footer names the file Download saves`
  );
  const bundle = { ...download, ...readBundle(download.bytes) };
  assert.equal(
    bundle.moduleManifest.version,
    MODULE.versions[edition],
    `${edition}: module version`
  );
  assert.deepEqual(
    Object.fromEntries(
      bundle.publication.systems.map(({ systemId, exportVersion }) => [systemId, exportVersion])
    ),
    typed,
    `${edition}: the shipped Export Versions are not the typed ones`
  );
  return bundle;
}

/** Part 1: seed the fixture, publish it twice at one version, then twice more as it is edited. */
async function publishVersions(page, made) {
  const first = await publishEdition(page, made, 'first');
  assertBundlePacks(first, { shared: false }, 'first');
  const again = await publishEdition(page, made, 'first');
  assert.deepEqual(again.packIds, first.packIds, 'a re-publish must keep every pack and its _ids');
  await applyPublishEdit(page, made, fixture.edits.second);
  const second = await publishEdition(page, made, 'second');
  assertBundlePacks(second, { shared: false }, 'second');
  await applyPublishEdit(page, made, fixture.edits.third);
  const third = await publishEdition(page, made, 'third');
  assertBundlePacks(third, { shared: true }, 'third');
  return { first, second, third };
}

/** Wait for the loaded world's publication surface. */
async function awaitPublicationsApi(page) {
  await page.waitForFunction(() => globalThis.game?.fabricate?.api?.publications, null, {
    timeout: 60_000,
  });
}

/** The systems of the published `bundle` match what the world holds, by projection and by link. */
function assertInstalledMatches(installed, bundle, label) {
  for (const { systemId } of bundle.publication.systems) {
    const have = installed.systems[systemId];
    assert.ok(have, `${label}: system ${systemId} is not installed`);
    assert.deepEqual(
      projectEnvelope(have.envelope),
      projectEnvelope(payloadOf(bundle, systemId)),
      `${label}: system ${systemId} differs from the published payload`
    );
    const unresolved = have.links.filter((link) => !link.resolves).map((link) => link.uuid);
    assert.deepEqual(unresolved, [], `${label}: item links that do not resolve`);
  }
  assert.ok(Object.keys(installed.packs).length > 0, `${label}: the world holds no module pack`);
  assert.deepEqual(
    packIdDifferences(installed.packs, bundle.packIds),
    {},
    `${label}: pack ids differ from the bundle`
  );
}

/** The prompt's rows as `{ systemId: status }`. */
async function promptStatuses(page) {
  const rows = await readPrompt(page);
  return Object.fromEntries(rows.map((row) => [row.systemId, row.status]));
}

/** Load the world, answer its install prompt with Install, and answer the settled run summary. */
async function loadAndInstall(page, expected) {
  await awaitPublicationsApi(page);
  const run = awaitRunSummary(page);
  assert.deepEqual(await promptStatuses(page), expected, 'the install prompt lists other statuses');
  await confirmPrompt(page);
  return await run;
}

/** Part 2: the module on disk, a clean world of the same game system, and the first install. */
async function installFirstVersion(ctx, bundles, made) {
  const { page } = ctx;
  const env = { foundryUrl: ctx.endpoint.FOUNDRY_URL, adminKey: ctx.endpoint.ADMIN_KEY };
  await returnToSetup(page, env);
  replaceModuleFolder(bundles.first.bytes);
  await resetPackages(page, env);
  assert.ok(await setupKnowsModule(page, MODULE.id), 'Setup did not see the unzipped module');
  const [{ id: systemId }] = bundles.first.moduleManifest.relationships.systems;
  await createWorld(page, { ...env, id: INSTALL_WORLD.id, title: INSTALL_WORLD.title, systemId });
  await joinCreatedWorld(page);
  await enableModules(page, ['fabricate']);
  await page.waitForFunction(() => game.fabricate?.ready === true, null, { timeout: 60_000 });
  await enableModules(page, [MODULE.id]);
  const statuses = Object.fromEntries(Object.values(made.systemIds).map((id) => [id, 'install']));
  const summary = await loadAndInstall(page, statuses);
  const module = summary.modules[MODULE.id];
  assert.equal(module?.outcome, 'completed');
  for (const id of Object.values(made.systemIds))
    assert.equal(module.systems[id].result, 'installed');
  const installed = await readInstalledWorld(page, MODULE.id);
  assertInstalledMatches(installed, bundles.first, 'first install');
  assertWorldScopeInstalled(installed, bundles.first, 'first install');
  return env;
}

/**
 * The fresh world's install wrote each shipped system's world-scope entities without any prior
 * write to the scope stores: every component, essence and tool scope the bundle ships records for
 * is seeded and holds them.
 */
function assertWorldScopeInstalled(installed, bundle, label) {
  for (const [entityType, scope] of Object.entries(installed.scopes)) {
    const shipped = new Set(
      bundle.publication.systems.flatMap(({ payload }) =>
        (payload[`${entityType}Scope`]?.entities ?? []).map((entity) => entity.id)
      )
    );
    if (shipped.size === 0) continue;
    assert.equal(scope.seeded, true, `${label}: the ${entityType} scope was not seeded`);
    const held = new Set(scope.entityIds);
    const absent = [...shipped].filter((id) => !held.has(id));
    assert.deepEqual(absent, [], `${label}: ${entityType} world-scope entities not installed`);
  }
  assert.ok(installed.scopes.component.entityIds.length > 0, `${label}: no component entity`);
}

/** Part 3: a reload at the same version evaluates the module, finds it current, and writes nothing. */
async function assertQuietReload(page, bundle) {
  const before = await readInstalledWorld(page, MODULE.id);
  await reloadIntoWorld(page);
  await awaitPublicationsApi(page);
  const summary = await awaitRunSummary(page);
  assert.equal(await promptIsOpen(page), false, 'a quiet reload showed the install prompt');
  const evaluated = summary.modules[MODULE.id];
  assert.equal(evaluated?.outcome, 'nothingToOffer', 'a quiet reload did not evaluate the module');
  const statuses = Object.values(evaluated.systems).map((system) => system.status);
  assert.ok(statuses.length > 0, 'a quiet reload evaluated no system');
  assert.ok(
    statuses.every((status) => status === 'current'),
    `a quiet reload found systems that are not current: ${statuses.join(', ')}`
  );
  assert.equal(summary.packWrites, 0, 'a quiet reload wrote pack documents');
  assert.equal(summary.recordWrites, 0, 'a quiet reload wrote the Installation Record');
  const after = await readInstalledWorld(page, MODULE.id);
  assert.deepEqual(Object.keys(after.systems), Object.keys(before.systems));
  assert.deepEqual(after.installed, before.installed, 'a quiet reload changed the record');
  assertInstalledMatches(after, bundle, 'quiet reload');
}

/** Put `bundle` on disk by `variant`, with no world active, and launch the install world. */
async function updateOnDisk(ctx, env, bundle, variant) {
  const { page } = ctx;
  await returnToSetup(page, env);
  UPDATE_VARIANTS[variant].write(bundle.bytes);
  await resetPackages(page, env);
  await launchAndJoin(page, { ...env, worldId: INSTALL_WORLD.id });
}

/** The run's pack writes are what `variant` leaves for the reconcile to do. */
function assertPackWrites(summary, variant) {
  assert.ok(
    UPDATE_VARIANTS[variant].packWrites(summary.packWrites),
    `${variant}: unexpected pack writes ${summary.packWrites}`
  );
}

/**
 * Part 4: the second version arrives by a faithful update and raises one system, so only that
 * system updates and the packs equal the second bundle without the reconcile writing.
 */
async function installSecondVersion(ctx, env, bundles, made) {
  const { page } = ctx;
  const [alpha, beta] = [made.systemIds.alpha, made.systemIds.beta];
  await editSystemLocally(page, beta, { description: fixture.localEdit.description });
  const before = (await readInstalledWorld(page, MODULE.id)).installed[MODULE.id];
  await updateOnDisk(ctx, env, bundles.second, 'faithful');
  const summary = await loadAndInstall(page, { [alpha]: 'update', [beta]: 'current' });
  assertPackWrites(summary, 'faithful');
  assert.equal(summary.modules[MODULE.id].systems[alpha].result, 'installed');
  assert.equal(
    summary.modules[MODULE.id].systems[beta].result,
    null,
    'the current system was imported'
  );
  const installed = await readInstalledWorld(page, MODULE.id);
  const { changedComponent } = fixture.edits.second;
  const component = installed.systems[alpha].envelope.system.components.find(
    (candidate) => candidate.name === changedComponent.name
  );
  assert.equal(
    component?.description,
    changedComponent.description,
    'the changed definition did not arrive'
  );
  assert.equal(installed.systems[alpha].exportVersion, fixture.systems.alpha.exportVersions.second);
  const record = installed.installed[MODULE.id].systems;
  assert.ok(
    record[alpha].installedAt > before.systems[alpha].installedAt,
    'alpha was not reinstalled'
  );
  assert.equal(record[beta].installedAt, before.systems[beta].installedAt, 'beta was reinstalled');
  assert.equal(
    installed.systems[beta].description,
    fixture.localEdit.description,
    'the local edit was lost'
  );
  assert.deepEqual(
    packIdDifferences(installed.packs, bundles.second.packIds),
    {},
    'the packs differ from the second bundle'
  );
}

/**
 * Part 5: the third version arrives by a manual unzip over the second and moves a shared
 * component's Item, so both systems update and the reconcile brings the stale packs level.
 */
async function installThirdVersion(ctx, env, bundles, made) {
  const { page } = ctx;
  const [alpha, beta] = [made.systemIds.alpha, made.systemIds.beta];
  const stale = (await readInstalledWorld(page, MODULE.id)).packs;
  await updateOnDisk(ctx, env, bundles.third, 'manualUnzipOver');
  const summary = await loadAndInstall(page, { [alpha]: 'update', [beta]: 'update' });
  assertPackWrites(summary, 'manualUnzipOver');
  assert.notDeepEqual(stale, bundles.third.packIds, 'the third version changed no pack');
  const installed = await readInstalledWorld(page, MODULE.id);
  assertInstalledMatches(installed, bundles.third, 'third install');
  const { sharedComponent } = fixture.edits.third;
  const entity = installed.entities.find((candidate) => candidate.name === sharedComponent.name);
  assert.match(
    entity?.originItemUuid ?? '',
    /^Compendium\.[^.]+\.shared-items\./,
    'the entity was not moved'
  );
  assert.ok(
    (entity?.aliasItemUuids ?? []).some((uuid) => !uuid.includes('.shared-items.')),
    'the moved component kept no alias for its earlier UUID'
  );
  return bundles.third;
}

/**
 * Wait until the Installation Record shows every one of `systemIds` reinstalled after `before`,
 * the observable end of a Repair run, which answers no summary to the page.
 */
async function awaitReinstalled(page, before, systemIds) {
  await page.waitForFunction(
    ({ moduleId, before, systemIds }) => {
      const record = game.settings.get('fabricate', 'installedPublications')?.[moduleId];
      return systemIds.every((id) => {
        const entry = record?.systems?.[id];
        return entry?.status === 'installed' && entry.installedAt > (before[id] ?? 0);
      });
    },
    { moduleId: MODULE.id, before, systemIds },
    { timeout: 120_000 }
  );
}

/** Part 6: Repair restores a damaged pack to exactly the bundled ids. */
async function repairDamagedPack(page, bundle) {
  const packName = Object.keys(bundle.packIds).find((name) => name !== SHARED_PACK);
  const collection = `${MODULE.id}.${packName}`;
  await damagePack(page, { collection, deleteId: bundle.packIds[packName][0] });
  const damaged = (await readInstalledWorld(page, MODULE.id)).packs;
  assert.notDeepEqual(damaged[packName], bundle.packIds[packName], 'the pack was not damaged');
  const record = (await readInstalledWorld(page, MODULE.id)).installed[MODULE.id].systems;
  const before = Object.fromEntries(
    Object.entries(record).map(([id, entry]) => [id, entry.installedAt ?? 0])
  );
  await pressRepairMenu(page);
  const rows = await readPrompt(page);
  assert.ok(
    rows.length > 0 && rows.every((row) => row.status === 'update'),
    'Repair offered other rows'
  );
  await confirmPrompt(page);
  await awaitReinstalled(
    page,
    before,
    rows.map((row) => row.systemId)
  );
  const repaired = (await readInstalledWorld(page, MODULE.id)).packs;
  assert.deepEqual(packIdDifferences(repaired, bundle.packIds), {}, 'Repair left the pack damaged');
}

/** Whether the page is in the running world `worldId`. */
async function inWorld(page, worldId) {
  if (getPathname(page.url()) !== '/game') return false;
  return await page.evaluate((id) => globalThis.game?.world?.id === id, worldId).catch(() => false);
}

/**
 * Part 7: back in the authoring world, as the rest of the walk and its cleanup expect; a walk that
 * never left it is not relaunched.
 */
async function returnToAuthoringWorld(ctx, env) {
  const { page } = ctx;
  if (!(await inWorld(page, ctx.endpoint.WORLD_ID))) {
    if (getPathname(page.url()) !== '/setup') await returnToSetup(page, env);
    await launchAndJoin(page, { ...env, worldId: ctx.endpoint.WORLD_ID });
  }
  await installNotificationHidingCss(page);
  await page.waitForFunction(() => game.fabricate?.ready === true, null, { timeout: 60_000 });
  await page.evaluate(() => {
    if (game.paused) game.togglePause(false);
  });
}

/**
 * Hand the fixture's systems, Items and recipes to the walk's cleanup, which deletes them in
 * phase F should this scenario's own removal not run.
 */
function registerForCleanup(cleanup, made) {
  if (!cleanup) return;
  cleanup.executionSystemIds = [
    ...(cleanup.executionSystemIds ?? []),
    ...Object.values(made.systemIds),
  ];
  cleanup.executionItemIds = [...(cleanup.executionItemIds ?? []), ...made.createdItemIds];
  cleanup.recipeIds = [...(cleanup.recipeIds ?? []), ...made.recipeIds];
}

export default {
  id: 'd0-publish-module',
  phase: 'phase-D0',
  section: null,
  publishes: [],
  consumes: [],
  async run(ctx) {
    const { page, results } = ctx;
    if (!ctx.profile.RUN_FULL_ONLY_BEHAVIORS) {
      results.steps.push({ step: 'publish-module', passed: true, skipped: true });
      return;
    }
    process.stdout.write('Phase D0: publishing a module and installing it in a clean world...\n');
    const env = { foundryUrl: ctx.endpoint.FOUNDRY_URL, adminKey: ctx.endpoint.ADMIN_KEY };
    const made = emptyPublishFixture();
    let step = 'publish-module-publish';
    const part = async (name, work) => {
      step = name;
      await work();
      results.steps.push({ step: name, passed: true });
    };
    try {
      try {
        await seedPublishFixture(page, fixture, made);
      } finally {
        registerForCleanup(ctx.shared?.cleanup, made);
      }
      let bundles = null;
      await part('publish-module-publish', async () => {
        bundles = await publishVersions(page, made);
      });
      await part('publish-module-install', () => installFirstVersion(ctx, bundles, made));
      await part('publish-module-quiet-reload', () => assertQuietReload(page, bundles.first));
      await part('publish-module-update', () => installSecondVersion(ctx, env, bundles, made));
      await part('publish-module-moved-pack', () => installThirdVersion(ctx, env, bundles, made));
      await part('publish-module-repair', () => repairDamagedPack(page, bundles.third));
    } catch (error) {
      results.steps.push({ step, passed: false, error: error.message });
    }
    try {
      await returnToAuthoringWorld(ctx, env);
      results.steps.push({ step: 'publish-module-return', passed: true });
    } catch (error) {
      results.steps.push({ step: 'publish-module-return', passed: false, error: error.message });
      throw error;
    } finally {
      await removePublishFixture(page, made, MODULE.id, ctx.endpoint.WORLD_ID).catch((error) => {
        process.stderr.write(
          `Phase D0: the publish-module fixture was not removed: ${error.message}\n`
        );
      });
    }
  },
};
