import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { aggregateShoppingList } from '../../src/ui/svelte/util/shoppingListAggregator.js';
import { chipGroundAlpha, themeTokens } from '../helpers/chipPaint.js';
import { chipToneOf } from '../helpers/chipTone.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  createMountedComponentHarness,
  CRAFTING_APP_RAW_MODULES,
  CRAFTING_APP_COMPILED_MODULES
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const THEMES = themeTokens(readStylesheet());

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-shopping-list-',
  rawModules: CRAFTING_APP_RAW_MODULES,
  compiledModules: CRAFTING_APP_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/crafting/ShoppingList.svelte'
});

const SHOPPING = 'FABRICATE.App.Crafting.Shopping';
const shopping = (suffix, data = {}) => rendered(`${SHOPPING}.${suffix}`, data);

function aggregate(overrides = {}) {
  return {
    ingredients: [
      {
        componentId: 'c1',
        name: 'Spring Water',
        img: 'icons/water.webp',
        description: '4x Spring Water',
        totalNeed: 4,
        have: 2,
        missing: 2,
        satisfied: false
      },
      {
        componentId: 'c2',
        name: 'Red Herb',
        img: 'icons/herb.webp',
        description: '2x Red Herb',
        totalNeed: 2,
        have: 2,
        missing: 0,
        satisfied: true
      }
    ],
    essences: [],
    tools: [],
    allSatisfied: false,
    totalRecipes: 1,
    totalQuantity: 2,
    ...overrides
  };
}

const ENTRY = { recipeId: 'recipe-1', quantity: 2, name: 'Healing Potion', img: null };

// The three summary cards are `<StatBox>`es.
function summaryCount(target, kind) {
  return target
    .querySelector(`[data-summary="${kind}"] .fab-stat-box-value`)
    .textContent.trim();
}

// The alerting state was `is-alert` on the caller's own card. It is now the primitive's `danger`
// tone, which it publishes as an attribute — `StatBox` emits no caller-supplied class, and
// `tests/stat-box-source-contract.test.js` pins the attribute as an emission for that reason.
function summaryTone(target, kind) {
  return target.querySelector(`[data-summary="${kind}"]`).getAttribute('data-stat-tone');
}

describe('ShoppingList mounted behavior', () => {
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

  it('always renders the three summary cards; empty state with no queued recipes', async () => {
    const target = await harness.mount({ aggregate: null, entries: [] });
    assert.equal(
      target.querySelectorAll('.fab-stat-box').length,
      3,
      'three summary cards always shown'
    );
    assert.ok(target.querySelector('[data-crafting-shopping-empty]'), 'empty state shown');
    assert.ok(target.querySelector('[data-shopping-entry]') === null, 'no queue entries');
    assert.equal(summaryCount(target, 'recipes'), '0');
    assert.equal(
      target.querySelector(':scope [data-crafting-shopping-empty] h3').textContent,
      shopping('Empty')
    );
    assert.equal(target.querySelector('.crafting-shopping-title').textContent, shopping('Title'));
    for (const [kind, key] of [
      ['recipes', 'PlannedRecipes'],
      ['components', 'MissingComponents'],
      ['tools', 'UnavailableTools']
    ]) {
      assert.equal(
        target.querySelector(`[data-summary="${kind}"] .fab-kicker`).textContent.trim(),
        shopping(key)
      );
    }
  });

  it('summarises the plan and lists only the missing components (owned drop out)', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });

    assert.equal(summaryCount(target, 'recipes'), '1', 'planned recipes');
    assert.equal(summaryCount(target, 'components'), '1', 'one missing component (fully-owned dropped)');
    assert.equal(summaryCount(target, 'tools'), '0');

    assert.ok(target.querySelector('[data-shopping-entry="recipe-1"]'), 'queued recipe rendered');

    const card = target.querySelector('[data-shopping-acquire-components]');
    assert.ok(card, 'acquire-components card rendered');
    const rows = card.querySelectorAll('.crafting-shopping-acquire-row');
    assert.equal(rows.length, 1, 'only the unsatisfied component appears');
    assert.ok(rows[0].querySelector(':scope > .fab-well'), 'each acquire row is a Well');
    const [water] = aggregate().ingredients;
    assert.equal(rows[0].querySelector('.crafting-shopping-acquire-name').textContent.trim(), water.name);
    const chip = rows[0].querySelector('[data-shopping-chip]');
    assert.equal(chipToneOf(chip), 'danger', 'red owned chip');
    assert.equal(
      chip.textContent.trim(),
      shopping('Owned', { have: water.have, need: water.totalNeed }),
      'chip uses the owned localization key'
    );
    assert.equal(chipGroundAlpha(chip, THEMES), 1, 'the have/need chip stands on a solid ground');
  });

  it('hides the acquire-components card when nothing is missing', async () => {
    const satisfied = aggregate({
      ingredients: [
        {
          componentId: 'c1',
          name: 'Spring Water',
          img: null,
          description: '2x Spring Water',
          totalNeed: 2,
          have: 2,
          missing: 0,
          satisfied: true
        }
      ],
      allSatisfied: true
    });
    const target = await harness.mount({ aggregate: satisfied, entries: [ENTRY] });
    assert.ok(
      target.querySelector('[data-shopping-acquire-components]') === null,
      'no components card'
    );
    assert.equal(summaryCount(target, 'components'), '0');
  });

  it('folds a missing essence into the components list with its authored icon', async () => {
    const fire = { type: 'fire', name: 'Fire', icon: 'fa-solid fa-fire', totalNeed: 2, have: 0, missing: 2, satisfied: false };
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [], essences: [fire] }),
      entries: [ENTRY]
    });
    const card = target.querySelector('[data-shopping-acquire-components]');
    assert.ok(card, 'components card rendered for the essence');
    assert.equal(card.querySelector('.crafting-shopping-acquire-name').textContent.trim(), fire.name);
    // The acquire card's essence row draws the ONE shared art tile in its glyph
    // face, so it is read by that tile's own hook rather than by a class name.
    const thumb = card.querySelector('[data-medallion="glyph"]');
    assert.ok(thumb, 'essence icon tile rendered');
    assert.match(thumb.getAttribute('style'), /width: 26px; height: 26px; --fab-medallion-glyph: 11px;/, 'the 26px rung and its 11px glyph');
    assert.ok(thumb.querySelector('i').classList.contains('fa-fire'));
    assert.equal(
      card.querySelector('[data-shopping-chip]').textContent.trim(),
      shopping('Owned', { have: fire.have, need: fire.totalNeed }),
      'have/need remains visible'
    );
    assert.equal(summaryCount(target, 'components'), '1');
  });

  it('renders first-class essence shortages as glyphs and ordinary shortages as images', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [
          {
            componentId: null,
            name: 'Aether essence',
            description: 'Aether essence',
            icon: '',
            isEssence: true,
            totalNeed: 3,
            have: 1,
            missing: 2,
            satisfied: false,
          },
          {
            componentId: 'iron',
            name: 'Iron',
            description: 'Iron',
            img: 'icons/iron.webp',
            totalNeed: 1,
            have: 0,
            missing: 1,
            satisfied: false,
          },
        ],
      }),
      entries: [ENTRY],
    });
    const rows = target.querySelectorAll('.crafting-shopping-acquire-row');
    assert.ok(rows[0].querySelector('i').classList.contains('fa-mortar-pestle'));
    assert.ok(rows[0].querySelector('img') === null);
    assert.equal(rows[1].querySelector('img').getAttribute('src'), 'icons/iron.webp');
  });

  it('lists tools to acquire vs repair and hides available ones', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        tools: [
          { componentId: 't1', name: 'Hammer', img: 'icons/hammer.webp', available: false, needsRepair: false },
          { componentId: 't2', name: 'Anvil', img: 'icons/anvil.webp', available: false, needsRepair: true },
          { componentId: 't3', name: 'Saw', img: null, available: true, needsRepair: false }
        ]
      }),
      entries: [ENTRY]
    });
    const card = target.querySelector('[data-shopping-acquire-tools]');
    assert.ok(card, 'acquire-tools card rendered');
    assert.equal(
      card.querySelectorAll('.crafting-shopping-acquire-row').length,
      2,
      'the available tool is omitted'
    );
    const toolMode = (mode) => card.querySelector(`[data-shopping-tool-mode="${mode}"]`);
    assert.equal(toolMode('acquire').textContent.trim(), shopping('Acquire'), 'missing tool → Acquire');
    assert.equal(toolMode('repair').textContent.trim(), shopping('Repair'), 'broken tool → Repair');
    assert.equal(card.querySelector('.fab-kicker').textContent.trim(), shopping('AcquireTools'));
    assert.equal(summaryCount(target, 'tools'), '2');
  });

  it('increments on left-click and decrements on right-click of a queue row', async () => {
    const inc = [];
    const dec = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [{ recipeId: 'recipe-1', quantity: 3, name: 'Healing Potion', img: null }],
      onIncrement: (id) => inc.push(id),
      onDecrement: (id) => dec.push(id)
    });

    const row = target.querySelector('[data-shopping-entry="recipe-1"]');
    row.click();
    flushSync();
    assert.deepEqual(inc, ['recipe-1'], 'left-click increments');

    row.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    flushSync();
    assert.deepEqual(dec, ['recipe-1'], 'right-click decrements');
  });

  it('invokes onRemove (not onIncrement) when a queue entry × is clicked', async () => {
    const removed = [];
    const inc = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [ENTRY],
      onRemove: (id) => removed.push(id),
      onIncrement: (id) => inc.push(id)
    });

    const remove = target.querySelector('.crafting-shopping-remove');
    assert.ok(remove.classList.contains('fabricate-icon-button'), 'the shared icon button');
    assert.equal(remove.getAttribute('aria-label'), shopping('Remove'));
    remove.click();
    flushSync();
    assert.deepEqual(removed, ['recipe-1'], 'onRemove called with the recipe id');
    assert.deepEqual(
      inc,
      [],
      'the × is a SIBLING of the activation button, not a descendant, so its click was never' +
        ' on a path to the increment handler'
    );
  });

  // The row is a `listitem` that nests a real `<button>`.
  it('nests a real activation button in the queue row rather than making the row one', async () => {
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });

    const row = target.querySelector('.crafting-shopping-entry');
    const item = row.closest('li');
    assert.ok(item, 'the queue row stays a listitem');
    assert.ok(item.querySelector(':scope > .fab-well'), 'the listitem draws its row in a Well');
    assert.ok(row.parentElement.classList.contains('fab-well'), 'the row sits directly in the Well');
    assert.equal(item.getAttribute('role'), null, 'and carries no interactive role of its own');
    assert.equal(item.getAttribute('tabindex'), null, 'nor a hand-rolled tabindex');
    assert.ok(row.closest('button') === null, 'the row is not inside a button');

    const entry = target.querySelector('[data-shopping-entry="recipe-1"]');
    assert.equal(entry.tagName, 'BUTTON', 'the actionable element is a real button');
    assert.equal(entry.getAttribute('type'), 'button', 'and never submits a form');
    assert.equal(entry.parentElement, row, 'it is a direct child of the row');
    assert.ok(
      entry.querySelector('button') === null,
      'the × must stay a SIBLING of the activation button — nesting it would be invalid HTML'
    );
    assert.equal(
      row.querySelectorAll(':scope > button').length,
      2,
      'the row holds exactly two sibling buttons: activate and remove'
    );
  });

  // The keyboard contract is now the PLATFORM's, which is the point of the change.
  it('leaves Enter/Space activation to the platform, with no hand-rolled key handler', async () => {
    const inc = [];
    const target = await harness.mount({
      aggregate: aggregate(),
      entries: [ENTRY],
      onIncrement: (id) => inc.push(id)
    });

    const entry = target.querySelector('[data-shopping-entry="recipe-1"]');
    entry.focus();
    assert.ok(
      target.ownerDocument.activeElement === entry,
      'the button is focusable with no tabindex of its own'
    );

    for (const key of ['Enter', ' ']) {
      entry.dispatchEvent(
        new globalThis.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
      flushSync();
    }
    assert.deepEqual(
      inc,
      [],
      'no listener of ours answers a keydown — activation is the UA\'s job now, and it' +
        ' delivers it as the click asserted next'
    );

    entry.click();
    flushSync();
    assert.deepEqual(inc, ['recipe-1'], 'the activation click the UA synthesises increments');
  });

  // The reset that keeps the nested button from drawing Foundry's own button chrome inside
  // the row, plus the ring suppression that stops it painting a SECOND concentric focus ring
  // over the row's border. No smoke frame reaches `:focus-visible`, so nothing photographic
  // can catch the latter regressing.
  it('resets Foundry button chrome on the entry button and suppresses its own focus ring', () => {
    const source = readFileSync(
      resolve(repoRoot, 'src/ui/svelte/apps/crafting/ShoppingList.svelte'),
      'utf8'
    );
    const block = source.match(/\.crafting-shopping-entry-main\s*{([^}]*)}/)?.[1];
    assert.ok(block, 'the entry button must declare its own reset block');
    for (const declaration of [
      'background: transparent',
      'border: 0',
      'text-align: left',
      'font-size: inherit',
      'height: auto',
      'min-height:',
      'flex: 1 1 auto',
      'min-width: 0'
    ]) {
      assert.ok(
        block.includes(declaration),
        `the entry button must reset "${declaration}" against Foundry's global button rule`
      );
    }

    assert.match(
      source,
      /\.crafting-shopping-entry-main:focus-visible\s*{\s*outline:\s*none;\s*}/,
      'the button must suppress its own ring — the ROW draws it, via the :has() rule'
    );
    assert.match(
      source,
      /\.crafting-shopping-entry:has\(\.crafting-shopping-entry-main:focus-visible\)/,
      'the row draws the focus ring for the button it contains'
    );
  });
});

// A currency row states its verdict, never a ratio.

const CURRENCY_ENTRY = Object.freeze({
  key: 'cur:100 gp',
  componentId: null,
  itemUuid: null,
  name: '100 gp',
  img: 'icons/commodities/currency/coin-embossed-cobalt.webp',
  description: '100 gp',
  isEssence: false,
  isCurrency: true,
  affordable: false,
  affordabilityChecked: true,
  costRepeats: 1,
  issue: '',
  totalNeed: 100,
  have: 0,
  missing: 0,
  satisfied: false
});

const CURRENCY_REASON =
  'Currency configuration is invalid: Currency unit "Gold" is missing an actor data path.';

function chipIn(target) {
  return target.querySelector('.crafting-shopping-acquire-row [data-shopping-chip]');
}

describe('ShoppingList currency rows', () => {
  let restoreI18n = () => {};

  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(harness.remount);

  it('states the verdict on a currency row and reports neither balance nor price', async () => {
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [CURRENCY_ENTRY] }),
      entries: [ENTRY]
    });

    const row = target.querySelector('.crafting-shopping-acquire-row');
    assert.ok(Boolean(row), 'an unaffordable cost still belongs on the acquire list');
    assert.equal(
      row.querySelector('.crafting-shopping-acquire-name').textContent.trim(),
      CURRENCY_ENTRY.name,
      'the row NAME is the whole statement of the cost'
    );

    // Asserted on the CHIP ITSELF before any marker attribute.
    const chip = chipIn(target);
    assert.ok(Boolean(chip), 'the row still carries a chip');
    assert.equal(chip.textContent.trim(), shopping('CurrencyShort'), 'the shipped copy, read by key');
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency');
    assert.equal(chipToneOf(chip), 'danger', 'a real shortfall is a danger chip');
    assert.ok(!row.querySelector('[data-shopping-chip="ratio"]'), 'and never the ratio chip');
  });

  it('drops an affordable cost from the acquire list entirely', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, affordable: true, satisfied: true }],
        allSatisfied: true
      }),
      entries: [ENTRY]
    });
    assert.ok(
      !target.querySelector('[data-shopping-acquire-components]'),
      'a cost the player can pay is not something to go shopping for'
    );
    assert.equal(summaryCount(target, 'components'), '0');
  });

  it('still renders the have/need ratio chip for an ordinary component', async () => {
    // The control: the currency branch must not swallow the ordinary chip.
    const target = await harness.mount({ aggregate: aggregate(), entries: [ENTRY] });
    const chip = chipIn(target);
    const [water] = aggregate().ingredients;
    assert.equal(
      chip.textContent.trim(),
      shopping('Owned', { have: water.have, need: water.totalNeed }),
      'a component row keeps its ratio'
    );
    assert.equal(chip.getAttribute('data-shopping-chip'), 'ratio');
    assert.equal(chipToneOf(chip), 'danger');
  });

  // A cost refused for a configuration reason. `RecipeManager` populates `issue` and the rail
  // consumes it, so the aggregate entry carries it: a player carrying 1000 gp against a cleared
  // `gp` actorPath must not read "100 gp — Can't afford" in red.

  it('names a configuration refusal as setup, in the warning tone, not as a shortfall', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, issue: CURRENCY_REASON }]
      }),
      entries: [ENTRY]
    });

    const chip = chipIn(target);
    assert.equal(chip.textContent.trim(), shopping('CurrencyUnavailable'));
    assert.equal(
      chipToneOf(chip),
      'warning',
      'the world is misconfigured — that is not the player\'s fault, so it is not danger'
    );
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency-unavailable');
    assert.equal(chip.getAttribute('title'), CURRENCY_REASON, 'hovering names the reason');
  });

  it('keeps a configuration refusal out of the red missing-components count', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [{ ...CURRENCY_ENTRY, issue: CURRENCY_REASON }]
      }),
      entries: [ENTRY]
    });

    assert.ok(
      target.querySelector('[data-shopping-acquire-components]'),
      'the requirement stays VISIBLE — it is unresolved and the player must learn that'
    );
    assert.equal(
      summaryCount(target, 'components'),
      '0',
      'but nothing the player can buy clears a GM setup problem, so it is not their debt'
    );
    assert.equal(
      summaryTone(target, 'components'),
      'default',
      'and it must not redden the card that means "go and acquire these"'
    );
  });

  // A verdict that does not reach the aggregate.

  it('states how many times an unchecked cost recurs, with no verdict and no danger tone', async () => {
    const target = await harness.mount({
      aggregate: aggregate({
        ingredients: [
          {
            ...CURRENCY_ENTRY,
            affordable: true,
            affordabilityChecked: false,
            costRepeats: 5,
            totalNeed: 500
          }
        ]
      }),
      entries: [ENTRY]
    });

    const chip = chipIn(target);
    assert.equal(
      chip.textContent.trim(),
      shopping('CurrencyRepeats', { count: 5 }),
      'the row states the repeat, not a verdict'
    );
    assert.equal(chipToneOf(chip), 'neutral');
    assert.equal(chip.getAttribute('data-shopping-chip'), 'currency-unchecked');
    assert.equal(
      chip.getAttribute('title'),
      shopping('CurrencyRepeatsHint', { count: 5 }),
      'and the hover says exactly what was and was not checked'
    );
    assert.equal(
      summaryCount(target, 'components'),
      '0',
      'an unanswered question is not a measured shortfall'
    );
  });

  it('counts a CHECKED currency shortfall toward the missing-components card', async () => {
    // The control for the two exclusions above: a real, measured shortfall still counts.
    const target = await harness.mount({
      aggregate: aggregate({ ingredients: [CURRENCY_ENTRY] }),
      entries: [ENTRY]
    });
    assert.equal(summaryCount(target, 'components'), '1');
    assert.equal(summaryTone(target, 'components'), 'danger');
  });

  // The `{#each}` key.

  it('renders two same-description entries of different kinds without a duplicate key', async () => {
    const nameless = { description: 'Unknown ingredient', need: 4, have: 0, satisfied: false };
    const coin = {
      description: 'Unknown ingredient',
      name: 'Unknown ingredient',
      need: 100,
      have: 0,
      isCurrency: true,
      affordable: false,
      satisfied: false,
      issue: ''
    };
    const built = aggregateShoppingList(
      [{ recipeId: 'r-1', quantity: 1 }],
      {
        getRecipe: (id) => ({ id, name: 'Ambiguous Recipe' }),
        evaluateCraftability: () => ({
          ingredientStates: [coin, nameless],
          essenceStates: [],
          toolStates: []
        })
      },
      [{ id: 'a', items: [] }]
    );

    assert.equal(built.ingredients.length, 2, 'the aggregation split them; check the fixture');

    const target = await harness.mount({ aggregate: built, entries: [ENTRY] });
    const rows = target.querySelectorAll('.crafting-shopping-acquire-row');
    assert.equal(rows.length, 2, 'both rows render, and mounting did not throw');
    assert.deepEqual(
      [...rows].map((row) => row.querySelector('[data-shopping-chip]').getAttribute('data-shopping-chip')),
      ['currency', 'ratio'],
      'each row keeps its own kind of chip'
    );
  });

  it('still renders a hand-built aggregate that carries no keys at all', async () => {
    // The positional fallback. It is not a second identity rule.
    const target = await harness.mount({
      aggregate: {
        ingredients: [
          { name: 'Iron', description: 'Iron', totalNeed: 2, have: 0, missing: 2, satisfied: false },
          { name: 'Iron', description: 'Iron', totalNeed: 3, have: 0, missing: 3, satisfied: false }
        ],
        essences: [
          { type: 'Iron', name: 'Iron', totalNeed: 1, have: 0, missing: 1, satisfied: false }
        ],
        tools: [],
        allSatisfied: false,
        totalRecipes: 1,
        totalQuantity: 1
      },
      entries: [ENTRY]
    });
    assert.equal(target.querySelectorAll('.crafting-shopping-acquire-row').length, 3);
  });

  /** The planner's empty state is a panel, not a one-line note. */
  it('draws the empty planner as the shared panel inside a caller-owned fill wrapper', async () => {
    const target = await harness.mount({ aggregate: aggregate({ ingredients: [], essences: [], tools: [] }), entries: [] });

    const wrapper = target.querySelector('[data-crafting-shopping-empty]');
    assert.ok(Boolean(wrapper), 'the hook stays on the wrapper, the box it has always sat on');
    assert.equal(
      wrapper.getAttribute('data-crafting-shopping-empty'),
      '',
      'so it keeps rendering bare rather than the `="true"` `EmptyState` coerces a bare hook to'
    );
    const panel = wrapper.querySelector('.manager-empty');
    assert.ok(Boolean(panel), 'and the panel inside it is the shared primitive');
    assert.ok(
      !panel.classList.contains('is-note'),
      'the FULL panel, not the released one: `note` declares `place-items: start` and ' +
        '`text-align: left` on itself, so a caller cannot restore this pane`s centring'
    );
    assert.ok(
      Boolean(panel.querySelector('i.fa-cart-shopping')),
      'and the cart glyph is the panel`s own tile now rather than a bare 24px mark beside the line'
    );
    // THE PANEL FORM TAKES `title` AND THE `note` FORM DOES NOT.
    assert.ok(
      Boolean(panel.querySelector('h3')),
      'the panel heads with one <h3>, the same single heading the inventory inspector`s pane adds'
    );
  });

  it('draws all three card titles as the shared eyebrow', async () => {
    // A fixture with TOOLS, because the third card only renders when one is unavailable.
    const target = await harness.mount({
      aggregate: aggregate({
        tools: [{ toolId: 't1', name: 'Alembic', img: 'icons/tool.webp', available: false }],
      }),
      entries: [ENTRY],
    });

    const cards = [...target.querySelectorAll('.crafting-shopping-card')];
    assert.ok(cards.every((card) => card.matches('section.fabricate-card')));
    assert.ok(target.querySelector('.crafting-shopping-clear.fabricate-button.is-ghost'));
    const kickers = [...target.querySelectorAll('.crafting-shopping-card .fab-kicker')];
    assert.equal(
      kickers.length,
      3,
      'the queue, the components and the tools card each head with one — three copies of one ' +
        'rule is the drift this component exists to end'
    );
    assert.ok(
      kickers.every((kicker) => kicker.tagName.toLowerCase() === 'p'),
      'each keeps its `<p>` host, which is in the primitive`s own host set, so no heading is ' +
        'inserted into the player app`s outline'
    );
    assert.ok(
      !target.querySelector('.crafting-shopping-card-title'),
      'and the deleted rule takes its class with it rather than leaving one that paints nothing'
    );
  });
});
