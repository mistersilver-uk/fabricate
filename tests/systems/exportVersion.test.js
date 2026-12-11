/**
 * `CraftingSystem.exportVersion`: strict `MAJOR.MINOR.PATCH`, absence-preserving with no default,
 * and removed by an update that carries an invalid value.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { destinationWorld } from '../helpers/worldScopeImportHarness.js';

const { compareExportVersions, isExportVersion } = await import('../../src/utils/exportVersion.js');
const { normalizeSystem } = await import('../../src/systems/normalize/system.js');

const VALID = ['0.0.0', '1.0.0', '1.10.0', '10.20.30'];
const INVALID = [
  '1.0',
  'v1.0.0',
  '1.0.0-beta',
  '01.0.0',
  '1.00.0',
  ' 1.0.0',
  '1.0.0 ',
  '',
  100,
  null,
];

test('isExportVersion accepts strict MAJOR.MINOR.PATCH only', () => {
  for (const value of VALID) assert.equal(isExportVersion(value), true, String(value));
  for (const value of INVALID) assert.equal(isExportVersion(value), false, JSON.stringify(value));
});

test('the normalizer keeps a valid exportVersion verbatim', () => {
  for (const value of VALID) {
    const system = normalizeSystem({ id: 'sys-a', name: 'A', exportVersion: value });
    assert.equal(system.exportVersion, value);
  }
});

test('an absent or invalid exportVersion persists no key and mints no default', () => {
  assert.equal(Object.hasOwn(normalizeSystem({ id: 'sys-a', name: 'A' }), 'exportVersion'), false);
  for (const value of INVALID) {
    const system = normalizeSystem({ id: 'sys-a', name: 'A', exportVersion: value });
    assert.equal(Object.hasOwn(system, 'exportVersion'), false, JSON.stringify(value));
  }
});

function persistedSystem(world, id) {
  return world.settings.get('craftingSystems').find((system) => system.id === id);
}

test('updateSystem persists a valid exportVersion and removes the key on an invalid one', async () => {
  const world = await destinationWorld({ systems: [] });
  await world.systemManager.createSystem({ id: 'sys-a', name: 'A', exportVersion: '1.2.3' });
  assert.equal(persistedSystem(world, 'sys-a').exportVersion, '1.2.3');

  await world.systemManager.updateSystem('sys-a', { exportVersion: '1.3.0' });
  assert.equal(persistedSystem(world, 'sys-a').exportVersion, '1.3.0');

  await world.systemManager.updateSystem('sys-a', { description: 'unrelated edit' });
  assert.equal(
    persistedSystem(world, 'sys-a').exportVersion,
    '1.3.0',
    'an unrelated edit keeps it'
  );

  await world.systemManager.updateSystem('sys-a', { exportVersion: '1.4' });
  assert.equal(Object.hasOwn(persistedSystem(world, 'sys-a'), 'exportVersion'), false);
  assert.equal(Object.hasOwn(world.systemManager.getSystem('sys-a'), 'exportVersion'), false);
});

test('compareExportVersions orders MAJOR, then MINOR, then PATCH, numerically', () => {
  assert.equal(compareExportVersions('1.10.0', '1.9.0'), 1);
  assert.equal(compareExportVersions('1.9.9', '2.0.0'), -1);
  assert.equal(compareExportVersions('1.0.10', '1.0.9'), 1);
  assert.equal(compareExportVersions('1.2.3', '1.2.3'), 0);
});
