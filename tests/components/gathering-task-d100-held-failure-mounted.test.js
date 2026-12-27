/**
 * A d100 task whose system can never fail an attempt: its Failure set and events on failure are
 * held in one notice on Drops, in place of the never-read warning, with no Failure tab, and its
 * remove clears both.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-d100-held-failure-');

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

const RESULTS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
const NO_RULE = { failureResultPolicy: 'perRecord', d100: { failureRule: 'none' } };
const KEPT = { id: 'set-kept', name: 'Kept', results: [] };
const FAILURE = {
  id: 'set-failure',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'r-ash', componentId: 'cmp-ash', quantity: 1 }],
};
const TIE = { id: 't1', eventId: 'ev-pack', mode: 'forced' };

async function mountHeld({
  resultGroups = [KEPT, FAILURE],
  failureEvents = [TIE],
  tab = 'results',
}) {
  const patches = [];
  const root = await harness.mount({
    task: { id: 'task-ash', name: 'Sift', dropRows: [], resultGroups, failureEvents },
    activeTab: tab,
    gatheringCheck: NO_RULE,
    studio: taskStudioOf({ mode: 'd100', systemConfig: { events: [{ id: 'ev-pack' }] } }),
    onUpdateTask: (patch) => {
      patches.push(patch);
    },
  });
  const notice = () => root.querySelector(':scope [data-gathering-held-failure="cannotFail"]');
  return { root, patches, notice };
}

describe('a d100 task its system cannot fail', () => {
  it('holds its Failure set and ties in one notice, in place of the never-read warning', async () => {
    const { root, notice } = await mountHeld({});
    assert.ok(notice() !== null);
    const held = rendered(`${RESULTS}.HeldFailureBoth`, {
      results: rendered(`${RESULTS}.HeldFailureResultsOne`),
      events: rendered(`${RESULTS}.HeldFailureEventsOne`),
    });
    assert.ok(
      notice().textContent.includes(rendered(`${RESULTS}.HeldFailureCannotFail`, { held }))
    );
    assert.ok(mentions(notice().textContent, `${RESULTS}.HeldFailureCannotFailTitle`));
    const panel = root.querySelector(':scope [data-gathering-task-panel="results"]');
    assert.ok(!mentions(panel.textContent, `${VALIDATION}.FailureUnread`));
    assert.ok(root.querySelector(':scope [data-gathering-task-tab="failure"]') === null);
  });

  it('counts ties alone, each count in its one or many form', async () => {
    const { notice } = await mountHeld({ resultGroups: [KEPT] });
    assert.ok(mentions(notice().textContent, `${RESULTS}.HeldFailureEventsOne`));
    assert.ok(!mentions(notice().textContent, `${RESULTS}.HeldFailureBoth`));
    const tie = (id) => ({ ...TIE, id, eventId: id });
    const many = await mountHeld({
      resultGroups: [KEPT, { ...FAILURE, results: [...FAILURE.results, ...FAILURE.results] }],
      failureEvents: [tie('ev-a'), tie('ev-b'), tie('ev-c')],
    });
    const held = rendered(`${RESULTS}.HeldFailureBoth`, {
      results: rendered(`${RESULTS}.HeldFailureResultsMany`, { count: 2 }),
      events: rendered(`${RESULTS}.HeldFailureEventsMany`, { count: 3 }),
    });
    assert.ok(many.notice().textContent.includes(held));
  });

  it('removes the Failure set and every tie at once, keeping other sets', async () => {
    const { notice, patches } = await mountHeld({});
    notice().querySelector('[data-notice-action]').click();
    assert.deepEqual(patches, [{ resultGroups: [KEPT], failureEvents: [] }]);
  });

  it('keeps the never-read warning in Validation', async () => {
    const { root } = await mountHeld({ tab: 'validation' });
    const row = root.querySelector(':scope [data-gathering-task-validation-check="failureUnread"]');
    assert.ok(row !== null);
  });

  it('draws no notice while the task holds nothing for a failure', async () => {
    const { notice } = await mountHeld({ resultGroups: [KEPT], failureEvents: [] });
    assert.ok(notice() === null);
  });
});
