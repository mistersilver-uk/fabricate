/** The gathering task editor's Validation tab, mounted, and its row action's wiring. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { gatheringTaskValidation } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  describeValidationAddressPairing,
  describeValidationHostContract,
} from '../helpers/validationAddressContracts.js';
import { railCounts, rowStatusTally } from '../helpers/validationSurfaceReadings.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-validation-',
  rawModules: FOUNDRY_BRIDGE_RAW_MODULES,
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/EditorValidationSurface.svelte',
    'src/ui/svelte/apps/manager/gathering-task/GatheringTaskValidationTab.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskValidationTab.svelte',
});

/** The host's `text`: the localized string, as the editor hands it down. */
const text = (key) => game.i18n.localize(key);
const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const PASS = localized('FABRICATE.Admin.Manager.Validation.StatusPass');
const BLOCKS = localized(`${TASKS}.Validation.StatusBlock`);
const heroTitle = (root) => root.querySelector('.manager-recipe-rail-summary-title').textContent;
let restoreI18n;
const drop = (id, componentId, dropRate = 10) => ({ id, componentId, quantity: 1, dropRate });

/** Mount the tab over one readiness reading, recording each row action. */
async function mountTab(context) {
  const selected = [];
  const validation = gatheringTaskValidation(context, text);
  const root = await harness.mount({
    text,
    validation,
    onSelectIssue: (...args) => {
      selected.push(args);
    },
  });
  const rows = () =>
    [...root.querySelectorAll(':scope [data-gathering-task-validation-check]')].map((row) => [
      row.dataset.gatheringTaskValidationCheck,
      /\bis-(pass|warn|block)\b/.exec(row.className)?.[1],
      row.querySelector('.manager-recipe-val-pill').textContent.trim(),
    ]);
  const verdict = () =>
    root.querySelector(':scope [data-editor-validation-summary]').dataset.editorValidationSummary;
  return { root, rows, verdict, selected, marks: validation.marks };
}

describe('GatheringTaskValidationTab', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('draws a clean task as passing groups in tab order, with no View on a pass', async () => {
    const { root, rows, verdict } = await mountTab({
      task: { name: 'Forage', dropRows: [drop('a', 'c1')] },
      mode: 'd100',
      validation: { valid: true, errors: [] },
    });
    assert.ok(Boolean(root.querySelector('[data-gathering-task-validation]')), 'the editor hook');
    assert.equal(
      root.querySelector('[data-gathering-task-validation]').getAttribute('aria-label'),
      localized(`${TASKS}.Tabs.Validation`),
      'the root is a named region'
    );
    assert.deepEqual(
      [...root.querySelectorAll(':scope [data-validation-group]')].map(
        (group) => group.dataset.validationGroup
      ),
      ['overview', 'results']
    );
    assert.deepEqual(rows(), [
      ['name', 'pass', PASS],
      ['results', 'pass', PASS],
      ['rewardRule', 'pass', PASS],
    ]);
    assert.equal(verdict(), 'pass');
    assert.equal(heroTitle(root), localized('FABRICATE.Admin.Manager.Validation.SummaryAllClear'));
    assert.ok(!root.querySelector('[data-gathering-task-validation-view]'), 'nothing to fix');
  });

  it('draws warnings alone as saving with warnings', async () => {
    const { root, rows, verdict } = await mountTab({
      task: { name: 'Forage', dropRows: [drop('a', 'c1'), drop('b', 'c1', 20)] },
      mode: 'd100',
      rewardRules: { rewardSelectionMode: 'highestRankedDrop' },
    });
    assert.deepEqual(rows().at(-1), [
      'rewardRule',
      'warn',
      localized('FABRICATE.Admin.Manager.Validation.StatusWarn'),
    ]);
    const warned = root.querySelector('[data-gathering-task-validation-check="rewardRule"]');
    const part = (name) => warned.querySelector(`.manager-recipe-val-${name}`).textContent;
    assert.equal(part('title'), localized(`${TASKS}.Validation.RewardRulePass`), 'its check name');
    assert.equal(
      part('detail'),
      localized(`${TASKS}.RewardRuleNotice`),
      'the sentence is the detail'
    );
    assert.equal(verdict(), 'warn');
    assert.equal(heroTitle(root), localized(`${TASKS}.Validation.SummaryWarnings`));
    assert.deepEqual(railCounts(root), rowStatusTally(root), 'the counts are the rows');
  });

  it('draws each Save error as one row that blocks save, and routes its View', async () => {
    const errors = ['Task name is required', 'Task "x" check tier "Rich" needs one result group'];
    const { root, rows, verdict, selected } = await mountTab({
      task: { name: '' },
      mode: 'routed',
      validation: { valid: false, errors, nameErrors: errors.slice(0, 1) },
      routedOutcomeTiers: [{ id: 'rich', name: 'Rich' }],
    });
    assert.deepEqual(rows(), [
      ['name', 'block', BLOCKS],
      ['result-1', 'block', BLOCKS],
      ['routedTiers', 'pass', PASS],
    ]);
    assert.equal(verdict(), 'block');
    assert.equal(heroTitle(root), localized(`${TASKS}.Validation.SummaryBlocked`));
    assert.match(root.textContent, /Check tier "Rich" needs one result group/, 'the Save`s reason');
    assert.doesNotMatch(root.textContent, /Task "x"/, 'the internal task id is not shown');
    assert.deepEqual(railCounts(root), { passing: 1, warnings: 0, blocking: errors.length });
    assert.deepEqual(railCounts(root), rowStatusTally(root), 'the counts are the rows');

    for (const id of ['name', 'result-1']) {
      root
        .querySelector(
          `[data-gathering-task-validation-check="${id}"] [data-gathering-task-validation-view]`
        )
        .click();
    }
    assert.deepEqual(selected, [
      ['overview', 'gathering-task-name'],
      ['results', undefined],
    ]);
  });

  it('draws a passing Results row for a Progressive task, and blocks on its store errors', async () => {
    const steps = { id: 'rg', name: '', results: [{ id: 'a', componentId: 'c1', quantity: 1 }] };
    const clean = await mountTab({
      task: { name: 'Hunt', resultGroups: [steps] },
      mode: 'progressive',
      validation: { valid: true, errors: [] },
    });
    assert.deepEqual(clean.rows(), [
      ['name', 'pass', PASS],
      ['results', 'pass', PASS],
    ]);
    await harness.remount();

    // Two result sets are a store error, as the runtime refuses the task: never a warning.
    const several = await mountTab({
      task: { name: 'Hunt', resultGroups: [steps, { ...steps, id: 'rg2' }] },
      mode: 'progressive',
      validation: { valid: false, errors: ['Task holds 2 result sets'] },
    });
    assert.equal(several.verdict(), 'block');
    assert.ok(
      several.rows().every(([, status]) => status !== 'warn'),
      'no warning row'
    );
  });

  it('blocks on a single error, and marks the tab with it', async () => {
    const { root, verdict, marks } = await mountTab({
      task: { name: 'Ore' },
      mode: 'straight',
      validation: { valid: false, errors: ['Task "Ore" result group "Ore" requires a result'] },
    });
    assert.equal(verdict(), 'block');
    assert.equal(heroTitle(root), localized(`${TASKS}.Validation.SummaryBlocked`));
    assert.deepEqual(marks, [{ label: '1', tone: 'danger' }]);
    assert.deepEqual(railCounts(root), { passing: 1, warnings: 0, blocking: 1 });
  });
});

describeValidationAddressPairing({
  title: 'the gathering task addresses the readiness emits are carried by the Overview tab',
  producerFile: 'gathering-task/gatheringTaskReadiness.js',
  tableName: 'TASK_NAME_TARGET and TASK_ENABLED_TARGET',
  tablePattern:
    /(export const TASK_NAME_TARGET = '[^']+';[^]*?export const TASK_ENABLED_TARGET = '[^']+';)/u,
  addressPattern: /export const TASK_\w+_TARGET = '([^']+)'/gu,
  expectedAddressCount: 2,
  expectation: 'the name input and the enabled switch',
  destinations: {
    'gathering-task-name': 'gathering-task/GatheringTaskOverviewTab.svelte',
    'gathering-task-enabled': 'gathering-task/GatheringTaskOverviewTab.svelte',
  },
  // `StatusToggle` takes the stamp through its attribute bag; the switched-off mounted suite proves
  // the switch carries `TASK_ENABLED_TARGET` and takes focus.
  focusProvenElsewhere: ['gathering-task-enabled'],
  routeNoun: 'tab',
  destinationNoun: 'tab',
});

describeValidationHostContract({
  title: 'GatheringTaskEditView wires the row action in the order the mechanism needs',
  hostFile: 'GatheringTaskEditView.svelte',
  tabComponent: 'GatheringTaskValidationTab',
  routeCall: 'onTabChange(route.id)',
  regionMarker: 'data-gathering-task-issue-announcement',
  regionOutsideNoun: 'tab chain',
  mustPrecede: [
    {
      marker: '{#if task}',
      present: 'the tab chain must exist',
      order: 'the region sits outside the tab chain',
    },
  ],
});
