/** The map tutorials empty the world they film in, so they must refuse any world but their own. */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { MAP_WORLDS, seedMapWorld, WORLD_ID } from '../scripts/tutorials/mapWorlds.mjs';

const TYPES = ['Scene', 'Actor', 'Item', 'JournalEntry', 'Folder'];

/** Run the seed against a stand-in Foundry, and report what it deleted before it stopped. */
async function seedInto(worldId) {
  const maps = mkdtempSync(join(tmpdir(), 'tutorial-maps-'));
  const deleted = [];
  try {
    writeFileSync(join(maps, MAP_WORLDS.village.map.file), 'map');
    const documents = TYPES.map((documentName) => [
      documentName,
      {
        documentName,
        deleteDocuments: async () => {
          deleted.push(documentName);
        },
      },
    ]);
    Object.assign(globalThis, Object.fromEntries(documents));
    // ratchet-exempt(lint): the seed runs in Foundry's page, where these classes are globals.
    globalThis.game = {
      world: { id: worldId },
      collections: new Map(TYPES.map((name) => [name, [{ id: 'mine' }]])),
      settings: {
        set: async () => {
          throw new Error('reached the settings');
        },
      },
    };
    const page = { evaluate: (run, input) => run(input) };
    await assert.rejects(seedMapWorld(page, 'village', maps), (error) => {
      deleted.reason = error.message;
      return true;
    });
    return deleted;
  } finally {
    for (const key of ['game', ...TYPES]) delete globalThis[key];
    rmSync(maps, { recursive: true });
  }
}

test('a world somebody plays in is refused before anything is deleted', async () => {
  const deleted = await seedInto('my-campaign');
  assert.deepEqual([...deleted], []);
  assert.match(deleted.reason, /refusing to clear the world "my-campaign"/);
});

test('the throwaway world is cleared', async () => {
  const deleted = await seedInto(WORLD_ID);
  assert.deepEqual([...deleted], TYPES);
  assert.equal(deleted.reason, 'reached the settings');
});
