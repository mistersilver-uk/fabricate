/**
 * "Find recipes with" in a component's item details: offered only for a component the listing
 * names, never on a veiled or Tool entry, it closes the modal, asks the store to open By
 * component with that component, and hands focus to that page's heading.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { fakeCraftingStore } from '../helpers/crafting-fixtures.js';
import {
  detailed,
  entries,
  entry,
  modal,
  press,
  services,
} from '../helpers/itemDetailsFixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-find-recipes-with-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const INGREDIENT = 'ingredient:set-a:g1:0';
const withComponents = () => ({
  ...entries(),
  [INGREDIENT]: entry({ componentId: 'c-chalk' }),
  'result:r1': entry({
    kind: 'result',
    name: 'Horseshoe',
    owned: 0,
    resultId: 'r1',
    componentId: 'c-shoe',
  }),
});
const find = () => modal()?.querySelector('[data-item-details-find]') ?? null;

async function mountWith(named, opened = [], key = INGREDIENT) {
  const store = fakeCraftingStore({
    selectedIndex: 0,
    recipes: [detailed(withComponents())],
    namesComponent: (id) => named.includes(id),
    findRecipesWith: (id) => {
      opened.push(id);
      return true;
    },
  });
  const target = await harness.mount({ services: services(store) });
  await press(target.querySelector(`[data-details-key="${key}"]`));
  return target;
}

describe('Find recipes with, in item details', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(() => harness.remount());

  it('is offered on an ingredient and on a result the listing names', async () => {
    await mountWith(['c-chalk']);
    assert.ok(Boolean(find()));
    harness.remount();
    await mountWith(['c-shoe'], [], 'result:r1');
    assert.ok(Boolean(find()));
  });

  it('is left out for a component the listing does not name', async () => {
    await mountWith(['c-other']);
    assert.ok(modal(), 'the modal is open');
    assert.ok(!find());
  });

  it('is left out for a Tool and for a veiled result', async () => {
    await mountWith(['c-chalk', 'c-shoe'], [], 'tool:t1');
    assert.ok(!find());
    harness.remount();
    await mountWith(['c-chalk', 'c-shoe'], [], 'result:r2');
    assert.ok(!find());
  });

  it('closes the modal and asks for By component with the component, then focuses its heading', async () => {
    const opened = [];
    const target = await mountWith(['c-chalk'], opened);
    const page = target.querySelector('.crafting-view-container');
    page.insertAdjacentHTML(
      'beforeend',
      '<div data-crafting-components><h2 tabindex="-1">Title</h2></div>'
    );
    await press(find());
    await new Promise((done) => setTimeout(done, 5));
    assert.deepEqual(opened, ['c-chalk']);
    assert.ok(!modal(), 'the modal closed');
    assert.ok(
      target.ownerDocument.activeElement ===
        page.querySelector(':scope [data-crafting-components] h2'),
      'focus is on By component'
    );
  });
});
