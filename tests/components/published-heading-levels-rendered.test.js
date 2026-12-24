/**
 * The published heading levels, measured in Chromium on the markup the seam draws, under core's
 * layered sheet and the module sheet: an `InspectorCard` title at level 2 computes the type, ink
 * and box its default level 3 does, in a Fabricate window and under the standalone style root, and
 * a `PageHeader` title at its published level 2 computes what the in-app level 1 does.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-heading-levels-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const TITLE = 'Guild examination';
/** Each case's id, where it is mounted, its entry and its props. */
const CASES = Object.freeze([
  ['card-window-3', 'window', 'InspectorCard', { title: TITLE }],
  ['card-window-2', 'window', 'InspectorCard', { title: TITLE, headingLevel: 2 }],
  ['card-companion-3', 'companion', 'InspectorCard', { title: TITLE }],
  ['card-companion-2', 'companion', 'InspectorCard', { title: TITLE, headingLevel: 2 }],
  ['header-window-1', 'window', 'PageHeader', { title: TITLE, headingLevel: 1 }],
  ['header-window-2', 'window', 'PageHeader', { title: TITLE }],
]);
const PROPERTIES = Object.freeze([
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'letterSpacing',
  'textTransform',
  'color',
  'marginTop',
  'marginBottom',
  'paddingTop',
  'paddingBottom',
  'borderBottomWidth',
  'borderBottomStyle',
]);

let browser;
let tab;

before(async () => {
  const shells = [];
  const cells = { window: [], companion: [] };
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const [id, where, name, props] of CASES) {
      const target = where === 'window' ? fabricateTarget(shells) : companionTarget(shells);
      const handle = ui.mount(name, { target, props });
      await settle();
      cells[where].push(`<div data-case="${id}">${target.innerHTML}</div>`);
      handle.destroy();
    }
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 640, height: 900 } });
  await tab.setContent(
    `${renderedPageHead(['Kicker'])}<body class="game">` +
      '<style>[data-case]{width:420px;margin:8px}</style>' +
      '<div class="fabricate fabricate-app" data-fabricate-theme="fabricate">' +
      `<div class="window-content" style="background:var(--fab-bg-1)">${cells.window.join('')}</div></div>` +
      `<section class="companion-sheet"><div class="window-content">${cells.companion.join('')}</div></section>` +
      '</body></html>',
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

const drawn = (id, selector) =>
  tab.$eval(
    `[data-case="${id}"] ${selector}`,
    (heading, properties) => {
      const style = getComputedStyle(heading);
      const box = heading.getBoundingClientRect();
      return {
        tag: heading.tagName,
        box: { width: box.width, height: box.height },
        ...Object.fromEntries(properties.map((property) => [property, style[property]])),
      };
    },
    PROPERTIES
  );

describe('published heading levels in Chromium', () => {
  for (const where of ['window', 'companion']) {
    it(`draws an InspectorCard's level-2 title as its level-3 one, in a ${where}`, async () => {
      const three = await drawn(`card-${where}-3`, '.fab-card-title');
      const two = await drawn(`card-${where}-2`, '.fab-card-title');
      assert.equal(three.tag, 'H3');
      assert.equal(two.tag, 'H2');
      assert.deepEqual({ ...two, tag: three.tag }, three);
    });

    it(`draws the whole level-2 card at the level-3 card's box, in a ${where}`, async () => {
      const box = (id) =>
        tab.$eval(`[data-case="${id}"] .fabricate-card`, (card) => {
          const { width, height } = card.getBoundingClientRect();
          return { width, height };
        });
      assert.deepEqual(await box(`card-${where}-2`), await box(`card-${where}-3`));
    });
  }

  it("draws a PageHeader's published level-2 title as its in-app level-1 one", async () => {
    const one = await drawn('header-window-1', '.manager-title');
    const two = await drawn('header-window-2', '.manager-title');
    assert.equal(one.tag, 'H1');
    assert.equal(two.tag, 'H2');
    assert.deepEqual({ ...two, tag: one.tag }, one);
  });
});
