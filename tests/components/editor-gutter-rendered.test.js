/**
 * The shared editor gutter, rendered: the recipe, recipe-item and gathering-task editors, opened in
 * the real manager tree with their page notice raised, laid out in Chromium at both widths. Each of
 * the gathering task's tabs then holds at the narrow width: no card is wider than its panel.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { flushSync, tick, unmount } from 'svelte';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import { borrowBrowser } from '../helpers/layout-harness.js';
import { englishOf, shippedString } from '../helpers/manager/managerLocalization.js';
import { createManagerMounts } from '../helpers/manager/managerMount.js';
import { createManagerQueries, setInputValue } from '../helpers/manager/managerQueries.js';
import { managerShellPage, managerTreeScopedCss } from '../helpers/renderedManagerShell.js';

import {
  booksScrollsFixtures,
  disposeManagerSuite,
  managerComponents,
  swapI18n,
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
const { craftingParent, craftingSubitem, gatheringSubitem, navButton } = queries;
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
      await press(craftingParent(), 'the Crafting parent');
      await press(craftingSubitem('Books & Scrolls'), 'Books & Scrolls');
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
        gatheringResolutionMode: 'simple',
        gatheringTaskValidation: () => ({ valid: false, errors: ['x'], resultErrors: ['x'] }),
      });
      await press(navButton('Gathering'), 'Gathering');
      await press(gatheringSubitem('Tasks'), 'Tasks');
      await press(target.querySelector('[aria-label="Edit Gather Moon Herbs"]'), 'the editor');
      await press(target.querySelector('[data-gathering-task-tab="results"]'), 'Results');
    },
  },
];

const GATHERING_TABS = ['overview', 'results', 'validation'];

/** Opens the first gathering task's editor. */
async function openGatheringTask() {
  mountManager([], { gatheringResolutionMode: 'simple' });
  // The way in is by id, whatever the copy.
  await press(target.querySelector('#manager-nav-gathering'), 'Gathering');
  await press(target.querySelector('#manager-gathering-nav-tasks'), 'Tasks');
  const edit = '[data-gathering-task-id] .fabricate-list-row-trailing .fabricate-icon-button';
  await press(target.querySelector(edit), 'the editor');
}

/**
 * Runs IN THE PAGE: how far the tab panel, its blocks and its cards run past their own boxes, and
 * every drawn element that runs past the panel's content edge, clipped or not; and the same for the
 * side rail, where the tab keeps one, against its own edge and the body's. Spoken-only text and a
 * control's enlarged hit area are drawn nowhere, so they are left out.
 */
function measureOverflow() {
  const panel = document.querySelector(
    '.manager-gathering-task-edit-view > .manager-editor-tab-panel'
  );
  if (!panel) throw new Error('the tab panel did not render');
  const past = (element) => element.scrollWidth - element.clientWidth;
  const label = (element, index) =>
    `${index} ${[...element.classList].filter((name) => name !== 'fabricate-card').join(' ')}`;
  const edgeOf = (box) =>
    box.getBoundingClientRect().right - parseFloat(getComputedStyle(box).paddingRight);
  const unseen = '.visually-hidden, .manager-chip-name, .fab-hit-area';
  const drawnPast = (box) =>
    [...box.querySelectorAll('*')]
      .filter((element) => !element.closest(unseen) && element.getBoundingClientRect().width > 0)
      .map((element, index) => [
        label(element, index),
        element.getBoundingClientRect().right - edgeOf(box),
      ])
      .filter(([, beyond]) => beyond > 0.5);
  const rail = document.querySelector('.manager-body > aside.manager-inspector');
  const body = document.querySelector('.manager-body');
  return {
    panel: past(panel),
    cards: Object.fromEntries(
      [...panel.querySelectorAll(':scope > *, .fabricate-card')].map((card, index) => [
        label(card, index),
        Math.max(past(card), card.getBoundingClientRect().right - edgeOf(panel)),
      ])
    ),
    drawn: drawnPast(panel),
    rail: rail && {
      scrolls: past(rail),
      beyondBody: rail.getBoundingClientRect().right - body.getBoundingClientRect().right,
      drawn: drawnPast(rail),
    },
  };
}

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
      // Fabricate's shipped English, the copy a GM reads, filled as Foundry fills it.
      const restoreCopy = swapI18n({ localize: shippedString, format: englishOf });
      await openGatheringTask();
      for (const tabId of GATHERING_TABS) {
        await press(target.querySelector(`[data-gathering-task-tab="${tabId}"]`), tabId);
        const main = target.querySelector(':scope main.manager-main');
        const rail = target.querySelector(':scope aside.manager-inspector');
        await tab.setContent(
          managerShellPage({
            fabricateCss,
            scopedCss,
            view: 'gathering-task-edit',
            productMarkup: main.outerHTML + (rail?.outerHTML ?? ''),
            hostWidth: NARROW,
          }),
          { waitUntil: 'load' }
        );
        measured[`tab ${tabId}`] = await tab.evaluate(measureOverflow);
      }
      unmount(mounted);
      target.remove();
      restoreCopy();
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

  for (const tabId of GATHERING_TABS) {
    it(`holds the gathering task's ${tabId} tab at the narrow width without widening a card`, () => {
      const { panel, cards, drawn } = measured[`tab ${tabId}`];
      assert.ok(Object.keys(cards).length > 0, 'the tab drew its cards');
      const wide = Object.entries(cards).filter(([, past]) => past > 0.5);
      assert.deepEqual(wide, [], 'no card runs past its own box or the panel');
      assert.deepEqual(drawn, [], 'nothing drawn runs past the panel, clipped or not');
      assert.ok(panel <= 0.5, `the panel scrolls sideways by ${panel}px`);
    });
  }

  it("holds the Overview tab's side rail, the player preview, at the narrow width", () => {
    const { rail } = measured['tab overview'];
    assert.ok(rail, 'Overview keeps its side rail');
    assert.deepEqual(rail.drawn, [], 'nothing drawn runs past the rail, clipped or not');
    assert.ok(rail.scrolls <= 0.5, `the rail scrolls sideways by ${rail.scrolls}px`);
    assert.ok(rail.beyondBody <= 0.5, `the rail runs ${rail.beyondBody}px past the body`);
  });

  it('keeps the shared rule inside its panes: the Knowledge, Tool and essence insets hold', () => {
    assert.deepEqual(measured['recipe wide'].controls, {
      knowledge: '12px 16px 12px 16px',
      tool: '12px 16px 0px 16px',
      'tool panel': '20px 20px 20px 20px',
      essence: '0px 0px 0px 0px',
    });
  });
});
