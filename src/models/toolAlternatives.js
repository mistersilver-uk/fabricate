/**
 * Tool alternatives: `toolAlternatives: [{ id, toolIds, allOf? }]` on a recipe, step or ingredient
 * set, each entry one any-one-of requirement beside the single `toolIds`, whose `allOf` entries
 * `{ id, toolIds }` are alternatives needing every Tool together (`data-models` § Tool Alternatives).
 */

/** Trimmed, non-empty, deduped id strings; import-free so the mounted-component harness can copy this file. */
function normalizeToolIds(toolIds) {
  if (!Array.isArray(toolIds)) return [];
  return [...new Set(toolIds.map((raw) => String(raw ?? '').trim()).filter(Boolean))];
}

/** `<prefix><n>` for the first `n` from `from` that `seen` lacks, so ids stay unique and deterministic. */
function nextFreeId(seen, from, prefix) {
  let n = from + 1;
  while (seen.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

/** `raw`'s id when it is set and unused, else the next free one; recorded in `seen`. */
function uniqueId(raw, seen, from, prefix) {
  let id = String(raw ?? '').trim();
  if (!id || seen.has(id)) id = nextFreeId(seen, from, prefix);
  seen.add(id);
  return id;
}

/**
 * A group's all-of entries of two or more Tools, each once whatever its order, with unique ids; a
 * one-Tool entry is that Tool, appended to `plain` when it is not there.
 */
function normalizeAllOf(raw, plain) {
  const seen = new Set();
  const sets = new Set();
  const out = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const toolIds = normalizeToolIds(entry?.toolIds);
    if (toolIds.length === 1 && !plain.includes(toolIds[0])) plain.push(toolIds[0]);
    const key = toolIds.toSorted((a, b) => a.localeCompare(b)).join('\u{0}');
    if (toolIds.length < 2 || sets.has(key)) continue;
    sets.add(key);
    out.push({ id: uniqueId(entry?.id, seen, out.length, 'tool-all-of-'), toolIds });
  }
  return out;
}

/**
 * The groups with their tool ids trimmed and deduped and their `allOf` normalized, omitted while
 * empty; a group left with no alternative is dropped, and ids stay unique.
 */
export function normalizeToolAlternatives(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    const toolIds = normalizeToolIds(entry?.toolIds);
    const allOf = normalizeAllOf(entry?.allOf, toolIds);
    if (toolIds.length === 0 && allOf.length === 0) continue;
    const id = uniqueId(entry?.id, seen, out.length, 'tool-group-');
    out.push({ id, toolIds, ...(allOf.length > 0 && { allOf }) });
  }
  return out;
}

/** A copy of normalized groups for `toJSON()`, sharing no array with them. */
export const serializeToolAlternatives = (groups) =>
  (Array.isArray(groups) ? groups : []).map((group) => ({
    ...group,
    toolIds: [...group.toolIds],
    ...(Array.isArray(group.allOf) && {
      allOf: group.allOf.map((entry) => ({ ...entry, toolIds: [...entry.toolIds] })),
    }),
  }));

/** `{ toolAlternatives }` when any group is authored, else `{}`, so an untouched scope stays byte-identical. */
export const toolAlternativesEntry = (raw) => {
  const toolAlternatives = normalizeToolAlternatives(raw);
  return toolAlternatives.length > 0 ? { toolAlternatives } : {};
};

/** A scope's alternatives as authored on it, `[]` when it has none. */
export const alternativesOf = (scope) =>
  Array.isArray(scope?.toolAlternatives) ? scope.toolAlternatives : [];

/** A group's all-of entries as authored, `[]` when it has none. */
export const allOfOf = (group) => (Array.isArray(group?.allOf) ? group.allOf : []);

/** Every Tool id a group names: its own `toolIds`, then each all-of entry's. */
export const groupToolIdsOf = (group) => [
  ...(Array.isArray(group?.toolIds) ? group.toolIds : []),
  ...allOfOf(group).flatMap((entry) => (Array.isArray(entry?.toolIds) ? entry.toolIds : [])),
];

/** Every library Tool id a scope names: its single `toolIds` then each group's, deduped, in order. */
export function allToolIdsOf(scope) {
  const ids = [
    ...(Array.isArray(scope?.toolIds) ? scope.toolIds : []),
    ...alternativesOf(scope).flatMap(groupToolIdsOf),
  ];
  return [...new Set(ids)];
}

const toolName = (tool) => String(tool?.label || tool?.name || tool?.id || '').trim();
const toolImg = (tool) => tool?.img ?? null;

// "or" between alternatives is a language rule, not an authored string: the conjunction, the
// separator and the serial comma all vary by locale, so the list is joined by the formatter bound
// to the language the world runs in, else the platform's.
const DISJUNCTION = Object.freeze({ style: 'long', type: 'disjunction' });
const CONJUNCTION = Object.freeze({ style: 'long', type: 'conjunction' });
const joinWith = (options, names) => {
  const i18n = globalThis.game?.i18n;
  const formatter =
    typeof i18n?.getListFormatter === 'function'
      ? i18n.getListFormatter(options)
      : new Intl.ListFormat(undefined, options);
  return formatter.format(names);
};
export const joinAlternativeNames = (names) => joinWith(DISJUNCTION, names);
/** The names of Tools needed together, joined by the locale's "and" list. */
export const joinAllOfNames = (names) => joinWith(CONJUNCTION, names);

const libraryTool = (library, id) =>
  (Array.isArray(library) ? library.find((tool) => tool?.id === id) : null) ?? null;

/**
 * A group's alternatives in `library`, in stored order: each of its own Tools the library holds,
 * then each all-of entry whose every Tool it holds, as a bundle carrying them in `allOf` and named
 * for them all. An all-of entry missing one Tool is dropped, never narrowed to the rest.
 */
export function groupAlternatives(group, library, describe = {}) {
  const { nameOf = toolName, imgOf = toolImg, joinAll = joinAllOfNames } = describe;
  const plain = normalizeToolIds(group?.toolIds)
    .map((id) => libraryTool(library, id))
    .filter(Boolean);
  const bundles = allOfOf(group).flatMap((entry) => {
    const tools = normalizeToolIds(entry?.toolIds).map((id) => libraryTool(library, id));
    if (tools.length < 2 || tools.some((tool) => !tool)) return [];
    const name = joinAll(tools.map((tool) => nameOf(tool)));
    const id = `all-of:${group?.id ?? ''}:${entry?.id ?? ''}`;
    return [{ id, name, label: name, img: imgOf(tools[0]), componentId: null, allOf: tools }];
  });
  return [...plain, ...bundles];
}

/**
 * The one entry an any-one-of group adds to a scope's resolved Tools: its lone alternative (a Tool,
 * or an all-of bundle whose Tools are each then required) when only one is in the library, `null`
 * when none is, else a stand-in that carries every alternative in `alternatives` and is named for
 * them all. Presence, usage and breakage read the stand-in through its first available alternative
 * (`RecipeManager._buildToolStates`), every Tool of a bundle. `nameOf` and `imgOf` name a Tool the
 * library does not label itself; `joinNames` joins the alternatives' names (default: locale "or").
 */
export function toolAlternativeStandIn(group, library, describe = {}) {
  const { nameOf = toolName, imgOf = toolImg, joinNames = joinAlternativeNames } = describe;
  const alternatives = groupAlternatives(group, library, describe);
  if (alternatives.length <= 1) return alternatives[0] ?? null;
  const name = joinNames(alternatives.map((tool) => nameOf(tool)));
  return {
    id: `alternatives:${group.id}`,
    name,
    label: name,
    img: imgOf(alternatives[0]),
    componentId: null,
    enabled: true,
    alternatives,
  };
}

/**
 * The `{ nameOf, imgOf }` a stand-in takes for library Tools: a Tool's own label, name and image,
 * else its linked component's through `componentName(id)` and `componentImg(id)`, else its id.
 */
export const linkedToolLook = (componentName, componentImg) => ({
  nameOf: (tool) =>
    toolName({ label: tool?.label, name: tool?.name }) ||
    (tool?.componentId ? componentName(tool.componentId) : tool?.id),
  imgOf: (tool) => tool?.img || (tool?.componentId ? componentImg(tool.componentId) : null),
});

/** Each Tool one resolved entry stands for: a bundle's every Tool, else the entry itself. */
export const bundleTools = (entry) => (Array.isArray(entry?.allOf) ? entry.allOf : [entry]);

/** The stand-ins of `groups` that resolve against `library`, in order, a lone bundle as its Tools. */
export const toolAlternativeStandIns = (groups, library, describe) =>
  groups.flatMap((group) => {
    const entry = toolAlternativeStandIn(group, library, describe);
    return entry ? bundleTools(entry) : [];
  });

/**
 * A bundle's state from its Tools' `members`: available only when each is, in need of repair when
 * every one lacking is, named for the bundle and carrying the Tools' states under `members`.
 */
function bundleState(bundle, members) {
  const lacking = members.filter((state) => state?.available !== true);
  return {
    ...(lacking[0] ?? members[0]),
    toolId: bundle.id,
    componentId: null,
    name: bundle.name,
    img: bundle.img,
    available: lacking.length === 0,
    needsRepair: lacking.length > 0 && lacking.every((state) => state?.needsRepair === true),
    members,
  };
}

/**
 * One state per entry of `tools` from `buildStates(concreteTools)`, which answers one state per
 * concrete Tool: a stand-in takes the state of its first available alternative, else its first,
 * named for the stand-in and carrying every alternative's state under `alternatives`; a bundle's
 * state carries each of its Tools' under `members`.
 */
export function toolStatesWithAlternatives(tools, buildStates) {
  if (!Array.isArray(tools) || tools.length === 0) return [];
  const alternativesOfTool = (tool) => tool?.alternatives ?? [tool];
  const states = buildStates(tools.flatMap(alternativesOfTool).flatMap(bundleTools));
  let at = 0;
  const take = (count) => states.slice(at, (at += count));
  const stateOf = (entry) =>
    entry?.allOf ? bundleState(entry, take(entry.allOf.length)) : take(1)[0];
  return tools.map((tool) => {
    if (!tool?.alternatives) return stateOf(tool);
    const group = tool.alternatives.map(stateOf);
    const chosen = group.find((state) => state?.available === true) ?? group[0];
    return { ...chosen, name: tool.name, alternatives: group };
  });
}

/** `entries` with only the first of those `idOf` names one Tool id, so a Tool counts once. */
export function firstPerTool(entries, idOf) {
  const seen = new Set();
  return entries.filter((entry) => {
    const id = idOf(entry);
    if (!id) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/**
 * The concrete states usage, breakage and the check bonus read: each state, a chosen bundle as its
 * Tools', and a Tool both required alone and in the chosen alternative once, the first.
 */
export const usedToolStates = (states) =>
  firstPerTool(
    (Array.isArray(states) ? states : []).flatMap((state) => state?.members ?? [state]),
    (state) => state?.contributionInput?.tool?.id ?? state?.toolId
  );
