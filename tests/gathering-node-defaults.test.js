/**
 * A system's stored node pool defaults, `economy.nodes.defaults`, and the economy write that
 * carries them: their normaliser, the whole and patch write forms, the hook, and every site that
 * must keep them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Fabricate } from '../src/bootstrap/Fabricate.js';
import { migrateGatheringEconomy } from '../src/migration/migrateGatheringEconomy.js';
import { migrateGatheringLimitationToggles } from '../src/migration/migrateGatheringLimitationToggles.js';
import { migrateStaminaRegenPolicy } from '../src/migration/migrateStaminaRegenPolicy.js';
import { normalizeGatheringEconomy } from '../src/systems/gatheringEconomyConfig.js';
import {
  BUILT_IN_NODE_DEFAULTS,
  newPoolFromDefaults,
  normalizeNodeDefaults,
  normalizeRespawn,
} from '../src/systems/gatheringNodeConfig.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

import { openGatheringWorld } from './helpers/gatheringConfigWriters.js';

const SYS = 'sys1';
const REFILL_DEFAULTS = {
  max: 4,
  depletionTiming: 'onSuccess',
  respawn: {
    policy: 'overTime',
    gainMode: 'refill',
    amountExpression: '',
    chance: 0,
    intervalUnit: 'hours',
    intervalAmount: 6,
  },
};

/** A real service over a plain setting, recording each hook with the setting as it stood. */
function economyWorld(economy, { failWrite = false } = {}) {
  const settings = { gatheringConfig: { systems: { [SYS]: { tasks: [], economy } } } };
  const hooks = [];
  const make = () =>
    new GatheringRichStateService({
      getSetting: (key) => structuredClone(settings[key]),
      setSetting: async (key, value) => {
        if (failWrite) throw new Error('write refused');
        settings[key] = structuredClone(value);
      },
      hooks: {
        callAll: (name, payload) => {
          hooks.push({ name, payload, stored: structuredClone(settings.gatheringConfig) });
        },
      },
    });
  const service = make();
  const stored = () => settings.gatheringConfig.systems[SYS].economy;
  return { service, hooks, stored, reload: () => make().systemEconomy(SYS) };
}

describe('the stored node defaults', () => {
  it('read the same a second time, and each unreadable field takes its built-in value', () => {
    for (const data of [null, {}, REFILL_DEFAULTS, { max: 3.7, respawn: { policy: 'never' } }]) {
      const once = normalizeNodeDefaults(data);
      assert.deepEqual(normalizeNodeDefaults(once), once, JSON.stringify(data));
    }
    const built = normalizeNodeDefaults(BUILT_IN_NODE_DEFAULTS);
    for (const [field, value] of [
      ['max', 0],
      ['max', -2],
      ['max', 'x'],
      ['depletionTiming', 'later'],
      ['respawn', 'x'],
    ]) {
      assert.deepEqual(
        normalizeNodeDefaults({ ...BUILT_IN_NODE_DEFAULTS, [field]: value }),
        built,
        `${field} ${value}`
      );
    }
    assert.equal(normalizeNodeDefaults({ max: 3.7 }).max, 3);
  });

  it('carry no count, anchor, roll, marker behaviour or pool-write field', () => {
    const defaults = normalizeNodeDefaults({
      ...REFILL_DEFAULTS,
      current: 2,
      enabled: true,
      depletedBehavior: { postfixName: true },
      poolWriteKey: 'k',
      respawn: { ...REFILL_DEFAULTS.respawn, lastEvaluatedWorldTime: 5, lastRoll: { rolls: [1] } },
    });
    assert.deepEqual(defaults, REFILL_DEFAULTS);
  });

  it('give a never-regrowing default a bare respawn', () => {
    const respawn = { policy: 'nonRegenerating', gainMode: 'guaranteed', gainAmount: 3 };
    assert.deepEqual(normalizeNodeDefaults({ respawn }).respawn, { policy: 'nonRegenerating' });
  });

  it('read an over-time default with no interval, or only seconds, as 1 day', () => {
    for (const respawn of [
      { policy: 'overTime', gainMode: 'guaranteed' },
      { policy: 'overTime', gainMode: 'guaranteed', intervalSeconds: 600 },
      { policy: 'overTime', gainMode: 'guaranteed', intervalUnit: 'hours', intervalAmount: 0 },
    ]) {
      const read = normalizeNodeDefaults({ respawn }).respawn;
      assert.deepEqual(
        [read.intervalUnit, read.intervalAmount],
        ['days', 1],
        JSON.stringify(respawn)
      );
      assert.equal(Object.hasOwn(read, 'intervalSeconds'), false);
    }
  });

  it('are copied by value into a new pool', () => {
    const defaults = structuredClone(REFILL_DEFAULTS);
    const pool = newPoolFromDefaults(defaults);
    assert.equal(pool.current, 4);
    pool.respawn.gainMode = 'chance';
    assert.deepEqual(defaults, REFILL_DEFAULTS);
    assert.deepEqual(newPoolFromDefaults().max, 1, 'the built-in defaults');
  });
});

describe('an economy write', () => {
  const stored = {
    stamina: { enabled: true, max: '10' },
    nodes: { enabled: true, defaults: REFILL_DEFAULTS },
  };

  it('keeps absent defaults, reads {} as the built-in ones and clears them on null', async () => {
    for (const [label, nodes, expected] of [
      ['absent', { enabled: false }, REFILL_DEFAULTS],
      ['{}', { defaults: {} }, normalizeNodeDefaults(null)],
      ['null', { defaults: null }, undefined],
      ['undefined', { defaults: undefined }, REFILL_DEFAULTS],
      ['unreadable', { defaults: 5 }, REFILL_DEFAULTS],
    ]) {
      const world = economyWorld(stored);
      await world.service.setSystemEconomy({ systemId: SYS, patch: { nodes } });
      assert.deepEqual(world.reload().nodes.defaults, expected, label);
    }
  });

  it('as a whole block keeps stored defaults unless it names them', async () => {
    for (const [label, economy, expected] of [
      ['stamina only, no nodes', { stamina: { enabled: false } }, REFILL_DEFAULTS],
      [
        'as the economy view sends it',
        normalizeGatheringEconomy({ stamina: { enabled: true } }),
        REFILL_DEFAULTS,
      ],
      ['naming null', { nodes: { enabled: true, defaults: null } }, undefined],
      ['undefined', { nodes: { enabled: true, defaults: undefined } }, REFILL_DEFAULTS],
    ]) {
      const world = economyWorld(stored);
      await world.service.setSystemEconomy({ systemId: SYS, economy });
      assert.deepEqual(world.stored().nodes.defaults, expected, label);
    }
  });

  it('refuses a patch that is no object, where an empty one changes nothing', async () => {
    for (const patch of [null, [], 'nodes', 0]) {
      const world = economyWorld(stored);
      const answer = await world.service.setSystemEconomy({ systemId: SYS, patch });
      assert.equal(answer, null, String(patch));
      assert.deepEqual(world.stored(), stored);
      assert.deepEqual(world.hooks, []);
    }
    const world = economyWorld(stored);
    const answer = await world.service.setSystemEconomy({ systemId: SYS, patch: {} });
    assert.equal(answer.stamina.max, '10');
  });

  it('as a stamina patch replaces a named key whole', async () => {
    const regen = { policy: 'overTime', unit: 'days', amount: '2' };
    const world = economyWorld({ ...stored, stamina: { enabled: true, max: '10', regen } });
    const patch = { stamina: { regen: { amount: '3' } } };
    const answer = await world.service.setSystemEconomy({ systemId: SYS, patch });
    assert.equal(answer.stamina.max, '10');
    assert.equal(answer.stamina.regen.amount, '3');
    assert.equal(answer.stamina.regen.policy, 'none');
  });

  it('as a nodes patch never moves the stamina switch of a legacy block', async () => {
    const world = economyWorld({ mode: 'stamina' });
    await world.service.setSystemEconomy({ systemId: SYS, patch: { nodes: { defaults: {} } } });
    assert.equal(world.reload().stamina.enabled, true);
    assert.equal(world.reload().nodes.enabled, false);
  });

  it('fires one hook after the write, with the merged block it returns', async () => {
    const world = economyWorld(stored);
    const answer = await world.service.setSystemEconomy({
      systemId: SYS,
      patch: { nodes: { defaults: { max: 9 } } },
    });
    assert.equal(world.hooks.length, 1);
    const [{ name, payload, stored: atHook }] = world.hooks;
    assert.equal(name, 'fabricate.gathering.economyUpdated');
    assert.deepEqual(payload.economy, answer);
    assert.equal(answer.nodes.defaults.max, 9);
    assert.equal(answer.stamina.max, '10', 'the merged block, not the patch');
    assert.deepEqual(atHook.systems[SYS].economy, answer, 'the write landed before the hook');
  });

  it('fires no hook for a patch that changes nothing, or for a failed write', async () => {
    const same = economyWorld(stored);
    const before = structuredClone(same.stored());
    const answer = await same.service.setSystemEconomy({
      systemId: SYS,
      patch: { nodes: { enabled: true } },
    });
    assert.deepEqual(same.hooks, []);
    assert.deepEqual(same.stored(), before, 'nothing written');
    assert.equal(answer.nodes.defaults.max, REFILL_DEFAULTS.max);
    const failed = economyWorld(stored, { failWrite: true });
    await assert.rejects(
      failed.service.setSystemEconomy({ systemId: SYS, patch: { nodes: { enabled: false } } })
    );
    assert.deepEqual(failed.hooks, []);
  });

  it('is refused for a player and writes nothing', async () => {
    const write = async (isGM) => {
      const world = economyWorld(stored);
      const previous = globalThis.game;
      Object.assign(globalThis, { game: { user: { id: 'user', isGM } } });
      try {
        const facade = Object.assign(new Fabricate(), {
          ready: true,
          gatheringRichStateService: world.service,
        });
        await facade.setGatheringEconomy({ systemId: SYS, patch: { nodes: { defaults: null } } });
      } catch {
        // The refusal is what the player's write meets.
      } finally {
        Object.assign(globalThis, { game: previous });
      }
      return world.stored().nodes.defaults;
    };
    assert.deepEqual(await write(false), REFILL_DEFAULTS);
    assert.equal(await write(true), undefined, 'the control: a GM clears them');
  });
});

describe('every site that reads or rewrites the economy keeps the defaults', () => {
  const economy = {
    stamina: { enabled: false },
    nodes: { enabled: true, defaults: REFILL_DEFAULTS },
  };

  it('the economy read and the config normaliser', () => {
    const { service } = economyWorld(economy);
    assert.deepEqual(service.systemEconomy(SYS).nodes.defaults, REFILL_DEFAULTS);
    assert.deepEqual(service._config().systems[SYS].economy.nodes.defaults, REFILL_DEFAULTS);
  });

  it("the admin store's edit", async () => {
    const world = openGatheringWorld();
    await world.rich.setSystemEconomy({
      systemId: SYS,
      patch: { nodes: { defaults: REFILL_DEFAULTS } },
    });
    await world.store.updateGatheringRules(SYS, { revealPolicy: 'onAttempt' });
    assert.equal(world.sys1().rules.revealPolicy, 'onAttempt', 'the edit landed');
    assert.deepEqual(world.sys1().economy.nodes.defaults, REFILL_DEFAULTS);
  });

  // Each migration rewrites this block: a `none` mode a legacy environment names, a `mode` to
  // drop and an `elapsedTime` regeneration to rename.
  const legacyEnvironment = { id: 'env', craftingSystemId: SYS, economyMode: 'nodes' };
  for (const [name, migrate] of [
    [
      'migrateGatheringEconomy',
      (config) => migrateGatheringEconomy(config, [legacyEnvironment]).gatheringConfig,
    ],
    [
      'migrateGatheringLimitationToggles',
      (config) => migrateGatheringLimitationToggles(config).gatheringConfig,
    ],
    ['migrateStaminaRegenPolicy', (config) => migrateStaminaRegenPolicy(config).gatheringConfig],
  ]) {
    it(`the ${name} migration`, () => {
      const legacy = {
        mode: 'none',
        stamina: { regen: { policy: 'elapsedTime' } },
        nodes: { defaults: REFILL_DEFAULTS },
      };
      const config = { systems: { [SYS]: { economy: legacy } } };
      const migrated = migrate(config);
      assert.notEqual(migrated, config, 'the migration rewrote the block');
      assert.deepEqual(migrated.systems[SYS].economy.nodes.defaults, REFILL_DEFAULTS);
    });
  }
});

describe('an older build reading the new shape', () => {
  it('reads refill as one node per interval and drops what it does not know', () => {
    // An older build knows no `refill` and no `defaults`: an unknown gain mode reads as one node
    // per interval, and its economy normaliser kept only the switch, as this one keeps only the
    // keys it knows.
    assert.equal(
      normalizeRespawn({ policy: 'overTime', gainMode: 'later-rule' }).gainMode,
      'guaranteed'
    );
    const read = normalizeGatheringEconomy({ nodes: { enabled: true, laterKey: 1 } });
    assert.deepEqual(read.nodes, { enabled: true });
  });
});
