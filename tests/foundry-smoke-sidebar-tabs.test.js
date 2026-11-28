/**
 * The smoke's sidebar reveals (issue 3025): an Items header action is waited on inside the Items
 * directory only, and the panel is re-activated on every poll until the action shows, so a lost
 * activation cannot leave the wait on a hidden panel.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';

import { Window } from 'happy-dom';

import {
  itemsDirectoryAction,
  revealSidebarControl,
  showItemsDirectoryAction,
} from '../scripts/foundry-smoke/pageOps/sidebarTabs.mjs';

const CRAFT = itemsDirectoryAction('craft');
const TAB_CONTROL = '#sidebar [data-action="tab"][data-tab="items"]';

/**
 * A page whose Items action shows only while Items is the expanded sidebar's tab, and whose first
 * `lostActivations` tab changes are swallowed, as an overlay or a re-render swallows one.
 * `waitForFunction` polls the real in-page predicate.
 */
function fakeSidebar({
  lostActivations = 0,
  activeTab = 'chat',
  expanded = true,
  api = true,
  visibility = 'visible',
  blocker,
} = {}) {
  const seen = { activations: 0, tabClicks: 0, polls: 0 };
  const sidebar = {
    tabGroups: { primary: activeTab },
    expanded,
    expand: () => (sidebar.expanded = true),
  };
  const changeTab = (tab, group) => {
    seen.activations += 1;
    if (seen.activations > lostActivations) sidebar.tabGroups[group] = tab;
  };
  if (api) sidebar.changeTab = changeTab;
  const shown = () => sidebar.expanded && sidebar.tabGroups.primary === 'items';
  const button = {
    getBoundingClientRect: () => ({ width: shown() ? 24 : 0, height: shown() ? 24 : 0 }),
  };
  // Foundry's tab click both changes the tab and expands a collapsed sidebar.
  const tabControl = {
    click: () => ((seen.tabClicks += 1), changeTab('items', 'primary'), sidebar.expand()),
  };
  const dialog = { getAttribute: () => blocker, querySelector: () => null };
  const document = {
    querySelector: (selector) => {
      if (selector === CRAFT) return button;
      if (selector === TAB_CONTROL) return tabControl;
      if (selector.startsWith('dialog[open]')) return blocker ? dialog : null;
      return null;
    },
    querySelectorAll: (selector) => (selector === CRAFT ? [button] : []),
  };
  const context = {
    document,
    ui: { sidebar },
    getComputedStyle: () => ({ visibility }),
    CSS: { escape: (value) => value },
  };
  context.globalThis = context;
  const run = (fn, arg) => runInNewContext(`(${fn})(arg)`, { ...context, arg });
  const page = {
    waitForFunction: async (fn, arg, { timeout }) => {
      for (let poll = 0; poll < 20; poll += 1) {
        seen.polls += 1;
        if (run(fn, arg)) return true;
      }
      throw new Error(`Timeout ${timeout}ms exceeded.`);
    },
    evaluate: async (fn, arg) => run(fn, arg),
    locator: (selector) => ({ first: () => ({ selector }) }),
  };
  return { page, seen, sidebar };
}

describe('sidebar reveals', () => {
  it('scopes an Items action to the sidebar directory, never the tab control or a popout', () => {
    const { document } = new Window().window;
    document.body.innerHTML = `
      <aside id="sidebar">
        <nav id="sidebar-tabs"><button data-action="tab" data-tab="items"></button></nav>
        <div id="sidebar-content">
          <section id="chat" data-tab="chat"><button data-fabricate-action="craft" id="chat-copy"></button></section>
          <section id="items" data-tab="items">
            <header class="directory-header"><button data-fabricate-action="craft" id="directory"></button></header>
          </section>
        </div>
      </aside>
      <section id="items-popout"><button data-fabricate-action="craft" id="popout"></button></section>`;
    const matched = [...document.querySelectorAll(CRAFT)].map((button) => button.id);
    assert.deepEqual(matched, ['directory']);
  });

  it('re-activates the Items panel until its action shows, so a lost activation recovers', async () => {
    const { page, seen } = fakeSidebar({ lostActivations: 2 });
    const located = await showItemsDirectoryAction(page, 'craft');
    assert.equal(located.selector, CRAFT);
    assert.equal(seen.activations, 3, 'one activation per poll the action stayed hidden');
    assert.equal(seen.polls, 4, 'the poll that saw it shown answers without activating');
  });

  it('never activates a panel whose action already shows', async () => {
    const { page, seen } = fakeSidebar({ activeTab: 'items' });
    await showItemsDirectoryAction(page, 'craft');
    assert.equal(seen.activations, 0);
    assert.equal(seen.polls, 1);
  });

  it('expands a collapsed sidebar whose Items tab is already active', async () => {
    const { page, sidebar } = fakeSidebar({ activeTab: 'items', expanded: false });
    await showItemsDirectoryAction(page, 'craft');
    assert.equal(sidebar.expanded, true);
  });

  it("clicks the tab's own control where Foundry has no changeTab API", async () => {
    const { page, seen } = fakeSidebar({ api: false });
    await showItemsDirectoryAction(page, 'craft');
    assert.equal(seen.tabClicks, 1);
  });

  it('counts a boxed but visibility:hidden action as hidden', async () => {
    const { page } = fakeSidebar({ visibility: 'hidden' });
    await assert.rejects(
      revealSidebarControl(page, { tab: 'items', selector: CRAFT }),
      /never showed/
    );
  });

  it('a timeout names the sidebar state and any blocker, keeping the original error as cause', async () => {
    const { page } = fakeSidebar({ lostActivations: Infinity, blocker: 'Configure Settings' });
    const failure = await revealSidebarControl(page, { tab: 'items', selector: CRAFT }).then(
      () => assert.fail('the reveal must time out'),
      (error) => error
    );
    assert.match(failure.message, /#sidebar #items button\[data-fabricate-action="craft"\]/);
    assert.match(failure.message, /"activeTab":"chat","expanded":true,"matches":1/);
    assert.match(failure.message, /under a modal dialog \("Configure Settings"\)/);
    assert.match(failure.cause.message, /^Timeout 10000ms exceeded\.$/);
  });
});
