/**
 * A gathering chat card states the currency its run credited, from the run's credit effect, beside
 * the components it gathered: a run that only paid currency found something, so it never says it
 * found nothing. An opaque blind run's credit names nothing, so its card states none.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { buildGatheringChatContent } from '../src/ui/presenters/GatheringChatCard.js';

import {
  attempt,
  currencyWorld,
  GOLD,
  restoreCurrencyWorld,
} from './helpers/gatheringCurrencyWorld.js';

afterEach(restoreCurrencyWorld);

const NOTHING = 'FABRICATE.Chat.GatherNothing';
const credit = { resultId: 'r-gold', unit: 'gp', unitName: 'gp', amount: 25 };

/** The chat cards an attempt in `economy` posts. */
async function postedCards(economy) {
  const cards = [];
  const { create } = globalThis.ChatMessage;
  globalThis.ChatMessage.create = async (data) => {
    cards.push(data.content);
    return create(data);
  };
  const { run } = await attempt(economy);
  return { run, cards };
}

describe('a gathering chat card’s currency', () => {
  it('draws each credit as a gathered row, and says nothing was found only with none', () => {
    const paid = buildGatheringChatContent({ status: 'succeeded', currency: [credit] });
    assert.ok(paid.includes('data-reward-kind="currency"'), paid);
    assert.ok(paid.includes('25 gp'), paid);
    assert.ok(!paid.includes(NOTHING), 'a currency-only run found something');
    const empty = buildGatheringChatContent({ status: 'succeeded', currency: [] });
    assert.ok(empty.includes(NOTHING));
  });

  it('states the credit of a currency-only run, read from its credit effect', async () => {
    const { run, cards } = await postedCards(currencyWorld({ chat: true, results: [GOLD] }));
    assert.equal(run.status, 'succeeded');
    assert.equal(cards.length, 1);
    assert.ok(cards[0].includes('data-reward-kind="currency"'), cards[0]);
    assert.ok(!cards[0].includes(NOTHING), cards[0]);
  });

  it('states none on an opaque blind run, whose credit names nothing', async () => {
    const economy = currencyWorld({ chat: true, results: [GOLD], selectionMode: 'blind' });
    const { cards } = await postedCards(economy);
    assert.equal(cards.length, 1);
    assert.ok(!cards[0].includes('data-reward-kind="currency"'), cards[0]);
  });
});
