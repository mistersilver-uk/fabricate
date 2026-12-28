/**
 * Driving a Progressive gathering task's award steps in the player's task inspector: each step's
 * "This can go wrong" forecast moves with it, the keyboard keeps focus on the moved step and the
 * live region names the move, the totals follow the award mode, an unmount inside the debounce
 * still writes, any refused write cancels the start, and a step with no DC says so.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  TASK_STEPS_HARNESS,
  attempt,
  control,
  ids,
  moveDown,
  mountDetail as mountWith,
  progressive,
  rows,
  servicesWith,
  settle,
  step,
  task,
  thresholds,
} from '../helpers/gatheringTaskStepsMount.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...TASK_STEPS_HARNESS,
  tmpPrefix: 'fabricate-task-steps-flow-',
});
const mountDetail = (options = {}) => mountWith(harness, options);

const SLIP = { id: 'slip', name: 'Slip', severity: 'minor', visibility: 'visible', fired: false };
const withForecast = () =>
  task({
    progressive: progressive({
      steps: [step('a', 2, 2, { complications: [SLIP] }), step('b', 3, 5), step('c', 4, 9)],
    }),
  });
/** The ids of the steps that open to a forecast band, in drawn order. */
const banded = (root) =>
  rows(root)
    .filter((row) => row.querySelector(':scope [data-progressive-stage-complications]'))
    .map((row) => row.dataset.progressiveStage);
const focused = () => {
  const active = globalThis.document.activeElement;
  return [
    active?.closest?.('[data-progressive-stage]')?.dataset.progressiveStage ?? null,
    active?.dataset?.sortableMove ?? (active?.hasAttribute?.('data-sortable-grip') ? 'grip' : null),
  ];
};
const press = (element, key) =>
  element.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
  );

describe('GatheringTaskDetail award steps, driven', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('opens a step that can fire a complication to its forecast band, which moves with it', async () => {
    const { root } = await mountDetail({ props: { task: withForecast() } });
    assert.deepEqual(banded(root), ['a'], 'only the step that carries one');
    const band = control(root, 'a', '[data-progressive-stage-complications]');
    assert.equal(band.dataset.progressiveStageComplicationTense, 'forecast');
    assert.equal(
      control(root, 'a', '[data-progressive-stage-complication]').dataset
        .progressiveStageComplication,
      'slip'
    );
    moveDown(root, 'a');
    await settle();
    assert.deepEqual(ids(root), ['b', 'a', 'c']);
    assert.deepEqual(banded(root), ['a'], 'the band went with its step');
  });

  it('keeps focus on the pressed arrow of the moved step, and names the move', async () => {
    const { root } = await mountDetail({});
    moveDown(root, 'a');
    await settle();
    assert.deepEqual(focused(), ['a', 'down']);
    const status = root.querySelector(':scope [data-sortable-list-status]');
    assert.equal(
      status.textContent,
      localized('FABRICATE.Admin.Manager.ListErgonomics.ReorderedAnnouncement', {
        name: 'Name a',
        position: '2',
        total: '3',
      })
    );
  });

  it('moves a step with its grip’s ArrowDown, focus staying on that grip', async () => {
    const { root } = await mountDetail({});
    const grip = control(root, 'a', '[data-sortable-grip]');
    grip.focus();
    press(grip, 'ArrowDown');
    await settle();
    assert.deepEqual(ids(root), ['b', 'a', 'c']);
    assert.deepEqual(focused(), ['a', 'grip']);
  });

  it('works the totals out under the system’s award mode after a move', async () => {
    const exceed = task({ progressive: progressive({ awardMode: 'exceed' }) });
    const { root } = await mountDetail({ props: { task: exceed } });
    moveDown(root, 'a');
    await settle();
    assert.deepEqual(ids(root), ['b', 'a', 'c']);
    assert.deepEqual(thresholds(root), ['4', '6', '10']);
  });

  it('still writes a move when the inspector closes inside the debounce', async () => {
    const services = servicesWith();
    const { root } = await mountDetail({ services });
    moveDown(root, 'a');
    await settle();
    assert.equal(services.log.length, 0, 'still inside the debounce');
    harness.remount();
    await settle();
    assert.deepEqual(services.log, [['write', 'gathering:sys-1:task-1', ['b', 'a', 'c']]]);
  });

  it('cancels the start on any refused write, even one back to the order it would send', async () => {
    const services = servicesWith({ refuse: true });
    const { root, attempts } = await mountDetail({ services });
    moveDown(root, 'a');
    await settle();
    control(root, 'a', '[data-sortable-move="up"]').click();
    await settle();
    assert.deepEqual(ids(root), ['a', 'b', 'c'], 'back to the authored order');
    attempt(root);
    await settle();
    await settle();
    assert.equal(attempts.length, 0, 'no start');
  });

  it('says a step has no DC, and says the order is the player’s only where it is', async () => {
    const steps = [step('a', 2, 2), step('b', null, null)];
    const { root } = await mountDetail({
      props: { task: task({ progressive: progressive({ steps }) }) },
    });
    assert.equal(Boolean(control(root, 'a', '[data-gathering-step-no-dc]')), false);
    assert.equal(
      control(root, 'b', '[data-gathering-step-no-dc]').textContent.trim(),
      localized('FABRICATE.App.Gathering.Detail.StepNoDc')
    );
    const hint = () => root.querySelector(':scope .gathering-task-steps-hint').textContent.trim();
    const note = () => root.querySelector(':scope [data-progressive-order-note]');
    assert.equal(hint(), localized('FABRICATE.App.Gathering.Detail.AwardStepsHint'));
    assert.ok(
      note().textContent.includes(localized('FABRICATE.App.Gathering.Detail.AwardStepsYours'))
    );
    await harness.setProps({
      task: task({ progressive: progressive({ steps, allowReorder: false }) }),
    });
    await settle();
    assert.equal(hint(), localized('FABRICATE.App.Gathering.Detail.AwardStepsHint'));
    assert.equal(note(), null, 'no reorder note where the GM fixed the order');
  });

  it('never sends an empty order, for a re-orderable task with no steps', async () => {
    const empty = task({ progressive: progressive({ steps: [] }) });
    const { root, attempts } = await mountDetail({ props: { task: empty } });
    attempt(root);
    await settle();
    await settle();
    assert.deepEqual(attempts, [{ environmentId: 'env-1', taskId: 'task-1' }]);
  });

  it('draws the check card, then Requirements, then the award steps', async () => {
    const check = { rolls: true, ladder: 'steps', dc: null, formula: '1d20' };
    const { root } = await mountDetail({ props: { task: task({ check }) } });
    const NAMES = {
      'data-gathering-check-card': 'check',
      'data-gathering-details': 'requirements',
      'data-gathering-award-steps': 'steps',
    };
    const order = [
      ...root.querySelectorAll(
        Object.keys(NAMES)
          .map((name) => `:scope [${name}]`)
          .join(', ')
      ),
    ].map((node) => NAMES[Object.keys(NAMES).find((name) => node.hasAttribute(name))]);
    assert.deepEqual(order, ['check', 'requirements', 'steps']);
  });
});
