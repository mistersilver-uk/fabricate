import { WORLD_DOWNTIME_SURFACE_ID } from '../../../../managerExtensions.js';

/**
 * The tab ids of CORE'S OWN preview content and nothing more. NOT the provider contract, which no
 * part of the seam reads: a companion declares any ids, any count, any order, and `validateProvider`
 * checks their SHAPE alone. The list lives beside the copy it indexes so it cannot be mistaken for
 * a requirement the seam imposes.
 */
export const CORE_DOWNTIME_PREVIEW_TAB_IDS = Object.freeze([
  'tracking',
  'activities',
  'boards',
  'factions',
  'settings',
]);

/**
 * One illustrated slot in the Core preview — a board row or a benefit card. The tint travels with
 * the SLOT, not the glyph and not a selector, because that is how the design assigns it: the same
 * glyph takes different tints per tab. It lands on the tile WRAPPER rather than the `<i>`, so each
 * glyph keeps following its row instead of being frozen by a self-colouring rule.
 */
function slot(icon, tint, extras = {}) {
  return Object.freeze({ icon, tint, ...extras });
}

/**
 * The non-text parts of a preview row: numbers, tones and glyphs that draw the prototype's
 * landmarks (a status pill, progress bars, a standing meter, a switch). Every word a row shows
 * stays in `lang/`, under `Preview.<Tab>.Rows.<n>`, so a row carries no English.
 */
const pill = (tone, icon = '') => Object.freeze({ tone, icon });
const bar = (percent, group = false) => Object.freeze({ percent, group });
/** A tier reward: its kind picks the glyph and tone (narrative or material), its words are in `lang/`. */
const REWARD_KINDS = Object.freeze({
  story: Object.freeze({ icon: 'fas fa-scroll', tone: 'info' }),
  recipe: Object.freeze({ icon: 'fas fa-book-open', tone: 'tag' }),
  item: Object.freeze({ icon: 'fas fa-gem', tone: 'accent' }),
  coin: Object.freeze({ icon: 'fas fa-coins', tone: 'positive' }),
});
const reward = (kind) => Object.freeze({ kind, ...REWARD_KINDS[kind] });

const TAB_DEFINITIONS = Object.freeze({
  tracking: Object.freeze({
    icon: 'fas fa-chart-simple',
    key: 'Tracking',
    kind: 'tracking',
    clock: true,
    rows: Object.freeze([
      slot('fas fa-hat-wizard', 'tag', {
        pill: pill('info', 'fas fa-flag'),
        bars: Object.freeze([bar(67), bar(40, true)]),
      }),
      slot('fas fa-house-chimney', 'ember', {
        pill: pill('positive', 'fas fa-flag-checkered'),
        bars: Object.freeze([bar(100)]),
      }),
      slot('fas fa-hand-pointer', 'warning', {
        pill: pill('warning'),
        bars: Object.freeze([bar(50, true)]),
      }),
    ]),
    features: Object.freeze([
      slot('fas fa-bell', 'accent'),
      slot('fas fa-calendar-check', 'info'),
      slot('fas fa-people-group', 'vitality'),
      slot('fas fa-hand-holding', 'warning'),
    ]),
  }),
  activities: Object.freeze({
    icon: 'fas fa-list-check',
    key: 'Activities',
    kind: 'activities',
    rows: Object.freeze([
      slot('fas fa-dumbbell', 'ember', { status: pill('positive', 'fas fa-check') }),
      slot('fas fa-book-open', 'tag', { status: pill('positive', 'fas fa-check') }),
      slot('fas fa-house-chimney', 'vitality', {
        status: pill('muted', 'fas fa-pencil'),
        group: true,
      }),
    ]),
    features: Object.freeze([
      slot('fas fa-bullseye', 'accent'),
      slot('fas fa-file-signature', 'info'),
      slot('fas fa-dice-d20', 'warning'),
      slot('fas fa-gift', 'vitality'),
    ]),
  }),
  boards: Object.freeze({
    icon: 'fas fa-thumbtack',
    key: 'Boards',
    kind: 'boards',
    rows: Object.freeze([
      slot('fas fa-clipboard-list', 'ember', { shown: pill('positive', 'fas fa-eye') }),
      slot('fas fa-user-tie', 'tag', { shown: pill('accent', 'fas fa-lock') }),
      slot('fas fa-user-secret', 'warning', {
        shown: pill('warning', 'fas fa-user-lock'),
        hidden: true,
      }),
    ]),
    features: Object.freeze([
      slot('fas fa-magnifying-glass', 'accent'),
      slot('fas fa-map-location-dot', 'info'),
      slot('fas fa-user-lock', 'warning'),
      slot('fas fa-mask', 'vitality'),
    ]),
  }),
  factions: Object.freeze({
    icon: 'fas fa-flag',
    key: 'Factions',
    kind: 'factions',
    rows: Object.freeze([
      slot('fas fa-sun', 'tag', {
        standing: 34,
        ladder: Object.freeze({
          value: 34,
          max: 60,
          marks: Object.freeze([Object.freeze({ value: 20 }), Object.freeze({ value: 60 })]),
        }),
        rewards: Object.freeze([reward('story'), reward('recipe'), reward('coin')]),
      }),
      slot('fas fa-paw', 'ember', {
        standing: 12,
        claim: true,
        ladder: Object.freeze({
          value: 12,
          max: 30,
          marks: Object.freeze([Object.freeze({ value: 10 }), Object.freeze({ value: 30 })]),
        }),
        rewards: Object.freeze([reward('recipe'), reward('item'), reward('story')]),
      }),
      slot('fas fa-leaf', 'vitality', {
        standing: -28,
        // A standing below zero still climbs: the bar runs from the floor (-40) to zero, and
        // its ticks are figures, not words.
        ladder: Object.freeze({
          value: 12,
          max: 40,
          marks: Object.freeze([
            Object.freeze({ value: 30, label: '-10' }),
            Object.freeze({ value: 40, label: '0' }),
          ]),
        }),
        rewards: Object.freeze([reward('story'), reward('item')]),
      }),
    ]),
    features: Object.freeze([
      slot('fas fa-users-viewfinder', 'accent'),
      slot('fas fa-ranking-star', 'info'),
      slot('fas fa-arrow-trend-up', 'vitality'),
      slot('fas fa-inbox', 'warning'),
    ]),
  }),
  settings: Object.freeze({
    icon: 'fas fa-sliders',
    key: 'Settings',
    kind: 'settings',
    rows: Object.freeze([
      slot('fas fa-calendar-days', 'accent', { switch: true }),
      slot('fas fa-coins', 'info', { switch: true }),
      slot('fas fa-sitemap', 'warning', { switch: false }),
    ]),
    features: Object.freeze([
      slot('fas fa-clock', 'accent'),
      slot('fas fa-hand-pointer', 'info'),
      slot('fas fa-scale-balanced', 'warning'),
      slot('fas fa-folder-tree', 'vitality'),
    ]),
  }),
});

/**
 * Core's fallback preview as ONE IMPLEMENTATION of the provider interface rather than a special case
 * the shell branches on. It carries no `mount` and is never handed to the registry.
 *
 * Its string fields are lang KEYS, not sentences, because Core localizes at render time while a
 * companion's identical fields are already-localized text. Which mode holds the surface is the
 * single discriminator, and the rail, the route chrome and Core's own strip all apply it.
 */
export const WORLD_DOWNTIME_PREVIEW_PROVIDER = Object.freeze({
  apiVersion: 1,
  id: WORLD_DOWNTIME_SURFACE_ID,
  tabs: Object.freeze(
    CORE_DOWNTIME_PREVIEW_TAB_IDS.map((id) =>
      Object.freeze({
        id,
        label: `FABRICATE.Admin.Manager.World.Downtime.Tabs.${TAB_DEFINITIONS[id].key}.Label`,
        accessibleName: `FABRICATE.Admin.Manager.World.Downtime.Tabs.${TAB_DEFINITIONS[id].key}.AccessibleName`,
        tooltip: `FABRICATE.Admin.Manager.World.Downtime.Tabs.${TAB_DEFINITIONS[id].key}.Tooltip`,
        icon: TAB_DEFINITIONS[id].icon,
        // The route titles itself after the preview on screen, so the name changes with the sub-tab.
        title: `FABRICATE.Admin.Manager.World.Downtime.Preview.${TAB_DEFINITIONS[id].key}.Title`,
        subtitle: `FABRICATE.Admin.Manager.World.Downtime.Preview.${TAB_DEFINITIONS[id].key}.Subtitle`,
        breadcrumb: `FABRICATE.Admin.Manager.World.Downtime.Tabs.${TAB_DEFINITIONS[id].key}.Label`,
        actionsLabel: 'FABRICATE.Admin.Manager.World.Downtime.Actions',
      })
    )
  ),
});

export function downtimePreviewDefinition(tabId) {
  return TAB_DEFINITIONS[tabId] ?? TAB_DEFINITIONS.tracking;
}
