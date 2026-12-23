/*
 * The Manager's breadcrumb row when it is squeezed, measured in a real engine: the long crumbs
 * give way and the short ones keep their whole names. A trail that fits draws every crumb at its
 * own width.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const foundryCss = readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8');
const fabricateCss = readStylesheet();
const PAGE_HEADER = 'src/ui/svelte/components/PageHeader.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-breadcrumb-squeeze-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: ['src/ui/svelte/components/Kicker.svelte', PAGE_HEADER],
  componentPath: PAGE_HEADER,
});

const LONG_NAMES = Object.freeze([
  'Boards, rumours and everyone the party owes a favour',
  'The Lantern Board at the Crossroads Inn of Old Harrow',
  'Contracts posted since the winter festival began',
  'The Beast of Blackwood and the missing shepherds',
  'Hunting the Beast of Blackwood through the northern marshes',
]);

const crumbsFor = (labels) =>
  labels.map((label, index) =>
    index < labels.length - 1 ? { label, onSelect: () => {} } : { label }
  );

/** Each crumb's label, its drawn width and whether its name is cut, at one Manager width. */
async function measureTrail(labels, width) {
  try {
    await harness.setup();
    const host = await harness.mount({
      class: 'manager-header',
      breadcrumbs: crumbsFor(labels),
      title: 'T',
    });
    const browser = await borrowBrowser();
    try {
      const page = await browser.newPage({ viewport: { width: 1400, height: 600 } });
      await page.setContent(
        `<!doctype html><html><head><meta charset="utf-8">
        <style>${foundryCss}</style><style>@layer modules {${fabricateCss}}</style>
        <style>:root{--font-primary:Arial,sans-serif}</style></head>
        <body class="game"><div class="application theme-dark"><section class="window-content">
        <div class="fabricate fabricate-manager" data-fabricate-theme="dark" style="width:${width}px">
        ${host.innerHTML}</div></section></div></body></html>`,
        { waitUntil: 'load' }
      );
      return await page.evaluate(() =>
        [...document.querySelectorAll('.manager-breadcrumbs > :is(span, button)')].map((node) => ({
          label: node.textContent.trim(),
          width: node.getBoundingClientRect().width,
          cut: node.scrollWidth > node.clientWidth + 0.5,
        }))
      );
    } finally {
      await browser.close();
    }
  } finally {
    harness.teardown();
  }
}

for (const width of [1024, 1330]) {
  test(`at a ${width}px Manager the long crumbs give way and the short ones stay whole`, async () => {
    const labels = ['World', 'Downtime', ...LONG_NAMES];
    const crumbs = await measureTrail(labels, width);
    assert.deepEqual(
      crumbs.map((crumb) => crumb.label),
      labels
    );
    assert.deepEqual(
      crumbs.slice(0, 2).map((crumb) => crumb.cut),
      [false, false],
      'the short crumbs keep their whole names'
    );
    assert.ok(
      crumbs.slice(2).every((crumb) => crumb.cut),
      'every long crumb gives way'
    );
  });
}

test('a trail that fits draws every crumb whole, at its own width', async () => {
  const labels = ['World', 'Downtime', 'Boards & people', 'The Lantern Board'];
  const crumbs = await measureTrail(labels, 1024);
  assert.ok(crumbs.every((crumb) => !crumb.cut));
  const widths = crumbs.map((crumb) => crumb.width);
  assert.ok(
    widths[0] < widths[1] && widths[1] < widths[2],
    `the crumbs are as wide as their names: ${widths.join(', ')}`
  );
});
