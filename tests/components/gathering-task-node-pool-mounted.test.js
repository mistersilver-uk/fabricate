/**
 * The gathering task's Resource node card, mounted in the editor: each state it draws, Add node
 * pool's copy of the defaults, the stored rules it reads back, and the dice field's error.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { newPoolFromDefaults } from '../../src/systems/gatheringNodeConfig.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { seededRollClass } from '../helpers/seededRoll.js';
import { chooseSelectOption, selectTriggerText } from '../helpers/select-control.js';

const ECONOMY = 'FABRICATE.Admin.Manager.Economy';
const POOL = `${ECONOMY}.NodePool`;
const harness = createGatheringTaskEditorHarness('fabricate-gathering-node-pool-');
// '1d3' rolls; 'two dice' and the character read do not.
const { Roll } = seededRollClass({ maxima: { '1d3': 3 }, unparsable: ['two dice'] });

let restoreI18n;
let priorRoll;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  priorRoll = globalThis.Roll;
  Object.assign(globalThis, { Roll });
});
after(() => {
  Object.assign(globalThis, { Roll: priorRoll });
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const DEFAULTS = Object.freeze({
  max: 5,
  depletionTiming: 'onSuccess',
  respawn: { policy: 'overTime', gainMode: 'refill', intervalUnit: 'hours', intervalAmount: 12 },
});
const overTime = (rule = {}) => ({
  policy: 'overTime',
  intervalUnit: 'days',
  intervalAmount: 1,
  gainMode: 'guaranteed',
  ...rule,
});
const pool = (respawn, rest = {}) => ({ enabled: true, max: 4, current: 4, respawn, ...rest });

/** Mount the Overview with `nodes` on the task, recording and feeding back every patch. */
async function mountCard({ nodes = undefined, enabled = true, defaults = null } = {}) {
  const updates = [];
  let task = { id: 'task-1', name: 'Forage', dropRows: [], ...(nodes !== undefined && { nodes }) };
  const root = await harness.mount({
    task,
    activeTab: 'overview',
    nodeEconomy: { enabled, defaults },
    onUpdateTask: (patch) => {
      updates.push(structuredClone(patch));
      task = { ...task, ...patch };
    },
  });
  const sync = () => harness.setProps({ task });
  const $ = (selector) => root.querySelector(selector);
  return { root, updates, sync, $, task: () => task };
}

const hint = (view) => view.$('[data-gathering-task-nodes-hint]')?.dataset.gatheringTaskNodesHint;
const FIELDS = '[data-gathering-task-node-count], [data-gathering-task-node-deplete]';

describe('the Resource node card states', () => {
  it('offers Add node pool for a task with no pool, and draws no fields', async () => {
    const view = await mountCard();
    assert.equal(hint(view), 'no-pool');
    assert.ok(view.$('[data-gathering-task-node-add]'), 'the button is drawn');
    assert.equal(
      view.root.querySelectorAll(FIELDS).length,
      0,
      'Deplete and Respawn cannot create a pool'
    );
  });

  it('says nodes are off with no fields, whether or not the task keeps a pool', async () => {
    for (const [nodes, state] of [
      [undefined, 'off'],
      [pool(overTime()), 'off-kept'],
    ]) {
      const view = await mountCard({ nodes, enabled: false });
      assert.equal(hint(view), state);
      assert.equal(view.root.querySelectorAll(FIELDS).length, 0);
      assert.ok(!view.$('[data-gathering-task-node-add]'), 'nodes off offers no new pool');
      assert.equal(view.updates.length, 0, 'and writes nothing to the kept pool');
      harness.remount();
    }
  });

  it('loads a stored max of 0 as a pool whose count can be set or cleared', async () => {
    const view = await mountCard({
      nodes: { enabled: true, max: 0, respawn: { policy: 'manual' } },
    });
    const count = view.$('[data-gathering-task-node-count]');
    assert.ok(count, 'the fields are drawn, so the GM can repair it');
    assert.equal(count.value, '', 'a count of 0 reads as no count');
    count.value = '3';
    count.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    assert.deepEqual([view.updates.at(-1).nodes.max, view.updates.at(-1).nodes.current], [3, 3]);
    count.value = '';
    count.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    assert.deepEqual(view.updates.at(-1), { nodes: null }, 'clearing it removes the pool');
  });
});

describe('Add node pool', () => {
  it('copies the defaults by value, so editing the draft leaves them unchanged', async () => {
    const defaults = structuredClone(DEFAULTS);
    const view = await mountCard({ defaults });
    view.$('[data-gathering-task-node-add]').click();
    assert.deepEqual(view.updates.at(-1), { nodes: newPoolFromDefaults(DEFAULTS) });
    await view.sync();
    assert.equal(view.$('[data-gathering-task-node-count]').value, '5', 'the fields take over');
    chooseSelectOption(view.root, '[data-gathering-task-node-gain-mode]', 'chance');
    view.task().nodes.respawn.intervalAmount = 99;
    assert.deepEqual(
      defaults,
      DEFAULTS,
      'neither the edit nor a mutation of the draft reaches them'
    );
  });

  it('copies the built-in pool when the system stores no defaults', async () => {
    const view = await mountCard();
    view.$('[data-gathering-task-node-add]').click();
    assert.deepEqual(view.updates.at(-1), { nodes: newPoolFromDefaults(null) });
  });
});

describe('the stored respawn rules', () => {
  const gainTrigger = '[data-gathering-task-node-gain-mode]';

  it('shows a stored refill and a stored amount, and an absent amount as 1', async () => {
    let view = await mountCard({ nodes: pool(overTime({ gainMode: 'refill' })) });
    assert.equal(selectTriggerText(view.root, gainTrigger), localized(`${POOL}.GainRefill`));
    harness.remount();
    view = await mountCard({ nodes: pool(overTime({ gainAmount: 3 })) });
    assert.equal(view.$('[data-gathering-task-node-gain-amount]').value, '3');
    harness.remount();
    view = await mountCard({ nodes: pool(overTime()) });
    assert.equal(view.$('[data-gathering-task-node-gain-amount]').value, '1');
    assert.equal(view.updates.length, 0, 'reading them writes nothing');
  });

  it('shows a stored interval of 0 and writes nothing until it is edited', async () => {
    const view = await mountCard({ nodes: pool(overTime({ intervalAmount: 0 })) });
    assert.equal(view.$('[data-gathering-task-node-interval]').value, '0');
    assert.equal(view.updates.length, 0);
  });

  it('starts Over world time at 1 day, and a blank dice expression at 1d3', async () => {
    const view = await mountCard({ nodes: pool({ policy: 'manual' }) });
    chooseSelectOption(view.root, '[data-gathering-task-node-respawn]', 'overTime');
    const { respawn } = view.updates.at(-1).nodes;
    assert.deepEqual([respawn.intervalUnit, respawn.intervalAmount], ['days', 1]);
    await view.sync();
    chooseSelectOption(view.root, gainTrigger, 'expression');
    assert.equal(view.updates.at(-1).nodes.respawn.amountExpression, '1d3');
  });

  it('keeps a stored interval when Over world time is chosen again', async () => {
    const view = await mountCard({
      nodes: pool({ policy: 'manual', intervalUnit: 'weeks', intervalAmount: 2 }),
    });
    chooseSelectOption(view.root, '[data-gathering-task-node-respawn]', 'overTime');
    const { respawn } = view.updates.at(-1).nodes;
    assert.deepEqual([respawn.intervalUnit, respawn.intervalAmount], ['weeks', 2]);
  });
});

describe('the dice expression field', () => {
  const CASES = [
    ['1d3', '', `${POOL}.DiceHelp`],
    ['two dice', 'true', `${POOL}.DiceError`],
    ['1d3 + @skills.sur', 'true', `${POOL}.DiceErrorData`],
  ];
  for (const [formula, invalid, key] of CASES) {
    it(`reads ${formula} as ${invalid ? 'invalid' : 'valid'}`, async () => {
      const view = await mountCard({
        nodes: pool(overTime({ gainMode: 'expression', amountExpression: formula })),
      });
      const input = view.$('[data-gathering-task-node-amount]');
      assert.equal(input.getAttribute('aria-invalid') ?? '', invalid);
      assert.equal(
        input.closest('.fabricate-field').classList.contains('is-invalid'),
        Boolean(invalid)
      );
      const described = view.root.querySelector(`[id="${input.getAttribute('aria-describedby')}"]`);
      assert.equal(described.textContent.trim(), localized(key), 'the error replaces the help');
      assert.equal(view.updates.length, 0, 'an unrollable formula is kept as stored');
    });
  }
});
