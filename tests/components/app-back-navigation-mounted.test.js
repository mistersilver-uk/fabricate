/** Back in the player shell: the button, Alt+Left and mouse button 3, and what they leave alone. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { tick } from '../../node_modules/svelte/src/index-client.js';
import { createPlayerExtensionsRegistry } from '../../src/ui/playerExtensions.js';
import { deriveExtensionSurfaces } from '../../src/ui/playerNavModel.js';
import { craftingBackScreens } from '../../src/ui/svelte/apps/crafting/craftingBackScreens.js';
import { ANNOUNCE_AFTER_FOCUS_MS } from '../../src/ui/svelte/util/announceAfterFocus.js';
import { fakeCraftingStore, recipe } from '../helpers/crafting-fixtures.js';
import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-app-back-',
  rootClass: 'fabricate-app',
  ...FABRICATE_APP_ROOT_HARNESS,
});

const TABS = {
  crafting: 'crafting',
  board: 'ext:downtime:board',
  ledger: 'ext:downtime:ledger',
  other: 'ext:other:x',
};

/** What the Board tab's inner scroller does on its next mount; `open` is the gate on its height. */
const lab = { className: 'lab-scroller', maxTop: 1000, gated: false, open: true, scroller: null };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const TAKE_OVER = ['pointerdown', 'mousedown', 'keydown', 'wheel', 'touchstart'];

/** A companion whose Board tab draws a scroller that clamps like a real one, and a control. */
const PROVIDER = Object.freeze({
  apiVersion: 1,
  id: 'downtime',
  tabs: [
    { id: 'board', label: 'Board', icon: 'fas fa-table' },
    { id: 'ledger', label: 'Ledger', icon: 'fas fa-scroll' },
  ],
  mount({ target, tabId }) {
    if (tabId !== 'board') return () => {};
    const doc = target.ownerDocument;
    const element = doc.createElement('div');
    element.className = lab.className;
    let top = 0;
    Object.defineProperty(element, 'scrollTop', {
      get: () => top,
      set: (value) => {
        top = Math.min(value, lab.gated && !lab.open ? 0 : lab.maxTop);
      },
    });
    const control = doc.createElement('button');
    control.className = 'lab-control';
    target.append(element, control);
    lab.scroller = element;
    return () => {};
  },
});
const OTHER = Object.freeze({
  apiVersion: 1,
  id: 'other',
  tabs: [{ id: 'x', label: 'Other', icon: 'fas fa-circle' }],
  mount: () => () => {},
});

function makeHost(initialTab = TABS.crafting, crafting = null) {
  const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
  registry.publicApi.registerPlayerNavProvider(PROVIDER);
  let activeTab = initialTab;
  return {
    registry,
    get activeTab() {
      return activeTab;
    },
    props: () => ({
      activeTab,
      showAlchemy: false,
      onSelectTab: (tab) => {
        activeTab = tab;
      },
      services: {
        actorBar: {
          selectedActorId: '',
          selectableActors: [],
          loaded: true,
          conditions: null,
          conditionVisibility: {},
          realmContext: { enabled: false, realms: [] },
          selectedActor: null,
          loadSelectableActors: () => {},
          refreshConditions: () => {},
          selectScopedActor: () => false,
          selectActor: () => {},
        },
        journal: { navCount: 0, loadedOnce: true, load: () => {} },
        ...(crafting && { crafting }),
      },
      extensionSurfaces: deriveExtensionSurfaces(registry),
      extensionNavTabBadges: registry.allNavTabBadges(),
      playerExtensions: registry,
    }),
  };
}

/** The harness localizer renders a key as itself; `localized` proves the key exists in the lang file. */
const key = (name) => (localized(name), name);
const backButton = (root) => root.querySelector('[data-actor-bar-back]');
const backName = (root) => backButton(root).getAttribute('aria-label');
const panel = (root) => root.querySelector('.fabricate-app-content');
const shellOf = (root) => root.querySelector('.fabricate-app-shell');
const status = (root) => root.querySelector('[role="status"].visually-hidden').textContent;
const view = (root) => root.ownerDocument.defaultView;
const focusOn = (root, node) => root.ownerDocument.activeElement === node;

async function settle() {
  await tick();
  await tick();
}

async function select(host, root, routeKey) {
  root.querySelector(`[data-player-nav-tab="${routeKey}"]`).click();
  await harness.setProps(host.props());
}

async function mountOn(tab = TABS.crafting, crafting = null) {
  Object.assign(lab, { className: 'lab-scroller', maxTop: 1000, gated: false, open: true });
  const host = makeHost(tab, crafting);
  const root = await harness.mount(host.props());
  return { host, root };
}

/** Crafting, Board (scroller at `top`), Ledger: the history a Back then walks. */
async function visitBoardThenLedger(top = 0) {
  const { host, root } = await mountOn();
  await select(host, root, TABS.board);
  lab.scroller.scrollTop = top;
  panel(root).scrollTop = 70;
  await select(host, root, TABS.ledger);
  return { host, root };
}

/** Back from the Ledger to the Board while the scroller's height is held shut. */
async function backToGatedBoard(top = 300) {
  const { host, root } = await visitBoardThenLedger(top);
  Object.assign(lab, { gated: true, open: false });
  backButton(root).click();
  await harness.setProps(host.props());
  await settle();
  return { host, root };
}

function keydown(target, init = {}) {
  const event = new (view(target).KeyboardEvent)('keydown', {
    key: 'ArrowLeft',
    altKey: true,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}
const altLeft = keydown;

/** A button 3 press as a page receives it, and as Foundry leaves it: no mousedown or mouseup. */
const FULL_PRESS = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'auxclick'];
const FOUNDRY_PRESS = ['pointerdown', 'pointerup', 'auxclick'];

function mouseButton(target, button, type = 'pointerup') {
  const event = new (view(target).MouseEvent)(type, { button, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

/** Counts what reaches the window, where Foundry's keyboard manager and the browser listen. */
function spyOnWindow(root) {
  const seen = [];
  const win = view(root);
  const record = (event) => {
    seen.push(event.type);
  };
  win.addEventListener('keydown', record);
  win.addEventListener('mouseup', record);
  win.addEventListener('pointerup', record);
  return {
    seen,
    stop() {
      win.removeEventListener('keydown', record);
      win.removeEventListener('mouseup', record);
      win.removeEventListener('pointerup', record);
    },
  };
}

before(() => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

describe('Back in the player shell', () => {
  it('is disabled with no history and named without a screen', async () => {
    const { root } = await mountOn();
    assert.equal(backButton(root).disabled, true);
    assert.equal(backName(root), key('FABRICATE.App.Back.Label'));
    assert.equal(backButton(root).hasAttribute('data-tooltip-text'), true, 'and carries a tooltip');
  });

  it('names the screen it returns to and returns to it without recording the return', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.board);
    const name = backName(root);
    assert.equal(backButton(root).disabled, false);
    assert.equal(name.includes(key('FABRICATE.App.Back.To')), true);
    assert.equal(name.includes(key('FABRICATE.App.Nav.Crafting')), true);
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(host.activeTab, TABS.crafting);
    assert.equal(backButton(root).disabled, true, 'going back records nothing');
  });

  it('records nothing when the current tab is selected again', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.crafting);
    assert.equal(backButton(root).disabled, true);
  });

  it('steps back one tab per press through a longer history', async () => {
    const { host, root } = await visitBoardThenLedger();
    altLeft(panel(root));
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.board, 'one press, one step, so one binding');
    altLeft(panel(root));
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting);
  });

  it('takes two presses with no await between them as two steps, restoring only the last', async () => {
    const { host, root } = await visitBoardThenLedger(300);
    const writes = [];
    let top = 20;
    Object.defineProperty(panel(root), 'scrollTop', {
      get: () => top,
      set: (value) => {
        writes.push(value);
        top = value;
      },
    });
    altLeft(panel(root));
    altLeft(panel(root));
    await harness.setProps(host.props());
    await settle();
    await wait(120);
    assert.equal(host.activeTab, TABS.crafting);
    assert.equal(backButton(root).disabled, true);
    assert.equal(writes.length > 0 && writes.every((value) => value === 0), true);
  });

  for (const [name, types] of Object.entries({ FULL_PRESS, FOUNDRY_PRESS })) {
    it(`takes one step for one button 3 press and keeps the browser on the page: ${name}`, async () => {
      const { host, root } = await visitBoardThenLedger();
      const spy = spyOnWindow(root);
      const events = types.map((type) => mouseButton(panel(root), 3, type));
      await harness.setProps(host.props());
      spy.stop();
      assert.equal(events.find((event) => event.type === 'pointerup').defaultPrevented, true);
      assert.equal(events.at(-1).defaultPrevented, true);
      assert.equal(host.activeTab, TABS.board, 'one press, one step');
      assert.deepEqual(spy.seen, ['pointerup'], 'Foundry sees only the release it needs');
    });
  }

  it('consumes Alt+Left with no history, and leaves other buttons and keys alone', async () => {
    const { root } = await mountOn();
    const spy = spyOnWindow(root);
    assert.equal(altLeft(panel(root)).defaultPrevented, true);
    assert.equal(mouseButton(panel(root), 1).defaultPrevented, false);
    assert.equal(altLeft(panel(root), { altKey: false }).defaultPrevented, false);
    assert.equal(altLeft(panel(root), { shiftKey: true }).defaultPrevented, false);
    spy.stop();
    assert.deepEqual(
      spy.seen,
      ['pointerup', 'keydown', 'keydown'],
      'only the consumed key was hidden'
    );
  });

  it('leaves Alt+Left to a focused text control but still takes mouse button 3', async () => {
    const { host, root } = await visitBoardThenLedger();
    const field = root.ownerDocument.createElement('input');
    field.type = 'text';
    root.append(field);
    field.focus();
    assert.equal(altLeft(field).defaultPrevented, false);
    assert.equal(host.activeTab, TABS.ledger);
    assert.equal(mouseButton(field, 3).defaultPrevented, true);
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.board, 'and button 3 goes back');
  });

  it('consumes both inputs but goes nowhere while a modal is open', async () => {
    const { host, root } = await visitBoardThenLedger();
    const modal = root.ownerDocument.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    root.append(modal);
    const spy = spyOnWindow(root);
    assert.equal(altLeft(panel(root)).defaultPrevented, true);
    assert.equal(mouseButton(panel(root), 3).defaultPrevented, true);
    spy.stop();
    assert.deepEqual(spy.seen, ['pointerup'], 'only the release Foundry needs reached the window');
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.ledger);
  });

  it('skips a tab that no longer exists, naming the screen it does return to', async () => {
    const { host, root } = await mountOn();
    const unregister = host.registry.publicApi.registerPlayerNavProvider(OTHER);
    await harness.setProps(host.props());
    await select(host, root, TABS.other);
    await select(host, root, TABS.board);
    unregister();
    await harness.setProps(host.props());
    const name = backName(root);
    assert.equal(name.includes(key('FABRICATE.App.Nav.Crafting')), true);
    assert.equal(name.includes('Other'), false);
    backButton(root).click();
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting);
    assert.equal(backButton(root).disabled, true, 'the missing entry is discarded too');
  });

  it('puts a tab left at the top back at the top after another tab scrolled the panel', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.board);
    panel(root).scrollTop = 200;
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(panel(root).scrollTop, 0);
  });

  it('restores the panel, a scroller inside the tab, and a horizontal position', async () => {
    const { host, root } = await mountOn();
    panel(root).scrollTop = 240;
    await select(host, root, TABS.board);
    lab.scroller.scrollTop = 300;
    lab.scroller.scrollLeft = 40;
    panel(root).scrollTop = 70;
    await select(host, root, TABS.ledger);
    panel(root).scrollTop = 0;
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(panel(root).scrollTop, 70);
    assert.equal(lab.scroller.scrollTop, 300);
    assert.equal(lab.scroller.scrollLeft, 40);
  });

  it('keeps retrying for a list that fills in late', async () => {
    const { root } = await backToGatedBoard();
    assert.equal(lab.scroller.scrollTop, 0, 'not drawn tall enough yet');
    lab.open = true;
    await wait(150);
    assert.equal(lab.scroller.scrollTop, 300);
    assert.equal(root.isConnected, true);
  });

  it('never scrolls a scroller that does not match, and takes it once it does', async () => {
    await visitBoardThenLedger(300).then(async ({ host, root }) => {
      lab.className = 'another-list';
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(lab.scroller.scrollTop, 0);
      lab.scroller.className = 'lab-scroller';
      await wait(150);
      assert.equal(lab.scroller.scrollTop, 300, 'a view still loading is matched late');
    });
  });

  it('stops restoring on every take-over event, even one a child stops', async () => {
    for (const type of TAKE_OVER) {
      await backToGatedBoard();
      lab.scroller.addEventListener(type, (event) => event.stopPropagation());
      lab.scroller.dispatchEvent(new (view(panel(harness.target)).Event)(type, { bubbles: true }));
      lab.open = true;
      await wait(120);
      assert.equal(lab.scroller.scrollTop, 0, type);
      harness.remount();
    }
  });

  it('writes no more scroll after the window is destroyed, and unbinds the mouse too', async () => {
    const { host, root } = await visitBoardThenLedger();
    const content = panel(root);
    let top = 0;
    let open = false;
    // The panel clamps until the gate opens, so the restore is still retrying when it is destroyed.
    Object.defineProperty(content, 'scrollTop', {
      get: () => top,
      set: (value) => {
        top = open ? value : 0;
      },
    });
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    harness.component.$destroy();
    open = true;
    await wait(120);
    assert.equal(top, 0);
    assert.equal(altLeft(content).defaultPrevented, false, 'nothing listens after teardown');
    const events = FULL_PRESS.map((type) => mouseButton(content, 3, type));
    assert.equal(
      events.some((event) => event.defaultPrevented),
      false
    );
  });

  it('leaves focus on Back while there is more history, and announces the screen', async () => {
    const { host, root } = await visitBoardThenLedger();
    backButton(root).focus();
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(focusOn(root, backButton(root)), true);
    assert.equal(status(root).includes(key('FABRICATE.App.Back.Showing')), true);
    assert.equal(status(root).includes('Board'), true);
  });

  it('moves focus to the shell when Back disables itself', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.board);
    backButton(root).focus();
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    await wait(ANNOUNCE_AFTER_FOCUS_MS + 50);
    assert.equal(focusOn(root, shellOf(root)), true);
    assert.equal(status(root).includes(key('FABRICATE.App.Nav.Crafting')), true);
  });

  it('moves focus to the shell when Alt+Left removes the focused control with its tab', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.board);
    root.querySelector('.lab-control').focus();
    altLeft(panel(root));
    await harness.setProps(host.props());
    await settle();
    assert.equal(focusOn(root, shellOf(root)), true, 'so the next Alt+Left is still heard');
    assert.equal(altLeft(panel(root)).defaultPrevented, true);
  });

  it('draws a focus sink that does not declare keyboard focus', async () => {
    const { root } = await mountOn();
    assert.equal(shellOf(root).getAttribute('tabindex'), '-1');
    assert.equal(shellOf(root).hasAttribute('data-keyboard-focus'), false);
  });

  describe('between Crafting screens', () => {
    const craftingStore = () => {
      const store = fakeCraftingStore({ recipes: [recipe({ id: 'r1' })] });
      store.setScreen = (next) => {
        store.screen = next;
      };
      return store;
    };
    const chooseScreen = async (host, root, crafting, next) => {
      crafting.setScreen(next);
      await harness.setProps(host.props());
      await settle();
    };

    it('returns to the previous screen with its scroll position, and records nothing', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      assert.equal(backButton(root).disabled, true);
      panel(root).scrollTop = 120;
      await chooseScreen(host, root, crafting, 'shopping');
      assert.equal(backButton(root).disabled, false, 'changing screen is history');
      assert.ok(backName(root).includes(key('FABRICATE.App.Crafting.Column.AllRecipes')));
      panel(root).scrollTop = 0;
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(crafting.screen, 'library');
      assert.equal(panel(root).scrollTop, 120, 'its scroll position is back');
      assert.equal(backButton(root).disabled, true, 'going back records nothing');
    });

    it('returns to a screen left by changing tab, selecting the screen before the tab', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await select(host, root, TABS.board);
      crafting.setScreen('library');
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(host.activeTab, TABS.crafting);
      assert.equal(crafting.screen, 'shopping', 'the screen it was left on');
      assert.ok(backName(root).includes(key('FABRICATE.App.Crafting.Column.AllRecipes')));
    });

    it('returns to the tab a recipe request left, in one press, and not to the shopping screen', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await select(host, root, TABS.board);
      root.querySelector(`[data-player-nav-tab="${TABS.crafting}"]`).click();
      await harness.setProps({
        ...host.props(),
        startingSelection: { tab: 'crafting', recipeId: 'r1', requestId: 1 },
      });
      await settle();
      await harness.setProps({
        ...host.props(),
        startingSelection: { tab: 'crafting', recipeId: 'r1', requestId: 1 },
      });
      await settle();
      assert.equal(crafting.screen, 'library', 'the request turns to the library');
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(host.activeTab, TABS.board, 'one press returns to the tab the player was on');
    });

    it('leaves the Crafting screen alone when a request opens another tab', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await select(host, root, TABS.board);
      await harness.setProps({
        ...host.props(),
        startingSelection: { tab: TABS.board, recipeId: 'r1', requestId: 1 },
      });
      await settle();
      assert.equal(crafting.screen, 'shopping');
    });

    it('names the screen it left, and announces the one it returns to', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await chooseScreen(host, root, crafting, 'library');
      assert.ok(backName(root).includes(key('FABRICATE.App.Crafting.Column.ShoppingList')));
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      await wait(ANNOUNCE_AFTER_FOCUS_MS + 50);
      assert.equal(crafting.screen, 'shopping');
      assert.ok(status(root).includes(key('FABRICATE.App.Back.Showing')));
      assert.ok(status(root).includes(key('FABRICATE.App.Crafting.Column.ShoppingList')));
    });

    it('names the tab, not the screen, for a tab left from a screen', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await select(host, root, TABS.board);
      assert.ok(backName(root).includes(key('FABRICATE.App.Nav.Crafting')));
      assert.ok(!backName(root).includes(key('FABRICATE.App.Crafting.Column.ShoppingList')));
    });

    it('names the tab when the screen it left has no name', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      const { localize } = globalThis.game.i18n;
      globalThis.game.i18n.localize = (copy) =>
        copy === 'FABRICATE.App.Crafting.Column.ShoppingList' ? '' : localize(copy);
      try {
        await chooseScreen(host, root, crafting, 'library');
        assert.ok(backName(root).includes(key('FABRICATE.App.Nav.Crafting')));
        assert.ok(!backName(root).includes(key('FABRICATE.App.Crafting.Column.ShoppingList')));
      } finally {
        globalThis.game.i18n.localize = localize;
      }
    });

    it('names the tab when the screen it left was never recorded', async () => {
      const crafting = craftingStore();
      crafting.screen = undefined;
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      assert.equal(backButton(root).disabled, false, 'there is a screen to return to');
      assert.ok(backName(root).includes(key('FABRICATE.App.Nav.Crafting')));
    });

    it('steps over a recorded screen that no longer exists', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await chooseScreen(host, root, crafting, 'retired');
      await chooseScreen(host, root, crafting, 'library');
      assert.ok(backName(root).includes(key('FABRICATE.App.Crafting.Column.ShoppingList')));
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(crafting.screen, 'shopping', 'the missing screen is not selected');
    });

    it('returns from another tab to the same recipe and puts focus in its details', async () => {
      const crafting = fakeCraftingStore({ recipes: [recipe({ id: 'r1' })], selectedIndex: 0 });
      crafting.setScreen = (next) => {
        crafting.screen = next;
      };
      const { host, root } = await mountOn(TABS.crafting, crafting);
      assert.equal(root.querySelector('[data-crafting-detail]') !== null, true);
      await select(host, root, TABS.board);
      assert.ok(root.querySelector('[data-crafting-detail]') === null, 'the other tab is shown');
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      await wait(ANNOUNCE_AFTER_FOCUS_MS + 50);
      assert.equal(host.activeTab, TABS.crafting);
      assert.equal(crafting.selectedRecipeId, 'r1', 'the same recipe is still selected');
      const detail = root.querySelector('[data-crafting-detail]');
      assert.equal(detail !== null, true, 'its details are open');
      const focused = root.ownerDocument.activeElement;
      assert.equal(detail.contains(focused), true, 'focus is in them');
      assert.equal(focused.hasAttribute('data-crafting-detail-close'), true, 'never on Craft');
    });

    it('leaves focus on Back when it only changes the Crafting screen', async () => {
      const crafting = fakeCraftingStore({ recipes: [recipe({ id: 'r1' })], selectedIndex: 0 });
      crafting.setScreen = (next) => {
        crafting.screen = next;
      };
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await chooseScreen(host, root, crafting, 'library');
      await chooseScreen(host, root, crafting, 'shopping');
      const button = backButton(root);
      button.focus();
      button.click();
      await harness.setProps(host.props());
      await settle();
      await wait(ANNOUNCE_AFTER_FOCUS_MS + 50);
      assert.equal(crafting.screen, 'library');
      assert.equal(root.ownerDocument.activeElement === button, true);
    });

    it('skips a screen that no longer exists', async () => {
      const crafting = craftingStore();
      const { host, root } = await mountOn(TABS.crafting, crafting);
      await chooseScreen(host, root, crafting, 'shopping');
      await chooseScreen(host, root, crafting, 'library');
      crafting.screen = 'shopping';
      await harness.setProps(host.props());
      await settle();
      backButton(root).click();
      await harness.setProps(host.props());
      await settle();
      assert.equal(crafting.screen, 'library');
    });
  });
});

describe('craftingBackScreens', () => {
  const store = {
    screen: 'shopping',
    selected: [],
    setScreen: (next) => {
      store.selected.push(next);
    },
  };

  it('reports a screen only for the Crafting tab, and selects only there', () => {
    assert.equal(craftingBackScreens(store, TABS.crafting).screen, 'shopping');
    assert.equal(craftingBackScreens(store, TABS.board).screen, null);
    assert.equal(craftingBackScreens(null, TABS.crafting).screen, null);
    const screens = craftingBackScreens(store, TABS.crafting);
    screens.selectScreen(TABS.board, 'library');
    assert.deepEqual(store.selected, []);
    screens.selectScreen(TABS.crafting, 'library');
    assert.deepEqual(store.selected, ['library']);
  });

  it('knows the Crafting screens, names them, and leaves other tabs unjudged', () => {
    const screens = craftingBackScreens(store, TABS.crafting);
    assert.equal(screens.screenExists(TABS.crafting, 'library'), true);
    assert.equal(screens.screenExists(TABS.crafting, 'retired'), false);
    assert.equal(screens.screenExists(TABS.board, 'anything'), true);
    assert.equal(
      screens.screenLabel(TABS.crafting, 'shopping'),
      key('FABRICATE.App.Crafting.Column.ShoppingList')
    );
    for (const [screen, copy] of [
      ['workshop', 'FABRICATE.App.Crafting.Column.Workshop'],
      ['newly', 'FABRICATE.App.Crafting.Column.Newly'],
      ['crafted', 'FABRICATE.App.Crafting.Column.Crafted'],
      ['search', 'FABRICATE.App.Crafting.Workshop.SearchResults'],
    ]) {
      assert.equal(screens.screenExists(TABS.crafting, screen), true);
      assert.equal(screens.screenLabel(TABS.crafting, screen), key(copy));
    }
    assert.equal(screens.screenLabel(TABS.crafting, 'retired'), '');
    assert.equal(screens.screenLabel(TABS.board, 'shopping'), '');
  });

  it('remembers a collection page only while the collection is there, named for it', () => {
    const kit = { id: 'kit', name: 'Ruins kit' };
    const held = { ...store, collections: { list: [kit] } };
    const screens = craftingBackScreens(held, TABS.crafting);
    assert.equal(screens.screenExists(TABS.crafting, 'collection:kit'), true);
    assert.equal(screens.screenLabel(TABS.crafting, 'collection:kit'), kit.name);
    held.collections.list = [];
    assert.equal(screens.screenExists(TABS.crafting, 'collection:kit'), false);
    assert.equal(screens.screenLabel(TABS.crafting, 'collection:kit'), '');
  });
});
