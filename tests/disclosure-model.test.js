/**
 * The disclosure shape: its normalizer and mode rule, its carriers (Result, Ingredient option and
 * All-of part, `Recipe.toolDisclosures`), omission at the default, and the run records that copy it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { byCodePoint } from './helpers/codePointOrder.js';

Object.assign(globalThis, { foundry: { utils: { randomID: () => 'minted' } }, game: {} });

const { normalizeDisclosure, readsDisclosure, DISCLOSURE_DESCRIPTIONS } =
  await import('../src/models/disclosure.js');
const { Result } = await import('../src/models/Result.js');
const { Ingredient } = await import('../src/models/Ingredient.js');
const { IngredientAllOf } = await import('../src/models/IngredientAllOf.js');
const { Recipe } = await import('../src/models/Recipe.js');
const { recipeToolIds } = await import('../src/models/recipeToolDisclosures.js');
const { memberSnapshot } = await import('../src/systems/choiceGroupAward.js');
const { snapshotRunTerms, resolveRunRecipe } = await import('../src/systems/runTerms.js');

const BASE = JSON.parse(
  readFileSync(new URL('fixtures/choiceGroupBaseShapes.golden.json', import.meta.url), 'utf8')
);

const HIDDEN = Object.freeze({
  description: 'own',
  text: 'A grey salt.',
  openSheet: true,
  hidden: true,
  hiddenName: 'Strange salt',
  hiddenHint: 'It smells of ash.',
});

test('the normalizer answers null for every default and every unreadable value', () => {
  for (const raw of [
    undefined,
    null,
    'own',
    [],
    {},
    { description: 'none' },
    { description: 'own' },
    { description: 'own', text: ' \n ' },
    { openSheet: 'yes' },
    { hidden: true },
    { unknown: 1 },
  ]) {
    assert.equal(normalizeDisclosure(raw), null, JSON.stringify(raw));
  }
  assert.equal(normalizeDisclosure({ hidden: 'true' }, { hideable: true }), null);
});

test('the normalizer trims, keeps own text only under own, and drops unknown keys', () => {
  assert.deepEqual(DISCLOSURE_DESCRIPTIONS, ['component', 'own']);
  assert.deepEqual(normalizeDisclosure({ description: 'component', text: 'stale', extra: 1 }), {
    description: 'component',
  });
  assert.deepEqual(normalizeDisclosure({ description: 'own', text: '  Read me.  ' }), {
    description: 'own',
    text: 'Read me.',
  });
  assert.deepEqual(normalizeDisclosure({ openSheet: true, hiddenName: 'x' }), { openSheet: true });
});

test('only a hideable disclosure keeps hidden, and its fields only while hidden', () => {
  assert.deepEqual(normalizeDisclosure(HIDDEN, { hideable: true }), HIDDEN);
  assert.deepEqual(normalizeDisclosure(HIDDEN), {
    description: 'own',
    text: 'A grey salt.',
    openSheet: true,
  });
  assert.deepEqual(
    normalizeDisclosure({ hidden: false, hiddenName: 'x', hiddenHint: 'y' }, { hideable: true }),
    null
  );
  assert.deepEqual(
    normalizeDisclosure(
      { hidden: true, hiddenName: ' ', hiddenHint: ' Hint ' },
      { hideable: true }
    ),
    { hidden: true, hiddenHint: 'Hint' }
  );
});

test('disclosures are read in the standard-body modes alone', () => {
  for (const mode of ['simple', 'routedByIngredients', 'routedByCheck', 'progressive']) {
    assert.equal(readsDisclosure(mode), true, mode);
  }
  for (const mode of ['alchemy', 'iterative', undefined, 'bogus']) {
    assert.equal(readsDisclosure(mode), false, String(mode));
  }
});

test('a component result carries its disclosure; a carrier and another kind hold none', () => {
  const leaf = new Result({ id: 'r', componentId: 'salt', disclosure: { ...HIDDEN, junk: 1 } });
  assert.deepEqual(leaf.toJSON().disclosure, HIDDEN);
  assert.deepEqual(Result.fromJSON(leaf.toJSON()).toJSON(), leaf.toJSON());

  const currency = new Result({ kind: 'currency', unit: 'gp', disclosure: HIDDEN });
  assert.equal(Object.hasOwn(currency.toJSON(), 'disclosure'), false);

  const group = new Result({
    id: 'g',
    componentId: 'salt',
    disclosure: HIDDEN,
    alternatives: [
      { id: 'a', componentId: 'salt', disclosure: HIDDEN },
      { id: 'b', allOf: [{ id: 'b1', componentId: 'ore', disclosure: HIDDEN }, { id: 'b2' }] },
    ],
  });
  const json = group.toJSON();
  assert.equal(Object.hasOwn(json, 'disclosure'), false, 'a choice-group carrier holds none');
  assert.deepEqual(json.alternatives[0].disclosure, HIDDEN, 'its member holds its own');
  assert.equal(Object.hasOwn(json.alternatives[1], 'disclosure'), false, 'an All-of holds none');
  assert.deepEqual(json.alternatives[1].allOf[0].disclosure, HIDDEN, 'its row holds its own');
  assert.equal(Object.hasOwn(json.alternatives[1].allOf[1], 'disclosure'), false);
});

test('a component ingredient option and All-of part carry a disclosure that is never hidden', () => {
  const option = new Ingredient({
    match: { type: 'component', componentId: 'salt' },
    disclosure: HIDDEN,
  });
  assert.deepEqual(option.toJSON().disclosure, {
    description: 'own',
    text: 'A grey salt.',
    openSheet: true,
  });
  const tags = new Ingredient({ match: { type: 'tags', tags: ['x'] }, disclosure: HIDDEN });
  assert.equal(Object.hasOwn(tags.toJSON(), 'disclosure'), false, 'only a component option');

  const allOf = new IngredientAllOf({
    allOf: [option.toJSON(), { match: { type: 'component', componentId: 'ore' } }],
    disclosure: HIDDEN,
  });
  const json = allOf.toJSON();
  assert.deepEqual(Object.keys(json), ['allOf'], 'the All-of carrier holds none');
  assert.deepEqual(json.allOf[0].disclosure, option.toJSON().disclosure);
  assert.equal(Object.hasOwn(json.allOf[1], 'disclosure'), false);
});

const toolScope = (toolIds, toolAlternatives = []) => ({ toolIds, toolAlternatives });

test('toolDisclosures keeps only Tools the recipe names, at every level, and omits none', () => {
  const shown = { description: 'component' };
  const recipe = new Recipe({
    id: 'r',
    ...toolScope(['own'], [{ id: 'g', toolIds: ['grouped'] }]),
    ingredientSets: [{ id: 's', ...toolScope(['set']) }],
    steps: [
      {
        id: 'st',
        ...toolScope([], [{ id: 'g2', toolIds: ['step'] }]),
        ingredientSets: [{ id: 'ss', ...toolScope([], [{ id: 'g3', toolIds: ['stepSet'] }]) }],
      },
    ],
    toolDisclosures: Object.fromEntries(
      ['own', 'grouped', 'set', 'step', 'stepSet', 'gone'].map((id) => [id, shown])
    ),
  });
  assert.deepEqual([...recipeToolIds(recipe)].sort(byCodePoint), [
    'grouped',
    'own',
    'set',
    'step',
    'stepSet',
  ]);
  assert.deepEqual(Object.keys(recipe.toJSON().toolDisclosures).sort(byCodePoint), [
    'grouped',
    'own',
    'set',
    'step',
    'stepSet',
  ]);
  const hiddenTool = new Recipe({ toolIds: ['own'], toolDisclosures: { own: HIDDEN } });
  assert.equal(hiddenTool.toJSON().toolDisclosures.own.hidden, undefined, 'a Tool is never hidden');

  const defaults = new Recipe({ toolIds: ['own'], toolDisclosures: { own: {}, gone: shown } });
  assert.equal(Object.hasOwn(defaults.toJSON(), 'toolDisclosures'), false, 'absent when empty');
});

test('a recipe authored before disclosures, or holding only defaults, serializes byte-identically', () => {
  const authored = JSON.parse(BASE.recipe);
  assert.equal(JSON.stringify(Recipe.fromJSON(authored).toJSON()), BASE.recipe);

  const defaulted = JSON.parse(BASE.recipe);
  defaulted.toolDisclosures = { anything: { description: 'own', text: ' ' } };
  for (const group of defaulted.steps[0].resultGroups) {
    for (const result of group.results) result.disclosure = { description: 'none', extra: true };
  }
  assert.equal(JSON.stringify(Recipe.fromJSON(defaulted).toJSON()), BASE.recipe);
});

test('a pending choice member keeps its disclosure, normalized, and a default leaves no key', () => {
  const group = new Result({
    id: 'pick',
    alternatives: [
      { id: 'a', componentId: 'salt', disclosure: HIDDEN },
      { id: 'b', componentId: 'ore' },
    ],
  });
  const [a, b] = group.alternatives.map(memberSnapshot);
  assert.deepEqual(a.disclosure, HIDDEN);
  assert.equal(Object.hasOwn(b, 'disclosure'), false);
  assert.deepEqual(memberSnapshot({ id: 'raw', disclosure: { ...HIDDEN, text: '' } }).disclosure, {
    openSheet: true,
    hidden: true,
    hiddenName: 'Strange salt',
    hiddenHint: 'It smells of ash.',
  });
});

test('the run terms snapshot keeps every disclosure, and the terms recipe reads them back', () => {
  const recipe = new Recipe({
    id: 'r',
    toolIds: ['saw'],
    toolDisclosures: { saw: { openSheet: true } },
    ingredientSets: [
      {
        id: 's',
        ingredientGroups: [
          {
            id: 'g',
            options: [{ match: { type: 'component', componentId: 'ore' }, disclosure: HIDDEN }],
          },
        ],
      },
    ],
    resultGroups: [{ id: 'rg', results: [{ id: 'x', componentId: 'salt', disclosure: HIDDEN }] }],
  });
  const terms = snapshotRunTerms(recipe, {});
  const read = resolveRunRecipe({ termsSnapshot: terms }, null);
  assert.deepEqual(read.toJSON().toolDisclosures, { saw: { openSheet: true } });
  assert.deepEqual(read.resultGroups[0].results[0].disclosure, HIDDEN);
  assert.equal(read.ingredientSets[0].ingredientGroups[0].options[0].disclosure.hidden, undefined);
  assert.deepEqual(read.toJSON(), recipe.toJSON());
});
