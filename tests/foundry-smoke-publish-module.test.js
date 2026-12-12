/**
 * The publish-module smoke scenario's host side (issue 2720): its profile gate, the ZIP read and
 * unzip it does between Foundry's pages, the envelope projection and pack-id comparison its
 * assertions rest on, and the setup script's wipe of what a run leaves on disk.
 */

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { resolveSmokeProfileFlags } from '../scripts/foundry-smoke/profile.mjs';
import {
  packIdDifferences,
  projectEnvelope,
  readBundle,
} from '../scripts/foundry-smoke/publishBundle.mjs';
import { SMOKE_SCENARIO_IDS } from '../scripts/foundry-smoke/registry.mjs';
import publishModule from '../scripts/foundry-smoke/scenarios/d0-publish-module.mjs';
import { extractModuleZip } from '../scripts/foundry-smoke/worldLifecycle.mjs';
import { wipePublishModuleLeftovers } from '../scripts/lib/publishModuleLeftovers.js';
import { writeStoreZip } from '../src/publishing/zipWriter.js';

import fixture from './foundry-smoke/fixtures/publish-module.json' with { type: 'json' };

const MODULE_ID = fixture.module.id;

const documentLine = (id) => JSON.stringify({ _id: id, name: id, type: 'loot' });

/** A module archive as the Publish modal writes one, with two packs. */
function moduleZip(ids = { 'alpha-items': ['a1', 'a2'], 'shared-items': ['s1'] }) {
  const packs = Object.entries(ids).map(([name, docs]) => ({
    path: `${MODULE_ID}/packs/${name}.db`,
    text: docs.map(documentLine).join('\n'),
  }));
  return Buffer.from(
    writeStoreZip([
      { path: `${MODULE_ID}/module.json`, text: JSON.stringify({ id: MODULE_ID }) },
      { path: `${MODULE_ID}/publication.json`, text: JSON.stringify({ systems: [] }) },
      ...packs,
    ])
  );
}

test('the scenario skips itself outside the full profile and takes no page action', async () => {
  const steps = [];
  const page = new Proxy({}, { get: () => assert.fail('a skipped scenario touched the page') });
  await publishModule.run({
    page,
    results: { steps },
    profile: { RUN_FULL_ONLY_BEHAVIORS: false },
  });
  assert.deepEqual(steps, [{ step: 'publish-module', passed: true, skipped: true }]);
});

test('only the full profile runs full-only behaviours, so rc and ci keep their budget', () => {
  const flags = (profile) => resolveSmokeProfileFlags([], { FOUNDRY_SMOKE_PROFILE: profile });
  assert.equal(flags('full').RUN_FULL_ONLY_BEHAVIORS, true);
  for (const profile of ['rc', 'ci', 'screenshots']) {
    assert.equal(flags(profile).RUN_FULL_ONLY_BEHAVIORS, false, profile);
  }
});

test('the scenario is a child of the D0 spine, just before the last section', () => {
  const ids = SMOKE_SCENARIO_IDS;
  assert.equal(ids.indexOf('d0-publish-module') + 1, ids.indexOf('iterative'));
});

test('readBundle reads the module folder, each pack and its sorted _ids', () => {
  const bundle = readBundle(moduleZip({ 'alpha-items': ['b', 'a'], 'shared-items': ['z'] }));
  assert.equal(bundle.moduleId, MODULE_ID);
  assert.deepEqual(bundle.packIds, { 'alpha-items': ['a', 'b'], 'shared-items': ['z'] });
  assert.deepEqual(bundle.publication, { systems: [] });
});

test('extractModuleZip writes over an earlier unzip and deletes nothing it left', () => {
  const modulesDir = mkdtempSync(join(tmpdir(), 'fabricate-smoke-modules-'));
  try {
    extractModuleZip(moduleZip({ 'alpha-items': ['a1'] }), modulesDir);
    const earlier = join(modulesDir, MODULE_ID, 'packs', 'old-items.db');
    writeFileSync(earlier, documentLine('old'));
    const written = extractModuleZip(moduleZip({ 'alpha-items': ['a1', 'a2'] }), modulesDir);
    assert.ok(written.includes(`${MODULE_ID}/module.json`));
    assert.ok(existsSync(earlier), 'a manual unzip leaves files the new archive lacks');
    const pack = readFileSync(join(modulesDir, MODULE_ID, 'packs', 'alpha-items.db'), 'utf8');
    assert.equal(pack.split('\n').length, 2);
  } finally {
    rmSync(modulesDir, { recursive: true, force: true });
  }
});

test('packIdDifferences names the missing and the stray ids per pack, and is empty when equal', () => {
  const expected = { 'alpha-items': ['a', 'b'], 'shared-items': ['s'] };
  assert.deepEqual(
    packIdDifferences({ 'alpha-items': ['a', 'b'], 'shared-items': ['s'] }, expected),
    {}
  );
  assert.deepEqual(packIdDifferences({ 'alpha-items': ['a', 'x'] }, expected), {
    'alpha-items': { missing: ['b'], stray: ['x'] },
    'shared-items': { missing: ['s'], stray: [] },
  });
});

test('projectEnvelope keeps what installing must reproduce and drops order and incidental fields', () => {
  const component = (id, extra = {}) => ({
    id,
    name: id,
    originItemUuid: `Compendium.m.p.Item.${id}`,
    registeredItemUuid: `Compendium.m.p.Item.${id}`,
    aliasItemUuids: [],
    description: 'ignored',
    ...extra,
  });
  const envelope = (components) => ({
    system: { name: 'S', components },
    recipes: [{ name: 'R2' }, { name: 'R1' }],
    componentScope: {
      entities: [{ id: 'e2' }, { id: 'e1' }],
      membership: [{ entityId: 'e1', systemId: 's' }],
    },
    travelConfig: {
      realms: [
        { id: 'r', name: 'Realm', sceneMappings: [{ sceneUuid: 'Scene.x' }], enabled: true },
      ],
    },
  });
  const left = projectEnvelope(
    envelope([component('b'), component('a', { aliasItemUuids: ['z', 'y'] })])
  );
  const right = projectEnvelope(
    envelope([component('a', { aliasItemUuids: ['y', 'z'] }), component('b')])
  );
  assert.deepEqual(left, right);
  assert.deepEqual(left.recipes, ['R1', 'R2']);
  assert.deepEqual(left.memberships, ['e1@s']);
  assert.deepEqual(left.realms[0].sceneMappings, [{ sceneUuid: 'Scene.x' }]);
});

test('the wipe removes the module and the install world a previous run left, and only those', () => {
  const dataDir = mkdtempSync(join(tmpdir(), 'fabricate-smoke-data-'));
  try {
    const module = join(dataDir, 'modules', MODULE_ID);
    const world = join(dataDir, 'worlds', fixture.installWorld.id);
    const other = join(dataDir, 'worlds', 'fabricate-smoke-ci');
    for (const folder of [module, world, other]) mkdirSync(folder, { recursive: true });
    assert.deepEqual(wipePublishModuleLeftovers(dataDir, fixture), [module, world]);
    assert.deepEqual(
      [existsSync(module), existsSync(world), existsSync(other)],
      [false, false, true]
    );
    assert.deepEqual(wipePublishModuleLeftovers(dataDir, fixture), []);
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});
