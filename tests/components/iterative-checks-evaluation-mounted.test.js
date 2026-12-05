/**
 * Checks › Crafting for an iterative system in each evaluation the lab registers (issue 3096): the
 * lab's own routed checks are mounted, each new case's expectSelector must resolve in the mount,
 * and the unset path of each (a tier with a null Difficulty Adjustment, which is identity, and a tier with no successes) is acted on.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { VIEW_LAB_CASES } from '../../scripts/lib/viewLabCases.js';
import { LAB_CHECK_STATES } from '../view-lab/world/labIterativeCheck.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/checks/ChecksView.svelte';

let View;
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

function closeChecks() {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  target = null;
}

/** The iterative Checks › Crafting screen over `routed`; `reopen` remounts over the last edit. */
async function openChecks(routed) {
  closeChecks();
  const state = { routed: structuredClone(routed), edits: [] };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    props: {
      activity: 'crafting',
      resolutionMode: 'iterative',
      get craftingCheck() {
        return state.routed;
      },
      activation: { crafting: { mode: 'iterative', optional: true, enabled: true } },
      onUpdateCraftingCheck: (next) => {
        state.edits.push(structuredClone(next));
        state.routed = next;
      },
    },
  });
  await settle();
  state.reopen = () => openChecks(state.routed);
  return state;
}

const $ = (selector) => target.querySelector(selector);
const all = (selector) => [...target.querySelectorAll(selector)];
const routedOf = (stateId) => LAB_CHECK_STATES[stateId].routed;
const caseOf = (id) => VIEW_LAB_CASES.find((viewCase) => viewCase.id === id);

async function typeInto(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

describe('Checks › Crafting, iterative evaluations (issue 3096)', () => {
  before(async () => {
    View = await managerComponent(VIEW);
  });

  afterEach(async () => {
    closeChecks();
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(disposeManagerSuite);

  it('resolves every new case expectSelector against its lab state', async () => {
    const evaluationCases = VIEW_LAB_CASES.filter(
      (viewCase) =>
        viewCase.id.startsWith('manager-checks-iterative-') &&
        LAB_CHECK_STATES[viewCase.query.iterative]?.routed.evaluation
    );
    const pairs = evaluationCases.map((viewCase) => [viewCase.id, viewCase.query.iterative]);
    for (const expected of [
      ['manager-checks-iterative-adjust', 'checkAdjust'],
      ['manager-checks-iterative-count', 'checkCount'],
      ['manager-checks-iterative-under', 'checkUnder'],
    ]) {
      assert.ok(
        pairs.some(([id, stateId]) => id === expected[0] && stateId === expected[1]),
        `the evaluation cases include ${expected[0]}`
      );
    }
    for (const [id, stateId] of pairs) {
      const viewCase = caseOf(id);
      await openChecks(routedOf(stateId));
      assert.ok(Boolean($(viewCase.expectSelector)), `${id}: ${viewCase.expectSelector}`);
    }
  });

  it('draws an adjustment stepper per tier, no DC, and names a tier with no Difficulty Adjustment', async () => {
    const state = await openChecks(routedOf('checkAdjust'));
    assert.equal(all('[data-routed-tiers] [data-tier-row] input[data-tier-adjustment]').length, 2);
    assert.equal(all('[data-routed-tiers] [data-tier-dc]').length, 0, 'no DC under an adjustment');
    assert.equal(all('[data-tier-adjustment-missing]').length, 0, 'both tiers carry a value');
    await press('[data-routed-tiers] [data-add-tier]');
    assert.equal(
      state.edits.at(-1).tiers.at(-1).adjustment ?? null,
      null,
      'an added tier is unset'
    );
    await state.reopen();
    const added = all('[data-routed-tiers] [data-tier-row]').at(-1);
    assert.ok(
      Boolean(added.querySelector('[data-tier-adjustment-missing]')),
      'an unset tier is named'
    );
    assert.ok(!added.querySelector('[data-tier-successes-missing]'), 'not as a successes tier');
  });

  it('draws a successes stepper per tier and names the tier with none set', async () => {
    const state = await openChecks(routedOf('checkCount'));
    const rows = all('[data-routed-tiers] [data-tier-row]');
    assert.deepEqual(
      rows.map((row) => [
        row.dataset.tierRow,
        row.querySelector('input[data-tier-successes]').value,
        Boolean(row.querySelector('[data-tier-successes-missing]')),
      ]),
      [
        ['delicate', '3', false],
        ['rough', '1', false],
        ['open', '', true],
      ],
      'only the unset tier is named missing'
    );
    assert.equal(all('[data-routed-tiers] [data-tier-dc]').length, 0, 'no DC under a count');
    const open = $('[data-tier-row="open"] input[data-tier-successes]');
    await typeInto(open, '2');
    assert.equal(state.edits.at(-1).tiers.find((tier) => tier.id === 'open').successes, 2);
    await state.reopen();
    assert.equal(all('[data-tier-successes-missing]').length, 0, 'setting it clears the name');
  });

  it('marks the panel as a roll-under evaluation and keeps the DC stepper per tier', async () => {
    await openChecks(routedOf('checkUnder'));
    assert.equal($('[data-checks-panel="crafting"]').dataset.checksEvaluationDirection, 'under');
    assert.equal(all('[data-routed-tiers] [data-tier-dc]').length, 2);
    await openChecks(routedOf('checkTiered'));
    assert.equal($('[data-checks-panel="crafting"]').dataset.checksEvaluationDirection, 'over');
  });
});

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}
