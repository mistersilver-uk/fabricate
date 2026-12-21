/**
 * `EditorTabs` `fill` on Fabricate's real Svelte runtime: the strip takes the `is-fill` hook and each
 * label its full text as a `title` only when `fill` is true, and nothing else changes: every tab keeps
 * its role, id, `aria-selected`, `aria-controls`, name, tab stop, mark and key handling.
 * Limit: happy-dom lays out nothing, so the equal widths are `editor-tabs-fill-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, tick } from 'svelte';

import { APP_LOCALIZER_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const PRIMITIVE = 'src/ui/svelte/components/EditorTabs.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-editor-tabs-fill-',
  rawModules: APP_LOCALIZER_RAW_MODULES,
  compiledModules: ['src/ui/svelte/components/Chip.svelte', PRIMITIVE],
  componentPath: PRIMITIVE,
});

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const TABS = Object.freeze([
  { id: 'characters', label: 'Characters', count: 3 },
  { id: 'groups', icon: 'fas fa-users', label: 'Group projects' },
  { id: 'history', label: 'Work history across every character and every project' },
]);
const BADGES = Object.freeze({ groups: { vehicle: 'dot', name: '1 issue' } });

const props = (extra = {}) => ({
  tabs: TABS,
  activeTab: 'groups',
  badges: BADGES,
  ariaLabel: 'Tracking sections',
  ...extra,
});
const tabsOf = (root) => [...root.querySelectorAll('[role="tab"]')];
/** A tab's label span: the hooked one under `fill`, else the one span that is not the count mark. */
const labelOf = (tab) =>
  tab.querySelector('.fabricate-tabs-label') ??
  tab.querySelector(':scope > span:not(.manager-editor-tab-count)');
const strip = (root) => root.querySelector('[role="tablist"]');
const press = (node, key) =>
  node.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key, bubbles: true }));

/** Everything a tab states for assistive technology and the keyboard, none of it drawn by `fill`. */
const contract = (root) =>
  tabsOf(root).map((tab) => ({
    id: tab.id,
    controls: tab.getAttribute('aria-controls'),
    selected: tab.getAttribute('aria-selected'),
    name: tab.getAttribute('aria-label'),
    stop: tab.getAttribute('tabindex'),
    type: tab.getAttribute('type'),
    hook: tab.getAttribute('data-editor-tab-button'),
    marks: tab.querySelectorAll('.manager-editor-tab-count, .manager-editor-tab-dot').length,
  }));

describe('EditorTabs fill', () => {
  it('writes no fill hook and no label title by default', async () => {
    const root = await harness.mount(props());
    assert.ok(!strip(root).classList.contains('is-fill'));
    assert.ok(tabsOf(root).every((tab) => !labelOf(tab).hasAttribute('title')));
  });

  it('leaves the label span with no class and no title attribute at all without fill', async () => {
    const root = await harness.mount(props());
    for (const tab of tabsOf(root)) {
      const label = labelOf(tab);
      assert.deepEqual(label.getAttributeNames(), []);
    }
  });

  it('marks the strip and gives each label its full text as a title when true', async () => {
    const root = await harness.mount(props({ fill: true }));
    assert.ok(strip(root).classList.contains('is-fill'));
    assert.ok(strip(root).classList.contains('fabricate-tabs'));
    assert.deepEqual(
      tabsOf(root).map((tab) => labelOf(tab).getAttribute('title')),
      TABS.map((tab) => tab.label)
    );
  });

  it('takes the hook and the titles off again when an update turns it false', async () => {
    const root = await harness.mount(props({ fill: true }));
    await harness.setProps({ fill: false });
    flushSync();
    await tick();
    assert.ok(!strip(root).classList.contains('is-fill'));
    assert.ok(
      tabsOf(root).every(
        (tab) =>
          !labelOf(tab).hasAttribute('title') &&
          !labelOf(tab).classList.contains('fabricate-tabs-label')
      )
    );
  });

  it('changes no role, id, name, tab stop, mark or aria relationship', async () => {
    const plain = contract(await harness.mount(props()));
    harness.remount();
    const filled = contract(await harness.mount(props({ fill: true })));
    assert.deepEqual(filled, plain);
    assert.equal(filled.length, TABS.length);
    assert.deepEqual(
      filled.map(({ selected }) => selected),
      ['false', 'true', 'false']
    );
  });

  it('keeps the tablist keys: arrows wrap, Home and End jump, each calling onSelect', async () => {
    const selected = [];
    const root = await harness.mount(
      props({
        fill: true,
        onSelect: (id) => {
          selected.push(id);
        },
      })
    );
    const [first, second, third] = tabsOf(root);
    press(second, 'ArrowRight');
    press(third, 'ArrowRight');
    press(first, 'ArrowLeft');
    press(second, 'Home');
    press(second, 'End');
    press(second, 'ArrowDown');
    assert.deepEqual(selected, ['history', 'characters', 'history', 'characters', 'history']);
  });

  it('keeps a tab’s description and its count mark beside a filled label', async () => {
    const root = await harness.mount(
      props({
        fill: true,
        annotated: true,
        tabs: TABS.map((tab) => ({ ...tab, tooltip: `About ${tab.id}` })),
      })
    );
    assert.equal(root.querySelectorAll('[role="tooltip"]').length, TABS.length);
    assert.equal(tabsOf(root)[0].querySelectorAll('.manager-editor-tab-count').length, 1);
    assert.ok(tabsOf(root).every((tab) => tab.hasAttribute('aria-describedby')));
  });
});
