/**
 * `CraftingSystem.img`: a trimmed picture path, absence-preserving, carried through create, update,
 * export, import and copy.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { emptyCopyOptions } from '../helpers/worldEntityIndex.js';
import { destinationWorld } from '../helpers/worldScopeImportHarness.js';

const { normalizeSystem } = await import('../../src/systems/normalize/system.js');
const { buildExportPayload, prepareForImport } =
  await import('../../src/systems/CraftingSystemExporter.js');

const PICTURE = 'icons/svg/book.svg';
const BASE = { id: 'sys-a', name: 'A' };
const persistedSystem = (world, id) =>
  world.settings.get('craftingSystems').find((system) => system.id === id);

test('the normalizer keeps a picture trimmed and omits every blank or non-string value', () => {
  const cases = [
    [undefined, false],
    [null, false],
    ['', false],
    [' '.repeat(3), false],
    [42, false],
    [{ path: PICTURE }, false],
    [[PICTURE], false],
    [PICTURE, true],
    [`  ${PICTURE}\n`, true],
  ];
  for (const [value, kept] of cases) {
    const system = normalizeSystem({ ...BASE, img: value });
    assert.equal(Object.hasOwn(system, 'img'), kept, JSON.stringify(value));
    if (kept) assert.equal(system.img, PICTURE);
  }
});

test('a system that never had a picture loads and saves with no img key', () => {
  const once = normalizeSystem(BASE);
  assert.equal(Object.hasOwn(once, 'img'), false);
  assert.deepEqual(normalizeSystem(once), once);
});

test('update sets, keeps and clears the picture in the persisted record', async () => {
  const world = await destinationWorld({ systems: [] });
  await world.systemManager.createSystem({ ...BASE, img: PICTURE });
  assert.equal(persistedSystem(world, 'sys-a').img, PICTURE);

  await world.systemManager.updateSystem('sys-a', { description: 'unrelated edit' });
  assert.equal(persistedSystem(world, 'sys-a').img, PICTURE, 'an unrelated edit keeps it');

  await world.systemManager.updateSystem('sys-a', { img: '' });
  assert.equal(Object.hasOwn(persistedSystem(world, 'sys-a'), 'img'), false);
});

test('export then import round-trips the picture, and a copy import keeps it', () => {
  const system = normalizeSystem({ ...BASE, img: PICTURE });
  const payload = JSON.parse(JSON.stringify(buildExportPayload(system, [], '1.0.0')));
  assert.equal(payload.system.img, PICTURE);

  const kept = normalizeSystem(prepareForImport(structuredClone(payload), 'keep').system);
  assert.equal(kept.img, PICTURE);

  const copy = prepareForImport(structuredClone(payload), 'copy', emptyCopyOptions()).system;
  assert.equal(normalizeSystem(copy).img, PICTURE);
});

test('an overwrite import without a picture keeps the one already chosen, and one with it wins', async () => {
  const world = await destinationWorld({ systems: [] });
  await world.systemManager.createSystem({ ...BASE, img: PICTURE });
  const overwrite = (system) =>
    world.importer.importFromPackData(
      prepareForImport(
        JSON.parse(JSON.stringify(buildExportPayload(normalizeSystem(system), [], '1.0.0'))),
        'keep'
      ),
      { overwriteExisting: true }
    );
  await overwrite(BASE);
  assert.equal(persistedSystem(world, 'sys-a').img, PICTURE);
  await overwrite({ ...BASE, img: 'icons/svg/anvil.svg' });
  assert.equal(persistedSystem(world, 'sys-a').img, 'icons/svg/anvil.svg');
});

test('an imported picture is normalized like any other field, never trusted raw', () => {
  const payload = JSON.parse(
    JSON.stringify(buildExportPayload(normalizeSystem(BASE), [], '1.0.0'))
  );
  payload.system.img = { toString: 'x' };
  assert.equal(
    Object.hasOwn(normalizeSystem(prepareForImport(payload, 'keep').system), 'img'),
    false
  );
  payload.system.img = `  ${PICTURE}  `;
  assert.equal(normalizeSystem(prepareForImport(payload, 'keep').system).img, PICTURE);
});

test('the Manager projection carries the picture, and null when there is none', async () => {
  const { buildSelectedSystemViewData } =
    await import('../../src/ui/svelte/stores/adminSystemInspectorProjection.js');
  const project = (system) =>
    buildSelectedSystemViewData(normalizeSystem(system), [], [], [], [], []);
  assert.equal(project({ ...BASE, img: PICTURE }).img, PICTURE);
  assert.equal(project(BASE).img, null);
});
