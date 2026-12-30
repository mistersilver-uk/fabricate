/** A bulk salvage row reports a roll only when something was rolled. */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { BulkSalvageService } from '../src/systems/BulkSalvageService.js';

import {
  bulkComponent,
  bulkSystem,
  bulkTarget,
  craftingSystemLookup,
} from './helpers/bulkSalvageFixtures.js';

async function rollValueOf(result) {
  const service = new BulkSalvageService({
    salvage: async () => ({ success: true, results: [], ...result }),
    getCraftingSystem: craftingSystemLookup([bulkSystem({ components: [bulkComponent({})] })]),
    postChatMessage: async () => null,
  });
  const { items } = await service.run({ targets: [bulkTarget({})], interactive: false });
  assert.equal(items[0].outcome, 'succeeded');
  return items[0].rollValue;
}

it('reads a salvage that needed no roll as no roll, not a roll of 0', async () => {
  const salvageRun = { checkResult: { data: { total: null }, value: null } };
  assert.equal(await rollValueOf({ value: null, salvageRun }), null);
});

it('still reports a roll whose total is 0', async () => {
  const salvageRun = { checkResult: { data: { total: 0 }, value: 0 } };
  assert.equal(await rollValueOf({ value: 0, salvageRun }), 0);
});
