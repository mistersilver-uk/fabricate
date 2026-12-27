<!-- Svelte 5 runes mode -->
<!--
  A Progressive task's award steps, one row each, in the order the total is spent down them: the
  component's whole name, which wraps and is never cut, its DC and the total that reaches it.
  After a roll the same rows add the state the engine's award report gives each, with its own
  glyph and word, and the cut where the total ran out; a covered row reads as YieldScale's cleared
  row, a row not reached as its missed one. A step's gathering complications sit under it, each
  with what it does on that roll.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `steps` | `progressiveSteps` rows, or `progressiveTryReading`'s `steps` | `[]` | Each `{ id, name, dc, threshold, state, complications }`; `state` is `granted`, `partial`, `skipped`, `notReached`, `reached` or null before a roll, and each complication's `state` `fires`, `clear` or `undecided`. |
  | `total` | number or null | `null` | The rolled total, drawn on the cut; null draws no cut. |
  | `cut` | number | `-1` | The index of the first row the total did not cover; `steps.length` puts the cut under the last. |
  | `note` | string | `''` | Already localized: how the total is spent, read from the award card. |
  | `blocked` | string | `''` | Already localized: why an attempt awards nothing or is refused. |
-->
<script>
  import Caption from '../../../components/Caption.svelte';
  import Chip from '../../../components/Chip.svelte';
  import Kicker from '../../../components/Kicker.svelte';
  import ListRow from '../../../components/ListRow.svelte';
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
</script>

{#snippet cutLine()}
  <div class="manager-gathering-task-ladder-cut" data-gathering-task-ladder-cut={cut}>
    <Chip density="list" tone="accent" mono icon="fas fa-dice"
      >{localizeOr(`${KEY}LadderTotal`, 'Total {total}', { total })}</Chip
    >
    <span class="manager-gathering-task-ladder-rule" aria-hidden="true"></span>
  </div>
{/snippet}

<section class="fab-stack" data-gap="1" data-gathering-task-ladder>
  <Kicker as="h3">{localizeOr(`${KEY}AwardSteps`, 'Award steps')}</Kicker>
  {#if steps.length > 0}
    <div class="fab-stack" data-gap="1" data-gathering-task-ladder-steps>
      {#each steps as step, index (step.id)}
        {#if showCut && index === cut}{@render cutLine()}{/if}
        {#snippet glyph()}
          <i class={STATES[step.state][0]} aria-hidden="true"></i>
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
            <span data-gathering-task-ladder-no-dc
              >{localizeOr(`${KEY}StepNoDc`, 'No usable DC')}</span
            >
          {:else}
            <span data-gathering-task-ladder-threshold
              >{localizeOr(`${KEY}StepReachedAt`, 'Reached at ≥{threshold}', step)}</span
            >
          {/if}
        {/snippet}
        {#snippet complications()}
          <div class="fab-stack" data-gap="1" data-gathering-task-ladder-complications>
            {#each step.complications as complication (complication.id)}
              {@const state = complication.state}
              {#snippet mark()}
                <i class={COMPLICATION_STATES[state][0]} aria-hidden="true"></i>
              {/snippet}
              <ListRow
                name={complication.name}
                frame="none"
                markSize={state ? 22 : 0}
                bodyBasis="fill"
                tone={state === 'fires' ? 'danger' : 'neutral'}
                leading={state ? mark : null}
                detail={state ? word(COMPLICATION_STATES, state) : ''}
                data-gathering-task-ladder-complication={complication.id}
                data-gathering-task-ladder-complication-state={state ?? undefined}
              />
            {/each}
          </div>
        {/snippet}
        <ListRow
          name={step.name}
          markSize={step.state ? 22 : 0}
          bodyBasis="fill"
          tone={step.state === 'granted' || step.state === 'partial' ? 'positive' : 'neutral'}
          muted={step.state === 'notReached'}
          leading={step.state ? glyph : null}
          meta={facts}
          aside={step.complications?.length > 0 ? complications : null}
          data-gathering-task-ladder-step={step.id}
          data-gathering-task-ladder-step-state={step.state ?? undefined}
        />
      {/each}
      {#if showCut && cut === steps.length}{@render cutLine()}{/if}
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
