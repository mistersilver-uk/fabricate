<!-- Svelte 5 runes mode -->
<!-- ratchet-exempt(design-system): a composition of InspectorCard, SortableList, EmptyState and Button for the Sessions screen's library cards rather than offered as a vocabulary member -->
<!--
  The frame of one Sessions library card: the empty state, the ordered list, the dashed Add button in
  its footer, the live region and the two focus moves. A card's own rows and body arrive as snippets.

  Props:
  | prop | values | default | contract |
  | --- | --- | --- | --- |
  | `title` | string | — | the card title and the list's accessible name |
  | `note` / `trailing` | snippets | unset | forwarded to InspectorCard |
  | `hooks` | `{ list, row, remove, adder, empty, status, name? }` attribute names | — | the card's `data-*` hooks; `name` is the new row's name input |
  | `items` | entries with `id` | `[]` | the ordered list |
  | `itemLabel(entry)` | function | — | the row name, read before a delete for the announcement |
  | `numbered` / `expandable` / `alwaysOpen` / `reorderable` | booleans | `false` | forwarded to SortableList |
  | `expandedId` / `onToggle(id)` | string / function | `''` / no-op | the open row |
  | `emptyHint` | string | `''` | the inline EmptyState while `items` is empty; `''` draws none |
  | `standIn` | snippet | unset | drawn in place of everything except the live region |
  | `before` / `after` | snippets | unset | content above and below the list |
  | `row` / `body` | snippets | unset | forwarded to SortableList |
  | `adderLabel` / `adderDisabled` | string / boolean | — / `false` | the dashed full-width Add button in the list footer |
  | `onAdd()` | async function → new id or falsy | — | the add |
  | `onReorder(from, to)` | function | — | forwarded |
  | `onRemove(entry)` | async function → boolean | — | `true` once the entry is gone |
  | `deletedText(name)` | function → string | — | the announcement |
  | `...rest` | `data-*` | — | forwarded to InspectorCard |

  Invariants:
  - The live region (`aria-live="polite"`, `hooks.status`) outlives the list and the `standIn`.
  - A delete clears the announcement, waits a tick, then announces `deletedText(name)`, and focuses
    the handle of the row now at the deleted index, else the row before it, else the adder. The
    handle is the disclosure when `expandable`, otherwise the remove control.
  - A successful add calls `onToggle(id)` when `expandable`, then focuses and selects
    `[hooks.name="id"]` once the row is in `items`; with no `hooks.name` it moves no focus.
-->
<script>
  import { tick } from 'svelte';

  import Button from '../../../components/Button.svelte';
  import EmptyState from '../../../components/EmptyState.svelte';
  import InspectorCard from '../../../components/InspectorCard.svelte';
  import SortableList from '../../../components/SortableList.svelte';

  import { focusAfterLibraryDelete, focusRowName } from './libraryRowFocus.js';

  let {
    title,
    note = undefined,
    trailing = undefined,
    hooks,
    items = [],
    itemLabel = () => '',
    numbered = false,
    expandable = false,
    alwaysOpen = false,
    reorderable = false,
    expandedId = '',
    onToggle = () => {},
    emptyHint = '',
    standIn = undefined,
    before = undefined,
    after = undefined,
    row = undefined,
    body = undefined,
    adderLabel,
    adderDisabled = false,
    onAdd,
    onReorder = () => {},
    onRemove,
    deletedText,
    ...rest
  } = $props();

  let root = $state(null);
  let announcement = $state('');
  let pendingId = $state('');

  const listHook = $derived({ [hooks.list]: '' });
  const emptyHook = $derived({ [hooks.empty]: '' });
  const adderHook = $derived({ [hooks.adder]: '' });

  $effect(() => {
    const id = pendingId;
    if (!id || !items.some((item) => item.id === id)) return;
    let live = true;
    tick().then(() => {
      if (!live) return;
      pendingId = '';
      focusRowName(root, `[${hooks.name}="${id}"]`);
    });
    return () => {
      live = false;
    };
  });

  async function add() {
    const id = await onAdd();
    if (!id) return;
    if (expandable) onToggle(id);
    if (hooks.name) pendingId = id;
  }

  async function remove(entry) {
    const index = items.indexOf(entry);
    const name = itemLabel(entry);
    if (!(await onRemove(entry))) return;
    announcement = '';
    await tick();
    announcement = deletedText(name);
    focusAfterLibraryDelete(
      root,
      {
        rowSelector: `[${hooks.row}]`,
        adderSelector: `[${hooks.adder}]`,
        handle: expandable ? '[data-sortable-disclosure]' : '[data-sortable-remove]',
      },
      index
    );
  }
</script>

{#snippet heading()}{title}{/snippet}

<!-- ratchet-exempt(design-system): the spread is the caller's `data-*` hooks, from `hooks` or its own rest, forwarded to the primitive it composes -->
<InspectorCard class="manager-iterative-sessions-card" title={heading} {note} {trailing} {...rest}>
  <div class="manager-iterative-library" bind:this={root}>
    {#if standIn}
      {@render standIn()}
    {:else}
      {#if emptyHint && items.length === 0}
        <!-- ratchet-exempt(design-system): the spread is the caller's `data-*` hooks, from `hooks` or its own rest, forwarded to the primitive it composes -->
        <EmptyState inline hint={emptyHint} {...emptyHook} />
      {/if}
      {@render before?.()}
      <!-- ratchet-exempt(design-system): the spread is the caller's `data-*` hooks, from `hooks` or its own rest, forwarded to the primitive it composes -->
      <SortableList
        {items}
        {itemLabel}
        ariaLabel={title}
        {numbered}
        removable
        {expandable}
        {alwaysOpen}
        {reorderable}
        {expandedId}
        {onToggle}
        {onReorder}
        onRemove={remove}
        {row}
        {body}
        {...listHook}
        rowData={(entry) => ({ [hooks.row]: entry.id })}
        removeData={(entry) => ({ [hooks.remove]: entry.id })}
      >
        {#snippet footer()}
          <li>
            <!-- ratchet-exempt(design-system): the spread is the caller's `data-*` hooks, from `hooks` or its own rest, forwarded to the primitive it composes -->
            <Button
              role="dashed"
              fullWidth
              icon="fas fa-plus"
              disabled={adderDisabled}
              {...adderHook}
              onclick={add}
            >
              {adderLabel}
            </Button>
          </li>
        {/snippet}
      </SortableList>
      {@render after?.()}
    {/if}
    <p class="visually-hidden" aria-live="polite" {...{ [hooks.status]: '' }}>
      {announcement}
    </p>
  </div>
</InspectorCard>

<style>
  .manager-iterative-library {
    display: grid;
    gap: var(--fab-space-3);
    min-width: 0;
  }
</style>
