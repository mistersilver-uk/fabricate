/**
 * @module craftingRequirementGap
 *
 * What a crafting row is still missing, as tokens and data and never localized text: the surface
 * localizes `kind` and reads `name`, `count` and `quantity` into its own wording.
 * A Tool gap naming no Tool is a group, and `together` marks one holding an alternative of several
 * Tools at once. `almost` is true only when exactly one component group is short, in any quantity, with every
 * Tool held; an essence, a Tool or a tag-only gap never makes a recipe almost craftable.
 */

import { resolvedComponentsFor, resolvedEssencesFor } from '../../systems/scopedEntityReads.js';

export const REQUIREMENT_GAP_KIND = Object.freeze({
  NONE: 'none',
  COMPONENT: 'component',
  COMPONENTS: 'components',
  ESSENCE: 'essence',
  MIXED: 'mixed',
  TOOL: 'tool',
  TOOLS: 'tools',
});

const gap = (fields) => ({
  kind: REQUIREMENT_GAP_KIND.NONE,
  count: 0,
  componentId: null,
  name: null,
  quantity: 0,
  toolId: null,
  almost: false,
  ...fields,
});

/** The gap of a row with nothing missing. */
export const noRequirementGap = () => gap({});

const namesByList = new WeakMap();

function nameIndex(list) {
  let index = namesByList.get(list);
  if (!index) {
    index = new Map(list.map((entry) => [String(entry?.id), String(entry?.name ?? '').trim()]));
    namesByList.set(list, index);
  }
  return index;
}

const nameOrNull = (list, id) => (id ? nameIndex(list).get(String(id)) || null : null);

function toolGap(missingBySet) {
  const lacking = (Array.isArray(missingBySet) ? missingBySet : []).filter(
    (tools) => tools.length > 0
  );
  if (lacking.length === 0) return noRequirementGap();
  const closest = lacking.reduce(
    (best, tools) => (tools.length < best.length ? tools : best),
    lacking[0]
  );
  if (closest.length > 1) return gap({ kind: REQUIREMENT_GAP_KIND.TOOLS, count: closest.length });
  const [tool] = closest;
  return gap({
    kind: REQUIREMENT_GAP_KIND.TOOL,
    count: 1,
    toolId: tool.toolId,
    name: tool.anyOf ? null : tool.name || null,
    ...(tool.together && { together: true }),
  });
}

function singleShortageGap(entry, system) {
  if (entry.kind === 'essence') {
    return gap({
      kind: REQUIREMENT_GAP_KIND.ESSENCE,
      count: 1,
      name: nameOrNull(resolvedEssencesFor(system), entry.essenceId),
      quantity: entry.quantity,
    });
  }
  return gap({
    kind: REQUIREMENT_GAP_KIND.COMPONENT,
    count: 1,
    componentId: entry.componentId,
    name: entry.componentId
      ? nameOrNull(resolvedComponentsFor(system), entry.componentId)
      : entry.description || null,
    quantity: entry.quantity,
    almost: entry.kind === 'component',
  });
}

/** Several short groups: all essences, all components and tags, or some of each. */
function severalKind(shortage) {
  const essences = shortage.filter((entry) => entry.kind === 'essence').length;
  if (essences === 0) return REQUIREMENT_GAP_KIND.COMPONENTS;
  return essences === shortage.length ? REQUIREMENT_GAP_KIND.ESSENCE : REQUIREMENT_GAP_KIND.MIXED;
}

function materialGap(shortage, system) {
  if (!Array.isArray(shortage) || shortage.length === 0) return noRequirementGap();
  if (shortage.length === 1) return singleShortageGap(shortage[0], system);
  const quantity = shortage.reduce((sum, entry) => sum + entry.quantity, 0);
  return gap({ kind: severalKind(shortage), count: shortage.length, quantity });
}

/**
 * The gap of one non-redacted row.
 *
 * @param {object} input
 * @param {object|null} input.materials The availability of the sets whose Tools are held, or `null`
 *   when no material check ran.
 * @param {boolean} input.toolsBlocked Whether no set has all its Tools.
 * @param {object[][]|null} input.missingToolsBySet The Tools each set lacks, read when blocked.
 * @param {object|null} input.system The owning crafting system, for names.
 */
export function deriveRequirementGap({ materials, toolsBlocked, missingToolsBySet, system }) {
  if (toolsBlocked) return toolGap(missingToolsBySet);
  if (!materials || materials.available !== false) return noRequirementGap();
  return materialGap(materials.shortage, system);
}
