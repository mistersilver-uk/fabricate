/**
 * The Tools section's options that need several Tools together: `and` on an alternative makes an
 * All-of box, naming its second Tool makes the entry data, and removing a part, Ungroup and the
 * header remove hand back the scope a GM expects. Each case reads the patch the section emits,
 * the DOM and where focus lands; copy is never asserted.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { withKeyedI18n } from '../helpers/recipeEditCopy.js';
import {
  createMountedComponentHarness,
  TYPEAHEAD_RUNE_MODULES,
} from '../helpers/svelte-component-harness.js';

import { RECIPE_COMPILED } from './recipe-edit-compiled-modules.js';
import { RECIPE_RAW } from './recipe-edit-raw-modules.js';

const harness = withKeyedI18n(
  createMountedComponentHarness({
    repoRoot: resolve(import.meta.dirname, '../..'),
    tmpPrefix: 'fabricate-recipe-tools-pair-',
    rawModules: RECIPE_RAW,
    runeModules: [
      ...TYPEAHEAD_RUNE_MODULES,
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewController.svelte.js',
    ],
    compiledModules: RECIPE_COMPILED,
    componentPath: 'src/ui/svelte/apps/manager/recipe/RecipeToolsSection.svelte',
  })
);

const LIBRARY = [
  { id: 't1', label: 'Tongs' },
  { id: 't2', label: 'Pliers' },
  { id: 't3', label: 'Bellows' },
  { id: 't4', label: 'Anvil' },
];
const PAIR = { id: 'p1', toolIds: ['t2', 't3'] };

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const wait = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const settle = async () => {
  await tick();
  flushSync();
  await wait(40);
  flushSync();
};

/** Mount a scope whose patches are written back, as the recipe editor does. */
async function mountScope(scope) {
  const patches = [];
  const root = await harness.mount({
    ...scope,
    toolsLibrary: LIBRARY,
    onChange: (patch) => {
      patches.push(patch);
      void harness.setProps(patch);
    },
  });
  const card = (id) => root.querySelector(`[data-recipe-group-id="${id}"]`);
  return { root, patches, card, box: (id) => card(id)?.querySelector('[data-recipe-all-of]') };
}

/** Types `query` into `field` and takes the suggestion for `toolId`. */
async function nameTool(field, query, toolId) {
  field.focus();
  field.value = query;
  field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
  await settle();
  document.querySelector(`[data-recipe-option-suggestion="${toolId}"]`).click();
  await settle();
}

describe('the Tools section draws and edits Tools needed together', () => {
  it('turns an alternative into an All-of box, held until its second Tool is named', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2'] }],
    });
    const second = view.card('g1').querySelectorAll('[data-recipe-option]')[1];
    const trigger = second.querySelector('.manager-recipe-or-trigger');
    assert.equal(
      trigger.tagName,
      'BUTTON',
      'the control is a native button, reachable by keyboard'
    );
    trigger.click();
    await settle();

    assert.deepEqual(view.patches.at(-1), {
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'] }],
    });
    const parts = view.box('g1').querySelectorAll('[data-recipe-all-of-part]');
    assert.equal(parts.length, 2, 'the box holds the Tool and a row to name');
    const field = parts[1].querySelector('[data-recipe-option-search]');
    assert.ok(document.activeElement === field, 'focus is in the new row');
    assert.ok(
      view.box('g1').getAttribute('aria-describedby'),
      'the unfinished box is described by its caption'
    );

    await nameTool(field, 'Bell', 't3');
    const entry = view.patches.at(-1).toolAlternatives[0];
    assert.deepEqual(entry.toolIds, ['t1']);
    assert.deepEqual(
      entry.allOf.map((part) => part.toolIds),
      [['t2', 't3']]
    );
    assert.ok(entry.allOf[0].id, 'the entry has an id of its own');
    assert.equal(view.box('g1').getAttribute('aria-describedby'), null, 'the box is complete');
  });

  it('draws a stored pair as a box of its Tools and writes nothing by drawing it', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    assert.equal(view.box('g1').querySelectorAll('[data-recipe-all-of-part]').length, 2);
    assert.equal(view.patches.length, 0, 'drawing it writes nothing');
  });

  it('dissolves a pair left with one Tool into an alternative', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    view
      .box('g1')
      .querySelectorAll('[data-recipe-all-of-part]')[1]
      .querySelector('[data-recipe-remove]')
      .click();
    await settle();
    assert.deepEqual(view.patches.at(-1), {
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2'] }],
    });
  });

  it('removes a pair whole from its header, keeping the group', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't4'], allOf: [PAIR] }],
    });
    view.box('g1').querySelector('[data-recipe-remove="all-of"]').click();
    await settle();
    assert.deepEqual(view.patches.at(-1), {
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't4'] }],
    });
  });

  it('ungroups a pair into two alternatives', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    view.box('g1').querySelector('[data-recipe-all-of-ungroup]').click();
    await settle();
    assert.deepEqual(view.patches.at(-1), {
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2', 't3'] }],
    });
  });

  it('leaves the Tools as singles when the alternative beside a pair is removed', async () => {
    const view = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    view.card('g1').querySelector(':scope [data-recipe-option] [data-recipe-remove]').click();
    await settle();
    assert.deepEqual(view.patches.at(-1), { toolIds: ['t2', 't3'], toolAlternatives: [] });
    assert.ok(view.card('single:t2') && view.card('single:t3'), 'each Tool is its own requirement');
  });

  it('adds a third row to a pair, and offers no Tool the pair already names', async () => {
    const view = await mountScope({
      toolIds: ['t4'],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    const adder = view.box('g1').querySelector('[data-recipe-add="all-of-part"]');
    adder.click();
    await settle();
    const parts = view.box('g1').querySelectorAll('[data-recipe-all-of-part]');
    assert.equal(parts.length, 3, 'a blank part is added');
    const field = parts[2].querySelector('[data-recipe-option-search]');
    field.focus();
    field.value = 'a';
    field.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    const offered = [...document.querySelectorAll('[data-recipe-option-suggestion]')].map(
      (node) => node.dataset.recipeOptionSuggestion
    );
    assert.ok(
      !offered.includes('t2') && !offered.includes('t3'),
      'a Tool in the pair is not offered'
    );
  });

  it('announces in tools, not requirements, when an option is made, dissolved or split', async () => {
    const said = (view) => view.root.querySelector('[data-recipe-tools-announce]').textContent;
    const made = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2'] }],
    });
    made
      .card('g1')
      .querySelectorAll('[data-recipe-option]')[1]
      .querySelector('.manager-recipe-or-trigger')
      .click();
    await wait(300);
    assert.match(said(made), /AllOf\.ToolNow/u);
    assert.doesNotMatch(said(made), /AllOf\.Now\b/u);
    harness.remount();

    const lone = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: [], allOf: [PAIR] }],
    });
    lone
      .box('g1')
      .querySelectorAll('[data-recipe-all-of-part]')[1]
      .querySelector('[data-recipe-remove]')
      .click();
    await wait(300);
    assert.match(said(lone), /AllOf\.ToolDissolvedLone/u);
    harness.remount();

    const split = await mountScope({
      toolIds: [],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1'], allOf: [PAIR] }],
    });
    split.card('g1').querySelector(':scope [data-recipe-option] [data-recipe-remove]').click();
    await settle();
    assert.match(said(split), /AllOf\.ToolSplit/u);
  });

  it('drops the rows still being named when the section is reused for another scope', async () => {
    const view = await mountScope({ toolIds: [], scopeKey: 'recipe-a' });
    view.root.querySelector('[data-recipe-add="tool"]').click();
    await settle();
    const rows = () => view.root.querySelectorAll('[data-recipe-option]').length;
    assert.equal(rows(), 1, 'the new row waits for its Tool');
    await harness.setProps({ scopeKey: 'recipe-b', toolIds: [], toolAlternatives: [] });
    await settle();
    assert.equal(rows(), 0, 'the next recipe opens without it');
    await harness.setProps({ scopeKey: 'recipe-b', idPrefix: 'step-2-' });
    await settle();
    view.root.querySelector('[data-recipe-add="tool"]').click();
    await settle();
    assert.equal(rows(), 1);
    await harness.setProps({ idPrefix: 'step-3-' });
    await settle();
    assert.equal(rows(), 0, 'and so does the next step');
  });
});
