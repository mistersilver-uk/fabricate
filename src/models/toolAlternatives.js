/**
 * Tool alternatives: `toolAlternatives: [{ id, toolIds }]` on a recipe, step or ingredient set, each
 * entry one any-one-of requirement beside the single `toolIds` (`data-models` § Tool Alternatives).
 */

/** Trimmed, non-empty, deduped id strings; import-free so the mounted-component harness can copy this file. */
function normalizeToolIds(toolIds) {
  if (!Array.isArray(toolIds)) return [];
  return [...new Set(toolIds.map((raw) => String(raw ?? '').trim()).filter(Boolean))];
}

/** `tool-group-<n>` for the first `n` from `from` that no group holds, so the ids stay unique and deterministic. */
function nextFreeId(seen, from) {
  let n = from + 1;
  while (seen.has(`tool-group-${n}`)) n += 1;
  return `tool-group-${n}`;
}

/** The groups with their tool ids trimmed and deduped; a group with none left is dropped, and ids stay unique. */
export function normalizeToolAlternatives(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    const toolIds = normalizeToolIds(entry?.toolIds);
    if (toolIds.length === 0) continue;
    let id = String(entry?.id ?? '').trim();
    if (!id || seen.has(id)) id = nextFreeId(seen, out.length);
    seen.add(id);
    out.push({ id, toolIds });
  }
  return out;
}

/** `{ toolAlternatives }` when any group is authored, else `{}`, so an untouched scope stays byte-identical. */
export const toolAlternativesEntry = (raw) => {
  const toolAlternatives = normalizeToolAlternatives(raw);
  return toolAlternatives.length > 0 ? { toolAlternatives } : {};
};

/** A scope's alternatives as authored on it, `[]` when it has none. */
export const alternativesOf = (scope) =>
  Array.isArray(scope?.toolAlternatives) ? scope.toolAlternatives : [];

/** Every library Tool id a scope names: its single `toolIds` then each group's, deduped, in order. */
export function allToolIdsOf(scope) {
  const ids = [
    ...(Array.isArray(scope?.toolIds) ? scope.toolIds : []),
    ...alternativesOf(scope).flatMap((group) => group.toolIds ?? []),
  ];
  return [...new Set(ids)];
}

const toolName = (tool) => String(tool?.label || tool?.name || tool?.id || '').trim();
const toolImg = (tool) => tool?.img ?? null;

// "or" between alternatives is a language rule, not an authored string: the conjunction, the
// separator and the serial comma all vary by locale, so the list is joined by the formatter bound
// to the language the world runs in, else the platform's.
const DISJUNCTION = Object.freeze({ style: 'long', type: 'disjunction' });
export const joinAlternativeNames = (names) => {
  const i18n = globalThis.game?.i18n;
  const formatter =
    typeof i18n?.getListFormatter === 'function'
      ? i18n.getListFormatter(DISJUNCTION)
      : new Intl.ListFormat(undefined, DISJUNCTION);
  return formatter.format(names);
};

/**
 * The one entry an any-one-of group adds to a scope's resolved Tools: the lone Tool when only one
 * alternative is in the library, `null` when none is, else a stand-in that carries every
 * alternative in `alternatives` and is named for them all. Presence, usage and breakage read
 * the stand-in through its first available alternative (`RecipeManager._buildToolStates`).
 * `nameOf` and `imgOf` name an alternative a library Tool does not label itself, as one linked to a
 * component is; `joinNames` joins the alternatives' names (default: the locale's "or" list).
 */
export function toolAlternativeStandIn(
  group,
  library,
  { nameOf = toolName, imgOf = toolImg, joinNames = joinAlternativeNames } = {}
) {
  const alternatives = (Array.isArray(group?.toolIds) ? group.toolIds : [])
    .map((id) => (Array.isArray(library) ? library.find((tool) => tool?.id === id) : null))
    .filter(Boolean);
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

/** The stand-ins of `groups` that resolve against `library`, in order. */
export const toolAlternativeStandIns = (groups, library, describe) =>
  groups.map((group) => toolAlternativeStandIn(group, library, describe)).filter(Boolean);

/**
 * One state per entry of `tools` from `buildStates(concreteTools)`, which answers one state per
 * concrete Tool: a stand-in takes the state of its first available alternative, else its first,
 * named for the stand-in and carrying every alternative's state under `alternatives`.
 */
export function toolStatesWithAlternatives(tools, buildStates) {
  if (!Array.isArray(tools) || tools.length === 0) return [];
  const states = buildStates(tools.flatMap((tool) => tool?.alternatives ?? [tool]));
  let at = 0;
  return tools.map((tool) => {
    if (!tool?.alternatives) return states[at++];
    const group = states.slice(at, at + tool.alternatives.length);
    at += tool.alternatives.length;
    const chosen = group.find((state) => state?.available === true) ?? group[0];
    return { ...chosen, name: tool.name, alternatives: group };
  });
}
