<!-- Svelte 5 runes mode -->
<!--
  The Preview's running face: the Last session with its latest press, then the Actions heading,
  the check's mode control, the action cards and the outcome chooser. It renders its two sections
  with no wrapper, so they stay direct children of the step card's grid.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `last` | `iterativePreviewModel().last` | required | The latest press as `PreviewLatestAttempt` reads it. |
  | `cards` | `iterativePreviewModel().cards` | required | One entry per allowed action. |
  | `checks` | `iterativePreviewModel().checks` | required | The mode control's labels, or `null` with no usable check. |
  | `fxKey` | string | required | The key to the outcome amounts, `''` for none. |
  | `noActions` | string | required | The note shown when the step allows no action, `''` otherwise. |
  | `pendingActionId` | string \| `null` | `null` | The action whose Roll is awaited: its card is busy, and every other control is disabled. |
  | `mode` | `'roll'` \| `'choose'` | `'roll'` | How a checked press decides its check; in Choose each press asks for its own outcome. |
  | `choosing` | string \| `null` | `null` | Bindable. The card whose outcome chooser was asked for; the caller keeps it across faces. |
  | `lastOpened` | string \| `null` | `null` | Bindable. The card the chooser was last opened for; the caller keeps it across faces. |
  | `text` | `(key, fallback) => string` | required | The editor's localizer. |

  Callbacks:
  - `onPress(actionId, { outcomeId })` — a press, at the outcome it chose in Choose mode (`null` otherwise).
  - `onMode(mode)` — the check's mode.

  Invariants:
  - The Actions heading takes focus after a Start with no enabled card, so it sits in a wrapper with
    `tabindex="-1"` that declares `data-keyboard-focus` — pinned by
    `tests/components/recipe-preview-iterative-mounted.test.js`.
  - In Choose mode a ready card with two or more outcomes opens `PreviewOutcomeChooser` instead of
    pressing; it is open only while `choosing` names a card that still asks, and `choosing` is
    cleared the moment it stops doing so.
  - The chooser stays mounted across a close, so Escape or Cancel returns focus to its card.
-->
<script>
  import Kicker from '../../../../../components/Kicker.svelte';
  import SegmentedControl from '../../../../../components/SegmentedControl.svelte';
  import ActionCard from '../../../../journal/iterative/ActionCard.svelte';
  import PreviewLatestAttempt from './PreviewLatestAttempt.svelte';
  import PreviewOutcomeChooser from './PreviewOutcomeChooser.svelte';

  let {
    last,
    cards,
    checks,
    fxKey,
    noActions,
    pendingActionId = null,
    mode = 'roll',
    choosing = $bindable(null),
    lastOpened = $bindable(null),
    text,
    onPress = () => {},
    onMode = () => {},
  } = $props();

  const uid = $props.id();
  const cardId = (actionId) =>
    `${uid}-iterative-preview-card-${String(actionId).replaceAll(/[^\w-]/g, '_')}`;

  const busy = $derived(pendingActionId !== null);
  const modes = $derived((checks?.modes ?? []).map((option) => ({ ...option, disabled: busy })));

  function cardState({ actionId, card }) {
    if (busy) return pendingActionId === actionId ? 'busy' : 'disabled';
    return card.enabled ? 'ready' : 'disabled';
  }
  // Each card's state and label are settled here, not in the `{#each}`: a value the item computes
  // is a derived of that item, and a focused card the step's end removes blurs after it is gone.
  const views = $derived(
    cards.map((entry) => {
      const state = cardState(entry);
      const choose = mode === 'choose';
      const names =
        (choose && entry.choices.length === 1 && entry.ariaLabel.takeAt) || entry.ariaLabel;
      const popup = choose && entry.choices.length >= 2 ? cardId(entry.actionId) : null;
      const asks = popup !== null && state === 'ready';
      const open = asks && choosing === entry.actionId;
      return {
        ...entry,
        // The sub-line states costs, hazard and check, so the card draws none of them as chips.
        card: { ...entry.card, costs: [], hazards: [], check: false, noCost: false },
        state,
        asks,
        open,
        popup: popup && { id: popup, expanded: open },
        ariaLabel: state === 'busy' ? names.busy : names.ready,
      };
    })
  );
  const opened = $derived(views.find((entry) => entry.open) ?? null);
  // The chooser stays mounted across a close, so its popover returns focus to the card on Escape or
  // Cancel. Only a different card remounts it, so that card's panel takes focus afresh.
  $effect.pre(() => {
    if (opened) lastOpened = opened.actionId;
  });
  const hinted = $derived(
    mode === 'choose' && views.some((entry) => entry.card.enabled && entry.choices.length >= 2)
  );

  // A panel that stops being open (Roll, the check off, a restart, a busy card, fewer outcomes)
  // forgets its card, so it never reappears when the cause goes.
  $effect(() => {
    if (choosing !== null && !opened) choosing = null;
  });

  /** A press asks first when its card has a choice to make; else it is taken, at its lone outcome. */
  function press(actionId) {
    const entry = views.find((card) => card.actionId === actionId);
    const toggled = choosing === actionId;
    choosing = null;
    if (entry?.asks) {
      if (!toggled) choosing = actionId;
      return;
    }
    const lone = mode === 'choose' && entry?.choices.length === 1 ? entry.choices[0].id : null;
    onPress(actionId, { outcomeId: lone });
  }

  /** Takes `actionId` at `outcomeId`, with focus already on its card, as a card press has it. */
  function pick(actionId, outcomeId) {
    choosing = null;
    document.getElementById(cardId(actionId))?.focus();
    onPress(actionId, { outcomeId });
  }
</script>

<section class="iterative-preview-section">
  <Kicker as="span"
    >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.LastSession', 'Last session')}</Kicker
  >
  <PreviewLatestAttempt {last} {text} />
</section>
<section class="iterative-preview-section">
  <div class="iterative-preview-actions-row">
    <div
      class="iterative-preview-actions-heading"
      tabindex="-1"
      data-keyboard-focus="true"
      data-iterative-preview-actions=""
    >
      <Kicker as="span"
        >{text('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.Actions', 'Actions')}</Kicker
      >
      {#if fxKey}<span class="iterative-preview-fx-key">{fxKey}</span>{/if}
    </div>
    {#if checks}
      <div class="iterative-preview-controls">
        <SegmentedControl
          ariaLabel={checks.modeLabel}
          options={modes}
          value={mode}
          onChange={onMode}
          optionDataAttr="data-iterative-preview-mode-option"
        />
        {#if hinted}
          <span class="iterative-preview-choose-hint" data-iterative-preview-choose-hint=""
            >{text(
              'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ChooseHint',
              'Press a checked action to choose its outcome.'
            )}</span
          >
        {/if}
      </div>
    {/if}
  </div>
  {#if noActions}
    <p class="iterative-preview-no-actions" data-iterative-preview-no-actions="">
      {noActions}
    </p>
  {/if}
  <div class="iterative-preview-cards">
    {#each views as entry (entry.actionId)}
      <ActionCard
        card={entry.card}
        state={entry.state}
        note={entry.note}
        ariaLabel={entry.ariaLabel}
        effect={entry.effect}
        materials={entry.materials}
        popup={entry.popup}
        onPress={press}
      />
    {/each}
  </div>
  {#key lastOpened}
    <PreviewOutcomeChooser
      open={opened !== null}
      anchorId={cardId(lastOpened ?? '')}
      actionName={opened?.card.name ?? ''}
      choices={opened?.choices ?? []}
      onPick={(outcomeId) => pick(lastOpened, outcomeId)}
      onCancel={() => (choosing = null)}
    />
  {/key}
</section>

<style>
  .iterative-preview-section {
    display: grid;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-actions-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-3);
  }
  .iterative-preview-actions-heading {
    display: flex;
    flex: 1 1 16rem;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-fx-key,
  .iterative-preview-choose-hint {
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--fab-text-muted);
  }
  .iterative-preview-choose-hint {
    align-self: center;
  }
  .iterative-preview-controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--fab-space-2);
    min-width: 0;
  }
  .iterative-preview-no-actions {
    margin: 0;
    font-size: 11px;
    color: var(--fab-danger-text);
  }
  .iterative-preview-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    grid-auto-rows: 1fr;
    gap: var(--fab-space-2);
  }
</style>
