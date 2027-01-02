import { tick, untrack } from 'svelte';

import { createNavigationHistory } from '../stores/navigationHistory.svelte.js';
import { announceAfterFocusMove } from '../util/announceAfterFocus.js';
import { bindBackNavigation } from '../util/backNavigationInput.js';
import { localize } from '../util/foundryBridge.js';
import { captureScrollers, restoreScrollers } from '../util/scrollSnapshot.js';

// Any press, key, wheel or touch in the shell is the player taking over, and ends the retries.
const TAKE_OVER = ['pointerdown', 'mousedown', 'keydown', 'wheel', 'touchstart'];

// Restores the scrollers once the shell is drawn, until any take-over event from the player.
// `setController` is told the controller first so a later Back can abort it; it is returned last.
async function restoreOver(host, scrollers, setController) {
  const root = host.shell;
  const panel = host.content;
  if (!root || !panel || scrollers.length === 0) return null;
  const controller = new AbortController();
  setController(controller);
  const stop = () => controller.abort();
  for (const type of TAKE_OVER) root.addEventListener(type, stop, { capture: true });
  try {
    await restoreScrollers(panel, scrollers, controller.signal);
  } finally {
    for (const type of TAKE_OVER) root.removeEventListener(type, stop, { capture: true });
  }
  return controller;
}

// Focus that sat on a control the return removed or disabled moves to the shell, so the next
// Alt+Left is still heard; focus on a live control stays where it is.
function refocusIfLost(root) {
  const active = root?.ownerDocument.activeElement;
  const lost = !active || active === root.ownerDocument.body || active.disabled === true;
  if (lost) root.focus({ preventScroll: true });
  return lost;
}

// From another tab, the returned tab's own place to land (a recipe's details); else the shell when
// focus was lost.
function land(host, entry, sameTab) {
  const returned = !sameTab && host.returnFocus?.(entry.tab, host.shell) === true;
  return returned || refocusIfLost(host.shell);
}

/**
 * The player window's Back: records each tab, and each screen within a tab, the player leaves,
 * returns to it with the scroll position of every scrolled element, and binds Alt+Left and mouse
 * button 3 on the application element. Call it while the shell component initialises; its effects
 * end with the component.
 *
 * @param {() => { activeTab: string, tabs: Array<{ routeKey: string, text: string }>,
 *   selectTab: ((tab: string) => void)|null, shell: HTMLElement|null, content: HTMLElement|null,
 *   screen?: string|null, selectScreen?: (tab: string, screen: string) => void,
 *   screenExists?: (tab: string, screen: string) => boolean,
 *   screenLabel?: (tab: string, screen: string) => string,
 *   returnFocus?: (tab: string, shell: HTMLElement|null) => boolean }} host
 *   Read on every use, so each field is live. `screen` is the active tab's own screen, if it has
 *   several, and `screenLabel` names one for the Back button. `shell` is the shell root inside the
 *   application element; `content` is the scrolling panel.
 * @returns {{ canGoBack: boolean, screen: string, status: string, goBack: () => Promise<void> }}
 *   `status` announces the screen last returned to, for a live region.
 */
export function createPlayerBackNavigation(host) {
  const history = createNavigationHistory();
  const entryExists = (entry) =>
    host().tabs.some((tab) => tab.routeKey === entry.tab) &&
    (!entry.screen || host().screenExists?.(entry.tab, entry.screen) !== false);
  const tabText = (routeKey) => host().tabs.find((tab) => tab.routeKey === routeKey)?.text ?? '';
  // A screen left inside its tab is named by the screen; a tab left behind, by the tab.
  const textOf = (entry) =>
    entry.snapshot?.withinTab && entry.screen
      ? host().screenLabel?.(entry.tab, entry.screen) || tabText(entry.tab)
      : tabText(entry.tab);
  const previous = $derived(history.peek(entryExists));
  const screen = $derived(previous ? textOf(previous) : '');
  let shown = $state('');

  // Plain locals: they record what was already observed, so the effect is not its own dependency.
  let observedTab;
  let observedScreen = null;
  let tabObserved = false;
  let changedByBack = null;
  let restoring = null;
  let presses = 0;

  // Before the DOM updates, so the scroll position captured is the one the player is leaving.
  $effect.pre(() => {
    const tab = host().activeTab;
    const current = host().screen ?? null;
    if (!tabObserved) {
      tabObserved = true;
      observedTab = tab;
      observedScreen = current;
      return;
    }
    if (tab === observedTab && current === observedScreen) return;
    const left = { tab: observedTab, screen: observedScreen, withinTab: tab === observedTab };
    observedTab = tab;
    observedScreen = current;
    const byBack = changedByBack?.tab === tab && changedByBack.screen === current;
    changedByBack = null;
    restoring?.abort();
    if (byBack) return;
    untrack(() =>
      history.record({
        tab: left.tab,
        screen: left.screen,
        snapshot: { scrollers: captureScrollers(host().content), withinTab: left.withinTab },
      })
    );
  });

  async function restoreScrollPositions(scrollers) {
    const controller = await restoreOver(host(), scrollers, (next) => (restoring = next));
    if (restoring === controller) restoring = null;
  }

  async function goBack() {
    const entry = history.back(entryExists);
    if (!entry) return;
    const press = ++presses;
    const screenNow = host().screen ?? null;
    const sameTab = entry.tab === host().activeTab;
    if (!sameTab || (entry.screen ?? null) !== screenNow) {
      changedByBack = { tab: entry.tab, screen: entry.screen ?? null };
    }
    restoring?.abort();
    // The screen is set before the tab, so the tab never shows a screen it is about to leave.
    if (entry.screen) host().selectScreen?.(entry.tab, entry.screen);
    if (!sameTab) host().selectTab?.(entry.tab);
    await tick();
    changedByBack = null;
    if (press !== presses) return;
    announceAfterFocusMove(land.bind(null, host(), entry, sameTab), () => (shown = textOf(entry)));
    await restoreScrollPositions(entry.snapshot?.scrollers ?? []);
  }

  $effect(() => {
    const root = host().shell;
    if (!root) return;
    const unbind = bindBackNavigation(root.closest('.fabricate-app') ?? root, goBack);
    return () => {
      unbind();
      restoring?.abort();
    };
  });

  return {
    get canGoBack() {
      return previous !== null;
    },
    get screen() {
      return screen;
    },
    get status() {
      return shown ? localize('FABRICATE.App.Back.Showing', { screen: shown }) : '';
    },
    goBack,
  };
}
