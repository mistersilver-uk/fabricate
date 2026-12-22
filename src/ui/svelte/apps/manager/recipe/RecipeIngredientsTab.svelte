<!-- Svelte 5 runes mode -->
<!--
  Ingredients tab. Single-step recipes show the recipe-level ingredient section
  directly; multi-step recipes show the ordered steps as an always-open step list
  (shared with Overview, Results, and Tools) — WITHOUT drag-reorder (order is set
  in Overview) but WITH the time/currency chips and a delete button in each header,
  each step hosting its own ingredient section (scoped via `idPrefix`). Deleting a
  step here removes the whole step (its results and tools too), so the parent
  confirms.

  Each ingredient section emits the whole replacement sets array via a single
  `onChange(nextSets)`; the shell maps it to the right scope patch (recipe vs.
  step) through `onUpdateIngredientSets(stepId, nextSets)`. `stepId` is null for
  the single-step (recipe) scope.
-->
<script>
  import { tick } from 'svelte';
  import { localize, notifyError } from '../../../util/foundryBridge.js';
  import { withRefusalNotice } from './createEntrySeam.js';
  import Kicker from '../../../components/Kicker.svelte';
  import RecipeStepAccordion from './RecipeStepAccordion.svelte';
  import RecipeIngredientsSection from './RecipeIngredientsSection.svelte';
  import IngredientStartRules from './iterative/IngredientStartRules.svelte';
  import { countComponentsByTag } from '../../../../model/vocabularyUsage.js';
  import { ingredientStartRulesContext } from '../component/startRuleEdits.js';
  import { readsDisclosure } from '../../../../../models/disclosure.js';
  import DisclosureControls from './DisclosureControls.svelte';
  import { componentSubject, withDisclosure } from './disclosureRows.js';

  let {
    // The resolution-mode callout, rendered in this tab's heading block.
    modeCallout = undefined,
    recipe = null,
    isMultiStep = false,
    // Collapsed chain: the system's multi-step feature is off but the
    // recipe still carries authored steps. Step-level ingredient authoring is gated
    // read-only; the note points the GM back to the feature toggle. The step data is
    // preserved and restored on re-enable.
    collapsed = false,
    currencyUnits = [],
    // Gates the kind menu's Currency entry (and read-only rendering of existing currency
    // requirements) on the system's currency feature being enabled, not merely on unit
    // presence. Forwarded to every section, or it silently drops to its default.
    currencyEnabled = true,
    componentOptions = [],
    essenceOptions = [],
    itemTags = [],
    // Creates the entry a footer names, `onCreate(kind, name)`; `createTemplates` is its text per kind.
    onCreate = null,
    createTemplates = {},
    // The system's `{ id, tags }` components, which the tag adder counts each tag over.
    componentTagOptions = [],
    // Whether the system mode allows more than one ingredient set. Forwarded to each
    // section to gate the "Add ingredient set" promotion affordance.
    canAddSet = false,
    // Drives the mode-adaptive heading + intro: 'ingredientSet' routing reads
    // as "Ingredient sets", everything else as "Ingredients".
    routingProvider = null,
    onUpdateIngredientSets = () => {},
    onDeleteStep = () => {},
    // An iterative recipe's sole step offers no delete: Collapse is the way back to one step.
    soleStepLocked = false,
    // The iterative route model in an iterative system, else `null`: the rows' Starting counters.
    iterative = null,
    // The system's resolution mode, which decides whether a member row offers `and`.
    resolutionMode = '',
  } = $props();

  // The polite region an All-of edit speaks into, after focus has moved. It is cleared first, so
  // the same sentence twice is two changes the region announces, not one silent reassignment.
  let announcement = $state('');
  const announce = async (message) => {
    announcement = '';
    await tick();
    announcement = message;
  };

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // A refused create is said once, by the tab that owns the notice voice, then thrown on.
  const create = $derived(
    withRefusalNotice(onCreate, () =>
      notifyError(
        text(
          'FABRICATE.Admin.Manager.TagsCategories.TagAddFailedFeedback',
          'Tag could not be added.'
        )
      )
    )
  );

  const ingredientSets = $derived(
    Array.isArray(recipe?.ingredientSets) ? recipe.ingredientSets : []
  );
  const steps = $derived(Array.isArray(recipe?.steps) ? recipe.steps : []);
  const tagComponentCounts = $derived(countComponentsByTag(componentTagOptions));
  const startRules = $derived(ingredientStartRulesContext(iterative, recipe, componentOptions));
  const reads = $derived(readsDisclosure(resolutionMode));

  // Per-mode heading + intro outside any card, mirroring the Results tab.
  const heading = $derived(
    isMultiStep
      ? {
          title: text(
            'FABRICATE.Admin.Manager.Recipe.IngredientsHeadingMultiStep',
            'Steps & ingredients'
          ),
          intro: text(
            'FABRICATE.Admin.Manager.Recipe.IngredientsIntroMultiStep',
            'Ordered steps craft in sequence, each with its own ingredients and essences. Durations are set on the Overview tab.'
          ),
        }
      : routingProvider === 'ingredientSet'
        ? {
            title: text('FABRICATE.Admin.Manager.Recipe.IngredientsHeadingSets', 'Ingredient sets'),
            intro: text(
              'FABRICATE.Admin.Manager.Recipe.IngredientsIntroSets',
              'Each set is a full list of components (AND). The crafter satisfies any one set (OR); the set used selects the result on the Results tab.'
            ),
          }
        : {
            title: text('FABRICATE.Admin.Manager.Recipe.IngredientsHeadingFlat', 'Ingredients'),
            intro: text(
              'FABRICATE.Admin.Manager.Recipe.IngredientsIntroFlat',
              'Everything the crafter must provide. A set is satisfied when every requirement in it is met (AND).'
            ),
          }
  );

  function stepIngredientSets(step) {
    return Array.isArray(step?.ingredientSets) ? step.ingredientSets : [];
  }
</script>

{#snippet startRulesOf(option, onChange)}
  <IngredientStartRules {option} context={startRules} {text} {onChange} />
{/snippet}

{#snippet disclosureOf(entry, update)}
  <DisclosureControls
    subject={componentSubject(entry, componentOptions)}
    disclosure={entry?.disclosure ?? null}
    recipeName={recipe?.name ?? ''}
    onChange={(next) => update(withDisclosure(entry, next))}
  />
{/snippet}

<section
  class="manager-recipe-tab manager-recipe-ingredients-tab"
  data-recipe-tab="ingredients"
  aria-label={text('FABRICATE.Admin.Manager.Recipe.Tabs.Ingredients', 'Ingredients')}
>
  <div class="fab-stack" data-gap="3" data-tab-heading>
    <div class="manager-recipe-tab-intro">
      <h2 class="manager-recipe-tab-title">{heading.title}</h2>
      <p class="manager-muted">{heading.intro}</p>
      {#if collapsed}
        <p class="manager-muted" data-recipe-collapsed-note>
          {text(
            'FABRICATE.Admin.Manager.Recipe.CollapsedStepsNote',
            'This recipe keeps its steps but runs as one combined action while multi-step recipes are disabled for this system. Turn multi-step recipes back on to edit steps.'
          )}
        </p>
      {/if}
    </div>
    {@render modeCallout?.()}
  </div>

  <!-- A collapsed chain authors nothing here; the heading block's note says why. -->
  {#if isMultiStep && !collapsed}
    {#if steps.length === 0}
      <p class="manager-muted">
        {text(
          'FABRICATE.Admin.Manager.Recipe.NoStepsHint',
          'Use Add step in Overview to configure this section.'
        )}
      </p>
    {:else}
      <RecipeStepAccordion
        {steps}
        alwaysOpen
        {onDeleteStep}
        removable={!soleStepLocked || steps.length > 1}
      >
        {#snippet body(step)}
          <Kicker data-recipe-ingredients-heading="">
            {text('FABRICATE.Admin.Manager.Recipe.IngredientsKicker', 'Ingredients')}
          </Kicker>
          <RecipeIngredientsSection
            idPrefix={`step-${step.id}-`}
            ingredientSets={stepIngredientSets(step)}
            {canAddSet}
            {componentOptions}
            {essenceOptions}
            {itemTags}
            onCreate={create}
            {createTemplates}
            {tagComponentCounts}
            {currencyUnits}
            {currencyEnabled}
            {resolutionMode}
            {announce}
            optionDetail={startRules ? startRulesOf : null}
            subjectControls={reads ? disclosureOf : null}
            onChange={(nextSets) => onUpdateIngredientSets(step.id, nextSets)}
          />
        {/snippet}
      </RecipeStepAccordion>
    {/if}
  {:else if !collapsed}
    <RecipeIngredientsSection
      {ingredientSets}
      {canAddSet}
      {componentOptions}
      {essenceOptions}
      {itemTags}
      onCreate={create}
      {createTemplates}
      {tagComponentCounts}
      {currencyUnits}
      {currencyEnabled}
      {resolutionMode}
      {announce}
      optionDetail={startRules ? startRulesOf : null}
      subjectControls={reads ? disclosureOf : null}
      onChange={(nextSets) => onUpdateIngredientSets(null, nextSets)}
    />
  {/if}
  <p class="visually-hidden" aria-live="polite" data-recipe-ingredients-announcer>
    {announcement}
  </p>
</section>
