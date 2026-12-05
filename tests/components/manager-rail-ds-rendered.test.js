/**
 * The manager rail and shell grounds against the design system: the real `ManagerNavRail`, mounted
 * from the shared compiled tree, laid out in Chromium and read against token probes.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries } from '../helpers/manager/managerQueries.js';
import { managerShellPage, managerTreeScopedCss } from '../helpers/renderedManagerShell.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerComponents,
  managerModule,
} from './manager-mounted-shared.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const RAIL = 'src/ui/svelte/apps/manager/ManagerNavRail.svelte';
const SYSTEMS = [
  { id: 'alchemy', name: 'Alchemy' },
  { id: 'long', name: 'The Grand Unified Alchemical Brotherhood of the Eastern Reaches' },
];
const CRAFTING_ITEMS = [
  { id: 'recipes', labelKey: 'Recipes', labelFallback: 'Recipes', icon: 'fas fa-scroll' },
];
const WIDE = 1280;
// Below the shell's stacking width, where the rail's scope blocks pin over its nav.
const STACKED = 1000;
const TOOL = { id: 'pick', label: 'Pick', enabled: true, componentId: 'c1', requirement: null };

const fabricateCss = readStylesheet();
const scopedCss = managerTreeScopedCss(repoRoot);

let Rail;
let Root;
let store;
let createNavRailModel;
let mounted;
let target;

/** Mount the real rail; `collapsed` is the stored preference, `locked` the route's lock. */
function mountRail({ collapsed = false, locked = false, system = SYSTEMS[0] } = {}) {
  if (mounted) unmount(mounted);
  target?.remove();
  const navRail = createNavRailModel({
    services: () => ({ getSetting: () => collapsed, setSetting: () => {} }),
    groupLocks: () => ({ crafting: true }),
    railLocked: () => locked,
  });
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.append(target);
  mounted = mount(Rail, {
    target,
    props: {
      navRail,
      systems: SYSTEMS,
      selectedSystem: system,
      craftingNavItems: CRAFTING_ITEMS,
      isCraftingRoute: true,
      activeCraftingTab: 'recipes',
    },
  });
  flushSync();
  return navRail;
}

const toggle = () => target.querySelector('[data-manager-rail-toggle]');
const railMarkup = () => target.querySelector('aside.manager-rail').outerHTML;

const queries = createManagerQueries(() => target);
const { craftingParent, navButton, worldNavItem } = queries;
const { mountManager } = createManagerMounts({
  queries,
  component: () => Root,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: (nextStore) => {
    store = nextStore;
  },
});
const click = async (selector) => {
  (typeof selector === 'string' ? target.querySelector(selector) : selector).click();
  await settle();
};
const toolRules = async () => {
  await click(navButton('Gathering'));
  await click(navButton('Tool Rules'));
};

/** Open a world catalogue whose leg holds one shared record. */
async function worldCatalogue(leg, record) {
  const entry = { id: record.id, entity: record, defaults: null, membershipCount: 1 };
  const seeded = { entities: true, defaults: true, membership: true };
  const systems = [{ systemId: 'alchemy', member: true, enabled: true }];
  store.viewState.update((state) => ({
    ...state,
    worldScope: {
      ...state.worldScope,
      [leg]: { available: true, seeded, entities: [record], entries: [{ ...entry, systems }] },
    },
  }));
  await settle();
  await click(worldNavItem(`${leg}-catalogue`));
}

/** Each route a GM reaches, mounted from the real root, so a route's own ground override shows. */
const ROUTES = {
  systems: () => click('.manager-scope-return'),
  recipes: () => click(craftingParent()),
  essences: () => click(navButton('Essence Rules')),
  'world essences': () => worldCatalogue('essence', { id: 'water', name: 'Water' }),
  'world tools': () => worldCatalogue('tool', { id: 'pick', name: 'Pick' }),
  tools: toolRules,
  'tool edit': async () => {
    await toolRules();
    await click('[data-manager-tool-id="pick"] [data-tool-edit-rules]');
  },
  checks: () => click(navButton('Checks')),
  downtime: () => click(worldNavItem('downtime')),
};

async function routePage(open) {
  if (mounted) unmount(mounted);
  target?.remove();
  mountManager([], { experimentalFeaturesEnabled: true, gatheringLibraryTools: [TOOL] });
  await settle();
  await open();
  const root = target.querySelector('[data-manager-view]');
  return managerShellPage({
    fabricateCss,
    scopedCss,
    view: root.dataset.managerView,
    header: root.querySelector('.fabricate-page-header').innerHTML,
    rail: '',
    productMarkup: root.querySelector('.manager-body').innerHTML,
  });
}

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

function page({ rail, collapsed = false, hostWidth = WIDE }) {
  return managerShellPage({
    fabricateCss,
    scopedCss,
    view: 'recipes',
    rail,
    bodyClass: collapsed ? 'is-rail-collapsed' : '',
    header: '<h1 class="manager-title">Recipes</h1>',
    productMarkup:
      '<main class="manager-main"></main><aside class="manager-inspector" data-probe-inspector></aside>',
    hostWidth,
  });
}

/** Runs IN THE PAGE: every fact the suite asserts, each element proven present before it is read. */
function measure() {
  const root = document.querySelector('.fabricate-manager');
  const probe = (property, value, read = property) => {
    const element = document.createElement('div');
    element.style.setProperty(property, value);
    element.style.borderStyle = 'solid';
    root.append(element);
    const resolved = getComputedStyle(element)[read];
    element.remove();
    return resolved;
  };
  const one = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error(`${selector} did not render`);
    return element;
  };
  const box = (element) => element.getBoundingClientRect().toJSON();
  const style = (element) => getComputedStyle(element);
  const pick = (element, keys) => Object.fromEntries(keys.map((key) => [key, style(element)[key]]));
  const KICKER = ['fontSize', 'letterSpacing', 'color', 'lineHeight', 'fontFamily'];
  const WELL = ['borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'paddingTop'];
  const toggleElement = one('[data-manager-rail-toggle]');
  const toggleBox = box(toggleElement);
  const hit = document.elementFromPoint(
    toggleBox.left + toggleBox.width / 2,
    toggleBox.top + toggleBox.height / 2
  );
  const well = document.querySelector('.manager-rail .fab-well');
  const kickers = [...document.querySelectorAll('.manager-rail .fab-kicker')];
  const trigger = document.querySelector('[data-manager-scope-select]');
  const value = trigger?.querySelector('.fabricate-select-value');
  const read = (selector, key) => {
    const element = document.querySelector(selector);
    return element && style(element)[key];
  };
  return {
    grounds: {
      ...Object.fromEntries(
        [0, 1, 2].map((n) => [
          `bg${n}`,
          probe('background', `var(--fab-bg-${n})`, 'backgroundColor'),
        ])
      ),
      rail: style(one('aside.manager-rail')).backgroundColor,
      railTitle: style(one('.manager-rail > .manager-rail-title')).backgroundColor,
      railBlock: style(one('.manager-rail > .manager-rail-block')).backgroundColor,
      main: style(one('.manager-main')).backgroundColor,
      header: style(one('.fabricate-page-header')).backgroundColor,
      inspector: [
        ...document.querySelectorAll(
          '[data-probe-inspector], .manager-inspector, .manager-scoped-list-inspector, .manager-tool-preview'
        ),
      ].map((element) => style(element).backgroundColor),
      band: style(one('.manager-titlebar')).backgroundColor,
    },
    tokens: {
      muted: probe('color', 'var(--fab-text-muted)'),
      border: probe('border-top-color', 'var(--fab-border)', 'borderTopColor'),
      uiFace: probe(
        'font-family',
        'var(--font-body, var(--font-primary, sans-serif))',
        'fontFamily'
      ),
      serif: probe('font-family', 'var(--fab-font-serif)', 'fontFamily'),
    },
    kickers: kickers.map((element) => ({ ...pick(element, KICKER), box: box(element) })),
    toggle: { box: toggleBox, hit: hit === toggleElement || toggleElement.contains(hit) },
    well: well && {
      facts: pick(well, [...WELL, 'backgroundColor']),
      box: box(well),
      clientLeft: well.clientLeft,
      clientWidth: well.clientWidth,
    },
    trigger: trigger && box(trigger),
    valueClipped: value ? value.scrollWidth > value.clientWidth : null,
    nav: box(one('.manager-rail .fabricate-nav')),
    title: style(one('.fabricate-page-header .manager-title')).lineHeight,
    railHeading: read('.manager-scope-card > .manager-title', 'lineHeight'),
    rowGlyph: read('.manager-nav-button > i', 'fontSize'),
    subGlyph: read('.manager-nav-subitem > i', 'fontSize'),
    rowLabel: read('.manager-nav-button > .manager-nav-label', 'fontSize'),
    subLabel: read('.manager-nav-subitem > .manager-nav-label', 'fontSize'),
    rows: [
      ...document.querySelectorAll(
        '.manager-rail .manager-nav-button:not(.is-expanded > .manager-nav-parent)'
      ),
    ]
      .filter((row) => row.offsetParent)
      .map((row) => ({ width: box(row).width, height: box(row).height })),
  };
}

async function laidOut(states) {
  const browser = await borrowBrowser();
  try {
    const tab = await browser.newPage({ viewport: { width: WIDE, height: 720 } });
    const results = {};
    for (const [name, html] of Object.entries(states)) {
      await tab.setContent(html, { waitUntil: 'load' });
      results[name] = await tab.evaluate(measure);
    }
    return results;
  } finally {
    await browser.close();
  }
}

const near = (actual, expected, what) =>
  assert.ok(Math.abs(actual - expected) < 0.5, `${what} measured ${actual}px, not ${expected}px`);

describe('the manager rail, against the design system', () => {
  let laid;
  let focusRuns;

  before(async () => {
    Rail = await managerComponent(RAIL);
    ({ createNavRailModel } = await managerModule(
      'src/ui/svelte/apps/manager/navRailModel.svelte.js'
    ));
    const states = {};
    mountRail();
    states.expanded = page({ rail: railMarkup() });
    states.stacked = page({ rail: railMarkup(), hostWidth: STACKED });
    mountRail({ collapsed: true });
    states.collapsed = page({ rail: railMarkup(), collapsed: true });
    mountRail({ collapsed: true, locked: true });
    states.lockedOpen = page({ rail: railMarkup() });
    mountRail({ system: SYSTEMS[1] });
    states.longName = page({ rail: railMarkup() });
    mountRail({ system: null });
    states.noSystem = page({ rail: railMarkup() });

    // Keyboard activation of a button is its click; focus is read after each.
    const navRail = mountRail();
    focusRuns = [];
    for (let run = 0; run < 2; run += 1) {
      toggle().focus();
      toggle().click();
      await settle();
      focusRuns.push({
        focused: document.activeElement === toggle(),
        pressed: toggle().getAttribute('aria-pressed'),
        collapsed: navRail.collapsedDisplay,
        well: Boolean(target.querySelector('.fab-well')),
      });
    }
    ({ Component: Root } = await managerComponents());
    for (const [route, open] of Object.entries(ROUTES)) states[route] = await routePage(open);
    laid = await laidOut(states);
  });

  after(() => {
    if (mounted) unmount(mounted);
    target?.remove();
    disposeManagerSuite();
  });

  it('draws both labels as Kickers: 8.5px, 0.11em, muted, 1.3, in the host UI face', () => {
    const { kickers, tokens } = laid.expanded;
    assert.equal(kickers.length, 3, 'the section, card and World labels are all Kickers');
    assert.notEqual(tokens.uiFace, tokens.serif, 'anti-vacuity: the two face probes differ');
    for (const kicker of kickers) {
      assert.equal(kicker.fontSize, '8.5px');
      near(parseFloat(kicker.letterSpacing), 8.5 * 0.11, 'the tracking');
      assert.equal(kicker.color, tokens.muted, 'the muted ink');
      near(parseFloat(kicker.lineHeight), 8.5 * 1.3, 'the line height');
      assert.equal(kicker.fontFamily, tokens.uiFace, 'the host UI face, not the serif');
    }
  });

  it('fits the card label beside the toggle on one line', () => {
    const { kickers, toggle: control } = laid.expanded;
    const card = kickers[1].box;
    assert.ok(card.height <= parseFloat(kickers[1].lineHeight) + 0.5, 'the label is one line');
    assert.ok(card.right <= control.box.left, 'the label ends before the toggle');
    const middle = card.top + card.height / 2;
    assert.ok(
      middle > control.box.top && middle < control.box.bottom,
      'the label sits level with the toggle'
    );
  });

  it('draws the expanded card as a Well: a 1px border edge, radius 9, padding 12, on bg-1', () => {
    const { well, tokens, grounds } = laid.expanded;
    assert.ok(well, 'the expanded rail renders the Well');
    assert.deepEqual(well.facts, {
      borderTopWidth: '1px',
      borderTopColor: tokens.border,
      borderTopLeftRadius: '9px',
      paddingTop: '12px',
      backgroundColor: grounds.bg1,
    });
  });

  it('keeps the select trigger at least 12px inside the Well’s clip edge', () => {
    const { well, trigger } = laid.expanded;
    assert.ok(well && trigger, 'the Well and the scope select rendered');
    const clipLeft = well.box.left + well.clientLeft;
    assert.ok(trigger.left - clipLeft >= 11.5, `${trigger.left - clipLeft}px on the left`);
    const clipRight = clipLeft + well.clientWidth;
    assert.ok(clipRight - trigger.right >= 11.5, `${clipRight - trigger.right}px on the right`);
  });

  it('draws no Well in the collapsed rail', () => {
    assert.equal(laid.collapsed.well, null, 'the collapsed rail draws the card without its Well');
    const shown = laid.collapsed.kickers.filter(({ box }) => box.width > 0);
    assert.deepEqual(shown, [], 'the collapsed rail hides every label, World included');
  });

  it('lets the toggle take the pointer in both states', () => {
    assert.ok(laid.collapsed.toggle.hit, 'the collapsed toggle is the hit target at its centre');
    assert.ok(laid.expanded.toggle.hit, 'the expanded toggle is the hit target at its centre');
  });

  it('keeps focus on the toggle and flips aria-pressed when activated in both directions', () => {
    assert.deepEqual(focusRuns, [
      { focused: true, pressed: 'true', collapsed: true, well: false },
      { focused: true, pressed: 'false', collapsed: false, well: true },
    ]);
  });

  it('renders the Well when a stored collapse is overridden by the route’s lock', () => {
    assert.ok(laid.lockedOpen.well, 'a locked-open rail displays expanded, Well included');
  });

  it('truncates a long system name without moving the nav', () => {
    assert.equal(laid.longName.valueClipped, true, 'the long name is clipped by its ellipsis');
    near(laid.longName.nav.top, laid.expanded.nav.top, 'the nav’s top');
    near(laid.longName.nav.width, laid.expanded.nav.width, 'the nav’s width');
  });

  it('lays the grounds: rail bg-1, main and header bg-0, inspector bg-2, band bg-0', () => {
    const { grounds } = laid.expanded;
    assert.notEqual(grounds.bg0, grounds.bg1, 'anti-vacuity: the bg-0 and bg-1 probes differ');
    assert.equal(grounds.rail, grounds.bg1);
    assert.equal(grounds.header, grounds.bg0);
    assert.deepEqual(grounds.inspector, [grounds.bg2]);
    assert.equal(grounds.band, grounds.bg0);
  });

  for (const route of Object.keys(ROUTES)) {
    it(`lays the same grounds on the ${route} route`, () => {
      const { bg0, bg2, main, header, inspector, band } = laid[route].grounds;
      assert.deepEqual({ main, header, band }, { main: bg0, header: bg0, band: bg0 });
      assert.ok(route === 'downtime' || inspector.length > 0, 'the route draws its inspector');
      for (const fill of inspector) assert.equal(fill, bg2, 'the inspector is bg-2');
    });
  }

  it('pins the stacked rail’s scope blocks on bg-1', () => {
    const { grounds } = laid.stacked;
    assert.equal(grounds.railTitle, grounds.bg1);
    assert.equal(grounds.railBlock, grounds.bg1);
  });

  it('sets the page title at line height normal and the rail heading at 1.2', () => {
    assert.equal(laid.expanded.title, 'normal');
    assert.ok(laid.noSystem.railHeading, 'the no-system card renders its heading');
    near(parseFloat(laid.noSystem.railHeading), 22 * 1.2, 'the rail heading’s line height');
  });

  // An open group's parent is the group box's own 30px row, so the rows measured are the plain ones.
  it('draws 12px glyphs and 12.5px labels in 34px rows, and 47×34 rows when collapsed', () => {
    assert.equal(laid.expanded.rowGlyph, '12px');
    assert.equal(laid.expanded.subGlyph, '12px');
    assert.equal(laid.expanded.rowLabel, '12.5px', 'the row label takes the labelled 12.5px rung');
    assert.equal(
      laid.expanded.subLabel,
      '12.5px',
      'the sub-item label takes the labelled 12.5px rung'
    );
    assert.ok(laid.expanded.rows.length > 0, 'the expanded rail renders rows');
    for (const row of laid.expanded.rows) near(row.height, 34, 'an expanded row');
    assert.ok(laid.collapsed.rows.length > 0, 'the collapsed rail renders rows');
    for (const row of laid.collapsed.rows) {
      near(row.width, 47, 'a collapsed row’s width');
      near(row.height, 34, 'a collapsed row’s height');
    }
  });
});
