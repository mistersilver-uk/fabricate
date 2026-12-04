<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the ListRow and Chip members, shared by the live workpiece and the recipe Preview rather than offered as a vocabulary member -->
<!-- One Crafting Action of the live step (issue 3011, D-9): a card `ListRow` whose press takes one
     Iterative Attempt. It names the action, whether it rolls, what it does, the one note that says
     why it can or cannot be taken, and each cost and hazard it will apply whatever the check gives.
     `materials` (issue 3070) are the card's materials: one with `options` is a `ChoiceOptionList`
     beneath the chips, reporting a pick to `onChooseMaterial(actionId, materialId, optionId)`, one
     with `options: null` the Preview's "Uses" chip, and any other a chip, danger when `short`.
     The recipe editor's Preview passes `note`, `ariaLabel` and `effect` (`{ line, detail }`): the
     note and name replace the derived ones, the line is drawn, and the per-tier `detail` is the
     open button's tooltip, one tier a line, and a visually hidden description, one tier a clause.
     `popup` (`{ id, expanded }`, issue 3144) makes the open button the anchor of a dialog it asks:
     its `id`, `aria-haspopup`, `aria-expanded` and, while expanded, `aria-controls`. With none,
     nothing is added. -->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import { worldTimeLabel } from '../../../../presenters/worldTimeLabel.js';
  import Chip from '../../../components/Chip.svelte';
  import ChoiceOptionList from '../../../components/ChoiceOptionList.svelte';
  import ListRow from '../../../components/ListRow.svelte';

  const K = Object.freeze({
    busy: 'FABRICATE.App.Journal.Iterative.Card.Busy',
    check: 'FABRICATE.App.Journal.Iterative.Card.CheckTag',
    noCost: 'FABRICATE.App.Journal.Iterative.Card.NoCost',
    waiting: 'FABRICATE.App.Journal.Iterative.Card.Waiting',
    resting: 'FABRICATE.App.Journal.Iterative.Card.Resting',
    restOver: 'FABRICATE.App.Journal.Status.restOver',
  });

  /**
   * `state` is `ready`, `busy` or `disabled`; `onPress(actionId, event)` takes the attempt; `now` is
   * the world time a resting card is read at.
   */
  let {
    card,
    state = 'disabled',
    services = null,
    now = NaN,
    onPress = () => {},
    note: noteOverride = '',
    ariaLabel = '',
    effect = null,
    popup = null,
    materials = [],
    onChooseMaterial = () => {},
  } = $props();

  const choices = $derived(materials.filter((entry) => Array.isArray(entry.options)));
  const chips = $derived(materials.filter((entry) => !Array.isArray(entry.options)));

  const busy = $derived(state === 'busy');
  const note = $derived(busy ? 'working' : card.note);
  const noteText = $derived.by(() => {
    if (busy) return card.busyNote;
    if (noteOverride) return noteOverride;
    const resting = card.note === 'resting';
    if (card.note !== 'waiting' && !resting) return card.noteText ?? '';
    const at = Number(card.availableAt);
    if (resting && now >= at) return localize(K.restOver, { label: card.restLabel });
    const components = Number.isFinite(at) ? services?.getWorldTimeComponents?.(at) : null;
    const time = worldTimeLabel(components ?? null, { localize });
    return resting
      ? localize(K.resting, { label: card.restLabel, when: time })
      : localize(K.waiting, { time });
  });
  const ink = $derived(
    busy ? 'info' : ['danger', 'warning'].includes(card.noteTone) ? card.noteTone : 'muted'
  );
  const name = $derived(busy ? localize(K.busy, { action: card.name }) : card.name);
</script>

{#snippet plainBody()}
  <span class={['workpiece-action-note', `is-${ink}`]}>{noteText}</span>
{/snippet}

{#snippet effectBody()}
  <span class={['workpiece-action-note', `is-${ink}`]}>{noteText}</span>
  <span class="workpiece-action-effect">{effect.line}</span>
  <span class="visually-hidden workpiece-action-detail">{effect.detail.split('\n').join('; ')}</span
  >
{/snippet}

<ListRow
  layout="card"
  name={card.name}
  icon={card.icon || 'fas fa-hammer'}
  {busy}
  disabled={state === 'disabled'}
  onOpen={(event) => onPress(card.actionId, event)}
  openProps={{
    'aria-label': ariaLabel || name,
    'data-tooltip-class': effect?.detail ? 'workpiece-action-tooltip' : undefined,
    id: popup?.id,
    'aria-haspopup': popup ? 'dialog' : undefined,
    'aria-expanded': popup ? String(popup.expanded) : undefined,
    'aria-controls': popup?.expanded ? `${popup.id}-popover` : undefined,
  }}
  tooltip={effect?.detail ?? ''}
  asideControls={choices.length > 0}
  class="workpiece-action"
  data-iterative-action={card.actionId}
  data-iterative-card-state={state}
  data-iterative-card-note={note}
  children={effect ? effectBody : plainBody}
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
      {#each chips as entry (entry.id)}
        {#if entry.options === null}
          <Chip density="row" mono data-iterative-preview-uses>{entry.label}</Chip>
        {:else}
          <Chip
            density="row"
            tone={entry.short ? 'danger' : ''}
            mono
            data-iterative-material={entry.id}>{entry.label}</Chip
          >
        {/if}
      {/each}
      {#if card.noCost}<span class="workpiece-action-free">{localize(K.noCost)}</span>{/if}
    </span>
    {#each choices as entry (entry.id)}
      <ChoiceOptionList
        class="workpiece-action-choice"
        slotId={entry.id}
        options={entry.options}
        selectedId={entry.selectedId}
        held={entry.held}
        claimed={entry.claimed}
        candidateReading={entry.candidateReading}
        ariaLabel={entry.ariaLabel}
        onChoose={(materialId, optionId) => onChooseMaterial(card.actionId, materialId, optionId)}
        data-iterative-material-choice={entry.id}
      />
    {/each}
  {/snippet}
</ListRow>

<style>
  .workpiece-action-note {
    display: block;
    font-size: 10px;
    line-height: 1.4;
  }
  /* Secondary, not muted: muted measures under 4.5:1 on the card's hover fill. */
  .workpiece-action-note.is-muted,
  .workpiece-action-free {
    color: var(--fab-text-secondary);
  }
  .workpiece-action-note.is-info {
    color: var(--fab-info-text);
  }
  .workpiece-action-note.is-danger {
    color: var(--fab-danger-text);
    font-weight: 600;
  }
  .workpiece-action-note.is-warning {
    color: var(--fab-warning-text);
    font-weight: 600;
  }
  .workpiece-action-effect {
    display: block;
    font-size: 10px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--fab-text-secondary);
  }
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
  }
  :global(.workpiece-action-choice) {
    margin-top: var(--fab-space-2);
  }
</style>
