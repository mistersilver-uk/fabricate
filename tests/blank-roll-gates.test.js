/**
 * Where a Rolled amount or count left without a roll is judged (#3886): the recipe readiness's
 * finding on each set holding one, the component's salvage check while salvage is on, and stored
 * data, which loads a blank as the fixed amount beside it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Result } from '../src/models/Result.js';
import { normalizeSalvageResult } from '../src/systems/normalize/salvage.js';
import { componentRulesValidation } from '../src/ui/svelte/apps/manager/component/componentRulesValidation.js';
import { evaluateRecipeReadiness } from '../src/ui/svelte/apps/manager/recipe/recipeReadiness.js';
import { holdsBlankRoll, salvageRollHeld } from '../src/utils/blankRoll.js';

const herb = (id, extra = {}) => ({ id, componentId: 'herb', quantity: 2, ...extra });
const set = (id, results) => ({ id, name: id.toUpperCase(), results });
const recipe = (resultGroups) => ({
  name: 'Tonic',
  ingredientSets: [{ id: 'i1', options: [] }],
  resultGroups,
});
const rollIssues = (draft, options = {}) =>
  evaluateRecipeReadiness(draft, options).issues.filter((issue) => issue.id === 'rollMissing');

describe('the recipe readiness finds a blank roll on the set holding it', () => {
  it('raises one blocking Results issue on each set holding one, addressed to that set', () => {
    // Break: raise one issue for the recipe, and its View reaches no set.
    const issues = rollIssues(
      recipe([
        set('full', [herb('a', { quantityFormula: '1d4' })]),
        set('thin', [herb('b', { quantityFormula: '' })]),
        set('bare', [herb('c', { quantityFormula: ' ' })]),
      ])
    );
    assert.deepEqual(
      issues.map(({ setName, focusTarget, target }) => [setName, focusTarget, target]),
      [
        ['THIN', 'result-group-thin', 'results'],
        ['BARE', 'result-group-bare', 'results'],
      ]
    );
    assert.deepEqual([...new Set(issues.map((issue) => issue.severity))], ['critical']);
  });

  it('finds one on a single alternative inside a choice group, and an up-to count', () => {
    const group = {
      id: 'g',
      kind: 'choiceGroup',
      chooser: 'playerChooses',
      awardStrategy: 'upTo',
      awardCountFormula: '',
      alternatives: [herb('a'), herb('b', { quantityFormula: '' })],
    };
    assert.equal(rollIssues(recipe([set('pick', [group])])).length, 1);
  });

  it('raises none on stored data, which loads a blank as the fixed amount', () => {
    // Break: read stored recipes as drafts, and the system's validation names a blank nobody sees.
    const draft = recipe([set('thin', [herb('b', { quantityFormula: '' })])]);
    assert.equal(rollIssues(draft, { stored: true }).length, 0);
  });
});

describe('a component’s salvage blank roll holds Save only while salvage is on', () => {
  const salvage = (enabled) => ({
    enabled,
    resultGroups: [set('scraps', [herb('a', { quantityFormula: '' })])],
  });

  it('holds while salvage is on, and not while it is off', () => {
    // Break: read the blank whatever the switch, and a component with salvage off cannot save.
    assert.equal(salvageRollHeld(salvage(true)), true);
    assert.equal(salvageRollHeld(salvage(false)), false);
  });

  it('saves a blank with salvage off as the fixed amount beside it', () => {
    const [result] = salvage(false).resultGroups[0].results;
    const stored = normalizeSalvageResult(result);
    assert.equal(Object.hasOwn(stored, 'quantityFormula'), false);
    assert.equal(stored.quantity, 2);
  });

  it('blocks the Salvage check while salvage is on, and drops it while off', () => {
    const rows = (enabled) =>
      componentRulesValidation({
        category: 'metal',
        salvageFeatureEnabled: true,
        salvageEnabled: enabled,
        resultCount: 1,
        resultGroups: salvage(enabled).resultGroups,
      }).checks.filter((check) => check.id === 'salvageRolls');
    assert.deepEqual(
      rows(true).map(({ valid, severity, count }) => [valid, severity, count]),
      [[false, 'blocking', 1]]
    );
    assert.equal(rows(false).length, 0);
  });
});

describe('stored data loads a blank roll clean', () => {
  it('drops a blank roll inside a stored choice alternative', () => {
    const stored = new Result({
      id: 'g',
      kind: 'choiceGroup',
      chooser: 'playerChooses',
      awardStrategy: 'all',
      alternatives: [herb('a', { quantityFormula: '' }), herb('b')],
    }).toJSON();
    assert.equal(holdsBlankRoll(stored), false);
    assert.equal(stored.alternatives[0].quantity, 2);
  });
});
