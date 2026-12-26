/**
 * Gathering's trigger list per slot: the shared kinds each slot can read plus `margin` and
 * `appliedModifier`, which crafting and salvage drop, and `!=` for every activity. Legacy dice
 * crits and the routed tier-stepping pair still convert first, and a re-read changes nothing.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import {
  normalizeCraftingCheck,
  normalizeGatheringCraftingCheck,
  normalizeSalvageCraftingCheck,
} from '../src/systems/normalize/craftingCheck.js';
import { GATHERING_TRIGGER_KINDS } from '../src/systems/normalize/gatheringTriggers.js';

const SLOTS = ['simple', 'routed', 'progressive'];

/** One trigger per kind, each with its own id, so a dropped one is named. */
const EVERY_KIND = Object.freeze([
  { id: 'k-total', condition: { type: 'rollTotal', operator: '>=', value: 15 } },
  { id: 'k-margin', condition: { type: 'margin', operator: '<', value: -3 }, outcome: 'failure' },
  { id: 'k-applied', condition: { type: 'appliedModifier', operator: '!=', value: 0 } },
  { id: 'k-value', condition: { type: 'progressiveValue', operator: '>', value: 2 } },
  { id: 'k-tier', condition: { type: 'outcomeTier', tierIds: ['t1'], outcomeKeys: [] } },
  {
    id: 'k-group',
    condition: { type: 'diceGroup', groupId: 0, aggregate: 'total', operator: '==', value: 20 },
  },
]);

const slotWith = (triggers, extra = {}) => ({
  rollFormula: '1d20',
  checkBreakage: { triggers: structuredClone(triggers) },
  ...extra,
});
const checkWith = (triggers, extra = {}) =>
  Object.fromEntries(SLOTS.map((slot) => [slot, slotWith(triggers, extra)]));
const idsOf = (slot) => slot.checkBreakage.triggers.map((trigger) => trigger.id);

let savedFoundry;
let minted;
beforeEach(() => {
  savedFoundry = globalThis.foundry;
  minted = 0;
  Object.defineProperty(globalThis, 'foundry', {
    value: { utils: { randomID: () => `minted-${++minted}` } },
    configurable: true,
    writable: true,
  });
});
afterEach(() => {
  Object.defineProperty(globalThis, 'foundry', {
    value: savedFoundry,
    configurable: true,
    writable: true,
  });
});

describe('the gathering trigger normalizer', () => {
  it('keeps on each slot exactly the kinds that slot reads', () => {
    const check = normalizeGatheringCraftingCheck(checkWith(EVERY_KIND));
    const kindOf = new Map(EVERY_KIND.map((trigger) => [trigger.id, trigger.condition.type]));
    for (const slot of SLOTS) {
      const kept = idsOf(check[slot]).map((id) => kindOf.get(id));
      const expected = EVERY_KIND.map((trigger) => trigger.condition.type).filter((type) =>
        GATHERING_TRIGGER_KINDS[slot].includes(type)
      );
      assert.deepEqual(kept, expected, slot);
    }
    assert.deepEqual(GATHERING_TRIGGER_KINDS.progressive.includes('margin'), false);
    assert.deepEqual(check.simple.checkBreakage.triggers[1], {
      id: 'k-margin',
      condition: { type: 'margin', operator: '<', value: -3 },
      outcome: 'failure',
      breakTools: false,
      tierStep: { mode: 'none', steps: 1, tierId: null },
    });
  });

  it('drops a fact condition whose value or operator is not one it can compare', () => {
    const check = normalizeGatheringCraftingCheck(
      checkWith([
        { id: 'bad-value', condition: { type: 'margin', operator: '>', value: 'far' } },
        { id: 'bad-operator', condition: { type: 'appliedModifier', operator: '<>', value: 1 } },
        { id: 'negative', condition: { type: 'appliedModifier', operator: '<=', value: -2 } },
      ])
    );
    assert.deepEqual(idsOf(check.simple), ['negative']);
  });

  it('never lets crafting or salvage keep a gathering-only kind', () => {
    const crafting = normalizeCraftingCheck(checkWith(EVERY_KIND));
    const salvage = normalizeSalvageCraftingCheck(checkWith(EVERY_KIND));
    for (const check of [crafting, salvage]) {
      for (const slot of SLOTS) {
        const kinds = check[slot].checkBreakage.triggers.map((trigger) => trigger.condition.type);
        assert.ok(!kinds.includes('margin') && !kinds.includes('appliedModifier'), slot);
      }
    }
  });

  it('keeps `!=` in every activity', () => {
    const notEqual = [{ id: 'ne', condition: { type: 'rollTotal', operator: '!=', value: 7 } }];
    for (const normalize of [
      normalizeCraftingCheck,
      normalizeSalvageCraftingCheck,
      normalizeGatheringCraftingCheck,
    ]) {
      const check = normalize(checkWith(notEqual));
      for (const slot of SLOTS) {
        assert.equal(check[slot].checkBreakage.triggers[0]?.condition.operator, '!=', slot);
      }
    }
  });

  it('converts legacy crits on every slot and the tier-stepping pair on Routed alone, first', () => {
    const legacy = {
      diceCrits: [{ id: 'crit', die: '1d20', raw: 20, success: true }],
      natStepping: true,
    };
    const check = normalizeGatheringCraftingCheck(checkWith(EVERY_KIND.slice(0, 2), legacy));
    assert.deepEqual(idsOf(check.simple), ['crit', 'k-total', 'k-margin']);
    assert.deepEqual(idsOf(check.routed), [
      'crit',
      'natstep-up',
      'natstep-down',
      'k-total',
      'k-margin',
    ]);
    assert.deepEqual(idsOf(check.progressive), ['crit', 'k-total']);
  });

  it('mints each missing id once and re-reads its own output unchanged', () => {
    const idless = EVERY_KIND.map(({ id: _id, ...trigger }) => trigger);
    const once = normalizeGatheringCraftingCheck(checkWith(idless));
    const mintedOnce = minted;
    const twice = normalizeGatheringCraftingCheck(structuredClone(once));
    assert.deepEqual(twice, once);
    assert.equal(minted, mintedOnce, 'a re-read mints nothing');
    assert.ok(idsOf(once.routed).every((id) => id.startsWith('minted-')));
  });
});
