// ratchet-exempt(file-size): the five-tab preview adds one id to every tab list the downtime suites pin
/** The Downtime route: the Core preview, and the companion contract. */

import { afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { flushSync, tick, unmount } from 'svelte';
import { createManagerExtensionsRegistry } from '../../src/ui/managerExtensions.js';
import { createPlayerExtensionsRegistry } from '../../src/ui/playerExtensions.js';
import { MANAGER_HOOKS } from '../../src/config/hooks.js';
import { censusDelta, censusOf, writeCensus } from '../helpers/domCensus.js';
import { createKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { shippedString, useShippedLocalization } from '../helpers/manager/managerLocalization.js';
import { downtimeProvider } from '../helpers/manager/managerStoreFake.js';
import {
  callsWithoutRouteScopedClear,
  createManagerQueries,
  settleDowntimeProvider,
} from '../helpers/manager/managerQueries.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { DOWNTIME_NAV_CENSUS } from './manager-downtime-nav-census.js';
import {
  managerComponents,
  settleBetweenTests,
  titledIconButtons,
  assertNoTitledIconButton,
  settleRouteExit,
  compareStrings,
  swapI18n,
  useKeyedLocalization,
} from './manager-mounted-shared.js';

const DOWNTIME_NAV_CENSUS_FILE = resolve(import.meta.dirname, 'manager-downtime-nav-census.js');
// The first state the census walks, and the one the others are pinned as a difference from.
const DOWNTIME_NAV_CENSUS_BASE = 'the Core preview with its group opened off the route';

let Component;
let mounted;
const DOWNTIME = 'FABRICATE.Admin.Manager.World.Downtime';
/** The Core preview's tabs, by the key each one's copy sits under. */
const TAB_KEYS = ['Tracking', 'Activities', 'Boards', 'Factions', 'Settings'];
const CORE_TAB_IDS = TAB_KEYS.map((key) => key.toLowerCase());
/** Keyed copy, slots filled, for the next mount; the suite's `afterEach` restores the identity. */
const useKeyedCopy = () => useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
/** How far the stubbed rows sit below the stubbed nav's bottom edge. */
const NAV_BELOW_FOLD_PX = 80;
const PROVIDER_FAULT = new Error('provider exploded');

/**
 * happy-dom has no layout, so give the nav a 0..100 box and the named rows 150..180, below its
 * fold, and every other row a box inside it. Returns the undo.
 *
 * @param {string[]} belowFoldIds
 * @returns {() => void}
 */
function stubNavLayout(belowFoldIds) {
  const proto = globalThis.Element.prototype;
  const box = Object.getOwnPropertyDescriptor(proto, 'getBoundingClientRect');
  const htmlProto = globalThis.HTMLElement.prototype;
  const height = Object.getOwnPropertyDescriptor(htmlProto, 'clientHeight');
  proto.getBoundingClientRect = function stubbed() {
    let [top, bottom] = [10, 40];
    if (this.matches?.('.manager-nav')) [top, bottom] = [0, 100];
    else if (belowFoldIds.includes(this.id)) [top, bottom] = [150, 180];
    return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top };
  };
  Object.defineProperty(htmlProto, 'clientHeight', { configurable: true, get: () => 100 });
  const computed = globalThis.getComputedStyle;
  Object.defineProperty(globalThis, 'getComputedStyle', {
    configurable: true,
    writable: true,
    value: (element, ...rest) =>
      element.matches?.('.manager-nav')
        ? { overflowY: 'auto', position: 'static' }
        : computed(element, ...rest),
  });
  const scrollHeight = Object.getOwnPropertyDescriptor(htmlProto, 'scrollHeight');
  Object.defineProperty(htmlProto, 'scrollHeight', { configurable: true, get: () => 500 });
  return () => {
    Object.defineProperty(proto, 'getBoundingClientRect', box);
    Object.defineProperty(htmlProto, 'clientHeight', height);
    if (scrollHeight) Object.defineProperty(htmlProto, 'scrollHeight', scrollHeight);
    else delete htmlProto.scrollHeight;
    Object.defineProperty(globalThis, 'getComputedStyle', {
      configurable: true,
      writable: true,
      value: computed,
    });
  };
}

let target;
// The locators read `target` through a getter rather than a captured element.
const queries = createManagerQueries(() => target);
const {
  activeCompanionPanel,
  assertRailLockSurvivesPresses,
  assertRailLockedOpen,
  downtimeRailIds,
  downtimeTabIds,
  managerSubtitle,
  managerTitle,
  railBodyCollapsed,
  railToggleControl,
  worldNavItem,
} = queries;
const { mountDowntimeManager, mountManager } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

/** Register this route’s cases in `manager-mounted.test.js`’s one describe. */
export function registerDowntimeCases() {
  before(async () => {
    ({ Component } = await managerComponents());
  });

  afterEach(async () => {
    const titled = titledIconButtons();
    if (mounted) {
      unmount(mounted);
      mounted = null;
    }
    target?.remove();
    target = null;
    await settleBetweenTests();
    assertNoTitledIconButton(titled);
  });

  it('opens the read-only World Downtime preview with a secure CTA', async () => {
    const calls = [];
    const registry = createManagerExtensionsRegistry();
    const localized = new Map([
      [`${DOWNTIME}.Preview.Tracking.Subtitle`, 'Localized tracking subtitle'],
      ['FABRICATE.Admin.Manager.World.Downtime.Brand', 'Localized Fabricate Premium'],
      ['FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.Label', 'Localized tracking'],
      [
        'FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.AccessibleName',
        'Open {label} preview',
      ],
      [
        'FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.Tooltip',
        'Localized tracking tooltip',
      ],
    ]);
    const restoreI18n = swapI18n({ localize: (key) => localized.get(key) ?? key });
    mountDowntimeManager(calls, {}, {}, { managerExtensions: registry });

    worldNavItem('downtime').click();
    await settleRouteExit();

    assert.equal(target.querySelector('.fabricate-manager').dataset.managerView, 'world-downtime');
    // world-downtime is a two-column route.
    assert.ok(
      !target.querySelector('.manager-inspector'),
      'world-downtime renders no inspector aside — the guard and the released CSS column stay in step'
    );
    assert.equal(
      target.querySelector('.manager-header .manager-subtitle').textContent.trim(),
      'Localized tracking subtitle',
      'the world-downtime subtitle branch survives beside the counted World Parties one'
    );
    assert.equal(worldNavItem('parties').getAttribute('aria-current'), null);
    assert.equal(worldNavItem('downtime').getAttribute('aria-current'), 'page');
    assert.ok(
      !target.querySelector('[data-downtime-tab], [data-downtime-tablist]'),
      "the preview draws no tab strip: the rail's Downtime sub-items are the navigation"
    );
    assert.ok(!target.querySelector('[data-downtime-connected-studio]'), 'and no studio card');
    assert.deepEqual(downtimeRailIds(), CORE_TAB_IDS);
    assert.match(
      target.querySelector('.downtime-premium').textContent,
      /Localized Fabricate Premium/
    );
    assert.equal(
      target.querySelectorAll('[data-downtime-panel][id^="world-downtime-panel-"]').length,
      5,
      'every tab owns a stable panel IDREF even while inactive'
    );
    const panel = target.querySelector('[data-downtime-panel="tracking"]');
    assert.equal(panel.getAttribute('role'), 'region');
    assert.ok(
      target.querySelector(`#${panel.getAttribute('aria-labelledby')}`),
      'the panel is named by its rail sub-item label'
    );
    const cta = target.querySelector('.downtime-cta');
    assert.equal(cta.href, 'https://mistersilver-uk.github.io/fabricate/premium/#downtime');
    assert.equal(cta.target, '_blank');
    assert.equal(cta.rel, 'noopener noreferrer');
    assert.deepEqual(
      callsWithoutRouteScopedClear(calls),
      [],
      'the Core preview and tab interactions call no store write seam'
    );
    restoreI18n();
  });

  // The maintainer's own report was "all of the sub-tabs are missing".
  it('nests five locked Downtime previews in the rail and drives navigation from the rail', async () => {
    useKeyedCopy();
    const calls = [];
    mountDowntimeManager(calls, {}, {}, { managerExtensions: createManagerExtensionsRegistry() });

    assert.ok(
      !target.querySelector('[data-world-downtime-submenu]'),
      'the group stays collapsed until the route is entered, like the Travel group'
    );
    const parent = worldNavItem('downtime');
    assert.equal(
      parent.getAttribute('title'),
      rendered(`${DOWNTIME}.PremiumTooltip`),
      'the rail entry carries the premium tooltip the design puts on it'
    );
    assert.equal(parent.getAttribute('aria-controls'), 'manager-downtime-submenu');
    assert.equal(parent.getAttribute('aria-expanded'), 'false');
    assert.equal(
      parent.querySelector('[data-world-nav-premium]').textContent.trim(),
      rendered(`${DOWNTIME}.Premium`),
      'the premium mark is a WORD, not an icon a sighted reader loses'
    );
    assert.ok(!parent.hasAttribute('aria-label'), 'no override silences the chip');
    assert.equal(
      parent.getAttribute('aria-labelledby'),
      `manager-world-nav-downtime-label ${parent.querySelector('[data-world-nav-premium]').id}`,
      'the name is the label then the chip, by reference'
    );
    assert.equal(
      downtimeParentName(),
      ['Nav', 'Premium'].map((key) => rendered(`${DOWNTIME}.${key}`)).join(' '),
      'the preview name carries the chip'
    );
    assert.ok(
      parent.querySelector('[data-world-nav-premium]').classList.contains('manager-nav-premium'),
      'the premium chip is a vehicle of its own, named by the collapsed-rail hide'
    );
    assert.ok(
      !parent.querySelector('[data-world-nav-premium]').classList.contains('manager-nav-count'),
      'and does not borrow the record-count vehicle to inherit that hide'
    );

    parent.click();
    await settleRouteExit();

    assert.equal(parent.getAttribute('aria-expanded'), 'true');
    const subitems = Array.from(target.querySelectorAll('[data-world-downtime-item]'));
    assert.deepEqual(
      subitems.map((item) => item.dataset.worldDowntimeItem),
      CORE_TAB_IDS
    );
    assert.deepEqual(
      subitems.map((item) => item.id),
      [
        'manager-downtime-nav-tracking',
        'manager-downtime-nav-activities',
        'manager-downtime-nav-boards',
        'manager-downtime-nav-factions',
        'manager-downtime-nav-settings',
      ]
    );
    assert.deepEqual(
      subitems.map((item) => item.querySelector('.manager-nav-label').textContent.trim()),
      TAB_KEYS.map((tab) => rendered(`${DOWNTIME}.Tabs.${tab}.Label`))
    );
    assert.deepEqual(
      subitems.map((item) => item.getAttribute('title')),
      TAB_KEYS.map((tab) => rendered(`${DOWNTIME}.Tabs.${tab}.Tooltip`))
    );
    assert.ok(
      subitems.every((item) => Boolean(item.querySelector('[data-world-downtime-lock] .fa-lock'))),
      'every child carries the premium padlock'
    );
    // Core-fallback is untouched by the provider-mode naming. Core's preview keeps
    // its tab strip, which is where its accessible names and keyboard-visible tooltips already
    // live, so the rail sub-item states no `aria-label` here and keeps its visible label as its
    // accessible name.
    assert.deepEqual(
      subitems.map((item) => item.getAttribute('aria-label')),
      subitems.map(() => null),
      'no aria-label overrides the visible label in Core preview mode'
    );
    assert.ok(
      subitems.every((item) => item.tagName === 'BUTTON' && !item.disabled),
      'the padlock marks a premium preview on a WORKING control, never a disabled one'
    );
    assert.deepEqual(
      subitems.map((item) => item.getAttribute('aria-current')),
      ['true', null, null, null, null]
    );
    assert.equal(
      // The rail's own: the breadcrumb trail's leaf is the current page of its nav.
      target.querySelector('.manager-rail').querySelectorAll('[aria-current="page"]').length,
      1,
      'the route is current once — the children mark themselves within the set, not as pages'
    );

    const callout = target.querySelector('[data-world-downtime-callout]');
    assert.equal(
      callout.querySelector('.manager-nav-callout-kicker').textContent.trim(),
      rendered(`${DOWNTIME}.RailKicker`)
    );
    assert.ok(
      mentions(callout.textContent, `${DOWNTIME}.RailNote`),
      'the callout carries its note'
    );

    const unlock = target.querySelector('[data-downtime-unlock]');
    assert.equal(unlock.textContent.trim(), rendered(`${DOWNTIME}.Unlock`));
    assert.equal(unlock.href, 'https://mistersilver-uk.github.io/fabricate/premium/#downtime');
    assert.equal(unlock.target, '_blank');
    assert.equal(unlock.rel, 'noopener noreferrer');
    assert.equal(
      target.querySelector('.manager-header-actions').getAttribute('aria-label'),
      rendered(`${DOWNTIME}.Actions`),
      'un-suppressing the actions block for this route is what makes that label reachable'
    );

    // Every tab's header link and preview button open the Downtime section, and are named anchors.
    const DOWNTIME_PAGE = 'https://mistersilver-uk.github.io/fabricate/premium/#downtime';
    for (const tabId of CORE_TAB_IDS) {
      target.querySelector(`[data-world-downtime-item="${tabId}"]`).click();
      await settleRouteExit();
      const header = target.querySelector('[data-downtime-unlock]');
      const button = target.querySelector(`[data-downtime-panel="${tabId}"] .downtime-cta`);
      for (const link of [header, button]) {
        assert.equal(link.tagName, 'A', tabId);
        assert.equal(link.getAttribute('href'), DOWNTIME_PAGE, tabId);
        assert.equal(link.getAttribute('target'), '_blank', tabId);
        assert.equal(link.getAttribute('rel'), 'noopener noreferrer', tabId);
        assert.ok(link.textContent.trim().length > 0, `${tabId} link has no name`);
        assert.ok(link.tabIndex >= 0, `${tabId} link is not focusable`);
      }
    }
    target.querySelector('[data-world-downtime-item="tracking"]').click();
    await settleRouteExit();

    // Trigger one: the rail child.
    target.querySelector('[data-world-downtime-item="factions"]').click();
    await settleRouteExit();
    assert.equal(
      target.querySelector('[data-world-downtime-item="factions"]').getAttribute('aria-current'),
      'true'
    );
    assert.ok(Boolean(target.querySelector('[data-downtime-panel="factions"]:not([hidden])')));

    target.querySelector('[data-world-downtime-item="settings"]').click();
    await settleRouteExit();
    assert.equal(
      target.querySelector('[data-world-downtime-item="settings"]').getAttribute('aria-current'),
      'true'
    );
    assert.deepEqual(
      Array.from(target.querySelectorAll('[data-world-downtime-item]')).map((item) =>
        item.getAttribute('aria-current')
      ),
      [null, null, null, null, 'true']
    );
    assert.deepEqual(
      callsWithoutRouteScopedClear(calls),
      [],
      'the rail preview navigation calls no store write seam'
    );
  });

  it('titles the Downtime route after the preview on screen, in the header and the breadcrumb', async () => {
    useKeyedCopy();
    mountDowntimeManager([], {}, {}, { managerExtensions: createManagerExtensionsRegistry() });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const title = () => target.querySelector('.manager-header .manager-title').textContent.trim();
    const subtitle = () =>
      target.querySelector('.manager-header .manager-subtitle').textContent.trim();
    const leafCrumb = () => target.querySelector('[data-breadcrumb-downtime-tab]');

    assert.equal(
      target.querySelector('[data-breadcrumb-world]').textContent.trim(),
      rendered('FABRICATE.Admin.Manager.World.Breadcrumb'),
      'the crumb is its own string: the rail micro-label is the one authored in caps, not this'
    );
    for (const [index, tabId] of CORE_TAB_IDS.entries()) {
      if (index > 0) {
        target.querySelector(`[data-world-downtime-item="${tabId}"]`).click();
        await settleRouteExit();
      }
      const preview = `${DOWNTIME}.Preview.${TAB_KEYS[index]}`;
      assert.equal(title(), rendered(`${preview}.Title`), `${tabId} retitles the page`);
      assert.equal(subtitle(), rendered(`${preview}.Subtitle`), `${tabId} keeps its own subtitle`);
      const crumb = rendered(`${DOWNTIME}.Tabs.${TAB_KEYS[index]}.Label`);
      assert.equal(leafCrumb().textContent.trim(), crumb, `${tabId} retitles the crumb`);
      assert.equal(leafCrumb().dataset.breadcrumbDowntimeTab, tabId);
    }
  });

  it('renders every Downtime board row as thing, detail and reading, with its closing notes', async () => {
    useKeyedCopy();
    mountDowntimeManager([], {}, {}, { managerExtensions: createManagerExtensionsRegistry() });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const panel = (tabId) => target.querySelector(`[data-downtime-panel="${tabId}"]`);
    const rowsOf = (tabId) =>
      [...panel(tabId).querySelectorAll('[data-downtime-board-row]')].map((row) => [
        row.querySelector('.fabricate-list-row-name').textContent.trim(),
        row.querySelector('.downtime-board-row-secondary').textContent.trim(),
      ]);

    const preview = (tab) => `${DOWNTIME}.Preview.${tab}`;
    const boardRows = (tab) =>
      [1, 2, 3].map((row) =>
        ['Primary', 'Secondary'].map((field) => rendered(`${preview(tab)}.Rows.${row}.${field}`))
      );
    for (const tab of TAB_KEYS) assert.deepEqual(rowsOf(tab.toLowerCase()), boardRows(tab), tab);

    // The reading is each tab's own landmark: a status pill for the boards that have one, a
    // standing figure for Factions, and a switch or a limit for Settings.
    const readings = (tabId) =>
      [...panel(tabId).querySelectorAll('[data-downtime-board-row]')].map(
        (row) => row.querySelector('.fabricate-list-row-trailing')?.textContent.trim() ?? null
      );
    const valueOf = (tab, row) => rendered(`${preview(tab)}.Rows.${row}.Value`);
    for (const tab of ['Tracking', 'Activities', 'Boards']) {
      assert.deepEqual(
        readings(tab.toLowerCase()),
        [1, 2, 3].map((row) => valueOf(tab, row)),
        tab
      );
    }
    assert.deepEqual(readings('settings'), ['', '', valueOf('Settings', 3)]);
    assert.deepEqual(
      [...panel('factions').querySelectorAll('.fabricate-list-row-quantity')].map((node) =>
        node.textContent.trim()
      ),
      ['+34', '+12', '-28']
    );

    assert.ok(
      !panel('tracking').querySelector('[data-downtime-board-row] .fa-lock'),
      'a row shows its reading, not a padlock — the board locks once, in its PREVIEW badge'
    );
    assert.equal(
      panel('tracking').querySelectorAll('.downtime-board .fa-lock').length,
      1,
      'exactly one padlock on the board'
    );

    assert.equal(
      panel('tracking').querySelector('[data-downtime-board-subtitle]').textContent.trim(),
      rendered(`${preview('Tracking')}.PreviewSubtitle`)
    );
    assert.equal(
      panel('activities').querySelector('[data-downtime-board-subtitle]').textContent.trim(),
      rendered(`${preview('Activities')}.PreviewSubtitle`),
      'the board subtitle is per tab, not a single shared line'
    );
    const copy = (selector) => panel('tracking').querySelector(selector).textContent.trim();
    assert.deepEqual(
      ['[data-downtime-cta-note]', '[data-downtime-benefits-note]', '.downtime-preview-note'].map(
        copy
      ),
      ['SubscribeNote', 'BenefitsNote', 'PreviewNote'].map((key) => rendered(`${DOWNTIME}.${key}`)),
      'the closing notes, the preview note saying what unlocking gets you'
    );
    assert.equal(
      panel('factions').querySelector('.downtime-hero-copy h2').textContent.trim(),
      rendered(`${preview('Factions')}.Headline`)
    );
    assert.equal(
      copy('.downtime-feature-grid p'),
      rendered(`${preview('Tracking')}.Features.1.Description`)
    );

    // The tint travels with the SLOT, not the glyph.
    assert.deepEqual(
      Array.from(panel('tracking').querySelectorAll('[data-downtime-board-row]')).map(
        (row) => row.dataset.downtimeBoardRow
      ),
      ['tag', 'ember', 'warning']
    );
    assert.deepEqual(
      Array.from(panel('activities').querySelectorAll('[data-downtime-board-row]')).map(
        (row) => row.dataset.downtimeBoardRow
      ),
      ['ember', 'tag', 'vitality']
    );
    const marked = (tabId, tint, key) =>
      panel(tabId)
        .querySelector(`[data-medallion-tint="${key}"] .fa-house-chimney`)
        ?.closest(`[data-downtime-board-row="${tint}"]`);
    assert.ok(Boolean(marked('tracking', 'ember', 'ember')), 'the tint rides the row mark');
    assert.ok(Boolean(marked('activities', 'vitality', 'verdant')), 'another tab tints it again');
    assert.deepEqual(
      Array.from(panel('settings').querySelectorAll('.downtime-feature-icon')).map((icon) =>
        Array.from(icon.classList).find((name) => name.startsWith('is-tint-'))
      ),
      ['is-tint-accent', 'is-tint-info', 'is-tint-warning', 'is-tint-vitality']
    );
  });

  it('updates an open Downtime host and cleans each companion mount exactly once', async () => {
    const registry = createManagerExtensionsRegistry();
    const cleanups = [];
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const extension = downtimeProvider({
      mount({ target: mountTarget, tabId }) {
        mountTarget.textContent = `Mounted ${tabId}`;
        return () => cleanups.push(tabId);
      },
    });
    const unregister = registry.publicApi.registerWorldNavProvider(extension);
    await tick();
    await tick();
    flushSync();
    // The companion's own, already-localized tab label, read from the fixture it registered.
    assert.ok(target.textContent.includes(extension.tabs[0].label), target.innerHTML);
    assert.match(
      target.querySelector('[data-downtime-extension-panel]').textContent,
      /Mounted tracking/
    );
    // `[data-world-downtime-lock]` on the rail, not `.manager-editor-tab-lock` on the strip.
    assert.ok(
      !target.querySelector('[data-world-downtime-lock]'),
      'an installed companion never inherits the Core fallback lock treatment'
    );

    target.querySelector('#manager-downtime-nav-activities').click();
    await tick();
    flushSync();
    assert.deepEqual(cleanups, ['tracking']);
    assert.match(
      target.querySelector('[data-downtime-extension-panel]').textContent,
      /Mounted activities/
    );

    const mountedPanel = target.querySelector('[data-downtime-extension-panel="activities"]');
    mountedPanel.focus();
    assert.ok(
      document.activeElement === mountedPanel,
      'the companion panel owns focus before removal'
    );
    unregister();
    await settleDowntimeProvider();
    assert.deepEqual(cleanups, ['tracking', 'activities']);
    assert.ok(target.querySelector('[data-downtime-panel="activities"]'));
    assert.ok(
      document.activeElement === target.querySelector('[data-downtime-panel="activities"]'),
      'provider removal returns a focused companion panel to its active Core panel'
    );
  });

  // The other direction: the test above covers deregister, which resolves because the
  // `{#if coreFallback}` branch renders the strip.
  it('recovers focus onto the companion panel when a provider registers under a focused Core tab', async () => {
    const registry = createManagerExtensionsRegistry();
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const corePanel = target.querySelector('#world-downtime-panel-tracking');
    corePanel.focus();
    assert.ok(
      document.activeElement === corePanel,
      'pre-condition: focus is inside the host, on the Core panel the swap is about to remove'
    );

    registry.publicApi.registerWorldNavProvider(downtimeProvider());
    await settleDowntimeProvider();
    await settleDowntimeProvider();

    const region = target.querySelector('#world-downtime-panel-tracking');
    assert.ok(Boolean(region), 'the companion panel region replaced the Core preview panel');
    assert.ok(
      document.activeElement === region,
      'focus lands on the named region, not on the document body'
    );
  });

  // The rail's sub-items are the only switcher, so a GM would be stranded at a 56px rail.
  it('locks the rail open on the Downtime route in both modes, and never writes the stored collapse preference', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const settingWrites = [];
    mountDowntimeManager(
      [],
      {},
      {
        getSetting: (key) => key === 'managerRailCollapsed',
        setSetting: (key, value) => {
          settingWrites.push([key, value]);
        },
      },
      { managerExtensions: registry }
    );

    const railWrites = () => settingWrites.filter(([key]) => key === 'managerRailCollapsed');

    assert.ok(railBodyCollapsed(), 'pre-condition: this GM stored a collapsed rail');

    // MODE-scoped, half one: a provider registered while the GM is elsewhere locks nothing.
    const unregister = registry.publicApi.registerWorldNavProvider(downtimeProvider());
    await settleDowntimeProvider();
    assert.ok(railBodyCollapsed(), 'a companion on another route leaves the rail alone');
    assert.equal(railToggleControl().disabled, false);

    worldNavItem('downtime').click();
    await settleRouteExit();

    assertRailLockedOpen(railWrites);
    await assertRailLockSurvivesPresses(railWrites);

    unregister();
    await settleDowntimeProvider();

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.ok(railBodyCollapsed(), 'and the stored preference survived the whole visit');
    assert.deepEqual(railWrites(), []);
  });

  // Core's preview has no tab strip either: the rail's sub-items are its only switcher, so the rail
  // locks open there too, and a stored collapse is restored on leaving.
  it('locks the rail open over the Core preview route, and restores the stored collapse on leaving', async () => {
    useShippedLocalization();
    const settingWrites = [];
    mountDowntimeManager(
      [],
      {},
      {
        getSetting: (key) => key === 'managerRailCollapsed',
        setSetting: (key, value) => {
          settingWrites.push([key, value]);
        },
      }
    );
    const railWrites = () => settingWrites.filter(([key]) => key === 'managerRailCollapsed');
    assert.ok(railBodyCollapsed(), 'pre-condition: this GM stored a collapsed rail');

    worldNavItem('downtime').click();
    await settleRouteExit();

    assertRailLockedOpen(railWrites);
    await assertRailLockSurvivesPresses(railWrites);

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.ok(railBodyCollapsed(), 'and the stored preference survived the whole visit');
    assert.deepEqual(railWrites(), []);
  });

  // The second render site. `[data-manager-rail-toggle]` is written twice, once per
  // `{#if selectedSystem}` scope-card branch, and every mounted case above renders the first:
  // the store fixture always carries a selected system. Deleting the lock attributes from the
  // `{:else}` branch would therefore survive the rest of the suite and leave a dead control on a
  // state this route explicitly supports. `noSystems: true` is what renders that branch.
  it('locks the rail open on the companion route with no crafting system selected', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const settingWrites = [];
    registry.publicApi.registerWorldNavProvider(downtimeProvider({ ids: ['board'] }));
    mountDowntimeManager(
      [],
      { noSystems: true },
      {
        getSetting: (key) => key === 'managerRailCollapsed',
        setSetting: (key, value) => {
          settingWrites.push([key, value]);
        },
      },
      { managerExtensions: registry }
    );
    const railWrites = () => settingWrites.filter(([key]) => key === 'managerRailCollapsed');

    assert.ok(
      Boolean(target.querySelector('.manager-scope-card .manager-title')),
      'pre-condition: this is the no-system scope card, the branch the other cases never render'
    );
    assert.ok(railBodyCollapsed(), 'pre-condition: this GM stored a collapsed rail');

    worldNavItem('downtime').click();
    await settleRouteExit();

    assertRailLockedOpen(railWrites);
    await assertRailLockSurvivesPresses(railWrites);

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.ok(railBodyCollapsed(), 'and leaving the route restores the stored collapse here too');
    assert.deepEqual(railWrites(), []);
  });

  // Without the tab strip, at a 1330x900 Manager the Downtime sub-items render below the nav
  // scrollport, so the route's first visible state would offer no visible screen switcher. They
  // stay reachable by scrolling, so this is not stranding; it is one scroll, and Core does it.
  it('scrolls the active Downtime sub-item into view on entering the companion route', async () => {
    const restore = stubNavLayout(['manager-downtime-nav-ledger', 'manager-downtime-nav-crew']);
    try {
      const registry = createManagerExtensionsRegistry();
      registry.publicApi.registerWorldNavProvider(
        downtimeProvider({ prefix: 'Guild', ids: ['ledger', 'crew'] })
      );
      mountDowntimeManager([], {}, {}, { managerExtensions: registry });
      const nav = () => target.querySelector('.manager-nav');
      assert.equal(nav().scrollTop, 0, 'nothing is revealed while the GM is on another route');

      worldNavItem('downtime').click();
      await settleRouteExit();
      assert.equal(
        nav().scrollTop,
        NAV_BELOW_FOLD_PX,
        'entering the route reveals the active sub-item, by the smallest scroll that does it'
      );

      nav().scrollTop = 0;
      target.querySelector('#manager-downtime-nav-crew').click();
      await settleRouteExit();
      assert.equal(nav().scrollTop, NAV_BELOW_FOLD_PX, 'and switching screen follows the switcher');
    } finally {
      restore();
    }
  });

  // Every active row is revealed only when it is clipped, so the Core preview's row,
  // already in view, leaves the rail where it was.
  it('does not scroll the rail on the Core preview route while its row is in view', async () => {
    const restore = stubNavLayout([]);
    try {
      mountDowntimeManager([]);
      worldNavItem('downtime').click();
      await settleRouteExit();
      assert.equal(
        target.querySelector('.manager-nav').scrollTop,
        0,
        'the active row of the Core preview is already in view'
      );
    } finally {
      restore();
    }
  });

  // Where the premium signal lives. In the free module the title bar's badge
  // slot is empty and the rail chip is the loud gold sell; once a companion registers, the
  // loud signal moves to the title bar and the rail chip steps down to a quiet marker, so
  // the same word is only ever shouted in one place.
  it('moves the premium signal to the title bar when a companion registers', async () => {
    useKeyedCopy();
    const registry = createManagerExtensionsRegistry();
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });

    const titlebarPremium = () => target.querySelector('[data-manager-titlebar-premium]');
    const railChip = () => target.querySelector('[data-world-nav-premium]');
    const downtimeTitle = () => worldNavItem('downtime').getAttribute('title');

    assert.ok(!titlebarPremium(), 'the free module carries no premium badge in the title bar');
    assert.ok(
      !target.querySelector('[data-manager-titlebar-system]'),
      'and the crafting-system badge the rail already duplicates is gone from both states'
    );
    assert.equal(railChip().dataset.worldNavPremiumState, 'preview');
    assert.ok(
      !railChip().classList.contains('is-installed'),
      'the rail chip keeps its prominent treatment while Core is previewing the surface'
    );
    assert.equal(downtimeTitle(), rendered(`${DOWNTIME}.PremiumTooltip`));

    const unregister = registry.publicApi.registerWorldNavProvider(downtimeProvider());
    await settleDowntimeProvider();

    const premiumStatus = rendered('FABRICATE.Admin.Manager.Titlebar.PremiumStatus');
    assert.equal(
      titlebarPremium().querySelector('[aria-hidden="true"]').textContent,
      rendered('FABRICATE.Admin.Manager.Titlebar.Premium')
    );
    assert.equal(
      titlebarPremium().querySelector('.visually-hidden')?.textContent,
      premiumStatus,
      'the badge is named by visually hidden text, not aria-label'
    );
    assert.ok(!titlebarPremium().hasAttribute('aria-label'), 'the badge carries no aria-label');
    assert.equal(titlebarPremium().getAttribute('title'), premiumStatus);
    assert.ok(
      titlebarPremium().classList.contains('manager-titlebar-badge'),
      'the badge reuses the shared gold treatment rather than stating a second colour pair'
    );
    assert.equal(railChip().dataset.worldNavPremiumState, 'installed');
    assert.ok(railChip().classList.contains('is-installed'), 'and the rail chip mutes');
    assert.equal(
      railChip().textContent.trim(),
      rendered(`${DOWNTIME}.Premium`),
      'muted is not removed WHILE NOTHING ELSE CLAIMS THE TRACK — which is this case, because ' +
        'the shared factory declares no badge, so the rollup total is zero and suppressed. It ' +
        'is not a universal rule: a nonzero rollup replaces the chip outright, ' +
        "and the 'cell 1' rollup test pins that state"
    );
    assert.equal(
      downtimeTitle(),
      rendered(`${DOWNTIME}.InstalledTooltip`),
      'and the row stops offering to unlock what is already unlocked'
    );

    unregister();
    await settleDowntimeProvider();
    assert.ok(!titlebarPremium(), 'removing the companion takes the title-bar signal with it');
    assert.equal(railChip().dataset.worldNavPremiumState, 'preview');
    assert.equal(downtimeTitle(), rendered(`${DOWNTIME}.PremiumTooltip`));
  });

  // The badge is a claim about the MODULE.
  it('lights the title-bar premium badge for a surface Core does not host', async () => {
    useKeyedCopy();
    const registry = createManagerExtensionsRegistry();
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });

    registry.publicApi.registerWorldNavProvider(downtimeProvider({ id: 'crew-quarters' }));
    await settleDowntimeProvider();

    assert.equal(
      target.querySelector('[data-manager-titlebar-premium]')?.querySelector('[aria-hidden="true"]')
        ?.textContent,
      rendered('FABRICATE.Admin.Manager.Titlebar.Premium'),
      'an unrecognised companion surface still proves the premium module is installed'
    );
    assert.equal(
      target.querySelector('[data-world-nav-premium]').dataset.worldNavPremiumState,
      'preview',
      'but Core still holds the Downtime route, so its rail chip keeps the upgrade sell'
    );
    assert.equal(
      worldNavItem('downtime').getAttribute('title'),
      rendered(`${DOWNTIME}.PremiumTooltip`),
      'and the Downtime tooltip still describes the route it actually renders'
    );
  });

  // The badge reports the module.
  it('lights the title-bar premium badge for a companion registered ONLY in the player registry', async () => {
    useKeyedCopy();
    const playerExtensions = createPlayerExtensionsRegistry({ emitHook: () => {} });
    mountDowntimeManager(
      [],
      {},
      {},
      { managerExtensions: createManagerExtensionsRegistry(), playerExtensions }
    );

    assert.ok(
      !target.querySelector('[data-manager-titlebar-premium]'),
      'the free module still carries no badge'
    );

    const unregister = playerExtensions.publicApi.registerPlayerNavProvider({
      apiVersion: 1,
      id: 'downtime',
      tabs: [{ id: 'board', label: 'Downtime board', icon: 'fas fa-clock' }],
      mount: () => undefined,
    });
    await settleDowntimeProvider();

    assert.equal(
      target.querySelector('[data-manager-titlebar-premium]')?.querySelector('[aria-hidden="true"]')
        ?.textContent,
      rendered('FABRICATE.Admin.Manager.Titlebar.Premium'),
      'a player-window-only companion still proves the premium module is installed'
    );
    assert.equal(
      target.querySelector('[data-world-nav-premium]').dataset.worldNavPremiumState,
      'preview',
      'but Core still holds the Downtime route, so its rail chip keeps the upgrade sell'
    );

    unregister();
    await settleDowntimeProvider();
    assert.ok(
      !target.querySelector('[data-manager-titlebar-premium]'),
      'and removing the only companion takes the badge with it'
    );
  });

  it('contains mount faults, rejects invalid cleanup returns, and recovers with replacement tabs', async () => {
    const registry = createManagerExtensionsRegistry();
    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
      mountDowntimeManager([], {}, {}, { managerExtensions: registry });
      worldNavItem('downtime').click();
      await settleRouteExit();

      const unregisterBroken = registry.publicApi.registerWorldNavProvider(
        downtimeProvider({
          prefix: 'Broken',
          mount({ target: mountTarget }) {
            mountTarget.textContent = 'partial broken content';
            throw PROVIDER_FAULT;
          },
        })
      );
      await settleDowntimeProvider();
      assert.ok(target.querySelector('[data-downtime-panel="tracking"]'));
      assert.ok(!target.textContent.includes('Broken tracking'));
      assert.ok(!target.textContent.includes('partial broken content'));

      unregisterBroken();
      const unregisterInvalid = registry.publicApi.registerWorldNavProvider(
        downtimeProvider({
          prefix: 'Invalid',
          mount({ target: mountTarget }) {
            mountTarget.textContent = 'partial invalid content';
            return { dispose: true };
          },
        })
      );
      await settleDowntimeProvider();
      assert.ok(target.querySelector('[data-downtime-panel="tracking"]'));
      assert.ok(!target.textContent.includes('Invalid tracking'));
      assert.ok(!target.textContent.includes('partial invalid content'));

      unregisterInvalid();
      registry.publicApi.registerWorldNavProvider(
        downtimeProvider({
          prefix: 'Recovered',
          coreFallback: true,
          mount({ target: mountTarget, tabId }) {
            mountTarget.textContent = `Recovered ${tabId}`;
          },
        })
      );
      await settleDowntimeProvider();
      assert.match(target.textContent, /Recovered tracking/);
      assert.match(target.textContent, /Recovered activities/);
      // Again the RAIL padlock: the strip one is unrenderable in provider mode.
      assert.ok(
        !target.querySelector('[data-world-downtime-lock]'),
        'a companion cannot opt into Core-only fallback behavior with coreFallback'
      );
      const [[mountPath, fault], [refusalPath, refusal], ...rest] = errors;
      assert.deepEqual([fault, refusalPath, rest], [PROVIDER_FAULT, mountPath, []], 'one path');
      assert.ok(refusal instanceof TypeError, 'the invalid cleanup return is refused by type');
    } finally {
      console.error = originalError;
    }
  });

  it('continues to fallback after a cleanup throws and reports the fault once', async () => {
    const registry = createManagerExtensionsRegistry();
    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
      mountDowntimeManager([], {}, {}, { managerExtensions: registry });
      worldNavItem('downtime').click();
      await settleRouteExit();
      const unregister = registry.publicApi.registerWorldNavProvider(
        downtimeProvider({
          mount: () => () => {
            throw PROVIDER_FAULT;
          },
        })
      );
      await settleDowntimeProvider();

      unregister();
      await settleDowntimeProvider();
      assert.ok(target.querySelector('[data-downtime-panel="tracking"]'));
      assert.deepEqual(errors, [[errors[0][0], PROVIDER_FAULT]], 'reported once, as itself');
    } finally {
      console.error = originalError;
    }
  });

  it('runs companion cleanup while its target is connected on route exit and manager destruction', async () => {
    const registry = createManagerExtensionsRegistry();
    const cleanupConnections = [];
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        mount:
          ({ target: mountTarget }) =>
          () =>
            cleanupConnections.push(mountTarget.isConnected),
      })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.deepEqual(cleanupConnections, [true], 'route exit cleans before removing the target');

    worldNavItem('downtime').click();
    await settleRouteExit();
    mounted.disposeDowntimeProviderBeforeRemoval();
    unmount(mounted);
    mounted = null;
    assert.deepEqual(
      cleanupConnections,
      [true, true],
      'manager destruction cleans exactly once while the target remains connected'
    );
  });

  it('renders a provider-declared tab set of any size in the rail, and renders no tab strip', async () => {
    const registry = createManagerExtensionsRegistry();
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ prefix: 'Guild', ids: ['ledger', 'crew'] })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    assert.deepEqual(
      downtimeRailIds(),
      ['ledger', 'crew'],
      'the rail renders the provider set, in the provider order'
    );
    // The strip is Core's preview navigation and is not rendered over a
    // companion's screens, so a provider's tab set is drawn exactly once.
    assert.deepEqual(
      downtimeTabIds(),
      [],
      'a companion navigates from the rail alone: Core renders no preview panels'
    );
    assert.ok(
      !target.querySelector('[data-downtime-tablist]'),
      'and no orphan tablist survives the strip'
    );
    const region = target.querySelector('#world-downtime-panel-ledger');
    assert.equal(region.getAttribute('role'), 'region', 'a tabpanel with no tablist is an orphan');
    assert.equal(
      region.getAttribute('tabindex'),
      '-1',
      'programmatically focusable for provider-swap recovery, but not a tab stop that scrolls nothing'
    );
    // WHERE EACH REQUIRED TAB FIELD LANDS.
    const railItem = target.querySelector('#manager-downtime-nav-ledger');
    assert.equal(
      railItem.getAttribute('aria-label'),
      'Open Guild ledger',
      'accessibleName names the rail sub-item, replacing its visible label'
    );
    assert.equal(
      railItem.getAttribute('title'),
      'Guild ledger tools',
      'and tooltip is that sub-item native tooltip'
    );
    // The REGION is named by the screen.
    // button would make the landmark inherit the button's whole accessible name and announce
    // "Open Guild ledger, region"; it points at the label span, which holds "Guild ledger".
    const labelSpan = railItem.querySelector('.manager-nav-label');
    assert.equal(labelSpan.id, 'manager-downtime-nav-label-ledger');
    assert.equal(
      region.getAttribute('aria-labelledby'),
      labelSpan.id,
      'the panel takes its name from the rail label, not from the rail button'
    );
    assert.notEqual(
      region.getAttribute('aria-labelledby'),
      railItem.id,
      'because the button name is an instruction and a landmark name is a screen'
    );
    assert.equal(
      labelSpan.textContent.trim(),
      'Guild ledger',
      'so the region resolves to the visible screen name'
    );
    assert.deepEqual(
      Array.from(target.querySelectorAll('[data-world-downtime-item] .manager-nav-label')).map(
        (label) => label.textContent.trim()
      ),
      ['Guild ledger', 'Guild crew'],
      'a companion label is already localized and is NOT run through Core lang resolution'
    );
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'an initial tab the provider does not declare falls back to its first tab, not an empty panel'
    );
    assert.ok(
      !target.querySelector('[data-world-downtime-lock]'),
      'nothing is padlocked when a companion owns the surface'
    );
    assert.ok(
      !target.querySelector('[data-world-downtime-callout]'),
      'the premium rail note advertises CORE preview and must not sit under companion screens'
    );

    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'crew',
      'the rail child still drives the provider tab it names'
    );
  });

  it('dresses the route in per-tab provider chrome and provider header actions', async () => {
    const registry = createManagerExtensionsRegistry();
    const selected = [];
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        prefix: 'Guild',
        ids: ['ledger', 'crew'],
        tab: (id) => ({
          title: `${id} title`,
          subtitle: `${id} subtitle`,
          breadcrumb: `${id} crumb`,
          actionsLabel: `${id} actions`,
          actions:
            id === 'ledger'
              ? [
                  {
                    id: 'post',
                    label: 'Post entry',
                    icon: 'fas fa-pen',
                    primary: true,
                    onSelect: (context) => selected.push(context),
                  },
                ]
              : [{ id: 'guide', label: 'Guild guide', href: 'https://example.test/guide' }],
        }),
      })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    assert.equal(managerTitle(), 'ledger title');
    assert.equal(managerSubtitle(), 'ledger subtitle');
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-tab]').textContent.trim(),
      'ledger crumb',
      'the leaf crumb names the tab, so it belongs to whoever owns the tab'
    );
    assert.equal(
      target.querySelector('.manager-header-actions').getAttribute('aria-label'),
      'ledger actions'
    );
    assert.ok(
      !target.querySelector('[data-downtime-unlock]'),
      'the Explore Premium pill is Core copy about Core, never shown over companion screens'
    );

    const post = target.querySelector('[data-manager-header-action="post"]');
    assert.equal(post.tagName, 'BUTTON');
    assert.ok(post.classList.contains('is-primary'));
    assert.ok(Boolean(post.querySelector('.fa-pen')), 'an action renders its own icon');
    post.click();
    assert.equal(selected.length, 1, 'onSelect runs on click');
    assert.equal(selected[0].actionId, 'post');
    assert.equal(selected[0].tabId, 'ledger', 'an action is told which tab invoked it');

    target.querySelector('#manager-downtime-nav-crew').click();
    await settleDowntimeProvider();
    assert.equal(managerTitle(), 'crew title', 'chrome is per tab, and follows the rail item');
    assert.equal(managerSubtitle(), 'crew subtitle');
    const guide = target.querySelector('[data-manager-header-action="guide"]');
    assert.equal(guide.tagName, 'A');
    assert.equal(guide.getAttribute('href'), 'https://example.test/guide');
    assert.equal(guide.getAttribute('target'), '_blank');
    assert.equal(guide.getAttribute('rel'), 'noopener noreferrer');
    assert.ok(
      !target.querySelector('[data-manager-header-action="post"]'),
      'the previous tab actions are replaced, not accumulated'
    );
  });

  // The chrome fixture every runtime-channel case below drills into.
  const COMPANION_EDITOR_CHROME = Object.freeze({
    title: 'Marn the Quartermaster',
    subtitle: 'Crew member · two projects in flight',
    breadcrumb: 'Marn',
    actionsLabel: 'Crew member actions',
    image: 'icons/commodities/treasure/token-gold-gem.webp',
    status: { label: 'Unsaved' },
    actions: Object.freeze([
      {
        id: 'back',
        label: 'Back to crew',
        tone: 'ghost',
        icon: 'fas fa-arrow-left',
        onSelect: () => {},
      },
      { id: 'delete', label: 'Delete', tone: 'danger', icon: 'fas fa-trash', onSelect: () => {} },
      { id: 'save', label: 'Save', tone: 'primary', disabled: true, onSelect: () => {} },
    ]),
  });

  // The provider every runtime-channel case registers: two tabs.
  function chromeChannelProvider(mounts) {
    return downtimeProvider({
      prefix: 'Guild',
      ids: ['ledger', 'crew'],
      tab: (id) => ({
        title: `${id} title`,
        subtitle: `${id} subtitle`,
        breadcrumb: `${id} crumb`,
        actionsLabel: `${id} actions`,
        actions: [{ id: 'new', label: 'New entry', primary: true, onSelect: () => {} }],
      }),
      mount: ({ context }) => {
        mounts.push(context);
      },
    });
  }

  const headerAction = (id) => target.querySelector(`[data-manager-header-action="${id}"]`);

  it('dresses the route from a live companion, through Core’s own header primitives', async () => {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1);
    assert.equal(managerTitle(), 'ledger title', 'the registered chrome still lands first');
    assert.ok(
      !target.querySelector('[data-downtime-chrome-heading]'),
      'and a route with no runtime artwork keeps the plain heading it has always had'
    );

    // The companion drills into its own editor and dresses CORE'S header for it.
    assert.equal(mounts[0].setRouteChrome(COMPANION_EDITOR_CHROME), true);
    await settleDowntimeProvider();

    assert.equal(
      mounts.length,
      1,
      'THE WHOLE POINT: new chrome, same mount — the editor state the header describes survives'
    );
    assert.equal(managerTitle(), 'Marn the Quartermaster');
    assert.equal(managerSubtitle(), 'Crew member · two projects in flight');
    assert.equal(
      target.querySelector('.manager-header-actions').getAttribute('aria-label'),
      'Crew member actions'
    );

    // ARTWORK, through the recipe editor's own identity block rather than a companion-only one.
    const heading = target.querySelector('[data-downtime-chrome-heading]');
    assert.ok(Boolean(heading), 'a drill-down renders the identity heading Core editors render');
    assert.ok(
      heading.classList.contains('manager-recipe-edit-heading'),
      'and reuses the shipped class, so it cannot drift away from the editors it matches'
    );
    const medallion = heading.querySelector('[data-medallion]');
    assert.equal(medallion.dataset.medallion, 'image');
    assert.equal(
      medallion.querySelector('img').getAttribute('src'),
      'icons/commodities/treasure/token-gold-gem.webp'
    );

    // The staged-changes chip is the manager's ONE chip, in the tone every Core editor uses.
    const status = target.querySelector('[data-downtime-chrome-status]');
    assert.ok(status.classList.contains('manager-chip'), 'a lookalike would be a second chip');
    assert.ok(status.classList.contains('is-warning'));
    assert.ok(status.classList.contains('is-truncated'), 'and truncates like Core’s own');
    assert.ok(status.classList.contains('is-header'), 'at the header’s 38 rung');
    assert.equal(status.textContent.trim(), 'Unsaved');
    assert.equal(
      status.getAttribute('title'),
      'Unsaved',
      'Core renders the string it is given — localization stays the companion’s'
    );

    // Core's own Back / Delete / Save treatments, reachable through the seam at last, on the
    // 38 rung Core's own header actions stand on.
    for (const id of ['back', 'delete', 'save']) {
      assert.ok(headerAction(id).classList.contains('is-size-38'), `${id} stands at 38`);
    }
    assert.ok(headerAction('back').classList.contains('is-ghost'));
    assert.ok(Boolean(headerAction('back').querySelector('.fa-arrow-left')));
    assert.ok(headerAction('delete').classList.contains('is-danger'));
    assert.ok(Boolean(headerAction('delete').querySelector('.fa-trash')));
    assert.ok(headerAction('save').classList.contains('is-primary'));
    assert.equal(headerAction('save').disabled, true, 'a Save that cannot save renders disabled');
    assert.ok(
      !headerAction('new'),
      'the tab’s registered actions are replaced by the drill-down’s, never accumulated'
    );

    // UNSETTING falls back to what the tab registered, with no second call and no remount.
    assert.equal(mounts[0].setRouteChrome(null), true);
    await settleDowntimeProvider();
    assert.equal(managerTitle(), 'ledger title');
    assert.equal(managerSubtitle(), 'ledger subtitle');
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-tab]').textContent.trim(),
      'ledger crumb'
    );
    assert.ok(!target.querySelector('[data-downtime-chrome-heading]'), 'the artwork goes with it');
    assert.ok(!target.querySelector('[data-downtime-chrome-status]'));
    assert.ok(Boolean(headerAction('new')), 'and the tab’s own actions come back');
    assert.equal(mounts.length, 1, 'unsetting is not a remount either');
  });

  it('draws every status chip in order, `status` first, and crowds the cluster only past one chip', async () => {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    const chips = () =>
      [...target.querySelectorAll('[data-downtime-chrome-status]')].map((chip) => ({
        text: chip.textContent.trim(),
        title: chip.getAttribute('title'),
        warning: chip.classList.contains('is-warning'),
        info: chip.classList.contains('is-info'),
        header: chip.classList.contains('is-header'),
      }));
    const group = () => target.querySelector('.manager-header-actions');

    mounts[0].setRouteChrome({
      status: { label: 'Person' },
      statuses: [
        { label: 'Unsaved', tooltip: 'Changes not yet saved' },
        { label: 'Draft', tone: 'info' },
      ],
    });
    await settleDowntimeProvider();
    assert.deepEqual(
      chips().map((chip) => chip.text),
      ['Person', 'Unsaved', 'Draft'],
      'the single status leads, then the list in the order given'
    );
    assert.deepEqual(chips()[1], {
      text: 'Unsaved',
      title: 'Changes not yet saved',
      warning: true,
      info: false,
      header: true,
    });
    assert.ok(chips()[2].info, 'an entry states its own tone');
    assert.ok(group().classList.contains('is-crowded'), 'several chips bound the cluster');

    mounts[0].setRouteChrome({ statuses: [{ label: 'Only one' }] });
    await settleDowntimeProvider();
    assert.deepEqual(
      chips().map((chip) => chip.text),
      ['Only one']
    );
    assert.ok(!group().classList.contains('is-crowded'), 'one chip leaves the cluster as it was');

    mounts[0].setRouteChrome({ title: 'No chips', statuses: [] });
    await settleDowntimeProvider();
    assert.equal(chips().length, 0, 'an empty list draws no chip');

    assert.throws(
      () => mounts[0].setRouteChrome({ statuses: [{ label: 'Fine' }, { label: '' }] }),
      TypeError
    );
    await settleDowntimeProvider();
    assert.equal(chips().length, 0, 'a refused list leaves the header as it was');
  });

  it('scopes runtime chrome to the mount that stated it, and refuses a malformed update', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    mounts[0].setRouteChrome(COMPANION_EDITOR_CHROME);
    await settleDowntimeProvider();
    assert.equal(managerTitle(), 'Marn the Quartermaster');

    // A tab switch ends the mount, so the chrome describing its editor ends with it. Arriving
    // on `crew` still wearing `Marn` would describe state the remount has already discarded.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(mounts.length, 2);
    assert.equal(managerTitle(), 'crew title');
    assert.ok(!target.querySelector('[data-downtime-chrome-heading]'));

    // …and the unmounted mount cannot repaint the screen the GM has moved on to.
    assert.equal(mounts[0].setRouteChrome({ title: 'Back from the dead' }), false);
    await settleDowntimeProvider();
    assert.equal(managerTitle(), 'crew title');

    // A malformed update is refused at the seam, with a message, changing nothing.
    const typo = 'subtitel';
    assert.throws(
      () => mounts[1].setRouteChrome({ title: 'Crew', [typo]: 'oops' }),
      (error) => error instanceof TypeError && error.message.includes(`"${typo}"`)
    );
    assert.throws(
      () => mounts[1].setRouteChrome({ status: { label: 'Unsaved', tone: 'urgent' } }),
      TypeError
    );
    await settleDowntimeProvider();
    assert.equal(managerTitle(), 'crew title', 'a refused update leaves the header as it was');
    assert.ok(!target.querySelector('[data-downtime-chrome-status]'));
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'crew',
      'and the surface is still mounted rather than faulted back to Core’s preview'
    );

    // Leaving the route ends the mount too, so Core's own preview never wears companion copy.
    mounts[1].setRouteChrome(COMPANION_EDITOR_CHROME);
    await settleDowntimeProvider();
    worldNavItem('parties').click();
    await settleRouteExit();
    // Asserted as the REFUSAL rather than as a header reading.
    assert.equal(
      mounts[1].setRouteChrome({ title: 'Still here' }),
      false,
      'leaving the route ends the mount, so its context cannot write chrome at all'
    );
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(managerTitle(), 'crew title', 'returning to the route starts from the tab again');
    assert.ok(!target.querySelector('[data-downtime-chrome-status]'));
  });

  it('hangs a drill-down under a tab crumb that takes the GM back up to it', async () => {
    // The breadcrumb's own half of the re-activation seam. The rail already offers
    // the click on the sub-item of the tab already on screen; a GM reading `... > Downtime >
    // Factions > Emberwatch` will press `Factions` for the same reason, and it is the same
    // question with the same answer. Core cannot pop the level itself — the drill-down is inside
    // the companion's target — so the crumb goes through the channel the rail goes through.
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    const events = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    const stop = mounts[0].onRouteReselect(() => events.push('pop'));
    await settleDowntimeProvider();

    // ON THE TAB'S OWN SCREEN THERE IS NO LEAF AND NOTHING TO GO BACK TO, so the crumb is a
    // span even though a handler is registered: it names the screen the GM is already on.
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-tab]').tagName.toLowerCase(),
      'span'
    );
    assert.ok(target.querySelector('[data-breadcrumb-downtime-leaf]') === null);

    // DRILLED IN, it becomes a button — and pressing it reaches the companion's own handler.
    assert.equal(mounts[0].setRouteChrome(COMPANION_EDITOR_CHROME), true);
    await settleDowntimeProvider();
    const crumb = target.querySelector('[data-breadcrumb-downtime-tab]');
    assert.equal(crumb.tagName.toLowerCase(), 'button');
    crumb.click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop'], 'the crumb does not reach the companion');
    assert.equal(mounts.length, 1, 'and it is a re-activation, not a remount');

    // AND IT IS NOT A ONE-SHOT, which is the property a crumb wired to a navigation would lose:
    crumb.click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop', 'pop']);

    // WITH THE HANDLER GONE it falls back to a span rather than leaving a dead button behind.
    stop();
    await settleDowntimeProvider();
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-tab]').tagName.toLowerCase(),
      'span'
    );
  });

  it('roots a World route at World, and never under Crafting Systems', async () => {
    // Two roots, not one. A trail for a World route must not lead with `Crafting Systems`, which
    // would read `Crafting Systems > World > Downtime > ...` to a GM configuring their world.
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    useKeyedCopy();
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const world = rendered('FABRICATE.Admin.Manager.World.Breadcrumb');
    const crumbs = () =>
      Array.from(target.querySelectorAll('.manager-breadcrumbs > *'))
        .filter((node) => node.tagName.toLowerCase() !== 'i')
        .map((node) => node.textContent.trim());
    assert.deepEqual(crumbs(), [world, rendered(`${DOWNTIME}.Title`), 'ledger crumb']);
    assert.equal(
      mentions(crumbs().join(' '), 'FABRICATE.Admin.Manager.Nav.Systems'),
      false,
      'a World route is still rooted at Crafting Systems'
    );

    // AND `World` NAVIGATES, because an intermediate crumb that names a reachable screen should
    // reach it — which is the rule every other crumb in this trail already follows.
    const worldCrumb = target.querySelector('[data-breadcrumb-world]');
    assert.equal(worldCrumb.tagName.toLowerCase(), 'button');
    worldCrumb.click();
    await settleRouteExit();
    assert.deepEqual(crumbs(), [world], 'the World crumb did not reach the World route');
    // ON THE WORLD ROUTE IT IS THE LEAF and stops being a control.
    assert.equal(target.querySelector('[data-breadcrumb-world]').tagName.toLowerCase(), 'span');
  });

  it('offers the rail sub-item of the tab already on screen to the companion', async () => {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    const events = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1);
    const stop = mounts[0].onRouteReselect(() => events.push('pop'));

    // A click on the tab already on screen. It is distinguishable from a first mount.
    target.querySelector('#manager-downtime-nav-ledger').click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop'], 'the rail click reaches the companion');
    assert.equal(mounts.length, 1, 'and is a re-activation, not a remount');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');

    target.querySelector('#manager-downtime-nav-ledger').click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop', 'pop'], 'it keeps working — this is not a one-shot');

    // A DIFFERENT sub-item is still a navigation, and must not be reported as a re-activation.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop', 'pop'], 'navigating away is not a re-activation');
    assert.equal(mounts.length, 2, 'it is a mount, which is the other half of the distinction');

    // The handler died with its mount, so the new one hears nothing it did not ask for.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop', 'pop'], 'a new mount inherits no listeners');

    stop();
    stop();
    const laterMount = mounts[1];
    laterMount.onRouteReselect(() => events.push('crew'));
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(events, ['pop', 'pop', 'crew']);
  });

  it('contains a throwing re-activation handler and keeps Core’s own click behaviour', async () => {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    mounts[0].onRouteReselect(() => {
      throw PROVIDER_FAULT;
    });

    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
      assert.doesNotThrow(() => target.querySelector('#manager-downtime-nav-ledger').click());
      await settleRouteExit();
    } finally {
      console.error = originalError;
    }
    assert.deepEqual(errors, [[errors[0][0], PROVIDER_FAULT]], 'reported once, as itself');
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'the rail still works and the surface is still the companion’s'
    );
  });

  // The mounted-companion fixture every navigation-guard case opens with.
  async function mountGuardedCompanion() {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1);
    return mounts;
  }

  const managerRoute = () => target.querySelector('.fabricate-manager').dataset.managerView;

  it('lets a companion with unsaved work refuse a tab switch and a route exit', async () => {
    const mounts = await mountGuardedCompanion();
    const asked = [];
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      return false;
    });

    // A TAB SWITCH. Before this seam the companion could prompt on the controls it owns and on
    // a rail re-activation, and had no say at all here: the panel was disposed and its draft
    // went with it.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(asked, ['tab'], 'the guard is told which kind of navigation it is refusing');
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'the GM stays on the screen holding the unsaved work'
    );
    assert.equal(mounts.length, 1, 'and the mount that owns it is never torn down');

    // A ROUTE EXIT, for a Core route that has nothing to do with Downtime.
    worldNavItem('parties').click();
    await settleRouteExit();
    assert.deepEqual(asked, ['tab', 'route'], 'leaving the route reports as a route exit');
    assert.equal(managerRoute(), 'world-downtime', 'the GM is still on the companion’s route');
    assert.equal(mounts.length, 1);
    assert.ok(Boolean(activeCompanionPanel()), 'and its panel was never disposed');
  });

  it('gets out of the way the moment the companion allows', async () => {
    const mounts = await mountGuardedCompanion();
    const asked = [];
    let allow = false;
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      return allow;
    });

    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');

    allow = true;
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(asked, ['tab', 'tab']);
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'crew',
      'an allowed navigation is the navigation that shipped, unchanged'
    );
    assert.equal(mounts.length, 2, 'and the destination tab mounts normally');

    // The guard died with the mount that registered it, so the new screen answers for itself.
    worldNavItem('parties').click();
    await settleRouteExit();
    assert.deepEqual(asked, ['tab', 'tab'], 'a new mount inherits no guard');
    assert.equal(managerRoute(), 'world');
  });

  it('waits for a companion’s own dialog before deciding', async () => {
    const mounts = await mountGuardedCompanion();
    let answer;
    mounts[0].onBeforeNavigate(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.equal(managerRoute(), 'world-downtime', 'nothing moves while the GM is being asked');

    // A SECOND navigation arriving mid-dialog resolves from the same answer rather than
    // stacking a second prompt on the first.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');

    answer(false);
    await settleRouteExit();
    assert.equal(managerRoute(), 'world-downtime', 'the GM keeps their unsaved work');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(mounts.length, 1);
  });

  /** THE COMPATIBILITY GUARANTEE at the Manager level. */
  it('asks nothing at all of a companion that registered no guard', async () => {
    const mounts = await mountGuardedCompanion();

    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'crew');
    assert.equal(mounts.length, 2);

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.equal(managerRoute(), 'world');

    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(managerRoute(), 'world-downtime');
    assert.equal(mounts.length, 3, 'every navigation completed, exactly as it did before');
  });

  it('never asks about a rail click that leaves the screen it is on', async () => {
    const mounts = await mountGuardedCompanion();
    const asked = [];
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      return false;
    });

    // The PARENT Downtime rail item, clicked while the route is already open. It states no
    // destination tab, so it navigates nowhere — and a guard that fired here would prompt the
    // GM about abandoning work they are not being asked to abandon.
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.deepEqual(asked, [], 're-entering the route the GM is already on is not a navigation');

    // Neither is re-activating the sub-item already on screen: that is `onRouteReselect`.
    target.querySelector('#manager-downtime-nav-ledger').click();
    await settleRouteExit();
    assert.deepEqual(asked, [], 'and neither is a re-activation of the tab already showing');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(mounts.length, 1);
  });

  it('drops a navigation guard when its mount ends, and when the companion unsubscribes', async () => {
    const mounts = await mountGuardedCompanion();
    const asked = [];
    const stop = mounts[0].onBeforeNavigate(() => {
      asked.push('ledger');
      return false;
    });

    stop();
    stop();
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.deepEqual(
      asked,
      [],
      'an unsubscribed guard is not consulted, and stopping twice is safe'
    );
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'crew');

    // The unmounted mount's context cannot register a new guard over the mount that replaced it.
    const staleStop = mounts[0].onBeforeNavigate(() => {
      asked.push('stale');
      return false;
    });
    assert.equal(typeof staleStop, 'function');
    worldNavItem('parties').click();
    await settleRouteExit();
    assert.deepEqual(asked, [], 'an unmounted context registers nothing');
    assert.equal(managerRoute(), 'world');
  });

  /** A COMPANION DEFECT MUST NEVER TRAP THE GM. */
  it('contains a throwing navigation guard and lets the GM leave', async () => {
    const mounts = await mountGuardedCompanion();
    mounts[0].onBeforeNavigate(() => {
      throw PROVIDER_FAULT;
    });

    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
      assert.doesNotThrow(() => worldNavItem('parties').click());
      await settleRouteExit();
    } finally {
      console.error = originalError;
    }
    assert.deepEqual(errors, [[errors[0][0], PROVIDER_FAULT]], 'reported once, as itself');
    assert.equal(managerRoute(), 'world', 'the GM is not stranded by a companion’s bug');
  });

  /** A companion sending the GM to another of its own tabs. */
  const downtimeSubitem = (tabId) => target.querySelector(`#manager-downtime-nav-${tabId}`);

  it('takes the GM to another of the companion’s own tabs, on the companion’s own request', async () => {
    const mounts = await mountGuardedCompanion();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');

    const moved = mounts[0].navigateToTab('crew');
    assert.equal(
      moved,
      true,
      'a request nobody has to be asked about is answered without asynchrony, as a click is'
    );
    await settleRouteExit();

    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'crew',
      'THE POINT: the companion drew a control that names another of its screens, and reached it'
    );
    assert.equal(mounts.length, 2, 'the destination mounts exactly as a rail click mounts it');
    assert.equal(mounts[1].tabId, 'crew', 'and is told which of its own tabs it is showing');
    assert.equal(managerRoute(), 'world-downtime');
    // The RAIL follows, which is what makes this a navigation rather than a panel swap.
    assert.equal(downtimeSubitem('crew').getAttribute('aria-current'), 'true');
    assert.equal(downtimeSubitem('ledger').getAttribute('aria-current'), null);
    assert.ok(downtimeSubitem('crew').classList.contains('is-active'));
  });

  it('offers the companion’s own guard the navigation the companion asked for', async () => {
    const mounts = await mountGuardedCompanion();
    const asked = [];
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      return false;
    });

    const moved = mounts[0].navigateToTab('crew');
    await settleRouteExit();
    assert.deepEqual(
      asked,
      ['tab'],
      'a companion holding unsaved work is asked about its OWN request, with the same reason'
    );
    assert.equal(moved, false, 'and is told plainly that nobody moved');
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'the GM stays on the screen holding the unsaved work'
    );
    assert.equal(mounts.length, 1, 'and the mount that owns it is never torn down');
    assert.equal(downtimeSubitem('ledger').getAttribute('aria-current'), 'true');
  });

  it('answers with a promise while the companion’s own dialog is still open', async () => {
    const mounts = await mountGuardedCompanion();
    let answer;
    mounts[0].onBeforeNavigate(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        })
    );

    const moved = mounts[0].navigateToTab('crew');
    // A BOOLEAN HERE WOULD BE A LIE. The veto is a dialog the GM has not answered.
    assert.equal(typeof moved?.then, 'function');
    await settleRouteExit();
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'and nothing moves while the GM is being asked'
    );

    answer(false);
    assert.equal(await moved, false, 'the promise resolves to the answer the GM actually gave');
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(mounts.length, 1);
  });

  it('re-activates the tab already on screen rather than remounting it', async () => {
    const mounts = await mountGuardedCompanion();
    const events = [];
    mounts[0].onRouteReselect(() => events.push('pop'));
    const asked = [];
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      return false;
    });

    assert.equal(mounts[0].navigateToTab('ledger'), true);
    await settleRouteExit();

    assert.deepEqual(events, ['pop'], 'the companion is offered its own re-activation');
    assert.equal(
      mounts.length,
      1,
      'THE POINT: no remount, so the drill-down the companion is popping out of still exists'
    );
    // The veto above is a POSITIVE CONTROL for the routing claim, not decoration.
    assert.deepEqual(asked, [], 'and no guard is asked about a navigation that goes nowhere');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
  });

  /** The guard calling back into the seam it is answering. */
  async function mountThreeTabCompanion() {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        prefix: 'Guild',
        ids: ['ledger', 'crew', 'writs'],
        mount: ({ context }) => {
          mounts.push(context);
        },
      })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1);
    return mounts;
  }

  it('refuses a redirect a guard asks for from inside its own body', async () => {
    const mounts = await mountThreeTabCompanion();
    const asked = [];
    const redirects = [];
    mounts[0].onBeforeNavigate((event) => {
      asked.push(event.reason);
      redirects.push(mounts[0].navigateToTab('writs'));
      return false;
    });

    // Before the refusal existed this recursed without bound.
    downtimeSubitem('crew').click();
    await settleRouteExit();

    assert.deepEqual(asked, ['tab'], 'the guard is asked once for the one navigation the GM made');
    assert.deepEqual(redirects, [false], 'and its own request is answered plainly, not nested');
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(mounts.length, 1, 'nobody moved: not to the GM’s tab, and not to the redirect');
  });

  it('never commits a redirect ahead of the veto that is still pending', async () => {
    const mounts = await mountThreeTabCompanion();
    let calls = 0;
    let redirect;
    mounts[0].onBeforeNavigate(() => {
      calls += 1;
      // The CONDITIONAL redirect, which is worse than the unbounded one: it terminates.
      if (calls > 1) return true;
      redirect = mounts[0].navigateToTab('writs');
      return false;
    });

    downtimeSubitem('crew').click();
    await settleRouteExit();

    assert.equal(calls, 1, 'the guard is never re-entered, so its second arm is never reached');
    assert.equal(redirect, false);
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'ledger',
      'THE POINT: the veto is what stands, and no route was committed while it was pending'
    );
    assert.equal(mounts.length, 1);
    assert.equal(downtimeSubitem('ledger').getAttribute('aria-current'), 'true');
  });

  it('cannot reach Core’s own tabs once its provider has unregistered', async () => {
    const registry = createManagerExtensionsRegistry();
    const mounts = [];
    const unregister = registry.publicApi.registerWorldNavProvider(chromeChannelProvider(mounts));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1);

    // WHY THIS CASE EXISTS, and why a made-up tab id could not replace it. Between the
    // unregistration and Core's re-render the mount is still the live one, and the tab list
    // Core is ABOUT to render is its own preview's — `tracking`, `activities`, `boards`,
    // `factions`, `settings`. Resolving membership from what Core renders rather than from the registered
    // provider would therefore hand a companion that is gone a working route onto
    // Core's own screens, which is the one destination this seam most clearly refuses.
    unregister();
    assert.equal(mounts[0].navigateToTab('tracking'), false, 'a Core preview tab is not its own');
    assert.equal(mounts[0].navigateToTab('ledger'), false, 'and neither is a tab it just lost');
    await settleRouteExit();
    assert.equal(mounts.length, 1, 'and nothing it asked for remounted it');
  });

  it('refuses a call from a mount that has already ended, and moves nobody', async () => {
    const mounts = await mountGuardedCompanion();
    downtimeSubitem('crew').click();
    await settleRouteExit();
    assert.equal(mounts.length, 2, 'the GM went somewhere, and the first mount ended');

    // The unmounted context, exactly as a companion would still be holding it.
    assert.equal(mounts[0].navigateToTab('ledger'), false);
    await settleRouteExit();
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'crew',
      'a stale context cannot drag the GM off the screen they chose'
    );
    assert.equal(mounts.length, 2, 'and nothing remounted');

    // POSITIVE CONTROL. Without it the `false` above passes just as well for a member that
    // never navigates anybody, which is the failure this suite has been bitten by before.
    assert.equal(mounts[1].navigateToTab('ledger'), true);
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(mounts.length, 3);
  });

  it('reaches the tabs this provider registered, and nothing else', async () => {
    const mounts = await mountGuardedCompanion();

    // `tracking` and `settings` are CORE'S OWN preview tab ids — real Downtime tabs.
    assert.equal(mounts[0].navigateToTab('tracking'), false);
    assert.equal(mounts[0].navigateToTab('settings'), false);
    assert.equal(mounts[0].navigateToTab('ledger-2'), false, 'and an id that exists nowhere');
    await settleRouteExit();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');
    assert.equal(managerRoute(), 'world-downtime', 'no Core route is reachable through the seam');
    assert.equal(mounts.length, 1, 'and nothing remounted on the way to refusing');

    // MALFORMED INPUT IS THE OTHER RULING, and it throws rather than answering.
    for (const malformed of [undefined, null, '', '   ', 7, ['crew']]) {
      assert.throws(
        () => mounts[0].navigateToTab(malformed),
        TypeError,
        `expected ${String(malformed)} to throw rather than answer`
      );
    }
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'ledger');

    assert.equal(
      mounts[0].navigateToTab('crew'),
      true,
      'positive control: the tabs this provider DID register are still reachable'
    );
  });

  it('re-points the route when a provider re-registers with a different tab set', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const unregisterFirst = registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ prefix: 'First', ids: ['alpha', 'beta'] })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    target.querySelector('#manager-downtime-nav-beta').click();
    await settleDowntimeProvider();
    assert.equal(activeCompanionPanel().dataset.downtimeExtensionPanel, 'beta');

    unregisterFirst();
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ prefix: 'Second', ids: ['gamma', 'delta', 'epsilon'] })
    );
    await settleDowntimeProvider();
    assert.deepEqual(downtimeRailIds(), ['gamma', 'delta', 'epsilon']);
    assert.deepEqual(downtimeTabIds(), [], 'and still no Core preview panels');
    assert.equal(
      activeCompanionPanel().dataset.downtimeExtensionPanel,
      'gamma',
      'an active tab the new set drops falls back to the first tab rather than rendering nothing'
    );
    assert.equal(
      managerTitle(),
      shippedString('FABRICATE.Admin.Manager.World.Downtime.Title'),
      'a replacement that declares no chrome gets Core naming the ROUTE, never the previous tab'
    );
    assert.equal(
      managerSubtitle(),
      '',
      'Core preview marketing copy never sits under a companion screen that declared none'
    );
  });

  it('restores Core preview parity when the last provider is removed', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const unregisterProvider = registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ prefix: 'Guild', ids: ['ledger', 'crew'] })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.deepEqual(downtimeRailIds(), ['ledger', 'crew']);
    assert.deepEqual(
      downtimeTabIds(),
      [],
      'the companion holds the surface, so Core draws no preview panels'
    );

    unregisterProvider();
    await settleDowntimeProvider();
    assert.deepEqual(downtimeTabIds(), CORE_TAB_IDS);
    assert.deepEqual(downtimeRailIds(), CORE_TAB_IDS);
    assert.equal(
      target.querySelector('[data-downtime-panel]:not([hidden])').dataset.downtimePanel,
      'tracking'
    );
    assert.equal(
      managerTitle(),
      shippedString('FABRICATE.Admin.Manager.World.Downtime.Preview.Tracking.Title')
    );
    assert.equal(
      managerSubtitle(),
      shippedString('FABRICATE.Admin.Manager.World.Downtime.Preview.Tracking.Subtitle')
    );
    assert.equal(
      target.querySelector('[data-breadcrumb-downtime-tab]').textContent.trim(),
      shippedString('FABRICATE.Admin.Manager.World.Downtime.Tabs.Tracking.Label')
    );
    assert.equal(
      target.querySelector('.manager-header-actions').getAttribute('aria-label'),
      shippedString('FABRICATE.Admin.Manager.World.Downtime.Actions')
    );
    assert.ok(
      Boolean(target.querySelector('[data-downtime-unlock]')),
      'Core reclaims its own Explore Premium action'
    );
    assert.equal(
      target.querySelectorAll('[data-world-downtime-lock] .fa-lock').length,
      5,
      'every Core rail child is padlocked again'
    );
    assert.ok(Boolean(target.querySelector('[data-world-downtime-callout]')));
  });

  it('supplies a frozen mount context and remounts when a companion requests it', async () => {
    const registry = createManagerExtensionsRegistry();
    const contexts = [];
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        ids: ['board'],
        mount: ({ context }) => {
          contexts.push(context);
        },
      })
    );
    globalThis.game.user = { isGM: true };
    try {
      mountDowntimeManager([], {}, {}, { managerExtensions: registry });
      worldNavItem('downtime').click();
      await settleRouteExit();

      assert.equal(contexts.length, 1);
      const [context] = contexts;
      assert.ok(Object.isFrozen(context), 'the context is frozen, so it cannot be written back');
      assert.deepEqual(Object.keys(context).sort(compareStrings), [
        'craftingSystemId',
        'isGM',
        // The runtime route-chrome channel is FUNCTIONS on the frozen context.
        'navigateToTab',
        'onBeforeNavigate',
        'onRouteReselect',
        'requestRemount',
        'revision',
        'route',
        'schemaVersion',
        'setRouteChrome',
        'surface',
        'surfaceId',
        'tabId',
      ]);
      assert.equal(typeof context.setRouteChrome, 'function');
      assert.equal(typeof context.onRouteReselect, 'function');
      assert.equal(typeof context.onBeforeNavigate, 'function');
      assert.equal(typeof context.navigateToTab, 'function');
      assert.equal(context.schemaVersion, 1);
      assert.equal(context.surface, 'manager');
      assert.equal(context.surfaceId, 'downtime');
      assert.equal(context.route, 'world-downtime');
      assert.equal(context.tabId, 'board');
      assert.equal(context.craftingSystemId, 'alchemy');
      assert.equal(context.isGM, true);
      assert.equal(context.revision, 0);

      context.requestRemount();
      await settleDowntimeProvider();
      assert.equal(contexts.length, 2, 'requestRemount re-runs mount for the active tab');
      assert.equal(contexts[1].revision, 1);
      assert.notEqual(contexts[1], context, 'each mount receives a fresh frozen context');
    } finally {
      delete globalThis.game.user;
    }
  });

  it('reports a null crafting system on the Downtime route when none is selected', async () => {
    const registry = createManagerExtensionsRegistry();
    const contexts = [];
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        ids: ['board'],
        mount: ({ context }) => {
          contexts.push(context);
        },
      })
    );
    mountDowntimeManager([], { noSystems: true }, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    assert.equal(contexts.length, 1, 'the route stays reachable with no crafting system selected');
    assert.equal(contexts[0].craftingSystemId, null);
    assert.equal(contexts[0].isGM, false, 'isGM reads the live Foundry user, defaulting closed');
  });

  it('publishes observational route hooks for mount, tab change and unmount', async () => {
    const hooks = [];
    const registry = createManagerExtensionsRegistry({
      emitHook: (name, payload) => hooks.push([name, payload]),
    });
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    assert.deepEqual(
      hooks.map(([name]) => name),
      [MANAGER_HOOKS.SURFACE_MOUNTED]
    );
    assert.deepEqual(hooks[0][1], {
      schemaVersion: 1,
      surfaceId: 'downtime',
      route: 'world-downtime',
      tabId: 'tracking',
      providerId: null,
      coreFallback: true,
    });

    target.querySelector('[data-world-downtime-item="factions"]').click();
    await settleDowntimeProvider();
    assert.equal(hooks[1][0], MANAGER_HOOKS.SURFACE_TAB_CHANGED);
    assert.equal(hooks[1][1].previousTabId, 'tracking');
    assert.equal(hooks[1][1].tabId, 'factions');

    const unregister = registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ ids: ['factions', 'ledger'] })
    );
    await settleDowntimeProvider();
    assert.deepEqual(
      hooks.slice(2).map(([name]) => name),
      [MANAGER_HOOKS.NAV_PROVIDER_REGISTERED],
      'adopting a provider that still declares the active tab moves no tab'
    );

    unregister();
    await settleDowntimeProvider();
    worldNavItem('parties').click();
    await settleRouteExit();
    const unmountEvent = hooks.find(([name]) => name === MANAGER_HOOKS.SURFACE_UNMOUNTED);
    assert.ok(Boolean(unmountEvent), 'leaving the route publishes the unmount hook');
    assert.equal(unmountEvent[1].tabId, 'factions');
    assert.equal(unmountEvent[1].coreFallback, true);
  });

  // -- Downtime rail tab badges --------------------------------------------

  const downtimeBadge = (tabId) => target.querySelector(`[data-world-downtime-badge="${tabId}"]`);
  const downtimeRollup = () => target.querySelector('[data-world-downtime-badge-total]');
  // A happy-dom approximation of accname (no CSS, so no `display: none`): `aria-labelledby` first,
  // referenced nodes read even when hidden, then a non-empty `aria-label`, then contents with an
  // `aria-hidden` child contributing nothing.
  function accessibleName(node, referenced = false) {
    const ids = node.getAttribute('aria-labelledby')?.trim();
    if (ids && !referenced) {
      const named = ids
        .split(/\s+/)
        .map((id) => accessibleName(target.querySelector(`#${id}`), true));
      return named.join(' ').replaceAll(/\s+/g, ' ').trim();
    }
    const own = node.getAttribute('aria-label')?.trim();
    if (own) return own;
    const parts = [];
    for (const child of node.childNodes) {
      if (child.nodeType === 3) parts.push(child.data);
      else if (child.nodeType === 1 && child.getAttribute('aria-hidden') !== 'true') {
        parts.push(accessibleName(child, true));
      }
    }
    return parts.join(' ').replaceAll(/\s+/g, ' ').trim();
  }
  const downtimeParentName = () => accessibleName(worldNavItem('downtime'));
  const keyed = (key, data = null) => rendered(`${DOWNTIME}.${key}`, data);
  const parentName = (key, data = null) => `${keyed('Nav')} ${keyed(key, data)}`;
  const downtimePremiumState = () =>
    target.querySelector('[data-world-nav-premium]')?.dataset.worldNavPremiumState;

  // The rollup fixture: three rendered tabs.
  function badgedDowntimeProvider(mounts = [], badges = { ledger: 3, crew: 2 }) {
    return downtimeProvider({
      prefix: 'Guild',
      ids: ['ledger', 'crew', 'writs'],
      tab: (id) =>
        badges[id] === undefined
          ? {}
          : { badge: { count: badges[id], accessibleName: `${badges[id]} waiting on ${id}` } },
      mount: ({ context }) => {
        mounts.push(context);
      },
    });
  }

  // Registered BEFORE the mount, so the Manager opens in provider mode on its default route —
  // which is the state the rollup exists for, and the one no navigation is needed to reach.
  async function mountBadgedDowntimeManager({ badges, mounts = [] } = {}) {
    const registry = createManagerExtensionsRegistry();
    registry.publicApi.registerWorldNavProvider(badgedDowntimeProvider(mounts, badges));
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    await settleDowntimeProvider();
    return { registry, mounts };
  }

  it('the runtime channel reaches the rail with no mount, never by remounting one', async () => {
    const mounts = [];
    const { registry } = await mountBadgedDowntimeManager({ mounts });

    // (a) THE HALF THAT KILLS THE WRITE-ONLY SINK. The disclosure toggle opens the group
    // without leaving the `systems` route, so nothing has mounted and the companion holds no
    // context at all — the registry-level setter is the only channel there is. An
    // implementation that renders `tab.badge` and never subscribes stops here.
    target.querySelector('[data-world-downtime-toggle]').click();
    await settleDowntimeProvider();
    assert.equal(mounts.length, 0, 'opening a disclosure is not a navigation, and not a mount');
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '3',
      'the tab’s REGISTERED badge is what the rail starts from'
    );

    assert.equal(
      registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', {
        count: 5,
        accessibleName: '5 claims waiting',
      }),
      true
    );
    await settleDowntimeProvider();
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '5',
      'the runtime badge reached the rail with no mount live anywhere'
    );
    assert.equal(mounts.length, 0, 'and stating one did not create one');

    // (b) The same call against a LIVE mount. `mounts.length === 1` is the assertion doing
    // the work: the host's mount effect keys on the context OBJECT and disposes the active
    // mount when it changes, so a replaced context is a remount and would push a second
    // entry. The identity clause below is entailed by the count, and kept as a cheap
    // restatement of what the count means.
    target.querySelector('#manager-downtime-nav-ledger').click();
    await settleRouteExit();
    assert.equal(mounts.length, 1, 'navigating to the companion’s screen mounts it once');
    const contextBefore = mounts[0];

    assert.equal(
      registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', {
        count: 9,
        accessibleName: '9 claims waiting',
      }),
      true
    );
    await settleDowntimeProvider();
    assert.equal(downtimeBadge('ledger').textContent.trim(), '9');
    assert.equal(
      mounts.length,
      1,
      'THE WHOLE POINT: a new badge, same mount — the screen the GM is looking at survives it'
    );
    assert.equal(mounts[0], contextBefore, 'and the context the companion holds is the same one');

    // SURVIVES A TAB CHANGE AND A ROUTE CHANGE. The requirement says so and nothing else here
    // pins it: every other cell states a badge and reads it back where it stands.
    target.querySelector('#manager-downtime-nav-crew').click();
    await settleRouteExit();
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '9',
      'a tab change ends a mount, and a badge is not scoped to one'
    );

    worldNavItem('parties').click();
    await settleRouteExit();
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '9',
      'leaving the route entirely does not clear it either — which is the whole reason the ' +
        'channel hangs off the registration rather than off the frozen mount context'
    );

    worldNavItem('downtime').click();
    await settleRouteExit();
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '9',
      'and it is still there on return'
    );
  });

  it('a badge is a description with a verbatim name, not part of the sub-item’s name', async () => {
    useShippedLocalization();
    // The fixture's `accessibleName` is a LIVE lang key.
    const VERBATIM_KEY = 'FABRICATE.Admin.Manager.World.Downtime.Nav';
    const registry = createManagerExtensionsRegistry();
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({
        prefix: 'Guild',
        ids: ['ledger', 'crew'],
        tab: (id) => ({
          badge:
            id === 'ledger'
              ? { count: 3, accessibleName: VERBATIM_KEY }
              : { count: 2, accessibleName: '2 crew idle' },
        }),
      })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();

    const badge = downtimeBadge('ledger');
    assert.equal(badge.getAttribute('role'), 'img', 'a marker needs a name of its own');
    // The same vehicle as its own sum. The parent's rollup is `navTabBadgeTotal`
    // over exactly these badges and draws as the issue pill; drawing the addends as
    // record counts made one fact two marks. The discriminator the Rail Marker Family states is
    // that this mark carries a count AND names its unit, which the `aria-label` above is.
    assert.ok(
      badge.classList.contains('manager-nav-issue-badge'),
      'a companion tab badge draws through the rail summary vehicle'
    );
    assert.ok(
      !badge.classList.contains('manager-nav-count'),
      'and not through the record-count vehicle, which is a bare numeral standing for records'
    );
    assert.equal(
      badge.getAttribute('aria-label'),
      VERBATIM_KEY,
      'a badge name is FINAL DISPLAY TEXT, rendered verbatim exactly as `label` is'
    );
    assert.notEqual(
      shippedString(VERBATIM_KEY),
      VERBATIM_KEY,
      'and that key really does resolve in the shipped lang file, so the assertion above has teeth'
    );

    // A DESCRIPTION, not a name. The sub-item's own accessible name stays the companion's
    // `accessibleName`; Core owns no word order in the companion's language, and
    // `aria-labelledby` with two IDREFs would concatenate them in Core's listed order.
    const railItem = target.querySelector('#manager-downtime-nav-ledger');
    assert.equal(railItem.getAttribute('aria-label'), 'Open Guild ledger');
    assert.equal(railItem.getAttribute('aria-describedby'), badge.id);
    assert.equal(badge.id, 'manager-downtime-nav-badge-ledger');
    assert.equal(
      target.querySelector(`#${badge.id}`).getAttribute('aria-label'),
      VERBATIM_KEY,
      'the IDREF resolves to the badge, and the description a GM hears is that same string'
    );
    assert.notEqual(
      downtimeBadge('crew').id,
      badge.id,
      'two badged tabs carry distinct ids, or one sub-item describes the other’s count'
    );
    assert.equal(downtimeBadge('crew').id, 'manager-downtime-nav-badge-crew');

    // NEVER A DESCENDANT OF THE LABEL SPAN. That span names the whole companion panel region,
    // so a badge nested inside it would silently rename the region to "Guild ledger 3".
    const labelSpan = target.querySelector('#manager-downtime-nav-label-ledger');
    assert.ok(!labelSpan.contains(badge), 'the badge is a SIBLING of the label, not a child of it');
    assert.equal(badge.parentElement, railItem, 'it sits in the row’s own trailing track');
    assert.equal(
      labelSpan.textContent.trim(),
      'Guild ledger',
      'so the visible label is unchanged by the badge beside it'
    );
    const region = target.querySelector('#world-downtime-panel-ledger');
    assert.equal(region.getAttribute('aria-labelledby'), labelSpan.id);
    assert.equal(
      target.querySelector(`#${region.getAttribute('aria-labelledby')}`).textContent.trim(),
      'Guild ledger',
      'and the panel region’s accessible name is unchanged by the badge’s presence'
    );
  });

  it('a stated zero renders the numeral, and clearing leaves no dangling IDREF', async () => {
    const registry = createManagerExtensionsRegistry();
    registry.publicApi.registerWorldNavProvider(
      downtimeProvider({ prefix: 'Guild', ids: ['ledger', 'crew'] })
    );
    mountDowntimeManager([], {}, {}, { managerExtensions: registry });
    worldNavItem('downtime').click();
    await settleRouteExit();
    const railItem = () => target.querySelector('#manager-downtime-nav-ledger');

    assert.ok(!downtimeBadge('ledger'), 'a tab stating no count renders no numeral');
    assert.ok(
      !railItem().hasAttribute('aria-describedby'),
      'and points no description at an element that is not there'
    );

    registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', {
      count: 3,
      accessibleName: '3 claims waiting',
    });
    await settleDowntimeProvider();
    assert.equal(downtimeBadge('ledger').textContent.trim(), '3');

    registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', {
      count: 0,
      accessibleName: 'Nothing waiting',
    });
    await settleDowntimeProvider();
    assert.equal(
      downtimeBadge('ledger').textContent.trim(),
      '0',
      'a stated zero is a POSITIVE statement about the tab: "0" means no records, and an ' +
        'absent numeral means no count was stated at all'
    );
    assert.equal(downtimeBadge('ledger').getAttribute('aria-label'), 'Nothing waiting');
    assert.equal(railItem().getAttribute('aria-describedby'), 'manager-downtime-nav-badge-ledger');

    registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', null);
    await settleDowntimeProvider();
    assert.ok(!downtimeBadge('ledger'), 'clearing a badge removes the element');
    assert.ok(
      !railItem().hasAttribute('aria-describedby'),
      'and takes the IDREF with it — no description pointing at a node that is gone'
    );
  });

  // The parent rollup, in six cells. Every one of them discriminates against an
  // implementation the other five accept, which is why they are written out rather than
  // folded into "the rollup shows when it should".
  describe('the Downtime parent rollup summarises what a closed disclosure hides', () => {
    it('cell 1 — renders the total on a fresh Manager, in place of the muted PREMIUM chip', async () => {
      useKeyedCopy();
      await mountBadgedDowntimeManager();

      const parent = worldNavItem('downtime');
      assert.equal(
        parent.getAttribute('aria-expanded'),
        'false',
        'the Downtime disclosure is closed on EVERY fresh Manager open, which is the state ' +
          'the rollup exists for'
      );
      const rollup = downtimeRollup();
      assert.equal(rollup.textContent.trim(), '5', '3 on ledger plus 2 on crew; writs has none');
      assert.equal(rollup.getAttribute('role'), 'img');
      assert.equal(
        rollup.getAttribute('aria-label'),
        keyed('BadgeTotalOther', { count: '5' }),
        'Core names the unit itself, generically: it cannot know whether a companion counts ' +
          'records or demands, and the summed value is heterogeneous across tabs'
      );
      assert.ok(
        rollup.classList.contains('manager-nav-issue-badge'),
        'the rail’s summary vehicle, which is the mark that survives the collapsed-rail hide'
      );
      assert.ok(
        !target.querySelector('[data-world-nav-premium]'),
        'the parent’s single trailing track carries EITHER the chip or the rollup, never both'
      );

      // An `aria-label` on the parent would replace its subtree and silence the rollup.
      assert.ok(!parent.hasAttribute('aria-label'), 'the name is computed, not overridden');
      assert.equal(downtimeParentName(), parentName('BadgeTotalOther', { count: '5' }));
    });

    it('cell 2 — opening the group removes the rollup, restores the chip, and reverts the name', async () => {
      useKeyedCopy();
      await mountBadgedDowntimeManager();
      target.querySelector('[data-world-downtime-toggle]').click();
      await settleDowntimeProvider();

      assert.ok(
        !downtimeRollup(),
        'the children are on screen carrying their own counts, so Core has nothing to summarise'
      );
      assert.equal(downtimePremiumState(), 'installed', 'and the muted chip has its track back');
      assert.equal(
        downtimeParentName(),
        parentName('Premium'),
        'the route name and the chip word, with no rollup count in it'
      );
    });

    it('cell 3 — collapsing the rail brings the rollup back even with the group open', async () => {
      useKeyedCopy();
      await mountBadgedDowntimeManager();
      target.querySelector('[data-world-downtime-toggle]').click();
      await settleDowntimeProvider();
      assert.ok(!downtimeRollup(), 'the starting state for this cell is the group OPEN');

      // `railLockedOpen` is false off the Downtime route, so the control is enabled here.
      railToggleControl().click();
      await settleDowntimeProvider();

      assert.ok(railBodyCollapsed(), 'the rail is genuinely collapsed');
      assert.equal(
        downtimeRollup().textContent.trim(),
        '5',
        'the SECOND disjunct, and the cell that kills an implementation carrying only ' +
          '`!railGroupExpanded.worldDowntime`: on a collapsed rail the submenu is hidden and ' +
          'the rollup is the group’s only surviving signal'
      );
      // The collapsed rail hides the label and the mark with `display: none`, which happy-dom
      // does not apply, so the name is proved by reference: both ids resolve, hidden or not.
      const [labelId, markId] = worldNavItem('downtime').getAttribute('aria-labelledby').split(' ');
      assert.equal(target.querySelector(`#${labelId}`).textContent.trim(), keyed('Nav'));
      assert.ok(target.querySelector(`#${markId}`) === downtimeRollup(), 'the mark that shows');
      assert.equal(downtimeParentName(), parentName('BadgeTotalOther', { count: '5' }));
      // Deliberately nothing about the sub-item badges: happy-dom applies no stylesheet.
    });

    it('cell 4 — a provider with no badges renders no rollup and keeps its chip', async () => {
      useKeyedCopy();
      await mountBadgedDowntimeManager({ badges: {} });

      assert.ok(
        !downtimeRollup(),
        'Core has nothing to summarise at zero, and a lone 0 pill in a 56px icon gutter is a ' +
          'mark drawing attention to nothing'
      );
      assert.equal(downtimePremiumState(), 'installed');
      assert.equal(
        downtimeParentName(),
        parentName('Premium'),
        'the installed chip is muted, not silent: its word is part of the row’s name'
      );
      assert.ok(!worldNavItem('downtime').hasAttribute('aria-label'));
    });

    it('cell 5 — the runtime layer OVERRIDES the registered one: 5 → 7 → 5, and never 10', async () => {
      useKeyedCopy();
      const mounts = [];
      const { registry } = await mountBadgedDowntimeManager({ mounts });
      assert.equal(downtimeRollup().textContent.trim(), '5');

      assert.equal(
        registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', {
          count: 5,
          accessibleName: '5 claims waiting',
        }),
        true
      );
      await settleDowntimeProvider();
      assert.equal(
        downtimeRollup().textContent.trim(),
        '7',
        'ledger’s runtime 5 REPLACES its registered 3; `sum(registered) + sum(runtime)` would ' +
          'render 10, and "changes the total" would accept it'
      );
      assert.equal(downtimeParentName(), parentName('BadgeTotalOther', { count: '7' }));
      assert.ok(!worldNavItem('downtime').hasAttribute('aria-label'));
      assert.equal(mounts.length, 0, 'with no mount live anywhere');

      registry.publicApi.setWorldNavTabBadge('downtime', 'ledger', null);
      await settleDowntimeProvider();
      assert.equal(
        downtimeRollup().textContent.trim(),
        '5',
        'and `null` clears the runtime layer, restoring the registered badge and the total'
      );
    });

    it('cell 6 — core-fallback renders no rollup and keeps the gold preview chip', async () => {
      // The cheap secondary form of the faulted-mount badge test, not the decisive one.
      mountDowntimeManager([], {}, {}, { managerExtensions: createManagerExtensionsRegistry() });
      await settleDowntimeProvider();

      assert.ok(!downtimeRollup(), 'Core does not summarise its own preview to itself');
      assert.equal(downtimePremiumState(), 'preview', 'and the loud gold sell is untouched');
    });
  });

  // The group's rendered DOM in each mode and disclosure state: the preview's padlocks
  // and note, a companion's badges, rollup and names, and which row is current, by value.
  it('emits the same Downtime group DOM, attribute for attribute, in each of its states', async () => {
    const openCore = () =>
      mountDowntimeManager([], {}, {}, { managerExtensions: createManagerExtensionsRegistry() });
    const press = async (control) => {
      control().click();
      await settleRouteExit();
    };
    const openToggle = () => target.querySelector('[data-world-downtime-toggle]');
    const states = {
      [DOWNTIME_NAV_CENSUS_BASE]: async () => {
        openCore();
        await press(openToggle);
      },
      'the Core preview with its group closed': async () => openCore(),
      'the Core preview on one of its own tabs': async () => {
        openCore();
        await press(() => worldNavItem('downtime'));
      },
      'a badged companion with its group closed': () => mountBadgedDowntimeManager(),
      'a badged companion on one of its own tabs': async () => {
        await mountBadgedDowntimeManager();
        await press(() => worldNavItem('downtime'));
      },
      'the Core preview with its group open on a collapsed rail': async () => {
        openCore();
        await press(openToggle);
        await press(railToggleControl);
      },
      'an unbadged companion with its group closed': () =>
        mountBadgedDowntimeManager({ badges: {} }),
      'a badged companion with its group open on a collapsed rail': async () => {
        await mountBadgedDowntimeManager();
        await press(openToggle);
        await press(railToggleControl);
      },
    };

    const censuses = {};
    for (const [state, open] of Object.entries(states)) {
      useKeyedCopy();
      await open();
      const group = target.querySelector('[data-world-downtime-section]');
      assert.ok(Boolean(group), `the Downtime group renders in "${state}"`);
      censuses[state] = censusOf(group);
      unmount(mounted);
      mounted = null;
      target.remove();
      target = null;
    }
    const base = censuses[DOWNTIME_NAV_CENSUS_BASE];
    const observed = {
      base,
      deltas: Object.fromEntries(
        Object.entries(censuses)
          .filter(([state]) => state !== DOWNTIME_NAV_CENSUS_BASE)
          .map(([state, census]) => [state, censusDelta(base, census)])
      ),
    };
    if (process.env.UPDATE_DOWNTIME_NAV_CENSUS) {
      writeCensus(DOWNTIME_NAV_CENSUS_FILE, 'downtime-nav', observed);
      return;
    }
    assert.deepEqual(
      observed,
      DOWNTIME_NAV_CENSUS,
      'the Downtime group’s emitted DOM moved. Re-derive the literal with ' +
        'UPDATE_DOWNTIME_NAV_CENSUS=1 node --conditions=browser --test ' +
        'tests/components/manager-mounted.test.js and say in the commit what moved and why.'
    );
  });

  // The reachable half of the badge render-site check. `manager-contract.test.js` counts the two
  // badge render sites; this is the state that proves the mode guard on them is doing work
  // rather than guarding an impossibility.
  it('a runtime badge stored while a mount is faulted skips Core’s preview row', async () => {
    useShippedLocalization();
    const registry = createManagerExtensionsRegistry();
    const errors = [];
    const originalError = console.error;
    console.error = (...args) => errors.push(args);
    try {
      mountDowntimeManager([], {}, {}, { managerExtensions: registry });
      registry.publicApi.registerWorldNavProvider(
        downtimeProvider({
          prefix: 'Broken',
          mount() {
            throw new Error('mount exploded');
          },
        })
      );
      worldNavItem('downtime').click();
      await settleRouteExit();

      assert.ok(errors.length > 0, 'the mount really did fault');
      assert.equal(
        downtimePremiumState(),
        'preview',
        'so Core took the surface back and is selling it again'
      );
      assert.deepEqual(
        downtimeTabIds(),
        CORE_TAB_IDS,
        'and Core is rendering its OWN five preview panels, which is the collision'
      );

      assert.equal(
        registry.publicApi.setWorldNavTabBadge('downtime', 'tracking', {
          count: 4,
          accessibleName: '4 claims waiting',
        }),
        true,
        'the faulted provider still holds the surface and still declares the tab, so the ' +
          'setter accepts and STORES: the store is not what protects the preview row'
      );
      await settleDowntimeProvider();

      assert.ok(
        !target.querySelector('[data-world-downtime-badge]'),
        'the render guard is: no companion count appears on a Core preview row'
      );
      assert.ok(
        !target.querySelector('[data-world-downtime-badge-total]'),
        'and no rollup summarises a set Core owns'
      );
      assert.equal(downtimePremiumState(), 'preview', 'so the gold upsell is exactly what it was');
    } finally {
      console.error = originalError;
    }
  });

  // The two keys the rollup reads. `text(key, fallback)` returns the FALLBACK
  // whenever `localize` hands the key back, so an implementation that renders every badge
  // correctly and ships none of these keys keeps every other test green while leaving
  // two strings untranslatable in every locale.
  it('the Downtime rollup keys are string leaves in the shipped lang file', () => {
    const base = 'FABRICATE.Admin.Manager.World.Downtime';
    for (const leaf of ['BadgeTotalOne', 'BadgeTotalOther']) {
      const key = `${base}.${leaf}`;
      assert.notEqual(
        shippedString(key),
        key,
        `${key} must be a string leaf in lang/en.json, or its fallback is untranslatable`
      );
      assert.ok(
        shippedString(key).includes('{count}'),
        `${leaf} must substitute the total rather than stating a number`
      );
    }
  });

  // -- The World > Downtime rail group needs no experimental setting ----------------------

  it('renders the whole Downtime group with the experimental setting off', () => {
    mountManager(
      [],
      { experimentalFeaturesEnabled: false },
      {},
      {
        managerExtensions: createManagerExtensionsRegistry(),
      }
    );

    for (const [selector, label] of [
      ['[data-world-downtime-section]', 'the group'],
      ['#manager-world-nav-downtime', 'the parent row'],
      ['#manager-downtime-toggle', 'the disclosure toggle'],
      ['.manager-nav-premium', 'the PREMIUM badge'],
    ]) {
      assert.ok(Boolean(target.querySelector(selector)), `${label} renders`);
    }
    worldNavItem('downtime').click();
    flushSync();
    assert.equal(downtimeRailIds().length, 5, 'and the five Core previews are its children');
    assert.ok(Boolean(target.querySelector('[data-world-downtime-callout]')));
  });
}
