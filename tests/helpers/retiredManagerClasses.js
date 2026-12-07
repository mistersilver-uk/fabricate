/**
 * The ten `manager-*` root classes and the `fab-manager-button` token that stay out of live code,
 * each with the root that replaced it and the primitive whose template writes that root.
 * Read by `tests/retired-manager-classes.test.js`.
 */

/** @type {Readonly<Record<string, { root: string, primitive: string }>>} */
export const RETIRED_CLASSES = Object.freeze({
  'manager-button': {
    root: 'fabricate-button',
    primitive: 'src/ui/svelte/components/Button.svelte',
  },
  'manager-icon-button': {
    root: 'fabricate-icon-button',
    primitive: 'src/ui/svelte/components/IconButton.svelte',
  },
  'manager-search': {
    root: 'fabricate-search',
    primitive: 'src/ui/svelte/components/SearchField.svelte',
  },
  'manager-toolbar': {
    root: 'fabricate-filter-bar',
    primitive: 'src/ui/svelte/components/FilterBar.svelte',
  },
  'manager-field': { root: 'fabricate-field', primitive: 'src/ui/svelte/components/Field.svelte' },
  'manager-inspector-card': {
    root: 'fabricate-card',
    primitive: 'src/ui/svelte/components/InspectorCard.svelte',
  },
  'manager-status-toggle': {
    root: 'fabricate-toggle',
    primitive: 'src/ui/svelte/components/StatusToggle.svelte',
  },
  'manager-pagination': {
    root: 'fabricate-pagination',
    primitive: 'src/ui/svelte/components/Pagination.svelte',
  },
  'manager-action-menu': {
    root: 'fabricate-action-menu',
    primitive: 'src/ui/svelte/components/ActionMenu.svelte',
  },
  'manager-modal': { root: 'fabricate-modal', primitive: 'src/ui/svelte/components/Modal.svelte' },
  'fab-manager-button': {
    root: 'fabricate-button',
    primitive: 'src/ui/svelte/components/Button.svelte',
  },
});
