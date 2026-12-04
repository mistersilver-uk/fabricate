/**
 * Issue 3208: Crafting Settings' sections are the shared `InspectorCard`, measured in Chromium on
 * the mounted view inside the manager shell: the card's fill and edge on the main pane's ground,
 * the column's gap between sibling cards, an option card on its card, the accent warning
 * card's distinctness, the legend's clip, and no sideways overflow at 880px.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  CRAFTING_SETTINGS_COMPILED_MODULES,
  CRAFTING_SETTINGS_RAW_MODULES,
} from '../helpers/craftingSettingsViewModules.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { collectScopedCss, managerShellPage } from '../helpers/renderedManagerShell.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const compiledModules = [...CRAFTING_SETTINGS_COMPILED_MODULES];
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-crafting-settings-rendered-',
  rawModules: [...CRAFTING_SETTINGS_RAW_MODULES],
  compiledModules,
  componentPath: 'src/ui/svelte/apps/manager/CraftingSettingsView.svelte',
});

const WARNING = Object.freeze({
  direction: 'in',
  title: 'Switch to Iterative?',
  body: 'Recipes migrate.',
  rows: [],
  keepLabel: 'Keep Simple',
  applyLabel: 'Switch to Iterative',
  blocked: '',
});
const settings = Object.freeze({
  mode: 'simple',
  saved: 'simple',
  saving: false,
  isDirty: false,
  runCount: 0,
  recipes: [],
  routedCheck: null,
  warning: WARNING,
});
const system = Object.freeze({
  id: 'sys1',
  name: 'Mythwright',
  resolutionMode: 'simple',
  salvageResolutionMode: 'progressive',
  visibilityMode: 'knowledge',
  features: { salvage: true },
});

/** The column's measurements, read in the browser. */
function readColumn() {
  const doc = globalThis.document;
  const body = doc.querySelector('.crafting-settings-body');
  const resolved = (property, value) => {
    const probe = doc.createElement('span');
    probe.style[property] = value;
    body.append(probe);
    const read = getComputedStyle(probe)[property];
    probe.remove();
    return read;
  };
  const style = (el) => getComputedStyle(el);
  const cards = [...body.children];
  const section = doc.querySelector('[data-crafting-resolution-section]');
  const option = section.querySelector('[data-crafting-resolution-mode-option]');
  const warning = doc.querySelector('[data-crafting-mode-change]');
  const legend = section.querySelector('.manager-resolution-mode-legend');
  const content = doc.querySelector('.crafting-settings-content');
  const rects = cards.map((el) => el.getBoundingClientRect());
  return {
    ground: style(doc.querySelector('.manager-crafting-settings-main')).backgroundColor,
    bg0: resolved('backgroundColor', 'var(--fab-bg-0)'),
    bg2: resolved('backgroundColor', 'var(--fab-bg-2)'),
    space5: resolved('height', 'var(--fab-space-5)'),
    cards: cards.map((el) => ({
      isCard: el.classList.contains('fabricate-card'),
      fill: style(el).backgroundColor,
      edge: style(el).borderTopWidth,
    })),
    gaps: rects.slice(1).map((rect, i) => `${rect.top - rects[i].bottom}px`),
    optionFill: style(option).backgroundColor,
    optionEdge: style(option).borderTopWidth,
    warningFill: style(warning).backgroundColor,
    legend: {
      width: legend.getBoundingClientRect().width,
      clip: style(legend).clipPath,
    },
    overflow: content.scrollWidth - content.clientWidth,
  };
}

const measured = {};
let browser;

describe('Crafting Settings sections draw the shared card', () => {
  before(async () => {
    const scoped = collectScopedCss({ repoRoot, compiledModules });
    await harness.setup();
    let markup;
    try {
      markup = (await harness.mount({ selectedSystem: system, settings })).innerHTML;
    } finally {
      harness.teardown();
    }
    browser = await borrowBrowser();
    for (const [name, hostWidth] of [
      ['wide', 1280],
      ['narrow', 880],
    ]) {
      const page = await browser.newPage();
      await page.setContent(
        managerShellPage({
          fabricateCss: readStylesheet(),
          view: 'crafting-settings',
          productMarkup: markup,
          scopedCss: scoped.css,
          hostWidth,
          hostHeight: 1000,
        })
      );
      measured[name] = await page.evaluate(readColumn);
    }
  });

  after(async () => {
    await browser?.close();
  });

  it('measures the five section cards and the warning', () => {
    assert.ok(measured.wide.cards.length >= 5, `${measured.wide.cards.length} cards`);
    assert.ok(measured.wide.warningFill, 'the warning drew');
  });

  it('draws every child of the column as a card with a 1px edge, bg-2 on the bg-0 pane', () => {
    for (const [name, read] of Object.entries(measured)) {
      assert.equal(read.ground, read.bg0, `${name}: the pane is bg-0`);
      assert.notEqual(read.bg2, read.bg0, `${name}: the probe tokens differ`);
      for (const card of read.cards) {
        assert.ok(card.isCard, `${name}: every child of the column is a card`);
        assert.equal(card.edge, '1px');
      }
      assert.ok(read.cards.filter((card) => card.fill === read.bg2).length >= 4, name);
    }
  });

  it('spaces sibling cards by the column gap', () => {
    for (const [name, read] of Object.entries(measured)) {
      for (const gap of read.gaps) assert.equal(gap, read.space5, `${name}: card gap`);
    }
  });

  it('rests an option card on the card’s own bg-2 behind an edge, and tints the warning apart', () => {
    const read = measured.wide;
    assert.equal(read.optionFill, read.bg2, 'a radio card rests on bg-2');
    assert.equal(read.optionEdge, '1px', 'its edge, not its fill, sets it apart');
    assert.notEqual(read.warningFill, read.bg2, 'warning fill');
    assert.notEqual(read.warningFill, read.optionFill);
  });

  it('clips the radio group legend to a screen-reader-only label', () => {
    for (const [name, read] of Object.entries(measured)) {
      assert.ok(read.legend.width <= 1, `${name}: legend width ${read.legend.width}`);
      assert.equal(read.legend.clip, 'inset(50%)');
    }
  });

  it('does not overflow sideways at 880px', () => {
    assert.ok(measured.narrow.overflow <= 0, `overflow ${measured.narrow.overflow}`);
  });
});
