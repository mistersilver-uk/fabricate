/**
 * The Core Downtime preview draws two container levels: a card on the page and a well inside the
 * hero card, with its board rows as list rows, and every hook the panel and its strip publish stays.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const PREVIEW = 'src/ui/svelte/apps/manager/downtime/WorldDowntimePreview.svelte';
const BOARD_ROWS = 'src/ui/svelte/apps/manager/downtime/WorldDowntimeBoardRows.svelte';
const CONTAINER = '.fabricate-card, .fab-well';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-downtime-preview-structure-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/premiumIconsAdModel.js',
    'src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js',
    'src/ui/svelte/apps/manager/downtime/releasePointerFocus.js',
    'src/ui/managerExtensions.js',
    'src/ui/extensionRegistry.js',
    'src/ui/navTabBadgeStore.js',
    'src/config/hooks.js',
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    ...[
      'Button',
      'Chip',
      'ChipFrame',
      'FillBar',
      'InspectorCard',
      'Kicker',
      'ListRow',
      'Medallion',
      'Meter',
      'StatusToggle',
      'Well',
      'WorldClockChip',
    ].map(component),
    BOARD_ROWS,
    PREVIEW,
  ],
  componentPath: PREVIEW,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const lang = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));

/** One shipped row string, so a test names the slot and never the sentence. */
const copy = (tab, row, field) =>
  field
    .split('.')
    .reduce(
      (node, key) => node[key],
      lang.FABRICATE.Admin.Manager.World.Downtime.Preview[tab].Rows[row]
    );

/** Mount a tab with the shipped English, so a landmark's words are the words the GM reads. */
async function mountShipped(props) {
  const localize = globalThis.game.i18n.localize;
  globalThis.game.i18n.localize = (key) =>
    key.split('.').reduce((node, part) => node?.[part], lang) ?? key;
  try {
    return await harness.mount(props);
  } finally {
    globalThis.game.i18n.localize = localize;
  }
}

/** Every slot of every tab as [glyph, tint], rows then benefits, the design's own assignment. */
const SLOTS = {
  tracking: {
    rows: [
      ['fa-hat-wizard', 'tag'],
      ['fa-house-chimney', 'ember'],
      ['fa-hand-pointer', 'warning'],
    ],
    features: [
      ['fa-bell', 'accent'],
      ['fa-calendar-check', 'info'],
      ['fa-people-group', 'vitality'],
      ['fa-hand-holding', 'warning'],
    ],
  },
  activities: {
    rows: [
      ['fa-dumbbell', 'ember'],
      ['fa-book-open', 'tag'],
      ['fa-house-chimney', 'vitality'],
    ],
    features: [
      ['fa-bullseye', 'accent'],
      ['fa-file-signature', 'info'],
      ['fa-dice-d20', 'warning'],
      ['fa-gift', 'vitality'],
    ],
  },
  boards: {
    rows: [
      ['fa-clipboard-list', 'ember'],
      ['fa-user-tie', 'tag'],
      ['fa-user-secret', 'warning'],
    ],
    features: [
      ['fa-magnifying-glass', 'accent'],
      ['fa-map-location-dot', 'info'],
      ['fa-user-lock', 'warning'],
      ['fa-mask', 'vitality'],
    ],
  },
  factions: {
    rows: [
      ['fa-sun', 'tag'],
      ['fa-paw', 'ember'],
      ['fa-leaf', 'vitality'],
    ],
    features: [
      ['fa-users-viewfinder', 'accent'],
      ['fa-ranking-star', 'info'],
      ['fa-arrow-trend-up', 'vitality'],
      ['fa-inbox', 'warning'],
    ],
  },
  settings: {
    rows: [
      ['fa-calendar-days', 'accent'],
      ['fa-coins', 'info'],
      ['fa-sitemap', 'warning'],
    ],
    features: [
      ['fa-clock', 'accent'],
      ['fa-hand-pointer', 'info'],
      ['fa-scale-balanced', 'warning'],
      ['fa-folder-tree', 'vitality'],
    ],
  },
};

describe('the Core Downtime preview draws two container levels', () => {
  it('lays the hero as a card, its board as a well and each row as a list row', async () => {
    const root = await harness.mount({ tabId: 'tracking' });
    const hero = root.querySelector('.downtime-hero');
    assert.ok(hero.classList.contains('fabricate-card'), 'the hero is the shared card');
    assert.ok(!hero.parentElement.closest(CONTAINER), 'the hero card sits on the page');

    const board = hero.querySelector('.downtime-board');
    assert.ok(board.classList.contains('fab-well'), 'the board is the well inside the card');
    assert.equal(board.getAttribute('role'), 'group');
    assert.ok(Boolean(board.getAttribute('aria-label')), 'the board group keeps its name');
    assert.ok(!board.querySelector(CONTAINER), 'a well holds no container');

    const rows = [...board.querySelectorAll('[data-downtime-board-row]')];
    assert.equal(rows.length, 3);
    assert.ok(
      rows.every((row) => row.classList.contains('fabricate-list-row')),
      'every board row is a list row'
    );
    assert.ok(
      rows.every((row) => row.classList.contains('is-body-fill')),
      'each row fills its body, so trailing figures keep the first flex line'
    );
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-downtime-board-row')),
      ['tag', 'ember', 'warning'],
      'each row keeps its tint hook'
    );
  });

  it('draws the Tracking board as the prototype does: a status pill top right and progress bars beneath', async () => {
    const root = await mountShipped({ tabId: 'tracking' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    assert.ok(
      rows.every((row) => !row.querySelector('.fabricate-list-row-quantity')),
      'a character row carries no count beside its status'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll('[role="meter"]').length),
      [2, 1, 1],
      'each character row draws one progress bar per piece of work'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('.fabricate-list-row-trailing').textContent.trim()),
      [1, 2, 3].map((row) => copy('Tracking', row, 'Value')),
      'each row ends in its status at the top right'
    );
    assert.equal(
      rows[0].querySelectorAll(':scope .downtime-bar .manager-chip').length,
      1,
      "a group project carries the GROUP chip and a character's own work does not"
    );
    assert.ok(Boolean(root.querySelector('[data-world-clock]')), 'the board shows the world clock');
    assert.ok(
      !root.querySelector(':scope .downtime-board [role="meter"]:not(.fab-meter)'),
      'every bar is the shared meter'
    );
  });

  it('draws the Activities board as library rows with a category, a summary and a status', async () => {
    const root = await mountShipped({ tabId: 'activities' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    assert.deepEqual(
      rows.map((row) => row.querySelector('.fabricate-list-row-trailing').textContent.trim()),
      [1, 2, 3].map((row) => copy('Activities', row, 'Value'))
    );
    assert.ok(
      rows.every((row) => row.querySelector('.fabricate-list-row-badges')),
      'each row names its category beside the title'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll(':scope .fabricate-list-row-badges > *').length),
      [1, 1, 2],
      'only the group project carries the second chip'
    );
  });

  it('draws the Boards board as boards and people with their visibility', async () => {
    const root = await mountShipped({ tabId: 'boards' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    assert.deepEqual(
      rows.map((row) => row.querySelector('.fabricate-list-row-trailing').textContent.trim()),
      [1, 2, 3].map((row) => copy('Boards', row, 'Value'))
    );
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll(':scope .fabricate-list-row-badges > *').length),
      [1, 1, 2],
      'the undisclosed patron also carries its hidden-name chip'
    );
  });

  it('draws the Factions board as standing figures on a tier ladder with claims', async () => {
    const root = await mountShipped({ tabId: 'factions' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    assert.deepEqual(
      rows.map((row) => row.querySelector('.fabricate-list-row-quantity').textContent.trim()),
      ['+34', '+12', '-28']
    );
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll('[role="meter"]').length),
      [1, 1, 1],
      'every faction draws its ladder, a standing below zero included'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll(':scope .downtime-faction-chips > *').length),
      [1, 2, 1],
      'only the faction with a reward waiting carries the claim chip'
    );
    assert.ok(rows[2].classList.contains('is-danger'), 'a negative standing reads as danger');
  });

  it('does not park focus on the panel when plain copy is clicked, so Escape still closes the app', async () => {
    const root = await mountShipped({ tabId: 'tracking' });
    const panel = root.querySelector('[data-downtime-panel="tracking"]');
    panel.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    panel.focus();
    assert.ok(document.activeElement !== panel, 'a press on the copy leaves the panel unfocused');
    // The release ends the press, however late a busy page runs its timers.
    panel.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    panel.focus();
    assert.ok(document.activeElement === panel, 'recovery can still focus the panel in code');
    panel.blur();
    panel.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 5));
    panel.focus();
    assert.ok(document.activeElement === panel, 'a release outside the window ends the press too');
  });

  it('sells the rewards at each reputation tier, narrative and material alike', async () => {
    const root = await mountShipped({ tabId: 'factions' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    const kinds = (row) =>
      [...row.querySelectorAll('[data-downtime-reward]')].map(
        (chip) => chip.dataset.downtimeReward
      );
    assert.deepEqual(kinds(rows[0]), ['recipe', 'coin']);
    assert.deepEqual(kinds(rows[1]), ['recipe', 'story']);
    assert.deepEqual(
      kinds(rows[2]),
      ['story', 'item'],
      'a standing lost still shows what it forfeits'
    );
    const all = rows.flatMap(kinds);
    for (const kind of ['story', 'recipe', 'item', 'coin']) {
      assert.ok(all.includes(kind), `the board shows a ${kind} reward`);
    }
    assert.deepEqual(
      [...rows[0].querySelectorAll('[data-downtime-reward]')].map((item) =>
        item.textContent.trim()
      ),
      [1, 2].map((reward) => copy('Factions', 1, `Rewards.${reward}.Label`)),
      'each reward is a line under the next rank'
    );
    assert.deepEqual(
      rows.map((row) => row.querySelector('.downtime-next-rank').textContent.trim()),
      [1, 2, 3].map((row) => copy('Factions', row, 'NextRank')),
      'the next rank is the subheading over its rewards'
    );
    assert.ok(
      rows.every((row) => !row.querySelector(':scope .downtime-rewards .manager-chip')),
      'rewards are plain lines, not chips'
    );
  });

  it('draws the Settings board as switches and a limit, not as a list of facts', async () => {
    const root = await mountShipped({ tabId: 'settings' });
    const rows = [...root.querySelectorAll('[data-downtime-board-row]')];
    assert.deepEqual(
      rows.map((row) => row.querySelectorAll('.fabricate-toggle.is-on[role="img"]').length),
      [1, 1, 0],
      'the two rules that are on draw an on switch'
    );
    assert.equal(
      rows[2].querySelector('.fabricate-list-row-trailing').textContent.trim(),
      copy('Settings', 3, 'Value')
    );
    assert.ok(
      rows.every((row) => !row.querySelector('button, input, a')),
      'the preview offers no control that does nothing'
    );
  });

  it('lays each benefit as a card on the page', async () => {
    const root = await mountShipped({ tabId: 'tracking' });
    const cards = [...root.querySelector('.downtime-feature-grid').children];
    assert.equal(cards.length, 4);
    assert.ok(cards.every((card) => card.classList.contains('fabricate-card')));
    assert.ok(
      cards.every((card) => !card.parentElement.closest(CONTAINER)),
      'no benefit card sits in another container'
    );
    assert.ok(
      cards.every((card) => !card.querySelector(CONTAINER)),
      'no benefit card holds another container'
    );
  });

  it('draws the boards tab as three rows and four benefits behind its own panel hook', async () => {
    const root = await mountShipped({ tabId: 'boards', labelledBy: 'rail-label-boards' });
    const panel = root.querySelector('.downtime-preview');
    assert.equal(panel.getAttribute('data-downtime-panel'), 'boards');
    assert.equal(panel.getAttribute('aria-labelledby'), 'rail-label-boards');
    assert.equal(panel.querySelectorAll('[data-downtime-board-row]').length, 3);
    assert.equal(root.querySelector('.downtime-feature-grid').children.length, 4);
    assert.ok(
      Boolean(root.querySelector('.downtime-board-icon').querySelector('.fa-thumbtack')),
      'the board header carries the boards tab glyph'
    );
  });

  it('draws every slot of every tab with its glyph and tint', async () => {
    for (const [tabId, expected] of Object.entries(SLOTS)) {
      const root = await harness.mount({ tabId });
      const rows = [...root.querySelectorAll('[data-downtime-board-row]')].map((row) => [
        row.querySelector('.fab-medallion').querySelector('i').classList.item(1),
        row.getAttribute('data-downtime-board-row'),
      ]);
      assert.deepEqual(rows, expected.rows, `${tabId} rows`);
      const features = [...root.querySelectorAll('.downtime-feature-icon')].map((tile) => [
        tile.querySelector('i').classList.item(1),
        [...tile.classList].find((name) => name.startsWith('is-tint-')).slice('is-tint-'.length),
      ]);
      assert.deepEqual(features, expected.features, `${tabId} benefits`);
      harness.remount();
    }
  });

  it('keys each row on its slot, so identical copy never collapses a row', async () => {
    const localize = globalThis.game.i18n.localize;
    globalThis.game.i18n.localize = () => 'Same words';
    try {
      const root = await harness.mount({ tabId: 'boards' });
      assert.equal(root.querySelectorAll('[data-downtime-board-row]').length, 3);
      assert.equal(root.querySelector('.downtime-feature-grid').children.length, 4);
    } finally {
      globalThis.game.i18n.localize = localize;
    }
  });

  it('draws the call to action as the shared button, keeping its class and link', async () => {
    const root = await harness.mount({ tabId: 'tracking' });
    const cta = root.querySelector('a.downtime-cta');
    assert.ok(cta.classList.contains('fabricate-button'), 'the call to action is the button');
    assert.ok(cta.classList.contains('is-urgent-action'));
    assert.ok(cta.href.startsWith('https://'));
    assert.equal(cta.getAttribute('target'), '_blank');
    assert.equal(cta.getAttribute('rel'), 'noopener noreferrer');
    assert.ok(Boolean(cta.querySelector('.fa-crown')), 'the urgent verb carries its glyph');
  });

  it('keeps the panel and note hooks a companion stylesheet or test reads', async () => {
    const root = await harness.mount({ tabId: 'factions', labelledBy: 'rail-label-factions' });
    const panel = root.querySelector('.downtime-preview');
    assert.equal(
      panel.getAttribute('role'),
      'region',
      'no tablist exists, so it is a named region'
    );
    assert.equal(panel.id, 'world-downtime-panel-factions');
    assert.equal(panel.getAttribute('aria-labelledby'), 'rail-label-factions');
    assert.equal(panel.getAttribute('data-downtime-panel'), 'factions');
    for (const hook of [
      '[data-downtime-cta-note]',
      '[data-downtime-board-subtitle]',
      '[data-downtime-benefits-note]',
      '.downtime-hero-copy h2',
      '.downtime-preview-note',
    ]) {
      assert.ok(Boolean(panel.querySelector(hook)), `${hook} stays on the panel`);
    }
  });
});
