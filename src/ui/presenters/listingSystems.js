import { stringOrEmpty, trimStringOrNull } from '../../utils/scalars.js';

/**
 * The crafting systems a listing's summaries belong to, in the order their first recipe appears:
 * `{ id, name, description, img }`. A system with no listed recipe is never named, so a viewer
 * learns of no system through it that a recipe has not already shown them.
 *
 * @param {Array<{ systemId?: string|null }>} summaries
 * @param {(systemId: string) => object|null} getSystem
 */
export function buildListingSystems(summaries, getSystem) {
  const seen = new Set();
  const systems = [];
  for (const summary of Array.isArray(summaries) ? summaries : []) {
    const id = summary?.systemId;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const system = getSystem?.(id) ?? null;
    systems.push({
      id,
      name: stringOrEmpty(system?.name ?? summary.systemName),
      description: stringOrEmpty(system?.description),
      img: trimStringOrNull(system?.img),
    });
  }
  return systems;
}
