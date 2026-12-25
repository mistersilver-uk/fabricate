/**
 * Specimens of the published seam's standalone style root: the entries that state one, mounted by
 * `tests/view-lab/fixtures/PublishedStandalone.svelte` into targets with no Fabricate root above
 * them, in the classless companion frame and its light scheme, with a select, an icon picker, an
 * action menu and a dialog opened on the standalone layer, and under the player window's root.
 */

import { ANCHORED_POPOVER_SOURCES } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

/**
 * The seam, its lazy loading, its prop kinds, its callbacks, its values, its overlay chain, its
 * standalone style root, its item slots, its manifest, its adapter and its host: each redraws what
 * it mounts.
 */
export const PUBLISHED_SEAM_SOURCES = Object.freeze([
  /^src\/ui\/publishedComponentSeam\.js$/,
  /^src\/ui\/publishedComponentLoading\.js$/,
  /^src\/ui\/publishedComponentProps\.js$/,
  /^src\/ui\/publishedComponentCallbacks\.js$/,
  /^src\/ui\/publishedComponentValues\.js$/,
  /^src\/ui\/publishedComponentOverlays\.js$/,
  /^src\/ui\/publishedComponentStandaloneRoot\.js$/,
  /^src\/ui\/publishedComponentManifest\.js$/,
  /^src\/ui\/publishedRequirementEditorManifest\.js$/,
  /^src\/ui\/publishedTableManifest\.js$/,
  /^src\/ui\/publishedListManifest\.js$/,
  /^src\/ui\/publishedOrderedManifest\.js$/,
  /^src\/ui\/publishedHeaderManifest\.js$/,
  /^src\/ui\/publishedComponentItemSlots\.js$/,
  /^src\/ui\/publishedComponents\.svelte\.js$/,
  /^src\/ui\/svelte\/published\/PublishedComponentHost\.svelte$/,
]);

/** The seam's own sources, and the standalone layer's host, for a case that draws on that layer. */
export const STANDALONE_LAYER_SOURCES = Object.freeze([
  ...PUBLISHED_SEAM_SOURCES,
  /^src\/ui\/svelte\/util\/overlayHost\.js$/,
]);
/** And the positioning seam, for a case that opens an anchored panel there. */
export const OPEN_PANEL_SOURCES = Object.freeze([
  ...STANDALONE_LAYER_SOURCES,
  ...ANCHORED_POPOVER_SOURCES,
]);

/**
 * The standalone fixture's ground, its four columns, one target by key, the style root the seam
 * writes in it, and the player window's root.
 */
const STANDALONE_GROUND = '[data-lab-standalone-ground]';
const STANDALONE_COLUMNS = Object.freeze(
  [1, 2, 3, 4].map((column) => `${STANDALONE_GROUND} > [data-lab-standalone-column="${column}"]`)
);
const STANDALONE_TARGET = (key) => `[data-lab-standalone-target="${key}"]`;
const STANDALONE_ROOT = '.fabricate.fabricate-standalone-root';
/** The Downtime log's first entry's row action named `label`. */
const LOG_ACTION = (label) =>
  `${STANDALONE_TARGET('log')} .fab-log-list-item:first-child .fab-log-list-actions [aria-label="${label}"]`;
const FABRICATE_WINDOW = '.fabricate.fabricate-app';

/**
 * What each target draws, column by column: the controls and the toggle cards' switches, the
 * companion's line in the card's well, its input in the field's slot, the search input and the
 * duration field's trigger; then the
 * stepper's input, the chosen segment, the chosen card, the selected tab, the pager's page-size
 * control, a card's switch, a ticked checkbox's box, an open disclosure's head and the typeahead's
 * input; then the select's, the icon picker's and the action menu's triggers, the opener, the
 * closed dialog's `null`, which draws nothing in its target, two more cards' switches, the
 * closed popover's hidden element and the swatch strip's checked swatch; then the danger press,
 * the selected log entry's open control, the clock's label and the filter bar's search box.
 */
const STANDALONE_DRAWN = Object.freeze([
  Object.freeze({
    button: '.fabricate-button',
    'icon-button': '.fabricate-icon-button',
    toggle: '.manager-status-toggle-track',
    'toggle-switch': '.manager-status-toggle-track',
    'toggle-card': '.fabricate-toggle-card .manager-status-toggle-track',
    card: '.fabricate-card .fab-well p',
    field: '.fabricate-field input[type="text"]',
    search: '.fabricate-search input[type="search"]',
    duration: '.fabricate-duration-field.is-popover .fabricate-duration-field-trigger',
  }),
  Object.freeze({
    stepper: '.fab-stepper input[type="number"]',
    segmented: '.manager-segmented .manager-segment.is-active',
    cards: '.fabricate-option-cards .manager-resolution-option.is-active',
    tabs: '.fabricate-tabs [role="tab"][aria-selected="true"]',
    pager: '.fabricate-pagination [data-pagination-size]',
    'toggle-card-off': '.fabricate-toggle-card .manager-status-toggle-track',
    checkbox: '.fab-selection-checkbox .fab-selection-check.is-checked',
    disclosure: '.fabricate-disclosure.is-open .fabricate-disclosure-head',
    typeahead: '.fabricate-typeahead-control .fabricate-search input[type="search"]',
  }),
  Object.freeze({
    select: '.fabricate-select .fabricate-select-trigger',
    'icon-picker': '.fabricate-icon-picker .essence-icon-picker-trigger',
    menu: '.fabricate-action-menu .fabricate-icon-button',
    opener: '.fabricate-button',
    modal: null,
    'toggle-card-bare': '.fabricate-toggle-card .manager-status-toggle-track',
    'toggle-card-long': '.fabricate-toggle-card .manager-status-toggle-track',
    popover: '.fabricate-popover-origin[hidden]',
    swatches: '.fabricate-tint-swatches [role="radio"][aria-checked="true"]',
  }),
  Object.freeze({
    danger: 'button[data-armed="false"]',
    log: '.fab-log-list .fab-log-list-open[aria-pressed="true"]',
    clock: '.fab-world-clock-chip .fab-world-clock-label',
    filter: '.fabricate-filter-bar input[type="search"]',
  }),
]);
/** Each drawing `within` its target, and each target that draws nothing `closed`. */
const holdingDrawn = (within, closed) =>
  STANDALONE_DRAWN.flatMap((column, index) =>
    Object.entries(column).map(([key, drawn]) => {
      const target = `> [data-lab-standalone-column="${index + 1}"] > ${STANDALONE_TARGET(key)}`;
      return drawn ? `:has(${target}${within}${drawn})` : `:has(${target}${closed})`;
    })
  ).join('');

/** A drawing directly under the style root the seam wrote in its target. */
const UNDER_STANDALONE_ROOT = ` > ${STANDALONE_ROOT} `;

/**
 * A ground with no `.fabricate` on it or above it, so none above a target, holding each drawing
 * directly under the style root the seam wrote in its target, the closed dialog's root empty, and
 * none inside the card or the field, so the well mounted in the card's slot and the field's own
 * content wrote none.
 */
const STANDALONE_BARE = `${STANDALONE_GROUND}:not(.fabricate, .fabricate *)${holdingDrawn(UNDER_STANDALONE_ROOT, ` > ${STANDALONE_ROOT}:empty`)}:not(:has(.fabricate-card ${STANDALONE_ROOT})):not(:has(.fabricate-field ${STANDALONE_ROOT}))`;

/** The same ground under the player window's Fabricate root, with no style root written in it. */
const STANDALONE_IN_WINDOW = `${FABRICATE_WINDOW} ${STANDALONE_GROUND}:not(:has(${STANDALONE_ROOT}))${holdingDrawn(' ', ':empty')}`;

/**
 * Wide enough for the four columns, 380px a column beside the three that fitted at 1200, and tall
 * enough for the longest: the second column's nine targets measured 629px against a 602px content
 * area at 640, so 760 leaves its content about 90px of headroom, under the viewport's 1002px
 * ceiling.
 */
const STANDALONE_WINDOW = Object.freeze({ width: 1580, height: 760 });

/** The standalone layer's panel, in the container the seam mounts there, of the class `panel`. */
const STANDALONE_LAYER_PANEL = (panel) =>
  `body > .fabricate.fabricate-standalone-overlay > div > ${panel}`;

/** The trigger `part` drawn under the style root in the target `key`, while it is expanded. */
const EXPANDED_UNDER_ROOT = (key, part) =>
  `${STANDALONE_TARGET(key)} > ${STANDALONE_ROOT} ${part}[aria-expanded="true"]`;

/** Each column inside the window's content, so a column the window clips fails the capture. */
const STANDALONE_CONTAINMENT = Object.freeze(
  STANDALONE_COLUMNS.map((target) => ({ container: '.window-content', target }))
);

/** A case in the classless companion frame; the light one differs from the dark by the page's colour scheme alone. */
const standaloneCase = (entry) => ({
  app: 'fabricate-standalone-companion',
  publish: true,
  reaches: 'beyond',
  smokeLabels: [],
  steps: [],
  expectSelector: STANDALONE_BARE,
  expectContained: STANDALONE_CONTAINMENT,
  position: STANDALONE_WINDOW,
  kinds: ['standalone', 'specimen'],
  sourceMatches: STANDALONE_LAYER_SOURCES,
  ...entry,
});

export const CASES = Object.freeze([
  standaloneCase({
    id: 'published-standalone',
    label:
      'Specimen, mounted through the published seam — the twenty-seven entries that state a standalone style root, each in a target of its own under a classless window frame with no Fabricate root above it, in four 360px columns on a --fab-bg-1 ground the companion paints, because the style root paints none: in the first column, top to bottom, a primary Button, an IconButton, a StatusToggle on, a StatusToggle off that announces as a switch, a ToggleCard titled Spend when this stage begins with its second line and a hammer glyph, its switch on, an InspectorCard holding a Well labelled Chosen reagents and a line of the companion’s own text, a Field holding the companion’s caption Batch name over an empty text input with a placeholder and a hint, and an empty SearchField with a placeholder, then the Steeping time DurationField’s chip trigger reading 6 hours with its clock glyph; in the second, a Stepper at 3 between 0 and 10, a SegmentedControl of three options with the first selected, a RadioCardGroup of two cards with icons and descriptions with the first chosen, an EditorTabs strip of three tabs with an icon on the first and the second active, and a Pagination on the first page of 42 at 10 a page with the sizes 10, 25 and 50, its bar wrapped to the column, a ToggleCard with its switch off, a SelectionCheckbox labelled Award the recipe’s ingredients first, ticked, a Disclosure titled Ironwrights’ Guild, open on its line Holds the forges on the east quay, and an empty Typeahead with a placeholder; in the third, the Method Select showing Forge, the Tonic icon IconPicker showing the flask, the Tonic actions ActionMenu trigger, the companion’s Rename the tonic opener, a published Button, and the Rename the tonic Modal, drawn closed, which draws nothing in its target, then a ToggleCard with no glyph, a ToggleCard whose long title wraps, with one unspaced run of it breaking at the card’s edge, the Adjust the batch Popover, drawn closed, which draws only a hidden element in its target, and the Activity colour TintSwatches, its ten swatches in two rows with Rose checked in its inset ring; in the fourth, the Clear the log ArmedDangerButton at rest, the Downtime log LogList of two entries, Brewed a moonpetal tonic selected, led by its flask in the success ink, with Aldric Vane before its time, its Success outcome and its Group tag beside its name, which ellipsizes so its Hide entry action, an eye under a slash, and its Delete entry action, unavailable with the reason Kept while the party shares it, keep the line, its 50 gp, Brewing +1 and struck Moonpetal chips under the line, Moonpetal saying declined to a screen reader,, and its details, the sentence They chose the silver flask. and the Cost kicker over 2 days and 30 gp, over Rested at the east quay, hidden, so drawn on the deepest ground behind a dashed edge with its name in the secondary ink, with its own Show entry and Reopen actions in place of the list’s, the Day 4 WorldClockChip reading Dusk and the Filter the log FilterBar holding a published SearchField, empty, with its placeholder Find an entry. The seam wrote one style root in each of the thirty-one targets, the closed dialog’s empty, and none for the well in the card, the field’s content or the search field in the filter bar; the ink is the root’s and the typeface is the window’s own. The frame is the evidence for the dark page; the measured equality with the in-window frame is the rendered suite’s',
    // Beyond the smoke: a companion mounts them through `api.ui` into a target with no Fabricate root.
    query: { specimen: 'published-standalone' },
  }),
  standaloneCase({
    id: 'published-standalone-light',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries and four columns, in Foundry’s light application theme, so the window is light around the --fab-bg-1 ground: the style root states the dark scheme and the Fabricate ink for the content, and the companion’s line of text in the well’s slot, its caption and hint in the field’s slot read in that ink on the dark ground, and the card descriptions and the pager’s summary on their own fills',
    // Beyond the smoke: Foundry’s light theme is a condition the smoke never walks.
    query: { specimen: 'published-standalone', colorScheme: 'light' },
  }),
  standaloneCase({
    id: 'published-standalone-select-open',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: a press on the Method select at the top of the third column, whose target has no Fabricate root, so its trigger is drawn under the style root and its list opened on the standalone layer over the window. The list reads Forge, ticked and filled as the chosen row, then Brew and By hand, below the trigger; the frame is the evidence that the layer draws it, and the measured equality with the player window’s list is the rendered suite’s',
    // Beyond the smoke: a companion opens a select it mounted through `api.ui`.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: `${STANDALONE_TARGET('select')} .fabricate-select-trigger` }],
    expectSelector: `body:has(${EXPANDED_UNDER_ROOT('select', '.fabricate-select-trigger')}) > .fabricate.fabricate-standalone-overlay > div > .fabricate-select-popover [data-popover-option="forge"][aria-selected="true"]`,
    expectCenterHit: `${STANDALONE_LAYER_PANEL('.fabricate-select-popover')} [data-popover-option="brew"]`,
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  standaloneCase({
    id: 'published-standalone-icon-picker-open',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: Enter pressed on the Tonic icon picker in the third column, whose target has no Fabricate root, so its list opened on the standalone layer over the window with focus in its query field, which shows the accent border and the placeholder hidden while it holds focus. The flask row is pinned first and selected, above the vocabulary’s first glyphs; the frame is the evidence that the layer draws it, and the measured equality with the player window’s list is the rendered suite’s',
    // Beyond the smoke: a companion opens an icon picker it mounted through `api.ui`.
    query: { specimen: 'published-standalone' },
    steps: [
      {
        selector: `${STANDALONE_TARGET('icon-picker')} .essence-icon-picker-trigger`,
        press: 'Enter',
      },
    ],
    expectSelector: `body:has(${EXPANDED_UNDER_ROOT('icon-picker', '.essence-icon-picker-trigger')}) > .fabricate.fabricate-standalone-overlay > div > .fabricate-icon-picker-popover .essence-icon-picker-option.pinned[aria-selected="true"]`,
    expectCenterHit: `${STANDALONE_LAYER_PANEL('.fabricate-icon-picker-popover')} .essence-icon-picker-option.pinned`,
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  standaloneCase({
    id: 'published-standalone-action-menu-open',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: Enter pressed on the Tonic actions trigger in the third column, whose target has no Fabricate root, so its menu opened on the standalone layer over the window, lined up with the trigger’s start edge, with focus on Duplicate tonic, which takes the raised fill and the 1px accent ring inside its edge. Archive tonic is dimmed and Delete tonic is in the danger ink; the frame is the evidence that the layer draws the menu where it was measured, and the measured equality with the player window’s menu is the rendered suite’s',
    // Beyond the smoke: a companion opens an action menu it mounted through `api.ui`.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: `${STANDALONE_TARGET('menu')} .fabricate-icon-button`, press: 'Enter' }],
    expectSelector: `body:has(${EXPANDED_UNDER_ROOT('menu', '.fabricate-icon-button')}) > .fabricate.fabricate-standalone-overlay > div > .fabricate-action-menu-panel button.manager-action-menu-item[data-action-menu-focused]`,
    expectCenterHit: `${STANDALONE_LAYER_PANEL('.fabricate-action-menu-panel')} button.manager-action-menu-item.is-danger`,
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  standaloneCase({
    id: 'published-standalone-modal-open',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: a press on the companion’s Rename the tonic opener, a published Button whose callback passed open true to the Modal mounted closed below it, whose target has no Fabricate root, so its dialog opened on the standalone layer, centred in the viewport above the window. The dialog’s header band reads Rename the tonic over Shown to every player beside its close glyph, and its body the companion’s line Choose the name the whole table will read; the frame is the evidence that the layer draws it, and the measured equality with the player window’s dialog is the rendered suite’s',
    // Beyond the smoke: a companion opens a dialog it mounted through `api.ui`.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: `${STANDALONE_TARGET('opener')} .fabricate-button` }],
    expectSelector: `body:has(${STANDALONE_TARGET('modal')} > ${STANDALONE_ROOT}) > .fabricate.fabricate-standalone-overlay > div > .fabricate-modal[aria-label="Rename the tonic"] .manager-modal-body p`,
    expectCenterHit: `${STANDALONE_LAYER_PANEL('.fabricate-modal')} [data-manager-modal-close]`,
    sourceMatches: STANDALONE_LAYER_SOURCES,
  }),
  standaloneCase({
    id: 'published-standalone-duration-field-open',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: a press on the Steeping time duration field’s chip trigger at the foot of the first column, whose target has no Fabricate root, so its panel opened on the standalone layer under the trigger. The panel is the shared popover’s surface holding five unit cards, Year, Month, Day, Hour and Minute, each a vertical stepper, the Hour card reading 6 and the rest 0; the frame is the evidence that the layer draws the panel at its trigger, and the measured equality with the player window’s panel is the rendered suite’s',
    // Beyond the smoke: a companion opens a duration field it mounted through `api.ui`.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: `${STANDALONE_TARGET('duration')} .fabricate-duration-field-trigger` }],
    expectSelector: `body:has(${EXPANDED_UNDER_ROOT('duration', '.fabricate-duration-field-trigger')}) > .fabricate.fabricate-standalone-overlay > div > .fabricate-popover [data-recipe-duration-panel] [data-recipe-duration-unit="hours"] input[type="number"]`,
    expectCenterHit: `${STANDALONE_LAYER_PANEL('.fabricate-popover')} [data-recipe-duration-unit="hours"] [data-stepper-increment]`,
    sourceMatches: OPEN_PANEL_SOURCES,
  }),
  standaloneCase({
    id: 'published-standalone-log-action-focus',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: Tab from the Hide entry action of the Downtime log’s first entry, Brewed a moonpetal tonic, in the fourth column, which put keyboard focus on its Delete entry action, unavailable, so it keeps its Tab stop and carries the accent keyboard ring, 2px wide with 2px of ground between ring and face, at its dimmed ghost face. The action is described by the entry’s name and by its reason, Kept while the party shares it, which its tooltip text states after its name; the lab’s stand-in for Foundry’s tooltip manager records the keyboard focus’s tooltip and draws none, so the frame shows the ring and no tooltip, and the reason’s text is the case’s attribute check and the mounted suite’s',
    // Beyond the smoke: a companion’s unavailable row action under keyboard focus.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: LOG_ACTION('Hide entry'), press: 'Tab' }],
    expectSelector: `${LOG_ACTION('Delete entry')}[aria-disabled="true"]:focus-visible`,
    expectAttributes: [
      {
        selector: LOG_ACTION('Delete entry'),
        name: 'data-tooltip-text',
        value: 'Delete entry — Kept while the party shares it',
      },
    ],
  }),
  standaloneCase({
    id: 'published-standalone-log-open-focus',
    label:
      'Specimen, mounted through the published seam — the same twenty-seven entries in the classless companion frame, after one step: Tab from the Clear the log danger button at the top of the fourth column, which put keyboard focus on the Downtime log’s first entry, Brewed a moonpetal tonic, selected, so its open control carries the accent keyboard ring inside the entry’s accent edge, and its Hide entry and Delete entry actions, beside the control and outside the ring, keep their own Tab stops after it',
    // Beyond the smoke: a companion’s log entry under keyboard focus, its actions outside the ring.
    query: { specimen: 'published-standalone' },
    steps: [{ selector: `${STANDALONE_TARGET('danger')} button`, press: 'Tab' }],
    expectSelector: `${STANDALONE_TARGET('log')} .fab-log-list-open[aria-pressed="true"]:focus-visible`,
  }),
  playerCase({
    id: 'published-standalone-in-window',
    label:
      'Specimen, mounted through the published seam — the twenty-seven entries that state a standalone style root, each in a target of its own under the player window’s Fabricate root, as the reference for the two frames beside it, in four 360px columns on a --fab-bg-1 ground: in the first column, top to bottom, a primary Button, an IconButton, a StatusToggle on, a StatusToggle off that announces as a switch, a ToggleCard titled Spend when this stage begins with its second line and a hammer glyph, its switch on, an InspectorCard holding a Well labelled Chosen reagents and a line of the companion’s own text, a Field holding the companion’s caption Batch name over an empty text input with a placeholder and a hint, and an empty SearchField with a placeholder, then the Steeping time DurationField’s chip trigger reading 6 hours with its clock glyph; in the second, a Stepper at 3 between 0 and 10, a SegmentedControl of three options with the first selected, a RadioCardGroup of two cards with icons and descriptions with the first chosen, an EditorTabs strip of three tabs with an icon on the first and the second active, and a Pagination on the first page of 42 at 10 a page with the sizes 10, 25 and 50, its bar wrapped to the column, a ToggleCard with its switch off, a SelectionCheckbox labelled Award the recipe’s ingredients first, ticked, a Disclosure titled Ironwrights’ Guild, open on its line Holds the forges on the east quay, and an empty Typeahead with a placeholder; in the third, the Method Select showing Forge, the Tonic icon IconPicker showing the flask, the Tonic actions ActionMenu trigger, the companion’s Rename the tonic opener, a published Button, and the Rename the tonic Modal, drawn closed, which draws nothing in its target, then a ToggleCard with no glyph, a ToggleCard whose long title wraps, with one unspaced run of it breaking at the card’s edge, the Adjust the batch Popover, drawn closed, which draws only a hidden element in its target, and the Activity colour TintSwatches, its ten swatches in two rows with Rose checked in its inset ring; in the fourth, the Clear the log ArmedDangerButton at rest, the Downtime log LogList of two entries, Brewed a moonpetal tonic selected, led by its flask in the success ink, with Aldric Vane before its time, its Success outcome and its Group tag beside its name, which ellipsizes so its Hide entry action, an eye under a slash, and its Delete entry action, unavailable with the reason Kept while the party shares it, keep the line, its 50 gp, Brewing +1 and struck Moonpetal chips under the line, Moonpetal saying declined to a screen reader,, and its details, the sentence They chose the silver flask. and the Cost kicker over 2 days and 30 gp, over Rested at the east quay, hidden, so drawn on the deepest ground behind a dashed edge with its name in the secondary ink, with its own Show entry and Reopen actions in place of the list’s, the Day 4 WorldClockChip reading Dusk and the Filter the log FilterBar holding a published SearchField, empty, with its placeholder Find an entry. The seam wrote no style root, because the window is one; the frame shows what each draws in the window',
    // Beyond the smoke: a companion mounts them through `api.ui` into a target with a Fabricate root.
    reaches: 'beyond',
    smokeLabels: [],
    query: { specimen: 'published-standalone' },
    steps: [],
    expectSelector: STANDALONE_IN_WINDOW,
    expectContained: STANDALONE_CONTAINMENT,
    position: STANDALONE_WINDOW,
    kinds: ['standalone', 'specimen'],
    sourceMatches: STANDALONE_LAYER_SOURCES,
  }),
]);
