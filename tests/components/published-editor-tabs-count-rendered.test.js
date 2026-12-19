/**
 * A published `EditorTabs` tab's `count`, and the marks, description and danger tint its
 * `badges`, `annotated` and `danger` draw, laid under the module sheet in Chromium. The real strip
 * is mounted with the published keys alone and no localizer, as a published mount is, then read for
 * its accessibility tree, the count's ink on the selected, an unselected and a hovered tab over the
 * strip's four admitted grounds in all seven palettes, forced colours, and each mark's box, the tab
 * height a chip keeps, and the danger tint under the real cascade.
 * Limit: happy-dom only produces the markup, so no script runs in the page and a description is
 * read at rest; no real screen reader or live Foundry reads it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { fill } from '../../src/utils/fillPlaceholders.js';
import { APP_LOCALIZER_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { contrast, themePalettes } from '../helpers/themePaletteContrast.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const PALETTES = [...themePalettes(rulesIn(collectStyleCorpus()['styles/fabricate.css'])).keys()];
const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);
const TABS = Object.freeze([
  { id: 'factions', label: 'Factions', icon: 'fas fa-flag', count: 2 },
  { id: 'journal', label: 'Journal', count: 1250 },
  { id: 'notes', label: 'Notes' },
]);
const STRIP_NAME = 'Player sections';
/** A tab's name: its label, then a comma and its count when it has one. */
const tabName = ({ label, count }) => (count === undefined ? label : `${label}, ${count}`);
const [FACTIONS, JOURNAL, NOTES] = TABS;

/** A strip with every published mark: a named count, two toneless issue counts, two dots and a description. */
const MARKED = Object.freeze({
  tabs: [
    { id: 'contents', label: 'Contents' },
    { id: 'validation', label: 'Validation' },
    { id: 'notes', label: 'Notes', tooltip: 'Free-form notes for the table' },
  ],
  activeTab: 'validation',
  ariaLabel: 'Recipe sections',
  idStem: 'acme-recipe',
  onSelect: () => {},
  badges: {
    contents: { vehicle: 'count', label: 3, name: '3 linked recipes' },
    validation: [{ label: 2 }, { label: 1, tone: 'warning' }],
    notes: [{ vehicle: 'dot', name: 'Unsaved' }, { vehicle: 'dot' }],
  },
  annotated: true,
  danger: true,
});
const ENGLISH = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));
/** Fabricate's English for `key`, filled from `data`: what a strip with no localizer draws. */
const english = (key, data) =>
  fill(
    key.split('.').reduce((node, part) => node?.[part], ENGLISH),
    data
  );

let browser;
let page;
let markup;
let markedMarkup;

before(async () => {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-published-editor-tabs-count-',
    rawModules: APP_LOCALIZER_RAW_MODULES,
    compiledModules: [component('Chip'), component('EditorTabs')],
    componentPath: component('EditorTabs'),
  });
  await harness.setup();
  try {
    const root = await harness.mount({
      tabs: TABS,
      activeTab: 'factions',
      ariaLabel: STRIP_NAME,
      idStem: 'acme-player',
      onSelect: () => {},
    });
    markup = root.innerHTML;
    harness.remount();
    const { APP_LOCALIZER } = await harness.loadRawModule('src/ui/svelte/util/appLocalizer.js');
    const published = new Map([[APP_LOCALIZER, undefined]]);
    markedMarkup = (await harness.mount(MARKED, { context: published })).innerHTML;
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route(/^https?:/u, (route) => route.abort());
});

after(async () => {
  await browser?.close();
});

/** One strip on `--fab-bg-1`, for the tree and forced colours. */
const single = () =>
  page.setContent(
    `${renderedPageHead(['Chip', 'EditorTabs'])}<body class="game"><div class="fabricate" style="background:var(--fab-bg-1);padding:12px;width:600px">${markup}</div></body></html>`
  );

/** The strip on each admitted ground of each palette, each copy addressed by `data-ground`. */
const grid = () =>
  page.setContent(
    `${renderedPageHead(['Chip', 'EditorTabs'])}<body class="game">${PALETTES.map(
      (palette) =>
        `<div class="fabricate" data-fabricate-theme="${palette}">${GROUNDS.map(
          (ground) =>
            `<div data-ground="${palette} ${ground}" style="background:var(${ground});padding:8px;width:600px">${markup}<span data-probe style="color:var(--fab-text-muted)"></span></div>`
        ).join('')}</div>`
    ).join('')}</body></html>`
  );

/** `rgb(r, g, b)` or `rgba(r, g, b, a)` as the space-separated form the palette reader takes. */
const spaced = (computed) => {
  const [r, g, b, a] = computed.match(/[\d.]+/gu).map(Number);
  return a === undefined ? `rgb(${r} ${g} ${b})` : `rgb(${r} ${g} ${b} / ${a * 100}%)`;
};

describe('a published tab’s count in Chromium’s accessibility tree', () => {
  it('names the tab "<label>, <count>" and keeps one tab with its selected state, in an unchanged tablist', async () => {
    await single();
    const factions = page.getByRole('tab', { name: tabName(FACTIONS), exact: true });
    assert.equal(await factions.count(), 1);
    assert.equal(await factions.getAttribute('aria-selected'), 'true');
    assert.equal(await factions.getAttribute('tabindex'), '0');
    assert.equal(
      await page.getByRole('tablist', { name: STRIP_NAME }).ariaSnapshot(),
      [
        `- tablist "${STRIP_NAME}":`,
        `  - tab "${tabName(FACTIONS)}" [selected]: ${FACTIONS.label}`,
        `  - tab "${tabName(JOURNAL)}": ${JOURNAL.label}`,
        `  - tab "${NOTES.label}"`,
      ].join('\n')
    );
    const client = await page.context().newCDPSession(page);
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const exposed = nodes.filter((node) => !node.ignored);
    const tabs = exposed.filter((node) => node.role?.value === 'tab');
    assert.deepEqual(
      tabs.map((node) => node.name?.value),
      TABS.map(tabName)
    );
    const texts = exposed
      .filter((node) => node.role?.value === 'StaticText')
      .map((node) => node.name?.value);
    const marks = [FACTIONS, JOURNAL].map(({ count }) => String(count));
    assert.ok(
      marks.every((mark) => !texts.includes(mark)),
      'the hidden mark is not read again'
    );
  });
});

describe('a published tab’s count ink', () => {
  it('draws the muted ink at 4.5:1 or more on the selected, an unselected and a hovered tab, on the four grounds in every palette', async (t) => {
    await grid();
    const readings = [];
    for (const palette of PALETTES) {
      for (const ground of GROUNDS) {
        const copy = page.locator(`[data-ground="${palette} ${ground}"]`);
        const read = (id) =>
          copy.locator(`#acme-player-tab-${id} .manager-editor-tab-count`).evaluate((mark) => {
            const host = mark.closest('[data-ground]');
            return {
              ink: getComputedStyle(mark).color,
              muted: getComputedStyle(host.querySelector('[data-probe]')).color,
              ground: getComputedStyle(host).backgroundColor,
              tab: getComputedStyle(mark.closest('[role="tab"]')).backgroundColor,
            };
          });
        const rest = { selected: await read('factions'), unselected: await read('journal') };
        await copy.locator('#acme-player-tab-journal').hover();
        const hovered = await read('journal');
        await copy.locator('#acme-player-tab-factions').hover();
        const selectedHovered = await read('factions');
        await page.mouse.move(0, 0);
        for (const [state, reading] of Object.entries({
          ...rest,
          hovered,
          'selected, hovered': selectedHovered,
        })) {
          const where = `${palette} on ${ground}, ${state}`;
          assert.equal(reading.ink, reading.muted, `${where}: the muted ink`);
          assert.equal(reading.tab, 'rgba(0, 0, 0, 0)', `${where}: the tab paints no ground`);
          readings.push([where, contrast(spaced(reading.ink), spaced(reading.ground))]);
        }
      }
    }
    assert.equal(readings.length, PALETTES.length * GROUNDS.length * 4);
    assert.equal(PALETTES.length, 7);
    for (const palette of PALETTES) {
      const own = readings.filter(([where]) => where.startsWith(`${palette} `));
      const [where, ratio] = own.reduce((low, next) => (next[1] < low[1] ? next : low));
      t.diagnostic(`lowest: ${where} ${ratio.toFixed(2)}:1`);
    }
    const short = readings.filter(([, ratio]) => ratio < 4.5);
    assert.deepEqual(
      short.map(([where, ratio]) => `${where} ${ratio.toFixed(2)}:1`),
      [],
      'every reading clears 4.5:1'
    );
  });
});

describe('a published tab’s count under forced colours', () => {
  before(() => page.emulateMedia({ forcedColors: 'active' }));
  after(() => page.emulateMedia({ forcedColors: 'none' }));

  it('stays drawn in system ink, and the selected tab is told apart without it', async () => {
    await single();
    const read = (id) =>
      page.locator(`#acme-player-tab-${id}`).evaluate((tab) => {
        const mark = tab.querySelector('.manager-editor-tab-count');
        const style = getComputedStyle(tab);
        return {
          mark: mark
            ? {
                ink: getComputedStyle(mark).color,
                width: mark.getBoundingClientRect().width,
                visibility: getComputedStyle(mark).visibility,
              }
            : null,
          weight: style.fontWeight,
          ink: style.color,
          underline: style.borderBottomColor,
          canvas: getComputedStyle(tab.closest('.fabricate')).backgroundColor,
        };
      });
    const [selected, unselected, plain] = [
      await read('factions'),
      await read('journal'),
      await read('notes'),
    ];
    for (const { mark, ink, canvas } of [selected, unselected]) {
      assert.equal(mark.ink, ink, 'the numeral takes the tab’s own system ink');
      assert.ok(mark.width > 0, 'the numeral has a box');
      assert.equal(mark.visibility, 'visible');
      assert.ok(contrast(spaced(mark.ink), spaced(canvas)) >= 4.5, 'system ink on the canvas');
    }
    assert.equal(plain.mark, null);
    assert.deepEqual(
      [selected.weight, unselected.weight, plain.weight],
      ['600', '500', '500'],
      'the selected tab keeps its weight, a cue the count does not carry'
    );
  });
});

describe('a published strip’s marks, description and danger tint in Chromium', () => {
  const marked = () =>
    page.setContent(
      `${renderedPageHead(['Chip', 'EditorTabs'])}<body class="game"><div class="fabricate" style="position:relative;background:var(--fab-bg-1);padding:48px 12px 12px;width:600px">${markedMarkup}<span data-probe style="color:var(--fab-danger-text);border-bottom:2px solid var(--fab-danger-border)"></span></div></body></html>`
    );
  const tab = (id) => page.locator(`#acme-recipe-tab-${id}`);

  it('names each tab by its marks, Fabricate’s English severity words on the validation tab', async () => {
    await marked();
    const issues = [
      english('FABRICATE.Admin.Manager.Validation.TabBlockingOther', { count: 2 }),
      english('FABRICATE.Admin.Manager.Validation.TabWarningOne', { count: 1 }),
    ].join(', ');
    for (const [id, name] of [
      [
        'contents',
        english('FABRICATE.Admin.Manager.TabCounts.TabNameWithCounts', {
          label: 'Contents',
          counts: '3 linked recipes',
        }),
      ],
      [
        'validation',
        english('FABRICATE.Admin.Manager.Validation.TabNameWithIssues', {
          label: 'Validation',
          issues,
        }),
      ],
    ]) {
      assert.equal(
        await page.getByRole('tab', { name, exact: true }).getAttribute('id'),
        `acme-recipe-tab-${id}`
      );
    }
    const notes = await tab('notes').evaluate((node) => node.textContent);
    assert.equal(notes.trim(), 'Notes', 'the dot draws no text');
    assert.equal(await page.getByRole('img', { name: 'Unsaved' }).count(), 1, 'the named dot');
    assert.equal(await page.locator('.manager-editor-tab-dot').count(), 1, 'no nameless dot');
    const described = await tab('notes').getAttribute('aria-describedby');
    assert.equal(await page.locator(`[id="${described}"]`).getAttribute('role'), 'tooltip');
  });

  it('keeps every tab 46px tall with its chip, the dot 6px round and the chip 20px', async () => {
    await marked();
    const boxes = await page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll('[role="tab"]')].map((node) => {
          const box = (element) => {
            if (!element) return null;
            const { width, height } = element.getBoundingClientRect();
            return [Math.round(width * 10) / 10, Math.round(height * 10) / 10];
          };
          return [
            node.id,
            {
              tab: box(node)[1],
              chip: box(node.querySelector('.manager-editor-tab-badge')),
              dot: box(node.querySelector('.manager-editor-tab-dot')),
            },
          ];
        })
      )
    );
    assert.deepEqual(
      Object.values(boxes).map(({ tab: height }) => height),
      [46, 46, 46]
    );
    assert.equal(boxes['acme-recipe-tab-validation'].chip[1], 20);
    assert.deepEqual(boxes['acme-recipe-tab-notes'].dot, [6, 6]);
  });

  it('draws the selected danger tab in the danger ink over a danger rule, and its description hidden at rest', async () => {
    await marked();
    const read = await page.evaluate(() => {
      const probe = getComputedStyle(document.querySelector('[data-probe]'));
      const tabStyle = getComputedStyle(document.querySelector('#acme-recipe-tab-validation'));
      const tip = getComputedStyle(document.querySelector('[role="tooltip"]'));
      return {
        ink: [tabStyle.color, probe.color],
        rule: [tabStyle.borderBottomColor, probe.borderBottomColor],
        other: getComputedStyle(document.querySelector('#acme-recipe-tab-contents')).color,
        tip: { visibility: tip.visibility, position: tip.position, maxWidth: tip.maxWidth },
      };
    });
    assert.equal(read.ink[0], read.ink[1], 'the danger ink');
    assert.equal(read.rule[0], read.rule[1], 'the danger rule under the selected tab');
    assert.notEqual(read.other, read.ink[1], 'a tab with no danger mark keeps its own ink');
    assert.deepEqual(read.tip, {
      visibility: 'hidden',
      position: 'absolute',
      maxWidth: 'min(260px, 100%)',
    });
  });
});
