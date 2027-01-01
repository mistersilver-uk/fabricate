/** ConsumptionPlanPanel, mounted. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { buildConsumptionPlan } from '../../src/ui/svelte/util/requirementSlots.js';
import { sharedEssenceCraftability } from '../helpers/crafting-fixtures.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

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
  'src/ui/svelte/apps/crafting/itemDetailsContext.js',
  'src/ui/presenters/itemDetailsKeys.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/apps/crafting/detail/EssenceContribution.svelte',
    // The shared eyebrow. The panel's title is a `<Kicker>` inside the
    // panel's own flex row, so omitting it HANGS this suite (# cancelled), never fails it.
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/KickerHeading.svelte',
    // Each planned item is one row.
    'src/ui/svelte/components/ListRow.svelte',
    // The shared no-state panel. The panel's nothing-planned line is an
    // `EmptyState note`, so omitting it fails this suite by name.
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/crafting/detail/IoSection.svelte',
    'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/crafting/detail/ConsumptionPlanPanel.svelte',
});

const PLAN = 'FABRICATE.App.Crafting.ConsumptionPlan';
const plan = (suffix, data = {}) => rendered(`${PLAN}.${suffix}`, data);
const HERB = 'Red Herb';
const IRON_HELD = 5;
// The two entries still to choose: the untouched choice, then the short essence's requirement.
const PENDING = () => [HERB, '3x Shadow essence'];
const OVERSHOOTS = Object.freeze([
  { essenceId: 'radiant', name: 'Radiant', amount: 2 },
  { essenceId: 'shadow', name: 'Shadow', amount: 1 },
]);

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
        have: IRON_HELD,
        satisfied: true,
      },
      {
        groupId: 'g-herb',
        name: HERB,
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

  it('states the empty case rather than an empty list', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(null) });
    // The line is an `EmptyState note`.
    assert.equal(target.querySelector('.manager-empty.is-note').textContent.trim(), plan('Empty'));
    assert.ok(!target.querySelector('[data-consumption-pending]'));
  });

  it('draws the plan on the library card, with no hand-built panel box', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    const card = target.querySelector('[data-recipe-section="consumption-plan"]');
    assert.ok(card.classList.contains('fabricate-card'), 'the section root is a Card');
    assert.ok(card.querySelector(':scope [data-consumption-row]'));
    assert.equal(
      card.querySelector(':scope .fab-kicker').textContent.trim(),
      plan('Title')
    );
  });

  it('draws the plan without a box when nested inside a card', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()), nested: true });
    const region = target.querySelector('[data-recipe-section="consumption-plan"]');
    const boxed = [region, ...region.querySelectorAll('div, section')].filter((node) =>
      node.matches('.fab-well, .fabricate-card')
    );
    assert.equal(boxed.length, 0, 'neither a card nor a well');
  });

  it('lists one row per planned item, with the quantity that item contributes', async () => {
    const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
    const rows = [...target.querySelectorAll('[data-consumption-row]')];
    assert.deepEqual(
      rows.map((row) => [
        row.querySelector('.consumption-plan-name').textContent.trim(),
        row.querySelector('.fabricate-list-row-quantity').textContent.trim(),
      ]),
      [
        ['Iron', '×2'],
        ['Duskcrystal', '×1'],
      ]
    );
  });

  it('states each overshot essence on its own line beneath the rows, in the shipped wording', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan(mixedCraftability()),
      overshoots: [...OVERSHOOTS],
    });
    const lines = [...target.querySelectorAll('[data-consumption-overshoot]')];
    assert.deepEqual(
      lines.map((line) => line.textContent.trim()),
      OVERSHOOTS.map(({ name, amount }) => plan('Overshoot', { essence: name, amount }))
    );
    assert.equal(
      target.querySelector('.consumption-plan-rows').compareDocumentPosition(lines[0]) & 4,
      4,
      'beneath the planned rows'
    );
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
    const pending = target.querySelector('[data-consumption-pending]').textContent.trim();
    assert.equal(
      pending,
      plan('StillToChoose', { items: PENDING().join(' | ') }),
      'an essence reads as its own phrase, once, and it is the SHORT requirement that is listed'
    );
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
    assert.equal(
      target.querySelector('[data-consumption-pending]').textContent.trim(),
      plan('StillToChoose', { items: 'JOINED' })
    );
    assert.deepEqual(seen[0], PENDING());
  });

  // The DEFAULT join is the load-bearing one: `formatList` is an injectable prop.
  it('joins through the active language list formatter when no prop is injected', async () => {
    const asked = [];
    const keyedFormatter = globalThis.game.i18n.getListFormatter;
    globalThis.game.i18n.getListFormatter = (options) => {
      asked.push(options);
      return { format: (names) => names.join(' ~AND~ ') };
    };
    try {
      const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
      assert.equal(
        target.querySelector('[data-consumption-pending]').textContent.trim(),
        plan('StillToChoose', { items: PENDING().join(' ~AND~ ') }),
        'the default join must be the language formatter'
      );
      assert.deepEqual(asked, [{ style: 'long', type: 'conjunction' }]);
    } finally {
      globalThis.game.i18n.getListFormatter = keyedFormatter;
    }
  });

  // Node tests (and any client whose i18n predates the helper) have no list formatter
  // to ask, so the join degrades to the platform default rather than throwing.
  it('falls back to the platform list formatter when Foundry exposes none', async () => {
    const keyedFormatter = globalThis.game.i18n.getListFormatter;
    delete globalThis.game.i18n.getListFormatter;
    try {
      const target = await harness.mount({ plan: buildConsumptionPlan(mixedCraftability()) });
      assert.equal(
        target.querySelector('[data-consumption-pending]').textContent.trim(),
        plan('StillToChoose', {
          items: new Intl.ListFormat(undefined, { style: 'long', type: 'conjunction' }).format(
            PENDING()
          ),
        })
      );
    } finally {
      globalThis.game.i18n.getListFormatter = keyedFormatter;
    }
  });

  it('flags a row whose quantity exceeds what is held', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan({
        ingredientStates: [
          { groupId: 'g-iron', name: 'Iron', need: 4, have: 1, satisfied: false },
        ],
      }),
    });
    const row = target.querySelector('[data-consumption-row]');
    assert.equal(row.querySelector('.fabricate-list-row-quantity').textContent.trim(), '×4');
    assert.ok(row.classList.contains('is-danger'), 'a short row reads as a shortfall');
    assert.equal(row.textContent.includes(plan('OwnedShort', { count: 1, missing: 3 })), true);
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

  it('renders the cost as the whole row, with no owned count and no multiplier', async () => {
    const target = await harness.mount({
      plan: buildConsumptionPlan(currencyPlanCraftability()),
    });
    const rows = [...target.querySelectorAll('[data-consumption-row]')];
    assert.equal(rows.length, 2, 'the currency cost keeps its place in the plan');

    const coin = rows[1];
    assert.equal(coin.querySelector('.consumption-plan-name').textContent.trim(), '100 gp');
    assert.ok(
      !coin.querySelector('.fabricate-list-row-detail'),
      'the placeholder owned count must not be presented as a coin balance'
    );
    assert.ok(
      !coin.querySelector('.fabricate-list-row-quantity'),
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
    assert.ok(!coin.querySelector('.fabricate-list-row-quantity'));
  });

  it('still renders owned and quantity for an ordinary item row', async () => {
    // The control: the currency branch must not strip the spans from every row.
    const target = await harness.mount({
      plan: buildConsumptionPlan(currencyPlanCraftability()),
    });
    const iron = [...target.querySelectorAll('[data-consumption-row]')][0];
    assert.equal(
      iron.querySelector('.fabricate-list-row-detail').textContent.trim(),
      plan('Owned', { count: IRON_HELD })
    );
    assert.equal(iron.querySelector('.fabricate-list-row-quantity').textContent.trim(), '×2');
  });
});
