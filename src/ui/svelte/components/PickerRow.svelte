<!-- Svelte 5 runes mode -->
<!--
  The one requirement row: a lead plate, a kind select, a name field that is a search until it is
  named and a subject cell after, an amount, and the caller's trailing controls. Its anatomy is
  specified in `openspec/specs/ui-entity-editors/spec.md` under "The requirement row".

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `value` | `{ kind, id, level, tags, tagMatch, quantity, quantityFormula, label, reason }` | `{}` | `toValue(entry)` from `pickerRowKinds.js`. A `kind` the kind table does not name draws the misconfigured face; a component, currency, tool, knowledge, standing or activity `id` no `catalogue` entry holds, the missing face, except a component or currency row over an empty catalogue, which keeps its empty-catalogue field. |
  | `kinds` | kinds | the four match types | What the kind select offers; the row's own kind is always listed too. |
  | `catalogue` | `{ [kind]: [{ id, label, icon, img, offered, count, unit, tags }] }` | `{}` | Suggestions list the entries whose `offered` is not `false`, matching an entry's label or one of its optional `tags` (see `PickerRowNameField`); the subject cell resolves `value.id` against all of them. `catalogue.tags` is the tag picker's vocabulary, each tag drawn after a `#`, and a tag entry's finite `count` draws as how many components carry it; an entry without one draws no count. A currency entry's `unit`, its abbreviation, draws right of the stepper unless `amount.unit` is given. |
  | `readonlyKinds` | kinds | `[]` | Kinds drawn on the read-only face, `READONLY_FACES` in `pickerRowKinds.js`: a `currency` row while currency is off, and a `knowledge` row while learning is not observable. |
  | `disabled` | boolean | `false` | Forwarded to every control the row draws. The `trailing` snippet is the caller's own. |
  | `invalid` | `{ amount?: string, name?: boolean, ariaDescribedBy?: string }` | `{}` | Marks the amount control invalid and describes it with the message; `name` marks the search field `aria-invalid`, and `ariaDescribedBy` names the element that says why. |
  | `amount` | `false` \| `{ min, max, unit, format, inputProps, ariaLabel, … }` | `{}` | `false` draws no amount, and a `knowledge`, `tool` or `activity` row never draws one, nor a `standing` row unless `format` is `'signed'`, its awarding side; the object's keys, which carry the amount slot's localized copy, are stated in `PickerRowAmount.svelte`. |
  | `levelLabel` | localized string | `''` | A `standing` row without a signed amount whose named entry holds ordered `levels: [{ id, label }]` draws its level cell, an inline `Select` at the 30px rung and a fixed 140px led by no level, after the name field, writing `value.level`; this names it, `{name}` being the subject's. |
  | `kindLabels` / `removeLabel` / `amountLabels` / `labels` | `{ [kind]: string }` / string / `{ ariaLabel, decrementLabel, incrementLabel, zeroLabel }` / `{ kind, clear, clearHint, search, empty, noMatches, anyLevel, unknown, unknownHint, missing, missingHint, readonlyHint, or, addTag, tagPanel, tagCount, tagSearch, noTags, tagMatch, tagMatchAny, tagMatchAll, removeTag, tagComponents, tagComponentsOne }` | `{}` / `''` / `{}` / `{}` | The caller's own copy, each member winning over the row's localized words where non-empty: `removeLabel`, `labels.kind` and `labels.clear` fill `{name}`. A mount with no localizer, a published one, draws only these. |
  | `rollable` / `removable` | booleans | `false` / `true` | The Fixed \| Rolled toggle on a `component` or `currency` row; and the remove button. |
  | `reward` | boolean | `false` | A result surface's row: a named currency row opens its naming body and a knowledge row its help line, `PickerRowRewardBody.svelte`, beneath it. |
  | `hiddenResult` / `hiddenOf` / `subjectUpdate` | `{ name, hint, onChange(patch) }` / `(update) => hiddenResult` / `(nextEntry) => void` | `null` | A component result hidden until it is made opens its "Call it" and "Describe it" body beneath the row, `patch` being `{ label }` or `{ reason }`; `hiddenOf` builds it from the caller's `subjectUpdate`, which also reaches the `subjectControls(update)` snippet, drawn right after the name field and level cell on the first line. |
  | `allowAny` | boolean | `false` | The `or…` kind menu, `PickerRowKindMenu.svelte`, after the amount, offering `kinds`. |
  | `allowAllOf` | boolean | `false` | Unpublished. The `and` kind menu in the same slot, never beside `or…` and never on a row whose own kind is no part kind, offering `allOfKinds`, else `allOfPartKinds(kinds)`, headed and named from the row's subject, in a result's words on a `reward` row. |
  | `menuHeading` / `menuHint` | localized strings | `''` | That menu's eyebrow and its trigger's tooltip; empty reads the ingredient side's. |
  | `clearable` / `removeHook` / `removeTarget` | boolean / string / string | `true` / `'alternative'` / `''` | The subject cell's clear; the remove's `data-recipe-remove` value; and its `data-validation-target`, none when empty. The remove is `Remove {name}` and the kind select `Kind of {name}`, `{name}` being the subject's or, unnamed, the kind's. |
  | `nameProps` / `removeProps` | attribute objects | `{}` | A caller's own hooks on the name field and on the remove, spread before the row's own. |
  | `openOnEmpty` | boolean | `false` | The name field lists every offered entry while its query is empty, on focus, a click or ArrowDown, as `PickerRowNameField` states; typing filters as before. |
  | `createTemplates` | `{ [kind]: template }` | `{}` | The create footer's text per kind, `{name}` being the name; a kind with none draws its fallback. |

  Snippets:
  - `leading`, `trailing` — the caller's own controls, first in the row's controls and before the remove.
  - `detail` — a full-width line the caller owns, drawn last inside the row's card (Starting counters).

  Callbacks:
  - `onChange(value)` — the whole next `value`; the caller merges it with `fromValue(entry, value)`.
  - `onRemove()` — the remove button was pressed.
  - `onSelect(kind)` — a kind was chosen from the `or…` or `and` menu.
  - `onCreate(kind, name)` — the tag catalogue's footer offers a new tag (`kind` `'tags'`) for a typed name, trimmed, lower-cased and less one leading `#`, that no vocabulary tag and no held tag matches; a press adds it to the row and calls this once, keeping the panel open with focus in its query. `null` draws no footer. A rejection takes the tag back off the row; the caller says so.
    Any other kind offers a create only where `createTemplates[kind]` is given: the name list's last option offers the typed name, trimmed, while no entry's label matches it, and a press calls this and writes nothing, the caller updating `value` and `catalogue` itself. `createTemplates[kind]` is the offer's localized text, `{name}` the name.

  Rest spread:
  - `{...rest}` lands on the root `<div>`, after `class={…}` and `data-recipe-option`; `class` is a named prop, so a rest key cannot replace the row's classes.

  Invariants:
  - The row imports nothing from `src/ui/model/`: the caller filters, and says so through `offered`.
  - The typed query is local to `PickerRowNameField.svelte` and never reaches `value`. Pinned by `tests/components/picker-row-matrix-mounted.test.js`.
  - The Fixed | Rolled state is per component instance, so a `rollable` caller keys its rows by stable entry identity, and a retype remounts it.
  - A pick on a row with no clear moves focus to the row's next control, never the document.
-->
<script module>
  // The tag-match radio group's `name` is minted per INSTANCE: two rows sharing one are ONE group.
  let tagMatchGroupSeq = 0;
</script>

<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { labelOr, localizeOrWith } from '../util/localizeOrWith.js';
  import Select from './Select.svelte';
  import PickerRowAmount from './PickerRowAmount.svelte';
  import PickerRowKindMenu from './PickerRowKindMenu.svelte';
  import PickerRowNameField from './PickerRowNameField.svelte';
  import PickerRowRewardBody from './PickerRowRewardBody.svelte';
  import PickerRowTagField from './PickerRowTagField.svelte';
  // The ONE kind table: the plate's glyph, tint and the kind select's words are read from it.
  import {
    INGREDIENT_KINDS,
    KIND_ORDER,
    allOfMenuCopy,
    rowName,
    allOfPartKinds,
    READONLY_FACES,
    isKnownKind,
    kindMeta,
    kindSlotStyle,
    kindWord as wordOfKind,
    missingFace,
    subjectName as nameOfSubject,
  } from './pickerRowKinds.js';

  const KIND_HOOK = { 'data-recipe-option-kind': '' };
  // The read-only faces' hooks, written here as literals so every attribute the row spreads is its own.
  const FACE_HOOKS = {
    currency: {
      field: { 'data-recipe-option-currency': '' },
      subject: { 'data-recipe-currency-unit': '', 'data-recipe-currency-readonly': '' },
      marker: { 'data-recipe-currency-disabled': '' },
    },
    knowledge: {
      field: { 'data-recipe-option-knowledge': '' },
      subject: { 'data-recipe-knowledge-readonly': '' },
      marker: { 'data-recipe-knowledge-disabled': '' },
    },
  };
  const LEVEL_HOOK = { 'data-recipe-option-level': '' };

  tagMatchGroupSeq += 1;
  const tagMatchGroupId = tagMatchGroupSeq;
  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));

  let {
    value = {},
    kinds = INGREDIENT_KINDS,
    catalogue = {},
    readonlyKinds = [],
    disabled = false,
    invalid = {},
    amount = {},
    rollable = false,
    removable = true,
    clearable = true,
    removeHook = 'alternative',
    removeTarget = '',
    nameProps = {},
    removeProps = {},
    class: className = '',
    allowAny = false,
    allowAllOf = false,
    allOfKinds = null,
    menuHeading = '',
    menuHint = '',
    reward = false,
    hiddenResult = null,
    hiddenOf = null,
    subjectUpdate = null,
    subjectControls = null,
    leading = null,
    trailing = null,
    detail = null,
    onChange = () => {},
    onRemove = () => {},
    onSelect = () => {},
    onCreate = null,
    createTemplates = {},
    openOnEmpty = false,
    labels = {},
    kindLabels = {},
    levelLabel = '',
    removeLabel = '',
    amountLabels = {},
    ...rest
  } = $props();

  const matchType = $derived(value?.kind ?? 'component');
  const misconfigured = $derived(!isKnownKind(matchType));
  const tags = $derived(Array.isArray(value?.tags) ? value.tags : []);
  const tagMatch = $derived(value?.tagMatch === 'all' ? 'all' : 'any');
  const readonly = $derived(
    Object.hasOwn(READONLY_FACES, matchType) && readonlyKinds.includes(matchType)
  );
  const face = $derived(readonly ? READONLY_FACES[matchType] : null);
  const faceWord = (pair) => localizeOr(...pair);
  const hintId = `picker-row-hint-${tagMatchGroupId}`;

  // Every entry of this row's kind, and the ones newly choosable; `chosen` resolves against all.
  const entries = $derived(Array.isArray(catalogue?.[matchType]) ? catalogue[matchType] : []);
  const chosen = $derived(
    value?.id ? entries.find((entry) => entry.id === value.id) || null : null
  );
  const subjectName = $derived(nameOfSubject(value, catalogue, localizeOr, kindLabels));
  // A subject its system no longer holds: named as missing rather than drawn unnamed.
  const missing = $derived(readonly ? null : missingFace(matchType, entries, value?.id));

  const kindWord = (kind) => wordOfKind(kind, localizeOr, kindLabels);
  // The `and` menu: what a part may be, worded from this row's subject, which becomes a part.
  const partKinds = $derived(allowAllOf && !allowAny ? (allOfKinds ?? allOfPartKinds(kinds)) : []);
  const andMenu = $derived(
    partKinds.includes(matchType)
      ? allOfMenuCopy(rowName(value, catalogue), kindWord(matchType), localizeOr, reward)
      : null
  );
  // The caller's kinds in table order, plus this row's own kind always.
  const kindOptions = $derived(
    [...KIND_ORDER, ...(misconfigured ? [matchType] : [])]
      .filter((kind) => kinds.includes(kind) || kind === matchType)
      .map((kind) => ({ value: kind, label: kindWord(kind) }))
  );
  const kindStyle = $derived(kindSlotStyle(kindOptions));
  const naming = $derived(hiddenResult ?? hiddenOf?.(subjectUpdate) ?? null);
  // The whole next value; each function the row hands a part calls `onChange` itself.
  const nextValue = (patch) => ({ ...value, ...patch });
  function emit(patch) {
    onChange(nextValue(patch));
  }
  const nameBody = (patch) => (naming ? naming.onChange(patch) : onChange(nextValue(patch)));
  function selectKind(kind) {
    onSelect(kind);
  }
  function create(kind, name) {
    return onCreate(kind, name);
  }

  // A held level belongs to the subject it ranks, so it leaves with that subject or its kind.
  const withoutLevel = () => (value && Object.hasOwn(value, 'level') ? { level: undefined } : {});

  // Retype this row. The subject and the tags leave with the old kind.
  function setKind(kind) {
    if (kind === matchType) return;
    onChange(nextValue({ kind, id: '', tags: [], tagMatch: 'any', ...withoutLevel() }));
  }

  let rowRoot = $state(null);
  const NEXT_AFTER_PICK = [
    '[data-recipe-option-amount-mode] input:checked',
    '[data-recipe-reward-label]',
    '.manager-recipe-option-controls :is(input, button):not([disabled])',
  ];

  // Naming an unclearable row leaves its cell nothing focusable: focus moves on once it renders.
  function choose(id) {
    onChange(nextValue({ id, ...withoutLevel() }));
    if (clearable || !id) return;
    setTimeout(() => {
      const next = NEXT_AFTER_PICK.map((selector) => rowRoot?.querySelector(selector));
      next.find(Boolean)?.focus();
    }, 0);
  }

  // The kind's own tint, on the glyph and never the tile, once a value resolves; a misconfigured row
  // draws a warning in no kind's tint. A missing face holds a value, so it resolves.
  const leadTone = $derived(misconfigured ? 'unknown' : kindMeta(matchType).tone);
  const resolved = $derived(
    matchType === 'tags' ? tags.length > 0 : Boolean(chosen || face || missing)
  );
  const leadFace = $derived(misconfigured || resolved ? leadTone : 'empty');
  const leadIcon = $derived(
    misconfigured ? 'fa-solid fa-triangle-exclamation' : kindMeta(matchType).icon
  );
  const extraClass = $derived(className ? ` ${className}` : '');

  const copy = (member, key, fallback, data = { name: subjectName }) =>
    labelOr(labels, localizeOr, member, key, fallback, data);
  const removeName = $derived(
    labelOr(
      { removeLabel },
      localizeOr,
      'removeLabel',
      'FABRICATE.Admin.Manager.Recipe.RemoveNamed',
      'Remove {name}',
      {
        name: subjectName,
      }
    )
  );
  const clearName = $derived(
    copy('clear', 'FABRICATE.Admin.Manager.Recipe.ClearNamed', 'Clear {name}')
  );
  const unknownWord = $derived(
    copy('unknown', 'FABRICATE.Admin.Manager.Recipe.UnknownKind', 'Unknown kind', null)
  );
  const unknownHint = $derived(
    copy(
      'unknownHint',
      'FABRICATE.Admin.Manager.Recipe.UnknownKindHint',
      'Fabricate does not recognise the kind "{kind}". Remove this row or correct the data.',
      { kind: matchType }
    )
  );
  const missingTag = $derived(missing ? labels?.missing || faceWord(missing.tag) : '');
  const missingHint = $derived(missing ? labels?.missingHint || faceWord(missing.hint) : '');
  const kindLabel = $derived(
    copy('kind', 'FABRICATE.Admin.Manager.Recipe.KindFor', 'Kind of {name}')
  );

  // Standing: signed where awarded, levelled where consumed; activity, knowledge, tool: no amount.
  const signed = $derived(amount !== false && amount?.format === 'signed');
  const amountShown = $derived(
    amount !== false &&
      !misconfigured &&
      !['knowledge', 'tool', 'activity'].includes(matchType) &&
      (matchType !== 'standing' || signed)
  );
  // The caller's amount copy, then its own amount keys, which win.
  const amountSlot = $derived({
    ariaLabel: amountLabels?.ariaLabel,
    decrementLabel: amountLabels?.decrementLabel,
    incrementLabel: amountLabels?.incrementLabel,
    zeroLabel: amountLabels?.zeroLabel,
    ...amount,
    unit: amount?.unit ?? (matchType === 'currency' ? chosen?.unit : ''),
  });
  const levels = $derived(Array.isArray(chosen?.levels) ? chosen.levels : []);
  const levelShown = $derived(matchType === 'standing' && !signed && levels.length > 0);
  // Led by no level, since a level is optional; one `levels` does not hold reads as none.
  const levelOptions = $derived([
    {
      value: '',
      label: copy('anyLevel', 'FABRICATE.Admin.Manager.Recipe.AnyLevel', 'Any rank', null),
    },
    ...levels.map((entry) => ({ value: String(entry.id), label: entry.label })),
  ]);
  // Ids are compared as strings, so a numeric level id holds; a choice writes back the entry's own id.
  const heldLevel = $derived(
    value?.level != null && levelOptions.some((option) => option.value === String(value.level))
      ? String(value.level)
      : ''
  );
  function setLevel(chosenLevel) {
    const entry = levels.find((level) => String(level.id) === chosenLevel);
    onChange(nextValue({ level: entry ? entry.id : undefined }));
  }
  const levelName = $derived(
    labelOr(
      { levelLabel },
      localizeOr,
      'levelLabel',
      'FABRICATE.Admin.Manager.Recipe.LevelFor',
      'Rank for {name}',
      {
        name: subjectName,
      }
    )
  );
  // Every create but a tag's needs the caller's own words, so a core row offers none.
  const createTemplate = $derived(
    typeof createTemplates?.[matchType] === 'string' ? createTemplates[matchType] : ''
  );
</script>

{#snippet remove()}
  <button
    {...removeProps}
    type="button"
    class="manager-recipe-option-remove"
    data-recipe-remove={removeHook}
    data-validation-target={removeTarget || undefined}
    data-keyboard-focus="true"
    aria-label={removeName}
    title={removeName}
    {disabled}
    onclick={() => onRemove()}><i class="fas fa-xmark" aria-hidden="true"></i></button
  >
{/snippet}

<!-- The hook is written empty and first: a bare attribute beside a spread serializes as "true". -->
<div
  data-recipe-option=""
  class={`fabricate-picker-row manager-recipe-ingredient-option-row is-${leadTone}${extraClass}`}
  style={kindStyle}
  {...rest}
  bind:this={rowRoot}
>
  <span class={`manager-recipe-option-lead is-${leadFace}`} aria-hidden="true">
    <i class={leadIcon}></i>
  </span>

  <!-- A one-of-N picker: four mutually exclusive values, no search, no imagery.
       The tooltip rides `triggerTitle`. -->
  <Select
    class="manager-recipe-option-kind"
    size="inline"
    value={matchType}
    options={kindOptions}
    ariaLabel={kindLabel}
    triggerTitle={kindLabel}
    triggerProps={KIND_HOOK}
    onChange={setKind}
    readonly={misconfigured}
    ariaDescribedBy={misconfigured || missing ? `picker-row-unknown-${tagMatchGroupId}` : ''}
    {disabled}
  />

  {#if matchType === 'tags'}
    <PickerRowTagField
      {tags}
      {tagMatch}
      {entries}
      {labels}
      tagWord={kindWord('tags')}
      {createTemplate}
      creatable={Boolean(onCreate)}
      onCreate={create}
      {disabled}
      onChange={emit}
    />
  {:else if misconfigured}
    <!-- A kind the table does not name: stated, never drawn as a component. -->
    <span class="manager-recipe-option-name-field" data-recipe-option-misconfigured={matchType}>
      <span class="manager-recipe-req-tag is-disabled" title={unknownHint}>{unknownWord}</span>
      <span id={`picker-row-unknown-${tagMatchGroupId}`} hidden>{unknownHint}</span>
    </span>
  {:else if face}
    <!-- A kind its system cannot honour: an inert static label, its value still visible. -->
    <span class="manager-recipe-option-name-field" {...FACE_HOOKS[matchType].field}>
      <span class="manager-recipe-currency-unit is-readonly" {...FACE_HOOKS[matchType].subject}
        >{chosen?.label || value?.id || faceWord(face.fallback)}</span
      >
      <span
        class="manager-recipe-req-tag is-disabled"
        {...FACE_HOOKS[matchType].marker}
        title={labels?.readonlyHint || faceWord(face.hint)}>{faceWord(face.tag)}</span
      >
    </span>
  {:else if missing && matchType === 'knowledge'}
    <span
      class="manager-recipe-option-name-field"
      data-recipe-option-knowledge
      data-recipe-option-missing={value.id}
    >
      <span class="manager-recipe-req-tag is-disabled" title={missingHint}>{missingTag}</span>
      <span id={`picker-row-unknown-${tagMatchGroupId}`} hidden>{missingHint}</span>
    </span>
  {:else if missing}
    <span class="manager-recipe-option-name-field" data-recipe-option-missing={value.id}>
      <span class="manager-recipe-currency-unit is-readonly">{value.id}</span>
      <span class="manager-recipe-req-tag is-disabled" title={missingHint}>{missingTag}</span>
      <span id={`picker-row-unknown-${tagMatchGroupId}`} hidden>{missingHint}</span>
    </span>
  {:else}
    {#key matchType}
      <PickerRowNameField
        kind={matchType}
        {chosen}
        {entries}
        tone={leadTone}
        {clearable}
        {disabled}
        {clearName}
        {nameProps}
        invalid={invalid?.name === true}
        describedBy={[invalid?.ariaDescribedBy, reward && matchType === 'knowledge' && hintId]
          .filter(Boolean)
          .join(' ')}
        {labels}
        {createTemplate}
        creatable={Boolean(onCreate)}
        {openOnEmpty}
        onCreate={create}
        onChoose={choose}
      />
    {/key}
  {/if}

  {#if levelShown}
    <Select
      class="manager-recipe-option-level"
      size="inline"
      value={heldLevel}
      options={levelOptions}
      ariaLabel={levelName}
      triggerTitle={levelName}
      triggerProps={LEVEL_HOOK}
      onChange={setLevel}
      readonly={misconfigured}
      ariaDescribedBy={misconfigured || missing ? `picker-row-unknown-${tagMatchGroupId}` : ''}
      {disabled}
    />
  {/if}

  {@render subjectControls?.(subjectUpdate)}
  <div class="manager-recipe-option-controls">
    {@render leading?.()}
    {#if amountShown}
      {#key matchType}
        <PickerRowAmount
          {value}
          amount={amountSlot}
          name={subjectName}
          {rollable}
          {readonly}
          {disabled}
          invalid={invalid?.amount || ''}
          onChange={emit}
        />
      {/key}
    {/if}

    {#if allowAny || andMenu}
      <PickerRowKindMenu
        kinds={andMenu ? partKinds : kinds}
        {disabled}
        heading={andMenu?.heading ?? menuHeading}
        hint={andMenu?.hint ?? menuHint}
        word={andMenu?.word ?? labels?.or ?? ''}
        menuClass={andMenu ? 'manager-recipe-and-menu' : ''}
        {kindLabels}
        onSelect={selectKind}
      />
    {/if}

    <!-- One line, so a row with no `trailing` gains no text node. -->
    {@render trailing?.()}{#if removable}{@render remove()}{/if}
  </div>

  {#if naming || (reward && (matchType === 'knowledge' || (matchType === 'currency' && chosen)))}
    <PickerRowRewardBody
      kind={naming ? 'hidden' : matchType}
      label={naming ? naming.name : value?.label}
      reason={naming ? naming.hint : value?.reason}
      unitName={chosen?.label}
      disabled={disabled || readonly}
      {hintId}
      offHint={readonly && matchType === 'knowledge' ? faceWord(face.hint) : ''}
      onChange={nameBody}
    />
  {/if}
  {@render detail?.()}
</div>
