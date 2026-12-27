/**
 * A d100 task's Failure tab, mounted: drawn after Drops only while the system can fail an attempt,
 * opening with how it fails and the button to the gathering check, and editing the events tied to
 * failing, one tie per event, forced or a signed chance, with focus kept on the list.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-failure-tab-');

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

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks';
const EVENTS = [
  { id: 'ev-pack', name: 'Pack' },
  { id: 'ev-cave', name: 'Cave-In' },
];
const NATURAL1 = { failureResultPolicy: 'perRecord', d100: { failureRule: 'natural1' } };
const settle = () => new Promise((done) => setTimeout(done, 0));

/** The editor on `tab` over a task holding `failureEvents`, its patches applied back. */
async function mountTask({ failureEvents = [], gatheringCheck = NATURAL1, tab = 'failure' } = {}) {
  const patches = [];
  const opened = [];
  let task = { id: 'task-ash', name: 'Sift', dropRows: [], resultGroups: [], failureEvents };
  const root = await harness.mount({
    task,
    activeTab: tab,
    gatheringCheck,
    studio: taskStudioOf({
      mode: 'd100',
      systemConfig: { events: EVENTS },
      openGatheringCheck: () => {
        opened.push('check');
      },
    }),
    onUpdateTask: (patch) => {
      patches.push(patch);
      task = { ...task, ...patch };
      void harness.setProps({ task });
    },
  });
  const rows = () =>
    [...root.querySelectorAll(':scope [data-gathering-failure-event]')].map((row) =>
      row.getAttribute('data-gathering-failure-event')
    );
  return { root, patches, opened, rows, ties: () => patches.at(-1)?.failureEvents };
}

describe('a d100 task’s Failure tab', () => {
  it('is drawn after Drops with its count only while the system can fail an attempt', async () => {
    const tied = [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }];
    const { root } = await mountTask({ failureEvents: tied, tab: 'results' });
    const tabs = [...root.querySelectorAll(':scope [data-gathering-task-tab]')].map((tab) =>
      tab.getAttribute('data-gathering-task-tab')
    );
    assert.deepEqual(tabs, ['overview', 'results', 'failure', 'validation']);
    assert.ok(
      root.querySelector(':scope [data-gathering-task-tab="failure"]').textContent.includes('1')
    );
    await harness.remount();
    const none = await mountTask({ gatheringCheck: { d100: { failureRule: 'none' } } });
    assert.ok(none.root.querySelector(':scope [data-gathering-task-tab="failure"]') === null);
    const panel = none.root.querySelector(':scope [data-gathering-task-panel]');
    assert.equal(panel.getAttribute('data-gathering-task-panel'), 'results', 'it opens Drops');
  });

  it('states how an attempt fails and opens the gathering check', async () => {
    const { root, opened } = await mountTask();
    const callout = root.querySelector(':scope [data-gathering-failure-routes="natural1"]');
    assert.ok(callout.textContent.includes(rendered(`${KEY}.Failure.RuleNatural1`)));
    assert.ok(root.querySelector(':scope [data-gathering-task-drop-rules]') === null);
    callout.querySelector('[data-gathering-failure-open-check]').click();
    assert.deepEqual(opened, ['check']);
  });

  it('adds a forced tie on the first event and focuses its event select', async () => {
    const view = await mountTask();
    view.root.querySelector(':scope [data-gathering-add-failure-event]').click();
    await settle();
    await settle();
    assert.deepEqual(
      view.ties().map((tie) => [tie.eventId, tie.mode]),
      [['ev-pack', 'forced']]
    );
    const [id] = view.rows();
    const select = view.root.querySelector(`:scope [data-gathering-failure-event-select="${id}"]`);
    assert.ok(document.activeElement === select, 'the new tie’s event takes focus');
  });

  it('turns a tie into a signed chance and writes its shift', async () => {
    const tied = [{ id: 't1', eventId: 'ev-cave', mode: 'forced' }];
    const view = await mountTask({ failureEvents: tied });
    const chance = view.root.querySelector(
      ':scope [data-gathering-failure-event="t1"] [data-gathering-failure-event-mode="chance"] input'
    );
    chance.click();
    await settle();
    assert.deepEqual(view.ties(), [{ id: 't1', eventId: 'ev-cave', mode: 'chance', value: 0 }]);
    const field = view.root.querySelector(':scope [data-gathering-failure-event-value="t1"]');
    assert.equal(field.min, '-100');
    field.value = '-15';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    assert.deepEqual(view.ties(), [{ id: 't1', eventId: 'ev-cave', mode: 'chance', value: -15 }]);
  });

  it('removes a tie, handing focus to Add event once none is left', async () => {
    const tied = [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }];
    const view = await mountTask({ failureEvents: tied });
    view.root
      .querySelector(':scope [data-gathering-failure-event="t1"] [data-sortable-remove]')
      .click();
    await settle();
    await settle();
    assert.deepEqual(view.ties(), []);
    const add = view.root.querySelector(':scope [data-gathering-add-failure-event]');
    assert.ok(document.activeElement === add);
  });

  it('cannot add a tie once every event is tied', async () => {
    const tied = [
      { id: 't1', eventId: 'ev-pack', mode: 'forced' },
      { id: 't2', eventId: 'ev-cave', mode: 'chance', value: 10 },
    ];
    const view = await mountTask({ failureEvents: tied });
    assert.equal(
      view.root.querySelector(':scope [data-gathering-add-failure-event]').disabled,
      true
    );
  });
});
