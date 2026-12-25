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

/**
 * Services over one stored block, merged per key as the service merges a patch; `answer(call)`
 * decides each write's answer. `patches` keeps each call's patch and `writes` its `nodes`.
 */
function fakeServices(nodes, { answer } = {}) {
  let economy = { stamina: { enabled: false }, nodes };
  const writes = [];
  const patches = [];
  const errors = [];
  const services = {
    getGatheringEconomy: () => structuredClone(economy),
    setGatheringEconomy(call) {
      patches.push(structuredClone(call.patch));
      writes.push(structuredClone(call.patch.nodes));
      if (answer) return answer(call);
      economy = { ...economy, nodes: { ...economy.nodes, ...structuredClone(call.patch.nodes) } };
      return Promise.resolve(structuredClone(economy));
    },
    notify: {
      error: (message) => {
        errors.push(message);
      },
    },
  };
  return { services, writes, patches, errors, stored: () => economy.nodes };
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
const typeDice = (root, value) => {
  const input = root.querySelector(S.dice);
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  return input;
};
/** Each write names the nodes half alone, and in it only `part`. */
const onlyPart = (world, part) => {
  assert.ok(world.patches.length > 0, 'something was written');
  for (const patch of world.patches) {
    assert.deepEqual(Object.keys(patch), ['nodes'], 'the stamina half is never sent');
    assert.deepEqual(Object.keys(patch.nodes), [part]);
  }
};

describe('the Resource nodes card', () => {
  it('switched off: one line, no defaults or strip, and the defaults stay stored', async () => {
    const world = fakeServices({ enabled: false, defaults: DEFAULTS });
    const root = await mountCard(world.services);
    const toggle = root.querySelector(S.switch);
    assert.equal(toggle.tagName, 'BUTTON', 'a native button, so Space and Enter press it');
    assert.equal(toggle.getAttribute('role'), 'switch');
    assert.equal(toggle.getAttribute('aria-checked'), 'false');
    const off = root.querySelector(S.off);
    assert.equal(off.textContent.trim(), rendered(`${COPY}.Off`));
    assert.ok(off.parentElement.textContent.includes(rendered(`${COPY}.Help`)), 'one caption');
    assert.ok(root.querySelector(S.defaults) === null);
    assert.ok(root.querySelector(S.strip) === null);
    toggle.click();
    flushSync();
    assert.deepEqual(world.writes, [{ enabled: true }]);
    onlyPart(world, 'enabled');
    assert.deepEqual(world.stored().defaults, DEFAULTS);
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

  it('summarises stored dice, and never dice that cannot be rolled', async () => {
    const respawn = { policy: 'overTime', gainMode: 'expression', amountExpression: '1d3' };
    const root = await mountCard(fakeServices({ enabled: true, defaults: { respawn } }).services);
    const day = rendered(`${COPY}.Interval.days`);
    const stored = rendered(`${COPY}.Dice`, { formula: '1d3', interval: day });
    assert.ok(summary(root).endsWith(stored));
    typeDice(root, 'two dice').dispatchEvent(new Event('blur'));
    flushSync();
    assert.ok(summary(root).endsWith(stored), 'a held draft is not the rule');
    harness.remount();
    const bad = { ...respawn, amountExpression: 'two dice' };
    const unreadable = await mountCard(
      fakeServices({ enabled: true, defaults: { respawn: bad } }).services
    );
    const neutral = rendered(`${COPY}.DiceUnreadable`, { interval: day });
    assert.ok(summary(unreadable).endsWith(neutral));
    assert.ok(!summary(unreadable).includes('two dice'));
  });

  it('writes once per stepper press, the defaults alone and whole each time', async () => {
    const world = fakeServices({ enabled: true, defaults: DEFAULTS });
    const root = await mountCard(world.services);
    for (let i = 0; i < 3; i += 1) press(root, S.count);
    assert.deepEqual(
      world.writes,
      [6, 7, 8].map((max) => ({ defaults: { ...DEFAULTS, max } }))
    );
    onlyPart(world, 'defaults');
    await settle();
    assert.equal(world.stored().defaults.max, 8);
    assert.equal(world.stored().enabled, true);
  });

  it('keeps a stored Chance and the depletion timing when another field changes', async () => {
    const chance = { policy: 'overTime', gainMode: 'chance', chance: 0.5 };
    const world = fakeServices({ enabled: true, defaults: { respawn: chance } });
    const root = await mountCard(world.services);
    press(root, S.count);
    assert.equal(world.writes[0].defaults.respawn.gainMode, 'chance');
    assert.equal(world.writes[0].defaults.respawn.chance, 0.5);
    harness.remount();
    const timed = fakeServices({ enabled: true, defaults: DEFAULTS });
    const other = await mountCard(timed.services);
    chooseSelectOption(other, '[data-gathering-task-node-respawn]', 'nonRegenerating');
    flushSync();
    const never = { ...DEFAULTS.respawn, policy: 'nonRegenerating' };
    assert.deepEqual(timed.writes, [
      { defaults: normalizeNodeDefaults({ ...DEFAULTS, respawn: never }) },
    ]);
    assert.equal(timed.writes[0].defaults.depletionTiming, 'onSuccess');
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
    count.value = '';
    count.dispatchEvent(new Event('input', { bubbles: true }));
    count.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    count.dispatchEvent(new Event('blur'));
    flushSync();
    assert.deepEqual(world.writes, [], 'leaving, pressing past 1 and emptying it write nothing');
    assert.equal(root.querySelector(S.count).value, '1');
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
    const type = (value) => typeDice(root, value);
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
    assert.deepEqual(world.errors, [], 'and reports nothing: the newer write carries the value');
  });

  it('reports a refused write for a system the GM has left', async () => {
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
    harness.setProps({ systemId: 'sys-2' });
    flushSync();
    answers[0](null);
    await settle();
    assert.equal(world.errors.length, 1);
    assert.equal(root.querySelector(S.announce).textContent.trim(), '', 'nothing restored there');
  });

  it('restores only the refused part, keeping the other part the GM changed', async () => {
    const world = fakeServices(
      { enabled: true, defaults: DEFAULTS },
      { answer: ({ patch }) => ('enabled' in patch.nodes ? new Promise(() => {}) : null) }
    );
    const root = await mountCard(world.services);
    press(root, S.count);
    root.querySelector(S.switch).click();
    flushSync();
    await settle();
    flushSync();
    assert.equal(root.querySelector(S.switch).getAttribute('aria-checked'), 'false');
    assert.equal(world.errors.length, 1, 'the refused count write is reported');
    root.querySelector(S.switch).click();
    flushSync();
    assert.equal(root.querySelector(S.count).value, '5', 'the stored count is back');
  });

  it('drops a held formula when the rule changes', async () => {
    const respawn = { policy: 'overTime', gainMode: 'expression', amountExpression: '1d3' };
    const world = fakeServices({ enabled: true, defaults: { respawn } });
    const root = await mountCard(world.services);
    typeDice(root, 'two dice').dispatchEvent(new Event('blur'));
    flushSync();
    chooseSelectOption(root, '[data-gathering-task-node-gain-mode]', 'refill');
    flushSync();
    chooseSelectOption(root, '[data-gathering-task-node-gain-mode]', 'expression');
    flushSync();
    assert.equal(root.querySelector(S.dice).value, '1d3', 'the stored formula, not the draft');
    typeDice(root, 'two dice').dispatchEvent(new Event('blur'));
    flushSync();
    chooseSelectOption(root, '[data-gathering-task-node-respawn]', 'manual');
    flushSync();
    chooseSelectOption(root, '[data-gathering-task-node-respawn]', 'overTime');
    flushSync();
    assert.equal(root.querySelector(S.dice).value, '1d3', 'also after a change of policy');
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

  const realServices = (world) => ({
    getGatheringEconomy: ({ systemId }) => world.rich.systemEconomy(systemId),
    setGatheringEconomy: (call) => world.rich.setSystemEconomy(call),
  });

  it('keeps defaults another GM stored while the card was open', async () => {
    const world = gatedWorld({ enabled: false });
    const root = await mountCard(realServices(world));
    const stored = world.rich.setSystemEconomy({
      systemId: 'sys-1',
      patch: { nodes: { defaults: DEFAULTS } },
    });
    await world.release();
    await stored;
    root.querySelector(S.switch).click();
    flushSync();
    await world.release();
    assert.deepEqual(world.stored(), { enabled: true, defaults: DEFAULTS });
  });

  it('leaves the stamina half as stored when a default changes', async () => {
    const world = gatedWorld({ enabled: true, defaults: DEFAULTS });
    const config = world.read('gatheringConfig');
    const stamina = { enabled: true, max: '12', regen: { policy: 'none' } };
    config.systems['sys-1'].economy.stamina = stamina;
    const seeded = world.write('gatheringConfig', config);
    await world.release();
    await seeded;
    const before = world.rich.systemEconomy('sys-1').stamina;
    const root = await mountCard(realServices(world));
    press(root, S.count);
    await world.release();
    assert.equal(world.stored().defaults.max, 6);
    assert.deepEqual(world.rich.systemEconomy('sys-1').stamina, before);
  });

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
