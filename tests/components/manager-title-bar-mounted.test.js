/** The manager's title bar, extracted from the root into its own unit. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { resolutionModeLabel } from '../../src/ui/svelte/apps/manager/resolutionModeOptions.js';
import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { defineStructureContract } from '../helpers/structureContract.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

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
      ['ManagerTitleBar', 'premiumInstalled'],
      ['ManagerTitleBar', 'selectedSystem'],
      ['ManagerTitleBar', 'recipeCount'],
      ['ManagerTitleBar', 'gathering'],
    ],
  });

  defineStructureContract(
    "ManagerTitleBar renders AppTitleBar and none of the band's markup",
    TITLE_BAR,
    {
      renders: ['AppTitleBar'],
      rendersTimes: TITLE_BAR_NODES.map((locator) => [locator, 0]),
      spellsNo: ['manager-titlebar'],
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

/** The shell's localizer over the keyed stand-in, so a swapped key reads as a different token. */
const text = (key) => globalThis.game.i18n.localize(key);

/** The harness globals, with the keyed stand-in keeping each key's `{slot}`s for the bar to fill. */
async function setup() {
  await harness.setup();
  installKeyedI18n({ fillSlots: true });
}

const titleBarOf = (root) => root.querySelector('.manager-titlebar[data-manager-titlebar]');
const statusOf = (root) => root.querySelector('[data-manager-titlebar-status]');
const TITLEBAR = 'FABRICATE.Admin.Manager.Titlebar';
const titlebar = (key) => rendered(`${TITLEBAR}.${key}`);
const plural = (count) => (count === 1 ? 'One' : 'Other');
const caption = (mode, count, system) =>
  `${resolutionModeLabel(mode, text)} · ${rendered(`${TITLEBAR}.RecipesInSystem${plural(count)}`, { count: String(count), system })}`;
const gatheringCaption = (tasks, environments) =>
  `${rendered(`${TITLEBAR}.GatheringTasks${plural(tasks)}`, { count: String(tasks) })} · ${rendered(`${TITLEBAR}.GatheringEnvironments${plural(environments)}`, { count: String(environments) })}`;
/** A system in `mode` named `name`, as the shell hands it. */
const system = (resolutionMode, name) => ({ resolutionMode, name });
/** A gathering snapshot source with `on` enabled tasks, `off` switched-off ones and `places` environments. */
const gathering = (on, off, places) => ({
  slice: {
    tasks: [
      ...Array.from({ length: on }, (_, i) => ({ id: `t${i}` })),
      ...Array.from({ length: off }, (_, i) => ({ id: `o${i}`, enabled: false })),
    ],
  },
  environments: Array.from({ length: places }, (_, i) => ({ id: `e${i}` })),
});

/** A node's name is its visually hidden text, so no node in the band carries `aria-label`. */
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
    const root = await harness.mount({});
    const bar = titleBarOf(root);
    assert.ok(Boolean(bar), 'the strip renders with its class and hook');
    assert.equal(bar.parentElement, root, 'it is a direct child of the manager root');
    assertNoAriaLabel(root);
    assert.ok(!root.querySelector('[data-manager-titlebar-premium]'), 'no premium mark');
    assert.ok(!statusOf(root), 'no status line without a selected system');
  });

  it('marks an installed companion with the shared PREMIUM span', async () => {
    const root = await harness.mount({ premiumInstalled: true });
    const badge = root.querySelector('[data-manager-titlebar-premium]');
    assert.equal(badge.tagName, 'SPAN', 'the mark is a bare span, not a Chip');
    assert.ok(badge.classList.contains('manager-titlebar-badge'), 'it rides the gold badge rule');
    assert.equal(badge.parentElement, titleBarOf(root));
    assert.equal(badge.children.length, 3, 'the mark, its hidden name and a hidden stop');
    const [mark, name, stop] = badge.children;
    assert.equal(mark.textContent, titlebar('Premium'));
    assert.equal(mark.getAttribute('aria-hidden'), 'true', 'the visible mark is not read');
    assert.ok(name.classList.contains('visually-hidden'), 'the read name is hidden text');
    assert.ok(!name.hasAttribute('aria-hidden'), 'and is read');
    assert.equal(name.textContent, titlebar('PremiumStatus'));
    assert.ok(stop.classList.contains('visually-hidden'), 'the stop that ends the name is hidden');
    assert.equal(stop.textContent, '.', 'so the name is not read into the status prefix');
    assert.equal(badge.getAttribute('title'), titlebar('PremiumStatus'));
    assertNoAriaLabel(root);
  });

  it('summarises the selected system as its mode, recipe count and name off gathering', async () => {
    const root = await harness.mount({
      selectedSystem: system('iterative', 'Forgecraft'),
      recipeCount: 3,
    });
    const status = statusOf(root);
    assert.ok(status.classList.contains('manager-titlebar-status'));
    const prefix = status.firstElementChild;
    assert.ok(prefix.classList.contains('visually-hidden'), 'the status is named by hidden text');
    assert.equal(prefix.textContent, titlebar('Status'), 'read before the visible value');
    assertNoAriaLabel(root);
    assert.equal(status.getAttribute('title'), caption('iterative', 3, 'Forgecraft'));
    assert.equal(
      status.querySelector('.manager-titlebar-status-text').textContent,
      caption('iterative', 3, 'Forgecraft')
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
    const root = await harness.mount({ selectedSystem: system('simple', 'Ash'), recipeCount: 1 });
    const read = () => statusOf(root).querySelector('.manager-titlebar-status-text').textContent;
    assert.equal(read(), caption('simple', 1, 'Ash'));
    await harness.setProps({
      recipeCount: 0,
      selectedSystem: system('simple', 'Karrun Forgecraft'),
    });
    assert.equal(read(), caption('simple', 0, 'Karrun Forgecraft'));
    assert.equal(
      statusOf(root).getAttribute('title'),
      read(),
      'the title carries the full caption'
    );
  });

  it('draws the premium mark before the status line', async () => {
    const root = await harness.mount({
      premiumInstalled: true,
      selectedSystem: system('simple', 'Ash'),
      recipeCount: 2,
    });
    const children = [...titleBarOf(root).children];
    assert.deepEqual(
      children.map((child) => child.className),
      ['manager-titlebar-badge', 'manager-titlebar-status']
    );
  });

  it('counts enabled tasks and environments on a gathering screen, and recipes elsewhere', async () => {
    const root = await harness.mount({
      selectedSystem: system('routedByCheck', 'Ash'),
      recipeCount: 3,
      gathering: gathering(1, 2, 5),
    });
    const read = () => statusOf(root).querySelector('.manager-titlebar-status-text').textContent;
    assert.equal(read(), gatheringCaption(1, 5), 'switched-off tasks are not counted');
    await harness.setProps({ gathering: gathering(8, 0, 1) });
    assert.equal(read(), gatheringCaption(8, 1));
    await harness.setProps({ gathering: null });
    assert.equal(read(), caption('routedByCheck', 3, 'Ash'), 'leaving gathering restores recipes');
    await harness.setProps({ selectedSystem: null, gathering: gathering(1, 0, 1) });
    assert.ok(!statusOf(root), 'no system, no status line, even on a gathering screen');
  });

  it("leads a gathering screen's status with the nav's Gathering sprout", async () => {
    const root = await harness.mount({
      selectedSystem: system('simple', 'Ash'),
      gathering: gathering(1, 0, 1),
    });
    const icon = () => statusOf(root).querySelector('i.manager-titlebar-status-icon');
    assert.ok(icon().classList.contains('fa-seedling'));
    await harness.setProps({ gathering: null });
    assert.ok(icon().classList.contains('fa-circle-info'), 'elsewhere the information glyph');
  });

  it('claims no mode on a gathering screen of a world waiting for its upgrade', async () => {
    const waiting = { ...gathering(2, 0, 3), resolution: { mode: 'd100', source: 'none' } };
    const root = await harness.mount({
      selectedSystem: system('routedByCheck', 'Ash'),
      recipeCount: 4,
      gathering: waiting,
    });
    const shown = statusOf(root).querySelector('.manager-titlebar-status-text').textContent;
    assert.equal(shown, gatheringCaption(2, 3), 'the counts alone');
    for (const mode of ['routedByCheck', 'd100']) {
      assert.ok(!shown.includes(resolutionModeLabel(mode, text)), `no ${mode} word`);
    }
  });
});

/** The band's markup per state, comments removed, so a re-derivation draws no visible change; each
 * is read once the keyed copy is installed. */
const BAR_OPEN = '<div class="manager-titlebar" data-manager-titlebar="">';
const escapeText = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeAttr = (value) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
const PREMIUM_MARK =
  `<span class="manager-titlebar-badge" data-manager-titlebar-premium="" title="${escapeAttr(titlebar('PremiumStatus'))}">` +
  `<span aria-hidden="true">${escapeText(titlebar('Premium'))}</span>` +
  `<span class="visually-hidden">${escapeText(titlebar('PremiumStatus'))}</span>` +
  '<span class="visually-hidden">.</span></span>';
const statusLine = (shown, icon = 'fas fa-circle-info') =>
  `<span class="manager-titlebar-status" data-manager-titlebar-status="" title="${escapeAttr(shown)}">` +
  `<span class="visually-hidden">${escapeText(titlebar('Status'))}</span> ` +
  `<i aria-hidden="true" class="${icon} manager-titlebar-status-icon"></i> ` +
  `<span class="manager-titlebar-status-text">${escapeText(shown)}</span></span>`;

const LONG_NAME = 'The Grand Unified Alchemical Brotherhood of the Western Isle';
const MARKUP_PINS = [
  ['nothing installed or selected', {}, () => `${BAR_OPEN} </div>`],
  ['premium only', { premiumInstalled: true }, () => `${BAR_OPEN}${PREMIUM_MARK} </div>`],
  [
    'a mode with one recipe',
    { selectedSystem: system('routedByCheck', 'Ash'), recipeCount: 1 },
    () => `${BAR_OPEN} ${statusLine(caption('routedByCheck', 1, 'Ash'))}</div>`,
  ],
  [
    'premium with a mode and recipes',
    { premiumInstalled: true, selectedSystem: system('simple', 'Forgecraft'), recipeCount: 3 },
    () => `${BAR_OPEN}${PREMIUM_MARK} ${statusLine(caption('simple', 3, 'Forgecraft'))}</div>`,
  ],
  [
    'a long system name',
    { selectedSystem: system('iterative', LONG_NAME), recipeCount: 12 },
    () => `${BAR_OPEN} ${statusLine(caption('iterative', 12, LONG_NAME))}</div>`,
  ],
  [
    'a system name holding replacement patterns',
    { selectedSystem: system('simple', 'R&D $& Co$$'), recipeCount: 2 },
    () => `${BAR_OPEN} ${statusLine(caption('simple', 2, 'R&D $& Co$$'))}</div>`,
  ],
  [
    'a gathering screen',
    { selectedSystem: system('simple', 'Ash'), recipeCount: 3, gathering: gathering(8, 1, 5) },
    () => `${BAR_OPEN} ${statusLine(gatheringCaption(8, 5), 'fas fa-seedling')}</div>`,
  ],
];

describe('ManagerTitleBar markup pin', () => {
  before(setup);
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  for (const [state, props, markup] of MARKUP_PINS) {
    it(`draws the pinned markup: ${state}`, async () => {
      const root = await harness.mount(props);
      assert.equal(root.innerHTML.replaceAll(/<!--[\s\S]*?-->/g, ''), markup());
    });
  }
});
