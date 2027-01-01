import { tick, untrack } from 'svelte';

import { createNavigationHistory } from '../stores/navigationHistory.svelte.js';
import { bindBackNavigation } from '../util/backNavigationInput.js';
import { captureScrollers, restoreScrollers } from '../util/scrollSnapshot.js';

const FOCUSABLE =
  'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';

/**
 * The player window's Back: records each tab the player leaves, returns to it with its scroll
 * position, and binds Alt+Left and mouse button 3 on the application element. Call it while the
 * shell component initialises; its effects end with the component.
 *
 * @param {object} host
 * @param {() => string} host.activeTab
 * @param {() => Array<{ routeKey: string, text: string }>} host.tabs
 * @param {(tab: string) => void} host.selectTab
 * @param {() => HTMLElement|null} host.shell The shell root, inside the application element.
 * @param {() => HTMLElement|null} host.content The scrolling panel.
 * @returns {{ canGoBack: boolean, screen: string, goBack: () => Promise<void>, focusShellFromSpace: (event: Event) => void }}
 */
export function createPlayerBackNavigation({ activeTab, tabs, selectTab, shell, content }) {
  const history = createNavigationHistory();
  const tabExists = (entry) => tabs().some((tab) => tab.routeKey === entry.tab);
  const previous = $derived(history.peek(tabExists));
  const screen = $derived(
    previous ? (tabs().find((tab) => tab.routeKey === previous.tab)?.text ?? '') : ''
  );

  // Plain locals: they record what was already observed, so the effect is not its own dependency.
  let observedTab;
  let tabObserved = false;
  let tabChangedByBack = null;
  let restoring = null;

  // Before the DOM updates, so the scroll position captured is the one the player is leaving.
  $effect.pre(() => {
    const tab = activeTab();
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
      history.record({ tab: left, snapshot: { scrollers: captureScrollers(content()) } })
    );
  });

  // Any press, key, wheel or touch in the shell is the player taking over, and ends the retries.
  const TAKE_OVER = ['pointerdown', 'mousedown', 'keydown', 'wheel', 'touchstart'];

  async function restoreScrollPositions(entry) {
    restoring?.abort();
    const root = shell();
    const panel = content();
    const scrollers = entry.snapshot?.scrollers ?? [];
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

  async function goBack() {
    const entry = history.back(tabExists);
    if (!entry) return;
    if (entry.tab !== activeTab()) tabChangedByBack = entry.tab;
    restoring?.abort();
    selectTab(entry.tab);
    await tick();
    tabChangedByBack = null;
    restoreScrollPositions(entry);
  }

  $effect(() => {
    const root = shell();
    if (!root) return;
    return bindBackNavigation(root.closest('.fabricate-app') ?? root, goBack);
  });

  // A press on space no control owns moves focus to the shell, so Alt+Left is heard there.
  function focusShellFromSpace(event) {
    const root = shell();
    const owner = event.target?.closest?.(FOCUSABLE);
    if (owner && owner !== root) return;
    root?.focus({ preventScroll: true });
  }

  return {
    get canGoBack() {
      return previous !== null;
    },
    get screen() {
      return screen;
    },
    goBack,
    focusShellFromSpace,
  };
}
