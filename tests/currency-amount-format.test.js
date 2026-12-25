/** `formatCurrencyAmounts`: the leaf's order, joins and refusals, and the facade's readiness gate. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DND5E_CURRENCY_PRESETS } from '../src/config/currencyPresets.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import {
  CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS,
  FORMAT_AMOUNTS_MAX,
} from '../src/systems/companionPartyContract.js';
import { formatCurrencyAmounts } from '../src/systems/currencyAmountFormat.js';
import {
  currencyUnitDisplayName,
  formatCurrencyRequirement,
} from '../src/systems/currencyProfile.js';

import { FabricateFacadeUnderTest, installFacadeGame } from './helpers/fabricateFacadeHarness.js';
import { POOLED_LADDER } from './helpers/pooled-currency-fixtures.js';

const O = COMPANION_OUTCOMES;
const joined = (locale, texts) =>
  new Intl.ListFormat(locale, { type: 'unit', style: 'short' }).format(texts);
const format = (amounts, locale = 'en') =>
  formatCurrencyAmounts({ amounts }, { units: POOLED_LADDER, locale });

describe('formatCurrencyAmounts writes the largest coin first', () => {
  it('orders the parts by worth, whatever order the caller gave', () => {
    const amounts = [
      { unitId: 'cp', amount: 7 },
      { unitId: 'gp', amount: 3 },
      { unitId: 'sp', amount: 0 },
    ];
    const answer = format(amounts);
    assert.equal(answer.success, true);
    assert.equal(answer.outcome, O.read);
    assert.equal(answer.message, CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS[O.read]);
    assert.deepEqual(
      answer.parts.map((part) => part.unitId),
      ['gp', 'sp', 'cp']
    );
    const byId = new Map(POOLED_LADDER.map((unit) => [unit.id, unit]));
    for (const part of answer.parts) {
      const given = amounts.find((entry) => entry.unitId === part.unitId);
      assert.equal(part.amount, given.amount);
      assert.equal(part.label, currencyUnitDisplayName(byId.get(part.unitId)));
      assert.equal(
        part.text,
        formatCurrencyRequirement({ unit: part.unitId, amount: given.amount }, POOLED_LADDER)
      );
    }
    assert.equal(
      answer.text,
      joined(
        'en',
        answer.parts.map((part) => part.text)
      )
    );
    assert.ok(Object.isFrozen(answer) && Object.isFrozen(answer.parts[0]));
  });

  const order = (units, ids) =>
    formatCurrencyAmounts(
      { amounts: ids.map((unitId) => ({ unitId, amount: 1 })) },
      { units, locale: 'en' }
    ).parts.map((part) => part.unitId);

  it('puts the largest coin first on the shipped ladder, which is stored smallest first', () => {
    assert.equal(DND5E_CURRENCY_PRESETS[0].id, 'cp', 'the preset is stored smallest first');
    assert.deepEqual(order(DND5E_CURRENCY_PRESETS, ['cp', 'ep', 'pp', 'sp', 'gp']), [
      'pp',
      'gp',
      'ep',
      'sp',
      'cp',
    ]);
  });

  it('keeps separate ladders apart, and a coin of no known worth last', () => {
    const units = [
      { id: 'scrip', label: 'Scrip', contains: [{ unitId: 'gone', amount: 2 }] },
      { id: 'token', label: 'Token', contains: [] },
      { id: 'cp', label: 'Copper', contains: [] },
      { id: 'gp', label: 'Gold', contains: [{ unitId: 'cp', amount: 100 }] },
      { id: 'medal', label: 'Medal', contains: [{ unitId: 'token', amount: 5 }] },
    ];
    assert.deepEqual(order(units, ['scrip', 'cp', 'token', 'gp', 'medal']), [
      'medal',
      'token',
      'gp',
      'cp',
      'scrip',
    ]);
  });

  it('joins with the locale’s list formatter, and falls back for a tag Intl refuses', () => {
    const amounts = [
      { unitId: 'gp', amount: 1 },
      { unitId: 'sp', amount: 2 },
      { unitId: 'cp', amount: 3 },
    ];
    const german = format(amounts, 'de');
    assert.equal(
      german.text,
      joined(
        'de',
        german.parts.map((part) => part.text)
      )
    );
    const fallback = format(amounts, 'not a locale!');
    assert.equal(
      fallback.text,
      joined(
        undefined,
        fallback.parts.map((part) => part.text)
      )
    );
  });

  it('refuses a malformed list as invalidAmount with its bound, and answers no text', () => {
    const many = Array.from({ length: FORMAT_AMOUNTS_MAX + 1 }, () => ({
      unitId: 'gp',
      amount: 1,
    }));
    const malformed = [
      null,
      [],
      many,
      [{ unitId: 'gp', amount: -1 }],
      [{ unitId: 'gp', amount: 1.5 }],
      [{ unitId: 'gp', amount: '2' }],
      [{ unitId: 'gp' }],
      [{ unitId: 'gp', amount: 1, extra: true }],
      [
        { unitId: 'gp', amount: 1 },
        { unitId: ' gp ', amount: 2 },
      ],
    ];
    for (const amounts of malformed) {
      const answer = format(amounts);
      assert.deepEqual(
        { ...answer, parts: [...answer.parts] },
        {
          success: false,
          text: null,
          parts: [],
          outcome: O.invalidAmount,
          message: CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS[O.invalidAmount],
          messageData: { max: FORMAT_AMOUNTS_MAX },
        },
        JSON.stringify(amounts)
      );
    }
  });

  it('names an unknown unit as unitNotFound', () => {
    const answer = format([
      { unitId: 'gp', amount: 1 },
      { unitId: 'quatloo', amount: 2 },
    ]);
    assert.equal(answer.outcome, O.unitNotFound);
    assert.deepEqual(answer.messageData, { unit: 'quatloo' });
    assert.equal(answer.text, null);
  });
});

describe('formatCurrencyAmounts through the facade', () => {
  const standUp = (ready) => {
    installFacadeGame({ user: { id: 'user-player', isGM: false } });
    globalThis.game.i18n.lang = 'en';
    return new FabricateFacadeUnderTest({
      ready,
      currencyConfigStore: { get: () => ({ units: POOLED_LADDER }) },
    });
  };

  it('answers a player, ungated, from the world ladder', async () => {
    const answer = await standUp(true).formatCurrencyAmounts({
      amounts: [{ unitId: 'sp', amount: 5 }],
    });
    assert.equal(answer.outcome, O.read);
    assert.deepEqual(
      answer.parts.map((part) => part.unitId),
      ['sp']
    );
  });

  it('answers notReady before readiness', async () => {
    const answer = await standUp(false).formatCurrencyAmounts({
      amounts: [{ unitId: 'sp', amount: 5 }],
    });
    assert.equal(answer.outcome, O.notReady);
    assert.equal(answer.message, CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS[O.notReady]);
  });
});
