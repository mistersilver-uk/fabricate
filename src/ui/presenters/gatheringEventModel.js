/** The player-safe read models of a place's composed events. */
import {
  iterableToArray,
  normalizeStringList,
  stringOrEmpty,
  stringOrNull,
} from '../../systems/gatheringEngineInternals.js';

/**
 * The static chance that at least one enabled event triggers on an attempt, `1 - ∏(1 - rate)`,
 * from the composed `dropRate`s; modifiers and event selection are ignored. `0` with no event.
 */
export function environmentEventChance(environment) {
  const events = iterableToArray(environment?.events).filter((event) => event?.enabled !== false);
  if (events.length === 0) return 0;
  const missAll = events.reduce((product, event) => {
    const rate = Math.min(100, Math.max(0, Number(event?.dropRate) || 0));
    return product * (1 - rate / 100);
  }, 1);
  return 1 - missAll;
}

/**
 * One event as the events list and inspector read it: identity, danger tags and their `risk`, a
 * static 0–1 `chance`, and its matching criteria, each empty meaning "any". Modifier internals are
 * never surfaced.
 *
 * @param {object} event A composed event.
 * @param {(biomes: string[]) => object[]} resolveBiomeTags Biome display metadata for the ids.
 */
export function gatheringEventModel(event, resolveBiomeTags) {
  const dangerTags = normalizeStringList(event?.dangerTags);
  const biomes = normalizeStringList(event?.biomes);
  return {
    id: stringOrNull(event?.id),
    name: stringOrEmpty(event?.name),
    description: stringOrEmpty(event?.description),
    img: stringOrNull(event?.img),
    dangerTags,
    risk: dangerTags[0] || 'safe',
    chance: Math.min(1, Math.max(0, (Number(event?.dropRate) || 0) / 100)),
    weather: normalizeStringList(event?.weather),
    timeOfDay: normalizeStringList(event?.timeOfDay),
    biomes,
    biomeTags: resolveBiomeTags(biomes),
    linkedSceneUuid: stringOrNull(event?.linkedSceneUuid),
  };
}
