/**
 * `TierTrack`'s `bar` layout measured in Chromium at 1280, 480 and 320px with four tiers and with
 * nine: every tier name is drawn whole, wrapping in its caption rather than being cut off, and the
 * figure stays whole beside it, whatever the width.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const SCOPED = ['TierTrack', 'FillBar', 'Chip'];

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-tier-track-bar-narrow-',
  compiledModules: SCOPED.map(component),
  componentPath: component('TierTrack'),
});

const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
<style>@layer modules {${readStylesheet()}}</style>
<style>${SCOPED.map((name) => scopedComponentCss(resolve(repoRoot, component(name))).css).join('\n')}</style>
</head><body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate">
  ${markup}
</div></body></html>`;

const LABELS = {
  ariaLabel: 'Standing',
  currentLabel: 'You are here',
  reachedLabel: 'Reached',
  aheadLabel: 'Ahead',
  layout: 'bar',
  currentIndex: 1,
  progress: 50,
};
const NAMES4 = ['Branded', 'Wary', 'Neutral', 'Felicitous'];
const NAMES9 = [
  'Despised',
  'Hostile',
  'Wary',
  'Uneasy',
  'Neutral',
  'Cordial',
  'Friendly',
  'Felicitous',
  'Exalted',
];
const WIDTHS = [1280, 480, 320];
const ROWS = [];
for (const width of WIDTHS) {
  for (const [count, names] of [
    [4, NAMES4],
    [9, NAMES9],
  ]) {
    ROWS.push({
      id: `${count}-${width}`,
      width,
      tiers: names.map((name, at) => ({ name, figure: `+${at * 5}` })),
    });
  }
}

let browser;
let tab;
let rows;

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await harness.setup();
  const markup = [];
  for (const { id, width, tiers } of ROWS) {
    const root = await harness.mount({ ...LABELS, tiers });
    markup.push(`<div data-row="${id}" style="width:${width}px">${root.innerHTML}</div>`);
    harness.remount();
  }
  await tab.setContent(page(markup.join('\n')), { waitUntil: 'load' });
  rows = await tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-row]')].map((row) => {
        const box = (node) => node.getBoundingClientRect();
        const rowBox = box(row);
        const tiers = [...row.querySelectorAll(':scope .fab-tier-track-list > li')].map((li) => {
          const caption = li.querySelector('.fab-tier-track-caption');
          const name = caption.querySelector('.fab-tier-track-name');
          const figure = caption.querySelector('.fab-tier-track-figure');
          const style = getComputedStyle(name);
          return {
            text: name.textContent,
            top: Math.round(box(li).top),
            width: box(li).width,
            clipped:
              name.scrollWidth > name.clientWidth + 1 ||
              name.scrollHeight > name.clientHeight + 1 ||
              style.textOverflow === 'ellipsis',
            figureWhole: figure.scrollWidth <= figure.clientWidth + 1,
            insideTier:
              box(caption).left >= box(li).left - 0.5 && box(caption).right <= box(li).right + 0.5,
            insideRow: box(li).left >= rowBox.left - 0.5 && box(li).right <= rowBox.right + 0.5,
            fontSize: parseFloat(style.fontSize),
          };
        });
        return [row.dataset.row, tiers];
      })
    )
  );
});

after(async () => {
  harness.teardown();
  await browser?.close();
});

describe('TierTrack bar layout, names at every width', () => {
  for (const { id, tiers } of ROWS) {
    it(`draws all ${tiers.length} names whole at ${id.split('-', 2)[1]}px`, () => {
      for (const tier of rows[id]) {
        assert.equal(tier.clipped, false, `${tier.text} is cut off`);
        assert.equal(tier.figureWhole, true, `${tier.text}'s figure is cut off`);
        assert.equal(tier.insideTier, true, `${tier.text} leaves its tier`);
        assert.equal(tier.insideRow, true, `${tier.text}'s tier leaves the track`);
      }
      assert.deepEqual(
        rows[id].map(({ text }) => text),
        tiers.map(({ name }) => name)
      );
    });
  }

  it('wraps a long ladder onto a second row rather than squeeze its columns', () => {
    const lines = (id) => new Set(rows[id].map(({ top }) => top)).size;
    assert.deepEqual([lines('9-1280'), lines('4-480'), lines('9-480')], [1, 1, 2]);
    const rem = 16;
    for (const tier of rows['9-320']) assert.ok(tier.width >= 3.5 * rem - 0.5, tier.text);
  });
});
