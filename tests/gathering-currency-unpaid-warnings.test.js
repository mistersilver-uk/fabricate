/**
 * A gathering task holding a currency row the world cannot credit, whoever gathers: the system's
 * currency switched off or its unit gone. The task's Validation warns on that row and names its
 * set without blocking Save, the mode-change confirmation counts it under changes, and system
 * validation lists it. A fixed fractional amount blocks Save, and a Progressive step that is a
 * currency says so.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { collectGatheringModeIssues } from '../src/systems/gatheringModeValidation.js';
import { gatheringModeChangeInput } from '../src/systems/manager/gatheringModeChange.js';
import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import {
  taskResultSetErrors,
  validateGatheringResultGroups,
} from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

import { LADDER } from './helpers/gatheringCurrencyWorld.js';

const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 5 };
const CHECK = { enabled: true, failureResultPolicy: 'perRecord', simple: { rollFormula: '1d20' } };
const task = (results, extra = {}) => ({
  id: 't',
  name: 'Forage',
  enabled: true,
  dropRows: [],
  resultGroups: [{ id: 'win', name: 'Haul', results }],
  ...extra,
});
const text = (key) => key;

/** The editor's Validation for `draft` under the system's currency `{ enabled, units }`. */
const validation = (draft, currency, extra = {}) =>
  gatheringTaskValidation(
    {
      task: draft,
      mode: 'simple',
      gatheringCheck: CHECK,
      failureResults: true,
      currency,
      ...extra,
    },
    text
  );
const currencyChecks = (result) =>
  result.groups.flatMap((group) => group.rows).filter((row) => row.id.startsWith('currency-'));

describe('a gathering task’s Validation, for a currency row no attempt can credit', () => {
  it('warns on the row, naming its set, while currency is off, and still saves', () => {
    const result = validation(task([GOLD]), { enabled: false, units: LADDER });
    const [row] = currencyChecks(result);
    assert.equal(row.status, 'warn');
    assert.equal(row.title, 'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyOff');
    assert.equal(
      row.detail,
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyOffDetail'
    );
    assert.deepEqual([row.target, row.focusTarget], ['results', 'result-row-r-gold']);
    assert.equal(result.counts.blocking, 0, 'other edits still save');
    assert.equal(result.warnings.length, 1, 'the Results notice reads it too');
  });

  it('names the set as the editor draws it: a lone set as Success, several by their names', () => {
    const SUCCESS = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.SimpleSuccess';
    const named = (draft) =>
      currencyChecks(
        gatheringTaskValidation(
          {
            task: draft,
            mode: 'simple',
            gatheringCheck: CHECK,
            currency: { enabled: false, units: LADDER },
          },
          (key) => (key.endsWith('.CurrencyOffDetail') ? 'set={set}' : key)
        )
      ).map((row) => row.detail);
    assert.deepEqual(named(task([GOLD])), [`set=${SUCCESS}`]);
    const several = task([GOLD], {
      resultGroups: [
        { id: 'win', name: 'Haul', results: [GOLD] },
        { id: 'more', name: 'Rich', results: [] },
      ],
    });
    assert.deepEqual(named(several), ['set=Haul']);
  });

  it('warns when the world no longer has the unit, and not while it does', () => {
    const missing = currencyChecks(validation(task([GOLD]), { enabled: true, units: [] }));
    assert.equal(
      missing[0].title,
      'FABRICATE.Admin.Manager.Environment.Tasks.Validation.CurrencyUnitMissing'
    );
    assert.deepEqual(
      currencyChecks(validation(task([GOLD]), { enabled: true, units: LADDER })),
      []
    );
  });

  it('reads only a set an attempt awards: a Failure set while results on failure are off is not', () => {
    const failure = { id: 'f', name: '', role: 'failure', results: [GOLD] };
    const draft = task([{ id: 'r', componentId: 'c', quantity: 1 }]);
    draft.resultGroups.push(failure);
    const off = { enabled: false, units: LADDER };
    assert.equal(currencyChecks(validation(draft, off)).length, 1);
    assert.deepEqual(currencyChecks(validation(draft, off, { failureResults: false })), []);
  });
});

describe('Save, for a currency amount', () => {
  const errors = (result) =>
    validateGatheringResultGroups([{ id: 'g', name: 'Haul', results: [result] }], 'Task');

  it('blocks a fixed fractional amount, which no unit can pay, but not a whole or rolled one', () => {
    assert.equal(errors({ ...GOLD, quantity: 2.5 }).length, 1);
    assert.deepEqual(errors(GOLD), []);
    assert.deepEqual(errors({ ...GOLD, quantity: 2.5, quantityFormula: '1d4' }), []);
  });

  it('says a Progressive step that is a currency cannot be awarded', () => {
    const [error] = taskResultSetErrors(
      'progressive',
      [{ id: 'g', results: [GOLD] }],
      null,
      'Task'
    );
    assert.match(error, /award step 1 is a currency/);
  });
});

describe('the mode-change confirmation and system validation', () => {
  const restore = globalThis.game;
  afterEach(() => {
    // ratchet-exempt(lint): restores the global game the test replaced.
    globalThis.game = restore;
  });
  const system = (enabled) => ({
    id: 's1',
    name: 'Herbs',
    features: { gathering: true },
    requirements: { currency: { enabled } },
    gatheringCraftingCheck: CHECK,
  });
  const worldUnits = (units) => {
    // ratchet-exempt(lint): the world's currency ladder is read from Foundry's global game.
    globalThis.game = {
      fabricate: { getCurrencyConfigStore: () => ({ get: () => ({ units }) }) },
    };
  };

  it('counts the task under changes, not ready, while currency is off or its unit is gone', () => {
    worldUnits(LADDER);
    const change = (enabled) =>
      gatheringModeChangeInput({
        tasks: [task([GOLD])],
        fromMode: 'routed',
        toMode: 'simple',
        system: system(enabled),
      });
    assert.deepEqual([change(false).needsChanges, change(false).ready], [['Forage'], []]);
    assert.deepEqual(change(true).ready, ['Forage']);
    worldUnits([]);
    assert.deepEqual(change(true).needsChanges, ['Forage']);
  });

  it('lists the task beside the tasks that cannot start', () => {
    const issues = (enabled, units) =>
      collectGatheringModeIssues(system(enabled), {
        slice: { resolutionMode: 'simple', tasks: [task([GOLD])] },
        tasks: [task([GOLD])],
        world: null,
        currencyUnits: units,
      }).filter((issue) => issue.code === 'taskCurrencyUnpaid');
    assert.deepEqual(
      issues(false, LADDER).map((issue) => [issue.severity, issue.entityKind, issue.entityId]),
      [['warning', 'gatheringTask', 't']]
    );
    assert.equal(issues(true, []).length, 1);
    assert.deepEqual(issues(true, LADDER), []);
  });
});
