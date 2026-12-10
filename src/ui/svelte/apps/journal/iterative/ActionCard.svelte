<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of the ListRow and Chip members, shared by the live workpiece and the recipe Preview rather than offered as a vocabulary member -->
<!--
  One Crafting Action of the live step: a card `ListRow` whose press takes one
  Iterative Attempt, naming the action, its note and each cost and hazard it applies.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `card` | the projected action card | required | carries `actionId`, `name`, `note`, `costs` (danger when `short`), `hazards` |
  | `state` | `ready`, `busy` or `disabled` | `'disabled'` | `busy` swaps the note for the busy copy |
  | `rest` | a `restReading` or `null` | `null` | what a resting card reads; `null` reads empty |
  | `whenOf` | `(at) => string` | `() => ''` | words a world-time moment, as a waiting card names its `availableAt` |
  | `note` | string | `''` | replaces the derived note |
  | `ariaLabel` | string | `''` | replaces the derived name on the open button |
  | `effect` | `{ line, detail }` or `null` | `null` | `line` is drawn; `detail` is the open button's tooltip, one tier a line, and a hidden description, one tier a clause |
  | `popup` | `{ id, expanded }` or `null` | `null` | makes the open button the anchor of a dialog (`aria-haspopup`, `aria-expanded`, `aria-controls` while expanded); `null` adds nothing |
  | `materials` | the card's materials | `[]` | `options` an array draws a `Select` that always opens, refusing each option the sources cannot cover and every option while any attempt saves, `null` the Preview's "Uses" chip, else a chip, danger when `short` |
  | `onChooseMaterial` | function | no-op | see Callbacks |
  | `onPress` | function | no-op | see Callbacks |

  Callbacks:
  - `onPress(actionId, event)` — the open button fired; the caller takes the attempt.
  - `onChooseMaterial(actionId, materialId, optionId)` — a material option was picked.
-->
<script>
  import { localize } from '../../../util/foundryBridge.js';
  import Chip from '../../../components/Chip.svelte';
  import ListRow from '../../../components/ListRow.svelte';
  import Select from '../../../components/Select.svelte';

  const K = Object.freeze({
    busy: 'FABRICATE.App.Journal.Iterative.Card.Busy',
    check: 'FABRICATE.App.Journal.Iterative.Card.CheckTag',
    noCost: 'FABRICATE.App.Journal.Iterative.Card.NoCost',
    waiting: 'FABRICATE.App.Journal.Iterative.Card.Waiting',
  });

  let {
    card,
    state = 'disabled',
    rest = null,
    whenOf = () => '',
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
    if (card.note === 'resting') return rest?.note ?? '';
    if (card.note !== 'waiting') return card.noteText ?? '';
    return localize(K.waiting, { time: whenOf(Number(card.availableAt)) });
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
      <Select
        class="workpiece-action-choice"
        size="inline"
        fill
        value={entry.selectedId || null}
        options={entry.options.map((option) => ({
          value: option.id,
          label: option.label,
          badge: option.badge,
          disabled: option.disabled,
          disabledReason: option.reason,
        }))}
        placeholder={entry.placeholder}
        ariaLabel={entry.ariaLabel}
        triggerProps={{ 'data-iterative-material-choice': entry.id }}
        onChange={(optionId) => onChooseMaterial(card.actionId, entry.id, optionId)}
      />
    {/each}
  {/snippet}
</ListRow>

<style>
  .workpiece-action-note {
    display: block;
    font-size: 10px;
    line-height: 1.4;
    overflow-wrap: break-word;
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
