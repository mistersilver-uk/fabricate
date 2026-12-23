/**
 * The ordered list and the document link field, the tail of `PUBLISHED_COMPONENT_MANIFEST` in its
 * publication order after the list entries: a companion's stage and category ordering, each row
 * opening in place to a body it fills through `handle.slot('body', id)`, and its actor link.
 */
export const ORDERED_AND_LINK_ENTRIES = Object.freeze([
  Object.freeze({
    name: 'SortableList',
    path: 'src/ui/svelte/components/SortableList.svelte',
    version: 1,
    props: Object.freeze({
      items: Object.freeze({ kind: 'data', required: true, keyedBy: 'id' }),
      ariaLabel: Object.freeze({ kind: 'data' }),
      numbered: Object.freeze({ kind: 'data' }),
      removable: Object.freeze({ kind: 'data' }),
      reorderable: Object.freeze({ kind: 'data' }),
      onReorder: Object.freeze({ kind: 'callback', args: 2 }),
      onRemove: Object.freeze({ kind: 'callback', requiredWhen: 'removable', args: 1 }),
      gripLabel: Object.freeze({ kind: 'data' }),
      removeLabel: Object.freeze({ kind: 'data' }),
      announcementTemplate: Object.freeze({ kind: 'data' }),
      expandable: Object.freeze({ kind: 'data' }),
      alwaysOpen: Object.freeze({ kind: 'data' }),
      expandedId: Object.freeze({ kind: 'data' }),
      onToggle: Object.freeze({ kind: 'callback', args: 1 }),
      body: Object.freeze({
        kind: 'itemSlot',
        items: 'items',
        drawnWhen: Object.freeze(['expandable', 'alwaysOpen']),
      }),
      row: Object.freeze({ kind: 'itemSlot', items: 'items' }),
    }),
    rest: true,
    root: 'fabricate',
  }),
  Object.freeze({
    name: 'LinkField',
    path: 'src/ui/svelte/components/ItemDropZone.svelte',
    version: 1,
    props: Object.freeze({
      value: Object.freeze({ kind: 'data' }),
      state: Object.freeze({ kind: 'data' }),
      documentType: Object.freeze({ kind: 'data' }),
      title: Object.freeze({ kind: 'data' }),
      hint: Object.freeze({ kind: 'data' }),
      subline: Object.freeze({ kind: 'data' }),
      emptyIcon: Object.freeze({ kind: 'data' }),
      compact: Object.freeze({ kind: 'data' }),
      showUuid: Object.freeze({ kind: 'data' }),
      disabled: Object.freeze({ kind: 'data' }),
      copyLabel: Object.freeze({ kind: 'data' }),
      unlinkLabel: Object.freeze({ kind: 'data' }),
      relinkLabel: Object.freeze({ kind: 'data' }),
      onDrop: Object.freeze({ kind: 'callback', args: 1 }),
      onCopy: Object.freeze({ kind: 'callback', args: 1 }),
      onUnlink: Object.freeze({ kind: 'callback' }),
      onRelink: Object.freeze({ kind: 'callback' }),
      actions: Object.freeze({ kind: 'data' }),
      onAction: Object.freeze({ kind: 'callback', args: 2 }),
    }),
    rest: false,
    root: 'fabricate',
  }),
]);
