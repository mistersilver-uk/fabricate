<!-- Svelte 5 runes mode -->
<!--
  The name field of a `PickerRow` naming one subject: the subject cell, or until it is named an
  inline typeahead search over the kind's catalogue. A part of `PickerRow`, which keys it by kind.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `kind` | a known kind | `'component'` | Picks the placeholder and empty hint, and the `data-recipe-option-<kind>` marker on a currency, essence or knowledge field. |
  | `chosen` | catalogue entry \| `null` | `null` | The named subject; `null` draws the search. |
  | `entries` | `[{ id, label, icon, img, offered, tags }]` | `[]` | The kind's catalogue; suggestions list every entry whose `offered` is not `false` and whose label, or one of whose optional `tags`, contains the query, ignoring case, scrolling inside a bounded panel: name matches first, then entries found by a tag alone, each in catalogue order. A tag-only match shows the first matching tag, as stored, after its label, capped so the label wins the width. |
  | `tone` | tone suffix | `'component'` | The `is-<tone>` tint on every mark. |
  | `clearable` / `disabled` | booleans | `true` / `false` | The subject cell's clear; and every control off. |
  | `clearName` | string | `''` | The clear's accessible name. |
  | `nameProps` | attribute object | `{}` | The caller's hooks on the field, spread before its own. |
  | `describedBy` | element id | `''` | The search input's description, a help line the row draws. |
  | `invalid` | boolean | `false` | Marks the search input `aria-invalid`, for a part that must name something. |
  | `labels` | the row's `labels` | `{}` | The caller's `search`, `empty`, `noMatches` and `clearHint`, which win over this field's own. |
  | `openOnEmpty` | boolean | `false` | An empty field lists every offered entry, in catalogue order, on focus, a click or ArrowDown, until Escape, a choice or a press elsewhere closes it; Escape closes a shown list and keeps the query, and Enter with no option active and an empty query commits nothing. A list opened on an empty query is announced once with its count. |
  | `createTemplate` / `creatable` | string / boolean | `''` / `false` | With both, the list's last option offers to create the typed name, trimmed, while no entry's label matches it ignoring case; `{name}` in the template is that name. |

  Callbacks:
  - `onChoose(id)` — a suggestion was committed, or `''` when the cell is cleared.
  - `onCreate(kind, name)` — the create option was chosen; the field empties its query and writes nothing.

  Invariants:
  - The typed query is local and never reaches the row's value; Enter commits the top suggestion,
    never the raw string. Pinned by `tests/components/picker-row-matrix-mounted.test.js`.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { labelOr, localizeOrWith } from '../util/localizeOrWith.js';
  import { typeaheadPanel } from '../actions/typeaheadPanel.js';
  import { createTypeaheadCombobox } from '../util/typeaheadCombobox.svelte.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  // The height the suggestion panel is bounded at: seven rows with the panel's own padding and
  // border, so a full viewport never slices its last row. Every match is listed, never a count of
  // them; a longer list scrolls inside this height and the keyboard-active option scrolls into view.
  const SUGGESTIONS_HEIGHT = 232;

  let {
    kind = 'component',
    chosen = null,
    entries = [],
    tone = 'component',
    clearable = true,
    disabled = false,
    clearName = '',
    nameProps = {},
    describedBy = '',
    invalid = false,
    labels = {},
    createTemplate = '',
    creatable = false,
    openOnEmpty = false,
    onCreate = () => {},
    onChoose = () => {},
  } = $props();

  let query = $state('');

  const offered = $derived(entries.filter((entry) => entry.offered !== false));

  // The field's placeholder and empty hint per kind; any other kind reads the component pair.
  const SEARCH_COPY = {
    essence: [
      ['FABRICATE.Admin.Manager.Recipe.EssenceSearchPlaceholder', 'Search essences...'],
      ['FABRICATE.Admin.Manager.Recipe.NoEssencesDefined', 'No essences defined'],
    ],
    currency: [
      ['FABRICATE.Admin.Manager.Recipe.PickCurrency', 'Pick currency'],
      ['FABRICATE.Admin.Manager.Recipe.NoCurrencyDefined', 'No currencies defined'],
    ],
    knowledge: [
      ['FABRICATE.Admin.Manager.Recipe.RecipeSearchPlaceholder', 'Search recipes...'],
      ['FABRICATE.Admin.Manager.Recipe.NoRecipesToTeach', 'No recipes to teach'],
    ],
    tool: [
      ['FABRICATE.Admin.Manager.Recipe.ToolSearchPlaceholder', 'Search tools...'],
      ['FABRICATE.Admin.Manager.Recipe.NoToolsDefined', 'No tools defined'],
    ],
    standing: [
      ['FABRICATE.Admin.Manager.Recipe.FactionSearchPlaceholder', 'Search factions...'],
      ['FABRICATE.Admin.Manager.Recipe.NoFactionsDefined', 'No factions defined'],
    ],
    activity: [
      ['FABRICATE.Admin.Manager.Recipe.ActivitySearchPlaceholder', 'Search activities...'],
      ['FABRICATE.Admin.Manager.Recipe.NoActivitiesDefined', 'No activities defined'],
    ],
    component: [
      ['FABRICATE.Admin.Manager.Recipe.ComponentSearchPlaceholder', 'Search components...'],
      ['FABRICATE.Admin.Manager.Recipe.NoComponentsDefined', 'No components defined'],
    ],
  };
  const searchCopy = $derived(
    Object.hasOwn(SEARCH_COPY, kind) ? SEARCH_COPY[kind] : SEARCH_COPY.component
  );
  const searchPlaceholder = $derived(labelOr(labels, localizeOr, 'search', ...searchCopy[0]));
  const emptyCatalogueHint = $derived(labelOr(labels, localizeOr, 'empty', ...searchCopy[1]));

  const normalizedQuery = $derived(query.trim().toLowerCase());
  const contains = (text) =>
    String(text || '')
      .toLowerCase()
      .includes(normalizedQuery);
  // The tag an entry is found by: '' when its label matches, null when neither it nor a tag does.
  const matchedTag = (entry) =>
    contains(entry.label)
      ? ''
      : ((Array.isArray(entry.tags) ? entry.tags : []).find(contains) ?? null);
  // Name matches first, so Enter takes the component the GM typed the name of.
  const suggestions = $derived.by(() => {
    const found = offered.map((entry) => ({ entry, tag: matchedTag(entry) }));
    return [
      ...found.filter(({ tag }) => tag === '').map(({ entry }) => entry),
      ...found.filter(({ tag }) => tag).map(({ entry, tag }) => ({ ...entry, matchedTag: tag })),
    ];
  });
  const tagSpoken = (tag) =>
    localizeOr('FABRICATE.Common.Picker.FoundByTag', ', tag {tag}').replaceAll('{tag}', () => tag);

  // The typed name the list's last option offers to create, or '' while no create is offered.
  const typedName = $derived(query.trim());
  const createName = $derived(
    creatable &&
      createTemplate &&
      typedName &&
      !entries.some((entry) => String(entry.label || '').toLowerCase() === normalizedQuery)
      ? typedName
      : ''
  );
  const createLabel = $derived(createTemplate.replaceAll('{name}', () => createName));
  const optionCount = $derived(suggestions.length + (createName ? 1 : 0));

  function choose(id) {
    query = '';
    onChoose(String(id || ''));
  }

  function create() {
    const name = createName;
    query = '';
    onCreate(kind, name);
  }

  /** Take what the GM typed, on ENTER with no option active and on nothing else: the TOP
   *  SUGGESTION, never the raw string, and nothing at all when the query matches nothing. */
  function commitTyped() {
    if (normalizedQuery === '') return;
    const top = suggestions[0];
    if (!top) return;
    choose(top.id);
  }

  // Declared functions, so every attribute the field spreads is the combobox's own.
  function readQuery() {
    return query;
  }
  function writeQuery(value) {
    query = value;
  }
  function optionTotal() {
    return optionCount;
  }
  function chooseAt(index) {
    if (index < suggestions.length) choose(suggestions[index].id);
    else create();
  }

  const combo = createTypeaheadCombobox({
    component: 'PickerRow',
    anchor: '.manager-recipe-option-name-field',
    query: readQuery,
    count: optionTotal,
    setQuery: writeQuery,
    onChoose: chooseAt,
    onEnterUnchosen: commitTyped,
    maxHeightCap: SUGGESTIONS_HEIGHT,
    get openOnEmpty() {
      return openOnEmpty;
    },
    get clickOpens() {
      return openOnEmpty;
    },
    get escapeCloses() {
      return openOnEmpty;
    },
  });
  // Said once as an empty query's list opens, by a status only an `openOnEmpty` field draws.
  const listedCount = $derived(
    openOnEmpty && combo.listed && normalizedQuery === ''
      ? localizeOr(
          'FABRICATE.Common.Picker.ListedOnEmpty',
          '{count} listed. Type to filter.'
        ).replaceAll('{count}', () => String(suggestions.length))
      : ''
  );
  const optionAttributes = $derived(
    Array.from({ length: optionTotal() }, (_, index) => combo.option(index))
  );
</script>

<span
  {...nameProps}
  class="manager-recipe-option-name-field"
  data-recipe-option-currency={kind === 'currency' ? '' : undefined}
  data-recipe-option-essence={kind === 'essence' ? '' : undefined}
  data-recipe-option-knowledge={kind === 'knowledge' ? '' : undefined}
>
  {#if chosen}
    <span class="manager-recipe-option-chosen" data-recipe-option-chosen title={chosen.label}>
      <span class="manager-recipe-option-plate">
        {#if chosen.img}
          <img src={chosen.img} alt="" />
        {:else}
          <i class={`${chosen.icon} manager-recipe-option-mark is-${tone}`} aria-hidden="true"></i>
        {/if}
      </span>
      <span class="manager-recipe-option-chosen-name">{chosen.label}</span>
      <!-- A REAL BUTTON nested INSIDE the cell rather than made of it: the cell is a `<span>`,
           never a `role="button"` wrapper, which would be a nested interactive. -->
      {#if clearable}<button
          type="button"
          class="manager-recipe-option-clear"
          data-recipe-option-clear
          data-keyboard-focus="true"
          aria-label={clearName || undefined}
          title={labelOr(
            labels,
            localizeOr,
            'clearHint',
            'FABRICATE.Admin.Manager.Recipe.ClearChoice',
            'Clear and search again'
          )}
          {disabled}
          onclick={() => choose('')}><i class="fa-solid fa-xmark" aria-hidden="true"></i></button
        >{/if}
    </span>
  {:else}
    <!-- The degraded face every world starts in is stated on the placeholder: a second element
         beside the field starved it of width on a row that must stay on one line. -->
    <span
      class="manager-recipe-option-search"
      class:is-empty-catalogue={offered.length === 0}
      data-recipe-option-empty-catalogue={offered.length === 0 ? '' : undefined}
    >
      <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
      <input
        type="text"
        data-recipe-option-search
        value={query}
        placeholder={offered.length === 0 ? emptyCatalogueHint : searchPlaceholder}
        aria-label={searchPlaceholder}
        aria-describedby={describedBy || undefined}
        aria-invalid={invalid ? 'true' : undefined}
        {disabled}
        {...combo.field}
      />
    </span>
    {#if openOnEmpty}
      <span class="visually-hidden" role="status" data-recipe-option-listed>{listedCount}</span>
    {/if}
    {#if combo.listed}
      <span
        class="fabricate-picker-row-panel manager-recipe-option-suggestions"
        aria-label={searchPlaceholder}
        {...combo.list}
        use:typeaheadPanel={combo.panel}
      >
        <!-- Keyed on position plus the id: the rosters are injected with no uniqueness promise,
             and a duplicate key throws in production and would blank the editor. -->
        {#each suggestions as suggestion, index (`${index}:${suggestion.id}`)}
          <button
            type="button"
            class="manager-recipe-option-suggestion"
            data-recipe-option-suggestion={suggestion.id}
            data-keyboard-focus="true"
            {...optionAttributes[index]}
          >
            {#if suggestion.img}
              <img src={suggestion.img} alt="" class="manager-recipe-option-chosen-img" />
            {:else}
              <i
                class={`${suggestion.icon} manager-recipe-option-mark is-${tone}`}
                aria-hidden="true"
              ></i>
            {/if}
            <span title={suggestion.label}>{suggestion.label}</span>
            {#if suggestion.matchedTag}
              <span
                class="manager-recipe-option-suggestion-tag"
                data-recipe-option-matched-tag
                title={`#${suggestion.matchedTag}`}
                aria-hidden="true">#{suggestion.matchedTag}</span
              >
              <span class="visually-hidden">{tagSpoken(suggestion.matchedTag)}</span>
            {/if}
          </button>
        {/each}
        {#if createName}
          <button
            type="button"
            class="manager-recipe-option-suggestion fabricate-picker-row-create"
            data-recipe-option-create=""
            data-keyboard-focus="true"
            title={createLabel}
            {...optionAttributes[suggestions.length]}
          >
            <i class="fa-solid fa-plus manager-recipe-option-mark" aria-hidden="true"></i>
            <span>{createLabel}</span>
          </button>
        {/if}
      </span>
    {:else if combo.open && normalizedQuery !== ''}
      <span
        class="fabricate-picker-row-panel manager-recipe-option-suggestions"
        {...combo.note}
        use:typeaheadPanel={combo.panel}
      >
        <span class="manager-recipe-option-no-matches" data-recipe-option-no-matches
          >{labelOr(
            labels,
            localizeOr,
            'noMatches',
            'FABRICATE.Admin.Manager.Recipe.NoMatches',
            'No matches'
          )}</span
        >
      </span>
    {/if}
  {/if}
</span>
