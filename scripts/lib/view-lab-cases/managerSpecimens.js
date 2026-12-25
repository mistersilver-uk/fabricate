// ratchet-exempt(file-size): the published EditorValidationSurface specimen and the published DataTable and SetPicker specimen are one new case each, kept beside the published ChoiceGroup and DurationField specimens they pair with
/**
 * Specimens: a shipped component mounted DIRECTLY by a fixture-only wrapper under
 * `tests/view-lab/fixtures/`, for props no shipped caller passes yet. A specimen frame
 * depicts a state no GM can reach today, so each label says so; it is not a smoke counterpart.
 */

import { INSPECTOR_PANEL_PATTERN } from './caseConstants.js';
import { managerCase } from './caseFactories.js';
import { OPEN_PANEL_SOURCES, PUBLISHED_SEAM_SOURCES } from './publishedStandaloneSpecimens.js';

/** The leaves fixture mounts two empty panels, so a selector says which: the hero, or the filtered. */
const HERO_PANEL = '.manager-empty:not(.is-filtered)';
const FILTERED_PANEL = '.manager-empty.is-filtered';

/** The leaves fixture's ground: the one `div` whose sections hold every mounted root. */
const LEAVES_GROUND = [
  '.fab-avatar[data-avatar="image"]',
  '.fab-avatar[data-avatar="initials"]',
  '.fab-medallion[data-medallion="image"]',
  '.fab-medallion[data-medallion="glyph"]',
  '.fab-fill-bar',
  '.fab-meter[aria-labelledby]',
  '.fab-banded-bar.is-single',
  '.fab-banded-bar.is-histogram',
  '.fab-stat-box',
  '.fab-kicker.is-accent > span',
  '.manager-chip.is-warning.is-list > span',
  '.fab-rail',
  '.fabricate-card',
  HERO_PANEL,
  '.fab-notice',
  FILTERED_PANEL,
  '.fabricate-list-state[aria-busy="true"]',
  '.fab-notice [data-notice-action]',
  'p.fabricate-caption',
].reduce((ground, root) => `${ground}:has(> section > div > ${root})`, 'div');

/** How many mounts `tests/view-lab/fixtures/PublishedLeaves.svelte` makes, one section each. */
const LEAF_MOUNTS = 46;

/** Each mount that fixture makes inside another's content slot, as host, host root and nested names. */
const NESTED_LEAF_MOUNTS = Object.freeze([
  ['Rail', '.fab-rail', ['Meter', 'InfoStrip']],
  ['InspectorCard', '.fabricate-card', ['Kicker', 'StatBox']],
  ['EmptyState', HERO_PANEL, ['Button']],
  ['EmptyState', FILTERED_PANEL, ['Button']],
]);

/** One containment per nested mount: its root inside the root of the mount whose slot holds it. */
const NESTED_LEAF_CONTAINMENT = NESTED_LEAF_MOUNTS.flatMap(([host, root, nested]) => {
  const container = `${LEAVES_GROUND} > section[data-published="${host}"] > div > ${root}`;
  return nested.map((name) => ({ container, target: `${container} [data-nested="${name}"] > *` }));
});

/** The one mounted chip at the default density, whose long label wraps inside its 88px track. */
const WRAPPED_CHIP = `${LEAVES_GROUND} > section > div > .manager-chip:not(.is-list)`;

/** The one truncated chip, the last mount, whose long label must end inside its 88px cell. */
const TRUNCATED_CHIP = `${LEAVES_GROUND} > section > div > .manager-chip.is-truncated`;

/** A slot element and the wrapper that holds it: neither takes a box in its host's column. */
const SLOT_BOX = 'display: contents';

/** The portrait ladder's single mark, whose edge includes its border under Foundry's reset. */
const PORTRAIT_BOX = 'box-sizing: border-box; width: 32px; height: 32px';

/** The controls fixture's ground, and one of its sections by the key the fixture gives it. */
const CONTROLS_GROUND = '[data-lab-controls]';
const CONTROL_SECTION = (key) => `[data-lab-control="${key}"]`;
const CONTROL = (key) => `${CONTROLS_GROUND} > ${CONTROL_SECTION(key)}`;
const CONTROL_ACTION = (key) => `${CONTROL(key)} [data-notice-action]`;

/** The ground once the first two steps have acted: the first notice redrawn, the second's count at one. */
const ACTED_GROUND = [
  CONTROLS_GROUND,
  `:has(> ${CONTROL_SECTION('resume')} .fab-notice.is-success)`,
  `:has(> ${CONTROL_SECTION('count')} .fab-notice[data-lab-presses="1"])`,
].join('');

/** Each notice `tests/view-lab/fixtures/PublishedControls.svelte` mounts, by its section's key. */
const CONTROL_KEYS = Object.freeze(['resume', 'count', 'wide', 'hold', 'undo']);

/** The action button's own box, type and ink, the same at every tone. */
const ACTION_BUTTON = 'height: 28px; font-size: 12.5px; color: var(--fab-text-secondary)';

/** The same fixture's band of published buttons, and one of them by its section's key. */
const BUTTONS_GROUND = '[data-lab-buttons]';
const BUTTON_SECTION = (key) => `[data-lab-button="${key}"]`;
const LAB_BUTTON = (key) => `${BUTTONS_GROUND} ${BUTTON_SECTION(key)} button`;

/** Each button that fixture mounts, by its section's key. */
const BUTTON_KEYS = Object.freeze([
  'clear',
  'create',
  'back',
  'delete',
  'review',
  'add',
  'add-wide',
  'wide',
  'off',
  'off-primary',
  'long',
  'card-back',
  'card-add',
]);

/**
 * Each visual role at rest in the sheet's own declared values, then `fullWidth` at its cell's
 * width and at the two-cell span's, the disabled look at two roles, and the 34px box a four-line
 * label spills past without growing it.
 */
const RESTING_BUTTONS = Object.freeze(
  [
    [
      'clear',
      'min-height: 34px; border-radius: 9px; color: var(--fab-text); background-color: var(--fab-surface-soft)',
    ],
    ['create', 'color: var(--fab-on-success); background-color: var(--fab-success)'],
    [
      'back',
      'color: var(--fab-text-muted); background-color: rgba(0, 0, 0, 0); border-color: var(--fab-border)',
    ],
    ['delete', 'color: var(--fab-danger-text); border-color: var(--fab-danger-border)'],
    ['review', 'color: var(--fab-warning-text); background-color: var(--fab-warning-soft)'],
    ['add', 'border-top-style: dashed; color: var(--fab-text-muted)'],
    ['add-wide', 'width: 568px'],
    ['wide', 'width: 280px'],
    ['off', 'opacity: 0.62; cursor: default; color: var(--fab-text-muted)'],
    ['off-primary', 'opacity: 0.62; color: var(--fab-text-muted)'],
    ['long', 'height: 34px'],
  ].map(([key, styles]) => ({ selector: LAB_BUTTON(key), styles }))
);

/** The band once both of the buttons case's steps have acted: each pressed button's count at one. */
const PRESSED_BUTTONS = [
  BUTTONS_GROUND,
  `:has(> ${BUTTON_SECTION('clear')} button[data-lab-presses="1"])`,
  `:has(> ${BUTTON_SECTION('create')} button[data-lab-presses="1"])`,
].join('');

/** The same fixture's band of published switches, and one of them by its section's key. */
const TOGGLES_GROUND = '[data-lab-toggles]';
const TOGGLE_SECTION = (key) => `[data-lab-toggle="${key}"]`;
const LAB_TOGGLE = (key) => `${TOGGLES_GROUND} ${TOGGLE_SECTION(key)} button`;
const TOGGLE_TRACK = (key) => `${LAB_TOGGLE(key)} > .manager-status-toggle-track`;

/** Each switch that fixture mounts, by its section's key. */
const TOGGLE_KEYS = Object.freeze([
  'group',
  'hide',
  'press',
  'key',
  'long',
  'dangling',
  'card-on',
  'card-off',
]);

/** The band once both of the toggles case's steps have acted: the clicked switch on, its count at one. */
const PRESSED_TOGGLES = [
  TOGGLES_GROUND,
  `:has(> ${TOGGLE_SECTION('press')} button[data-lab-presses="1"][aria-pressed="true"])`,
].join('');

/**
 * The same fixture's band of dismissable notices, one of its sections by the notice's tone, and
 * the published button beneath each that stands for the companion's next control.
 */
const DISMISSALS_GROUND = '[data-lab-dismissals]';
const DISMISSAL_SECTION = (tone) => `[data-lab-dismissal="${tone}"]`;
const DISMISSAL = (tone) =>
  `${CONTROLS_GROUND} > ${DISMISSALS_GROUND} > ${DISMISSAL_SECTION(tone)}`;
const NEXT_BUTTON = (tone) => `${DISMISSAL(tone)} > [data-lab-next] button`;

/** Each dismissable notice that fixture mounts, by its section's tone. */
const DISMISSAL_TONES = Object.freeze(['danger', 'accent']);

/** The 2px accent keyboard ring with 2px of ground between ring and control. */
const ACCENT_RING =
  'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent)';

/**
 * Each notice, each button, each switch and each dismissal's section and next control inside the
 * ground, and the ground inside the window. A dismissal's section, not its notice, because one
 * case's press removes the notice.
 */
const CONTROLS_CONTAINMENT = Object.freeze([
  ...CONTROL_KEYS.map((key) => ({
    container: CONTROLS_GROUND,
    target: `${CONTROL(key)} > div > .fab-notice`,
  })),
  ...BUTTON_KEYS.map((key) => ({ container: CONTROLS_GROUND, target: LAB_BUTTON(key) })),
  ...TOGGLE_KEYS.map((key) => ({ container: CONTROLS_GROUND, target: LAB_TOGGLE(key) })),
  ...DISMISSAL_TONES.flatMap((tone) => [
    { container: CONTROLS_GROUND, target: DISMISSAL(tone) },
    { container: CONTROLS_GROUND, target: NEXT_BUTTON(tone) },
  ]),
  { container: '.window-content', target: CONTROLS_GROUND },
]);

/** Sized to the fixture's 592px ground and the height of its notices, buttons, switches and dismissals. */
const CONTROLS_WINDOW = Object.freeze({ width: 680, height: 940 });

/** The values fixture's ground, one of its sections by key, and a part of that section's stepper. */
const VALUES_GROUND = '[data-lab-values]';
const STEPPER_SECTION = (key) => `[data-lab-stepper="${key}"]`;
const LAB_STEPPER = (key, part) => `${VALUES_GROUND} ${STEPPER_SECTION(key)} ${part}`;
const INCREMENT = 'button[data-stepper-increment]';

/** Each stepper `tests/view-lab/fixtures/PublishedValues.svelte` mounts, by its section's key. */
const STEPPER_KEYS = Object.freeze(['credit', 'count', 'even', 'limit', 'card']);

/**
 * The ground once the steppers case's first five steps have acted: `credit` and `count` stepped up,
 * `even` holding 2 and showing it after refusing a typed 3, and `card` stepped down by its key.
 */
const STEPPED_VALUES = [
  VALUES_GROUND,
  `:has(> ${STEPPER_SECTION('credit')}[data-lab-value="4"])`,
  `:has(> ${STEPPER_SECTION('count')}[data-lab-value="3"])`,
  `:has(> ${STEPPER_SECTION('even')}[data-lab-value="2"][data-lab-shown="2"]:not([data-lab-refused="0"]))`,
  `:has(${STEPPER_SECTION('card')}[data-lab-value="3"])`,
].join('');

/** Each stepper inside the ground, and the ground inside the window. */
const VALUES_CONTAINMENT = Object.freeze([
  ...STEPPER_KEYS.map((key) => ({ container: VALUES_GROUND, target: LAB_STEPPER(key, 'input') })),
  { container: '.window-content', target: VALUES_GROUND },
]);

/** The 2px accent ring at the focused part's own edge, by its shape alone. */
const STEPPER_RING = 'outline-style: solid; outline-width: 2px; outline-offset: 0px';

/** Sized to the fixture's 320px ground and the height of its five rows. */
const VALUES_WINDOW = Object.freeze({ width: 480, height: 520 });

/** The search fixture's ground, one of its sections by key, and a part of that section's field. */
const SEARCH_GROUND = '[data-lab-search-ground]';
const SEARCH_SECTION = (key) => `[data-lab-search="${key}"]`;
const LAB_SEARCH = (key, part) => `${SEARCH_GROUND} ${SEARCH_SECTION(key)} ${part}`;

/** Each field `tests/view-lab/fixtures/PublishedSearch.svelte` mounts, by its section's key. */
const SEARCH_KEYS = Object.freeze(['empty', 'filled', 'transform']);

/** Each field inside the ground, and the ground inside the window. */
const SEARCH_CONTAINMENT = Object.freeze([
  ...SEARCH_KEYS.map((key) => ({
    container: SEARCH_GROUND,
    target: LAB_SEARCH(key, '.fabricate-search'),
  })),
  { container: '.window-content', target: SEARCH_GROUND },
]);

/** Sized to the fixture's 320px ground and the height of its three fields. */
const SEARCH_WINDOW = Object.freeze({ width: 480, height: 360 });

/** The search forms fixture's ground, a part of one section's field by its key, and each section's density, height and corner. */
const SEARCH_FORMS = '[data-lab-search-forms]';
const SEARCH_FORM = (key, part) => `${SEARCH_FORMS} > [data-lab-search-form="${key}"] ${part}`;
const SEARCH_FORM_RUNGS = Object.freeze([
  ['default', 38, 9],
  ['toolbar', 34, 9],
  ['inline', 30, 7],
]);

/** The select fixture's ground, one of its sections by key, and a part of that section's select. */
const SELECT_GROUND = '[data-lab-select-ground]';
const SELECT_SECTION = (key) => `[data-lab-select="${key}"]`;
const LAB_SELECT = (key, part) => `${SELECT_GROUND} ${SELECT_SECTION(key)} ${part}`;
const SELECT_TRIGGER = '.fabricate-select-trigger';

/** The list the ground hosts as `hosted`'s `overlayHost`, in the container the seam mounts there. */
const HOSTED_LIST = `${SELECT_GROUND} > div > .fabricate-select-popover`;
/** The list the seam's standalone layer hosts for `layer`, whose frame carries no app root. */
const LAYER_LIST =
  'body > .fabricate.fabricate-standalone-overlay > div > .fabricate-select-popover';
/** One option of a list, by the value the fixture passes. */
const SELECT_OPTION = (list, value) => `${list} [data-popover-option="${value}"]`;
/** The modal dialog of the `published-select-modal` specimen, and the list its select opens in it. */
const SELECT_DIALOG = '[data-lab-select-dialog]';
const DIALOG_LIST = `${SELECT_DIALOG} > .fabricate.fabricate-standalone-overlay > div > .fabricate-select-popover`;

/** Each trigger inside the ground, and the ground inside the window. */
const SELECT_CONTAINMENT = Object.freeze([
  ...['hosted', 'layer'].map((key) => ({
    container: SELECT_GROUND,
    target: LAB_SELECT(key, SELECT_TRIGGER),
  })),
  { container: '.window-content', target: SELECT_GROUND },
]);

/** Sized to the fixture's 320px ground, the room it reserves for the hosted list, and the layer's list beneath the second select. */
const SELECT_WINDOW = Object.freeze({ width: 480, height: 440 });

/** The select fill fixture's ground, one of its sections by key, and a part of that section's select. */
const SELECT_FILL = '[data-lab-select-fill]';
const SELECT_FILL_PART = (key, part) =>
  `${SELECT_FILL} > [data-lab-select-fill-form="${key}"] ${part}`;
const SELECT_FILL_KEYS = Object.freeze(['inline-long', 'toolbar', 'hug', 'form']);
/** The list the ground hosts as every select's `overlayHost`, in the container the seam mounts there. */
const SELECT_FILL_LIST = `${SELECT_FILL} > div > .fabricate-select-popover`;

/** Sized to the fixture's 320px ground and its four sections, the last with room for its list. */
const SELECT_FILL_WINDOW = Object.freeze({ width: 440, height: 600 });

/** The stage bars fixture's ground, and one of its sections by key: relative to the ground, for inside its `:has()`, and from the document. */
const STAGE_BARS_GROUND = '[data-lab-stage-bars-ground]';
const STAGE_BARS_SECTION_IN_GROUND = (key) => `> [data-lab-stage-bars="${key}"]`;
const STAGE_BARS_SECTION = (key) => `${STAGE_BARS_GROUND} ${STAGE_BARS_SECTION_IN_GROUND(key)}`;

/** Each group `tests/view-lab/fixtures/PublishedStageBars.svelte` mounts, by its section's key. */
const STAGE_BARS_KEYS = Object.freeze(['forge', 'brew', 'copy']);

/** Sized to the fixture's 360px ground and the height of its three groups. */
const STAGE_BARS_WINDOW = Object.freeze({ width: 480, height: 320 });

/** The stage bars forms fixture's ground, a row by its key, and one stage's track in a row. */
const STAGE_BARS_FORMS = '[data-lab-stage-bars-forms]';
const STAGE_BARS_FORM = (key) => `${STAGE_BARS_FORMS} > [data-lab-stage-bars-form="${key}"]`;
const STAGE_BARS_FORM_TRACK = (key, stage) =>
  `${STAGE_BARS_FORM(key)} [data-stage-bars-stage="${stage}"] .fab-fill-bar`;
const STAGE_BARS_FORM_KEYS = Object.freeze(['states', 'thin-states', 'shares', 'default-shares']);

/** Sized to the fixture's 360px ground and its four rows. */
const STAGE_BARS_FORMS_WINDOW = Object.freeze({ width: 480, height: 360 });

/** The fill bar bands fixture's ground, a row by its key, and the one fill a row's bar draws. */
const FILL_BAR_BANDS = '[data-lab-fill-bar-bands]';
const FILL_BAR_BAND = (key) => `${FILL_BAR_BANDS} > [data-lab-fill-bar-band="${key}"]`;
const FILL_BAR_BAND_FILL = (key) => `${FILL_BAR_BAND(key)} .fab-fill-bar-fill`;
const FILL_BAR_BAND_KEYS = Object.freeze([
  'unbanded',
  'within',
  'edge',
  'beyond',
  'below',
  'thin-unbanded',
  'thin-within',
  'thin-beyond',
]);

/** Sized to the fixture's 320px ground and its eight rows. */
const FILL_BAR_BANDS_WINDOW = Object.freeze({ width: 440, height: 320 });

/** The field fixture's ground, and its one section's companion input and caption span. */
const FIELD_GROUND = '[data-lab-field-ground]';
const FIELD_SECTION = `${FIELD_GROUND} > [data-lab-field="name"]`;
const FIELD_INPUT = `${FIELD_SECTION} .fabricate-field input`;
const FIELD_CAPTION = `${FIELD_SECTION} #lab-published-field-caption`;

/** Sized to the fixture's 320px ground and the height of its one field. */
const FIELD_WINDOW = Object.freeze({ width: 440, height: 240 });

/** The forms fixture's ground, one section's companion input by its key, and each section's rung and corner. */
const FIELD_FORMS = '[data-lab-field-forms]';
const FIELD_FORM_INPUT = (key) =>
  `${FIELD_FORMS} > [data-lab-field-form="${key}"] .fabricate-field input`;
const FIELD_FORM_RUNGS = Object.freeze([
  ['name', 34, 9],
  ['formula', 30, 7],
  ['uses', 28, 7],
  ['threshold', 34, 9],
  ['tag', 26, 7],
  ['standing', 30, 7],
  ['bonus', 30, 7],
]);

/** Sized to the fixture's 320px ground and the height of its seven fields, about 495px, with room to spare. */
const FIELD_FORMS_WINDOW = Object.freeze({ width: 440, height: 600 });

/** The well fixture's ground, the published well inside its card, and the companion's element. */
const WELL_GROUND = '[data-lab-well-ground]';
const WELL = `${WELL_GROUND} .fabricate-card .fab-well`;
const WELL_CONTENT = `${WELL} [data-lab-well-content]`;

/** Sized to the fixture's 320px ground and the height of its one card. */
const WELL_WINDOW = Object.freeze({ width: 440, height: 320 });

/** The card tones fixture's ground, one section's card by its key, and a part of that card's head. */
const CARD_TONES = '[data-lab-card-tones]';
const CARD_TONE = (key) => `${CARD_TONES} > [data-lab-card-tone="${key}"] .fabricate-card`;
const CARD_TONE_PART = (key, part) => `${CARD_TONE(key)} > .fab-card-head ${part}`;
const CARD_TONE_KEYS = Object.freeze(['warning', 'success', 'accent', 'info']);

/** Sized to the fixture's 320px ground and its seven cards, measured at 861px in Chromium. */
const CARD_TONES_WINDOW = Object.freeze({ width: 440, height: 960 });

/** The callout actions fixture's ground, one section's root by its key, and its actions host. */
const CALLOUT_ACTIONS_GROUND = '[data-lab-callout-actions]';
const CALLOUT_ACTION = (key, root) =>
  `${CALLOUT_ACTIONS_GROUND} > [data-lab-callout-action="${key}"] ${root}`;
const CALLOUT_ACTION_HOST = (key) =>
  `${CALLOUT_ACTION(key, '.manager-callout')} > .manager-callout-actions`;

/** Sized to the fixture's 320px ground, its three notes and its two notices, about 480px. */
const CALLOUT_ACTIONS_WINDOW = Object.freeze({ width: 440, height: 600 });

/** The callout fixture's ground, one section's published note by its key, and its actions host. */
const CALLOUT_GROUND = '[data-lab-callout-ground]';
const CALLOUT = (key) => `${CALLOUT_GROUND} > [data-lab-callout="${key}"] .manager-callout`;
const CALLOUT_ACTIONS = `${CALLOUT('actions')} > .manager-callout-actions`;

/** Sized to the fixture's 360px ground and the height of its six notes. */
const CALLOUT_WINDOW = Object.freeze({ width: 480, height: 560 });

/** The list row fixture's ground, one section's published row by its key, and its aside host. */
const LIST_ROW_GROUND = '[data-lab-list-row-ground]';
const LIST_ROW = (key) => `${LIST_ROW_GROUND} > [data-lab-list-row="${key}"] .fabricate-list-row`;
const LIST_ROW_ASIDE = (key) => `${LIST_ROW(key)} > .fabricate-list-row-aside`;

/** Sized to the fixture's 320px ground and the height of its two rows. */
const LIST_ROW_WINDOW = Object.freeze({ width: 440, height: 280 });

/** The slots fixture's ground, one section's published row by its key, and a slot's host in it. */
const SLOT_GROUND = '[data-lab-list-row-slots]';
const SLOT_ROW = (key) => `${SLOT_GROUND} > [data-lab-list-row="${key}"] .fabricate-list-row`;
const SLOT_HOST = (key, slot) => `${SLOT_ROW(key)} .fabricate-list-row-${slot}`;
// The bare row's trailing mount target, the one child of the root that holds it (the mark and name are spans too).
const BARE_TRAILING = '[data-lab-list-row-trailing]';

/** Sized to the fixture's 320px ground and the height of its three rows. */
const SLOT_WINDOW = Object.freeze({ width: 440, height: 360 });

/** The forms fixture's ground and one section's published row, by its key and its place, first by default. */
const FORMS_GROUND = '[data-lab-list-row-forms]';
const FORM_ROW = (key, place = 1) =>
  `${FORMS_GROUND} > [data-lab-list-row-form="${key}"] > div:nth-child(${place}) .fabricate-list-row`;
/** Each one-row section's key and mark rung, and each board's. */
const FORM_MARKS = Object.freeze([
  ['portrait', 26],
  ['queue', 28],
  ['default', 30],
  ['board', 30],
  ['cards', 34],
]);

/** Sized to the fixture's 480px ground and the height of its seven sections. */
const FORMS_WINDOW = Object.freeze({ width: 600, height: 680 });

/** The tones fixture's ground and one section's published row, by its key. */
const TONES_GROUND = '[data-lab-list-row-tones]';
const TONE_ROW = (key) => `${TONES_GROUND} > [data-lab-list-row-tone="${key}"] .fabricate-list-row`;
/** One mount target the fixture fills a row's slot with, by its section's key and its hook. */
const TONE_FILL = (key, hook) =>
  `[data-lab-list-row-tone="${key}"] [data-lab-list-row-fill="${hook}"]`;

/** Sized to the fixture's 360px ground and the height of its four rows. */
const TONES_WINDOW = Object.freeze({ width: 480, height: 360 });

/** The icon button fixture's ground, one row and its published button by key, and the notes. */
const ICON_BUTTONS = '[data-lab-icon-buttons]';
const ICON_ROW = (key) => `${ICON_BUTTONS} > [data-lab-icon-button="${key}"]`;
const ICON_BUTTON = (key) => `${ICON_ROW(key)} button`;
const ICON_NOTES = `${ICON_BUTTONS} > [data-lab-icon-notes]`;
const ICON_BUTTON_KEYS = Object.freeze([
  'neutral',
  'primary',
  'ghost',
  'danger',
  'ghost-danger',
  'ghost-danger-rest',
  'size-24',
  'size-26',
  'disabled',
  'expand',
]);

/** Sized to the fixture's 360px ground and the height of its ten rows and the notes beneath. */
const ICON_BUTTONS_WINDOW = Object.freeze({ width: 480, height: 560 });

/** The button forms fixture's ground, a row by its key, and the one control the row's target holds. */
const BUTTON_FORMS = '[data-lab-button-forms]';
const BUTTON_FORM = (key) => `${BUTTON_FORMS} > [data-lab-button-form="${key}"]`;
const BUTTON_FORM_CONTROL = (key) => `${BUTTON_FORM(key)} button`;
const BUTTON_FORM_KEYS = Object.freeze([
  'button-24',
  'button-26',
  'icon-20',
  'icon-22',
  'info',
  'pressed',
  'tooltip',
  'unpressed',
  'pressed-ghost',
  'pressed-disabled',
  'stepper',
]);
const INFO_FACE =
  'color: var(--fab-info-text); border-top-color: var(--fab-info-border); background-color: var(--fab-info-soft)';
const PRESSED_FACE =
  'color: var(--fab-on-accent); border-top-color: var(--fab-accent); background-color: var(--fab-accent)';
const NEUTRAL_FACE =
  'color: var(--fab-text); border-top-color: var(--fab-border); background-color: var(--fab-surface-soft)';
const PRESSED_HOVER_FACE =
  'border-top-color: var(--fab-accent-hover); background-color: var(--fab-accent-hover)';
const PRESSED_DISABLED_FACE =
  'opacity: 0.62; border-top-color: var(--fab-accent); background-color: var(--fab-accent)';

/** Sized to the fixture's 360px ground and its rows. */
const BUTTON_FORMS_WINDOW = Object.freeze({ width: 480, height: 640 });

/**
 * The tabs fixture's ground, the strip's target and tablist, its first two tabs, Inputs and
 * Outputs, by place, and the companion's panel.
 */
const TABS_GROUND = '[data-lab-tabs]';
const TABS_TARGET = `${TABS_GROUND} > [data-lab-tabs-target]`;
const TABLIST = `${TABS_TARGET} > [role="tablist"]`;
const INPUTS_TAB = `${TABLIST} > [role="tab"]:first-child`;
const OUTPUTS_TAB = `${TABLIST} > [role="tab"]:nth-child(2)`;
const TABS_PANEL = `${TABS_GROUND} > [data-lab-tabs-panel]`;

/** Sized to the fixture's 360px ground, its strip and its one panel. */
const TABS_WINDOW = Object.freeze({ width: 480, height: 240 });

/** The filled tabs fixture's ground and a strip's target by its key, wide and narrow. */
const TABS_FILL_GROUND = '[data-lab-tabs-fill]';
const TABS_FILL_TARGET = (key) => `${TABS_FILL_GROUND} > [data-lab-tabs-fill-target="${key}"]`;
/** Sized to the fixture's 480px ground and its two strips. */
const TABS_FILL_WINDOW = Object.freeze({ width: 560, height: 260 });

/** The segmented fixture's filter ground and target, and a filter segment and its radio, by value. */
const SEGMENTED_GROUND = '[data-lab-segmented-ground="filter"]';
const SEGMENTED_TARGET = `${SEGMENTED_GROUND} > [data-lab-segmented="filter"]`;
const filterRadio = (value) => `[data-lab-segmented="filter"] input[value="${value}"]`;
const filterSegment = (value) =>
  `[data-lab-segmented="filter"] label.manager-segment:has(> input[value="${value}"])`;

/** Sized to the fixture's two 360px grounds, one above the other. */
const SEGMENTED_WINDOW = Object.freeze({ width: 480, height: 240 });

/** The segmented forms fixture's ground, a row by its key, its track, and a segment by value. */
const SEGMENTED_FORMS = '[data-lab-segmented-forms]';
const SEGMENTED_FORM = (key) => `${SEGMENTED_FORMS} > [data-lab-segmented-form="${key}"]`;
const SEGMENTED_FORM_TRACK = (key) => `${SEGMENTED_FORM(key)} .manager-segmented`;
const SEGMENTED_FORM_SEGMENT = (key, value) =>
  `${SEGMENTED_FORM_TRACK(key)} label.manager-segment:has(> input[value="${value}"])`;
const SEGMENTED_FORM_KEYS = Object.freeze([
  'panel-names',
  'panel-compact',
  'own-compact',
  'sized-compact',
  'panel-inline',
  'sized-panel-default',
]);

/** Sized to the fixture's 400px ground and its six rows. */
const SEGMENTED_FORMS_WINDOW = Object.freeze({ width: 520, height: 370 });

/** The chip forms fixture's ground, a row by its key, and the one chip the row's target holds. */
const CHIP_FORMS = '[data-lab-chip-forms]';
const CHIP_FORM = (key) => `${CHIP_FORMS} > [data-lab-chip-form="${key}"]`;
const CHIP_FORM_CHIP = (key) => `${CHIP_FORM(key)} .manager-chip`;
const CHIP_FORM_KEYS = Object.freeze([
  'glyph-positive',
  'glyph-warning',
  'glyph-info',
  'glyph-neutral',
  'glyph-danger',
  'glyph-accent',
  'glyph-default',
  'glyph-list',
  'named',
  'dashed',
  'glyph-dashed',
  'plain',
]);

/** Sized to the fixture's 360px ground and its twelve rows. */
const CHIP_FORMS_WINDOW = Object.freeze({ width: 480, height: 440 });

/** The companion forms fixture's ground, a row by its key, and a part of the row's mount. */
const COMPANION_FORMS = '[data-lab-companion-forms]';
const COMPANION_FORM = (key) => `${COMPANION_FORMS} > [data-lab-companion-form="${key}"]`;
const COMPANION_FORM_PART = (key, part) => `${COMPANION_FORM(key)} ${part}`;
const COMPANION_FORM_KEYS = Object.freeze([
  'stat-progress',
  'stat-complete',
  'stat-centred',
  'stat-danger',
  'stat-plain',
  'stepper-dense',
  'stepper-default',
  'stepper-toolbar',
  'stepper-toolbar-fill',
  'button-ghost',
  'button-accent',
  'button-accent-hover',
  'button-accent-disabled',
  'button-accent-busy',
  'button-urgent',
  'button-urgent-hover',
  'button-urgent-disabled',
  'button-urgent-busy',
  'hazard-urgent',
  'hazard-pressed',
  'icon-ember',
  'icon-mauve',
  'icon-slate',
  'icon-plain',
]);
const COMPANION_GLYPH = '.essence-icon-picker-trigger .essence-icon-picker-preview';
const COMPANION_RING = 'outline-style: solid; outline-width: 2px; outline-offset: 2px';

/**
 * What every companion forms frame measures: the stat band and its track, the success figure and
 * the danger label; the dense, default and toolbar steppers; each role's face at rest, disabled and busy
 * beside the ghost baseline; the urgent and pressed tiles of the negative specimen; and each tint.
 */
const COMPANION_FORM_FACES = Object.freeze([
  {
    selector: COMPANION_FORM_PART('stat-progress', '.fab-stat-box-slot'),
    styles: 'display: grid; row-gap: 4px; margin-top: 4px',
  },
  {
    selector: COMPANION_FORM_PART('stat-progress', '.fab-fill-bar'),
    styles: 'height: 4px; background-color: var(--fab-bg-3)',
  },
  {
    selector: COMPANION_FORM_PART('stat-complete', '.fab-stat-box-value'),
    styles: 'color: var(--fab-success-text)',
  },
  {
    selector: COMPANION_FORM_PART('stat-centred', '.fab-stat-box-slot'),
    styles: 'display: grid; margin-top: 8px',
  },
  {
    selector: COMPANION_FORM_PART('stat-danger', '.fab-stat-box > .fab-kicker'),
    styles: 'color: var(--fab-text-secondary)',
  },
  {
    selector: COMPANION_FORM_PART('stepper-dense', '.fab-stepper'),
    styles: 'height: 26px; padding-top: 0px',
  },
  {
    selector: COMPANION_FORM_PART('stepper-dense', '[data-stepper-decrement]'),
    styles: 'width: 24px; height: 24px',
  },
  {
    selector: COMPANION_FORM_PART('stepper-default', '.fab-stepper'),
    styles: 'height: 28px; padding-top: 2px',
  },
  {
    selector: COMPANION_FORM_PART('stepper-toolbar', '.fab-stepper'),
    styles: 'height: 34px; padding-top: 2px',
  },
  {
    selector: COMPANION_FORM_PART('stepper-toolbar', 'input'),
    styles: 'height: 28px',
  },
  {
    selector: COMPANION_FORM_PART('stepper-toolbar-fill', '.fab-stepper'),
    styles: 'width: 140px; height: 34px',
  },
  {
    selector: COMPANION_FORM_PART('button-ghost', 'button'),
    styles: 'color: var(--fab-text-muted); background-color: rgba(0, 0, 0, 0)',
  },
  {
    selector: COMPANION_FORM_PART('button-accent', 'button'),
    styles:
      'color: var(--fab-accent-text); border-top-color: var(--fab-accent); background-color: rgba(0, 0, 0, 0)',
  },
  {
    selector: COMPANION_FORM_PART('button-accent-disabled', 'button'),
    styles: 'opacity: 0.62; color: var(--fab-text-muted)',
  },
  {
    selector: COMPANION_FORM_PART('button-accent-busy', 'button'),
    styles: 'opacity: 0.7; color: var(--fab-accent-text)',
  },
  {
    selector: COMPANION_FORM_PART('button-urgent', 'button'),
    styles:
      'color: var(--fab-on-accent); border-top-color: var(--fab-accent); background-color: var(--fab-accent)',
  },
  {
    selector: COMPANION_FORM_PART('button-urgent-disabled', 'button'),
    styles: 'opacity: 0.62; color: var(--fab-text-muted)',
  },
  {
    selector: COMPANION_FORM_PART('button-urgent-busy', 'button'),
    styles: 'opacity: 0.7; background-color: var(--fab-accent)',
  },
  {
    selector: COMPANION_FORM_PART('hazard-urgent', 'button'),
    styles: 'color: var(--fab-on-accent); background-color: var(--fab-accent)',
  },
  {
    selector: COMPANION_FORM_PART('hazard-pressed', 'button'),
    styles: 'color: var(--fab-on-accent); background-color: var(--fab-accent)',
  },
  {
    selector: COMPANION_FORM_PART('icon-ember', COMPANION_GLYPH),
    styles: 'color: var(--fab-tag-ember)',
  },
  {
    selector: COMPANION_FORM_PART('icon-mauve', COMPANION_GLYPH),
    styles: 'color: var(--fab-tag-mauve)',
  },
  {
    selector: COMPANION_FORM_PART('icon-slate', COMPANION_GLYPH),
    styles: 'color: var(--fab-tag-slate)',
  },
  {
    selector: COMPANION_FORM_PART('icon-plain', COMPANION_GLYPH),
    styles: 'color: var(--fab-accent)',
  },
]);

/** Sized to the fixture's two 340px columns and their rows. */
const COMPANION_FORMS_WINDOW = Object.freeze({ width: 820, height: 800 });

/** The button roles fixture's ground, a bar row's button by its key, and a tinted card's verb. */
const BUTTON_ROLES = '[data-lab-button-roles]';
const BUTTON_ROLE = (key) => `${BUTTON_ROLES} [data-lab-button-role="${key}"]`;
const BUTTON_ROLE_CONTROL = (key) => `${BUTTON_ROLE(key)} button`;
const BUTTON_TINT = (tint) => `${BUTTON_ROLES} [data-lab-button-tint="${tint}"]`;
const BUTTON_TINT_VERB = (tint, verb) =>
  `${BUTTON_TINT(tint)} [data-lab-button-verb="${verb}"] button`;
const BUTTON_ROLE_KEYS = Object.freeze([
  'neutral',
  'primary',
  'confirm',
  'confirm-hover',
  'confirm-disabled',
  'confirm-busy',
]);
const BUTTON_ROLE_TINTS = Object.freeze(['info', 'accent', 'success', 'warning', 'danger']);
const CONFIRM_FACE =
  'color: var(--fab-success-text); border-top-color: var(--fab-success-strong); background-color: rgba(0, 0, 0, 0)';
const ACCENT_FACE =
  'color: var(--fab-accent-text); border-top-color: var(--fab-accent); background-color: rgba(0, 0, 0, 0)';

/** What every button roles frame measures: the bar's faces, and each tinted card's three verbs. */
const BUTTON_ROLE_FACES = Object.freeze([
  { selector: BUTTON_ROLE_CONTROL('neutral'), styles: NEUTRAL_FACE },
  {
    selector: BUTTON_ROLE_CONTROL('primary'),
    styles:
      'color: var(--fab-on-success); border-top-color: var(--fab-success-border); background-color: var(--fab-success)',
  },
  { selector: BUTTON_ROLE_CONTROL('confirm'), styles: CONFIRM_FACE },
  {
    selector: BUTTON_ROLE_CONTROL('confirm-disabled'),
    styles: 'opacity: 0.62; color: var(--fab-text-muted)',
  },
  {
    selector: BUTTON_ROLE_CONTROL('confirm-busy'),
    styles: 'opacity: 0.7; color: var(--fab-success-text); background-color: rgba(0, 0, 0, 0)',
  },
  ...BUTTON_ROLE_TINTS.flatMap((tint) => [
    { selector: BUTTON_TINT(tint), styles: `background-color: var(--fab-${tint}-soft)` },
    { selector: BUTTON_TINT_VERB(tint, 'accent'), styles: ACCENT_FACE },
    { selector: BUTTON_TINT_VERB(tint, 'urgent'), styles: PRESSED_FACE },
    { selector: BUTTON_TINT_VERB(tint, 'confirm'), styles: CONFIRM_FACE },
  ]),
]);

/** Sized to the fixture's two columns, the bar's six rows and the five tinted cards. */
const BUTTON_ROLES_WINDOW = Object.freeze({ width: 920, height: 520 });

/** The selection checkbox fixture's two grounds, a row by its key, and the box and label it draws. */
const CHECKBOXES = '[data-lab-selection-checkboxes]';
const DEEP_CHECKBOXES = '[data-lab-selection-checkboxes-deep]';
const CHECKBOX_GROUND = (key) => (key.startsWith('deep-') ? DEEP_CHECKBOXES : CHECKBOXES);
const CHECKBOX_ROW = (key) => `${CHECKBOX_GROUND(key)} > [data-lab-selection-checkbox="${key}"]`;
const CHECKBOX_BOX = (key) => `${CHECKBOX_ROW(key)} .fab-selection-check`;
const CHECKBOX_LABEL = (key) => `${CHECKBOX_ROW(key)} .fab-selection-label`;
const CHECKBOX_KEYS = Object.freeze([
  'unchecked',
  'checked',
  'mixed',
  'compact-off',
  'compact',
  'mixed-compact',
  'comfortable-off',
  'comfortable',
  'disabled-off',
  'disabled-on',
  'disabled-mixed',
  'pressed',
  'focused',
  'long',
  'named',
  'baseline-decorative',
  'baseline-labelled',
  'deep-off',
  'deep-compact-off',
  'deep-on',
  'deep-mixed',
]);

/** Sized to the fixture's two columns and the first one's seventeen rows. */
const CHECKBOXES_WINDOW = Object.freeze({ width: 740, height: 640 });

/** The objective rows' ground, a row by its key, and the decorative box inside it. */
const CHECKBOX_ROWS = '[data-lab-checkbox-rows]';
const OBJECTIVE_ROW = (key) => `${CHECKBOX_ROWS} > [data-lab-checkbox-row="${key}"]`;
const OBJECTIVE_BOX = (key) => `${OBJECTIVE_ROW(key)} .fab-selection-check`;
const OBJECTIVE_TEXT = (key) => `${OBJECTIVE_ROW(key)} > [data-lab-checkbox-row-text]`;
const OBJECTIVE_KEYS = Object.freeze([
  'done',
  'open',
  'pressed',
  'compact',
  'comfortable',
  'accent',
  'mixed',
  'labelled',
]);

/** Sized to the fixture's 420px column and its eight rows. */
const CHECKBOX_ROWS_WINDOW = Object.freeze({ width: 520, height: 460 });

/** The labelled switches' ground, a row by its key, and the button and label it draws. */
const TOGGLE_LABELS = '[data-lab-toggle-labels]';
const TOGGLE_LABEL_ROW = (key) => `${TOGGLE_LABELS} > [data-lab-toggle-label="${key}"]`;
const TOGGLE_LABEL_BUTTON = (key) => `${TOGGLE_LABEL_ROW(key)} button.fabricate-toggle`;
const TOGGLE_LABEL_NAME = (key) => `${TOGGLE_LABEL_BUTTON(key)} > .manager-status-toggle-name`;
const TOGGLE_LABEL_KEYS = Object.freeze([
  'required',
  'hidden',
  'switch',
  'named',
  'pressed',
  'focused',
  'long',
  'track',
]);

/** Sized to the fixture's 420px column and its eight rows. */
const TOGGLE_LABELS_WINDOW = Object.freeze({ width: 520, height: 420 });

/** The toned cards' ground, a row by its key, and the card, sub line and switch it draws. */
const TONE_CARDS = '[data-lab-toggle-card-tones]';
const TONE_CARD_ROW = (key) => `${TONE_CARDS} > [data-lab-toggle-card-tone="${key}"]`;
const TONE_CARD = (key) => `${TONE_CARD_ROW(key)} .fabricate-toggle-card`;
const TONE_CARD_SUB = (key) => `${TONE_CARD(key)} .manager-recipe-status-sub`;
const TONE_CARD_SWITCH = (key) => `${TONE_CARD(key)} button[role="switch"]`;
const TONE_CARD_KEYS = Object.freeze(['neutral', 'enabled', 'locked', 'info', 'off', 'pressed']);

/** Sized to the fixture's 420px column and its six cards. */
const TONE_CARDS_WINDOW = Object.freeze({ width: 520, height: 520 });

/** The medallion text fixture's ground, a tile's target by its key, and the tile and numeral in it. */
const MEDALLION_TEXT = '[data-lab-medallion-text]';
const MEDALLION_TILE_KEYS = Object.freeze([
  'rung-22',
  'rung-26',
  'rung-30',
  'rung-44',
  'tone-success',
  'tone-accent',
  'tone-info',
  'ink-accent',
  'ink-none',
  'named-3',
]);
const MEDALLION_TILE = (key) =>
  `${MEDALLION_TEXT} [data-lab-medallion-tile="${key}"] .fab-medallion`;
/** Sized to the fixture's 320px column and its four rows. */
const MEDALLION_TEXT_WINDOW = Object.freeze({ width: 520, height: 420 });
const MEDALLION_NUMERAL = (key) => `${MEDALLION_TILE(key)} .fab-medallion-text`;

/** The disclosure fixture's ground, a row by its key, and the card, head, chevron and body it draws. */
const DISCLOSURES = '[data-lab-disclosures]';
const DISCLOSURE_ROW = (key) => `${DISCLOSURES} > [data-lab-disclosure="${key}"]`;
const DISCLOSURE_PART = (key, part) => `${DISCLOSURE_ROW(key)} .fabricate-disclosure-${part}`;
const DISCLOSURE_KEYS = Object.freeze([
  'closed',
  'open',
  'pressed',
  'focused',
  'disabled',
  'disabled-open',
  'faction',
  'baseline',
]);

/** Sized to the fixture's 420px ground and its eight rows. */
const DISCLOSURES_WINDOW = Object.freeze({ width: 540, height: 720 });

/** The pagination fixture's ground and target for one pager, by the key both name. */
const pagerGround = (key) => `[data-lab-pagination="${key}"]`;
const pagerTarget = (key) => `${pagerGround(key)} > [data-lab-pagination-target="${key}"]`;
const BROWSE_PREVIOUS = `${pagerGround('browse')} [data-pagination-prev]`;
const compactSegment = (value) =>
  `${pagerGround('compact')} label.manager-segment:has(> input[value="${value}"])`;

/** Sized to the fixture's two 600px grounds and its 240px, 440px and 320px ones, one above another. */
const PAGER_WINDOW = Object.freeze({ width: 720, height: 560 });

/** The icon picker fixture's ground, which is also its overlay host, its target, trigger and list. */
const ICON_GROUND = '[data-lab-icon-picker]';
const ICON_TARGET = `${ICON_GROUND} > [data-lab-icon-picker-target]`;
const ICON_TRIGGER = `${ICON_GROUND} .essence-icon-picker-trigger`;
const ICON_PANEL = `${ICON_GROUND} > div > .fabricate-icon-picker-popover`;
const ICON_FIELD = `${ICON_PANEL} input`;
const ICON_PINNED = `${ICON_PANEL} .essence-icon-picker-option.pinned`;

/** Sized to the fixture's 320px ground and the list that opens below its trigger. */
const ICON_WINDOW = Object.freeze({ width: 440, height: 560 });

/** The icon picker forms fixture's ground, a row by its key, and a row's trigger. */
const ICON_FORMS = '[data-lab-icon-picker-forms]';
const ICON_FORM = (key) => `${ICON_FORMS} > [data-lab-icon-picker-form="${key}"]`;
const ICON_FORM_TRIGGER = (key) => `${ICON_FORM(key)} .essence-icon-picker-trigger`;
const ICON_FORMS_FIELD = '.fabricate-icon-picker-popover input';

/** Sized to the fixture's 340px ground and the list the icon-only trigger opens in the window. */
const ICON_FORMS_WINDOW = Object.freeze({ width: 460, height: 520 });

const MENU_GROUND = '[data-lab-action-menu]';
const MENU_TARGET = `${MENU_GROUND} [data-lab-action-menu-target]`;
const MENU_TRIGGER = `${MENU_GROUND} .fabricate-icon-button`;
const MENU_PANEL = `${MENU_GROUND} > div > .fabricate-action-menu-panel`;
const MENU_FIRST = `${MENU_PANEL} button.manager-action-menu-item:first-child`;
const MENU_FOCUSED = `${MENU_GROUND} .fabricate-action-menu-panel button.manager-action-menu-item:focus`;

/** Sized to the fixture's 320px ground and the menu that opens below its trigger. */
const MENU_WINDOW = Object.freeze({ width: 440, height: 380 });

const MODAL_GROUND = '[data-lab-modal]';
const MODAL_OPENER = `${MODAL_GROUND} [data-lab-modal-open] button`;
const MODAL_DIALOG = `${MODAL_GROUND} .fabricate-modal`;
const MODAL_CLOSE = `${MODAL_GROUND} [data-manager-modal-close]`;
const MODAL_DONE = `${MODAL_GROUND} [data-lab-modal-footer] button`;

/** Wider and taller than the 560px dialog, which is sized from the viewport and clipped past it. */
const MODAL_WINDOW = Object.freeze({ width: 720, height: 560 });

/** The scrim fixture's ground, a pane by its `scrim`, and that pane's dialog and scrim. */
const MODAL_SCRIMS = '[data-lab-modal-scrims]';
const MODAL_SCRIM_PANE = (scrim) => `${MODAL_SCRIMS} > [data-lab-modal-scrim="${scrim}"]`;
const MODAL_SCRIM_DIALOG = (scrim) => `${MODAL_SCRIM_PANE(scrim)} .fabricate-modal`;
const MODAL_SCRIM_LAYER = (scrim) => `${MODAL_SCRIM_PANE(scrim)} [data-manager-modal-scrim]`;

/** Sized to the fixture's 704px ground and its two 320px panes. */
const MODAL_SCRIM_WINDOW = Object.freeze({ width: 760, height: 740 });

/** The sizes fixture's ground, a pane by its `size`, and that pane's dialog, its glyph and its title block. */
const MODAL_SIZES = '[data-lab-modal-sizes]';
const MODAL_SIZE_DIALOG = (size) =>
  `${MODAL_SIZES} > [data-lab-modal-size="${size}"] .fabricate-modal`;
const MODAL_SIZE_HEADER = (size) => `${MODAL_SIZE_DIALOG(size)} .manager-modal-header`;

/** Sized to the fixture's 704px ground and its three 240px panes. */
const MODAL_SIZES_WINDOW = Object.freeze({ width: 760, height: 860 });

/** The popover fixture's ground, a nudge's panel by its ability's name, and its delta Buttons. */
const POPOVER_GROUND = '[data-lab-popover-ground]';
const POPOVER_PANEL = (label) =>
  `${POPOVER_GROUND} .fabricate-popover[aria-label="Adjust ${label}"]`;
const POPOVER_DELTA = (label, delta) =>
  `${POPOVER_PANEL(label)} [data-lab-popover-delta="${label.toLowerCase()}${delta}"] button`;

/** Sized to the fixture's 520px by 440px ground. */
const POPOVER_WINDOW = Object.freeze({ width: 640, height: 560 });

/** The swatch fixture's ground, a strip's target by its key, and a swatch in it by its tint. */
const SWATCHES_GROUND = '[data-lab-tint-swatches-ground]';
const SWATCHES_STRIP = (key) => `${SWATCHES_GROUND} > [data-lab-tint-swatches="${key}"]`;
const SWATCH = (key, tint) =>
  `${SWATCHES_STRIP(key)} .fabricate-tint-swatches [data-manager-color-token="${tint}"]`;
const SWATCHES_KEYS = Object.freeze(['checked', 'subset', 'unchecked', 'keyboard']);

/** Sized to the fixture's 380px ground and its four strips, two of them two rows high. */
const SWATCHES_WINDOW = Object.freeze({ width: 520, height: 520 });
const PICKER_ROWS_GROUND = '[data-lab-picker-rows-ground]';
const PICKER_ROW = (key) => `${PICKER_ROWS_GROUND} > [data-lab-picker-row="${key}"]`;
const PICKER_ROW_KEYS = Object.freeze([
  'component',
  'standing-level',
  'standing-signed',
  'activity',
  'tags',
  'adder',
  'formula',
]);
const PICKER_ROWS_WINDOW = Object.freeze({ width: 640, height: 640 });
/** The duration fixture's ground, a field's target by its key, and the open popover's columns. */
const DURATION_GROUND = '[data-lab-duration-fields-ground]';
const DURATION_FIELD = (key) => `${DURATION_GROUND} > [data-lab-duration-field="${key}"]`;
const DURATION_KEYS = Object.freeze(['inline', 'weeks', 'popover']);
const DURATION_PANEL = '.fabricate-popover [data-recipe-duration-panel]';
/** The 420px ground, its two inline fields and the trigger with its panel open beneath it. */
const DURATION_WINDOW = Object.freeze({ width: 560, height: 640 });
const CHOICE_GROUPS_GROUND = '[data-lab-choice-groups-ground]';
const CHOICE_GROUP = (key) => `${CHOICE_GROUPS_GROUND} > [data-lab-choice-group="${key}"]`;
const CHOICE_GROUP_KEYS = Object.freeze(['box', 'bare', 'rolled', 'fault']);
const CHOICE_GROUPS_WINDOW = Object.freeze({ width: 1260, height: 880 });
/** The validation fixture's ground and its one target. */
const VALIDATION_GROUND = '[data-lab-validation-ground]';
const VALIDATION_TARGET = `${VALIDATION_GROUND} > [data-lab-validation-surface]`;
const VALIDATION_WINDOW = Object.freeze({ width: 640, height: 720 });
/** The table fixture's ground and a target by its key, the table and the picker. */
const DATA_TABLES_GROUND = '[data-lab-data-tables-ground]';
const DATA_TABLE_TARGET = (key) => `${DATA_TABLES_GROUND} > [data-lab-data-table="${key}"]`;
/** The 640px ground: the three-row table, the progress table and the picker's token run. */
const DATA_TABLES_WINDOW = Object.freeze({ width: 780, height: 760 });

/** The identity table fixture's ground and a copy by its column width. */
const IDENTITY_GROUND = '[data-lab-data-table-identity]';
const IDENTITY_COPY = (width) =>
  `${IDENTITY_GROUND} > [data-lab-data-table-identity-width="${width}"]`;
/** Sized to the fixture's 1760px row and its three rows of copies. */
const IDENTITY_WINDOW = Object.freeze({ width: 1820, height: 1000 });
/** A copy's row-header selection button, by the row's place in the body. */
const IDENTITY_BUTTON = (width, row) =>
  `${IDENTITY_COPY(width)} tbody tr:nth-child(${row}) th[scope="row"] > button`;

/** The filled table fixture's ground and a box by its key. */
const FILL_GROUND = '[data-lab-data-table-fill]';
const FILL_BOX = (key) => `${FILL_GROUND} > [data-lab-data-table-fill-box="${key}"]`;
/** Sized to the fixture's 1236px grid of two rows of 380px boxes. */
const FILL_WINDOW = Object.freeze({ width: 1300, height: 900 });

/** The divided log list fixture's frame and a target by its key. */
const DIVIDED_FRAME = '[data-lab-log-list-divided]';
const DIVIDED_TARGET = (key) => `${DIVIDED_FRAME} > [data-lab-log-list-divided-target="${key}"]`;

/** One divided log list case: the fixture's frame in a window `width` wide. */
const dividedLogListCase = (width, label) =>
  managerCase({
    id: `manager-published-log-list-divided-specimen${width === 1280 ? '' : `-${width}`}`,
    label,
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-log-list-divided' },
    // The divided list in a filled flush card, and the pager closing the card at its foot.
    expectSelector: `${DIVIDED_TARGET('card')} > .fabricate-card.is-fill.is-flush:has(.fab-log-list.is-divided) > .fab-card-footer .fabricate-pagination.is-edge`,
    expectContained: [
      { container: DIVIDED_FRAME, target: DIVIDED_TARGET('card') },
      { container: '.window-content', target: DIVIDED_FRAME },
    ],
    position: Object.freeze({ width, height: 640 }),
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  });

/** The published ordered fields fixture's ground and a target by its key. */
const ORDERED_FIELDS_GROUND = '[data-lab-ordered-fields-ground]';
const ORDERED_FIELD = (key) => `${ORDERED_FIELDS_GROUND} > [data-lab-ordered-field="${key}"]`;
const ORDERED_FIELD_KEYS = Object.freeze(['sortable', 'link', 'table', 'stepper']);
/** Two 380px columns: the open list and the missing link over the empty table and the stepper. */
const ORDERED_FIELDS_WINDOW = Object.freeze({ width: 920, height: 640 });

/**
 * The published typeahead fixture's ground, a section by its key, alone and in the ground, its field shell and
 * input, the list the ground hosts, and its row by its position.
 */
const TYPEAHEADS = '[data-lab-typeahead-ground]';
const TYPEAHEAD_SECTION = (key) => `[data-lab-typeahead="${key}"]`;
const TYPEAHEAD = (key) => `${TYPEAHEADS} ${TYPEAHEAD_SECTION(key)}`;
const TYPEAHEAD_SHELL = (key) => `${TYPEAHEAD(key)} .fabricate-search`;
const TYPEAHEAD_INPUT = (key) => `${TYPEAHEAD(key)} input`;
const TYPEAHEAD_LIST = `${TYPEAHEADS} > div > .fabricate-typeahead-list`;
const TYPEAHEAD_ROW = (position) => `${TYPEAHEAD_LIST} [role="option"]:nth-child(${position})`;

/** Two 320px columns and their gap, padded, and tall enough for an open list below a field. */
const TYPEAHEAD_WINDOW = Object.freeze({ width: 760, height: 560 });

/** The published armed danger row fixture's ground and a row by its key. */
const ARMED_ROWS_GROUND = '[data-lab-armed-row-ground]';
const ARMED_ROW = (key) => `${ARMED_ROWS_GROUND} > [data-lab-armed-row="${key}"]`;
const ARMED_ROW_KEYS = Object.freeze(['idle', 'fail', 'award', 'busy', 'extend', 'narrow']);
/** One 520px column of six rows, and room for the duration panel below the last. */
const ARMED_ROWS_WINDOW = Object.freeze({ width: 640, height: 480 });

export const CASES = Object.freeze([
  managerCase({
    id: 'manager-bulk-edit-panel-shell-specimen',
    label:
      'Specimen, props no caller sets yet — Bulk edit panel: blocked forecast, clean report, report with skips',
    // Beyond the smoke: no studio passes `subjectCount`, `blocked` or `report`, so no walk reaches these.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'bulk-edit-panel-shell' },
    steps: [],
    // The hardest of the three states: a warning report listing its skipped rows inside the notice.
    expectSelector: '[data-bulk-report][data-notice-tone="warning"] [data-bulk-blocked-row]',
    kinds: ['manager', 'specimen'],
    sourceMatches: [
      /^src\/ui\/svelte\/apps\/manager\/BulkEditPanelShell\.svelte$/,
      INSPECTOR_PANEL_PATTERN,
    ],
  }),
  managerCase({
    id: 'manager-published-tier-track-specimen',
    label:
      'Specimen, mounted through the published seam — Tier track: a descending ladder whose middle rung is current. The frame draws inside the manager window, so ancestor independence is proved by the mounted suite’s bare-target clauses, not by this frame',
    // Beyond the smoke: no Fabricate screen renders it; a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tier-track' },
    steps: [],
    expectSelector: '.fab-tier-track > ol[role="list"][aria-label] > li[aria-current="step"]',
    kinds: ['manager', 'specimen'],
    // `TierTrack.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-tier-track-bar-specimen',
    label:
      'Specimen, mounted through the published seam — Tier track, bar layout: a friendly ladder of four tiers in equal columns, the neutral base tier full, the positive second part-filled with a bold caption, the last two empty, and the distance remaining beneath; then a hostile descending ladder whose current tier is part-filled and whose reached tier below it is full, both in the danger tone. The frame draws inside the manager window, so ancestor independence is proved by the mounted suite’s bare-target clauses, not by this frame',
    // Beyond the smoke: no Fabricate screen renders it; a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tier-track-bar' },
    steps: [],
    expectSelector:
      '.fab-tier-track.is-bar > ol[role="list"][aria-label] > li[aria-current="step"] [role="progressbar"] .fab-fill-bar',
    kinds: ['manager', 'specimen'],
    // `TierTrack.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-leaves-specimen',
    label:
      'Specimen, mounted through the published seam — the seven data-only leaves, then five kickers and three chips, then a rail and a card that each hold two more mounts in a content slot, reading left to right, top to bottom: three portraits, four art tiles, then a 22px tile on the warning ground and edge and one whose glyph alone takes the info ink; fill bars at 0, 64 and 100, then one stacked in the ten tag names; the meter, then one in the ten tag names; the single banded bar, the histogram; three stat boxes, then two label-first ones with a mono figure, the first over a note line, then one whose figure takes the success ink, the info strip, a kicker wrapped to two lines; a heading kicker in the accent ink, an inline kicker, an 8px and a 9px kicker, a warning and a neutral list chip, a chip whose label wraps; a rail labelled Standing whose meter starts 10px under the label, with an info strip 8px under the meter, and a card on the lighter ground holding a kicker over a stat box; then, each on that lighter ground, a dashed empty panel holding a glyph tile, a serif title and a hint over a centred primary button, a warning notice whose detail wraps to two lines, and the quieter filtered panel holding a hint over a centred neutral button; then two list rows, Iron ingot read-only with its art, its Metal detail and its quantity 3, and Silver ore as a selected whole-row button on the active fill with an accent edge, and a link field linked to Iron ingot with its art and an unlink action; then, in the first cell, an unavailable Offer the set button drawn in the disabled face over the caption that describes it, one muted 10.5px line reading A set is offered to players once its activity is published; then, each on the lighter ground, a list state loading the projects, its status line over two skeleton rows, and one whose danger notice reads The projects could not load over its detail with a Try again action, and a numbered, reorderable, removable sortable list of two stages, Draw the billet over its muted 2 hours detail and Fold and quench, each with its grip, rocker and delete; then, in a one-track cell, an info list chip whose lock glyph stays whole while its long label ends in an ellipsis. The frame draws inside the manager window, so ancestor independence is proved by the mounted suite’s bare-target clauses, not by this frame',
    // Beyond the smoke: a companion mounts each through `api.ui`, in states no one screen draws together.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-leaves' },
    steps: [],
    // Spelt from hooks `src/` emits, each root the direct child of its target, so a `FillBar`
    // nested in `Meter` cannot stand in for the mounted one.
    expectSelector: `${LEAVES_GROUND} > section > div > .fabricate-info-strip`,
    // Each mount inside the ground, each nested mount inside its host, the wrapped label inside its
    // chip, the truncated chip inside its own cell, and the ground inside the window, so a row the window clips fails the capture.
    expectContained: [
      ...Array.from({ length: LEAF_MOUNTS }, (_, index) => ({
        container: LEAVES_GROUND,
        target: `${LEAVES_GROUND} > section:nth-child(${index + 1}) > div > *`,
      })),
      ...NESTED_LEAF_CONTAINMENT,
      { container: WRAPPED_CHIP, target: `${WRAPPED_CHIP} > span` },
      {
        container: `${LEAVES_GROUND} > section:nth-child(${LEAF_MOUNTS})`,
        target: TRUNCATED_CHIP,
      },
      { container: '.window-content', target: LEAVES_GROUND },
    ],
    expectLayout: {
      controls: [
        { selector: '.fab-avatar[data-avatar="image"]', styles: PORTRAIT_BOX },
        { selector: '.fab-avatar-img', styles: 'object-fit: cover' },
        { selector: '.fab-avatar[data-avatar="initials"]:not(.is-square)', styles: PORTRAIT_BOX },
        {
          selector: '.fab-medallion.is-corner-7:not(.is-tone-danger)',
          styles: 'width: 26px; height: 26px; border-radius: 7px',
        },
        {
          selector: '.fab-meter[aria-valuetext] > .fab-meter-hidden',
          styles: 'position: absolute; width: 1px; height: 1px',
        },
        {
          selector: '.fab-stat-box:has(.has-icon) .fab-kicker',
          styles: 'font-size: 8.5px; color: var(--fab-text-muted)',
        },
        { selector: '.fab-kicker.is-accent', styles: 'font-size: 8.5px; color: var(--fab-accent)' },
        {
          selector: '.fab-kicker.is-size-8',
          styles: 'font-size: 8px; color: var(--fab-text-muted)',
        },
        {
          selector: '.fab-kicker.is-size-9',
          styles: 'font-size: 9px; color: var(--fab-text-muted)',
        },
        {
          selector: '.manager-chip.is-warning.is-list',
          styles: 'font-size: 9px; color: var(--fab-warning-text)',
        },
        {
          selector: '.manager-chip.is-neutral.is-list',
          styles: 'font-size: 9px; color: var(--fab-text-muted)',
        },
        { selector: '.fab-rail', styles: 'display: flex; row-gap: 8px' },
        {
          selector: '.fabricate-card',
          styles:
            'display: flex; row-gap: 8px; padding-top: 16px; border-radius: 11px; background-color: var(--fab-bg-2)',
        },
        { selector: '.fab-rail > div', styles: SLOT_BOX },
        { selector: '.fab-rail > div > div', styles: SLOT_BOX },
        { selector: '.fabricate-card > div', styles: SLOT_BOX },
        { selector: '.fabricate-card > div > div', styles: SLOT_BOX },
        {
          selector: HERO_PANEL,
          styles:
            'border-top-style: dashed; border-top-width: 1px; border-top-color: var(--fab-border-strong); background-color: rgba(0, 0, 0, 0)',
        },
        { selector: `${HERO_PANEL} > div`, styles: 'display: flex; row-gap: 8px' },
        {
          selector: `${HERO_PANEL} > div > i`,
          styles:
            'width: 38px; height: 38px; border-radius: 9px; color: var(--fab-text-secondary); background-color: var(--fab-bg-3); font-size: 15px',
        },
        { selector: `${HERO_PANEL} > div > div`, styles: SLOT_BOX },
        { selector: `${HERO_PANEL} > div > div > div`, styles: SLOT_BOX },
        {
          selector: '.manager-empty h3',
          styles: 'color: var(--fab-text); font-size: 15px; font-weight: 600',
        },
        {
          selector: `${HERO_PANEL} > div > p`,
          styles: 'color: var(--fab-text-muted); font-size: 10.5px',
        },
        {
          selector: FILTERED_PANEL,
          styles:
            'padding: 16px; border-top-style: dashed; border-top-width: 1px; border-top-color: var(--fab-border-strong); border-radius: 11px',
        },
        { selector: `${FILTERED_PANEL} > div`, styles: 'row-gap: 8px' },
        {
          selector: `${FILTERED_PANEL} p`,
          styles: 'color: var(--fab-text-muted); font-size: 10.5px',
        },
        {
          selector: `${HERO_PANEL} .fabricate-button`,
          styles: 'color: var(--fab-on-success); background-color: var(--fab-success)',
        },
        {
          selector: `${FILTERED_PANEL} .fabricate-button`,
          styles: 'color: var(--fab-text); background-color: var(--fab-surface-soft)',
        },
        {
          selector: '.fab-notice.is-warning',
          styles: 'display: flex; background-color: var(--fab-warning-soft)',
        },
        {
          selector: '.fab-notice.is-warning .fab-notice-title',
          styles: 'color: var(--fab-warning-text)',
        },
        {
          selector: '.fab-notice.is-warning .fab-notice-detail',
          styles: 'color: var(--fab-text-secondary)',
        },
        // The list state's error notice, in the danger ink.
        {
          selector: '.fab-notice:not(.is-warning) .fab-notice-title',
          styles: 'color: var(--fab-danger-text)',
        },
        {
          selector: ".fabricate-list-row:has(> .fabricate-list-row-open[aria-pressed='true'])",
          styles:
            'border-top-color: var(--fab-accent-border); background-color: var(--fab-surface-active)',
        },
        {
          selector: '.manager-chip.is-truncated > .manager-chip-label',
          styles: 'overflow: hidden; text-overflow: ellipsis',
        },
      ],
    },
    // Sized to the fixture's 1168px ground of four cells a row and the height of its rows, with
    // room for the next mount; `expectContained` holds the ground inside `.window-content`.
    position: { width: 1280, height: 960 },
    kinds: ['manager', 'specimen'],
    // Every component mounted here is a broad signal, routed here by its override: the seven
    // leaves, then `Kicker`, `Chip`, `Rail`, `InspectorCard`, `EmptyState` and
    // `Notice`, then `Button`, then `ListRow`, then the
    // truncated `Chip`.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-controls-specimen',
    label:
      'Specimen, mounted through the published seam — five notices that each carry an action, on the lighter ground, after three steps that press what the fixture mounts: a click on the first action, whose callback redrew that notice in the success tone with no button; Enter on the second, whose callback kept its button and counted the press in its title; and Tab from the second, which put keyboard focus on the third. Reading left to right, top to bottom: the success notice with no button; an info notice whose title reads Attempts allowed: 1; a danger notice across both cells whose detail wraps under its title, its button on the title’s row carrying the accent ring; a warning notice in one cell whose button has dropped beneath the text; and a success notice with its button on the title’s row. Beneath them, thirteen published buttons at rest: a neutral and a primary; a ghost and a danger; a warning and a dashed adder that hugs its label; a dashed adder across both cells; a neutral across one cell beside a disabled neutral; a disabled primary beside a neutral in a 120px target whose long label takes four lines, its first and last spilling unclipped past the top and bottom edges of its 34px box; and, on a darker strip, a ghost and a dashed adder. Beneath those, eight published switches at rest beside their labels: Group by category off and Hidden tasks on; Sort by name and Essences in the list off, the second over its hint; a long label wrapping beside a switch that is on; Group by tag off; and, on a darker strip, Crafter notifications on and Shared results off. Beneath those, two dismissable notices at rest, a danger and an accent one, each with its action and a dismiss control after it, and each above a Next step button. The frame draws inside the manager window, so it shows the ring’s declarations and not the bare host: the control gate’s focus-mark clause is the evidence for no Fabricate ancestor',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each press.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-controls' },
    steps: [
      { selector: CONTROL_ACTION('resume') },
      { selector: CONTROL_ACTION('count'), press: 'Enter' },
      { selector: CONTROL_ACTION('count'), press: 'Tab' },
    ],
    // All three acted states, none of which exists before its step: the first notice redrawn with
    // no action, the second's count, and keyboard focus on the third's action.
    expectSelector: `${ACTED_GROUND} > ${CONTROL_SECTION('wide')} [data-notice-action]:focus-visible`,
    expectCenterHit: CONTROL_ACTION('wide'),
    // A row the window clips fails the capture.
    expectContained: CONTROLS_CONTAINMENT,
    expectLayout: {
      controls: [
        // One button per tone once the first notice has lost its own: a control selector names
        // one element.
        // Scoped to the five notices' sections, beside the dismissals' band.
        ...['info', 'danger', 'warning', 'success'].map((tone) => ({
          selector: `${CONTROLS_GROUND} > section .fab-notice.is-${tone} [data-notice-action]`,
          styles: ACTION_BUTTON,
        })),
        // The third action under keyboard focus: `:focus-visible` alone says focus, not a ring.
        {
          selector: `${CONTROL_ACTION('wide')}:focus-visible`,
          styles: 'outline-style: solid; outline-offset: 2px',
        },
        {
          selector: `${CONTROL('resume')} .fab-notice.is-success .fab-notice-title`,
          styles: 'color: var(--fab-success-text)',
        },
        {
          selector: `${CONTROLS_GROUND} > section .fab-notice:not(.is-warning, .is-info, .is-success) .fab-notice-title`,
          styles: 'color: var(--fab-danger-text)',
        },
        ...RESTING_BUTTONS,
      ],
    },
    // The PR body shows the ring at 100%; `expectContained` holds the ground inside
    // `.window-content`.
    position: CONTROLS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Notice.svelte` and `Button.svelte` are broad signals, each routed here by its
    // `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-buttons-specimen',
    label:
      'Specimen, mounted through the published seam — the same fixture after two steps that press its buttons: a click on the neutral Clear filters, whose callback redrew it as Filters cleared, and Space on the primary New project, whose callback redrew it as Projects: 1. The first button stands on the raised tile under the pointer, and the second carries the accent keyboard ring, 2px wide with 2px of ground between ring and fill, kept across its own update. No other ring is drawn, the five notices above are unpressed and the eight switches and two dismissable notices beneath are at rest. The frame draws inside the manager window; the census of the sheet, the mounted player-shell clause and the measured equality are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each press.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-controls' },
    steps: [{ selector: LAB_BUTTON('clear') }, { selector: LAB_BUTTON('create'), press: 'Space' }],
    // Both pressed states, neither of which exists before its step, and keyboard focus on the
    // primary, where ring against fill is lowest.
    expectSelector: `${PRESSED_BUTTONS} > ${BUTTON_SECTION('create')} button:focus-visible`,
    expectCenterHit: LAB_BUTTON('create'),
    expectContained: CONTROLS_CONTAINMENT,
    expectLayout: {
      controls: [
        // `:focus-visible` alone says focus, not a ring.
        {
          selector: `${LAB_BUTTON('create')}:focus-visible`,
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent)',
        },
        // Still under the pointer; the lab emulates reduced motion, so the read is not mid-fade.
        {
          selector: LAB_BUTTON('clear'),
          styles: 'background-color: var(--fab-surface-raised)',
        },
      ],
    },
    position: CONTROLS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Notice.svelte` and `Button.svelte` are broad signals, each routed here by its
    // `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-toggles-specimen',
    label:
      'Specimen, mounted through the published seam — the same fixture after two steps that press its switches: a click on Sort by name, whose callback turned it on and counted the press, and Space on Essences in the list, whose callback turned it on in place, so the accent keyboard ring, 2px wide with 2px of ground between ring and track, stays on it. Beneath the unpressed notices and the buttons at rest, reading left to right, top to bottom: Group by category off and Hidden tasks on, each beside its own label; Sort by name on, under the pointer; Essences in the list on and ringed, over its hint; a long label wrapping beside a switch that keeps its width, on; Group by tag off, whose aria-labelledby names no element, which the frame cannot show; and, on a darker strip, Crafter notifications on and Shared results off; beneath them, the two dismissable notices are at rest. The frame draws inside the manager window under Foundry 14’s own core sheet, so the button stands 28px tall here at the window’s 14px type size, and taller in a form or dialog row; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each press.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-controls' },
    steps: [{ selector: LAB_TOGGLE('press') }, { selector: LAB_TOGGLE('key'), press: 'Space' }],
    // Both pressed states, neither of which exists before its step, and keyboard focus on the
    // switch the Space press turned on.
    expectSelector: `${PRESSED_TOGGLES} > ${TOGGLE_SECTION('key')} button[aria-pressed="true"]:focus-visible`,
    expectCenterHit: LAB_TOGGLE('key'),
    expectContained: CONTROLS_CONTAINMENT,
    expectLayout: {
      controls: [
        // The sheet's declared track, and its quiet and accent grounds; no host height: it follows
        // the inherited font size and the container, which a companion's own window sets, so a lab
        // figure would pin the fixture rather than the contract.
        {
          selector: TOGGLE_TRACK('group'),
          styles: 'width: 38px; height: 22px; background-color: var(--fab-surface-soft)',
        },
        { selector: TOGGLE_TRACK('hide'), styles: 'background-color: var(--fab-accent)' },
        // A label that wraps beside the switch leaves it its own width.
        { selector: LAB_TOGGLE('long'), styles: 'width: 38px' },
        // `:focus-visible` alone says focus, not a ring; its colour fades in under Foundry's
        // own transition, so only its shape is read.
        {
          selector: `${LAB_TOGGLE('key')}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: CONTROLS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `StatusToggle.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES`
    // entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-notice-dismiss-focus',
    label:
      'Specimen, mounted through the published seam — the controls fixture after one step: Tab from the action of the accent notice beneath the switches, which put keyboard focus on its dismiss control, the xmark glyph alone. That control carries the accent keyboard ring, 2px wide with 2px of the notice’s own fill between ring and tile, at the tone whose fill shares the ring’s hue. No other ring is drawn: the danger notice beside it is at rest with its dismiss control after its action, each notice stands above its Next step button, and the notices, buttons and switches above are at rest. The accent tone is the notice’s own and not a companion’s to pass; it is drawn here because its fill shares the ring’s hue. The frame draws inside the manager window; the control gate’s focus-mark clause is the evidence for no Fabricate ancestor',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of the dismissal.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-controls' },
    steps: [{ selector: `${DISMISSAL('accent')} [data-notice-action]`, press: 'Tab' }],
    // Keyboard focus on the dismiss control the action precedes, which exists only once Tab has
    // moved it there.
    expectSelector: `${DISMISSAL('accent')} :has(> [data-notice-action]) ~ [data-notice-dismiss]:focus-visible`,
    expectCenterHit: `${DISMISSAL('accent')} [data-notice-dismiss]`,
    expectContained: CONTROLS_CONTAINMENT,
    expectLayout: {
      controls: [
        // `:focus-visible` alone says focus, not a ring.
        {
          selector: `${DISMISSAL('accent')} [data-notice-dismiss]:focus-visible`,
          styles: ACCENT_RING,
        },
        // The glyph-only control's square tile, at each tone.
        ...DISMISSAL_TONES.map((tone) => ({
          selector: `${DISMISSAL(tone)} [data-notice-dismiss]`,
          styles: 'width: 28px; height: 28px',
        })),
      ],
    },
    position: CONTROLS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Notice.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-notice-dismissed',
    label:
      'Specimen, mounted through the published seam — the controls fixture after one step: Enter on the dismiss control of the danger notice beneath the switches, whose callback moved focus to the Next step button beneath it and then destroyed the notice. The danger notice is gone and that button, risen into its place, carries the accent keyboard ring, 2px wide with 2px of ground between ring and fill, so focus never fell to the page body. The accent notice beside it is at rest above its own Next step button, and the notices, buttons and switches above are at rest. The frame draws inside the manager window; the mounted dismissal clauses are the evidence for the pointer and Space presses',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of the dismissal.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-controls' },
    steps: [{ selector: `${DISMISSAL('danger')} [data-notice-dismiss]`, press: 'Enter' }],
    // The danger notice gone and focus on the next control, neither of which holds before the press.
    expectSelector: `${DISMISSAL('danger')}:not(:has(.fab-notice)) > [data-lab-next] button:focus`,
    expectCenterHit: NEXT_BUTTON('danger'),
    expectContained: CONTROLS_CONTAINMENT,
    expectLayout: {
      controls: [
        // Focus arrived by a keyboard press, so the next control draws its ring.
        { selector: `${NEXT_BUTTON('danger')}:focus-visible`, styles: ACCENT_RING },
        {
          selector: `${DISMISSAL('accent')} .fab-notice [data-notice-dismiss]`,
          styles: 'width: 28px',
        },
      ],
    },
    position: CONTROLS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Notice.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-steppers-specimen',
    label:
      'Specimen, mounted through the published seam — five steppers, each beside its label, after six steps that edit what the fixture mounts: a click on the plus of Days to credit, whose callback passed 4 back; Space on the plus of Crafters at the bench, which passed 3 back; 3 typed into Pairs of gloves, whose callback refused the odd number and said why beneath it; Tab from that field, which reported the 3 again, refused it again, and snapped the field back to 2; the Down arrow on Rations carried, on the darker strip, which stepped it to 3; and the Up arrow on Attempts allowed, which stepped it from 9 to its bound of 10. Reading top to bottom: Days to credit 4; Crafters at the bench 3; Pairs of gloves 2 over its reason; Attempts allowed 10 with its plus dimmed and its field carrying the accent keyboard ring at its own edge; and Rations carried 3. The frame draws inside the manager window; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each edit.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-values' },
    steps: [
      { selector: LAB_STEPPER('credit', INCREMENT) },
      { selector: LAB_STEPPER('count', INCREMENT), press: 'Space' },
      { selector: LAB_STEPPER('even', 'input'), fill: '3' },
      { selector: LAB_STEPPER('even', 'input'), press: 'Tab' },
      { selector: LAB_STEPPER('card', 'input'), press: 'ArrowDown' },
      { selector: LAB_STEPPER('limit', 'input'), press: 'ArrowUp' },
    ],
    // Every edited state, none of which exists before its step, the refused field snapped back,
    // and keyboard focus on the field the Up arrow took to its bound, whose plus is disabled.
    expectSelector: `${STEPPED_VALUES} > ${STEPPER_SECTION('limit')}[data-lab-value="10"]:has(${INCREMENT}:disabled) input:focus-visible`,
    expectCenterHit: LAB_STEPPER('limit', 'input'),
    expectContained: VALUES_CONTAINMENT,
    expectLayout: {
      controls: [
        // The sheet's declared group corner and value type; no host height: the stepper's box is
        // its own, so a lab figure would pin the fixture rather than the contract.
        { selector: LAB_STEPPER('credit', '.fab-stepper'), styles: 'border-radius: 7px' },
        { selector: LAB_STEPPER('credit', 'input'), styles: 'font-size: 11.5px' },
        { selector: `${LAB_STEPPER('limit', 'input')}:focus-visible`, styles: STEPPER_RING },
      ],
    },
    position: VALUES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Stepper.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-steppers-button-focus',
    label:
      'Specimen, mounted through the published seam — the same five steppers at rest after one step: Tab from the field of Rations carried, on the darker strip, which put keyboard focus on its plus. That button carries the accent keyboard ring, 2px wide at its own edge and inside the stepper’s outer edge; no other ring is drawn and every number is the one the fixture started at. The frame draws inside the manager window; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-values' },
    steps: [{ selector: LAB_STEPPER('card', 'input'), press: 'Tab' }],
    expectSelector: `${LAB_STEPPER('card', INCREMENT)}:focus-visible`,
    expectCenterHit: LAB_STEPPER('card', INCREMENT),
    expectContained: VALUES_CONTAINMENT,
    expectLayout: {
      controls: [
        { selector: `${LAB_STEPPER('card', INCREMENT)}:focus-visible`, styles: STEPPER_RING },
      ],
    },
    position: VALUES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Stepper.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-search-specimen',
    label:
      'Specimen, mounted through the published seam — three search fields, each beneath the text that names it, after two steps that type into what the fixture mounts: Iron typed into Search components, which reported it; and “  SALT” typed into Search tags, whose callback passed salt back, trimmed and in lower case, from inside the call. Reading top to bottom: Search recipes empty, showing its placeholder; Search components holding Iron; and Search tags holding salt and keyboard focus, its field’s border taking the accent while its input draws no ring of its own. The frame draws inside the manager window; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each query.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-search' },
    steps: [
      { selector: LAB_SEARCH('filled', 'input'), fill: 'Iron' },
      { selector: LAB_SEARCH('transform', 'input'), fill: '  SALT' },
    ],
    // Both reported values, neither of which exists before its step, the transformed one passed
    // back from inside the call, and focus on the field that transformed.
    expectSelector: `${SEARCH_GROUND}:has(> ${SEARCH_SECTION('filled')}[data-lab-value="Iron"]) > ${SEARCH_SECTION('transform')}[data-lab-value="salt"] .fabricate-search:focus-within`,
    expectCenterHit: LAB_SEARCH('transform', 'input'),
    expectContained: SEARCH_CONTAINMENT,
    expectLayout: {
      controls: [
        // The default shell's declared corner, and the focused input's want of a ring of its own.
        { selector: LAB_SEARCH('empty', '.fabricate-search'), styles: 'border-radius: 9px' },
        { selector: `${LAB_SEARCH('transform', 'input')}:focus`, styles: 'outline-style: none' },
        // The focused field's shell takes the accent, the keyboard mark a field whose wrapper draws the box.
        {
          selector: `${LAB_SEARCH('transform', '.fabricate-search')}:focus-within`,
          styles: 'border-color: var(--fab-accent)',
        },
      ],
    },
    position: SEARCH_WINDOW,
    kinds: ['manager', 'specimen'],
    // `SearchField.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-search-forms-specimen',
    label:
      'Specimen, mounted through the published seam — three search fields at the densities SearchField publishes, each beneath the text that names it, in a 320px column on the --fab-bg-1 ground. Reading top to bottom: Search recipes, the 38px shell at radius 9 holding tonic with 12 found at its trailing edge; Search components, the 34px toolbar shell at radius 9 holding iron with 3 chosen; and Search tags, the 30px inline shell at radius 7 holding ore with 1 found. Each count sits on one line inside the shell’s inset in the muted ink, after the query and its glyph. The frame draws inside the manager window and is the evidence for it alone; the lit border at each rung, a long count and the polite announcement are the rendered and mounted suites’',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-search-forms' },
    steps: [],
    // Each section's count the fixture's effect drew, the inline rung's last.
    expectSelector: `${SEARCH_FORMS}:has(> [data-lab-search-form="default"] .fabricate-search > .fabricate-search-count):has(> [data-lab-search-form="toolbar"] .fabricate-search.is-density-toolbar > .fabricate-search-count) > [data-lab-search-form="inline"] .fabricate-search.is-density-inline > .fabricate-search-count[role="status"]`,
    expectContained: [
      ...SEARCH_FORM_RUNGS.map(([key]) => ({
        container: SEARCH_FORMS,
        target: SEARCH_FORM(key, '.fabricate-search'),
      })),
      { container: '.window-content', target: SEARCH_FORMS },
    ],
    expectLayout: {
      controls: [
        // Each section's shell at its rung and corner, and its count's muted ink on one line.
        ...SEARCH_FORM_RUNGS.map(([key, height, corner]) => ({
          selector: SEARCH_FORM(key, '.fabricate-search'),
          styles: `height: ${height}px; border-radius: ${corner}px`,
        })),
        ...SEARCH_FORM_RUNGS.map(([key]) => ({
          selector: SEARCH_FORM(key, '.fabricate-search-count'),
          styles: 'color: var(--fab-text-muted); white-space: nowrap',
        })),
      ],
    },
    position: SEARCH_WINDOW,
    kinds: ['manager', 'specimen'],
    // `SearchField.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-select-specimen',
    label:
      'Specimen, mounted through the published seam — two selects, each beneath the text that names it, after one step: a press on Rows per page, which opened its list inside the ground the companion passed as its overlay host. The list reads 10, ticked and filled as the chosen row, then 25 and All, drawn over the ground below the trigger, clipped by nothing and ending above Sort recipes by, which stays closed, uncovered and showing its placeholder. The frame draws inside the manager window; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select' },
    steps: [{ selector: LAB_SELECT('hosted', SELECT_TRIGGER) }],
    // The list the press opened, in the overlay host, with the chosen row marked, and the second
    // select's trigger left uncovered beneath it.
    expectSelector: `${SELECT_GROUND}:has(${SELECT_SECTION('hosted')} ${SELECT_TRIGGER}[aria-expanded="true"]) > div > .fabricate-select-popover [data-popover-option="10"][aria-selected="true"]`,
    expectCenterHit: [SELECT_OPTION(HOSTED_LIST, '25'), LAB_SELECT('layer', SELECT_TRIGGER)],
    expectContained: [...SELECT_CONTAINMENT, { container: SELECT_GROUND, target: HOSTED_LIST }],
    expectLayout: {
      controls: [
        // The inline rung's declared corner, and the panel's own.
        { selector: LAB_SELECT('hosted', SELECT_TRIGGER), styles: 'border-radius: 7px' },
        { selector: HOSTED_LIST, styles: 'border-radius: 11px' },
      ],
    },
    position: SELECT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-select-layer',
    label:
      'Specimen, mounted through the published seam — the same two selects after three steps: All chosen from the list of Rows per page, whose callback passed all back so the trigger reads All; then a press on Sort recipes by, which passed no overlay host and whose window carries no app root, so its list opened on the standalone layer over the window. The list reads Name, Tier and Most recently crafted, none ticked, below the trigger still showing Choose an order. The frame draws inside the manager window; the census of the sheet and the mounted player-shell clause are the evidence for the player window',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each choice.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select' },
    steps: [
      { selector: LAB_SELECT('hosted', SELECT_TRIGGER) },
      { selector: SELECT_OPTION(HOSTED_LIST, 'all') },
      { selector: LAB_SELECT('layer', SELECT_TRIGGER) },
    ],
    // The choice the companion passed back, and the list the last press opened on the layer.
    expectSelector: `body:has(${SELECT_SECTION('hosted')}[data-lab-value="all"]) > .fabricate.fabricate-standalone-overlay > div > .fabricate-select-popover [data-popover-option="tier"]`,
    expectCenterHit: SELECT_OPTION(LAYER_LIST, 'tier'),
    expectContained: SELECT_CONTAINMENT,
    expectLayout: {
      controls: [
        // The form rung's declared corner, and the panel's own on the layer.
        { selector: LAB_SELECT('layer', SELECT_TRIGGER), styles: 'border-radius: 9px' },
        { selector: LAYER_LIST, styles: 'border-radius: 11px' },
      ],
    },
    position: SELECT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  managerCase({
    id: 'manager-published-select-fill-specimen',
    label:
      "Specimen, mounted through the published seam — four selects in 240px columns on the window's --fab-bg-1 ground, each beneath the text that names it, after one step: a press on the last. Reading top to bottom: an inline select with fill, 30px tall and as wide as its column, its long choice Oak heartwood from the northern grove, seasoned three winters, ending in an ellipsis before the chevron at the trailing edge; a toolbar select with fill, 34px tall and as wide as its column, reading Yew; a form select without fill reading Ash, hugging its label well short of its column; and a form select with fill reading Ash, as wide as its column, whose list is open beneath it in the ground, wider than the trigger so the long label reads whole, reading Ash ticked and filled as the chosen row, then the long label and Yew",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select-fill' },
    steps: [{ selector: SELECT_FILL_PART('form', SELECT_TRIGGER) }],
    // The list the press opened, in the ground, with the chosen row marked.
    expectSelector: `${SELECT_FILL}:has(> [data-lab-select-fill-form="form"] ${SELECT_TRIGGER}[aria-expanded="true"]) > div > .fabricate-select-popover [data-popover-option="ash"][aria-selected="true"]`,
    expectCenterHit: SELECT_OPTION(SELECT_FILL_LIST, 'yew'),
    expectContained: [
      ...SELECT_FILL_KEYS.map((key) => ({
        container: SELECT_FILL,
        target: SELECT_FILL_PART(key, SELECT_TRIGGER),
      })),
      { container: SELECT_FILL, target: SELECT_FILL_LIST },
      { container: '.window-content', target: SELECT_FILL },
    ],
    expectLayout: {
      controls: [
        // Each filled trigger as wide as its 240px column at its rung's height, the long value's
        // ellipsis, and the list grown past the filled form trigger's 240px floor to the long
        // label's own width, inside the form rung's 340px ceiling.
        {
          selector: SELECT_FILL_PART('inline-long', SELECT_TRIGGER),
          styles: 'width: 240px; height: 30px',
        },
        {
          selector: SELECT_FILL_PART('inline-long', '.fabricate-select-value'),
          styles: 'text-overflow: ellipsis; white-space: nowrap',
        },
        {
          selector: SELECT_FILL_PART('toolbar', SELECT_TRIGGER),
          styles: 'width: 240px; height: 34px',
        },
        {
          selector: SELECT_FILL_PART('form', SELECT_TRIGGER),
          styles: 'width: 240px; height: 38px',
        },
        { selector: SELECT_FILL_LIST, styles: 'width: 288px; border-radius: 11px' },
      ],
    },
    position: SELECT_FILL_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-select-modal-dialog',
    label:
      'Specimen, mounted through the published seam — a select inside a dialog opened with showModal(), as a DialogV2 with modal: true is, after one step: a press on its trigger, which passed no overlay host, so its list opened on a standalone layer inside the dialog, drawn above the page in the browser’s top layer, where it takes the pointer, rather than under the dialog, where it would be inert. The list reads Name, Tier and Most recently crafted, none ticked, below the trigger still showing Choose an order, and extends past the dialog’s own edge unclipped. The frame draws inside the manager window',
    // Beyond the smoke: a companion mounts it through `api.ui` in its own modal dialog.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-select-modal' },
    steps: [{ selector: `${SELECT_DIALOG} ${SELECT_TRIGGER}` }],
    // The list the press opened, on the layer inside the modal dialog, with nothing chosen yet.
    expectSelector: `${SELECT_DIALOG}:modal > .fabricate.fabricate-standalone-overlay > div > .fabricate-select-popover [data-popover-option="tier"]`,
    expectCenterHit: SELECT_OPTION(DIALOG_LIST, 'tier'),
    expectContained: [
      { container: SELECT_DIALOG, target: `${SELECT_DIALOG} ${SELECT_TRIGGER}` },
      { container: '.window-content', target: DIALOG_LIST },
    ],
    position: SELECT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Select.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  managerCase({
    id: 'manager-published-stage-bars-specimen',
    label:
      'Specimen, mounted through the published seam — three stage groups, each beneath the text that names it, reading top to bottom: Forging progress, four bars side by side captioned 1 Gather, 2 Smelt, 3 Forge and 4 Temper, the first two full in the success tone, Forge, the current stage, a little under half full in the accent, and Temper an empty track; Brewing progress, three bars with no captions, the first, the current stage, under a third full in the accent and the other two empty tracks; and Copying a scroll, one bar across the whole width captioned 1 Copy, about two thirds full in the accent. Each caption sits on one line, whole, in the muted ink. The frame draws inside the manager window, so ancestor independence is proved by the mounted suite’s bare-target clauses, not by this frame',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-stage-bars' },
    steps: [],
    // The current stage of the numbered group, the labelled bar of the unnumbered one, and the
    // lone bar named by its stage.
    expectSelector: `${STAGE_BARS_GROUND}:has(${STAGE_BARS_SECTION_IN_GROUND('forge')} [data-stage-bars-stage="2"][data-stage-bars-state="accent"]):has(${STAGE_BARS_SECTION_IN_GROUND('brew')} [role="progressbar"][aria-label="Stage 3 of 3"]) ${STAGE_BARS_SECTION_IN_GROUND('copy')} [role="progressbar"][aria-label="Copy"]`,
    expectContained: [
      ...STAGE_BARS_KEYS.map((key) => ({
        container: STAGE_BARS_GROUND,
        target: `${STAGE_BARS_SECTION(key)} [role="group"]`,
      })),
      { container: '.window-content', target: STAGE_BARS_GROUND },
    ],
    // Each group's bars side by side on one line, every caption whole, so no name is cut off
    // with an ellipsis, and every track at least 72px, as the forge group's four draw 79.5px.
    expectLayout: {
      containerSelector: STAGE_BARS_GROUND,
      oneLineRows: `${STAGE_BARS_GROUND} .fab-stage-bars`,
      unclipped: `${STAGE_BARS_GROUND} .fab-stage-bars-caption`,
      minInlineSize: { selector: `${STAGE_BARS_GROUND} .fab-stage-bars-track`, pixels: 72 },
    },
    position: STAGE_BARS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `StageBars.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-stage-bars-forms-specimen',
    label:
      "Specimen, mounted through the published seam — four unnumbered stage groups in a 360px column on --fab-bg-2, each between a heading and a reading the companion draws, the second stage current in each. Reading top to bottom: Default track, three equal bars, Gather full in the success tone, Smelt a little under half full in the accent and Forge empty, each track 6px with a 1px edge on the raised surface, for comparison; Thin track, the same three stages on borderless --fab-bg-3 tracks, each fill the track's whole 6px; Shrine project, on the thin track at the tight 2px gap, three bars two, three and one parts wide, Survey full, split ember, azure and verdant three, two and one parts, Build three fifths full, split ember and azure evenly, in place of the accent, and Dedicate, ahead of the current stage but begun early, half full, split verdant and rose evenly, in place of the neutral; then the same project on the default track. No bar takes focus. The frame cannot show forced colours, under which each thin track keeps a 1px edge, which the rendered suite measures, nor the hover tooltip Survey's and Build's bars carry from their title, which the mounted suite reads",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-stage-bars-forms' },
    steps: [],
    // The thin row's current stage in its state paint, the pooled current stage's title, and that
    // stage drawn as shares.
    expectSelector: `${STAGE_BARS_FORMS}:has(> [data-lab-stage-bars-form="shares"] [role="progressbar"][data-tooltip-text="Build: 6 of 10 days"]):has(> [data-lab-stage-bars-form="thin-states"] [data-stage-bars-stage="1"] .fab-fill-bar.is-thin[data-fill-bar-tone="accent"]) > [data-lab-stage-bars-form="shares"] [data-stage-bars-stage="1"] .fab-fill-bar.is-thin .fab-fill-bar-share:nth-child(2)`,
    expectContained: [
      ...STAGE_BARS_FORM_KEYS.map((key) => ({
        container: STAGE_BARS_FORMS,
        target: `${STAGE_BARS_FORM(key)} [role="group"]`,
      })),
      { container: '.window-content', target: STAGE_BARS_FORMS },
    ],
    expectLayout: {
      controls: [
        // The default track's edge beside the thin track's, each 6px tall.
        {
          selector: STAGE_BARS_FORM_TRACK('states', 1),
          styles:
            'height: 6px; border-top-style: solid; border-top-width: 1px; background-color: var(--fab-surface-raised)',
        },
        {
          selector: STAGE_BARS_FORM_TRACK('thin-states', 1),
          styles:
            'height: 6px; border-top-style: none; border-top-width: 0px; background-color: var(--fab-bg-3)',
        },
        {
          selector: STAGE_BARS_FORM_TRACK('shares', 0),
          styles:
            'height: 6px; border-top-style: none; border-top-width: 0px; background-color: var(--fab-bg-3)',
        },
        // A share of the current pooled stage, the whole 6px tall in its own tone.
        {
          selector: `${STAGE_BARS_FORM_TRACK('shares', 1)} .fab-fill-bar-share:first-child`,
          styles: 'height: 6px; background-color: var(--fab-tag-ember)',
        },
        {
          selector: STAGE_BARS_FORM_TRACK('default-shares', 1),
          styles: 'height: 6px; border-top-style: solid; border-top-width: 1px',
        },
      ],
    },
    position: STAGE_BARS_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // The palettes where the thin track and the state paints read weakest.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `StageBars.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-fill-bar-bands-specimen',
    label:
      "Specimen, mounted through the published seam — eight centred fill bars in a 320px column on --fab-bg-2, 8px apart, each beside the reading the companion prints. Reading top to bottom: +10 with no band, a short fill right of the midpoint in the pale success ink, for comparison; then at a band of 20: +10, the same short fill in the neutral --fab-text-subtle ink; -20, at the band's edge, a fill left of the midpoint, neutral; +21, just beyond it, right of the midpoint in the success ink; -45, left of the midpoint in the pale danger ink; then on the 4px borderless --fab-bg-3 track, +10 with no band in the success ink, for comparison, +10 neutral at the band of 20 and -60 in the danger ink. No bar takes focus or announces anything. The frame cannot show forced colours, under which a banded fill is solid beyond the band and a hollow ring within it and a thin banded track keeps an edge, which the rendered suite measures",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-fill-bar-bands' },
    steps: [],
    // The unbanded comparison drawn by sign, and the in-band reading drawn neutral.
    expectSelector: `${FILL_BAR_BANDS}:has(> [data-lab-fill-bar-band="unbanded"] .fab-fill-bar:not(.has-neutral-band) .fab-fill-bar-fill.is-positive) > [data-lab-fill-bar-band="within"] .fab-fill-bar.has-neutral-band .fab-fill-bar-fill.is-within-band`,
    expectContained: [
      ...FILL_BAR_BAND_KEYS.map((key) => ({
        container: FILL_BAR_BANDS,
        target: `${FILL_BAR_BAND(key)} .fab-fill-bar`,
      })),
      { container: '.window-content', target: FILL_BAR_BANDS },
    ],
    expectLayout: {
      controls: [
        // Each reading's ink: by sign with no band, neutral inside it, its edge included, and by
        // sign beyond it, on either track.
        {
          selector: FILL_BAR_BAND_FILL('unbanded'),
          styles: 'background-color: var(--fab-success-text)',
        },
        {
          selector: FILL_BAR_BAND_FILL('within'),
          styles: 'background-color: var(--fab-text-subtle)',
        },
        {
          selector: FILL_BAR_BAND_FILL('edge'),
          styles: 'background-color: var(--fab-text-subtle)',
        },
        {
          selector: FILL_BAR_BAND_FILL('beyond'),
          styles: 'background-color: var(--fab-success-text)',
        },
        {
          selector: FILL_BAR_BAND_FILL('below'),
          styles: 'background-color: var(--fab-danger-text)',
        },
        {
          selector: FILL_BAR_BAND_FILL('thin-unbanded'),
          styles: 'height: 4px; background-color: var(--fab-success-text)',
        },
        {
          selector: FILL_BAR_BAND_FILL('thin-within'),
          styles: 'height: 4px; background-color: var(--fab-text-subtle)',
        },
        {
          selector: FILL_BAR_BAND_FILL('thin-beyond'),
          styles: 'height: 4px; background-color: var(--fab-danger-text)',
        },
      ],
    },
    position: FILL_BAR_BANDS_WINDOW,
    kinds: ['manager', 'specimen'],
    // The palettes where the neutral ink reads weakest against the thin track.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `FillBar.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-field-specimen',
    label:
      'Specimen, mounted through the published seam — one field holding the companion’s own content in its content slot, after two steps that type into it: Moonlit tonic typed into the input, then the right arrow at its end, which keeps keyboard focus on it. Reading top to bottom: the caption Recipe name in the small upper-case kicker type, drawn by a published kicker inside the companion’s caption span, which the companion lays out as a flex box; the input across the column’s width holding Moonlit tonic, 38px tall at radius 9 on a --fab-bg-1 ground, its edge taken by the accent keyboard ring, 1px wide and inset over the edge; and the hint Shown on the recipe card in the muted ink beneath it. The frame draws inside the manager window and is the evidence for it alone; that the inset ring outranks the field’s 2px ring in any window is asserted on the order of the sheet’s rules',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own content in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-field' },
    steps: [
      { selector: FIELD_INPUT, fill: 'Moonlit tonic' },
      { selector: FIELD_INPUT, press: 'ArrowRight' },
    ],
    // The value the companion recorded, which exists only after the edit, with focus on its input.
    expectSelector: `${FIELD_GROUND} > [data-lab-field="name"][data-lab-value="Moonlit tonic"] .fabricate-field input:focus`,
    expectCenterHit: FIELD_INPUT,
    expectContained: [
      { container: FIELD_GROUND, target: `${FIELD_SECTION} .fabricate-field` },
      { container: '.window-content', target: FIELD_GROUND },
    ],
    expectLayout: {
      controls: [
        // The caption span's flex box and its kicker type, the text input's chrome, and its inset
        // keyboard ring; the ring's colour is read off the sheet, because a probe inside a void
        // `<input>` resolves no `var()`.
        { selector: FIELD_CAPTION, styles: 'display: flex' },
        { selector: `${FIELD_SECTION} .fab-kicker`, styles: 'font-size: 8.5px' },
        { selector: FIELD_INPUT, styles: 'height: 38px; border-radius: 9px' },
        {
          selector: `${FIELD_INPUT}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 1px; outline-offset: -1px',
        },
      ],
    },
    position: FIELD_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Field.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-field-forms-specimen',
    label:
      'Specimen, mounted through the published seam — seven fields at the forms Field publishes, in a 320px column on the --fab-bg-1 ground, each a caption over the companion’s own input. Reading top to bottom: Activity name, a 34px input at radius 9 holding Moonlit Glade in the serif face; Check formula, a 30px input at radius 7 holding 1d20 + 4 in the mono face; Uses, a 28px number input at radius 7 holding 3 in the mono face with no step buttons beside it; Threshold, a 34px number input at radius 9 holding 1250 centred in the control, with no step buttons; Tag, a 26px input at radius 7 holding Iron in the column’s face; Standing, a 30px read-only input at radius 7 holding Honoured with a dashed edge on no fill; and Bonus, a 30px input at radius 7 holding 1d20 + on the translucent danger fill, holding keyboard focus after one step that presses the right arrow in it, so the 1px accent ring is drawn inset over its danger edge, with the message Finish the formula beneath it in the danger text ink after a decorative warning glyph. The frame draws inside the manager window and is the evidence for it alone; the error state’s colours, the focus ring at each rung, the step buttons’ absence, the alignment’s drawn position, right to left included, and the read-only face’s focus, typing, announcement, selection and forced-colours edge are the rendered suites’',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own content in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-field-forms' },
    steps: [{ selector: FIELD_FORM_INPUT('bonus'), press: 'ArrowRight' }],
    // Every section's input the fixture's effect drew, the error one described by its message and focused.
    expectSelector: `${FIELD_FORMS}:has(> [data-lab-field-form="name"] .fabricate-field.is-size-34.is-face-serif input):has(> [data-lab-field-form="uses"] .fabricate-field.is-type-number input[type="number"]):has(> [data-lab-field-form="threshold"] .fabricate-field.is-align-center input[type="number"]):has(> [data-lab-field-form="tag"] .fabricate-field.is-size-26 input):has(> [data-lab-field-form="standing"] .fabricate-field.is-readonly input[readonly]) > [data-lab-field-form="bonus"] .fabricate-field.is-invalid input[aria-invalid="true"][aria-describedby]:focus`,
    expectContained: [
      ...FIELD_FORM_RUNGS.map(([key]) => ({
        container: FIELD_FORMS,
        target: FIELD_FORM_INPUT(key),
      })),
      { container: '.window-content', target: FIELD_FORMS },
    ],
    expectLayout: {
      controls: [
        // Each section's input at its rung and corner, the number input's want of step buttons, and the ring.
        ...FIELD_FORM_RUNGS.map(([key, height, corner]) => ({
          selector: FIELD_FORM_INPUT(key),
          styles: `height: ${height}px; border-radius: ${corner}px`,
        })),
        { selector: FIELD_FORM_INPUT('uses'), styles: 'appearance: textfield' },
        // The figure field's centred number, on a number input with no step buttons.
        {
          selector: FIELD_FORM_INPUT('threshold'),
          styles: 'text-align: center; appearance: textfield',
        },
        // The read-only input's dashed edge on no fill.
        {
          selector: FIELD_FORM_INPUT('standing'),
          styles: 'border-top-style: dashed; background-color: rgba(0, 0, 0, 0)',
        },
        // The focused error input's inset ring, drawn over its danger edge.
        {
          selector: `${FIELD_FORM_INPUT('bonus')}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 1px; outline-offset: -1px',
        },
      ],
    },
    position: FIELD_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Field.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-well-specimen',
    label:
      'Specimen, mounted through the published seam — one card holding a well, as a companion groups its own content: the card’s heading Moonlit tonic, a published kicker, and beneath it a well on the --fab-bg-1 fill inside a 1px edge at radius 9 and 12px of padding, headed by its label Chosen reagents in the 8.5px upper-case kicker type, 8px above its content. Below the label, in the well’s normal flow, the companion’s one element lays out the line Moonpetal, silverleaf and ember salt and, 8px beneath it, a positive Ready chip. The frame draws inside the manager window and is the evidence for it alone; the well’s fill inside a Fabricate modal and its refusal outside a Fabricate window are the mounted suite’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own content in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-well' },
    steps: [],
    // The well the fixture's effect mounted in the card, named by its label, holding the chip
    // mounted in the companion's element.
    expectSelector: `${WELL_GROUND} .fabricate-card .fab-well[role="group"][aria-label="Chosen reagents"] [data-lab-well-content] .manager-chip`,
    expectContained: [
      { container: `${WELL_GROUND} .fabricate-card`, target: WELL },
      { container: WELL_GROUND, target: `${WELL_GROUND} .fabricate-card` },
      { container: '.window-content', target: WELL_GROUND },
    ],
    expectLayout: {
      controls: [
        // The well's box in normal flow, its kicker and the space below it, the private wrapper and
        // slot element that take no box, and the companion's own column that spaces its content.
        {
          selector: WELL,
          styles:
            'display: block; padding: 12px; border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-border); border-radius: 9px; background-color: var(--fab-bg-1)',
        },
        { selector: `${WELL} > .fab-well-label`, styles: 'margin-bottom: 8px' },
        { selector: `${WELL} > .fab-well-label .fab-kicker`, styles: 'font-size: 8.5px' },
        { selector: `${WELL} > div:not(.fab-well-label)`, styles: SLOT_BOX },
        { selector: `${WELL} > div:not(.fab-well-label) > div`, styles: SLOT_BOX },
        { selector: WELL_CONTENT, styles: 'display: flex; row-gap: 8px' },
      ],
    },
    position: WELL_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Well.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-card-tones-specimen',
    label:
      'Specimen, mounted through the published seam — seven cards 8px apart in a 320px column on the --fab-bg-1 ground, each headed as InspectorCard publishes: a 34px Medallion tile in the leading slot beside a serif 15px title over an 11px note, and a published 28px Manage button in the trailing slot at the far edge, above the body line Two crafters assigned. Reading top to bottom: the untoned baseline, Activity limits, on the --fab-bg-2 fill inside the --fab-border edge with its note in the muted ink; then Over the limit on the warning fill inside the warning edge, its Manage button holding keyboard focus after one right-arrow press in it, so the 2px accent ring is drawn beside the tone edge; Ready to finish on the success fill; Chosen route on the accent fill; Check due on the info fill, each toned note in the secondary ink and each tile in its tone, every 296px card keeping its Manage button on the title’s row; a 180px card, Past its deadline on the danger fill inside the danger edge, whose Manage button has dropped beneath its tile and title, at the far edge; and Standing rules, an untoned card holding an accent well, the on panel, with the line Catch up missed ticks: on. The frame draws inside the manager window and is the evidence for it alone; the second edge under forced colours, the head’s refusals and the slots kept across an update are the rendered and mounted suites’, and the contrast on the four grounds is the contrast measurement’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own controls in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-card-tones' },
    steps: [{ selector: CARD_TONE_PART('warning', '.fabricate-button'), press: 'ArrowRight' }],
    // Every section's card the fixture's effect drew, the warning card's button focused, and the well.
    expectSelector: `${CARD_TONES}:has(> [data-lab-card-tone="info"] .fabricate-card.is-tone-info .fab-card-leading .fab-medallion):has(> [data-lab-card-tone="narrow"] .fabricate-card.is-tone-danger .fab-card-trailing .fabricate-button):has(> [data-lab-card-tone="warning"] .fab-card-trailing .fabricate-button:focus) > [data-lab-card-tone="well"] .fabricate-card .fab-well.is-tone-accent`,
    expectContained: [
      ...['plain', ...CARD_TONE_KEYS, 'narrow', 'well'].map((key) => ({
        container: CARD_TONES,
        target: CARD_TONE(key),
      })),
      { container: '.window-content', target: CARD_TONES },
    ],
    expectLayout: {
      controls: [
        // The untoned card's fill and edge, its title's face and its note's muted ink; each tone's
        // fill, edge and the secondary note; the narrow card's danger fill and edge; the focused
        // button's ring; and the accent well.
        {
          selector: CARD_TONE('plain'),
          styles: 'background-color: var(--fab-bg-2); border-top-color: var(--fab-border)',
        },
        {
          selector: CARD_TONE_PART('plain', '.fab-card-title'),
          styles: 'font-size: 15px; font-weight: 600; color: var(--fab-text); margin-top: 0px',
        },
        {
          selector: CARD_TONE_PART('plain', '.fab-card-note'),
          styles: 'font-size: 11px; color: var(--fab-text-muted)',
        },
        ...CARD_TONE_KEYS.flatMap((tone) => [
          {
            selector: CARD_TONE(tone),
            styles: `background-color: var(--fab-${tone}-soft); border-top-color: var(--fab-${tone}-border)`,
          },
          {
            selector: CARD_TONE_PART(tone, '.fab-card-note'),
            styles: 'color: var(--fab-text-secondary)',
          },
        ]),
        {
          selector: CARD_TONE('narrow'),
          styles:
            'background-color: var(--fab-danger-soft); border-top-color: var(--fab-danger-border)',
        },
        {
          selector: `${CARD_TONE_PART('warning', '.fabricate-button')}:focus-visible`,
          styles: 'outline-style: solid; outline-width: 2px; outline-color: var(--fab-accent)',
        },
        {
          selector: `${CARD_TONE('well')} .fab-well`,
          styles:
            'background-color: var(--fab-accent-soft); border-top-color: var(--fab-accent-border)',
        },
      ],
    },
    position: CARD_TONES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `InspectorCard.svelte` and `Well.svelte` are broad signals, routed here by their overrides.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-callout-actions-specimen',
    label:
      'Specimen, mounted through the published seam — three standing notes and two notices 8px apart in a 320px column on the --fab-bg-1 ground. Reading top to bottom: Begin an activity, an accent note at actionsPlacement below, its sentence beside its glyph and beneath them, across the strip’s whole content box, a full-width primary Begin activity button; At your limit, the same at the warning tone in a 180px column, the button still full width under the wrapped sentence; Standing rules, a neutral note at the default inline placement, its Read button on the sentence’s row at the far edge; then two danger notices, Something went wrong over The Downtime Studio could not be drawn, the first mounted assertive as role alert and the second the polite status, drawn alike. The frame draws inside the manager window and is the evidence for it alone; the announcement role at each tone and across an update is the mounted suite’s, and the stacked geometry at 320 and 180px the rendered suite’s',
    // Beyond the smoke: a companion mounts each through `api.ui` and draws its own control in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-callout-actions' },
    steps: [],
    // Both stacked notes' buttons, the inline note's, and the alert beside the polite notice.
    expectSelector: `${CALLOUT_ACTIONS_GROUND}:has(> [data-lab-callout-action="cta"] .manager-callout.is-actions-below .fabricate-button.is-full-width):has(> [data-lab-callout-action="narrow"] .manager-callout.is-actions-below .fabricate-button.is-full-width):has(> [data-lab-callout-action="inline"] .manager-callout:not(.is-actions-below) .fabricate-button):has(> [data-lab-callout-action="status"] .fab-notice[role="status"]) > [data-lab-callout-action="fault"] .fab-notice[role="alert"]`,
    expectContained: [
      ...['cta', 'narrow', 'inline'].map((key) => ({
        container: CALLOUT_ACTIONS_GROUND,
        target: CALLOUT_ACTION(key, '.manager-callout'),
      })),
      ...['fault', 'status'].map((key) => ({
        container: CALLOUT_ACTIONS_GROUND,
        target: CALLOUT_ACTION(key, '.fab-notice'),
      })),
      { container: '.window-content', target: CALLOUT_ACTIONS_GROUND },
    ],
    expectLayout: {
      controls: [
        // Each stacked host's column, the inline host's row, and the two notices' one face.
        ...['cta', 'narrow'].map((key) => ({
          selector: CALLOUT_ACTION_HOST(key),
          styles: 'flex-direction: column; align-items: stretch',
        })),
        { selector: CALLOUT_ACTION_HOST('inline'), styles: 'flex-direction: row' },
        ...['fault', 'status'].map((key) => ({
          selector: CALLOUT_ACTION(key, '.fab-notice'),
          styles:
            'background-color: var(--fab-danger-soft); border-top-color: var(--fab-danger-border)',
        })),
      ],
    },
    position: CALLOUT_ACTIONS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Callout.svelte` and `Notice.svelte` are broad signals, routed here by their overrides.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-callout-specimen',
    label:
      'Specimen, mounted through the published seam — six standing notes, one per section and one per published tone, 8px apart on the fixture’s own --fab-bg-1 ground, each a strip that sets its tone’s glyph beside its body inside a 1px edge at radius 11 and 12px of padding. Reading top to bottom: a neutral rule drawn from its text alone, a paragraph with no role, its sentence in the muted ink on the --fab-surface-soft fill; an info note, a div with the note role, headed Three crafters online in the info ink above its sentence, on the info fill inside the info edge; an accent paragraph, its glyph in the accent ink on the accent fill inside the accent edge; a warning note headed Two reagents run short above a list of two glyph-led points 8px apart, the leads Moonpetal: and Ember salt: in the strong ink, its leading glyph in the warning ink on the warning fill; a success paragraph, its glyph in the success ink on the success fill inside the success edge; and a danger note whose sentence Deleting a system removes its recipes for every player sits beside its actions, a neutral published Read the rules button, on the danger fill. The frame draws inside the manager window and is the evidence for it alone; what a note draws under no Fabricate ancestor and for a tone outside its set is the mounted suite’s, and its contrast on the four grounds is the contrast measurement’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own control in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-callout' },
    steps: [],
    // Both roots the fixture's effect mounted, the accent and success paragraphs, the warning
    // note's two points, and the button mounted in the danger note's actions slot.
    expectSelector: `${CALLOUT_GROUND}:has(> [data-lab-callout="standing"] p.manager-callout:not([role])):has(> [data-lab-callout="accent"] p.manager-callout.is-accent):has(> [data-lab-callout="success"] p.manager-callout.is-success):has(> [data-lab-callout="warning"] div.manager-callout.is-warning[role="note"] [role="list"] > [role="listitem"] + [role="listitem"]) > [data-lab-callout="actions"] div.manager-callout.is-danger[role="note"] > .manager-callout-actions .fabricate-button`,
    expectContained: [
      ...['standing', 'info', 'accent', 'warning', 'success', 'actions'].map((key) => ({
        container: CALLOUT_GROUND,
        target: CALLOUT(key),
      })),
      { container: CALLOUT_ACTIONS, target: `${CALLOUT_ACTIONS} .fabricate-button` },
      { container: '.window-content', target: CALLOUT_GROUND },
    ],
    expectLayout: {
      controls: [
        // The paragraph root's strip, its own ink and fill; the info note's fill, edge and title
        // ink; the accent and success fills, edges and glyph inks; the warning note's fill, glyph
        // ink, its list's spacing and the first lead's ink; the danger fill; and the actions host
        // that spaces the slot, whose private wrapper and element take no box.
        {
          selector: CALLOUT('standing'),
          styles:
            'display: flex; padding: 12px; border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-border); border-radius: 11px; background-color: var(--fab-surface-soft); color: var(--fab-text-muted)',
        },
        {
          selector: CALLOUT('info'),
          styles:
            'background-color: var(--fab-info-soft); border-top-color: var(--fab-info-border)',
        },
        {
          selector: `${CALLOUT('info')} .manager-callout-title`,
          styles: 'color: var(--fab-info-text); font-weight: 600',
        },
        ...['accent', 'success'].flatMap((tone) => [
          {
            selector: CALLOUT(tone),
            styles: `background-color: var(--fab-${tone}-soft); border-top-color: var(--fab-${tone}-border)`,
          },
          { selector: `${CALLOUT(tone)} > i`, styles: `color: var(--fab-${tone}-text)` },
        ]),
        { selector: CALLOUT('warning'), styles: 'background-color: var(--fab-warning-soft)' },
        { selector: `${CALLOUT('warning')} > i`, styles: 'color: var(--fab-warning-text)' },
        {
          selector: `${CALLOUT('warning')} .manager-callout-items`,
          styles: 'display: grid; row-gap: 8px',
        },
        {
          selector: `${CALLOUT('warning')} .manager-callout-item:first-child .manager-callout-item-lead`,
          styles: 'color: var(--fab-text)',
        },
        { selector: CALLOUT('actions'), styles: 'background-color: var(--fab-danger-soft)' },
        {
          selector: CALLOUT_ACTIONS,
          styles: 'display: inline-flex; flex-shrink: 0; column-gap: 8px',
        },
        { selector: `${CALLOUT_ACTIONS} > span`, styles: SLOT_BOX },
        { selector: `${CALLOUT_ACTIONS} > span > span`, styles: SLOT_BOX },
      ],
    },
    position: CALLOUT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Callout.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-list-row-aside-specimen',
    label:
      'Specimen, mounted through the published seam — two list rows, 8px apart in a 320px column on the --fab-bg-2 ground, each with its aside content slot requested. Reading top to bottom: Moonpetal tincture, a whole-row button with its default box glyph and its Stage 2 of 3 detail, and beneath its mark, name and detail, on a line of its own across the row, the companion’s column of the line Due at dusk, Mira Voss tending over a published fill bar at 64; then Ember salt reserve, a read-only row with its quantity 3 and, on its own line beneath, the companion’s line Restocked by the caravan. Both rows take the tighter inset of a row with an aside, and each aside’s text is in the row’s muted ink and type. The frame draws inside the manager window and is the evidence for it alone; that a press on the aside presses the button is the rendered suite’s, and the slot’s detach, re-attach and stillness across an onOpen update are the mounted suite’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own content in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-list-rows' },
    steps: [],
    // Both rows the fixture's effect mounted, each aside holding the companion's element, the
    // button row's holding the bar mounted in it.
    expectSelector: `${LIST_ROW_GROUND}:has(> [data-lab-list-row="still"] .fabricate-list-row > .fabricate-list-row-aside [data-lab-list-row-aside]) > [data-lab-list-row="open"] .fabricate-list-row:has(> button.fabricate-list-row-open) > .fabricate-list-row-aside [data-lab-list-row-aside] .fab-fill-bar`,
    expectContained: [
      ...['open', 'still'].flatMap((key) => [
        { container: LIST_ROW(key), target: `${LIST_ROW_ASIDE(key)} [data-lab-list-row-aside]` },
        { container: LIST_ROW_GROUND, target: LIST_ROW(key) },
      ]),
      { container: '.window-content', target: LIST_ROW_GROUND },
    ],
    expectLayout: {
      controls: [
        // The aside's own line across the row, beneath the button's layer, the private wrapper
        // and slot element that take no box, and the row's ink its text takes.
        ...['open', 'still'].flatMap((key) => [
          {
            selector: LIST_ROW_ASIDE(key),
            styles:
              'position: relative; z-index: 0; flex-basis: 100%; color: var(--fab-text-muted)',
          },
          { selector: `${LIST_ROW_ASIDE(key)} > div`, styles: SLOT_BOX },
          { selector: `${LIST_ROW_ASIDE(key)} > div > div`, styles: SLOT_BOX },
        ]),
      ],
    },
    position: LIST_ROW_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ListRow.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-list-row-slots-specimen',
    label:
      'Specimen, mounted through the published seam — three list rows, 8px apart in a 320px column on the --fab-bg-2 ground, each with content slots requested. Reading top to bottom: Moonpetal tincture, a whole-row button with the Stage 2 of 3 detail, a published glyph medallion in place of its mark, a published Fresh chip after its name, the companion’s line Due at dusk, Mira Voss tending beneath, and at the row’s end beside the button a published pencil icon button; then Ember salt reserve, a read-only row with its quantity 3, a published Low stock chip after its name and the pencil icon button at its end; then Cinder salt reserve, a read-only row at the dense inset with the pencil icon button as a bare flex item after its name. The two rows with badges take the tighter inset of a selectable form and the bare row keeps the dense row’s. The frame draws inside the manager window and is the evidence for it alone; which element a point lands on is the rendered suite’s, and the slots’ move, detach and re-attach are the mounted suite’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own content in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-list-row-slots' },
    steps: [],
    // Each row's last mount: the medallion, chip and note of the button row, and an icon button
    // in each row's trailing slot, the bare row's a child of the root.
    expectSelector: `${SLOT_GROUND}:has(> [data-lab-list-row="open"] .fabricate-list-row-open .fab-medallion):has(> [data-lab-list-row="open"] .fabricate-list-row-trailing button):has(> [data-lab-list-row="still"] .fabricate-list-row-badges .manager-chip):has(> [data-lab-list-row="still"] .fabricate-list-row-trailing button):has(> [data-lab-list-row="bare"] .fabricate-list-row > span > span button)`,
    expectContained: [
      ...['open', 'still', 'bare'].map((key) => ({
        container: SLOT_ROW(key),
        target: `${SLOT_ROW(key)} button:not(.fabricate-list-row-open)`,
      })),
      {
        container: SLOT_ROW('open'),
        target: `${SLOT_HOST('open', 'meta')} [data-lab-list-row-meta]`,
      },
      ...['open', 'still', 'bare'].map((key) => ({
        container: SLOT_GROUND,
        target: SLOT_ROW(key),
      })),
      { container: '.window-content', target: SLOT_GROUND },
    ],
    expectLayout: {
      controls: [
        // The slot hosts the row lays out, each lifted above the button's overlay, and the private
        // wrapper and slot element that take no box.
        ...[
          ['open', 'leading'],
          ['open', 'badges'],
          ['open', 'meta'],
          ['open', 'trailing'],
          ['still', 'badges'],
          ['still', 'trailing'],
        ].flatMap(([key, slot]) => [
          { selector: `${SLOT_HOST(key, slot)} > span`, styles: SLOT_BOX },
          { selector: `${SLOT_HOST(key, slot)} > span > span`, styles: SLOT_BOX },
        ]),
        { selector: SLOT_HOST('open', 'trailing'), styles: 'position: relative; z-index: 2' },
        { selector: SLOT_HOST('still', 'trailing'), styles: 'position: relative; z-index: 2' },
        { selector: `${SLOT_ROW('bare')} > span:has(> span > ${BARE_TRAILING})`, styles: SLOT_BOX },
        { selector: `${SLOT_ROW('bare')} > span > span:has(> ${BARE_TRAILING})`, styles: SLOT_BOX },
      ],
    },
    position: SLOT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ListRow.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-list-row-forms-specimen',
    label:
      'Specimen, mounted through the published seam — list rows at the geometry and state ListRow publishes, in a 480px column on the --fab-bg-2 ground, 8px apart. Reading top to bottom: Mira Voss, a read-only dense row with a 26px glyph mark and its Contributor detail; Ember salt reserve, a whole-row button with a 28px mark and its quantity 3 at the selectable form’s tighter inset; Moonlit Glade, a whole-row button at the default density, its 30px mark at a 12px by 16px inset with an 11px corner; then a four-column board of read-only rows, each a 30px mark and the long name Forge a Pattern-Welded Blade of the Deep Seam cut to one line with an ellipsis, its Recipe detail held at the row’s end; and a four-column board of cards on the card ground at an 11px corner, each a 34px mark above the same name, cut to one line with an ellipsis, over its Forest detail; then three read-only stage rows 4px apart, Gather the ore plain with its Done detail, Quench the blade the current step on the active fill with an accent edge at the dense row’s own inset and its Now detail, and Temper the edge muted with a dashed edge and its Not yet reachable detail; and Ember salt reserve, a busy whole-row button whose mark is a spinner glyph, with its Claiming the reward detail. The frame draws inside the manager window and is the evidence for it alone; the row heights each rung sets, the card’s column and the face on each ground are the rendered suites’, and the keys’ update and removal, the busy press and the ARIA each state writes are the mounted suites’',
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-list-row-forms' },
    steps: [],
    // Every section's rows the fixture's effect mounted, the last board's fourth card, the current
    // stage and the busy reward's spinner among them.
    expectSelector: `${FORMS_GROUND}:has(> [data-lab-list-row-form="portrait"] .fabricate-list-row):has(> [data-lab-list-row-form="board"] > div:nth-child(4) .fabricate-list-row):has(> [data-lab-list-row-form="stages"] > div:nth-child(2) .fabricate-list-row.is-selected-face[aria-current="step"]):has(> [data-lab-list-row-form="reward"] .fabricate-list-row-open[aria-busy="true"] .fa-spinner) > [data-lab-list-row-form="cards"] > div:nth-child(4) .fabricate-list-row.is-card > .fabricate-list-row-open`,
    expectContained: [
      ...FORM_MARKS.map(([key]) => ({ container: FORMS_GROUND, target: FORM_ROW(key) })),
      ...[1, 2, 3].map((place) => ({ container: FORMS_GROUND, target: FORM_ROW('stages', place) })),
      { container: FORMS_GROUND, target: FORM_ROW('reward') },
      { container: '.window-content', target: FORMS_GROUND },
    ],
    expectLayout: {
      controls: [
        // Each section's mark at its rung, the default row's inset, the board's one-line name, the
        // card's column at its corner, the current stage's face at the dense inset and the busy cursor.
        ...FORM_MARKS.map(([key, size]) => ({
          selector: `${FORM_ROW(key)} .fab-medallion`,
          styles: `width: ${size}px; height: ${size}px`,
        })),
        {
          selector: FORM_ROW('default'),
          styles: 'padding-top: 12px; padding-left: 16px; border-top-left-radius: 11px',
        },
        {
          selector: `${FORM_ROW('board')} .fabricate-list-row-name`,
          styles: 'text-overflow: ellipsis; white-space: nowrap; overflow-x: hidden',
        },
        {
          selector: FORM_ROW('cards'),
          styles:
            'flex-direction: column; border-top-left-radius: 11px; background-color: var(--fab-bg-2)',
        },
        {
          selector: FORM_ROW('stages', 2),
          styles:
            'background-color: var(--fab-surface-active); border-top-color: var(--fab-accent-border); padding-top: 8px; padding-left: 12px',
        },
        {
          selector: `${FORM_ROW('reward')} > .fabricate-list-row-open`,
          styles: 'cursor: progress',
        },
      ],
    },
    position: FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ListRow.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-list-row-tones-specimen',
    label:
      'Specimen, mounted through the published seam — four list rows, 8px apart in a 360px column on the --fab-bg-2 ground. Reading top to bottom: Ember Court, a whole-row button with its Trusted detail and, at its end beside the button, three published 24px icon buttons 8px apart on one line, a minus, a plus and a trash; Signet of the Ember Court, a read-only row on the success wash and edge whose state word is a published positive Claimed chip after its name; Forge-warden’s writ, a read-only row on the danger wash and edge whose state word is its Turned down detail; and 50 gp, a whole-row button on the accent wash and edge with its Ready to claim detail and a published accent Claim button at its end. The frame draws inside the manager window and is the evidence for it alone; the gap at each density, the Tab order, each control’s name and a press between two controls are the rendered suite’s, the contrast of each ink on each wash is the contrast suite’s, and an unknown tone is the mounted suite’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and draws its own controls in it.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-list-row-tones' },
    steps: [],
    // The three icon buttons in the first row, the chip in the claimed row, and the claim button
    // on the accent row, each by the hook the fixture writes on its mount target.
    expectSelector: `${TONES_GROUND}:has(> ${TONE_FILL('controls', 'lower')} button):has(> ${TONE_FILL('controls', 'raise')} button):has(> ${TONE_FILL('controls', 'remove')} button):has(> ${TONE_FILL('claimed', 'claimed')} .manager-chip) > [data-lab-list-row-tone="offer"] .fabricate-list-row.is-accent [data-lab-list-row-fill="claim"] button`,
    expectContained: [
      ...['controls', 'claimed', 'declined', 'offer'].map((key) => ({
        container: TONES_GROUND,
        target: TONE_ROW(key),
      })),
      ...['lower', 'raise', 'remove'].map((hook) => ({
        container: TONE_ROW('controls'),
        target: `${TONES_GROUND} > ${TONE_FILL('controls', hook)} button`,
      })),
      { container: '.window-content', target: TONES_GROUND },
    ],
    expectLayout: {
      controls: [
        // The trailing host's gap and line, and each tint's wash and edge.
        {
          selector: `${TONE_ROW('controls')} > .fabricate-list-row-trailing`,
          styles: 'column-gap: 8px; flex-wrap: nowrap; position: relative; z-index: 2',
        },
        {
          selector: TONE_ROW('claimed'),
          styles:
            'background-color: var(--fab-success-soft); border-top-color: var(--fab-success-border)',
        },
        {
          selector: TONE_ROW('declined'),
          styles:
            'background-color: var(--fab-danger-soft); border-top-color: var(--fab-danger-border)',
        },
        {
          selector: TONE_ROW('offer'),
          styles:
            'background-color: var(--fab-accent-soft); border-top-color: var(--fab-accent-border); color: var(--fab-text-secondary)',
        },
      ],
    },
    position: TONES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ListRow.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-icon-buttons-specimen',
    label:
      'Specimen, mounted through the published seam — ten icon buttons in a 360px column on the window’s --fab-bg-1 ground, 8px apart, each a glyph alone beside a caption the companion draws, after two steps: a click on the last, the Batch notes disclosure, whose callback passed aria-expanded true in its own update and showed the companion’s notes line Quench each ingot before the next pour beneath it, the pointer still resting on that button’s raised tile; and Tab from the danger button, which put keyboard focus on the ghost-danger Remove Ember salt, so it carries the accent keyboard ring, 2px wide with 2px of ground between ring and face, on its danger fill and ink. Reading top to bottom: a neutral pen on its 34px bordered face; a primary check in the success ink and edge; a ghost ellipsis 28px tall with no edge or fill; a danger trash in the danger ink and edge; the focused ghost-danger xmark; a second ghost-danger xmark that nothing focuses, 28px square with no edge or fill and the subtle ink, as a ghost rests; an xmark at size 24 and one at size 26, each a square of that side; and a disabled arrow at 62% opacity. The lab’s stand-in for Foundry’s tooltip manager records the keyboard focus’s tooltip and draws none, so the frame shows no tooltip; the hover text each button writes and the tooltip’s opening and closing are the mounted suite’s',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each press.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-icon-buttons' },
    steps: [{ selector: ICON_BUTTON('expand') }, { selector: ICON_BUTTON('danger'), press: 'Tab' }],
    // The disclosure's expanded state and the notes it shows, which only the click produces, and
    // the tooltip the keyboard focus opened through the facade on the ghost-danger button.
    expectSelector: `${ICON_BUTTONS}:has(> [data-lab-icon-button="expand"] button[aria-expanded="true"]):has(> [data-lab-icon-notes]:not([hidden])) > [data-lab-icon-button="ghost-danger"] button[aria-describedby="tooltip"]:focus-visible`,
    expectCenterHit: ICON_BUTTON('expand'),
    expectContained: [
      ...ICON_BUTTON_KEYS.map((key) => ({ container: ICON_BUTTONS, target: ICON_ROW(key) })),
      { container: ICON_BUTTONS, target: ICON_NOTES },
      { container: '.window-content', target: ICON_BUTTONS },
    ],
    expectLayout: {
      controls: [
        // Each role's face and each rung's square at rest, the disabled face, the focused
        // ghost-danger's ring and face, and the pressed disclosure under the pointer.
        {
          selector: ICON_BUTTON('neutral'),
          styles:
            'width: 34px; height: 34px; border-top-color: var(--fab-border); background-color: var(--fab-surface-soft)',
        },
        {
          selector: ICON_BUTTON('primary'),
          styles: 'color: var(--fab-success-text); border-top-color: var(--fab-success-border)',
        },
        {
          selector: ICON_BUTTON('ghost'),
          styles:
            'height: 28px; border-top-color: rgba(0, 0, 0, 0); background-color: rgba(0, 0, 0, 0)',
        },
        {
          selector: ICON_BUTTON('danger'),
          styles: 'color: var(--fab-danger-text); border-top-color: var(--fab-danger-border)',
        },
        // `:focus-visible` alone says focus, not a ring.
        {
          selector: `${ICON_BUTTON('ghost-danger')}:focus-visible`,
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent); color: var(--fab-danger-text); background-color: var(--fab-danger-soft)',
        },
        // The role at rest, which the focused row above cannot show: no edge, no fill, the subtle ink.
        {
          selector: ICON_BUTTON('ghost-danger-rest'),
          styles:
            'width: 28px; height: 28px; color: var(--fab-text-subtle); border-top-color: rgba(0, 0, 0, 0); background-color: rgba(0, 0, 0, 0)',
        },
        { selector: ICON_BUTTON('size-24'), styles: 'width: 24px; height: 24px' },
        { selector: ICON_BUTTON('size-26'), styles: 'width: 26px; height: 26px' },
        { selector: ICON_BUTTON('disabled'), styles: 'opacity: 0.62' },
        // Still under the pointer; the lab emulates reduced motion, so the read is not mid-fade.
        {
          selector: ICON_BUTTON('expand'),
          styles: 'background-color: var(--fab-surface-raised)',
        },
      ],
    },
    position: ICON_BUTTONS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `IconButton.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-button-forms-specimen',
    label:
      'Specimen, mounted through the published seam — eleven controls in a 360px column on the window’s --fab-bg-1 ground, 8px apart, each beside a caption the companion draws, after two steps: a click on the pressed ghost Show the reward, the pointer still resting on it, and Tab from the pressed +7 button, which put keyboard focus on Rewind, so it carries the accent keyboard ring, 2px wide with 2px of ground between ring and face. Reading top to bottom: the neutral button Add tier at the 24px rung with a 6px corner, the neutral button Claim at the 26px rung with a 7px corner, each keeping the default rung’s inline padding; the neutral icon button Dismiss the entry, an xmark on a 20px square, and Credit a day to Mira, a plus on a 22px square, each at a 6px corner; Roll Wits in the info role, its info ink on the soft info fill inside the info edge; +7, pressed, a solid accent tile in the ink drawn on it; the focused Rewind; +7 again, not pressed, on the neutral face; the pressed ghost under the pointer, its tile in the accent’s hover colour; the pressed toggle disabled, its tile kept under the disabled dimming; and a stepper at 3 whose minus and plus carry tooltips. The lab’s stand-in for Foundry’s tooltip manager records the keyboard focus’s tooltip and draws none, so the frame shows no tooltip; the frame cannot show the 24px pointer target the two icon buttons reach past their box, which the rendered suite measures, nor the names, aria-pressed and hover text, which the mounted suites read',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of each press.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-button-forms' },
    steps: [
      { selector: BUTTON_FORM_CONTROL('pressed-ghost') },
      { selector: BUTTON_FORM_CONTROL('pressed'), press: 'Tab' },
    ],
    // The stepper mounted last, the pressed toggle's state, and the tooltip the keyboard focus
    // opened through the facade on the Rewind button.
    expectSelector: `${BUTTON_FORMS}:has(> [data-lab-button-form="stepper"] [data-stepper-increment][data-tooltip-text]):has(> [data-lab-button-form="pressed"] button[aria-pressed="true"]) > [data-lab-button-form="tooltip"] button[aria-describedby="tooltip"]:focus-visible`,
    expectContained: [
      ...BUTTON_FORM_KEYS.map((key) => ({ container: BUTTON_FORMS, target: BUTTON_FORM(key) })),
      { container: '.window-content', target: BUTTON_FORMS },
    ],
    expectLayout: {
      controls: [
        // Each rung's box and corner, and the default inline padding the button rungs keep.
        {
          selector: BUTTON_FORM_CONTROL('button-24'),
          styles: 'height: 24px; border-top-left-radius: 6px; padding-left: 12px',
        },
        {
          selector: BUTTON_FORM_CONTROL('button-26'),
          styles: 'height: 26px; border-top-left-radius: 7px; padding-left: 12px',
        },
        {
          selector: BUTTON_FORM_CONTROL('icon-20'),
          styles: 'width: 20px; height: 20px; border-top-left-radius: 6px',
        },
        {
          selector: BUTTON_FORM_CONTROL('icon-22'),
          styles: 'width: 22px; height: 22px; border-top-left-radius: 6px',
        },
        // The info face, the pressed face at rest, beside its unpressed self, under the pointer on
        // a ghost and disabled, and the focused hint button's ring.
        { selector: BUTTON_FORM_CONTROL('info'), styles: INFO_FACE },
        { selector: BUTTON_FORM_CONTROL('pressed'), styles: PRESSED_FACE },
        { selector: BUTTON_FORM_CONTROL('unpressed'), styles: NEUTRAL_FACE },
        // Still under the pointer; the lab emulates reduced motion, so the read is not mid-fade.
        { selector: BUTTON_FORM_CONTROL('pressed-ghost'), styles: PRESSED_HOVER_FACE },
        { selector: BUTTON_FORM_CONTROL('pressed-disabled'), styles: PRESSED_DISABLED_FACE },
        {
          selector: `${BUTTON_FORM_CONTROL('tooltip')}:focus-visible`,
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent)',
        },
      ],
    },
    position: BUTTON_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Button.svelte`, `IconButton.svelte` and `Stepper.svelte` are broad signals, each routed
    // here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-tabs-specimen',
    label:
      'Specimen, mounted through the published seam — one tab strip of three tabs, Inputs with a flask glyph and a count of 2, named Inputs, 2, Outputs with a box glyph and a count of 2, named Outputs, 2, and Notes with neither, across a 360px column on the window’s --fab-bg-1 ground, above the one tabpanel the companion draws, after one step: ArrowRight pressed on the selected Inputs, which moved keyboard focus to Outputs and then called onSelect, whose update drew Outputs selected and showed its panel, One iron ingot, and slag. So Outputs is drawn in the accent ink at weight 600 over its 2px accent underline and carries the accent keyboard ring, 2px wide with 2px of ground between ring and tab, and Inputs in the muted ink at weight 500 with no underline, 46px tall over the strip’s 1px rule, each count a bare mono numeral in the muted ink at 10.5px after its label, on the selected tab as on the other',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each selection.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tabs' },
    steps: [{ selector: INPUTS_TAB, press: 'ArrowRight' }],
    // The reached tab selected by the companion's own update, its panel shown, and keyboard focus
    // on it, which only the ArrowRight and the update it led to produce.
    expectSelector: `${TABS_GROUND}:has(> [data-lab-tabs-panel][aria-labelledby="lab-reagents-tab-outputs"])${OUTPUTS_TAB.slice(TABS_GROUND.length)}[id="lab-reagents-tab-outputs"][aria-selected="true"][tabindex="0"]:focus-visible`,
    expectCenterHit: OUTPUTS_TAB,
    expectContained: [
      { container: TABS_GROUND, target: TABS_TARGET },
      { container: TABS_GROUND, target: TABS_PANEL },
      { container: '.window-content', target: TABS_GROUND },
    ],
    expectLayout: {
      controls: [
        // The focused, selected tab's ring, ink and underline, the unselected tab at rest, the
        // selected tab's count in the muted ink, and the strip's rule.
        {
          selector: `${OUTPUTS_TAB}:focus-visible`,
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent); color: var(--fab-accent); border-bottom-color: var(--fab-accent); font-weight: 600',
        },
        {
          selector: INPUTS_TAB,
          styles:
            'height: 46px; color: var(--fab-text-muted); border-bottom-color: rgba(0, 0, 0, 0); font-weight: 500',
        },
        {
          selector: `${OUTPUTS_TAB} > .manager-editor-tab-count`,
          styles: 'color: var(--fab-text-muted); font-size: 10.5px; font-weight: 500',
        },
        {
          selector: TABLIST,
          styles:
            'display: flex; border-bottom-style: solid; border-bottom-width: 1px; border-bottom-color: var(--fab-border)',
        },
      ],
    },
    position: TABS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `EditorTabs.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-tabs-fill-specimen',
    label:
      'Specimen, mounted through the published seam — two tab strips mounted with fill on a 480px column of the window’s --fab-bg-1 ground, each tab taking an equal share of its strip. The wide strip, the whole column, holds Characters with a count of 4, Group projects, selected, with a count of 2, and History, each a third of the strip with its label centred and read in full. The narrow strip, 240px of the column, holds Party, Group projects, selected, with a count of 3, and Log, again a third each, and Group projects is wider than its share, so its label is cut with an ellipsis and carries its full words as a title while its count keeps its 10.5px size and Party and Log read in full. Every tab is 46px tall over the strip’s 1px rule, and the selected one is in the accent ink over its 2px accent underline. The frame cannot show the title text, which the mounted suites read',
    // Beyond the smoke: a companion mounts it through `api.ui` with `fill`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tabs-fill' },
    steps: [],
    // The narrow strip's cut label, which only a filled strip writes: its title.
    expectSelector: `${TABS_FILL_TARGET('narrow')} > [role="tablist"].is-fill > [role="tab"] > span[title]`,
    expectContained: [
      ...['wide', 'narrow'].map((key) => ({
        container: TABS_FILL_GROUND,
        target: TABS_FILL_TARGET(key),
      })),
      { container: '.window-content', target: TABS_FILL_GROUND },
    ],
    position: TABS_FILL_WINDOW,
    kinds: ['manager', 'specimen'],
    // `EditorTabs.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-segmented-specimen',
    label:
      'Specimen, mounted through the published seam — two segmented controls, each on its own 360px column of the --fab-bg-1 ground: an ingredient filter of All, Owned with a check glyph and Missing with a cross glyph at the default density, and a page size of 10, 25, 50 and 100 at the inline density sharing its whole width, 25 selected and 100 dimmed as disabled, after one step: ArrowRight pressed on the checked All radio, which the platform moved to the next enabled radio, Owned, and checked, so Fabricate called onChange, whose update drew Owned selected. So the Owned segment is the raised selected tile in the primary ink at weight 600 and carries the accent keyboard ring, 2px wide with 2px of ground between ring and segment, and All is drawn at rest',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each choice.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-segmented' },
    steps: [{ selector: filterRadio('all'), press: 'ArrowRight' }],
    // The reached segment selected by the companion's own update, its radio checked and
    // keyboard-focused, under the fixture's echo of the value, which only `onChange` writes.
    expectSelector:
      '[data-lab-segmented-chosen="owned"] [data-lab-segmented="filter"] label.is-active:has(> input[value="owned"]:checked:focus-visible)',
    expectCenterHit: filterSegment('owned'),
    expectContained: [
      { container: SEGMENTED_GROUND, target: SEGMENTED_TARGET },
      { container: '.window-content', target: SEGMENTED_GROUND },
    ],
    expectLayout: {
      controls: [
        // The reached segment's ring, ink and weight, each a value its scoped rules declare.
        {
          selector: filterSegment('owned'),
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent); color: var(--fab-text); font-weight: 600',
        },
      ],
    },
    position: SEGMENTED_WINDOW,
    kinds: ['manager', 'specimen'],
    // `SegmentedControl.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-segmented-forms-specimen',
    label:
      "Specimen, mounted through the published seam — six segmented controls in a 400px column on the window's --fab-bg-1 ground, 8px apart, each beside a caption the companion draws. Reading top to bottom: a reward choice of Oak staff, Ash bow and Yew charm on the panel surface, its track filled --fab-bg-0, one step below the ground, whose Oak staff and Yew charm radios are named by their ariaLabel, after one step: ArrowRight pressed on the checked Oak staff radio, so the companion's update drew Ash bow selected, the raised tile in the primary ink at weight 600 with the accent keyboard ring 2px wide and 2px clear; then Characters and Party at the compact density in the accent tone, on the panel surface and, below it for comparison, on its own --fab-bg-1 track, Characters solid accent in each; then At least, Exactly and a dimmed disabled At most at the compact density in the info tone at size 34, a 34px track where the compact one is 36, At least solid info; then All and Mine at the inline density on the panel surface, All selected; then All, Mine and Shared at the default density at size 34 on the panel surface, a 34px track filled --fab-bg-0, All selected. The frame cannot show the radios' names, which the rendered suite reads from Chromium's accessibility tree",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-segmented-forms' },
    steps: [
      {
        selector: `${SEGMENTED_FORM_TRACK('panel-names')} input[value="oak"]`,
        press: 'ArrowRight',
      },
    ],
    // The reached segment selected by the companion's own update, keyboard-focused, under the
    // fixture's echo of the value, which only `onChange` writes.
    expectSelector: `${SEGMENTED_FORMS} > [data-lab-segmented-form="panel-names"][data-lab-segmented-form-chosen="ash"] label.is-active:has(> input[value="ash"]:checked:focus-visible)`,
    expectContained: [
      ...SEGMENTED_FORM_KEYS.map((key) => ({
        container: SEGMENTED_FORMS,
        target: SEGMENTED_FORM(key),
      })),
      { container: '.window-content', target: SEGMENTED_FORMS },
    ],
    expectLayout: {
      controls: [
        // The panel track's fill, beside its own-surface twin's, and the stated rung's height.
        {
          selector: SEGMENTED_FORM_TRACK('panel-compact'),
          styles: 'height: 36px; background-color: var(--fab-bg-0)',
        },
        {
          selector: SEGMENTED_FORM_TRACK('own-compact'),
          styles: 'height: 36px; background-color: var(--fab-bg-1)',
        },
        { selector: SEGMENTED_FORM_TRACK('sized-compact'), styles: 'height: 34px' },
        {
          selector: SEGMENTED_FORM_TRACK('panel-inline'),
          styles: 'height: 30px; background-color: var(--fab-bg-0)',
        },
        {
          selector: SEGMENTED_FORM_TRACK('sized-panel-default'),
          styles: 'height: 34px; background-color: var(--fab-bg-0)',
        },
        // The keyboard-reached segment's ring, ink and weight on the panel track.
        {
          selector: SEGMENTED_FORM_SEGMENT('panel-names', 'ash'),
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent); color: var(--fab-text); font-weight: 600',
        },
      ],
    },
    position: SEGMENTED_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `SegmentedControl.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-chip-forms-specimen',
    label:
      "Specimen, mounted through the published seam — twelve chips in a 360px column on the window's --fab-bg-1 ground, 6px apart, each beside a caption the companion draws. Reading top to bottom: the icon-only chip, a glyph alone on a 20px square named by its ariaLabel, under the positive tone with a check, the warning tone with a warning triangle, the info tone with a question mark, the neutral tone with a dash, the danger tone with a cross, the accent tone with a star and no tone with an hourglass, then the positive check on the 15px list square; a chip labelled 3 in the info tone, named 3 days waiting; a locked chip, a lock glyph beside Locked until the harvest, in the dashed emphasis, its edge dashed, then the icon-only lock dashed, then the same locked chip with no emphasis, its edge solid, for comparison. No chip takes focus. The frame cannot show the names or the hover tooltip each icon-only chip carries, which the mounted and rendered suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-chip-forms' },
    steps: [],
    expectSelector: `${CHIP_FORMS}:has(> [data-lab-chip-form="glyph-positive"] .manager-chip.is-icon-only) > [data-lab-chip-form="plain"] .manager-chip`,
    expectContained: [
      ...CHIP_FORM_KEYS.map((key) => ({ container: CHIP_FORMS, target: CHIP_FORM(key) })),
      { container: '.window-content', target: CHIP_FORMS },
    ],
    expectLayout: {
      controls: [
        // Each square's side, and the dashed edge beside its undashed twin.
        { selector: CHIP_FORM_CHIP('glyph-positive'), styles: 'width: 20px; height: 20px' },
        { selector: CHIP_FORM_CHIP('glyph-list'), styles: 'width: 15px; height: 15px' },
        { selector: CHIP_FORM_CHIP('dashed'), styles: 'border-top-style: dashed' },
        { selector: CHIP_FORM_CHIP('glyph-dashed'), styles: 'border-top-style: dashed' },
        { selector: CHIP_FORM_CHIP('plain'), styles: 'border-top-style: solid' },
      ],
    },
    position: CHIP_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Chip.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-companion-forms-specimen',
    label:
      "Specimen, mounted through the published seam — the published companion forms, in two 340px columns on a companion card's --fab-bg-2 ground, 8px apart, each 140px tile beside a caption the companion draws. Reading left to right and down: a progress tile, the label Progress over the mono figure 42% at the start layout, and 8px beneath them the box's content band holding a published thin FillBar, a 4px --fab-bg-3 track filled 42% in the accent, spanning the box's content width; the same tile complete, 100% in the success ink over a full success track; the default layout, the serif figure 3 of 5 centred over Stages done, its track 60% filled beneath; a danger tile, Missing over 2 with the note Two reagents short, its label in the secondary ink on the danger fill; and the progress tile without the slot, the baseline the band adds to. Then a quantity stepper at 3 at the dense size 26, 26px tall with no padding inside its edge, its minus and plus each filling a 24 by 24 cell and its input a 24px-tall one; and the same stepper at the default rung, 28px tall with 2px of padding round its 22px buttons; and at the toolbar size 34, 34px tall with the same padding, its input filling the 28px row between the same buttons, then filled across its 140px tile at the same 34px. Then a card's Advance action: in the ghost role, the baseline, its muted label on no fill; in the accent role, a forward-step glyph and its label in the accent text ink on no fill inside the accent edge, then twice more, then disabled in the disabled face and busy, dimmed in its own colours; in the urgent role, a bell glyph and the label on the solid accent tile, then twice more, then disabled and busy. Then a negative specimen, captioned so: an urgent Advance beside a pressed Show the reward toggle, which draw the same accent tile and which the contract forbids in one view. Last, icon pickers whose tints ember, mauve and slate colour the leaf glyph on their triggers, beside one untinted, its glyph in the accent. After two steps, a click on the second urgent Advance, the pointer still resting on it, its tile deepened to the accent's hover colour, and Tab from the dense stepper's input, so its plus carries the 2px accent ring straddling the button's edge inside the stepper's own. The frame cannot show that a screen reader reads each tile once with nothing for the bar, nor each step button's 24px pointer target, nor the forced-colours repaint, which the rendered suites read, hit-test and emulate",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-companion-forms' },
    steps: [
      { selector: COMPANION_FORM_PART('button-urgent-hover', 'button') },
      { selector: COMPANION_FORM_PART('stepper-dense', 'input'), press: 'Tab' },
    ],
    expectSelector: `${COMPANION_FORMS}:has(> [data-lab-companion-form="stat-progress"] .fab-stat-box-slot .fab-fill-bar.is-thin):has(> [data-lab-companion-form="hazard-pressed"] button[aria-pressed="true"]):has(> [data-lab-companion-form="stepper-dense"] [data-stepper-increment]:focus-visible) > [data-lab-companion-form="icon-plain"] .essence-icon-picker-preview`,
    expectContained: [
      ...COMPANION_FORM_KEYS.map((key) => ({
        container: COMPANION_FORMS,
        target: COMPANION_FORM(key),
      })),
      { container: '.window-content', target: COMPANION_FORMS },
    ],
    expectLayout: {
      controls: [
        ...COMPANION_FORM_FACES,
        // The focused plus's ring, and the urgent tile still under the pointer; the lab emulates
        // reduced motion, so the read is not mid-fade.
        {
          selector: COMPANION_FORM_PART('stepper-dense', '[data-stepper-increment]:focus-visible'),
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: -1px',
        },
        {
          selector: COMPANION_FORM_PART('button-urgent-hover', 'button'),
          styles:
            'border-top-color: var(--fab-accent-hover); background-color: var(--fab-accent-hover)',
        },
      ],
    },
    position: COMPANION_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // Judged on the palettes where the muted ink and two tints fall short on the danger fill.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `StatBox.svelte`, `Stepper.svelte`, `Button.svelte` and `IconPicker.svelte` are broad signals,
    // each routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-companion-forms-accent-focus',
    label:
      "Specimen, mounted through the published seam — the published companion forms, in two 340px columns on a companion card's --fab-bg-2 ground, 8px apart, each 140px tile beside a caption the companion draws. Reading left to right and down: a progress tile, the label Progress over the mono figure 42% at the start layout, and 8px beneath them the box's content band holding a published thin FillBar, a 4px --fab-bg-3 track filled 42% in the accent, spanning the box's content width; the same tile complete, 100% in the success ink over a full success track; the default layout, the serif figure 3 of 5 centred over Stages done, its track 60% filled beneath; a danger tile, Missing over 2 with the note Two reagents short, its label in the secondary ink on the danger fill; and the progress tile without the slot, the baseline the band adds to. Then a quantity stepper at 3 at the dense size 26, 26px tall with no padding inside its edge, its minus and plus each filling a 24 by 24 cell and its input a 24px-tall one; and the same stepper at the default rung, 28px tall with 2px of padding round its 22px buttons; and at the toolbar size 34, 34px tall with the same padding, its input filling the 28px row between the same buttons, then filled across its 140px tile at the same 34px. Then a card's Advance action: in the ghost role, the baseline, its muted label on no fill; in the accent role, a forward-step glyph and its label in the accent text ink on no fill inside the accent edge, then twice more, then disabled in the disabled face and busy, dimmed in its own colours; in the urgent role, a bell glyph and the label on the solid accent tile, then twice more, then disabled and busy. Then a negative specimen, captioned so: an urgent Advance beside a pressed Show the reward toggle, which draw the same accent tile and which the contract forbids in one view. Last, icon pickers whose tints ember, mauve and slate colour the leaf glyph on their triggers, beside one untinted, its glyph in the accent. After two steps, a click on the second accent Advance, the pointer still resting on it, filled in the soft accent, and Tab from the ghost Advance, so the first accent Advance carries the 2px accent keyboard ring 2px clear of its edge. The frame cannot show that a screen reader reads each tile once with nothing for the bar, nor each step button's 24px pointer target, nor the forced-colours repaint, which the rendered suites read, hit-test and emulate",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-companion-forms' },
    steps: [
      { selector: COMPANION_FORM_PART('button-accent-hover', 'button') },
      { selector: COMPANION_FORM_PART('button-ghost', 'button'), press: 'Tab' },
    ],
    expectSelector: `${COMPANION_FORMS}:has(> [data-lab-companion-form="stat-progress"] .fab-stat-box-slot .fab-fill-bar.is-thin):has(> [data-lab-companion-form="hazard-pressed"] button[aria-pressed="true"]):has(> [data-lab-companion-form="button-accent"] button:focus-visible) > [data-lab-companion-form="icon-plain"] .essence-icon-picker-preview`,
    expectContained: [
      ...COMPANION_FORM_KEYS.map((key) => ({
        container: COMPANION_FORMS,
        target: COMPANION_FORM(key),
      })),
      { container: '.window-content', target: COMPANION_FORMS },
    ],
    expectLayout: {
      controls: [
        ...COMPANION_FORM_FACES,
        // The accent verb under the pointer, and the first accent verb's keyboard ring.
        {
          selector: COMPANION_FORM_PART('button-accent-hover', 'button'),
          styles: 'border-top-color: var(--fab-accent); background-color: var(--fab-accent-soft)',
        },
        {
          selector: COMPANION_FORM_PART('button-accent', 'button:focus-visible'),
          styles: `${COMPANION_RING}; outline-color: var(--fab-accent)`,
        },
      ],
    },
    position: COMPANION_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // Judged on the palettes where the muted ink and two tints fall short on the danger fill.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `StatBox.svelte`, `Stepper.svelte`, `Button.svelte` and `IconPicker.svelte` are broad signals,
    // each routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-companion-forms-urgent-focus',
    label:
      "Specimen, mounted through the published seam — the published companion forms, in two 340px columns on a companion card's --fab-bg-2 ground, 8px apart, each 140px tile beside a caption the companion draws. Reading left to right and down: a progress tile, the label Progress over the mono figure 42% at the start layout, and 8px beneath them the box's content band holding a published thin FillBar, a 4px --fab-bg-3 track filled 42% in the accent, spanning the box's content width; the same tile complete, 100% in the success ink over a full success track; the default layout, the serif figure 3 of 5 centred over Stages done, its track 60% filled beneath; a danger tile, Missing over 2 with the note Two reagents short, its label in the secondary ink on the danger fill; and the progress tile without the slot, the baseline the band adds to. Then a quantity stepper at 3 at the dense size 26, 26px tall with no padding inside its edge, its minus and plus each filling a 24 by 24 cell and its input a 24px-tall one; and the same stepper at the default rung, 28px tall with 2px of padding round its 22px buttons; and at the toolbar size 34, 34px tall with the same padding, its input filling the 28px row between the same buttons, then filled across its 140px tile at the same 34px. Then a card's Advance action: in the ghost role, the baseline, its muted label on no fill; in the accent role, a forward-step glyph and its label in the accent text ink on no fill inside the accent edge, then twice more, then disabled in the disabled face and busy, dimmed in its own colours; in the urgent role, a bell glyph and the label on the solid accent tile, then twice more, then disabled and busy. Then a negative specimen, captioned so: an urgent Advance beside a pressed Show the reward toggle, which draw the same accent tile and which the contract forbids in one view. Last, icon pickers whose tints ember, mauve and slate colour the leaf glyph on their triggers, beside one untinted, its glyph in the accent. After one step, Tab from the busy accent Advance, so the first urgent Advance carries the 2px accent keyboard ring 2px clear of its tile, a strip of the card's ground between ring and tile. The frame cannot show that a screen reader reads each tile once with nothing for the bar, nor each step button's 24px pointer target, nor the forced-colours repaint, which the rendered suites read, hit-test and emulate",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-companion-forms' },
    steps: [{ selector: COMPANION_FORM_PART('button-accent-busy', 'button'), press: 'Tab' }],
    expectSelector: `${COMPANION_FORMS}:has(> [data-lab-companion-form="stat-progress"] .fab-stat-box-slot .fab-fill-bar.is-thin):has(> [data-lab-companion-form="hazard-pressed"] button[aria-pressed="true"]):has(> [data-lab-companion-form="button-urgent"] button:focus-visible) > [data-lab-companion-form="icon-plain"] .essence-icon-picker-preview`,
    expectContained: [
      ...COMPANION_FORM_KEYS.map((key) => ({
        container: COMPANION_FORMS,
        target: COMPANION_FORM(key),
      })),
      { container: '.window-content', target: COMPANION_FORMS },
    ],
    expectLayout: {
      controls: [
        ...COMPANION_FORM_FACES,
        // The urgent verb's keyboard ring, clear of its tile.
        {
          selector: COMPANION_FORM_PART('button-urgent', 'button:focus-visible'),
          styles: `${COMPANION_RING}; outline-color: var(--fab-accent)`,
        },
      ],
    },
    position: COMPANION_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // Judged on the palettes where the muted ink and two tints fall short on the danger fill.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `StatBox.svelte`, `Stepper.svelte`, `Button.svelte` and `IconPicker.svelte` are broad signals,
    // each routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-button-roles-specimen',
    label:
      "Specimen, mounted through the published seam — the published confirm role and the measured button roles on tinted fills, in two columns on a companion card's --fab-bg-2 ground, each button beside a caption the companion draws. The left column, rows 8px apart, an action bar: Review in the neutral role, the baseline; Save in the primary role, the solid success tile; Confirm the stage in the confirm role, a check glyph and its label in the success text ink on no fill inside the strong success edge, then once more, then disabled in the disabled face, and Confirming… busy, dimmed in its own colours. The right column, five tinted cards 8px apart, each its soft fill over the card's ground, info, accent, success, warning and danger, captioned with its fill and holding three verbs: Advance in the accent role, a forward-step glyph and the accent text label inside the accent edge on no fill, so the card's tint shows through; Advance in the urgent role, a bell glyph on the solid accent tile; and Confirm the stage in the confirm role. After one step, a click on the second confirm button, the pointer still resting on it, filled in the soft success fill inside the same edge. The frame cannot show the contrast ratios, which the rendered suite composites in all seven palettes, nor the forced-colours repaint, which it emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-button-roles' },
    steps: [{ selector: BUTTON_ROLE_CONTROL('confirm-hover') }],
    expectSelector: `${BUTTON_TINT('danger')} [data-lab-button-verb="confirm"] button.is-confirm-action`,
    expectContained: [
      ...BUTTON_ROLE_KEYS.map((key) => ({ container: BUTTON_ROLES, target: BUTTON_ROLE(key) })),
      ...BUTTON_ROLE_TINTS.map((tint) => ({ container: BUTTON_ROLES, target: BUTTON_TINT(tint) })),
      { container: '.window-content', target: BUTTON_ROLES },
    ],
    expectLayout: {
      controls: [
        ...BUTTON_ROLE_FACES,
        // Still under the pointer; the lab emulates reduced motion, so the read is not mid-fade.
        {
          selector: BUTTON_ROLE_CONTROL('confirm-hover'),
          styles:
            'border-top-color: var(--fab-success-strong); background-color: var(--fab-success-soft)',
        },
      ],
    },
    position: BUTTON_ROLES_WINDOW,
    kinds: ['manager', 'specimen'],
    // Judged on the palettes where the success ink and the danger and muted labels read weakest.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `Button.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-button-roles-confirm-focus',
    label:
      "Specimen, mounted through the published seam — the published confirm role and the measured button roles on tinted fills, in two columns on a companion card's --fab-bg-2 ground, each button beside a caption the companion draws. The left column, rows 8px apart, an action bar: Review in the neutral role, the baseline; Save in the primary role, the solid success tile; Confirm the stage in the confirm role, a check glyph and its label in the success text ink on no fill inside the strong success edge, then once more, then disabled in the disabled face, and Confirming… busy, dimmed in its own colours. The right column, five tinted cards 8px apart, each its soft fill over the card's ground, info, accent, success, warning and danger, captioned with its fill and holding three verbs: Advance in the accent role, a forward-step glyph and the accent text label inside the accent edge on no fill, so the card's tint shows through; Advance in the urgent role, a bell glyph on the solid accent tile; and Confirm the stage in the confirm role. After one step, Tab from Save, so the first confirm button carries the 2px accent keyboard ring 2px clear of its success edge, a strip of the card's ground between ring and edge. The frame cannot show the contrast ratios, which the rendered suite composites in all seven palettes, nor the forced-colours repaint, which it emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-button-roles' },
    steps: [{ selector: BUTTON_ROLE_CONTROL('primary'), press: 'Tab' }],
    expectSelector: `${BUTTON_ROLES}:has([data-lab-button-tint="danger"] [data-lab-button-verb="confirm"] button) [data-lab-button-role="confirm"] button:focus-visible`,
    expectContained: [
      ...BUTTON_ROLE_KEYS.map((key) => ({ container: BUTTON_ROLES, target: BUTTON_ROLE(key) })),
      ...BUTTON_ROLE_TINTS.map((tint) => ({ container: BUTTON_ROLES, target: BUTTON_TINT(tint) })),
      { container: '.window-content', target: BUTTON_ROLES },
    ],
    expectLayout: {
      controls: [
        ...BUTTON_ROLE_FACES,
        {
          selector: `${BUTTON_ROLE_CONTROL('confirm')}:focus-visible`,
          styles: `${COMPANION_RING}; outline-color: var(--fab-accent)`,
        },
      ],
    },
    position: BUTTON_ROLES_WINDOW,
    kinds: ['manager', 'specimen'],
    // Judged on the palettes where the success ink and the danger and muted labels read weakest.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `Button.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-selection-checkbox-specimen',
    label:
      "Specimen, mounted through the published seam — selection checkboxes in two columns, each beside a caption the companion draws at the right. The left column, 400px on the window's --fab-bg-1 ground, 6px apart: Advance by the elapsed time unticked, a 20px box outlined in --fab-control-outline; Award the recipe’s ingredients first ticked, the box filled accent with a tick; Spend the stage’s requirements indeterminate, the box edged accent on its soft fill with a dash; Spent at the compact 16px box unticked, ticked and indeterminate, the empty one drawn on the ground with no fill; Spent at the comfortable 22px box unticked and ticked; Advance to step disabled, unticked, ticked and indeterminate, each box at half opacity and the label in the muted ink; Spent, which the first step ticked from the keyboard with Space through the companion's own update; Advance by the elapsed time unticked, which the second step reached with Tab, the accent ring 2px wide and 2px clear of its empty box; a long label wrapping to three lines in a 200px target, the box centred on its first line; the box alone, ticked, named Select Iron ore; and as a baseline Fabricate's own boxes mounted directly, a decorative compact box ticked and empty as the world catalogue's bulk systems rows draw it, and an unlabelled default box ticked. The right column, 220px on --fab-bg-2: Advance by unticked, Spent compact unticked, Advance by ticked and indeterminate. The frame cannot show the names or the checked and mixed states the accessibility tree reports, which the rendered suite reads",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-selection-checkbox' },
    steps: [
      { selector: `${CHECKBOX_ROW('pressed')} input`, press: 'Space' },
      { selector: `${CHECKBOX_ROW('pressed')} input`, press: 'Tab' },
    ],
    // The pressed box ticked by the companion's own update, under the fixture's echo of the state,
    // which only `onChange` writes, and the next box, unticked, holding keyboard focus.
    expectSelector: `${CHECKBOXES}:has(> [data-lab-selection-checkbox="pressed"][data-lab-selection-checkbox-checked="true"] .fab-selection-check.is-checked) > [data-lab-selection-checkbox="focused"] .fab-selection-checkbox:has(> input:not(:checked):focus-visible)`,
    expectContained: [
      ...CHECKBOX_KEYS.map((key) => ({
        container: CHECKBOX_GROUND(key),
        target: CHECKBOX_ROW(key),
      })),
      { container: '.window-content', target: CHECKBOXES },
      { container: '.window-content', target: DEEP_CHECKBOXES },
    ],
    expectLayout: {
      controls: [
        // Each box's side and empty edge, the ticked fill, the ring on an empty box, the dimmed
        // disabled box, the two label inks and the second ground.
        {
          selector: CHECKBOX_BOX('unchecked'),
          styles:
            'width: 20px; height: 20px; border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-control-outline)',
        },
        {
          selector: CHECKBOX_BOX('compact-off'),
          styles:
            'width: 16px; height: 16px; border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-control-outline)',
        },
        { selector: CHECKBOX_BOX('checked'), styles: 'background-color: var(--fab-accent)' },
        { selector: CHECKBOX_BOX('comfortable-off'), styles: 'width: 22px; height: 22px' },
        {
          selector: CHECKBOX_BOX('focused'),
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent)',
        },
        { selector: CHECKBOX_BOX('disabled-on'), styles: 'opacity: 0.5' },
        { selector: CHECKBOX_LABEL('unchecked'), styles: 'color: var(--fab-text-secondary)' },
        { selector: CHECKBOX_LABEL('disabled-off'), styles: 'color: var(--fab-text-muted)' },
        { selector: DEEP_CHECKBOXES, styles: 'background-color: var(--fab-bg-2)' },
        {
          selector: CHECKBOX_BOX('deep-compact-off'),
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-control-outline)',
        },
      ],
    },
    position: CHECKBOXES_WINDOW,
    kinds: ['manager', 'specimen'],
    // A checkbox's edge and fill against the ground are judged on three more palettes, ironblood-
    // forge holding the measured minima.
    themeVariants: ['foundry-native', 'hearth-herb', 'ironblood-forge'],
    // `SelectionCheckbox.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-checkbox-rows-specimen',
    label:
      "Specimen, mounted through the published seam — eight objective rows in a 420px column on the window's --fab-bg-1 ground, 6px apart, each but the last a pressable button of the companion's own, 28px tall at radius 7 on --fab-bg-2, holding a decorative selection checkbox before its objective, the objective's text alone struck through while done so no line crosses the tick, after one step: a click on Quench the blade, whose companion update ticked its box. Reading top to bottom: Gather three iron ore done, a 20px box filled --fab-success inside its strong success edge with a dark tick; Smelt the ore into bars open, an empty box outlined in --fab-control-outline; Quench the blade, pressed to done, ticked in the success fill; Temper the edge done at the compact 16px box; Fit the hilt done at the comfortable 22px box; Sharpen the blade done in the default tone, its box filled accent; Polish the fittings mixed in the success tone, which keeps the accent dash on its soft fill; and as a baseline the labelled box Forge the blade, ticked in the success fill beside its label. The frame cannot show that each box is hidden from the accessibility tree while its row's button carries the name and pressed state, nor the forced-colours repaint, which the rendered suite reads and emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-checkbox-rows' },
    steps: [{ selector: OBJECTIVE_ROW('pressed') }],
    // The pressed row done by the companion's own update, its box ticked in the success face.
    expectSelector: `${OBJECTIVE_ROW('pressed')}[data-lab-checkbox-row-done="true"][aria-pressed="true"] .fab-selection-check.is-checked.is-success`,
    expectContained: [
      ...OBJECTIVE_KEYS.map((key) => ({ container: CHECKBOX_ROWS, target: OBJECTIVE_ROW(key) })),
      { container: '.window-content', target: CHECKBOX_ROWS },
    ],
    expectLayout: {
      controls: [
        // The success face's fill, edge and tick, the empty edge, the three rungs, the accent
        // tone and the mixed box's accent edge.
        {
          selector: OBJECTIVE_BOX('done'),
          styles:
            'width: 20px; height: 20px; background-color: var(--fab-success); border-top-color: var(--fab-success-strong); color: var(--fab-on-success)',
        },
        {
          selector: OBJECTIVE_BOX('open'),
          styles: 'border-top-color: var(--fab-control-outline)',
        },
        { selector: OBJECTIVE_BOX('pressed'), styles: 'background-color: var(--fab-success)' },
        { selector: OBJECTIVE_BOX('compact'), styles: 'width: 16px; height: 16px' },
        { selector: OBJECTIVE_BOX('comfortable'), styles: 'width: 22px; height: 22px' },
        { selector: OBJECTIVE_BOX('accent'), styles: 'background-color: var(--fab-accent)' },
        { selector: OBJECTIVE_BOX('mixed'), styles: 'border-top-color: var(--fab-accent)' },
        { selector: OBJECTIVE_BOX('labelled'), styles: 'background-color: var(--fab-success)' },
        // The row on its 28px band's 7px corner, and the strike on the done row's text alone.
        {
          selector: OBJECTIVE_ROW('done'),
          styles: 'height: 28px; border-top-left-radius: 7px',
        },
        { selector: OBJECTIVE_ROW('compact'), styles: 'height: 28px' },
        { selector: OBJECTIVE_TEXT('done'), styles: 'text-decoration-line: line-through' },
      ],
    },
    position: CHECKBOX_ROWS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `SelectionCheckbox.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-toggle-labels-specimen',
    label:
      "Specimen, mounted through the published seam — eight switches in a 420px column on the window's --fab-bg-1 ground, 6px apart, each beside a caption the companion draws at the right, after two steps: a click on the word Spent of the fifth switch, whose callback passed on true in its own update, so its track is filled accent with the knob at the far end; and Tab from that switch, which put keyboard focus on Advance by the elapsed time, so the accent ring, 2px wide and 2px clear, surrounds its track and its label together. Reading top to bottom: Required off, its label in the body ink beside a quiet track, whole and not cut to Re…; Hidden on, an accent track; Spent on, announced as a switch; Required again, named Required ingredients; the pressed Spent; the focused Advance by the elapsed time; Spend the stage’s requirements when the activity begins in a 160px target, wrapping onto several lines beside its track, every word drawn; and as a baseline the track alone, named Group by category, 38px wide. The frame cannot show that a click on the words is a click on the switch, nor the names and pressed or checked states the accessibility tree reports, nor the forced-colours repaint, which the rendered suite clicks, reads and emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-toggle-labels' },
    steps: [
      { selector: TOGGLE_LABEL_NAME('pressed') },
      { selector: TOGGLE_LABEL_BUTTON('pressed'), press: 'Tab' },
    ],
    // The pressed switch turned on by the companion's own update, under the fixture's echo of the
    // state, which only `onclick` writes, and the next switch, off, holding keyboard focus.
    expectSelector: `${TOGGLE_LABELS}:has(> [data-lab-toggle-label="pressed"][data-lab-toggle-label-on="true"] button.is-on[aria-pressed="true"]) > [data-lab-toggle-label="focused"] button.fabricate-toggle.is-off:focus-visible`,
    expectContained: [
      ...TOGGLE_LABEL_KEYS.map((key) => ({
        container: TOGGLE_LABELS,
        target: TOGGLE_LABEL_ROW(key),
      })),
      { container: '.window-content', target: TOGGLE_LABELS },
    ],
    expectLayout: {
      controls: [
        // The label's ink and the unclipped short label, the wrapping long one, the ring around
        // the labelled button and the track-only baseline's width.
        { selector: TOGGLE_LABEL_NAME('required'), styles: 'color: var(--fab-text)' },
        { selector: TOGGLE_LABEL_NAME('long'), styles: 'white-space: normal' },
        {
          selector: TOGGLE_LABEL_BUTTON('focused'),
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: 2px; outline-color: var(--fab-accent)',
        },
        { selector: TOGGLE_LABEL_BUTTON('track'), styles: 'width: 38px' },
      ],
    },
    position: TOGGLE_LABELS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `StatusToggle.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-toggle-card-tones-specimen',
    label:
      "Specimen, mounted through the published seam — six toggle cards in a 420px column on the window's --fab-bg-1 ground, 8px apart, each a published ToggleCard whose switch announces as a switch beside a glyph, a title and the second line The ingredient is used up as the stage starts, after one step: a click on the switch of the last card, whose callback passed on true in its own update, so its info tint and its filled track appear together. Reading top to bottom: Spend when this stage begins on in the neutral tone, the resting --fab-surface-soft fill and --fab-border edge with the accent track filled; Advance with world time on in the enabled tone, a --fab-success-soft fill inside a --fab-success-border edge, its glyph in --fab-success-text; Keep the recipe locked on in the locked tone, an --fab-accent-soft fill inside an --fab-accent-border edge; Let players see the reagents on in the info tone, an --fab-info-soft fill inside an --fab-info-border edge, its glyph in --fab-info-text; Advance with world time again, off in the enabled tone, which draws the resting face with a hollow track because a tone tints an on card only; and Show the yield to players, pressed to on in the info tone. Each toned card's second line takes --fab-text-secondary, and the neutral and the off cards' keep --fab-text-muted. The frame cannot show the names and checked states the accessibility tree reports, nor the forced-colours repaint or the reduced-motion stilling, which the rendered suite emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-toggle-card-tones' },
    steps: [{ selector: TONE_CARD_SWITCH('pressed') }],
    // The pressed card turned on by the companion's own update, under the fixture's echo of the
    // state, which only `onToggle` writes.
    expectSelector: `${TONE_CARDS}:has(> [data-lab-toggle-card-tone="pressed"][data-lab-toggle-card-tone-on="true"] .fabricate-toggle-card.is-info.is-on button[aria-checked="true"])`,
    expectContained: [
      ...TONE_CARD_KEYS.map((key) => ({ container: TONE_CARDS, target: TONE_CARD_ROW(key) })),
      { container: '.window-content', target: TONE_CARDS },
    ],
    expectLayout: {
      controls: [
        // Each tone's fill and edge, the resting face of the neutral and the off cards, and the
        // second line's ink on a toned card against a resting one.
        {
          selector: TONE_CARD('neutral'),
          styles: 'background-color: var(--fab-surface-soft); border-top-color: var(--fab-border)',
        },
        {
          selector: TONE_CARD('enabled'),
          styles:
            'background-color: var(--fab-success-soft); border-top-color: var(--fab-success-border)',
        },
        {
          selector: TONE_CARD('locked'),
          styles:
            'background-color: var(--fab-accent-soft); border-top-color: var(--fab-accent-border)',
        },
        {
          selector: TONE_CARD('info'),
          styles:
            'background-color: var(--fab-info-soft); border-top-color: var(--fab-info-border)',
        },
        {
          selector: TONE_CARD('off'),
          styles: 'background-color: var(--fab-surface-soft); border-top-color: var(--fab-border)',
        },
        {
          selector: TONE_CARD('pressed'),
          styles:
            'background-color: var(--fab-info-soft); border-top-color: var(--fab-info-border)',
        },
        { selector: TONE_CARD_SUB('enabled'), styles: 'color: var(--fab-text-secondary)' },
        { selector: TONE_CARD_SUB('neutral'), styles: 'color: var(--fab-text-muted)' },
        { selector: TONE_CARD_SUB('off'), styles: 'color: var(--fab-text-muted)' },
      ],
    },
    position: TONE_CARDS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ToggleCard.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-medallion-text-specimen',
    label:
      "Specimen, mounted through the published seam — four rows in a 320px column on the window's --fab-bg-1 ground, each tile a published Medallion. Reading top to bottom: numbered tiles on the 22, 26, 30 and 44 rungs reading 1, 2, 12 and 99+, each a --fab-bg-3 tile with the numeral in the mono face at the rung's glyph size in --fab-text, centred inside its edge; the numerals 1, 2 and 3 on the success, accent and info tones, each on its --fab-*-soft ground inside its --fab-*-border edge with the numeral in that family's --fab-*-text; a coin glyph inked by --fab-accent-text beside one in the resting accent; and a numbered tile 3 beside the companion's words Stage 3, which the accessibility tree reports alone because the numeral is hidden from it. The frame cannot show the accessibility tree, the forced-colours repaint or the reduced-motion stilling, which the rendered suite emulates",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-medallion-text' },
    steps: [],
    expectSelector: `${MEDALLION_TEXT} [data-lab-medallion-tile="named-3"] .fab-medallion[data-medallion="text"]`,
    expectContained: [
      ...MEDALLION_TILE_KEYS.map((key) => ({
        container: MEDALLION_TEXT,
        target: `${MEDALLION_TEXT} [data-lab-medallion-tile="${key}"]`,
      })),
      ...MEDALLION_TILE_KEYS.slice(0, 7).map((key) => ({
        container: MEDALLION_TILE(key),
        target: MEDALLION_NUMERAL(key),
      })),
      { container: '.window-content', target: MEDALLION_TEXT },
    ],
    expectLayout: {
      controls: [
        { selector: MEDALLION_TILE('rung-22'), styles: 'width: 22px; height: 22px' },
        { selector: MEDALLION_TILE('rung-44'), styles: 'width: 44px; height: 44px' },
        {
          selector: MEDALLION_NUMERAL('rung-26'),
          styles: 'color: var(--fab-text); font-size: 11px; font-weight: 500',
        },
        {
          selector: MEDALLION_NUMERAL('tone-success'),
          styles: 'color: var(--fab-success-text)',
        },
        {
          selector: MEDALLION_NUMERAL('tone-info'),
          styles: 'color: var(--fab-info-text)',
        },
        {
          selector: `${MEDALLION_TILE('ink-accent')} i`,
          styles: 'color: var(--fab-accent-text)',
        },
      ],
    },
    position: MEDALLION_TEXT_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Medallion.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-disclosure-specimen',
    label:
      "Specimen, mounted through the published seam — eight cards in a 420px column on the window's --fab-bg-1 ground, 8px apart, each a published Disclosure whose head and body the companion fills, after two steps: a click on the closed Lantern Society card, whose callback passed open true in its own update, so its body shows Trades in oil, wick and rumour under a 1px rule and its chevron points up, the pointer still resting on its head's raised fill; and Tab from that head, which put keyboard focus on the closed Copper Circle head, so it carries the accent keyboard ring, 2px wide and drawn 2px inside the card's edge. Reading top to bottom: Ironwrights' Guild closed, a bordered card on --fab-bg-2 with an 11px corner and its chevron pointing down; Saltmarsh Wardens open, its body Keep the causeway open at low tide; the pressed Lantern Society; the focused Copper Circle; Ashen Choir disabled and closed, and Tidewright Compact disabled and open, each at 62% opacity with its chevron still pointing its way; a faction card open at heading level 4, whose head holds a published positive Chip Honoured, the name and figure Ironwrights' Guild +42, a published centred FillBar at +42 and a run of three holdings in the muted ink, over a body holding Standing note and a published Field whose text input reads Owes us two favours; and as a baseline Fabricate's own InspectorCard mounted directly, titled Card baseline. The frame cannot show the headings, the expanded states or the names the accessibility tree reports, nor the chevron's turn or its stilling under reduced motion, which the rendered suite reads",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-disclosure' },
    steps: [
      { selector: DISCLOSURE_PART('pressed', 'head') },
      { selector: DISCLOSURE_PART('pressed', 'head'), press: 'Tab' },
    ],
    // The pressed card opened by the companion's own update, under the fixture's echo of the state,
    // which only `onToggle` writes, and the next card's head holding keyboard focus.
    expectSelector: `${DISCLOSURES}:has(> [data-lab-disclosure="pressed"][data-lab-disclosure-open="true"] .fabricate-disclosure.is-open) > [data-lab-disclosure="focused"] .fabricate-disclosure-head:focus-visible`,
    expectContained: [
      ...DISCLOSURE_KEYS.map((key) => ({ container: DISCLOSURES, target: DISCLOSURE_ROW(key) })),
      { container: '.window-content', target: DISCLOSURES },
    ],
    expectLayout: {
      controls: [
        // The card's box beside its baseline, the head's floor, the hovered fill, the keyboard
        // ring, the dimmed disabled head, the chevron's ink, the open body's rule and the closed
        // body hidden.
        {
          selector: `${DISCLOSURE_ROW('closed')} .fabricate-disclosure`,
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-border); border-top-left-radius: 11px; background-color: var(--fab-bg-2)',
        },
        {
          selector: `${DISCLOSURE_ROW('baseline')} .fabricate-card`,
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-border); border-top-left-radius: 11px; background-color: var(--fab-bg-2)',
        },
        { selector: DISCLOSURE_PART('closed', 'head'), styles: 'min-height: 38px' },
        {
          selector: DISCLOSURE_PART('pressed', 'head'),
          styles: 'background-color: var(--fab-surface-raised)',
        },
        {
          selector: DISCLOSURE_PART('focused', 'head'),
          styles:
            'outline-style: solid; outline-width: 2px; outline-offset: -2px; outline-color: var(--fab-accent)',
        },
        { selector: DISCLOSURE_PART('disabled', 'head'), styles: 'opacity: 0.62' },
        {
          selector: DISCLOSURE_PART('closed', 'chevron'),
          styles:
            'border-right-style: solid; border-right-width: 2px; border-right-color: var(--fab-text-muted)',
        },
        {
          selector: DISCLOSURE_PART('open', 'body'),
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-border)',
        },
        { selector: DISCLOSURE_PART('closed', 'body'), styles: 'display: none' },
      ],
    },
    position: DISCLOSURES_WINDOW,
    kinds: ['manager', 'specimen'],
    // The card's edge, chevron and ring against its own fill are judged on two more palettes.
    themeVariants: ['foundry-native', 'hearth-herb'],
    // `Disclosure.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-pagination-specimen',
    label:
      "Specimen, mounted through the published seam — a reagent pager on a 600px column of the --fab-bg-2 ground, 60 records at 25 a page on page 2 of 3, its sizes 10, 25 and 50 with 25 selected, at the default density on its own --fab-bg-1 bar, after one step: Enter pressed on the Next arrow, so Fabricate called onPageChange, whose update drew the last page. So the summary reads 51–60 of 60 reagents and the page label Page 3 of 3, Next is disabled, and focus rests on the Previous arrow, which carries the accent keyboard ring, 2px wide with 2px of ground between ring and arrow, and which has opened Foundry's tooltip for its name, Previous reagents page, on the keyboard focus Fabricate moved to it (the lab records the tooltip as aria-describedby and draws none)",
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each page turn.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-pagination' },
    steps: [{ selector: `${pagerGround('browse')} [data-pagination-next]`, press: 'Enter' }],
    // The last page drawn by the companion's own update, under the fixture's echo of the page,
    // which only `onPageChange` writes, and the focus Fabricate moved off the disabled Next, which
    // opens Previous's tooltip.
    expectSelector: `${pagerGround('browse')}[data-lab-pagination-page="2"]:has([data-pagination-next]:disabled) [data-pagination-prev][aria-describedby="tooltip"]:focus-visible`,
    expectCenterHit: BROWSE_PREVIOUS,
    expectContained: [
      { container: pagerGround('browse'), target: pagerTarget('browse') },
      { container: '.window-content', target: pagerGround('browse') },
    ],
    expectLayout: {
      controls: [
        // The moved focus's ring by its shape; its colour is the census's.
        {
          selector: BROWSE_PREVIOUS,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: PAGER_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Pagination.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-pagination-size-specimen',
    label:
      'Specimen, mounted through the published seam — a compact reagent rail pager on a 600px column of the --fab-bg-2 ground, 40 records at 10 a page, its sizes 10 and 25 on the inline rung, one transparent row whose Per page caption shows and whose page label is visually hidden, after one step: ArrowRight pressed on the checked 10 radio, which the platform moved to 25 and checked, so Fabricate called onPageSizeChange, whose update drew 25 a page from the first page. So the summary reads 1–25 of 40 reagents and the 25 segment is the raised selected tile carrying the accent keyboard ring, 2px wide with 2px of ground between ring and segment. Under it the same rail at 10 a page on a 240px column, unruled, so it draws no line above itself: its whole range and its arrows on one row, and its page-size control on the next. Under those, the same rail with showPage on a 440px column, whose page label Page 1 of 4 shows between its arrows on the one row, and on a 320px column, which takes the label back to its hidden form and keeps its whole range',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each size chosen.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-pagination' },
    steps: [{ selector: `${pagerGround('compact')} input[value="10"]`, press: 'ArrowRight' }],
    // The reached size selected by the companion's own update, its radio checked and
    // keyboard-focused, under the fixture's echo of the size, which only `onPageSizeChange` writes.
    expectSelector: `${pagerGround('compact')}[data-lab-pagination-size="25"] label.is-active:has(> input[value="25"]:checked:focus-visible)`,
    expectCenterHit: compactSegment(25),
    expectContained: [
      { container: pagerGround('compact'), target: pagerTarget('compact') },
      { container: '.window-content', target: pagerGround('compact') },
      {
        container: pagerGround('narrow'),
        target: `${pagerTarget('narrow')} .manager-pagination-size`,
      },
      { container: '.window-content', target: pagerGround('narrow') },
      { container: pagerGround('paged'), target: pagerTarget('paged') },
      { container: pagerGround('pagedNarrow'), target: pagerTarget('pagedNarrow') },
    ],
    expectLayout: {
      controls: [
        // The reached segment's ring by its shape, and the page label held off the screen.
        {
          selector: compactSegment(25),
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
        {
          selector: `${pagerGround('compact')} [data-pagination-page]`,
          styles: 'position: absolute; width: 1px; height: 1px; clip-path: inset(50%)',
        },
        // `showPage`: drawn in flow with room, held off the screen again on the narrower column.
        {
          selector: `${pagerGround('paged')} [data-pagination-page]`,
          styles: 'position: static; clip-path: none',
        },
        {
          selector: `${pagerGround('pagedNarrow')} [data-pagination-page]`,
          styles: 'position: absolute; clip-path: inset(50%)',
        },
      ],
    },
    position: PAGER_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Pagination.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-icon-picker-specimen',
    label:
      'Specimen, mounted through the published seam — a reagent icon picker on a 320px column of the --fab-bg-2 ground, which is also its overlay host, its trigger showing the flask glyph, the name Flask and a caret, after one step: Enter pressed on the trigger, which opened the list in the ground with focus in its query field. So the query field holds keyboard focus, its 1px border turned to the accent and its Search icons placeholder hidden, and the flask row is pinned first above the vocabulary and selected',
    // Beyond the smoke: a companion mounts it through `api.ui`; the list is drawn in its own host.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-icon-picker' },
    steps: [{ selector: ICON_TRIGGER, press: 'Enter' }],
    // The list in the host the companion passed, focus in its query field, and the value's row
    // pinned and selected.
    expectSelector: `${ICON_GROUND} > div > .fabricate-icon-picker-popover:has(input:focus) .essence-icon-picker-option.pinned[aria-selected="true"]`,
    expectCenterHit: ICON_PINNED,
    expectContained: [
      { container: ICON_GROUND, target: ICON_TARGET },
      { container: '.window-content', target: ICON_GROUND },
    ],
    expectLayout: {
      controls: [
        // The trigger's and the pinned row's declared corners, and the focused field's want of a
        // ring of its own; its accent border's colour is the census's.
        { selector: ICON_TRIGGER, styles: 'border-radius: 9px' },
        { selector: ICON_PINNED, styles: 'border-radius: 9px' },
        { selector: `${ICON_FIELD}:focus-visible`, styles: 'outline-style: none' },
      ],
    },
    position: ICON_WINDOW,
    kinds: ['manager', 'specimen'],
    // `IconPicker.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-icon-picker-choice',
    label:
      'Specimen, mounted through the published seam — the same reagent icon picker, after four steps: Enter pressed on the trigger, which opened the list with focus in its query field; ArrowDown pressed twice there, which moved the active row past the pinned flask row to the first glyph of the vocabulary; and Enter, which chose it, so Fabricate called onChange, whose update drew the chosen glyph. So the list is closed, the trigger shows the chosen glyph and its name, and focus has returned to the trigger, which carries the accent keyboard ring, 2px wide with 2px of ground between ring and trigger',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each glyph chosen.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-icon-picker' },
    steps: [
      { selector: ICON_TRIGGER, press: 'Enter' },
      { selector: ICON_FIELD, press: 'ArrowDown' },
      { selector: ICON_FIELD, press: 'ArrowDown' },
      { selector: ICON_FIELD, press: 'Enter' },
    ],
    // A glyph other than the flask, drawn on the trigger by the companion's own update, and the
    // focus Fabricate returned.
    expectSelector: '.essence-icon-picker-trigger:not(:has(.fa-flask)):focus-visible',
    expectCenterHit: ICON_TRIGGER,
    expectContained: [
      { container: ICON_GROUND, target: ICON_TARGET },
      { container: '.window-content', target: ICON_GROUND },
    ],
    expectLayout: {
      controls: [
        // The returned focus's ring by its shape; its colour is the census's.
        {
          selector: ICON_TRIGGER,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: ICON_WINDOW,
    kinds: ['manager', 'specimen'],
    // `IconPicker.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-icon-picker-forms-specimen',
    label:
      'Specimen, mounted through the published seam — four icon pickers in a 340px column on the --fab-bg-2 ground, 8px apart, each beside the caption the companion prints, after four steps: Enter pressed on the icon-only trigger, which opened the list in the window with focus in its query field; ArrowDown pressed twice there, which moved the active row past the pinned wand row to the first glyph of the vocabulary; and Enter, which chose it, so Fabricate called onChange, whose update drew the chosen glyph, closed the list and returned focus to the trigger. Reading top to bottom: the companion’s own 96px art tile drawing the wand glyph, then the icon-only trigger in a 64px column, the chosen glyph’s tile alone in a square with no caption and no caret, still named Faction icon, holding keyboard focus under the accent ring, 2px wide with 2px of ground between ring and trigger; the captioned trigger in a 96px column, its caption Wand Magic Sparkles cut by an ellipsis after its first letter while its name and tooltip, Faction icon, Wand Magic Sparkles, hold it whole; a 200px captioned trigger showing the flask and Flask, named Reagent icon, Flask; and one whose ariaLabel, Reagent icon: Flask, already holds its caption, so it is named by that alone. The frame cannot show the accessible names, which the rendered suite reads from Chromium’s tree',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-icon-picker-forms' },
    steps: [
      { selector: ICON_FORM_TRIGGER('icon-only'), press: 'Enter' },
      { selector: ICON_FORMS_FIELD, press: 'ArrowDown' },
      { selector: ICON_FORMS_FIELD, press: 'ArrowDown' },
      { selector: ICON_FORMS_FIELD, press: 'Enter' },
    ],
    // Each captioned trigger named by its caption, and the icon-only one by `ariaLabel` alone,
    // drawing the chosen glyph, closed and holding the focus Fabricate returned.
    expectSelector: `${ICON_FORMS}:has(> [data-lab-icon-picker-form="narrow"] .essence-icon-picker-trigger[aria-label="Faction icon, Wand Magic Sparkles"]):has(> [data-lab-icon-picker-form="captioned"] .essence-icon-picker-trigger[aria-label="Reagent icon, Flask"]):has(> [data-lab-icon-picker-form="holds"] .essence-icon-picker-trigger[aria-label="Reagent icon: Flask"]) > [data-lab-icon-picker-form="icon-only"] .essence-icon-picker-trigger.icon-only:not(:has(.fa-wand-magic-sparkles))[aria-label="Faction icon"][aria-expanded="false"]:focus-visible`,
    expectCenterHit: ICON_FORM_TRIGGER('icon-only'),
    expectContained: [
      ...['icon-only', 'narrow', 'captioned', 'holds'].map((key) => ({
        container: ICON_FORMS,
        target: `${ICON_FORM(key)} > [data-lab-icon-picker-form-target]`,
      })),
      { container: '.window-content', target: ICON_FORMS },
    ],
    expectLayout: {
      controls: [
        // The icon-only square and its returned ring; its colour is the census's.
        {
          selector: ICON_FORM_TRIGGER('icon-only'),
          styles:
            'width: 38px; height: 38px; outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
        {
          selector: `${ICON_FORM_TRIGGER('icon-only')} .essence-icon-picker-trigger-caret`,
          styles: 'display: none',
        },
        // The narrow column's caption, cut by an ellipsis rather than wrapped.
        {
          selector: `${ICON_FORM_TRIGGER('narrow')} .essence-icon-picker-trigger-label`,
          styles: 'text-overflow: ellipsis; white-space: nowrap',
        },
      ],
    },
    position: ICON_FORMS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `IconPicker.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-action-menu-specimen',
    label:
      'Specimen, mounted through the published seam — a reagent action menu at the end of a row on a 320px column of the --fab-bg-2 ground, which is also its overlay host, its trigger the overflow glyph named Reagent actions for Flask, after one step: Enter pressed on the trigger, which opened the menu below it in the ground with focus on its first item. So Duplicate reagent holds keyboard focus on the raised fill with its 1px accent ring drawn inside its edge, Archive reagent is dimmed as disabled, Delete reagent is drawn in the danger ink, and Transmute reagent is dimmed with its reason, Needs an alembic in the workshop, drawn beneath its label',
    // Beyond the smoke: a companion mounts it through `api.ui`; the menu is drawn in its own host.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-action-menu' },
    steps: [{ selector: MENU_TRIGGER, press: 'Enter' }],
    // The menu in the host the companion passed, focus on its first item.
    expectSelector: `${MENU_FIRST}:focus-visible`,
    expectCenterHit: MENU_FIRST,
    expectContained: [
      { container: MENU_GROUND, target: MENU_TARGET },
      { container: MENU_GROUND, target: '.fabricate-action-menu-panel' },
      { container: '.window-content', target: MENU_GROUND },
    ],
    expectLayout: {
      controls: [
        // The panel's and the item's concentric corners, and the focused item's inset ring by its
        // shape; its colour is the census's.
        { selector: MENU_PANEL, styles: 'border-radius: 11px' },
        {
          selector: MENU_FIRST,
          styles:
            'border-radius: 7px; outline-style: solid; outline-width: 1px; outline-offset: -1px',
        },
      ],
    },
    position: MENU_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ActionMenu.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-action-menu-choice',
    label:
      'Specimen, mounted through the published seam — the same reagent action menu, after three steps: Enter pressed on the trigger, which opened the menu with focus on Duplicate reagent; ArrowDown, which skipped the disabled Archive reagent to Delete reagent; and Enter, which chose it, so Fabricate called onSelect with delete, which the ground records. So the menu is closed and focus has returned to the trigger, which carries the accent keyboard ring, 2px wide with 2px of ground between ring and trigger, and which has opened the tooltip Foundry shows for its name on that keyboard focus (the lab records the tooltip as aria-describedby and draws none)',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told of each command chosen.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-action-menu' },
    steps: [
      { selector: MENU_TRIGGER, press: 'Enter' },
      { selector: MENU_FOCUSED, press: 'ArrowDown' },
      { selector: MENU_FOCUSED, press: 'Enter' },
    ],
    // The id the companion was told of, the menu closed, and the focus Fabricate returned.
    expectSelector: `${MENU_GROUND}[data-lab-action-chosen="delete"]:not(:has(.fabricate-action-menu-panel)) .fabricate-icon-button[aria-describedby="tooltip"]:focus-visible`,
    expectCenterHit: MENU_TRIGGER,
    expectContained: [
      { container: MENU_GROUND, target: MENU_TARGET },
      { container: '.window-content', target: MENU_GROUND },
    ],
    expectLayout: {
      controls: [
        // The returned focus's ring by its shape; its colour is the census's.
        {
          selector: MENU_TRIGGER,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: MENU_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ActionMenu.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-modal-specimen',
    label:
      'Specimen, mounted through the published seam — a Rename the reagent dialog on the --fab-bg-2 ground, which is also its overlay host, after one step: Enter pressed on the Rename reagent opener, a published Button, which opened the dialog and then focused its footer button from a later task. So the dialog shows its header band with the title, the Flask of quicksilver subtitle beneath it and the close glyph, a body paragraph, and a footer band whose Done button, a published primary Button, holds keyboard focus with the accent ring 2px wide and 2px clear',
    // Beyond the smoke: a companion mounts it through `api.ui`; the dialog is drawn in its own host.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-modal' },
    steps: [{ selector: MODAL_OPENER, press: 'Enter' }],
    // The dialog in the host the companion passed, focus on the footer button it moved there.
    expectSelector: `${MODAL_GROUND} .fabricate-modal[role="dialog"] [data-lab-modal-footer] button:focus-visible`,
    expectCenterHit: MODAL_CLOSE,
    expectContained: [
      { container: '.window-content', target: MODAL_DIALOG },
      { container: '.window-content', target: MODAL_GROUND },
    ],
    expectLayout: {
      controls: [
        // The close control's declared corner, and the focused footer button's ring by its shape;
        // its colour is the census's.
        { selector: MODAL_CLOSE, styles: 'border-radius: 7px' },
        {
          selector: MODAL_DONE,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: MODAL_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Modal.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-modal-close',
    label:
      'Specimen, mounted through the published seam — the same Rename the reagent dialog, after two steps: Enter pressed on the Rename reagent opener, which opened the dialog, and Enter pressed on its close glyph, so Fabricate called onClose, whose close path focused the opener and passed open false in its update. So the dialog is gone from the ground, and the opener holds keyboard focus with the accent ring 2px wide and 2px clear',
    // Beyond the smoke: a companion mounts it through `api.ui` and is told when the user asks to close.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-modal' },
    steps: [
      { selector: MODAL_OPENER, press: 'Enter' },
      { selector: MODAL_CLOSE, press: 'Enter' },
    ],
    // The close the companion was told of, the dialog gone, and the focus its close path moved.
    expectSelector: `${MODAL_GROUND}[data-lab-modal-closed="1"]:not(:has(.fabricate-modal)) [data-lab-modal-open] button:focus-visible`,
    expectCenterHit: MODAL_OPENER,
    expectContained: [{ container: '.window-content', target: MODAL_GROUND }],
    expectLayout: {
      controls: [
        // The returned focus's ring by its shape; its colour is the census's.
        {
          selector: MODAL_OPENER,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: 2px',
        },
      ],
    },
    position: MODAL_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Modal.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-modal-scrim-specimen',
    label:
      "Specimen, mounted through the published seam — two open Add a contributor dialogs, each 500px wide with a user-plus glyph, the Forge the guild hall bell subtitle, a body paragraph and a primary Add contributor button in its footer, each centred over a busy 680px by 320px pane of the companion's own on --fab-bg-1, a Guild projects header band on --fab-bg-2 and eight member rows alternating --fab-bg-0 and --fab-bg-2, the dialog covering the middle of each row it crosses and leaving about 90px of the row showing either side of it, which is the dialog's overlay host and, by contain: layout, the box it is centred in. The top pane passes scrim 'none', for comparison: its rows show at full strength around the dialog. The bottom pane passes scrim 'dim': a --fab-overlay-dark-78 scrim covers that pane alone, its rows dimmed around the dialog, and the dialog, drawn above it, keeps its own colours and its 1px edge. No control takes focus, and the scrim has no state of its own to show. The frame cannot show that the scrim takes the pointer or that it is hidden from assistive technology, which the rendered and mounted suites read",
    // Beyond the smoke: a companion mounts both through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-modal-scrim' },
    steps: [],
    // Both dialogs drawn in their panes, the scrim just before the dimmed one and none in the other.
    expectSelector: `${MODAL_SCRIMS}:has(> [data-lab-modal-scrim="none"] .fabricate-modal):not(:has(> [data-lab-modal-scrim="none"] [data-manager-modal-scrim])) > [data-lab-modal-scrim="dim"] [data-manager-modal-scrim] + .fabricate-modal`,
    expectCenterHit: MODAL_SCRIM_DIALOG('dim'),
    expectContained: [
      { container: MODAL_SCRIM_PANE('none'), target: MODAL_SCRIM_DIALOG('none') },
      { container: MODAL_SCRIM_PANE('dim'), target: MODAL_SCRIM_DIALOG('dim') },
      { container: '.window-content', target: MODAL_SCRIMS },
    ],
    expectLayout: {
      controls: [
        // The scrim's paint and placement, and each dialog's edge, dimmed and not.
        {
          selector: MODAL_SCRIM_LAYER('dim'),
          styles: 'position: fixed; background-color: var(--fab-overlay-dark-78)',
        },
        {
          selector: MODAL_SCRIM_DIALOG('dim'),
          styles: 'border-top-style: solid; border-top-width: 1px',
        },
        {
          selector: MODAL_SCRIM_DIALOG('none'),
          styles: 'border-top-style: solid; border-top-width: 1px',
        },
      ],
    },
    position: MODAL_SCRIM_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Modal.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
    // foundry-native, where the dim brings a --fab-bg-2 ground nearest the dialog's surface;
    // hearth-herb, a second palette; mythwright, the one whose overlay is not its --fab-bg-0.
    themeVariants: ['foundry-native', 'hearth-herb', 'mythwright'],
  }),
  managerCase({
    id: 'manager-published-modal-sizes-specimen',
    label:
      "Specimen, mounted through the published seam — three open Add a contributor dialogs stacked on the --fab-bg-0 ground, one per size rung, each with a user-plus glyph before its title, the Forge the guild hall bell subtitle beneath the title and a body paragraph, each centred in its own 240px pane of the companion's on --fab-bg-1 that is its overlay host and, by contain: layout, the box it is centred in. The top dialog passes size sm and is 500px wide, the middle one md and 560px, the bottom one lg and 620px, so the three edges step out by 60px each way at their centres. In each header band the glyph is centred against the title and subtitle block together, not against the title alone, with the close glyph at the band's far end. No scrim is drawn and no control takes focus",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-modal-sizes' },
    steps: [],
    expectSelector: `${MODAL_SIZES}:has(> [data-lab-modal-size="sm"] .fabricate-modal.is-size-sm):has(> [data-lab-modal-size="lg"] .fabricate-modal.is-size-lg):not(:has([data-manager-modal-scrim])) > [data-lab-modal-size="md"] .fabricate-modal`,
    expectCenterHit: MODAL_SIZE_DIALOG('md'),
    expectContained: [
      { container: `${MODAL_SIZES} > [data-lab-modal-size="sm"]`, target: MODAL_SIZE_DIALOG('sm') },
      { container: `${MODAL_SIZES} > [data-lab-modal-size="md"]`, target: MODAL_SIZE_DIALOG('md') },
      { container: `${MODAL_SIZES} > [data-lab-modal-size="lg"]`, target: MODAL_SIZE_DIALOG('lg') },
      { container: '.window-content', target: MODAL_SIZES },
    ],
    expectLayout: {
      controls: [
        // Each rung's width, and the header band's flex centring of the glyph against its text block.
        { selector: MODAL_SIZE_DIALOG('sm'), styles: 'width: 500px' },
        { selector: MODAL_SIZE_DIALOG('md'), styles: 'width: 560px' },
        { selector: MODAL_SIZE_DIALOG('lg'), styles: 'width: 620px' },
        { selector: MODAL_SIZE_HEADER('sm'), styles: 'display: flex; align-items: center' },
      ],
    },
    position: MODAL_SIZES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Modal.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-typeahead-specimen',
    label:
      'Specimen, mounted through the published seam — five typeaheads in two 320px columns on the --fab-bg-1 ground, each beneath the text that names it. The left column holds the rest forms: Scope, a 34px toolbar field at radius 9 showing Search parties; Standing rule, a 30px inline field at radius 7 showing Search factions; Bonus reward, a 38px field on the translucent danger fill inside its danger edge with the message Choose a reward from the list. beneath it in the danger text ink; and Custom reward, a 38px field showing Name a reward. The right column holds Reward, after three steps that type iron into it and press the down arrow twice: its 1px accent border lit, its list open beneath it at its width on --fab-bg-2 inside a 1px strong edge at radius 6, reading Iron ingot over Metal · 3 in stock with a cube glyph, Iron ore with a mountain glyph inside a 2px accent ring as the active row, Ironwood plank over Timber with a tree glyph, on the select’s chosen fill with an accent tick at its end as the current value, and Iron filings. The frame draws inside the manager window; the list’s placement at the viewport’s edges, its keyboard model and its forced colours are the rendered suite’s',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-typeahead' },
    steps: [
      { selector: TYPEAHEAD_INPUT('reward'), fill: 'iron' },
      { selector: TYPEAHEAD_INPUT('reward'), press: 'ArrowDown' },
      { selector: TYPEAHEAD_INPUT('reward'), press: 'ArrowDown' },
    ],
    // The list the steps opened in the ground, its second row active and its third ticked.
    expectSelector: `${TYPEAHEADS}:has(${TYPEAHEAD_SECTION('bonus')} .fabricate-search.is-invalid) > div > .fabricate-typeahead-list [role="option"][aria-selected="true"] + [role="option"][aria-checked="true"] .fabricate-typeahead-option-tick`,
    expectCenterHit: [TYPEAHEAD_ROW(4), TYPEAHEAD_SHELL('rule')],
    expectContained: [
      { container: TYPEAHEADS, target: TYPEAHEAD_LIST },
      { container: '.window-content', target: TYPEAHEADS },
    ],
    expectLayout: {
      controls: [
        // The rungs, the error face, the open list's edge, the cursor's ring and the tick's ink.
        { selector: TYPEAHEAD_SHELL('scope'), styles: 'height: 34px; border-radius: 9px' },
        { selector: TYPEAHEAD_SHELL('rule'), styles: 'height: 30px; border-radius: 7px' },
        {
          selector: TYPEAHEAD_SHELL('bonus'),
          styles:
            'border-top-style: solid; border-top-width: 1px; border-top-color: var(--fab-danger-border); background-color: var(--fab-danger-soft)',
        },
        {
          selector: `${TYPEAHEAD('bonus')} .fabricate-typeahead-error`,
          styles: 'color: var(--fab-danger-text)',
        },
        {
          selector: TYPEAHEAD_LIST,
          styles: 'border-top-style: solid; border-top-width: 1px; border-radius: 6px',
        },
        {
          selector: `${TYPEAHEAD_LIST} [aria-selected="true"]`,
          styles: 'outline-style: solid; outline-width: 2px; outline-offset: -2px',
        },
        {
          selector: `${TYPEAHEAD_LIST} .fabricate-typeahead-option-tick`,
          styles: 'color: var(--fab-accent)',
        },
      ],
    },
    position: TYPEAHEAD_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Typeahead.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
    // foundry-native, Foundry's own palette; hearth-herb, a light one.
    themeVariants: ['foundry-native', 'hearth-herb'],
  }),
  managerCase({
    id: 'manager-published-typeahead-no-match',
    label:
      'Specimen, mounted through the published seam — the same five typeaheads after one step that types mithril into Custom reward, which allows free text: its border lit, and beneath it, at its width on --fab-bg-2 inside a 1px strong edge, one quiet centred line in the muted ink, Nothing in the catalogue matches. Press Enter to use what you typed., with no rows. Reward is closed and empty. The frame cannot show the polite status region beside the field that says the same line, which the mounted suite and the accessibility tree read',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-typeahead' },
    steps: [{ selector: TYPEAHEAD_INPUT('free'), fill: 'mithril' }],
    // The note the ground hosts, with no listbox, and the status region beside the field saying it.
    expectSelector: `${TYPEAHEADS}:has(${TYPEAHEAD_SECTION('free')} .fabricate-typeahead-control > [role="status"]:not(:empty)) > div > .fabricate-typeahead-list:not([role]) > .fabricate-typeahead-note`,
    expectContained: [
      { container: TYPEAHEADS, target: TYPEAHEAD_LIST },
      { container: '.window-content', target: TYPEAHEADS },
    ],
    expectLayout: {
      controls: [
        {
          selector: `${TYPEAHEAD_LIST} .fabricate-typeahead-note`,
          styles: 'color: var(--fab-text-muted)',
        },
      ],
    },
    position: TYPEAHEAD_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Typeahead.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-typeahead-free-text',
    label:
      'Specimen, mounted through the published seam — the same five typeaheads after two steps that type Moonsilver into Custom reward and press Enter with no row active: the companion, told of the free text, empties the field through an update, which closes its no-match line, and draws Using Moonsilver under the field in its own type; the field keeps its focus and its lit border, its placeholder Name a reward hidden while it holds focus. The frame draws inside the manager window; that Enter on an active row chooses the row instead is the mounted and rendered suites’',
    // Beyond the smoke: a companion mounts each through `api.ui` and is told of the free text.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-typeahead' },
    steps: [
      { selector: TYPEAHEAD_INPUT('free'), fill: 'Moonsilver' },
      { selector: TYPEAHEAD_INPUT('free'), press: 'Enter' },
    ],
    // The companion's own line, under the focused field it emptied, with no list open.
    expectSelector: `${TYPEAHEADS}:not(:has(> div > .fabricate-typeahead-list)) ${TYPEAHEAD_SECTION('free')}:has(input:focus:placeholder-shown) [data-lab-typeahead-used]`,
    expectContained: [
      { container: TYPEAHEADS, target: TYPEAHEAD('free') },
      { container: '.window-content', target: TYPEAHEADS },
    ],
    expectLayout: {
      controls: [
        {
          selector: TYPEAHEAD_SHELL('free'),
          styles: 'height: 38px; border-radius: 9px; border-top-color: var(--fab-accent)',
        },
      ],
    },
    position: TYPEAHEAD_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Typeahead.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-typeahead-open-on-empty',
    label:
      'Specimen, mounted through the published seam — the same five typeaheads after one step that presses into Scope, which passes openOnEmpty, while its query is empty: its 1px accent border lit and its placeholder Search parties still shown, and its list open beneath it at its width on --fab-bg-2 inside a 1px strong edge at radius 6, over Standing rule, reading The Ironwrights, Moonsilver Company and Ashen Wardens, each with a users glyph, no row active and none ticked. The frame draws inside the manager window; ArrowDown reopening the list after Escape, and the list staying shut for any value but true, are the mounted and rendered suites’',
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-typeahead' },
    steps: [{ selector: TYPEAHEAD_INPUT('scope') }],
    // The whole set the empty query opened, with no row active.
    expectSelector: `${TYPEAHEADS}:has(${TYPEAHEAD_SECTION('scope')} input[aria-expanded="true"]:placeholder-shown:not([aria-activedescendant])) > div > .fabricate-typeahead-list[role="listbox"]:has(> [role="option"]:nth-child(3)):not(:has([aria-selected="true"]))`,
    expectCenterHit: [TYPEAHEAD_ROW(3)],
    expectContained: [
      { container: TYPEAHEADS, target: TYPEAHEAD_LIST },
      { container: '.window-content', target: TYPEAHEADS },
    ],
    expectLayout: {
      controls: [
        {
          selector: TYPEAHEAD_SHELL('scope'),
          styles: 'height: 34px; border-radius: 9px; border-top-color: var(--fab-accent)',
        },
        {
          selector: TYPEAHEAD_LIST,
          styles: 'border-top-style: solid; border-top-width: 1px; border-radius: 6px',
        },
      ],
    },
    position: TYPEAHEAD_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Typeahead.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-popover-specimen',
    label:
      "Specimen, mounted through the published seam — a companion's ability grid on a 520px by 440px --fab-bg-2 pane that is also the overlay host, a top row of Strength 14, Dexterity 12 and Constitution 13 cells and, at the pane's foot, a bottom row of Intelligence 10, Wisdom 18 and Charisma 8, and two open nudges, both stating bottom-start. The Strength nudge opens below its cell, its left edge on the cell's; the Wisdom nudge has no room below its cell inside the pane, so it flips and opens above it, its bottom edge 6px over the cell's top. Each is a --fab-bg-0 panel with a 1px --fab-border-strong edge, radius 11 and the large shadow, headed by the ability's name in 13px serif, holding a Value field showing the score, a row of six 24px Buttons from −5 to +5 and a Reason field with a placeholder. The Wisdom nudge's +5 Button is disabled, at the cap of 20, beside an enabled +2 for comparison; the Wisdom value field holds keyboard focus, which the later popover moved into its first control, with its 1px inset accent ring. The frame cannot show the Escape, outside-press or focus-return behaviour, which the mounted and rendered suites read",
    // Beyond the smoke: a companion mounts both through `api.ui` into its own pane.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-popover' },
    steps: [],
    // Both nudges drawn in the pane, focus moved into the later one's first control.
    expectSelector: `${POPOVER_GROUND}:has(.fabricate-popover[role="dialog"][aria-label="Adjust Strength"]) .fabricate-popover[role="dialog"][aria-label="Adjust Wisdom"] input:focus`,
    expectCenterHit: POPOVER_PANEL('Wisdom'),
    expectContained: [
      { container: POPOVER_GROUND, target: POPOVER_PANEL('Strength') },
      { container: POPOVER_GROUND, target: POPOVER_PANEL('Wisdom') },
      { container: '.window-content', target: POPOVER_GROUND },
    ],
    expectLayout: {
      controls: [
        // Each panel's edge and corner, and the disabled +5 beside the enabled +2 at the 24 rung.
        {
          selector: POPOVER_PANEL('Strength'),
          styles: 'border-top-style: solid; border-top-width: 1px; border-top-left-radius: 11px',
        },
        {
          selector: POPOVER_PANEL('Wisdom'),
          styles: 'border-top-style: solid; border-top-width: 1px; border-top-left-radius: 11px',
        },
        { selector: POPOVER_DELTA('Wisdom', 5), styles: 'height: 24px' },
        { selector: POPOVER_DELTA('Wisdom', 2), styles: 'height: 24px' },
      ],
    },
    position: POPOVER_WINDOW,
    kinds: ['manager', 'specimen'],
    // `Popover.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
    // foundry-native, the palette whose panel edge reads lowest over its grounds; hearth-herb, a second.
    themeVariants: ['foundry-native', 'hearth-herb'],
  }),
  managerCase({
    id: 'manager-published-tint-swatches-specimen',
    label:
      "Specimen, mounted through the published seam — four swatch strips in a 380px column on the window's --fab-bg-1 ground, each a published TintSwatches radio group whose value the companion holds, after one step: ArrowRight pressed on the checked Rose swatch of the fourth strip, which moved keyboard focus to Peach and chose it, so the companion's own update checked Peach, which draws the 2px accent outline inset on its edge beside its dark inset ring. Reading top to bottom: the Activity colour strip, its ten 28px swatches in two rows of six and four at least 44px wide, 6px apart, each a 1px --fab-border edge at radius 7 around its tint, Rose checked in the inset ring; the Faction colour strip of four tints the companion names Moss, Blush, Straw and Sky, one row in 240px, Sky checked; the Camp colour strip with no swatch checked; and the Banner colour strip, Peach checked and focused. The frame cannot show the swatch names, the radio roles or the checked states the accessibility tree reports, the hover ring, or the right-to-left keys, which the mounted and rendered suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-tint-swatches' },
    steps: [{ selector: SWATCH('keyboard', 'rose'), press: 'ArrowRight' }],
    // The keyboard strip's next swatch checked by the companion's own update, and holding focus.
    expectSelector: `${SWATCHES_GROUND}:has(> [data-lab-tint-swatches="checked"] [data-manager-color-token="rose"][aria-checked="true"]) > [data-lab-tint-swatches="keyboard"] [data-manager-color-token="peach"][aria-checked="true"]:focus-visible`,
    expectContained: [
      ...SWATCHES_KEYS.map((key) => ({ container: SWATCHES_GROUND, target: SWATCHES_STRIP(key) })),
      { container: '.window-content', target: SWATCHES_GROUND },
    ],
    position: SWATCHES_WINDOW,
    kinds: ['manager', 'specimen'],
    // `TintSwatches.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
    // foundry-native, the palette whose checked ring reads lowest on a tint; hearth-herb, a light one.
    themeVariants: ['foundry-native', 'hearth-herb'],
  }),
  managerCase({
    id: 'manager-published-duration-field-specimen',
    label:
      "Specimen, mounted through the published seam — three duration fields in a 420px column on the window's --fab-bg-1 ground, each a published DurationField whose value the companion holds, after one step: the third field's trigger pressed, which opened its panel. Reading top to bottom: the Brewing time field inline, its five unit cards Year, Month, Day, Hour and Minute in equal columns 8px apart, each a 1px --fab-border card at radius 9 on --fab-surface-soft holding a vertical stepper, under its compact reading 2 day 4 hr; the Deadline field inline with the four units the companion chose and named itself, Moons, Tendays, Days and Bells, reading its own summary 1 tenday, 3 days; and the Open for trigger, a 34px chip at the action density reading the summary 1 tenday, 6 hours, with the shared popover open beneath it holding all six unit cards, Tendays at 1 and Hour at 6, in equal columns whose labels end in an ellipsis where they do not fit. The frame cannot show the group and dialog names, the focus the open moved into the panel, or the value each edit hands back, which the mounted suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-duration-fields' },
    steps: [{ selector: `${DURATION_FIELD('popover')} [data-recipe-duration-trigger]` }],
    // The popover's panel open, holding its Hour card, beside the two inline fields' columns.
    expectSelector: `body:has(${DURATION_FIELD('weeks')} [data-recipe-duration-unit="weeks"]) ${DURATION_PANEL} [data-recipe-duration-unit="hours"]`,
    expectContained: [
      ...DURATION_KEYS.map((key) => ({ container: DURATION_GROUND, target: DURATION_FIELD(key) })),
      { container: '.window-content', target: DURATION_GROUND },
    ],
    position: DURATION_WINDOW,
    kinds: ['manager', 'specimen'],
    // `DurationField.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-picker-rows-specimen',
    label:
      "Specimen, mounted through the published seam — five requirement rows, a kind adder and a roll formula field in a 560px column on the window's --fab-bg-1 ground, each in a 540px target, each row a published PickerRow whose value the companion holds. Reading top to bottom: a component row naming Iron ingot with an amount of three; a standing row naming Lantern Guild with its level select reading Journeyman; a standing row on its awarding side, naming Lantern Guild with the signed amount +2 and no level; an activity row naming Forage the marsh with no amount; a tag row holding the herb and rare chips beside its any-of control; the dashed Add a requirement button, which opens a menu of its two kinds; and, in a published Field's box, the Reward formula field in the mono face reading 1d4 + @prof above its two tokens, @prof and @abilities.wis.mod. Each row leads with its kind's tone plate and ends with its remove button; a row wider than its 540px target wraps, as the design system's row does, so the standing row's remove button sits on a line of its own under its plate and the tag row's amount and remove button sit on a second line under its plate. The frame cannot show the accessible names, the open menus and lists, or the caret a token press leaves, which the mounted suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-picker-rows' },
    steps: [],
    // Every target the fixture's effect filled: the level select, the signed amount and the field.
    expectSelector: `${PICKER_ROWS_GROUND}:has(> [data-lab-picker-row="standing-level"] .fabricate-picker-row):has(> [data-lab-picker-row="standing-signed"] .fabricate-picker-row):has(> [data-lab-picker-row="adder"] .manager-recipe-kind-adder) > [data-lab-picker-row="formula"] input.fab-expr-input`,
    expectContained: [
      ...PICKER_ROW_KEYS.map((key) => ({ container: PICKER_ROWS_GROUND, target: PICKER_ROW(key) })),
      { container: '.window-content', target: PICKER_ROWS_GROUND },
    ],
    position: PICKER_ROWS_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
    // foundry-native, the palette whose kind tones read lowest on a plate; hearth-herb, a light one.
    themeVariants: ['foundry-native', 'hearth-herb'],
  }),
  managerCase({
    id: 'manager-published-data-table-specimen',
    label:
      "Specimen, mounted through the published seam — a table and a set picker in a 640px column on the window's --fab-bg-1 ground, each a published component whose state the companion holds. The table is captioned Claims with its count 3 and four columns: Claim, the row header, each name a plain button drawn as its text; Standing, a row-density chip, Held on the positive tone, Open untoned and Lapsed on the neutral tone; Yield, a mono figure at the column's end reading 1,240, 86 and 0; and an unlabelled actions column whose header is named Actions. Each row ends with its three actions 4px apart, a 28px ghost icon button Release claim, a 28px worded button Renew and a 28px ghost icon button Transfer claim drawn unavailable, dimmed with no edge and no ground, as quiet as the live ghost beside it. Brinemoor is the selected row, its accent bar on the first cell, and Cinderreach is toned danger, its soft ground and bar, its neutral Lapsed chip on the chip's own ground. Below it the Tracking table's Work column is a progress cell: Wren's row stacks three compact bars, Tend the Herb Garden at 25%, Forge blades for the guild caravan at 50% and Map the valley at 100%, each a label, a 6px track and its mono percentage, the middle one led by an info-toned list-density GROUP chip before its label, then a muted +2 more line, and Idrin's row holds one bar, Rest at 80%, and Quill's row, with nothing underway, reads Nothing underway as one muted line. Its Guild column is muted text: Wren's cell reads Ashfall Company over a second line, Since the thaw, and Idrin's reads Brinemoor Watch, both in the muted ink, and Quill's is empty. Below that the picker captioned Holdings draws three tokens, Ashfall, Brinemoor and Cinderreach, the count +2 more and the dashed Add a holding button. The frame cannot show the actions' names and tooltips, the unavailable one's reason, the row header each action is described by, the ids each action carries or the press each hands back, which the mounted suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-data-tables' },
    steps: [],
    // The unavailable action in the toned row, beside the picker's token run.
    expectSelector: `body:has(${DATA_TABLE_TARGET('picker')} .fabricate-set-picker) ${DATA_TABLE_TARGET('table')} .fabricate-data-table-row.is-tone-danger .fabricate-data-table-actions > .fabricate-icon-button.is-unavailable`,
    expectContained: [
      ...['table', 'tracking', 'picker'].map((key) => ({
        container: DATA_TABLES_GROUND,
        target: DATA_TABLE_TARGET(key),
      })),
      { container: '.window-content', target: DATA_TABLES_GROUND },
    ],
    position: DATA_TABLES_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-data-table-identity-specimen',
    label:
      "Specimen, mounted through the published seam — one Characters table six times on the window's --fab-bg-1 ground, in columns 1060px wide, then 960 and 760px side by side, then 600, 440 and 360px side by side. Its row header is an identity cell with a 240px floor, each a plain selection button: Wren Ashdown, a 28px round portrait of a cave mouth, with Ashfall Company in muted ink under the name at weight 600; Idrin Vale, a 28px square record tile with a wizard's hat glyph over No party, the selected row with its accent bar and No party in the secondary ink; Quill, whose art names a missing file, a round tile reading QU with no line under it; and Orrin Halloway of the Brindle Road Wardens, Keeper of Lanterns, on the danger row's soft ground with its danger bar, the name and its long second line each cut with an ellipsis inside the column. The 1060px copy draws every column: Party, Underway, a mono figure at the column's end, Awaiting, Last seen and the State chip, Needs you on the warning tone, Underway untoned, Idle neutral and Missing on the danger tone. Each narrower copy draws one column fewer: the 960px copy drops Party, the 760px copy Underway too, the 600px copy Awaiting too and the 440px copy Last seen too, so it draws Character and State alone. The 360px copy, too narrow for the two floors, keeps both and scrolls sideways, its State column cut at the copy's right edge. After two steps: Tab from Idrin Vale's button in the 1060px copy, so Quill's button carries the keyboard ring around its tile and name and its row is selected; and the pointer resting on Wren Ashdown's row in the 960px copy, drawn in the hover ground with its second line in the secondary ink. The frame cannot show the accessibility tree, which drops each hidden header and its cells together, nor the presses; the mounted and rendered suites read all three",
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-data-table-identity' },
    steps: [
      { selector: IDENTITY_BUTTON(1060, 2), press: 'Tab' },
      { selector: `${IDENTITY_COPY(960)} tbody tr:nth-child(1)`, hover: true },
    ],
    // The narrowest copy's identity row header, inside a table that has stopped drawing its rungs.
    expectSelector: `${IDENTITY_COPY(360)} .fabricate-data-table.has-hide-below th[scope="row"] > button [data-data-table-identity]`,
    expectContained: [
      ...[1060, 960, 760, 600, 440, 360].map((width) => ({
        container: IDENTITY_GROUND,
        target: IDENTITY_COPY(width),
      })),
      { container: '.window-content', target: IDENTITY_GROUND },
    ],
    // Every copy's drawn headers share one line, and the 360px copy keeps its Character column's
    // 240px floor, so it scrolls sideways.
    expectLayout: {
      containerSelector: IDENTITY_GROUND,
      oneLineRows: `${IDENTITY_GROUND} thead tr`,
      minInlineSize: { selector: `${IDENTITY_COPY(360)} thead th:first-child`, pixels: 240 },
    },
    position: IDENTITY_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-data-table-fill-specimen',
    label:
      "Specimen, mounted through the published seam — four Characters tables on the window's --fab-bg-1 ground, each in a box 600px wide and 380px tall, two by two. The three filled tables draw no caption, their heading and count hidden, and open on a header row, Character, Underway and Awaiting action, with 12px of room above its labels and 12px below; the unfilled one draws its Characters 4 heading over a header row set close beneath it. Top left, three rows fill the box: Akra 1, Brannoc 2 and Sela 3, each a 28px initials portrait over The Ashen Company or No party, with Reported done on the info tone in Brannoc's Awaiting cell, then empty frame down to the pager pinned at the box's foot, reading Showing 1–3 of 3 and Page 1 of 1, its arrows disabled, with the 10, 25 and 50 page sizes and 50 chosen. Top right, forty rows scrolled halfway: the header row stays at the top on the frame's own opaque ground with rows passing beneath it, Idrin 20 the selected row with its accent bar, and some rows on the info or danger soft ground with their bars; every fourth row's Underway reads 3 with an At limit chip on the warning tone beside it; the pager stays at the box's foot reading Showing 1–40 of 40. The scrolling region carries the keyboard's accent ring inside the frame. Bottom left, an unfilled table of four rows at its own height, Tomas 4's Underway reading 3 with the At limit chip after it on the same line. Bottom right, a filled table with no row: the empty panel, No character matches with its hint, and a Clear search button led by an xmark glyph, the pager still at the foot reading Showing 0–0 of 0. The frame cannot show the region's name, the tab stop the scrolling region gives up when its rows fit, or the scroll itself, which the mounted and rendered suites read",
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-data-table-fill' },
    // Keys move focus into the long table's scrolling region, so it draws the keyboard's ring.
    steps: [
      {
        selector: `${FILL_BOX('many')} .fabricate-data-table-scroll[tabindex]`,
        press: 'ArrowRight',
      },
    ],
    // The long table, scrolled halfway, holding its Tab stop.
    expectSelector: `${FILL_BOX('many')} .fabricate-data-table.is-fill > .fabricate-data-table-scroll[tabindex="0"][data-lab-scrolled]`,
    expectContained: [
      ...['few', 'many', 'chip', 'empty'].map((key) => ({
        container: FILL_GROUND,
        target: FILL_BOX(key),
      })),
      { container: '.window-content', target: FILL_GROUND },
    ],
    position: FILL_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  dividedLogListCase(
    1280,
    "Specimen, mounted through the published seam — a companion's History in a published card that is fill and flush, 440px tall: the card's 1px border at radius 11 on --fab-bg-2, holding a divided log list of five ended pieces of work that runs to the card's edges and, at the card's foot, a compact pager at its edge, its rule spanning the card. The rows draw no card each, ruled apart by one hairline, the first unruled. Each row leads with a bare outcome glyph in its ink, a green check, a red cross or a grey walking figure, then the name in bold, any outcome or Group chip beside it, then the person in the secondary ink, and the date in mono at the row's far edge just before its eye-slash Hide button, or the eye Show button on the hidden row. Under the line: The Apothecary's Standing Order's 60 gp reward chip; Charcoal for the Forge on its danger fill with a Failed chip and a REASON line; Rebuild the Tavern on the darkest ground, its name secondary, a Group chip, a Raven feather reward and a struck Raven ink; Tend the Herb Garden's long name with its Medicinal herbs chip; Clear the Old Well with a Given up chip. The page is short, so blank card lies between the last row and the pager, which reads Showing 1–5 of 9 with its arrows and the 5, 10 and 25 sizes. The frame cannot show the spoken declined after the struck chip"
  ),
  dividedLogListCase(
    480,
    "Specimen, mounted through the published seam — the same filled flush card in a 480px window. The rows still run to the card's edges, ruled apart; where a name and its chips leave no room, the person and the date drop onto a second line: Tend the Herb Garden's long name wraps beside its check, and Wren of the Long Road sits under it with Day 6 at the far edge beside the Hide button. Nothing spills past the card, and the pager stays at its foot"
  ),
  dividedLogListCase(
    260,
    "Specimen, mounted through the published seam — the same card in a 260px window, a column as narrow as a 480px Manager's. Every glyph stays beside its name, each name wraps there and is never cut, its chips wrap under it, and only the person and the date move to the next line. The rows overflow the card's body, so they scroll under the pager, which stays at the card's foot with its rule across the full width, its range, arrows and sizes wrapping inside it"
  ),
  managerCase({
    id: 'manager-published-ordered-fields-specimen',
    label:
      "Specimen, mounted through the published seam — four published components in two 380px columns on the window's --fab-bg-1 ground. Top left, a numbered sortable list named Forging stages of three rows, each with its grip, rocker, chevron and delete: Draw the billet over its muted 2 hours at the forge detail, open, its body holding the companion's own paragraph about heating the bar, which wraps inside the row; Fold and quench over Oil, then brine; and Temper the blade, both closed. Top right, a link field in its missing face, on the danger ground with its alert glyph, naming Lost ingot over its uuid and the hint The linked item no longer exists, with Relink the ingot and its unlink action. Bottom left, a table captioned Claims with no rows, drawing the empty panel's glyph, No claims match. and its hint over a centred neutral Clear the search button. Bottom right, a signed stepper reading −3 with the true minus. The frame cannot show the names, the press each hands back or the drop each field takes, which the mounted suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`, in states no one screen draws together.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-ordered-fields' },
    steps: [],
    // Every target the fixture's effect filled: the open body's note, the missing field, the empty action and the stepper.
    expectSelector: `${ORDERED_FIELDS_GROUND}:has(> [data-lab-ordered-field="sortable"] [data-lab-ordered-note="draw"]):has(> [data-lab-ordered-field="link"] [data-item-drop-zone-relink]):has(> [data-lab-ordered-field="table"] .manager-empty button) > [data-lab-ordered-field="stepper"] input[role="spinbutton"]`,
    expectContained: [
      ...ORDERED_FIELD_KEYS.map((key) => ({
        container: ORDERED_FIELDS_GROUND,
        target: ORDERED_FIELD(key),
      })),
      { container: '.window-content', target: ORDERED_FIELDS_GROUND },
    ],
    position: ORDERED_FIELDS_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-choice-groups-specimen',
    label:
      "Specimen, mounted through the published seam — four choice groups in two columns on the window's --fab-bg-1 ground, the ingredient side left and the result side right, each in a 580px target, each a published ChoiceGroup whose mapped group the companion holds. Reading the left column top to bottom: the accent-bordered Any one of box on the ingredient side, its pill beside the companion's hint, the smith uses whichever one is to hand, over a component row naming Iron ingot with an amount of two and a tool row, its kind select reading the companion's word Implement, naming Tongs with no amount, then the dashed Another adder; a bare ingredient row naming Coal with an amount of three and its or… trigger at its end. Then the right column: the result-side box under its award header, Any one of chosen, Rolled chosen and the selection formula 1d6, over an Iron ingot member whose range reads 1 to 3 and a Coal member of two whose range reads 4 to 6, each range after a divider at the row's end, then the dashed Alternative adder; and below it a second result-side box set to Up to N of with a count of two, Unique and Rolled, its selection formula 1d6 + marked invalid with its problem beneath and the help line saying it awards up to 2 of these, over an Iron ingot member whose range reads 1 to 4 and a Coal member whose range reads 3 to 6, both ranges marked invalid with the overlap stated under each. The frame cannot show the accessible names, the open menus and lists, or the focus an appended member takes, which the mounted suites read",
    // Beyond the smoke: a companion mounts each through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-choice-groups' },
    steps: [],
    // Every target the fixture's effect filled: the box, the bare row, the rolled box's ranges and the fault box's invalid formula.
    expectSelector: `${CHOICE_GROUPS_GROUND}:has(> [data-lab-choice-group="box"] .fabricate-choice-group.has-alternatives):has(> [data-lab-choice-group="bare"] .fabricate-choice-group .fabricate-picker-row):has(> [data-lab-choice-group="rolled"] .fabricate-choice-group.is-result-group [data-recipe-range-cell]) > [data-lab-choice-group="fault"] .fabricate-choice-group [data-recipe-group-selection][aria-invalid="true"]`,
    expectContained: [
      ...CHOICE_GROUP_KEYS.map((key) => ({
        container: CHOICE_GROUPS_GROUND,
        target: CHOICE_GROUP(key),
      })),
      { container: '.window-content', target: CHOICE_GROUPS_GROUND },
    ],
    position: CHOICE_GROUPS_WINDOW,
    kinds: ['manager', 'specimen'],
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-validation-surface-specimen',
    label:
      "Specimen, mounted through the published seam — one validation summary in a 540px target on a 560px column of the window's --fab-bg-1 ground, a published EditorValidationSurface whose words the companion passes. Reading top to bottom: the companion's heading Reagent checks and its intro in the muted ink; the blocked verdict, its danger medallion beside the line Not ready to brew and the sentence beneath it, then three count tiles captioned in the companion's words, Ready 1, Notes 1 and Blockers 1; then the Inputs group under its kicker, its blocking row, Iron filings have no source, drawn first with its detail in the muted ink, the companion's verb Open and the Blocks enable pill in Fabricate's English, above its passing row, Every input names a reagent, which draws no button; then the Outputs group, its warning row Slag has no use carrying the row's own verb Fix and the Warning pill. The frame cannot show each button's name, the verb and the row's subject, or the target and address a press hands back, which the mounted suites read",
    // Beyond the smoke: a companion mounts it through `api.ui`.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-validation-surface' },
    steps: [],
    // The surface the fixture's effect drew, its blocking row ranked first in the Inputs group.
    expectSelector: `${VALIDATION_TARGET} .fabricate-validation [data-validation-group="inputs"] .manager-recipe-val-row.is-block:first-child`,
    expectContained: [
      { container: VALIDATION_GROUND, target: VALIDATION_TARGET },
      { container: '.window-content', target: VALIDATION_GROUND },
    ],
    position: VALIDATION_WINDOW,
    kinds: ['manager', 'specimen'],
    // `EditorValidationSurface.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
  managerCase({
    id: 'manager-published-armed-danger-row-specimen',
    label:
      "Specimen, mounted through the published seam — six states of one published ArmedDangerButton in one 520px column on the window's --fab-bg-2 ground. Idle, first: the single danger button, Fail, with its trash glyph, at rest with a keep label stated, which draws no row until it is armed. Then, each armed with a keep label and so drawn as a confirm row at the 28 rung. Fail: a muted consequence sentence, the ghost Keep it and a danger Confirm failure with its cross glyph. Award: the same, with an accent Confirm award in the primary fill and a trophy glyph. Busy: the fail row mid-write, its confirm reading Failing with a spinner and Keep it dimmed, nothing able to disarm it. Extend: the sentence Give them more time, then a duration chip reading 2 days from a published DurationField in the row's field slot, Keep it, and an accent Extend with a clock glyph. The same Extend sits again in a 240px well, where the duration chip drops to its own line above Keep it and Extend, which stay together and hold the focus ring. The frame cannot show the focus rules, the disarms or the open duration panel, which the mounted suite reads",
    // Beyond the smoke: a companion mounts it through `api.ui`, in states no one screen draws together.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-armed-danger-row' },
    steps: [],
    // Every row the fixture's effect drew, the last holding the field's trigger.
    expectSelector: `${ARMED_ROWS_GROUND}:has(> [data-lab-armed-row="idle"] button[data-armed="false"]):has(> [data-lab-armed-row="busy"] .fab-armed-row [aria-busy="true"]):has(> [data-lab-armed-row="fail"] .fab-armed-row .is-danger):has(> [data-lab-armed-row="award"] .fab-armed-row .is-primary):has(> [data-lab-armed-row="extend"] .fab-armed-row [data-recipe-duration-trigger]) > [data-lab-armed-row="narrow"] .fab-armed-row [data-recipe-duration-trigger]`,
    expectContained: [
      ...ARMED_ROW_KEYS.map((key) => ({ container: ARMED_ROWS_GROUND, target: ARMED_ROW(key) })),
      { container: '.window-content', target: ARMED_ROWS_GROUND },
    ],
    position: ARMED_ROWS_WINDOW,
    kinds: ['manager', 'specimen'],
    // `ArmedDangerButton.svelte` is a broad signal, routed here by its `BROAD_SIGNAL_CASE_OVERRIDES` entry.
    sourceMatches: PUBLISHED_SEAM_SOURCES,
  }),
]);
