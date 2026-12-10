<!--
  The warning Crafting Settings draws under the resolution-mode cards while a switch is staged: what
  the switch keeps, marks, drops and deletes, the run block, and the Keep and Save that end it.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `warning` | `modeChangeWarning`'s answer | — | Plain strings, drawn as Svelte text. |
  | `saving` | boolean | `false` | Save reads "Switching…" and swallows a press. |
  | `text` | the host's localizer | — | `(key, fallback)`. |

  Callbacks:
  - `onKeep()` — discards the selection.
  - `onApply()` — saves it, answering whether the write landed; a refusal returns focus to Save.

  Invariants:
  - Save is `unavailable` while `warning.blocked` is set, described by that sentence, and `danger`
    while the migrate row deletes.
-->
<script>
  import Button from '../../../components/Button.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import Notice from '../../../components/Notice.svelte';

  let { warning, saving = false, text, onKeep = () => {}, onApply = async () => false } = $props();

  let applyElement = $state(null);
  const deletes = $derived(
    warning.rows.some((row) => row.id === 'migrate' && row.tone === 'danger')
  );

  async function apply() {
    if (saving || warning.blocked) return;
    if ((await onApply()) === false && applyElement?.isConnected) applyElement.focus();
  }
</script>

{#snippet title()}{warning.title}{/snippet}
{#snippet note()}{warning.body}{/snippet}

<InspectorCard
  tone="accent"
  {title}
  note={warning.body ? note : undefined}
  class="crafting-mode-change"
  role="status"
  data-crafting-mode-change={warning.direction}
>
  <div class="crafting-mode-change-body">
    <ul class="crafting-mode-change-rows">
      {#each warning.rows as row (row.id)}
        <li
          class={`crafting-mode-change-row is-${row.tone}`}
          data-crafting-mode-change-row={row.id}
        >
          <i class={row.icon} aria-hidden="true"></i>
          <span>
            {#if row.head}<strong>{row.head}</strong>{/if}
            {row.text}
          </span>
        </li>
      {/each}
    </ul>
    <div class="crafting-mode-change-actions">
      {#if warning.blocked}
        <div class="crafting-mode-change-blocked">
          <Notice
            tone="danger"
            icon="fas fa-lock"
            title={warning.blocked}
            data-crafting-mode-change-blocked=""
          />
        </div>
      {/if}
      <div class="crafting-mode-change-buttons">
        <Button role="neutral" data-crafting-mode-change-keep="" onclick={() => onKeep()}>
          {warning.keepLabel}
        </Button>
        <Button
          role={deletes ? 'danger' : 'primary'}
          unavailable={Boolean(warning.blocked)}
          description={warning.blocked || ''}
          busy={saving}
          bind:element={applyElement}
          data-crafting-mode-change-apply=""
          onclick={apply}
        >
          {saving
            ? text('FABRICATE.Admin.Manager.Crafting.Settings.ModeChange.Switching', 'Switching…')
            : warning.applyLabel}
        </Button>
      </div>
    </div>
  </div>
</InspectorCard>

<style>
  .crafting-mode-change-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .crafting-mode-change-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .crafting-mode-change-row {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-3);
    font-size: 11px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }

  .crafting-mode-change-row > i {
    flex: 0 0 14px;
    line-height: inherit;
    font-size: 11px;
    text-align: center;
  }

  .crafting-mode-change-row strong {
    font-weight: 600;
    color: var(--fab-text);
  }

  .crafting-mode-change-row.is-success > i {
    color: var(--fab-success);
  }

  .crafting-mode-change-row.is-warning > i {
    color: var(--fab-warning);
  }

  .crafting-mode-change-row.is-danger > i {
    color: var(--fab-danger);
  }

  .crafting-mode-change-row.is-info > i {
    color: var(--fab-info);
  }

  .crafting-mode-change-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .crafting-mode-change-blocked {
    flex: 1 1 220px;
    min-width: 0;
  }

  .crafting-mode-change-buttons {
    display: flex;
    gap: var(--fab-space-2);
    margin-left: auto;
  }
</style>
