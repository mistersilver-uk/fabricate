/**
 * The task editor's Results tab per mode, mounted: Simple and Routed name it Results and
 * Progressive Award steps, each under the icon its mode card shows, counting its sets or steps
 * with the strip's own count; Simple counts its Failure set only while a failed check awards it.
 * Validation's results group takes the tab's name and icon, and its View lands on the tab. A
 * d100 Failure card with results on failure off says the set awards nothing once, in its lead.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringModeOptions } from '../../src/ui/svelte/apps/manager/gatheringModeOptions.js';
import {
  createGatheringTaskEditorHarness,
  taskStudioOf,
} from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-result-tab-modes-');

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

const TABS = 'FABRICATE.Admin.Manager.Environment.Tasks.Tabs';
const RESULTS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results';
const HERB = (id) => ({ id, componentId: 'herb', quantity: 1 });
const FAILURE = { id: 'fail', name: 'Failure', role: 'failure', results: [HERB('f1')] };
const ON = { enabled: true, failureResultPolicy: 'perRecord', simple: { rollFormula: '1d20' } };
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const iconOf = (mode) => gatheringModeOptions.find((option) => option.value === mode).icon;

/** The editor for a task in `mode` holding `resultGroups`, on `tab`. */
function mount(mode, resultGroups, { check = ON, tab = 'overview', errors = [] } = {}) {
  return harness.mount({
    task: { id: 'task-a', name: 'Gather', dropRows: [], resultGroups },
    activeTab: tab,
    studio: taskStudioOf({ mode }),
    gatheringCheck: check,
    managedItemOptions: [{ id: 'herb', name: 'Herb', img: '' }],
    ...(errors.length > 0 && { validation: { valid: false, errors } }),
    onTabChange: (activeTab) => harness.setProps({ activeTab }),
  });
}

/** The Results tab as drawn: its label, its icon's classes and its own count. */
function resultsTab(root) {
  const tab = root.querySelector(':scope [data-gathering-task-tab="results"]');
  const count = tab.querySelector(':scope > .manager-editor-tab-count');
  return {
    tab,
    icon: tab.querySelector(':scope > i')?.className ?? '',
    count: count ? Number(count.textContent) : null,
  };
}

describe('the gathering task editor’s Results tab', () => {
  const CASES = [
    ['simple', `${TABS}.Results`, [{ id: 'win', name: '', results: [HERB('a')] }, FAILURE], 2],
    ['routed', `${TABS}.Results`, ['a', 'b', 'c'].map((id) => ({ id, name: id, results: [] })), 3],
    [
      'progressive',
      `${TABS}.AwardSteps`,
      [{ id: 'win', name: '', results: [HERB('a'), HERB('b'), HERB('c'), HERB('d')] }],
      4,
    ],
  ];
  for (const [mode, labelKey, sets, count] of CASES) {
    it(`is named, marked and counted as ${mode} draws it`, async () => {
      const check = mode === 'progressive' ? { ...ON, progressive: { rollFormula: '1d20' } } : ON;
      const root = await mount(mode, sets, { check });
      const drawn = resultsTab(root);
      assert.ok(drawn.tab.textContent.includes(localized(labelKey)), drawn.tab.textContent);
      for (const part of iconOf(mode).split(' ')) assert.ok(drawn.icon.includes(part), part);
      assert.equal(drawn.count, count);
    });
  }

  it('leaves a Failure set out of Simple’s count while a failed check awards nothing', async () => {
    const sets = [{ id: 'win', name: '', results: [HERB('a')] }, FAILURE];
    const off = await mount('simple', sets, { check: { ...ON, enabled: false } });
    assert.equal(resultsTab(off).count, 1, 'the check is off');
    await harness.remount();
    const never = await mount('simple', sets, { check: { ...ON, failureResultPolicy: 'never' } });
    assert.equal(resultsTab(never).count, 1, 'results on failure are off');
    await harness.remount();
    const empty = await mount('simple', [sets[0], { ...FAILURE, results: [] }]);
    assert.equal(resultsTab(empty).count, 1, 'the set holds nothing');
  });

  it('names Validation’s results group as its tab, and its View lands there', async () => {
    const sets = [{ id: 'win', name: '', results: [HERB('a')] }];
    const check = { ...ON, progressive: { rollFormula: '1d20' } };
    const root = await mount('progressive', sets, { check, tab: 'validation', errors: ['x'] });
    const group = root.querySelector(':scope [data-validation-group="results"]');
    assert.ok(group.textContent.includes(localized(`${TABS}.AwardSteps`)));
    assert.ok(group.querySelector('i').className.includes('fa-bars-progress'));
    group.querySelector('[data-gathering-task-validation-view]').click();
    await settle();
    await settle();
    const tab = root.querySelector(':scope [data-gathering-task-tab="results"]');
    assert.equal(tab.getAttribute('aria-selected'), 'true');
  });
});

describe('a d100 task’s Failure card while results on failure are off', () => {
  it('says the set awards nothing in its lead alone, where Simple’s set keeps its note', async () => {
    const check = { ...ON, failureResultPolicy: 'never', d100: { failureRule: 'natural1' } };
    const root = await mount('d100', [FAILURE], { check, tab: 'failure' });
    const card = root.querySelector(':scope [data-gathering-task-results="d100-failure"]');
    assert.ok(card.textContent.includes(localized(`${RESULTS}.D100FailureHint`)));
    assert.ok(card.querySelector('[data-recipe-failure-set-note]') === null);
    await harness.remount();
    const simple = await mount('simple', [{ id: 'win', name: '', results: [] }, FAILURE], {
      check: { ...ON, failureResultPolicy: 'never' },
      tab: 'results',
    });
    assert.ok(simple.querySelector(':scope [data-recipe-failure-set-note="policy"]') !== null);
  });
});
