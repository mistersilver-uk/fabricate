/**
 * A Routed task whose success outcome is assigned to a result set holding no results (#3886): play
 * awards nothing on it, so Save stays open and the Validation tab warns, naming the outcome and the
 * set, and its View lands on the set. A failing outcome on an empty set, and a set that holds a
 * result, draw no warning.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  gatheringTaskReadiness,
  gatheringTaskValidation,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

import { createKeyedI18n, localized } from './helpers/localizedCopy.js';

const keyed = createKeyedI18n({ fillSlots: true });
const text = (key) => keyed.localize(key);
const VALIDATION = 'FABRICATE.Admin.Manager.Environment.Tasks.Validation';
const RESULT = { id: 'r', componentId: 'c1', quantity: 1 };
const gatheringCheck = {
  routed: {
    type: 'relative',
    relativeOutcomes: [
      { id: 'rich', name: 'Rich', success: true, dc: 5 },
      { id: 'thin', name: 'Thin', success: true, dc: 0 },
      { id: 'bust', name: 'Bust', success: false, dc: -5 },
    ],
  },
};
const set = (id, name, checkOutcomeIds, results = []) => ({ id, name, checkOutcomeIds, results });
const context = (resultGroups) => ({
  task: { name: 'Prospect', dropRows: [], resultGroups },
  mode: 'routed',
  validation: { valid: true, errors: [] },
  routedOutcomeTiers: gatheringCheck.routed.relativeOutcomes,
  gatheringCheck,
});
const emptyRows = (rows) => rows.filter((row) => row.id === 'routedEmpty');

describe('a Routed success outcome assigned to an empty result set', () => {
  it('warns, naming the outcome and the set, and blocks nothing', () => {
    // Break: drop the warning row, or count it as blocking, and this fails.
    const groups = [
      set('seam', 'Seam', ['rich']),
      set('scrap', 'Scrap', ['thin'], [RESULT]),
      set('dust', '', ['bust']),
    ];
    const { rows, counts } = gatheringTaskReadiness(context(groups));
    assert.deepEqual(
      emptyRows(rows).map((row) => [row.status, row.outcome, row.setName, row.setId]),
      [['warn', 'Rich', 'Seam', 'seam']]
    );
    assert.equal(counts.blocking, 0, 'Save stays open');

    const results = gatheringTaskValidation(context(groups), text).groups.find(
      (group) => group.id === 'results'
    );
    const drawn = results.rows.find((row) => row.id === 'routedEmpty');
    assert.equal(drawn.title, localized(`${VALIDATION}.RoutedEmptyPass`));
    assert.equal(
      drawn.detail,
      keyed.format(`${VALIDATION}.RoutedEmptyFail`, { outcome: 'Rich', set: 'Seam' })
    );
    assert.deepEqual([drawn.target, drawn.focusTarget], ['results', 'result-group-seam']);
  });

  it('names an unnamed set as the Results tab does, counting success sets only', () => {
    // Break: number the sets among every set, the Failure set included, and this fails.
    const groups = [{ id: 'kept', role: 'failure', results: [RESULT] }, set('first', '', ['rich'])];
    const [row] = emptyRows(gatheringTaskReadiness({ ...context(groups), text }).rows);
    assert.equal(
      row.setName,
      keyed.format('FABRICATE.Admin.Manager.Environment.Tasks.Results.UnnamedSet', { n: 1 })
    );
  });

  it('warns once for each success outcome on its own empty set', () => {
    // Break: draw one warning for the first empty set found, and the second outcome goes unsaid.
    const groups = [set('seam', 'Seam', ['rich']), set('vein', 'Vein', ['thin'])];
    assert.deepEqual(
      emptyRows(gatheringTaskReadiness(context(groups)).rows).map((row) => [
        row.outcome,
        row.setId,
      ]),
      [
        ['Rich', 'seam'],
        ['Thin', 'vein'],
      ]
    );
  });

  it('draws no warning for a failing outcome on an empty set, or a set with a result', () => {
    // Break: warn on any outcome, success or not, and this fails.
    const groups = [set('seam', 'Seam', ['rich'], [RESULT]), set('dust', 'Dust', ['bust'])];
    assert.deepEqual(emptyRows(gatheringTaskReadiness(context(groups)).rows), []);
  });
});
