/**
 * The published `EditorValidationSurface`'s head block, laid under core's sheet and the module
 * sheet in Chromium: the real surface is mounted through the seam with a `title` and an `intro`,
 * then drawn under a bare Fabricate window root and under the Manager's, where its heading must
 * take the Manager's tab heading type alike, and the head lays its two lines out as a column.
 * Limit: happy-dom only produces the markup; Foundry's own window chrome is not drawn around it.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { chromium } from 'playwright';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

/** The two roots a published surface is drawn under: a bare Fabricate window and the Manager. */
const ROOTS = Object.freeze({
  bare: 'fabricate',
  manager: 'fabricate fabricate-manager',
});

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-validation-head-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

/** The published surface's markup, with a heading and its explanation. */
async function surfaceMarkup() {
  const shells = [];
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    const target = fabricateTarget(shells);
    const props = { title: 'Reagent checks', intro: 'What the sheet needs.', counts: {} };
    const handle = ui.mount('EditorValidationSurface', { target, props });
    await settle();
    const markup = target.innerHTML;
    handle.destroy();
    return markup;
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
}

let browser;
let read;

before(async () => {
  const markup = await surfaceMarkup();
  browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const hosts = Object.entries(ROOTS)
    .map(
      ([host, classes]) =>
        `<div class="${classes}" data-fabricate-theme="fabricate" data-host="${host}">` +
        `<span data-probe-gap style="display:block;height:var(--fab-space-1)"></span>${markup}</div>`
    )
    .join('');
  await tab.setContent(
    `${renderedPageHead(['Chip', 'Kicker'])}<body class="game">${hosts}</body></html>`,
    {
      waitUntil: 'load',
    }
  );
  read = await tab.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('[data-host]')].map((host) => {
        const head = host.querySelector('.fabricate-validation-head');
        const title = head.querySelector('h2');
        const intro = head.querySelector('p');
        const style = getComputedStyle(title);
        const box = (node) => node.getBoundingClientRect();
        return [
          host.dataset.host,
          {
            fontFamily: style.fontFamily,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight,
            margin: style.margin,
            rootFontSize: getComputedStyle(document.documentElement).fontSize,
            serif: getComputedStyle(host).getPropertyValue('--fab-font-serif').trim(),
            display: getComputedStyle(head).display,
            direction: getComputedStyle(head).flexDirection,
            gap:
              box(intro).top -
              box(title).bottom -
              Number.parseFloat(getComputedStyle(intro).marginTop),
            space: box(host.querySelector('[data-probe-gap]')).height,
          },
        ];
      })
    )
  );
});

after(async () => {
  await browser?.close();
});

it('draws the heading in the serif face at 1.05rem, weight 600, with no margin, under a bare Fabricate root', () => {
  const { bare } = read;
  assert.equal(Number.parseFloat(bare.fontSize), 1.05 * Number.parseFloat(bare.rootFontSize));
  assert.equal(bare.fontWeight, '600');
  assert.equal(bare.margin, '0px');
  assert.ok(bare.serif.length > 0, 'the sheet states a serif face');
  assert.equal(
    bare.fontFamily.replaceAll(/["']/g, ''),
    bare.serif.replaceAll(/["']/g, ''),
    'the heading takes the serif token'
  );
});

it('draws the heading alike under the Manager and a bare Fabricate root', () => {
  const pick = ({ fontFamily, fontSize, fontWeight, margin }) => ({
    fontFamily,
    fontSize,
    fontWeight,
    margin,
  });
  assert.deepEqual(pick(read.bare), pick(read.manager));
});

it('lays the head out as a column with the first spacing step between its lines', () => {
  for (const host of Object.keys(ROOTS)) {
    const { display, direction, gap, space } = read[host];
    assert.equal(display, 'flex', host);
    assert.equal(direction, 'column', host);
    assert.ok(Math.abs(gap - space) < 0.5, `${host}: a ${gap}px gap, not ${space}px`);
  }
});
