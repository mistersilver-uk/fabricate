<!-- Svelte 5 runes mode -->
<!--
  The ingredient-side form of `ChoiceGroup`: one requirement whose options sit in the `Any one of`
  box, or a single option drawn as a bare `PickerRow allowAny`. `ChoiceGroup` passes its own props
  through, and its header states the contract the two forms share, the mapped form included. A
  recipe-form option may be an All-of Alternative, drawn by the caller's `allOfBox` component; a
  mapped group's All-of member, or any All-of without that component, is a read-only chip,
  removable as a whole.

  Callbacks:
  - `onChange(nextGroup)` — a shallow-updated copy of `group`, or, where `allOfBox` draws the
    All-of, the parts' list of a group left holding only one, which the set splices in as rows.
  - `onRemove()` — the last option was removed.
-->
<script>
  import { getContext } from 'svelte';

  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { localizeOrWith } from '../util/localizeOrWith.js';
  import PickerRow from './PickerRow.svelte';
  import Chip from './Chip.svelte';
  import KindAdder from './KindAdder.svelte';
  import { isAllOfOption } from '../../../utils/ingredientOptionLeaves.js';
  import { ALL_OF_GLYPH, joinAllOfNames } from '../../presenters/allOfJoin.js';
  import {
    allOfPartKinds,
    emptyIngredientOption,
    fromValue,
    rowName,
    subjectName,
    toValue,
  } from './pickerRowKinds.js';
  import { convertToAllOf, ungrouped, withPart, withPartAt, withoutPart } from './allOfEdits.js';
  import { keepingRange } from './resultGroupEdits.js';
  import { announceAfterFocusMove } from '../util/announceAfterFocus.js';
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
    // A snippet `(index)` drawn after `optionDetail`'s, the published `memberDetail` host of that position.
    memberDetail = null,
    // A snippet `(entry, update)` drawn right after each row's name field, a part's included;
    // `update(nextEntry)` replaces that entry in the group. Absent, nothing is drawn.
    subjectControls = null,
    // Whether a member row offers `and`, which makes it an All-of Alternative; an All-of already
    // held stays removable and ungroupable without it.
    allowAllOf = false,
    // `announce(message)` speaks into the editor's polite region; `null` says nothing.
    announce = null,
    // The component that draws an All-of option, the recipe editor's `ChoiceGroupAllOf.svelte`,
    // handed in so its match model and its `<Well>` stay outside the published closure; absent,
    // an All-of option is a read-only chip, removable as a whole.
    allOfBox = null,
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
  // A surface offering Tools alone is the Tools tab, whose All-of options hold Tools.
  const allOfSide = $derived(
    kinds.length > 0 && kinds.every((k) => k === 'tool') ? 'tool' : 'ingredient'
  );
  const partKinds = $derived(allOfPartKinds(kinds, allOfSide === 'tool'));
  // Only a recipe-form group's All-of is drawn by the caller's box and offers `and`; any other is
  // the read-only chip, and a group left holding it keeps its form rather than splicing.
  const allOfAt = isAllOfOption;
  const boxed = $derived(Boolean(allOfBox) && !mapped);

  // The kind menu's heading, shared by the bare row's `or…` and the box's adder.
  const menuHeading = $derived(
    localizeOr('FABRICATE.Admin.Manager.Recipe.AcceptInstead', 'Accept instead')
  );

  function updateOption(index, nextOption) {
    onChange(withEntries(options.map((option, i) => (i === index ? nextOption : option))));
  }

  // Focus follows an edit once the caller hands the group back: a new option's or part's name
  // field, else the survivor's or the first split row's first control. `part` addresses a row
  // inside the All-of at `at`, by position, and `count` a group of that many options. The next
  // group that does not hold the request disarms it, so a refused write never moves focus.
  let root = $state(null);
  const pendingFocus = createPendingFocus();
  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled])';
  const OPTION_NODES =
    ':scope > .manager-recipe-ingredient-requirement-options > [data-recipe-option]';

  // Whether `entries` holds the request: a group of `count` options, a part of an All-of by
  // position, else the same unnamed subject, since an option carries no id.
  function holds(entries, { at, part, entry, count }) {
    if (count != null) return entries.length === count;
    const arrived = entries[at];
    if (part != null) return isAllOfOption(arrived) && arrived.allOf.length > part;
    if (!arrived || allOfAt(arrived)) return false;
    const [now, then] = [valueOf(arrived), valueOf(entry)];
    return now.kind === then.kind && now.id === then.id && String(now.tags) === String(then.tags);
  }

  function moveFocus({ at, part, selector, message }) {
    announceAfterFocusMove(
      () => {
        const option = root?.querySelectorAll(OPTION_NODES)[at];
        const row =
          part == null ? option : option?.querySelectorAll('[data-recipe-all-of-part]')[part];
        // No selector is the requirement card itself, which declares itself focusable.
        const control = selector ? row?.querySelector(selector) : root;
        control?.focus();
        return control && control.ownerDocument.activeElement === control ? control : null;
      },
      (focused) => focused && message && announce?.(message)
    );
  }

  function selectKind(type) {
    const option = blankOf(type);
    pendingFocus.arm({ at: options.length, entry: option, selector: NAME_FIELD });
    onChange(withEntries([...options, option]));
  }

  // Removing the last option drops the whole requirement, and a group left holding only an
  // All-of hands back its parts' list, which the set splices in as rows and focuses. Otherwise
  // focus moves to the option taking the removed one's place, else the one before; a box left
  // with one option is a bare row, so after the All-of header's remove focus rests on the card.
  function removeOption(index, header = false) {
    if (options.length <= 1) {
      onRemove();
      return;
    }
    const rest = options.filter((_, i) => i !== index);
    if (boxed && rest.length === 1 && allOfAt(rest[0])) {
      onChange(rest[0].allOf);
      return;
    }
    const at = Math.min(index, rest.length - 1);
    if (header && rest.length === 1) {
      pendingFocus.arm({ at: 0, count: 1, selector: '' });
    } else if (header || allOfAt(rest[at])) {
      pendingFocus.arm({ at, count: rest.length, selector: FIRST_CONTROL });
    } else {
      pendingFocus.arm({ at, entry: rest[at], selector: FIRST_CONTROL });
    }
    onChange(withEntries(rest));
  }

  // Converting or appending focuses the new part and says how many the option now holds.
  const now = (index, count) =>
    allOfSide === 'tool'
      ? localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.ToolNow',
          'Option {n} is now all of {count} tools.',
          { n: index + 1, count }
        )
      : localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.Now',
          'Option {n} is now all of {count} requirements.',
          { n: index + 1, count }
        );

  function convert(index, kind) {
    pendingFocus.arm({ at: index, part: 1, selector: NAME_FIELD, message: now(index, 2) });
    onChange(convertToAllOf(group, index, kind));
  }

  function append(index, kind) {
    const count = options[index].allOf.length + 1;
    const message = now(index, count);
    pendingFocus.arm({ at: index, part: count - 1, selector: NAME_FIELD, message });
    onChange(withPart(group, index, kind));
  }

  const nameOf = (entry) =>
    rowName(valueOf(entry), catalogue) ||
    subjectName(valueOf(entry), catalogue, localizeOr, kindLabels);
  // The chip's name: its rows' names joined, a tag row by its tags, never read through `toValue`.
  const allOfName = (entry) =>
    joinAllOfNames(
      entry.allOf.map((row) => valueOf(row).tags?.join(', ') || nameOf(row)),
      localizeOr
    );

  // What a dissolved All-of became: an option of the box, else the requirement itself.
  function dissolvedMessage(index, name) {
    if (options.length > 1) {
      return localizeOr(
        'FABRICATE.Admin.Manager.Recipe.AllOf.Dissolved',
        'Option {n} is now {name}.',
        { n: index + 1, name }
      );
    }
    const requirement = String(group?.name ?? '').trim();
    if (allOfSide === 'tool') {
      const key = 'FABRICATE.Admin.Manager.Recipe.AllOf.ToolDissolvedLone';
      return localizeOr(key, 'This now needs only {name}.', { name });
    }
    return requirement
      ? localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.DissolvedNamed',
          '{requirement} is now {name}.',
          { requirement, name }
        )
      : localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.DissolvedLone',
          'This requirement is now {name}.',
          { name }
        );
  }

  // Removing down to one part leaves it as the option; focus moves to it and its name is said.
  function removePart(index, partIndex) {
    const parts = options[index].allOf;
    const next = withoutPart(group, index, partIndex);
    if (parts.length > 2) {
      const part = Math.min(partIndex, parts.length - 2);
      pendingFocus.arm({ at: index, part, selector: FIRST_CONTROL });
    } else {
      const survivor = next.options[index];
      const message = dissolvedMessage(index, nameOf(survivor));
      pendingFocus.arm({ at: index, entry: survivor, selector: FIRST_CONTROL, message });
    }
    onChange(next);
  }

  function ungroup(index) {
    const next = ungrouped(group, index);
    if (!Array.isArray(next)) {
      const message = localizeOr(
        'FABRICATE.Admin.Manager.Recipe.AllOf.Ungrouped',
        'Option {n} is now {count} options.',
        { n: index + 1, count: options[index].allOf.length }
      );
      pendingFocus.arm({ at: index, entry: next.options[index], selector: FIRST_CONTROL, message });
    }
    onChange(next);
  }

  // Runs once per group the caller hands back.
  $effect(() => {
    const entries = options;
    pendingFocus.settle((request) => holds(entries, request), moveFocus);
  });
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
      onTint={hasAlternatives}
      onAdd={selectKind}
    />
  </div>
{/snippet}

<!-- An All-of option at `index`: the caller's box over a recipe-form group, else the chip. -->
{#snippet allOf(option, index)}
  {#if boxed}{@render allOfBoxed(option, index)}{:else}{@render allOfChip(option, index)}{/if}
{/snippet}

<!-- The interim read-only All-of, an option node so focus can address it, removable and no more. -->
{#snippet allOfChip(option, index)}
  {@const name = allOfName(option)}
  <div class="manager-recipe-all-of-member" data-recipe-option>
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
  </div>
{/snippet}

<!-- The caller's box, its rows offering the part kinds and neither convert control. -->
{#snippet allOfBoxed(option, index)}
  {#snippet partRow(part, partIndex, empty, captionId)}
    {#snippet partControls()}
      {@render subjectControls(part, (next) => onChange(withPartAt(group, index, partIndex, next)))}
    {/snippet}
    <PickerRow
      subjectControls={subjectControls ? partControls : null}
      value={toValue(part)}
      kinds={partKinds}
      {catalogue}
      {readonlyKinds}
      {kindLabels}
      {onCreate}
      {createTemplates}
      invalid={{ name: empty, ariaDescribedBy: captionId }}
      onChange={(value) => onChange(withPartAt(group, index, partIndex, fromValue(part, value)))}
      onRemove={() => removePart(index, partIndex)}
    />
  {/snippet}
  {@const AllOfBox = allOfBox}
  {@const tools = allOfSide === 'tool'}
  <AllOfBox
    parts={option.allOf}
    position={index + 1}
    side={allOfSide}
    label={tools
      ? localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.ToolGroupLabel',
          'Option {n}: all of {count} tools',
          { n: index + 1, count: option.allOf.length }
        )
      : ''}
    adderName={tools
      ? localizeOr(
          'FABRICATE.Admin.Manager.Recipe.AllOf.ToolAdderNamed',
          'Add a tool to option {n}',
          { n: index + 1 }
        )
      : ''}
    hint={localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.Hint', 'needed together')}
    kinds={allowAllOf ? partKinds : []}
    adderLabel={tools
      ? localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.ToolAdder', 'Tool')
      : localizeOr('FABRICATE.Admin.Manager.Recipe.AllOf.Adder', 'Requirement')}
    adderHeading={localizeOr(
      'FABRICATE.Admin.Manager.Recipe.AllOf.AdderHeading',
      'Needed together'
    )}
    validationTarget={group?.id ? `ingredient-group-${group.id}-option-${index + 1}` : undefined}
    row={partRow}
    onAppend={(kind) => append(index, kind)}
    onUngroup={() => ungroup(index)}
    onRemove={() => removeOption(index, true)}
  />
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
    <!-- ANY ONE OF box: an accent-bordered container with a header accent chip and hint. -->
    <div class="manager-recipe-any-one-of-head">
      <Chip tone="accent" density="default" icon="fas fa-code-branch" data-recipe-any-one-of="">
        <span id={pillId}
          >{localizeOr('FABRICATE.Admin.Manager.Recipe.AnyOneOf', 'Any one of')}</span
        >
      </Chip>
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
        {#snippet detailOf()}
          {#if optionDetail}{@render optionDetail(option, index)}{/if}
          {#if memberDetail}{#key index}<div class="manager-recipe-member-detail">
                {@render memberDetail(index)}
              </div>{/key}{/if}
        {/snippet}
        {#snippet controlsOf()}
          {@render subjectControls(option, (next) => updateOption(index, next))}
        {/snippet}
        {#if allOfAt(option)}
          {@render allOf(option, index)}
        {:else}
          <PickerRow
            detail={optionDetail || memberDetail ? detailOf : null}
            subjectControls={subjectControls ? controlsOf : null}
            value={valueOf(option)}
            {kinds}
            {catalogue}
            {readonlyKinds}
            {kindLabels}
            {onCreate}
            {createTemplates}
            allowAllOf={allowAllOf && !mapped}
            allOfKinds={partKinds}
            onSelect={(kind) => convert(index, kind)}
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
        {#snippet detailOf()}
          {#if optionDetail}{@render optionDetail(option, index)}{/if}
          {#if memberDetail}{#key index}<div class="manager-recipe-member-detail">
                {@render memberDetail(index)}
              </div>{/key}{/if}
        {/snippet}
        {#snippet controlsOf()}
          {@render subjectControls(option, (next) => updateOption(index, next))}
        {/snippet}
        {#if allOfAt(option)}
          {@render allOf(option, index)}
        {:else}
          <PickerRow
            detail={optionDetail || memberDetail ? detailOf : null}
            subjectControls={subjectControls ? controlsOf : null}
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
