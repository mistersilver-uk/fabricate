import { tick, untrack } from 'svelte';

import { createNavigationHistory } from '../stores/navigationHistory.svelte.js';
import { announceAfterFocusMove } from '../util/announceAfterFocus.js';
import { bindBackNavigation } from '../util/backNavigationInput.js';
import { localize } from '../util/foundryBridge.js';
import { captureScrollers, restoreScrollers } from '../util/scrollSnapshot.js';

// Any press, key, wheel or touch in the shell is the player taking over, and ends the retries.
const TAKE_OVER = ['pointerdown', 'mousedown', 'keydown', 'wheel', 'touchstart'];

/**
 * The player window's Back: records each tab the player leaves, returns to it with the scroll
 * position of every scrolled element, and binds Alt+Left and mouse button 3 on the application
 * element. Call it while the shell component initialises; its effects end with the component.
 *
 * @param {() => { activeTab: string, tabs: Array<{ routeKey: string, text: string }>,
 *   selectTab: ((tab: string) => void)|null, shell: HTMLElement|null, content: HTMLElement|null }} host
 *   Read on every use, so each field is live. `shell` is the shell root inside the application
 *   element; `content` is the scrolling panel.
 * @returns {{ canGoBack: boolean, screen: string, status: string, goBack: () => Promise<void> }}
 *   `status` announces the screen last returned to, for a live region.
 */
export function createPlayerBackNavigation(host) {
  const history = createNavigationHistory();
  const tabExists = (entry) => host().tabs.some((tab) => tab.routeKey === entry.tab);
  const textOf = (routeKey) => host().tabs.find((tab) => tab.routeKey === routeKey)?.text ?? '';
  const previous = $derived(history.peek(tabExists));
  const screen = $derived(previous ? textOf(previous.tab) : '');
  let shown = $state('');

  // Plain locals: they record what was already observed, so the effect is not its own dependency.
  let observedTab;
  let tabObserved = false;
  let tabChangedByBack = null;
  let restoring = null;
  let presses = 0;

  // Before the DOM updates, so the scroll position captured is the one the player is leaving.
  $effect.pre(() => {
    const tab = host().activeTab;
    if (!tabObserved) {
      tabObserved = true;
      observedTab = tab;
      return;
    }
    if (tab === observedTab) return;
    const left = observedTab;
    observedTab = tab;
    const byBack = tabChangedByBack === tab;
    tabChangedByBack = null;
    restoring?.abort();
    if (byBack) return;
    untrack(() =>
      history.record({ tab: left, snapshot: { scrollers: captureScrollers(host().content) } })
    );
  });

  async function restoreScrollPositions(scrollers) {
    const root = host().shell;
    const panel = host().content;
    if (!root || !panel || scrollers.length === 0) return;
    const controller = new AbortController();
    restoring = controller;
    const stop = () => controller.abort();
    for (const type of TAKE_OVER) root.addEventListener(type, stop, { capture: true });
    try {
      await restoreScrollers(panel, scrollers, controller.signal);
    } finally {
      for (const type of TAKE_OVER) root.removeEventListener(type, stop, { capture: true });
      if (restoring === controller) restoring = null;
    }
  }

  // Focus that sat on a control the return removed or disabled moves to the shell, so the next
  // Alt+Left is still heard; focus on a live control stays where it is.
  function refocusIfLost() {
    const root = host().shell;
    const active = root?.ownerDocument.activeElement;
    const lost = !active || active === root.ownerDocument.body || active.disabled === true;
    if (lost) root.focus({ preventScroll: true });
    return lost;
  }

  async function goBack() {
    const entry = history.back(tabExists);
    if (!entry) return;
    const press = ++presses;
    if (entry.tab !== host().activeTab) tabChangedByBack = entry.tab;
    restoring?.abort();
    host().selectTab?.(entry.tab);
    await tick();
    tabChangedByBack = null;
    if (press !== presses) return;
    announceAfterFocusMove(refocusIfLost, () => (shown = textOf(entry.tab)));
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
