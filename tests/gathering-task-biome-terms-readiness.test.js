/**
 * The task editor's reading of biome check terms (#3874): a Roll Foundry cannot read warns on the
 * Validation tab and never blocks Save, only where the mode reads Rolls; and the card's edits keep
 * one row per biome and drop a row left empty.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  biomeTermsView,
  withBiomeTermPatch,
  withoutBiome,
} from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskBiomeTerms.js';
import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';

import { installBiomeRoll } from './helpers/biomeCheckRoll.js';

const text = (_key, fallback) => fallback;
const task = (formula) => ({
  id: 'task-a',
  name: 'Forage',
  biomes: ['forest'],
  resultGroups: [],
  biomeCheckTerms: [{ biomeId: 'forest', formula, dcShift: null }],
});
const ROUTED = { rollFormula: '1d20', dc: 15, type: 'relative', relativeOutcomes: [] };

function biomeRows(formula, mode = 'routed') {
  // The fake dice engine cannot read a formula holding `((`.
  const roll = installBiomeRoll();
  try {
    const context = { task: task(formula), mode, checkConfig: ROUTED, gatheringCheck: {} };
    const validation = gatheringTaskValidation(context, text);
    const rows = validation.groups.flatMap((group) => group.rows);
    return { validation, rows: rows.filter((row) => row.id.startsWith('biomeRoll')) };
  } finally {
    roll.restore();
  }
}

test('an unreadable Roll warns, aimed at its input, and never blocks', () => {
  const { rows, validation } = biomeRows('((1d4');
  assert.deepEqual(
    rows.map((row) => [row.id, row.status, row.focusTarget]),
    [['biomeRoll-forest', 'warn', 'gathering-task-biome-roll-forest']]
  );
  assert.equal(validation.counts.blocking, 0, 'Save is never blocked by it');
  assert.ok(rows[0].detail.length > 0, 'the warning says why');
});

test('a readable Roll passes, and a mode that reads no Roll draws no row', () => {
  assert.deepEqual(
    biomeRows('1d4 + @abilities.wis.mod').rows.map((row) => [row.id, row.status]),
    [['biomeRoll', 'pass']]
  );
  assert.deepEqual(biomeRows('((1d4', 'd100').rows, []);
});

test('a written row keeps its place, and a row left empty is dropped', () => {
  const two = {
    biomes: ['forest', 'marsh'],
    biomeCheckTerms: [
      { biomeId: 'forest', formula: '1d4', dcShift: null },
      { biomeId: 'marsh', formula: null, dcShift: 2 },
    ],
  };
  assert.deepEqual(withBiomeTermPatch(two, 'forest', { dcShift: -3 }).biomeCheckTerms, [
    { biomeId: 'forest', formula: '1d4', dcShift: -3 },
    { biomeId: 'marsh', formula: null, dcShift: 2 },
  ]);
  assert.deepEqual(withBiomeTermPatch(two, 'marsh', { dcShift: 0 }).biomeCheckTerms, [
    two.biomeCheckTerms[0],
  ]);
  assert.deepEqual(withoutBiome({ biomes: ['forest'] }, ['forest'], 'forest'), { biomes: [] });
});

test('a DC shift draws only for a relative Routed check over a DC that reads the task', () => {
  const shifts = (mode, checkConfig) => biomeTermsView({ mode, checkConfig, task: task('1d4') });
  assert.equal(shifts('routed', ROUTED).shifts, true);
  assert.equal(shifts('routed', ROUTED).baseDc, 15);
  assert.equal(shifts('routed', { ...ROUTED, dcScope: 'system' }).shifts, false);
  assert.equal(shifts('routed', { ...ROUTED, type: 'fixed' }).shifts, false);
  assert.equal(shifts('simple', { rollFormula: '1d20', dc: 12 }).shifts, false);
  assert.equal(shifts('progressive', ROUTED).shifts, false);
});

test('a stored value the check does not read is kept, each for its own reason', () => {
  const stored = {
    biomes: ['forest', 'marsh', 'coast'],
    biomeCheckTerms: [
      { biomeId: 'forest', formula: '1d4', dcShift: 2 },
      { biomeId: 'marsh', formula: null, dcShift: -1 },
      { biomeId: 'coast', formula: '1', dcShift: null },
    ],
  };
  const kept = (mode, checkConfig, at = stored) =>
    biomeTermsView({ mode, checkConfig, task: at }).kept;
  assert.deepEqual(kept('simple', null), { rolls: 3, withShifts: true, shifts: null });
  const rollsOnly = { ...stored, biomeCheckTerms: [stored.biomeCheckTerms[2]] };
  assert.deepEqual(kept('simple', null, rollsOnly), { rolls: 1, withShifts: false, shifts: null });
  const simple = { rollFormula: '1d20', dc: 12 };
  assert.equal(kept('simple', simple).shifts, 'mode');
  assert.equal(kept('progressive', ROUTED).shifts, 'mode');
  assert.equal(kept('routed', { ...ROUTED, type: 'fixed' }).shifts, 'fixed');
  assert.equal(kept('routed', { ...ROUTED, dcScope: 'system' }).shifts, 'scope');
  const under = { ...ROUTED, evaluation: { product: 'sum', direction: 'under' } };
  assert.equal(kept('routed', under).shifts, 'evaluation');
  assert.equal(kept('routed', ROUTED).shifts, null, 'a check that reads the shift keeps none');
});
