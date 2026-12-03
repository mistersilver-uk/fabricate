<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of Notice for the Character Prerequisites the world library no longer holds, shared by the action editor and the Requirements tab rather than offered as a vocabulary member -->
<!--
  One danger notice per Character Prerequisite id the world library no longer holds, each with a
  Remove, shared by the action editor and the recipe editor's Requirements tab. A missing id is
  never a picker token, so the GM sees it as a fault with its one fix.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `ids` | string[] | `[]` | the missing ids, in authored order |
  | `scope` | `'action'` \| `'recipe'` | `'action'` | which hook each notice's wrapper carries: `data-iterative-prerequisite-missing` or `data-iterative-requirement-missing` |
  | `text` | the shell's localizer | — | `(key, fallback)` |
  | `focusFallback` | function | no-op | focuses the caller's next control once no notice is left |

  Callbacks:
  - `onRemove(id)` — the id whose Remove was pressed. Focus then moves to the notice that took its
    place, else the one before it, else `focusFallback()`.
-->
<script>
  import { tick } from 'svelte';

  import Notice from '../../../components/Notice.svelte';
  import { fill } from '../../../../../utils/fillPlaceholders.js';

  let {
    ids = [],
    scope = 'action',
    text = (_key, fallback) => fallback,
    focusFallback = () => {},
    onRemove = () => {},
  } = $props();

  let host = $state(null);

  const detail = $derived(
    text(
      'FABRICATE.Admin.Manager.Iterative.PrerequisiteGone',
      'No longer a character prerequisite.'
    )
  );
  const removeLabel = $derived(
    text('FABRICATE.Admin.Manager.Iterative.PrerequisiteGoneRemove', 'Remove')
  );
  const titleOf = (id) =>
    fill(text('FABRICATE.Admin.Manager.Iterative.PrerequisiteGoneTitle', '{id}'), { id });
  const descriptionOf = (id) =>
    fill(
      text('FABRICATE.Admin.Manager.Iterative.PrerequisiteGoneRemoveDescription', 'Removes {id}.'),
      {
        id,
      }
    );

  async function remove(index, id) {
    onRemove(id);
    await tick();
    const buttons = [...(host?.querySelectorAll('.fab-notice-button') ?? [])];
    const next = buttons[index] ?? buttons[index - 1];
    if (next) next.focus();
    else focusFallback();
  }
</script>

<div class="manager-iterative-prerequisite-missing-list" bind:this={host}>
  {#each ids as id, index (id)}
    <div
      class="manager-iterative-prerequisite-missing"
      data-iterative-prerequisite-missing={scope === 'action' ? id : undefined}
      data-iterative-requirement-missing={scope === 'recipe' ? id : undefined}
    >
      <Notice
        tone="danger"
        title={titleOf(id)}
        {detail}
        action={{
          label: removeLabel,
          description: descriptionOf(id),
          onClick: () => remove(index, id),
        }}
      />
    </div>
  {/each}
</div>

<style>
  .manager-iterative-prerequisite-missing-list {
    display: contents;
  }
</style>
