import { resolveNavTabBadge } from './navTabBadgeStore.js';

// Every derivation the player window's nav rail needs. A UI-FREE LEAF, and it must stay one: no
// Svelte, Foundry or Svelte-store import (the badge resolver is plain JS), and `localize` is a parameter rather than reached for. Three
// callers need the same answers — the shell, the application host, the View Lab harness — and each
// deriving its own would be three mirrors of one contract.

// A colon rather than a slash, which reads as a path. The composed key is safe in a `data-` value,
// in a query parameter and as an HTML `id`; selection is by ATTRIBUTE, never by id, because an id
// selector containing a colon is invalid CSS and throws a `SyntaxError` rather than returning null.
export const EXTENSION_ROUTE_PREFIX = 'ext';

const ROUTE_KEY_SEGMENTS = 3;

// The only Core entry carrying a live count badge, which the shell pushes in.
const JOURNAL_TAB_ID = 'journal';

// Core authors its five icon strings as bare glyph names under the solid family; a provider
// supplies the WHOLE class list, so a reused Manager icon cannot emit a doubled family class.
const CORE_ICON_FAMILY = 'fas';

export function buildRouteKey(surfaceId, tabId) {
  return `${EXTENSION_ROUTE_PREFIX}:${surfaceId}:${tabId}`;
}

export function parseRouteKey(key) {
  if (typeof key !== 'string') return null;
  const parts = key.split(':');
  if (parts.length !== ROUTE_KEY_SEGMENTS) return null;
  const [prefix, surfaceId, tabId] = parts;
  if (prefix !== EXTENSION_ROUTE_PREFIX || surfaceId === '' || tabId === '') return null;
  return Object.freeze({ surfaceId, tabId });
}

// Structural on purpose, and NOT a membership test: true of any non-empty string that is not an
// extension route key, `bogus` included. Core must not enumerate the ids it accepts, so a caller
// asking "is this one of MY five" intersects its own table, as `isOfferedTab` does.
export function isCoreTabId(id) {
  return typeof id === 'string' && id !== '' && parseRouteKey(id) === null;
}

// The ONE snapshot the host and the View Lab harness both build from, so the lab cannot drift.
export function deriveExtensionSurfaces(registry) {
  const surfaceIds = registry?.listPlayerNavSurfaceIds?.() ?? [];
  const surfaces = [];
  for (const surfaceId of surfaceIds) {
    const provider = registry?.getPlayerNavProvider?.(surfaceId) ?? null;
    // Skipped here is what keeps every downstream caller free of a null check.
    if (!provider) continue;
    surfaces.push(Object.freeze({ surfaceId, provider }));
  }
  return Object.freeze(surfaces);
}

function coreNavEntry(tab, journalNavCount, localize) {
  return Object.freeze({
    routeKey: tab.id,
    tabId: tab.id,
    surfaceId: null,
    isExtension: false,
    // Core's own labels are lang keys; a provider's are not. See `extensionNavEntry`.
    text: localize(tab.label),
    iconClass: `${CORE_ICON_FAMILY} ${tab.icon}`,
    count: tab.id === JOURNAL_TAB_ID ? journalNavCount : 0,
    accessibleName: null,
    tooltip: null,
    badge: null,
    ownsActorSelection: false,
  });
}

// The surface's runtime layer, read with `Object.hasOwn` because a surface id such as
// `constructor` is a permitted id and must not resolve to an inherited member.
function runtimeBadgesFor(navTabBadges, surfaceId) {
  if (!navTabBadges || typeof navTabBadges !== 'object') return null;
  return Object.hasOwn(navTabBadges, surfaceId) ? navTabBadges[surfaceId] : null;
}

// The Manager's three layers, but a count of 0 draws nothing on the player rail.
function playerTabBadge(tab, runtimeBadges) {
  const badge = resolveNavTabBadge(tab, runtimeBadges);
  return badge && badge.count > 0 ? badge : null;
}

function extensionNavEntry(surfaceId, tab, runtimeBadges) {
  // EXPLICIT ALLOWLIST PROJECTION, never a spread: the rail badges any entry with a positive
  // `count`, so a spread would hand a provider declaring `count: 12` an unvalidated badge. A
  // provider's work count travels as the validated `badge` instead, never as `count`.
  return Object.freeze({
    routeKey: buildRouteKey(surfaceId, tab.id),
    tabId: tab.id,
    surfaceId,
    isExtension: true,
    // FINAL DISPLAY TEXT, rendered verbatim: `localize` would silently substitute the day a
    // companion's label collided with any key in the merged namespace.
    text: tab.label,
    iconClass: tab.icon,
    count: 0,
    accessibleName: typeof tab.accessibleName === 'string' ? tab.accessibleName : null,
    tooltip: typeof tab.tooltip === 'string' ? tab.tooltip : null,
    badge: playerTabBadge(tab, runtimeBadges),
    ownsActorSelection: tab.ownsActorSelection === true,
  });
}

function normaliseCount(value) {
  const count = Number(value);
  return Number.isFinite(count) && count > 0 ? count : 0;
}

// Core's tabs first, then every provider's, grouped by surface in registration order and within a
// surface in the provider's own array order.
export function buildPlayerNavTabs({
  coreTabs = [],
  showAlchemy = false,
  journalNavCount = 0,
  extensionSurfaces = [],
  // `{ [surfaceId]: { [tabId]: badge } }`, the registry's runtime badge layer.
  extensionNavTabBadges = null,
  localize,
} = {}) {
  if (typeof localize !== 'function') {
    throw new TypeError('buildPlayerNavTabs requires a localize function');
  }
  const count = normaliseCount(journalNavCount);
  const entries = coreTabs
    .filter((tab) => tab.requires !== 'alchemy' || showAlchemy)
    .map((tab) => coreNavEntry(tab, count, localize));
  for (const { surfaceId, provider } of extensionSurfaces) {
    const runtimeBadges = runtimeBadgesFor(extensionNavTabBadges, surfaceId);
    for (const tab of provider?.tabs ?? []) {
      entries.push(extensionNavEntry(surfaceId, tab, runtimeBadges));
    }
  }
  return Object.freeze(entries);
}

function navMarkers(tab, badgeId) {
  // A provider's badge is a DESCRIPTION of its tab, so it carries a name and an id; Core's own
  // count stays the bare numeral it always was.
  if (tab.badge) {
    return [
      {
        kind: 'count',
        value: tab.badge.count,
        name: tab.badge.accessibleName,
        domId: badgeId,
        hooks: { 'data-player-nav-badge': tab.routeKey },
      },
    ];
  }
  if (tab.count > 0) {
    return [{ kind: 'count', value: tab.count, hooks: { 'data-nav-count': tab.routeKey } }];
  }
  return [];
}

// The rail's `NavSidebar` items. Every id is NAMESPACED: a bare Core id such as `journal` shares a
// document with Foundry's own chrome, and an IDREF resolves to its first match in document order.
export function buildPlayerNavItems(tabs, activeTab) {
  return (tabs ?? []).map((tab) => ({
    id: tab.routeKey,
    domId: `player-nav-tab-${tab.routeKey}`,
    hooks: { 'data-player-nav-tab': tab.routeKey },
    icon: tab.iconClass,
    label: tab.text,
    // A badged tab is NAMED by its label, so the badge's own name stays a description and never
    // joins the name computed from the button's content.
    ariaLabel: tab.accessibleName ?? (tab.badge ? tab.text : null),
    tooltip: tab.tooltip,
    tooltipId: `player-nav-tooltip-${tab.routeKey}`,
    markers: navMarkers(tab, `player-nav-badge-${tab.routeKey}`),
    current: activeTab === tab.routeKey,
  }));
}

// The fallback the host consults whenever the offered set narrows or an unoffered key is asked for;
// leaving the key in place instead is what would leave the rail rendering nothing over an empty panel.
export function resolveActiveTab(activeTab, navTabs, defaultTab) {
  if (typeof activeTab !== 'string' || activeTab === '') return defaultTab;
  const offered = (navTabs ?? []).some((tab) => tab.routeKey === activeTab);
  return offered ? activeTab : defaultTab;
}
