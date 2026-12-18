/**
 * The standalone style root's admission clause for the published `DurationField`, in Chromium:
 * its specimens mounted through the real seam in happy-dom, the popover form opened by a press on
 * its trigger, into the player window's `.window-content` and into a bare ApplicationV2 one, then
 * drawn in one page per palette with `<html>` naming the other. Every element the field draws in
 * its target, the trigger among them, and every element of the open panel, which is drawn where
 * the seam put it, in the window's frame or on the standalone layer, one host's at a time, computes
 * the same compared properties, pseudo elements and box, measured from the target or the panel,
 * in both hosts at rest, under keyboard focus, under the pointer, under reduced motion and under
 * forced colours.
 * It is a file of its own so the shards of `standaloneRootMeasurement.js` stay inside the
 * per-file timeout; it repeats their minimum, the target face, the core-min sheets, the
 * per-element read and, where a harvest exists, its arm over Foundry 14.365's own sheet with the
 * hosts laid back in flow.
 * Limit: happy-dom lays nothing out, so the panel's placement is computed from a zero box in both
 * hosts and only its own geometry is compared.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import {
  STANDALONE_COMPARED,
  STANDALONE_PSEUDO_COMPARED,
} from '../fixtures/published-components/standaloneSpecimens.js';
import {
  harvestedFoundryChromeCss,
  registerChromeRunnerGuards,
  skipWithoutHarvest,
} from '../helpers/harvestedFoundryChrome.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const THEME = 'data-fabricate-theme';
const PALETTES = Object.freeze(['fabricate', 'foundry-native']);
const HOSTS = Object.freeze(['window', 'bare']);
const fixture = (name) => readFileSync(resolve(repoRoot, `tests/fixtures/${name}`), 'utf8');
const CORE_MIN_SHEETS = Object.freeze([
  fixture('foundry-core-button-min.css'),
  fixture('foundry-core-input-min.css'),
]);
/** The target face `standaloneRootMeasurement.js` writes on both hosts. */
const TARGET_FACE =
  'width: 280px; font-family: Arial, sans-serif; font-size: 14px; line-height: 20px';

/**
 * Each specimen's props, `onChange` aside: the inline form, a weeks set, and the popover form at
 * core's five units and at all six, a caller's long word among them.
 */
const SPECIMENS = Object.freeze([
  ['duration-inline', { value: { days: 2, hours: 4 }, ariaLabel: 'Brewing time' }],
  [
    'duration-weeks-empty',
    {
      value: null,
      units: ['months', 'weeks', 'days', 'hours'],
      unitLabels: { weeks: 'Tendays' },
      emptyLabel: 'No deadline',
      ariaLabel: 'Deadline',
    },
  ],
  ['duration-popover', { value: { hours: 6 }, layout: 'popover', ariaLabel: 'Open for' }],
  [
    'duration-popover-six',
    {
      value: { weeks: 1, hours: 6 },
      units: ['years', 'months', 'weeks', 'days', 'hours', 'minutes'],
      unitLabels: { weeks: 'Tendays' },
      summary: '1 tenday, 6 bells',
      layout: 'popover',
      ariaLabel: 'Steeping time',
    },
  ],
]);
const OPENED = SPECIMENS.filter(([, props]) => props.layout === 'popover').map(([id]) => id);

let browser;
const MEASURED = {};

/** happy-dom lays nothing out, so the window's frame is given the viewport the layer measures as. */
function viewportOf() {
  const { innerWidth: width, innerHeight: height } = document.defaultView;
  return { left: 0, top: 0, right: width, bottom: height, width, height, x: 0, y: 0 };
}

/** The panel the seam drew: its container in the window's frame, or the standalone layer. */
function drawnPanel(frame, content) {
  const container = [...frame.children].find((child) => child !== content);
  const layer = document.body.querySelector(':scope > .fabricate-standalone-overlay');
  return container ?? layer ?? null;
}

/** One specimen as drawn under a frame classed `classes`: its target and, opened, its panel. */
async function drawnMarkup(ui, [id, props], { host, classes, palette }) {
  const frame = document.createElement('div');
  frame.className = classes;
  if (palette) frame.setAttribute(THEME, palette);
  if (host === 'window') frame.getBoundingClientRect = viewportOf;
  const content = document.createElement('div');
  content.className = 'window-content';
  const target = document.createElement('div');
  target.setAttribute('data-target', '');
  target.setAttribute('style', TARGET_FACE);
  content.append(target);
  frame.append(content);
  document.body.append(frame);
  const handle = ui.mount('DurationField', { target, props: { onChange() {}, ...props } });
  flushSync();
  await settle();
  let panel = null;
  if (OPENED.includes(id)) {
    target.querySelector(':scope [data-recipe-duration-trigger]').click();
    flushSync();
    await settle();
    panel = drawnPanel(frame, content);
    assert.ok(
      panel?.querySelector(':scope .fabricate-popover [data-recipe-duration-panel]'),
      `${id} draws its panel in the ${host} host`
    );
  }
  for (const field of frame.querySelectorAll('input')) field.setAttribute('value', field.value);
  for (const field of panel?.querySelectorAll('input') ?? []) {
    field.setAttribute('value', field.value);
  }
  const html = { content: content.outerHTML, panel: panel?.outerHTML ?? '' };
  handle.destroy();
  frame.remove();
  await settle();
  assert.ok(!document.querySelector('.fabricate-popover'), `${id} leaves no panel once destroyed`);
  return html;
}

async function mountSpecimens() {
  const harness = createMountedComponentHarness({
    repoRoot,
    tmpPrefix: 'fabricate-standalone-root-duration-',
    rawModules: PUBLISHED_RAW_MODULES,
    runeModules: PUBLISHED_RUNE_MODULES,
    compiledModules: PUBLISHED_COMPILED_MODULES,
    componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
  });
  await harness.setup();
  try {
    const { publishedComponentRuntime: runtime, COMPONENTS: components } =
      await harness.loadRuneModule(PUBLISHED_ADAPTER);
    const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
    const ui = shippedSeam({ createPublishedComponents, runtime, components, report: assert.fail });
    const markup = {};
    for (const palette of PALETTES) {
      document.documentElement.setAttribute(THEME, palette);
      markup[palette] = {};
      for (const specimen of SPECIMENS) {
        markup[palette][specimen[0]] = {
          window: await drawnMarkup(ui, specimen, {
            host: 'window',
            classes: 'application fabricate fabricate-app',
            palette,
          }),
          bare: await drawnMarkup(ui, specimen, { host: 'bare', classes: 'application' }),
        };
      }
    }
    return markup;
  } finally {
    harness.teardown();
  }
}

/** Every panel but the one whose host is read draws nothing, so no two overlap. */
const PANELS_SHOWN_ONE_AT_A_TIME = `<style>[data-panel] { display: contents; }
[data-panel]:not([data-shown]) { display: none; }</style>`;

/** A host's panel, after a sentinel of its own that Tab into the panel starts from. */
const panelWrapper = (id, host, panel) =>
  `<div data-panel="${id}-${host}"><button type="button" data-sentinel="${id}-${host}-panel">Before</button>${panel}</div>`;

/** The page: the core-min sheets, the module sheet and the scoped styles the field draws. */
function pageFor(markup, palette, sheets = CORE_MIN_SHEETS) {
  const meta = '<meta charset="utf-8">';
  const head = renderedPageHead([
    'Popover',
    'Stepper',
    'Chip',
    'ChipFrame',
    'DurationField',
  ]).replace(
    meta,
    () =>
      `${meta}${sheets.map((css) => `<style>${css}</style>`).join('')}${PANELS_SHOWN_ONE_AT_A_TIME}`
  );
  const sections = SPECIMENS.map(([id]) => {
    const frames = HOSTS.map((host) => {
      const classes =
        host === 'window'
          ? `application fabricate fabricate-app" ${THEME}="${palette}`
          : 'application';
      const { content, panel } = markup[id][host];
      const framed = host === 'window' && panel ? panelWrapper(id, host, panel) : '';
      const sentinel = `<button type="button" data-sentinel="${id}-${host}-target">Before</button>`;
      return `<div class="${classes}" data-host="${id}-${host}" style="width:340px">${sentinel}${content}${framed}</div>`;
    });
    return `<section style="display:flex;gap:24px;align-items:flex-start;padding:8px 0">${frames.join('')}</section>`;
  });
  const layered = OPENED.map((id) => panelWrapper(id, 'bare', markup[id].bare.panel));
  return `${head}<body class="game" style="margin:0;padding:48px 24px;font-family:Arial, sans-serif">${sections.join('\n')}${layered.join('')}</body></html>`;
}

/**
 * Each element `selector` names and draws, in tree order, its box measured from that element: a
 * target's are what the field draws, inside the style root where the seam wrote one, as the
 * shared measurement reads them; a panel's are the panel and everything in it.
 */
function readTree({ selector, properties, pseudo, inTarget }) {
  const root = document.querySelector(selector);
  if (!root) return null;
  const origin = root.getBoundingClientRect();
  const drawnIn = inTarget
    ? (root.querySelector(':scope > .fabricate-standalone-root') ?? root)
    : null;
  const drawn = drawnIn
    ? [...drawnIn.querySelectorAll('*')]
    : [root, ...root.querySelectorAll('*')];
  const pick = (style, names) =>
    Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
  return drawn.map((element) => {
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return {
      tag: element.localName,
      properties: pick(style, properties),
      pseudo: Object.fromEntries(
        ['::before', '::after'].map((which) => [
          which,
          pick(getComputedStyle(element, which), pseudo),
        ])
      ),
      // A `display: contents` or `display: none` element makes no box, so it has no offset to compare.
      box:
        style.display === 'contents' || style.display === 'none'
          ? null
          : [box.width, box.height, box.left - origin.left, box.top - origin.top].map(Math.round),
    };
  });
}

/** Shows the panel of `id` in `host` alone, past two frames and every running transition. */
const show = (tab, id, host) =>
  tab.evaluate(async (shown) => {
    for (const wrapper of document.querySelectorAll('[data-panel]')) {
      wrapper.toggleAttribute('data-shown', wrapper.dataset.panel === shown);
    }
    const frame = () => new Promise((done) => requestAnimationFrame(() => done()));
    await frame();
    await Promise.all(document.getAnimations().map((each) => each.finished.catch(() => {})));
    await frame();
  }, `${id}-${host}`);

/** The target's tree and, where one is open, the panel's. */
const read = async (tab, id, host) => {
  await show(tab, id, host);
  const tree = (selector, inTarget) =>
    tab.evaluate(readTree, {
      selector,
      inTarget,
      properties: STANDALONE_COMPARED,
      pseudo: STANDALONE_PSEUDO_COMPARED,
    });
  return {
    target: await tree(`[data-host="${id}-${host}"] [data-target]`, true),
    panel: await tree(`[data-panel="${id}-${host}"] .fabricate-popover`, false),
  };
};

async function bothHosts(readOne) {
  const reads = {};
  for (const host of HOSTS) reads[host] = await readOne(host);
  return reads;
}

/** The open specimen `id`'s trigger and panel geometry in the bare host, read in the page. */
function geometryOf(id) {
  const trigger = document.querySelector(`[data-host="${id}-bare"] [data-recipe-duration-trigger]`);
  const popover = document.querySelector(`[data-panel="${id}-bare"] .fabricate-popover`);
  const body = popover.querySelector(':scope [data-popover-body]');
  const panel = popover.querySelector(':scope [data-recipe-duration-panel]');
  const width = (element) => Math.round(element.getBoundingClientRect().width);
  return {
    triggerHeight: Math.round(trigger.getBoundingClientRect().height),
    triggerRadius: getComputedStyle(trigger).borderTopLeftRadius,
    popoverWidth: width(popover),
    panelWidth: width(panel),
    columns: [...panel.querySelectorAll(':scope [data-recipe-duration-unit]')].map(width),
    labelsClip: [...panel.querySelectorAll(':scope .manager-recipe-duration-column-label')].map(
      (label) => getComputedStyle(label).textOverflow
    ),
    scrolls: body.scrollWidth > body.clientWidth,
  };
}

/** Tab from `sentinel`, and whether focus landed on `expected`. */
async function tabFrom(tab, sentinel, expected) {
  await tab.focus(`[data-sentinel="${sentinel}"]`);
  await tab.keyboard.press('Tab');
  return tab.evaluate(
    (selector) => document.activeElement === document.querySelector(selector),
    expected
  );
}

/** Every state's reads of every specimen in both hosts, on the page for `palette`. */
async function measure(markup, palette, sheets = CORE_MIN_SHEETS) {
  const tab = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
  await tab.setContent(pageFor(markup[palette], palette, sheets), { waitUntil: 'load' });
  const other = PALETTES.find((each) => each !== palette);
  await tab.evaluate(
    ([name, value]) => document.documentElement.setAttribute(name, value),
    [THEME, other]
  );
  await tab.mouse.move(0, 0);
  const reads = {
    rest: {},
    focus: {},
    hover: {},
    panelFocus: {},
    panelHover: {},
    reduced: {},
    forced: {},
    reached: {},
    rooted: {},
  };
  for (const [id] of SPECIMENS) reads.rest[id] = await bothHosts((host) => read(tab, id, host));
  reads.geometry = {};
  for (const id of OPENED) {
    await show(tab, id, 'bare');
    reads.geometry[id] = await tab.evaluate(geometryOf, id);
  }
  for (const [id] of SPECIMENS) {
    reads.reached[id] = {};
    reads.focus[id] = {};
    reads.hover[id] = {};
    for (const host of HOSTS) {
      const target = `[data-host="${id}-${host}"] [data-target]`;
      await show(tab, id, host);
      reads.reached[id][host] = await tabFrom(tab, `${id}-${host}-target`, `${target} button`);
      reads.focus[id][host] = await read(tab, id, host);
      await tab.evaluate(() => document.activeElement?.blur());
      await tab.hover(`${target} button`, { force: true });
      reads.hover[id][host] = await read(tab, id, host);
      await tab.mouse.move(0, 0);
    }
  }
  for (const id of OPENED) {
    reads.panelFocus[id] = {};
    reads.panelHover[id] = {};
    for (const host of HOSTS) {
      const panel = `[data-panel="${id}-${host}"] .fabricate-popover`;
      await show(tab, id, host);
      reads.reached[`${id}-panel`] ??= {};
      reads.reached[`${id}-panel`][host] = await tabFrom(
        tab,
        `${id}-${host}-panel`,
        `${panel} button`
      );
      reads.panelFocus[id][host] = await read(tab, id, host);
      await tab.evaluate(() => document.activeElement?.blur());
      await tab.hover(`${panel} button`, { force: true });
      reads.panelHover[id][host] = await read(tab, id, host);
      await tab.mouse.move(0, 0);
    }
  }
  await tab.emulateMedia({ reducedMotion: 'reduce' });
  for (const [id] of SPECIMENS) reads.reduced[id] = await bothHosts((host) => read(tab, id, host));
  await tab.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'active' });
  for (const [id] of SPECIMENS) reads.forced[id] = await bothHosts((host) => read(tab, id, host));
  for (const [id] of SPECIMENS) {
    reads.rooted[id] = await tab.evaluate(
      (selector) => document.querySelector(selector)?.className ?? null,
      `[data-host="${id}-bare"] [data-target] > *`
    );
  }
  reads.coreReached = await tab.evaluate(
    () => getComputedStyle(document.querySelector('[data-sentinel]')).justifyContent
  );
  await tab.close();
  return reads;
}

const chrome = harvestedFoundryChromeCss(repoRoot);
registerChromeRunnerGuards({
  repoRoot,
  suitePath: 'tests/components/published-standalone-root-rendered-duration-field.test.js',
  chrome,
});
const skip = skipWithoutHarvest(chrome);
/** The main admission file's layout-only rule, written on both hosts alike, laying them in flow. */
const HOSTS_IN_FLOW = `html, body {
  display: block; position: static; inset: auto; width: auto; height: auto;
  min-height: 0; max-height: none; overflow: visible; transform: none;
}
[data-host] {
  position: static; inset: auto; transform: none; z-index: auto; contain: none;
  container-type: normal; filter: none; perspective: none; will-change: auto;
  backdrop-filter: none; translate: none; rotate: none; scale: none;
  margin: 0; height: auto; max-height: none; min-width: 0; overflow: visible;
}
[data-host] > .window-content { overflow: visible; }`;
let harvested = null;

before(
  async () => {
    const markup = await mountSpecimens();
    browser = await chromium.launch();
    for (const palette of PALETTES) MEASURED[palette] = await measure(markup, palette);
    if (chrome) harvested = await measure(markup, 'fabricate', [chrome, HOSTS_IN_FLOW]);
  },
  { timeout: 280_000 }
);

after(async () => {
  await browser?.close();
});

const STATES = Object.freeze([
  'rest',
  'focus',
  'hover',
  'panelFocus',
  'panelHover',
  'reduced',
  'forced',
]);

describe('the standalone duration field specimens', () => {
  it('draw both forms, an empty field with weeks, and an open panel', () => {
    assert.deepEqual(
      [...new Set(SPECIMENS.map(([, props]) => props.layout ?? 'inline'))],
      ['inline', 'popover']
    );
    assert.ok(
      SPECIMENS.some(([, props]) => props.value === null && props.units?.includes('weeks'))
    );
    assert.deepEqual(OPENED, ['duration-popover', 'duration-popover-six']);
  });
});

for (const palette of PALETTES) {
  describe(`the published DurationField in the ${palette} palette`, () => {
    it('draws each bare specimen’s target inside one Fabricate style root', () => {
      for (const [id, classes] of Object.entries(MEASURED[palette].rooted)) {
        assert.equal(classes, 'fabricate fabricate-standalone-root', id);
      }
    });

    it('reaches each target’s first control and the open panel’s from the keyboard in both hosts', () => {
      for (const [id, reached] of Object.entries(MEASURED[palette].reached)) {
        assert.deepEqual(reached, { window: true, bare: true }, id);
      }
    });

    it('draws the trigger at Chip’s action density, from the production cascade', () => {
      for (const id of OPENED) {
        const { triggerHeight, triggerRadius } = MEASURED[palette].geometry[id];
        assert.deepEqual(
          { triggerHeight, triggerRadius },
          { triggerHeight: 34, triggerRadius: '9px' },
          id
        );
      }
    });

    it('draws equal unit columns, at least 56px a unit, inside the popover’s cap with no sideways scroll', () => {
      for (const id of OPENED) {
        const geometry = MEASURED[palette].geometry[id];
        const units = SPECIMENS.find(([each]) => each === id)[1].units?.length ?? 5;
        assert.equal(geometry.columns.length, units, id);
        assert.equal(new Set(geometry.columns).size, 1, `${id} columns ${geometry.columns}`);
        assert.ok(geometry.popoverWidth <= 360, `${id} is ${geometry.popoverWidth}px wide`);
        assert.ok(
          geometry.panelWidth >= Math.min(units * 56, geometry.popoverWidth - 26),
          `${id} panel ${geometry.panelWidth}px`
        );
        assert.equal(geometry.scrolls, false, `${id} scrolls sideways`);
        assert.ok(
          geometry.labelsClip.every((clip) => clip === 'ellipsis'),
          id
        );
      }
    });

    it('draws the open panel in both hosts', () => {
      for (const id of OPENED) {
        const { window, bare } = MEASURED[palette].rest[id];
        assert.ok(window.panel?.length > 0 && bare.panel?.length > 0, id);
      }
    });

    for (const state of STATES) {
      it(`computes the same styles, pseudo elements and border box in both hosts, ${state}`, () => {
        const reads = MEASURED[palette][state];
        assert.ok(Object.keys(reads).length > 0, `${state} read something`);
        for (const [id, { window, bare }] of Object.entries(reads)) {
          assert.ok(window.target.length > 0, `${id} drew its target`);
          assert.deepEqual(bare, window, `${id} ${state}`);
        }
      });
    }

    it('changes what focus, hover and forced colours change, so each state was reached', () => {
      const { rest, focus, hover, panelFocus, panelHover, forced } = MEASURED[palette];
      const differs = (state, id) =>
        JSON.stringify(state[id].bare) !== JSON.stringify(rest[id].bare);
      assert.ok(differs(focus, 'duration-inline'), 'focus draws the stepper button’s ring');
      assert.ok(differs(focus, 'duration-popover'), 'focus draws the trigger’s ring');
      assert.ok(differs(hover, 'duration-inline'), 'the pointer is over the stepper button');
      assert.ok(differs(panelFocus, 'duration-popover'), 'focus reaches into the panel');
      assert.ok(differs(panelHover, 'duration-popover'), 'the pointer is over a panel button');
      assert.ok(differs(forced, 'duration-inline'), 'forced colours repaint the columns');
    });
  });
}

describe('the published DurationField over Foundry’s harvested sheet', { skip }, () => {
  it('really laid the harvested sheet over the page', () => {
    assert.equal(harvested.coreReached, 'center', "core's own button rule reached the sentinel");
  });

  for (const state of STATES) {
    it(`computes the same styles, pseudo elements and border box in both hosts, ${state}`, () => {
      for (const [id, { window, bare }] of Object.entries(harvested[state])) {
        assert.deepEqual(bare, window, `${id} ${state}`);
      }
    });
  }
});
