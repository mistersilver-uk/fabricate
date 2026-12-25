<!-- ratchet-exempt(design-system): a composition of the Card, Notice and Button members, shared by Crafting and Gathering settings' staged mode changes rather than offered as a vocabulary member -->
<!--
  A staged system-mode change, drawn under its mode cards as its own card: the change's rows, an
  optional blocking notice, and the Keep and Save that end it. Shared by every settings screen that
  stages a mode.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `warning` | `{ title, body, rows, keepLabel, applyLabel, blocked }` | — | Plain strings, drawn as Svelte text; each row is `{ id, tone, icon, head, text }`. |
  | `saving` | boolean | `false` | Save reads "Switching…" and swallows a press. |

  Callbacks:
  - `onKeep()` — discards the selection.
  - `onApply()` — saves it, answering whether the write landed; a refusal returns focus to Save.

  Rest spread: `{...rest}` lands on the card's `<section>` and carries the caller's `data-*` hook.

  Invariants:
  - On mount and on each new title it scrolls into view (nearest, instant under reduced motion) and
    writes the title into its status region a tick later, so it is announced; focus stays put.
  - Save is `unavailable` while `warning.blocked` is set, described by that sentence, and `danger`
    while a `migrate` row deletes.
-->
<script>
  import Button from '../../components/Button.svelte';
  import InspectorCard from '../../components/InspectorCard.svelte';
  import Notice from '../../components/Notice.svelte';
  import { localizeOr } from '../../util/localizeOr.js';

  let {
    warning,
    saving = false,
    onKeep = () => {},
    onApply = async () => false,
    ...rest
  } = $props();

  let applyElement = $state(null);
  let announcer = $state(null);
  let announced = $state('');

  $effect(() => {
    const title = warning.title;
    const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
    announcer
      ?.closest('section')
      ?.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    // A region announces a change, so the title lands after the panel does.
    const timer = setTimeout(() => (announced = title), 0);
    return () => clearTimeout(timer);
  });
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

<!-- ratchet-exempt(design-system): the spread carries only the caller's `data-*-mode-change` hook -->
<InspectorCard
  tone="accent"
  {title}
  note={warning.body ? note : undefined}
  role="status"
  aria-atomic="false"
  {...rest}
>
  <div class="mode-change-body">
    <span class="visually-hidden" bind:this={announcer} data-mode-change-announcement=""
      >{announced}</span
    >
    <ul class="mode-change-rows">
      {#each warning.rows as row (row.id)}
        <li class={`mode-change-row is-${row.tone}`} data-mode-change-row={row.id}>
          <i class={row.icon} aria-hidden="true"></i>
          <span>
            {#if row.head}<strong>{row.head}</strong>{/if}
            {row.text}
          </span>
        </li>
      {/each}
    </ul>
    <div class="mode-change-actions">
      {#if warning.blocked}
        <div class="mode-change-blocked">
          <Notice
            tone="danger"
            icon="fas fa-lock"
            title={warning.blocked}
            data-mode-change-blocked=""
          />
        </div>
      {/if}
      <div class="mode-change-buttons">
        <Button role="neutral" data-mode-change-keep="" onclick={() => onKeep()}>
          {warning.keepLabel}
        </Button>
        <Button
          role={deletes ? 'danger' : 'primary'}
          unavailable={Boolean(warning.blocked)}
          description={warning.blocked || ''}
          busy={saving}
          bind:element={applyElement}
          data-mode-change-apply=""
          onclick={apply}
        >
          {saving ? localizeOr('FABRICATE.Admin.Manager.ModeChange.Switching') : warning.applyLabel}
        </Button>
      </div>
    </div>
  </div>
</InspectorCard>

<style>
  .mode-change-body {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-3);
    min-width: 0;
  }

  .mode-change-rows {
    display: flex;
    flex-direction: column;
    gap: var(--fab-space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .mode-change-row {
    display: flex;
    align-items: flex-start;
    gap: var(--fab-space-3);
    font-size: 11px;
    line-height: 1.5;
    color: var(--fab-text-secondary);
  }

  .mode-change-row > i {
    flex: 0 0 14px;
    line-height: inherit;
    font-size: 11px;
    text-align: center;
  }

  .mode-change-row strong {
    font-weight: 600;
    color: var(--fab-text);
  }

  .mode-change-row.is-success > i {
    color: var(--fab-success);
  }

  .mode-change-row.is-warning > i {
    color: var(--fab-warning);
  }

  .mode-change-row.is-danger > i {
    color: var(--fab-danger);
  }

  .mode-change-row.is-info > i {
    color: var(--fab-info);
  }

  .mode-change-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--fab-space-2);
  }

  .mode-change-blocked {
    flex: 1 1 220px;
    min-width: 0;
  }

  .mode-change-buttons {
    display: flex;
    gap: var(--fab-space-2);
    margin-left: auto;
  }
</style>
