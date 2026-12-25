/**
 * The Economy tab's Resource nodes card, mounted: its states, the summary and strip it reads, and
 * how its writes land. Each edit sends the whole draft as `patch: { nodes }`, at once.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { Fabricate } from '../../src/bootstrap/Fabricate.js';
import { nextGatheringEconomy } from '../../src/systems/gatheringEconomyConfig.js';
import { normalizeNodeDefaults } from '../../src/systems/gatheringNodeConfig.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, selectOptionValues } from '../helpers/select-control.js';
import {
  createMountedComponentHarness,
  SEARCHABLE_POPOVER_RAW_MODULES,
  SELECT_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const { flushSync } = await import('../../node_modules/svelte/src/index-client.js');

const COPY = 'FABRICATE.Admin.Manager.Economy.NodesCard';
const CARD = 'src/ui/svelte/apps/manager/gathering-settings/GatheringNodeEconomyCard.svelte';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-node-economy-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...SEARCHABLE_POPOVER_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/announceAfterFocus.js',
    'src/ui/svelte/components/stepperLabels.js',
    'src/ui/svelte/apps/manager/gatheringTaskSelectOptions.js',
    'src/utils/rollFormulaRollability.js',
    'src/systems/gatheringNodeConfig.js',
    'src/systems/gatheringPoolWriteKey.js',
    'src/utils/scalars.js',
    'src/ui/svelte/apps/manager/environment/recordNodePool.js',
    'src/ui/svelte/apps/manager/gathering-settings/nodeEconomyCopy.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Stepper.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Caption.svelte',
    'src/ui/svelte/components/Well.svelte',
    ...SELECT_COMPILED_MODULES,
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/RollDataExpressionInput.svelte',
    'src/ui/svelte/apps/manager/gathering-task/NodePoolFields.svelte',
    CARD,
  ],
  componentPath: CARD,
});

const settle = () => new Promise((done) => setTimeout(done, 0));
const S = {
  switch: ':scope [data-economy-nodes-switch]',
  off: ':scope [data-economy-nodes-off]',
  defaults: ':scope [data-economy-node-defaults]',
  summary: ':scope [data-economy-node-summary]',
  strip: ':scope [data-economy-node-strip]',
  count: ':scope [data-gathering-task-node-count]',
  dice: ':scope [data-gathering-task-node-amount]',
  added: ':scope [data-gathering-task-node-gain-amount]',
  every: ':scope [data-gathering-task-node-interval]',
  announce: ':scope [data-economy-nodes-announcement]',
};
const DEFAULTS = normalizeNodeDefaults({ max: 5, depletionTiming: 'onSuccess' });

/** Services over one stored block; `answer(call)` decides each write's answer. */
function fakeServices(nodes, { answer } = {}) {
  let economy = { stamina: { enabled: false }, nodes };
  const writes = [];
  const errors = [];
  const services = {
    getGatheringEconomy: () => structuredClone(economy),
    setGatheringEconomy(call) {
      writes.push(structuredClone(call.patch.nodes));
      if (answer) return answer(call);
      economy = { ...economy, ...structuredClone(call.patch) };
      return Promise.resolve(structuredClone(economy));
    },
    notify: {
      error: (message) => {
        errors.push(message);
      },
    },
  };
  return { services, writes, errors, stored: () => economy.nodes };
}

/** A dice engine that rolls `NdX` and plain numbers only. */
class Roll {
  total = 0;

  constructor(formula) {
    if (!/^(\d*d\d+|\d+)$/.test(formula.trim())) throw new Error(`cannot roll ${formula}`);
  }
  evaluateSync() {
    this.total = 1;
  }
}

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  Reflect.set(globalThis, 'Roll', Roll);
});
after(() => {
  Reflect.deleteProperty(globalThis, 'Roll');
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const mountCard = (services, extra = {}) =>
  harness.mount({ services, systemId: 'sys-1', ...extra });
const press = (root, selector, step = 'increment') => {
  const input = root.querySelector(selector);
  input.closest('.fab-stepper').querySelector(`[data-stepper-${step}]`).click();
  flushSync();
};
const summary = (root) => root.querySelector(S.summary).textContent.trim();

describe('the Resource nodes card', () => {
  it('switched off: one line, no defaults or strip, and the defaults stay stored', async () => {
    const world = fakeServices({ enabled: false, defaults: DEFAULTS });
    const root = await mountCard(world.services);
    const toggle = root.querySelector(S.switch);
    assert.equal(toggle.tagName, 'BUTTON', 'a native button, so Space and Enter press it');
    assert.equal(toggle.getAttribute('role'), 'switch');
    assert.equal(toggle.getAttribute('aria-checked'), 'false');
    assert.equal(root.querySelector(S.off).textContent.trim(), rendered(`${COPY}.Off`));
    assert.ok(root.querySelector(S.defaults) === null);
    assert.ok(root.querySelector(S.strip) === null);
    toggle.click();
    flushSync();
    assert.deepEqual(world.writes, [{ enabled: true, defaults: DEFAULTS }]);
    assert.equal(toggle.getAttribute('aria-checked'), 'true');
    assert.ok(root.querySelector(S.defaults), 'the defaults open at once');
  });

  it('names its switch and its defaults group apart from the fields inside', async () => {
    const root = await mountCard(fakeServices({ enabled: true }).services);
    const named = (element, attribute) =>
      document.querySelector(`[id="${element.getAttribute(attribute)}"]`).textContent.trim();
    assert.equal(named(root.querySelector(S.switch), 'aria-labelledby'), rendered(`${COPY}.Title`));
    const group = root.querySelector(S.defaults);
    assert.equal(named(group, 'aria-labelledby'), rendered(`${COPY}.DefaultsTitle`));
    const wells = [...group.querySelectorAll(':scope [aria-label]')].map((well) =>
      well.getAttribute('aria-label')
    );
    assert.ok(!wells.includes(rendered(`${COPY}.DefaultsTitle`)));
  });

  it('reads every summary sentence, singular and plural', async () => {
    const cases = [
      [{ max: 1, depletionTiming: 'onSuccess' }, 'StartSuccessOne', {}],
      [{ max: 4, depletionTiming: 'onSuccess' }, 'StartSuccess', { count: 4 }],
      [{ max: 1 }, 'StartAttemptOne', {}],
      [{ max: 3 }, 'StartAttempt', { count: 3 }],
    ];
    for (const [defaults, key, data] of cases) {
      const root = await mountCard(fakeServices({ enabled: true, defaults }).services);
      assert.ok(summary(root).startsWith(rendered(`${COPY}.${key}`, data)), key);
      harness.remount();
    }
    const day = rendered(`${COPY}.Interval.days`);
    const threeHours = rendered(`${COPY}.Interval.hoursMany`, { count: 3 });
    const over = (rule) => ({
      policy: 'overTime',
      intervalUnit: 'days',
      intervalAmount: 1,
      ...rule,
    });
    const respawns = [
      [over({ gainMode: 'guaranteed', gainAmount: 1 }), 'RegainOne', { interval: day }],
      [over({ gainMode: 'guaranteed', gainAmount: 2 }), 'Regain', { amount: 2, interval: day }],
      [
        over({ gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 3 }),
        'Refill',
        { interval: threeHours },
      ],
      [
        over({ gainMode: 'expression', amountExpression: '1d3' }),
        'Dice',
        { formula: '1d3', interval: day },
      ],
      [over({ gainMode: 'chance', chance: 0.5 }), 'Chance', { interval: day }],
      [{ policy: 'manual' }, 'Manual', {}],
      [{ policy: 'nonRegenerating' }, 'Never', {}],
    ];
    for (const [respawn, key, data] of respawns) {
      const root = await mountCard(fakeServices({ enabled: true, defaults: { respawn } }).services);
      assert.ok(summary(root).endsWith(rendered(`${COPY}.${key}`, data)), key);
      harness.remount();
    }
  });

  it('writes once per stepper press, the whole draft each time', async () => {
    const world = fakeServices({ enabled: true, defaults: DEFAULTS });
    const root = await mountCard(world.services);
    for (let i = 0; i < 3; i += 1) press(root, S.count);
    assert.deepEqual(
      world.writes.map((nodes) => nodes.defaults.max),
      [6, 7, 8]
    );
    assert.ok(world.writes.every((nodes) => nodes.enabled === true && nodes.defaults.respawn));
    await settle();
    assert.equal(world.stored().defaults.max, 8);
  });

  it('keeps the count at least 1 with no maximum, and focus alone writes nothing', async () => {
    const world = fakeServices({ enabled: true, defaults: normalizeNodeDefaults({ max: 1 }) });
    const root = await mountCard(world.services);
    const count = root.querySelector(S.count);
    assert.equal(count.min, '1');
    assert.equal(count.max, '');
    count.focus();
    count.blur();
    flushSync();
    press(root, S.count, 'decrement');
    assert.deepEqual(world.writes, [], 'neither leaving the field nor pressing past 1 writes');
  });

  it('pins no hint when the nodes added are above the pool size', async () => {
    const respawn = { policy: 'overTime', gainMode: 'guaranteed', gainAmount: 9 };
    const root = await mountCard(
      fakeServices({ enabled: true, defaults: { max: 2, respawn } }).services
    );
    const added = root.querySelector(S.added);
    assert.equal(added.value, '9');
    assert.equal(added.getAttribute('aria-invalid'), null);
    assert.ok(root.querySelector(':scope [data-gathering-task-node-interval-error]') === null);
  });

  it('hides Every for manual and never, and offers Chance only when stored', async () => {
    const world = fakeServices({ enabled: true, defaults: { respawn: { policy: 'manual' } } });
    const root = await mountCard(world.services);
    assert.ok(root.querySelector(S.every) === null);
    chooseSelectOption(root, '[data-gathering-task-node-respawn]', 'overTime');
    flushSync();
    assert.ok(root.querySelector(S.every));
    const offered = selectOptionValues(root, '[data-gathering-task-node-gain-mode]');
    assert.deepEqual(
      offered.toSorted((a, b) => a.localeCompare(b)),
      ['expression', 'guaranteed', 'refill']
    );
    harness.remount();
    const chance = { policy: 'overTime', gainMode: 'chance', chance: 0.5 };
    const stored = await mountCard(
      fakeServices({ enabled: true, defaults: { respawn: chance } }).services
    );
    assert.ok(
      selectOptionValues(stored, '[data-gathering-task-node-gain-mode]').includes('chance')
    );
  });

  it('writes a formula on Enter or leaving it, once, and only one that rolls', async () => {
    const respawn = { policy: 'overTime', gainMode: 'expression', amountExpression: '1d3' };
    const world = fakeServices({ enabled: true, defaults: { respawn } });
    const root = await mountCard(world.services);
    const type = (value) => {
      const input = root.querySelector(S.dice);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      flushSync();
      return input;
    };
    type('2d').dispatchEvent(new Event('blur'));
    type('@abilities.con.mod').dispatchEvent(new Event('blur'));
    flushSync();
    assert.deepEqual(world.writes, [], 'nothing that cannot be rolled is written');
    const input = type('2d4');
    assert.deepEqual(world.writes, [], 'typing alone writes nothing');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new Event('blur'));
    flushSync();
    assert.deepEqual(
      world.writes.map((nodes) => nodes.defaults.respawn.amountExpression),
      ['2d4']
    );
  });

  for (const [how, answer] of [
    ['answers nothing', async () => null],
    [
      'fails',
      async () => {
        throw new Error('the world refused');
      },
    ],
  ]) {
    it(`puts the stored block back and says so when the newest write ${how}`, async () => {
      const world = fakeServices({ enabled: true, defaults: DEFAULTS }, { answer });
      const root = await mountCard(world.services);
      press(root, S.count);
      assert.equal(root.querySelector(S.count).value, '6');
      await settle();
      flushSync();
      const refusal = rendered('FABRICATE.Admin.Manager.GatheringSettings.Rules.SaveFailed');
      assert.equal(root.querySelector(S.count).value, '5', 'the control shows the stored count');
      assert.deepEqual(world.errors, [refusal]);
      assert.equal(root.querySelector(S.announce).textContent.trim(), refusal);
    });
  }

  it('never lets a late answer overwrite a newer edit', async () => {
    const answers = [];
    const world = fakeServices(
      { enabled: true, defaults: DEFAULTS },
      {
        answer: () =>
          new Promise((done) => {
            answers.push(done);
          }),
      }
    );
    const root = await mountCard(world.services);
    press(root, S.count);
    press(root, S.count);
    await settle();
    answers[1]({ nodes: world.writes[1] });
    answers[0](null);
    await settle();
    flushSync();
    assert.equal(root.querySelector(S.count).value, '7', 'the older refusal restores nothing');
    assert.equal(world.errors.length, 1, 'but it is still reported');
  });

  it('discards an unsaved formula when the system changes', async () => {
    const respawn = { policy: 'overTime', gainMode: 'expression', amountExpression: '1d3' };
    const world = fakeServices({ enabled: true, defaults: { respawn } });
    const root = await mountCard(world.services);
    const input = root.querySelector(S.dice);
    input.value = '4d6';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    harness.setProps({ systemId: 'sys-2' });
    flushSync();
    root.querySelector(S.dice)?.dispatchEvent(new Event('blur'));
    flushSync();
    assert.deepEqual(world.writes, []);
    assert.equal(root.querySelector(S.dice).value, '1d3');
  });
});

describe('the pool strip', () => {
  const pool = (id, policy) => ({ id, nodes: { max: 3, respawn: { policy } } });
  const lines = (root) => root.querySelector(S.strip).getAttribute('data-economy-node-strip');

  it('says no task has a pool yet', async () => {
    const root = await mountCard(fakeServices({ enabled: true }).services, {
      tasks: [{ id: 't' }],
    });
    assert.equal(lines(root), 'none');
    assert.ok(root.querySelector(S.strip).textContent.includes(rendered(`${COPY}.NoPools`)));
  });

  it('counts an unseeded pool as full and names each kind of empty pool', async () => {
    const tasks = [
      pool('a', 'overTime'),
      pool('b', 'manual'),
      pool('c', 'nonRegenerating'),
      pool('d', 'manual'),
    ];
    const environments = [
      { id: 'e1', nodeRuntime: { a: { current: 0 }, b: { current: 0 }, d: {} } },
      { id: 'e2', nodeRuntime: { c: { current: 0 } } },
    ];
    const root = await mountCard(fakeServices({ enabled: true }).services, {
      tasks,
      environments,
    });
    assert.equal(lines(root), 'pools refilling restock gone');
    const text = root.querySelector(S.strip).textContent;
    assert.ok(text.includes(rendered(`${COPY}.Pools`, { count: 4 })));
    assert.ok(text.includes(rendered(`${COPY}.RestockOne`)), 'd is unseeded, so full');
  });

  it('says none is empty, and opens environments', async () => {
    let opened = 0;
    const root = await mountCard(fakeServices({ enabled: true }).services, {
      tasks: [pool('a', 'manual')],
      environments: [{ id: 'e1', nodeRuntime: { a: { current: 2 } } }],
      onOpenEnvironments: () => (opened += 1),
    });
    assert.equal(lines(root), 'pools none-empty');
    root.querySelector(':scope [data-economy-node-environments]').click();
    assert.equal(opened, 1);
  });
});

describe('the Resource nodes card over the real service', () => {
  /** A world setting whose writes wait for an acknowledgement, released newest first. */
  function gatedWorld(defaults) {
    const settings = {
      gatheringConfig: { systems: { 'sys-1': { tasks: [], economy: { nodes: defaults } } } },
    };
    const pending = [];
    const read = (key) => structuredClone(settings[key]);
    const write = (key, value) =>
      new Promise((done) => {
        pending.push(() => {
          settings[key] = structuredClone(value);
          done();
        });
      });
    const rich = new GatheringRichStateService({
      getSetting: read,
      setSetting: write,
      hooks: null,
    });
    const release = async () => {
      for (let round = 0; round < 50; round += 1) {
        await settle();
        while (pending.length > 0) pending.pop()();
      }
    };
    const stored = () => settings.gatheringConfig.systems['sys-1'].economy.nodes;
    return { rich, read, write, release, stored };
  }
  const counted = (services) => {
    const calls = [];
    const set = services.setGatheringEconomy;
    return {
      calls,
      services: {
        ...services,
        setGatheringEconomy: (call) => {
          calls.push(call);
          return set(call);
        },
      },
    };
  };

  it('stores the last of three quick presses, one write each', async () => {
    const world = gatedWorld({ enabled: true, defaults: DEFAULTS });
    const { services, calls } = counted({
      getGatheringEconomy: ({ systemId }) => world.rich.systemEconomy(systemId),
      setGatheringEconomy: (call) => world.rich.setSystemEconomy(call),
    });
    const root = await mountCard(services);
    for (let i = 0; i < 3; i += 1) press(root, S.count);
    await world.release();
    assert.equal(calls.length, 3);
    assert.equal(world.stored().defaults.max, 8);
  });

  it('a write that skips the queue loses the last press, so the test above can fail', async () => {
    const world = gatedWorld({ enabled: true, defaults: DEFAULTS });
    const services = {
      getGatheringEconomy: ({ systemId }) => world.rich.systemEconomy(systemId),
      setGatheringEconomy: async ({ systemId, patch }) => {
        const config = world.read('gatheringConfig');
        const slice = config.systems[systemId];
        slice.economy = nextGatheringEconomy(slice.economy, { patch });
        await world.write('gatheringConfig', config);
        return slice.economy;
      },
    };
    const root = await mountCard(services);
    for (let i = 0; i < 3; i += 1) press(root, S.count);
    await world.release();
    assert.notEqual(world.stored().defaults.max, 8);
  });

  it('refuses a player, writes nothing, and puts the stored block back', async () => {
    const world = gatedWorld({ enabled: true, defaults: DEFAULTS });
    const facade = Object.assign(Object.create(Fabricate.prototype), {
      _requireReady() {},
      gatheringRichStateService: world.rich,
    });
    const previous = globalThis.game.user;
    globalThis.game.user = { isGM: false };
    const errors = [];
    try {
      const root = await mountCard({
        getGatheringEconomy: ({ systemId }) => world.rich.systemEconomy(systemId),
        setGatheringEconomy: (call) => facade.setGatheringEconomy(call),
        notify: {
          error: (message) => {
            errors.push(message);
          },
        },
      });
      press(root, S.count);
      await world.release();
      flushSync();
      assert.equal(world.stored().defaults.max, 5);
      assert.equal(root.querySelector(S.count).value, '5');
      assert.equal(errors.length, 1);
    } finally {
      globalThis.game.user = previous;
    }
  });
});
