/**
 * `getCurrencyRequirementConfig` composing its two scopes — and specifically the
 * degenerate half, which is the ONE failure mode composing two scopes introduces.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ActorInventoryCoinSpender } from '../src/systems/CoinSpenders.js';
import {
  buildCurrencyAffordProbe,
  checkCurrencySpends,
  CURRENCY_SETUP_INCOMPLETE_MESSAGE,
  getCurrencyRequirementConfig,
  refundCurrencySpends,
  resolveCurrencyContext,
  spendCurrencySpends,
  withCurrencySetupDirective,
} from '../src/systems/currencyAffordance.js';
import { CURRENCY_PROFILE_CODES } from '../src/systems/currencyProfile.js';
import {
  makeCurrencyCraftingSystem,
  makeWorldCurrencyConfig,
} from './helpers/currency-spend-fixtures.js';

const RECIPE = { id: 'r1', craftingSystemId: 'sys-currency' };

/**
 * Run `run()` with `globalThis.game` set to a minimal stub carrying `system.id` and an empty
 * `fabricate` accessor, restoring whatever was there before.
 */
function withGame(systemId, run) {
  const previous = globalThis.game;
  globalThis.game = { system: { id: systemId }, fabricate: {} };
  try {
    return run();
  } finally {
    globalThis.game = previous;
  }
}

function seamsFor(worldConfig, { enabled = true } = {}) {
  const system = makeCurrencyCraftingSystem({ enabled });
  return {
    getCraftingSystemManager: () => ({ getSystem: (id) => (id === system.id ? system : null) }),
    getCurrencyConfig: () => worldConfig,
  };
}

// Every shape a world config can arrive in when the GM has not authored one, or has corrupted it.
const DEGENERATE_WORLDS = [
  ['absent', undefined],
  ['null', null],
  ['empty object', {}],
  ['a string', 'nope'],
  ['units not an array', { units: 'nope' }],
  ['an empty ladder', { spendStrategy: 'actorProperty', units: [] }],
  ['a unit with no actor path', { spendStrategy: 'actorProperty', units: [{ id: 'gp' }] }],
];

describe('the two-scope composition when the world has no usable ladder', () => {
  for (const [label, world] of DEGENERATE_WORLDS) {
    it(`refuses the craft, and says so through BOTH the probe and the context (${label})`, () => {
      const seams = seamsFor(world);

      const config = getCurrencyRequirementConfig(RECIPE, seams);
      assert.equal(config.enabled, true, 'participation is the SYSTEM’s answer and is unchanged');
      assert.ok(Array.isArray(config.units), 'the ladder always normalizes to an array');

      const context = resolveCurrencyContext(RECIPE, seams);
      assert.ok(context.error, `an unusable ladder must surface an error, not silently pass`);

      const probe = buildCurrencyAffordProbe(null, RECIPE, seams);
      assert.equal(probe(), false, 'and the probe must agree with it');
    });
  }

  it('falls back to actorProperty for an unknown spend strategy rather than trusting it', () => {
    const config = getCurrencyRequirementConfig(
      RECIPE,
      seamsFor({ spendStrategy: 'teleportation', units: [] })
    );
    assert.equal(config.spendStrategy, 'actorProperty');
  });

  it('normalizes a non-object macro set, so a macro read cannot throw downstream', () => {
    const config = getCurrencyRequirementConfig(RECIPE, seamsFor({ macros: 'nope', units: [] }));
    assert.deepEqual(config.macros, {});
  });
});

describe('the two-scope composition when the system opts out', () => {
  it('reports disabled even against a fully authored world ladder', () => {
    // The toggle is the whole point of the split: a world ladder that every other system uses
    // must not make THIS system's recipes chargeable.
    const seams = seamsFor(makeWorldCurrencyConfig(), { enabled: false });

    assert.equal(getCurrencyRequirementConfig(RECIPE, seams).enabled, false);
    assert.deepEqual(
      resolveCurrencyContext(RECIPE, seams),
      { enabled: false },
      'the context short-circuits before it ever looks at the ladder'
    );
    assert.equal(buildCurrencyAffordProbe(null, RECIPE, seams)(), false);
  });
});

describe('the two-scope composition when both halves are present', () => {
  it('takes participation from the system and everything else from the world', () => {
    const world = makeWorldCurrencyConfig({ spendStrategy: 'macro', providerId: 'pf2e-inventory' });
    const config = getCurrencyRequirementConfig(RECIPE, seamsFor(world));

    assert.equal(config.enabled, true);
    assert.equal(config.spendStrategy, 'macro');
    assert.equal(config.providerId, 'pf2e-inventory');
    assert.deepEqual(
      config.units.map((unit) => unit.id),
      world.units.map((unit) => unit.id)
    );
  });

  it('returns null for a recipe with no crafting system, before touching either scope', () => {
    assert.equal(getCurrencyRequirementConfig({ id: 'orphan' }, seamsFor(null)), null);
  });
});

/**
 * The refusal carries its REASON: a world whose currency cannot be resolved does not refuse the
 * option silently.
 */
describe('the refusal reason for a VALID ladder with no usable coin spender', () => {
  const VALID_INVENTORY_WORLD = makeWorldCurrencyConfig({ spendStrategy: 'actorInventory' });

  it('composes the reason ITSELF when no spender resolves at all', () => {
    // `spender?.describeUnavailable?.()` is `undefined` for precisely this case — there is no
    // object to ask — so a design that only asked the spender could not serve the very case the
    // fix exists for. The sentence has to be composed spender-independently.
    withGame('dnd5e', () => {
      const seams = { ...seamsFor(VALID_INVENTORY_WORLD), actorInventoryCoinSpender: null };
      const context = resolveCurrencyContext(RECIPE, seams);

      assert.equal(context.enabled, true);
      assert.equal(context.error, undefined, 'the ladder itself is fine; this is not a profile fault');
      assert.equal(context.spender, null, 'the precondition: there is no spender to ask');
      assert.match(context.spenderUnavailableReason, /"actorInventory"/, 'it names the strategy');
      assert.match(context.spenderUnavailableReason, /"dnd5e"/, 'and the game system, the real cause');

      assert.strictEqual(
        buildCurrencyAffordProbe({ name: 'Rich' }, RECIPE, seams)({ unit: 'gp', amount: 1 }),
        false,
        'the probe still refuses, and still refuses as a PRIMITIVE false — matchTypes does ' +
          '`!!affordCurrency(match)`, so a reason-carrying object would coerce truthy and invert it'
      );
    });
  });

  it('asks the SPENDER when one exists but has no adapter for the system', () => {
    withGame('dnd5e', () => {
      const seams = {
        ...seamsFor(VALID_INVENTORY_WORLD),
        actorInventoryCoinSpender: new ActorInventoryCoinSpender({
          adapters: new Map(),
          getSystemId: () => 'dnd5e',
        }),
      };
      const context = resolveCurrencyContext(RECIPE, seams);

      assert.equal(context.error, undefined);
      assert.ok(context.spender, 'the precondition: a spender DID resolve');
      assert.equal(context.spenderUnavailableReason, context.spender.describeUnavailable());
      assert.match(context.spenderUnavailableReason, /"dnd5e"/);
    });
  });

  it('reports NO reason when the spender can spend, so the field cannot cry wolf', () => {
    withGame('dnd5e', () => {
      const seams = {
        ...seamsFor(VALID_INVENTORY_WORLD),
        actorInventoryCoinSpender: new ActorInventoryCoinSpender({
          adapters: new Map([['dnd5e', { readCoins: () => ({ copperValue: 1000 }) }]]),
          getSystemId: () => 'dnd5e',
        }),
      };
      assert.equal(resolveCurrencyContext(RECIPE, seams).spenderUnavailableReason, null);
    });
  });

  it('keeps the reason SYSTEM-framed, never actor-framed', () => {
    // The cause is that the world has no way to spend coins in this game system: `_resolveAdapter`
    // reads `game.system.id` and takes no actor, so the game system is all the reason varies by.
    const seams = { ...seamsFor(VALID_INVENTORY_WORLD), actorInventoryCoinSpender: null };
    const reasonIn = (systemId) =>
      withGame(systemId, () => resolveCurrencyContext(RECIPE, seams).spenderUnavailableReason);
    assert.notEqual(reasonIn('pf2e'), reasonIn('dnd5e'));
    assert.equal(reasonIn('pf2e'), reasonIn('dnd5e').replace('"dnd5e"', '"pf2e"'));
  });

  it('leaves the reason off an INVALID profile, which already carries its own error', () => {
    // Two fields, two causes: `error` is "the ladder is broken", `spenderUnavailableReason` is "the
    // ladder is fine but nothing can spend it".
    withGame('dnd5e', () => {
      const context = resolveCurrencyContext(
        RECIPE,
        seamsFor({ spendStrategy: 'actorProperty', units: [{ id: 'gp', label: 'Gold' }] })
      );
      assert.deepEqual(
        context.profile.issues.map((issue) => issue.code),
        [CURRENCY_PROFILE_CODES.MISSING_ACTOR_PATH]
      );
      assert.ok(context.error.includes(context.profile.errors[0]), 'the error carries the issue');
      assert.equal(context.spenderUnavailableReason, undefined);
    });
  });

  it('reports no reason under the default actorProperty strategy, which always resolves a spender', () => {
    withGame('dnd5e', () => {
      const context = resolveCurrencyContext(RECIPE, seamsFor(makeWorldCurrencyConfig()));
      assert.ok(context.spender, 'actorProperty falls back to a constructed spender');
      assert.equal(context.spenderUnavailableReason, null);
    });
  });
});

/** The joined error list is CAPPED. */
describe('the joined profile-error list caps its listed faults', () => {
  function unitsMissingActorPath(n) {
    return Array.from({ length: n }, (_, i) => ({
      id: `gp${i}`,
      label: `Gold ${i}`,
      abbreviation: `g${i}`,
      contains: [],
    }));
  }

  /** The joined error, and which of the profile's own issue messages it lists. */
  function errorFor(n) {
    const context = resolveCurrencyContext(
      RECIPE,
      seamsFor({ spendStrategy: 'actorProperty', units: unitsMissingActorPath(n) })
    );
    const { errors } = context.profile;
    assert.equal(errors.length, n, 'one issue per unit');
    return { error: context.error, errors, listed: errors.filter((e) => context.error.includes(e)) };
  }

  for (const n of [1, 2, 3]) {
    it(`lists all ${n} error(s) untouched, with no overflow suffix`, () => {
      const { error, errors, listed } = errorFor(n);
      assert.deepEqual(listed, errors);
      assert.ok(error.endsWith(errors.join('; ')), error);
    });
  }

  it('caps a dozen errors at 3 listed, summarising the other 9 by count', () => {
    const { error, errors, listed } = errorFor(12);
    assert.deepEqual(listed, errors.slice(0, 3), 'only the first 3 units are named');
    const tail = error.slice(error.indexOf(errors[2]) + errors[2].length);
    assert.match(tail, /\b9\b/, error);
  });
});

/**
 * A player-facing currency refusal reads consistently regardless of cause, and
 * `checkCurrencySpends`'s two refusal branches diverge on HOW. The `spenderUnavailableReason`
 * branch is a real production path — a valid profile whose spender turns out to be unusable is
 * not detected until here — and `spenderUnavailableReason` is always a single short sentence
 * (never a joined validator list), so it still carries {@link withCurrencySetupDirective}'s
 * "ask your GM" suffix.
 */
describe('the player-facing currency setup directive', () => {
  const DIRECTIVE = withCurrencySetupDirective('·').slice(2);
  const SPENDS = [{ unit: 'gp', amount: 1 }];

  it('renders the constant, action-first sentence (not the directive) when checkCurrencySpends refuses on an INVALID profile', async () => {
    const original = console.warn;
    const warnings = [];
    console.warn = (...args) => warnings.push(args.map(String).join(' '));
    let result;
    let error;
    try {
      const seams = seamsFor({
        spendStrategy: 'actorProperty',
        units: [{ id: 'gp', label: 'Gold' }],
      });
      result = await checkCurrencySpends(null, RECIPE, SPENDS, seams);
      error = resolveCurrencyContext(RECIPE, seams).error;
    } finally {
      console.warn = original;
    }

    assert.equal(result.valid, false);
    // Whole-message assertion: this branch composes NOTHING from the validator detail into the
    // player-facing message anymore.
    assert.equal(result.message, CURRENCY_SETUP_INCOMPLETE_MESSAGE);
    assert.ok(!result.message.includes(DIRECTIVE), 'the directive belongs to the OTHER branch');
    assert.ok(
      warnings.some((call) => call.includes(error)),
      'the raw validator detail is still logged for diagnosis'
    );
  });

  it('appends the directive when checkCurrencySpends refuses on a valid profile with NO spender', async () => {
    const world = makeWorldCurrencyConfig({ spendStrategy: 'actorInventory' });
    await withGame('dnd5e', async () => {
      const seams = { ...seamsFor(world), actorInventoryCoinSpender: null };
      const { spenderUnavailableReason } = resolveCurrencyContext(RECIPE, seams);
      const result = await checkCurrencySpends(null, RECIPE, SPENDS, seams);

      assert.equal(result.valid, false);
      assert.equal(result.message, withCurrencySetupDirective(spenderUnavailableReason));
      assert.ok(result.message.endsWith(` ${DIRECTIVE}`), 'the positive control for the negatives');
    });
  });

  it('leaves the raw context fields undirected, for the GM editor and rail readers', () => {
    withGame('dnd5e', () => {
      const context = resolveCurrencyContext(
        RECIPE,
        seamsFor({ spendStrategy: 'actorProperty', units: [{ id: 'gp', label: 'Gold' }] })
      );
      assert.ok(!context.error.includes(DIRECTIVE), context.error);
    });
  });

  it('leaves the DEDUCTION message undirected — it only ever reaches a console.error, never a player', async () => {
    const seams = seamsFor({ spendStrategy: 'actorProperty', units: [{ id: 'gp', label: 'Gold' }] });
    const result = await spendCurrencySpends(null, RECIPE, SPENDS, seams);

    assert.equal(result.valid, false);
    assert.equal(result.message, resolveCurrencyContext(RECIPE, seams).error);
    assert.ok(!result.message.includes(DIRECTIVE), result.message);
  });

  it('leaves the REFUND message undirected — same GM-diagnostic-only path as the deduction', async () => {
    const seams = seamsFor({ spendStrategy: 'actorProperty', units: [{ id: 'gp', label: 'Gold' }] });
    const result = await refundCurrencySpends(null, RECIPE, SPENDS, seams);

    assert.equal(result.valid, false);
    assert.equal(result.message, resolveCurrencyContext(RECIPE, seams).error);
    assert.ok(!result.message.includes(DIRECTIVE), result.message);
  });
});
