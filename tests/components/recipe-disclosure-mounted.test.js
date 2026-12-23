import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { localized } from '../helpers/localizedCopy.js';
import { recipeText, withKeyedI18n } from '../helpers/recipeEditCopy.js';
import {
  createMountedComponentHarness,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

import { RECIPE_COMPILED } from './recipe-edit-compiled-modules.js';
import { RECIPE_RAW } from './recipe-edit-raw-modules.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const harness = withKeyedI18n(
  createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-recipe-disclosure-',
    rawModules: RECIPE_RAW,
    runeModules: [
      ...TYPEAHEAD_RUNE_MODULES,
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js',
    ],
    compiledModules: RECIPE_COMPILED,
    componentPath: 'src/ui/svelte/apps/manager/RecipeEditView.svelte',
  })
);
before(() => harness.setup());
after(() => harness.teardown());

const tick = () => new Promise((done) => setTimeout(done, 0));
const COMPONENTS = [
  { id: 'cmp-herb', name: 'Mountain Herb', description: 'Green.', registeredItemUuid: 'Item.h' },
  { id: 'cmp-water', name: 'Pure Water' },
];
const TOOLS = [{ id: 'tool-hammer', label: 'Hammer', componentId: 'cmp-herb' }];
const named = (componentId) => ({
  quantity: 1,
  match: { type: 'component', componentId },
});
const RECIPE = {
  id: 'r1',
  name: 'Draught',
  description: '',
  img: '',
  enabled: true,
  recipeItemId: '',
  complex: true,
  ingredientSets: [
    {
      id: 'set-1',
      ingredientGroups: [
        { id: 'g1', options: [named('cmp-herb')] },
        { id: 'g2', options: [named(null)] },
      ],
    },
  ],
  resultGroups: [
    { id: 'rg1', results: [{ id: 'res-1', componentId: 'cmp-herb', quantity: 1 }] },
    { id: 'rg2', results: [{ id: 'res-2', componentId: null, quantity: 1 }] },
  ],
  toolIds: ['tool-hammer'],
  toolAlternatives: [],
};

async function mount(tab, { recipe = RECIPE, ...props } = {}) {
  const patches = [];
  let current = recipe;
  const target = await harness.mount({
    recipe: current,
    saving: false,
    onPickImagePath: null,
    onToggleEnabled: () => {},
    componentOptions: COMPONENTS,
    toolsLibrary: TOOLS,
    onUpdateRecipe: async (patch) => {
      patches.push(patch);
      current = { ...current, ...patch };
      await harness.setProps({ recipe: current });
    },
    ...props,
  });
  target.querySelector(`[data-recipe-tab-button="${tab}"]`).click();
  await tick();
  return { target, patches };
}

const open = (root) => [...root.querySelectorAll('[data-recipe-disclosure-open]')];
const dialog = () => document.querySelector('[data-recipe-disclosure-dialog]');
const modes = (value) =>
  dialog().querySelector(`[data-recipe-disclosure-modes] [value="${value}"]`);

async function chooseMode(value) {
  modes(value).click();
  await tick();
}

describe('the "what players see" controls on the recipe editor', () => {
  for (const mode of ['simple', 'routedByIngredients', 'routedByCheck', 'progressive']) {
    it(`mark each named component row on the Ingredients tab in ${mode}`, async () => {
      const { target } = await mount('ingredients', { resolutionMode: mode });
      assert.equal(open(target).length, 1, 'the unnamed row carries none');
      assert.equal(target.querySelectorAll('[data-recipe-disclosure-hide]').length, 0);
      harness.remount();
    });
  }

  for (const mode of ['iterative', 'alchemy']) {
    it(`show nothing in ${mode}`, async () => {
      const { target } = await mount('ingredients', { resolutionMode: mode });
      assert.equal(open(target).length, 0);
      harness.remount();
    });
  }

  it('add the hide toggle to a named result, and not to an unnamed one', async () => {
    const { target } = await mount('results');
    assert.equal(open(target).length, 1);
    assert.equal(target.querySelectorAll('[data-recipe-disclosure-hide]').length, 1);
    harness.remount();
  });

  it('mark the Tool row, which cannot be hidden', async () => {
    const { target } = await mount('tools');
    assert.equal(open(target).length, 1);
    assert.equal(target.querySelectorAll('[data-recipe-disclosure-hide]').length, 0);
    harness.remount();
  });

  it('write an ingredient row’s description into the draft on Done', async () => {
    const { target, patches } = await mount('ingredients');
    open(target)[0].click();
    await tick();
    assert.ok(dialog(), 'the dialog opens');
    assert.equal(modes('component').checked, true, 'an untouched line reads the component’s');
    await chooseMode('none');
    dialog().querySelector('[data-recipe-disclosure-done]').click();
    await tick();
    const written = patches.at(-1).ingredientSets[0].ingredientGroups[0].options[0];
    assert.deepEqual(written.disclosure, { description: 'none' });
    harness.remount();
  });

  it('name the text field and the subtitle through their own keys, and declare its state', async () => {
    const { target } = await mount('ingredients');
    open(target)[0].click();
    await tick();
    await tick();
    const root = dialog();
    assert.equal(
      root.querySelector('.manager-modal-subtitle').textContent,
      recipeText('Disclosure.Subtitle', { name: 'Mountain Herb', recipe: 'Draught' })
    );
    assert.equal(root.getAttribute('data-description-heading'), 'now');
    assert.ok(['checking', 'none', 'some'].includes(root.getAttribute('data-observer-state')));
    await chooseMode('own');
    assert.equal(
      dialog().querySelector('[data-recipe-disclosure-text]').getAttribute('aria-label'),
      recipeText('Disclosure.OwnLabel')
    );
    harness.remount();
  });

  it('keep Done unavailable while Yours is blank, and say why', async () => {
    const { target, patches } = await mount('ingredients');
    open(target)[0].click();
    await tick();
    await chooseMode('own');
    const done = dialog().querySelector('[data-recipe-disclosure-done]');
    assert.equal(done.disabled, false, 'it stays focusable');
    assert.equal(done.getAttribute('aria-disabled'), 'true');
    assert.ok(dialog().querySelector('[data-recipe-disclosure-status]'));
    done.click();
    await tick();
    assert.equal(patches.length, 0, 'nothing is written');
    harness.remount();
  });

  it('write nothing on Cancel', async () => {
    const { target, patches } = await mount('ingredients');
    open(target)[0].click();
    await tick();
    await chooseMode('none');
    dialog().querySelector('[data-recipe-disclosure-cancel]').click();
    await tick();
    assert.equal(dialog(), null);
    assert.equal(patches.length, 0);
    harness.remount();
  });

  it('hide a result and keep typing in the "Call it" field untrimmed with focus kept', async () => {
    const { target, patches } = await mount('results');
    target.querySelector('[data-recipe-disclosure-hide]').click();
    await tick();
    assert.equal(
      patches.at(-1).resultGroups[0].results[0].disclosure.hidden,
      true,
      'the toggle writes hidden'
    );
    const body = target.querySelector('[data-recipe-hidden-body]');
    assert.ok(body, 'the Call it / Describe it body opens');
    const field = body.querySelector('input');
    field.focus();
    field.value = 'Murky ';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await tick();
    assert.equal(
      patches.at(-1).resultGroups[0].results[0].disclosure.hiddenName,
      'Murky ',
      'the draft keeps the trailing space'
    );
    assert.ok(field.ownerDocument.activeElement === field, 'typing keeps the field focused');
    assert.equal(
      target.querySelector('[data-recipe-disclosure-hide]').getAttribute('aria-pressed'),
      'true'
    );
    harness.remount();
  });

  it('keep the stand-in words while the eye is off, and restore them when it is on again', async () => {
    const { target, patches } = await mount('results');
    const eye = () => target.querySelector('[data-recipe-disclosure-hide]');
    eye().click();
    await tick();
    eye().click();
    await tick();
    assert.equal(
      'disclosure' in patches.at(-1).resultGroups[0].results[0],
      false,
      'hiding and showing again with nothing typed leaves the row as it was'
    );
    eye().click();
    await tick();
    const field = target.querySelector(':scope [data-recipe-hidden-body] input');
    field.value = 'Murky draught';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await tick();
    eye().click();
    await tick();
    assert.ok(!target.querySelector('[data-recipe-hidden-body]'), 'the body closes when shown');
    assert.deepEqual(patches.at(-1).resultGroups[0].results[0].disclosure, {
      hiddenName: 'Murky draught',
    });
    eye().click();
    await tick();
    const restored = target.querySelector(':scope [data-recipe-hidden-body] input');
    assert.equal(restored.value, 'Murky draught', 'turning the eye back on restores the words');
    harness.remount();
  });

  it('write an empty Tool map when the last disclosure is cleared', async () => {
    const recipe = { ...RECIPE, toolDisclosures: { 'tool-hammer': { description: 'none' } } };
    const { target, patches } = await mount('tools', { recipe });
    open(target)[0].click();
    await tick();
    assert.equal(modes('none').checked, true, 'a stored none is read back');
    await chooseMode('component');
    dialog().querySelector('[data-recipe-disclosure-done]').click();
    await tick();
    assert.deepEqual(patches.at(-1).toolDisclosures, {});
    harness.remount();
  });

  it('describe the control by the summary its tooltip shows', async () => {
    const { target } = await mount('ingredients');
    const button = open(target)[0];
    const described = button.querySelector(
      `:scope > [id="${button.getAttribute('aria-describedby')}"]`
    );
    assert.ok(Boolean(described), 'the control names a description');
    assert.equal(described.textContent, button.getAttribute('data-tooltip-text'));
    assert.equal(described.textContent, recipeText('Disclosure.TipComponent'));
    harness.remount();
  });

  it('name the row in the control’s accessible name', async () => {
    const { target } = await mount('ingredients');
    assert.equal(
      open(target)[0].getAttribute('aria-label'),
      recipeText('Disclosure.SeeLabel', { name: 'Mountain Herb' }) &&
        localized('FABRICATE.Admin.Manager.Recipe.Disclosure.SeeLabel', { name: 'Mountain Herb' })
    );
    harness.remount();
  });
});
