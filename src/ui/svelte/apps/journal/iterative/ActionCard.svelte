<!-- Svelte 5 runes mode -->
<!-- One Crafting Action of the live step (issue 3011, D-9): a card `ListRow` whose press takes one
     Iterative Attempt. It names the action, whether it rolls, what it does, the one note that says
     why it can or cannot be taken, and each cost and hazard it will apply whatever the check gives.
     The recipe editor's Preview passes `note`, `ariaLabel` and `effect` (`{ line, detail }`): the
     note and name replace the derived ones, the line is drawn, and the per-tier `detail` keeps its
     line breaks as the open button's tooltip and in a visually hidden node, both described. Any
     other attribute is a caller's hook on the row. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { worldTimeLabel } from '../../../util/worldTimeLabel.js';
  import Chip from '../../../components/Chip.svelte';
  import ListRow from '../../../components/ListRow.svelte';

  const K = Object.freeze({
    busy: 'FABRICATE.App.Journal.Iterative.Card.Busy',
    check: 'FABRICATE.App.Journal.Iterative.Card.CheckTag',
    noCost: 'FABRICATE.App.Journal.Iterative.Card.NoCost',
    waiting: 'FABRICATE.App.Journal.Iterative.Card.Waiting',
  });

  /** `state` is `ready`, `busy` or `disabled`; `onPress(actionId, event)` takes the attempt. */
  let {
    card,
    state = 'disabled',
    services = null,
    onPress = () => {},
    note: noteOverride = '',
    ariaLabel = '',
    effect = null,
    ...hooks
  } = $props();

  const busy = $derived(state === 'busy');
  const note = $derived(busy ? 'working' : card.note);
  const noteText = $derived.by(() => {
    if (busy) return card.busyNote;
    if (noteOverride) return noteOverride;
    if (card.note !== 'waiting') return card.noteText ?? '';
    const at = Number(card.availableAt);
    const components = Number.isFinite(at) ? services?.getWorldTimeComponents?.(at) : null;
    return localize(K.waiting, { time: worldTimeLabel(components ?? null, { localize }) });
  });
  const ink = $derived(busy ? 'info' : card.noteTone === 'danger' ? 'danger' : 'muted');
  const name = $derived(busy ? localize(K.busy, { action: card.name }) : card.name);
  const openProps = $derived({
    'aria-label': ariaLabel || name,
    ...(effect?.detail && {
      'data-tooltip-text': effect.detail,
      'data-tooltip-class': 'workpiece-action-tooltip',
    }),
  });
</script>

{#snippet plainBody()}
  <span class={['workpiece-action-note', `is-${ink}`]}>{noteText}</span>
{/snippet}

{#snippet effectBody()}
  <span class={['workpiece-action-note', `is-${ink}`]}>{noteText}</span>
  <span class="workpiece-action-effect">{effect.line}</span>
  <span class="visually-hidden workpiece-action-detail">{effect.detail}</span>
{/snippet}

<!-- ratchet-exempt(design-system): the spread is a caller's hooks, which the recipe Preview fills with `data-iterative-preview-*` names only -->
<ListRow
  layout="card"
  name={card.name}
  icon={card.icon || 'fas fa-hammer'}
  {busy}
  disabled={state === 'disabled'}
  onOpen={(event) => onPress(card.actionId, event)}
  {openProps}
  class="workpiece-action"
  data-iterative-action={card.actionId}
  data-iterative-card-state={state}
  data-iterative-card-note={note}
  children={effect ? effectBody : plainBody}
  {...hooks}
>
  {#snippet badges()}
    {#if card.check}<Chip density="row" icon="fas fa-dice-d20">{localize(K.check)}</Chip>{/if}
  {/snippet}
  {#snippet meta()}{card.description}{/snippet}
  {#snippet aside()}
    <span class="workpiece-action-costs">
      {#each card.costs ?? [] as cost (cost.costId)}
        <Chip density="row" tone={cost.short ? 'danger' : ''} mono>{cost.label}</Chip>
      {/each}
      {#each card.hazards ?? [] as hazard (hazard.effectId)}
        <Chip density="row" tone="danger" emphasis="lit" mono>{hazard.label}</Chip>
      {/each}
      {#if card.noCost}<span class="workpiece-action-free">{localize(K.noCost)}</span>{/if}
    </span>
  {/snippet}
</ListRow>

<style>
  .workpiece-action-note {
    display: block;
    font-size: 10px;
    line-height: 1.4;
  }
  .workpiece-action-note.is-muted {
    color: var(--fab-text-muted);
  }
  .workpiece-action-note.is-info {
    color: var(--fab-info-text);
  }
  .workpiece-action-note.is-danger {
    color: var(--fab-danger-text);
    font-weight: 600;
  }
  .workpiece-action-effect {
    display: block;
    font-size: 10px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--fab-text-secondary);
  }
  .workpiece-action-detail,
  :global(#tooltip.workpiece-action-tooltip) {
    white-space: pre-line;
  }
  .workpiece-action-costs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-1);
  }
  .workpiece-action-free {
    font-size: 10px;
    color: var(--fab-text-muted);
  }
</style>
