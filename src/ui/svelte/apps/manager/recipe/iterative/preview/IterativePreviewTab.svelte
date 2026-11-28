<!-- Svelte 5 runes mode -->
<!--
  The recipe editor's Preview tab (`ui-entity-editors` § Iterative Recipe Preview): a dry run of
  the staged draft for one character, read through the editor's controller so it survives tab
  switches. In order: the Setup card, the step chips of a multi-step recipe, and the step card.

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
  const actorId = $derived(controller.actorId ?? actors[0]?.id ?? NO_ACTOR_ID);
  const actor = $derived(resolvePreviewActor(actorId));
  const actorName = $derived(actors.find((entry) => entry.id === actorId)?.name ?? '');
  const terms = $derived(dryRunTerms(recipe, system));
  const plan = $derived(previewCheckPlan({ terms, system, actor }));

  $effect.pre(() => {
    const inputs = { recipeId: recipe?.id, actorId, actor, terms };
    untrack(() => controller.sync(inputs));
  });

  const model = $derived(
    controller.dryRun
      ? iterativePreviewModel({
          dryRun: controller.dryRun,
          draft: recipe,
          system: { ...system, components: componentOptions },
          plan,
          localize: localizeData,
          currencyUnits: () => currencyUnits,
          taughtName: (id) => recipeOptions.find((entry) => entry?.id === id)?.name ?? null,
        })
      : null
  );
  const checkSentence = $derived(
    previewCheckSentence({ plan, actor, name: actorName, localize: localizeData })
  );
  const busy = $derived(controller.pending !== null);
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
  data-iterative-preview-mode="roll"
  data-iterative-preview-actor={actorId === NO_ACTOR_ID ? 'none' : actorId}
>
  <div class="visually-hidden" role="status" aria-live="polite" data-iterative-preview-announcement>
    {controller.announcement}
  </div>
  <PreviewSetupCard
    {actors}
    {actorId}
    {checkSentence}
    resetNotice={controller.resetNotice}
    disabled={busy}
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
            emphasis={chip.current ? 'outlined' : ''}
            aria-current={chip.current ? 'step' : undefined}
            data-iterative-preview-step-chip={chip.index}>{chip.label}</Chip
          >
        {/each}
      </ul>
    {/if}
    <PreviewStepCard {model} {busy} {text} onStart={start} />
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
