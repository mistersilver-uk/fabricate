/**
 * Crafting › Validation laid out in Chromium: the report scrolls inside its own route at the 16px
 * inset, and the collapsed rail keeps the Crafting row at 47×34 and hides Validation with its group.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync, tick, unmount } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries } from '../helpers/manager/managerQueries.js';
import { managerShellPage, managerTreeScopedCss } from '../helpers/renderedManagerShell.js';

import { disposeManagerSuite, managerComponents } from './manager-mounted-shared.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const fabricateCss = readStylesheet();
const scopedCss = managerTreeScopedCss(repoRoot);

let Root;
let mounted;
let target;

const queries = createManagerQueries(() => target);
const { mountManager } = createManagerMounts({
  queries,
  component: () => Root,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

/** Enough blocking issues that the report outgrows the 720px host. */
const ISSUES = Array.from({ length: 14 }, (_, index) => ({
  kind: 'system',
  entityKind: 'counter',
  entityId: `counter-${index}`,
  entityName: `Counter ${index + 1}`,
  severity: 'critical',
  blocks: 'enable',
  code: 'iterativeBoundsInverted',
  message: 'Min is above max.',
}));
const STORE = {
  systemCraftingModes: {
    alchemy: {
      resolutionMode: 'iterative',
      visibilityMode: 'global',
      iterative: { version: 2, counters: [], actions: [] },
    },
  },
  systemValidation: {
    issues: ISSUES,
    counts: { critical: ISSUES.length, warning: 0, info: 0, blockers: 0 },
    blocksSystem: false,
  },
};

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

async function click(element) {
  assert.ok(Boolean(element), 'the control renders');
  element.click();
  await settle();
}

/** The mounted shell's page, its rail and body class included. */
function shellPage() {
  const root = target.querySelector('[data-manager-view]');
  const body = root.querySelector('.manager-body');
  return managerShellPage({
    fabricateCss,
    scopedCss,
    view: root.dataset.managerView,
    header: root.querySelector('.fabricate-page-header').innerHTML,
    rail: '',
    bodyClass: [...body.classList].filter((name) => name !== 'manager-body').join(' '),
    productMarkup: body.innerHTML,
  });
}

/** Runs IN THE PAGE. */
function measure() {
  const box = (element) => element?.getBoundingClientRect().toJSON();
  const main = document.querySelector('.manager-system-overview-main');
  const firstCard = main?.querySelector('.manager-system-overview-group');
  const row = document.querySelector('#manager-crafting-nav-validation');
  const marker = row?.querySelector('[data-crafting-nav-issues]');
  const visible = (element) => Boolean(element?.getClientRects().length);
  return {
    main: main && {
      box: box(main),
      overflowY: getComputedStyle(main).overflowY,
      scrolls: main.scrollHeight > main.clientHeight,
      paddingTop: getComputedStyle(main).paddingTop,
    },
    firstCard: box(firstCard),
    parent: box(document.querySelector('#manager-nav-crafting')),
    row: row && { box: box(row), visible: visible(row) },
    marker: marker && { text: marker.textContent.trim(), visible: visible(marker) },
  };
}

describe('Crafting › Validation, rendered', () => {
  let laid;

  before(async () => {
    ({ Component: Root } = await managerComponents());
    mountManager([], STORE);
    await settle();
    await click(queries.craftingParent());
    await click(target.querySelector('#manager-crafting-nav-validation'));
    const pages = { route: shellPage() };
    await click(target.querySelector('[data-manager-rail-toggle]'));
    pages.collapsed = shellPage();
    const browser = await borrowBrowser();
    try {
      const tab = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      laid = {};
      for (const [name, html] of Object.entries(pages)) {
        await tab.setContent(html, { waitUntil: 'load' });
        laid[name] = await tab.evaluate(measure);
      }
    } finally {
      await browser.close();
    }
  });

  after(() => {
    if (mounted) unmount(mounted);
    target?.remove();
    disposeManagerSuite();
  });

  it('scrolls a tall report inside the route, inset 16px', () => {
    const { main, firstCard } = laid.route;
    assert.ok(main && firstCard, 'the report and its first group render');
    assert.equal(main.overflowY, 'auto');
    assert.ok(main.scrolls, 'the report overflows its route and scrolls there');
    assert.equal(main.paddingTop, '16px');
    assert.ok(
      Math.abs(firstCard.left - main.box.left - 16) <= 0.5,
      `the first group sits ${firstCard.left - main.box.left}px in`
    );
  });

  it('keeps Crafting at 47×34 on the collapsed rail and hides Validation with its group', () => {
    const { route, collapsed } = laid;
    assert.ok(route.row?.visible && route.marker?.visible, 'the expanded rail shows both');
    assert.equal(route.marker.text, String(ISSUES.length));
    assert.ok(Math.abs(collapsed.parent.width - 47) <= 0.5, `${collapsed.parent.width}px wide`);
    assert.ok(Math.abs(collapsed.parent.height - 34) <= 0.5, `${collapsed.parent.height}px tall`);
    assert.ok(collapsed.row && collapsed.marker, 'the collapsed rail keeps the row in its markup');
    assert.ok(!collapsed.row.visible, 'the collapsed rail draws no Validation row');
    assert.ok(!collapsed.marker.visible, 'nor its issue marker');
  });
});
