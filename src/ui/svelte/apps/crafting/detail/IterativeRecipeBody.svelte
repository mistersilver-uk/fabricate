<!-- Svelte 5 runes mode -->
<!--
  IterativeRecipeBody renders an iterative recipe's two faces. Before a workpiece
  exists it is the shared recipe body, with the requirement table and a goal strip of what the recipe
  succeeds on, fails on and produces, beneath a warning naming each recipe requirement the actor
  fails. While the actor holds a workpiece of it, the body is one strip
  stating its step, its visible counters and its next session: the work itself is the Journal's, so
  the pane shows no material shortfall and no second start.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import InfoStrip from '../../../components/InfoStrip.svelte';
  import Notice from '../../../components/Notice.svelte';
  import RecipeBodyShell from './RecipeBodyShell.svelte';
  import IoTable from './IoTable.svelte';
  import { workpieceKicker } from '../../../../presenters/iterative/iterativeWorkpieceKicker.js';

  const K = Object.freeze({
    goal: 'FABRICATE.App.Crafting.Iterative.Goal',
    succeeds: 'FABRICATE.App.Crafting.Iterative.SucceedsWhen',
    fails: 'FABRICATE.App.Crafting.Iterative.FailsWhen',
    produces: 'FABRICATE.App.Crafting.Iterative.Produces',
    sessionNext: 'FABRICATE.App.Journal.Iterative.Meta.SessionNext',
    unmet: 'FABRICATE.App.Crafting.Iterative.RequirementsUnmet',
  });

  // `rollResult` is not read: an iterative recipe's outcome is the Journal's, in either face.
  let {
    recipe = null,
    selectedSetId = null,
    craftability = null,
    onChoose = null,
    onChooseOption = null,
    // The requirement rail's interaction state, spread straight onto IoTable.
    rail = {},
  } = $props();

  // A teaser shows the shared body alone: no goal, no requirement reading and no workpiece.
  const redacted = $derived(recipe?.redaction?.redacted === true);
  const goal = $derived(redacted ? null : (recipe?.iterative?.goal ?? null));
  const workpiece = $derived(redacted ? null : (recipe?.iterative?.workpiece ?? null));
  const requirements = $derived(redacted ? null : (recipe?.iterative?.requirements ?? null));

  const goalFacts = $derived(
    [
      ['succeeds', 'fas fa-flag-checkered', goal?.succeeds],
      ['fails', 'fas fa-heart-crack', goal?.fails],
      ['produces', 'fas fa-cube', goal?.produces],
    ]
      .filter(([, , value]) => Boolean(value))
      .map(([id, icon, value]) => ({
        icon,
        label: localize(K[id]),
        value,
        props: { 'data-iterative-goal': id },
      }))
  );

  const kicker = $derived(workpieceKicker(workpiece, localize));
  const workpieceFacts = $derived([
    ...(workpiece?.counters ?? []).map((counter) => ({
      label: counter.label,
      value: String(counter.value),
      props: { 'data-iterative-counter': counter.counterId },
    })),
    ...(workpiece?.nextSession == null
      ? []
      : [
          {
            value: localize(K.sessionNext, { session: workpiece.nextSession }),
            props: { 'data-iterative-next-session': '' },
          },
        ]),
  ]);
</script>

<div
  data-recipe-mode="iterative"
  data-iterative-face={redacted ? undefined : workpiece ? 'workpiece' : 'goal'}
>
  {#if workpiece}
    <InfoStrip label={kicker} facts={workpieceFacts} data-iterative-workpiece={workpiece.runId} />
  {:else}
    <RecipeBodyShell {recipe} {selectedSetId} {onChoose}>
      {#snippet results()}
        <IoTable {craftability} result={null} {onChooseOption} {...rail} />
        {#if requirements?.unmet?.length > 0}
          <div data-iterative-requirements-unmet="">
            <Notice
              tone="warning"
              icon="fas fa-user-lock"
              title={localize(K.unmet, { actor: requirements.actor, names: requirements.names })}
            />
          </div>
        {/if}
        {#if goalFacts.length > 0}
          <InfoStrip label={localize(K.goal)} facts={goalFacts} data-iterative-goal-strip="" />
        {/if}
      {/snippet}
    </RecipeBodyShell>
  {/if}
</div>
