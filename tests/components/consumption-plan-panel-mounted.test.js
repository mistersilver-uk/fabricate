/** ConsumptionPlanPanel, mounted. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { buildConsumptionPlan } from '../../src/ui/svelte/util/requirementSlots.js';
import { sharedEssenceCraftability } from '../helpers/crafting-fixtures.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installLangBackedI18n } from '../helpers/langBackedI18n.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-consumption-plan-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/util/craftingImageDefaults.js',
    'src/ui/svelte/util/craftingArtResolution.js',
    'src/ui/svelte/util/essenceIcons.js',
    'src/ui/svelte/util/foundryIconVocabulary.js',
  'src/ui/svelte/util/foundryIconCatalogue.js',
  'src/ui/svelte/util/foundryIconCatalogue.json',
  ],
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/apps/crafting/detail/EssenceContribution.svelte',
    // The shared eyebrow. The panel's title is a `<Kicker>` inside the
    // panel's own flex row, so omitting it HANGS this suite (# cancelled), never fails it.
    'src/ui/svelte/components/Kicker.svelte',
    // The shared no-state panel. The panel's nothing-planned line is an
    // `EmptyState note`, so omitting it fails this suite by name.
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
});

function mixedCraftability() {
  const shared = sharedEssenceCraftability();
  return {
    ...shared,
    ingredientStates: [
      {
        groupId: 'g-iron',
        name: 'Iron',
        img: 'icons/iron.webp',
        need: 2,
        have: 5,
        satisfied: true,
      },
      {
        groupId: 'g-herb',
        name: 'Red Herb',
        img: 'icons/herb.webp',
        need: 1,
        have: 0,
        satisfied: false,
        hasChoice: true,
        choiceCount: 2,
      },
      ...shared.ingredientStates,
    ],
  };
}

describe('ConsumptionPlanPanel mounted behavior', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('states the empty case rather than an empty list', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(null) });
    // The line is an `EmptyState note`.
    assert.match(target.querySelector('.manager-empty.is-note').textContent, /ConsumptionPlan\.Empty/);
    assert.ok(!target.querySelector('[data-consumption-pending]'));
  });

  it('draws the plan on the library card, with no hand-built panel box', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    const card = target.querySelector('[data-recipe-section="consumption-plan"]');
    assert.ok(card.classList.contains('fabricate-card'), 'the section root is a Card');
    assert.ok(card.querySelector(':scope > .consumption-plan [data-consumption-row]'));
  });

  it('draws the plan as a well when nested inside a card', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()), nested: true });
    const well = target.querySelector('[data-recipe-section="consumption-plan"]');
    assert.ok(well.classList.contains('fab-well'), 'the section root is a Well');
    assert.ok(!well.classList.contains('fabricate-card'), 'and not a card');
  });

  it('lists one row per planned item, with the quantity that item contributes', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    const rows = [...target.querySelectorAll('[data-consumption-row]')];
    assert.deepEqual(
      rows.map((row) => [
        row.querySelector('.consumption-plan-name').textContent.trim(),
        row.querySelector('.consumption-plan-qty').textContent.trim(),
      ]),
      [
        ['Iron', '×2'],
        ['Duskcrystal', '×1'],
      ]
    );
  });

  it('states each overshot essence on its own line beneath the rows, in the shipped wording', async () => {
    const restoreI18n = installLangBackedI18n(repoRoot);
    try {
      const target = await harness.mount({
        plan: buildConsumptionPlan(mixedCraftability()),
        overshoots: [
          { essenceId: 'radiant', name: 'Radiant', amount: 2 },
          { essenceId: 'shadow', name: 'Shadow', amount: 1 },
        ],
      });
      const lines = [...target.querySelectorAll('[data-consumption-overshoot]')];
      assert.deepEqual(
        lines.map((line) => line.textContent.trim()),
        ['Radiant: 2 more than required', 'Shadow: 1 more than required']
      );
      assert.equal(
        target.querySelector('.consumption-plan-rows').compareDocumentPosition(lines[0]) & 4,
        4,
        'beneath the planned rows'
      );
    } finally {
      restoreI18n();
    }
  });

  it('states no overshoot line when the caller reports none', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    assert.ok(!target.querySelector('[data-consumption-overshoot]'));
  });

  // The essence block contributes at most ONE plan entry per item key.
  it('emits a single row for a dual-essence carrier funding two requirements', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(sharedEssenceCraftability()) });
    const rows = [...target.querySelectorAll('[data-consumption-row]')];
    assert.equal(rows.length, 1);
    assert.match(rows[0].querySelector('.consumption-plan-name').textContent, /Duskcrystal/);
    const chips = [...rows[0].querySelectorAll('.essence-contribution')];
    assert.equal(chips.length, 2, 'one contribution chip per essence the unit carries');
  });

  it('names the untouched choice and the short essence on the pending line', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan(mixedCraftability()),
      formatList: (names) => names.join(' | '),
    });
    const pending = target.querySelector('[data-consumption-pending]').textContent;
    assert.match(pending, /ConsumptionPlan\.StillToChoose/);
    assert.match(pending, /Red Herb/);
    assert.match(pending, /ConsumptionPlan\.EssenceRequirement/, 'an essence gets its own sentence');
    assert.match(pending, /Shadow/, 'and it is the SHORT requirement that is listed');
    assert.ok(!/Radiant/.test(pending), 'the met requirement is not still to choose');
  });

  // A comma-and-"and" join is locale-specific.
  it('joins the pending names through the injected list formatter', async () => {
    const seen = [];
    const target = await harness.mount({
      plan: buildConsumptionPlan(mixedCraftability()),
      formatList: (names) => {
        seen.push(names);
        return 'JOINED';
      },
    });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].length, 2);
    assert.match(target.querySelector('[data-consumption-pending]').textContent, /JOINED/);
  });

  // The DEFAULT join is the load-bearing one: `formatList` is an injectable prop.
  it('joins through the active language list formatter when no prop is injected', async () => {
    const asked = [];
    globalThis.game.i18n.getListFormatter = (options) => {
      asked.push(options);
      return { format: (names) => names.join(' ~AND~ ') };
    };
    try {
      const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
      const pending = target.querySelector('[data-consumption-pending]').textContent;
      assert.match(pending, / ~AND~ /, 'the default join must be the language formatter');
      assert.deepEqual(asked, [{ style: 'long', type: 'conjunction' }]);
      assert.match(pending, /Red Herb/);
      assert.match(pending, /Shadow/);
    } finally {
      delete globalThis.game.i18n.getListFormatter;
    }
  });

  // Node tests (and any client whose i18n predates the helper) have no list formatter
  // to ask, so the join degrades to the platform default rather than throwing.
  it('falls back to the platform list formatter when Foundry exposes none', async () => {
    assert.ok(!globalThis.game.i18n.getListFormatter, 'no formatter installed for this case');
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    const pending = target.querySelector('[data-consumption-pending]').textContent;
    // Two entries, so a conjunction join must appear between them in any locale.
    assert.match(pending, /Red Herb/);
    assert.match(pending, /Shadow/);
  });

  it('flags a row whose quantity exceeds what is held', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan({
        ingredientStates: [
          { groupId: 'g-iron', name: 'Iron', need: 4, have: 1, satisfied: false },
        ],
      }),
    });
    const qty = target.querySelector('.consumption-plan-qty');
    assert.equal(qty.textContent.trim(), '×4');
    assert.ok(qty.classList.contains('is-short'));
  });
});

// A currency row states its cost in its name and reports nothing else.

function currencyPlanCraftability(overrides = {}) {
  return {
    ingredientStates: [
      { groupId: 'g-iron', name: 'Iron', img: null, need: 2, have: 5, satisfied: true },
      {
        groupId: 'g-toll',
        name: '100 gp',
        description: '100 gp',
        img: 'icons/coin.webp',
        need: 100,
        have: 0,
        satisfied: true,
        isCurrency: true,
        affordable: true,
        issue: '',
        ...overrides,
      },
    ],
  };
}

describe('ConsumptionPlanPanel currency rows', () => {
  before(harness.setup);
  after(harness.teardown);
  afterEach(harness.remount);

  it('renders the cost as the whole row, with no owned count and no multiplier', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan(currencyPlanCraftability()),
    });
    const rows = [...target.querySelectorAll('[data-consumption-row]')];
    assert.equal(rows.length, 2, 'the currency cost keeps its place in the plan');

    const coin = rows[1];
    assert.equal(coin.querySelector('.consumption-plan-name').textContent.trim(), '100 gp');
    assert.ok(
      !coin.querySelector('.consumption-plan-owned'),
      'the placeholder owned count must not be presented as a coin balance'
    );
    assert.ok(
      !coin.querySelector('.consumption-plan-qty'),
      'and the price must not be restated in coin units as a multiplier'
    );
    assert.equal(
      coin.textContent.trim(),
      '100 gp',
      `a currency row says exactly its cost and nothing else: "${coin.textContent.trim()}"`
    );
  });

  it('suppresses both spans for an unaffordable cost too', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan(
        currencyPlanCraftability({ satisfied: false, affordable: false })
      ),
    });
    const coin = [...target.querySelectorAll('[data-consumption-row]')][1];
    assert.equal(coin.textContent.trim(), '100 gp');
    assert.ok(!coin.querySelector('.consumption-plan-qty'));
  });

  it('still renders owned and quantity for an ordinary item row', async () => {
    // The control: the currency branch must not strip the spans from every row.
    const target = await harness.mount({
      plan: buildConsumptionPlan(currencyPlanCraftability()),
    });
    const iron = [...target.querySelectorAll('[data-consumption-row]')][0];
    assert.match(iron.querySelector('.consumption-plan-owned').textContent, /"count":5/);
    assert.equal(iron.querySelector('.consumption-plan-qty').textContent.trim(), '×2');
  });
});
