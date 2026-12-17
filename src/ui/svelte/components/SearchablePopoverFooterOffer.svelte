<!-- Svelte 5 runes mode -->
<!--
  `SearchablePopover`'s query-aware footer row and nothing else: one ghost button in the panel's
  list area, drawn while `action.offer(query)` answers for a non-empty trimmed query, so a caller
  offers to create the entry the query names. An internal part with one caller; the public prop
  table is `SearchablePopover`'s `footerAction` row.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `action` | `{ template, offer, onActivate, keepOpen, hook, disabled }` | — | `offer(query)` is falsy to hide the row, `true` to name it by the trimmed query, or a string naming it; `template`'s `{name}` is that name. |
  | `query` / `close` / `focusSearch` | raw query / dismissal / call | `''` | The panel's own, handed on. |

  Invariants:
  - A press hands `onActivate` `{ close, query, focusSearch }`, `query` being the trimmed one. Under
    `keepOpen` focus returns to the query before it runs and the panel stays; otherwise the panel
    closes after it, focus going back to the trigger. The caller owns busy and failure states.
-->
<script>
  import Button from './Button.svelte';

  let { action, query = '', close, focusSearch } = $props();

  const typed = $derived(String(query ?? '').trim());
  const offered = $derived(typed ? action.offer?.(typed) : false);
  const name = $derived(offered === true ? typed : typeof offered === 'string' ? offered : '');
  const label = $derived(String(action.template ?? '').replaceAll('{name}', () => name));

  function activate() {
    if (action.keepOpen) focusSearch();
    action.onActivate?.({ close, query: typed, focusSearch });
    if (!action.keepOpen) close();
  }
</script>

{#if name}
  <div class="fabricate-picker-footer-offer">
    <!-- ratchet-exempt(design-system): the spread carries one `data-*` hook -->
    <Button
      {...action.hook}
      icon="fa-solid fa-plus"
      role="ghost"
      fullWidth
      title={label}
      disabled={action.disabled === true}
      onclick={activate}
    >
      <span>{label}</span>
    </Button>
  </div>
{/if}
