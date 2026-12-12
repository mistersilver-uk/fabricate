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
  seedWorldScope,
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
  resetPackages,
  returnToSetup,
  setupKnowsModule,
} from '../worldLifecycle.mjs';

const MODULE = fixture.module;
const INSTALL_WORLD = fixture.installWorld;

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

/** Publish one edition from the authoring world's Publish modal and read the ZIP back. */
async function publishEdition(page, made, edition) {
  const download = await publishThroughModal(page, {
    fields: moduleFields(MODULE.versions[edition]),
    versions: exportVersions(made, edition),
    selected: Object.values(made.systemIds),
  });
  assert.equal(download.filename, `${MODULE.id}-${MODULE.versions[edition]}.zip`);
  return { ...download, ...readBundle(download.bytes) };
}

/** Part 1: seed the fixture, publish it twice at one version, then twice more as it is edited. */
async function publishVersions(page, made) {
  const first = await publishEdition(page, made, 'first');
  const again = await publishEdition(page, made, 'first');
  assert.deepEqual(again.packIds, first.packIds, 'a re-publish must keep every pack and its _ids');
  assert.deepEqual(
    Object.keys(again.packIds),
    Object.keys(first.packIds),
    'a re-publish kept other packs'
  );
  await applyPublishEdit(page, made, fixture.edits.second);
  const second = await publishEdition(page, made, 'second');
  await applyPublishEdit(page, made, fixture.edits.third);
  const third = await publishEdition(page, made, 'third');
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
  extractModuleZip(bundles.first.bytes);
  await resetPackages(page, env);
  assert.ok(await setupKnowsModule(page, MODULE.id), 'Setup did not see the unzipped module');
  const [{ id: systemId }] = bundles.first.moduleManifest.relationships.systems;
  await createWorld(page, { ...env, id: INSTALL_WORLD.id, title: INSTALL_WORLD.title, systemId });
  await joinCreatedWorld(page);
  await enableModules(page, ['fabricate']);
  await page.waitForFunction(() => game.fabricate?.ready === true, null, { timeout: 60_000 });
  await seedWorldScope(page);
  await enableModules(page, [MODULE.id]);
  const statuses = Object.fromEntries(Object.values(made.systemIds).map((id) => [id, 'install']));
  const summary = await loadAndInstall(page, statuses);
  const module = summary.modules[MODULE.id];
  assert.equal(module?.outcome, 'completed');
  for (const id of Object.values(made.systemIds))
    assert.equal(module.systems[id].result, 'installed');
  assertInstalledMatches(await readInstalledWorld(page, MODULE.id), bundles.first, 'first install');
  return env;
}

/** Part 3: a reload at the same version neither prompts nor writes. */
async function assertQuietReload(page, bundle) {
  const before = await readInstalledWorld(page, MODULE.id);
  await reloadIntoWorld(page);
  await awaitPublicationsApi(page);
  const summary = await awaitRunSummary(page);
  assert.equal(await promptIsOpen(page), false, 'a quiet reload showed the install prompt');
  assert.equal(summary.packWrites, 0, 'a quiet reload wrote pack documents');
  assert.equal(summary.recordWrites, 0, 'a quiet reload wrote the Installation Record');
  const after = await readInstalledWorld(page, MODULE.id);
  assert.deepEqual(Object.keys(after.systems), Object.keys(before.systems));
  assert.deepEqual(after.installed, before.installed, 'a quiet reload changed the record');
  assertInstalledMatches(after, bundle, 'quiet reload');
}

/** Unzip `bundle` over what is on disk, with no world active, and launch the install world. */
async function updateByManualUnzip(ctx, env, bundle) {
  const { page } = ctx;
  await returnToSetup(page, env);
  extractModuleZip(bundle.bytes);
  await resetPackages(page, env);
  await launchAndJoin(page, { ...env, worldId: INSTALL_WORLD.id });
}

/** Part 4: the second version raises one system, so only that system updates. */
async function installSecondVersion(ctx, env, bundles, made) {
  const { page } = ctx;
  const [alpha, beta] = [made.systemIds.alpha, made.systemIds.beta];
  await editSystemLocally(page, beta, { description: fixture.localEdit.description });
  const before = (await readInstalledWorld(page, MODULE.id)).installed[MODULE.id];
  await updateByManualUnzip(ctx, env, bundles.second);
  const summary = await loadAndInstall(page, { [alpha]: 'update', [beta]: 'current' });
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

/** Part 5: the third version moves a shared component's Item, and both systems update. */
async function installThirdVersion(ctx, env, bundles, made) {
  const { page } = ctx;
  const [alpha, beta] = [made.systemIds.alpha, made.systemIds.beta];
  const stale = (await readInstalledWorld(page, MODULE.id)).packs;
  await updateByManualUnzip(ctx, env, bundles.third);
  const summary = await loadAndInstall(page, { [alpha]: 'update', [beta]: 'update' });
  assert.ok(summary.packWrites > 0, 'the packs were not reconciled with the third bundle');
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

/** Part 6: Repair restores a damaged pack to exactly the bundled ids. */
async function repairDamagedPack(page, bundle) {
  const packName = Object.keys(bundle.packIds).find((name) => name !== 'shared-items');
  const collection = `${MODULE.id}.${packName}`;
  await damagePack(page, { collection, deleteId: bundle.packIds[packName][0] });
  const damaged = (await readInstalledWorld(page, MODULE.id)).packs;
  assert.notDeepEqual(damaged[packName], bundle.packIds[packName], 'the pack was not damaged');
  await pressRepairMenu(page);
  const rows = await readPrompt(page);
  assert.ok(
    rows.length > 0 && rows.every((row) => row.status === 'update'),
    'Repair offered other rows'
  );
  await confirmPrompt(page);
  const repaired = (await readInstalledWorld(page, MODULE.id)).packs;
  assert.deepEqual(packIdDifferences(repaired, bundle.packIds), {}, 'Repair left the pack damaged');
}

/** Part 7: back in the authoring world, as the rest of the walk and its cleanup expect. */
async function returnToAuthoringWorld(ctx, env) {
  const { page } = ctx;
  if (getPathname(page.url()) !== '/setup') await returnToSetup(page, env);
  await launchAndJoin(page, { ...env, worldId: ctx.endpoint.WORLD_ID });
  await installNotificationHidingCss(page);
  await page.waitForFunction(() => game.fabricate?.ready === true, null, { timeout: 60_000 });
  await page.evaluate(() => {
    if (game.paused) game.togglePause(false);
  });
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
    let made = null;
    let step = 'publish-module-publish';
    const part = async (name, work) => {
      step = name;
      await work();
      results.steps.push({ step: name, passed: true });
    };
    try {
      made = await seedPublishFixture(page, fixture);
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
      if (made) await removePublishFixture(page, made, MODULE.id);
      results.steps.push({ step: 'publish-module-return', passed: true });
    } catch (error) {
      results.steps.push({ step: 'publish-module-return', passed: false, error: error.message });
      throw error;
    }
  },
};
