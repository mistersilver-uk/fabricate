import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { chipToneOf } from '../helpers/chipTone.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-shopping-list-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/ShoppingList.svelte',
});

const SHOPPING = 'FABRICATE.App.Crafting.Shopping';
const shopping = (suffix, data = {}) => rendered(`${SHOPPING}.${suffix}`, data);

const ENTRY = {
  recipeId: 'recipe-1',
  quantity: 2,
  name: 'Healing Potion',
  img: null,
  status: 'available',
};
const SECOND = {
  recipeId: 'recipe-2',
  quantity: 1,
  name: 'Fire Bomb',
  img: null,
  status: 'available',
};
const aggregate = () => ({
  ingredients: [],
  essences: [],
  tools: [],
  allSatisfied: true,
  totalRecipes: 1,
  totalQuantity: 2,
});

describe('ShoppingList recipe status', () => {
  let restoreCopy;
  before(async () => {
    await harness.setup();
    restoreCopy = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreCopy?.();
    harness.teardown();
  });
  afterEach(harness.remount);

  const statusOf = (target, index = 0) =>
    target
      .querySelectorAll(':scope .crafting-shopping-recipe')
      [index].querySelector('[data-crafting-status]');

  it('states what the recipe needs as a plain toned glyph and text', async () => {
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [
        {
          ...SECOND,
          status: 'missingMaterials',
          requirementGap: { kind: 'component', name: 'Steel Ingot', quantity: 1, almost: true },
        },
        { ...ENTRY, quantity: 1 },
      ],
    });
    const short = statusOf(target, 0);
    assert.equal(
      short.textContent.trim(),
      rendered('FABRICATE.App.Crafting.RequirementGap.NeedsComponent', {
        quantity: 1,
        name: 'Steel Ingot',
      })
    );
    assert.equal(chipToneOf(short), 'warning', 'one short is nearly there, as in the library');
    assert.equal(short.dataset.statusKind, 'near');
    assert.ok(short.classList.contains('is-plain'), 'ink only, no edge or fill');
    assert.ok(Boolean(short.querySelector('i')), 'with a glyph');
    assert.equal(
      statusOf(target, 1).textContent.trim(),
      rendered('FABRICATE.App.Crafting.RequirementGap.Craftable')
    );
    assert.equal(chipToneOf(statusOf(target, 1)), 'positive');
  });

  it('says the wording is per craft when more than one is queued', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    assert.ok(
      statusOf(target).textContent.includes(
        shopping('StatusPerCraft', {
          status: rendered('FABRICATE.App.Crafting.RequirementGap.Craftable'),
        })
      )
    );
  });

  it('states nothing for a recipe the player may not see', async () => {
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [{ ...ENTRY, redacted: true }],
    });
    assert.equal(statusOf(target), null);
  });
});
