<!-- Svelte 5 runes mode -->
<!--
  Workbench — the center column of the Alchemy tab: the working bench, the
  five-mode status pill, the Produces panel, and the full-width Brew button with a
  last-brew banner. Self-contained + prop-driven: it derives the status/Brew copy
  from `mode` + `targetName` so it can be mounted in isolation and asserts the
  mode -> status chip + Brew-disabled binding.

  Below the component signature it shows the bench's AGGREGATE ESSENCE readout
  (`benchEssences`) whenever the placed components carry essences. An
  essence-authored recipe is identified by its essence totals rather than by named
  components, so this readout — together with the `assembling` still-needed rows —
  is the progress signal such a discipline reads, and is load-bearing rather than
  decorative.

  Interactions: it is BOTH a drop target (drag a component in, outlined dragover cue)
  and hosts placed chips, each a `ListRow` card. Each chip supports three actions with
  keyboard/touch parity: the row's native button ADDS one on click / Enter / Space
  (capped by availability upstream); a right-click, Shift+Enter, or the focus/hover `−`
  control REMOVES one; and the `×` button REMOVES ALL. Both removes sit beside the
  row's button, never inside it. The status strip is `aria-live="polite"`; the drop
  zone has an accessible name/role plus a non-color dragover cue (an outline appears).
-->
<script>
  import Kicker from '../../components/Kicker.svelte';
  import Button from '../../components/Button.svelte';
  import Callout from '../../components/Callout.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import ListRow from '../../components/ListRow.svelte';
  import Medallion from '../../components/Medallion.svelte';
  import Well from '../../components/Well.svelte';
  import { dragDrop } from '../../actions/dragDrop.js';
  import { localize } from '../../util/foundryBridge.js';
  import EssenceChips from './EssenceChips.svelte';
  import CheckEvidenceRows from '../crafting/detail/CheckEvidenceRows.svelte';
  import Notice from '../../components/Notice.svelte';

  let {
    benchChips = [],
    benchEmpty = true,
    benchEssences = [],
    signatureText = '',
    mode = 'empty',
    targetName = '',
    result = null,
    missing = [],
    brewEnabled = false,
    brewInFlight = false,
    lastBrew = null,
    onClear = null,
    onAdd = null,
    onRemoveOne = null,
    onRemoveAll = null,
    onBrew = null,
    onDrop = null,
  } = $props();

  // Chip keyboard parity: Enter/Space add one; Shift+Enter/Shift+Space remove one (the
  // keyboard/touch analogue of the right-click remove-one gesture). `preventDefault()`
  // stops the button's native click, so one key press is one action.
  function handleChipKeydown(event, componentId) {
    if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar') return;
    event.preventDefault();
    if (event.shiftKey) onRemoveOne?.(componentId);
    else onAdd?.(componentId);
  }

  let dragOver = $state(false);

  const STATUS_KEYS = {
    empty: 'FABRICATE.App.Alchemy.Status.Empty',
    assembling: 'FABRICATE.App.Alchemy.Status.Assembling',
    ready: 'FABRICATE.App.Alchemy.Status.Ready',
    untried: 'FABRICATE.App.Alchemy.Status.Untried',
    'no-reaction': 'FABRICATE.App.Alchemy.Status.NoReaction',
  };
  const STATUS_ICONS = {
    empty: 'fa-circle-info',
    assembling: 'fa-layer-group',
    ready: 'fa-circle-check',
    untried: 'fa-wand-sparkles',
    'no-reaction': 'fa-ban',
  };

  const statusText = $derived(
    localize(STATUS_KEYS[mode] ?? STATUS_KEYS.empty, { name: targetName })
  );
  const statusIcon = $derived(STATUS_ICONS[mode] ?? STATUS_ICONS.empty);

  const brewLabel = $derived.by(() => {
    if (mode === 'ready')
      return localize('FABRICATE.App.Alchemy.BrewAction.Ready', { name: targetName });
    if (mode === 'untried') return localize('FABRICATE.App.Alchemy.BrewAction.Experiment');
    if (mode === 'no-reaction')
      return localize('FABRICATE.App.Alchemy.BrewAction.ExperimentAnyway');
    if (mode === 'assembling') return localize('FABRICATE.App.Alchemy.BrewAction.AddMissing');
    return localize('FABRICATE.App.Alchemy.BrewAction.Default');
  });
  const brewIcon = $derived.by(() => {
    if (mode === 'ready') return 'fa-mortar-pestle';
    if (mode === 'untried') return 'fa-wand-sparkles';
    if (mode === 'no-reaction') return 'fa-flask';
    if (mode === 'assembling') return 'fa-lock';
    return 'fa-mortar-pestle';
  });

  const showResult = $derived((mode === 'ready' || mode === 'assembling') && result);
  const showUnknown = $derived(mode === 'untried');
  const showMissing = $derived(mode === 'assembling' && missing.length > 0);

  // Brew status → tone + icon: the failed and interrupted states warn, never success-green or a
  // fizzle's danger; `brewing` (world time) and `started` (Journal) inform.
  const WARNING = ['warning', 'fa-triangle-exclamation'];
  const BANNER_LOOKS = {
    success: ['success', 'fa-circle-check'],
    'tiered-tier': ['success', 'fa-circle-check'],
    'produced-on-failure': WARNING,
    'check-failed': WARNING,
    interrupted: WARNING,
    brewing: ['info', 'fa-hourglass-half'],
    started: ['info', 'fa-book-open'],
  };
  // The copy these statuses take, and its discovery variant; the outcome words them, not a message.
  const BANNER_COPY = {
    brewing: 'FABRICATE.App.Alchemy.Banner.Brewing',
    started: 'FABRICATE.App.Alchemy.Banner.Started',
    interrupted: 'FABRICATE.App.Alchemy.Banner.Interrupted',
    'produced-on-failure': 'FABRICATE.App.Alchemy.Banner.ProducedOnFailure',
    'check-failed': 'FABRICATE.App.Alchemy.Banner.CheckFailed',
  };
  const DISCOVERED_COPY = {
    brewing: 'FABRICATE.App.Alchemy.Banner.DiscoveredBrewing',
    started: 'FABRICATE.App.Alchemy.Banner.DiscoveredStarted',
    interrupted: 'FABRICATE.App.Alchemy.Banner.DiscoveredInterrupted',
    'produced-on-failure': 'FABRICATE.App.Alchemy.Banner.DiscoveredOnFailure',
    'check-failed': 'FABRICATE.App.Alchemy.Banner.DiscoveredCheckFailed',
  };
  const bannerStatus = $derived(lastBrew?.status ?? null);
  const bannerLook = $derived(BANNER_LOOKS[bannerStatus] ?? ['danger', 'fa-circle-xmark']);
  const bannerTone = $derived(bannerLook[0]);
  const bannerIcon = $derived(bannerLook[1]);

  const bannerText = $derived.by(() => {
    if (!lastBrew) return '';
    if (BANNER_COPY[bannerStatus]) {
      const name = lastBrew.discovered;
      return name
        ? localize(DISCOVERED_COPY[bannerStatus], { name })
        : localize(BANNER_COPY[bannerStatus]);
    }
    if (bannerStatus === 'success' || bannerStatus === 'tiered-tier') {
      if (lastBrew.discovered) {
        return localize('FABRICATE.App.Alchemy.Banner.Discovered', { name: lastBrew.discovered });
      }
      if (bannerStatus === 'tiered-tier') {
        return lastBrew.message || localize('FABRICATE.App.Alchemy.Banner.TieredTier');
      }
      return lastBrew.message || localize('FABRICATE.App.Alchemy.Banner.Brewed');
    }
    if (bannerStatus === 'refused') return lastBrew.message;
    return lastBrew.message || localize('FABRICATE.App.Alchemy.Banner.Fizzled');
  });

  function handleDrop(data) {
    const componentId = data?.componentId;
    if (componentId) onDrop?.(componentId);
  }
</script>

<div class="alchemy-workbench-frame">
  <InspectorCard>
    <div class="alchemy-workbench">
      <div class="alchemy-workbench-head">
        <div class="alchemy-workbench-title">
          <i class="fas fa-mortar-pestle" aria-hidden="true"></i>
          <h2>{localize('FABRICATE.App.Alchemy.Workbench')}</h2>
        </div>
        <Button
          role="ghost"
          data-alchemy-clear=""
          disabled={benchEmpty}
          onclick={() => onClear?.()}
        >
          <i class="fas fa-arrow-rotate-left" aria-hidden="true"></i>
          {localize('FABRICATE.App.Alchemy.Clear')}
        </Button>
      </div>
      <p class="alchemy-workbench-intro">{localize('FABRICATE.App.Alchemy.WorkbenchIntro')}</p>

      <!-- The drop zone draws no box of its own: the empty panel or the well inside it does. -->
      <div
        class="alchemy-bench"
        class:is-dragover={dragOver}
        role="group"
        aria-label={localize('FABRICATE.App.Alchemy.DropZone')}
        data-alchemy-dropzone
        use:dragDrop={{
          // `is-dragover` is written by the directive above, never by the action: a class only the
          // action adds can leave the scoped rule matching nothing, and silently in this file.
          onActiveChange: (active) => (dragOver = active),
          onDrop: handleDrop,
        }}
      >
        {#if benchEmpty}
          <EmptyState
            icon="fas fa-hand-pointer"
            title={localize('FABRICATE.App.Alchemy.BenchEmptyTitle')}
            hint={localize('FABRICATE.App.Alchemy.BenchEmptyHint')}
          />
        {:else}
          <Well>
            <div class="alchemy-bench-grid">
              {#each benchChips as chip (chip.componentId)}
                {@const actions = localize('FABRICATE.App.Alchemy.ChipActions', {
                  name: chip.name,
                })}
                {#snippet essences()}
                  <EssenceChips essences={chip.essences} />
                {/snippet}
                {#snippet removes()}
                  <button
                    type="button"
                    class="alchemy-chip-remove-one fab-hit-area"
                    data-alchemy-chip-remove-one={chip.componentId}
                    aria-label={localize('FABRICATE.App.Alchemy.RemoveOneComponent', {
                      name: chip.name,
                    })}
                    onclick={() => onRemoveOne?.(chip.componentId)}
                  >
                    <i class="fas fa-minus" aria-hidden="true"></i>
                  </button>
                  <button
                    type="button"
                    class="alchemy-chip-remove fab-hit-area"
                    data-alchemy-chip-remove={chip.componentId}
                    aria-label={localize('FABRICATE.App.Alchemy.RemoveAllComponent', {
                      name: chip.name,
                    })}
                    onclick={() => onRemoveAll?.(chip.componentId)}
                  >
                    <i class="fas fa-xmark" aria-hidden="true"></i>
                  </button>
                {/snippet}
                <ListRow
                  layout="card"
                  class="alchemy-chip"
                  name={chip.name}
                  art={chip.img}
                  icon="fas fa-flask"
                  tint="peach"
                  markSize={38}
                  quantity={`×${chip.qty}`}
                  onOpen={() => onAdd?.(chip.componentId)}
                  openProps={{
                    'data-alchemy-chip': chip.componentId,
                    'aria-label': actions,
                    'aria-keyshortcuts': 'Shift+Enter Shift+Space',
                    title: actions,
                    onkeydown: (event) => handleChipKeydown(event, chip.componentId),
                    oncontextmenu: (event) => {
                      event.preventDefault();
                      onRemoveOne?.(chip.componentId);
                    },
                  }}
                  children={chip.essences?.length ? essences : undefined}
                  trailing={removes}
                />
              {/each}
            </div>
            <div class="alchemy-signature">
              <Kicker as="span">{localize('FABRICATE.App.Alchemy.Signature')}</Kicker>
              <span class="alchemy-signature-text">{signatureText}</span>
            </div>
            {#if benchEssences.length}
              <div class="alchemy-bench-essences" data-alchemy-bench-essences>
                <Kicker as="span">{localize('FABRICATE.App.Alchemy.EssenceTotal')}</Kicker>
                <EssenceChips essences={benchEssences} size="md" />
              </div>
            {/if}
          </Well>
        {/if}
      </div>

      <div
        class="alchemy-status alchemy-status-{mode}"
        data-alchemy-status={mode}
        aria-live="polite"
      >
        <i class="fas {statusIcon}" aria-hidden="true"></i>
        <span>{statusText}</span>
      </div>

      <!-- `Kicker` declares `margin: 0`, so the separation around the label is this wrapper's. -->
      <div class="alchemy-produces-slot">
        <Kicker as="p">{localize('FABRICATE.App.Alchemy.Produces')}</Kicker>
      </div>
      {#if showResult}
        <Well tone={mode === 'ready' ? 'success' : 'accent'} data-alchemy-result="">
          <div class="alchemy-result">
            <Medallion
              art={result.img}
              alt=""
              size={38}
              glyph={15}
              tint="peach"
              icon="fas fa-flask"
            />
            <div class="alchemy-result-meta">
              <div class="alchemy-result-name">{result.name}</div>
              {#if result.essences?.length}
                <EssenceChips essences={result.essences} size="md" />
              {/if}
            </div>
            <span class="alchemy-result-qty">×{result.quantity}</span>
          </div>
        </Well>
      {:else if showUnknown}
        <Callout
          tone="warning"
          icon="fas fa-question"
          title={localize('FABRICATE.App.Alchemy.UnknownReactionTitle')}
          text={localize('FABRICATE.App.Alchemy.UnknownReactionDesc')}
          data-alchemy-unknown=""
        />
      {/if}

      {#if showMissing}
        <div class="alchemy-missing">
          <Well
            tone="info"
            label={localize('FABRICATE.App.Alchemy.StillNeeded')}
            data-alchemy-missing=""
          >
            <div class="alchemy-missing-rows">
              {#each missing as row (row.componentId)}
                <span class="alchemy-missing-chip"
                  >{localize('FABRICATE.App.Alchemy.MissingRow', {
                    name: row.name,
                    need: row.need,
                  })}</span
                >
              {/each}
            </div>
          </Well>
        </div>
      {/if}

      <div class="alchemy-brew-area">
        {#if lastBrew}
          <!-- The wrapper carries the caller's own layout, not the notice's geometry: in the plain
           `.alchemy-brew-area` block this 12px is all that separates the banner from Brew. -->
          <div class="alchemy-banner">
            <Notice
              tone={bannerTone}
              icon="fas {bannerIcon}"
              title={bannerText}
              data-alchemy-banner=""
              data-alchemy-banner-status={bannerStatus}
            />
            <CheckEvidenceRows check={lastBrew?.check ?? null} rolled />
          </div>
        {/if}
        <Button
          role="primary"
          fullWidth
          data-alchemy-brew=""
          disabled={!brewEnabled || brewInFlight}
          onclick={(event) => onBrew?.(event)}
        >
          <i class="fas {brewInFlight ? 'fa-spinner fa-spin' : brewIcon}" aria-hidden="true"></i>
          {brewLabel}
        </Button>
      </div>
    </div>
  </InspectorCard>
</div>

<style>
  /* The frame's one stretched row sizes the card to the column without a rule on the card. */
  .alchemy-workbench-frame {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
    min-height: 0;
  }

  .alchemy-workbench {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    overflow-y: auto;
  }

  .alchemy-workbench-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: var(--fab-space-1);
  }

  .alchemy-workbench-title {
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .alchemy-workbench-title i {
    color: var(--fab-accent);
    font-size: 14px;
  }

  .alchemy-workbench-title h2 {
    margin: 0;
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 18px;
    font-weight: 600;
    color: var(--fab-text);
    border: none;
  }

  .alchemy-workbench-intro {
    margin: 0 0 var(--fab-space-4);
    font-size: 11.5px;
    color: var(--fab-text-muted);
  }

  .alchemy-bench {
    margin-bottom: var(--fab-space-4);
    border-radius: 11px;
  }

  .alchemy-bench.is-dragover {
    outline: 2px solid var(--fab-accent-border);
    outline-offset: 2px;
  }

  .alchemy-bench-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: var(--fab-space-3);
  }

  /* The trailing wrapper is laid over the whole card, so the removes inside it pin to the card's
     top-right corner; it keeps its own stacking above the button's overlay and passes other
     clicks through. The class is doubled so the rule outranks the list sheet's trailing rule whatever the order. */
  :global(.alchemy-chip.alchemy-chip > .fabricate-list-row-trailing) {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .alchemy-chip-remove,
  .alchemy-chip-remove-one {
    position: absolute;
    top: 6px;
    width: 20px;
    height: 20px;
    border-radius: 6px;
    background: var(--fab-surface-soft);
    border: 1px solid var(--fab-border);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--fab-danger-text);
    font-size: 9px;
    cursor: pointer;
    pointer-events: auto;
  }

  .alchemy-chip-remove {
    right: 6px;
  }

  /* The remove-one `−` is the keyboard/touch analogue of the right-click gesture:
     subtle by default, revealed when the chip is hovered or anything inside it is
     focused (so keyboard users can reach it). */
  .alchemy-chip-remove-one {
    /* Beside the ×, clear of the art: its 6px inset, 20px box and an 8px gap between targets. */
    right: 34px;
    color: var(--fab-text-muted);
    opacity: 0;
    transition: opacity var(--fab-motion-control);
  }

  :global(.alchemy-chip:hover) .alchemy-chip-remove-one,
  :global(.alchemy-chip:focus-within) .alchemy-chip-remove-one,
  .alchemy-chip-remove-one:focus-visible {
    opacity: 1;
  }

  .alchemy-chip-remove:focus-visible,
  .alchemy-chip-remove-one:focus-visible {
    outline: 2px solid var(--fab-accent);
    outline-offset: 1px;
  }

  .alchemy-result-meta :global([data-alchemy-essences]) {
    margin-top: var(--fab-space-1);
  }

  .alchemy-signature {
    margin-top: var(--fab-space-4);
    padding-top: var(--fab-space-3);
    border-top: 1px solid var(--fab-border);
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .alchemy-signature-text {
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 11px;
    color: var(--fab-text-secondary);
  }

  .alchemy-bench-essences {
    margin-top: var(--fab-space-2);
    display: flex;
    align-items: center;
    gap: var(--fab-space-2);
    flex-wrap: wrap;
  }

  /* ratchet-exempt(design-system): a resting live status strip; Notice has no neutral tone and falls back to danger */
  .alchemy-status {
    display: flex;
    align-items: center;
    gap: var(--fab-space-3);
    padding: var(--fab-space-3) var(--fab-space-4);
    border-radius: 11px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid var(--fab-border);
    background: var(--fab-surface-soft);
    color: var(--fab-text-muted);
  }

  .alchemy-status-assembling {
    color: var(--fab-info-text);
    background: var(--fab-info-soft);
    border-color: var(--fab-info-border);
  }

  .alchemy-status-ready {
    color: var(--fab-success-text);
    background: var(--fab-success-soft);
    border-color: var(--fab-success-border);
  }

  .alchemy-status-untried {
    color: var(--fab-warning-text);
    background: var(--fab-warning-soft);
    border-color: var(--fab-warning-border);
  }

  .alchemy-status-no-reaction {
    color: var(--fab-danger-text);
    background: var(--fab-danger-soft);
    border-color: var(--fab-danger-border);
  }

  .alchemy-produces-slot {
    margin: var(--fab-space-5) 0 var(--fab-space-3);
  }

  .alchemy-result {
    display: flex;
    align-items: center;
    gap: var(--fab-space-4);
  }

  .alchemy-result-meta {
    flex: 1 1 auto;
    min-width: 0;
  }

  .alchemy-result-name {
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 15px;
    font-weight: 600;
    color: var(--fab-text);
  }

  .alchemy-result-qty {
    font-family: var(--font-body, var(--font-primary, sans-serif));
    font-size: 18px;
    font-weight: 700;
    color: var(--fab-accent);
    flex: 0 0 auto;
  }

  .alchemy-missing {
    margin-top: var(--fab-space-3);
  }

  .alchemy-missing-rows {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-chip);
  }

  .alchemy-missing-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--fab-space-1);
    padding: var(--fab-space-1) var(--fab-space-2);
    border-radius: 999px;
    background: var(--fab-surface);
    border: 1px solid var(--fab-border);
    font-size: 10px;
    font-weight: 600;
    color: var(--fab-text-secondary);
  }

  .alchemy-brew-area {
    margin-top: auto;
    padding-top: var(--fab-space-5);
  }

  /* The separation between this banner and the Brew button, which `.alchemy-brew-area` does
     not provide; everything else is the notice's own geometry. */
  .alchemy-banner {
    display: grid;
    gap: var(--fab-space-2);
    margin-bottom: var(--fab-space-3);
  }
</style>
