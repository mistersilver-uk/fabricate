/**
 * A d100 task's Failure tab, mounted, past its first cut: ties offered only where a rule or a
 * trigger failure reads them, each tie row's mark, select, signed shift and forced note, why Add
 * event is off, and each tab's own blocking notice.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-failure-review-');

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
  { id: 'ev-pack', name: 'Pack', img: 'icons/pack.webp' },
  { id: 'ev-cave', name: 'Cave-In' },
];
const NATURAL1 = { failureResultPolicy: 'perRecord', d100: { failureRule: 'natural1' } };
const NO_RULE = { failureResultPolicy: 'perRecord', d100: { failureRule: 'none' } };
const EVENTS_FAIL = { eventPolicy: 'failureWithEvent' };
const settle = () => new Promise((done) => setTimeout(done, 0));
const FAILURE_SET = {
  id: 'lose',
  name: 'Failure',
  role: 'failure',
  results: [{ id: 'r1', componentId: 'cmp-ash', quantity: 1 }],
};

/** The editor on `tab`, its patches applied back. */
async function mountTask({
  failureEvents = [],
  resultGroups = [],
  gatheringCheck = NATURAL1,
  rewardRules = null,
  events = EVENTS,
  tab = 'failure',
  validation = undefined,
} = {}) {
  const patches = [];
  const opened = [];
  let task = { id: 'task-ash', name: 'Sift', dropRows: [], resultGroups, failureEvents };
  const root = await harness.mount({
    task,
    activeTab: tab,
    gatheringCheck,
    rewardRules,
    ...(validation && { validation }),
    studio: taskStudioOf({
      mode: 'd100',
      systemConfig: { events },
      openEvents: () => {
        opened.push('events');
      },
    }),
    onUpdateTask: (patch) => {
      patches.push(patch);
      task = { ...task, ...patch };
      void harness.setProps({ task });
    },
    onTabChange: (next) => harness.setProps({ activeTab: next }),
  });
  const q = (selector) => root.querySelector(`:scope ${selector}`);
  return { root, q, patches, opened, ties: () => patches.at(-1)?.failureEvents };
}

const input = (field, value) => {
  field.value = value;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
};

describe('a Failure tab whose system fails only through events', () => {
  it('is drawn, offers no tie, and removes the ties it holds', async () => {
    const tied = [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }];
    const view = await mountTask({
      failureEvents: tied,
      gatheringCheck: NO_RULE,
      rewardRules: EVENTS_FAIL,
    });
    assert.ok(view.q('[data-gathering-task-tab="failure"]') !== null);
    const card = view.q('[data-gathering-task-failure-events="unread"]');
    assert.ok(mentions(card.textContent, `${KEY}.FailureEvents.Unread`));
    assert.ok(view.q('[data-gathering-failure-event]') === null);
    assert.ok(view.q('[data-gathering-add-failure-event]') === null);
    const title = view.q('[data-gathering-failure-routes="none"]').textContent;
    assert.ok(mentions(title, `${KEY}.Failure.RuleNone`));
    view.q('[data-gathering-failure-remove-unread]').click();
    await settle();
    assert.deepEqual(view.ties(), []);
  });

  it('lists its unread ties in Validation, its View landing on their removal', async () => {
    const tied = [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }];
    const view = await mountTask({
      failureEvents: tied,
      gatheringCheck: NO_RULE,
      rewardRules: EVENTS_FAIL,
      tab: 'validation',
    });
    const row = view.q('[data-gathering-task-validation-check="failureTiesUnread"]');
    row.querySelector('[data-gathering-task-validation-view]').click();
    await harness.setProps({});
    await settle();
    assert.ok(document.activeElement === view.q('[data-gathering-failure-remove-unread]'));
  });
});

describe('a tie row', () => {
  it('leads with its event’s art, names its select by the event, and notes a forced tie', async () => {
    const tied = [
      { id: 't1', eventId: 'ev-pack', mode: 'forced' },
      { id: 't2', eventId: 'ev-cave', mode: 'chance', value: 10 },
    ];
    const view = await mountTask({ failureEvents: tied });
    const forced = view.q('[data-gathering-failure-event="t1"]');
    assert.equal(
      forced.querySelector(':scope .manager-gathering-failure-event-mark img').getAttribute('src'),
      'icons/pack.webp'
    );
    const select = forced.querySelector('[data-gathering-failure-event-select="t1"]');
    assert.equal(
      select.getAttribute('aria-label'),
      rendered(`${KEY}.FailureEvents.EventFor`, { name: 'Pack' })
    );
    assert.ok(
      mentions(
        forced.querySelector('[data-gathering-failure-event-forced]').textContent,
        `${KEY}.FailureEvents.ForcedNote`
      )
    );
    const chance = view.q('[data-gathering-failure-event="t2"]');
    assert.ok(chance.querySelector(':scope .manager-gathering-failure-event-mark i') !== null);
    assert.ok(chance.querySelector('[data-gathering-failure-event-forced]') === null);
  });

  it('draws a signed shift from zero, bounded at ±100, with its sign and spoken unit', async () => {
    const tied = [{ id: 't1', eventId: 'ev-cave', mode: 'chance', value: -15 }];
    const view = await mountTask({ failureEvents: tied });
    const row = view.q('[data-gathering-failure-event="t1"]');
    const control = row.querySelector('[data-chance-slider-signed]');
    assert.ok(control.getAttribute('style').includes('--fab-drop-rate-value: 7.5%'));
    assert.ok(control.getAttribute('style').includes('--fab-drop-rate-start: 42.5%'));
    assert.ok(control.querySelector('[data-chance-slider-zero]') !== null);
    const field = row.querySelector('[data-gathering-failure-event-value="t1"]');
    assert.equal(field.min, '-100');
    assert.equal(field.max, '100');
    const range = row.querySelector('input[type="range"]');
    assert.equal(
      range.getAttribute('aria-valuetext'),
      rendered(`${KEY}.FailureEvents.ShiftAdditive`, { value: '\u{2212}15' })
    );
    assert.ok(row.querySelector('[data-chance-slider-sign]') === null);
    input(field, '150');
    await settle();
    assert.deepEqual(view.ties(), [{ id: 't1', eventId: 'ev-cave', mode: 'chance', value: 100 }]);
    assert.ok(row.querySelector('[data-chance-slider-sign]') !== null);
  });

  it('speaks a shift in percent under the multiplicative Modifier mode', async () => {
    const tied = [{ id: 't1', eventId: 'ev-cave', mode: 'chance', value: 25 }];
    const view = await mountTask({
      failureEvents: tied,
      rewardRules: { dropModifierMode: 'multiplicative' },
    });
    const range = view.q('[data-gathering-failure-event="t1"] input[type="range"]');
    assert.equal(
      range.getAttribute('aria-valuetext'),
      rendered(`${KEY}.FailureEvents.ShiftMultiplicative`, { value: '+25' })
    );
    const hint = view.q('[data-gathering-task-failure-events]').textContent;
    assert.ok(
      mentions(hint, 'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierMultiplicative')
    );
    assert.ok(
      !mentions(hint, 'FABRICATE.Admin.Manager.Environment.Rules.Effective.ModifierAdditive')
    );
  });

  it('writes a changed event, offering only events no other tie names', async () => {
    const tied = [{ id: 't1', eventId: 'ev-pack', mode: 'forced' }];
    const view = await mountTask({
      failureEvents: tied,
      events: [...EVENTS, { id: 'ev-fog', name: 'Fog' }],
    });
    view.q('[data-gathering-failure-event-select="t1"]').click();
    await settle();
    const options = [...view.root.ownerDocument.querySelectorAll('[role="option"]')];
    const fog = options.find((option) => option.textContent.includes('Fog'));
    fog.click();
    await settle();
    assert.deepEqual(view.ties(), [{ id: 't1', eventId: 'ev-fog', mode: 'forced' }]);
  });

  it('hands focus to the next tie’s remove when the first is removed', async () => {
    const tied = [
      { id: 't1', eventId: 'ev-pack', mode: 'forced' },
      { id: 't2', eventId: 'ev-cave', mode: 'forced' },
    ];
    const view = await mountTask({ failureEvents: tied });
    view.q('[data-gathering-failure-event="t1"] [data-sortable-remove]').click();
    await settle();
    await settle();
    const next = view.q('[data-gathering-failure-event="t2"] [data-sortable-remove]');
    assert.ok(document.activeElement === next);
  });
});

describe('Add event, when it cannot add', () => {
  it('says every event is tied, and describes the button by it', async () => {
    const tied = [
      { id: 't1', eventId: 'ev-pack', mode: 'forced' },
      { id: 't2', eventId: 'ev-cave', mode: 'forced' },
    ];
    const view = await mountTask({ failureEvents: tied });
    const add = view.q('[data-gathering-add-failure-event]');
    const reason = view.root.ownerDocument.querySelector(
      `[id="${add.getAttribute('aria-describedby')}"]`
    );
    assert.ok(mentions(reason.textContent, `${KEY}.FailureEvents.AllTied`));
    assert.ok(view.q('[data-gathering-failure-open-events]') === null);
  });

  it('says the system has no events, and opens Gathering › Events', async () => {
    const view = await mountTask({ events: [] });
    const add = view.q('[data-gathering-add-failure-event]');
    assert.equal(add.disabled, true);
    const reason = view.root.ownerDocument.querySelector(
      `[id="${add.getAttribute('aria-describedby')}"]`
    );
    assert.ok(mentions(reason.textContent, `${KEY}.FailureEvents.NoEvents`));
    view.q('[data-gathering-failure-open-events]').click();
    assert.deepEqual(view.opened, ['events']);
  });
});

describe('each tab’s blocking notice', () => {
  const failureError = 'Task "t" result group "Failure" result 1 needs a positive quantity';
  const dropError = 'Task "t" drop row 1 needs a component';
  const blocked = (errors) => ({ valid: false, errors });

  it('draws a Failure-set error on Failure and not on Drops', async () => {
    const validation = blocked([failureError]);
    const failure = await mountTask({ resultGroups: [FAILURE_SET], validation });
    assert.ok(failure.q('[data-notice-position="page"]') !== null);
    await harness.remount();
    const drops = await mountTask({ resultGroups: [FAILURE_SET], validation, tab: 'results' });
    assert.ok(drops.q('[data-notice-position="page"]') === null);
  });

  it('draws a drop rule’s error on Drops and not on Failure', async () => {
    const validation = blocked([dropError]);
    const drops = await mountTask({ validation, tab: 'results' });
    assert.ok(drops.q('[data-notice-position="page"]') !== null);
    await harness.remount();
    const failure = await mountTask({ validation });
    assert.ok(failure.q('[data-notice-position="page"]') === null);
  });
});
