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
      root.querySelector('[data-recipe-tools-heading]').nextElementSibling.className,
      'manager-recipe-tool-rows'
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

  it('leads a Produced when line with its end, then the rule, then the When adder', async () => {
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
    const order = [
      root.querySelector('[data-produced-when-end]'),
      root.querySelector('[data-counter-rule-source]'),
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
