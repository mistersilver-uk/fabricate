import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ActorInventoryCoinSpender,
  ActorPropertyCoinSpender,
  MacroCoinSpender,
  buildAffordCurrencyProbe,
  interpretMacroSpendResult,
} from '../src/systems/CoinSpenders.js';
import { validateCurrencyProfile } from '../src/systems/currencyProfile.js';

const DND5E_UNITS = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [{ unitId: 'sp', amount: 10 }] },
  { id: 'sp', label: 'Silver', abbreviation: 'sp', actorPath: 'system.currency.sp', contains: [] },
];

function dnd5eProfile() {
  const profile = validateCurrencyProfile(DND5E_UNITS, { spendStrategy: 'actorProperty' });
  assert.equal(profile.valid, true);
  return profile;
}

function propertyActor(currency) {
  return { name: 'Hero', system: { currency } };
}

function profileCtx(profile, unitId) {
  const unit = profile.units.find((entry) => entry.id === unitId);
  return { profile, unit, units: profile.units };
}

test('ActorPropertyCoinSpender.check passes when affordable and fails when short', () => {
  globalThis.foundry = undefined;
  const profile = dnd5eProfile();
  const spender = new ActorPropertyCoinSpender();

  const rich = spender.check(propertyActor({ gp: 5, sp: 0 }), { amount: 3 }, profileCtx(profile, 'gp'));
  assert.equal(rich.valid, true);

  const poor = spender.check(propertyActor({ gp: 1, sp: 0 }), { amount: 3 }, profileCtx(profile, 'gp'));
  assert.equal(poor.valid, false);
  assert.match(poor.message, /Insufficient currency/i);
  assert.match(poor.message, /3 gp/);
});

test('ActorPropertyCoinSpender.spend judges the actor.update answer, as refund does', async () => {
  const profile = dnd5eProfile();
  const spender = new ActorPropertyCoinSpender();
  const writes = [];
  const actor = propertyActor({ gp: 1, sp: 0 });
  let answer = actor;
  actor.update = async (patch) => {
    writes.push(patch);
    return answer;
  };

  const spent = await spender.spend(actor, { unit: { id: 'sp' }, amount: 2 }, { profile });
  assert.equal(spent.valid, true);
  assert.equal(writes.length, 1);

  answer = undefined;
  const vetoed = await spender.spend(actor, { unit: { id: 'sp' }, amount: 2 }, { profile });
  assert.equal(vetoed.valid, false);
  assert.equal(vetoed.wroteNothing, true);
  assert.match(vetoed.message, /accepted no change when spending 2 sp/);

  answer = null;
  const nulled = await spender.spend(actor, { unit: { id: 'sp' }, amount: 2 }, { profile });
  assert.equal(nulled.valid, false, 'a null answer wrote nothing, as an undefined one did');
  assert.equal(nulled.wroteNothing, true);

  const short = await spender.spend(actor, { unit: { id: 'gp' }, amount: 5 }, { profile });
  assert.equal(short.valid, false);
  assert.equal(short.wroteNothing, true, 'a refused spend never writes');
  assert.equal(writes.length, 3);
});

test('ActorInventoryCoinSpender.check reports affordability and missing adapter', () => {
  const profile = validateCurrencyProfile(
    [{ id: 'gp', label: 'Gold', abbreviation: 'gp', denomination: 'gp' }],
    { spendStrategy: 'actorInventory' }
  );
  assert.equal(profile.valid, true);

  const adapter = { readCoins: () => ({ copperValue: 500 }) };
  const spender = new ActorInventoryCoinSpender({
    adapters: new Map([['pf2e', adapter]]),
    getSystemId: () => 'pf2e',
  });
  const ctx = profileCtx(profile, 'gp');
  assert.equal(spender.check({ name: 'A' }, { amount: 3 }, ctx).valid, true);
  assert.equal(spender.check({ name: 'A' }, { amount: 600 }, ctx).valid, false);

  const noAdapter = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => 'pf2e' });
  const missing = noAdapter.check({ name: 'A' }, { amount: 1 }, ctx);
  assert.equal(missing.valid, false);
  assert.match(missing.message, /no currency inventory adapter/i);
});

test('ActorInventoryCoinSpender.spend says it wrote nothing only when it never reached an adapter', async () => {
  const requirement = { unit: { id: 'gp' }, amount: 1 };
  const noAdapter = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => 'pf2e' });
  const missing = await noAdapter.spend({ name: 'A' }, requirement);
  assert.equal(missing.valid, false);
  assert.equal(missing.wroteNothing, true, 'no adapter, so nothing was written');

  const thrower = { spend: async () => { throw new Error('socket closed'); } };
  const throwing = new ActorInventoryCoinSpender({ adapters: new Map([['pf2e', thrower]]), getSystemId: () => 'pf2e' });
  const original = console.error;
  console.error = () => {};
  try {
    const failed = await throwing.spend({ name: 'A' }, requirement);
    assert.equal(failed.valid, false);
    assert.equal(failed.wroteNothing, undefined, 'a throwing adapter may have written');
  } finally {
    console.error = original;
  }
});

test('interpretMacroSpendResult interprets the macro return contract', () => {
  assert.deepEqual(interpretMacroSpendResult(true), { valid: true });
  assert.deepEqual(interpretMacroSpendResult({ success: true }), { valid: true });
  assert.deepEqual(interpretMacroSpendResult({ canAfford: true }), { valid: true });

  assert.equal(interpretMacroSpendResult(false, { fallbackMessage: 'nope' }).valid, false);
  assert.equal(interpretMacroSpendResult(false, { fallbackMessage: 'nope' }).message, 'nope');
  assert.equal(interpretMacroSpendResult(null).valid, false);

  const withMessage = interpretMacroSpendResult({ canAfford: false, message: 'broke' });
  assert.equal(withMessage.valid, false);
  assert.equal(withMessage.message, 'broke');

  // Falsy success object falls back to the default message when none is supplied.
  const noMessage = interpretMacroSpendResult({ success: false });
  assert.equal(noMessage.valid, false);
  assert.ok(noMessage.message.length > 0);
});

/**
 * A resolver answering a runnable SCRIPT macro for every uuid. Injected because `MacroCoinSpender`
 * now RESOLVES the uuid and gates on the document before it delegates (issue 1301), and this suite
 * defines no `globalThis.fromUuid`.
 */
const resolveRunnableMacro = async () => ({ type: 'script', command: 'return true;' });

test('MacroCoinSpender runs canAfford for check and decrement for spend, never increment', async () => {
  const runs = [];
  const runMacro = async (uuid, context) => {
    runs.push({ uuid, context });
    return true;
  };
  const spender = new MacroCoinSpender({
    macros: { canAfford: 'Macro.can', increment: 'Macro.inc', decrement: 'Macro.dec' },
    resolveMacro: resolveRunnableMacro,
    runMacro,
  });
  const ctx = { macroContext: { actor: { name: 'Hero' }, cost: [{ abbreviation: 'gp', amount: 2 }] } };

  const check = await spender.check({ name: 'Hero' }, { amount: 2 }, ctx);
  assert.equal(check.valid, true);
  const spend = await spender.spend({ name: 'Hero' }, { amount: 2 }, ctx);
  assert.equal(spend.valid, true);

  assert.deepEqual(runs.map((entry) => entry.uuid), ['Macro.can', 'Macro.dec']);
  assert.ok(!runs.some((entry) => entry.uuid === 'Macro.inc'));
  assert.equal(runs[0].context.actor.name, 'Hero');
});

test('MacroCoinSpender surfaces failure objects and thrown errors as invalid', async () => {
  const failSpender = new MacroCoinSpender({
    macros: { canAfford: 'Macro.can', decrement: 'Macro.dec' },
    resolveMacro: resolveRunnableMacro,
    runMacro: async () => ({ canAfford: false, message: 'Too poor' }),
  });
  const failed = await failSpender.check({ name: 'Hero' }, { amount: 2 }, { macroContext: {} });
  assert.equal(failed.valid, false);
  assert.match(failed.message, /Too poor/);

  const throwSpender = new MacroCoinSpender({
    macros: { canAfford: 'Macro.can', decrement: 'Macro.dec' },
    resolveMacro: resolveRunnableMacro,
    runMacro: async () => {
      throw new Error('macro blew up');
    },
  });
  const thrown = await throwSpender.spend({ name: 'Hero' }, { amount: 2 }, { macroContext: {} });
  assert.equal(thrown.valid, false);

  // A missing/unconfigured macro key is invalid, not a silent pass.
  const emptySpender = new MacroCoinSpender({
    macros: {},
    resolveMacro: resolveRunnableMacro,
    runMacro: async () => true,
  });
  const noConfig = await emptySpender.check({ name: 'Hero' }, { amount: 2 }, { macroContext: {} });
  assert.equal(noConfig.valid, false);
});

// The probe's BOOLEAN contract (issue 1493)

/**
 * `buildAffordCurrencyProbe` must return `false` — the primitive — for every refusal, and this file
 * did not import it at all before issue 1493. The hazard is specific and silent.
 */
test('buildAffordCurrencyProbe returns the primitive false on every refusal branch', () => {
  globalThis.foundry = undefined;
  const profile = dnd5eProfile();
  const spender = new ActorPropertyCoinSpender();
  const actor = propertyActor({ gp: 5, sp: 0 });
  const build = (overrides = {}) =>
    buildAffordCurrencyProbe({ actor, profile, spendStrategy: 'actorProperty', spender, ...overrides });

  assert.strictEqual(build({ actor: null })({ unit: 'gp', amount: 1 }), false, 'no actor');
  assert.strictEqual(build()({ unit: 'gp', amount: 0 }), false, 'non-positive amount');
  assert.strictEqual(build()({ unit: 'gp', amount: -3 }), false, 'negative amount');
  assert.strictEqual(build()({ unit: 'zorkmid', amount: 1 }), false, 'unit not on the ladder');
  assert.strictEqual(build()(undefined), false, 'no match at all');
  assert.strictEqual(build({ spender: null })({ unit: 'gp', amount: 1 }), false, 'no spender');
  assert.strictEqual(build({ spender: {} })({ unit: 'gp', amount: 1 }), false, 'spender cannot read coins');
  assert.strictEqual(build()({ unit: 'gp', amount: 99 }), false, 'genuinely unaffordable');

  // And the two branches that must still pass, so the guard above cannot be satisfied by a probe
  // that simply always returns false.
  assert.strictEqual(build()({ unit: 'gp', amount: 5 }), true, 'exactly affordable');
  assert.strictEqual(
    build({ spendStrategy: 'macro', spender: null })({ unit: 'gp', amount: 99 }),
    true,
    'macro spending stays optimistic; the async gate is authoritative'
  );
});

test('buildAffordCurrencyProbe returns false — not a message object — when no adapter is registered', () => {
  // The adapter-missing refusal is the one that now ALSO produces a sentence
  // (`describeUnavailable`). The sentence travels on the currency context; the probe stays boolean.
  const profile = validateCurrencyProfile(
    [{ id: 'gp', label: 'Gold', abbreviation: 'gp', denomination: 'gp' }],
    { spendStrategy: 'actorInventory' }
  );
  assert.equal(profile.valid, true);
  const spender = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => 'dnd5e' });
  const probe = buildAffordCurrencyProbe({
    actor: { name: 'A' },
    profile,
    spendStrategy: 'actorInventory',
    spender,
  });

  assert.strictEqual(probe({ unit: 'gp', amount: 1 }), false);
});

// ActorInventoryCoinSpender.describeUnavailable (issue 1493)

test('ActorInventoryCoinSpender.describeUnavailable names the SYSTEM, and is null when usable', () => {
  const usable = new ActorInventoryCoinSpender({
    adapters: new Map([['pf2e', { readCoins: () => ({ copperValue: 1 }) }]]),
    getSystemId: () => 'pf2e',
  });
  assert.equal(usable.describeUnavailable(), null, 'a registered adapter is not a fault to report');

  const unusable = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => 'dnd5e' });
  const reason = unusable.describeUnavailable();
  assert.match(reason, /no currency inventory adapter/i);
  assert.match(reason, /"dnd5e"/, 'the sentence names the game system, which is the cause');
  assert.ok(
    !/actor/i.test(reason),
    'the cause is the world + system, never an actor: `_resolveAdapter` takes no actor, so sending ' +
      'a GM to a character sheet to fix a world setting is the conflation issue 1493 exists to end'
  );

  const nameless = new ActorInventoryCoinSpender({ adapters: new Map(), getSystemId: () => '' });
  assert.match(nameless.describeUnavailable(), /"unknown"/, 'an unresolvable system id still reads');
});
