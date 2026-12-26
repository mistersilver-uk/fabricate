/** The gathering task editor's readiness rows, counts, verdict and notices. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  TASK_CHECK_TIER_TARGET,
  TASK_DURATION_TARGET,
  TASK_NAME_TARGET,
  drawsTaskDifficulty,
  drawsTaskTierSelect,
  gatheringTaskReadiness,
  gatheringTaskValidation,
  rowDetailOf,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { timeRequirementErrors } from '../src/utils/timeRequirement.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';
import { createStore } from './helpers/manager/managerStoreFake.js';

const keyed = createKeyedI18n({ fillSlots: true });
const text = (key) => keyed.localize(key);
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
// Rarer first, so every rule can be granted: a is 10%, b 20%, c 30%.
const row = (id, componentId) => ({
  id,
  componentId,
  quantity: 1,
  dropRate: 10 * (id.codePointAt(0) - 96),
});
const statuses = (rows) => rows.map((entry) => [entry.id, entry.group, entry.status]);

describe('gatheringTaskReadiness', () => {
  it('passes a clean d100 task on its name, its drop rules and its reward rule', () => {
    const { rows, counts } = gatheringTaskReadiness({
      task: { name: 'Forage', dropRows: [row('a', 'c1'), row('b', 'c2')] },
      mode: 'd100',
      validation: { valid: true, errors: [] },
    });
    assert.deepEqual(statuses(rows), [
      ['name', 'overview', 'pass'],
      ['results', 'results', 'pass'],
      ['rewardRule', 'results', 'pass'],
    ]);
    assert.deepEqual(counts, { passing: 3, warnings: 0, blocking: 0 });
  });

  it('turns every error the Save reads into exactly one blocking row, the name first', () => {
    const errors = ['Task name is required', 'Task "unnamed" drop row "a" needs a component'];
    const { rows, counts } = gatheringTaskReadiness({
      task: { name: '  ', dropRows: [] },
      mode: 'd100',
      validation: { valid: false, errors, nameErrors: errors.slice(0, 1) },
    });
    assert.deepEqual(statuses(rows), [
      ['name', 'overview', 'block'],
      ['result-1', 'results', 'block'],
      ['rewardRule', 'results', 'pass'],
    ]);
    assert.deepEqual(
      rows.filter((entry) => entry.status === 'block').map((entry) => entry.message),
      errors
    );
    assert.equal(counts.blocking, errors.length, 'the blocking count is the error count');
  });

  it('routes the name row on the store`s name errors, never on where they sit', () => {
    const errors = ['Rich tier needs a set', 'Task name is required'];
    const named = gatheringTaskReadiness({
      task: { name: '' },
      mode: 'routed',
      validation: { valid: false, errors, nameErrors: ['Task name is required'] },
      routedOutcomeTiers: [{ id: 'rich' }],
    });
    assert.deepEqual(
      named.rows.map((entry) => [entry.id, entry.status, entry.message]),
      [
        ['name', 'block', 'Task name is required'],
        ['result-1', 'block', 'Rich tier needs a set'],
        ['routedTiers', 'pass', undefined],
      ]
    );
    const unnamed = gatheringTaskReadiness({
      task: { name: '' },
      mode: 'straight',
      validation: { valid: false, errors: ['Name clash'] },
    });
    assert.deepEqual(
      statuses(unnamed.rows).slice(0, 2),
      [
        ['name', 'overview', 'pass'],
        ['result-1', 'results', 'block'],
      ],
      'an error the store does not file as a name error is not claimed by a blank name'
    );
  });

  for (const mode of ['straight', 'simple']) {
    it(`passes a clean ${mode} task on its name and its result set`, () => {
      const { rows } = gatheringTaskReadiness({
        task: { name: 'Ore' },
        mode,
        validation: { valid: true, errors: [] },
      });
      assert.deepEqual(statuses(rows), [
        ['name', 'overview', 'pass'],
        ['results', 'results', 'pass'],
      ]);
    });
  }

  it('drops a blank error and trims the rest', () => {
    const { rows } = gatheringTaskReadiness({
      task: { name: 'Ore' },
      mode: 'straight',
      validation: { valid: false, errors: ['  ', ' x '] },
    });
    assert.deepEqual(
      rows.filter((entry) => entry.status === 'block').map((entry) => [entry.id, entry.message]),
      [['result-1', 'x']]
    );
  });

  it('files a named task`s errors under Results only', () => {
    const { rows } = gatheringTaskReadiness({
      task: { name: 'Ore' },
      mode: 'straight',
      validation: { valid: false, errors: ['Direct mode requires exactly one result group'] },
    });
    assert.deepEqual(statuses(rows), [
      ['name', 'overview', 'pass'],
      ['result-1', 'results', 'block'],
    ]);
  });

  it('warns, without blocking, of a routed task under a check with no tiers', () => {
    const { rows, counts } = gatheringTaskReadiness({
      task: { name: 'Ore' },
      mode: 'routed',
      validation: { valid: true, errors: [] },
      routedOutcomeTiers: [],
    });
    assert.deepEqual(statuses(rows).at(-1), ['routedTiers', 'results', 'warn']);
    assert.deepEqual(counts, { passing: 2, warnings: 1, blocking: 0 });
    const tiered = gatheringTaskReadiness({
      task: { name: 'Ore' },
      mode: 'routed',
      routedOutcomeTiers: [{ id: 'rich', name: 'Rich' }],
    });
    assert.equal(tiered.rows.at(-1).status, 'pass');
  });

  it('warns of a component on more than one drop row anywhere in the record', () => {
    const task = { name: 'Forage', dropRows: [row('a', 'c1'), row('b', 'c2'), row('c', 'c1')] };
    const warned = gatheringTaskReadiness({ task, mode: 'd100', rewardRules: null });
    assert.deepEqual(statuses(warned.rows).at(-1), ['rewardRule', 'results', 'warn']);
    const allDrops = gatheringTaskReadiness({
      task,
      mode: 'd100',
      rewardRules: { rewardSelectionMode: 'allDrops' },
    });
    assert.ok(
      allDrops.rows.every((entry) => entry.id !== 'rewardRule'),
      'an all-drops rule awards every row, so the check does not apply'
    );
  });

  it('does not count drop rows with no component as a repeated component', () => {
    const task = { name: 'Forage', dropRows: [row('a', undefined), row('b', undefined)] };
    const { rows } = gatheringTaskReadiness({ task, mode: 'd100' });
    assert.deepEqual(statuses(rows).at(-1), ['rewardRule', 'results', 'pass']);
  });

  it('runs the results check on a Progressive task, whose steps the store validates', () => {
    const { rows } = gatheringTaskReadiness({ task: { name: 'Old' }, mode: 'progressive' });
    assert.deepEqual(statuses(rows), [
      ['name', 'overview', 'pass'],
      ['results', 'results', 'pass'],
    ]);
  });
});

describe('gatheringTaskValidation', () => {
  const blocked = () =>
    gatheringTaskValidation(
      {
        task: { name: '' },
        mode: 'routed',
        validation: {
          valid: false,
          errors: ['Task name is required', 'Rich tier needs a set'],
          nameErrors: ['Task name is required'],
        },
        routedOutcomeTiers: [],
      },
      text
    );

  it('groups the rows in tab order, and counts them from the rows it draws', () => {
    const validation = blocked();
    assert.deepEqual(
      validation.groups.map((group) => [
        group.id,
        group.label,
        group.rows.map((entry) => entry.id),
      ]),
      [
        ['overview', localized(`${TASKS}.Tabs.Overview`), ['name']],
        ['results', localized(`${TASKS}.Tabs.Results`), ['result-1', 'routedTiers']],
      ]
    );
    const drawn = validation.groups.flatMap((group) => group.rows);
    assert.deepEqual(validation.counts, {
      passing: drawn.filter((entry) => entry.status === 'pass').length,
      warnings: drawn.filter((entry) => entry.status === 'warn').length,
      blocking: drawn.filter((entry) => entry.status === 'block').length,
    });
    assert.deepEqual(validation.marks, [
      { label: '2', tone: 'danger' },
      { label: '1', tone: 'warning' },
    ]);
  });

  it('says what Save prevents, and addresses each failing row', () => {
    const validation = blocked();
    assert.equal(validation.summary.status, 'block');
    assert.equal(validation.summary.title, localized(`${VALIDATION}.SummaryBlocked`));
    const [name, result, tiers] = validation.groups.flatMap((group) => group.rows);
    assert.deepEqual(
      [name.target, name.focusTarget, name.title, name.detail],
      ['overview', TASK_NAME_TARGET, localized(`${VALIDATION}.NameFail`), ''],
      'the name row says what to fix in its title, so it repeats no store sentence'
    );
    assert.deepEqual(
      [result.target, result.focusTarget, result.detail],
      ['results', undefined, 'Rich tier needs a set']
    );
    assert.equal(tiers.target, 'results');
  });

  it('shares one copy between a warning row and the Results notice that reads it', () => {
    const validation = blocked();
    assert.equal(
      validation.blockingNotice,
      localized(`${TASKS}.Results.ValidationBlocksSaveOne`),
      'the name is not a result'
    );
    assert.deepEqual(
      validation.warnings.map((entry) => [entry.id, entry.title]),
      [['routedTiers', localized(`${TASKS}.Results.NoRoutedTiers`)]]
    );
  });

  it('titles a warning row by its check name and puts the sentence in its detail', () => {
    const rows = (context) =>
      gatheringTaskValidation(context, text)
        .groups.flatMap((group) => group.rows)
        .filter((entry) => entry.status === 'warn');
    assert.deepEqual(
      rows({ task: { name: 'Ore' }, mode: 'routed', routedOutcomeTiers: [] }).map((entry) => [
        entry.title,
        entry.detail,
      ]),
      [[localized(`${VALIDATION}.RoutedTiersPass`), localized(`${TASKS}.Results.NoRoutedTiers`)]]
    );
    const [reward] = rows({
      task: { name: 'Ore', dropRows: [{ componentId: 'c' }, { componentId: 'c' }] },
      mode: 'd100',
    });
    assert.equal(reward.title, localized(`${VALIDATION}.RewardRulePass`));
    assert.equal(reward.detail, localized(`${TASKS}.RewardRuleNotice`));
  });

  it('strips the internal task id from a store message shown as a row detail', () => {
    const errors = [
      'Task "hb-task-slowbloom" check tier "Abundant" requires one result group',
      'Task "Ore" result group "Ore" requires a result',
    ];
    const validation = gatheringTaskValidation(
      { task: { name: 'Ore' }, mode: 'routed', validation: { valid: false, errors } },
      text
    );
    assert.deepEqual(
      validation.groups
        .flatMap((group) => group.rows)
        .filter((entry) => entry.status === 'block')
        .map((entry) => entry.detail),
      ['Check tier "Abundant" requires one result group', 'Result group "Ore" requires a result']
    );
    assert.equal(rowDetailOf('Needs a thing'), 'Needs a thing', 'no prefix, no change');
  });

  it('reads a clean task as all clear, with no marks, no notice and no View on a pass', () => {
    const validation = gatheringTaskValidation(
      { task: { name: 'Ore' }, mode: 'straight', validation: { valid: true, errors: [] } },
      text
    );
    assert.equal(
      validation.summary.title,
      localized('FABRICATE.Admin.Manager.Validation.SummaryAllClear')
    );
    assert.deepEqual(validation.marks, []);
    assert.equal(validation.blockingNotice, '');
    for (const entry of validation.groups.flatMap((group) => group.rows)) {
      assert.ok(!entry.target, `${entry.id} passes, so it has no address`);
    }
  });

  it('titles a straight task`s results row for its result set, not for drop rules', () => {
    const title = (validation) =>
      gatheringTaskValidation({ task: { name: 'Ore' }, mode: 'straight', validation }, text)
        .groups.flatMap((group) => group.rows)
        .find((entry) => entry.group === 'results').title;
    assert.equal(title({ valid: true, errors: [] }), localized(`${VALIDATION}.ResultSetsPass`));
    assert.equal(title({ valid: false, errors: ['x'] }), localized(`${VALIDATION}.ResultSetFail`));
  });

  it('reads warnings alone as saving with warnings', () => {
    const validation = gatheringTaskValidation(
      { task: { name: 'Ore' }, mode: 'routed', routedOutcomeTiers: [] },
      text
    );
    assert.equal(validation.summary.status, 'warn');
    assert.equal(validation.summary.title, localized(`${VALIDATION}.SummaryWarnings`));
  });
});

describe('the manager store double`s task validation', () => {
  const validate = (gatheringTaskValidation) =>
    createStore([], { gatheringTaskValidation }).validateGatheringLibraryTask({});

  it('refuses a fixture that blocks Save with no blocking row', () => {
    assert.throws(() => validate(() => ({ valid: false, errors: [] })), /store contract/);
    assert.throws(
      () => validate(() => ({ valid: false, errors: ['x'], nameErrors: ['y'] })),
      /store contract/,
      'a name error is one of the errors'
    );
  });

  it('blocks exactly when the fixture refuses Save', () => {
    for (const fixture of [
      undefined,
      () => ({ valid: false, errors: ['Name clash'] }),
      () => ({
        valid: false,
        errors: ['Task name is required'],
        nameErrors: ['Task name is required'],
      }),
    ]) {
      const validation = validate(fixture);
      const { counts } = gatheringTaskReadiness({
        task: { name: '' },
        mode: 'straight',
        validation,
      });
      assert.equal(counts.blocking > 0, !validation.valid);
    }
  });
});

describe('the difficulty tier row', () => {
  const check = { dc: 15, tiers: [{ id: 'hard', name: 'Hard', dc: 19 }] };
  const tierRows = (context) =>
    gatheringTaskReadiness({ validation: { valid: true, errors: [] }, ...context }).rows.filter(
      (entry) => entry.id === 'checkTier'
    );

  it('passes a tier the check holds and warns of a deleted one, under Overview', () => {
    for (const mode of ['routed', 'simple']) {
      assert.deepEqual(
        statuses(tierRows({ task: { checkTierId: 'hard' }, mode, checkConfig: check })),
        [['checkTier', 'overview', 'pass']]
      );
      assert.deepEqual(
        statuses(tierRows({ task: { checkTierId: 'gone' }, mode, checkConfig: check })),
        [['checkTier', 'overview', 'warn']]
      );
    }
  });

  it('draws no row for a task without a tier, a mode without a DC, or one DC for every attempt', () => {
    const gone = { checkTierId: 'gone' };
    assert.deepEqual(tierRows({ task: {}, mode: 'routed', checkConfig: check }), []);
    for (const mode of ['d100', 'progressive', 'straight']) {
      assert.deepEqual(tierRows({ task: gone, mode, checkConfig: check }), [], mode);
    }
    const system = { ...check, dcScope: 'system' };
    assert.deepEqual(tierRows({ task: gone, mode: 'routed', checkConfig: system }), []);
  });

  it('draws no row where the card draws no tier select: no check, or fixed bands', () => {
    for (const checkTierId of ['hard', 'gone']) {
      const task = { checkTierId };
      // Simple with its check off passes no check, so its card draws no tier select.
      assert.deepEqual(tierRows({ task, mode: 'simple', checkConfig: null }), [], checkTierId);
      assert.equal(drawsTaskTierSelect(null, task), false);
      const fixed = { ...check, type: 'fixed' };
      assert.deepEqual(tierRows({ task, mode: 'routed', checkConfig: fixed }), [], checkTierId);
      assert.equal(drawsTaskTierSelect(fixed, task), false);
      assert.equal(drawsTaskTierSelect(check, task), true, 'a target check draws it');
    }
  });

  it('says what a task on a deleted tier rolls against, in its check’s own word', () => {
    const detail = (checkConfig, task) =>
      gatheringTaskValidation(
        { task: { name: 'Ore', checkTierId: 'gone', ...task }, mode: 'routed', checkConfig },
        text
      )
        .groups.find((entry) => entry.id === 'overview')
        .rows.find((entry) => entry.id === 'checkTier').detail;
    const evaluation = (fields) => ({ ...check, evaluation: { product: 'sum', ...fields } });
    const attribute = evaluation({
      direction: 'over',
      target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add' },
    });
    const count = {
      ...check,
      evaluation: { product: 'count', pool: { base: '4', die: 6, threshold: '5' } },
    };
    const cases = [
      [check, {}, 'CheckTierMissing'],
      [evaluation({ direction: 'under' }), {}, 'CheckTierMissingTarget'],
      [attribute, {}, 'CheckTierMissingAdjustment'],
      [count, {}, 'CheckTierMissingSuccesses'],
      // Its own value is read first, so the row claims nothing about the system's number.
      [check, { dcOverride: 12 }, 'CheckTierMissingOwn'],
      [attribute, { adjustmentOverride: 2 }, 'CheckTierMissingOwn'],
      [count, { successesOverride: 3 }, 'CheckTierMissingOwn'],
    ];
    for (const [checkConfig, task, key] of cases) {
      assert.equal(detail(checkConfig, task), localized(`${VALIDATION}.${key}`), key);
    }
    assert.equal(
      detail(attribute, { dcOverride: 12 }),
      localized(`${VALIDATION}.CheckTierMissingAdjustment`),
      'a kept DC the check does not read is not its own value'
    );
  });

  it('titles the warning, states it, and sends its View to the tier select', () => {
    const validation = gatheringTaskValidation(
      { task: { name: 'Ore', checkTierId: 'gone' }, mode: 'routed', checkConfig: check },
      text
    );
    const group = validation.groups.find((entry) => entry.id === 'overview');
    assert.deepEqual(
      group.rows
        .filter((entry) => entry.id === 'checkTier')
        .map((entry) => [entry.status, entry.title, entry.detail, entry.target, entry.focusTarget]),
      [
        [
          'warn',
          localized(`${VALIDATION}.CheckTierPass`),
          localized(`${VALIDATION}.CheckTierMissing`),
          'overview',
          TASK_CHECK_TIER_TARGET,
        ],
      ]
    );
    assert.deepEqual(
      validation.groups.map((entry) => entry.id),
      ['overview', 'results'],
      'the tier row sits under Overview, in tab order'
    );
  });
});

describe('whether the task difficulty card is drawn', () => {
  it('draws it where the check ignores task difficulty only for a stored value of any field', () => {
    const ignoring = [
      { type: 'fixed', fixedOutcomes: [] },
      { type: 'relative', dcScope: 'system' },
    ];
    const stored = [
      { dcOverride: 12 },
      { adjustmentOverride: 0 },
      { successesOverride: 2 },
      { checkTierId: 'hard' },
    ];
    for (const check of ignoring) {
      assert.equal(drawsTaskDifficulty(check, {}), false, `${JSON.stringify(check)}: nothing`);
      for (const task of stored) {
        assert.equal(drawsTaskDifficulty(check, task), true, `${JSON.stringify(task)} is kept`);
      }
    }
    assert.equal(drawsTaskDifficulty({ type: 'relative', dcScope: 'task' }, {}), true);
  });
});

describe('the duration row', () => {
  const validate = (timeRequirement, validation = null) =>
    gatheringTaskValidation(
      { task: { name: 'Fell', dropRows: [], timeRequirement }, mode: 'd100', validation },
      text
    );
  const durationRows = (timeRequirement, validation = null) =>
    validate(timeRequirement, validation).groups.flatMap((group) =>
      group.rows.filter((entry) => entry.id === 'duration')
    );

  it('reads only a stored duration, and passes one stored as the editor writes it', () => {
    for (const none of [null, 'x', 7, true, []]) {
      assert.deepEqual(durationRows(none), [], `${JSON.stringify(none)} draws no row`);
    }
    const [stored] = durationRows({ hours: 2 });
    assert.deepEqual([stored.group, stored.status], ['overview', 'pass']);
    assert.equal(stored.title, localized(`${VALIDATION}.DurationPass`));
    assert.ok(!stored.focusTarget, 'a passing row draws no View');
  });

  it('warns under Overview of a value the engine reads otherwise, and its View finds the units', () => {
    for (const odd of [{ hours: 1.5 }, { weeks: 2 }]) {
      const [warned] = durationRows(odd);
      const where = JSON.stringify(odd);
      assert.deepEqual([warned.group, warned.status], ['overview', 'warn'], where);
      assert.equal(warned.detail, localized(`${VALIDATION}.DurationOdd`), where);
      assert.deepEqual([warned.target, warned.focusTarget], ['overview', TASK_DURATION_TARGET]);
    }
  });

  it('blocks once under Overview for a duration players cannot start, never under Results', () => {
    const stored = { hours: 'x' };
    const durationErrors = timeRequirementErrors(stored);
    const store = { valid: false, errors: [...durationErrors], nameErrors: [], durationErrors };
    const validation = validate(stored, store);
    const blocking = validation.groups.flatMap((group) =>
      group.rows.filter((entry) => entry.status === 'block')
    );
    assert.deepEqual(
      blocking.map((entry) => [entry.id, entry.group]),
      [['duration', 'overview']]
    );
    assert.equal(blocking[0].title, localized(`${VALIDATION}.DurationUnusable`));
    assert.deepEqual(
      [blocking[0].target, blocking[0].focusTarget],
      ['overview', TASK_DURATION_TARGET]
    );
    assert.equal(validation.counts.blocking, 1);
    assert.equal(validation.blockingNotice, '', 'the Results notice does not count it');
  });
});
