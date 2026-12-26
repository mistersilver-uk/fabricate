<!-- Svelte 5 runes mode -->
<!--
  One ingredient set in `SetCard`. A recipe is satisfied by ANY one set; a set requires EVERY
  requirement plus its per-set essence amounts. This renders the set name, its requirements, the
  one dashed `Ingredient` adder over the kind menu, and Duplicate and Remove behind the kebab.

  THE ADDER CREATES A KIND AND NOTHING ELSE, appending a row that carries its kind and an empty
  ref for the ROW's own field to name, clear and re-name, and focus moves to that field. It emits
  a shallow-updated copy via `onChange(nextSet)`; new requirements are appended with an eager id,
  their single option id-less for the store to normalize.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  // The adder gates on the unfiltered essence roster, because a system whose essences are all
  // disabled must keep the match type; `ingredientOffer` applies the offer to the rows' catalogue.
  import { ingredientOffer } from '../../../../presenters/ingredientOffer.js';
  import ChoiceGroup from '../../../components/ChoiceGroup.svelte';
  // Drawn by the group's ingredient side, handed in so it stays outside the published closure.
  import ChoiceGroupAllOf from '../../../components/ChoiceGroupAllOf.svelte';
  import KindAdder from '../../../components/KindAdder.svelte';
  import SetCard from '../../../components/SetCard.svelte';
  import { localizeOr } from '../../../util/localizeOr.js';
  import { uniqueRowKeys } from '../../../components/resultRows.js';
  import { newDraftId as newId } from '../../../util/draftId.js';
  import { createPendingFocus } from '../../../util/pendingFocus.js';
  import { announceAfterFocusMove } from '../../../util/announceAfterFocus.js';
  import { emptyIngredientOption } from '../../../components/pickerRowKinds.js';

  let {
    set = {},
    chromeless = false,
    componentOptions = [],
    essenceOptions = [],
    itemTags = [],
    // A tag row's new-tag footer, `onCreate(kind, name)`; absent, as on a Tool's repair set, draws none.
    onCreate = null,
    createTemplates = {},
    tagComponentCounts = null,
    currencyUnits = [],
    // Whether the system's currency feature is enabled. Preset units are seeded even for a
    // disabled system, so the Currency kind gates on this flag and not on unit presence.
    currencyEnabled = true,
    // The display name of an unnamed set, "Set N".
    defaultName = '',
    // Threaded straight through to every choice group: the note beside its `Any one of` pill, and
    // empty everywhere but the Tool repair set.
    anyOneOfHint = '',
    // A snippet `(option, onChange)` drawn beneath each ingredient row, `onChange(nextOption)`
    // replacing that option; `null` draws none.
    optionDetail = null,
    // Forwarded to every choice group: a snippet `(entry, update)` after each row's name field.
    subjectControls = null,
    // Forwarded to every choice group: whether a member offers `and`, and the editor's announcer.
    allowAllOf = false,
    announce = null,
    // The empty set's sentence and the adder's word, for a caller that is not a recipe.
    emptyHint = '',
    adderLabel = '',
    onChange = () => {},
    onRemove = () => {},
    onDuplicate = () => {},
  } = $props();

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // The explicit name or the default when unset, so an unnamed set is not a placeholder.
  const displayName = $derived(set?.name?.trim() ? set.name : defaultName);

  const groups = $derived(Array.isArray(set?.ingredientGroups) ? set.ingredientGroups : []);
  const groupKeys = $derived(uniqueRowKeys(groups));

  const offer = $derived(
    ingredientOffer({
      componentOptions,
      itemTags,
      tagComponentCounts,
      currencyUnits,
      currencyEnabled,
      essenceOptions,
    })
  );
  const kinds = $derived(offer.kinds);

  // The requirement whose control takes focus once the caller hands it back: a new one's name
  // field, or the first row a split All-of left. The next set that does not hold it disarms it, so
  // a refused write never moves focus. Rooted at the card because the groups container does not
  // exist while the set is empty.
  let root = $state(null);
  const pendingFocus = createPendingFocus();
  const NAME_FIELD = '[data-recipe-option-search], [data-recipe-add-tag]';
  const FIRST_CONTROL = 'button:not([disabled]), input:not([disabled])';

  /**
   * Append a requirement of one kind, holding no value. The requirement carries an eager id
   * because the set keys its children by it; the OPTION stays id-less for the store to normalize.
   */
  function addRequirement(kind) {
    const id = newId();
    pendingFocus.arm({ id, selector: NAME_FIELD });
    onChange({
      ...set,
      ingredientGroups: [...groups, { id, options: [emptyIngredientOption(kind)] }],
    });
  }

  $effect(() => {
    const held = groups;
    pendingFocus.settle(
      ({ id }) => held.some((group) => group?.id === id),
      ({ id, selector, message }) =>
        announceAfterFocusMove(
          () => {
            const control = root
              ?.querySelector(`[data-recipe-group-id="${id}"]`)
              ?.querySelector(selector);
            control?.focus();
            return control && control.ownerDocument.activeElement === control ? control : null;
          },
          (focused) => focused && message && announce?.(message)
        )
    );
  });

  const addAnIngredient = $derived(
    adderLabel || localizeOr('FABRICATE.Admin.Manager.Recipe.AddAnIngredient', 'Add an ingredient')
  );

  function setName(name) {
    onChange({ ...set, name });
  }

  const actions = $derived([
    {
      id: 'duplicate',
      label: text('FABRICATE.Admin.Manager.Recipe.DuplicateIngredientSet', 'Duplicate set'),
      icon: 'fas fa-clone',
      hook: 'duplicate-ingredient-set',
    },
    {
      id: 'remove',
      label: text('FABRICATE.Admin.Manager.Recipe.RemoveIngredientSet', 'Remove set'),
      icon: 'fas fa-trash',
      danger: true,
      hook: 'remove-ingredient-set',
    },
  ]);

  // A list is a split All-of's parts, each spliced in as a requirement with an eager id, the first
  // keeping the requirement's name, and focus moves to the first of them.
  function updateGroup(index, nextGroup) {
    const name = groups[index]?.name;
    const next = Array.isArray(nextGroup)
      ? nextGroup.map((option, i) => ({
          id: newId(),
          ...(i === 0 && name ? { name } : {}),
          options: [option],
        }))
      : [nextGroup];
    if (Array.isArray(nextGroup) && next.length > 0) {
      const message = localizeOr(
        'FABRICATE.Admin.Manager.Recipe.AllOf.Split',
        'The {count} requirements now stand on their own.',
        { count: next.length }
      );
      pendingFocus.arm({ id: next[0].id, selector: FIRST_CONTROL, message });
    }
    onChange({
      ...set,
      ingredientGroups: groups.flatMap((group, i) => (i === index ? next : [group])),
    });
  }

  function removeGroup(index) {
    onChange({ ...set, ingredientGroups: groups.filter((_, i) => i !== index) });
  }

  // THE DEDUPE-AND-BUMP IS GONE WITH THE POPOVER THAT NEEDED IT: the adder names no component,
  // so there is nothing to compare and a GM who names one twice gets the Validation tab's
  // `duplicateRequirement` issue — the honest place for a check the adder cannot make.
</script>

<SetCard
  bind:element={root}
  variant={chromeless ? 'bare' : 'default'}
  kicker={localizeOr('FABRICATE.Common.SetCard.Kicker.IngredientSet', 'Ingredient set')}
  name={displayName}
  namePlaceholder={text('FABRICATE.Admin.Manager.Recipe.SetNamePlaceholder', 'Set name')}
  nameProps={{ 'data-recipe-set-field': 'name' }}
  onRename={setName}
  {actions}
  onAction={(id) => {
    if (id === 'duplicate') onDuplicate();
    else if (id === 'remove') onRemove();
  }}
  data-recipe-set
  data-recipe-set-id={set?.id || ''}
>
  {#if groups.length === 0}
    <p class="manager-muted manager-recipe-ingredient-set-empty">
      {emptyHint ||
        text(
          'FABRICATE.Admin.Manager.Recipe.SetEmptyHint',
          'Add a component or a tag requirement this set must satisfy.'
        )}
    </p>
  {:else}
    <!-- Requirements stack with no invented "AND" dividers: the tab intro already says they
         are AND'd. -->
    <div class="manager-recipe-ingredient-set-groups">
      {#each groups as group, index (groupKeys[index])}
        {#snippet detailOf(option, at)}
          {@render optionDetail(option, (next) =>
            updateGroup(index, {
              ...group,
              options: group.options.map((held, i) => (i === at ? next : held)),
            })
          )}
        {/snippet}
        <ChoiceGroup
          {group}
          {offer}
          {onCreate}
          {createTemplates}
          {anyOneOfHint}
          {allowAllOf}
          allOfBox={ChoiceGroupAllOf}
          {announce}
          optionDetail={optionDetail ? detailOf : null}
          {subjectControls}
          onChange={(nextGroup) => updateGroup(index, nextGroup)}
          onRemove={() => removeGroup(index)}
        />
      {/each}
    </div>
  {/if}
  {#snippet adder()}
    <KindAdder
      {kinds}
      label={adderLabel ||
        localizeOr('FABRICATE.Admin.Manager.Recipe.IngredientAdder', 'Ingredient')}
      ariaLabel={addAnIngredient}
      heading={addAnIngredient}
      hook="ingredient"
      triggerHook="ingredient"
      menuClass="manager-recipe-or-menu manager-recipe-ingredient-menu"
      onAdd={addRequirement}
    />
  {/snippet}
</SetCard>
