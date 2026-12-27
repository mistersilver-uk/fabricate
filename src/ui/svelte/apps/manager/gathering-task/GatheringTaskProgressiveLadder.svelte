<!-- Svelte 5 runes mode -->
<!--
  A Progressive task's award steps, an ordered list in the order the total is spent down them,
  each row led by its rank as the editor numbers it and the component's picture as a 22px
  Medallion, through `resolveCraftingArt` so a step with no image takes the house fallback, then
  its whole name, which wraps and is never cut, its DC and the total that reaches it. After a roll
  the same rows add the state the engine's award report gives each, its own glyph between the rank
  and the picture and its word, and the cut where the total ran out, drawn between two lists so it
  is never a list item; a covered row reads as YieldScale's cleared row, a row not reached as its
  missed one. A step's gathering complications sit under it under their own kicker, each with its
  trigger sentence and what it does on that roll, or no state while the rules switch them off.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `steps` | `progressiveSteps` rows, or `progressiveTryReading`'s `steps` | `[]` | Each `{ id, name, img, dc, threshold, state, complications }`; `state` is `granted`, `partial`, `skipped`, `notReached`, `reached` or null before a roll, and each complication `{ id, name, trigger, state }` with `state` `fires`, `clear`, `undecided` or null. |
  | `total` | number or null | `null` | The rolled total, drawn on the cut; null draws no cut. |
  | `cut` | number | `-1` | The index of the first row the total did not cover; `steps.length` puts the cut under the last. |
  | `note` | string | `''` | Already localized: what the ladder adds under its steps. |
  | `blocked` | string | `''` | Already localized: why no attempt can award anything before a roll. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Medallion from '../../../components/Medallion.svelte';
  import { resolveCraftingArt } from '../../../util/craftingArtResolution.js';
  import { localizeOr } from '../../../util/localizeOr.js';

  let { steps = [], total = null, cut = -1, note = '', blocked = '' } = $props();

  const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
  const STATES = {
    granted: ['fas fa-circle-check', 'Granted', 'Granted'],
    partial: ['fas fa-circle-half-stroke', 'StepPartial', 'Partial'],
    skipped: ['fas fa-forward', 'StepSkipped', 'Skipped'],
    notReached: ['fas fa-circle-xmark', 'StepNotReached', 'Not reached'],
    reached: ['fas fa-circle-dot', 'StepReached', 'Reached'],
  };
  const COMPLICATION_STATES = {
    fires: ['fas fa-triangle-exclamation', 'ComplicationFires', 'Fires'],
    clear: ['fas fa-check', 'ComplicationClear', 'Clear'],
    undecided: ['fas fa-dice', 'ComplicationUndecided', 'Undecided'],
  };
  const word = (table, state) => localizeOr(`${KEY}${table[state][1]}`, table[state][2]);
  const showCut = $derived(total !== null && cut >= 0);
  // The rows above the cut and below it, each its own ordered list numbered on from the first.
  const split = $derived(showCut ? Math.min(cut, steps.length) : steps.length);
  const above = $derived(steps.slice(0, split));
  const below = $derived(steps.slice(split));
</script>

{#snippet cutLine()}
  <div class="manager-gathering-task-ladder-cut" data-gathering-task-ladder-cut={cut}>
    <Chip density="list" tone="accent" mono icon="fas fa-dice"
      >{localizeOr(`${KEY}LadderTotal`, 'Total {total}', { total })}</Chip
    >
    <span class="manager-gathering-task-ladder-rule" aria-hidden="true"></span>
  </div>
{/snippet}

{#snippet complicationRows(step)}
  <div class="fab-stack" data-gap="1" data-gathering-task-ladder-complications>
    <Kicker>{localizeOr(`${KEY}ComplicationsKicker`, 'Complications')}</Kicker>
    {#each step.complications as complication (complication.id)}
      {@const state = complication.state}
      {#snippet mark()}
        <i class={COMPLICATION_STATES[state][0]} aria-hidden="true"></i>
      {/snippet}
      {#snippet trigger()}
        <span data-gathering-task-ladder-complication-trigger>{complication.trigger}</span>
      {/snippet}
      <ListRow
        name={complication.name}
        frame="none"
        markSize={state ? 22 : 0}
        bodyBasis="fill"
        tone={state === 'fires' ? 'danger' : 'neutral'}
        leading={state ? mark : null}
        meta={trigger}
        detail={state ? word(COMPLICATION_STATES, state) : ''}
        data-gathering-task-ladder-complication={complication.id}
        data-gathering-task-ladder-complication-state={state ?? undefined}
      />
    {/each}
  </div>
{/snippet}

{#snippet stepRow(step, rank)}
  {@const picture = resolveCraftingArt(step.img)}
  {#snippet marks()}
    <Medallion text={rank} size={22} />
    {#if step.state}<i class={STATES[step.state][0]} aria-hidden="true"></i>{/if}
    <span data-gathering-task-ladder-picture={picture.art || picture.icon}
      ><Medallion art={picture.art} icon={picture.icon} alt="" size={22} /></span
    >
  {/snippet}
  {#snippet facts()}
    <!-- Items of the meta's wrapping line, so it breaks between them, never inside. -->
    {#if step.state}
      <span data-gathering-task-ladder-state>{word(STATES, step.state)}</span>
    {/if}
    {#if step.dc !== null}
      <span data-gathering-task-ladder-dc>{localizeOr(`${KEY}StepDc`, 'DC {dc}', step)}</span>
    {/if}
    {#if step.threshold === null}
      <span data-gathering-task-ladder-no-dc>{localizeOr(`${KEY}StepNoDc`, 'No usable DC')}</span>
    {:else}
      <span data-gathering-task-ladder-threshold
        >{localizeOr(`${KEY}StepReachedAt`, 'Reached at ≥{threshold}', step)}</span
      >
    {/if}
  {/snippet}
  {#snippet complications()}{@render complicationRows(step)}{/snippet}
  <li data-gathering-task-ladder-rank={rank}>
    <ListRow
      name={step.name}
      bodyBasis="fill"
      tone={step.state === 'granted' || step.state === 'partial' ? 'positive' : 'neutral'}
      muted={step.state === 'notReached'}
      leading={marks}
      meta={facts}
      aside={step.complications?.length > 0 ? complications : null}
      data-gathering-task-ladder-step={step.id}
      data-gathering-task-ladder-step-state={step.state ?? undefined}
    />
  </li>
{/snippet}

<section class="fab-stack" data-gap="1" data-gathering-task-ladder>
  <Kicker as="h3">{localizeOr(`${KEY}AwardSteps`, 'Award steps')}</Kicker>
  {#if steps.length > 0}
    <div class="fab-stack" data-gap="1" data-gathering-task-ladder-steps>
      {#if above.length > 0}
        <ol class="fab-stack manager-gathering-task-ladder-list" data-gap="1" role="list">
          {#each above as step, index (step.id)}{@render stepRow(step, index + 1)}{/each}
        </ol>
      {/if}
      {#if showCut}{@render cutLine()}{/if}
      {#if below.length > 0}
        <ol
          class="fab-stack manager-gathering-task-ladder-list"
          data-gap="1"
          role="list"
          start={split + 1}
        >
          {#each below as step, index (step.id)}{@render stepRow(step, split + index + 1)}{/each}
        </ol>
      {/if}
    </div>
  {/if}
  {#if blocked}
    <Caption tone="danger" text={blocked} data-gathering-task-ladder-blocked="" />
  {/if}
  {#if note}
    <Caption text={note} data-gathering-task-ladder-note="" />
  {/if}
</section>

<style>
  .manager-gathering-task-ladder-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* YieldScale's cut: the total on an accent chip and a 1px accent rule to the row's end. */
  .manager-gathering-task-ladder-cut {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    padding: var(--fab-space-1) 0;
  }

  .manager-gathering-task-ladder-rule {
    height: 1px;
    min-width: 12px;
    flex: 1 1 auto;
    background: var(--fab-accent-border);
  }
</style>
