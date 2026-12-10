/** THE CORE-FALLBACK DOWNTIME TAB STRIP'S ARIA CONTRACT. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { WORLD_DOWNTIME_PREVIEW_PROVIDER } from '../../src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

/** Settle the component after a dispatched DOM event, the way the mounted suites do. */
async function settle() {
  flushSync();
  await tick();
  flushSync();
}

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-downtime-tabs-a11y-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EditorTabs.svelte',
    'src/ui/svelte/components/InspectorCard.svelte',
    'src/ui/svelte/apps/manager/downtime/WorldDowntimeTabs.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/downtime/WorldDowntimeTabs.svelte',
});

let harnessLocalize;
before(async () => {
  await harness.setup();
  harnessLocalize = globalThis.game.i18n.localize;
});
after(() => harness.teardown());
afterEach(() => {
  globalThis.game.i18n.localize = harnessLocalize;
  harness.remount();
});

const TABS = Object.freeze([
  {
    id: 'tracking',
    label: 'L.tracking',
    accessibleName: 'A.tracking',
    tooltip: 'T.tracking',
    icon: 'fas fa-chart-line',
  },
  {
    id: 'activities',
    label: 'L.activities',
    accessibleName: 'A.activities',
    tooltip: 'T.activities',
    icon: 'fas fa-list',
  },
  {
    id: 'factions',
    label: 'L.factions',
    accessibleName: 'A.factions',
    tooltip: 'T.factions',
    icon: 'fas fa-flag',
  },
  {
    id: 'settings',
    label: 'L.settings',
    accessibleName: 'A.settings',
    tooltip: 'T.settings',
    icon: 'fas fa-gear',
  },
]);

const tabStops = (root) =>
  [...root.querySelectorAll('[data-downtime-tab]')].map((tab) => tab.getAttribute('tabindex'));

const selections = (root) =>
  [...root.querySelectorAll('[data-downtime-tab]')].map((tab) => tab.getAttribute('aria-selected'));

describe('the Downtime tab strip keeps its ARIA contract', () => {
  it('emits every tooltip OUTSIDE the tablist, while each button still points at its own', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'tracking', onSelect: () => {} });
    const tablist = root.querySelector('[data-downtime-tablist]');
    assert.ok(tablist, 'the strip renders a tablist');

    assert.equal(
      tablist.querySelectorAll('[role="tooltip"]').length,
      0,
      'a tablist may own only `tab`, so no tooltip may be inside it'
    );
    assert.equal(
      root.querySelectorAll('[role="tooltip"][data-downtime-tooltip]').length,
      TABS.length,
      'every tooltip is still rendered, as a sibling of the tablist'
    );
    assert.deepEqual(
      [...tablist.children].map((child) => child.getAttribute('role')),
      TABS.map(() => 'tab'),
      'the tablist owns tab buttons DIRECTLY, with no wrapper between'
    );

    // The association each button declares must survive the move.
    for (const tab of TABS) {
      const button = root.querySelector(`[data-downtime-tab="${tab.id}"]`);
      const describedBy = button.getAttribute('aria-describedby');
      assert.equal(describedBy, `world-downtime-tooltip-${tab.id}`);
      assert.ok(root.querySelector(`#${describedBy}`), `${describedBy} resolves to a real node`);
    }
  });

  it('draws the strip and its identity in one card on the page, keeping every hook', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'tracking', onSelect: () => {} });
    const card = root.querySelector('.downtime-tab-card');
    assert.ok(Boolean(card), 'the strip card keeps its class');
    assert.ok(card.classList.contains('fabricate-card'), 'the card is the shared card');
    assert.ok(!card.parentElement.closest('.fabricate-card'), 'a card on the page sits in no card');
    assert.ok(!card.querySelector('.fabricate-card, .fab-well'), 'the card holds no nested box');
    assert.ok(Boolean(card.querySelector('[data-downtime-connected-studio]')));
    assert.ok(Boolean(card.querySelector('[data-downtime-tablist]')));
    assert.equal(card.querySelectorAll('[data-downtime-tab]').length, TABS.length);
  });

  it('names the strip and every tab distinctly, and describes every tab', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'tracking', onSelect: () => {} });
    const names = [
      root.querySelector('[data-downtime-tablist]'),
      ...root.querySelectorAll('[data-downtime-tab]'),
    ].map((node) => node.getAttribute('aria-label') ?? '');
    assert.equal(names.length, TABS.length + 1);
    assert.ok(
      names.every((name) => name.trim() !== ''),
      `every name is non-empty: ${names}`
    );
    assert.equal(new Set(names).size, names.length, `every name is distinct: ${names}`);
    for (const tab of TABS) {
      const tip = root.querySelector(`[data-downtime-tooltip="${tab.id}"]`);
      assert.ok(tip?.textContent.trim(), `${tab.id} carries a non-empty description`);
      assert.equal(
        root.querySelector(`[data-downtime-tab="${tab.id}"] span`).textContent,
        tab.label,
        `${tab.id} falls back to its untranslated label`
      );
    }
  });

  it('labels, names and describes each of Core`s tabs from its own keys', async () => {
    // The tab fills its name's `{label}` slot itself.
    const restoreCopy = installKeyedI18n({ fillSlots: true });
    try {
      const { tabs } = WORLD_DOWNTIME_PREVIEW_PROVIDER;
      const root = await harness.mount({ tabs, activeTabId: 'tracking', onSelect: () => {} });
      const buttons = [...root.querySelectorAll('[data-downtime-tab]')];
      assert.deepEqual(
        buttons.map((button) => button.getAttribute('data-downtime-tab')),
        tabs.map((tab) => tab.id)
      );
      for (const [index, button] of buttons.entries()) {
        const tab = tabs[index];
        const visible = button.querySelector('span').textContent.trim();
        assert.equal(visible, rendered(tab.label));
        assert.equal(
          button.getAttribute('aria-label'),
          rendered(tab.accessibleName, { label: visible })
        );
        const tip = root.querySelector(`[data-downtime-tooltip="${tab.id}"]`);
        assert.equal(tip.textContent.trim(), rendered(tab.tooltip));
        assert.equal(
          button.querySelectorAll('.manager-editor-tab-lock[aria-hidden="true"]').length,
          1
        );
      }
      assert.equal(
        root.querySelector('[data-downtime-tablist]').getAttribute('aria-label'),
        rendered('FABRICATE.Admin.Manager.World.Downtime.Tablist')
      );
    } finally {
      restoreCopy();
    }
  });

  it('fills each accessible name`s {label} slot with the tab`s visible label', async () => {
    globalThis.game.i18n.localize = (key) =>
      key.startsWith('A.') ? '{label} (open)' : key.replace(/^L\./, 'Label ');
    const root = await harness.mount({ tabs: TABS, activeTabId: 'tracking', onSelect: () => {} });
    for (const tab of TABS) {
      const button = root.querySelector(`[data-downtime-tab="${tab.id}"]`);
      const visible = button.querySelector('span').textContent;
      assert.equal(button.getAttribute('aria-label'), `${visible} (open)`);
    }
  });

  it('keys every Core tab name through a lang string that carries the {label} slot', () => {
    const lang = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));
    const tabsLang = lang.FABRICATE.Admin.Manager.World.Downtime.Tabs;
    for (const tab of WORLD_DOWNTIME_PREVIEW_PROVIDER.tabs) {
      const key = tab.accessibleName.split('.').at(-2);
      assert.ok(tabsLang[key].AccessibleName.includes('{label}'), `${key} slots the label`);
    }
  });

  it('gives the ACTIVE tab the only tab stop', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'factions', onSelect: () => {} });
    assert.deepEqual(tabStops(root), ['-1', '-1', '0', '-1']);
    assert.deepEqual(selections(root), ['false', 'false', 'true', 'false']);
  });

  it('falls back to the FIRST tab when activeTabId names no rendered tab, and selects none', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'nonesuch', onSelect: () => {} });

    assert.deepEqual(
      tabStops(root),
      ['0', '-1', '-1', '-1'],
      'the strip must stay reachable by Tab even when the active id matches nothing'
    );
    // Bound to `activeTabId`, NOT to the fallback.
    assert.deepEqual(selections(root), ['false', 'false', 'false', 'false']);
  });

  it('keeps a tab stop when there is exactly one tab', async () => {
    const single = await harness.mount({
      tabs: [TABS[0]],
      activeTabId: 'nonesuch',
      onSelect: () => {},
    });
    assert.deepEqual(tabStops(single), ['0']);
  });

  it('renders no tabs and no orphan tooltips when the tab list is empty', async () => {
    const none = await harness.mount({ tabs: [], activeTabId: 'nonesuch', onSelect: () => {} });
    assert.equal(none.querySelectorAll('[data-downtime-tab]').length, 0);
    assert.equal(
      none.querySelectorAll('[role="tooltip"]').length,
      0,
      'no tabs means no tooltips, rather than an orphan tooltip list'
    );
  });

  it('shows one tooltip on focus and on hover, and hides it again', async () => {
    const root = await harness.mount({ tabs: TABS, activeTabId: 'tracking', onSelect: () => {} });
    const shown = () =>
      [...root.querySelectorAll('[data-downtime-tooltip]')]
        .filter((tip) => tip.classList.contains('is-described'))
        .map((tip) => tip.getAttribute('data-downtime-tooltip'));

    assert.deepEqual(shown(), [], 'nothing is described before any interaction');

    const activities = root.querySelector('[data-downtime-tab="activities"]');
    activities.dispatchEvent(new globalThis.Event('focus', { bubbles: false }));
    await settle();
    assert.deepEqual(shown(), ['activities'], 'focus describes exactly its own tab');

    activities.dispatchEvent(new globalThis.Event('blur', { bubbles: false }));
    await settle();
    assert.deepEqual(shown(), [], 'blur clears it');

    const factions = root.querySelector('[data-downtime-tab="factions"]');
    factions.dispatchEvent(new globalThis.MouseEvent('mouseenter'));
    await settle();
    assert.deepEqual(shown(), ['factions'], 'hover describes exactly its own tab');

    factions.dispatchEvent(new globalThis.MouseEvent('mouseleave'));
    // The strip keeps a left description for 150ms so the pointer can cross onto it.
    await new Promise((done) => setTimeout(done, 200));
    await settle();
    assert.deepEqual(shown(), [], 'mouseleave clears it');
  });
});
