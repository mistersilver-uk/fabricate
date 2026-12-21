<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Meter from '../../../components/Meter.svelte';
  import StatusToggle from '../../../components/StatusToggle.svelte';

  // A slot's tint name as the `--fab-tag-*` key the row's mark takes; `accent` is the mark's own ink.
  const ROW_MARK_TINTS = {
    accent: '',
    info: 'azure',
    vitality: 'verdant',
    warning: 'butter',
    tag: 'lavender',
    ember: 'ember',
  };

  // `preview` is the tab's definition and `copyBase` its lang group, both from the host panel.
  let { preview, copyBase } = $props();

  // Every word a row shows is `lang/`; the row's own fields (tones, glyphs, numbers) draw the
  // prototype's landmarks around it: a status pill, progress bars, a standing meter, a switch.
  const rowText = (index, field) => localize(`${copyBase}.Rows.${index + 1}.${field}`);
  const signed = (figure) => (figure > 0 ? `+${figure}` : String(figure));
  const previewRows = $derived(
    preview.rows.map((row, index) => ({
      ...row,
      markTint: ROW_MARK_TINTS[row.tint] ?? '',
      primary: rowText(index, 'Primary'),
      secondary: rowText(index, 'Secondary'),
      value: rowText(index, 'Value'),
      badge:
        preview.kind === 'tracking' || preview.kind === 'settings' ? '' : rowText(index, 'Badge'),
      secondBadge: row.hidden ? rowText(index, 'Badge2') : '',
      claim: row.claim ? rowText(index, 'Claim') : '',
      barLabels: (row.bars ?? []).map((_, barIndex) =>
        rowText(index, `Bars.${barIndex + 1}.Label`)
      ),
      figure: row.standing === undefined ? null : signed(row.standing),
      nextRank: row.rewards ? rowText(index, 'NextRank') : '',
      rewards: row.rewards ?? [],
      rewardLabels: (row.rewards ?? []).map((_, rewardIndex) =>
        rowText(index, `Rewards.${rewardIndex + 1}.Label`)
      ),
    }))
  );
</script>

<div class="downtime-board-rows">
  {#each previewRows as row, index (index)}
    {#if preview.kind === 'tracking'}
      <ListRow
        name={row.primary}
        icon={row.icon}
        tint={row.markTint}
        markSize={28}
        inset="row"
        bodyBasis="fill"
        data-downtime-board-row={row.tint}
        data-downtime-tracking-row=""
      >
        <span class="downtime-board-row-secondary">{row.secondary}</span>
        {#snippet trailing()}
          <Chip density="row" tone={row.pill.tone} icon={row.pill.icon}>{row.value}</Chip>
        {/snippet}
        {#snippet aside()}
          <span class="downtime-bars">
            {#each row.bars as entry, barIndex (barIndex)}
              <span class="downtime-bar">
                {#if entry.group}<Chip density="row" tone="muted"
                    >{localize('FABRICATE.Admin.Manager.World.Downtime.GroupLabel')}</Chip
                  >{/if}
                <span class="downtime-bar-label">{row.barLabels[barIndex]}</span>
                <Meter
                  value={entry.percent}
                  max={100}
                  label={row.barLabels[barIndex]}
                  valueText={`${entry.percent}%`}
                  segments={[{ tone: entry.percent === 100 ? 'success' : undefined }]}
                />
                <span class="downtime-bar-figure">{entry.percent}%</span>
              </span>
            {/each}
          </span>
        {/snippet}
      </ListRow>
    {:else if preview.kind === 'activities'}
      <ListRow
        name={row.primary}
        icon={row.icon}
        tint={row.markTint}
        markSize={28}
        inset="row"
        bodyBasis="fill"
        data-downtime-board-row={row.tint}
      >
        {#snippet badges()}
          <Chip density="row" tone="subtle">{row.badge}</Chip>
          {#if row.group}<Chip density="row" tone="tag" icon="fas fa-users"
              >{localize('FABRICATE.Admin.Manager.World.Downtime.GroupLabel')}</Chip
            >{/if}
        {/snippet}
        <span class="downtime-board-row-secondary">{row.secondary}</span>
        {#snippet trailing()}
          <Chip density="row" tone={row.status.tone} icon={row.status.icon}>{row.value}</Chip>
        {/snippet}
      </ListRow>
    {:else if preview.kind === 'boards'}
      <ListRow
        name={row.primary}
        icon={row.icon}
        tint={row.markTint}
        markSize={28}
        inset="row"
        bodyBasis="fill"
        data-downtime-board-row={row.tint}
      >
        {#snippet badges()}
          <Chip density="row" tone="subtle">{row.badge}</Chip>
          {#if row.secondBadge}<Chip density="row" tone="tag" icon="fas fa-mask"
              >{row.secondBadge}</Chip
            >{/if}
        {/snippet}
        <span class="downtime-board-row-secondary">{row.secondary}</span>
        {#snippet trailing()}
          <Chip density="row" tone={row.shown.tone} icon={row.shown.icon}>{row.value}</Chip>
        {/snippet}
      </ListRow>
    {:else if preview.kind === 'factions'}
      <ListRow
        name={row.primary}
        icon={row.icon}
        tint={row.markTint}
        markSize={28}
        inset="row"
        bodyBasis="fill"
        quantity={row.figure}
        tone={row.standing < 0 ? 'danger' : 'neutral'}
        data-downtime-board-row={row.tint}
        data-downtime-faction-row=""
      >
        <span class="downtime-faction-standing">
          <span class="downtime-faction-chips">
            <Chip density="row" tone={row.standing < 0 ? 'danger' : 'accent'}>{row.badge}</Chip>
            {#if row.claim}<Chip density="row" tone="info" icon="fas fa-gift">{row.claim}</Chip
              >{/if}
          </span>
          <span class="downtime-board-row-secondary">{row.secondary}</span>
          {#if row.ladder}
            <Meter
              value={row.ladder.value}
              max={row.ladder.max}
              marks={row.ladder.marks}
              segments={row.standing < 0 ? [{ tone: 'danger' }] : []}
              label={row.primary}
              valueText={row.figure}
            />
          {/if}
        </span>
        {#snippet trailing()}
          {#if row.rewards.length}
            <span class="downtime-faction-rewards">
              <span class="downtime-next-rank">{row.nextRank}</span>
              <ul class="downtime-rewards">
                {#each row.rewards as entry, rewardIndex (rewardIndex)}
                  <li data-downtime-reward={entry.kind}>
                    <i class={entry.icon} aria-hidden="true"></i>
                    <span>{row.rewardLabels[rewardIndex]}</span>
                  </li>
                {/each}
              </ul>
            </span>
          {/if}
        {/snippet}
      </ListRow>
    {:else}
      <ListRow
        name={row.primary}
        icon={row.icon}
        tint={row.markTint}
        markSize={28}
        inset="row"
        bodyBasis="fill"
        data-downtime-board-row={row.tint}
      >
        <span class="downtime-board-row-secondary">{row.secondary}</span>
        {#snippet trailing()}
          {#if row.switch}
            <StatusToggle as="indicator" semantics="switch" on ariaLabel={row.primary} />
          {:else}
            <Chip density="row" tone="neutral">{row.value}</Chip>
          {/if}
        {/snippet}
      </ListRow>
    {/if}
  {/each}
</div>

<style>
  .downtime-board-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    margin-top: var(--fab-space-3);
  }

  /* A tracking row reads top down: the character beside their name and party, the status chip fixed
     at the top right, and the character's running projects as a list beneath. */
  .downtime-board-rows :global([data-downtime-tracking-row]) {
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .downtime-board-rows :global([data-downtime-tracking-row] > .fabricate-list-row-trailing) {
    margin-inline-start: auto;
  }

  /* A faction row reads in two columns: where the standing is on the left, what its next rank
     grants on the right, so the board stays short enough to leave the sales cards in view. */
  .downtime-board-rows :global([data-downtime-faction-row]) {
    align-items: flex-start;
  }

  .downtime-board-rows :global([data-downtime-faction-row] > .fabricate-list-row-trailing) {
    flex: 1 1 0;
    min-width: 0;
    align-items: flex-start;
  }

  .downtime-faction-chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-chip);
    margin-bottom: var(--fab-space-1);
  }

  .downtime-faction-standing {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .downtime-faction-rewards {
    min-width: 0;
  }

  .downtime-next-rank {
    display: block;
    color: var(--fab-text);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .downtime-rewards {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    margin: var(--fab-space-1) 0 0;
    padding: 0;
    list-style: none;
  }

  .downtime-rewards li {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    min-width: 0;
    color: var(--fab-text-muted);
    font-size: 10px;
  }

  .downtime-rewards li i {
    flex: 0 0 14px;
    text-align: center;
  }

  .downtime-rewards li[data-downtime-reward='story'] i {
    color: var(--fab-info, var(--fab-accent));
  }

  .downtime-rewards li[data-downtime-reward='recipe'] i {
    color: var(--fab-tag-lavender, var(--fab-accent));
  }

  .downtime-rewards li[data-downtime-reward='item'] i {
    color: var(--fab-accent);
  }

  .downtime-rewards li[data-downtime-reward='coin'] i {
    color: var(--fab-success, var(--fab-accent));
  }

  .downtime-bars {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-1);
    margin-top: var(--fab-space-1);
  }

  .downtime-bar {
    display: flex;
    align-items: center;
    gap: var(--fab-space-chip);
    min-width: 0;
  }

  .downtime-bar-label {
    flex: 0 1 42%;
    min-width: 0;
    overflow: hidden;
    color: var(--fab-text-muted);
    font-size: 10px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .downtime-board-row-secondary + :global(.fab-meter) {
    margin-top: var(--fab-space-1);
    margin-bottom: var(--fab-space-3);
  }

  .downtime-bar-figure {
    flex: 0 0 auto;
    color: var(--fab-text-subtle);
    font-family: var(--fab-font-mono);
    font-size: 9.5px;
  }

  .downtime-board-row-secondary {
    color: var(--fab-text-subtle);
    font-size: 10px;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
</style>
