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

  Callbacks:
  - `onRemove(id)` — the id whose Remove was pressed.
-->
<script>
  import Notice from '../../../components/Notice.svelte';

  let {
    ids = [],
    scope = 'action',
    text = (_key, fallback) => fallback,
    onRemove = () => {},
  } = $props();

  const detail = $derived(
    text(
      'FABRICATE.Admin.Manager.Iterative.PrerequisiteGone',
      'No longer a character prerequisite.'
    )
  );
  const removeLabel = $derived(
    text('FABRICATE.Admin.Manager.Iterative.PrerequisiteGoneRemove', 'Remove')
  );
</script>

{#each ids as id (id)}
  <div
    class="manager-iterative-prerequisite-missing"
    data-iterative-prerequisite-missing={scope === 'action' ? id : undefined}
    data-iterative-requirement-missing={scope === 'recipe' ? id : undefined}
  >
    <Notice
      tone="danger"
      title={id}
      {detail}
      action={{ label: removeLabel, onClick: () => onRemove(id) }}
    />
  </div>
{/each}
