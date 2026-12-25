/**
 * The published `ListRow`'s start bar and the published `ActionMenu`'s unavailable item, measured
 * in Chromium on the markup the seam draws. The bar sits on the inline-start edge, the right edge
 * of a right-to-left row; under forced colours, which drop every shadow, it is drawn again as a
 * strip in the system highlight on that edge that moves nothing in the row. Under forced colours
 * an unavailable item's glyph and label take the system's disabled ink, as a native disabled item
 * does, while its reason keeps the item's own ink.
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
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-selection-bar-rendered-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/components/ListRow.svelte',
});

/** Each row case's id and props: a pressed row, a read-only one and a danger one, all chosen. */
const ROWS = Object.freeze([
  ['open', { name: 'Smithy board', selected: true, selectionMark: 'bar', onOpen() {} }],
  ['read-only', { name: 'Smithy board', selected: true, selectionMark: 'bar' }],
  ['danger', { name: 'Smithy board', tone: 'danger', selected: true, selectionMark: 'bar' }],
]);

const ITEMS = Object.freeze([
  { id: 'award', label: 'Award to Brenna', icon: 'fas fa-star' },
  {
    id: 'party',
    label: 'Award to the party',
    icon: 'fas fa-user',
    disabled: true,
    disabledReason: 'Needs a party with two members',
  },
  { id: 'gone', label: 'Award to nobody', icon: 'fas fa-ban', disabled: true },
]);

let browser;
let tab;

/** The rows, in a left-to-right and a right-to-left list, and the open menu's panel. */
async function drawnMarkup() {
  const shells = [];
  const rows = [];
  let panel;
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report() {} });
    for (const [id, props] of ROWS) {
      const target = fabricateTarget(shells);
      const handle = ui.mount('ListRow', { target, props });
      await settle();
      rows.push([id, target.innerHTML]);
      handle.destroy();
    }
    const target = fabricateTarget(shells);
    const props = { items: ITEMS, ariaLabel: 'Award actions', onSelect() {} };
    const handle = ui.mount('ActionMenu', { target, props });
    await settle();
    target.querySelector('button').click();
    await settle();
    panel = document.querySelector('.fabricate-action-menu-panel').outerHTML;
    handle.destroy();
  } finally {
    for (const shell of shells) shell.remove();
    harness.teardown();
  }
  const list = (dir) =>
    `<div dir="${dir}">${rows.map(([id, html]) => `<div data-case="${dir}-${id}">${html}</div>`).join('')}</div>`;
  return `${list('ltr')}${list('rtl')}<div data-case="menu">${panel}</div>`;
}

before(async () => {
  const markup = await drawnMarkup();
  const system = ['highlight', 'graytext']
    .map((name) => `<i data-system="${name}" style="color:${name}"></i>`)
    .join('');
  browser = await chromium.launch();
  tab = await browser.newPage({ viewport: { width: 600, height: 700 } });
  await tab.setContent(
    `${renderedPageHead([])}<body class="game">` +
      '<div class="fabricate fabricate-app" data-fabricate-theme="fabricate" style="background:var(--fab-bg-1)">' +
      '<style>[data-case]{width:320px;padding:8px}[data-case="menu"] .fabricate-action-menu-panel{position:static}</style>' +
      `${system}${markup}</div></body></html>`,
    { waitUntil: 'load' }
  );
});

after(async () => {
  await browser?.close();
});

const systemColour = (name) =>
  tab.$eval(`[data-system="${name}"]`, (probe) => getComputedStyle(probe).color);

/** A row's shadow x offsets, its strip and the edges of the row and its name. */
const rowOf = (id) =>
  tab.$eval(`[data-case="${id}"] .fabricate-list-row`, (row) => {
    const shadow = getComputedStyle(row).boxShadow;
    const strip = getComputedStyle(row, '::before');
    const box = row.getBoundingClientRect();
    const name = row.querySelector('.fabricate-list-row-name').getBoundingClientRect();
    return {
      offsets:
        shadow === 'none'
          ? []
          : shadow
              .split(/,(?![^(]*\))/u)
              .map((layer) => Number.parseFloat(layer.replace(/rgba?\([^)]*\)/u, '').trim())),
      strip: {
        drawn: strip.content !== 'none',
        width: Number.parseFloat(strip.width),
        fill: strip.backgroundColor,
        left: Number.parseFloat(strip.left),
        right: Number.parseFloat(strip.right),
      },
      row: { left: box.left, right: box.right, middle: box.top + box.height / 2 },
      name: { left: name.left, right: name.right },
    };
  });

/** The colour painted at one page pixel, read back from a screenshot of it. */
async function paintedAt(x, y) {
  const png = await tab.screenshot({
    clip: { x: Math.floor(x), y: Math.floor(y), width: 1, height: 1 },
  });
  // eslint-disable-next-line unicorn/prefer-uint8array-base64 -- Node 22 has no Uint8Array#toBase64.
  const base64 = png.toString('base64');
  return tab.evaluate(async (data) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${data}`)).blob()
    );
    const canvas = new OffscreenCanvas(1, 1);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `rgb(${red}, ${green}, ${blue})`;
  }, base64);
}

/** The pixel just inside a row's inline-start border, halfway down it. */
const startPixel = (dir, drawn) =>
  paintedAt(dir === 'ltr' ? drawn.row.left + 2 : drawn.row.right - 3, drawn.row.middle);

/** The pixel just inside a row's inline-end border, halfway down it. */
const endPixel = (dir, drawn) => startPixel(dir === 'ltr' ? 'rtl' : 'ltr', drawn);

async function withForcedColours(run) {
  await tab.emulateMedia({ forcedColors: 'active' });
  try {
    await run();
  } finally {
    await tab.emulateMedia({ forcedColors: 'none' });
  }
}

describe('the published ListRow start bar in Chromium', () => {
  for (const [id] of ROWS) {
    it(`${id}: draws the bar on the left edge left to right and on the right edge right to left`, async () => {
      const ltr = await rowOf(`ltr-${id}`);
      const rtl = await rowOf(`rtl-${id}`);
      assert.ok(ltr.offsets[0] > 0, 'the bar layer comes in from the left');
      assert.ok(rtl.offsets[0] < 0, 'the bar layer comes in from the right');
      assert.equal(Math.abs(rtl.offsets[0]), ltr.offsets[0], 'at the same width');
      assert.equal(ltr.strip.drawn, false, 'no strip while shadows draw');
      const accent = await paintedAt(ltr.row.left + 2, ltr.row.middle);
      assert.equal(await startPixel('rtl', rtl), accent, 'the right-to-left bar paints alike');
      assert.notEqual(
        await paintedAt(ltr.row.right - 3, ltr.row.middle),
        accent,
        'on one edge only'
      );
    });

    it(`${id}: under forced colours draws a highlight strip on the inline-start edge that moves nothing`, async () => {
      const before = { ltr: await rowOf(`ltr-${id}`), rtl: await rowOf(`rtl-${id}`) };
      await withForcedColours(async () => {
        const highlight = await systemColour('highlight');
        const painted = [];
        for (const dir of ['ltr', 'rtl']) {
          const drawn = await rowOf(`${dir}-${id}`);
          assert.equal(drawn.strip.drawn, true, dir);
          assert.equal(drawn.strip.fill, highlight, `${dir}: in the system highlight`);
          // Linux's highlight is translucent, so the pixel is a blend: read against the far edge.
          painted.push(await startPixel(dir, drawn));
          assert.notEqual(painted.at(-1), await endPixel(dir, drawn), `${dir}: on its start only`);
          assert.equal(drawn.strip.width, before[dir].offsets[0] * (dir === 'rtl' ? -1 : 1));
          assert.equal(
            dir === 'ltr' ? drawn.strip.left : drawn.strip.right,
            0,
            `${dir}: on its start`
          );
          assert.deepEqual(drawn.name, before[dir].name, `${dir}: the name does not move`);
          assert.deepEqual(drawn.row, before[dir].row, `${dir}: the row does not move`);
        }
        assert.equal(painted[0], painted[1], 'both directions paint alike');
      });
    });
  }
});

/** Each item's glyph, label and reason ink, by its position in the menu. */
const itemInks = () =>
  tab.$$eval('[data-case="menu"] [role="menuitem"]', (items) =>
    items.map((item) => {
      const ink = (element) => (element ? getComputedStyle(element).color : null);
      return {
        glyph: ink(item.querySelector(':scope > i')),
        label: ink(item.querySelector(':scope > span:not(.manager-action-menu-item-reason)')),
        reason: ink(item.querySelector(':scope > .manager-action-menu-item-reason')),
        item: ink(item),
      };
    })
  );

describe('the published ActionMenu unavailable item in Chromium', () => {
  it('under forced colours inks its glyph and label in the system disabled ink, as a native disabled item is, and keeps its reason in the item ink', async () => {
    await withForcedColours(async () => {
      const grey = await systemColour('graytext');
      const [enabled, unavailable, disabled] = await itemInks();
      assert.deepEqual([unavailable.glyph, unavailable.label], [grey, grey], 'glyph and label');
      assert.equal(disabled.label, grey, 'the native disabled item takes the same ink');
      assert.equal(unavailable.reason, unavailable.item, 'the reason keeps the item ink');
      assert.notEqual(unavailable.reason, grey, 'and is not dimmed');
      assert.notEqual(enabled.label, grey, 'an enabled item keeps its ink');
    });
  });
});
