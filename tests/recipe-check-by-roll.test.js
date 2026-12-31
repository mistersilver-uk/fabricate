/** A routed check with fixed outcomes has no DC, so the recipe row, fact and subline name none. */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  recipeCheckFact,
  recipeCheckPill,
  recipeCheckSubtitleSuffix,
} from '../src/ui/model/recipeBrowserModel.js';
import {
  recipeCheckContext,
  recipeCheckSummary,
} from '../src/ui/svelte/stores/recipeCheckSummaryProjection.js';

const summaryOf = (system) => recipeCheckSummary(recipeCheckContext(system), { id: 'r' });
const routed = (type) => ({ type, rollFormula: '1d20', dc: 15 });
const text = (_key, fallback) => fallback;

test('fixed outcomes read By roll in Routed by check and in tiered Alchemy', () => {
  const craftingCheck = { routed: routed('fixed') };
  const byRoll = { kind: 'byRoll', dc: null };
  assert.deepEqual(summaryOf({ resolutionMode: 'routedByCheck', craftingCheck }), byRoll);
  const alchemy = { resolutionMode: 'alchemy', alchemy: { checkMode: 'tiered' }, craftingCheck };
  assert.deepEqual(summaryOf(alchemy), byRoll);

  const pill = recipeCheckPill(byRoll, text);
  assert.deepEqual([pill.label, pill.tone, pill.mono], ['By roll', 'neutral', false]);
  assert.equal(recipeCheckFact(byRoll, text), 'By roll');
  assert.equal(recipeCheckSubtitleSuffix(byRoll, text), ' · By roll');
});

test('relative outcomes still read their DC, and fixed ones with no formula still warn', () => {
  const system = (check) => ({ resolutionMode: 'routedByCheck', craftingCheck: { routed: check } });
  assert.deepEqual(summaryOf(system(routed('relative'))), { kind: 'dc', dc: 15 });
  assert.equal(summaryOf(system({ type: 'fixed' })).kind, 'none');
});
