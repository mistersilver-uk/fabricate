<!-- Svelte 5 runes mode -->
<!--
  The Preview's per-click tier chooser (`ui-entity-editors` § Iterative Recipe Preview): in Choose
  mode, the non-modal dialog an action card opens to ask which of that action's own tiers the
  press takes. One button for each tier, in the check's order, each stating what it changes, then
  a quiet Cancel.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `open` | boolean | `false` | Whether the dialog is drawn. |
  | `anchorId` | string | required | The pressed card button's `id`; the dialog sits against it. |
  | `actionName` | string | required | The action's name, in the dialog's title. |
  | `choices` | `[{ id, name, text }]` | required | The tiers the action can take. |

  Callbacks:
  - `onPick(tierId)` — a tier button was pressed.
  - `onCancel()` — Cancel, Escape or an outside press.

  Invariants:
  - The caller keeps it mounted across a close, so Escape and Cancel return focus to the card (an
    outside press leaves focus where it landed), and keys it by action, so a new card's panel takes
    focus.
  - Each tier button carries `data-iterative-preview-tier="<id>"`.
-->
<script>
  import Button from '../../../../../components/Button.svelte';
  import Popover from '../../../../../components/Popover.svelte';
  import { localizeOr } from '../../../../../util/localizeOr.js';

  const K = Object.freeze({
    title: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ChooseTitle',
    tier: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectTier',
    cancel: 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.ChooseCancel',
  });

  let {
    open = false,
    anchorId,
    actionName,
    choices,
    onPick = () => {},
    onCancel = () => {},
  } = $props();
</script>

{#snippet title()}{localizeOr(K.title, undefined, { action: actionName })}{/snippet}
{#snippet body()}
  {#each choices as choice (choice.id)}
    <Button
      fullWidth
      class="iterative-preview-tier"
      data-iterative-preview-tier={choice.id}
      onclick={() => onPick(choice.id)}
      >{localizeOr(K.tier, undefined, { tier: choice.name, changes: choice.text })}</Button
    >
  {/each}
  <Button role="ghost" fullWidth class="iterative-preview-tier" onclick={onCancel}
    >{localizeOr(K.cancel)}</Button
  >
{/snippet}

<Popover {open} {anchorId} {title} {body} onClose={onCancel} />

<style>
  /* Each label wraps in full, so a long tier reads whole and the button grows to hold it. */
  :global(.fabricate-button.fabricate-button.fabricate-button.iterative-preview-tier) {
    justify-content: flex-start;
    height: auto;
    padding-block: var(--fab-space-2);
    line-height: 1.35;
    text-align: start;
    white-space: normal;
  }
</style>
