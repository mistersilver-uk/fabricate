/** The shared lab Ironworks loader and preview forge system keep the contract their callers rely on. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';

import { ironworksWorld } from './helpers/ironworksWorld.js';
import { forgeSystem } from './helpers/iterativePreviewWorld.js';
import { LAB_SYSTEM_IDS } from './view-lab/world/labContent.js';

describe('ironworksWorld', () => {
  it('normalizes the system library and keeps the persisted entry as stored', () => {
    const world = ironworksWorld({ library: 'noActions' });
    assert.deepEqual(world.system.iterative, normalizeIterativeLibrary(world.persisted.iterative));
    assert.notDeepEqual(world.system.iterative, world.persisted.iterative);
  });

  it('returns the content entry itself as persisted, and a separate normalized system', () => {
    const world = ironworksWorld();
    const entry = world.content.systems.find((system) => system.id === LAB_SYSTEM_IDS.IRONWORKS);
    assert.equal(world.persisted, entry);
    assert.notEqual(world.system, world.persisted);
  });

  it('seeds recipes only when asked, and returns only the recipes the system owns', () => {
    const plain = ironworksWorld();
    const seeded = ironworksWorld({ recipes: 'authoring' });
    assert.notDeepEqual(seeded.recipes, plain.recipes);
    assert.ok(seeded.recipes.length > 0);
    assert.ok(seeded.recipes.every((recipe) => recipe.craftingSystemId === seeded.persisted.id));
  });

  it('builds fresh content on every call', () => {
    const first = ironworksWorld();
    const second = ironworksWorld();
    assert.notEqual(first.content, second.content);
    first.persisted.name = 'Changed';
    assert.notEqual(second.persisted.name, 'Changed');
  });
});

describe('forgeSystem', () => {
  it('adds an optional key only when its value is given', () => {
    assert.equal(Object.hasOwn(forgeSystem({ modifiers: undefined }), 'modifiers'), false);
    assert.deepEqual(forgeSystem({ modifiers: [] }).modifiers, []);
  });
});
