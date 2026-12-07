/**
 * The View Lab resolves an Item a craft created on a lab actor by its uuid, as Foundry does
 * through the parent actor, so the public craft keeps the award it created.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryShim } from './view-lab/foundry/installFoundryShim.js';
import { createMinimalLabWorld } from './view-lab/foundry/minimalLabWorld.js';
import { buildLabActors } from './view-lab/world/labActors.js';
import { buildLabContent } from './view-lab/world/labContent.js';

const i18n = { localize: (key) => key, format: (key) => key };

describe('View Lab fromUuid for crafted items', () => {
  it('resolves an Item created on a lab actor through that actor', async (t) => {
    const actors = buildLabActors(buildLabContent());
    const world = createMinimalLabWorld({ i18n });
    world.actorList = actors;
    const shim = installFoundryShim(world);
    t.after(() => shim.restore());
    const crafter = actors[0];
    const [created] = await crafter.createEmbeddedDocuments('Item', [
      { name: 'Horseshoe', img: null, system: { quantity: 4 } },
    ]);
    const resolved = await globalThis.fromUuid(created.uuid);
    assert.ok(resolved === created, 'the created item resolves to itself');
    assert.ok((await globalThis.fromUuid(`${crafter.uuid}.Item.missing`)) === null);
  });
});
