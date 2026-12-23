/**
 * `TierTrack`'s `bar` layout measured in Chromium: the tiers tile the width in equal columns
 * however long a name runs, each bar is the 6px compact track with its fill at the tier's reading,
 * and the caption sits beneath it on one line.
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
  tmpPrefix: 'fabricate-tier-track-bar-rendered-',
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
const ROWS = [
  {
    id: 'short',
    tiers: ['Stranger', 'Ally', 'Friend', 'Champion'].map((name) => ({ name, figure: '+5' })),
  },
  {
    id: 'long',
    tiers: [
      { name: 'Stranger', figure: '0' },
      { name: 'A very long tier name that cannot fit its column', figure: '+500' },
      { name: 'Ally', figure: '+5' },
    ],
  },
];

let browser;
let tab;
let rows;

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await harness.setup();
  const markup = [];
  for (const { id, ...props } of ROWS) {
    const root = await harness.mount({ ...LABELS, ...props });
    markup.push(`<div data-row="${id}" style="width:300px">${root.innerHTML}</div>`);
    harness.remount();
  }
  await tab.setContent(page(markup.join('\n')), { waitUntil: 'load' });
  rows = await tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-row]')].map((row) => {
        const box = (node) => node.getBoundingClientRect();
        const measureParts = (caption) => {
          const name = caption.querySelector('.fab-tier-track-name');
          const figure = caption.querySelector('.fab-tier-track-figure');
          return {
            nameClipped:
              Boolean(name) &&
              (name.scrollWidth > name.clientWidth + 1 ||
                getComputedStyle(name).textOverflow === 'ellipsis'),
            figureWhole: Boolean(figure) && figure.scrollWidth <= figure.clientWidth,
            figureInside: Boolean(figure) && box(figure).right <= box(caption).right + 0.5,
            figureWeight: figure && getComputedStyle(figure).fontWeight,
            figureInk: figure && getComputedStyle(figure).color,
            captionInk: getComputedStyle(caption).color,
          };
        };
        const tiers = [...row.querySelectorAll(':scope .fab-tier-track-list > li')].map((li) => {
          const track = li.querySelector('.fab-fill-bar');
          const fill = li.querySelector('.fab-fill-bar-fill');
          const caption = li.querySelector('.fab-tier-track-caption');
          return {
            width: box(li).width,
            trackHeight: box(track).height,
            fillRatio: box(fill).width / (box(track).width - 2),
            captionTop: box(caption).top,
            trackBottom: box(track).bottom,
            captionHeight: box(caption).height,
            captionWeight: getComputedStyle(caption).fontWeight,
            ...measureParts(caption),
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

describe('TierTrack bar layout, rendered', () => {
  it('tiles the tiers in equal columns, a long name included', () => {
    for (const id of ['short', 'long']) {
      const widths = rows[id].map(({ width }) => width);
      assert.ok(Math.max(...widths) - Math.min(...widths) <= 0.5, `${id}: ${widths.join(', ')}`);
    }
  });

  it('draws each bar as the 6px compact track', () => {
    assert.ok(rows.short.every(({ trackHeight }) => trackHeight === 6));
  });

  it('fills a reached tier full, the current tier to progress and an ahead tier not at all', () => {
    const ratios = rows.short.map(({ fillRatio }) => Math.round(fillRatio * 100) / 100);
    assert.deepEqual(ratios, [1, 0.5, 0, 0]);
  });

  it('keeps the caption beneath its bar, wrapping a name that does not fit onto more lines', () => {
    for (const tier of rows.long) {
      assert.ok(tier.captionTop >= tier.trackBottom, 'the caption sits under the bar');
    }
    const [stranger, longest] = rows.long;
    assert.ok(stranger.captionHeight <= 16, 'a short name keeps one line');
    assert.ok(longest.captionHeight > 16, `a long name wraps, not ${longest.captionHeight}px`);
  });

  it('draws the whole name, never cut off, and keeps the figure whole', () => {
    assert.deepEqual(
      rows.long.map(({ nameClipped }) => nameClipped),
      [false, false, false]
    );
    assert.ok(rows.long.every(({ figureWhole, figureInside }) => figureWhole && figureInside));
  });

  it('draws every figure at the mono face’s 500 in its caption’s ink, the current one included', () => {
    assert.ok(rows.short.every(({ figureWeight }) => figureWeight === '500'));
    assert.ok(rows.short.every(({ figureInk, captionInk }) => figureInk === captionInk));
    const inks = rows.short.map(({ figureInk }) => figureInk);
    assert.equal(new Set([inks[0], inks[1], inks[2]]).size, 3, 'reached, current, ahead differ');
    assert.equal(inks[2], inks[3]);
  });

  it('bolds the current tier’s caption alone', () => {
    assert.deepEqual(
      rows.short.map(({ captionWeight }) => captionWeight),
      ['400', '700', '400', '400']
    );
  });
});
