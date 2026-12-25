<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the FactRow member, shared by the live workpiece, its closed record and the recipe Preview rather than offered as a vocabulary member -->
<!--
  What one committed Iterative Attempt checked, paid, changed and used up; no hidden counter named.
  A delta an Action Adjustment moved reads "{delta} ({adjustments})", and the check states the
  circumstance's bonus.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `row` | the projected session row | required | carries `check`, `paid`, `changed`, `everySessionChips` and `used` |
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import FactRow from '../../../components/FactRow.svelte';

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
  <FactRow keyed prose icon={null} label={localize(K.check)}>
    <Chip
      density="row"
      tone="info"
      mono
      data-iterative-ledger-bonus={row?.check?.ledgerBonus ? row.check.ledgerBonus : undefined}
      >{row?.check?.ledgerText ?? row?.check?.text ?? ''}</Chip
    >
  </FactRow>
  <FactRow keyed prose icon={null} label={localize(K.paid)}>
    {@render chips(row?.paid, 'danger')}
  </FactRow>
  <FactRow keyed prose icon={null} label={localize(K.changed)}>
    {@render chips(row?.changed, 'positive')}
  </FactRow>
  {#if row?.everySessionChips?.length > 0}
    <FactRow keyed prose icon={null} label={localize(K.after)}>
      <span class="workpiece-ledger-chips" data-iterative-ledger-then="">
        {#each row.everySessionChips as chip (chip.counterId)}<Chip
            density="row"
            tone="info"
            mono
            title={chip.title || undefined}
            ariaLabel={chip.ariaLabel}>{chip.label}</Chip
          >{/each}
      </span>
    </FactRow>
  {/if}
  {#if row?.used?.length > 0}
    <FactRow keyed prose icon={null} label={localize(K.used)}>
      {@render chips(row.used, '', (chip) => chip.materialId, '')}
    </FactRow>
  {/if}
</div>

<style>
  .workpiece-ledger {
    display: grid;
    gap: var(--fab-space-1);
    --fact-row-key-width: 72px;
    /* A Notice's evidence sits on its tone fill, where muted keys fall under 4.5:1. */
    --fact-row-key-ink: var(--fab-text-secondary);
  }

  .workpiece-ledger-chips {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--fab-space-1);
  }
</style>
