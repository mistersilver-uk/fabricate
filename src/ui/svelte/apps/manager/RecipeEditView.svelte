<!--
  Recipe editor shell: a tab strip (Overview / Ingredients / Results / Tools / Access* / Books &
  Scrolls* / Validation) with the card contents in the relevant tab; the two starred tabs are
  mode-conditional and `RecipeEditorTabs` owns the gate (issue 676).

  Invariants:
  - The editor has NO right rail (issue 676): `recipe-edit` is in the two-column override list in
    `styles/fabricate.css`, so the tab panel takes the 300px back.
  - The shell is fully CONTROLLED: the root holds the draft and passes it as `recipe`, inputs emit
    `onUpdateRecipe({ … })`, `onToggleEnabled()` persists immediately, and the header Save lives in
    the shared header and calls the root's handler directly.
  - EVERY TAB PROP MUST ALSO BE FORWARDED HERE, or the control silently takes its default.
-->
<script>
  import { onDestroy } from 'svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import Notice from '../../components/Notice.svelte';
  import { localize } from '../../util/foundryBridge.js';
  import { DEFAULT_RECIPE_IMAGE } from '../../util/recipeImageIcons.js';
  import RecipeEditorTabs from './recipe/RecipeEditorTabs.svelte';
  import RecipeModeCallout from './recipe/RecipeModeCallout.svelte';
  import RecipeOverviewTab from './recipe/RecipeOverviewTab.svelte';
  import RecipeIngredientsTab from './recipe/RecipeIngredientsTab.svelte';
  import RecipeResultsTab from './recipe/RecipeResultsTab.svelte';
  import RecipeToolsTab from './recipe/RecipeToolsTab.svelte';
  import RecipeAccessTab from './recipe/RecipeAccessTab.svelte';
  import RecipeBooksScrollsTab from './recipe/RecipeBooksScrollsTab.svelte';
  import RecipeValidationTab from './recipe/RecipeValidationTab.svelte';
  import IterativeMidRunBanner from './recipe/iterative/IterativeMidRunBanner.svelte';
  import IterativePreviewTab from './recipe/iterative/preview/IterativePreviewTab.svelte';
  import { createPreviewController } from './recipe/iterative/preview/previewController.svelte.js';
  import { RECIPE_ISSUE_TABS, recipeTabIds, statesRunCount } from './recipe/recipeEditTabs.js';
  import { resultsProjection, scopeWrites } from './recipe/recipeRoutingEdits.js';
  import { routedMinimum } from './recipe/recipeRoutingModel.js';
  import { recipeTabCounts } from './recipe/recipeTabCounts.js';
  import {
    blocksEnable,
    countRecipeReadiness,
    evaluateRecipeReadiness,
  } from './recipe/recipeReadiness.js';
  import { focusValidationTarget } from './validationFocus.js';
  import { announceValidationOutcome } from './validationAnnouncement.js';
  import { arrayOrEmpty } from '../../../../utils/scalars.js';

  let {
    recipe = null,
    // Whether the mode allows more than one ingredient set: the single-set view's promotion (643).
    canAddSet = false,
    // The two-slot result editor: alchemy Simple (issue 554), and simple with the check on (643).
    alchemySimple = false,
    simpleFailureSlot = false,
    saving = false,
    saveFailed = false,
    onPickImagePath = null,
    currencyUnits = [],
    // Whether currency is ENABLED, not merely seeded with units; true keeps a units-only caller.
    currencyEnabled = true,
    // The system's unfiltered recipes, which a knowledge result teaches and readiness resolves.
    recipeOptions = [],
    knowledgeObservable = false,
    // Whether time requirements are ENABLED (issue 714); true keeps an omitting caller authoring.
    timeRequirementsEnabled = true,
    toolsLibrary = [],
    componentOptions = [],
    componentTagOptions = [],
    essenceOptions = [],
    itemTags = [],
    // Adds a tag to the system's vocabulary from an ingredient tag row's catalogue footer.
    onCreateTag = null,
    checkTierOptions = [],
    checkEvaluation = null,
    minSuccessTierOptions = [],
    // Per-recipe crafting-check modifier selection (issue 770, reshaped by issue 1055).
    craftingModifierOptions = [],
    // The SYSTEM's combination rule. Not a "default": a recipe cannot override it, and only
    // `bySubject` gives the recipe anything to author at all.
    craftingModifierPolicy = 'addAll',
    craftingModifierDefaultIds = [],
    // The system's pick cap (issue 1055): `null` is "unlimited", so no numeric default caps one.
    craftingModifierMaxPicks = null,
    craftingModifierInertCause = '',
    onOpenChecks = () => {},
    // Category lives on the Overview tab.
    categories = [],
    onSetCategory = () => {},
    // Result routing: the mode, the tiers the policy offers, and `routedCheckFacts`' every tier the
    // system defines, the check's evaluation and its fixed gaps.
    routingProvider = null,
    routedOutcomeTierOptions = [],
    routedCheck = {},
    // The failure-result policy permits results on a failed check (issue 1098): the tiers above are
    // then UNFILTERED, and the policy is named as a remedy.
    routedFailureResultsAllowed = false,
    // Alchemy enable-blocker inputs (issue 549), for the Validation tab and the toggle gate.
    alchemy = null,
    signatureConflicts = [],
    // Progressive systems award results in order, so only there the result rows reorder.
    progressive = false,
    // `component.difficulty` is consumed by recipes, salvage, gathering AND system validation, so
    // a progressive result row deep-links to the component editor rather than stepping it here.
    onOpenComponent = () => {},
    macroOptions = [],
    complicationTriggerOptions = [],
    // The system's resolution mode. Never per-recipe: the mode callout reports it on the tabs it
    // shapes and routes to Crafting Settings, which is the only place it can change.
    resolutionMode = 'simple',
    // The craftingEffect matrix row gating the Access and Books & Scrolls tabs (676); not `effect`.
    visibilityEffect = { showAccess: false, showBooksScrolls: true },
    // Access tab inputs: rows the store RESOLVED over EVERY world actor, never ids.
    accessPlayers = [],
    accessCharacters = [],
    // Books & Scrolls tab inputs (the recipe-item definition library + the unlink).
    recipeItemDefinitions = [],
    onRemoveRecipeItem = () => {},
    onOpenItem = () => {},
    onOpenAccess = () => {},
    onOpenBooksScrolls = () => {},
    // Step mode, rehomed to the Overview tab from the deleted context rail (issue 676).
    multiStepEnabled = false,
    onEnterMultiStep = () => {},
    onRevertToSingleStep = () => {},
    onOpenCraftingSettings = () => {},
    onUpdateRecipe = () => {},
    onToggleEnabled = () => {},
    onToggleLocked = () => {},
    onAddStep = () => {},
    onReorderSteps = () => {},
    onUpdateStep = () => {},
    onDeleteStep = () => {},
    // The iterative route model in an iterative system, else `null`: Overview reads its library.
    iterative = null,
    // One Preview controller per editor, so a dry run survives tab switches.
    previewController = createPreviewController(),
  } = $props();
  onDestroy(() => previewController.dispose());

  // Current single-step requirement scopes default to empty arrays so an unconfigured recipe still
  // renders the empty-state sections.
  const ingredientSets = $derived(arrayOrEmpty(recipe?.ingredientSets));
  const toolIds = $derived(Array.isArray(recipe?.toolIds) ? recipe.toolIds : []);
  const steps = $derived(Array.isArray(recipe?.steps) ? recipe.steps : []);

  // Identity reads straight from the controlled draft.
  const name = $derived(recipe?.name || '');
  const description = $derived(recipe?.description || '');
  const img = $derived(recipe?.img || '');
  const enabled = $derived(recipe?.enabled !== false);
  const locked = $derived(recipe?.locked === true);

  // A recipe is multi-step when it carries an explicit steps array; per-step groupings replace the
  // recipe-level sections in that mode.
  const isMultiStep = $derived(steps.length >= 1);

  // COLLAPSED chain (issue 710): a recipe still carrying authored steps while multi-step is OFF.
  // They are preserved and restored on re-enable, and meanwhile the editor presents the recipe as
  // single-step over the FINAL step's results. Never under `iterative`, which keeps its steps.
  const collapsed = $derived(!multiStepEnabled && steps.length > 1 && !iterative);
  const soleStepLocked = $derived(Boolean(iterative));
  const finalStep = $derived(collapsed ? steps[steps.length - 1] : null);

  // The recipe view the Results tab edits while collapsed. Writes route back to the final step.
  const resultsRecipe = $derived(resultsProjection(recipe, finalStep));

  function stepById(stepId) {
    return steps.find((step) => step.id === stepId) || null;
  }
  const stepToolIds = (step) => arrayOrEmpty(step?.toolIds);

  // The scope writers every tab shares: a null stepId patches the recipe, and a collapsed chain's
  // groups and set routing write through to its final step (issue 710).
  const writes = $derived(
    scopeWrites({ ingredientSets, steps, finalStep, onUpdateRecipe, onUpdateStep })
  );
  const { tiers: routedOutcomeTiers = [], evaluation: routedEvaluation = null } = $derived(
    routedCheck ?? {}
  );
  const minimum = $derived(
    routedMinimum({
      resolutionMode,
      minSuccessOutcomeId: recipe?.minSuccessOutcomeId,
      evaluation: routedEvaluation,
    })
  );
  const routing = $derived({
    provider: routingProvider,
    tiers: routedOutcomeTierOptions,
    rankedTiers: routedOutcomeTiers,
    minimum,
    gaps: routedCheck?.gaps ?? [],
    componentOptions,
    writes,
  });

  // GM policy toggle (issue 651). Stages through the draft like every other authoring edit rather
  // than persisting immediately the way `onToggleEnabled` does.
  function toggleAllowPlayerResultReorder(next) {
    onUpdateRecipe({ allowPlayerResultReorder: next === true });
  }
  function addTool(toolId) {
    if (!toolId || toolIds.includes(toolId)) return;
    onUpdateRecipe({ toolIds: [...toolIds, toolId] });
  }
  function removeTool(toolId) {
    onUpdateRecipe({ toolIds: toolIds.filter((id) => id !== toolId) });
  }
  function addStepTool(stepId, toolId) {
    const step = stepById(stepId);
    if (!step || !toolId || stepToolIds(step).includes(toolId)) return;
    onUpdateStep(stepId, { toolIds: [...stepToolIds(step), toolId] });
  }
  function removeStepTool(stepId, toolId) {
    const step = stepById(stepId);
    if (!step) return;
    onUpdateStep(stepId, { toolIds: stepToolIds(step).filter((id) => id !== toolId) });
  }

  function updateIngredientSetTools(stepId, setId, update) {
    const scope = stepId == null ? recipe : stepById(stepId);
    const sets = Array.isArray(scope?.ingredientSets) ? scope.ingredientSets : [];
    if (!sets.some((set) => set.id === setId)) return;
    const ingredientSets = sets.map((set) => {
      if (set.id !== setId) return set;
      const ids = Array.isArray(set.toolIds) ? set.toolIds : [];
      return { ...set, toolIds: update(ids) };
    });
    if (stepId == null) onUpdateRecipe({ ingredientSets });
    else onUpdateStep(stepId, { ingredientSets });
  }

  function addIngredientSetTool(stepId, setId, toolId) {
    if (!toolId) return;
    updateIngredientSetTools(stepId, setId, (ids) =>
      ids.includes(toolId) ? ids : [...ids, toolId]
    );
  }

  function removeIngredientSetTool(stepId, setId, toolId) {
    updateIngredientSetTools(stepId, setId, (ids) => ids.filter((id) => id !== toolId));
  }

  // Deleting a step removes its ingredients, results and tools; the root words the confirm.
  function deleteStepFrom(context) {
    return (stepId) => onDeleteStep(stepId, context);
  }

  let activeTab = $state('overview');
  let lastRecipeId = $state(null);
  // The recipe's workpieces in progress, stated on every tab but Preview and Validation.
  const runCount = $derived(
    iterative && statesRunCount(activeTab) ? iterative.activeRunCount(recipe?.id) : 0
  );

  // Validation badges, read straight off the draft, which is the single source of truth.
  const iterativeReadiness = $derived(iterative ? iterative.recipeReadinessInput(recipe) : null);
  const readiness = $derived(
    evaluateRecipeReadiness(
      { ...(recipe || {}) },
      {
        systemComponents: componentTagOptions,
        systemRecipes: recipeOptions,
        routingProvider,
        routedOutcomeTierOptions,
        alchemy,
        signatureConflicts,
        progressive,
        iterative: iterativeReadiness,
      }
    )
  );
  // The badge is the Validation tab's own counts through the shared tally (issue 1517).
  const validationCounts = $derived(countRecipeReadiness(readiness));
  const errorCount = $derived(validationCounts.blocking);
  const warningCount = $derived(validationCounts.warnings);

  const tabCounts = $derived(recipeTabCounts(recipe, steps));
  // While the recipe is OFF, an enable-blocking issue disables the toggle so the GM cannot trigger
  // the hard activation failure (issue 549); disabling stays free. NOT the activation gate
  // `canActivateRecipe` (issue 1018): the two are INCOMPARABLE in both directions, and DOMAIN.md
  // carries the ledger row.
  const enableToggleBlocked = $derived(!enabled && blocksEnable(readiness.issues));
  const badges = $derived({
    ingredients: { vehicle: 'count', label: tabCounts.ingredients },
    results: { vehicle: 'count', label: tabCounts.results },
    tools: { vehicle: 'count', label: tabCounts.tools },
    validation: [
      ...(errorCount > 0 ? [{ label: String(errorCount), tone: 'danger' }] : []),
      ...(warningCount > 0 ? [{ label: String(warningCount), tone: 'warning' }] : []),
    ],
  });

  // Reset the active tab to Overview whenever a different recipe is loaded.
  $effect(() => {
    const nextRecipeId = recipe?.id || '__none__';
    if (nextRecipeId === lastRecipeId) return;
    activeTab = 'overview';
    lastRecipeId = nextRecipeId;
  });

  function text(key, fallback) {
    const translated = localize(key);
    return translated && translated !== key ? translated : fallback;
  }

  // Always editable: `recipeIds[]` is many-to-many, so this mirrors no single linked item.
  async function chooseImage() {
    if (typeof onPickImagePath !== 'function') return;
    const value = await onPickImagePath(img || DEFAULT_RECIPE_IMAGE);
    if (value) onUpdateRecipe({ img: value });
  }

  // The ids the tab strip draws, so a deep-link can never select a tab this system lacks.
  const TAB_IDS = $derived(recipeTabIds(visibilityEffect, { preview: Boolean(iterative) }));

  // A mode change can retire the tab the GM is standing on, leaving a tabpanel whose
  // `aria-labelledby` points at a button that no longer exists.
  $effect(() => {
    if (!TAB_IDS.includes(activeTab)) activeTab = 'overview';
  });

  // The editor's own root, so `focusValidationTarget` resolves a `data-validation-target`
  // inside THIS editor rather than anywhere in the manager window.
  let editorRoot = $state(null);

  // WHAT THE LIVE REGION SAYS: the ACTION'S OUTCOME rather than a count, which a row action does
  // not move.
  let issueAnnouncement = $state('');

  // The destination TAB PANEL and the focus fallback for a route-only row (issue 1517), outside
  // the tab chain so the reference survives the route change.
  let tabPanel = $state(null);

  // Deep-link from a validation issue: switch tab, THEN move focus. THE ORDER IS THE MECHANISM —
  // the route is set synchronously and FIRST, so the destination panel exists by the time the focus
  // helper's `queueMicrotask` runs, and everything after that is `validationAnnouncement.js`'s.
  function selectIssue(targetTab, focusTarget) {
    const route = Object.hasOwn(RECIPE_ISSUE_TABS, targetTab) ? targetTab : null;
    if (route) activeTab = route;
    announceValidationOutcome({
      root: editorRoot,
      routeLabel: route
        ? text(RECIPE_ISSUE_TABS[route].key, RECIPE_ISSUE_TABS[route].fallback)
        : '',
      focus: () => focusValidationTarget(editorRoot, focusTarget),
      fallbackPanel: tabPanel,
      announce: (sentence) => {
        issueAnnouncement = sentence;
      },
    });
  }
</script>

{#snippet modeCallout()}
  <RecipeModeCallout mode={resolutionMode} {text} {onOpenCraftingSettings} />
{/snippet}

<main
  class="manager-main manager-recipe-edit-main"
  aria-label={text('FABRICATE.Admin.Manager.Recipe.EditTitle', 'Edit recipe')}
  bind:this={editorRoot}
>
  <!--
    THE ROW ACTION'S LIVE REGION, hosted here rather than in the validation surface (issue 1517):
    activating a row action unmounts that whole panel in the same update that was supposed to
    announce, so the element carrying `aria-live` is ALWAYS in the DOM, outside both guards, with
    its own `{#if}` inside it. It carries NO `manager-recipe-*` class on purpose: that is a pinned
    family with an explicit anchors list, and a natural name here would change its census.
  -->
  <div class="visually-hidden" role="status" aria-live="polite" data-recipe-issue-announcement>
    {#if issueAnnouncement}{issueAnnouncement}{/if}
  </div>
  {#if recipe}
    <div class="fab-stack" data-gap="3" data-recipe-editor>
      <RecipeEditorTabs
        {activeTab}
        {badges}
        {visibilityEffect}
        preview={Boolean(iterative)}
        onSelect={(tab) => {
          activeTab = tab;
        }}
      />

      <!-- The blocking notice's page position, outside the scroller so a failed save stays in view
           on every tab, inset as the panel insets its cards. -->
      {#if saveFailed || runCount > 0}
        <div class="manager-editor-notice-position fab-stack" data-notice-position="page">
          {#if saveFailed}
            <Notice
              blocking
              tone="danger"
              title={text('FABRICATE.Admin.Manager.Recipe.SaveFailed', 'Save failed')}
              detail={text(
                'FABRICATE.Admin.Manager.Recipe.SaveFailedDetail',
                'Nothing was saved. Try again, or refresh the manager if it keeps failing.'
              )}
            />
          {/if}
          {#if runCount > 0}
            <IterativeMidRunBanner count={runCount} recipeName={name} {text} />
          {/if}
        </div>
      {/if}

      <!-- `tabindex="-1"` and `data-keyboard-focus="true"` are the ROUTE-ONLY row's focus
           destination (issue 1517), since `<body>` is where every Foundry keybinding is live. `-1`,
           not `0`: a programmatic destination, not a tab stop. -->
      <div
        class="manager-editor-tab-panel"
        role="tabpanel"
        id={`recipe-panel-${activeTab}`}
        aria-labelledby={`recipe-tab-${activeTab}`}
        tabindex="-1"
        data-keyboard-focus="true"
        bind:this={tabPanel}
      >
        {#if activeTab === 'overview'}
          <RecipeOverviewTab
            {modeCallout}
            {recipe}
            {iterative}
            {name}
            {description}
            {img}
            {enabled}
            {saving}
            {onPickImagePath}
            onNameInput={(value) => onUpdateRecipe({ name: value })}
            onDescriptionInput={(value) => onUpdateRecipe({ description: value })}
            {onToggleEnabled}
            {enableToggleBlocked}
            onChooseImage={chooseImage}
            {isMultiStep}
            {categories}
            {onSetCategory}
            {checkTierOptions}
            {checkEvaluation}
            {minSuccessTierOptions}
            {craftingModifierOptions}
            {craftingModifierPolicy}
            {craftingModifierDefaultIds}
            {craftingModifierMaxPicks}
            {craftingModifierInertCause}
            {onOpenChecks}
            {routing}
            {locked}
            {onToggleLocked}
            {multiStepEnabled}
            {collapsed}
            {onEnterMultiStep}
            {onRevertToSingleStep}
            {timeRequirementsEnabled}
            {onUpdateRecipe}
            {onAddStep}
            {onReorderSteps}
            {onUpdateStep}
            onDeleteStep={deleteStepFrom('overview')}
            {soleStepLocked}
            {onOpenCraftingSettings}
          />
        {:else if activeTab === 'ingredients'}
          <RecipeIngredientsTab
            {modeCallout}
            {recipe}
            {canAddSet}
            {isMultiStep}
            {collapsed}
            {currencyUnits}
            {currencyEnabled}
            {componentOptions}
            {essenceOptions}
            {itemTags}
            {onCreateTag}
            {componentTagOptions}
            {routingProvider}
            onUpdateIngredientSets={writes.sets}
            onDeleteStep={deleteStepFrom('ingredients')}
            {soleStepLocked}
          />
        {:else if activeTab === 'results'}
          <RecipeResultsTab
            {modeCallout}
            recipe={resultsRecipe}
            {iterative}
            {alchemySimple}
            {simpleFailureSlot}
            isMultiStep={collapsed ? false : isMultiStep}
            {collapsed}
            {componentOptions}
            {currencyUnits}
            {currencyEnabled}
            {recipeOptions}
            {knowledgeObservable}
            {routingProvider}
            {progressive}
            {onOpenComponent}
            {onOpenChecks}
            {macroOptions}
            {complicationTriggerOptions}
            outcomeTierOptions={routedOutcomeTierOptions}
            {routedOutcomeTiers}
            routedMinimum={minimum}
            outcomeTiersDefined={routedOutcomeTiers.length > 0}
            failureResultsAllowed={routedFailureResultsAllowed}
            onAssignIngredientSet={writes.assignSet}
            onUpdateResultGroups={writes.groups}
            onDeleteStep={deleteStepFrom('results')}
            {soleStepLocked}
            onToggleAllowPlayerResultReorder={toggleAllowPlayerResultReorder}
          />
        {:else if activeTab === 'tools'}
          <RecipeToolsTab
            {modeCallout}
            {recipe}
            {isMultiStep}
            {collapsed}
            {toolIds}
            {toolsLibrary}
            {routingProvider}
            onUpdateIngredientSets={writes.sets}
            onAddTool={addTool}
            onRemoveTool={removeTool}
            onAddStepTool={addStepTool}
            onRemoveStepTool={removeStepTool}
            onAddIngredientSetTool={addIngredientSetTool}
            onRemoveIngredientSetTool={removeIngredientSetTool}
            onDeleteStep={deleteStepFrom('tools')}
            {soleStepLocked}
          />
        {:else if activeTab === 'access'}
          <RecipeAccessTab {accessPlayers} {accessCharacters} {onOpenAccess} />
        {:else if activeTab === 'books-scrolls'}
          <RecipeBooksScrollsTab
            {recipe}
            {recipeItemDefinitions}
            {onRemoveRecipeItem}
            {onOpenItem}
            {onOpenBooksScrolls}
          />
        {:else if activeTab === 'preview'}
          <IterativePreviewTab
            {recipe}
            {iterative}
            controller={previewController}
            {componentOptions}
            {currencyUnits}
            {recipeOptions}
            {text}
          />
        {:else if activeTab === 'validation'}
          <RecipeValidationTab
            {recipe}
            {componentTagOptions}
            {routingProvider}
            {routedOutcomeTierOptions}
            {alchemy}
            {signatureConflicts}
            {progressive}
            {iterativeReadiness}
            systemRecipes={recipeOptions}
            onSelectIssue={selectIssue}
          />
        {/if}
      </div>
    </div>
  {:else}
    <EmptyState
      icon="fas fa-scroll"
      title={text('FABRICATE.Admin.Manager.Recipe.SelectRecipe', 'Select a recipe')}
      hint={text(
        'FABRICATE.Admin.Manager.Recipe.EditMissingHint',
        'Pick a recipe from the browser to open its editor.'
      )}
    />
  {/if}
</main>
