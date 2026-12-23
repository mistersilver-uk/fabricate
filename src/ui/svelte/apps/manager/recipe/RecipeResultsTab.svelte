<!-- Svelte 5 runes mode -->
<!--
  Results tab. Single-step recipes show the recipe-level result section directly; multi-step
  recipes show the ordered steps as an accordion — WITHOUT drag-reorder, order being set in
  Overview, but WITH the time/currency chips and a delete button in each header, each expanded
  step hosting its own result section scoped via `idPrefix`. Deleting a step here removes the
  whole step, so the parent confirms.

  Each section emits the whole replacement groups array via one `onChange(nextGroups)`; the shell
  maps it to the right scope through `onUpdateResultGroups(stepId, nextGroups)`, `stepId` being
  null for the single-step scope. In an iterative system every scope is an
  `IterativeResultsSection` instead.
-->
<script>
  import { tick } from 'svelte';
  import { localize } from '../../../util/foundryBridge.js';
  import ToggleCard from '../../../components/ToggleCard.svelte';
  import Callout from '../../../components/Callout.svelte';
  import RecipeStepAccordion from './RecipeStepAccordion.svelte';
  import RecipeResultsSection from './RecipeResultsSection.svelte';
  import IterativeResultsSection from './iterative/IterativeResultsSection.svelte';
  import { recipeResultKinds } from '../../../components/resultRows.js';
  import { readsDisclosure } from '../../../../../models/disclosure.js';
  import DisclosureControls from './DisclosureControls.svelte';
  import { componentSubject, withDisclosure } from './disclosureRows.js';

  let {
    // The resolution-mode callout, rendered in this tab's heading block.
    modeCallout = undefined,
    recipe = null,
    // Alchemy Simple two-slot result editor; forwarded to each section.
    alchemySimple = false,
    // Simple resolution mode with the check enabled uses the SAME two-slot editor.
    simpleFailureSlot = false,
    isMultiStep = false,
    // COLLAPSED chain: the parent passes `isMultiStep={false}` AND a single-step projection whose
    // result groups are the FINAL step's, and edits write through to that step. This flag drives
    // only the explanatory note; the surface is the normal single-step one.
    collapsed = false,
    componentOptions = [],
    // What a result row may name besides a component: the world's currency units
    // while the system takes part in currency, and the system's recipes while learning is observable.
    currencyUnits = [],
    currencyEnabled = false,
    recipeOptions = [],
    knowledgeObservable = false,
    // Result routing: the provider, the outcome tiers the policy offers, and every tier the system
    // defines, feed each result set's routing line.
    routingProvider = null,
    outcomeTierOptions = [],
    routedOutcomeTiers = [],
    // `routedMinimum`'s `{ minSuccessOutcomeId, direction }`, so a set card strikes a success tier
    // below the recipe's minimum.
    routedMinimum = {},
    outcomeTiersDefined = false,
    // Threaded on to the section and the single-step group card alike.
    failureResultsAllowed = false,
    // Progressive systems award results in order; forwarded to each result section.
    progressive = false,
    // Deep link from a progressive row's difficulty badge to the component editor.
    onOpenComponent = () => {},
    // The system's vocabularies a progressive stage's complication sentence names.
    macroOptions = [],
    complicationTriggerOptions = [],
    // The two-slot editor's link to the Checks tab, forwarded to every section.
    onOpenChecks = () => {},
    onAssignIngredientSet = () => {},
    onUpdateResultGroups = () => {},
    onDeleteStep = () => {},
    // An iterative recipe's sole step offers no delete: Collapse is the way back to one step.
    soleStepLocked = false,
    // GM policy: may a player reorder this recipe's progressive stages? Default true.
    onToggleAllowPlayerResultReorder = () => {},
    // The iterative route model in an iterative system, else `null`.
    iterative = null,
    // The system's resolution mode, which decides whether a result group's member offers `and`.
    resolutionMode = '',
  } = $props();

  // The polite region a result All-of edit speaks into, after focus has moved; cleared first, so
  // the same sentence twice is two announcements.
  let announcement = $state('');
  const announce = async (message) => {
    announcement = '';
    await tick();
    announcement = message;
  };

  // Default-true: only an explicit `false` turns the switch off, matching the model.
  const allowPlayerResultReorder = $derived(recipe?.allowPlayerResultReorder !== false);

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  const reads = $derived(readsDisclosure(resolutionMode));

  const resultGroups = $derived(Array.isArray(recipe?.resultGroups) ? recipe.resultGroups : []);
  const ingredientSets = $derived(
    Array.isArray(recipe?.ingredientSets) ? recipe.ingredientSets : []
  );
  const steps = $derived(Array.isArray(recipe?.steps) ? recipe.steps : []);
  const resultKinds = $derived(
    recipeResultKinds({
      componentOptions,
      currencyUnits,
      currencyEnabled,
      recipeOptions,
      knowledgeObservable,
    })
  );

  // Per-mode heading and intro, OUTSIDE any card. The progressive heading is "Results", matching
  // the progressive SALVAGE editor: the two are the same surface and must not drift, and the
  // strip above the list is the one place the roll-budget explanation belongs.
  const modeHeading = $derived(
    progressive
      ? {
          title: text('FABRICATE.Admin.Manager.Recipe.ResultsHeadingProgressive', 'Results'),
          intro: text(
            'FABRICATE.Admin.Manager.Recipe.ResultsIntroProgressive',
            'What this recipe produces, awarded in order down the list.'
          ),
        }
      : routingProvider === 'check'
        ? {
            title: text('FABRICATE.Admin.Manager.Recipe.ResultsHeadingCheck', 'Results by outcome'),
            intro: text(
              'FABRICATE.Admin.Manager.Recipe.ResultsIntroCheck',
              'Each result set is produced on a matching crafting-check success tier.'
            ),
          }
        : routingProvider === 'ingredientSet'
          ? {
              title: text(
                'FABRICATE.Admin.Manager.Recipe.ResultsHeadingIngredients',
                'Results by ingredient set'
              ),
              intro: text(
                'FABRICATE.Admin.Manager.Recipe.ResultsIntroIngredients',
                'The ingredient set the crafter uses selects the result set.'
              ),
            }
          : {
              title: text('FABRICATE.Admin.Manager.Recipe.ResultsHeadingSimple', 'Result'),
              intro: text(
                'FABRICATE.Admin.Manager.Recipe.ResultsIntroSimple',
                'One ingredient set produces one result set.'
              ),
            }
  );

  // An iterative system's heading replaces every mode's.
  const iterativeHeading = $derived(
    iterative && {
      title: text('FABRICATE.Admin.Manager.Recipe.Tabs.Results', 'Results'),
      intro: isMultiStep
        ? text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultsIntroMulti',
            'What each step produces. Result sets are checked top to bottom, and the first match is produced. If none match, nothing is produced.'
          )
        : text(
            'FABRICATE.Admin.Manager.Recipe.Iterative.ResultsIntroSingle',
            'What the work produces. Result sets are checked top to bottom, and the first match is produced. If none match, nothing is produced.'
          ),
    }
  );
  const heading = $derived(iterativeHeading || modeHeading);

  function stepResultGroups(step) {
    return Array.isArray(step?.resultGroups) ? step.resultGroups : [];
  }

  function stepIngredientSets(step) {
    return Array.isArray(step?.ingredientSets) ? step.ingredientSets : [];
  }
</script>

{#snippet iterativeScope(groups, stepId, isTerminalStep)}
  <IterativeResultsSection
    resultGroups={groups}
    instances={recipe?.iterative?.counters ?? []}
    {iterative}
    {componentOptions}
    {resultKinds}
    {isTerminalStep}
    idPrefix={stepId ? `step-${stepId}-` : ''}
    propertyMacros={iterative?.propertyMacrosOn?.() === true}
    {text}
    {onOpenComponent}
    onChange={(nextGroups) => onUpdateResultGroups(stepId, nextGroups)}
  />
{/snippet}

{#snippet disclosureOf(entry, update)}
  <DisclosureControls
    hideable
    subject={componentSubject(entry, componentOptions)}
    disclosure={entry?.disclosure ?? null}
    recipeName={recipe?.name ?? ''}
    onChange={(next) => update(withDisclosure(entry, next))}
  />
{/snippet}

<section
  class="manager-recipe-tab manager-recipe-results-tab"
  data-recipe-tab="results"
  aria-label={text('FABRICATE.Admin.Manager.Recipe.Tabs.Results', 'Results')}
>
  <div class="fab-stack" data-gap="3" data-tab-heading>
    <div class="manager-recipe-tab-intro">
      <h2 class="manager-recipe-tab-title">{heading.title}</h2>
      <p class="manager-muted">{heading.intro}</p>
      {#if collapsed}
        <p class="manager-muted" data-recipe-collapsed-results-note>
          {text(
            'FABRICATE.Admin.Manager.Recipe.CollapsedResultsNote',
            'Multi-step recipes are disabled, so this recipe runs as one combined action. You are editing its final results — the output the combined action produces.'
          )}
        </p>
      {/if}
    </div>
    {@render modeCallout?.()}
  </div>

  {#if progressive}
    <ToggleCard
      variant="is-info"
      icon="fas fa-arrow-down-a-z"
      section="allow-player-result-reorder"
      field="allowPlayerResultReorder"
      title={text(
        'FABRICATE.Admin.Manager.Recipe.AllowPlayerResultReorderTitle',
        'Allow player result re-ordering'
      )}
      sub={text(
        'FABRICATE.Admin.Manager.Recipe.AllowPlayerResultReorderSub',
        'Players may set their own stage order for this recipe, which is remembered and used every time they craft it.'
      )}
      toggleLabel={text(
        'FABRICATE.Admin.Manager.Recipe.AllowPlayerResultReorderToggle',
        'Allow player result re-ordering'
      )}
      on={allowPlayerResultReorder}
      onToggle={(next) => onToggleAllowPlayerResultReorder(next)}
    />

    <!-- The strip sits directly above the list it describes, as an info strip precedes its cards:
         it states an invariant — the award mechanic holds whatever the toggle says — where the card
         above states a conditional. Neutral, because the info tint is reserved for live state. -->
    <Callout
      tone="neutral"
      icon="fas fa-dice-d20"
      text={text(
        'FABRICATE.Admin.Manager.Recipe.ResultsProgressiveInfo',
        'Roll budget flows down the list · each stage consumes its difficulty before the next is produced, so no stage offers a choice of reward'
      )}
      data-recipe-info-strip
    />
  {/if}

  {#if isMultiStep}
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
        {#snippet body(step, index)}
          {#if iterative}
            {@render iterativeScope(stepResultGroups(step), step.id, index === steps.length - 1)}
          {:else}
            <RecipeResultsSection
              idPrefix={`step-${step.id}-`}
              resultGroups={stepResultGroups(step)}
              {alchemySimple}
              {componentOptions}
              surface="recipe"
              {resultKinds}
              {resolutionMode}
              subjectControls={reads ? disclosureOf : null}
              {announce}
              {routingProvider}
              {progressive}
              isTerminalStep={index === steps.length - 1}
              {onOpenComponent}
              {onOpenChecks}
              {macroOptions}
              {complicationTriggerOptions}
              ingredientSets={stepIngredientSets(step)}
              {outcomeTierOptions}
              {routedOutcomeTiers}
              {routedMinimum}
              {outcomeTiersDefined}
              {failureResultsAllowed}
              onAssignIngredientSet={(groupId, setId, assigned) =>
                onAssignIngredientSet(step.id, groupId, setId, assigned)}
              onChange={(nextGroups) => onUpdateResultGroups(step.id, nextGroups)}
            />
          {/if}
        {/snippet}
      </RecipeStepAccordion>
    {/if}
  {:else if iterative}
    {@render iterativeScope(resultGroups, null, true)}
  {:else}
    <RecipeResultsSection
      {resultGroups}
      alchemySimple={alchemySimple || simpleFailureSlot}
      {componentOptions}
      surface="recipe"
      {resultKinds}
      {resolutionMode}
      subjectControls={reads ? disclosureOf : null}
      {announce}
      {routingProvider}
      {progressive}
      {onOpenComponent}
      {onOpenChecks}
      {macroOptions}
      {complicationTriggerOptions}
      {ingredientSets}
      {outcomeTierOptions}
      {routedOutcomeTiers}
      {routedMinimum}
      {outcomeTiersDefined}
      {failureResultsAllowed}
      onAssignIngredientSet={(groupId, setId, assigned) =>
        onAssignIngredientSet(null, groupId, setId, assigned)}
      onChange={(nextGroups) => onUpdateResultGroups(null, nextGroups)}
    />
  {/if}
  <p class="visually-hidden" aria-live="polite" data-recipe-results-announcer>
    {announcement}
  </p>
</section>
