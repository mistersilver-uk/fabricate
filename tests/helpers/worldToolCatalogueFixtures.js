import assert from 'node:assert/strict';

/** The world Tools Catalogue's mounted-suite fixtures: its systems, its corpus and its CSS roster. */
import { projectWorldScopeEntity } from '../../src/ui/svelte/stores/worldScopeProjection.js';

export const SYSTEMS = [
  { id: 'sys-forge', name: 'Forge' },
  { id: 'sys-alchemy', name: 'Alchemy' },
];

/**
 * A tool world corpus with ONE linked record and ONE that names no source Item.
 *
 * @param {object} [options]
 * @param {object|null} [options.toolBreakage]
 * @returns {object}
 */
export function corpus({ toolBreakage = null, onBreak = null } = {}) {
  return {
    entities: [
      {
        id: 'hammer',
        name: 'Smith Hammer',
        description: 'A hammer.',
        img: 'icons/tools/smithing/hammer-worn-steel-grey.webp',
        originItemUuid: 'Item.hammer-source',
      },
      { id: 'orphan', name: 'Unlinked Awl', description: 'No Item behind it.' },
    ],
    defaults: [
      {
        id: 'hammer',
        breakage: { mode: 'breakageChance', breakageChance: 12 },
        ...(onBreak ? { onBreak } : undefined),
      },
      { id: 'orphan', breakage: { mode: 'limitedUses', maxUses: 3 } },
    ],
    membership: [{ entityId: 'hammer', systemId: 'sys-forge', inherit: {}, enabled: true }],
    ...(toolBreakage ? { toolBreakage } : undefined),
  };
}

/** The components whose scoped CSS sizes the inspector column and the bulk panel inside it. */
const CSS_PATHS = [
  'src/ui/svelte/apps/manager/scoped/EntityListInspectorFrame.svelte',
  'src/ui/svelte/apps/manager/BulkEditPanelShell.svelte',
  'src/ui/svelte/apps/manager/InspectorPanel.svelte',
  'src/ui/svelte/apps/manager/BulkEditSection.svelte',
  'src/ui/svelte/components/SegmentedControl.svelte',
  'src/ui/svelte/components/Callout.svelte',
];
export const INSPECTOR_CSS_PATHS = Object.freeze(CSS_PATHS);

export function scopeFor(options) {
  return projectWorldScopeEntity({
    entityType: 'tool',
    corpus: corpus(options),
    systems: SYSTEMS,
  });
}

/**
 * Tick a row's selection box through its LABEL, which is what a GM clicks.
 *
 * @param {HTMLElement} target the mounted root.
 * @param {string} entityId
 * @returns {void}
 */
export function tick(target, entityId) {
  const input = target.querySelector(`[data-scoped-list-select="${entityId}"]`);
  assert.ok(Boolean(input), `no selection box for ${entityId}`);
  input.click();
}

/**
 * The row ids currently on the page, in the order they are drawn.
 *
 * @param {HTMLElement} target
 * @returns {string[]}
 */
export function rowIds(target) {
  return [...target.querySelectorAll('[data-scoped-list-row]')].map((row) =>
    row.getAttribute('data-scoped-list-row')
  );
}
