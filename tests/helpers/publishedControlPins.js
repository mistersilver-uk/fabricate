// ratchet-exempt(file-size): the registry of every published control pin, which must hold each in one place
/**
 * The published controls gate's pin tables, which `tests/published-component-controls.test.js`
 * judges: where each focusable control the shipped closures draw is reached, what names it, and
 * how each forwarded callback reaches a child. They are data, so a newly published entry adds rows
 * here and the gate's clauses stay in the suite.
 */

/**
 * Each focusable element the shipped closures draw, by file and static hook: the published key
 * whose guard draws it, `'always'` for one no guard hides, `{ defaults, heldBy }` for one drawn
 * while each prop of `defaults`, which the entry does not publish, keeps its default, `heldBy`
 * naming the mounted clause that holds it, or `null` for one no published key reaches; a file two
 * entries reach may take a `{ byEntry }` row of each one's pin, resolved by `pinsFor`.
 */
export const FOCUSABLE_REACH = Object.freeze({
  // One item for each of `items`.
  'src/ui/svelte/components/ActionMenu.svelte: button': 'items',
  // The unheaded menu, drawn while the menu is open and `heading` keeps its default; `KindAdder`
  // passes the menu its own `heading`, so under it the menu is drawn or not by that key.
  'src/ui/svelte/components/ActionMenu.svelte: div': {
    byEntry: {
      ActionMenu: {
        defaults: ['heading', 'open'],
        heldBy:
          'tests/components/published-action-menu-mounted.test.js: the published ActionMenu opens its menu',
      },
      PickerRow: {
        defaults: ['heading', 'open'],
        heldBy:
          'tests/components/published-action-menu-mounted.test.js: the published ActionMenu opens its menu',
      },
      KindAdder: 'heading',
      ChoiceGroup: {
        defaults: ['heading', 'open'],
        heldBy:
          'tests/components/published-action-menu-mounted.test.js: the published ActionMenu opens its menu',
      },
    },
  },
  // The headed menu's list, under `heading`, which the `ActionMenu` entry does not publish and
  // `KindAdder` passes the menu as its own.
  'src/ui/svelte/components/ActionMenu.svelte: div[data-action-menu-list]': {
    byEntry: { ActionMenu: null, PickerRow: null, KindAdder: 'heading', ChoiceGroup: null },
  },
  'src/ui/svelte/components/Button.svelte: svelte:element': 'always',
  // The picker's own trigger, its `trigger` snippet, which no guard hides.
  'src/ui/svelte/components/IconPicker.svelte: button': 'always',
  // The whole-row button, drawn only while `onOpen` holds a function; a control in
  // `trailing` is the companion's, so the file draws no other.
  'src/ui/svelte/components/ListRow.svelte: button': 'onOpen',
  // Under `removeControl`, a derived of three props the entry does not publish.
  'src/ui/svelte/components/Chip.svelte: button[data-chip-remove]': null,
  // A crumb with `onSelect`, under `breadcrumbs`, which the `PageHeader` entry does not publish.
  'src/ui/svelte/components/PageHeader.svelte: button': null,
  // A sortable column's head button, drawn only beside `onSort`.
  'src/ui/svelte/components/DataTable.svelte: button': 'onSort',
  // A selectable table's row-header button, drawn only beside `onSelectRow`.
  'src/ui/svelte/components/DataTable.svelte: button[data-data-table-select]': 'onSelectRow',
  // The scroll box, which no guard hides; it takes a tabindex only beside `fill`, while its rows
  // overflow.
  'src/ui/svelte/components/DataTable.svelte: div': 'always',
  // The filled card's body, drawn beside `fill` or `footer`; it takes a tabindex only beside `fill`.
  'src/ui/svelte/components/InspectorCard.svelte: div': 'fill',
  // One focusable row for each drawn item of `rows`.
  'src/ui/svelte/components/TreeTable.svelte: div': 'rows',
  // The head, which no guard hides.
  'src/ui/svelte/components/Disclosure.svelte: button': 'always',
  // One tab button for each item of `tabs`.
  'src/ui/svelte/components/EditorTabs.svelte: button': 'tabs',
  'src/ui/svelte/components/IconButton.svelte: button': 'always',
  // A list row's chevron, which no guard in its own file hides.
  'src/ui/svelte/components/RowDisclosure.svelte: button': 'always',
  // The dialog element, a `tabindex="-1"` target drawn while `open`.
  'src/ui/svelte/components/Modal.svelte: div[data-manager-modal]': 'open',
  // The panel, a `tabindex="-1"` target drawn while `open` and its anchor is present.
  'src/ui/svelte/components/Popover.svelte: div': 'open',
  // Its body, focus's fallback and a Tab stop only while it overflows with no control in it.
  'src/ui/svelte/components/Popover.svelte: div[data-popover-body]': 'body',
  // `ListState` draws the action under `retryLabel`, and passes no `dismissable`.
  'src/ui/svelte/components/Notice.svelte: button[data-notice-action]': {
    byEntry: { Notice: 'action', ListState: 'retryLabel' },
  },
  'src/ui/svelte/components/Notice.svelte: button[data-notice-second-action]': {
    byEntry: { Notice: 'secondAction', ListState: null },
  },
  'src/ui/svelte/components/Notice.svelte: button[data-notice-dismiss]': {
    byEntry: { Notice: 'dismissable', ListState: null },
  },
  // Each entry's open control, drawn only while `onOpen` holds a function.
  'src/ui/svelte/components/LogList.svelte: div': 'onOpen',
  // One radio for each item of `options`.
  'src/ui/svelte/components/RadioCardGroup.svelte: input': 'options',
  // The picker's own trigger, past every trigger form `Select` does not pass; `IconPicker` passes
  // its own `trigger` snippet.
  'src/ui/svelte/components/SearchablePopover.svelte: button': {
    byEntry: {
      Select: {
        defaults: [
          'anchor',
          'inlineSearchTrigger',
          'open',
          'trigger',
          'triggerButton',
          'triggerChip',
        ],
        heldBy:
          'tests/components/published-select-mounted.test.js: the published Select draws its trigger alone',
      },
      IconPicker: null,
      TintSwatches: null,
      PickerRow: null,
      ChoiceGroup: null,
      // `SetPicker` passes `triggerButton`, so its Add is `Button`'s.
      SetPicker: null,
    },
  },
  // The inline query and its close control, under `inlineSearchTrigger`, which `Select` does not pass.
  'src/ui/svelte/components/SearchablePopover.svelte: button[data-picker-inline-close]': null,
  'src/ui/svelte/components/SearchablePopover.svelte: input': null,
  // The panel and its rows, which its own file draws unguarded; the query field, under `showSearch`,
  // which `Select` turns off and `IconPicker` keeps at its default.
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: div': 'always',
  // The list, a `tabindex="-1"` target drawn while rows are listed, under the panel's own props.
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: div[data-popover-list]': null,
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: button': 'always',
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: input': {
    byEntry: {
      Select: 'showSearch',
      PickerRow: null,
      ChoiceGroup: null,
      IconPicker: {
        defaults: ['inlineSearchTrigger', 'showSearch'],
        heldBy:
          'tests/components/published-icon-picker-mounted.test.js: the published IconPicker opens its list',
      },
      SetPicker: {
        defaults: ['inlineSearchTrigger', 'showSearch'],
        heldBy:
          'tests/components/published-set-picker-mounted.test.js: the published SetPicker opens its list',
      },
      TintSwatches: {
        defaults: ['inlineSearchTrigger', 'showSearch'],
        heldBy:
          'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
      },
    },
  },
  // In the `control` snippet, which both branches of `{#if label}` render.
  'src/ui/svelte/components/SearchField.svelte: input': 'always',
  // One radio for each item of `options`.
  'src/ui/svelte/components/SegmentedControl.svelte: input': 'options',
  'src/ui/svelte/components/StatusToggle.svelte: button': {
    defaults: ['as'],
    heldBy:
      'tests/components/published-toggle-mounted.test.js: the default draws the button host alone',
  },
  // Drawn only when `as`, which the entry does not publish, is `'checkbox'`.
  'src/ui/svelte/components/StatusToggle.svelte: input': null,
  // In the `control` snippet, which both wrapper forms render and reach reads as unguarded; the
  // decorative form draws neither.
  'src/ui/svelte/components/SelectionCheckbox.svelte: input': 'always',
  // In snippets both branches of `{#if isVertical}` render, which reach reads as unguarded.
  'src/ui/svelte/components/Stepper.svelte: button[data-stepper-decrement]': 'always',
  'src/ui/svelte/components/Stepper.svelte: button[data-stepper-increment]': 'always',
  // The number field and the formatted mode's text field are the two branches of one guard, on `format`.
  'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="number"]': 'format',
  'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="text"]': 'format',
  // One row for each of `options`.
  'src/ui/svelte/components/Typeahead.svelte: button': 'options',
  // One radio for each tint `tints` offers, all ten when it offers none.
  'src/ui/svelte/components/TintSwatches.svelte: button': 'tints',
  // The No-colour radio, drawn only beside `onClear`, which the entry does not publish.
  'src/ui/svelte/components/TintSwatches.svelte: button[data-manager-color-none]': 'form',
  // The square that opens the swatches, drawn under `form`, whose value `'button'` the entry accepts.
  'src/ui/svelte/components/TintSwatches.svelte: button[data-tint-button]': 'form',
  // The remove, in a snippet the row renders under `removable`, which reach reads as unguarded.
  'src/ui/svelte/components/PickerRow.svelte: button': 'always',
  // The `or…` menu's trigger, the name field's controls and a tag chip's remove, each under a guard
  // on its part's own props, which the gate does not follow across files.
  'src/ui/svelte/components/PickerRowKindMenu.svelte: button': 'always',
  'src/ui/svelte/components/PickerRowNameField.svelte: button': null,
  'src/ui/svelte/components/PickerRowNameField.svelte: button[data-recipe-option-clear]': null,
  'src/ui/svelte/components/PickerRowNameField.svelte: button[data-recipe-option-create]': null,
  'src/ui/svelte/components/PickerRowNameField.svelte: input[data-recipe-option-search]': null,
  'src/ui/svelte/components/PickerRowTagField.svelte: button[data-recipe-remove]': null,
  // The naming body's two fields, drawn for a result row whose caller hands `hiddenResult`, which
  // the entry does not publish.
  'src/ui/svelte/components/PickerRowRewardBody.svelte: input[data-recipe-reward-label]': null,
  'src/ui/svelte/components/PickerRowRewardBody.svelte: input[data-recipe-reward-reason]': null,
  // The field, which no guard hides.
  'src/ui/svelte/components/RollDataExpressionInput.svelte: input': 'always',
  // The ingredient side's requirement card, a focus target its sub-part draws unguarded, the
  // group's `side` choosing the sub-part across a file the gate does not follow.
  'src/ui/svelte/components/ChoiceGroupIngredient.svelte: div[data-recipe-group]': 'always',
  // A rolled member's two bounds, under a guard on its part's own props, which the gate does not
  // follow across files.
  'src/ui/svelte/components/PickerRowRangeCell.svelte: input': null,
  'tests/fixtures/published-components/PublishedProbe.svelte: button[data-probe-press]': 'always',
  'tests/fixtures/published-components/PublishedProbe.svelte: input[data-probe-count]': 'always',
  'tests/fixtures/published-components/PublishedProbe.svelte: input[data-probe-query]': 'always',
});

/**
 * The reached controls of a closure file other than the entry's own, by id: the published keys
 * whose text names it, which the gate does not follow across files, or the group sentence that
 * states its `vocabulary`, and the mounted clause that reads its accessible name; a control two
 * entries reach takes a `{ byEntry }` row.
 */
export const CLOSURE_NAMES = Object.freeze({
  // Each row's chevron, by its item's `label` in `items`, which the entry's group states is
  // required.
  'src/ui/svelte/components/RowDisclosure.svelte: button': {
    entry: 'SortableList',
    keys: ['items'],
    heldBy: 'tests/components/published-sortable-list-mounted.test.js: the published SortableList',
  },
  // The requirement card, a group named by Fabricate's own words, as the group states; its
  // ingredient-side sub-part draws it.
  'src/ui/svelte/components/ChoiceGroupIngredient.svelte: div[data-recipe-group]': {
    entry: 'ChoiceGroup',
    vocabulary: true,
    heldBy:
      'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
  },
  // `PickerRow`'s `or…` trigger, named by `menuHint` or else Fabricate's own words.
  'src/ui/svelte/components/PickerRowKindMenu.svelte: button': {
    byEntry: {
      PickerRow: {
        vocabulary: true,
        heldBy:
          'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
      },
      // `orHint` titles it; its name is Fabricate's own heading, as the group's states.
      ChoiceGroup: {
        vocabulary: true,
        heldBy:
          'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
      },
    },
  },
  'src/ui/svelte/components/SearchablePopover.svelte: button': {
    entry: 'Select',
    keys: ['ariaLabel'],
    heldBy: 'tests/components/published-select-mounted.test.js: the published Select names',
  },
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: div': {
    byEntry: {
      ChoiceGroup: {
        vocabulary: true,
        heldBy:
          'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
      },
      PickerRow: {
        vocabulary: true,
        heldBy:
          'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
      },
      Select: {
        keys: ['ariaLabel'],
        heldBy: 'tests/components/published-select-mounted.test.js: the published Select names',
      },
      IconPicker: {
        keys: ['listLabel'],
        heldBy:
          'tests/components/published-icon-picker-mounted.test.js: the published IconPicker names',
      },
      // The panel's name, `ariaLabel`, in the button form.
      TintSwatches: {
        keys: ['ariaLabel'],
        heldBy:
          'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
      },
      // `label`, or the `ariaLabel` that waives it, as its group states.
      SetPicker: {
        vocabulary: true,
        heldBy:
          'tests/components/published-set-picker-mounted.test.js: the published SetPicker names',
      },
    },
  },
  // `Select`'s, each row's `label` member, which the entry's group states is required;
  // `IconPicker`'s, each glyph's vocabulary label, which its group states.
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: button': {
    byEntry: {
      ChoiceGroup: {
        vocabulary: true,
        heldBy:
          'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
      },
      PickerRow: {
        vocabulary: true,
        heldBy:
          'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
      },
      Select: {
        keys: ['options'],
        heldBy: 'tests/components/published-select-mounted.test.js: the published Select names',
      },
      IconPicker: {
        vocabulary: true,
        heldBy:
          'tests/components/published-icon-picker-mounted.test.js: the published IconPicker names',
      },
      // Each option's `label`, in the row's own text.
      SetPicker: {
        keys: ['options'],
        heldBy:
          'tests/components/published-set-picker-mounted.test.js: the published SetPicker names',
      },
      // Each tint's `labels` text, or else Fabricate's own name for it.
      TintSwatches: {
        vocabulary: true,
        heldBy:
          'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
      },
    },
  },
  'src/ui/svelte/components/SearchablePopoverPanel.svelte: input': {
    byEntry: {
      IconPicker: {
        keys: ['searchLabel'],
        heldBy:
          'tests/components/published-icon-picker-mounted.test.js: the published IconPicker names',
      },
      Select: {
        keys: ['searchLabel'],
        heldBy:
          'tests/components/published-select-mounted.test.js: the published Select’s searchable form',
      },
      // `searchLabel`, or else Fabricate's own words, as its group states.
      SetPicker: {
        vocabulary: true,
        heldBy:
          'tests/components/published-set-picker-mounted.test.js: the published SetPicker names',
      },
      // Fabricate's own words.
      TintSwatches: {
        vocabulary: true,
        heldBy:
          'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
      },
    },
  },
});

/**
 * The reached controls of an entry's own file whose name the gate cannot follow, by id: the
 * published keys whose items' text names it, and the mounted clause that reads its accessible name.
 */
export const OWN_NAMES = Object.freeze({
  // The remove, named by `removeLabel` or else Fabricate's own words, filled with the subject.
  'src/ui/svelte/components/PickerRow.svelte: button': {
    entry: 'PickerRow',
    vocabulary: true,
    heldBy: 'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
  },
  // Each entry's open control, named by the entry's own `text` and `when`.
  'src/ui/svelte/components/LogList.svelte: div': {
    entry: 'LogList',
    keys: ['entries'],
    heldBy: 'tests/components/published-list-leaves-mounted.test.js: the published LogList',
  },
  // Each row, by its own content: the row's `label` in `rows`, which the entry's group states.
  'src/ui/svelte/components/TreeTable.svelte: div': {
    entry: 'TreeTable',
    keys: ['rows'],
    heldBy:
      'tests/components/tree-table-mounted.test.js: the TreeTable names, checks and selection',
  },
  // Each tint's `labels` text, or else Fabricate's own name for it.
  'src/ui/svelte/components/TintSwatches.svelte: button': {
    entry: 'TintSwatches',
    vocabulary: true,
    heldBy:
      'tests/components/published-tint-swatches-mounted.test.js: the published TintSwatches names',
  },
  // Each item's `label`, which the entry's group states is required.
  'src/ui/svelte/components/ActionMenu.svelte: button': {
    entry: 'ActionMenu',
    keys: ['items'],
    heldBy:
      'tests/components/published-action-menu-mounted.test.js: the published ActionMenu names',
  },
  // `ariaLabel`, through `panelName`'s `$derived` past `panelLabel`, which the entry does not publish.
  'src/ui/svelte/components/ActionMenu.svelte: div': {
    entry: 'ActionMenu',
    keys: ['ariaLabel'],
    heldBy:
      'tests/components/published-action-menu-mounted.test.js: the published ActionMenu names',
  },
  // The companion's own text in `head`, a slot the button's content renders.
  'src/ui/svelte/components/Disclosure.svelte: button': {
    entry: 'Disclosure',
    vocabulary: true,
    heldBy:
      'tests/components/published-disclosure-rendered.test.js: the published Disclosure names',
  },
  // Each option's `label`, which the entry's group states is required, in the row's own text; the
  // row's other form, Fabricate's own `itemLabel`, is drawn only without `options`, which it requires.
  'src/ui/svelte/components/Typeahead.svelte: button': {
    entry: 'Typeahead',
    keys: ['options'],
    heldBy: 'tests/components/published-typeahead-mounted.test.js: the published Typeahead names',
  },
  // `ariaLabel`, or else the `title` heading it points at, the required key `ariaLabel` waives.
  'src/ui/svelte/components/Popover.svelte: div': {
    entry: 'Popover',
    keys: ['title', 'ariaLabel'],
    heldBy: 'tests/components/published-popover-mounted.test.js: the published Popover names',
  },
  // The body, focus's fallback, whose content is the companion's own, as its group states.
  'src/ui/svelte/components/Popover.svelte: div[data-popover-body]': {
    entry: 'Popover',
    vocabulary: true,
    heldBy: 'tests/components/published-popover-mounted.test.js: the published Popover names',
  },
  // `name`, which the entry requires, drawn in a span of the button's own content.
  'src/ui/svelte/components/ListRow.svelte: button': {
    entry: 'ListRow',
    keys: ['name'],
    heldBy: 'tests/components/published-list-row-mounted.test.js: the published ListRow names',
  },
  // The No-colour radio, named by `noneLabel`, which the entry does not publish.
  'src/ui/svelte/components/TintSwatches.svelte: button[data-manager-color-none]': {
    entry: 'TintSwatches',
    vocabulary: true,
    heldBy:
      'tests/components/published-tint-swatches-mounted.test.js: the published TintSwatches names',
  },
  // `ariaLabel` and the chosen tint's name, through the `$derived` that joins them.
  'src/ui/svelte/components/TintSwatches.svelte: button[data-tint-button]': {
    entry: 'TintSwatches',
    keys: ['ariaLabel'],
    heldBy:
      'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
  },
  // `ariaLabel`, through the `$derived` that falls back to Fabricate's own copy.
  'src/ui/svelte/components/IconPicker.svelte: button': {
    entry: 'IconPicker',
    keys: ['ariaLabel'],
    heldBy:
      'tests/components/published-icon-picker-mounted.test.js: the published IconPicker names',
  },
  // Each tab's `label`, which the entry's group states is required; its `aria-label` is written
  // only under props the entry does not publish.
  'src/ui/svelte/components/EditorTabs.svelte: button': {
    entry: 'EditorTabs',
    keys: ['tabs'],
    heldBy:
      'tests/components/published-editor-tabs-mounted.test.js: the published EditorTabs names',
  },
  // Each option's `label`, which the entry's group states is required, through the radio's
  // `aria-labelledby`.
  'src/ui/svelte/components/RadioCardGroup.svelte: input': {
    entry: 'RadioCardGroup',
    keys: ['options'],
    heldBy:
      'tests/components/published-radio-card-group-mounted.test.js: the published RadioCardGroup names',
  },
  // A required text key that `ariaLabel` waives, drawn as the button's own content.
  'src/ui/svelte/components/StatusToggle.svelte: button': {
    entry: 'StatusToggle',
    vocabulary: true,
    heldBy:
      'tests/components/published-toggle-label-mounted.test.js: the published StatusToggle names',
  },
  // A required text key that `ariaLabel` waives, through the input's wrapping `<label>`.
  'src/ui/svelte/components/SelectionCheckbox.svelte: input': {
    entry: 'SelectionCheckbox',
    vocabulary: true,
    heldBy:
      'tests/components/published-selection-checkbox-mounted.test.js: the published SelectionCheckbox names',
  },
  // A sortable column's `label`, which the entry's group states is required, as the button's text.
  'src/ui/svelte/components/DataTable.svelte: button': {
    entry: 'DataTable',
    keys: ['columns'],
    heldBy: 'tests/components/published-data-table-mounted.test.js: the published DataTable names',
  },
  // The filled body's region, named by the card's `title`, or by `bodyLabel` without one, as its group states.
  'src/ui/svelte/components/InspectorCard.svelte: div': {
    entry: 'InspectorCard',
    vocabulary: true,
    heldBy:
      'tests/components/published-card-fill-mounted.test.js: the published InspectorCard body as a keyboard stop',
  },
  // The filled scroll box's region, named by `heading` and `count` as the table is.
  'src/ui/svelte/components/DataTable.svelte: div': {
    entry: 'DataTable',
    keys: ['heading'],
    heldBy: 'tests/components/data-table-fill-mounted.test.js: a DataTable that fills its box',
  },
  // A row-header column's member of each row in `rows`, which the entry's group states is
  // required, as the selectable row header button's text.
  'src/ui/svelte/components/DataTable.svelte: button[data-data-table-select]': {
    entry: 'DataTable',
    keys: ['rows'],
    heldBy:
      'tests/components/published-data-table-mounted.test.js: the published DataTable selects a row',
  },
  // Each option's `label`, which the entry's group states is required, through the radio's
  // wrapping `<label>`.
  'src/ui/svelte/components/SegmentedControl.svelte: input': {
    entry: 'SegmentedControl',
    keys: ['options'],
    heldBy:
      'tests/components/published-segmented-control-mounted.test.js: the published SegmentedControl names',
  },
});

/**
 * The reached controls an entry draws from another published entry's own file, by entry then id:
 * the drawing entry's required `data` keys that feed the control's name, which the gate does not
 * follow across files, and the mounted clause that reads its accessible name.
 */
export const NESTED_NAMES = Object.freeze({
  // Each row's View, named by its verb and subject through `verbLabels.viewNamed` or else
  // Fabricate's own words, as its group states.
  EditorValidationSurface: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-editor-validation-surface-mounted.test.js: the published EditorValidationSurface names',
    },
  },
  // Each face's visible words, which the face's consequence name must contain. The confirm row's
  // keep control is named by `keepLabel`, which only the row draws and states, so it is pinned by
  // the row's mounted suite rather than here.
  ArmedDangerButton: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      keys: ['idleLabel', 'armedLabel'],
      heldBy:
        'tests/components/published-list-leaves-mounted.test.js: the published ArmedDangerButton',
    },
  },
  // The error notice's Try again action, named by the key that draws it.
  ListState: {
    'src/ui/svelte/components/Notice.svelte: button[data-notice-action]': {
      keys: ['retryLabel'],
      heldBy: 'tests/components/published-list-leaves-mounted.test.js: the published ListState',
    },
  },
  // Each control a part of the row draws through another published entry: named by the row's
  // own copy members, or else Fabricate's own words, which its group states.
  PickerRow: {
    'src/ui/svelte/components/ActionMenu.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/ActionMenu.svelte: div': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/RollDataExpressionInput.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/SegmentedControl.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-decrement]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-increment]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="number"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="text"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow names',
    },
  },
  // The menu's items by `kindLabels` or Fabricate's kind words, and the trigger by `label`.
  KindAdder: {
    'src/ui/svelte/components/ActionMenu.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published KindAdder names',
    },
    'src/ui/svelte/components/ActionMenu.svelte: div': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published KindAdder names',
    },
    // The headed list, named by the adder's own `heading`, which draws it.
    'src/ui/svelte/components/ActionMenu.svelte: div[data-action-menu-list]': {
      keys: ['heading'],
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published KindAdder names',
    },
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published KindAdder names',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      keys: ['label'],
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published KindAdder names',
    },
  },
  // Each control its rows, adder and award header draw through another published entry: named by
  // Fabricate's own words, but the adder, which `addAlternativeLabel` names where it is passed.
  ChoiceGroup: {
    'src/ui/svelte/components/PickerRow.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/ActionMenu.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/ActionMenu.svelte: div': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/RollDataExpressionInput.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/SegmentedControl.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-decrement]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-increment]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="number"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="text"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup names',
    },
  },
  // Each token, by its own text in `tokens`.
  RollDataExpressionInput: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-roll-data-expression-input-mounted.test.js: the published RollDataExpressionInput names',
    },
  },
  // Each delete and rocker chevron, by `removeLabel` or Fabricate's own words and the item's
  // `label`, as its group states.
  SortableList: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-sortable-list-mounted.test.js: the published SortableList',
    },
  },
  // Relink, copy and unlink by `relinkLabel`, `copyLabel` and `unlinkLabel`, or else Fabricate's
  // own words, as its group states.
  LinkField: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
  },
  ActionMenu: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      keys: ['ariaLabel'],
      heldBy:
        'tests/components/published-action-menu-mounted.test.js: the published ActionMenu names',
    },
  },
  Modal: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      keys: ['closeLabel'],
      heldBy: 'tests/components/published-modal-mounted.test.js: the published Modal names',
    },
  },
  Typeahead: {
    'src/ui/svelte/components/SearchField.svelte: input': {
      keys: ['ariaLabel'],
      heldBy: 'tests/components/published-typeahead-mounted.test.js: the published Typeahead names',
    },
  },
  ToggleCard: {
    'src/ui/svelte/components/StatusToggle.svelte: button': {
      keys: ['title'],
      heldBy:
        'tests/components/published-toggle-card-mounted.test.js: the published ToggleCard names',
    },
  },
  // The create row's button, by `createTemplate` filled with the typed query, as its group states.
  Select: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-select-mounted.test.js: the published Select’s searchable form',
    },
  },
  // Each `multiple` box, by its option's `label` through `aria-labelledby`.
  RadioCardGroup: {
    'src/ui/svelte/components/SelectionCheckbox.svelte: input': {
      keys: ['options'],
      heldBy: 'tests/components/option-cards-multiple-mounted.test.js: a multiple RadioCardGroup',
    },
  },
  // Each unit's stepper, by the unit's word in `unitLabels` or Fabricate's own, and the panel by
  // `ariaLabel`; its body holds only the steppers.
  DurationField: {
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-decrement]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
    'src/ui/svelte/components/Stepper.svelte: button[data-stepper-increment]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="number"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
    'src/ui/svelte/components/Stepper.svelte: input[data-stepper-input][type="text"]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
    'src/ui/svelte/components/Popover.svelte: div': {
      keys: ['ariaLabel'],
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
    'src/ui/svelte/components/Popover.svelte: div[data-popover-body]': {
      vocabulary: true,
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField names',
    },
  },
  // Each chevron by Fabricate's own words and its row's `label`, each box by `checkLabel` or
  // Fabricate's own word with the row's `label`, and the empty panel's action by `empty`.
  TreeTable: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/tree-table-mounted.test.js: the TreeTable names, checks and selection',
    },
    'src/ui/svelte/components/SelectionCheckbox.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/tree-table-mounted.test.js: the TreeTable names, checks and selection',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/tree-table-mounted.test.js: the TreeTable empty panel, head line and root',
    },
  },
  // An action's `label` member in `rows`, the pager's arrows by `paginationLabels` or else
  // Fabricate's own words, and each page size's numeral, as its group states.
  DataTable: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      vocabulary: true,
      heldBy:
        'tests/components/published-data-table-mounted.test.js: the published DataTable names',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      keys: ['rows'],
      heldBy:
        'tests/components/published-data-table-mounted.test.js: the published DataTable names',
    },
    'src/ui/svelte/components/SegmentedControl.svelte: input': {
      vocabulary: true,
      heldBy:
        'tests/components/published-data-table-mounted.test.js: the published DataTable names',
    },
  },
  // A row action's `label` member in `rowActions` or an entry's `actions`.
  LogList: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      keys: ['entries'],
      heldBy:
        'tests/components/published-list-leaves-mounted.test.js: the published LogList actions',
    },
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      keys: ['entries'],
      heldBy:
        'tests/components/published-list-leaves-mounted.test.js: the published LogList actions',
    },
  },
  // The Add by `addLabel`, and the staged footer's Clear and Apply, by Fabricate's own words.
  SetPicker: {
    'src/ui/svelte/components/Button.svelte: svelte:element': {
      vocabulary: true,
      heldBy:
        'tests/components/published-set-picker-mounted.test.js: the published SetPicker names',
    },
  },
  Pagination: {
    'src/ui/svelte/components/IconButton.svelte: button': {
      keys: ['previousLabel', 'nextLabel'],
      heldBy:
        'tests/components/published-pagination-mounted.test.js: the published Pagination names',
    },
    // Each size's numeral, from the sizes offered and the size shown.
    'src/ui/svelte/components/SegmentedControl.svelte: input': {
      keys: ['pageSizeOptions', 'pageSize'],
      heldBy:
        'tests/components/published-pagination-mounted.test.js: the published Pagination names',
    },
  },
});

/**
 * The callback keys an entry hands a closure child as the child's own callback, which the gate
 * does not follow into the child: the script function, or the list of them, that calls the key,
 * the child's prop each is passed as, and the mounted clause that operates the child by pointer
 * and by key. A `listeners` list names the script functions that may also call one of those
 * functions, each handed only to an action, as `forwardedFaults` states; `as` may list several
 * props, each of which one function at least is handed as, and `events` the admitted event
 * attributes of an element on which a listed function may be heard instead; a pin with no `as` hands
 * its function to no child, and its listeners alone call it.
 */
export const FORWARDED_CALLBACKS = Object.freeze({
  // The press arms or confirms, and Escape or a blur disarms, each handed to the danger `Button`;
  // in the confirm row the keep control disarms too, and Escape and a focus leaving are heard on
  // the group.
  ArmedDangerButton: {
    onArm: {
      by: 'handleClick',
      as: 'onclick',
      heldBy:
        'tests/components/published-list-leaves-mounted.test.js: the published ArmedDangerButton',
    },
    onConfirm: {
      by: ['handleClick', 'pressConfirm'],
      as: 'onclick',
      heldBy:
        'tests/components/armed-danger-button-row-mounted.test.js: ArmedDangerButton as a confirm row moves focus to the confirm',
    },
    onDisarm: {
      by: ['handleKeydown', 'handleBlur', 'keep', 'handleRowKeydown', 'handleRowFocusout'],
      listeners: ['handleDocumentFocusin'],
      as: ['onkeydown', 'onblur', 'onclick'],
      events: ['onkeydown', 'onfocusout'],
      heldBy:
        'tests/components/armed-danger-button-row-mounted.test.js: ArmedDangerButton as a confirm row disarms on Escape, keep and focus leaving, and no other way',
    },
  },
  ListState: {
    onRetry: {
      by: 'retry',
      as: 'onAction',
      heldBy: 'tests/components/published-list-leaves-mounted.test.js: the published ListState',
    },
  },
  PickerRow: {
    onChange: {
      by: ['emit', 'nameBody', 'setKind', 'choose', 'setLevel'],
      as: ['onChange', 'onChoose'],
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow value',
    },
    onSelect: {
      by: 'selectKind',
      as: 'onSelect',
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow callbacks and slot',
    },
    onCreate: {
      by: 'create',
      as: 'onCreate',
      heldBy:
        'tests/components/published-picker-row-mounted.test.js: the published PickerRow callbacks and slot',
    },
  },
  RollDataExpressionInput: {
    // The field's own edit, and a token's press, which `Button` hands its element's click.
    onChange: {
      by: ['typed', 'pressToken'],
      as: 'onclick',
      events: ['oninput'],
      heldBy:
        'tests/components/published-roll-data-expression-input-mounted.test.js: the published RollDataExpressionInput',
    },
  },
  KindAdder: {
    onAdd: {
      by: ['add', 'addOnly'],
      as: ['onSelect', 'onclick'],
      heldBy: 'tests/components/published-picker-row-mounted.test.js: the published KindAdder',
    },
  },
  // Each row's edit and remove, the `or…` and the adder's kind, and the award header's settings and
  // a member's range, every one handed to the row, adder, header or range cell that draws it.
  ChoiceGroup: {
    onChange: {
      by: [
        'changeIngredient',
        'convert',
        'addAlternative',
        'changeSettings',
        'updateMember',
        'changeResult',
        'removeMember',
        'convertMember',
        'appendRow',
        'changeRow',
        'removeRow',
        'ungroupMember',
      ],
      // `subjectUpdate` is the row's own handle on the entry it draws, for the caller's line controls.
      as: ['onChange', 'onRemove', 'onSelect', 'onAdd', 'onAppend', 'onUngroup', 'subjectUpdate'],
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup callbacks',
    },
    onRemove: {
      by: ['removeIngredient', 'removeMember'],
      as: 'onRemove',
      heldBy:
        'tests/components/published-choice-group-mounted.test.js: the published ChoiceGroup callbacks',
    },
  },
  // A row's View press, which `Button` hands its element's click, with the row's route and address.
  EditorValidationSurface: {
    onSelectIssue: {
      by: 'activateRow',
      as: 'onclick',
      heldBy:
        'tests/components/published-editor-validation-surface-mounted.test.js: the published EditorValidationSurface callbacks',
    },
  },
  // A radio's own `change`, and a `multiple` box's, which `SelectionCheckbox` hands its input's.
  RadioCardGroup: {
    onChange: {
      by: ['choose', 'toggle'],
      as: 'onChange',
      events: ['onchange'],
      heldBy: 'tests/components/option-cards-multiple-mounted.test.js: a multiple RadioCardGroup',
    },
  },
  Select: {
    onChange: {
      by: 'choose',
      as: 'onSelect',
      heldBy: 'tests/components/published-select-mounted.test.js: a choice in the published Select',
    },
    // Handed to the create row's footer action, whose press calls it with the typed query.
    onCreate: {
      by: 'create',
      as: 'onPress',
      into: { name: 'createRowAction', from: '../util/pickerOptionModel.js' },
      heldBy:
        'tests/components/published-select-mounted.test.js: the published Select’s searchable form',
    },
  },
  IconPicker: {
    onChange: {
      by: 'selectIcon',
      as: 'onSelect',
      heldBy:
        'tests/components/published-icon-picker-mounted.test.js: a choice in the published IconPicker',
    },
  },
  TintSwatches: {
    onChange: {
      by: 'choose',
      as: 'onSelect',
      events: ['onclick', 'onkeydown'],
      heldBy:
        'tests/components/published-tint-swatches-button-mounted.test.js: the published TintSwatches button form',
    },
  },
  Modal: {
    // `requestClose` is the close control's `onclick`, and the outside-press and Escape listeners call it.
    onClose: {
      by: 'requestClose',
      as: 'onclick',
      listeners: ['dismissFromOutside', 'handleKeydown'],
      heldBy: 'tests/components/published-modal-mounted.test.js: closing the published Modal',
    },
  },
  Popover: {
    // The outside-press and Escape listeners its actions are handed call `requestClose`.
    onClose: {
      by: 'requestClose',
      listeners: ['dismissFromOutside', 'closeOnEscape'],
      heldBy: 'tests/components/published-popover-mounted.test.js: closing the published Popover',
    },
  },
  // A unit's stepper edit, and the trigger's right-click, which `Chip` hands its element.
  DurationField: {
    onChange: {
      by: ['setUnit', 'clear'],
      as: ['onChange', 'oncontextmenu'],
      heldBy:
        'tests/components/published-duration-field-mounted.test.js: the published DurationField value',
    },
  },
  ToggleCard: {
    onToggle: {
      by: 'toggle',
      as: 'onclick',
      heldBy:
        'tests/components/published-toggle-card-mounted.test.js: a press on the published ToggleCard',
    },
  },
  // Handed to the holder's config, whose option click and field keydown call them.
  Typeahead: {
    onChange: {
      by: 'choose',
      as: 'onChoose',
      into: { name: 'createTypeaheadCombobox', from: '../util/typeaheadCombobox.svelte.js' },
      heldBy:
        'tests/components/published-typeahead-mounted.test.js: a choice in the published Typeahead',
    },
    onFreeText: {
      by: 'commitFree',
      as: 'onEnterUnchosen',
      into: { name: 'createTypeaheadCombobox', from: '../util/typeaheadCombobox.svelte.js' },
      heldBy:
        'tests/components/published-typeahead-mounted.test.js: free text in the published Typeahead',
    },
  },
  // The pager's turns and sizes, handed to `Pagination`, and an action's press, handed to the
  // actions cell.
  DataTable: {
    onPageChange: {
      by: 'turnPage',
      as: 'onPageChange',
      heldBy:
        'tests/components/published-data-table-mounted.test.js: a page turn in the published DataTable',
    },
    onPerPageChange: {
      by: 'changePerPage',
      as: 'onPageSizeChange',
      heldBy:
        'tests/components/published-data-table-mounted.test.js: a page turn in the published DataTable',
    },
    onCellAction: {
      by: 'act',
      as: 'onAction',
      heldBy:
        'tests/components/published-data-table-mounted.test.js: the published DataTable callbacks',
    },
    // The empty state's action, handed to the status cell.
    onEmptyAction: {
      by: 'pressEmpty',
      as: 'onAction',
      heldBy:
        'tests/components/published-data-table-mounted.test.js: the published DataTable rows and states',
    },
  },
  // A row action's press, handed to the action's button.
  LogList: {
    onRowAction: {
      by: 'act',
      as: 'onclick',
      heldBy:
        'tests/components/published-list-leaves-mounted.test.js: the published LogList actions',
    },
  },
  // The empty state's action, handed to its `Button`.
  TreeTable: {
    onEmptyAction: {
      by: 'pressEmpty',
      as: 'onclick',
      heldBy:
        'tests/components/tree-table-mounted.test.js: the TreeTable empty panel, head line and root',
    },
  },
  // The drop the `dragDrop` action hears, past the type guard, and the actions' presses, each
  // handed to its `Button` or `IconButton`.
  LinkField: {
    onDrop: {
      by: 'emitDrop',
      listeners: ['handleDrop'],
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
    onCopy: {
      by: 'pressCopy',
      as: 'onclick',
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
    onUnlink: {
      by: 'pressUnlink',
      as: 'onclick',
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
    onRelink: {
      by: 'pressRelink',
      as: 'onclick',
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
    onAction: {
      by: 'pressAction',
      as: 'onclick',
      heldBy: 'tests/components/published-link-field-mounted.test.js: the published LinkField',
    },
  },
  // A grip's arrow keys, a rocker chevron's press and a row's drop move a row; a delete's press
  // removes one, and a row's disclosure opens or closes its body.
  SortableList: {
    onReorder: {
      by: ['onGripKeydown', 'moveByRocker', 'dropOn'],
      as: ['onkeydown', 'onclick'],
      events: ['ondrop'],
      heldBy:
        'tests/components/published-sortable-list-mounted.test.js: the published SortableList',
    },
    onRemove: {
      by: 'removeItem',
      as: 'onclick',
      heldBy:
        'tests/components/published-sortable-list-mounted.test.js: the published SortableList',
    },
    onToggle: {
      by: 'toggle',
      as: 'onToggle',
      heldBy:
        'tests/components/published-sortable-list-mounted.test.js: the published SortableList',
    },
  },
  // A row's choice in the panel, a token's remove and the staged footer's Apply.
  SetPicker: {
    onChange: {
      by: ['select', 'remove', 'apply'],
      as: ['onSelect', 'onRemove', 'onclick'],
      heldBy:
        'tests/components/published-set-picker-mounted.test.js: the published SetPicker callbacks',
    },
  },
  Pagination: {
    onPageChange: {
      by: ['previousPage', 'nextPage'],
      as: 'onclick',
      heldBy:
        'tests/components/published-pagination-mounted.test.js: a page turn in the published Pagination',
    },
    onPageSizeChange: {
      by: 'changePageSize',
      as: 'onChange',
      heldBy:
        'tests/components/published-pagination-mounted.test.js: a page-size choice in the published Pagination',
    },
  },
});
