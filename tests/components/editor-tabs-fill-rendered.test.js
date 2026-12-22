/**
 * `EditorTabs` `fill` in Chromium under the sheet: the strip spans its container, every tab takes an
 * equal share however long its label, a label wider than its share is cut with an ellipsis, a narrow
 * container keeps one row, and an unfilled strip still sizes its tabs to their labels.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, it } from 'node:test';

import { chromium } from 'playwright';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { APP_LOCALIZER_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { scopedComponentCss } from '../helpers/scoped-component-css.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const sheet = readStylesheet();

const TABS = Object.freeze([
  { id: 'characters', label: 'Characters', count: 12 },
  { id: 'groups', label: 'Group projects', count: 3 },
  { id: 'history', label: 'Work history across every character and every project in the world' },
]);
const WIDE = 900;
const NARROW = 300;
const TAB_HEIGHT = 46;

const MOUNTS = Object.freeze({ filled: { fill: true }, plain: {} });

const page = (markup) => `<!doctype html><html><head><meta charset="utf-8">
<style>${readFileSync(resolve(repoRoot, 'tests/fixtures/foundry-core-min.css'), 'utf8')}</style>
<style>@layer modules {${sheet}}</style>
${['Chip', 'EditorTabs']
  .map((name) => `<style>${scopedComponentCss(resolve(repoRoot, component(name))).css}</style>`)
  .join('\n')}
</head><body class="game">
${Object.entries(markup)
  .flatMap(([key, html]) =>
    [WIDE, NARROW].map(
      (width) =>
        `<div data-mount="${key}" data-width="${width}" style="width:${width}px"><div class="fabricate fabricate-manager">${html}</div></div>`
    )
  )
  .join('\n')}
</body></html>`;

/** Each strip's box and, for each tab, its box and its label's overflow. */
function readStrips() {
  const box = (element) => {
    const { top, left, right, width, height } = element.getBoundingClientRect();
    return { top, left, right, width, height };
  };
  return [...document.querySelectorAll('[data-mount]')].map((mount) => {
    const strip = mount.querySelector('[role="tablist"]');
    return {
      key: mount.dataset.mount,
      width: Number(mount.dataset.width),
      strip: box(strip),
      tabs: [...strip.querySelectorAll('[role="tab"]')].map((button) => {
        const label =
          button.querySelector('.fabricate-tabs-label') ??
          button.querySelector(':scope > span:not(.manager-editor-tab-count)');
        return {
          id: button.id.replace(/^.*-tab-/u, ''),
          box: box(button),
          truncated: label.scrollWidth > label.clientWidth,
          overflow: getComputedStyle(label).textOverflow,
          countWidth: button.querySelector('.manager-editor-tab-count')?.getBoundingClientRect()
            .width,
        };
      }),
    };
  });
}

async function mountedMarkup() {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-editor-tabs-fill-rendered-',
    rawModules: APP_LOCALIZER_RAW_MODULES,
    compiledModules: [component('Chip'), component('EditorTabs')],
    componentPath: component('EditorTabs'),
  });
  await harness.setup();
  const markup = {};
  try {
    for (const [key, props] of Object.entries(MOUNTS)) {
      const root = await harness.mount({
        tabs: TABS,
        activeTab: 'characters',
        ariaLabel: 'Tracking sections',
        ...props,
      });
      markup[key] = root.innerHTML;
      harness.remount();
    }
  } finally {
    harness.teardown();
  }
  return markup;
}

let browser;
let strips;

before(async () => {
  const markup = await mountedMarkup();
  browser = await chromium.launch();
  const tab = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await tab.setContent(page(markup), { waitUntil: 'load' });
  strips = await tab.evaluate(readStrips);
});

after(async () => {
  await browser?.close();
});

const stripOf = (key, width) => strips.find((read) => read.key === key && read.width === width);
const near = (actual, expected) => Math.abs(actual - expected) < 0.51;

it('spans its container, the tabs summing to the strip with no gap', () => {
  for (const width of [WIDE, NARROW]) {
    const { strip, tabs } = stripOf('filled', width);
    assert.ok(near(strip.width, width), `${width}: the strip is ${strip.width}px`);
    assert.ok(near(tabs[0].box.left, strip.left), `${width}: the first tab starts the strip`);
    assert.ok(near(tabs.at(-1).box.right, strip.right), `${width}: the last tab ends the strip`);
    assert.ok(
      near(
        tabs.reduce((sum, { box }) => sum + box.width, 0),
        strip.width
      )
    );
  }
});

it('gives every tab an equal share however long its label, a count and a long label alike', () => {
  for (const width of [WIDE, NARROW]) {
    const { strip, tabs } = stripOf('filled', width);
    for (const { id, box } of tabs) {
      assert.ok(near(box.width, strip.width / TABS.length), `${width}: ${id} is ${box.width}px`);
    }
  }
});

it('cuts a label wider than its share with an ellipsis, and only that one at the wide width', () => {
  const { tabs } = stripOf('filled', WIDE);
  assert.deepEqual(
    tabs.map(({ id, truncated }) => [id, truncated]),
    [
      ['characters', false],
      ['groups', false],
      ['history', true],
    ]
  );
  assert.ok(tabs.every(({ overflow }) => overflow === 'ellipsis'));
});

it('keeps one row and the 46px tab height in a narrow container', () => {
  for (const width of [WIDE, NARROW]) {
    const { tabs } = stripOf('filled', width);
    assert.equal(new Set(tabs.map(({ box }) => Math.round(box.top))).size, 1, `${width}: one row`);
    assert.ok(
      tabs.every(({ box }) => box.height === TAB_HEIGHT),
      `${width}: tab height`
    );
  }
});

it('keeps the count mark its size while the label gives way', () => {
  const wide = stripOf('filled', WIDE).tabs[0].countWidth;
  const narrow = stripOf('filled', NARROW).tabs[0].countWidth;
  assert.ok(wide > 0 && near(wide, narrow), `the count is ${wide}px, then ${narrow}px`);
});

it('keeps a count its size beside a label that gives way, on the same tab', () => {
  const wide = stripOf('filled', WIDE).tabs[1];
  const narrow = stripOf('filled', NARROW).tabs[1];
  assert.equal(wide.truncated, false, 'the label reads in full at the wide width');
  assert.equal(narrow.truncated, true, 'the label gives way at the narrow width');
  assert.ok(
    wide.countWidth > 0 && near(wide.countWidth, narrow.countWidth),
    'the count keeps its size'
  );
});

it('leaves an unfilled strip sized to its labels, the long label wrapping the strip', () => {
  const { strip, tabs } = stripOf('plain', WIDE);
  const widths = tabs.map(({ box }) => box.width);
  assert.ok(new Set(widths.map(Math.round)).size === TABS.length, `tabs are ${widths.join(', ')}`);
  assert.ok(tabs.at(-1).box.right <= strip.right + 0.01);
  assert.ok(tabs.every(({ truncated }) => !truncated));
});
