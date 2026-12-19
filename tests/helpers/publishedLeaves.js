/**
 * Each published leaf `tests/components/published-leaves-mounted.test.js` mounts through the seam:
 * its root, props and next, its two readings or a reader of the props, and its shell.
 */
import { flushSync } from '../../node_modules/svelte/src/index-client.js';

/** The anchor the popover leaf names, a companion's button the suite keeps in the document. */
export const LEAF_ANCHOR = 'leaf-popover-anchor';

/** Two options, each its required `value` and `label`. */
const BREAKAGE_OPTIONS = Object.freeze([
  { value: 'breakable', label: 'Breakable' },
  { value: 'immune', label: 'Immune' },
]);
const INGREDIENT_FILTERS = Object.freeze([
  { value: 'all', label: 'All' },
  { value: 'owned', label: 'Owned' },
]);
/** A table's two columns and one row, keyed by `id`, and a set picker's two options. */
const CLAIM_COLUMNS = Object.freeze([
  { key: 'name', label: 'Claim', rowHeader: true },
  { key: 'yield', label: 'Yield', cell: 'figure' },
]);
const CLAIM_ROWS = Object.freeze([{ id: 'ashfall', name: 'Ashfall', yield: '86' }]);
const CLAIM_OPTIONS = Object.freeze([
  { id: 'ashfall', label: 'Ashfall' },
  { id: 'brinemoor', label: 'Brinemoor' },
]);
/** A pager's seven labels, each its required final text. */
const REAGENT_PAGER_LABELS = Object.freeze({
  ariaLabel: 'Reagent pages',
  navLabel: 'Reagent page navigation',
  previousLabel: 'Previous reagents page',
  nextLabel: 'Next reagents page',
  perPageLabel: 'Per page',
  rangeTemplate: '{first}–{last} of {total} reagents',
  pageTemplate: 'Page {page} of {total}',
});
const REAGENT_PAGER = Object.freeze({
  totalCount: 60,
  pageSize: 25,
  pageSizeOptions: [10, 25, 50],
  ...REAGENT_PAGER_LABELS,
  onPageChange() {},
  onPageSizeChange() {},
});
/** An icon picker's published keys but its trigger's name. */
const REAGENT_ICON_PICKER = Object.freeze({
  value: 'fas fa-flask',
  onChange() {},
  listLabel: 'Reagent icons',
  searchLabel: 'Search reagent icons',
  noMatchesText: 'No reagent icon matches.',
});
/** Three menu commands, the second disabled and the third a danger, each its `id`, `label` and `icon`. */
const REAGENT_ACTIONS = Object.freeze([
  { id: 'duplicate', label: 'Duplicate reagent', icon: 'fas fa-copy' },
  { id: 'archive', label: 'Archive reagent', icon: 'fas fa-box-archive', disabled: true },
  { id: 'delete', label: 'Delete reagent', icon: 'fas fa-trash', danger: true },
]);
/** An open dialog with its required `title`, `closeLabel` and `onClose`. */
const MODAL_PROPS = Object.freeze({
  open: true,
  title: 'Rename the reagent',
  closeLabel: 'Close',
  onClose() {},
});
/** Two tabs, each its required `id` and `label`. */
const REAGENT_TABS = Object.freeze([
  { id: 'inputs', label: 'Inputs' },
  { id: 'outputs', label: 'Outputs' },
]);

/** Each leaf's root, props and next, its two readings or a reader of the props, and its shell. */
const CHOICE_OFFER = Object.freeze({
  kinds: ['component'],
  catalogue: {
    component: [
      { id: 'c-iron', label: 'Iron ingot', icon: 'fas fa-cube' },
      { id: 'c-coal', label: 'Coal', icon: 'fas fa-cube' },
    ],
  },
});
const CHOICE_IRON = Object.freeze({ kind: 'component', id: 'c-iron', quantity: 1 });
const CHOICE_COAL = Object.freeze({ kind: 'component', id: 'c-coal', quantity: 2 });

export const LEAVES = Object.freeze([
  {
    name: 'Avatar',
    root: '.fab-avatar',
    props: { name: 'Mira Voss' },
    next: { name: 'Tam Oakes' },
    read: (root) => root.querySelector('.fab-avatar-initials').textContent,
    drawn: ['MV', 'TO'],
  },
  {
    name: 'Medallion',
    root: '.fab-medallion',
    props: { size: 26 },
    next: { size: 26, icon: 'fas fa-gem' },
    read: (root) => root.querySelector('i').classList.contains('fa-gem'),
    drawn: [false, true],
  },
  {
    name: 'FillBar',
    root: '.fab-fill-bar',
    props: { value: 25 },
    next: { value: 64 },
    read: (root) => root.querySelector('.fab-fill-bar-fill').style.width,
    drawn: ['25%', '64%'],
  },
  {
    name: 'Meter',
    root: '.fab-meter',
    props: { value: 1, max: 4, label: 'Stamina' },
    next: { value: 3, max: 4, label: 'Stamina' },
    read: (root) => root.getAttribute('aria-valuenow'),
    drawn: ['1', '3'],
  },
  {
    name: 'BandedBar',
    root: '.fab-banded-bar',
    props: { rows: [{ name: 'Event chance', percent: 62 }] },
    next: { rows: [{ name: 'Event chance', percent: 20 }] },
    read: (root) => root.querySelector('[data-banded-bar-percent]').textContent,
    drawn: ['62%', '20%'],
  },
  {
    name: 'StatBox',
    root: '.fab-stat-box',
    props: { value: '12', label: 'Runs' },
    next: { value: '13', label: 'Runs' },
    read: (root) => root.querySelector('.fab-stat-box-figure').textContent,
    drawn: ['12', '13'],
  },
  {
    name: 'InfoStrip',
    root: '.fabricate-info-strip',
    props: { label: 'Conditions', facts: [{ value: 'Clear' }] },
    next: { label: 'Conditions', facts: [{ value: 'Storm' }] },
    read: (root) => root.querySelector('.fabricate-info-strip-value').textContent,
    drawn: (given) => given.facts[0].value,
  },
  {
    name: 'Kicker',
    root: '.fab-kicker',
    props: { children: 'Standing' },
    next: { children: 'Renown', tone: 'accent' },
    read: (root) => root.textContent,
    drawn: (given) => given.children,
  },
  {
    name: 'Chip',
    root: '.manager-chip',
    props: { children: 'Locked', tone: 'neutral', density: 'list' },
    next: { children: 'Open', tone: 'positive', density: 'list' },
    read: (root) => root.textContent,
    drawn: (given) => given.children,
  },
  {
    name: 'Rail',
    root: '.fab-rail',
    props: { label: 'Standing' },
    next: { label: 'Renown' },
    read: (root) => root.querySelector('.fab-rail-label').textContent,
    drawn: (given) => given.label,
  },
  {
    name: 'InspectorCard',
    under: 'fabricate',
    root: '.fabricate-card',
    props: {},
    next: { children: true },
    read: (root) => root.children.length,
    drawn: [0, 1],
  },
  {
    name: 'EmptyState',
    root: '.manager-empty',
    props: { title: 'No factions yet' },
    next: { title: 'No standing yet' },
    read: (root) => root.querySelector('h3').textContent,
    drawn: (given) => given.title,
  },
  {
    name: 'Notice',
    root: '.fab-notice',
    props: { title: 'Over the limit' },
    next: { title: 'Back under the limit' },
    read: (root) => root.querySelector('.fab-notice-title').textContent,
    drawn: (given) => given.title,
  },
  {
    name: 'Button',
    under: 'fabricate',
    root: '.fabricate-button',
    props: { children: 'Clear filters', onclick() {} },
    next: { children: 'Filters cleared', onclick() {} },
    read: (root) => root.textContent,
    drawn: (given) => given.children,
  },
  {
    name: 'StatusToggle',
    under: 'fabricate',
    root: '.fabricate-toggle',
    props: { on: false, label: 'Group by category', onclick() {} },
    next: { on: true, label: 'Group by category', onclick() {} },
    read: (root) => root.getAttribute('aria-pressed'),
    drawn: ['false', 'true'],
  },
  {
    name: 'Stepper',
    under: 'fabricate',
    root: '.fab-stepper',
    props: {
      value: 2,
      ariaLabel: 'Days to credit',
      decrementLabel: 'Decrease days to credit',
      incrementLabel: 'Increase days to credit',
      onChange() {},
    },
    next: {
      value: 3,
      ariaLabel: 'Days to credit',
      decrementLabel: 'Decrease days to credit',
      incrementLabel: 'Increase days to credit',
      onChange() {},
    },
    read: (root) => root.querySelector('input').value,
    drawn: ['2', '3'],
  },
  {
    name: 'SearchField',
    under: 'fabricate',
    root: '.fabricate-search',
    props: { ariaLabel: 'Search recipes', placeholder: 'Name or tag' },
    next: { value: 'iron', ariaLabel: 'Search recipes', placeholder: 'Name or tag' },
    read: (root) => root.querySelector('input').value,
    drawn: ['', 'iron'],
  },
  {
    name: 'Select',
    under: 'fabricate',
    root: '.fabricate-picker',
    props: {
      options: [
        { value: 10, label: 'Ten rows' },
        { value: 25, label: 'Twenty-five rows' },
      ],
      value: 10,
      ariaLabel: 'Rows per page',
      onChange() {},
    },
    next: {
      options: [
        { value: 10, label: 'Ten rows' },
        { value: 25, label: 'Twenty-five rows' },
      ],
      value: 25,
      ariaLabel: 'Rows per page',
      onChange() {},
    },
    read: (root) => root.querySelector('button').textContent.trim(),
    drawn: (given) => given.options.find(({ value }) => value === given.value).label,
  },
  {
    name: 'StageBars',
    root: '.fab-stage-bars',
    props: { stages: [{ name: 'Gather', value: 40 }], ariaLabel: 'Forging progress' },
    next: { stages: [{ name: 'Gather', value: 80 }], ariaLabel: 'Forging progress' },
    read: (root) => root.querySelector('[role="progressbar"]').getAttribute('aria-valuenow'),
    drawn: ['40', '80'],
  },
  {
    name: 'Field',
    under: 'fabricate',
    root: '.fabricate-field',
    props: { as: 'div', 'data-companion-field': 'name' },
    next: { as: 'div', 'data-companion-field': 'title' },
    read: (root) => root.getAttribute('data-companion-field'),
    drawn: (given) => given['data-companion-field'],
  },
  {
    name: 'Well',
    under: 'fabricate',
    root: '.fab-well',
    props: {},
    next: { label: 'Chosen reagents' },
    read: (root) => root.getAttribute('aria-label'),
    drawn: (given) => given.label ?? null,
  },
  {
    name: 'Callout',
    root: '.manager-callout',
    props: { text: 'Salvage returns half.' },
    next: { text: 'Salvage returns all.', tone: 'info' },
    read: (root) => root.textContent.trim(),
    drawn: (given) => given.text,
  },
  {
    name: 'IconButton',
    under: 'fabricate',
    root: '.fabricate-icon-button',
    props: { icon: 'fas fa-trash', ariaLabel: 'Remove Iron ingot', onclick() {} },
    next: { icon: 'fas fa-trash', ariaLabel: 'Remove Ember salt', onclick() {} },
    read: (root) => root.getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'EditorTabs',
    under: 'fabricate',
    root: '.fabricate-tabs',
    props: { tabs: REAGENT_TABS, ariaLabel: 'Reagent sections', idStem: 'acme', onSelect() {} },
    next: { tabs: REAGENT_TABS, ariaLabel: 'Reagent pages', idStem: 'acme', onSelect() {} },
    read: (root) => root.getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'RadioCardGroup',
    under: 'fabricate',
    root: '.fabricate-option-cards',
    props: { options: BREAKAGE_OPTIONS, legend: 'When it breaks', onChange() {} },
    next: { options: BREAKAGE_OPTIONS, legend: 'Breakage', onChange() {} },
    read: (root) => root.querySelector('legend').textContent,
    drawn: (given) => given.legend,
  },
  {
    name: 'SegmentedControl',
    under: 'fabricate',
    root: '.manager-segmented',
    props: { options: INGREDIENT_FILTERS, ariaLabel: 'Ingredient filter', onChange() {} },
    next: { options: INGREDIENT_FILTERS, ariaLabel: 'Ingredient view', onChange() {} },
    read: (root) => root.getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'Pagination',
    under: 'fabricate',
    root: '.fabricate-pagination',
    props: { ...REAGENT_PAGER, pageIndex: 0 },
    next: { ...REAGENT_PAGER, pageIndex: 1 },
    read: (root) => root.querySelector('[data-pagination-summary]').textContent.trim(),
    drawn: ['1–25 of 60 reagents', '26–50 of 60 reagents'],
  },
  {
    name: 'IconPicker',
    under: 'fabricate',
    root: '.fabricate-icon-picker',
    props: { ...REAGENT_ICON_PICKER, ariaLabel: 'Reagent icon' },
    next: { ...REAGENT_ICON_PICKER, ariaLabel: 'Tool icon' },
    read: (root) => root.querySelector('button').getAttribute('aria-label'),
    drawn: (given) => `${given.ariaLabel}, Flask`,
  },
  {
    name: 'ActionMenu',
    under: 'fabricate',
    root: '.fabricate-action-menu',
    props: { items: REAGENT_ACTIONS, ariaLabel: 'Reagent actions for Flask', onSelect() {} },
    next: { items: REAGENT_ACTIONS, ariaLabel: 'Reagent actions for Salt', onSelect() {} },
    read: (root) => root.querySelector('button').getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'Modal',
    under: 'fabricate',
    root: '[data-manager-modal-overlay]',
    props: MODAL_PROPS,
    next: { ...MODAL_PROPS, title: 'Rename the tool' },
    read: (root) =>
      root.ownerDocument.querySelector('[data-manager-modal]').getAttribute('aria-label'),
    drawn: (given) => given.title,
  },
  {
    name: 'ListRow',
    under: 'fabricate',
    root: '.fabricate-list-row',
    props: { name: 'Iron ingot', onOpen() {} },
    next: { name: 'Ember salt', onOpen() {} },
    read: (root) => root.querySelector('button').textContent.trim(),
    drawn: (given) => given.name,
  },
  {
    name: 'ToggleCard',
    under: 'fabricate',
    root: '.fabricate-toggle-card',
    props: { title: 'Spend when this stage begins', on: false, onToggle() {} },
    next: { title: 'Spend when this stage begins', on: true, onToggle() {} },
    read: (root) => root.querySelector('button').getAttribute('aria-pressed'),
    drawn: ['false', 'true'],
  },
  {
    name: 'SelectionCheckbox',
    under: 'fabricate',
    root: '.fab-selection-checkbox',
    props: { checked: false, label: 'Spent', onChange() {} },
    next: { checked: true, label: 'Spent', onChange() {} },
    read: (root) => String(root.querySelector('input').checked),
    drawn: ['false', 'true'],
  },
  {
    name: 'Disclosure',
    under: 'fabricate',
    root: '.fabricate-disclosure',
    props: { open: false, onToggle() {} },
    next: { open: true, onToggle() {} },
    read: (root) => root.querySelector('button').getAttribute('aria-expanded'),
    drawn: ['false', 'true'],
  },
  {
    name: 'Typeahead',
    under: 'fabricate',
    root: '.fabricate-typeahead-control',
    props: { options: [], ariaLabel: 'Find a reward', onChange() {} },
    next: { options: [], ariaLabel: 'Find a tool', onChange() {} },
    read: (root) => root.querySelector('input').getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'Popover',
    under: 'fabricate',
    root: '.fabricate-popover-origin',
    props: { open: true, anchorId: LEAF_ANCHOR, title: 'Strength', onClose() {} },
    next: { open: true, anchorId: LEAF_ANCHOR, title: 'Wisdom', onClose() {} },
    // The panel is drawn at the flush that finds the anchor, after `mount` returns.
    read: (root) => {
      flushSync();
      return root.ownerDocument.querySelector(`#${LEAF_ANCHOR}-popover`).textContent.trim();
    },
    drawn: (given) => given.title,
  },
  {
    name: 'TintSwatches',
    under: 'fabricate',
    root: '.fabricate-tint-swatches',
    props: { value: 'rose', ariaLabel: 'Activity colour', onChange() {} },
    next: { value: 'aqua', ariaLabel: 'Activity colour', onChange() {} },
    read: (root) => root.querySelector('[aria-checked="true"]').dataset.managerColorToken,
    drawn: ['rose', 'aqua'],
  },
  {
    name: 'PickerRow',
    under: 'fabricate',
    root: '.fabricate-picker-row',
    props: {
      value: { kind: 'component', id: '' },
      kinds: ['component'],
      onChange() {},
      labels: { empty: 'No parts yet' },
    },
    next: {
      value: { kind: 'component', id: '' },
      kinds: ['component'],
      onChange() {},
      labels: { empty: 'No reagents yet' },
    },
    read: (root) => root.querySelector('[data-recipe-option-search]').getAttribute('placeholder'),
    drawn: (given) => given.labels.empty,
  },
  {
    name: 'KindAdder',
    under: 'fabricate',
    root: '.manager-recipe-kind-adder',
    props: { kinds: ['component', 'tags'], label: 'Add', onAdd() {} },
    next: { kinds: ['component', 'tags'], label: 'Add a part', onAdd() {} },
    read: (root) => root.querySelector('button').textContent.trim(),
    drawn: (given) => given.label,
  },
  {
    name: 'RollDataExpressionInput',
    under: 'fabricate',
    root: 'input.fab-expr-input',
    props: { value: '1d6', onChange() {}, ariaLabel: 'Amount' },
    next: { value: '2d6 + 1', onChange() {}, ariaLabel: 'Amount' },
    read: (root) => root.value,
    drawn: (given) => given.value,
  },
  {
    name: 'ChoiceGroup',
    under: 'fabricate',
    root: '.fabricate-choice-group',
    props: {
      group: { members: [CHOICE_IRON, CHOICE_COAL] },
      offer: CHOICE_OFFER,
      anyOneOfHint: 'whichever is to hand',
      onChange() {},
    },
    next: {
      group: { members: [CHOICE_IRON, CHOICE_COAL] },
      offer: CHOICE_OFFER,
      anyOneOfHint: 'whichever burns longest',
      onChange() {},
    },
    read: (root) => root.querySelector('.manager-recipe-any-one-of-hint').textContent.trim(),
    drawn: (given) => given.anyOneOfHint,
  },
  {
    name: 'DurationField',
    under: 'fabricate',
    root: '.fabricate-duration-field',
    props: { value: { hours: 6 }, ariaLabel: 'Steeping time', onChange() {} },
    next: { value: { hours: 6 }, ariaLabel: 'Brewing time', onChange() {} },
    read: (root) => root.getAttribute('aria-label'),
    drawn: (given) => given.ariaLabel,
  },
  {
    name: 'EditorValidationSurface',
    under: 'fabricate',
    root: '.fabricate-validation',
    props: { title: 'Reagent checks', counts: { blocking: 1 } },
    next: { title: 'Brew checks', counts: { blocking: 1 } },
    read: (root) => root.querySelector('h2').textContent,
    drawn: (given) => given.title,
  },
  {
    name: 'DataTable',
    under: 'fabricate',
    root: '.fabricate-data-table',
    props: { columns: CLAIM_COLUMNS, rows: CLAIM_ROWS, rowKey: 'id', heading: 'Claims' },
    next: { columns: CLAIM_COLUMNS, rows: CLAIM_ROWS, rowKey: 'id', heading: 'Open claims' },
    read: (root) => root.querySelector('.fabricate-data-table-heading').textContent,
    drawn: (given) => given.heading,
  },
  {
    name: 'SetPicker',
    under: 'fabricate',
    root: '.fabricate-set-picker',
    props: {
      value: [],
      options: CLAIM_OPTIONS,
      label: 'Claims',
      addLabel: 'Add a claim',
      onChange() {},
    },
    next: {
      value: [],
      options: CLAIM_OPTIONS,
      label: 'Claims',
      addLabel: 'Add a holding',
      onChange() {},
    },
    read: (root) => root.querySelector(':scope .fabricate-picker > button').textContent.trim(),
    drawn: (given) => given.addLabel,
  },
]);
