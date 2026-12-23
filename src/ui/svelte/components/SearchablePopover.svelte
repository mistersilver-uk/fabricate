<!-- ratchet-exempt(file-size): the `measureContentWidth` prop and its pass-through are the panel's one content-width seam, which only Select opts into; the layout lives in iconPickerPopover.js, so there is no cohesive unit to extract here; `footerAction`'s query-aware form is documented in this block while its drawing lives in SearchablePopoverFooterOffer.svelte. -->
<!--
  THE app's searchable popover picker: a trigger, a portaled panel, an optional query field and a
  `role="listbox"` of options. The panel is portaled to the nearest Fabricate application root
  (`util/overlayHost.js`), positioned with `computeIconPickerPopoverLayout`, and dismissed on outside
  click or Escape, with itself registered as an additional "inside" node.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `options` | `[{ id, label, icon?, img?, meta?, trailing?, trailingChip?, trailingIcon?, addMarker?, dataId?, data?, class?, disabled?, disabledReason?, group? }]` | `[]` | The caller builds the WHOLE list, any leading "special" option included. Every key that stamps an attribute is spread FIRST, so it can never override this component's own `type`, `role`, `aria-selected` or `onclick`. `dataId` and `data` are the singular and general forms of one hook, kept separate because a converted menu usually carries two hooks per row. `meta` promotes the row to two lines, both inside the button and so both in its accessible name. `trailingChip` is `trailing`'s `{ tone, mono }` in `Chip`'s own names, defaulting to `{ tone: 'disabled' }`. |
  | `option.disabled` / `option.disabledReason` | boolean / string | — | The row is gated with `aria-disabled`, NOT a native `disabled`: the rows are already `tabindex="-1"` and the holder owns focus, so the native attribute would only remove the row from the accessibility tree — exactly where its reason has to be announced from. The reason renders inside the button, and only for a gated row. |
  | `source(query)` / `loading` / `error` | async function / boolean / localized string | `undefined` / `false` / `''` | `source` replaces `options` and `filterOptions`: it is called with the normalized query on open and on every query change, answers an array or `{ options, total }`, and only the LATEST request settles, so a slow earlier answer never overwrites a later one. A refinement keeps the last answer's rows and total, marked `aria-busy`; a wait with no row to list shows a loading line, and `error` or a rejected request an alert. Either line replaces the list for the keyboard too, so no hidden row is choosable or pointed at. |
  | `optionGroups` | `[{ id, label }]` | `[]` | Buckets the options by `option.group` under ARIA `role="group"` headings. Ungrouped and unknown-group options render last without a heading, and a group whose options all filter out disappears. |
  | `value` | option id, or an ARRAY of ids in `multiple` mode | `''` | One prop rather than two, because a picker has one selection whichever cardinality it has. The scalar path is a BRANCH rather than a normalization: coercing into a set would change the answer for an option whose `id` is `''`. |
  | `multiple` / `stayOpen` / `disabled` | booleans | `false` | `multiple` turns on THREE things at once, because a panel with any two of them lies about itself: `aria-selected` by membership, `aria-multiselectable` on the listbox, and the panel staying open across choices. `stayOpen` is that last gate ALONE — `multiple` implies it and it does not imply `multiple`. `disabled` is a native disabled trigger that refuses to open. |
  | `triggerClass` / `valueClass` / `pickerClass` / `popoverClass` / `searchClass` / `listClass` / `optionClass` | class strings | `''` | Extra classes beside this component's own, so an adopting picker keeps the class family its mounted suites, the View Lab registry and the smoke already address. `option.class` is appended AFTER `optionClass`, being a fact about the DATA rather than the caller's plumbing. |
  | `triggerChip` / `triggerButton` | boolean / `{ role, size, fullWidth }` or `null` | `false` / `null` | Render the trigger through `Chip` or through `Button`, in that primitive's own prop names. A chip is only a chip when it renders through that component, because its scale lives in its scoped block. |
  | `triggerIcon` / `triggerImg` / `triggerLabel` / `triggerMeta` / `showChevron` | strings / boolean | `''` / `true` | The bare trigger's leading glyph, portrait, current-selection text, second line, and open/closed chevron. |
  | `showSearch` | boolean | `true` | Render the query field. With it off, `search` stays `''`, the filter degrades to the full list, and the TRIGGER becomes the focus holder. |
  | `inlineSearchTrigger` / `inlineCloseLabel` | boolean / string | `false` / `''` | The trigger REPLACES ITSELF with the query field while open and the panel's search row is suppressed, so there is exactly one query in exactly one field; it wins over every trigger form while open. |
  | `popoverTitle` / `showFilteredCount` / `filteredCountTemplate` / `compactOptionRows` | string / boolean / template / boolean | `''` / `false` / `'{matched} of {total}'` / `false` | The shared panel header — the caller supplies the template so its words stay localized, while this primitive owns the live numbers because it owns the query — and the dense full-width presentation as a WHOLE: the 5px frame, bordered rows with a 24px leading tile, an accent fill on the current value, and the 30px bordered search field. |
  | `as` / `columns` / `squareTiles` | `'list'` \| `'grid'` / integer / boolean | `'list'` / `1` / `false` | The list's form, a grid's cells per row and its opt-in square tiles, emitted as `data-picker-as`/`data-picker-columns`/`data-picker-tiles` and never as an inline style, because `anchoredPopover` rewrites the list's whole `style` attribute on every measure. `columns` also re-maps the cursor, and a count outside 2–6 draws and maps one column. A square tile is text-free, its label both its `title` and its `aria-label`. |
  | `trigger` | snippet `{ attributes, open }` | `undefined` | Replaces this component's trigger button; the caller spreads `attributes` onto its own element last, names and titles the button itself, passes neither `ariaLabel` nor `triggerTitle`, and gets `triggerClass` as a declared no-op. See the spread invariant. |
  | `option` | snippet `(option)` | `undefined` | Draws the row's CONTENT while this component keeps the row ELEMENT. When supplied it is the row's SOLE content — no `Chip`, no trailing marker, no label span — because a picker's suite reads its row label with `span:last-child`. |
  | `header` / `footer` / `keyHints` / `footerAction` | snippets / boolean / `{ label, onActivate }` or `null` | `undefined` / `false` / `null` | Caller-owned content above and below the list, and the primitive's own footer row beneath it. `header` is rendered with `(matched, total)`, because a caller counting its own `options` computes a number that cannot change while the list shrinks; `footer` with `{ close, failed, query, focusSearch }`, the dismissal a commit action ends on, whether the panel is showing an error, the raw query, and a call that focuses the query field. `keyHints` adds that row: the localized hints for the cursor's real key map, and at its end the one plain `footerAction`, a button whose `onActivate` is handed `{ close }`. A `footerAction` of `{ template, offer(query), onActivate({ close, query, focusSearch }), keepOpen, hook, disabled }` is the query-aware form instead: a ghost button in the list area, a focus stop drawn only while `offer(query)` answers for a non-empty trimmed query, falsy to hide, `true` to name it by that query or a string naming it, and `{name}` in the caller's localized `template` is that name. The query-aware form needs `showSearch`, because it is offered by what the query holds. A press with `keepOpen` returns focus to the query and leaves the panel open; without it the panel closes after `onActivate` and focus returns to the trigger. The caller owns busy and failure states. |
  | `maxHeight` / `minWidth` / `maxWidth` | px | `0` / `240` / `340` | The panel's size band; `0` takes the layout's own value. |
  | `triggerAddMarker` / `triggerProps` / `triggerTitle` / `triggerHasPopup` | string / attribute object / string / `'dialog'` \| `'listbox'` | `''` / `{}` / `''` / `'dialog'` | Stable hooks and a native tooltip stamped on the trigger button itself rather than on a wrapper, plus what activating it opens. `triggerProps` is spread first, so it can never override this component's `type`, `onclick` or ARIA contract; and `'listbox'` is passed only with `showSearch={false}` and whenever `showSearch={false}`, both directions being refused at the source by `tests/components/searchable-popover-source-contract.test.js`, which also holds the two `trigger`-snippet refusals above. |
  | `triggerAriaDisabled` | boolean | `false` | Render `aria-disabled="true"` and refuse to open while leaving the trigger ENABLED and focusable. Not a synonym for `disabled`: several screen readers drop a `disabled` button from the tab order and `focus()` on one silently no-ops. The trade is that `aria-disabled` does not suppress the click, so `toggle()` must. |
  | `ariaLabel` / `ariaLabelledBy` / `ariaDescribedBy` / `searchPlaceholder` / `searchLabel` | strings and id lists | `''` | The trigger's name as a string, its name as a pointer, its description, and the query field's placeholder and name; all omitted when empty, so an absent pointer is absent rather than pointing at no element. |
  | `panelLabel` / `panelLabelledBy` | string / id list | `''` | The panel's name, emitted on both the `role="dialog"` and the `role="listbox"` from one derived value. A labelledby suppresses the label rather than joining it. |
  | `horizontalAlign` / `bounds` / `ignoreScrollWithin` | `'left'` \| `'right'` / selector, element or resolver / boolean | `'left'` / `pickerScrollerBounds` / `false` | Which of the panel's edges meets the trigger's, the clipping boundary it is clamped inside, and whether to drop viewport events that started INSIDE the panel, which is anchored to the trigger and moves with neither. A shared component must not name an area's own scroller, so the `bounds` default comes from `util/overlayBounds.js`. |
  | `emptyHint` / `emptyDetail` / `noMatchesHint` | localized strings | `''` / `''` / `FABRICATE.Common.Picker.NoMatches` | THE TWO EMPTINESSES ARE DIFFERENT FACTS. `emptyHint` is for a list that holds NOTHING and feeds `EmptyState`'s `title` slot, so it stays SHORT; `emptyDetail` feeds the `hint` slot and is suppressed with `emptyHint`. A filtered emptiness gets `noMatchesHint`. This is the OPPOSITE slot mapping from `VocabularyPanel`. |
  | `filterOptions(options, query)` | function | label-substring | Replaces this component's own filter, called with the raw options and the normalized query. IT IS CALLED ON EVERY PASS, INCLUDING AN EMPTY QUERY, and the DEFAULT short-circuits rather than the seam, so a pinned resolved row is not silently dropped. It is the only place a caller can see the query, and so the only home for alias matching and ranking; it may return NEW row objects, and its result is coerced to an array. A row it marks `filterContext` is listed but left out of the filtered count and skipped by the cursor, while a pointer can still choose it. |
  | `measureContentWidth({ popover })` | function | `undefined` | Opt-in. Returns `{ contentWidth }` on every layout pass; the panel width becomes `clamp(max(trigger, minWidth, contentWidth), minWidth, maxWidth)`. Only `Select` passes it. |
  | `measureListMetrics({ popover, list, search })` / `triggerOnKeydown` | functions | `undefined` | The first returns `{ rowPitch, rowGap, chromeHeight, listExtra, minUsableHeight }` on EVERY layout pass, measured from the rendered box: `listExtra` is height inside the list no pitch can see, subtracted from the budget and added back to the list, and `minUsableHeight` the room below which the panel flips. The second is a caller keydown handler COMPOSED AFTER this component's own — a prop rather than a spread key, because in the search-suppressed shape the trigger holds the key map and an overridden `onkeydown` would delete the focus model. |
  | `open` / `anchor` | bindable boolean / element or resolver | `false` / `undefined` | Bind `open` to open the picker from something other than the trigger, or to force it shut from outside. With an `anchor` the caller owns, for a control whose opening gesture belongs to another, no trigger renders and every trigger prop is a no-op: the caller binds `open` and writes the anchor's own ARIA, the panel positions against the anchor, outside-click dismissal counts it inside, and `close()` returns focus to it while it is connected. Anchor mode is the prop's presence, not its truthiness: an element-form caller initialises its binding to `null`, which renders no trigger before the element mounts. An anchor the resolver can no longer answer closes the panel, and focus then goes to the nearest `[tabindex]` container when one exists; prefer the resolver form where the anchor can unmount. |
  | `onSelect(id)` | callback | no-op | The chosen option's id. Committing on select is the caller's business: the primitive holds no selection of its own and emits one call per click, in every mode. |

  Invariants:
  - `fabricate-picker` AND `fabricate-picker-popover` ARE THE PRIMITIVE'S OWN NAMESPACE ROOTS, one on
    the trigger's root and one on the portaled panel, which escapes the first.
  - THE FOCUS MODEL, the key map, the caret-edge rules, the type-ahead and the flat-order option ids
    are the shipped instance of the listbox contract in `openspec/specs/design-system/spec.md`; the
    arithmetic is `util/pickerOptionModel.js`'s and the key decision is `util/listboxNavigation.js`'s,
    this component applying the intent the latter hands back, and
    `searchable-popover-keyboard-mounted.test.js` and `-capabilities-mounted` pin it.
  - THE PANEL IS A PART, `SearchablePopoverPanel.svelte`, which states the invariants inside it.
  - THE CURSOR CANNOT OUTLIVE THE LIST IT INDEXES, and the expiry is a READ rather than a write: the
    position is STAMPED with a generation derived from the list, where an `$effect` reset would land
    one flush late. A range clamp sits beside the stamp for a `filterOptions` seam that narrows the
    list from state the generation cannot see, and both answer with the same -1 sentinel, which is
    NOT "the first row".
  - `close()` clears the query and the prefix and refocuses the trigger, after `tick()` because an
    `inlineSearchTrigger` is unmounted while open, or at once with `moveOn` so the browser moves Tab
    on from it; `stayOpen` gates all of it. Escape is `dismissOnOutsideClick`'s document capture
    keydown, and its `onDetached` and `onFocusLeave` close the panel with no focus moved.
  - A `trigger` SNIPPET'S SPREAD CAN ADD, BUT NEVER SUBTRACT OR OVERRIDE, and that takes two
    omissions: `set_attributes` REMOVES an attribute whose spread value is `undefined`, so
    `attributes` omits every undefined-valued key; and `disabled`/`aria-disabled` are omitted
    entirely, because `disabled: false` is not undefined and would override a caller's own
    `disabled={true}`. `attributes` also carries ONE symbol key, a `createAttachmentKey()` entry
    handing this component the caller's trigger ELEMENT, because `bind:this` cannot cross a snippet
    boundary; it and its function are created ONCE at component scope, attachments being guarded by
    identity.
  - THE PICKER'S OWN COPY is localized by the `APP_LOCALIZER` context `mountWithLocalizer` sets at a
    Fabricate root; a tree mounted without it draws `PICKER_COPY`'s English fallbacks.
-->
<script>
  import { getContext, tick, untrack } from 'svelte';
  import { createAttachmentKey } from 'svelte/attachments';
  import Chip from './Chip.svelte';
  import Button from './Button.svelte';
  import SearchablePopoverPanel from './SearchablePopoverPanel.svelte';
  import { hostRelativePopoverLayout } from '../actions/anchoredPopover.js';
  import { dismissPanelOnOutsideClick } from '../actions/dismissOnOutsideClick.js';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { computeIconPickerPopoverLayout } from '../util/iconPickerPopover.js';
  import { activeOptionId, holderKeyIntent, keyExits, tabInto } from '../util/listboxNavigation.js';
  import { pickerScrollerBounds } from '../util/overlayBounds.js';
  import {
    PENDING_SOURCE,
    activeCursorIndex,
    filteredCountLabel,
    focusReturnTarget,
    gridColumnCount,
    groupedOptionBuckets,
    labelSubstringFilter,
    latestSourceRequest,
    listedOptions,
    optionListGeneration as listGenerationOf,
    pickerCopy,
    pickerEmptiness,
    refiningSource,
    renderedOptionOrder,
    selectedOptionIds,
    spreadableTriggerAttributes,
    watchAnchor,
  } from '../util/pickerOptionModel.js';

  const popoverLayout = hostRelativePopoverLayout(computeIconPickerPopoverLayout);
  const copy = pickerCopy(getContext(APP_LOCALIZER));

  let {
    options = [],
    source = undefined,
    loading = false,
    error = '',
    optionGroups = [],
    value = '',
    multiple = false,
    stayOpen = false,
    disabled = false,
    triggerClass = '',
    triggerChip = false,
    triggerButton = null,
    triggerIcon = '',
    triggerImg = '',
    triggerLabel = '',
    triggerMeta = '',
    valueClass = '',
    showChevron = true,
    showSearch = true,
    inlineSearchTrigger = false,
    inlineCloseLabel = '',
    popoverTitle = '',
    showFilteredCount = false,
    filteredCountTemplate = '{matched} of {total}',
    compactOptionRows = false,
    as = 'list',
    columns = 1,
    squareTiles = false,
    trigger = undefined,
    option: optionContent = undefined,
    header = undefined,
    footer = undefined,
    keyHints = false,
    footerAction = null,
    maxHeight = 0,
    popoverClass = '',
    triggerAddMarker = '',
    triggerProps = {},
    triggerTitle = '',
    triggerHasPopup = 'dialog',
    triggerAriaDisabled = false,
    ariaLabel = '',
    ariaLabelledBy = '',
    ariaDescribedBy = '',
    panelLabel = '',
    panelLabelledBy = '',
    searchPlaceholder = '',
    searchLabel = '',
    emptyHint = '',
    emptyDetail = '',
    noMatchesHint = '',
    pickerClass = '',
    searchClass = '',
    listClass = '',
    optionClass = '',
    filterOptions = labelSubstringFilter,
    measureListMetrics = undefined,
    measureContentWidth = undefined,
    ignoreScrollWithin = false,
    triggerOnKeydown = undefined,
    horizontalAlign = 'left',
    minWidth = 240,
    maxWidth = 340,
    bounds = pickerScrollerBounds,
    anchor = undefined,
    open = $bindable(false),
    onSelect = () => {},
  } = $props();

  const instanceId = $props.id();
  const listId = `${instanceId}-listbox`;

  let search = $state('');
  let cursor = $state({ generation: '', index: -1 });
  let typeAheadBuffer = $state(null);
  let pickerRoot = $state(null);
  let popoverRoot = $state(null);
  let triggerElement = $state(null);
  let searchInput = $state(null);
  const anchored = $derived(anchor !== undefined);
  const anchorNode = () => (typeof anchor === 'function' ? anchor() : anchor) ?? null;

  const normalizedSearch = $derived(search.trim().toLowerCase());
  let remote = $state(PENDING_SOURCE);
  const requestLatest = latestSourceRequest();
  $effect(() => {
    if (!open || !source) return;
    remote = refiningSource(untrack(() => remote));
    requestLatest(source, normalizedSearch, (settled) => (remote = settled));
  });
  const {
    rows: filteredOptions,
    matched: matchedCount,
    total: totalCount,
    status,
  } = $derived(
    listedOptions({
      source,
      remote: source ? remote : PENDING_SOURCE,
      options,
      filterOptions,
      query: normalizedSearch,
      loading,
      error,
      errorText: copy('error'),
      loadingText: copy('loading'),
    })
  );

  const isGrid = $derived(as === 'grid');
  const gridColumns = $derived(gridColumnCount(as, columns));

  const groupedOptions = $derived(groupedOptionBuckets(filteredOptions, optionGroups));
  const isGrouped = $derived(groupedOptions.length > 0);
  const renderedOptions = $derived(renderedOptionOrder(groupedOptions, filteredOptions));
  const typeAheadLabels = $derived(renderedOptions.map((option) => String(option.label ?? '')));

  function optionIsDisabled(index) {
    return Boolean(renderedOptions[index]?.disabled || renderedOptions[index]?.filterContext);
  }

  const selectedIdSet = $derived(selectedOptionIds(value, multiple));

  function optionIsSelected(option) {
    return multiple ? selectedIdSet.has(option.id) : option.id === value;
  }

  const staysOpenOnChoose = $derived(multiple || stayOpen);

  const filteredCount = $derived(
    filteredCountLabel(filteredCountTemplate, matchedCount, totalCount)
  );

  const emptiness = $derived(
    pickerEmptiness({
      total: totalCount,
      matched: filteredOptions.length,
      noMatchesText: noMatchesHint || copy('noMatches'),
      emptyHint,
      emptyDetail,
    })
  );

  const optionListGeneration = $derived(
    listGenerationOf({ open, query: normalizedSearch, options: source ? remote.rows : options })
  );

  const activeIndex = $derived(
    activeCursorIndex(cursor, optionListGeneration, renderedOptions.length)
  );

  const listRendered = $derived(open && filteredOptions.length > 0);
  const controlledListId = $derived(listRendered ? listId : undefined);
  const activeDescendantId = $derived(
    listRendered ? activeOptionId(instanceId, activeIndex) : undefined
  );

  $effect(() => {
    if (activeIndex < 0 || !popoverRoot) return;
    const active = popoverRoot.querySelector?.('[data-active-option="true"]');
    active?.scrollIntoView?.({ block: 'nearest' });
  });

  function moveCursorTo(index) {
    cursor = { generation: optionListGeneration, index };
  }

  // Every side effect the key model has lives here; which one to run is `holderKeyIntent`'s answer.
  function onHolderKeydown(event) {
    const intent = holderKeyIntent(event, {
      open,
      showSearch,
      holderDisabled: disabled || triggerAriaDisabled,
      current: activeIndex,
      count: renderedOptions.length,
      columns: gridColumns,
      isDisabled: optionIsDisabled,
      labels: typeAheadLabels,
      buffer: typeAheadBuffer,
    });
    switch (intent.kind) {
      case 'choose':
        event.preventDefault();
        chooseOption(renderedOptions[intent.index]);
        return;
      case 'move-cursor':
        event.preventDefault();
        moveCursorTo(intent.index);
        return;
      case 'type-ahead':
        event.preventDefault();
        typeAheadBuffer = intent.buffer;
        if (intent.index === null) return;
        open = true;
        moveCursorTo(intent.index);
        return;
      case 'open':
        event.preventDefault();
        open = true;
        if (intent.index !== null) moveCursorTo(intent.index);
        return;
      default:
        return;
    }
  }

  function close({ restoreFocus = true, moveOn = false } = {}) {
    const origin = () => (anchored ? { anchor: anchorNode() } : { trigger: triggerElement });
    const refocus = () => focusReturnTarget(origin(), pickerRoot)?.focus?.();
    if (moveOn) refocus();
    open = false;
    search = '';
    typeAheadBuffer = null;
    if (restoreFocus && !moveOn) tick().then(refocus);
  }

  $effect(() => {
    if (open && untrack(() => anchored)) return untrack(() => watchAnchor(anchorNode, close));
  });

  $effect(() => {
    if (open) return;
    if (search) search = '';
    cursor = { generation: '', index: -1 };
    remote = PENDING_SOURCE;
    requestLatest();
  });

  function toggle(event) {
    event.stopPropagation();
    if (disabled || triggerAriaDisabled) return;
    if (open) close({ restoreFocus: false });
    else open = true;
  }

  function chooseOption(option) {
    if (option?.disabled) return;
    onSelect(option.id);
    if (!staysOpenOnChoose) close();
  }

  // A Tab entering a search-free footer is taken ahead of a dialog's; others close (2598, 2702, 2739).
  const footerPanel = $derived(open && footer && !showSearch ? popoverRoot : null);
  const toFooter = (event) => event.target === triggerElement && tabInto(event, footerPanel);

  function onTriggerKeydown(event) {
    if (!showSearch) onHolderKeydown(event);
    if (!keyExits(event, open)) event.stopPropagation();
    else if (open && !event.defaultPrevented) close({ restoreFocus: false });
    triggerOnKeydown?.(event);
  }

  const triggerAttributes = $derived({
    ...triggerProps,
    type: 'button',
    'aria-haspopup': triggerHasPopup,
    'aria-expanded': open,
    'aria-disabled': triggerAriaDisabled ? 'true' : undefined,
    disabled,
    'data-recipe-add': triggerAddMarker || undefined,
    title: triggerTitle || undefined,
    'aria-label': ariaLabel || undefined,
    'aria-labelledby': ariaLabelledBy || undefined,
    'aria-describedby': ariaDescribedBy || undefined,
    'data-keyboard-focus': 'true',
    ...(showSearch
      ? {}
      : {
          role: 'combobox',
          'aria-controls': controlledListId,
          'aria-activedescendant': activeDescendantId,
        }),
    onclick: toggle,
    onkeydown: onTriggerKeydown,
  });

  const triggerElementKey = createAttachmentKey();

  function captureTrigger(node) {
    triggerElement = node;
    return () => {
      triggerElement = null;
    };
  }

  const triggerSnippetAttributes = $derived({
    ...spreadableTriggerAttributes(triggerAttributes),
    [triggerElementKey]: captureTrigger,
  });

  const searchProps = $derived({
    type: 'text',
    role: 'combobox',
    'aria-expanded': open,
    'aria-controls': controlledListId,
    'aria-activedescendant': activeDescendantId,
    placeholder: searchPlaceholder,
    'aria-label': searchLabel || undefined,
    onkeydown: onHolderKeydown,
  });

  $effect(() => {
    if (!open || !searchInput) return;
    queueMicrotask(() => searchInput?.focus());
  });
</script>

<div
  class={`fabricate-picker manager-travel-picker ${pickerClass}`}
  bind:this={pickerRoot}
  style:display={anchored ? 'contents' : undefined}
  onkeydowncapture={toFooter}
  use:dismissPanelOnOutsideClick={{
    enabled: open,
    onDismiss: () => close(),
    onDetached: anchored ? undefined : () => close({ restoreFocus: false }),
    onFocusLeave: () => close({ restoreFocus: false }),
    additionalNodes: () => [popoverRoot, anchorNode()],
  }}
>
  {#snippet triggerBody()}
    {#if triggerImg}<span class="manager-travel-portrait" aria-hidden="true"
        ><img src={triggerImg} alt="" /></span
      >{:else if triggerIcon}<i class={triggerIcon} aria-hidden="true"></i>{/if}
    {#if triggerMeta}<span class="manager-travel-picker-copy"
        ><span class={`manager-travel-picker-value ${valueClass}`}>{triggerLabel}</span><span
          class="manager-travel-picker-meta"
          data-popover-trigger-meta>{triggerMeta}</span
        ></span
      >{:else if triggerLabel}<span class={`manager-travel-picker-value ${valueClass}`}
        >{triggerLabel}</span
      >{/if}
    {#if showChevron}<i
        class={open ? 'fas fa-chevron-up' : 'fas fa-chevron-down'}
        aria-hidden="true"
      ></i>{/if}
  {/snippet}

  {#if anchored}{:else if inlineSearchTrigger && open}
    <div class="manager-travel-picker-inline">
      <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
      <input bind:this={searchInput} bind:value={search} {...searchProps} />
      <button
        type="button"
        class="manager-travel-picker-inline-close"
        data-picker-inline-close=""
        data-keyboard-focus="true"
        aria-label={inlineCloseLabel || undefined}
        title={inlineCloseLabel || undefined}
        onclick={() => close()}
      >
        <i class="fas fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  {:else if trigger}
    {@render trigger({ attributes: triggerSnippetAttributes, open })}
  {:else if triggerChip}
    <Chip tag="button" bind:element={triggerElement} class={triggerClass} {...triggerAttributes}
      >{@render triggerBody()}</Chip
    >
  {:else if triggerButton}
    <!-- `tag` and `href` restored after the spread, so a caller's attributes never draw an `<a>`. -->
    <Button
      bind:element={triggerElement}
      {...triggerAttributes}
      tag={undefined}
      href={undefined}
      role={triggerButton.role ?? 'neutral'}
      size={triggerButton.size ?? ''}
      fullWidth={triggerButton.fullWidth ?? false}
      class={triggerClass}>{@render triggerBody()}</Button
    >
  {:else}
    <button
      bind:this={triggerElement}
      class={triggerClass}
      {...triggerAttributes}
      type="button"
      data-keyboard-focus="true"
    >
      {@render triggerBody()}
    </button>
  {/if}

  {#if open}
    <SearchablePopoverPanel
      bind:popover={popoverRoot}
      bind:search={searchInput}
      bind:query={search}
      anchor={anchorNode() ?? triggerElement ?? pickerRoot}
      {popoverLayout}
      {popoverClass}
      {compactOptionRows}
      {panelLabel}
      {panelLabelledBy}
      {horizontalAlign}
      {minWidth}
      {maxWidth}
      {maxHeight}
      {bounds}
      {ignoreScrollWithin}
      {measureListMetrics}
      {measureContentWidth}
      {popoverTitle}
      {showFilteredCount}
      {filteredCount}
      {showSearch}
      {inlineSearchTrigger}
      {searchClass}
      {searchProps}
      {filteredOptions}
      {totalCount}
      {status}
      {groupedOptions}
      {isGrouped}
      {renderedOptions}
      {listId}
      {listClass}
      {multiple}
      {as}
      {isGrid}
      {gridColumns}
      {squareTiles}
      {optionClass}
      option={optionContent}
      {instanceId}
      {activeIndex}
      emptyMessage={emptiness.message}
      emptyBody={emptiness.body}
      {header}
      {footer}
      {keyHints}
      {copy}
      {footerAction}
      {chooseOption}
      {optionIsSelected}
      {close}
    />
  {/if}
</div>
