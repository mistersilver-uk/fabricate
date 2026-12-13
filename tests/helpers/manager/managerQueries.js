/**
 * The manager root's locators, and the settle sequences around them, shared by the manager mount
 * suites.
 */
import assert from 'node:assert/strict';
import { flushSync, tick } from 'svelte';

import { ANNOUNCE_AFTER_FOCUS_MS } from '../../../src/ui/svelte/util/announceAfterFocus.js';
import { chooseSelectOption } from '../select-control.js';
import { shippedString } from './managerLocalization.js';

/**
 * Press one control and settle the DOM: the click, the microtask its handler may await, then the
 * synchronous effect flush that renders the result.
 *
 * @param {Element} element The control to press.
 */
export async function act(element) {
  element.click();
  await tick();
  flushSync();
}

// Every recorded store call except the route-scoped search clear.
function callsWithoutRouteScopedClear(calls) {
  return calls.filter((call) => call[0] !== 'clearLibrarySearches');
}

// Set a control's value and fire the input event Svelte's bind:value listens for.
function setInputValue(element, value) {
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}

async function settleDowntimeProvider() {
  await Promise.resolve();
  await tick();
  await tick();
  flushSync();
}

/** Wait for a sentence that is queued behind a focus utterance. */
async function waitForQueuedAnnouncement() {
  await new Promise((resolve) => setTimeout(resolve, ANNOUNCE_AFTER_FOCUS_MS + 40));
  await tick();
  flushSync();
}


function headerSaveButton(target) {
  return Array.from(target.querySelectorAll('.manager-header-actions .fabricate-button')).find(
    (button) => button.textContent.includes('Save')
  );
}

/** The header's one Save, found by its glyph rather than its wording. */
function headerSaveControl(target) {
  const buttons = target.querySelectorAll(':scope .manager-header-actions .fabricate-button');
  const saves = [...buttons].filter(
    (button) => button.querySelector('.fa-save')
  );
  assert.equal(saves.length, 1, `the header drew ${saves.length} Save buttons`);
  return saves[0];
}

function editRecipeName(target, value) {
  const nameInput = target.querySelector('.manager-main [data-recipe-field="name"]');
  nameInput.value = value;
  nameInput.dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
}

// Shared assertion for a resolution-mode RadioCardGroup's option list: the rows render in the
// expected order, each wraps a real radio in the named group, and each has a non-empty description.
function assertResolutionCard(card, { optionAttr, groupName, expectedValues }) {
  assert.ok(card, 'resolution-mode card should render');
  const rows = [...card.querySelectorAll(`[${optionAttr}]`)];
  assert.deepEqual(
    rows.map((row) => row.getAttribute(optionAttr)),
    expectedValues,
    'card lists its options in order'
  );
  assert.ok(
    rows.every((row) => row.querySelector(`input[type="radio"][name="${groupName}"]`)),
    'each row wraps a real radio in the group'
  );
  assert.ok(
    rows.every(
      (row) => row.querySelector('.manager-resolution-option-desc')?.textContent.trim().length > 0
    ),
    'each row has a non-empty description'
  );
  return rows;
}

export {
  assertResolutionCard,
  callsWithoutRouteScopedClear,
  editRecipeName,
  headerSaveButton,
  headerSaveControl,
  setInputValue,
  settleDowntimeProvider,
  waitForQueuedAnnouncement,
};

/**
 * The target-bound half of the family, closed over the LIVE mount target.
 *
 * @param {() => HTMLElement} getTarget Reads the element the suite last mounted into.
 * @returns {object} The locators, under the names the suites already use.
 */
export function createManagerQueries(getTarget) {
  // An exact label match, scoped to one rail section.
  function railButton(labelText, { world }) {
    const selector = world
      ? '.manager-nav-button.manager-world-nav-item'
      : '.manager-nav-button:not(.manager-world-nav-item)';
    const matches = Array.from(getTarget().querySelectorAll(selector)).filter(
      (button) => button.querySelector('.manager-nav-label')?.textContent.trim() === labelText
    );
    assert.ok(
      matches.length <= 1,
      `${matches.length} rail buttons are labelled "${labelText}" in the ` +
        `${world ? 'world' : 'system'} scope; the lookup is ambiguous`
    );
    return matches[0];
  }

  function navButton(labelText) {
    return railButton(labelText, { world: false });
  }

  function worldNavButton(labelText) {
    return railButton(labelText, { world: true });
  }

  // Checks Studio navigation: the four Checks children (crafting, salvage, gathering,
  // validation) are rail routes, and the sections of each route are what the strip across the
  // pane switches.
  async function openChecksActivity(activity) {
    const child = getTarget().querySelector(`[data-checks-nav-item="${activity}"]`);
    assert.ok(child, `the Checks rail should offer a ${activity} child`);
    await act(child);
  }

  async function openChecksSection(section) {
    const button = getTarget().querySelector(`#checks-section-${section}`);
    assert.ok(button, `the section strip should offer "${section}"`);
    await act(button);
  }

  function gatheringSubitem(labelText) {
    return Array.from(getTarget().querySelectorAll('.manager-nav-subitem')).find((button) =>
      button.textContent.includes(labelText)
    );
  }

  function gatheringToggle() {
    // Target the Gathering group's toggle specifically: the Crafting group also renders a
    // `.manager-nav-toggle`, ahead of Gathering in the rail.
    return getTarget().querySelector('#manager-nav-gathering + .manager-nav-toggle');
  }

  /** A rail entry by its DOM id, failing here rather than as a click on nothing. */
  function railItem(id) {
    const item = getTarget().querySelector(`#${id}`);
    assert.ok(Boolean(item), `the rail drew no #${id}`);
    return item;
  }

  /** The one control under `scope` whose accessible name is exactly `label`. */
  function labelledControl(scope, label) {
    const found = [...getTarget().querySelectorAll(`${scope} [aria-label]`)].filter(
      (control) => control.getAttribute('aria-label') === label
    );
    assert.equal(found.length, 1, `${scope} holds ${found.length} controls named ${label}`);
    return found[0];
  }

  function worldNavItem(id) {
    return getTarget().querySelector(`#manager-world-nav-${id}`);
  }

  /** Open one browse row's overflow menu and return its panel. */
  async function openRowMenu(rowSelector) {
    const trigger = getTarget().querySelector(`${rowSelector} .fabricate-icon-button[aria-haspopup="menu"]`);
    assert.ok(Boolean(trigger), `${rowSelector} renders no overflow menu trigger`);
    await act(trigger);

    const panels = getTarget().querySelectorAll('[role="menu"]');
    assert.equal(panels.length, 1, 'exactly one row menu is open at a time');
    return panels[0];
  }

  /** The commands one row's overflow menu offers, read and then closed again. */
  async function rowMenuCommands(rowSelector) {
    const panel = await openRowMenu(rowSelector);
    const labels = Array.from(panel.querySelectorAll('[role="menuitem"]')).map((item) =>
      item.textContent.trim()
    );
    getTarget().querySelector(`${rowSelector} .fabricate-icon-button[aria-haspopup="menu"]`).click();
    await tick();
    flushSync();
    return labels;
  }

  async function runRowMenuCommand(rowSelector, itemLabel) {
    const panel = await openRowMenu(rowSelector);
    const item = Array.from(panel.querySelectorAll('[role="menuitem"]')).find(
      (candidate) => candidate.textContent.trim() === itemLabel
    );
    assert.ok(Boolean(item), `${rowSelector}'s menu offers no "${itemLabel}" command`);
    await act(item);
  }

  // The three reads every Downtime seam case makes, named once. `downtimeTabIds` is core-fallback
  // only.
  function downtimeTabIds() {
    return Array.from(getTarget().querySelectorAll('[data-downtime-tab]')).map(
      (tab) => tab.dataset.downtimeTab
    );
  }

  function downtimeRailIds() {
    return Array.from(getTarget().querySelectorAll('[data-world-downtime-item]')).map(
      (item) => item.dataset.worldDowntimeItem
    );
  }

  function activeCompanionPanel() {
    return getTarget().querySelector('[data-downtime-extension-panel]');
  }

  const railBodyCollapsed = () =>
    getTarget().querySelector('.manager-body').classList.contains('is-rail-collapsed');
  const railToggleControl = () => getTarget().querySelector('[data-manager-rail-toggle]');

  /**
   * Every claim the Downtime rail lock makes about the collapse control, in one place.
   *
   * @param {() => Array<Array<unknown>>} railWrites reads the `managerRailCollapsed` writes so far.
   */
  function assertRailLockedOpen(railWrites) {
    const toggle = railToggleControl();
    assert.ok(!railBodyCollapsed(), 'arriving on the companion surface displays the rail expanded');
    assert.ok(
      Boolean(getTarget().querySelector('[data-world-downtime-submenu]')),
      'which is the whole point — the sub-items are the only way to the other screens'
    );
    assert.equal(toggle.disabled, true, 'and the collapse control is genuinely disabled');
    assert.equal(toggle.getAttribute('aria-disabled'), 'true');
    assert.equal(
      toggle.getAttribute('aria-pressed'),
      'false',
      'every attribute reads the DISPLAYED state, not the stored one'
    );
    assert.equal(
      toggle.getAttribute('aria-label'),
      shippedString('FABRICATE.Admin.Manager.Nav.CollapseRail')
    );
    assert.equal(
      toggle.getAttribute('title'),
      shippedString('FABRICATE.Admin.Manager.Nav.RailLockedOpen'),
      'the title explains the lock, and it is sidebar-worded rather than the section string'
    );
    assert.ok(
      Boolean(toggle.querySelector('.fa-angles-left')),
      'the chevron points the way the control would actually move'
    );
    assert.deepEqual(railWrites(), [], 'and nothing about the lock writes a client preference');
  }

  /**
   * Prove the lock is a rule about STATE rather than one control's attribute. The first press only
   * proves the attribute: happy-dom suppresses handlers on a `disabled` button, so
   * `toggleManagerRail`'s own `if (railLockedOpen) return;` is never reached.
   *
   * @param {() => Array<Array<unknown>>} railWrites reads the `managerRailCollapsed` writes so far.
   */
  async function assertRailLockSurvivesPresses(railWrites) {
    await act(railToggleControl());
    assert.ok(!railBodyCollapsed(), 'the disabled control does not collapse the rail');

    const toggle = railToggleControl();
    toggle.removeAttribute('disabled');
    await act(toggle);
    assert.ok(
      !railBodyCollapsed(),
      'and the handler refuses too, so the lock is inert rather than merely styled'
    );
    assert.deepEqual(railWrites(), [], 'neither press writes the stored collapse preference');
  }


  function managerTitle() {
    return getTarget().querySelector('.manager-header .manager-title').textContent.trim();
  }

  function managerSubtitle() {
    // An empty lede draws no subtitle, which reads as no text.
    return getTarget().querySelector('.manager-header .manager-subtitle')?.textContent.trim() ?? '';
  }

  // World > Travel's rail group. The parent sits in the World section; the two destination
  // sub-items carry ids that never name a crafting system.
  function worldTravelItem(id) {
    return getTarget().querySelector(
      id === 'travel' ? '#manager-world-nav-travel' : `#manager-travel-nav-${id}`
    );
  }

  // The gated Crafting nav group nests Recipes as a sub-route.
  function craftingParent() {
    return getTarget().querySelector('#manager-nav-crafting');
  }

  function craftingSubitem(labelText) {
    return Array.from(getTarget().querySelectorAll('#manager-crafting-submenu .manager-nav-subitem')).find(
      (button) => button.textContent.includes(labelText)
    );
  }

  // The Crafting sub-entries currently carrying both halves of the active treatment.
  function activeCraftingSubitemIds() {
    return Array.from(getTarget().querySelectorAll('#manager-crafting-submenu .manager-nav-subitem'))
      .filter(
        (button) =>
          button.classList.contains('is-active') && button.getAttribute('aria-current') === 'page'
      )
      .map((button) => button.id.replace('manager-crafting-nav-', ''));
  }

  // The one scope-switch driver for the route-reconciliation cases: choose the system
  // on the scope Select, settle, and report the rendered route.
  async function switchScopeSystemTo(systemId) {
    chooseSelectOption(getTarget(), '[data-manager-scope-select]', systemId);
    await tick();
    flushSync();
    return getTarget().querySelector('.fabricate-manager').dataset.managerView;
  }

  /**
   * The three numbers one vocabulary is counted by: the nav
   * rail's badge, which is the whole screen's vocabulary; the panel's own entry chip; and the rows
   * it actually renders, reserved row included. The rail badge is deliberately not per-kind - it
   * is the sum, and a per-panel assertion that quoted it would be asserting a different number.
   *
   * @param {string} kind `recipeCategories` | `componentCategories` | `componentTags`
   * @param {string} rowAttr that panel's own row hook
   */
  function vocabularyCounters(kind, rowAttr) {
    const panel = getTarget().querySelector(`[data-vocabulary-panel="${kind}"]`);
    assert.ok(Boolean(panel), `the ${kind} panel is not mounted, so its counters read nothing`);
    return {
      railBadge: getTarget().querySelector('#manager-nav-tags .manager-nav-count').textContent.trim(),
      entryChip: panel.querySelector('[data-vocabulary-shown-count] span').textContent.trim(),
      rowCount: panel.querySelectorAll(`[${rowAttr}]`).length,
    };
  }

  /**
   * The manager's Back verb, asserted on the route that renders it.
   *
   * @param {string} hook the control's own `data-*` attribute selector
   * @param {string} route the `currentView` it renders on, named in the failure message
   */
  function assertHeaderBackIsGhost(hook, route) {
    const back = getTarget().querySelector(`.manager-header-actions ${hook}`);
    assert.ok(Boolean(back), `${route} should render its header Back control at ${hook}`);
    assert.ok(
      back.classList.contains('fabricate-button'),
      `${route}'s Back should render through the Button primitive, not a hand-written class`
    );
    assert.ok(
      back.classList.contains('is-ghost'),
      `${route}'s Back should carry the ghost role, as every other Back in this container does`
    );
  }

  return {
      activeCompanionPanel,
      activeCraftingSubitemIds,
      assertHeaderBackIsGhost,
      assertRailLockSurvivesPresses,
      assertRailLockedOpen,
      craftingParent,
      craftingSubitem,
      downtimeRailIds,
      downtimeTabIds,
      gatheringSubitem,
      gatheringToggle,
      labelledControl,
      managerSubtitle,
      managerTitle,
      navButton,
      openChecksActivity,
      openChecksSection,
      openRowMenu,
      railBodyCollapsed,
      railButton,
      railItem,
      railToggleControl,
      rowMenuCommands,
      runRowMenuCommand,
      switchScopeSystemTo,
      vocabularyCounters,
      worldNavButton,
      worldNavItem,
      worldTravelItem,
  };
}
