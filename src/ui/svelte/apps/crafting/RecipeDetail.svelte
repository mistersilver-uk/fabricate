<!-- Svelte 5 runes mode -->
<!--
  RecipeDetail is the centre-column dispatcher. It renders the shared RecipeDetailHeader for ALL
  modes, which carries the pane's Craft primary, then a mode-keyed body (simple /
  routedByIngredients / routedByCheck / progressive). A redaction teaser renders
  the header and the sections its `hiddenFields` do not name, never a requirement reading.
  When no recipe is selected it shows a select-a-recipe hint.
-->
<script>
  import { localize } from '../../util/foundryBridge.js';
  import RecipeDetailHeader from './RecipeDetailHeader.svelte';
  import SimpleRecipeBody from './detail/SimpleRecipeBody.svelte';
  import IngredientRoutedBody from './detail/IngredientRoutedBody.svelte';
  import RoutedByCheckBody from './detail/RoutedByCheckBody.svelte';
  import ProgressiveBody from './detail/ProgressiveBody.svelte';
  import IterativeRecipeBody from './detail/IterativeRecipeBody.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import RecentCraftsCard from './detail/RecentCraftsCard.svelte';
  import { CRAFTING_BROWSE_STATUS } from '../../../presenters/craftingBrowseStatus.js';
  import { choiceBandReason } from '../../../presenters/choiceBandFrames.js';

  let {
    recipe = null,
    selectedSetId = null,
    craftability = null,
    rollResult = null,
    busy = false,
    onChoose = null,
    onChooseOption = null,
    onCraft = null,
    // Opens a workpiece in the Journal: `(runId) => void`, the Continue primary's act.
    onContinue = null,
    // Progressive stage list + player reorder. The `BODIES` dispatcher below
    // passes one identical prop set to all four bodies, so these must be declared and
    // forwarded here even though only ProgressiveBody reads them — the other three
    // ignore them. A prop that skips this dispatcher silently drops to its default and
    // the stage list never renders.
    progressiveStages = [],
    canReorderStages = true,
    stageAnnouncement = '',
    onReorderStage = null,
    onReorderStageSettled = null,
    stageOrderCustom = false,
    onResetStageOrder = null,
    // Per-step requirement projection. Like the progressive props above,
    // this single prop set is passed to all four bodies; only SimpleRecipeBody reads
    // it. It must be declared and forwarded here — a prop that skips this dispatcher
    // silently drops to its default and the step blocks never render.
    steps = [],
    // Requirement rail interaction state. Like the props above, this
    // dispatcher hands one identical set to all four bodies; every body forwards it
    // to IoTable. A prop that skips this dispatcher silently drops to its default,
    // which renders an inert rail with no chooser.
    rail = {},
    // The step the engine would execute for this actor's active run, so a multi-step
    // body can make only that step's rail interactive.
    activeStepId = null,
    // The step `craftability` above was projected from. It is the recipe's FIRST
    // execution step, so it differs from `activeStepId` whenever a run is parked on a
    // later step, and a multi-step body may substitute the recomputed craftability only
    // into this step. Like the props above it MUST be declared and forwarded here — one
    // that skips this dispatcher silently drops to null and every step block falls back
    // to its baked projection.
    displayedStepId = null,
    // The localized versioned-run authority refusal, or '' when the authority is available.
    // Read by the HEADER alone, but declared here because this dispatcher is the only route to it.
    authorityRefusal = '',
    // The header's own reads and actions: the library row's summary and the world clock, this
    // character's favourite and shopping list, and the actions, each given the recipe's id.
    summary = null,
    worldClock = null,
    favourite = false,
    favouriteLocked = false,
    inShoppingList = false,
    onToggleFavourite = null,
    onAddToShoppingList = null,
    onOpenShoppingList = null,
    // "Save to a collection" for the action row, or null where it is not offered.
    saver = null,
    // Opens the Journal at this recipe's history: `() => void`.
    onOpenJournalHistory = null,
  } = $props();

  const redacted = $derived(recipe?.redaction?.redacted === true);
  const mode = $derived(String(recipe?.modeToken ?? 'simple'));

  // The header's Craft primary. While the live craftability says the craft cannot run it stays in
  // place, drawn unavailable, and no other verb takes its place; a craft in flight keeps it, busy.
  // A redaction teaser draws the same unavailable button whatever it hides, with the plain Craft
  // verb, so the button says nothing of how the recipe is made; a recipe that nothing evaluated
  // and the listing calls available draws none.
  //
  // Deliberately not gated on `authorityRefusal`: availability is a cache the boot and journal
  // hooks refresh, so a stale `false` would remove the pane's only way forward, while a live
  // primary costs at worst one click answered by the sentence the header already shows.
  const canCraft = $derived(craftability?.canCraft === true);
  // An iterative recipe whose Character Prerequisites the actor fails offers no start:
  // craftability never consults the iterative start refusal. The header still reads the live
  // craftability.
  const startable = $derived(canCraft && !(recipe?.iterative?.requirements?.unmet?.length > 0));
  // An iterative recipe holding a workpiece continues it in the Journal rather than starting another.
  const workpiece = $derived(redacted ? null : (recipe?.iterative?.workpiece ?? null));
  const stated = $derived(
    craftability != null ||
      ![CRAFTING_BROWSE_STATUS.AVAILABLE, ''].includes(recipe?.browseStatus ?? '')
  );
  const craftUnavailable = $derived(!workpiece && !busy && (redacted || (stated && !startable)));
  const craftLabel = $derived.by(() => {
    if (workpiece) return localize('FABRICATE.App.Crafting.Button.ContinueInJournal');
    if (redacted) return localize('FABRICATE.App.Crafting.Button.Craft');
    if (!(startable || busy || craftUnavailable)) return '';
    if (mode === 'iterative') return localize('FABRICATE.App.Crafting.Button.StartCrafting');
    return localize(
      rollResult
        ? 'FABRICATE.App.Crafting.Button.CraftAnother'
        : 'FABRICATE.App.Crafting.Button.Craft'
    );
  });
  const primary = $derived(
    workpiece
      ? {
          icon: 'fas fa-book-open',
          hook: 'data-crafting-continue',
          act: () => onContinue?.(workpiece.runId),
        }
      : { icon: '', hook: '', act: onCraft }
  );

  // Resolve the mode body once. Alchemy is handled by its own tab; an unknown
  // mode falls back to the simple body so a misconfigured system still renders.
  const BODIES = {
    simple: SimpleRecipeBody,
    routedByIngredients: IngredientRoutedBody,
    routedByCheck: RoutedByCheckBody,
    progressive: ProgressiveBody,
    iterative: IterativeRecipeBody,
  };
  const Body = $derived(BODIES[mode] ?? SimpleRecipeBody);
</script>

{#if !recipe}
  <!--
    The pane keeps its own wrapper, and the fill is why.

    This is not a caller of `PlayerViewState`, the composition the five player view roots
    draw: it is the centre pane of the crafting view, and the two differ in exactly the
    declaration that composition banks. Each of the five roots declares
    `background: var(--fab-surface)` itself, so the composition carries it; `.crafting-detail-empty`
    declares no background at all and a `var(--fab-space-4)` inset instead. Routed through the
    composition, this pane would fill its column edge-to-edge with the opaque surface, inside a
    centre column that is `--fab-surface-soft` with a border and `overflow: hidden`
    (`CraftingView.svelte`) — visibly darker than the right column beside it.

    So it takes a caller-owned wrapper instead, as the planner, the alchemy columns and the
    gathering environment list do: the wrapper
    declares the fill, the centring and the inset its own container needs, `EmptyState` draws
    the panel, and neither reaches into the other. A `background` prop on the composition is
    not added — one caller is not a variant, and the five roots want the fill they declare.
  -->
  <div class="crafting-detail-empty" data-crafting-detail-state="empty">
    <EmptyState
      icon="fas fa-hand-pointer"
      title={localize('FABRICATE.App.Crafting.Detail.SelectHint')}
    />
  </div>
{:else}
  <div class="crafting-detail" data-crafting-detail-state="selected" data-recipe-detail-mode={mode}>
    <RecipeDetailHeader
      {recipe}
      {authorityRefusal}
      canCraft={craftability ? canCraft : null}
      {craftLabel}
      {craftUnavailable}
      busy={busy && !workpiece}
      onCraft={primary.act}
      primaryIcon={primary.icon}
      primaryHook={primary.hook}
      choiceReason={redacted ? '' : choiceBandReason(craftability)}
      craftability={redacted ? null : craftability}
      {summary}
      {worldClock}
      {favourite}
      {favouriteLocked}
      {inShoppingList}
      {onToggleFavourite}
      {onAddToShoppingList}
      {onOpenShoppingList}
      {saver}
    >
      <Body
        {recipe}
        {selectedSetId}
        craftability={redacted ? null : craftability}
        {rollResult}
        {onChoose}
        {onChooseOption}
        {progressiveStages}
        canReorderStages={canReorderStages && !redacted}
        {stageAnnouncement}
        {onReorderStage}
        {onReorderStageSettled}
        {stageOrderCustom}
        stageOrderBusy={busy}
        {onResetStageOrder}
        {steps}
        rail={redacted ? {} : rail}
        {activeStepId}
        {displayedStepId}
      />
      {#if Array.isArray(recipe.recentCrafts)}
        <RecentCraftsCard
          recentCrafts={recipe.recentCrafts}
          recipeName={recipe.name}
          {worldClock}
          onOpenJournal={onOpenJournalHistory}
        />
      {/if}
    </RecipeDetailHeader>
  </div>
{/if}

<style>
  .crafting-detail {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    height: 100%;
    min-height: 0;
    padding: var(--fab-space-4);
    box-sizing: border-box;
    overflow: hidden;
  }

  /* The caller-owned wrapper for the no-selection panel: the fill, the centring and the inset
     the centre column needs, and NOTHING else. No `background` — the column's own
     `--fab-surface-soft` tint shows through, which an opaque fill would replace; no colour and
     no `text-align`, because `EmptyState` self-paints its title and centres its own stack. */
  .crafting-detail-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: var(--fab-space-4);
  }
</style>
