/** Back in the player shell: the button, Alt+Left and mouse button 3, and what they leave alone. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { tick } from '../../node_modules/svelte/src/index-client.js';
import { createPlayerExtensionsRegistry } from '../../src/ui/playerExtensions.js';
import { deriveExtensionSurfaces } from '../../src/ui/playerNavModel.js';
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
  gathering: 'ext:downtime:board',
  journal: 'ext:downtime:ledger',
};

/** A companion with two tabs, so the suite switches tabs without mounting the heavy views. */
const PROVIDER = Object.freeze({
  apiVersion: 1,
  id: 'downtime',
  tabs: [
    { id: 'board', label: 'Board', icon: 'fas fa-table' },
    { id: 'ledger', label: 'Ledger', icon: 'fas fa-scroll' },
  ],
  mount({ target, tabId }) {
    if (tabId !== 'board') return () => {};
    const element = target.ownerDocument.createElement('div');
    element.className = lab.className;
    let top = 0;
    let max = lab.growAfterMs > 0 ? 0 : lab.maxTop;
    // A scroller that clamps like a real one: it cannot scroll past what has been drawn.
    Object.defineProperty(element, 'scrollTop', {
      get: () => top,
      set: (value) => {
        top = Math.min(value, max);
      },
    });
    if (lab.growAfterMs > 0) setTimeout(() => (max = lab.maxTop), lab.growAfterMs);
    target.append(element);
    lab.scroller = element;
    return () => {};
  },
});

/** What the Board tab's inner scroller does on its next mount. */
const lab = { className: 'lab-scroller', maxTop: 1000, growAfterMs: 0, scroller: null };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** Visit the Board, scroll its inner list to `top`, leave for the Ledger and press Back. */
async function leaveAndReturn(top, { beforeBack } = {}) {
  const { host, root } = await mountOn();
  await select(host, root, TABS.gathering);
  lab.scroller.scrollTop = top;
  await select(host, root, TABS.journal);
  beforeBack?.();
  backButton(root).click();
  await harness.setProps(host.props());
  await settle();
  return { host, root };
}

function makeHost(initialTab = TABS.crafting) {
  const registry = createPlayerExtensionsRegistry({ emitHook: () => {} });
  registry.publicApi.registerPlayerNavProvider(PROVIDER);
  let activeTab = initialTab;
  return {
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
      },
      extensionSurfaces: deriveExtensionSurfaces(registry),
      extensionNavTabBadges: registry.allNavTabBadges(),
      playerExtensions: registry,
    }),
  };
}

/** The harness localizer renders a key as itself; `localized` proves the key exists in the lang file. */
const key = (name) => (localized(name), name);
const backName = (root) => backButton(root).getAttribute('aria-label');
const backButton = (root) => root.querySelector('[data-actor-bar-back]');
const view = (root) => root.ownerDocument.defaultView;

async function settle() {
  await tick();
  await tick();
}

async function select(host, root, routeKey) {
  root.querySelector(`[data-player-nav-tab="${routeKey}"]`).click();
  await harness.setProps(host.props());
}

async function mountOn(tab = TABS.crafting) {
  const host = makeHost(tab);
  const root = await harness.mount(host.props());
  return { host, root };
}

function altLeft(target, init = {}) {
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

function mouseButton(target, button, type = 'mouseup') {
  const event = new (view(target).MouseEvent)(type, {
    button,
    bubbles: true,
    cancelable: true,
  });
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
  return {
    seen,
    stop() {
      win.removeEventListener('keydown', record);
      win.removeEventListener('mouseup', record);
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
  });

  it('names the screen it returns to and returns to it without recording the return', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    const button = backButton(root);
    assert.equal(button.disabled, false);
    const name = backName(root);
    assert.equal(name.includes(key('FABRICATE.App.Back.To')), true);
    assert.equal(name.includes(key('FABRICATE.App.Nav.Crafting')), true);
    button.click();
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
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    await select(host, root, TABS.journal);
    altLeft(root.querySelector('.fabricate-app-content'));
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.gathering, 'one press, one step');
    altLeft(root.querySelector('.fabricate-app-content'));
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting);
  });

  it('answers Alt+Left and mouse button 3, consuming both before the window', async () => {
    const { host, root } = await mountOn();
    const spy = spyOnWindow(root);
    await select(host, root, TABS.gathering);
    const content = root.querySelector('.fabricate-app-content');
    const key = altLeft(content);
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting);
    assert.equal(key.defaultPrevented, true);

    await select(host, root, TABS.journal);
    const mouse = mouseButton(content, 3);
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting);
    assert.equal(mouse.defaultPrevented, true);
    spy.stop();
    assert.deepEqual(spy.seen, [], 'neither event left the application element');
  });

  it('consumes Alt+Left with no history, and leaves other buttons and keys alone', async () => {
    const { root } = await mountOn();
    const spy = spyOnWindow(root);
    const content = root.querySelector('.fabricate-app-content');
    assert.equal(altLeft(content).defaultPrevented, true);
    assert.equal(mouseButton(content, 1).defaultPrevented, false);
    assert.equal(altLeft(content, { altKey: false }).defaultPrevented, false);
    assert.equal(altLeft(content, { shiftKey: true }).defaultPrevented, false);
    spy.stop();
    assert.deepEqual(
      spy.seen,
      ['mouseup', 'keydown', 'keydown'],
      'only the consumed key was hidden'
    );
  });

  it('leaves Alt+Left to a focused text control but still takes mouse button 3', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    const field = root.ownerDocument.createElement('input');
    field.type = 'text';
    root.append(field);
    field.focus();
    assert.equal(altLeft(field).defaultPrevented, false);
    assert.equal(host.activeTab, TABS.gathering);
    assert.equal(mouseButton(field, 3, 'mousedown').defaultPrevented, true);
    assert.equal(mouseButton(field, 3, 'auxclick').defaultPrevented, true);
    assert.equal(mouseButton(field, 3).defaultPrevented, true);
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.crafting, 'and button 3 goes back');
  });

  it('consumes both inputs but goes nowhere while a modal is open', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    const modal = root.ownerDocument.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    root.append(modal);
    const content = root.querySelector('.fabricate-app-content');
    const spy = spyOnWindow(root);
    assert.equal(altLeft(content).defaultPrevented, true);
    assert.equal(mouseButton(content, 3).defaultPrevented, true);
    spy.stop();
    assert.deepEqual(spy.seen, [], 'neither reached the window');
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.gathering);
  });

  it('restores the scroll position of the tab it returns to', async () => {
    const { host, root } = await mountOn();
    root.querySelector('.fabricate-app-content').scrollTop = 240;
    await select(host, root, TABS.gathering);
    root.querySelector('.fabricate-app-content').scrollTop = 0;
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(root.querySelector('.fabricate-app-content').scrollTop, 240);
  });

  it('restores a scroller inside the tab, not only the panel', async () => {
    Object.assign(lab, { className: 'lab-scroller', maxTop: 1000, growAfterMs: 0 });
    await leaveAndReturn(300);
    assert.equal(lab.scroller.scrollTop, 300);
  });

  it('keeps retrying for a list that fills in after the first draw', async () => {
    Object.assign(lab, { className: 'lab-scroller', maxTop: 1000, growAfterMs: 0 });
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    lab.scroller.scrollTop = 300;
    await select(host, root, TABS.journal);
    lab.growAfterMs = 150;
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    assert.equal(lab.scroller.scrollTop, 0, 'not drawn tall enough yet');
    await wait(400);
    assert.equal(lab.scroller.scrollTop, 300);
  });

  it('skips a scroller that no longer matches what was saved', async () => {
    Object.assign(lab, { className: 'lab-scroller', maxTop: 1000, growAfterMs: 0 });
    await leaveAndReturn(300, { beforeBack: () => (lab.className = 'another-list') });
    assert.equal(lab.scroller.scrollTop, 0);
  });

  it('stops restoring the moment the player takes over', async () => {
    Object.assign(lab, { className: 'lab-scroller', maxTop: 1000, growAfterMs: 0 });
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    lab.scroller.scrollTop = 300;
    await select(host, root, TABS.journal);
    lab.growAfterMs = 150;
    backButton(root).click();
    await harness.setProps(host.props());
    await settle();
    root
      .querySelector('.fabricate-app-content')
      .dispatchEvent(new (view(root).Event)('wheel', { bubbles: true }));
    await wait(400);
    assert.equal(lab.scroller.scrollTop, 0);
  });

  it('binds once and unbinds when the window is destroyed', async () => {
    const { host, root } = await mountOn();
    await select(host, root, TABS.gathering);
    await select(host, root, TABS.journal);
    await harness.setProps(host.props());
    altLeft(root.querySelector('.fabricate-app-content'));
    await harness.setProps(host.props());
    assert.equal(host.activeTab, TABS.gathering, 'one binding takes one step');

    const content = root.querySelector('.fabricate-app-content');
    harness.component.$destroy();
    assert.equal(altLeft(content).defaultPrevented, false, 'nothing listens after teardown');
  });

  it('takes focus on a press on empty space without stealing it from a control', async () => {
    const { root } = await mountOn();
    const shell = root.querySelector('.fabricate-app-shell');
    assert.equal(shell.getAttribute('tabindex'), '-1');
    const down = (target) =>
      target.dispatchEvent(new (view(root).Event)('pointerdown', { bubbles: true }));
    const control = backButton(root);
    control.focus();
    down(control);
    assert.equal(root.ownerDocument.activeElement === shell, false);
    down(root.querySelector('.fabricate-app-main'));
    assert.equal(root.ownerDocument.activeElement === shell, true);
  });
});
