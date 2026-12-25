/**
 * The switched-off rows' assertions, which a still cannot show: each reads facts in the page, and
 * `expectFacts` fails the row as a problem when any is false, naming them; the row records the
 * facts it asserted as its note (`expectFacts` lives in `rowState.mjs`, shared by every row). The in-page bodies take their expected words from the module's
 * own language keys, passed in as `keys` (an evaluated body sees no module scope), so a
 * translated world asserts the same thing.
 */

export const KEYS = Object.freeze({
  reason: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.Reason',
  waitingHint: 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.WaitingHint',
  statusAll: 'FABRICATE.Admin.Manager.Environment.Tasks.StatusAll',
  mode: {
    routed: 'FABRICATE.Admin.Manager.GatheringMode.Routed.Label',
    d100: 'FABRICATE.Admin.Manager.GatheringMode.D100.Label',
    simple: 'FABRICATE.Admin.Manager.GatheringMode.Simple.Label',
    progressive: 'FABRICATE.Admin.Manager.GatheringMode.Progressive.Label',
    straight: 'FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight',
  },
});

/** In-page: the open Foundry tooltip's text once it opens on `selector`, '' after `waitMs`. */
export async function tooltipOn({ selector, waitMs = 3000 }) {
  const element = document.querySelector(selector);
  // Counted, not timed: a page may pin its clock, as the View Lab does.
  for (let waited = 0; waited < waitMs; waited += 100) {
    if (element && game.tooltip?.element === element) {
      return (game.tooltip.tooltip?.textContent ?? '').trim();
    }
    await new Promise((settle) => setTimeout(settle, 100));
  }
  return '';
}

/** In-page: close any open tooltip and drop focus, so the record holds neither. */
export function settlePointer() {
  game.tooltip?.deactivate?.();
  document.activeElement?.blur?.();
}

/** In-page: whether Foundry's tooltip is closed, or at least no longer on the element at `selector`. */
export function tooltipClosed({ selector }) {
  const element = document.querySelector(selector);
  return Boolean(element) && game.tooltip?.element !== element;
}

/** In-page: the words the module gives `marker`'s reason, as the switch should show them. */
export function reasonText({ marker, keys }) {
  const old = keys.mode[marker.mode] ? game.i18n.localize(keys.mode[marker.mode]) : marker.mode;
  return game.i18n.format(`${keys.reason}.${marker.reason}`, { old });
}

/** In-page: the switch at `selector` as a reader meets it. */
export function switchFacts({ selector, keys }) {
  const element = document.querySelector(selector);
  if (!element) return { present: false };
  const description = (element.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.querySelector(`#${CSS.escape(id)}`)?.textContent.trim() ?? `#${id}?`)
    .join(' ');
  element.focus();
  const focusable = document.activeElement === element;
  element.blur();
  return {
    present: true,
    on: element.classList.contains('is-on'),
    pressed: element.getAttribute('aria-pressed'),
    unavailable: element.getAttribute('aria-disabled') === 'true',
    nativeDisabled: element.disabled === true,
    tabIndex: element.tabIndex,
    focusable,
    tooltip: element.dataset.tooltip ?? null,
    description,
    waitingHint: game.i18n.localize(keys.waitingHint),
  };
}

/** In-page: the task library's status filter and listed rows. */
export function libraryFacts({ keys }) {
  const browser = document.querySelector('.fabricate-manager [data-gathering-tasks-browser]');
  const trigger = browser?.querySelector(':scope .manager-task-toolbar .manager-filter button');
  return {
    filterLabel: trigger?.textContent.trim() ?? null,
    allLabel: game.i18n.localize(keys.statusAll),
    listed: [...(browser?.querySelectorAll('[data-gathering-task-id]') ?? [])].map(
      (row) => row.dataset.gatheringTaskId
    ),
    notice: Boolean(browser?.querySelector('[data-gathering-tasks-switched-off-notice]')),
  };
}

/** In-page: wait up to `waitMs` for `taskId` to be stored switched on with no marker. */
export async function awaitSwitchedOn({ systemId, taskId, waitMs = 8000 }) {
  let stored = null;
  for (let waited = 0; waited < waitMs; waited += 200) {
    const slice = game.settings.get('fabricate', 'gatheringConfig')?.systems?.[systemId];
    const found = slice?.tasks?.find((entry) => entry.id === taskId);
    stored = found
      ? { enabled: found.enabled !== false, marker: found.modeSwitchOff ?? null }
      : null;
    if (stored?.enabled && !stored.marker) break;
    await new Promise((settle) => setTimeout(settle, 200));
  }
  return stored;
}

/** In-page: wait up to `waitMs` for `systemId`'s stored gathering check to read `enabled`. */
export async function awaitCheck({ systemId, enabled, waitMs = 8000 }) {
  const csm = game.fabricate.getCraftingSystemManager();
  let stored = null;
  for (let waited = 0; waited < waitMs; waited += 200) {
    stored = csm.getSystem(systemId)?.gatheringCraftingCheck?.enabled !== false;
    if (stored === enabled) break;
    await new Promise((settle) => setTimeout(settle, 200));
  }
  return stored;
}

/** In-page: what the Checks rail holds, once any digest is scrolled into view. */
export function railFacts() {
  const rail = document.querySelector('.fabricate-manager [data-checks-rail="gathering"]');
  const count = (selector) => rail?.querySelectorAll(selector).length ?? 0;
  const digest = rail?.querySelector('[data-checks-digest]')?.getBoundingClientRect();
  const window = document
    .querySelector('#fabricate-crafting-system-manager')
    ?.getBoundingClientRect();
  return {
    rail: Boolean(rail),
    simulator: count('[data-checks-simulator]'),
    odds: count('[data-checks-odds]'),
    previewAs: count('[data-checks-preview-as]'),
    liveSwitch: count('[data-checks-active-toggle]'),
    digests: count('[data-checks-digest]'),
    digestShown: Boolean(
      digest && window && digest.bottom <= window.bottom && digest.top >= window.top
    ),
  };
}
