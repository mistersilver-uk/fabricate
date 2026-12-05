/** The manager's title bar, extracted from the root into its own unit (issue 1777). */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { defineStructureContract } from '../helpers/structureContract.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const lang = JSON.parse(readFileSync(resolve(repoRoot, 'lang/en.json'), 'utf8'));

const ROOT = 'src/ui/svelte/apps/manager/CraftingSystemManagerRoot.svelte';
const TITLE_BAR = 'src/ui/svelte/apps/manager/ManagerTitleBar.svelte';
const APP_TITLE_BAR = 'src/ui/svelte/components/AppTitleBar.svelte';

/** Each node the title bar draws, addressed by its class or its hook, so a re-inline under either is seen. */
const TITLE_BAR_NODES = [
  { where: ['class', 'manager-titlebar'] },
  { where: ['data-manager-titlebar', true] },
  { where: ['class', 'manager-titlebar-badge'] },
  { where: ['data-manager-titlebar-premium', true] },
  { where: ['data-manager-titlebar-status', true] },
  { where: ['class', 'manager-titlebar-status-text'] },
];

describe('the title bar is drawn by ManagerTitleBar alone', () => {
  // V&A 3: the root renders no title-bar element; the same walk finds each one in the unit.
  defineStructureContract('the root renders ManagerTitleBar and none of its markup', ROOT, {
    renders: ['ManagerTitleBar'],
    rendersTimes: TITLE_BAR_NODES.map((locator) => [locator, 0]),
    spellsNo: ['manager-titlebar'],
    passesProps: [
      ['ManagerTitleBar', 'text'],
      ['ManagerTitleBar', 'premiumInstalled'],
      ['ManagerTitleBar', 'modeLabel'],
      ['ManagerTitleBar', 'recipeCount'],
      ['ManagerTitleBar', 'systemName'],
    ],
  });

  defineStructureContract(
    "ManagerTitleBar renders AppTitleBar and none of the band's markup",
    TITLE_BAR,
    {
      renders: ['AppTitleBar'],
      rendersTimes: TITLE_BAR_NODES.map((locator) => [locator, 0]),
      spellsNo: ['manager-titlebar'],
      requiresProp: ['text'],
    }
  );

  defineStructureContract('AppTitleBar draws each title-bar node once', APP_TITLE_BAR, {
    rendersTimes: TITLE_BAR_NODES.map((locator) => [locator, 1]),
  });
});

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-manager-title-bar-',
  rawModules: [...FOUNDRY_BRIDGE_RAW_MODULES, ...LOCALIZE_OR_RAW_MODULES],
  compiledModules: [APP_TITLE_BAR, TITLE_BAR],
  componentPath: TITLE_BAR,
});

/** The shipped English copy, so a swapped key reads as a different word. */
function text(key, fallback) {
  const value = key.split('.').reduce((node, part) => node?.[part], lang);
  return typeof value === 'string' ? value : fallback;
}

/** The harness globals, with `localize` reading the same shipped copy as `text`. */
async function setup() {
  await harness.setup();
  globalThis.game.i18n.localize = (key) => text(key, key);
}

const titleBarOf = (root) => root.querySelector('.manager-titlebar[data-manager-titlebar]');
const statusOf = (root) => root.querySelector('[data-manager-titlebar-status]');
const titlebar = lang.FABRICATE.Admin.Manager.Titlebar;

/** A node's name is its visually hidden text, so no node in the band carries `aria-label` (issue 2257 D4). */
function assertNoAriaLabel(root) {
  const labelled = [...titleBarOf(root).querySelectorAll('[aria-label]')];
  assert.deepEqual(
    labelled.map((node) => node.className),
    [],
    'no title-bar node carries aria-label'
  );
  assert.ok(!titleBarOf(root).hasAttribute('aria-label'), 'nor does the bar itself');
}

describe('ManagerTitleBar', () => {
  before(setup);
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  it('draws the named strip alone when nothing is installed or selected', async () => {
    const root = await harness.mount({ text });
    const bar = titleBarOf(root);
    assert.ok(Boolean(bar), 'the strip renders with its class and hook');
    assert.equal(bar.parentElement, root, 'it is a direct child of the manager root');
    assertNoAriaLabel(root);
    assert.ok(!root.querySelector('[data-manager-titlebar-premium]'), 'no premium mark');
    assert.ok(!statusOf(root), 'no status line without a selected system');
  });

  it('marks an installed companion with the shared PREMIUM span', async () => {
    const root = await harness.mount({ text, premiumInstalled: true });
    const badge = root.querySelector('[data-manager-titlebar-premium]');
    assert.equal(badge.tagName, 'SPAN', 'the mark is a bare span, not a Chip');
    assert.ok(badge.classList.contains('manager-titlebar-badge'), 'it rides the gold badge rule');
    assert.equal(badge.parentElement, titleBarOf(root));
    assert.equal(badge.children.length, 3, 'the mark, its hidden name and a hidden stop');
    const [mark, name, stop] = badge.children;
    assert.equal(mark.textContent, titlebar.Premium);
    assert.equal(mark.getAttribute('aria-hidden'), 'true', 'the visible mark is not read');
    assert.ok(name.classList.contains('visually-hidden'), 'the read name is hidden text');
    assert.ok(!name.hasAttribute('aria-hidden'), 'and is read');
    assert.equal(name.textContent, titlebar.PremiumStatus);
    assert.ok(stop.classList.contains('visually-hidden'), 'the stop that ends the name is hidden');
    assert.equal(
      stop.textContent,
      '.',
      'so the name is not read into the status prefix (issue 2422)'
    );
    assert.equal(badge.getAttribute('title'), titlebar.PremiumStatus);
    assertNoAriaLabel(root);
  });

  it('summarises the selected system as its mode, recipe count and name', async () => {
    const root = await harness.mount({
      text,
      modeLabel: 'Iterative',
      recipeCount: 3,
      systemName: 'Forgecraft',
    });
    const status = statusOf(root);
    assert.ok(status.classList.contains('manager-titlebar-status'));
    const prefix = status.firstElementChild;
    assert.ok(prefix.classList.contains('visually-hidden'), 'the status is named by hidden text');
    assert.equal(prefix.textContent, titlebar.Status, 'read before the visible value');
    assertNoAriaLabel(root);
    assert.equal(status.getAttribute('title'), 'Iterative · 3 recipes in Forgecraft');
    assert.equal(
      status.querySelector('.manager-titlebar-status-text').textContent,
      'Iterative · 3 recipes in Forgecraft'
    );
    assert.ok(
      !status.querySelector('.manager-titlebar-status-text').closest('[aria-hidden]'),
      'the value is read after the prefix'
    );
    const icon = status.querySelector('i.manager-titlebar-status-icon');
    assert.ok(icon.classList.contains('fa-circle-info'), 'an information glyph, not a die');
    assert.equal(icon.getAttribute('aria-hidden'), 'true');
  });

  it('interpolates the count and the name, singular and plural', async () => {
    const root = await harness.mount({
      text,
      modeLabel: 'Simple',
      recipeCount: 1,
      systemName: 'Ash',
    });
    const read = () => statusOf(root).querySelector('.manager-titlebar-status-text').textContent;
    assert.equal(read(), 'Simple · 1 recipe in Ash');
    await harness.setProps({ recipeCount: 0, systemName: 'Karrun Forgecraft' });
    assert.equal(read(), 'Simple · 0 recipes in Karrun Forgecraft');
    assert.equal(
      statusOf(root).getAttribute('title'),
      read(),
      'the title carries the full caption'
    );
  });

  it('draws the premium mark before the status line', async () => {
    const root = await harness.mount({
      text,
      premiumInstalled: true,
      modeLabel: 'Simple',
      recipeCount: 2,
      systemName: 'Ash',
    });
    const children = [...titleBarOf(root).children];
    assert.deepEqual(
      children.map((child) => child.className),
      ['manager-titlebar-badge', 'manager-titlebar-status']
    );
  });

  it('draws no status line without a resolution mode, whatever the recipe count', async () => {
    const root = await harness.mount({ text, modeLabel: '', recipeCount: 3, systemName: 'Ash' });
    assert.ok(!statusOf(root), 'no status line without a mode');
    await harness.setProps({ modeLabel: 'Simple' });
    assert.equal(
      statusOf(root).querySelector('.manager-titlebar-status-text').textContent,
      'Simple · 3 recipes in Ash'
    );
    await harness.setProps({ modeLabel: '' });
    assert.ok(!statusOf(root), 'the status line goes again with the mode');
  });
});

/** The band's rendered markup per state, comments removed, so a re-derivation draws no visible change (issue 2420). */
const BAR_OPEN = '<div class="manager-titlebar" data-manager-titlebar="">';
const PREMIUM_MARK =
  '<span class="manager-titlebar-badge" data-manager-titlebar-premium="" title="Fabricate Premium is installed and connected">' +
  '<span aria-hidden="true">PREMIUM</span>' +
  '<span class="visually-hidden">Fabricate Premium is installed and connected</span>' +
  '<span class="visually-hidden">.</span></span>';
const statusLine = (caption) =>
  `<span class="manager-titlebar-status" data-manager-titlebar-status="" title="${caption}">` +
  '<span class="visually-hidden">Selected system:</span> ' +
  '<i class="fas fa-circle-info manager-titlebar-status-icon" aria-hidden="true"></i> ' +
  `<span class="manager-titlebar-status-text">${caption}</span></span>`;

const LONG_NAME = 'The Grand Unified Alchemical Brotherhood of the Western Isle';
const MARKUP_PINS = [
  ['nothing installed or selected', {}, `${BAR_OPEN} </div>`],
  ['premium only', { premiumInstalled: true }, `${BAR_OPEN}${PREMIUM_MARK} </div>`],
  [
    'a mode with one recipe',
    { modeLabel: 'Routed by check', recipeCount: 1, systemName: 'Ash' },
    `${BAR_OPEN} ${statusLine('Routed by check · 1 recipe in Ash')}</div>`,
  ],
  [
    'premium with a mode and recipes',
    { premiumInstalled: true, modeLabel: 'Simple', recipeCount: 3, systemName: 'Forgecraft' },
    `${BAR_OPEN}${PREMIUM_MARK} ${statusLine('Simple · 3 recipes in Forgecraft')}</div>`,
  ],
  [
    'a long system name',
    { modeLabel: 'Iterative', recipeCount: 12, systemName: LONG_NAME },
    `${BAR_OPEN} ${statusLine(`Iterative · 12 recipes in ${LONG_NAME}`)}</div>`,
  ],
  [
    'a system name holding replacement patterns',
    { modeLabel: 'Simple', recipeCount: 2, systemName: 'R&D $& Co$$' },
    `${BAR_OPEN} ${statusLine('Simple · 2 recipes in R&amp;D $&amp; Co$$')}</div>`,
  ],
  [
    'recipes with no mode',
    { modeLabel: '', recipeCount: 3, systemName: 'Ash' },
    `${BAR_OPEN} </div>`,
  ],
];

describe('ManagerTitleBar markup pin', () => {
  before(setup);
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  for (const [state, props, markup] of MARKUP_PINS) {
    it(`draws the pinned markup: ${state}`, async () => {
      const root = await harness.mount({ text, ...props });
      assert.equal(root.innerHTML.replaceAll(/<!--[\s\S]*?-->/g, ''), markup);
    });
  }
});
