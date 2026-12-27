<!--
  The product's one ordered list: rows whose order is the meaning, which open in place to their
  editing body, and whose adder is the list's own footer. It IS the `library.html` `<SortableList>`
  specimen, whose Svelte API block is the published prop contract — read against this file's
  `$props()`, both ways, by `tests/sortable-list-source-contract.test.js` — and it implements
  `design-system/spec.md`'s "An ordered row opens in place to its editing body".

  Snippets: `row(item, index)` between the badge and the trailing cluster, `body(item, index)`
  below the row's line, and `footer` as the list's own last child. With no `row`, the line draws
  `item.label` over its muted `item.detail`, the published form; `itemLabel` defaults to the label.

  Copy: `gripLabel` and `removeLabel` are a caller's `{name}` templates for the grip and the delete,
  and `announcementTemplate` its `{name}`, `{position}`, `{total}` move sentence; a blank one keeps
  the localized default. `announcedLabel` names the moved item in that sentence, else `itemLabel`. Every word localizes through the `APP_LOCALIZER` context, and a mount with
  none draws the English.

  Rest spread:
  - `{...rest}` lands on the list root, written after `class`, and carries a caller's `data-*`
    hook; `class` is appended to the root's own.

  Invariants:
  - The row is never a button: no `role`, no `tabindex`, no `onclick`, because a whole-row button
    would nest this list's own grip, chevrons, disclosure and delete.
  - A collapsed body stays in the DOM under `hidden` and `inert` — one switch,
    `KEEP_COLLAPSED_BODY`, with no prop.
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
  import { getContext, untrack } from 'svelte';
  import IconButton from './IconButton.svelte';
  import RowDisclosure from './RowDisclosure.svelte';
  import { APP_LOCALIZER } from '../util/appLocalizer.js';
  import { reorderSentence } from '../util/listReorderSentence.js';
  import { formatOrWith, labelOr } from '../util/localizeOrWith.js';

  // One switch, no prop: a choice offered per call site lets two defensible behaviours become
  // accidental.
  const KEEP_COLLAPSED_BODY = true;

  let {
    items = [],
    onReorder = () => {},
    itemLabel = (item) => item?.label ?? '',
    numbered = false,
    removable = false,
    onRemove = () => {},
    reorderable = true,
    expandable = false,
    expandedId = '',
    onToggle = () => {},
    alwaysOpen = false,
    row = undefined,
    body = undefined,
    footer = undefined,
    rowClass = () => '',
    rowData = () => ({}),
    // The row whose `id` it is draws `DataTable`'s selected wash and bar, under `aria-current`.
    selectedId = '',
    // Spread last onto the delete, less any `title`, so a caller's own `data-*` hook or `disabled`
    // wins: each surface addresses its delete by a hook of its own.
    removeData = () => ({}),
    removeIcon = 'fas fa-xmark',
    ariaLabel = '',
    announcement = '',
    onReorderSettled = () => {},
    itemKey = undefined,
    gripLabel = '',
    removeLabel = '',
    announcementTemplate = '',
    // The name the move sentence speaks; a caller whose names carry a position passes the bare one.
    announcedLabel = undefined,
    class: extraClass = '',
    ...rest
  } = $props();

  const extraClasses = $derived(extraClass ? ` ${extraClass}` : '');
  const localizeApp = getContext(APP_LOCALIZER);
  const localizeOr = formatOrWith(localizeApp);
  const labels = $derived({ grip: gripLabel, remove: removeLabel });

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
  function named(key, fallback, item, member = '') {
    return labelOr(labels, localizeOr, member, key, fallback, { name: nameOf(item) });
  }

  function isOpen(item) {
    return Boolean(alwaysOpen) || (Boolean(expandable) && expandedId === idOf(item));
  }

  // Disclosure is not render state: under `alwaysOpen` every body renders, and `is-expanded` fires
  // the accent the specimen reserves for the row a GM opened.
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
      isSelected(item) ? 'is-selected' : '',
      String(rowClass(item, index) || '').trim(),
    ]
      .filter(Boolean)
      .join(' ');
  }

  const isSelected = (item) => selectedId !== '' && idOf(item) === selectedId;

  function toggle(item) {
    const id = idOf(item);
    expandedId = expandedId === id ? '' : id;
    onToggle(expandedId);
  }

  function removeItem(item) {
    onRemove(item);
  }

  /**
   * Name one move before its caller emits it, because the caller round-trips the array and the
   * record at that index afterwards is another. Null when the move would change nothing.
   */
  function moveFrom(index, target) {
    if (!ordered) return null;
    if (index < 0 || index >= list.length) return null;
    if (target < 0 || target >= list.length || target === index) return null;
    const sentence = reorderSentence(
      localizeApp,
      announcedLabel ? String(announcedLabel(list[index]) ?? '') : nameOf(list[index]),
      target + 1,
      list.length,
      announcementTemplate
    );
    const item = list[index];
    return { id: idOf(item), item, from: index, target, sentence };
  }

  /** Follow the moved row with `selector`'s control, announcing once that focus has landed. */
  function follow(moved, selector) {
    pendingMove = moved;
    pendingSentence = moved.sentence;
    pendingFocusSelector = selector;
  }

  /** The rocker: focus returns to the chevron the GM pressed rather than jumping to the grip. */
  function moveByRocker(index, delta) {
    const moved = moveFrom(index, index + delta);
    if (!moved) return;
    onReorder(moved.from, moved.target);
    follow(moved, `[data-sortable-move="${delta < 0 ? 'up' : 'down'}"]`);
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
    onReorder(moved.from, moved.target);
    spoken = moved.sentence;
    onReorderSettled();
  }

  /** The grip's arrow keys: focus stays on the grip, which is the control that has it. */
  function onGripKeydown(event, index) {
    const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const moved = moveFrom(index, index + delta);
    if (!moved) return;
    onReorder(moved.from, moved.target);
    follow(moved, GRIP_SELECTOR);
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
      aria-current={isSelected(item) ? 'true' : undefined}
      {...rowData(item)}
      ondragstart={ordered ? (event) => armDrag(event, index) : undefined}
      ondragend={ordered
        ? () => {
            dragIndex = -1;
          }
        : undefined}
      ondragover={ordered
        ? (event) => {
            // Only a row in the air is claimed, so text dropped on a field in the row lands there.
            if (dragIndex >= 0) event.preventDefault();
          }
        : undefined}
      ondrop={(event) => {
        if (!ordered || dragIndex < 0) return;
        event.preventDefault();
        dropOn(index);
      }}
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
            ariaLabel={named(
              REORDER_KEY,
              'Reorder {name} — use the up and down arrow keys',
              item,
              'grip'
            )}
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

        <div class="fabricate-sortable-list-content">
          {#if row}{@render row(item, index)}{:else}<span class="fabricate-sortable-list-text"
              ><span class="fabricate-sortable-list-label">{item?.label ?? ''}</span
              >{#if item?.detail}<span class="fabricate-sortable-list-detail">{item.detail}</span
                >{/if}</span
            >{/if}
        </div>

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
          <!-- A caller's `title` is dropped: the delete's tooltip is its name. -->
          {@const { title: _title, ...removeHooks } = removeData(item)}
          <IconButton
            role="danger"
            class="fabricate-sortable-list-remove"
            size={CONTROL_SIZE}
            data-sortable-remove={idOf(item)}
            ariaLabel={named(REMOVE_KEY, 'Remove {name}', item, 'remove')}
            icon={removeIcon}
            onclick={() => removeItem(item)}
            {...removeHooks}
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
