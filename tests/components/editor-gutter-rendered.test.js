/**
 * The shared editor gutter, rendered: the recipe, recipe-item and gathering-task editors, opened in
 * the real manager tree with their page notice raised, laid out in Chromium at both widths.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync, tick, unmount } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { createKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import { useKeyedLocalization } from '../helpers/manager/managerLocalization.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries, setInputValue } from '../helpers/manager/managerQueries.js';
import { managerShellPage, managerTreeScopedCss } from '../helpers/renderedManagerShell.js';

import {
  booksScrollsFixtures,
  disposeManagerSuite,
  managerComponents,
} from './manager-mounted-shared.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const WIDE = 1280;
// Inside the shell's narrowest container query, where the gutter steps down.
const NARROW = 640;
const WIDTHS = Object.entries({ wide: WIDE, narrow: NARROW });
const GUTTERS = Object.entries({ wide: 16, narrow: 12 });

let Component;
let mounted;
let target;

const queries = createManagerQueries(() => target);
const byId = (id) => target.querySelector(`#${id}`);
const byLabel = (label) =>
  [...target.querySelectorAll('[aria-label]')].find(
    (node) => node.getAttribute('aria-label') === label
  );
const { mountManager, openRecipeEditor } = createManagerMounts({
  queries,
  component: () => Component,
  adopt: (nextMounted, nextTarget) => {
    mounted = nextMounted;
    target = nextTarget;
  },
  adoptStore: () => {},
});

async function settle() {
  for (let index = 0; index < 24; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

const pressSave = () =>
  press(target.querySelector(':scope .manager-header-actions .is-primary'), 'the header Save');

/** Each editor, reached as a GM reaches it, with its blocking page notice raised. */
const EDITORS = [
  {
    name: 'recipe',
    view: 'recipe-edit',
    pane: '.manager-recipe-edit-main',
    scroller: '.manager-recipe-edit-main',
    async open() {
      await openRecipeEditor([], { updateRecipeResult: false });
      setInputValue(target.querySelector(':scope [data-recipe-field="name"]'), 'Elixir');
      await settle();
      await pressSave();
    },
  },
  {
    name: 'recipe item',
    view: 'recipe-item-edit',
    pane: '.manager-recipe-item-editor-body',
    scroller: '.manager-recipe-item-editor-body',
    async open() {
      mountManager([], {
        experimentalFeaturesEnabled: true,
        recipeItemDefinitions: booksScrollsFixtures,
        saveRecipeItemResult: false,
      });
      await press(byId('manager-nav-crafting'), 'the Crafting parent');
      await press(byId('manager-crafting-nav-books-scrolls'), 'the Books & Scrolls row');
      await press(target.querySelector('[data-books-scrolls-edit="ri1"]'), 'the ri1 edit');
      await press(target.querySelector('[data-recipe-item-enabled]'), 'the enabled toggle');
      await pressSave();
    },
  },
  {
    name: 'gathering task',
    view: 'gathering-task-edit',
    pane: '.manager-gathering-task-edit-view',
    // The pane holds the strip and notice still; its tab panel is what scrolls.
    scroller: '.manager-gathering-task-edit-view > .manager-editor-tab-panel',
    async open() {
      mountManager([], {
        taskResolutionMode: 'straight',
        gatheringTaskValidation: () => ({ valid: false, errors: ['x'], resultErrors: ['x'] }),
      });
      // The task list's edit control carries no hook, so it is found by its keyed name.
      const restore = useKeyedLocalization(createKeyedI18n({ fillSlots: true }));
      try {
        await press(byId('manager-nav-gathering'), 'the Gathering parent');
        await press(byId('manager-gathering-nav-tasks'), 'the Tasks row');
        const edit = 'FABRICATE.Admin.Manager.Environment.Tasks.EditNamed';
        await press(byLabel(rendered(edit, { name: 'Gather Moon Herbs' })), 'the task editor');
      } finally {
        restore();
      }
      await press(target.querySelector('[data-gathering-task-tab="results"]'), 'Results');
    },
  },
];

/** The shared rule's selector scope: the classes of the editors it leaves alone, outside its panes. */
const UNSCOPED = `
  <div data-control="knowledge" class="manager-editor-tab-panel manager-knowledge-panel"></div>
  <div data-control="tool" class="fabricate-tabs manager-tool-editor-tabs manager-editor-tabs"></div>
  <div data-control="tool panel" class="manager-tool-editor-panel"></div>
  <div data-control="essence" class="fabricate-tabs manager-essence-editor-tabs manager-editor-tabs"></div>
`;

/** Runs IN THE PAGE. */
function measureGutter({ pane: paneSelector, scroller: scrollerSelector }) {
  const one = (root, selector) => {
    const element = root.querySelector(selector);
    if (!element) throw new Error(`${selector} did not render`);
    return element;
  };
  const pane = one(document, paneSelector);
  const panel = one(pane, '.manager-editor-tab-panel');
  const rect = (element) => element.getBoundingClientRect();
  const paneBox = rect(pane);
  const panelBox = rect(panel);
  const port = panelBox.left + panel.clientLeft;
  const card = rect(one(panel, ':scope > *'));
  const notice = rect(one(pane, '.manager-editor-notice-position > *'));
  const padding = (element) => {
    const style = getComputedStyle(element);
    return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].join(' ');
  };
  return {
    stripLeft: rect(one(pane, '.manager-editor-tabs')).left - paneBox.left,
    stripRight:
      paneBox.left +
      pane.clientLeft +
      pane.clientWidth -
      rect(one(pane, '.manager-editor-tabs')).right,
    firstTab: rect(one(pane, '.manager-editor-tabs [role="tab"]')).left - paneBox.left,
    cardStart: card.left - port,
    cardEnd: port + panel.clientWidth - card.right,
    noticeStart: notice.left - card.left,
    noticeEnd: notice.right - card.right,
    panelBottom: parseFloat(getComputedStyle(panel).paddingBottom),
    controls: Object.fromEntries(
      [...document.querySelectorAll('[data-control]')].map((element) => [
        element.dataset.control,
        padding(element),
      ])
    ),
    scroller: scrollFacts(one(document, scrollerSelector)),
  };
}

/** Runs IN THE PAGE: the scroller's overflow and floor, then whether tall content scrolls in it. */
function scrollFacts(scroller) {
  const { overflowY, minHeight } = getComputedStyle(scroller);
  const tall = document.createElement('div');
  tall.style.cssText = 'flex: none; height: 4000px';
  scroller.append(tall);
  scroller.scrollTop = 200;
  return {
    overflowY,
    minHeight,
    overflows: scroller.scrollHeight > scroller.clientHeight,
    scrolled: scroller.scrollTop > 0,
  };
}

const near = (actual, expected, what) =>
  assert.ok(Math.abs(actual - expected) < 0.5, `${what} measured ${actual}px, not ${expected}px`);

describe('the shared editor gutter, rendered', () => {
  const measured = {};

  before(async () => {
    ({ Component } = await managerComponents());
    const scopedCss = managerTreeScopedCss(repoRoot);
    const fabricateCss = readStylesheet();
    const browser = await borrowBrowser();
    try {
      const tab = await browser.newPage({ viewport: { width: WIDE, height: 720 } });
      for (const editor of EDITORS) {
        await editor.open();
        const main = target.querySelector(':scope main.manager-main');
        assert.ok(main.querySelector('[role="alert"]'), `the ${editor.name} notice was raised`);
        for (const [width, hostWidth] of WIDTHS) {
          const html = managerShellPage({
            fabricateCss,
            scopedCss,
            view: editor.view,
            productMarkup: main.outerHTML + UNSCOPED,
            hostWidth,
          });
          await tab.setContent(html, { waitUntil: 'load' });
          await tab.addScriptTag({ content: scrollFacts.toString() });
          measured[`${editor.name} ${width}`] = await tab.evaluate(measureGutter, {
            pane: editor.pane,
            scroller: editor.scroller,
          });
        }
        unmount(mounted);
        target.remove();
      }
    } finally {
      await browser.close();
    }
  });

  after(() => disposeManagerSuite());

  for (const editor of EDITORS) {
    for (const [width, gutter] of GUTTERS) {
      it(`insets the ${editor.name} editor by ${gutter}px at ${width} width`, () => {
        const facts = measured[`${editor.name} ${width}`];
        near(facts.stripLeft, 0, 'the strip’s rule from the pane’s start');
        near(facts.stripRight, 0, 'the strip’s rule from the pane’s end');
        near(facts.firstTab, gutter, 'the first tab');
        near(facts.cardStart, gutter, 'the panel’s card from the start');
        near(facts.cardEnd, gutter, 'the panel’s card from the end');
        near(facts.noticeStart, 0, 'the notice against the card’s start');
        near(facts.noticeEnd, 0, 'the notice against the card’s end');
        near(facts.panelBottom, gutter, 'the panel’s foot');
      });
    }

    it(`scrolls tall content inside the ${editor.name} editor's own scroller`, () => {
      assert.deepEqual(measured[`${editor.name} wide`].scroller, {
        overflowY: 'auto',
        minHeight: '0px',
        overflows: true,
        scrolled: true,
      });
    });
  }

  it('keeps the shared rule inside its panes: the Knowledge, Tool and essence insets hold', () => {
    assert.deepEqual(measured['recipe wide'].controls, {
      knowledge: '12px 16px 12px 16px',
      tool: '12px 16px 0px 16px',
      'tool panel': '20px 20px 20px 20px',
      essence: '0px 0px 0px 0px',
    });
  });
});
