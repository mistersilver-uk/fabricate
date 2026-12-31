/** What a bulk salvage row reports: a roll only when one was made, and a failure's awards. */
import assert from 'node:assert/strict';
import { it } from 'node:test';

import { BulkSalvageService } from '../src/systems/BulkSalvageService.js';
import { BULK_SALVAGE_CHAT_KEYS } from '../src/ui/presenters/BulkSalvageChatCard.js';

import {
  bulkComponent,
  bulkSystem,
  bulkTarget,
  craftingSystemLookup,
  recordedSalvageResults,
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

it('tells the chat card whether a failed row still recovered something', async () => {
  const cardFor = async (results) => {
    const posted = [];
    const system = bulkSystem({ components: [bulkComponent({})] });
    const service = new BulkSalvageService({
      salvage: async () => ({ success: false, message: 'failed', check: {}, results }),
      getCraftingSystem: craftingSystemLookup([system]),
      localize: (key) => `[${key}]`,
      postChatMessage: async (message) => {
        posted.push(message);
      },
    });
    const { items } = await service.run({ targets: [bulkTarget({})], interactive: false });
    assert.equal(items[0].outcome, 'failed');
    assert.equal(posted.length, 1);
    return JSON.stringify(posted);
  };
  const copy = `[${BULK_SALVAGE_CHAT_KEYS.outcomeFailedRecovered}]`;
  assert.ok((await cardFor(recordedSalvageResults([{ name: 'Scrap', img: '' }]))).includes(copy));
  assert.ok(!(await cardFor([])).includes(copy));
});
