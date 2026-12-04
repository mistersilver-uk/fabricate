<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the JournalFactRow member, shared by the live workpiece, its closed record and the recipe Preview rather than offered as a vocabulary member -->
<!-- What one committed Iterative Attempt checked, paid and changed (issue 3011, D-10), what its
     every-session effects then changed when they changed a counter (issue 3089), and last what it
     used up when it used any (issue 3070), read from its projected session row, so no counter
     hidden from this viewer is named. Its check states the circumstance's bonus (issue 3090), and a
     delta an Action Adjustment moved names its Action Adjustments, "{delta} ({adjustments})". A Notice's
     evidence. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import JournalFactRow from '../JournalFactRow.svelte';

  const K = Object.freeze({
    check: 'FABRICATE.App.Journal.Iterative.Ledger.Check',
    paid: 'FABRICATE.App.Journal.Iterative.Ledger.Paid',
    changed: 'FABRICATE.App.Journal.Iterative.Ledger.Changed',
    after: 'FABRICATE.App.Journal.Iterative.Ledger.Then',
    nothing: 'FABRICATE.App.Journal.Iterative.Ledger.Nothing',
    used: 'FABRICATE.App.Journal.Iterative.Ledger.Used',
  });

  const byCounter = (chip) => chip.counterId;

  let { row } = $props();
</script>

{#snippet chips(list, tone, key = byCounter, hook = undefined)}
  <span class="workpiece-ledger-chips" data-iterative-ledger-used={hook}>
    {#each list ?? [] as chip (key(chip))}<Chip
        density="row"
        {tone}
        mono
        data-iterative-ledger-adjusted={chip.adjustments ? chip.counterId : undefined}
        >{chip.ledgerLabel ?? chip.label}</Chip
      >
    {:else}<Chip density="row" tone="info" mono>{localize(K.nothing)}</Chip>{/each}
  </span>
{/snippet}

<div class="workpiece-ledger" data-iterative-ledger>
  <JournalFactRow keyed prose icon={null} label={localize(K.check)}>
    <Chip
      density="row"
      tone="info"
      mono
      data-iterative-ledger-bonus={row?.check?.ledgerBonus ? row.check.ledgerBonus : undefined}
      >{row?.check?.ledgerText ?? row?.check?.text ?? ''}</Chip
    >
  </JournalFactRow>
  <JournalFactRow keyed prose icon={null} label={localize(K.paid)}>
    {@render chips(row?.paid, 'danger')}
  </JournalFactRow>
  <JournalFactRow keyed prose icon={null} label={localize(K.changed)}>
    {@render chips(row?.changed, 'positive')}
  </JournalFactRow>
  {#if row?.everySessionChips?.length > 0}
    <JournalFactRow keyed prose icon={null} label={localize(K.after)}>
      <span class="workpiece-ledger-chips" data-iterative-ledger-then="">
        {#each row.everySessionChips as chip (chip.counterId)}<Chip
            density="row"
            tone="info"
            mono
            title={chip.title || undefined}
            ariaLabel={chip.ariaLabel}>{chip.label}</Chip
          >{/each}
      </span>
    </JournalFactRow>
  {/if}
  {#if row?.used?.length > 0}
    <JournalFactRow keyed prose icon={null} label={localize(K.used)}>
      {@render chips(row.used, '', (chip) => chip.materialId, '')}
    </JournalFactRow>
  {/if}
</div>

<style>
  .workpiece-ledger {
    display: grid;
    gap: var(--fab-space-1);
    --journal-fact-key-width: 72px;
    /* A Notice's evidence sits on its tone fill, where muted keys fall under 4.5:1. */
    --journal-fact-key-ink: var(--fab-text-secondary);
  }

  .workpiece-ledger-chips {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }
</style>
