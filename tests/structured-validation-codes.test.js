import assert from 'node:assert/strict';
import test from 'node:test';

import { MIGRATIONS, MIGRATION_CAVEAT_CODES } from '../src/migration/migrationRegistry.js';
import {
  MODE_CHANGE_REASON_CODES as CODES,
  migrateRecipeForModeChange,
} from '../src/systems/migrateRecipeForModeChange.js';
import {
  ALCHEMY_GLOBAL_NO_DISCOVERY_FACTS,
  evaluateSystemValidation,
} from '../src/systems/systemValidation.js';

const oneByOne = () => ({
  id: 'r1',
  ingredientSets: [{ id: 's1' }],
  resultGroups: [{ id: 'g1' }],
});
const flatMultiSet = () => ({
  id: 'r2',
  ingredientSets: [{ id: 's1' }, { id: 's2' }],
  resultGroups: [{ id: 'g1' }],
});
const stepped = () => ({ id: 'r3', steps: [{ id: 'a' }, { id: 'b' }] });
const withFailure = () => ({
  id: 'r4',
  ingredientSets: [{ id: 's1' }],
  resultGroups: [{ id: 'g1' }, { id: 'f', role: 'failure' }],
});

const codesOf = (result) => result.issues.map((issue) => issue.code);

const ROWS = [
  ['simple', 'routedByCheck', oneByOne, [CODES.RESULT_SELECTION_ABSENT, CODES.ROUTING_REAUTHOR]],
  ['routedByIngredients', 'routedByCheck', oneByOne, [CODES.ROUTING_CARRIED_REAUTHOR]],
  ['routedByCheck', 'routedByIngredients', oneByOne, [CODES.ROUTING_CARRIED_REAUTHOR]],
  ['routedByIngredients', 'iterative', oneByOne, [CODES.NO_ITERATIVE_RESHAPING]],
  ['routedByCheck', 'iterative', flatMultiSet, [CODES.INGREDIENT_SETS_COLLAPSED]],
  ['progressive', 'alchemy', stepped, [CODES.MULTI_STEP_NOT_MIGRATABLE]],
  ['simple', 'alchemy', oneByOne, [CODES.NO_ALCHEMY_RESHAPING]],
  ['simple', 'alchemy', flatMultiSet, [CODES.INGREDIENT_SETS_COLLAPSED]],
  ['alchemy', 'progressive', withFailure, [CODES.FAILURE_GROUP_DROPPED]],
  ['alchemy', 'simple', flatMultiSet, [CODES.NARROWING_IMPOSSIBLE]],
  ['alchemy', 'simple', oneByOne, [CODES.NO_SELECTION_TO_CLEAR]],
  ['simple', 'simple', oneByOne, [CODES.MODE_UNCHANGED]],
];

for (const [from, to, make, expected] of ROWS) {
  test(`matrix row ${from} to ${to} (${make.name}) pins its reason codes`, () => {
    const result = migrateRecipeForModeChange(make(), from, to, {});
    assert.deepEqual(codesOf(result), expected);
    assert.equal(result.reasons.length, result.issues.length);
    for (const [index, issue] of result.issues.entries()) {
      assert.equal(result.reasons[index], issue.message);
      assert.ok(Object.values(CODES).includes(issue.code));
    }
  });
}

const nestedSeed = () => ({
  id: 'r5',
  ingredientSets: [{ id: 's1' }],
  resultGroups: [{ id: 'g1' }, { id: 'f', role: 'failure' }],
});

test('the failure line seeding reports its code', () => {
  const result = migrateRecipeForModeChange(nestedSeed(), 'simple', 'iterative', {});
  assert.deepEqual(codesOf(result), [CODES.FAILURE_LINE_SEEDED]);
  assert.deepEqual(result.issues[0].params, { toMode: 'iterative' });
  const seeded = {
    ...nestedSeed(),
    resultGroups: [{ id: 'f', role: 'failure', producedWhen: [{}] }],
  };
  assert.deepEqual(codesOf(migrateRecipeForModeChange(seeded, 'simple', 'iterative', {})), [
    CODES.NO_ITERATIVE_RESHAPING,
  ]);
});

const staleSelection = (make) => ({ ...make(), resultSelection: { provider: 'x' } });

test('every clear path reports RESULT_SELECTION_CLEARED with its target mode', () => {
  const cases = [
    ['simple', 'alchemy'],
    ['simple', 'routedByCheck'],
    ['simple', 'iterative'],
    ['alchemy', 'progressive'],
  ];
  for (const [from, to] of cases) {
    const issues = migrateRecipeForModeChange(staleSelection(oneByOne), from, to, {}).issues;
    const cleared = issues.find((issue) => issue.code === CODES.RESULT_SELECTION_CLEARED);
    assert.ok(cleared, `${from} to ${to}`);
    assert.deepEqual(cleared.params, { toMode: to });
  }
  const stepScope = { id: 'r6', steps: [{ id: 'a', resultSelection: { provider: 'x' } }] };
  const stepIssues = migrateRecipeForModeChange(stepScope, 'simple', 'iterative', {}).issues;
  assert.deepEqual(stepIssues[0].params, { toMode: 'iterative' });
  assert.equal(stepIssues[0].code, CODES.RESULT_SELECTION_CLEARED);
});

test('every issue that names a mode carries it as params.toMode', () => {
  const cases = [
    ['progressive', 'alchemy', stepped, CODES.MULTI_STEP_NOT_MIGRATABLE],
    ['alchemy', 'simple', flatMultiSet, CODES.NARROWING_IMPOSSIBLE],
    ['simple', 'alchemy', flatMultiSet, CODES.INGREDIENT_SETS_COLLAPSED],
    ['simple', 'iterative', flatMultiSet, CODES.INGREDIENT_SETS_COLLAPSED],
    ['routedByIngredients', 'routedByCheck', oneByOne, CODES.ROUTING_CARRIED_REAUTHOR],
    ['simple', 'routedByCheck', oneByOne, CODES.ROUTING_REAUTHOR],
    ['alchemy', 'progressive', withFailure, CODES.FAILURE_GROUP_DROPPED],
  ];
  for (const [from, to, make, code] of cases) {
    const issue = migrateRecipeForModeChange(make(), from, to, {}).issues.find(
      (entry) => entry.code === code
    );
    assert.deepEqual(issue.params, { toMode: to }, code);
  }
});

test('a reason code carries the target mode as a param', () => {
  const [issue] = migrateRecipeForModeChange(flatMultiSet(), 'simple', 'alchemy', {}).issues;
  assert.deepEqual(issue.params, { toMode: 'alchemy' });
  const iterative = migrateRecipeForModeChange(flatMultiSet(), 'simple', 'iterative', {}).issues;
  assert.deepEqual(iterative[0].params, { toMode: 'iterative' });
});

test('clearing a stale selection reports its own code, distinct from the absent case', () => {
  const stale = { ...oneByOne(), resultSelection: { provider: 'x' } };
  assert.deepEqual(codesOf(migrateRecipeForModeChange(stale, 'alchemy', 'simple', {})), [
    CODES.RESULT_SELECTION_CLEARED,
  ]);
  assert.deepEqual(codesOf(migrateRecipeForModeChange(oneByOne(), 'alchemy', 'simple', {})), [
    CODES.NO_SELECTION_TO_CLEAR,
  ]);
});

test('a non-object recipe carries no issues', () => {
  assert.deepEqual(migrateRecipeForModeChange(null, 'simple', 'alchemy').issues, []);
});

const alchemySystem = (overrides) => ({
  id: 'sys',
  name: 'Sys',
  resolutionMode: 'alchemy',
  features: { multiStepRecipes: false },
  alchemy: { checkMode: 'none', ...overrides.alchemy },
  visibilityMode: overrides.visibilityMode,
});

test('the no-discovery finding carries its code and structured facts', () => {
  const report = evaluateSystemValidation(
    alchemySystem({ alchemy: { learnOnCraft: false }, visibilityMode: 'global' }),
    { recipes: [] }
  );
  const finding = report.issues.find((entry) => entry.code === 'alchemyGlobalNoDiscovery');
  assert.ok(finding);
  assert.equal(finding.facts, ALCHEMY_GLOBAL_NO_DISCOVERY_FACTS);
  assert.deepEqual(finding.facts.revealSources, ['brewDiscovery', 'gmGrant']);
  assert.equal(finding.facts.gmGrantRestoresVisibility, true);
  assert.equal(finding.facts.brewDiscoveryEnabled, false);
  assert.ok(Object.isFrozen(finding.facts));
});

test('the no-discovery finding is absent when discovery is on or visibility is not global', () => {
  for (const system of [
    alchemySystem({ alchemy: { learnOnCraft: true }, visibilityMode: 'global' }),
    alchemySystem({ alchemy: { learnOnCraft: false }, visibilityMode: 'perCharacter' }),
  ]) {
    const report = evaluateSystemValidation(system, { recipes: [] });
    assert.equal(
      report.issues.some((entry) => entry.code === 'alchemyGlobalNoDiscovery'),
      false
    );
  }
});

const entryAt = (version) => MIGRATIONS.find((migration) => migration.version === version);

test('the 1.30.0 entry carries its caveat codes', () => {
  assert.deepEqual(entryAt('1.30.0').caveats, [
    MIGRATION_CAVEAT_CODES.DANGLING_REFERENCES_PRUNABLE,
    MIGRATION_CAVEAT_CODES.DOWNGRADE_PINS_TOOL_SPECIFIC_BREAKAGE,
  ]);
  assert.ok(Object.isFrozen(entryAt('1.30.0').caveats));
});

test('the 1.34.0 entry carries one caveat code per fact its label states', () => {
  assert.deepEqual(entryAt('1.34.0').caveats, [
    MIGRATION_CAVEAT_CODES.MERGED_ESSENCES_LISTED,
    MIGRATION_CAVEAT_CODES.SYSTEM_DISAGREEMENT_REPORTED,
    MIGRATION_CAVEAT_CODES.REFUSED_GROUPS_UNCHANGED,
    MIGRATION_CAVEAT_CODES.MERGE_IRREVERSIBLE,
    MIGRATION_CAVEAT_CODES.DOWNGRADE_LOSSLESS_FOR_DATA,
    MIGRATION_CAVEAT_CODES.DOWNGRADE_DOES_NOT_UNDO_MERGE,
  ]);
  assert.ok(Object.isFrozen(entryAt('1.34.0').caveats));
});

test('every declared caveat code is a known code and an entry without caveats declares none', () => {
  const known = new Set(Object.values(MIGRATION_CAVEAT_CODES));
  for (const migration of MIGRATIONS) {
    for (const code of migration.caveats ?? []) assert.ok(known.has(code), code);
  }
  assert.equal(entryAt('1.31.0').caveats, undefined);
});
