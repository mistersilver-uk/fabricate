<!-- Svelte 5 runes mode -->
<!--
  The ingredient-side form of `ChoiceGroup`: one requirement whose options sit in the `Any one of`
  box, or a single option drawn as a bare `PickerRow allowAny`. `ChoiceGroup` passes its own props
  through, and its header states the contract the two forms share, the mapped form included.

  Callbacks:
  - `onChange(nextGroup)` — a shallow-updated copy of `group`.
  - `onRemove()` — the last option was removed.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import PickerRow from './PickerRow.svelte';
  import Chip from './Chip.svelte';
  import KindAdder from './KindAdder.svelte';
  import { ALL_OF_GLYPH, joinAllOfNames } from '../../presenters/allOfJoin.js';
  import { isAllOfOption } from '../../../utils/ingredientOptionLeaves.js';
  import { emptyIngredientOption, fromValue, subjectName, toValue } from './pickerRowKinds.js';
  import { keepingRange } from './resultGroupEdits.js';
  import { createPendingFocus } from '../util/pendingFocus.js';

  const localizeOr = localizeOrWith(getContext(APP_LOCALIZER));
  const instance = $props.id();
  const pillId = `${instance}-any-one-of`;

  let {
    group = {},
    // The consume side's `{ kinds, readonlyKinds, catalogue }`.
    offer = { kinds: ['component'], readonlyKinds: [], catalogue: {} },
    // A tag row's new-tag footer, `PickerRow`'s `onCreate(kind, name)` and `createTemplates`; `null` draws none.
    onCreate = null,
    createTemplates = {},
    // What the `Any one of` pill's note says; empty falls through to the recipe editor's own copy.
    anyOneOfHint = '',
    // The bare row's `or…` tooltip; empty keeps the ingredient side's.
    orHint = '',
    // The box adder's word and accessible name; empty keeps `Alternative`.
    addAlternativeLabel = '',
    // The caller's own word per kind, for every row and the adder's menu.
    kindLabels = {},
    // A snippet `(option, index)` drawn beneath each row; absent, nothing is drawn.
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

  // The mapped form's members are row values already; the recipe form maps its records.
  const mapped = $derived(Array.isArray(group?.members));
  const listKey = $derived(mapped ? 'members' : 'options');
  const valueOf = (entry) => (mapped ? entry : toValue(entry));
  const written = (entry, value) => keepingRange(entry, mapped ? value : fromValue(entry, value));
  const blankOf = (kind) =>
    mapped ? { kind, id: '', tags: [], tagMatch: 'any', quantity: 1 } : emptyIngredientOption(kind);
  const withEntries = (entries) => ({ ...group, [listKey]: entries });

  const options = $derived(Array.isArray(group?.[listKey]) ? group[listKey] : []);
  const hasAlternatives = $derived(options.length >= 2);
  const { kinds, readonlyKinds, catalogue } = $derived(offer);

  // The kind menu's heading, shared by the bare row's `or…` and the box's adder.
  const menuHeading = $derived(
    localizeOr('FABRICATE.Admin.Manager.Recipe.AcceptInstead', 'Accept instead')
  );

  function updateOption(index, nextOption) {
    onChange(withEntries(options.map((option, i) => (i === index ? nextOption : option))));
  }

  // Choosing a kind appends an alternative carrying its kind and no value, and focus moves to its
  // name field once the caller hands that entry back; a removed option's moves to the option
  // taking its place, else the one before. The next group that does not hold the entry disarms
  // the focus, so a refused write never moves it.
  let root = $state(null);
  const pendingFocus = createPendingFocus();
  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled])';
  const focusOn = (at, entry, selector = NAME_FIELD) => pendingFocus.arm({ at, entry, selector });

  // Whether `entries[at]` is `entry`: the same unnamed subject, since an option carries no id.
  function holds(entries, at, entry) {
    const arrived = entries[at];
    if (!arrived) return false;
    const [now, then] = [valueOf(arrived), valueOf(entry)];
    return now.kind === then.kind && now.id === then.id && String(now.tags) === String(then.tags);
  }

  // Removing the last alternative drops the whole requirement.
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

  function selectKind(type) {
    const option = blankOf(type);
    focusOn(options.length, option);
    onChange(withEntries([...options, option]));
  }

  // Runs once per group the caller hands back.
  $effect(() => {
    const entries = options;
    pendingFocus.settle(
      ({ at, entry }) => holds(entries, at, entry),
      ({ at, selector }) => {
        const row = root?.querySelectorAll('[data-recipe-option]')[at];
        row?.querySelector(selector)?.focus();
      }
    );
  });

  // An option is named as its row names itself, and an All-of as its rows' names joined.
  const nameOf = (entry) =>
    isAllOfOption(entry)
      ? joinAllOfNames(
          entry.allOf.map((row) => valueOf(row).tags?.join(', ') || nameOf(row)),
          localizeOr
        )
      : subjectName(valueOf(entry), catalogue, localizeOr, kindLabels);
</script>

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
      onAdd={selectKind}
    />
  </div>
{/snippet}

<!-- The interim read-only row of an All-of option, removable and nothing else. -->
{#snippet allOfRow(entry, index)}
  {@const name = nameOf(entry)}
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
    onRemove={() => removeOption(index)}
    data-recipe-all-of-row
  >
    {name}
  </Chip>
{/snippet}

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
        {#if !mapped && isAllOfOption(option)}
          {@render allOfRow(option, index)}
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
        {#if !mapped && isAllOfOption(option)}
          {@render allOfRow(option, index)}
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
