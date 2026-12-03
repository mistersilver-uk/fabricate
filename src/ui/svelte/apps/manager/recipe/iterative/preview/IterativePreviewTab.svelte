<!-- Svelte 5 runes mode -->
<!--
  The recipe editor's Preview tab (`ui-entity-editors` § Iterative Recipe Preview): a dry run of
  the staged draft for one character, read through the editor's controller so it survives tab
  switches. In order: the Setup card, the step chips of a multi-step recipe, the step card and the
  Produced card.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `recipe` | the staged draft | required | What the dry run's terms are built from. |
  | `iterative` | the iterative route model | required | Its `system` is the saved system the terms and check read. |
  | `controller` | `createPreviewController()` | required | The editor's one controller. |
  | `componentOptions` / `currencyUnits` / `recipeOptions` | arrays | `[]` | The system's components a result names, the world's units, and the system's recipes a knowledge reward names. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Invariants:
  - Focus moves before any announcement, to a node that survives the change (`previewFocus.js`).
-->
<script>
  import { tick, untrack } from 'svelte';
  import { iterativeCheckOff } from '../../../../../../../systems/iterative/checkLanding.js';
  import { materialBasisOf } from '../../../../../../../systems/iterative/iterativeReadiness.js';
  import { arrayOrEmpty } from '../../../../../../../utils/scalars.js';
  import Chip from '../../../../../components/Chip.svelte';
  import { announceAfterFocusMove } from '../../../../../util/announceAfterFocus.js';
  import { localizeOr } from '../../../../../util/localizeOr.js';
  import {
    listPreviewActors,
    NO_ACTOR_ID,
    resolvePreviewActor,
  } from '../../../checks/checkPreview.js';
  import { dryRunTerms } from './iterativeDryRun.js';
  import { iterativePreviewModel } from './iterativePreviewModel.js';
  import { previewCheckPlan } from './previewCheck.js';
  import { movePreviewFocus } from './previewFocus.js';
  import { previewCheckSentence } from './previewSetupModel.js';
  import PreviewProducedCard from './PreviewProducedCard.svelte';
  import PreviewSetupCard from './PreviewSetupCard.svelte';
  import PreviewStepCard from './PreviewStepCard.svelte';

  let {
    recipe,
    iterative,
    controller,
    componentOptions = [],
    currencyUnits = [],
    recipeOptions = [],
    text,
  } = $props();

  const localizeData = (key, data) => localizeOr(key, undefined, data ?? null);
  const actors = listPreviewActors();
  const system = $derived(iterative?.system ?? null);
  const previewSystem = $derived({ ...system, components: componentOptions });
  // What a press's materials may use, judged as the Start gate judges them.
  const materialBasis = $derived(materialBasisOf(previewSystem));
  const actorId = $derived(controller.actorId ?? actors[0]?.id ?? NO_ACTOR_ID);
  const actor = $derived(resolvePreviewActor(actorId));
  const actorName = $derived(actors.find((entry) => entry.id === actorId)?.name ?? '');
  const terms = $derived(dryRunTerms(recipe, system));
  // Every plan is re-derived from the circumstance in force, so a roll carries its bonus.
  const circumstanceId = $derived(controller.dryRun?.state?.circumstanceId ?? null);
  const plan = $derived(previewCheckPlan({ terms, system, actor, circumstanceId }));
  // The plan an action's own difficulty rolls (`action` names it by `id`): its card and press read this.
  const planFor = (action) =>
    previewCheckPlan({
      terms,
      system,
      actor,
      action: arrayOrEmpty(terms.iterative?.actions).find((entry) => entry?.id === action?.id),
      circumstanceId,
    });

  $effect.pre(() => {
    const prerequisites = arrayOrEmpty(iterative?.characterPrerequisites);
    const inputs = { recipeId: recipe?.id, actorId, actor, terms, prerequisites };
    untrack(() => controller.sync(inputs));
  });

  const model = $derived(
    controller.dryRun
      ? iterativePreviewModel({
          dryRun: controller.dryRun,
          draft: recipe,
          system: previewSystem,
          plan,
          planFor,
          actorName,
          localize: localizeData,
          currencyUnits: () => currencyUnits,
          taughtName: (id) => recipeOptions.find((entry) => entry?.id === id)?.name ?? null,
          prerequisites: arrayOrEmpty(iterative?.characterPrerequisites),
        })
      : null
  );
  const checkOff = $derived(iterativeCheckOff(terms.iterative?.check));
  const checkSentence = $derived(
    previewCheckSentence({ plan, actor, name: actorName, localize: localizeData, off: checkOff })
  );
  const busy = $derived(controller.pending !== null);
  // Without a usable check every press rolls nothing, so the mode reads Roll.
  const mode = $derived(model?.checks ? controller.mode : 'roll');
  // Each dry run starts with no tier chosen (the controller's reset), so its best tier shows.
  const outcomeId = $derived(controller.outcomeId ?? model?.checks?.defaultOutcome ?? null);
  const restarted = $derived(
    text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Restarted', 'Simulation restarted.')
  );

  let root = $state(null);

  /** Moves focus for `transition` once the DOM has settled, then announces the restart. */
  async function settleThenAnnounce(transition) {
    await tick();
    announceAfterFocusMove(
      () => movePreviewFocus(root, transition),
      () => controller.announce(restarted)
    );
  }

  async function start() {
    const refused = controller.start();
    await tick();
    movePreviewFocus(root, refused ? 'refused' : 'start');
  }

  /** Takes the press; a step-ending one focuses Next or the end, and a card it disables the next card. */
  async function press(actionId) {
    const pressed = planFor({ id: actionId });
    const reply = await controller.press(actionId, {
      mode,
      outcomeId,
      plan: pressed,
      materialBasis,
    });
    if (reply.dropped) return;
    await tick();
    // Only stranded focus moves: on the body, or on a card the press disabled. A control the GM
    // moved to while the roll was pending keeps it.
    const active = document.activeElement;
    const stranded =
      !active || active === document.body || (root?.contains(active) && active.disabled);
    if (!stranded && !root?.contains(active)) return;
    if (reply.ended) movePreviewFocus(root, 'ended');
    else if (stranded) movePreviewFocus(root, 'start');
  }

  async function next() {
    controller.next();
    await tick();
    movePreviewFocus(root, 'next');
  }

  function restart() {
    controller.restart();
    settleThenAnnounce('restart');
  }

  function chooseActor(id) {
    if (id === actorId) return;
    controller.chooseActor(id);
    settleThenAnnounce('actor');
  }
</script>

<div
  class="iterative-preview"
  bind:this={root}
  data-iterative-preview=""
  data-iterative-preview-phase={model?.phase}
  data-iterative-preview-step={model?.stepIndex}
  data-iterative-preview-steps={model?.stepCount}
  data-iterative-preview-mode={mode}
  data-iterative-preview-actor={actorId === NO_ACTOR_ID ? 'none' : actorId}
>
  <div class="visually-hidden" role="status" aria-live="polite" data-iterative-preview-announcement>
    {controller.announcement}
  </div>
  <PreviewSetupCard
    {actors}
    {actorId}
    {checkSentence}
    {checkOff}
    resetNotice={controller.resetNotice}
    disabled={busy}
    requirements={model?.requirements ?? null}
    onTreatAsMet={(id, on) => controller.treatAsMet(id, on)}
    {text}
    onChooseActor={chooseActor}
    onRestart={restart}
  />
  {#if model}
    {#if model.steps.length > 0}
      <ul
        class="iterative-preview-steps"
        aria-label={text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Steps', 'Steps')}
      >
        {#each model.steps as chip (chip.index)}
          <Chip
            tag="li"
            tone={chip.tone}
            emphasis={chip.current ? 'solid' : ''}
            aria-current={chip.current ? 'step' : undefined}
            data-iterative-preview-step-chip={chip.index}>{chip.label}</Chip
          >
        {/each}
      </ul>
    {/if}
    <PreviewStepCard
      {model}
      pendingActionId={controller.pending?.actionId ?? null}
      {mode}
      {outcomeId}
      sessionsScope={`${controller.epoch}:${model.stepIndex}`}
      {text}
      onStart={start}
      onPress={press}
      onNext={next}
      onMode={(value) => controller.chooseMode(value)}
      onOutcome={(value) => controller.chooseOutcome(value)}
      onCircumstance={(value) => controller.chooseCircumstance(value)}
    />
    <PreviewProducedCard produced={model.produced} />
  {/if}
</div>

<style>
  .iterative-preview {
    display: grid;
    gap: var(--fab-space-4);
    min-width: 0;
  }
  .iterative-preview-steps {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
