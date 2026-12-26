/**
 * The gathering task's Duration card, mounted in the task editor: what each unit edit and Clear
 * write, that stepping back to the opening value writes it back unchanged, and the warning a value
 * stored outside the editor draws before any edit.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { TASK_DURATION_TARGET } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, mentions } from '../helpers/localizedCopy.js';

const CARD = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationCard';
const IMMEDIATE = 'FABRICATE.Admin.Manager.Environment.Tasks.DurationImmediate';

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
    chip: () => card().querySelector('[data-gathering-task-duration-summary]').textContent.trim(),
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

  it('warns about a fractional count before any edit, and the first edit writes whole counts', async () => {
    const view = await mountDuration({ hours: 1.5 });
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.StoredOutside`), 'says it was stored outside the editor');
    assert.ok(mentions(notice, `${CARD}.PlayersWait`), 'says what players wait');
    assert.ok(mentions(notice, `${CARD}.Rewrite`), 'says an edit rewrites it');
    assert.deepEqual(view.updates, [], 'nothing is rewritten on opening');
    await view.step('minutes', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { hours: 1, minutes: 1 } });
  });

  it('reads weeks as immediate and warns about them', async () => {
    const view = await mountDuration({ weeks: 2 });
    assert.equal(view.chip(), localized(IMMEDIATE));
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.PlayersNoWait`), 'players do not wait');
    await view.step('days', 1);
    assert.deepEqual(view.updates.at(-1), { timeRequirement: { days: 1 } }, 'weeks are dropped');
  });

  it('says players cannot start a task whose duration is unusable', async () => {
    const view = await mountDuration({ hours: 'x' });
    const notice = view.odd()?.textContent ?? '';
    assert.ok(mentions(notice, `${CARD}.PlayersCannotStart`));
    assert.ok(!mentions(notice, `${CARD}.PlayersWait`), 'no wait is claimed');
  });

  it('draws no warning for a duration stored as the editor writes it', async () => {
    const view = await mountDuration({ hours: 2, minutes: 0 });
    assert.ok(!view.odd());
    const target = view.card().querySelector(`[data-validation-target="${TASK_DURATION_TARGET}"]`);
    assert.ok(
      target?.closest('[data-recipe-duration-unit="years"]'),
      'a View lands on the first unit'
    );
  });
});
