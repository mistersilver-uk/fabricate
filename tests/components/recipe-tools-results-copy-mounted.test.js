/**
 * Parity copy for the Tools and Results tabs: a step's Tools block carries its
 * "Tools" Kicker, a Produced when line leads with its end and not a "When" word, and the iterative
 * result-set adder reads "Result set" while keeping "Add result set" as its accessible name.
 */
import assert from 'node:assert/strict';
import { after, afterEach, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { useKeyedLocalization } from '../helpers/manager/managerLocalization.js';

import {
  disposeManagerSuite,
  managerComponent,
  settleBetweenTests,
} from './manager-mounted-shared.js';

const RECIPE = 'src/ui/svelte/apps/manager/recipe/';
const keyed = createKeyedI18n();
const text = (key, fallback) => (keyed.has(key) ? keyed.localize(key) : fallback);

let mounted;
let target;

async function render(path, props) {
  const Component = await managerComponent(`${RECIPE}${path}`);
  useKeyedLocalization(keyed);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Component, { target, props: { text, ...props } });
  await tick();
  flushSync();
  return target;
}

afterEach(async () => {
  if (mounted) await unmount(mounted);
  target?.remove();
  mounted = null;
  target = null;
  await settleBetweenTests();
});
after(disposeManagerSuite);

describe('Tools and Results copy', () => {
  it('draws a Tools Kicker above a step’s rows only when given a heading', async () => {
    const heading = 'Tools heading under test';
    const root = await render('RecipeToolsSection.svelte', {
      heading,
      toolIds: ['t1'],
      toolsLibrary: [{ id: 't1', name: 'Smith’s hammer' }],
    });
    assert.equal(root.querySelector('[data-recipe-tools-heading]').textContent.trim(), heading);
    assert.equal(
      root.querySelector('[data-recipe-tools-hint]').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Recipe.ToolsOrHint')
    );
    assert.ok(root.querySelector('[data-recipe-group-id="single:t1"]'), 'a picker row per tool');
  });

  it('draws an any-one-of group as an Any one of box of tool rows, and a single as a bare row', async () => {
    const edits = [];
    const root = await render('RecipeToolsSection.svelte', {
      toolIds: ['t3'],
      toolAlternatives: [{ id: 'g1', toolIds: ['t1', 't2'] }],
      toolsLibrary: [
        { id: 't1', name: 'Smith’s hammer' },
        { id: 't2', name: 'Tongs' },
        { id: 't3', name: 'Bellows' },
      ],
      onChange: (patch) => {
        edits.push(patch);
      },
    });
    const group = root.querySelector('[data-recipe-group-id="g1"]');
    assert.ok(
      group.querySelector('[data-recipe-any-one-of]'),
      'the group draws its Any one of pill'
    );
    assert.ok(
      group.textContent.includes(localized('FABRICATE.Admin.Manager.Recipe.AnyOneOfToolsHint')),
      'the group says any one will do'
    );
    assert.equal(group.querySelectorAll('[data-recipe-option]').length, 2);
    const bare = root.querySelector('[data-recipe-group-id="single:t3"]');
    assert.ok(!bare.querySelector('[data-recipe-any-one-of]'), 'a single tool is a bare row');
    assert.ok(bare.querySelector('.manager-recipe-or-trigger'), 'with “or…”');
    group.querySelectorAll('[data-recipe-remove="alternative"]')[0].click();
    await tick();
    assert.deepEqual(edits.at(-1), { toolIds: ['t3', 't2'], toolAlternatives: [] });
  });

  it('forms an any-one-of group when “or…” names a second tool beside a single one', async () => {
    const edits = [];
    const library = [
      { id: 't1', name: 'Smith’s hammer' },
      { id: 't2', name: 'Tongs' },
    ];
    const root = await render('RecipeToolsSection.svelte', {
      toolIds: ['t1'],
      toolsLibrary: library,
      onChange: (patch) => {
        edits.push(patch);
      },
    });
    root
      .querySelector(':scope [data-recipe-group-id="single:t1"] .manager-recipe-or-trigger')
      .click();
    await tick();
    flushSync();
    const search = [...root.querySelectorAll('[data-recipe-option-search]')].at(-1);
    search.focus();
    search.value = library[1].name;
    search.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await tick();
    flushSync();
    document.querySelector('[data-recipe-option-suggestion="t2"]').click();
    await tick();
    flushSync();
    const { toolIds, toolAlternatives } = edits.at(-1);
    assert.deepEqual(toolIds, [], 'the single tool joins the group');
    assert.deepEqual(
      toolAlternatives.map((group) => group.toolIds),
      [['t1', 't2']]
    );
  });

  it('draws the Kicker in each multi-step body and none on the global or single-step list', async () => {
    const steps = [
      { id: 's1', name: 'Forge the blade', toolIds: [] },
      { id: 's2', name: 'Hilt and fit', toolIds: [] },
    ];
    const root = await render('RecipeToolsTab.svelte', {
      recipe: { steps },
      isMultiStep: true,
      toolsLibrary: [],
    });
    const kickers = [...root.querySelectorAll('[data-recipe-tools-heading]')];
    assert.equal(kickers.length, 2);
    for (const kicker of kickers) {
      assert.ok(kicker.closest('[data-recipe-section^="step-"]'), 'inside a step body');
    }
    assert.ok(
      root.querySelector(':scope [data-recipe-tools-global] [data-recipe-tools-heading]') === null,
      'not drawn'
    );
  });

  it('draws no Kicker when the section has no heading', async () => {
    const root = await render('RecipeToolsSection.svelte', { toolIds: [], toolsLibrary: [] });
    assert.ok(root.querySelector('[data-recipe-tools-heading]') === null, 'not drawn');
  });

  it('leads a Produced when line with its end, then the counter, then the When adder', async () => {
    const root = await render('iterative/ProducedWhenLines.svelte', {
      lines: [
        {
          end: 'success',
          rules: [{ id: 'r1', source: 'counter', counterId: 'c1', op: 'gte', value: 5 }],
        },
      ],
      sources: [{ id: 'c1', label: 'Finish' }],
    });
    assert.ok(root.querySelector('[data-rule-row-title]') === null, 'no leading When word');
    assert.ok(
      root.querySelector(':scope [data-produced-when-line] i.fa-circle-check') === null,
      'no glyph'
    );
    const order = [
      root.querySelector('[data-produced-when-end]'),
      root.querySelector('[data-produced-when-counter]'),
      root.querySelector('[data-produced-when-add]'),
    ];
    for (let at = 1; at < order.length; at += 1) {
      assert.ok(order[at], `element ${at} is drawn`);
      assert.ok(
        order[at - 1].compareDocumentPosition(order[at]) & 4,
        `element ${at} follows element ${at - 1}`
      );
    }
  });

  it('reads Result set on the adder and keeps Add result set as its name', async () => {
    const root = await render('iterative/IterativeResultsSection.svelte', {
      resultGroups: [],
      iterative: { counters: [], library: null },
    });
    const add = root.querySelector('[data-recipe-add="result-set"]');
    assert.equal(
      add.textContent.trim(),
      localized('FABRICATE.Admin.Manager.Recipe.Iterative.AddResultSet')
    );
    assert.equal(
      add.getAttribute('aria-label'),
      localized('FABRICATE.Admin.Manager.Recipe.AddResultSet')
    );
  });
});
