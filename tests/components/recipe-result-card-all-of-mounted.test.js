/**
 * `RecipeResultGroupCard` over a choice group holding a result All-of Alternative: the lone All-of
 * unwrap, the modes that offer `and`, and the chooser switch keeping every All-of and its range.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { recipeResultKinds } from '../../src/ui/svelte/components/resultRows.js';
import { mountResultCard, RESULT_CARD_HARNESS } from '../helpers/recipeResultCardHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...RESULT_CARD_HARNESS,
  tmpPrefix: 'fabricate-result-card-all-of-',
});

const COMPONENTS = Object.freeze([
  { id: 'cmp-herb', name: 'Mountain Herb', img: 'icons/herb.webp' },
  { id: 'cmp-water', name: 'Pure Water', img: 'icons/water.webp' },
]);
const row = (id, componentId, quantity = 1) => ({ id, componentId, quantity });
const settle = () => new Promise((done) => setTimeout(done, 0));
const range = (from, to) => ({ selectionRange: { from, to } });

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('RecipeResultGroupCard: a group unwrapped to its lone All-of', () => {
  it('splices the All-of rows into the set in its place, never an All-of or a range', async () => {
    const plain = row('plain', 'cmp-water', 3);
    const bundle = {
      id: 'kit',
      allOf: [row('k1', 'cmp-herb', 2), row('k2', 'cmp-water')],
      selectionRange: { from: 1, to: 3 },
    };
    const sibling = { ...row('g', 'cmp-herb'), selectionRange: { from: 4, to: 6 } };
    const group = { id: 'loot', chooser: 'rolled', selectionFormula: '1d6' };
    const { target, groups } = await mountResultCard(
      harness,
      [plain, { ...group, alternatives: [bundle, sibling] }],
      {
        componentOptions: COMPONENTS,
        resultKinds: recipeResultKinds({ componentOptions: COMPONENTS, currencyEnabled: false }),
      }
    );
    const members = [
      ...target.querySelectorAll(
        ':scope .manager-recipe-result-group-members > [data-recipe-option]'
      ),
    ];
    members[1].querySelector(':scope [data-recipe-remove="result-alternative"]').click();
    await settle();

    const { results } = groups.at(-1);
    assert.deepEqual(results, [plain, ...bundle.allOf]);
    assert.ok(
      results.every((result) => !Array.isArray(result) && !('allOf' in result)),
      'each spliced row is a result of its own'
    );
    assert.ok(results.every((result) => !('selectionRange' in result)));
  });
});

describe('RecipeResultGroupCard: the All-of composition', () => {
  const AND = '[data-recipe-result-member] .manager-recipe-or-trigger';
  const MEMBERS = ':scope .manager-recipe-result-group-members > [data-recipe-option]';
  const KINDS = recipeResultKinds({ componentOptions: COMPONENTS, currencyEnabled: false });
  const player = () => ({
    id: 'loot',
    alternatives: [row('a', 'cmp-herb'), row('b', 'cmp-water')],
  });
  const choose = async (target, chooser) => {
    const input = target.querySelector(`[data-recipe-group-chooser="${chooser}"] input`);
    input.checked = true;
    input.dispatchEvent(new globalThis.window.Event('change', { bubbles: true }));
    await settle();
  };
  const mount = (group, extra = {}) =>
    mountResultCard(harness, [group], {
      componentOptions: COMPONENTS,
      resultKinds: KINDS,
      resolutionMode: 'simple',
      ...extra,
    });

  it('offers and on a recipe under a mode that accepts an All-of, and nowhere else', async () => {
    for (const mode of ['simple', 'routedByIngredients', 'routedByCheck']) {
      const { target } = await mount(player(), { resolutionMode: mode });
      assert.equal(target.querySelectorAll(AND).length, 2, mode);
      harness.remount();
    }
    for (const extra of [
      { resolutionMode: 'alchemy' },
      { resolutionMode: 'progressive' },
      { resolutionMode: '' },
      { surface: 'gathering' },
    ]) {
      const { target } = await mount(player(), extra);
      assert.equal(target.querySelectorAll(AND).length, 0, JSON.stringify(extra));
      harness.remount();
    }
  });

  it('keeps every All-of and its range through Player chooses and back', async () => {
    const rolled = {
      id: 'loot',
      chooser: 'rolled',
      selectionFormula: '1d6',
      alternatives: [
        { id: 'kit', allOf: [row('k1', 'cmp-herb'), row('k2', 'cmp-water')], ...range(1, 3) },
        { ...row('a', 'cmp-water'), ...range(4, 6) },
      ],
    };
    const { target, groups } = await mount(rolled);
    await choose(target, 'playerChooses');
    assert.deepEqual(groups.at(-1).results[0].alternatives, rolled.alternatives);
    await choose(target, 'rolled');
    assert.deepEqual(groups.at(-1).results[0], rolled);
  });

  it('bundles a rolled group’s member by way of Player chooses, keeping its range', async () => {
    const rolled = {
      id: 'loot',
      chooser: 'rolled',
      selectionFormula: '1d6',
      alternatives: [
        { ...row('a', 'cmp-herb'), ...range(1, 3) },
        { ...row('b', 'cmp-water'), ...range(4, 6) },
      ],
    };
    const { target, groups } = await mount(rolled);
    assert.equal(target.querySelectorAll(AND).length, 0, 'no and while rolled');
    await choose(target, 'playerChooses');
    target.querySelector(AND).click();
    await settle();
    const item = [
      ...target.ownerDocument.querySelectorAll(':scope .manager-recipe-or-menu [role="menuitem"]'),
    ].find((entry) => entry.dataset.menuItem === 'alternative-component');
    item.click();
    await settle();
    await choose(target, 'rolled');

    const [bundle, sibling] = groups.at(-1).results[0].alternatives;
    assert.deepEqual(bundle.selectionRange, range(1, 3).selectionRange);
    assert.deepEqual(bundle.allOf[0], row('a', 'cmp-herb'));
    assert.deepEqual(sibling, rolled.alternatives[1]);
    const [box] = target.querySelectorAll(MEMBERS);
    assert.ok(box.matches('[data-recipe-all-of]'));
    assert.equal(box.querySelectorAll('[data-recipe-range-cell]').length, 1);
    assert.equal(target.querySelectorAll(AND).length, 0, 'no and once rolled again');
  });
});
