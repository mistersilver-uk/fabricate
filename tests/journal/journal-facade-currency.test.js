/**
 * The Journal facade hands its builder the engine's currency reads: the joint purse predicate and
 * the balance a band's currency part reads, over the engine's own seams.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { journalFacade } from '../../src/bootstrap/journalFacade.js';

const UNITS = [
  { id: 'sp', label: 'Silver', abbreviation: 'sp', contains: [] },
  { id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [{ unitId: 'sp', amount: 10 }] },
].map((unit) => ({ ...unit, actorPath: `system.currency.${unit.id}` }));

/** A facade whose engine seams hold 10 gp, read through a stub spender. */
function facadeHolding(gold) {
  const system = { id: 'sys', requirements: { currency: { enabled: true } } };
  const seams = {
    getCraftingSystemManager: () => ({ getSystem: () => system }),
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: UNITS, macros: {} }),
    actorPropertyCoinSpender: {
      readCoins: () => ({ valid: true, copperValue: gold * 10 }),
      check: async () => ({ valid: true }),
    },
  };
  return { ...journalFacade, craftingEngine: { _currencySeams: () => seams } };
}

describe('the Journal facade’s currency reads', () => {
  it('gives its builder the joint purse predicate and the balance over the engine’s seams', () => {
    const builder = facadeHolding(10)._getRunJournalBuilder();
    const read = { actor: { id: 'a' }, recipe: { craftingSystemId: 'sys' } };
    const together = builder._currencySpendsProbe(read);
    const gp = (amount) => ({ unit: 'gp', amount });
    assert.equal(together([gp(6)]), true);
    assert.equal(together([gp(6), gp(6)]), false, 'each fits alone, the two do not');
    assert.equal(builder._currencyBalance(read).balanceIn('gp'), 10);
  });
});
