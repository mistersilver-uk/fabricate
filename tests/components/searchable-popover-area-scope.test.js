// ratchet-exempt(file-size): this gate must hold every published family in one PRIMITIVES table
/** A shared picker must paint wherever it is mounted. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';

import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
import {
  classAttributesInFixture,
  elementsWithAncestry,
  OPTION_FACE_HOOKS,
  scopedRuleNames,
} from '../helpers/areaScopeFixtureMarkup.js';
import { componentAstOf } from '../helpers/parsedSource.js';
import { collectWorkingTreeSources, repoRoot, stripComments } from '../helpers/sourceScan.js';
import { splitSelectorList, stripCssComments } from '../helpers/styleBlockScan.js';
import { declaredPropNames } from '../helpers/sveltePropsDeclaration.js';
import { svelteFiles } from '../helpers/svelteTemplateScan.js';

const STYLESHEET = 'styles/fabricate.css';

/**
 * The component a class prop is passed to.
 * `triggerClass` is deliberately absent. It is a pass-through to the primitive's OWN trigger
 * button, which is not rendered at all when a caller supplies a `trigger` snippet — so it lands
 * on no element either component owns, and reading it as emission would credit a class nothing
 * writes.
 */
const SEARCHABLE_POPOVER = 'src/ui/svelte/components/SearchablePopover.svelte';
const CLASS_PROPS = Object.freeze([
  'pickerClass',
  'popoverClass',
  'searchClass',
  'listClass',
  'optionClass',
]);

/**
 * Thirty-nine shared primitives, each with the namespace roots it writes and the class family it owns.
 */
const PRIMITIVES = Object.freeze([
  Object.freeze({
    name: 'SearchablePopover',
    // The picker and its portaled panel are one entry, because the family they write
    // between them is one family: the trigger's two rules stay in the picker and the panel's
    // twenty-one moved with the markup they root on, so `roots`, `family` and `anchors` apply to
    // the pair unchanged and every floor below is measured over their union.
    components: Object.freeze([
      'src/ui/svelte/components/SearchablePopover.svelte',
      'src/ui/svelte/components/SearchablePopoverPanel.svelte',
    ]),
    roots: Object.freeze(['fabricate-picker', 'fabricate-picker-popover']),
    family: 'manager-travel-[\\w-]+',
    anchors: Object.freeze([
      'manager-travel-picker',
      'manager-travel-popover',
      'manager-travel-option',
      'manager-travel-portrait',
    ]),
    // Measured today: 21 written, 38 family selectors, 30 owned, 8 caller overrides.
    writtenFloor: 12,
    familyFloor: 25,
    ownedFloor: 25,
    // The class attribute that copies the primitive's root markup.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-travel-picker', root: 'fabricate-picker' }),
      Object.freeze({ anchor: 'manager-travel-popover', root: 'fabricate-picker-popover' }),
    ]),
  }),
  Object.freeze({
    name: 'IconPicker',
    components: Object.freeze(['src/ui/svelte/components/IconPicker.svelte']),
    roots: Object.freeze(['fabricate-icon-picker', 'fabricate-icon-picker-popover']),
    family: 'essence-icon-picker[\\w-]*',
    anchors: Object.freeze([
      'essence-icon-picker',
      'essence-icon-picker-popover',
      'essence-icon-picker-trigger',
      'essence-icon-picker-option',
    ]),
    // Measured today: 9 written, 26 family selectors.
    writtenFloor: 8,
    familyFloor: 22,
    ownedFloor: 10,
    classProps: CLASS_PROPS,
    classPropsOwner: SEARCHABLE_POPOVER,
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'essence-icon-picker', root: 'fabricate-icon-picker' }),
      Object.freeze({
        anchor: 'essence-icon-picker-popover',
        root: 'fabricate-icon-picker-popover',
      }),
    ]),
  }),
  Object.freeze({
    name: 'EssenceSourceSelector',
    components: Object.freeze(['src/ui/svelte/components/EssenceSourceSelector.svelte']),
    roots: Object.freeze(['fabricate-source-picker', 'fabricate-source-picker-popover']),
    family: 'essence-source-[\\w-]+',
    anchors: Object.freeze([
      'essence-source-selector',
      'essence-source-picker-popover',
      'essence-source-trigger',
      'essence-source-picker-option',
    ]),
    // Measured today: 11 written, 21 family selectors, 16 owned, 5 caller overrides.
    writtenFloor: 10,
    familyFloor: 18,
    ownedFloor: 13,
    classProps: CLASS_PROPS,
    classPropsOwner: SEARCHABLE_POPOVER,
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'essence-source-selector', root: 'fabricate-source-picker' }),
      Object.freeze({
        anchor: 'essence-source-picker-popover',
        root: 'fabricate-source-picker-popover',
      }),
    ]),
  }),
  Object.freeze({
    name: 'ActionMenu',
    components: Object.freeze(['src/ui/svelte/components/ActionMenu.svelte']),
    roots: Object.freeze(['fabricate-action-menu', 'fabricate-action-menu-panel']),
    family: 'fabricate-action-menu|manager-action-menu-[\\w-]+',
    anchors: Object.freeze([
      'fabricate-action-menu',
      'manager-action-menu-panel',
      'manager-action-menu-item',
    ]),
    // Measured today: 3 written, 9 family selectors, 9 owned.
    // Born at the primitive rather than re-rooted onto it, so the floors sit just under the
    // measured counts rather than under a re-rooting margin. The one caller-anchored rule the
    // conversion leaves behind,
    // `.manager-component-identity-name-row .manager-component-overflow-trigger`, names the
    // TRIGGER class the caller passes in and is not in this family at all.
    writtenFloor: 3,
    familyFloor: 8,
    ownedFloor: 8,
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-action-menu-panel', root: 'fabricate-action-menu-panel' }),
    ]),
  }),
  Object.freeze({
    name: 'TintPickerButton + TintPicker',
    components: Object.freeze([
      'src/ui/svelte/components/TintPickerButton.svelte',
      'src/ui/svelte/components/TintPicker.svelte',
    ]),
    roots: Object.freeze(['fabricate-color-picker', 'fabricate-color-picker-popover']),
    family: 'manager-color-[\\w-]+',
    anchors: Object.freeze([
      'manager-color-picker',
      'manager-color-picker-popover',
      'manager-color-picker-trigger',
    ]),
    // Measured with the strip's cells in `TintSwatches`' scoped block: 6 written,
    // 10 family selectors, 8 owned, 2 caller overrides.
    writtenFloor: 5,
    familyFloor: 9,
    ownedFloor: 7,
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-color-picker', root: 'fabricate-color-picker' }),
      Object.freeze({
        anchor: 'manager-color-picker-popover',
        root: 'fabricate-color-picker-popover',
      }),
    ]),
  }),
  Object.freeze({
    name: 'Button',
    components: Object.freeze(['src/ui/svelte/components/Button.svelte']),
    roots: Object.freeze(['fabricate-button']),
    // One exact class name, not a shared prefix.
    family: 'fabricate-button',
    anchors: Object.freeze(['fabricate-button']),
    // COMPOSES its family in `const classes = $derived([…])` (`Button.svelte`) rather
    // than in markup — `classesWrittenBy` and the root-emission clause's `attributes` local both
    // read `composedClassRegion` for this entry as well as the (here, empty) markup region.
    composesClasses: true,
    // Measured today: 1 written (the array holds no other unconditional family literal).
    writtenFloor: 1,
    familyFloor: 75,
    ownedFloor: 26,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    name: 'IconButton',
    components: Object.freeze(['src/ui/svelte/components/IconButton.svelte']),
    roots: Object.freeze(['fabricate-icon-button']),
    family: 'fabricate-icon-button',
    anchors: Object.freeze(['fabricate-icon-button']),
    composesClasses: true,
    // Measured today: 1 written, 22 family selectors, 15 owned — 5 caller-ancestor exempt.
    writtenFloor: 1,
    familyFloor: 18,
    ownedFloor: 13,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    name: 'Pagination',
    components: Object.freeze(['src/ui/svelte/components/Pagination.svelte']),
    roots: Object.freeze(['fabricate-pagination']),
    family: 'fabricate-pagination|manager-pagination-[\\w-]+',
    anchors: Object.freeze([
      'fabricate-pagination',
      'manager-pagination-summary',
      'manager-pagination-nav',
      'manager-pagination-page',
      'manager-pagination-size',
    ]),
    // Written inline on the root `<section>`. Measured: 6 written, 21 family
    // selectors, 13 owned.
    writtenFloor: 6,
    familyFloor: 21,
    ownedFloor: 13,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // ── Select. Its family is itself `fabricate-`-prefixed.
    name: 'Select',
    components: Object.freeze(['src/ui/svelte/components/Select.svelte']),
    // The nineteen family classes `Select` writes as WHOLE tokens: the picker root.
    roots: Object.freeze([
      'fabricate-select',
      'fabricate-select-trigger',
      'fabricate-select-value',
      'fabricate-select-value-placeholder',
      'fabricate-select-value-mono',
      'fabricate-select-popover',
      'fabricate-select-popover-ticked',
      'fabricate-select-options',
      'fabricate-select-option',
      'fabricate-select-tick',
      'fabricate-select-lines',
      'fabricate-select-label',
      'fabricate-select-hint',
      'fabricate-select-badge',
      'fabricate-select-reason',
      'fabricate-select-field',
      'fabricate-select-caption',
      'fabricate-select-note',
      'fabricate-select-error',
    ]),
    // `SearchablePopover`'s two roots, which this primitive COMPOSES rather than writes.
    inheritedRoots: Object.freeze(['fabricate-picker', 'fabricate-picker-popover']),
    namespacedFamily: true,
    family: 'fabricate-select[\\w-]*',
    anchors: Object.freeze([
      'fabricate-select',
      'fabricate-select-trigger',
      'fabricate-select-popover',
      'fabricate-select-option',
    ]),
    // Measured at this head: 19 written, 35 family selectors.
    writtenFloor: 16,
    familyFloor: 30,
    ownedFloor: 29,
    // Six props, three of them passed by SHORTHAND (`{triggerClass}`, `{popoverClass}`,
    // `{valueClass}`) because `Select` composes them per size in `<script>`. `triggerClass` and
    // `valueClass` are on this list where the two pickers above omit them, and the difference is
    // real rather than a drift: those two hand the primitive a `trigger` SNIPPET, so its own
    // button is never rendered and the class lands on no element. `Select` supplies no snippet,
    // so both classes are on elements the primitive writes and both carry rules in the sheet.
    classProps: Object.freeze([
      'pickerClass',
      'triggerClass',
      'valueClass',
      'popoverClass',
      'listClass',
      'optionClass',
    ]),
    classPropsOwner: SEARCHABLE_POPOVER,
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'fabricate-select', root: 'fabricate-picker' }),
      Object.freeze({ anchor: 'fabricate-select', root: 'manager-travel-picker' }),
      Object.freeze({ anchor: 'fabricate-select-popover', root: 'fabricate-picker-popover' }),
      Object.freeze({ anchor: 'fabricate-select-popover', root: 'manager-travel-popover' }),
    ]),
  }),
  Object.freeze({
    // ── Field. The manager's labelled form field, rooted at the class it emits.
    name: 'Field',
    components: Object.freeze(['src/ui/svelte/components/Field.svelte']),
    roots: Object.freeze(['fabricate-field']),
    // One exact class name. `manager-field-error` is a CALLER's class and is deliberately outside
    // this pattern — `pickerSelectors` anchors on `\.fabricate-field(?![\w-])`, so a rule naming
    // it never enters this family and stays caller-owned.
    family: 'fabricate-field',
    anchors: Object.freeze(['fabricate-field']),
    // COMPOSES its family in `const classes = $derived([…])` (`Field.svelte`) rather than in
    // markup: the host is a `<svelte:element … class={classes}>`, an identifier the plain
    // extractor cannot read.
    composesClasses: true,
    // Measured: 1 written, 27 family selectors, 9 owned.
    writtenFloor: 1,
    familyFloor: 24,
    ownedFloor: 8,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // ── SearchField. Owns its own `<input type="search">`.
    name: 'SearchField',
    components: Object.freeze(['src/ui/svelte/components/SearchField.svelte']),
    // The labelled form's `Field` root and caption, and the count.
    roots: Object.freeze([
      'fabricate-search',
      'fabricate-search-field',
      'fabricate-search-caption',
      'fabricate-search-count',
    ]),
    // One exact class name; `manager-tag-search`.
    family: 'fabricate-search',
    anchors: Object.freeze(['fabricate-search']),
    // `is-compact` and the published densities' classes are conditional, and need no reader.
    composesClasses: true,
    // Measured: 1 written, 31 family selectors, 10 owned.
    writtenFloor: 1,
    familyFloor: 27,
    ownedFloor: 6,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // ── FilterBar. The manager's filter bar, rooted at the class it emits.
    // It declares NO font floor and NO focus pair, and that is a positive decision rather than a
    // gap: the bar renders `{@render children?.()}` and owns no control of its own, and
    // `openspec/specs/design-system/spec.md` forbids a primitive displacing an area's chrome for
    // a control it does not own, and no family rule reaches one.
    name: 'FilterBar',
    components: Object.freeze(['src/ui/svelte/components/FilterBar.svelte']),
    roots: Object.freeze(['fabricate-filter-bar']),
    // One exact class name. `manager-toolbar-pills` is a CALLER class: `pickerSelectors` anchors on
    // `\.fabricate-filter-bar(?![\w-])`, so it does not enter this family.
    family: 'fabricate-filter-bar',
    anchors: Object.freeze(['fabricate-filter-bar']),
    // COMPOSES its family in `const classes = $derived([…])` rather than in markup.
    composesClasses: true,
    // Measured at this commit: 1 written, 4 family selectors (the box, the host inset, its top-inset case
    // and the components route's button size), 1 owned.
    writtenFloor: 1,
    familyFloor: 4,
    ownedFloor: 1,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // ── InspectorCard. The manager's card shell, rooted at the class it emits.
    name: 'InspectorCard',
    components: Object.freeze(['src/ui/svelte/components/InspectorCard.svelte']),
    roots: Object.freeze(['fabricate-card']),
    // One exact class name. `manager-checks-card`.
    family: 'fabricate-card',
    anchors: Object.freeze(['fabricate-card']),
    composesClasses: true,
    // One written root, four family selectors and three of them owned: the flex stack, the box and
    // `flush`; the fourth is the Checks Studio's caller-class compound.
    writtenFloor: 1,
    familyFloor: 4,
    ownedFloor: 3,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // ── StatusToggle. The manager's on/off switch, rooted at the class it emits.
    name: 'StatusToggle',
    components: Object.freeze(['src/ui/svelte/components/StatusToggle.svelte']),
    roots: Object.freeze(['fabricate-toggle']),
    // TWO prefixes, because this family really is two.
    family: 'fabricate-toggle|manager-status-toggle-[\\w-]+|manager-tool-setting-toggle[\\w-]*',
    anchors: Object.freeze([
      'fabricate-toggle',
      'manager-status-toggle-track',
      'manager-status-toggle-knob',
      'manager-status-toggle-label',
      'manager-tool-setting-toggle',
      'manager-tool-setting-toggle-input',
    ]),
    // COMPOSES its family in `const classes = $derived([…])`, and DECLARES A CLASS MAP besides.
    composesClasses: true,
    classMaps: Object.freeze(['HOST_CLASSES']),
    // Measured at this commit: 6 written, 25 family selectors, 18 owned.
    writtenFloor: 5,
    familyFloor: 21,
    ownedFloor: 15,
    // TWO anchors, and the second matches ZERO fixtures today — measured.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-tool-setting-toggle', root: 'fabricate-toggle' }),
    ]),
  }),
  Object.freeze({
    // ── ChanceSlider. The number-plus-range percentage control.
    name: 'ChanceSlider',
    components: Object.freeze(['src/ui/svelte/components/ChanceSlider.svelte']),
    roots: Object.freeze(['fabricate-slider']),
    // TWO prefixes again, and for a plainer reason.
    family: 'manager-chance-slider[\\w-]*|manager-drop-rate[\\w-]*',
    anchors: Object.freeze([
      'manager-chance-slider',
      'manager-chance-slider-number',
      'manager-chance-slider-control',
      'manager-drop-rate-value',
      'manager-drop-rate-percent',
      'manager-drop-rate-control',
      'manager-drop-rate-track',
      'manager-drop-rate-fill',
    ]),
    // NO `composesClasses`: this component writes every class it emits as a literal.
    // Measured: 26 family selectors, once the rail's ten drop-editor rules were retired.
    writtenFloor: 7,
    familyFloor: 26,
    ownedFloor: 20,
    // The ROOT-ELEMENT anchor, which is what a fixture copying this tree has to carry. Its two
    // ancestry-only mirrors in `manager-layout.test.js` carry `manager-drop-rate-control`
    // instead — a class this component writes on a CHILD — so they are repaired by WRAPPING them
    // in the root element the mirror omitted rather than by a token, because every rule naming
    // that class re-roots to a DESCENDANT chain that a token on the element itself never matches.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-chance-slider', root: 'fabricate-slider' }),
    ]),
  }),
  Object.freeze({
    // ── EditorTabs. The manager's editor tab strip, rooted at the class it emits.
    // The ROOT does NOT ride the map, deliberately: the tablist writes
    // `` class={`fabricate-tabs ${containerClass}`} ``, a literal the markup reader already sees,
    // which is what keeps the emission clause reading an element the component actually writes.
    name: 'EditorTabs',
    components: Object.freeze(['src/ui/svelte/components/EditorTabs.svelte']),
    roots: Object.freeze(['fabricate-tabs']),
    // ONE prefix, token-terminated, with a lookahead that refuses `manager-editor-table*`. The
    // sheet holds no such class today; the guard is written anyway because the FIXTURE census this
    // pattern also feeds does hit `-table-head` spellings elsewhere in `tests/`.
    family: 'manager-editor-tab(?!le)[\\w-]*',
    anchors: Object.freeze([
      'manager-editor-tabs',
      'manager-editor-tab-button',
      'manager-editor-tab-badge',
      'manager-editor-tab-count',
      'manager-editor-tab-dot',
    ]),
    classMaps: Object.freeze(['DEFAULT_CLASSES']),
    // Measured: 6 written, 10 family selectors, 8 owned.
    writtenFloor: 4,
    familyFloor: 10,
    ownedFloor: 6,
    // The ROOT-ELEMENT anchor. `manager-editor-tab-button` has the larger fixture population
    // (7 elements over 3 files against this one's 4 attributes over 3) and is REFUSED all the
    // same: it is the BUTTON, a descendant of the root, so a fixture carrying it satisfies this
    // clause by stamping a root onto an element no rule in the sheet roots at.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-editor-tabs', root: 'fabricate-tabs' }),
    ]),
  }),
  Object.freeze({
    // ── EditorValidationSurface. The aggregate validation header over a grouped,
    // bordered, tagged row stack, rooted at the class it emits.
    name: 'EditorValidationSurface',
    components: Object.freeze(['src/ui/svelte/components/EditorValidationSurface.svelte']),
    roots: Object.freeze(['fabricate-validation']),
    // TWO prefixes and one exact name.
    family: 'manager-recipe-(val|rail)[\\w-]*',
    anchors: Object.freeze([
      'manager-recipe-validation',
      'manager-recipe-validation-summary-row',
      'manager-recipe-rail-summary',
      'manager-recipe-rail-summary-medallion',
      'manager-recipe-rail-summary-copy',
      'manager-recipe-rail-summary-title',
      'manager-recipe-rail-summary-sub',
      'manager-recipe-rail-counts',
      'manager-recipe-rail-count',
      'manager-recipe-rail-count-label',
      'manager-recipe-rail-count-value',
      'manager-recipe-val-group',
      'manager-recipe-val-group-label',
      'manager-recipe-val-rows',
      'manager-recipe-val-row',
      'manager-recipe-val-status',
      'manager-recipe-val-copy',
      'manager-recipe-val-title',
      'manager-recipe-val-detail',
      'manager-recipe-val-view',
      'manager-recipe-val-pill',
    ]),
    composesClasses: true,
    // Measured at this commit: 21 written, 44 family selectors, 35 owned.
    writtenFloor: 18,
    familyFloor: 41,
    ownedFloor: 33,
    // The ROOT-ELEMENT anchor, and it matches ZERO fixture attributes today — measured.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-recipe-validation', root: 'fabricate-validation' }),
    ]),
  }),
  Object.freeze({
    // ── RadioCardGroup. The manager's radio-card group, rooted at the class it emits.
    // IT DECLARES NO `classProps`, AND THAT IS A DECISION WITH A MEASURED REASON. `classPropValues`
    // builds ``new RegExp(`\b${name}=(?:"([^"]*)"|\{`([^`]*)`\})`)``, so a
    // `classProps: ['class']` entry matches EVERY class attribute in this markup — measured,
    // FOURTEEN of them — and the class-prop floor above requires exactly
    // `classProps.length * components.length`, so it would red at 14 against 1. What that field
    // would have bought — a guard on `Field` renaming or dropping its `class` prop — is bought
    // instead by the mounted root-emission assertion in `tests/components/field-mounted.test.js`,
    // which reads the RENDERED `className` off the fieldset, and by that suite's own mutation
    // control.
    name: 'RadioCardGroup',
    components: Object.freeze(['src/ui/svelte/components/RadioCardGroup.svelte']),
    roots: Object.freeze(['fabricate-option-cards']),
    // ONE prefix and one exact name. `manager-radio-card-group` is the component's own hook class
    // and owns no rule in the sheet; it is in the pattern because the component writes it and a
    // family read out of markup should not silently drop a class the component emits.
    family: 'manager-resolution[\\w-]*|manager-radio-card-group',
    anchors: Object.freeze([
      'manager-resolution-mode-card',
      'manager-resolution-mode-legend',
      'manager-resolution-mode-note',
      'manager-resolution-mode-options',
      'manager-resolution-option',
      'manager-resolution-option-head',
      'manager-resolution-option-icon',
      'manager-resolution-option-text',
      'manager-resolution-option-body',
      'manager-resolution-option-name',
      'manager-resolution-option-desc',
      'manager-resolution-option-reason',
      'manager-radio-card-group',
    ]),
    // Measured at this commit: 13 written; 36 family selectors (48, less the 15 route-scoped caller
    // rules deleted and the 12 owned rules merged or deleted, plus 15 new, then the badge rule out
    // and the reason selector in); 35 owned. Each floor keeps the base entry's headroom: written 2
    // (12 against 10), family 5 (47 against 42), owned 4 (31 against 27), so 11, 31 and 31.
    writtenFloor: 11,
    familyFloor: 31,
    ownedFloor: 31,
    // The ROOT-ELEMENT anchor. `manager-resolution-option` has the larger fixture population
    // (9 attributes over 3 files against this one's 4 over 2) and is REFUSED all the same: it is
    // the option ROW, a descendant of the root, so a fixture carrying it satisfies the attribute
    // clause by stamping a root onto an element no rule in the sheet roots at.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-resolution-mode-card', root: 'fabricate-option-cards' }),
    ]),
  }),
  Object.freeze({
    // ── ToggleCard. The manager's labelled status card — glyph, title.
    name: 'ToggleCard',
    components: Object.freeze(['src/ui/svelte/components/ToggleCard.svelte']),
    roots: Object.freeze(['fabricate-toggle-card']),
    // FIVE SUFFIXES, ENUMERATED, WITH BARE `manager-recipe-status` EXCLUDED BY SHAPE. This is the
    // most crowded namespace in the sheet: `.manager-recipe-*` occurs 457 times in selector
    // preludes across 55 distinct `manager-recipe-<word>` prefixes, and `manager-recipe[\w-]*`
    // matches 424 selectors against this pattern's 22. Bare `manager-recipe-status` is the recipe
    // ROW's status slot (`styles/fabricate.css` writes it under `.manager-recipe-row` and again on
    // its own), a different thing that happens to be a prefix of these five, and the alternation
    // is what keeps it out — a `manager-recipe-status[\w-]*` pattern would have taken it in.
    family: 'manager-recipe-status-(card|icon|copy|title|sub)[\\w-]*',
    anchors: Object.freeze([
      'manager-recipe-status-card',
      'manager-recipe-status-icon',
      'manager-recipe-status-copy',
      'manager-recipe-status-title',
      'manager-recipe-status-sub',
    ]),
    // Measured at this commit: 5 written, 22 family selectors, 10 owned.
    writtenFloor: 4,
    familyFloor: 19,
    ownedFloor: 9,
    // The ROOT-ELEMENT anchor, and it matches ZERO fixture attributes today — measured.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-recipe-status-card', root: 'fabricate-toggle-card' }),
    ]),
  }),
  Object.freeze({
    // ── ItemDropZone. The manager's ONE document drop target.
    name: 'ItemDropZone',
    components: Object.freeze(['src/ui/svelte/components/ItemDropZone.svelte']),
    roots: Object.freeze(['fabricate-link-field']),
    // ONE prefix, token-terminated. Nothing else in the sheet or in `src/` shares it.
    family: 'manager-item-drop-zone[\\w-]*',
    anchors: Object.freeze([
      'manager-item-drop-zone',
      'manager-item-drop-zone-icon',
      'manager-item-drop-zone-copy',
      'manager-item-drop-zone-actions',
      // WRITTEN BUT UNRULED IN THIS SHEET.
      'manager-item-drop-zone-uuid',
    ]),
    // Measured at this commit: 5 written, 23 family selectors, 23 owned.
    writtenFloor: 4,
    familyFloor: 14,
    ownedFloor: 13,
    // The ROOT-ELEMENT anchor, measured at ZERO fixture attributes, with nothing to refuse.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-item-drop-zone', root: 'fabricate-link-field' }),
    ]),
  }),
  Object.freeze({
    // ── ModifierPillSelect. The dropdown-plus-removable-pills multi-select.
    name: 'ModifierPillSelect',
    components: Object.freeze(['src/ui/svelte/components/ModifierPillSelect.svelte']),
    roots: Object.freeze(['fabricate-pill-select']),
    // ONE prefix, token-terminated. The three classes the sheet still spells with it and this
    // component does NOT write — `manager-availability-menu`, `-option` and `-empty`, the
    // hand-rolled listbox `SearchablePopover` replaced — are outside the family for the reason
    // `pickerSelectors` anchors on the WRITTEN names rather than on this pattern: nothing emits
    // them, they are exempted by name in
    // `tests/styles-dead-classes.test.js`, and they stay application-rooted with it.
    family: 'manager-availability-[\\w-]+',
    anchors: Object.freeze([
      'manager-availability-multi',
      // WRITTEN AS A `triggerClass`, which is emission by the same reading `IconPicker`'s
      // `essence-icon-picker-trigger` gets: the value is a literal in this component's markup and
      // the class reaches `SearchablePopover`'s trigger button, which is never portaled and is
      // therefore always inside this primitive's own root.
      'manager-availability-menu-button',
      'manager-availability-pill-row',
      'manager-availability-pill',
      'manager-availability-remove',
      'manager-availability-any',
    ]),
    // Measured at this commit: 6 written, 13 family selectors, 13 owned.
    writtenFloor: 5,
    familyFloor: 11,
    ownedFloor: 11,
    // The root-element anchor.
    mirrored: Object.freeze([
      Object.freeze({ anchor: 'manager-availability-multi', root: 'fabricate-pill-select' }),
    ]),
  }),
  Object.freeze({
    // `SortableList`, an entry whose family is never application-rooted:
    // `namespacedFamily` is what tells this gate that a class matching the family pattern is a
    // namespace class rather than an application root.
    name: 'SortableList',
    components: Object.freeze(['src/ui/svelte/components/SortableList.svelte']),
    roots: Object.freeze(['fabricate-sortable-list']),
    family: 'fabricate-sortable-list[\\w-]*',
    namespacedFamily: true,
    // `IconButton`'s own root, inherited because the grip and rocker rules are compounded on it:
    // `.fabricate-icon-button.fabricate-icon-button` is (0,2,0) and pins a 34px box. It is a namespace
    // root of the primitive this one composes, never an application root.
    inheritedRoots: Object.freeze(['fabricate-icon-button']),
    anchors: Object.freeze([
      'fabricate-sortable-list',
      'fabricate-sortable-list-row',
      'fabricate-sortable-list-line',
      'fabricate-sortable-list-content',
      'fabricate-sortable-list-ordinal',
      'fabricate-sortable-list-grip',
      'fabricate-sortable-list-rocker',
      'fabricate-sortable-list-move',
      'fabricate-sortable-list-remove',
      'fabricate-sortable-list-body',
    ]),
    // Measured at this commit: 10 written, 16 family selectors, 16 owned.
    writtenFloor: 9,
    familyFloor: 15,
    ownedFloor: 15,
    // No pair, measured rather than omitted: the only class a hand-written fixture of a converted
    // list carries is `manager-checks-tier-row`, which `checks/CraftingCheckEditor.svelte` writes
    // too, so a mirror keyed on it would demand this row class on rows this list does not render.
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // `RuleRow`, born at the primitive like `SortableList`: the trigger card's head,
    // body and sentence rules sit on the classes it writes, not on `manager-checks-trigger-*`.
    name: 'RuleRow',
    components: Object.freeze(['src/ui/svelte/components/RuleRow.svelte']),
    roots: Object.freeze(['fabricate-rule-row']),
    family: String.raw`fabricate-rule-row[\w-]*`,
    namespacedFamily: true,
    anchors: Object.freeze([
      'fabricate-rule-row',
      'fabricate-rule-row-head',
      'fabricate-rule-row-disclosure',
      'fabricate-rule-row-glyph',
      'fabricate-rule-row-title',
      'fabricate-rule-row-lead',
      'fabricate-rule-row-chip',
      'fabricate-rule-row-remove',
      'fabricate-rule-row-body',
      'fabricate-rule-row-legend',
      'fabricate-rule-row-quote',
      'fabricate-rule-row-line',
      'fabricate-rule-row-icon',
      'fabricate-rule-row-label',
    ]),
    composesClasses: true,
    // Measured at this commit: 16 written, 30 family selectors, 27 owned; the other three are the
    // field scale its body sets on `Field`, which is that primitive's caller-side rule.
    writtenFloor: 14,
    familyFloor: 28,
    ownedFloor: 25,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // `DataTable`, born at the primitive: the drop rules' column grid, rooted at
    // `.fabricate-manager` under `manager-gathering-task-drop-*`, is written by the table.
    name: 'DataTable',
    components: Object.freeze(['src/ui/svelte/components/DataTable.svelte']),
    roots: Object.freeze(['fabricate-data-table']),
    family: String.raw`fabricate-data-table[\w-]*`,
    namespacedFamily: true,
    anchors: Object.freeze([
      'fabricate-data-table',
      'fabricate-data-table-scroll',
      'fabricate-data-table-table',
      'fabricate-data-table-caption',
      'fabricate-data-table-heading',
      'fabricate-data-table-count',
      'fabricate-data-table-search',
      'fabricate-data-table-head',
      'fabricate-data-table-row',
      'fabricate-data-table-cell',
    ]),
    composesClasses: true,
    // Measured at this commit: 15 written, 26 family selectors, 26 owned.
    writtenFloor: 13,
    familyFloor: 24,
    ownedFloor: 24,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // `PageHeader`, rooted at the class it emits rather than at `.fabricate-manager`.
    // `manager-title` and `manager-subtitle` are OUT of the family: the rail's scope card and the
    // scoped entry cards spell them too, so their rules keep the manager root beside this one.
    name: 'PageHeader',
    components: Object.freeze(['src/ui/svelte/components/PageHeader.svelte']),
    roots: Object.freeze(['fabricate-page-header']),
    family: String.raw`manager-(?:heading|breadcrumbs|page-kicker)(?![\w-])`,
    anchors: Object.freeze(['manager-heading', 'manager-breadcrumbs', 'manager-page-kicker']),
    composesClasses: true,
    // Measured: 3 written, 10 family selectors, all 10 owned, since the Tool
    // editor and the Tool library carry no caller-side trail or heading rules.
    writtenFloor: 3,
    familyFloor: 10,
    ownedFloor: 10,
    // Every family selector is the primitive's, so a caller trail or heading rule fails.
    exactOwned: true,
    // No pair: the root element carries no family class, so a fixture copying it has no anchor.
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // `NavSidebar`: both variants write `fabricate-nav` on their root. The family is
    // ENUMERATED, the Downtime group's marks (`manager-nav-premium`, `-lock`, `-callout`) among
    // them; it is `namespacedFamily` because the icon variant's `fabricate-app-nav*` classes name
    // no app.
    name: 'NavSidebar',
    components: Object.freeze([
      'src/ui/svelte/components/NavSidebar.svelte',
      'src/ui/svelte/components/NavSidebarRows.svelte',
    ]),
    roots: Object.freeze(['fabricate-nav']),
    family:
      'manager-nav(?:-(?:group|button|parent|toggle|submenu|subitem|label|count|dirty-marker|' +
      'issue-badge|planned|premium|lock|callout-kicker|callout))?|' +
      'fabricate-app-nav(?:-(?:item|well|count|label|tooltip))?',
    namespacedFamily: true,
    anchors: Object.freeze([
      'manager-nav',
      'manager-nav-button',
      'manager-nav-toggle',
      'manager-nav-subitem',
      'fabricate-app-nav',
      'fabricate-app-nav-item',
    ]),
    // Measured at this commit: 22 written, 53 family selectors, 41 owned; the other twelve are the
    // collapsed rail's and the Downtime sub-item's caller rules.
    writtenFloor: 20,
    familyFloor: 48,
    ownedFloor: 37,
    mirrored: Object.freeze([Object.freeze({ anchor: 'manager-nav', root: 'fabricate-nav' })]),
  }),
  Object.freeze({
    // `Typeahead`: the suggestion list and option rules, rooted at the classes the typeahead
    // writes rather than at `.fabricate-manager` under `manager-tag-suggestion(s)`.
    name: 'Typeahead',
    components: Object.freeze(['src/ui/svelte/components/Typeahead.svelte']),
    roots: Object.freeze([
      'fabricate-typeahead',
      'fabricate-typeahead-list',
      'fabricate-typeahead-option',
      'fabricate-typeahead-note',
    ]),
    family: String.raw`fabricate-typeahead[\w-]*`,
    namespacedFamily: true,
    anchors: Object.freeze([
      'fabricate-typeahead',
      'fabricate-typeahead-list',
      'fabricate-typeahead-option',
      'fabricate-typeahead-note',
    ]),
    composesClasses: true,
    // Measured at this commit: 4 written, 7 family selectors, 6 owned; the seventh is the modifier
    // editor's own option row, a caller rule.
    writtenFloor: 4,
    familyFloor: 7,
    ownedFloor: 6,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The requirement row with its amount and the kind adder. The row's family is rooted at its
    // namespace root; the amount's twins for the award line and the counter cell name those hosts,
    // so they are caller rules; the adder's own class is painted by no rule.
    name: 'PickerRow',
    components: Object.freeze([
      'src/ui/svelte/components/PickerRow.svelte',
      'src/ui/svelte/components/PickerRowAmount.svelte',
      'src/ui/svelte/components/KindAdder.svelte',
    ]),
    roots: Object.freeze(['fabricate-picker-row']),
    family: String.raw`manager-recipe-option-[\w-]+`,
    anchors: Object.freeze([
      'manager-recipe-option-lead',
      'manager-recipe-option-kind',
      'manager-recipe-option-controls',
      'manager-recipe-option-remove',
    ]),
    // Measured: 9 written, 48 family selectors, 22 owned.
    writtenFloor: 9,
    familyFloor: 48,
    ownedFloor: 22,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The choice group: the any-one-of box, the result side's member list, award header and range
    // cell, rooted at the group's namespace root rather than at `.fabricate-manager`. Its own
    // overrides of the row, button, select and field it composes, the counter cell's amount twins,
    // the tools section's adder line and the tool repair's requirement rules are the rest.
    name: 'ChoiceGroup',
    components: Object.freeze([
      'src/ui/svelte/components/ChoiceGroup.svelte',
      // The ingredient side's sub-part, which draws the any-one-of box.
      'src/ui/svelte/components/ChoiceGroupIngredient.svelte',
      'src/ui/svelte/components/ChoiceGroupAwardHeader.svelte',
      'src/ui/svelte/components/PickerRowRangeCell.svelte',
    ]),
    roots: Object.freeze(['fabricate-choice-group']),
    family: String.raw`manager-recipe-(?:ingredient-requirement[\w-]*|any-one-of-[\w-]+|result-group-members|award-[\w-]+|range-[\w-]+|requirement-adds)`,
    anchors: Object.freeze([
      'manager-recipe-ingredient-requirement',
      'manager-recipe-any-one-of-head',
      'manager-recipe-result-group-members',
      'manager-recipe-award-line',
      'manager-recipe-range-cell',
    ]),
    // Measured: 20 written, 48 family selectors, 17 owned.
    writtenFloor: 18,
    familyFloor: 44,
    ownedFloor: 15,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The duration field: its inline column and the unit cards it and its panel draw, rooted at
    // the field's namespace root and the panel's rather than at `.fabricate-manager`; its trigger
    // is a Chip at its own density. The recipe Overview's header pill and an iterative rest's
    // subgrid are its callers' rules.
    name: 'DurationField',
    components: Object.freeze(['src/ui/svelte/components/DurationField.svelte']),
    roots: Object.freeze(['fabricate-duration-field', 'fabricate-duration-field-panel']),
    family: 'manager-recipe-duration-(?:steppers|label|columns|column|column-label)',
    anchors: Object.freeze([
      'manager-recipe-duration-steppers',
      'manager-recipe-duration-columns',
      'manager-recipe-duration-column',
    ]),
    // Measured: 4 written, 4 family selectors, 4 owned.
    writtenFloor: 4,
    familyFloor: 4,
    ownedFloor: 4,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The log list, its root composed in an array and painted by its own scoped block, so no
    // sheet selector names its family.
    name: 'LogList',
    components: Object.freeze(['src/ui/svelte/components/LogList.svelte']),
    roots: Object.freeze(['fab-log-list']),
    family: String.raw`fab-log-list[\w-]*`,
    anchors: Object.freeze(['fab-log-list', 'fab-log-list-item', 'fab-log-list-entry']),
    // Measured: 9 written, 0 family selectors, 0 owned.
    writtenFloor: 9,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The world clock chip, a Chip at its clock density whose line and parts are painted by its
    // own scoped block, so no sheet selector names its family.
    name: 'WorldClockChip',
    components: Object.freeze(['src/ui/svelte/components/WorldClockChip.svelte']),
    roots: Object.freeze(['fab-world-clock-chip']),
    family: String.raw`fab-world-clock[\w-]*`,
    anchors: Object.freeze(['fab-world-clock-chip', 'fab-world-clock-line']),
    // Measured: 4 written, 0 family selectors, 0 owned.
    writtenFloor: 4,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The expression field, its class composed in an array and painted by its own scoped block,
    // so no sheet selector names its family.
    name: 'RollDataExpressionInput',
    components: Object.freeze(['src/ui/svelte/components/RollDataExpressionInput.svelte']),
    roots: Object.freeze(['fab-expr-input']),
    family: String.raw`fab-expr-input[\w-]*`,
    anchors: Object.freeze(['fab-expr-input', 'fab-expr-input-row', 'fab-expr-input-tokens']),
    // Measured: 5 written, 0 family selectors, 0 owned.
    writtenFloor: 5,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The Choose one band, painted by its own scoped block, so no sheet selector names its family.
    name: 'ChoiceBand',
    components: Object.freeze(['src/ui/svelte/components/ChoiceBand.svelte']),
    roots: Object.freeze(['fab-choice-band']),
    family: String.raw`fab-choice-band[\w-]*`,
    anchors: Object.freeze(['fab-choice-band', 'fab-choice-band-frame', 'fab-choice-band-foot']),
    // Measured: 9 written, 0 family selectors, 0 owned.
    writtenFloor: 9,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The slot tile, painted by its own scoped block.
    name: 'SlotTile',
    components: Object.freeze(['src/ui/svelte/components/SlotTile.svelte']),
    roots: Object.freeze(['fab-slot-tile']),
    family: String.raw`fab-slot-[\w-]+`,
    anchors: Object.freeze(['fab-slot-tile', 'fab-slot-tile-shell', 'fab-slot-pip']),
    // Measured: 6 written, 0 family selectors, 0 owned.
    writtenFloor: 6,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The open slot's candidate radiogroup, painted by its own scoped block.
    name: 'ChoiceOptionList',
    components: Object.freeze(['src/ui/svelte/components/ChoiceOptionList.svelte']),
    roots: Object.freeze(['fab-choice-option-list']),
    family: String.raw`fab-choice-option[\w-]*`,
    anchors: Object.freeze([
      'fab-choice-option-list',
      'fab-choice-option',
      'fab-choice-option-name',
    ]),
    // Measured: 9 written, 0 family selectors, 0 owned.
    writtenFloor: 9,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The crafting rail's slot chooser, its root composed in `classes`.
    name: 'RequirementChooser',
    components: Object.freeze(['src/ui/svelte/components/RequirementChooser.svelte']),
    roots: Object.freeze(['fab-requirement-chooser']),
    family: String.raw`fab-requirement-[\w-]+`,
    anchors: Object.freeze([
      'fab-requirement-chooser',
      'fab-requirement-slots',
      'fab-requirement-slot',
    ]),
    composesClasses: true,
    // Measured: 10 written, 0 family selectors, 0 owned.
    writtenFloor: 10,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // A kicker and its hint on one row, painted by its own scoped block.
    name: 'KickerHeading',
    components: Object.freeze(['src/ui/svelte/components/KickerHeading.svelte']),
    roots: Object.freeze(['fab-region-heading']),
    family: String.raw`fab-region-heading[\w-]*`,
    anchors: Object.freeze(['fab-region-heading', 'fab-region-heading-hint']),
    // Measured: 2 written, 0 family selectors, 0 owned.
    writtenFloor: 2,
    familyFloor: 0,
    ownedFloor: 0,
    mirrored: Object.freeze([]),
  }),
  Object.freeze({
    // The disclosure card, its root composed in `classes` and painted by the module sheet.
    name: 'Disclosure',
    components: Object.freeze(['src/ui/svelte/components/Disclosure.svelte']),
    roots: Object.freeze(['fabricate-disclosure']),
    family: String.raw`fabricate-disclosure[\w-]*`,
    namespacedFamily: true,
    anchors: Object.freeze([
      'fabricate-disclosure',
      'fabricate-disclosure-head',
      'fabricate-disclosure-body',
    ]),
    composesClasses: true,
    // Measured: 9 written, 18 family selectors, 18 owned.
    writtenFloor: 9,
    familyFloor: 18,
    ownedFloor: 18,
    exactOwned: true,
    mirrored: Object.freeze([]),
  }),
]);

const read = (file) => readFileSync(join(repoRoot, file), 'utf8');

/**
 * An APPLICATION root, from one primitive's point of view.
 *
 * @param {string} cls A class name.
 * @param {{roots: readonly string[]}} primitive The primitive whose rules are being judged.
 * @returns {boolean} True when `cls` roots the rule at an application rather than at the primitive.
 */
/** A NAMESPACE class, from one primitive's point of view. */
const isNamespaceClass = (cls, primitive) =>
  primitive.roots.includes(cls) ||
  (primitive.inheritedRoots ?? []).includes(cls) ||
  Boolean(primitive.namespacedFamily && new RegExp(`^(?:${primitive.family})$`).test(cls));

const isApplicationRoot = (cls, primitive) =>
  cls.startsWith('fabricate-') && !isNamespaceClass(cls, primitive);

/**
 * The markup region of a component: after its `<script>`, before any scoped `<style>`.
 *
 * @param {string} file Repository-relative component path.
 * @returns {string} The markup region.
 */
function markupRegion(file) {
  const source = read(file);
  const afterScript = source.indexOf('</script>');
  assert.ok(
    afterScript !== -1,
    `${file} no longer has a <script>, so the markup region this gate reads cannot be located. ` +
      'Retarget the extractor rather than deleting the assertion.'
  );
  const beforeStyle = source.lastIndexOf('<style>');
  return beforeStyle > afterScript
    ? source.slice(afterScript, beforeStyle)
    : source.slice(afterScript);
}

/**
 * Every class-attribute VALUE in a markup region — `class="..."`, `class={`...`}` and Svelte's
 * `class={[...]}` array alike. An array's value is its string literals, whitespace-joined: an
 * identifier or an expression in it is a class this reader cannot name, so it credits none.
 */
function classAttributeValues(markup) {
  return [...markup.matchAll(/class=(?:"([^"]*)"|\{`([^`]*)`\}|\{\[([^\]]*)\]\})/g)].map(
    (match) =>
      match[1] ??
      match[2] ??
      [...match[3].matchAll(/'([^']*)'|"([^"]*)"/g)]
        .map((literal) => literal[1] ?? literal[2])
        .join(' ')
  );
}

/**
 * The text of a `composesClasses` primitive's `const classes = $derived([…])` array literal —
 * the region `classesWrittenBy` and the root-emission clause read for a primitive that builds its
 * `class` attribute in `<script>` rather than writing it in markup. `Button` and
 * `IconButton` both render `class={classes}` — an identifier, not a `class="…"` string or a
 * `` class={`…`} `` template — so `classAttributeValues(markupRegion(file))` finds nothing for
 * either on its own; the family and the root live in this array instead.
 *
 * @param {string} file Repository-relative component path.
 * @returns {string} The array literal's text, brackets included.
 */
function composedClassRegion(file) {
  const source = read(file);
  const opener = 'const classes = $derived(';
  const at = source.indexOf(opener);
  assert.ok(
    at !== -1,
    `${file} no longer declares \`const classes = $derived(\`, so the composed-class region ` +
      'this gate reads cannot be located. Retarget the extractor rather than deleting the ' +
      'assertion.'
  );
  const open = source.indexOf('[', at);
  const close = open === -1 ? -1 : source.indexOf(']', open);
  assert.ok(
    open !== -1 && close !== -1,
    `${file}'s \`const classes = $derived(\` no longer opens an array literal, so the ` +
      'composed-class region this gate reads cannot be located. Retarget the extractor rather ' +
      'than deleting the assertion.'
  );
  return source.slice(open, close + 1);
}

/**
 * The text of a frozen class MAP a component declares in `<script>`.
 *
 * @param {string} file Repository-relative component path.
 * @param {string} constName The map's declared name.
 * @returns {string} The object literal's text, braces included.
 */
function classMapRegion(file, constName) {
  const source = read(file);
  const opener = `const ${constName} = Object.freeze({`;
  const at = source.indexOf(opener);
  assert.ok(
    at !== -1,
    `${file} no longer declares \`${opener}\`, so the class map this gate reads cannot be ` +
      'located. Retarget the extractor rather than deleting the assertion.'
  );
  const open = source.indexOf('{', at + opener.length - 1);
  let depth = 0;
  let end = -1;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  assert.ok(
    end !== -1,
    `${file}'s \`${constName}\` object literal never closes, so the class map this gate reads ` +
      'cannot be located. Retarget the extractor rather than deleting the assertion.'
  );
  return source.slice(open, end + 1);
}

/**
 * The unconditional string literals inside a composed-class array — `classes`, and any other
 * `…Classes` array the same script composes for a second root — the tokens no caller omits.
 */
function composedClassLiteralValues(file) {
  const others = [...read(file).matchAll(/const \w+Classes = \$derived\(\s*(\[[^\]]*\])/g)];
  return [composedClassRegion(file), ...others.map((match) => match[1])].flatMap((region) =>
    [...region.matchAll(/'([a-z][\w-]*)'/g)].map((match) => match[1])
  );
}

/**
 * Every DECLARED class-prop VALUE in a markup region.
 *
 * @param {{name: string, classProps?: readonly string[]}} primitive The entry being read.
 * @param {string} file Repository-relative component path, for the error message.
 * @param {string} markup That component's markup region.
 * @returns {string[]} One value per declared class prop.
 */
/**
 * The value of a class prop passed in Svelte's SHORTHAND form — `` {triggerClass} ``.
 *
 * @param {string} file Repository-relative component path.
 * @param {string} name The class prop's name, which is also the identifier's.
 * @returns {string|null} A space-joined class value, or null when there is no such declaration.
 */
function derivedClassPropValue(file, name) {
  const source = read(file);
  const at = source.indexOf(`const ${name} = $derived(`);
  if (at === -1) return null;
  const open = source.indexOf('(', at);
  let depth = 0;
  let end = -1;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === '(') depth += 1;
    else if (source[index] === ')') {
      depth -= 1;
      if (depth === 0) {
        end = index;
        break;
      }
    }
  }
  assert.ok(
    end !== -1,
    `${file}'s \`const ${name} = $derived(\` never closes, so the shorthand class-prop reader ` +
      'cannot locate its value. Retarget the extractor rather than deleting the declaration.'
  );
  const INTERPOLATED = '\u{0}';
  return [...source.slice(open, end + 1).matchAll(/`([^`]*)`|'([^']*)'/g)]
    .map((match) => (match[1] ?? match[2]).replaceAll(/\$\{[^}]*\}/g, INTERPOLATED))
    .flatMap((value) => value.split(/\s+/))
    .filter((token) => token && !token.includes(INTERPOLATED))
    .join(' ');
}

function classPropValues(primitive, file, markup) {
  const values = [];
  for (const name of primitive.classProps ?? []) {
    const found = [
      ...markup.matchAll(new RegExp(`\\b${name}=(?:"([^"]*)"|\\{\`([^\`]*)\`\\})`, 'g')),
    ].map((match) => match[1] ?? match[2] ?? '');
    // The SHORTHAND form is one value like the two literal forms.
    if (found.length === 0 && new RegExp(String.raw`\{${name}\}`).test(markup)) {
      const resolved = derivedClassPropValue(file, name);
      if (resolved) found.push(resolved);
    }
    assert.ok(
      found.length > 0,
      `${file} no longer passes \`${name}\`, which ${primitive.name} declares as a class prop, in ` +
        'a form this gate can read. Either the call site has dropped it — in which case the ' +
        'classes it carried are on no element and the rules naming them match nothing — or the ' +
        'value has moved to a shape the reader does not see, in which case retarget the extractor ' +
        'rather than deleting the declaration.'
    );
    values.push(...found);
  }
  return values;
}

/** Every class-attribute-shaped VALUE a primitive writes for itself in `file`. */
function classValuesFor(primitive, file) {
  const markup = markupRegion(file);
  const values = [...classAttributeValues(markup), ...classPropValues(primitive, file, markup)];
  return primitive.composesClasses ? [...values, ...composedClassLiteralValues(file)] : values;
}

/**
 * The class-map values a primitive declares, one value per map, whitespace-joined.
 *
 * @param {{classMaps?: readonly string[]}} primitive
 * @param {string} file Repository-relative component path.
 * @returns {string[]} One value per declared map.
 */
function classMapValues(primitive, file) {
  return (primitive.classMaps ?? []).map((name) => classMapRegion(file, name));
}

/** Every family class the primitive puts on an element of its own. */
function classesWrittenBy(primitive) {
  const written = new Set();
  for (const file of primitive.components) {
    const markup = markupRegion(file);
    const region = [
      markup,
      primitive.composesClasses ? composedClassRegion(file) : '',
      // And every declared class map, for the reason `classMapRegion` states.
      ...(primitive.classMaps ?? []).map((name) => classMapRegion(file, name)),
      ...classPropValues(primitive, file, markup),
    ].join(' ');
    for (const cls of region.match(new RegExp(primitive.family, 'g')) ?? []) {
      written.add(cls);
    }
  }
  return written;
}

/** Selector-level view of a stylesheet, comments stripped so prose cannot match. */
function selectorsIn(css) {
  const out = [];
  const text = stripCssComments(css);
  const pattern = /(^|[};])\s*([^{};@]+?)\s*\{/g;
  let match = pattern.exec(text);
  while (match !== null) {
    const head = match[2].trim();
    if (head.includes('.') || head.includes('[') || /^[a-zA-Z]/.test(head)) {
      for (const selector of splitSelectorList(head))
        out.push(selector.replace(/\s+/g, ' ').trim());
    }
    match = pattern.exec(text);
  }
  return out;
}

const compoundsOf = (selector) => selector.split(/\s*(?:>|\+|~|\s)\s*/).filter(Boolean);
const classesOf = (compound) => [...compound.matchAll(/\.([\w-]+)/g)].map((entry) => entry[1]);

/** The stylesheet's selector list, parsed once. */
let stylesheetSelectors = null;
const allSelectors = () => (stylesheetSelectors ??= selectorsIn(readStylesheet()));

/** Selectors that name at least one class the primitive writes. */
function pickerSelectors(written, primitive) {
  const patterns = [...written].map((cls) => new RegExp(`\\.${cls}(?![\\w-])`));
  if (primitive.namespacedFamily) {
    patterns.push(new RegExp(String.raw`\.(?:${primitive.family})(?![\w-])`));
  }
  return allSelectors().filter((selector) => patterns.some((pattern) => pattern.test(selector)));
}

/** A selector belongs to the PRIMITIVE when every class in it, APPLICATION ROOTS ASIDE. */
/**
 * A COMPOUND that names a caller's own container by an application root QUALIFIED BY AN
 * ATTRIBUTE — `.fabricate-manager[data-manager-view='essences']` — rather than by a caller CLASS.
 * Narrow on purpose: an attribute that qualifies the FAMILY's own compound —
 * `.fabricate-button.fabricate-button.fabricate-button[data-essence-sort-direction]` — is not an
 * application root at all, and this must not fire on it; that selector stays gate-owned and
 * re-rooted like its unattributed siblings.
 *
 * @param {string} compound One compound of a selector (`compoundsOf`'s own unit).
 * @param {{roots: readonly string[]}} primitive The primitive whose rules are being judged.
 * @returns {boolean} True when `compound` names a caller's own container by attribute.
 */
function namesCallersOwnContainer(compound, primitive) {
  return (
    classesOf(compound).some((cls) => isApplicationRoot(cls, primitive)) && compound.includes('[')
  );
}

/**
 * A class ANOTHER entry's namespace owns, and this one's does not: the container of a composing
 * primitive, which is that primitive's caller-side rule rather than this one's. A family whose
 * root is its only class, as in `.fabricate-pagination .fabricate-icon-button`, makes that
 * rule the pager's; the container is an application root by name.
 */
const isOtherPrimitiveClass = (cls, primitive) =>
  !isNamespaceClass(cls, primitive) &&
  PRIMITIVES.some((entry) => entry !== primitive && isNamespaceClass(cls, entry));

/** The container exemption holds only when no real application root also leads the selector. */
function isPrimitiveOwned(selector, written, primitive) {
  if (compoundsOf(selector).some((compound) => namesCallersOwnContainer(compound, primitive))) {
    return false;
  }
  const classes = classesOf(selector);
  const appRooted = classes.some(
    (cls) => isApplicationRoot(cls, primitive) && !isOtherPrimitiveClass(cls, primitive)
  );
  return classes
    .filter(
      (cls) =>
        !isApplicationRoot(cls, primitive) || (!appRooted && isOtherPrimitiveClass(cls, primitive))
    )
    .every((cls) => written.has(cls) || isNamespaceClass(cls, primitive) || cls.startsWith('is-'));
}

test('the class set this gate reads is the one each primitive actually writes', () => {
  for (const primitive of PRIMITIVES) {
    const written = classesWrittenBy(primitive);

    for (const anchor of primitive.anchors) {
      assert.ok(
        written.has(anchor),
        `\`${anchor}\` is no longer written by ${primitive.name}. Either the primitive has been ` +
          'renamed — in which case retarget this gate — or the markup extractor has stopped ' +
          'reading it, in which case every assertion below is examining a smaller set than it claims.'
      );
    }

    assert.ok(
      written.size >= primitive.writtenFloor,
      `only ${written.size} ${primitive.name} family classes were found in its markup, against a ` +
        `floor of ${primitive.writtenFloor}. A collapse to a handful means the markup region is ` +
        'being sliced wrongly and the sheet is about to be declared clean on the strength of a ' +
        'few selectors.'
    );
  }
});

test('every primitive writes the namespace roots its rules are anchored on', () => {
  for (const primitive of PRIMITIVES) {
    // Read from CLASS ATTRIBUTES (and, for a `composesClasses` primitive, the composed array's
    // own literals) rather than from the markup text, because every one of these components also
    // NAMES its roots in a comment explaining them. A prose mention would satisfy a substring
    // search while the class itself had been deleted, which is precisely the state this clause
    // exists to catch. `attributes` moves with the same widening: for `Button` and
    // `IconButton` the only markup class attribute is `class={classes}`, an identifier the plain
    // extractor cannot read, so `attributes` would otherwise be empty and the non-vacuity guard
    // below would hard-fail for both — deriving it from the composed region too is what makes it
    // non-empty for the reason the guard's own message states.
    const attributes = classValuesFor(primitive, primitive.components[0]);
    const emitted = new Set(
      primitive.components.flatMap((file) =>
        classValuesFor(primitive, file).flatMap((value) => value.split(/\s+|(?=\$\{)/))
      )
    );
    assert.ok(
      attributes.length > 0,
      `no class attributes were read out of ${primitive.name}'s markup, so the assertion below ` +
        'holds over nothing'
    );

    // The class-prop floor, scoped to entries that declare a list. The control
    // below deletes a root from a class-prop VALUE, which proves the reader is consulted — but it
    // cannot tell "the reader found nothing" apart from "the value is absent", because both leave
    // the root unemitted. This floor separates them. It is scoped because the `SearchablePopover`
    // entry declares no `classProps` at all and an unscoped floor would red on a correct entry:
    if (primitive.classProps) {
      const propValues = primitive.components.flatMap((file) =>
        classPropValues(primitive, file, markupRegion(file))
      );
      assert.equal(
        propValues.length,
        primitive.classProps.length * primitive.components.length,
        `${primitive.name} declares ${primitive.classProps.length} class prop(s) and this gate ` +
          `read ${propValues.length} value(s) for them. A class prop is how this component's ` +
          'namespace roots reach the DOM now, so a value the reader cannot see is a root nothing ' +
          'emits.'
      );
    }

    for (const root of primitive.roots) {
      assert.ok(
        emitted.has(root),
        `${primitive.name} no longer writes \`${root}\` on an element of its own, so every rule ` +
          'rooted at it matches nothing. The picker would draw unstyled EVERYWHERE — including ' +
          'the manager — which is a louder failure than the one this gate was written for, and ' +
          'no CSS-only check would see it.'
      );
    }
  }
});

test('a declared class prop is a prop of the component it is passed to', () => {
  // CLAUSE (c). A `classProps` name is resolved against `classPropsOwner`.
  // value is HANDED TO — not against the entry's own component, which only supplies it. Checking
  // it against the entry would check nothing: `IconPicker` does not declare `pickerClass`,
  // `SearchablePopover` does. Rename the primitive's prop and this clause reds; without it the
  // reader above would go on matching a `pickerClass="…"` attribute that Svelte now discards.
  let checked = 0;
  for (const primitive of PRIMITIVES) {
    if (!primitive.classProps) {
      assert.ok(
        !primitive.classPropsOwner,
        `${primitive.name} names a \`classPropsOwner\` without declaring any \`classProps\`, so ` +
          'the owner is resolved against nothing'
      );
      continue;
    }
    assert.ok(
      primitive.classPropsOwner,
      `${primitive.name} declares class props without naming the component they are passed to, ` +
        'so this clause cannot tell whether the primitive still declares them'
    );
    const declared = new Set(declaredPropNames(read(primitive.classPropsOwner)));
    for (const name of primitive.classProps) {
      assert.ok(
        declared.has(name),
        `${primitive.classPropsOwner} no longer declares \`${name}\`, which ${primitive.name} ` +
          'passes as a class prop. Svelte silently discards an unknown prop, so the classes that ' +
          'value carries would reach no element and every rule naming them would match nothing — ' +
          'while the emission clause above went on reading the value out of the call site.'
      );
      checked += 1;
    }
  }
  assert.ok(
    checked >= 10,
    `only ${checked} declared class props were resolved against their owner, against a floor of ` +
      '10 — five each for the two pickers. A lower number means the entries have lost their ' +
      'declarations and this clause is holding over nothing.'
  );
});

test('the class-prop reader is what credits a caller root, and it fires', () => {
  // TWO POSITIVE CONTROLS, both run against MUTATED SOURCE TEXT rather than against a stubbed
  // reader, because a stub proves only that the assertion is wired to something.
  const iconPicker = PRIMITIVES.find((entry) => entry.name === 'IconPicker');
  const file = iconPicker.components[0];
  const markup = markupRegion(file);

  // CONTROL 1 — the emission route. Delete `fabricate-icon-picker` from the `pickerClass` VALUE
  // and the root must stop being emitted. This is the whole reason the reader exists: before it,
  // the root arrived only through that prop and `classAttributeValues` could not see it, which is
  // exactly how the re-platform red the emission clause above.
  const withoutRoot = markup.replace(
    'pickerClass="fabricate-icon-picker essence-icon-picker"',
    'pickerClass="essence-icon-picker"'
  );
  assert.notEqual(
    withoutRoot,
    markup,
    'the control did not perturb anything — `IconPicker` no longer passes its root through ' +
      '`pickerClass` in the form this control edits, so the mutation proved nothing and the ' +
      'clause below is vacuous'
  );
  const emittedWithout = new Set(
    [
      ...classAttributeValues(withoutRoot),
      ...classPropValues(iconPicker, file, withoutRoot),
    ].flatMap((value) => value.split(/\s+/))
  );
  assert.ok(
    !emittedWithout.has('fabricate-icon-picker'),
    'deleting `fabricate-icon-picker` from the `pickerClass` value left the root still emitted, ' +
      'so the emission clause above would pass over a picker whose panel rules root at nothing'
  );
  const emitted = new Set(classValuesFor(iconPicker, file).flatMap((value) => value.split(/\s+/)));
  assert.ok(
    emitted.has('fabricate-icon-picker'),
    'the unmutated reading does not find the root either, so control 1 measured a reader that ' +
      'never works rather than one that stops working'
  );

  // CONTROL 2 — the ownership route. A class prop the primitive does not declare must red clause
  // (c) above, so a renamed primitive prop cannot leave this gate reading a value Svelte discards.
  const renamed = { ...iconPicker, classProps: Object.freeze(['pickerClassName']) };
  const declared = new Set(declaredPropNames(read(renamed.classPropsOwner)));
  assert.ok(
    !declared.has(renamed.classProps[0]),
    'the control name is a real prop of the primitive, so it proves nothing about a prop that is ' +
      'not'
  );
  assert.ok(
    declared.has('pickerClass'),
    'the primitive does not declare `pickerClass` either, so control 2 measured a reader that ' +
      'never resolves rather than one that stops resolving'
  );
});

test('the application-root detector fires', () => {
  for (const primitive of PRIMITIVES) {
    assert.ok(
      isApplicationRoot('fabricate-manager', primitive),
      `the detector no longer recognises \`fabricate-manager\` for ${primitive.name}, so this ` +
        'gate cannot see the exact regression it exists to catch'
    );
    for (const root of primitive.roots) {
      assert.ok(
        !isApplicationRoot(root, primitive),
        `the detector treats ${primitive.name}'s OWN namespace root \`${root}\` as an application ` +
          'root, so it would red on the shipped tree and be "fixed" by deleting it'
      );
    }
    assert.ok(
      !isApplicationRoot(primitive.anchors[0], primitive),
      `the detector matches the plain family class \`${primitive.anchors[0]}\`, so it is deciding ` +
        'on the wrong population'
    );
    for (const inherited of primitive.inheritedRoots ?? []) {
      assert.ok(
        !isApplicationRoot(inherited, primitive),
        `the detector treats \`${inherited}\` as an application root for ${primitive.name}, which ` +
          'composes it. Its panel rules would be reported as app-rooted and would be "fixed" by ' +
          'deleting the composed primitive’s own root from them.'
      );
    }
  }
});

test('a composed root is another primitive’s, and both new exemptions stay entry-scoped', () => {
  // Clause for `inheritedRoots` and `namespacedFamily`. Both widen the set of
  // classes that are NOT application roots, which is the one direction that can make this whole
  // file pass over the regression it exists to catch. So both are proved to be scoped to the
  // entry that declares them, and the inherited names are proved to be real roots of a real
  // sibling entry rather than a free-text exemption.
  const roots = new Map(PRIMITIVES.map((entry) => [entry.name, new Set(entry.roots)]));
  let inheritedChecked = 0;
  for (const primitive of PRIMITIVES) {
    for (const inherited of primitive.inheritedRoots ?? []) {
      const owner = PRIMITIVES.find(
        (entry) => entry !== primitive && roots.get(entry.name).has(inherited)
      );
      assert.ok(
        owner,
        `${primitive.name} names \`${inherited}\` as an inherited namespace root, but no other ` +
          'entry in this table declares it. An inherited root is exempt from the emission clause ' +
          'because a SIBLING entry proves the composed primitive still writes it — with no such ' +
          'sibling the exemption proves nothing and any class could be spelled into it.'
      );
      inheritedChecked += 1;
    }
  }
  assert.equal(
    inheritedChecked,
    3,
    `${inheritedChecked} inherited roots were resolved against their owner, against the two ` +
      '`Select` declares plus the one `SortableList` declares on `IconButton`. A ' +
      'different number means an entry gained or lost a composed root without this clause being ' +
      'read.'
  );

  const select = PRIMITIVES.find((entry) => entry.name === 'Select');
  const searchablePopover = PRIMITIVES.find((entry) => entry.name === 'SearchablePopover');
  const pagination = PRIMITIVES.find((entry) => entry.name === 'Pagination');

  // `namespacedFamily` covers an interpolated per-size rung FOR ITS OWN ENTRY ONLY.
  assert.ok(
    !isApplicationRoot('fabricate-select-trigger-toolbar', select),
    'a per-size rung of `Select`’s own family is read as an application root, so the four ' +
      'trigger rules would be reported as manager-rooted and "fixed" by deleting the size'
  );
  assert.ok(
    isApplicationRoot('fabricate-select-trigger-toolbar', searchablePopover),
    '`namespacedFamily` is exempting `Select`’s classes for OTHER primitives too, so a rule ' +
      'putting one of them in front of another family would stop being gated'
  );

  // An inherited root is exempt for the composer and an application root for everyone else.
  assert.ok(
    !isApplicationRoot('fabricate-picker-popover', select),
    '`Select`’s panel rules name `SearchablePopover`’s panel root, which it composes; reading it ' +
      'as an application root reds every one of them on correct code'
  );
  assert.ok(
    isApplicationRoot('fabricate-picker-popover', pagination),
    'the inherited-root exemption has leaked past the entry that declares it, so any primitive ' +
      'could root its rules at another’s namespace and this gate would allow it'
  );
});

test('the composed-class region is read from the actual array literal, not the markup', () => {
  // A reader that stops finding the array must RED rather than fall back to treating the
  // (empty, for these two) markup region as the whole story — silence there would declare the
  // sheet clean by examining a family of zero classes instead of reporting the regression.
  const managerButton = PRIMITIVES.find((entry) => entry.name === 'Button');
  const managerButtonRegion = composedClassRegion(managerButton.components[0]);
  assert.ok(
    managerButtonRegion.includes("'fabricate-button'"),
    `${managerButton.components[0]}'s composed-class array no longer contains the literal ` +
      '`classesWrittenBy` reads for Button, so a reader that stops finding the array ' +
      'would examine an empty family instead of reporting the regression'
  );

  const iconButton = PRIMITIVES.find((entry) => entry.name === 'IconButton');
  const iconButtonRegion = composedClassRegion(iconButton.components[0]);
  assert.ok(
    iconButtonRegion.includes("'fabricate-icon-button'"),
    `${iconButton.components[0]}'s composed-class array no longer contains the literal ` +
      '`classesWrittenBy` reads for IconButton, so a reader that stops finding the array would ' +
      'examine an empty family instead of reporting the regression'
  );

  // The root-emission clause's OWN non-vacuity local (`attributes`, above) is derived from this
  // same region for a `composesClasses` entry, so it reads these same literals: deleting
  // `'fabricate-button'` from `Button.svelte`'s array reds `every primitive writes the
  // namespace roots its rules are anchored on` above, not this test — the two are the same
  // reading, exercised by a different assertion.
  for (const primitive of [managerButton, iconButton]) {
    const literals = composedClassLiteralValues(primitive.components[0]);
    for (const root of primitive.roots) {
      assert.ok(
        literals.includes(root),
        `${primitive.components[0]}'s composed-class array no longer contains its own root ` +
          `\`${root}\` as an unconditional literal, so the root-emission clause above would find ` +
          'nothing to check'
      );
    }
  }
});

test('the class-map reader is what puts the per-host class in the family, and it fires', () => {
  // CLAUSE (d), and the shape is the composed-region clause's above.
  const toggle = PRIMITIVES.find((entry) => entry.name === 'StatusToggle');
  assert.deepEqual(
    toggle.classMaps,
    ['HOST_CLASSES'],
    'StatusToggle declares exactly this one class map, and this clause is stated over it. It is ' +
      'no longer the only entry that declares one — `EditorTabs` declares `DEFAULT_CLASSES` for a ' +
      'different reason, and has its own controls below — so the two are proved separately.'
  );

  // POSITIVE CONTROL 1: the region really holds the string.
  const region = classMapRegion(toggle.components[0], 'HOST_CLASSES');
  assert.ok(
    region.includes("'manager-tool-setting-toggle'"),
    `${toggle.components[0]}'s HOST_CLASSES no longer contains the class this gate reads for the ` +
      'checkbox host, so a reader that stops finding the map would examine a family short by one ' +
      'class instead of reporting the regression'
  );
  // AND THE OTHER TWO REGIONS CANNOT SEE IT.
  assert.ok(
    !markupRegion(toggle.components[0]).includes('manager-tool-setting-toggle"') &&
      !composedClassRegion(toggle.components[0]).includes('manager-tool-setting-toggle'),
    'the checkbox host class has moved into the markup or into the composed array, so this ' +
      'reader is no longer the thing that credits it and the control below proves nothing'
  );

  // POSITIVE CONTROL 2: dropping the field really costs the family those two rules. Stated as a
  // measured DIFFERENCE rather than as remembered numbers, over a copy of the entry with
  // `classMaps` removed — the exact state the tree was in before this reader landed.
  const withoutMap = Object.freeze({ ...toggle, classMaps: undefined });
  const withMap = classesWrittenBy(toggle);
  const without = classesWrittenBy(withoutMap);
  assert.ok(
    withMap.has('manager-tool-setting-toggle') && !without.has('manager-tool-setting-toggle'),
    'the class map is not what credits `manager-tool-setting-toggle`, so dropping it costs the ' +
      'family nothing and this control is vacuous'
  );

  const family = (entry, written) => pickerSelectors(written, entry);

  // THE OWNERSHIP HALF. The checkbox host`s own 34px box and the `:has()` ring on it both stay IN
  // the family without the map — the box through the root, which is the switch`s
  // only class, and the ring through `-toggle-input` — but both are judged CALLER-owned there,
  // because the host class they also name is not in `written`. Two rules unexamined, from one
  // missing reader.
  const ownedWith = family(toggle, withMap).filter((selector) =>
    isPrimitiveOwned(selector, withMap, toggle)
  );
  const ownedWithout = family(withoutMap, without).filter((selector) =>
    isPrimitiveOwned(selector, without, withoutMap)
  );
  assert.ok(
    ownedWith.includes('.fabricate-toggle.manager-tool-setting-toggle') &&
      !ownedWithout.includes('.fabricate-toggle.manager-tool-setting-toggle'),
    'dropping the class map must take the checkbox host`s own 34px box out of the owned set, ' +
      'or this file never examines where that rule is rooted'
  );
  assert.equal(
    ownedWith.length - ownedWithout.length,
    2,
    'the class map must move exactly two selectors into the owned set — the checkbox host`s box ' +
      'and the `:has()` ring on it. Neither is re-rooted without it, and the sheet reports clean.'
  );
});

test('the class-map reader is also what puts a PROP DEFAULT in the family, and it fires', () => {
  // Clause (d) a second time, over the other shape a class map hides. `StatusToggle`
  // chooses its host's class out of a map at render time; `EditorTabs` DEFAULTS three class PROPS
  // to its own family, and a default is in neither of the other two regions — the markup writes
  // `class={containerClass}`, a bare identifier `classAttributeValues` cannot match at all, and
  // `` class={`${buttonClass} …`} ``, whose family tokens are all interpolated. So the two entries
  // exercise the same reader against two different hiding places, and both are proved.
  const tabs = PRIMITIVES.find((entry) => entry.name === 'EditorTabs');
  assert.deepEqual(
    tabs.classMaps,
    ['DEFAULT_CLASSES'],
    'EditorTabs declares exactly this one class map, and this clause is stated over it'
  );

  // POSITIVE CONTROL 1: the region really holds the strings.
  const region = classMapRegion(tabs.components[0], 'DEFAULT_CLASSES');
  assert.ok(
    region.includes("'manager-editor-tab-button'"),
    `${tabs.components[0]}'s DEFAULT_CLASSES no longer contains the button class this gate reads, ` +
      'so a reader that stops finding the map would examine a family short by three classes ' +
      'instead of reporting the regression'
  );

  // AND THE MARKUP REGION CANNOT SEE IT, which is the whole reason the reader is consulted here.
  assert.ok(
    !markupRegion(tabs.components[0]).includes('manager-editor-tab-button'),
    'the button class has moved into the markup, so this reader is no longer the thing that ' +
      'credits it and the control below proves nothing'
  );

  // POSITIVE CONTROL 2: dropping the field really costs the family five of its eight owned rules,
  // stated as a measured DIFFERENCE over a copy of the entry with `classMaps` removed — the exact
  // state this component was in before the defaults were frozen into a map. The figure is the one
  // the GATE emits (`owned.length`), not the eight rules the change re-roots, because a control
  // publishing a number the gate never produces cannot be checked against the gate.
  const withoutMap = Object.freeze({ ...tabs, classMaps: undefined });
  const withMap = classesWrittenBy(tabs);
  const without = classesWrittenBy(withoutMap);
  assert.equal(
    withMap.size,
    6,
    'the map must credit all six family classes: the container, the button and the badge from ' +
      'the defaults, the count, the dot and the padlock from the markup'
  );
  assert.equal(
    without.size,
    3,
    'without the map only the count, the dot and the padlock are literals in the markup; a different number ' +
      'means the family reaches this gate some other way and the control below measures nothing'
  );

  const ownedIn = (entry, written) =>
    pickerSelectors(written, entry).filter((selector) =>
      isPrimitiveOwned(selector, written, entry)
    );
  assert.equal(
    ownedIn(tabs, withMap).length,
    8,
    'the strip owns eight of the eleven selectors that name a class it writes'
  );
  assert.equal(
    ownedIn(withoutMap, without).length,
    3,
    'dropping the class map must take the gate-owned count from 8 to 3 — only the count, dot and ' +
      'padlock rules survive, and the strip`s own container, button, hover, active, ' +
      'active-padlock ' +
      'and badge rules all read CALLER-owned, gate-inert, and would have been left rooted at ' +
      '`.fabricate-manager` with this file reporting the family clean'
  );
});

/**
 * The entries whose ROOT ELEMENT is another entry's, so TWO namespace roots land on ONE element.
 */
const CO_ROOTED_PAIRS = Object.freeze([
  Object.freeze({ host: 'Field', guest: 'RadioCardGroup', hostFloor: 20, guestFloor: 28 }),
  Object.freeze({ host: 'Field', guest: 'ModifierPillSelect', hostFloor: 20, guestFloor: 11 }),
]);

test('two namespace roots on one element stay disjoint families', () => {
  const namesAny = (selector, entry) => {
    const classes = classesOf(selector);
    const family = new RegExp(`^(?:${entry.family})$`);
    return classes.some((cls) => entry.roots.includes(cls) || family.test(cls));
  };

  for (const pair of CO_ROOTED_PAIRS) {
    const host = PRIMITIVES.find((entry) => entry.name === pair.host);
    const guest = PRIMITIVES.find((entry) => entry.name === pair.guest);
    assert.ok(host && guest, `both ${pair.host} and ${pair.guest} must exist for this clause`);

    // NON-VACUITY FIRST: each family must have a real population in the sheet.
    const hostSelectors = allSelectors().filter((selector) => namesAny(selector, host));
    const guestSelectors = allSelectors().filter((selector) => namesAny(selector, guest));
    assert.ok(
      hostSelectors.length >= pair.hostFloor,
      `only ${hostSelectors.length} selectors name the ${pair.host} family, so the intersection ` +
        'below is empty for the wrong reason'
    );
    assert.ok(
      guestSelectors.length >= pair.guestFloor,
      `only ${guestSelectors.length} selectors name the ${pair.guest} family, so the ` +
        'intersection below is empty for the wrong reason'
    );

    assert.deepEqual(
      allSelectors().filter((selector) => namesAny(selector, host) && namesAny(selector, guest)),
      [],
      `a selector names both \`${pair.host}\`s family and \`${pair.guest}\`s. The two are ` +
        'co-rooted on ONE element, and each root is an APPLICATION root by name to the other ' +
        'entry, so this selector is `gated` on both of them and no re-rooting form of it exists. ' +
        'Write it against whichever family actually owns the declaration.'
    );

    // AND THE PATTERNS THEMSELVES CANNOT OVERLAP.
    const hostFamily = new RegExp(`^(?:${host.family})$`);
    const guestFamily = new RegExp(`^(?:${guest.family})$`);
    for (const anchor of guest.anchors) {
      assert.ok(
        !hostFamily.test(anchor),
        `\`${anchor}\` matches the ${pair.host} family pattern, so a ${pair.guest} rule can ` +
          `enter the ${pair.host} entry\`s population and be judged by it`
      );
    }
    for (const anchor of host.anchors) {
      assert.ok(
        !guestFamily.test(anchor),
        `\`${anchor}\` matches the ${pair.guest} family pattern, so a ${pair.host} rule can ` +
          `enter the ${pair.guest} entry\`s population and be judged by it`
      );
    }
  }
});

test('the status card`s root stays off every rule the switch owns', () => {
  const toggleCard = PRIMITIVES.find((entry) => entry.name === 'ToggleCard');
  const statusToggle = PRIMITIVES.find((entry) => entry.name === 'StatusToggle');
  assert.ok(toggleCard && statusToggle, 'both entries must exist for this clause to mean anything');

  const namesAny = (selector, entry) => {
    const classes = classesOf(selector);
    const family = new RegExp(`^(?:${entry.family})$`);
    return classes.some((cls) => entry.roots.includes(cls) || family.test(cls));
  };

  // NON-VACUITY FIRST, on both sides, or the intersection below is empty for the wrong reason.
  const cardSelectors = allSelectors().filter((selector) => namesAny(selector, toggleCard));
  const switchSelectors = allSelectors().filter((selector) => namesAny(selector, statusToggle));
  assert.ok(
    cardSelectors.length >= 20,
    `only ${cardSelectors.length} selectors name the status-card family, so the intersection ` +
      'below is empty for the wrong reason'
  );
  assert.ok(
    switchSelectors.length >= 18,
    `only ${switchSelectors.length} selectors name the switch family, so the intersection below ` +
      'is empty for the wrong reason'
  );

  assert.deepEqual(
    allSelectors().filter(
      (selector) => namesAny(selector, toggleCard) && namesAny(selector, statusToggle)
    ),
    [],
    'a selector names both `ToggleCard`s family and `StatusToggle`s. The switch is COMPOSED, so ' +
      'its chrome is its own primitive`s: a rule rooted at `.fabricate-toggle-card` that reaches ' +
      'a `fabricate-toggle*` class is gated on the Toggle entry, because that root is an ' +
      'APPLICATION root by name to it. Deepen the override at the card`s own root instead.'
  );

  // AND THE PATTERNS THEMSELVES CANNOT OVERLAP.
  const cardFamily = new RegExp(`^(?:${toggleCard.family})$`);
  const switchFamily = new RegExp(`^(?:${statusToggle.family})$`);
  for (const anchor of statusToggle.anchors) {
    assert.ok(
      !cardFamily.test(anchor),
      `\`${anchor}\` matches the status-card family pattern, so a switch rule can enter this ` +
        'entry`s population and be judged by it'
    );
  }
  for (const anchor of toggleCard.anchors) {
    assert.ok(
      !switchFamily.test(anchor),
      `\`${anchor}\` matches the switch family pattern, so a card rule can enter the Toggle ` +
        'entry`s population and be judged by it'
    );
  }

  // AND THE PATTERN REFUSES THE ROW SLOT IT IS A PREFIX OF. `manager-recipe-status` is the recipe
  // ROW's own class and is written by no component in this family; the alternation of five
  // suffixes is what excludes it, and a `manager-recipe-status[\w-]*` pattern would not.
  assert.ok(
    !cardFamily.test('manager-recipe-status'),
    'the status-card family pattern matches bare `manager-recipe-status`, the recipe row`s slot, ' +
      'which this primitive does not write and whose two rules must not be re-rooted at it'
  );
});

test('the application-root-attribute clause names a caller’s own container', () => {
  const managerButton = PRIMITIVES.find((entry) => entry.name === 'Button');
  const pagination = PRIMITIVES.find((entry) => entry.name === 'Pagination');

  // FIRES: an application root qualified by a per-view attribute is a caller's own container,
  // exactly like the `[data-manager-view=…]` caller rules the sheet still holds.
  assert.ok(
    namesCallersOwnContainer(".fabricate-manager[data-manager-view='world-essences']", pagination),
    'the clause no longer fires on an application root qualified by a per-view attribute, so the ' +
      'shipped per-view caller rules would stay gate-owned and red the ownership assertion below'
  );

  // DOES NOT FIRE: an attribute that qualifies the FAMILY's own compound is not an application
  // root at all — `fabricate.css`'s `data-essence-sort-direction` control on Button's own
  // family compound, which must stay gate-owned and re-rooted like its unattributed siblings.
  assert.ok(
    !namesCallersOwnContainer(
      '.fabricate-button.fabricate-button.fabricate-button[data-essence-sort-direction]',
      managerButton
    ),
    'the clause fires on an attribute that qualifies the family’s own compound rather than an ' +
      'application root, so that selector would wrongly leave the owned set and stop being re-rooted'
  );

  // DOES NOT FIRE: a bare application root with no attribute is the ORDINARY case.
  assert.ok(
    !namesCallersOwnContainer('.fabricate-manager', pagination),
    'the clause fires on a bare application root with no attribute, which would exempt every ' +
      'plain .fabricate-manager compound from ownership'
  );

  // NON-VACUITY: the clause reaches every entry's shipped caller-container rules, not just the
  // synthetic control above. Measured at 10: the task editor's compact search rule, qualified by
  // `[data-manager-view="gathering-task-edit"]`, went with the drop rules toolbar it sized.
  const callerContainerSelectors = PRIMITIVES.flatMap((primitive) =>
    pickerSelectors(classesWrittenBy(primitive), primitive).filter((selector) =>
      compoundsOf(selector).some((compound) => namesCallersOwnContainer(compound, primitive))
    )
  );
  assert.ok(
    callerContainerSelectors.length >= 10,
    `only ${callerContainerSelectors.length} selectors were recognised by the ` +
      'application-root-attribute clause across every entry, against a floor of 10. A lower number means the clause ' +
      'has stopped recognising a caller’s own container and those rules would wrongly enter the ' +
      'owned set below.'
  );
});

test('the option cards’ one caller rule is the Difficulty fields’ margin', () => {
  const primitive = PRIMITIVES.find((entry) => entry.name === 'RadioCardGroup');
  const written = classesWrittenBy(primitive);
  assert.deepEqual(
    pickerSelectors(written, primitive).filter(
      (selector) => !isPrimitiveOwned(selector, written, primitive)
    ),
    [
      '.fabricate-manager .manager-checks-card .manager-resolution-mode-card + .manager-checks-difficulty-fields',
    ],
    'a caller rule names the option-card family again. The face is the primitive’s alone, so a ' +
      'route that repaints it draws a second face; state the difference in the primitive instead.'
  );
});

test('another entry’s root is a caller container only when no application root leads', () => {
  const owns = (name, selector) => {
    const primitive = PRIMITIVES.find((entry) => entry.name === name);
    return isPrimitiveOwned(selector, classesWrittenBy(primitive), primitive);
  };
  assert.ok(
    !owns('IconButton', '.fabricate-pagination .fabricate-icon-button'),
    'the pager’s rule over the button it composes is read as IconButton’s own, so the gate would ' +
      'demand the pager drop its root from its own rule'
  );
  for (const [name, selector] of [
    ['Button', '.fabricate-manager .fabricate-card .fabricate-button.fabricate-button'],
    ['StatusToggle', '.fabricate-manager .fabricate-sortable-list .fabricate-toggle'],
  ]) {
    assert.ok(
      owns(name, selector),
      `\`${selector}\` leads with \`fabricate-manager\`, yet the composing primitive’s class ` +
        `exempts it, so the gated clause never sees a rule that paints ${name} only in the manager`
    );
  }
});

test('every rule a primitive owns is rooted at the primitive, not at an application', () => {
  for (const primitive of PRIMITIVES) {
    const written = classesWrittenBy(primitive);
    const family = pickerSelectors(written, primitive);

    assert.ok(
      family.length >= primitive.familyFloor,
      `only ${family.length} selectors in ${STYLESHEET} name a class ${primitive.name} writes, ` +
        `against a floor of ${primitive.familyFloor}. A number this low means the family has been ` +
        'renamed or the reader has stopped finding it, and the assertions below guard an empty set.'
    );

    const owned = family.filter((selector) => isPrimitiveOwned(selector, written, primitive));

    assert.ok(
      owned.length >= primitive.ownedFloor,
      `only ${owned.length} of ${family.length} ${primitive.name} selectors are owned by the ` +
        `primitive, against a floor of ${primitive.ownedFloor}. The exemption is for a CALLER's ` +
        'override of the caller’s own markup; a number this low means the ownership test has ' +
        'widened into an escape hatch.'
    );
    if (primitive.exactOwned) {
      const callerRules = family.filter((selector) => !owned.includes(selector));
      assert.equal(
        owned.length,
        family.length,
        `${primitive.name} owns its whole family, yet callers style it:\n  ${callerRules.join('\n  ')}`
      );
    }

    const gated = owned.filter((selector) =>
      classesOf(selector).some((cls) => isApplicationRoot(cls, primitive))
    );
    assert.deepEqual(
      gated,
      [],
      `these selectors put an application root in front of a class ${primitive.name} renders, so ` +
        'the primitive paints only inside that one app and every caller elsewhere draws unstyled:\n  ' +
        gated.join('\n  ') +
        '\n\nThe sheet is page-global, so the root cannot just be deleted: use the primitive’s own ' +
        `namespace class instead (${primitive.roots.map((root) => `.${root}`).join(' / ')}), which ` +
        'is the same specificity and travels with the component.'
    );

    const rootless = owned.filter(
      (selector) =>
        !classesOf(compoundsOf(selector)[0]).some((cls) => isNamespaceClass(cls, primitive))
    );
    assert.deepEqual(
      rootless,
      [],
      `these selectors are ${primitive.name}'s own but are not rooted at one of its namespace ` +
        'classes, so they either bleed page-wide or match nothing:\n  ' +
        rootless.join('\n  ')
    );
  }
});

/** The fixture half, and it is not hypothetical. */
const DETECTOR_FIXTURE_EXEMPTIONS = Object.freeze([
  Object.freeze({
    file: 'tests/components/searchable-popover-source-contract.test.js',
    primitive: 'SearchablePopover',
    attributeCount: 3,
    elementCount: 4,
    why:
      'the `DETECTOR_FIXTURE` source string, which exists to prove the raw-site detector fires. ' +
      'Its attributes depict UNCONVERTED markup on purpose; namespacing them would make the ' +
      'fixture depict a converted site and the discrimination clause would pass vacuously.',
  }),
  Object.freeze({
    file: 'tests/components/editor-tabs-adoption-contract.test.js',
    primitive: 'EditorTabs',
    attributeCount: 1,
    elementCount: 4,
    why:
      'the `DETECTOR_FIXTURE` and `detectorFixture.lowered` source strings, which exist to prove ' +
      'the raw-site detector fires and to prove it counts a LOWERED corpus differently. Four of ' +
      'their elements carry a family class on purpose — two raw tab buttons, the container the ' +
      'token is deliberately NOT, and the lowered probe — and namespacing any of them would make ' +
      'the fixture depict a CONVERTED site, at which point the contract counts 0 raw sites and ' +
      'passes over a tree that could have any number.',
  }),
]);

/** Each mirrored anchor a fixture class value copies, with its root and whether it lacks it. */
function attributeOffence(primitive, value) {
  const classes = value.split(/\s+/);
  return primitive.mirrored
    .filter(({ anchor }) => classes.includes(anchor))
    .map(({ root }) => ({ root, offends: !classes.includes(root) }));
}

/** A primitive's class value with each class-map read and map-defaulted prop resolved. */
function resolvedClassValue(primitive, file, value) {
  let resolved = value;
  for (const map of primitive.classMaps ?? []) {
    const region = classMapRegion(file, map);
    const entry = (key) => new RegExp(String.raw`\b${key}:\s*'([^']*)'`).exec(region)?.[1] ?? '';
    const defaults = new Map(
      [...read(file).matchAll(new RegExp(String.raw`(\w+)\s*=\s*${map}\.(\w+)`, 'g'))].map(
        ([, prop, key]) => [prop, entry(key)]
      )
    );
    const everyValue = [...region.matchAll(/:\s*'([^']*)'/g)].map(([, cls]) => cls).join(' ');
    resolved = resolved
      .replaceAll(new RegExp(String.raw`\b${map}\[[^\]]*\]`, 'g'), everyValue)
      .replaceAll(/\$\{\s*(\w+)\s*\}/g, (whole, prop) => defaults.get(prop) ?? whole);
  }
  return resolved;
}

/** Per root, the family classes the primitive writes in one class value beside that root. */
function rootElementClasses(primitive) {
  const byRoot = new Map(primitive.roots.map((root) => [root, new Set()]));
  for (const file of primitive.components) {
    const markup = markupRegion(file);
    const values = [
      ...classAttributeValues(markup),
      ...classPropValues(primitive, file, markup),
      ...(primitive.composesClasses ? [composedClassRegion(file)] : []),
    ].map((value) => resolvedClassValue(primitive, file, value));
    for (const value of values) {
      const family = value.match(new RegExp(primitive.family, 'g')) ?? [];
      for (const [root, classes] of byRoot) {
        if (!new RegExp(String.raw`(?<![\w-])${root}(?![\w-])`).test(value)) continue;
        for (const cls of family) classes.add(cls);
      }
    }
  }
  return byRoot;
}

const memoByPrimitive = (derive) => {
  const cache = new Map();
  return (primitive) => {
    if (!cache.has(primitive)) cache.set(primitive, derive(primitive));
    return cache.get(primitive);
  };
};
const familyWrittenBy = memoByPrimitive(classesWrittenBy);
const rootElementOf = memoByPrimitive(rootElementClasses);

/**
 * The family classes a fixture element copies, and whether a root reaches them: a strict ancestor
 * carries a root, or the element carries one and copies only that root element's classes.
 */
function ancestryOffence(primitive, element) {
  const isRoot = (cls) => primitive.roots.includes(cls);
  const copied = element.classes.filter((cls) => familyWrittenBy(primitive).has(cls));
  const ancestors = element.ancestry.slice(0, element.ancestry.length - element.classes.length);
  const ownRoots = element.classes.filter(isRoot);
  const onOwnRoot = (cls) => ownRoots.some((root) => rootElementOf(primitive).get(root).has(cls));
  const rooted = ancestors.some(isRoot) || (ownRoots.length > 0 && copied.every(onOwnRoot));
  return { copied, rooted };
}

test('every mirrored anchor is a class its primitive writes beside that root', () => {
  // A root the primitive composes rather than writes (`Select`'s) pairs with any root it writes.
  const pairs = (primitive, { anchor, root }) => {
    const byRoot = rootElementOf(primitive);
    const paired = byRoot.has(root) ? [byRoot.get(root)] : [...byRoot.values()];
    return paired.some((classes) => classes.has(anchor));
  };
  const unpaired = PRIMITIVES.flatMap((primitive) =>
    primitive.mirrored
      .filter((mirror) => !pairs(primitive, mirror))
      .map(({ anchor, root }) => `${primitive.name}: ${anchor} beside ${root}`)
  );
  assert.deepEqual(unpaired, [], 'a mirrored anchor must be a root-element class of its root');
  const tabs = PRIMITIVES.find(({ name }) => name === 'EditorTabs');
  assert.ok(
    !rootElementOf(tabs).get('fabricate-tabs').has('manager-editor-tab-button'),
    'a prop default resolves to its own map entry, never to the whole map'
  );
});

// Assembled at run time, so this file holds no fixture the live clauses below read.
const fixtureText = (text) =>
  text
    .replaceAll('@NAME', 'className')
    .replaceAll('@ADD', 'classList.add')
    .replaceAll('@ROOT', 'fabricate-picker')
    .replaceAll('@FAMILY', 'manager-travel');
const searchablePopover = PRIMITIVES.find(({ name }) => name === 'SearchablePopover');
const unrootedIn = (text) =>
  elementsWithAncestry(fixtureText(text))
    .filter((element) => {
      const { copied, rooted } = ancestryOffence(searchablePopover, element);
      return copied.length > 0 && !rooted;
    })
    .map((element) => element.classes.join(' '));

test('both fixture clauses read a literal imperative class write and skip a dynamic one', () => {
  const assigned = classAttributesInFixture(fixtureText("x.@NAME = '@FAMILY-picker';"));
  assert.deepEqual(
    assigned.flatMap((value) => attributeOffence(searchablePopover, value)),
    [{ root: 'fabricate-picker', offends: true }]
  );
  assert.deepEqual(unrootedIn("x.@ADD('@FAMILY-option');"), ['manager-travel-option']);
  const dynamic = "x.@NAME = `${stem}-picker`; x.@NAME = '@FAMILY-' + part; x.@ADD(name);";
  assert.deepEqual(classAttributesInFixture(fixtureText(dynamic)), []);
});

test('a family element sits under a root, or on that root element with its classes only', () => {
  assert.deepEqual(unrootedIn('<li class="@ROOT-popover @FAMILY-option"></li>'), [
    'fabricate-picker-popover manager-travel-option',
  ]);
  assert.deepEqual(
    unrootedIn('<div class="@ROOT-popover @FAMILY-popover"><li class="@FAMILY-option"></li></div>'),
    []
  );
  assert.deepEqual(unrootedIn('<div class="@ROOT @FAMILY-picker"></div>'), []);
});

test('hand-built fixture markup carries the namespace roots the primitive writes', () => {
  const sources = collectWorkingTreeSources(['tests'], ['.js']);
  // COMMENT-BLANKED first, offsets preserved (`stripComments` replaces comment characters with
  // spaces rather than deleting them), so a PROSE mention of a mirrored anchor — a docblock, an
  // assertion message quoting the literal — cannot pose as a fixture attribute. Without this,
  // adding `mirrored` for three families whose classes are discussed in prose throughout `tests/`
  // turns every such mention into an unrepairable offender.
  const blanked = new Map(
    Object.entries(sources).map(([file, text]) => [file, stripComments(text)])
  );
  const exempt = new Set(
    DETECTOR_FIXTURE_EXEMPTIONS.map((entry) => `${entry.file}|${entry.primitive}`)
  );
  const exemptHits = new Map();
  const offenders = [];
  let attributes = 0;

  for (const primitive of PRIMITIVES) {
    for (const [file, text] of blanked) {
      for (const value of classAttributesInFixture(text)) {
        for (const { root, offends } of attributeOffence(primitive, value)) {
          attributes += 1;
          if (!offends) continue;
          const key = `${file}|${primitive.name}`;
          if (exempt.has(key)) {
            exemptHits.set(key, (exemptHits.get(key) ?? 0) + 1);
            continue;
          }
          offenders.push(`${file}: class="${value}" (needs \`${root}\`)`);
        }
      }
    }
  }

  assert.ok(
    attributes >= 131,
    `only ${attributes} fixture class attributes copy a primitive's root markup, against a floor ` +
      'of 131. A lower number means the scan is not reading the fixtures and the assertion below ' +
      'holds over nothing.'
  );

  assert.deepEqual(
    offenders,
    [],
    'these fixtures write a primitive’s root class without the namespace class beside it, so ' +
      'they render a copy no rule in the sheet reaches and measure a default rather than the ' +
      'product:\n  ' +
      offenders.join('\n  ')
  );

  // The exemption is only earned while it is still USED, and at the count it was recorded with.
  for (const entry of DETECTOR_FIXTURE_EXEMPTIONS) {
    const hits = exemptHits.get(`${entry.file}|${entry.primitive}`) ?? 0;
    assert.equal(
      hits,
      entry.attributeCount,
      `${entry.file} is exempted for ${entry.attributeCount} non-namespaced fixture attribute(s) ` +
        `against ${entry.primitive} and has ${hits}. Reason on record: ${entry.why}`
    );
  }
});

test('every fixture element in a picker’s family sits under one of its namespace roots', () => {
  // THE ATTRIBUTE CLAUSE ABOVE ONLY SEES A COPY OF THE ROOT ELEMENT.
  const sources = collectWorkingTreeSources(['tests'], ['.js']);
  // Comment-blanked for the same reason as the attribute clause above.
  const blanked = new Map(
    Object.entries(sources).map(([file, text]) => [file, stripComments(text)])
  );
  const exempt = new Set(
    DETECTOR_FIXTURE_EXEMPTIONS.map((entry) => `${entry.file}|${entry.primitive}`)
  );
  const exemptHits = new Map();
  const offenders = [];
  let elements = 0;

  for (const primitive of PRIMITIVES) {
    for (const [file, text] of blanked) {
      for (const element of elementsWithAncestry(text)) {
        const { copied, rooted } = ancestryOffence(primitive, element);
        if (copied.length === 0) continue;
        elements += 1;
        if (rooted) continue;
        const key = `${file}|${primitive.name}`;
        if (exempt.has(key)) {
          exemptHits.set(key, (exemptHits.get(key) ?? 0) + 1);
          continue;
        }
        offenders.push(
          `${file}: <${element.name} class="${element.classes.join(' ')}"> copies ` +
            `${primitive.name}'s ${copied.join(', ')} with no ` +
            `${primitive.roots.map((root) => `\`${root}\``).join(' or ')} above it or beside it`
        );
      }
    }
  }

  assert.ok(
    elements >= 413,
    `only ${elements} fixture elements copy a shared picker's markup, against a floor of 413. A ` +
      'lower number means the tag scanner has stopped reading the fixtures and the assertion ' +
      'below holds over nothing.'
  );

  assert.deepEqual(
    offenders,
    [],
    'these fixture elements render part of a shared picker outside the namespace root that makes ' +
      'the sheet reach them, so they measure an unstyled default while naming the primitive:\n  ' +
      offenders.join('\n  ')
  );

  for (const entry of DETECTOR_FIXTURE_EXEMPTIONS) {
    const hits = exemptHits.get(`${entry.file}|${entry.primitive}`) ?? 0;
    assert.equal(
      hits,
      entry.elementCount,
      `${entry.file} is exempted for ${entry.elementCount} rootless fixture element(s) against ` +
        `${entry.primitive} and has ${hits}. Reason on record: ${entry.why}`
    );
  }

  // A PRE/POST element total for one SUITE.
  const layoutFile = 'tests/components/manager-layout*.js';
  const layoutSources = Object.keys(sources).filter((file) =>
    file.startsWith('tests/components/manager-layout')
  );
  assert.ok(
    layoutSources.length >= 7,
    `the manager-layout suite scanned as ${layoutSources.length} modules, which is fewer than ` +
      'the seven surfaces it is split across — the prefix has stopped reaching it'
  );
  const familyRelevant = (text) =>
    PRIMITIVES.reduce((total, primitive) => {
      const written = classesWrittenBy(primitive);
      return (
        total +
        elementsWithAncestry(text).filter((element) =>
          element.classes.some((cls) => written.has(cls))
        ).length
      );
    }, 0);
  const totalAcross = (read) =>
    layoutSources.reduce((total, file) => total + familyRelevant(read(file)), 0);
  const rawLayoutElements = totalAcross((file) => sources[file]);
  const blankedLayoutElements = totalAcross((file) => blanked.get(file));
  assert.ok(
    blankedLayoutElements >= rawLayoutElements - 10,
    `blanking ${layoutFile}'s comments found ${blankedLayoutElements} family-relevant elements ` +
      `against ${rawLayoutElements} on the raw, unblanked text — a drop of more than 10 means ` +
      'the blanker is corrupting this scanner’s quote pairing and dropping real markup along ' +
      'with the comment prose it is meant to remove, rather than only removing the phantom ' +
      'elements this file’s docblocks illustrate inline.'
  );
  assert.ok(
    blankedLayoutElements >= 40,
    `only ${blankedLayoutElements} family-relevant elements were found in ${layoutFile} after ` +
      'blanking, against a floor of 40. A lossy stripper’s signature is a materially lower ' +
      'blanked total than a lossless one measures for this one file.'
  );
});

/**
 * The selectors of a primitive's scoped block that name an application root. Another entry's
 * namespace class is the root of a primitive this one composes, as a token `Button` the
 * expression field draws, so it is not an application root, as `isPrimitiveOwned` reads it in the
 * sheet.
 */
const scopedGated = (selectors, primitive) =>
  selectors.filter((selector) =>
    classesOf(selector).some(
      (cls) => isApplicationRoot(cls, primitive) && !isOtherPrimitiveClass(cls, primitive)
    )
  );

test('a composed primitive’s root in a scoped block is no application root, and a real one still is', () => {
  const field = PRIMITIVES.find(({ name }) => name === 'RollDataExpressionInput');
  const composed = '.fab-expr-input-row :global(.fabricate-button.fab-expr-input-token)';
  assert.deepEqual(scopedGated([composed], field), []);
  const gatedOnes = [
    '.fabricate-manager .fab-expr-input',
    '.fabricate-app :global(.fabricate-button)',
  ];
  assert.deepEqual(scopedGated([composed, ...gatedOnes], field), gatedOnes);
});

test('the class reader reads an array value’s literals, and credits none of its expressions', () => {
  assert.deepEqual(classAttributeValues(`<input class={['fab-expr-input', extraClass]} />`), [
    'fab-expr-input',
  ]);
  assert.deepEqual(classAttributeValues(`<input class={[rootClass, "is-open"]} />`), ['is-open']);
  const field = PRIMITIVES.find(({ name }) => name === 'RollDataExpressionInput');
  const written = classAttributeValues(`<input class={[rootClass, extraClass]} />`).join(' ');
  assert.ok(!written.split(/\s+/).includes(field.roots[0]), 'an unnamed root is not written');
});

test('each primitive’s own scoped styles name no application root either', () => {
  let blocks = 0;
  for (const primitive of PRIMITIVES) {
    for (const file of primitive.components) {
      const source = read(file);
      // GUARDED BY `</script>`, exactly as `markupRegion` guards its own reader.
      const afterScript = source.indexOf('</script>');
      const styleAt = source.lastIndexOf('<style>');
      if (styleAt === -1 || styleAt < afterScript) continue;
      blocks += 1;
      const gated = scopedGated(selectorsIn(source.slice(styleAt)), primitive);

      assert.deepEqual(
        gated,
        [],
        `${file}'s scoped block reaches for an application root, which pins the primitive to one ` +
          'app from the inside — the same defect as the global sheet’s, one file further in:\n  ' +
          gated.join('\n  ')
      );
    }
  }

  assert.ok(
    blocks >= 6,
    `only ${blocks} of the twenty-three component files hold a REAL scoped \`<style>\` block — one ` +
      'opened after `</script>`. Six do today: `SearchablePopover` and the ' +
      '`SearchablePopoverPanel` its compact presentation lives in, ' +
      '`TintPicker` and ' +
      '`EditorTabs`, whose block is the scoped ' +
      'danger pair, naming both button vocabularies, that tints a failing validation ' +
      'tab, `ItemDropZone`, ' +
      'whose block is the two-rule MISSING treatment for a link whose document has been deleted ' +
      'and the mono address line under the name, and `ModifierPillSelect`, whose block is the ' +
      'disabled-trigger tint and the visually-hidden status span its multi-select cap announces. ' +
      'All six blocks STAY ' +
      'where they are: a scoped block is injected unlayered and this sheet is ' +
      'loaded into `layer(modules)`, so moving those rules into the sheet would be a layer ' +
      'change and would move a frame. The rest name a `<style>` only in DOCBLOCK PROSE, ' +
      'usually to say they deliberately have none, and the `</script>` guard above is what ' +
      'keeps that prose out of this clause. A lower number means the reader has stopped ' +
      'finding the real blocks and this clause examined nothing.'
  );
});

test('no caller’s scoped block restates the option cards’ face', () => {
  // Two callers place the group's own legend in their heading; neither paints a card.
  const LEGEND_PLACEMENT = new Set([
    'src/ui/svelte/apps/manager/crafting-settings/CraftingSettingsSection.svelte',
    'src/ui/svelte/apps/manager/checks/CheckDifficultyCard.svelte',
  ]);
  const primitive = PRIMITIVES.find((entry) => entry.name === 'RadioCardGroup');
  const family = new RegExp(`^(?:${primitive.family})$`);
  const offences = [];
  let blocks = 0;
  for (const absolute of svelteFiles(join(repoRoot, 'src'))) {
    const file = relative(repoRoot, absolute).split(sep).join('/');
    const ast = componentAstOf(file);
    if (primitive.components.includes(file) || !ast.css) continue;
    blocks += 1;
    for (const names of scopedRuleNames(ast)) {
      const hooks = names.filter((name) => OPTION_FACE_HOOKS.test(name));
      const named = names.filter((name) => family.test(name));
      const legendOnly = named.every((name) => name === 'manager-resolution-mode-legend');
      if (hooks.length > 0 || (named.length > 0 && !(LEGEND_PLACEMENT.has(file) && legendOnly))) {
        offences.push(`${file}: ${names.join(' ')}`);
      }
    }
  }
  assert.ok(
    blocks > 100,
    `only ${blocks} scoped blocks were read, so the absence below is vacuous`
  );
  assert.deepEqual(
    offences,
    [],
    'a caller’s scoped block names the option-card family or its data hooks, and an unlayered ' +
      'block beats the sheet, so it repaints the primitive on one route'
  );
  assert.deepEqual(
    allSelectors().filter((selector) =>
      /\[data-(?:radio-card-(?:option|reason)|tool-choice-)/.test(selector)
    ),
    [],
    'the sheet selects on the option cards’ data hooks; the face is addressed by the primitive’s classes'
  );
});
