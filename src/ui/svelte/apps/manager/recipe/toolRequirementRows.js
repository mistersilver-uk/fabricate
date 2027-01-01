/**
 * The Tools tab's rows over one scope's `{ toolIds, toolAlternatives }`: each single Tool and each
 * any-one-of group is one `ChoiceGroup` requirement of `tool` options, so the tab draws the same
 * picker rows as Ingredients. A row still choosing its Tool is not data yet, so `pending` (a
 * `{ [key]: blankCount }` map the tab holds) carries it: the key of a group, of a single Tool
 * (`single:<id>`), or of a brand-new row (`new:<n>`).
 */
import { allOfOf, alternativesOf, groupToolIdsOf } from '../../../../../models/toolAlternatives.js';

const SINGLE = 'single:';
const NEW = 'new:';

const optionOf = (toolId) => ({ match: { type: 'tool', toolId: toolId ?? null }, quantity: 1 });
const blanks = (count) => Array.from({ length: Math.max(0, count ?? 0) }, () => optionOf(null));
const toolIdOf = (option) => option?.match?.toolId || null;

const singlesOf = (scope) => (Array.isArray(scope?.toolIds) ? scope.toolIds : []);

/** Every Tool id the scope names, in a single or a group, its all-of entries included. */
export const usedToolIds = (scope) =>
  new Set([...singlesOf(scope), ...alternativesOf(scope).flatMap(groupToolIdsOf)]);

/** The scope's requirements as `ChoiceGroup` groups: any-one-of groups, singles, then rows being named. */
export function toolRequirementGroups(scope, pending = {}) {
  return [
    ...alternativesOf(scope).map((group) => ({
      id: group.id,
      options: [...(group.toolIds ?? []).map(optionOf), ...blanks(pending[group.id])],
    })),
    ...singlesOf(scope).map((toolId) => ({
      id: `${SINGLE}${toolId}`,
      options: [optionOf(toolId), ...blanks(pending[`${SINGLE}${toolId}`])],
    })),
    ...Object.keys(pending)
      .filter((key) => key.startsWith(NEW) && pending[key] > 0)
      .map((key) => ({ id: key, options: blanks(pending[key]) })),
  ];
}

/** `pending` with one more brand-new row to name. */
export function withNewToolRow(pending, key) {
  return { ...pending, [`${NEW}${key}`]: 1 };
}

const without = (map, key) => Object.fromEntries(Object.entries(map).filter(([k]) => k !== key));
const withBlanks = (map, key, count) => (count > 0 ? { ...map, [key]: count } : without(map, key));

/**
 * The scope patch and next `pending` for requirement `id` edited to `next` (its options after the
 * edit). Its old entry is removed and its Tools re-placed: none named leaves only the rows still
 * being named; one named is a single Tool, unless a group keeps a row being named; two or more are a
 * group, kept under `id` when it was one and else named by `mintId()`. A group holding all-of
 * entries this editor does not draw stays a group, with them, however many Tools are named.
 */
export function editToolRequirement(scope, pending, id, next, mintId) {
  const options = next?.options ?? [];
  const named = [...new Set(options.map(toolIdOf).filter(Boolean))];
  const blankCount = options.filter((option) => !toolIdOf(option)).length;
  const singles = [...singlesOf(scope)];
  const groups = alternativesOf(scope).map((group) => ({ ...group, toolIds: [...group.toolIds] }));
  const wasSingle = id.startsWith(SINGLE);
  const singleAt = wasSingle ? singles.indexOf(id.slice(SINGLE.length)) : -1;
  const groupAt = groups.findIndex((group) => group.id === id);
  let nextPending = without(pending, id);
  if (groupAt !== -1 && allOfOf(groups[groupAt]).length > 0) {
    groups[groupAt] = { ...groups[groupAt], toolIds: named };
    nextPending = withBlanks(nextPending, id, blankCount);
    return { patch: patchOf(singles, groups), pending: nextPending };
  }

  if (named.length === 0) {
    if (blankCount > 0) nextPending[`${NEW}${id}`] = blankCount;
    if (wasSingle) singles.splice(singleAt, 1);
    if (groupAt !== -1) groups.splice(groupAt, 1);
    return { patch: patchOf(singles, groups), pending: nextPending };
  }
  const staysGroup = groupAt !== -1 && blankCount > 0;
  if (named.length === 1 && !staysGroup) {
    if (wasSingle) singles[singleAt] = named[0];
    else {
      if (groupAt !== -1) groups.splice(groupAt, 1);
      singles.push(named[0]);
    }
    nextPending = withBlanks(nextPending, `${SINGLE}${named[0]}`, blankCount);
    return { patch: patchOf(singles, groups), pending: nextPending };
  }
  if (wasSingle) singles.splice(singleAt, 1);
  const groupId = groupAt === -1 ? mintId() : id;
  const entry = { id: groupId, toolIds: named };
  if (groupAt === -1) groups.push(entry);
  else groups[groupAt] = entry;
  nextPending = withBlanks(nextPending, groupId, blankCount);
  return { patch: patchOf(singles, groups), pending: nextPending };
}

const patchOf = (toolIds, toolAlternatives) => ({ toolIds, toolAlternatives });

/** The scope patch and next `pending` with requirement `id` gone whole, a group's all-of entries too. */
export function removeToolRequirement(scope, pending, id) {
  const singles = singlesOf(scope).filter((toolId) => `${SINGLE}${toolId}` !== id);
  const groups = alternativesOf(scope).filter((group) => group.id !== id);
  return { patch: patchOf(singles, groups), pending: without(pending, id) };
}
