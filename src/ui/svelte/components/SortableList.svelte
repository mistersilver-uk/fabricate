<!--
  The product's one ordered list: rows whose order is the meaning, which open in place to their
  editing body, and whose adder is the list's own footer. It IS the `library.html` `<SortableList>`
  specimen, whose Svelte API block is the published prop contract — read against this file's
  `$props()`, both ways, by `tests/sortable-list-source-contract.test.js` — and it implements
  `design-system/spec.md`'s "An ordered row opens in place to its editing body" (issue 1512).

  Snippets: `row(item, index)` between the badge and the trailing cluster, `body(item, index)`
  below the row's line, and `footer` as the list's own last child.

  Rest spread:
  - `{...rest}` lands on the list root, written after `class`, and carries a caller's `data-*`
    hook; `class` is appended to the root's own.

  Invariants:
  - The row is never a button: no `role`, no `tabindex`, no `onclick`, because a whole-row button
    would nest this list's own grip, chevrons, disclosure and delete.
  - A collapsed body stays in the DOM under `hidden` and `inert` — one switch,
    `KEEP_COLLAPSED_BODY`, with no prop, per the maintainer's ruling of 2026-09-09.
  - A move reads the name first, returns focus to the control that initiated it (the grip for its
    arrow keys, the pressed chevron for a rocker click, the grip when that chevron has disabled
    itself at an end) and only then writes the live region, which is not announced otherwise.
  - The live region is never gated on `reorderable`; it speaks the caller's `announcement` on each
    new non-empty value after mount, never the mount value, and never clears for an empty one.
    It re-speaks a value only when it differs from what the region shows, which a list move
    between two reverts guarantees.
  - Only the grip arms a drag; any other origin in the row, art or bare text, arms nothing.
  - Rows sharing an id repeat their `data-sortable-*` attributes; that is only safe under `alwaysOpen`
    (as on the recipe Ingredients, Results and Tools tabs), where nothing addresses a row by them.
  - The family is rooted at `fabricate-sortable-list` in `styles/fabricate.css`, never in a scoped
    block.
-->
<script>
  import { untrack } from 'svelte';
  import IconButton from './IconButton.svelte';
  import RowDisclosure from './RowDisclosure.svelte';
  import { localize } from '../util/foundryBridge.js';
  import { reorderAnnouncementText } from '../util/listReorderAnnouncement.js';

  // One switch, no prop: a choice offered per call site is how two defensible behaviours became
  // accidental (maintainer ruling, 2026-09-09; issue 1512).
  const KEEP_COLLAPSED_BODY = true;

  let {
    items = [],
    onReorder = () => {},
    itemLabel = () => '',
    numbered = false,
    removable = false,
    onRemove = () => {},
    reorderable = true,
    expandable = false,
    expandedId = $bindable(''),
    onToggle = () => {},
    alwaysOpen = false,
    row = undefined,
    body = undefined,
    footer = undefined,
    rowClass = () => '',
    rowData = () => ({}),
    removeData = () => ({}),
    ariaLabel = '',
    announcement = '',
    onReorderSettled = () => {},
    itemKey = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const extraClasses = $derived(extraClass ? ` ${extraClass}` : '');

  const MOVE_UP_KEY = 'FABRICATE.Common.SortableList.MoveUp';
  const MOVE_DOWN_KEY = 'FABRICATE.Common.SortableList.MoveDown';
  const REORDER_KEY = 'FABRICATE.Common.SortableList.Reorder';
  const REMOVE_KEY = 'FABRICATE.Common.SortableList.Remove';

  const CONTROL_SIZE = '24';
  const GRIP_ATTR = 'data-sortable-grip';
  const GRIP_SELECTOR = `[${GRIP_ATTR}]`;

  const list = $derived(Array.isArray(items) ? items : []);
  const ordered = $derived(reorderable !== false);
  const hasBody = $derived(Boolean(body) && (alwaysOpen || expandable));

  let dragIndex = $state(-1);
  let spoken = $state('');
  let listElement = $state(null);
  let heard = untrack(() => announcement);

  // The emitted move whose focus has not landed. State, not a local: the effect reads it after the
  // caller has round-tripped the array, which is a later render.
  let pendingMove = $state.raw(null);
  let pendingSentence = $state('');
  let pendingFocusSelector = $state(GRIP_SELECTOR);

  function idOf(item) {
    return String(item?.id ?? '');
  }

  // The row's `{#each}` key: the caller's, for a list whose ids may repeat, else the id or index.
  function keyOf(item, index) {
    return itemKey ? itemKey(item, index) : idOf(item) || index;
  }

  function nameOf(item) {
    return String(itemLabel(item) ?? '');
  }

  /** One composer for every name this list writes, so a control's name is the record's in one place. */
  function named(key, fallback, item) {
    const name = nameOf(item);
    const translated = localize(key, { name });
    return translated && translated !== key ? translated : fallback.replace('{name}', name);
  }

  function isOpen(item) {
    return Boolean(alwaysOpen) || (Boolean(expandable) && expandedId === idOf(item));
  }

  // Disclosure is not render state: under `alwaysOpen` every body renders, and `is-expanded` fires
  // the accent the specimen reserves for the row a GM opened (issue 1512).
  function isDisclosed(item) {
    return Boolean(expandable) && !alwaysOpen && expandedId === idOf(item);
  }

  function bodyId(item) {
    return `fab-sortable-body-${idOf(item)}`;
  }

  // The state half only: the area-scope gate reads a component's family out of its `class`
  // attributes, so the root literal stays in the markup's own template.
  function rowStateClasses(item, index) {
    return [
      isDisclosed(item) ? 'is-expanded' : '',
      dragIndex === index ? 'is-dragging' : '',
      String(rowClass(item, index) || '').trim(),
    ]
      .filter(Boolean)
      .join(' ');
  }

  function rowAttributes(item) {
    const map = rowData(item);
    return map && typeof map === 'object' ? map : {};
  }

  // Spread last onto the delete, so a caller's own `data-*` hook or `disabled` wins: each converted
  // surface addresses its delete by a hook of its own (issue 1512). A `title` is retired, because
  // the delete's tooltip is its name (issue 2541).
  function removeAttributes(item) {
    const map = removeData(item);
    const attributes = map && typeof map === 'object' ? { ...map } : {};
    delete attributes.title;
    return attributes;
  }

  function toggle(item) {
    const id = idOf(item);
    expandedId = expandedId === id ? '' : id;
    onToggle(expandedId);
  }

  /**
   * Emit one move, naming the record before the caller round-trips the array. Null when the move
   * would change nothing.
   */
  function moveFrom(index, target) {
    if (!ordered) return null;
    if (index < 0 || index >= list.length) return null;
    if (target < 0 || target >= list.length || target === index) return null;
    const sentence = reorderAnnouncementText(nameOf(list[index]), target + 1, list.length);
    const item = list[index];
    onReorder(index, target);
    return { id: idOf(item), item, from: index, target, sentence };
  }

  /** Move, follow the row with `selector`'s control, announce once that focus has landed. */
  function moveAndFollow(index, delta, selector) {
    const moved = moveFrom(index, index + delta);
    if (!moved) return;
    pendingMove = moved;
    pendingSentence = moved.sentence;
    pendingFocusSelector = selector;
  }

  /** The grip's arrow keys: focus stays on the grip, which is the control that has it. */
  function moveByKeyboard(index, delta) {
    moveAndFollow(index, delta, GRIP_SELECTOR);
  }

  /** The rocker: focus returns to the chevron the GM pressed rather than jumping to the grip. */
  function moveByRocker(index, delta) {
    moveAndFollow(index, delta, `[data-sortable-move="${delta < 0 ? 'up' : 'down'}"]`);
  }

  /** Arm a drag only when it began on this row's own grip; a Text node origin reads its parent. */
  function armDrag(event, index) {
    // `nodeType`, not `instanceof Element`: a node from another window is not this realm's Element.
    const target = event.target;
    const origin = target?.nodeType === 1 ? target : target?.parentElement;
    const grip = origin?.closest(GRIP_SELECTOR);
    // The grip must sit in this row's own line: a grip a body or nested list carries is not ours.
    const owned =
      grip?.closest('.fabricate-sortable-list-line')?.parentElement === event.currentTarget;
    dragIndex = owned ? index : -1;
  }

  /** The pointer path: the drop lands where the pointer is, so focus is left where it is. */
  function dropOn(targetIndex) {
    const from = dragIndex;
    dragIndex = -1;
    const moved = moveFrom(from, targetIndex);
    if (!moved) return;
    spoken = moved.sentence;
    onReorderSettled();
  }

  function onGripKeydown(event, index) {
    const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    moveByKeyboard(index, delta);
  }

  // Ids may repeat, so the moved row is found by the record, then by the position the move asked
  // for, and only then by id. The record still at its source means the caller has not
  // round-tripped yet, and its row is where the move began.
  function rowOfMoved({ id, item, from, target }) {
    const rows = Array.from(listElement?.children ?? []).filter((element) =>
      element.classList?.contains('fabricate-sortable-list-row')
    );
    let index;
    if (list[target] === item) index = target;
    else if (list[from] === item) index = from;
    else if (idOf(list[target]) === id) index = target;
    else index = list.findIndex((entry) => idOf(entry) === id);
    return rows[index] ?? null;
  }

  // `list` is read so the effect re-runs once the caller has round-tripped the array, which is
  // when the grip is in its new position; the region is written after the focus lands.
  $effect(() => {
    void list;
    if (!pendingMove) return;
    const sentence = pendingSentence;
    const selector = pendingFocusSelector;
    const move = pendingMove;
    pendingMove = null;
    pendingSentence = '';
    pendingFocusSelector = GRIP_SELECTOR;
    const row = rowOfMoved(move);
    const grip = row?.querySelector?.(GRIP_SELECTOR) ?? null;
    const wanted = row?.querySelector?.(selector) ?? null;
    // A chevron that has just disabled itself at an end cannot take focus, so the grip takes it.
    const focusTarget = wanted && wanted.disabled !== true ? wanted : grip;
    focusTarget?.focus?.();
    spoken = sentence;
  });

  $effect(() => {
    if (announcement === heard) return;
    heard = announcement;
    if (announcement) spoken = announcement;
  });
</script>

<ul
  class={`fabricate-sortable-list${extraClasses}`}
  role="list"
  aria-label={ariaLabel || undefined}
  bind:this={listElement}
  {...rest}
>
  {#each list as item, index (keyOf(item, index))}
    <li
      class={`fabricate-sortable-list-row ${rowStateClasses(item, index)}`}
      {...rowAttributes(item)}
      ondragstart={ordered ? (event) => armDrag(event, index) : undefined}
      ondragend={ordered
        ? () => {
            dragIndex = -1;
          }
        : undefined}
      ondragover={ordered ? (event) => event.preventDefault() : undefined}
      ondrop={ordered
        ? (event) => {
            event.preventDefault();
            dropOn(index);
          }
        : undefined}
    >
      <!-- The row's own line carries the row's padding, so a body drawing an edge-to-edge strip can
           run to the row's border. -->
      <div class="fabricate-sortable-list-line">
        {#if ordered}
          <!-- The drag source is the grip, not the whole row: an expanded editing body is not
               something a GM drags. `dragstart` bubbles to the row, which owns the drop. -->
          <IconButton
            class="fabricate-sortable-list-grip"
            size={CONTROL_SIZE}
            draggable={true}
            data-sortable-grip={idOf(item)}
            ariaLabel={named(REORDER_KEY, 'Reorder {name} — use the up and down arrow keys', item)}
            icon="fas fa-grip-vertical"
            onkeydown={(event) => onGripKeydown(event, index)}
          />
        {/if}

        {#if numbered}
          <span class="fabricate-sortable-list-ordinal" data-sortable-ordinal={idOf(item)}
            >{index + 1}</span
          >
        {/if}

        {#if expandable && !alwaysOpen}
          <RowDisclosure
            side="leading"
            expanded={isOpen(item)}
            controls={bodyId(item)}
            ariaLabel={nameOf(item)}
            data-sortable-disclosure={idOf(item) || true}
            onToggle={() => toggle(item)}
          />
        {/if}

        <div class="fabricate-sortable-list-content">{@render row?.(item, index)}</div>

        {#if ordered}
          <span class="fabricate-sortable-list-rocker">
            <IconButton
              class="fabricate-sortable-list-move"
              size={CONTROL_SIZE}
              data-sortable-move="up"
              ariaLabel={named(MOVE_UP_KEY, 'Move {name} up', item)}
              icon="fas fa-chevron-up"
              disabled={index === 0}
              onclick={() => moveByRocker(index, -1)}
            />
            <IconButton
              class="fabricate-sortable-list-move"
              size={CONTROL_SIZE}
              data-sortable-move="down"
              ariaLabel={named(MOVE_DOWN_KEY, 'Move {name} down', item)}
              icon="fas fa-chevron-down"
              disabled={index === list.length - 1}
              onclick={() => moveByRocker(index, 1)}
            />
          </span>
        {/if}

        {#if removable}
          <IconButton
            role="danger"
            class="fabricate-sortable-list-remove"
            size={CONTROL_SIZE}
            data-sortable-remove={idOf(item)}
            ariaLabel={named(REMOVE_KEY, 'Remove {name}', item)}
            icon="fas fa-xmark"
            onclick={() => onRemove(item)}
            {...removeAttributes(item)}
          />
        {/if}
      </div>

      {#if hasBody}
        {#if KEEP_COLLAPSED_BODY || isOpen(item)}
          <div
            class="fabricate-sortable-list-body"
            id={bodyId(item)}
            hidden={!isOpen(item)}
            inert={!isOpen(item)}
          >
            {@render body(item, index)}
          </div>
        {/if}
      {/if}
    </li>
  {/each}

  {#if footer}{@render footer()}{/if}
</ul>

<p class="visually-hidden" aria-live="polite" data-sortable-list-status>{spoken}</p>
