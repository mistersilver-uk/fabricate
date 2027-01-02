/** A navigation row's tinted glyph stays at the non-text minimum on every theme, resting and selected. */

import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { MANAGER_COLOR_TOKEN_KEYS } from '../../src/ui/svelte/util/managerColorTokens.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const fabricateCss = readStylesheet();
const MARK_MIN_RATIO = 3;

/** Every theme the sheet declares a root block for, read so a new theme is measured. */
const THEMES = [
  ...new Set(
    [...fabricateCss.matchAll(/\.fabricate\[data-fabricate-theme="([\w-]+)"\]/g)].map(
      ([, name]) => name
    )
  ),
];

const rows = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-nav-tint-contrast-',
  compiledModules: ['src/ui/svelte/components/NavSidebarRows.svelte'],
  componentPath: 'src/ui/svelte/components/NavSidebarRows.svelte',
});

// The crafting column's rows: the column's `--fab-bg-1` ground, one row resting and one selected.
const entry = (tint, active) => ({
  id: `${tint}-${active}`,
  domId: `row-${tint}-${active}`,
  icon: 'fas fa-bookmark',
  label: tint,
  tint,
  active,
  markers: [],
  hooks: { 'data-probe-row': active ? 'selected' : 'resting', 'data-probe-tint': tint },
});

function page(theme, markup) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fabricateCss}</style>
    <style>html, body { margin: 0; } .probe-column { padding: 8px; background: var(--fab-bg-1); }</style>
    </head><body><div class="fabricate fabricate-app" data-fabricate-theme="${theme}">
      <nav class="fabricate-nav probe-column" data-probe-column>${markup}</nav>
    </div></body></html>`;
}

/** Runs IN THE PAGE: each row's glyph ink and the ground behind it, as rgba tuples. */
function readRows() {
  const parse = (value) => {
    const mixed = value.match(/^color\(srgb ([^)]+)\)$/);
    if (mixed) {
      const [colour, alpha] = mixed[1].split('/');
      const [r, g, b] = colour
        .trim()
        .split(/\s+/)
        .map((part) => parseFloat(part) * 255);
      return [r, g, b, alpha === undefined ? 1 : parseFloat(alpha)];
    }
    const parts = value
      .match(/rgba?\(([^)]+)\)/)[1]
      .split(',')
      .map((part) => parseFloat(part.trim()));
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  };
  const column = parse(
    getComputedStyle(document.querySelector('[data-probe-column]')).backgroundColor
  );
  return [...document.querySelectorAll('[data-probe-row]')].map((row) => ({
    tint: row.dataset.probeTint,
    state: row.dataset.probeRow,
    ink: parse(getComputedStyle(row.querySelector('i')).color),
    fill: parse(getComputedStyle(row).backgroundColor),
    column,
  }));
}

function composite(over, under) {
  const alpha = over[3];
  return [0, 1, 2].map((channel) => over[channel] * alpha + under[channel] * (1 - alpha));
}

function luminance([r, g, b]) {
  const linear = (value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

describe('a navigation row’s tinted glyph, rendered on every theme', () => {
  const measured = [];

  before(async () => {
    await rows.setup();
    let markup;
    try {
      const target = await rows.mount({
        entries: MANAGER_COLOR_TOKEN_KEYS.flatMap((tint) => [
          entry(tint, false),
          entry(tint, true),
        ]),
        itemClass: '',
      });
      markup = target.innerHTML;
    } finally {
      rows.teardown();
    }
    const browser = await chromium.launch();
    try {
      const tab = await browser.newPage({ viewport: { width: 300, height: 900 } });
      for (const theme of THEMES) {
        await tab.setContent(page(theme, markup), { waitUntil: 'load' });
        for (const sample of await tab.evaluate(readRows)) measured.push({ theme, ...sample });
      }
    } finally {
      await browser.close();
    }
  });

  it('measures every tint, resting and selected, on every theme', () => {
    assert.equal(measured.length, THEMES.length * MANAGER_COLOR_TOKEN_KEYS.length * 2);
  });

  it('keeps each glyph at 3:1 against its row and the column behind it', (t) => {
    const below = [];
    for (const sample of measured) {
      const ground = composite(sample.fill, composite(sample.column, [0, 0, 0]));
      const ratio = contrast(sample.ink, ground);
      if (ratio < MARK_MIN_RATIO) {
        below.push(`${sample.theme}/${sample.tint} ${sample.state} ${ratio.toFixed(2)}:1`);
      }
    }
    t.diagnostic(`${measured.length} glyphs measured`);
    assert.deepEqual(below, []);
  });
});
