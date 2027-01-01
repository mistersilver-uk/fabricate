import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-run-pinned-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

function services(store, extra = {}) {
  return { crafting: store, craftingSources: null, actorBar: null, ...extra };
}

describe('CraftingView run summary', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('draws the result card once: the run summary owns it, the recipe body does not', async () => {
    const store = fakeCraftingStore({
      selectedIndex: 0,
      recipes: [recipe()],
      lastRollResult: { 'recipe-1': { success: true, results: [] } },
    });
    const target = await harness.mount({ services: services(store) });
    const boxes = target.querySelectorAll('[data-recipe-section="roll-result"]');
    assert.equal(boxes.length, 1, 'one result card on screen');
    assert.ok(
      boxes[0].closest('[data-crafting-run-summary]') !== null,
      "and it is the run summary's"
    );
  });

  it('keeps the run summary up for a recipe the craft removed from the listing', async () => {
    const built = recipe({ name: 'Scroll of Sparks' });
    const outcome = {
      success: true,
      results: [{ name: 'Spark', img: null, system: { quantity: 1 } }],
    };
    const before = fakeCraftingStore({
      selectedIndex: 0,
      recipes: [built],
      craft: async () => outcome,
    });
    const target = await harness.mount({ services: services(before) });
    target.querySelector(':scope [data-crafting-craft]').click();
    await new Promise((done) => setTimeout(done, 0));
    // The spent one-use scroll has left the listing: nothing is selected and nothing is listed.
    const after = fakeCraftingStore({
      recipes: [],
      lastRollResult: { 'recipe-1': outcome },
    });
    await harness.setProps({ services: services(after) });
    const summary = target.querySelector(':scope [data-crafting-run-summary]');
    assert.ok(summary !== null, 'the run summary stands');
    assert.ok(
      target.querySelector(':scope [data-crafting-state="empty"]') === null,
      'no empty state over it'
    );
    assert.ok(summary.textContent.includes('Scroll of Sparks'), 'it names the recipe just crafted');
    assert.ok(
      summary.querySelector(':scope [data-recipe-section="roll-result"]') !== null,
      'and holds its result'
    );
    assert.ok(
      summary.querySelector(':scope [data-crafting-craft]') === null,
      'no craft action in it'
    );
    summary.querySelector(':scope [data-crafting-run-dismiss]').click();
    await harness.setProps({ services: services(after) });
    assert.ok(
      target.querySelector(':scope [data-crafting-run-summary]') === null,
      'dismissing ends it'
    );
  });

  it('leaves crafting to the header, which crafts the selection and never the summary recipe', async () => {
    const crafted = [];
    const outcome = { success: true, results: [] };
    const scroll = recipe({ id: 'recipe-1', name: 'Scroll of Sparks' });
    const other = recipe({ id: 'recipe-2', name: 'Torch' });
    const craft = async (started) => {
      crafted.push(started.id);
      return outcome;
    };
    const before = fakeCraftingStore({ selectedIndex: 0, recipes: [scroll], craft });
    const target = await harness.mount({ services: services(before) });
    target.querySelector(':scope [data-crafting-craft]').click();
    await new Promise((done) => setTimeout(done, 0));
    // The listing moved on: another recipe is selected while the summary still names the scroll.
    const after = fakeCraftingStore({
      selectedIndex: 0,
      recipes: [other],
      lastRollResult: { 'recipe-1': outcome },
      craft,
    });
    await harness.setProps({ services: services(after) });
    const summary = target.querySelector(':scope [data-crafting-run-summary]');
    assert.ok(
      summary.textContent.includes('Scroll of Sparks'),
      'the summary names the crafted recipe'
    );
    assert.ok(
      summary.querySelector(':scope [data-crafting-craft]') === null,
      'the summary cannot craft'
    );
    target.querySelector(':scope [data-recipe-header] [data-crafting-craft]').click();
    await new Promise((done) => setTimeout(done, 0));
    assert.deepEqual(crafted, ['recipe-1', 'recipe-2'], 'the header crafted the selection');
  });

  it('drops the pinned summary when the selected actor changes', async () => {
    const outcome = { success: true, results: [] };
    const before = fakeCraftingStore({
      selectedIndex: 0,
      recipes: [recipe()],
      craft: async () => outcome,
    });
    const target = await harness.mount({
      services: services(before, { actorBar: { selectedActorId: 'actor-a' } }),
    });
    target.querySelector(':scope [data-crafting-craft]').click();
    await new Promise((done) => setTimeout(done, 0));
    const after = fakeCraftingStore({ recipes: [], lastRollResult: { 'recipe-1': outcome } });
    await harness.setProps({
      services: services(after, { actorBar: { selectedActorId: 'actor-b' } }),
    });
    assert.ok(
      target.querySelector(':scope [data-crafting-run-summary]') === null,
      'the old card is gone'
    );
  });
});
