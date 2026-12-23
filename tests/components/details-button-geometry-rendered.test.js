/**
 * DetailsButton under a stand-in for Foundry core's button rule, in Chromium: each openable
 * crafting row keeps the geometry of the same row with no entry. The output pill's 30px art is
 * whole, an openable yield chip is as tall as a plain one, and a progressive stage's inline button
 * keeps a 24px floor without growing its row.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import {
  CRAFTING_APP_COMPILED_MODULES,
  CRAFTING_APP_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const read = (path) => readFileSync(resolve(repoRoot, path), 'utf8');
const HOST = 'tests/fixtures/details-button/DetailsRowsHost.svelte';
const SCOPED = [
  'src/ui/svelte/apps/crafting/detail/AwardPill.svelte',
  'src/ui/svelte/apps/crafting/detail/ProgressiveStageRow.svelte',
  ...['DetailsButton', 'Medallion', 'Chip', 'Kicker', 'OutcomeLadder'].map(
    (name) => `src/ui/svelte/components/${name}.svelte`
  ),
];

/** Core's button: a fixed height and width, centred and clipped content, no wrapping. */
const CORE_BUTTON =
  'button{height:32px;width:100%;overflow:hidden;justify-content:center;white-space:nowrap}';

const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${read('tests/fixtures/foundry-core-min.css')}
@layer blocks{${CORE_BUTTON}}</style>
<style>@layer modules {${readStylesheet()}}</style>
<style>${SCOPED.map((path) => scopedComponentCss(resolve(repoRoot, path)).css).join('\n')}</style>
<style>:root{--font-primary:Arial,sans-serif}</style>
</head><body class="game"><div class="fabricate fabricate-app">
  <div style="width:420px">${markup}</div>
</div></body></html>`;

let browser;
let tab;

before(async () => {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-details-button-rendered-',
    rawModules: CRAFTING_APP_RAW_MODULES,
    compiledModules: [...CRAFTING_APP_COMPILED_MODULES, HOST],
    componentPath: HOST,
    rootClass: 'fabricate-app',
  });
  await harness.setup();
  let markup;
  try {
    markup = (await harness.mount({})).innerHTML;
  } finally {
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await tab.setContent(page(markup), { waitUntil: 'load' });
});

after(async () => {
  await browser?.close();
});

/** The height of every element `selector` matches, in document order. */
const heights = (selector) =>
  tab.$$eval(selector, (nodes) => nodes.map((node) => node.getBoundingClientRect().height));

describe('DetailsButton under core button geometry, rendered', () => {
  it('stands in for core: a bare button still takes the fixed height', async () => {
    const height = await tab.evaluate(() => {
      const probe = document.createElement('button');
      document.body.append(probe);
      return probe.getBoundingClientRect().height;
    });
    assert.equal(height, 32);
  });

  it('keeps the output pill whole: its 30px art is not cropped', async () => {
    const art = await tab.$eval('[data-pills] .fab-details-button', (button) => {
      const tile = button.querySelector('.fab-medallion').getBoundingClientRect();
      const box = button.getBoundingClientRect();
      return {
        tile: tile.height,
        inside: tile.top >= box.top - 0.5 && tile.bottom <= box.bottom + 0.5,
        overflow: getComputedStyle(button).overflow,
        justify: getComputedStyle(button).justifyContent,
      };
    });
    const [, plainTile] = await heights('[data-pills] .fab-medallion');
    assert.equal(art.tile, plainTile, "the art keeps the plain pill's tile height");
    assert.ok(art.inside, 'the art lies inside the button');
    assert.equal(art.overflow, 'visible');
    assert.notEqual(art.justify, 'center');
    const [open, plain] = await heights('[data-pills] > li');
    assert.equal(open, plain, 'the openable pill is as tall as the plain one');
  });

  it('keeps an openable yield chip as tall as a plain one', async () => {
    const [open, plain] = await heights('[data-outcome-yield]');
    assert.ok(plain >= 24, `the plain chip is ${plain}px`);
    assert.equal(open, plain);
    const [button] = await heights('[data-outcome-yield] .fab-details-button');
    assert.ok(button < 24, `a stretched button takes no 24px floor (${button}px)`);
  });

  it('gives a stage button a 24px floor and leaves its row as tall as before', async () => {
    const [button] = await heights('[data-stage-id] .fab-details-button');
    assert.ok(button >= 24, `the stage button is ${button}px`);
    const [open, plain] = await heights('[data-stage-id]');
    assert.ok(open <= plain + 0.5, `the openable row is ${open}px against ${plain}px`);
  });
});
