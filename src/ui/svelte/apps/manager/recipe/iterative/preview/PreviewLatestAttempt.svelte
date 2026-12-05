<!-- Svelte 5 runes mode -->
<!--
  The Preview's "Last session" (`ui-entity-editors` § Iterative Recipe Preview): an idle line
  before the first press, then one polite `Notice` that serves every Result and Refusal after it.
  A Result's evidence is what a rolled check was measured against and its rows, the chosen outcome,
  or `—` and "Check off" for a landed session, then its ledger. Before the first press, a "Started
  with" line above the idle line names each counter the step start's consumption moved.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `last` | `previewLast` output | required | The latest press as the running face reads it. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Invariants:
  - The idle line is not a live region, and the `Notice` stays mounted from the first press on,
    with no `{#key}`, so each later press updates it in place.
-->
<script>
  import { executedCheckDisplay } from '../../../../../../presenters/checkDisplay.js';
  import Chip from '../../../../../components/Chip.svelte';
  import EmptyState from '../../../../../components/EmptyState.svelte';
  import Kicker from '../../../../../components/Kicker.svelte';
  import Notice from '../../../../../components/Notice.svelte';
  import CheckEvidenceRows from '../../../../crafting/detail/CheckEvidenceRows.svelte';
  import AttemptLedger from '../../../../journal/iterative/AttemptLedger.svelte';
  import StartedSentence from '../../../../journal/iterative/StartedSentence.svelte';

  let { last, text } = $props();

  const display = $derived(last.raw ? executedCheckDisplay(last.raw) : null);
  const started = $derived(last.started ?? null);
</script>

{#snippet evidence()}
  {#if last.against}<p class="iterative-preview-chosen" data-iterative-preview-against>
      {last.against}
    </p>{/if}
  {#if last.checkOff}<p class="iterative-preview-chosen" data-iterative-preview-check-off>
      <span aria-hidden="true">{last.checkOff.value}</span>
      {last.checkOff.label}
    </p>{/if}
  {#if display}<CheckEvidenceRows check={display} />{/if}
  {#if last.chosen}<p class="iterative-preview-chosen">{last.chosen}</p>{/if}
  {#if last.ledger}<AttemptLedger row={last.ledger} />{/if}
  {#if last.outcome}<p class="iterative-preview-outcome" data-iterative-preview-last-outcome>
      <Kicker as="span"
        >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.OutcomeLabel', 'Outcome')}</Kicker
      >
      <Chip density="row" tone={last.outcome.tone}>{last.outcome.label}</Chip>
    </p>{/if}
{/snippet}

{#if last.state === 'idle'}
  {#if started}<p class="iterative-preview-chosen" data-iterative-preview-started="">
      <StartedSentence {started} />
    </p>{/if}
  <EmptyState
    inline
    icon="fas fa-hand-pointer"
    hint={last.text}
    data-iterative-preview-last="idle"
    data-iterative-preview-check="none"
  />
{:else}
  <Notice
    tone={last.tone}
    icon={last.icon}
    title={last.title}
    detail={last.detail}
    evidence={last.state === 'result' ? evidence : null}
    data-iterative-preview-last={last.state}
    data-iterative-preview-check={last.check}
    data-check-landed={last.check === 'landed' ? '' : undefined}
  />
{/if}

<style>
  .iterative-preview-chosen {
    margin: 0;
  }
  .iterative-preview-outcome {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
    margin: var(--fab-space-1) 0 0;
    /* The row chip inherits its weight; keep it on the mono face's ladder. */
    font-weight: 500;
  }
</style>
