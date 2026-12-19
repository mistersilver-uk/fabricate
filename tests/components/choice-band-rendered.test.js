/**
 * ChoiceBand measured in Chromium: every frame on a line is 136px tall whatever its state, choosing
 * another frame moves and resizes nothing, a frame wider than its band wraps its tiles inside it,
 * a short frame receives the pointer at its centre, and focus never reads as the chosen mark.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { CHOICE_BAND_MODULES } from '../helpers/choiceBandModules.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-choice-band-rendered-',
  compiledModules: [...CHOICE_BAND_MODULES],
  componentPath: 'src/ui/svelte/components/ChoiceBand.svelte',
});

const tile = (key, pip, short = false) => ({ key, name: key, icon: 'fas fa-cube', pip, short });
const FRAMES = [
  {
    id: 'a',
    label: 'a',
    foot: 'Ready',
    short: false,
    tiles: [tile('oak', '3/1'), tile('strip', '5/2')],
  },
  {
    id: 'b',
    label: 'b',
    foot: 'Need 2 more',
    footDetail: '2 used above',
    short: true,
    tiles: [tile('ash', '2/1'), tile('sinew', '1/3', true)],
  },
  { id: 'c', label: 'c', foot: 'Ready', short: false, tiles: [tile('silver', '112/40')] },
];
const WIDE = {
  id: 'w',
  label: 'w',
  foot: 'Ready',
  short: false,
  tiles: ['a', 'b', 'c', 'd'].map((key) => tile(key, '1/1')),
};

const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${read('tests/fixtures/foundry-core-min.css')}</style>
<style>@layer modules {${readStylesheet()}}</style>
<style>${CHOICE_BAND_MODULES.map((path) => scopedComponentCss(resolve(repoRoot, path)).css).join('\n')}</style>
<style>:root{--font-primary:Arial,sans-serif}</style>
</head><body class="game">${markup}</body></html>`;

const wrapped = (markup, width) =>
  `<div class="fabricate fabricate-app" style="padding:16px;width:${width}px">${markup}</div>`;

async function markupOf(props) {
  const target = await harness.mount({
    label: 'Choose one',
    hint: 'hint',
    orLabel: 'or',
    ...props,
  });
  return target.innerHTML;
}

let browser;
let tab;
const markup = {};

before(async () => {
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await harness.setup();
  try {
    markup.first = await markupOf({ frames: FRAMES, chosenId: 'a' });
    await harness.remount();
    markup.second = await markupOf({ frames: FRAMES, chosenId: 'b' });
    await harness.remount();
    markup.wide = await markupOf({ frames: [WIDE], chosenId: 'w' });
  } finally {
    harness.teardown();
  }
});

after(async () => {
  await browser?.close();
});

/** Every band, frame and tile box, rounded to a tenth of a pixel. */
function boxes() {
  return tab.evaluate(() =>
    [
      ...document.querySelectorAll(
        '[data-choice-band], [data-choice-band-frame], [data-choice-band-frame] .fab-slot-tile'
      ),
    ].map((node) => {
      const box = node.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height].map((value) => Math.round(value * 10) / 10);
    })
  );
}

describe('ChoiceBand, rendered', () => {
  it('draws every frame 136px tall, short and chosen alike', async () => {
    await tab.setContent(page(wrapped(markup.first, 860)), { waitUntil: 'load' });
    const heights = await tab.evaluate(() =>
      [...document.querySelectorAll('[data-choice-band-frame]')].map(
        (node) => node.getBoundingClientRect().height
      )
    );
    assert.deepEqual(heights, [136, 136, 136]);
  });

  it('moves and resizes nothing when another frame is chosen', async () => {
    await tab.setContent(page(wrapped(markup.first, 860)), { waitUntil: 'load' });
    const before = await boxes();
    await tab.setContent(page(wrapped(markup.second, 860)), { waitUntil: 'load' });
    assert.deepEqual(await boxes(), before);
  });

  it('hands the pointer to a short frame at its centre', async () => {
    await tab.setContent(page(wrapped(markup.first, 860)), { waitUntil: 'load' });
    const hit = await tab.evaluate(() => {
      const short = document.querySelector('[data-choice-band-frame="b"]');
      const box = short.getBoundingClientRect();
      const at = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return at?.closest('[data-choice-band-frame]')?.dataset.choiceBandFrame ?? '';
    });
    assert.equal(hit, 'b');
  });

  it('tells the focused frame from the chosen one by more than an outline', async () => {
    await tab.setContent(page(wrapped(markup.second, 860)), { waitUntil: 'load' });
    const faceOf = (id) =>
      tab.evaluate((frameId) => {
        const style = getComputedStyle(
          document.querySelector(`[data-choice-band-frame="${frameId}"]`)
        );
        return { outline: style.outlineWidth, fill: style.backgroundColor };
      }, id);
    const chosenAtRest = await faceOf('b');
    await tab.keyboard.press('Tab');
    assert.equal(await tab.evaluate(() => document.activeElement.dataset.choiceBandFrame), 'b');
    const chosenFocused = await faceOf('b');
    assert.notEqual(chosenFocused.outline, chosenAtRest.outline, 'focus thickens the chosen ring');
    await tab.evaluate(() => document.querySelector('[data-choice-band-frame="a"]').focus());
    const unchosenFocused = await faceOf('a');
    assert.notEqual(unchosenFocused.fill, chosenAtRest.fill, 'only the chosen frame is filled');
  });

  it('wraps a frame wider than its band inside the band', async () => {
    await tab.setContent(page(wrapped(markup.wide, 200)), { waitUntil: 'load' });
    const contained = await tab.evaluate(() => {
      const inside = (inner, outer) =>
        inner.left >= outer.left - 0.5 &&
        inner.right <= outer.right + 0.5 &&
        inner.top >= outer.top - 0.5 &&
        inner.bottom <= outer.bottom + 0.5;
      const band = document.querySelector('[data-choice-band]').getBoundingClientRect();
      const frame = document.querySelector('[data-choice-band-frame]');
      const box = frame.getBoundingClientRect();
      const tiles = [...frame.querySelectorAll('.fab-slot-tile-shell')].map((node) =>
        node.getBoundingClientRect()
      );
      return {
        frame: inside(box, band),
        tiles: tiles.every((entry) => inside(entry, box)),
        lines: new Set(tiles.map((entry) => Math.round(entry.top))).size,
      };
    });
    assert.deepEqual(
      { frame: contained.frame, tiles: contained.tiles },
      { frame: true, tiles: true }
    );
    assert.ok(contained.lines > 1, 'the tiles wrap onto a second line');
  });
});
