/**
 * The player result box draws one award chip per item the craft created, read from the
 * engine's `results` documents: the item's name, its art and the quantity it holds. A failed
 * roll that awarded nothing draws none.
 */
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';
import { fileURLToPath } from 'node:url';

import { executedCheck, shippedLocalize } from '../helpers/checkEvidenceFixtures.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  CHECK_EVIDENCE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MEDALLION = 'src/ui/svelte/components/Medallion.svelte';
const INSPECTOR_CARD = 'src/ui/svelte/components/InspectorCard.svelte';
const FACT_ROW = 'src/ui/svelte/components/FactRow.svelte';
const TILES = 'src/ui/svelte/components/DiceTiles.svelte';
const EVIDENCE = 'src/ui/svelte/apps/crafting/detail/CheckEvidenceRows.svelte';
const CHIP = 'src/ui/svelte/components/Chip.svelte';
const CHIP_FRAME = 'src/ui/svelte/components/ChipFrame.svelte';
const AWARD_PILL = 'src/ui/svelte/apps/crafting/detail/AwardPill.svelte';
const DETAILS_BUTTON = 'src/ui/svelte/components/DetailsButton.svelte';
const RESULT_BOX = 'src/ui/svelte/apps/crafting/detail/RollResultBox.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...CHECK_EVIDENCE_RAW_MODULES,
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/apps/crafting/itemDetailsContext.js',
    'src/ui/presenters/itemDetailsKeys.js',
  ],
  rootClass: 'fabricate fabricate-app',
  tmpPrefix: 'fabricate-roll-result-award-chips-',
  compiledModules: [
    MEDALLION,
    INSPECTOR_CARD,
    FACT_ROW,
    TILES,
    EVIDENCE,
    CHIP,
    CHIP_FRAME,
    AWARD_PILL,
    DETAILS_BUTTON,
    RESULT_BOX,
  ],
  componentPath: RESULT_BOX,
});

/** A created Item document as `CraftingEngine` returns it: a stack quantity under `system`. */
const createdItem = (name, quantity) => ({
  name,
  img: 'icons/svg/item-bag.svg',
  system: { quantity },
});

/** The result the engine's craft returns for a success that created `items`. */
const successResult = (items) => ({
  success: true,
  results: items,
  message: 'Successfully crafted Salve',
});

const chipsOf = (root) => [...root.querySelectorAll('[data-award-kind]')];

/** The count a chip draws beside its name, with the multiplication sign stripped. */
const quantityOf = (chip) =>
  Number(chip.querySelector('.crafting-roll-award-qty').textContent.replaceAll(/\D/gu, ''));

describe('RollResultBox award chips', () => {
  before(async () => {
    await harness.setup();
    globalThis.game.i18n.localize = shippedLocalize;
  });
  after(harness.teardown);
  afterEach(harness.remount);

  it('draws one chip per created item, carrying the quantity it holds', async () => {
    const root = await harness.mount({
      result: successResult([createdItem('Healing Salve', 3), createdItem('Clean Bandage', 1)]),
    });
    const chips = chipsOf(root);
    assert.equal(chips.length, 2, 'one chip per created item');
    assert.equal(chips[0].title, 'Healing Salve', 'the chip names the created item');
    assert.equal(chips[1].title, 'Clean Bandage');
    assert.ok(Boolean(chips[0].querySelector('.crafting-roll-award-qty')), 'the chip draws it');
    assert.equal(quantityOf(chips[0]), 3, 'the stack quantity');
    assert.ok(Boolean(chips[0].querySelector('[data-medallion]')), 'the chip draws the item art');
  });

  it('states what this craft awarded, not the stack it now sits in', async () => {
    // A second craft of a one-item recipe: the Item's stack holds 2, the craft gave 1.
    const stacked = { ...createdItem('Healing Salve', 2), uuid: 'Actor.a.Item.salve' };
    const root = await harness.mount({
      result: {
        ...successResult([stacked]),
        createdResultAwards: [{ itemUuid: 'Actor.a.Item.salve', quantity: 1 }],
      },
    });
    assert.equal(quantityOf(chipsOf(root)[0]), 1, 'the craft gave one');
  });

  it('reads an unstacked created item as one unit', async () => {
    const root = await harness.mount({
      result: successResult([{ name: 'Rusted Key', img: null }]),
    });
    const chips = chipsOf(root);
    assert.equal(chips.length, 1);
    assert.equal(quantityOf(chips[0]), 1, 'one unit');
  });

  it('draws no chip for a failed roll that created nothing', async () => {
    const root = await harness.mount({
      result: { success: false, results: null, message: 'The roll failed.' },
    });
    assert.ok(
      Boolean(root.querySelector('[data-recipe-section="roll-result"]')),
      'the box renders'
    );
    assert.equal(chipsOf(root).length, 0, 'no award chips');
    assert.ok(!root.querySelector('.crafting-roll-awards'), 'no award list at all');
  });

  it('draws the item a failed craft still produced, with no failure sentence', async () => {
    const root = await harness.mount({
      result: { success: false, results: [createdItem('Slag', 1)], check: executedCheck() },
    });
    const chips = chipsOf(root);
    assert.equal(chips.length, 1, 'one chip for the produced item');
    assert.equal(chips[0].title, 'Slag');
    assert.ok(!root.querySelector('[data-roll-summary]'), 'no summary sentence beside an award');
  });

  it('draws what the craft paid after its items, and no credit of nothing', async () => {
    const credit = {
      resultId: 'tip',
      unit: 'gp',
      amount: 5,
      label: 'Patron’s tip',
      unitName: 'gp',
    };
    const root = await harness.mount({
      result: {
        ...successResult([createdItem('Longsword', 1)]),
        currencyCredits: [credit, { ...credit, amount: 0, label: 'Nothing' }],
        knowledgeGrants: [
          { resultId: 'lore', recipeId: 'r', recipeName: 'Salve', outcome: 'granted' },
        ],
      },
    });
    const drawn = chipsOf(root).map((chip) => [chip.dataset.awardKind, chip.title]);
    assert.deepEqual(drawn, [
      ['component', 'Longsword'],
      ['currency', 'Patron’s tip'],
      ['knowledge', 'Salve'],
    ]);
    const amount = chipsOf(root)[1].querySelector('.crafting-roll-award-qty').textContent;
    assert.equal(amount, '5 gp');
  });

  it('says nothing was produced only when a failed craft also paid nothing', async () => {
    const failed = { success: false, results: null, check: executedCheck() };
    const summary = (root) => root.querySelector('[data-roll-summary]') !== null;
    assert.equal(summary(await harness.mount({ result: failed })), true);
    await harness.remount();
    const currencyCredits = [{ resultId: 'tip', unit: 'gp', amount: 1 }];
    assert.equal(summary(await harness.mount({ result: { ...failed, currencyCredits } })), false);
  });

  it('reads the quantity from the configured stack-quantity path', async (t) => {
    const quantity = await harness.loadRawModule('src/systems/itemStackQuantity.js');
    quantity.configureItemStackQuantityPath('system.stock');
    t.after(() => quantity.resetItemStackQuantityPath());
    const item = { name: 'Salve', img: null, system: { quantity: 9, stock: 4 } };
    const root = await harness.mount({ result: successResult([item]) });
    assert.equal(quantityOf(chipsOf(root)[0]), 4, 'the configured leaf, not the default one');
  });
});
