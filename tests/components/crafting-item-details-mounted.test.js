import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { craftability, fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const KEY = 'FABRICATE.App.Crafting.ItemDetails.';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-item-details-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/CraftingView.svelte',
});

const entry = (overrides = {}) => ({
  kind: 'ingredient',
  veiled: false,
  discovered: false,
  name: 'Binding Chalk',
  img: null,
  tags: ['reagent'],
  owned: 4,
  description: { mode: 'component', paragraphs: ['Use it dry.'] },
  hint: '',
  ...overrides,
});

function detailed(itemDetails, overrides = {}) {
  const ingredient = {
    groupId: 'g1',
    componentId: 'c-chalk',
    name: 'Binding Chalk',
    need: 2,
    have: 4,
    satisfied: true,
  };
  const tool = { toolId: 't1', name: 'Anvil', available: true, img: null };
  return recipe({
    ingredientSets: [
      {
        id: 'set-a',
        label: 'Option A',
        craftability: craftability({ ingredientStates: [ingredient], toolStates: [tool] }),
        products: [],
      },
    ],
    result: {
      items: [
        { name: 'Horseshoe', img: null, qty: 4, detailsKey: 'result:r1' },
        {
          name: 'Unknown item',
          img: null,
          glyph: 'fa-solid fa-question',
          qty: 1,
          veiled: true,
          detailsKey: 'result:r2',
        },
        { name: 'Plain', img: null, qty: 1 },
      ],
    },
    itemDetails,
    ...overrides,
  });
}

const entries = () => ({
  'ingredient:g1:0': entry(),
  'tool:t1': entry({ kind: 'tool', name: 'Anvil', owned: 1, breakable: true, tags: [] }),
  'result:r1': entry({ kind: 'result', name: 'Horseshoe', owned: 0, resultId: 'r1' }),
  'result:r2': entry({
    kind: 'result',
    name: 'Unknown item',
    veiled: true,
    owned: null,
    tags: [],
    description: { mode: 'none', paragraphs: [] },
    hint: 'A sketch in the margin.',
    resultId: 'r2',
  }),
});

const services = (store) => ({ crafting: store, craftingSources: null, actorBar: null });
const modal = () => document.documentElement.querySelector(':scope [data-manager-modal]');
const press = async (button) => {
  button.click();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
};

describe('Crafting tab item details', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(() => {
    delete globalThis.fromUuid;
    harness.remount();
  });

  it('opens an ingredient row in a modal and says what the craft will use', async () => {
    const store = fakeCraftingStore({ recipes: [detailed(entries())] });
    const target = await harness.mount({ services: services(store) });
    const button = target.querySelector(':scope [data-consumption-row] [data-details-key]');
    assert.ok(button, 'the plan row with an entry is a button');
    await press(button);
    assert.ok(modal(), 'the modal is open');
    assert.ok(modal().textContent.includes('Binding Chalk'));
    assert.ok(modal().textContent.includes(`${KEY}SectionUse`));
    assert.ok(modal().textContent.includes(`${KEY}LeftAfter`), 'what is left after the craft');
    assert.ok(modal().querySelector('[role="region"]'), 'the description is a region');
  });

  it('keeps rows without an entry plain', async () => {
    const store = fakeCraftingStore({ recipes: [detailed({})] });
    const target = await harness.mount({ services: services(store) });
    assert.ok(target.querySelector('[data-details-key]') === null);
    assert.ok(target.querySelector('[data-consumption-row]'), 'the row still renders');
  });

  it('opens a Tool, and reads that it can break rather than that it is not used up', async () => {
    const store = fakeCraftingStore({ recipes: [detailed(entries())] });
    const target = await harness.mount({ services: services(store) });
    await press(
      target.querySelector(':scope [data-io-group="tools"] [data-details-key="tool:t1"]')
    );
    assert.ok(modal().textContent.includes(`${KEY}SectionNeeds`));
    assert.ok(modal().textContent.includes(`${KEY}ToolCanBreak`));
    assert.ok(!modal().textContent.includes(`${KEY}ToolNotUsedUp`));
  });

  it('opens an output row, and a veiled one reads its stand-in and hint', async () => {
    const store = fakeCraftingStore({ recipes: [detailed(entries())] });
    const target = await harness.mount({ services: services(store) });
    const outputs = target.querySelector('[data-io-group="outputs"]');
    assert.equal(
      outputs.querySelectorAll('[data-details-key]').length,
      2,
      'the plain output is not a button'
    );
    await press(outputs.querySelector('[data-details-key="result:r2"]'));
    assert.ok(modal().textContent.includes(`${KEY}Undiscovered`));
    assert.ok(modal().textContent.includes('A sketch in the margin.'));
    assert.ok(
      modal().querySelector('[data-item-details-owned]') === null,
      'a veiled item states no stock'
    );
    assert.ok(modal().querySelector('[data-item-details-sheet]') === null);
  });

  it('closes when a reload drops the key, and stays open when it keeps it', async () => {
    const full = fakeCraftingStore({ recipes: [detailed(entries())] });
    const target = await harness.mount({ services: services(full) });
    await press(target.querySelector('[data-details-key="ingredient:g1:0"]'));
    assert.ok(modal());
    await harness.setProps({
      services: services(fakeCraftingStore({ recipes: [detailed(entries())] })),
    });
    assert.ok(modal(), 'a reload that keeps the key leaves it open');
    const { 'ingredient:g1:0': _dropped, ...rest } = entries();
    await harness.setProps({
      services: services(fakeCraftingStore({ recipes: [detailed(rest)] })),
    });
    assert.ok(modal() === null, 'a reload that drops the key closes it');
  });

  it('offers the Item sheet only when it resolves and is permitted, and closes the modal first', async () => {
    const render = [];
    const doc = {
      sheet: {
        render: (force) => {
          render.push({ force, open: Boolean(modal()) });
        },
      },
      testUserPermission: () => true,
    };
    Reflect.set(globalThis, 'game', { user: { id: 'u1' } });
    Reflect.set(globalThis, 'fromUuid', async () => doc);
    const withSheet = entries();
    withSheet['result:r1'].sheetUuid = 'Item.abc';
    const store = fakeCraftingStore({ recipes: [detailed(withSheet)] });
    const target = await harness.mount({ services: services(store) });
    await press(target.querySelector('[data-details-key="result:r1"]'));
    const open = modal().querySelector('[data-item-details-sheet]');
    assert.ok(open, 'the sheet button shows');
    await press(open);
    assert.deepEqual(
      render,
      [{ force: true, open: false }],
      'the modal closed, then the sheet rendered'
    );

    harness.remount();
    doc.testUserPermission = () => false;
    const second = await harness.mount({
      services: services(fakeCraftingStore({ recipes: [detailed(withSheet)] })),
    });
    await press(second.querySelector('[data-details-key="result:r1"]'));
    assert.ok(
      modal().querySelector('[data-item-details-sheet]') === null,
      'no Observer access, no button'
    );
  });

  it('opens a progressive stage that names a component, and a veiled stage reads its stand-in', async () => {
    const stages = [
      {
        id: 's1',
        name: 'Horseshoe',
        img: null,
        difficulty: 10,
        threshold: 5,
        detailsKey: 'result:r1',
      },
      {
        id: 's2',
        name: 'Unknown item',
        img: null,
        glyph: 'fa-solid fa-question',
        veiled: true,
        difficulty: 12,
        threshold: 9,
        detailsKey: 'result:r2',
      },
      { id: 's3', name: 'Plain stage', img: null, difficulty: 14, threshold: 12 },
    ];
    const staged = detailed(entries(), { modeToken: 'progressive', progressiveStages: stages });
    const store = fakeCraftingStore({ recipes: [staged], orderedProgressiveStages: stages });
    const target = await harness.mount({ services: services(store) });
    const rows = target.querySelectorAll(':scope [data-progressive-stage] [data-details-key]');
    assert.deepEqual(
      [...rows].map((row) => row.getAttribute('data-details-key')),
      ['result:r1', 'result:r2'],
      'a stage with no entry stays plain'
    );
    await press(rows[1]);
    assert.ok(modal().textContent.includes(`${KEY}Undiscovered`));
  });

  it('names a discovery in the run summary and opens its details', async () => {
    const store = fakeCraftingStore({
      recipes: [detailed(entries())],
      lastRollResult: {
        'recipe-1': {
          success: true,
          results: [],
          discoveries: [{ resultId: 'r1', componentId: 'c-shoe', hiddenName: 'Unfinished shoe' }],
        },
      },
    });
    const target = await harness.mount({ services: services(store) });
    const notice = target.querySelector('[data-crafting-discovery]');
    assert.ok(notice, 'a notice for the discovery');
    assert.ok(notice.textContent.includes(`${KEY}DiscoveredTitle`));
    assert.ok(notice.textContent.includes(`${KEY}KnewAs`));
    await press(notice.querySelector('button'));
    assert.ok(modal().textContent.includes('Horseshoe'));
  });

  it('shows no discovery until the reloaded listing unveils the entry', async () => {
    const reply = {
      'recipe-1': {
        success: true,
        results: [],
        discoveries: [{ resultId: 'r2', componentId: 'c-shoe', hiddenName: 'Unfinished shoe' }],
      },
    };
    const veiled = fakeCraftingStore({
      recipes: [detailed(entries())],
      lastRollResult: reply,
    });
    const target = await harness.mount({ services: services(veiled) });
    assert.equal(
      target.querySelectorAll(':scope [data-crafting-discovery]').length,
      0,
      'the stand-in is never shown as the discovered name'
    );
    assert.ok(!target.textContent.includes(`${KEY}DiscoveredTitle`));
    const reloaded = entries();
    reloaded['result:r2'] = entry({ kind: 'result', name: 'Silver Horseshoe', resultId: 'r2' });
    const unveiled = fakeCraftingStore({
      recipes: [detailed(reloaded)],
      lastRollResult: reply,
    });
    await harness.setProps({ services: services(unveiled) });
    const notice = target.querySelector(':scope [data-crafting-discovery]');
    assert.ok(notice, 'the notice appears once the real name arrives');
    assert.ok(notice.textContent.includes(`${KEY}DiscoveredTitle`));
  });

  it('says where a result comes from by whether the recipe rolls a check', async () => {
    const open = async (overrides) => {
      const store = fakeCraftingStore({ recipes: [detailed(entries(), overrides)] });
      const target = await harness.mount({ services: services(store) });
      await press(target.querySelector(':scope [data-details-key="result:r1"]'));
      const text = modal().textContent;
      harness.remount();
      return text;
    };
    const none = await open({});
    assert.ok(none.includes(`${KEY}FromCraft`));
    assert.ok(!none.includes(`${KEY}FromCheck`));
    const checked = await open({ check: { dc: 12, mandatory: true } });
    assert.ok(checked.includes(`${KEY}FromCheck`));
    assert.ok(!checked.includes(`${KEY}FromCraft`));
  });
});
