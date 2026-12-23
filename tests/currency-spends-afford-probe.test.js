/**
 * The aggregate currency predicate: every spend of one selection judged together against the purse,
 * aggregated per terminal base unit exactly as the engine's all-affordable gate aggregates them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const { buildCurrencySpendsAffordProbe, affordsCurrencySpends, checkCurrencySpends } =
  await import('../src/systems/currencyAffordance.js');

/** Two ladders: gold over silver, and gems on their own branch. */
const UNITS = [
  { id: 'sp', label: 'Silver', abbreviation: 'sp', contains: [] },
  { id: 'gp', label: 'Gold', abbreviation: 'gp', contains: [{ unitId: 'sp', amount: 10 }] },
  { id: 'gem', label: 'Gem', abbreviation: 'gem', contains: [] },
].map((unit) => ({ ...unit, actorPath: `system.currency.${unit.id}` }));

const MACROS = { canAfford: 'afford', increment: 'add', decrement: 'take' };

/** A spender holding `held` base units per branch root, read synchronously. */
const spenderHolding = (held) => ({
  readCoins: (_actor, { profile, unit }) => ({
    valid: true,
    copperValue: held[profile.metadata.get(unit.id).baseUnitId] ?? 0,
  }),
  check: async () => ({ valid: true }),
});

function seamsFor({ held = {}, spendStrategy = 'actorProperty', enabled = true, units = UNITS }) {
  const system = { id: 'sys', requirements: { currency: { enabled } } };
  return {
    getCraftingSystemManager: () => ({ getSystem: () => system }),
    getCurrencyConfig: () => ({ spendStrategy, units, macros: MACROS }),
    actorPropertyCoinSpender: spenderHolding(held),
  };
}

const RECIPE = { craftingSystemId: 'sys' };
const ACTOR = { id: 'actor' };
const spend = (amount, unit) => ({ unit, amount });
const probeOf = (options, actor = ACTOR) =>
  buildCurrencySpendsAffordProbe(actor, RECIPE, seamsFor(options));

describe('the aggregate currency predicate', () => {
  it('sums spends of one branch: each fits alone, the two together do not', () => {
    const affords = probeOf({ held: { sp: 100 } });
    assert.equal(affords([spend(6, 'gp')]), true);
    assert.equal(affords([spend(6, 'gp'), spend(6, 'gp')]), false);
  });

  it('admits an exact fit', () => {
    const affords = probeOf({ held: { sp: 100 } });
    assert.equal(affords([spend(4, 'gp'), spend(6, 'gp')]), true);
    assert.equal(affords([spend(5, 'gp'), spend(50, 'sp')]), true);
    assert.equal(affords([spend(5, 'gp'), spend(60, 'sp')]), false);
  });

  it('judges separate branches independently', () => {
    const affords = probeOf({ held: { sp: 100, gem: 3 } });
    assert.equal(affords([spend(10, 'gp'), spend(3, 'gem')]), true);
    assert.equal(affords([spend(10, 'gp'), spend(4, 'gem')]), false);
  });

  it('rounds a mixed total up to whole units of its highest coin, as the gate does', () => {
    const affords = probeOf({ held: { sp: 95 } });
    assert.equal(affords([spend(9, 'gp'), spend(5, 'sp')]), false);
  });

  it('answers true for an empty list', () => {
    assert.equal(probeOf({ held: {} })([]), true);
    assert.equal(affordsCurrencySpends(ACTOR, RECIPE, [], seamsFor({ held: {} })), true);
  });

  it('stays optimistic for a macro strategy, whose async gate answers', () => {
    const affords = probeOf({ spendStrategy: 'macro' });
    assert.equal(affords([spend(600, 'gp'), spend(600, 'gp')]), true);
  });

  it('answers true while currency is disabled', () => {
    assert.equal(probeOf({ enabled: false })([spend(6, 'gp')]), true);
  });

  it('answers false for an invalid profile with spends to judge', () => {
    const broken = [{ id: 'gp', label: 'Gold', contains: [{ unitId: 'missing', amount: 10 }] }];
    const affords = probeOf({ held: { sp: 100 }, units: broken });
    assert.equal(affords([spend(1, 'gp')]), false);
    assert.equal(affords([]), true);
  });

  it('answers false with no actor', () => {
    assert.equal(probeOf({ held: { sp: 100 } }, null)([spend(1, 'gp')]), false);
  });

  it('agrees with affordsCurrencySpends, which delegates to it', () => {
    const seams = seamsFor({ held: { sp: 100 } });
    const spends = [spend(6, 'gp'), spend(6, 'gp')];
    assert.equal(affordsCurrencySpends(ACTOR, RECIPE, spends, seams), false);
    assert.equal(affordsCurrencySpends(ACTOR, RECIPE, spends.slice(1), seams), true);
  });
});

describe('the engine gate over the same spends', () => {
  it('checks the aggregate once, so two spends each affordable alone are refused together', async () => {
    const checks = [];
    const seams = seamsFor({});
    seams.actorPropertyCoinSpender = {
      check: async (_actor, { unit, amount }) => {
        checks.push([unit.id, amount]);
        return { valid: amount <= 10 };
      },
    };
    const result = await checkCurrencySpends(
      ACTOR,
      RECIPE,
      [spend(6, 'gp'), spend(6, 'gp')],
      seams
    );
    assert.deepEqual(checks, [['gp', 12]], 'one check, of the 12 gp total');
    assert.equal(result.valid, false);
  });
});
