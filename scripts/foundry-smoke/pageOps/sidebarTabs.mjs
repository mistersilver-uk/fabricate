/**
 * Sidebar reveals for the walk (issue 3025): a control is waited on inside its own sidebar panel,
 * and the panel is activated on every poll until the control shows, so an activation an overlay or
 * a re-render swallowed is repeated instead of leaving the wait on a hidden panel.
 */

import { describeBlockingOverlay } from './pageLifecycle.mjs';

/** The Items directory's own `action` header button; a popout's or another panel's never matches. */
export function itemsDirectoryAction(action) {
  return `#sidebar #items button[data-fabricate-action="${action}"]`;
}

/**
 * In-page poll: true once `selector` is visible as Playwright defines it (a non-empty box, not
 * `visibility: hidden`); otherwise show `tab` as Foundry's own tab activation does (change the
 * sidebar's tab and expand it), or by its tab control's DOM click where that API is absent, and
 * answer false so the next poll checks again.
 */
export function revealInSidebarTab({ tab, selector }) {
  const target = document.querySelector(selector);
  const box = target?.getBoundingClientRect();
  if (box && box.width > 0 && box.height > 0 && getComputedStyle(target).visibility !== 'hidden') {
    return true;
  }
  const sidebar = globalThis.ui?.sidebar;
  if (typeof sidebar?.changeTab === 'function') {
    sidebar.changeTab(tab, 'primary');
    if (!sidebar.expanded) sidebar.expand?.();
  } else {
    document.querySelector(`#sidebar [data-action="tab"][data-tab="${CSS.escape(tab)}"]`)?.click();
  }
  return false;
}

/** What the sidebar showed when a reveal timed out. Diagnostic only. */
function sidebarState({ selector }) {
  return {
    activeTab: globalThis.ui?.sidebar?.tabGroups?.primary ?? null,
    expanded: globalThis.ui?.sidebar?.expanded ?? null,
    matches: document.querySelectorAll(selector).length,
  };
}

/** Show `tab` until `selector` is visible and return its locator; a timeout names what stood. */
export async function revealSidebarControl(page, { tab, selector, timeout = 10_000 }) {
  try {
    await page.waitForFunction(revealInSidebarTab, { tab, selector }, { timeout, polling: 250 });
  } catch (error) {
    const seen = await page.evaluate(sidebarState, { tab, selector }).catch(() => null);
    const blocker = await describeBlockingOverlay(page);
    throw new Error(
      `${selector} never showed in the ${tab} sidebar tab; the sidebar was ` +
        `${JSON.stringify(seen)}${blocker ? `, under ${blocker}` : ''}. ${error.message}`,
      { cause: error }
    );
  }
  return page.locator(selector).first();
}

/** Show the Items directory and return its visible `action` header button. */
export function showItemsDirectoryAction(page, action) {
  return revealSidebarControl(page, { tab: 'items', selector: itemsDirectoryAction(action) });
}
