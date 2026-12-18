/**
 * Every result-row walker through a result All-of Alternative: the component strip cascade, the
 * reference detection, the import report and the copy-mode remaps of components and taught recipes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => `id-${Math.random().toString(36).slice(2)}` } },
  game: { user: { name: 'Tester' } },
});

const { Result, RESULT_ISSUE_CODES } = await import('../src/models/Result.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { REFERENCE_KINDS, rebindCopyRecipeIds, resolveImportReferences } =
  await import('../src/systems/importReferenceResolver.js');
const { recipeReferencesComponent, stripComponentsFromRecipeJson } =
  await import('../src/utils/recipeComponentReferences.js');
const { buildCopyImportComponentFixture } = await import('./helpers/copyImportComponentFixture.js');
const { macroSlots } =
  await import('../src/ui/svelte/apps/manager/recipe/iterative/resultMacroRows.js');
const { previewRow } =
  await import('../src/ui/svelte/apps/manager/recipe/iterative/preview/previewReads.js');

const row = (id, componentId) => ({ id, componentId, quantity: 1 });
const ranged = (entry, from, to) => ({ ...entry, selectionRange: { from, to } });

const rolledGroup = (alternatives) => ({
  id: 'loot',
  chooser: 'rolled',
  selectionFormula: '1d10',
  alternatives,
});

const recipeWith = (result) => ({
  id: 'r',
  name: 'Hoard',
  craftingSystemId: 'sys',
  ingredientSets: [],
  resultGroups: [{ id: 'rg', results: [result] }],
});

const strip = (result, ids) =>
  stripComponentsFromRecipeJson(recipeWith(result), new Set(ids)).json.resultGroups[0].results;

const rootCodes = (results) =>
  results.flatMap((result) => new Result(result).validate().issues.map((issue) => issue.code));

const threeRowGroup = () =>
  rolledGroup([
    ranged({ id: 'b', allOf: [row('b1', 'iron'), row('b2', 'oak'), row('b3', 'tin')] }, 1, 5),
    ranged(row('g', 'gem'), 6, 10),
  ]);

test('a deleted row leaves its All-of, which keeps the rest', () => {
  const [group] = strip(threeRowGroup(), ['oak']);
  assert.deepEqual(
    group.alternatives[0].allOf.map((entry) => entry.id),
    ['b1', 'b3']
  );
  assert.deepEqual(rootCodes([group]), []);
});

test('an All-of left with one row collapses to that row and keeps the range', () => {
  const [group] = strip(threeRowGroup(), ['oak', 'tin']);
  const [collapsed] = group.alternatives;
  assert.equal(collapsed.id, 'b1');
  assert.ok(!('allOf' in collapsed));
  assert.deepEqual(collapsed.selectionRange, { from: 1, to: 5 });
  assert.deepEqual(rootCodes([group]), []);
});

test('an All-of left with no row is removed from its group', () => {
  const group = rolledGroup([
    ranged({ id: 'b', allOf: [row('b1', 'iron'), row('b2', 'iron')] }, 1, 3),
    ranged(row('g', 'gem'), 4, 6),
    ranged(row('h', 'oak'), 7, 9),
  ]);
  const [kept] = strip(group, ['iron']);
  assert.deepEqual(
    kept.alternatives.map((entry) => entry.id),
    ['g', 'h']
  );
});

test('a group left with one All-of flattens its rows into the set without a range', () => {
  const results = strip(threeRowGroup(), ['gem']);
  assert.deepEqual(
    results.map((entry) => entry.id),
    ['b1', 'b2', 'b3']
  );
  assert.ok(results.every((entry) => !('selectionRange' in entry) && !('allOf' in entry)));
  assert.ok(!rootCodes(results).includes(RESULT_ISSUE_CODES.ALL_OF_AT_ROOT));
  assert.deepEqual(rootCodes(results), []);
});

test('a recipe naming a component only in an All-of row references it', () => {
  assert.equal(recipeReferencesComponent(recipeWith(threeRowGroup()), 'tin'), true);
  assert.equal(recipeReferencesComponent(recipeWith(threeRowGroup()), 'elm'), false);
});

const knowledge = (id, recipeId) => ({ id, kind: 'knowledge', recipeId, quantity: 1 });

test('the import report and the copy recipe remap read every All-of row', async () => {
  const payload = () => ({
    system: { id: 'sys', components: [] },
    recipes: [
      { id: 'taught', name: 'Taught', craftingSystemId: 'sys', resultGroups: [] },
      recipeWith({
        id: 'pick',
        alternatives: [
          { id: 'b', allOf: [knowledge('k1', 'taught'), row('c1', 'comp-x')] },
          row('g', 'comp-x'),
        ],
      }),
    ],
  });
  let next = 0;
  const copied = rebindCopyRecipeIds(payload(), { generateId: () => `copy-${++next}` });
  const [taught] = copied.recipes[1].resultGroups[0].results[0].alternatives[0].allOf;
  assert.equal(taught.recipeId, copied.recipes[0].id);
  assert.notEqual(taught.recipeId, 'taught');
  const reported = (await resolveImportReferences(payload())).unresolvedReferences;
  assert.ok(
    reported.some(
      ({ kind, referenceValue }) =>
        kind === REFERENCE_KINDS.COMPONENT_LINK && referenceValue === 'comp-x'
    )
  );
});

test('copy-import rewrites every row component id of a result All-of', () => {
  const fixture = buildCopyImportComponentFixture();
  const [first, second] = fixture.system.components.map((component) => component.id);
  fixture.recipes[0].resultGroups[0].results.push({
    id: 'pick',
    alternatives: [
      { id: 'pick-b', allOf: [row('pick-b1', first), row('pick-b2', second)] },
      row('pick-g', first),
    ],
  });
  const copy = prepareForImport(fixture, 'copy', {
    worldEntityIndex: { components: [], essences: [], tools: [] },
  });
  const newIds = new Map(
    fixture.system.components.map((component, i) => [component.id, copy.system.components[i].id])
  );
  const copied = copy.recipes[0].resultGroups[0].results.at(-1).alternatives[0].allOf;
  assert.deepEqual(
    copied.map((entry) => entry.componentId),
    [newIds.get(first), newIds.get(second)]
  );
  assert.notEqual(newIds.get(first), first);
});

test('the iterative macro slots and Preview skip an All-of member, which an iterative set refuses', () => {
  const bundle = { id: 'kit', allOf: [row('k1', 'ore'), row('k2', 'gem')] };
  const group = rolledGroup([bundle, row('g', 'ore')]);
  assert.deepEqual(
    macroSlots({ results: [group] }).map(([result, path]) => [result.id, path]),
    [['g', [0, 1]]]
  );
  const memberRow = { name: 'Ore', img: null, qty: 1 };
  const groupRow = { kind: 'group', name: 'Loot', members: [{ kind: 'allOf' }, memberRow] };
  const read = previewRow(group, groupRow, (key) => key);
  assert.deepEqual(
    read.members.map((member) => member.name),
    [memberRow.name]
  );
});
