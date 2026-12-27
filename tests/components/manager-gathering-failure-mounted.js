/**
 * A d100 task's Failure tab through the real manager: a tie set on the tab reaches Save as the
 * engine reads it, and a real attempt fed the saved task forces or shifts the tied event; "Open the
 * check" over unsaved edits asks first, keeping the editor on Cancel and leaving on Discard; a
 * currency row added to the Failure set saves with it.
 */
import assert from 'node:assert/strict';
import { afterEach, before, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { headerSaveButton } from '../helpers/manager/managerQueries.js';
import { createStore } from '../helpers/manager/managerStoreFake.js';
import { type } from '../helpers/pickerRowFixtures.js';
import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from '../helpers/real-gathering-attempt.js';

import {
  assertNoTitledIconButton,
  managerComponents,
  managerLocalizer,
  settleBetweenTests,
  settleRouteExit,
  titledIconButtons,
} from './manager-mounted-shared.js';

let Component;
let mounted;
let target;

const STORM = { id: 'storm', name: 'Storm', dropRate: 80, enabled: true };
const CHECK = { d100: { failureRule: 'natural1' }, failureResultPolicy: 'perRecord' };
const GOLD = { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp' };
const FAILURE_SET = '[data-gathering-task-results="d100-failure"]';

async function settle() {
  await tick();
  await tick();
  flushSync();
  await settleRouteExit();
}

async function click(node) {
  node.click();
  await settle();
}

async function openFailureTab() {
  await click(target.querySelector('#manager-nav-gathering'));
  await click(target.querySelector('#manager-gathering-nav-tasks'));
  const edit = [
    ...target.querySelectorAll(
      ':scope [data-gathering-task-id="task-herbs"] .fabricate-icon-button'
    ),
  ].find((button) => button.querySelector('i.fa-edit'));
  await click(edit);
  await click(target.querySelector('[data-gathering-task-tab="failure"]'));
}

async function mountManager(calls, options = {}) {
  target = document.createElement('div');
  document.body.appendChild(target);
  const store = createStore(calls, {
    gatheringCraftingCheck: CHECK,
    gatheringLibraryEvents: [STORM],
    ...options,
  });
  mounted = mount(Component, {
    target,
    props: { store, services: { openCurrentAdmin: () => {} } },
    context: managerLocalizer(),
  });
  flushSync();
  await openFailureTab();
}

/** Adds a tie on Storm, as Chance when `shift` is a number, and saves; the saved task. */
async function tieAndSave(calls, shift = null) {
  await click(target.querySelector('[data-gathering-add-failure-event]'));
  const row = target.querySelector('[data-gathering-failure-event]');
  if (shift !== null) {
    await click(row.querySelector(':scope [data-gathering-failure-event-mode="chance"] input'));
    const field = row.querySelector('[data-gathering-failure-event-value]');
    field.value = String(shift);
    field.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    await settle();
  }
  await click(headerSaveButton(target));
  const saved = calls.findLast((call) => call[0] === 'updateGatheringLibraryTask');
  assert.equal(saved[2], 'task-herbs');
  return saved[3];
}

const SCRAP = 'Compendium.fixture.materials.Item.scrap';

/**
 * A failed attempt of a task carrying `failureEvents`: face 50 under a bar of 60, so Storm at 80%
 * fires at 50 with any shift above -45.
 */
async function failedAttempt(failureEvents, event = STORM) {
  const fixture = gatheringFixture({
    mode: 'd100',
    components: [{ id: 'scrap', name: 'scrap', img: null, registeredItemUuid: SCRAP }],
    dropRows: [{ id: 'row', componentId: 'scrap', quantity: 1, dropRate: 100, enabled: true }],
  });
  fixture.system.gatheringCraftingCheck = {
    enabled: true,
    d100: { failureRule: 'threshold', failureBelow: 60 },
    failureResultPolicy: 'perRecord',
  };
  fixture.task.failureEvents = failureEvents;
  fixture.environment.events = [structuredClone(event)];
  Object.assign(fixture.environment.rules, { eventSelectionMode: 'allDrops' });
  const answered = { success: true, outcome: null, value: 50, engineEvaluated: true };
  const result = await runRealGatheringAttempt({
    ...fixture,
    sources: { [SCRAP]: compendiumSourceItem({ uuid: SCRAP, name: 'scrap', img: null }) },
    versioned: true,
    rolls: [50, 50, 50],
    resolvedCheckResult: { ...answered, data: { d100: { roll: 50, situationalBonus: 0 } } },
  });
  assert.equal(result.error, null, JSON.stringify(result.error));
  assert.equal(result.record.status, 'failed');
  return result.record.checkResult?.events ?? [];
}

/** Register these cases in `manager-mounted.test.js`'s one describe. */
export function registerGatheringFailureCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('saves a chance tie as the engine reads it, and a failed attempt shifts its event', async () => {
    const calls = [];
    await mountManager(calls);
    const saved = await tieAndSave(calls, -15);
    assert.deepEqual(
      saved.failureEvents.map(({ eventId, mode, value }) => ({ eventId, mode, value })),
      [{ eventId: 'storm', mode: 'chance', value: -15 }]
    );
    const events = await failedAttempt(saved.failureEvents);
    assert.deepEqual(
      events.map(({ id, failureChance, forced }) => ({ id, failureChance, forced })),
      [{ id: 'storm', failureChance: -15, forced: undefined }]
    );
  });

  it('saves a forced tie with no value, and a failed attempt forces its event', async () => {
    const calls = [];
    const calm = { ...STORM, dropRate: 0 };
    await mountManager(calls, { gatheringLibraryEvents: [calm] });
    const saved = await tieAndSave(calls);
    assert.deepEqual(
      saved.failureEvents.map((tie) => [tie.eventId, tie.mode, Object.hasOwn(tie, 'value')]),
      [['storm', 'forced', false]]
    );
    const events = await failedAttempt(saved.failureEvents, calm);
    assert.deepEqual(
      events.map(({ id, forcedBy }) => ({ id, forcedBy })),
      [{ id: 'storm', forcedBy: 'failure' }]
    );
  });

  it('asks before "Open the check" leaves unsaved edits: Cancel stays, Discard leaves', async () => {
    const calls = [];
    await mountManager(calls, { confirmDiscardGatheringTaskResult: false });
    await click(target.querySelector('[data-gathering-add-failure-event]'));
    await click(target.querySelector('[data-gathering-failure-open-check]'));
    assert.ok(calls.some((call) => call[0] === 'confirmDiscardDirtyGatheringTaskDraft'));
    assert.ok(target.querySelector('[data-gathering-failure-event]') !== null, 'the edit stays');
    assert.equal(
      target.querySelector('.fabricate-manager').dataset.managerView,
      'gathering-task-edit'
    );
    unmount(mounted);
    mounted = null;
    target.remove();
    const discarding = [];
    await mountManager(discarding, { confirmDiscardGatheringTaskResult: true });
    await click(target.querySelector('[data-gathering-add-failure-event]'));
    await click(target.querySelector('[data-gathering-failure-open-check]'));
    assert.ok(discarding.some((call) => call[0] === 'confirmDiscardDirtyGatheringTaskDraft'));
    const view = () => target.querySelector('.fabricate-manager').dataset.managerView;
    assert.equal(view(), 'checks-gathering');
  });

  it('saves a currency row added to the d100 Failure set', async () => {
    const calls = [];
    await mountManager(calls, {
      selectedCurrency: { enabled: true, units: [{ ...GOLD, contains: [] }] },
    });
    await click(target.querySelector(`${FAILURE_SET} [data-recipe-add="result-item"]`));
    await click(document.querySelector('[data-menu-item="result-currency"]'));
    const row = target.querySelector(`${FAILURE_SET} [data-recipe-result-item]`);
    await type(row.querySelector('[data-recipe-option-search]'), 'Gol');
    await click(document.querySelector('[data-recipe-option-suggestion="gp"]'));
    const amount = target.querySelector(`${FAILURE_SET} [data-recipe-currency-amount]`);
    await type(amount, '3');
    amount.dispatchEvent(new globalThis.Event('blur'));
    await settle();
    await click(headerSaveButton(target));
    const saved = calls.findLast((call) => call[0] === 'updateGatheringLibraryTask');
    const failure = saved[3].resultGroups.find((group) => group.role === 'failure');
    assert.deepEqual(
      failure.results.map(({ kind, unit, quantity }) => [kind, unit, quantity]),
      [['currency', 'gp', 3]]
    );
  });
}
