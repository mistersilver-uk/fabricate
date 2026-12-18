<!-- Svelte 5 runes mode -->
<!--
  The choice group: one requirement inside a set (the data model's `ingredientGroup`), satisfied by
  ANY one of its alternatives. Two or more render 8px apart, with no separator, inside the
  `Any one of` box, whose member rows draw no convert control; a single alternative renders as a
  bare `PickerRow allowAny`. It emits a shallow-updated copy via `onChange(nextGroup)` and is
  dropped entirely via `onRemove()`.

  The bare row's `or…` and the box's one `Alternative` adder open the same kind menu, one heading
  per side over one subset in one order, and both append an OR alternative for the row's own field
  to name. Their wording is `openspec/specs/ui-entity-editors/spec.md` → "Adding a requirement, and
  adding an alternative".

  `offer` is the consume side's `{ kinds, readonlyKinds, catalogue }` (a recipe's ingredients, or
  a companion's requirements), which `src/ui/presenters/ingredientOffer.js` builds from a system's
  records, or a result set's on the result side; the group reads no record and no host itself.

  `side="result"` draws the result-side form: `group` is one result entry. A flat result is a bare
  row, whose `or…` converts it on a `reward` set; a choice group is the box under
  `ChoiceGroupAwardHeader`, its rolled members carrying `PickerRowRangeCell`, and a member removed
  down to one unwraps it (`resultGroupEdits.js`).

  The mapped form, the published one: a `group` holding `members`, each a `PickerRow` value which
  may carry a `selectionRange`, beside the optional `chooser`, `awardStrategy`, `awardCount` and
  `awardCountFormula` (and `selectionFormula` and `withReplacement`, which the header writes). Its
  rows read and write the values as they are, so a member of any kind round-trips unchanged; a
  removed member leaves the group a group, and the last one calls `onRemove()`. On the result side
  it is always the box; on the ingredient side one member is the bare row, and none draws the adder
  alone, so the first member is added as any other.

  Copy: `anyOneOfHint`, `orHint`, `addAlternativeLabel` and `kindLabels` are the caller's own words,
  each winning over the localized one where non-empty; every other word localizes through the
  `APP_LOCALIZER` context, and a mount with none draws the English.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import PickerRow from './PickerRow.svelte';
  import Chip from './Chip.svelte';
  import { ALL_OF_GLYPH, joinAllOfNames } from '../../presenters/allOfJoin.js';
  import { isAllOfOption } from '../../../utils/ingredientOptionLeaves.js';
  import KindAdder from './KindAdder.svelte';
  import { emptyIngredientOption, fromValue, subjectName, toValue } from './pickerRowKinds.js';
  import {
    isAllOfAlternative,
    isChoiceGroup,
    rangeProblems,
  } from '../../../utils/choiceGroupShape.js';
  import { createPendingFocus } from '../util/pendingFocus.js';
  import ChoiceGroupAwardHeader from './ChoiceGroupAwardHeader.svelte';
  import PickerRowRangeCell from './PickerRowRangeCell.svelte';
  import {
    chooserOf,
    convertToGroup,
    keepingRange,
    withAlternative,
    withRange,
    withoutAlternative,
  } from './resultGroupEdits.js';
  import { resultAmountInvalid, uniqueRowKeys } from './resultRows.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const instance = $props.id();
  const pillId = `${instance}-any-one-of`;

  let {
    group = {},
    // The consume side's offer on the ingredient side, a result set's on the result side.
    offer = { kinds: ['component'], readonlyKinds: [], catalogue: {} },
    // A tag row's new-tag footer, `PickerRow`'s `onCreate(kind, name)` and `createTemplates`; `null` draws none.
    onCreate = null,
    createTemplates = {},
    // What the `Any one of` pill's note says: a Tool's repair set is a different sentence about
    // the same shape, and this note is the only place the two differ. Empty falls through to the
    // recipe editor's own copy, so every other call site is byte-identical.
    anyOneOfHint = '',
    // The bare row's `or…` tooltip; empty keeps the ingredient side's.
    orHint = '',
    // The box adder's word and accessible name; empty keeps `Alternative`.
    addAlternativeLabel = '',
    // The caller's own word per kind, for every row and the adder's menu.
    kindLabels = {},
    // The result-side form, and whether its rows are a recipe's rewards, which open their bodies
    // and convert into a choice group.
    side = 'ingredient',
    reward = false,
    // A recipe result's draft-id mint, `() => id`, which its conversion and its added members take;
    // the mapped form and the ingredient side mint none.
    mintId = null,
    // A snippet `(option, index)` drawn beneath each ingredient-side row; absent, nothing is drawn.
    optionDetail = null,
    onChange = () => {},
    onRemove = () => {},
  } = $props();

  // The control half of the validation row action. A duplicate-alternative, duplicate-requirement
  // or requirement-overlap issue is about this requirement rather than one field inside it, so the
  // card is the destination and `recipeReadiness.js` addresses it as `ingredient-group-<id>` — the
  // same literal written on both sides rather than imported, because sharing it would put the
  // producer in the closure of the four suites that mount this card. The pair is held together
  // behaviourally instead: `recipe-validation-tab.test.js` reads the address the producer hands
  // the row action and `recipe-edit-mounted.test.js` resolves it onto this element.
  //
  // An un-normalized group carries no id, so it gets no address and the producer emits a
  // route-only issue; `undefined` removes the attribute rather than writing a matchable empty.
  // The card takes focus, so it is a group named by what it is: the box by its `Any one of` pill,
  // and one member, or none, as the one requirement it is.
  const validationTarget = $derived(group?.id ? `ingredient-group-${group.id}` : undefined);

  // The mapped form's members are row values already; the recipe forms map their records.
  const mapped = $derived(Array.isArray(group?.members));
  const listKey = $derived(mapped ? 'members' : side === 'result' ? 'alternatives' : 'options');
  const valueOf = (entry) => (mapped ? entry : toValue(entry));
  const written = (entry, value) => keepingRange(entry, mapped ? value : fromValue(entry, value));
  const blankOf = (kind) =>
    mapped ? { kind, id: '', tags: [], tagMatch: 'any', quantity: 1 } : emptyIngredientOption(kind);
  const withEntries = (entries) => ({ ...group, [listKey]: entries });

  const options = $derived(
    side !== 'result' && Array.isArray(group?.[listKey]) ? group[listKey] : []
  );
  const hasAlternatives = $derived(options.length >= 2);
  const { kinds, readonlyKinds, catalogue } = $derived(offer);

  // The kind menu's one heading per side, shared by the bare row's `or…` and the box's adder.
  const menuHeading = $derived(
    side === 'result'
      ? localizeOr('FABRICATE.Admin.Manager.Recipe.AddAnAlternative', 'Add an alternative')
      : localizeOr('FABRICATE.Admin.Manager.Recipe.AcceptInstead', 'Accept instead')
  );

  function updateOption(index, nextOption) {
    onChange(withEntries(options.map((option, i) => (i === index ? nextOption : option))));
  }

  // Until the editor authors All-of rows, an `allOf` option shows its joined name with a remove
  // and is never read through `toValue`, which would corrupt it.
  const partName = (part) => {
    const value = toValue(part);
    if (value.kind === 'tags' && value.tags.length > 0) return value.tags.join(', ');
    return subjectName(value, catalogue, localizeOr, kindLabels);
  };

  // Removing the last alternative drops the whole requirement; otherwise focus moves to the option
  // taking the removed one's place, else the one before, as a result member's does.
  function removeOption(index) {
    if (options.length <= 1) {
      onRemove();
      return;
    }
    const rest = options.filter((_, i) => i !== index);
    const at = Math.min(index, rest.length - 1);
    focusOn(at, rest[at], FIRST_CONTROL);
    onChange(withEntries(rest));
  }

  // Choosing a kind appends an alternative carrying its kind and no value, and focus moves to its
  // name field once the caller hands that entry back; a removed member's moves to the member taking
  // its place, else the one before. The next group that does not hold the entry disarms the focus,
  // so a refused write never moves it.
  let root = $state(null);
  const pendingFocus = createPendingFocus();
  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled])';
  const focusOn = (at, entry, selector = NAME_FIELD) => pendingFocus.arm({ at, entry, selector });

  // Whether `entries[at]` is `entry`: the same id where it carries one (a result member), else the
  // same unnamed subject (an id-less ingredient option).
  function holds(entries, at, entry) {
    const arrived = entries[at];
    if (!arrived) return false;
    if (!mapped && entry.id) return arrived.id === entry.id;
    const [now, then] = [valueOf(arrived), valueOf(entry)];
    return now.kind === then.kind && now.id === then.id && String(now.tags) === String(then.tags);
  }

  // The group with a blank option of `type` appended, focus armed on its name field.
  function withOptionOf(type) {
    const option = blankOf(type);
    focusOn(options.length, option);
    return withEntries([...options, option]);
  }

  function selectKind(type) {
    onChange(withOptionOf(type));
  }

  // The result side's box: a recipe's choice group, or any mapped group.
  const boxed = $derived(side === 'result' && (mapped || isChoiceGroup(group)));
  const members = $derived(boxed ? group[listKey] : []);
  // A recipe's alternatives key by their own minted id, a repeat taking a suffix. A mapped member's
  // `id` names its subject, which its own edits set and clear, so mapped rows key by a held list
  // instead: one key per position, kept in step with the group's own append and remove, so a row
  // survives its own edit and a sibling's removal. A caller handing back a list of another length
  // keeps the leading keys and mints for the rest.
  let heldKeys = [];
  let nextKey = 0;
  let pendingKeys = null;
  const mintKey = () => `member-${nextKey++}`;
  const memberKeys = $derived.by(() => {
    if (!mapped) return uniqueRowKeys(members);
    const count = members.length;
    if (heldKeys.length !== count) {
      const arrived = pendingKeys?.length === count ? pendingKeys : heldKeys;
      heldKeys = Array.from({ length: count }, (_, i) => arrived[i] ?? mintKey());
    }
    pendingKeys = null;
    return heldKeys;
  });

  // Runs once per group the caller hands back.
  $effect(() => {
    const entries = side === 'result' ? members : options;
    pendingFocus.settle(
      ({ at, entry }) => holds(entries, at, entry),
      ({ at, selector }) => {
        const row = root?.querySelectorAll('[data-recipe-option]')[at];
        row?.querySelector(selector)?.focus();
      }
    );
  });

  const rolled = $derived(chooserOf(group) === 'rolled');
  // The ladder's problems as of the last committed bound: a bound being typed keeps the ones
  // stated before it, so a half-typed number does not flash an overlap.
  let held = $state(null);
  const problems = $derived(held ?? (rolled ? rangeProblems(members) : []));
  // An alternative is named as its row names itself: its subject, else its kind's word, and an
  // All-of as its rows' names joined.
  const nameOf = (entry) =>
    isAllOfAlternative(entry)
      ? joinAllOfNames(entry.allOf.map(nameOf), localizeOr)
      : subjectName(valueOf(entry), offer.catalogue, localizeOr, kindLabels);
  const spokenNameOf = (entry) =>
    isAllOfAlternative(entry)
      ? joinAllOfNames(entry.allOf.map(nameOf), localizeOr, 'spoken')
      : nameOf(entry);

  const RANGE_PROBLEMS = {
    fraction: [
      'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeFraction',
      'Its range must run between whole numbers.',
    ],
    inverted: [
      'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeInverted',
      'Its lowest roll is above its highest.',
    ],
  };

  function problemText(problem) {
    const [key, fallback] = RANGE_PROBLEMS[problem?.code] ?? [];
    if (key) return localizeOr(key, fallback);
    if (problem?.code !== 'overlap') return '';
    return localizeOr(
      'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.RangeOverlap',
      'Its range overlaps the range of {name}.',
      { name: nameOf(members[problem.with]) }
    );
  }

  // The bare row's `or…` keeps the row's id as the group's, so this instance and its pending
  // focus survive the conversion.
  function convert(kind) {
    const next = convertToGroup(group, kind, mintId(), mintId());
    focusOn(1, next.alternatives[1]);
    onChange(next);
  }

  // The box with a blank member of `kind` appended, focus armed on its name field.
  function withMemberOf(kind) {
    const next = mapped
      ? withEntries([...members, blankOf(kind)])
      : withAlternative(group, kind, mintId());
    if (mapped) pendingKeys = [...memberKeys, mintKey()];
    focusOn(members.length, next[listKey][members.length]);
    return next;
  }

  // The box adder's kind, on either side.
  function addAlternative(kind) {
    onChange(side === 'result' ? withMemberOf(kind) : withOptionOf(kind));
  }

  // The award header's settings, its next group handed on whole.
  function changeSettings(next) {
    onChange(next);
  }

  function updateMember(index, next) {
    onChange(withEntries(members.map((m, i) => (i === index ? next : m))));
  }

  // A result row's own edit: a member's, kept in the box with its range, or the bare row's.
  function changeResult(index, entry, value) {
    if (index < 0) onChange(fromValue(entry, value));
    else onChange(withEntries(members.map((m, i) => (i === index ? written(entry, value) : m))));
  }

  // A recipe group of one left unwraps and a mapped one stays a group; focus moves to the member
  // taking the removed one's place, else the one before; none left, or the bare row's own remove,
  // drops the group.
  function removeMember(index) {
    if (index < 0) {
      onRemove();
      return;
    }
    const rest = members.filter((_, i) => i !== index);
    if (mapped) pendingKeys = memberKeys.filter((_, i) => i !== index);
    const next = mapped ? rest.length > 0 && withEntries(rest) : withoutAlternative(group, index);
    const kept = next && next[listKey];
    if (Array.isArray(kept)) {
      const at = Math.min(index, kept.length - 1);
      focusOn(at, kept[at], FIRST_CONTROL);
    }
    if (next) onChange(next);
    else onRemove();
  }
</script>

<!-- A rolled member's selecting range, its ladder problem stated beside it. -->
{#snippet rangeCell(entry, index)}
  <PickerRowRangeCell
    range={entry?.selectionRange}
    name={spokenNameOf(entry)}
    problem={problemText(problems[index])}
    onChange={(range) => {
      held ??= problems;
      updateMember(index, withRange(entry, range));
    }}
    onCommit={() => (held = null)}
  />
{/snippet}

<!-- One result row: the bare row its set lists, or a member of the box (`index` from 0). Until the
     editor authors All-of rows, an All-of member shows read-only rows, removable as a whole, and
     keeps its range cell. -->
{#snippet resultRow(entry, index)}
  {@const member = index >= 0}
  {#snippet rangeTrailing()}{@render rangeCell(entry, index)}{/snippet}
  {#if isAllOfAlternative(entry)}
    <div class="choice-group-all-of-member" data-recipe-option data-recipe-result-member>
      {@render allOfRow(nameOf(entry), () => removeMember(index))}
      {#if rolled}{@render rangeCell(entry, index)}{/if}
    </div>
  {:else}
    <PickerRow
      value={valueOf(entry)}
      {kinds}
      {catalogue}
      {readonlyKinds}
      {kindLabels}
      rollable
      {reward}
      clearable={false}
      removeHook={member ? 'result-alternative' : 'result-item'}
      invalid={resultAmountInvalid(entry, localizeOr)}
      class={reward ? 'is-result is-reward' : 'is-result'}
      data-recipe-result-member={member ? '' : undefined}
      data-recipe-result-item={member ? undefined : ''}
      allowAny={reward && !member}
      {menuHeading}
      menuHint={localizeOr(
        'FABRICATE.Admin.Manager.Recipe.ChoiceGroup.ConvertHint',
        'Offer another reward in place of this one.'
      )}
      trailing={member && rolled ? rangeTrailing : null}
      onSelect={convert}
      onChange={(value) => changeResult(index, entry, value)}
      onRemove={() => removeMember(index)}
    />
  {/if}
{/snippet}

<!-- The box's one adder, over the kind menu the bare row's `or…` opens. -->
{#snippet alternativeAdder()}
  <div class="manager-recipe-requirement-adds">
    <KindAdder
      {kinds}
      label={addAlternativeLabel ||
        localizeOr('FABRICATE.Admin.Manager.Recipe.AlternativeAdder', 'Alternative')}
      ariaLabel={addAlternativeLabel ||
        localizeOr('FABRICATE.Admin.Manager.Recipe.AddAnAlternative', 'Add an alternative')}
      {kindLabels}
      heading={menuHeading}
      hook="alternative"
      triggerHook="alternative"
      menuClass="manager-recipe-or-menu"
      size="28"
      onAdd={addAlternative}
    />
  </div>
{/snippet}

<!-- The interim read-only row of an All-of option or member, removable and nothing else. -->
{#snippet allOfRow(name, remove)}
  <Chip
    tone="neutral"
    density="row"
    icon={ALL_OF_GLYPH}
    truncate
    title={name}
    removable
    removeLabel={localizeOr('FABRICATE.Admin.Manager.Recipe.RemoveNamed', 'Remove {name}', {
      name,
    })}
    onRemove={remove}
    data-recipe-all-of-row
  >
    {name}
  </Chip>
{/snippet}

{#if side === 'result' && !boxed}
  {@render resultRow(group, -1)}
{:else if side === 'result'}
  <div
    bind:this={root}
    class="fabricate-choice-group manager-recipe-ingredient-requirement has-alternatives is-result-group"
    data-recipe-result-group={group.id || ''}
  >
    <ChoiceGroupAwardHeader {group} onChange={changeSettings} />
    <div class="manager-recipe-ingredient-requirement-options manager-recipe-result-group-members">
      {#each members as entry, index (memberKeys[index])}
        {@render resultRow(entry, index)}
      {/each}
    </div>
    {@render alternativeAdder()}
  </div>
{:else}
  <div
    bind:this={root}
    class="fabricate-choice-group manager-recipe-ingredient-requirement"
    class:has-alternatives={hasAlternatives}
    role="group"
    aria-labelledby={hasAlternatives ? pillId : undefined}
    aria-label={hasAlternatives
      ? undefined
      : localizeOr('FABRICATE.Admin.Manager.Recipe.ChoiceGroup.Requirement', 'Requirement')}
    data-recipe-group
    data-recipe-group-id={group?.id || ''}
    data-validation-target={validationTarget}
    tabindex="-1"
    data-keyboard-focus="true"
  >
    {#if hasAlternatives}
      <!-- ANY ONE OF box: an accent-bordered container with a header pill and hint. -->
      <div class="manager-recipe-any-one-of-head">
        <span class="manager-recipe-any-one-of-pill" data-recipe-any-one-of>
          <i class="fas fa-code-branch" aria-hidden="true"></i>
          <span id={pillId}
            >{localizeOr('FABRICATE.Admin.Manager.Recipe.AnyOneOf', 'Any one of')}</span
          >
        </span>
        <span class="manager-recipe-any-one-of-hint"
          >{anyOneOfHint ||
            localizeOr(
              'FABRICATE.Admin.Manager.Recipe.AnyOneOfHint',
              'crafter picks a component or a tagged item'
            )}</span
        >
      </div>
      <div class="manager-recipe-ingredient-requirement-options">
        {#each options as option, index (index)}
          {#snippet detailOf()}{@render optionDetail(option, index)}{/snippet}
          {#if isAllOfOption(option)}
            {@render allOfRow(joinAllOfNames(option.allOf.map(partName), localizeOr), () =>
              removeOption(index)
            )}
          {:else}
            <PickerRow
              detail={optionDetail ? detailOf : null}
              value={valueOf(option)}
              {kinds}
              {catalogue}
              {readonlyKinds}
              {kindLabels}
              {onCreate}
              {createTemplates}
              onChange={(value) => updateOption(index, written(option, value))}
              onRemove={() => removeOption(index)}
            />
          {/if}
        {/each}
      </div>
      {@render alternativeAdder()}
    {:else}
      <!-- Bare requirement: a single row with the "or…" menu inline at its right end. -->
      <div class="manager-recipe-ingredient-requirement-options">
        {#each options as option, index (index)}
          {#snippet detailOf()}{@render optionDetail(option, index)}{/snippet}
          {#if isAllOfOption(option)}
            {@render allOfRow(joinAllOfNames(option.allOf.map(partName), localizeOr), () =>
              removeOption(index)
            )}
          {:else}
            <PickerRow
              detail={optionDetail ? detailOf : null}
              value={valueOf(option)}
              {kinds}
              {catalogue}
              {readonlyKinds}
              {kindLabels}
              {onCreate}
              {createTemplates}
              allowAny
              {menuHeading}
              menuHint={orHint}
              onSelect={selectKind}
              onChange={(value) => updateOption(index, written(option, value))}
              onRemove={() => removeOption(index)}
            />
          {/if}
        {/each}
      </div>
      {#if options.length === 0}
        {@render alternativeAdder()}
      {/if}
    {/if}
  </div>
{/if}

<style>
  .choice-group-all-of-member {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .choice-group-all-of-member > :global([data-recipe-range-cell]) {
    margin-inline-start: auto;
  }
</style>
