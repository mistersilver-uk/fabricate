/**
 * The gathering task's Duration card, mounted in the task editor: what each unit edit and Clear
 * write, that stepping back to the opening value writes it back unchanged, and the warning and
 * names a value stored outside the editor draws before any edit.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { TASK_DURATION_TARGET } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';

const CARD = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard';
const IMMEDIATE = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate';
const INVALID = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationInvalid';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-duration-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

async function mountDuration(timeRequirement, mode = 'routed') {
  const updates = [];
  let current = { id: 'task-1', name: 'Fell a Tree', dropRows: [], timeRequirement };
  if (timeRequirement === undefined) delete current.timeRequirement;
  const root = await harness.mount({
    task: current,
    activeTab: 'overview',
    resolutionMode: mode,
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  const card = () => root.querySelector('[data-gathering-task-duration]');
  const unit = (name) => card().querySelector(`[data-recipe-duration-unit="${name}"]`);
  const settle = () => harness.setProps({});
  return {
    root,
    updates,
    card,
    current: () => current,
    async open(task) {
      current = task;
      await harness.setProps({ task });
    },
    chipNode: () => card().querySelector('[data-gathering-task-duration-summary]'),
    // The chip's drawn label is hidden from screen readers, which read its name instead.
    chip: () =>
      card()
        .querySelector(':scope [data-gathering-task-duration-summary] span[aria-hidden="true"]')
        .textContent.trim(),
    clearButton: () => card().querySelector('[data-gathering-task-duration-clear]'),
    odd: () => card().querySelector('[data-gathering-task-duration-odd]'),
    async step(name, direction) {
      const selector = direction > 0 ? '[data-stepper-increment]' : '[data-stepper-decrement]';
      unit(name).querySelector(selector).click();
      await settle();
    },
    async clear() {
      card().querySelector('[data-gathering-task-duration-clear]').click();
      await settle();
    },
  };
}

describe('the gathering task Duration card', () => {
  it('draws in every mode, with five units and no weeks', async () => {
    for (const mode of ['d100', 'simple', 'routed', 'progressive']) {
      const view = await mountDuration(null, mode);
      const units = [...view.card().querySelectorAll('[data-recipe-duration-unit]')].map(
        (node) => node.dataset.recipeDurationUnit
      );
      assert.deepEqual(units, ['years', 'months', 'days', 'hours', 'minutes'], mode);
      assert.equal(view.chip(), localized(IMMEDIATE), `${mode}: an empty duration is immediate`);
      harness.remount();
    }
  });

  it('writes whole units from empty, and null on Clear', async () => {
    const view = await mountDuration(null);
    await view.step('hours', 1);
    await view.step('hours', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { hours: 2 } });
    await view.clear();
    assert.deepEqual(view.updates.at(-1), { timeRequirement: null });
  });

  it('writes the opening value itself back once an edit is stepped back', async () => {
    const opening = { hours: 2 };
    const view = await mountDuration(opening);
    await view.step('minutes', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { hours: 2, minutes: 1 } });
    await view.step('minutes', -1);
    assert.ok(view.current().timeRequirement === opening, 'the draft holds the opening value');
  });

  it('steps a lowered unit back to the opening object, and keeps no field at -1', async () => {
    const opening = { hours: 2 };
    const view = await mountDuration(opening);
    await view.step('hours', -1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { hours: 1 } });
    await view.step('hours', 1);
    assert.ok(view.current().timeRequirement === opening, 'the opening object comes back');
  });

  it("steps back to the open task's own value after switching task with the card open", async () => {
    const view = await mountDuration({ hours: 2 });
    const second = { id: 'task-2', name: 'Pick Herbs', dropRows: [], timeRequirement: { days: 1 } };
    await view.open(second);
    await view.step('days', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { days: 2 } });
    await view.step('days', -1);
    assert.ok(view.current().timeRequirement === second.timeRequirement, "the second task's own");
  });

  it('rewrites a fractional or weeks value as whole units once stepped back', async () => {
    const fractional = await mountDuration({ hours: 1.5 });
    await fractional.step('minutes', 1);
    await fractional.step('minutes', -1);
    assert.deepEqual(fractional.updates.at(-1), { timeRequirement: { hours: 1 } });
    harness.remount();
    const weeks = await mountDuration({ weeks: 2, days: 1 });
    await weeks.step('days', 1);
    await weeks.step('days', -1);
    assert.deepEqual(weeks.updates.at(-1), { timeRequirement: { days: 1 } });
  });

  it('writes null, not undefined, for a task stored with no duration key', async () => {
    const view = await mountDuration(undefined);
    await view.step('hours', 1);
    await view.step('hours', -1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: null });
    assert.ok('timeRequirement' in view.updates.at(-1));
  });

  it('disables Clear with nothing stored, and clears weeks alone to null', async () => {
    const empty = await mountDuration(null);
    assert.equal(empty.clearButton().disabled, true);
    empty.clearButton().click();
    assert.deepEqual(empty.updates, [], 'a disabled Clear writes nothing');
    harness.remount();
    const weeks = await mountDuration({ weeks: 2 });
    assert.equal(weeks.clearButton().disabled, false);
    await weeks.clear();
    assert.deepEqual(weeks.updates.at(-1), { timeRequirement: null });
  });

  it('moves focus to the first unit on Clear', async () => {
    const view = await mountDuration({ hours: 2 });
    view.clearButton().focus();
    await view.clear();
    const focused = view.root.ownerDocument.activeElement;
    assert.equal(focused?.dataset.validationTarget, TASK_DURATION_TARGET);
    assert.ok(focused.closest('[data-recipe-duration-unit="years"]'), 'the first unit');
  });

  it('names its chip for a screen reader by the duration it reads', async () => {
    const view = await mountDuration({ hours: 7 });
    assert.equal(
      view.chipNode().querySelector('.manager-chip-name').textContent,
      rendered(`${CARD}.ChipName`, { duration: view.chip() })
    );
  });

  it('warns about a fractional count before any edit, and the first edit writes whole counts', async () => {
    const view = await mountDuration({ hours: 1.5 });
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.OddWait`), 'one message says what players wait');
    assert.ok(notice.includes('hours: 1.5'), 'and names the stored field and value');
    assert.deepEqual(view.updates, [], 'nothing is rewritten on opening');
    const group = view.card().querySelector('[data-gathering-task-duration-units]');
    assert.equal(group.getAttribute('aria-describedby'), view.odd().id, 'the units cite it');
    await view.step('minutes', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { hours: 1, minutes: 1 } });
  });

  it('reads weeks as immediate and warns about them', async () => {
    const view = await mountDuration({ weeks: 2 });
    assert.equal(view.chip(), localized(IMMEDIATE));
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.OddNoWait`), 'players do not wait');
    await view.step('days', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { days: 1 } }, 'weeks are dropped');
  });

  it('reads a duration players cannot start as invalid, and says they cannot start it', async () => {
    const view = await mountDuration({ hours: 'x' });
    assert.equal(view.chip(), localized(INVALID), 'not immediate');
    assert.ok(view.chipNode().querySelector('.fa-triangle-exclamation'), 'behind a warning glyph');
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.OddUnusable`));
    assert.ok(!mentions(notice, `${CARD}.OddWait`), 'no wait is claimed');
  });

  it('draws no warning for a duration stored as the editor writes it', async () => {
    const view = await mountDuration({ hours: 2, minutes: 0 });
    assert.ok(!view.odd());
    const group = view.card().querySelector('[data-gathering-task-duration-units]');
    assert.ok(!group.hasAttribute('aria-describedby'), 'nothing to cite');
    const target = view.card().querySelector(`[data-validation-target="${TASK_DURATION_TARGET}"]`);
    assert.ok(
      target?.closest('[data-recipe-duration-unit="years"]'),
      'a View lands on the first unit'
    );
  });
});
