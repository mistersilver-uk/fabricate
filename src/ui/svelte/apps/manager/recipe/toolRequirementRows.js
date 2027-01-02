/**
 * The Tools tab's rows over one scope's `{ toolIds, toolAlternatives }`: each single Tool and each
 * any-one-of group is one `ChoiceGroup` requirement of `tool` options, so the tab draws the same
 * picker rows as Ingredients. A group's `allOf` entries are options holding their Tools as parts,
 * drawn as the All-of box. A row still choosing its Tool is not data yet, so `pending` (a
 * `{ [key]: blankCount }` map the tab holds) carries it: the key of a group, of a single Tool
 * (`single:<id>`), or of a brand-new row (`new:<n>`). An All-of option still naming a Tool is held
 * beside it under `pair:<key>`, as `{ id, toolIds }` drafts whose `toolIds` hold `null` for a part
 * not yet named.
 */
import { allOfOf, alternativesOf, groupToolIdsOf } from '../../../../../models/toolAlternatives.js';

const SINGLE = 'single:';
const NEW = 'new:';

const optionOf = (toolId) => ({ match: { type: 'tool', toolId: toolId ?? null }, quantity: 1 });
const blanks = (count) => Array.from({ length: Math.max(0, count ?? 0) }, () => optionOf(null));
const toolIdOf = (option) => option?.match?.toolId || null;

const singlesOf = (scope) => (Array.isArray(scope?.toolIds) ? scope.toolIds : []);

const PAIR = 'pair:';
/** Whether an option is an All-of option of parts. */
export const isPairOption = (option) => Array.isArray(option?.allOf);
const isPair = isPairOption;
const pairOption = (entry) => ({
  ...(entry.id && { id: entry.id }),
  allOf: entry.toolIds.map(optionOf),
});
const draftsOf = (pending, key) =>
  Array.isArray(pending[`${PAIR}${key}`]) ? pending[`${PAIR}${key}`] : [];

/** Every Tool id the scope names, in a single, a group or an All-of option, and any held in `pending`. */
export const usedToolIds = (scope, pending = {}) =>
  new Set([
    ...singlesOf(scope),
    ...alternativesOf(scope).flatMap(groupToolIdsOf),
    ...Object.entries(pending)
      .flatMap(([key, held]) => (key.startsWith(PAIR) ? held : []))
      .flatMap((draft) => draft.toolIds)
      .filter(Boolean),
  ]);

/** A requirement's options: its Tools, its All-of options, those still being named, then blank rows. */
const optionsFor = (key, toolIds, pairs, pending) => [
  ...toolIds.map(optionOf),
  ...pairs.map(pairOption),
  ...draftsOf(pending, key).map(pairOption),
  ...blanks(pending[key]),
];

/** The keys of requirements that exist only in `pending`. */
function newKeysOf(pending) {
  const keys = Object.keys(pending).map((key) =>
    key.startsWith(PAIR) ? key.slice(PAIR.length) : key
  );
  return [...new Set(keys)].filter(
    (key) => key.startsWith(NEW) && (pending[key] > 0 || draftsOf(pending, key).length > 0)
  );
}

/** The scope's requirements as `ChoiceGroup` groups: any-one-of groups, singles, then rows being named. */
export function toolRequirementGroups(scope, pending = {}) {
  return [
    ...alternativesOf(scope).map((group) => ({
      id: group.id,
      options: optionsFor(group.id, group.toolIds ?? [], allOfOf(group), pending),
    })),
    ...singlesOf(scope).map((toolId) => ({
      id: `${SINGLE}${toolId}`,
      options: optionsFor(`${SINGLE}${toolId}`, [toolId], [], pending),
    })),
    ...newKeysOf(pending).map((key) => ({ id: key, options: optionsFor(key, [], [], pending) })),
  ];
}

/** `pending` with one more brand-new row to name. */
export function withNewToolRow(pending, key) {
  return { ...pending, [`${NEW}${key}`]: 1 };
}

const without = (map, key) =>
  Object.fromEntries(Object.entries(map).filter(([k]) => k !== key && k !== `${PAIR}${key}`));

/** `map` holding `blankCount` blank rows and the `drafts` still being named under `key`. */
const holding = (map, key, blankCount, drafts) => ({
  ...without(map, key),
  ...(blankCount > 0 && { [key]: blankCount }),
  ...(drafts.length > 0 && { [`${PAIR}${key}`]: drafts }),
});

const patchOf = (toolIds, toolAlternatives) => ({ toolIds, toolAlternatives });

/** Whether `toolIds` name at least two Tools, each once and none left blank. */
const complete = (toolIds) =>
  toolIds.length >= 2 && toolIds.every(Boolean) && new Set(toolIds).size === toolIds.length;

/**
 * A requirement's All-of option handed back as its parts' list (the last option left, or an
 * ungroup of a lone one): each Tool becomes a single, since Tools needed together are singles, and
 * a part not yet named stays a row to name.
 */
function splitToSingles(scope, pending, id, parts) {
  const removed = removeToolRequirement(scope, pending, id);
  const named = [...new Set(parts.map(toolIdOf).filter(Boolean))];
  const singles = [
    ...removed.patch.toolIds,
    ...named.filter((t) => !removed.patch.toolIds.includes(t)),
  ];
  const blankCount = parts.filter((part) => !toolIdOf(part)).length;
  const key = id.startsWith(NEW) ? id : `${NEW}${id}`;
  return {
    patch: patchOf(singles, removed.patch.toolAlternatives),
    pending: holding(removed.pending, key, blankCount, []),
  };
}

/**
 * The scope patch and next `pending` for requirement `id` edited to `next` (its options after the
 * edit, or the list of parts an All-of option left when it dissolved). Its old entry is removed and
 * its Tools re-placed: none named leaves only the rows still being named; one named is a single
 * Tool, unless a group keeps a row being named; two or more, or an All-of option, make a group,
 * kept under `id` when it was one and else named by `mintId()`. An All-of option with every part
 * named twice over or more is data, and otherwise is held in `pending` until it is.
 */
export function editToolRequirement(scope, pending, id, next, mintId) {
  if (Array.isArray(next)) return splitToSingles(scope, pending, id, next);
  const options = next?.options ?? [];
  const plain = options.filter((option) => !isPair(option));
  const named = [...new Set(plain.map(toolIdOf).filter(Boolean))];
  const blankCount = plain.length - plain.filter(toolIdOf).length;
  const pairs = [];
  const drafts = [];
  for (const option of options) {
    if (!isPair(option)) continue;
    const toolIds = option.allOf.map(toolIdOf);
    if (complete(toolIds)) pairs.push({ id: option.id || mintId(), toolIds });
    else drafts.push({ ...(option.id && { id: option.id }), toolIds });
  }
  const held = blankCount + drafts.length;
  const singles = [...singlesOf(scope)];
  const groups = alternativesOf(scope).map((group) => ({ ...group, toolIds: [...group.toolIds] }));
  const wasSingle = id.startsWith(SINGLE);
  const singleAt = wasSingle ? singles.indexOf(id.slice(SINGLE.length)) : -1;
  const groupAt = groups.findIndex((group) => group.id === id);

  if (named.length === 0 && pairs.length === 0) {
    if (wasSingle) singles.splice(singleAt, 1);
    if (groupAt !== -1) groups.splice(groupAt, 1);
    const key = id.startsWith(NEW) ? id : `${NEW}${id}`;
    return {
      patch: patchOf(singles, groups),
      pending: holding(without(pending, id), key, blankCount, drafts),
    };
  }
  const staysGroup = groupAt !== -1 && held > 0;
  if (named.length === 1 && pairs.length === 0 && !staysGroup) {
    if (wasSingle) singles[singleAt] = named[0];
    else {
      if (groupAt !== -1) groups.splice(groupAt, 1);
      singles.push(named[0]);
    }
    const key = `${SINGLE}${named[0]}`;
    return {
      patch: patchOf(singles, groups),
      pending: holding(without(pending, id), key, blankCount, drafts),
    };
  }
  if (wasSingle) singles.splice(singleAt, 1);
  const groupId = groupAt === -1 ? mintId() : id;
  const entry = { id: groupId, toolIds: named, ...(pairs.length > 0 && { allOf: pairs }) };
  if (groupAt === -1) groups.push(entry);
  else groups[groupAt] = entry;
  return {
    patch: patchOf(singles, groups),
    pending: holding(without(pending, id), groupId, blankCount, drafts),
  };
}

/** The scope patch and next `pending` with requirement `id` gone whole, a group's All-of options too. */
export function removeToolRequirement(scope, pending, id) {
  const singles = singlesOf(scope).filter((toolId) => `${SINGLE}${toolId}` !== id);
  const groups = alternativesOf(scope).filter((group) => group.id !== id);
  return { patch: patchOf(singles, groups), pending: without(pending, id) };
}

/** The first Tool `next` (an edit's options, or an All-of's parts) names, in a part too, else `null`. */
export function firstNamedTool(next) {
  const options = Array.isArray(next) ? next : (next?.options ?? []);
  return (
    options
      .flatMap((option) => (isPair(option) ? option.allOf : [option]))
      .map(toolIdOf)
      .find(Boolean) ?? null
  );
}

/** Whether requirement `group` names `toolId` in a row or in an All-of part. */
export const groupHoldsTool = (group, toolId) =>
  group.options.some((option) =>
    (isPair(option) ? option.allOf : [option]).some((part) => toolIdOf(part) === toolId)
  );
