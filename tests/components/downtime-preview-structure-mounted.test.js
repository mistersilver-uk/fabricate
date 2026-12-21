/**
 * The Core Downtime preview draws two container levels: a card on the page and a well inside the
 * hero card, with its board rows as list rows, and every hook the panel and its strip publish stays.
 */
import assert from 'node:assert/strict';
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
const CONTAINER = '.fabricate-card, .fab-well';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-downtime-preview-structure-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/apps/manager/premiumIconsAdModel.js',
    'src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js',
    'src/ui/managerExtensions.js',
    'src/ui/extensionRegistry.js',
    'src/ui/navTabBadgeStore.js',
    'src/config/hooks.js',
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    ...['Button', 'InspectorCard', 'ListRow', 'Medallion', 'Well', 'Kicker'].map(component),
    PREVIEW,
  ],
  componentPath: PREVIEW,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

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
      ['fa-crow', 'tag'],
      ['fa-house-chimney', 'ember'],
      ['fa-fire-flame-curved', 'warning'],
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
      rows.every((row) => {
        const value = row.querySelector('.fabricate-list-row-quantity');
        const body = row.querySelector('.fabricate-list-row-body');
        return (
          row.classList.contains('is-body-fill') &&
          value.parentElement === row &&
          !body.contains(value)
        );
      }),
      'each reading holds the trailing position beside the filled body'
    );
    assert.deepEqual(
      rows.map((row) => row.getAttribute('data-downtime-board-row')),
      ['tag', 'ember', 'warning'],
      'each row keeps its tint hook'
    );
  });

  it('lays each benefit as a card on the page', async () => {
    const root = await harness.mount({ tabId: 'tracking' });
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
    const root = await harness.mount({ tabId: 'boards', labelledBy: 'rail-label-boards' });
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
      '[data-downtime-board-note]',
      '[data-downtime-benefits-note]',
      '.downtime-hero-copy h2',
      '.downtime-preview-note',
    ]) {
      assert.ok(Boolean(panel.querySelector(hook)), `${hook} stays on the panel`);
    }
  });
});
