/** The records the page-header census mounts its states over. */

// Named world records, one corpus per leg: a heading is about a name, so an id-only corpus is
// mute. `water` matches the in-system essence the store double publishes, which is what puts the
// essence rules editor into its world-backed branch.
export const WORLD_ESSENCES = Object.freeze([
  Object.freeze({ id: 'water', name: 'Water', icon: 'fas fa-droplet', colorToken: 'azure' }),
  Object.freeze({ id: 'earth', name: 'Earth' }),
]);
export const WORLD_TOOLS = Object.freeze([Object.freeze({ id: 'pick', name: 'Mining Pick' })]);
export const WORLD_COMPONENTS = Object.freeze([Object.freeze({ id: 'vial', name: 'Glass Vial' })]);
// The store double publishes an empty event library by default, and an empty library offers no
// row to open the event editor by.
export const GATHERING_EVENTS = Object.freeze([
  Object.freeze({ id: 'event-thorns', name: 'Thorn Snare', enabled: true, dropRate: 10 }),
]);
// The two world rules libraries, non-empty and of DIFFERENT sizes, because each page's lede is a
// count of its own library and an equal pair would agree with the other's derivation.
export const WORLD_PREREQUISITES = Object.freeze([
  Object.freeze({
    id: 'pre-trained',
    name: 'Trained',
    path: 'skills.cra.rank',
    op: 'gte',
    value: 2,
  }),
  Object.freeze({ id: 'pre-expert', name: 'Expert', path: 'skills.cra.rank', op: 'gte', value: 4 }),
]);
export const WORLD_MODIFIERS = Object.freeze([
  Object.freeze({ id: 'mod-herbalism', label: 'Herbalism', expression: '@skills.nature.value' }),
  Object.freeze({ id: 'mod-forge', label: 'Forge', expression: '@skills.smithing.value' }),
  Object.freeze({ id: 'mod-lore', label: 'Lore', expression: '@skills.arcana.value' }),
]);
// FOUR counts, all different: the hub's lede reads party total, enabled, assigned and the world's
// player characters in one sentence, so equal readings let a swapped thunk pass.
export const WORLD_HUB_PARTIES = Object.freeze([
  Object.freeze({
    id: 'party-one',
    name: 'Wayfarers',
    enabled: true,
    memberCount: 1,
    memberActorUuids: Object.freeze(['Actor.member']),
    memberCards: Object.freeze([{ uuid: 'Actor.member', name: 'Mira', img: '', stale: false }]),
    travelActorUuid: 'Actor.marker',
    travelActor: Object.freeze({ uuid: 'Actor.marker', name: 'Mira', img: '' }),
  }),
  ...['party-two', 'party-three', 'party-four'].map((id, index) =>
    Object.freeze({
      id,
      name: `Watch ${index + 1}`,
      // Three more parties, two of them enabled: four parties, three enabled, one character
      // assigned, two player characters in the world.
      enabled: index < 2,
      memberCount: 0,
      memberActorUuids: Object.freeze([]),
      memberCards: Object.freeze([]),
      travelActorUuid: null,
      travelActor: null,
    })
  ),
]);

/**
 * A world-scope leg, in the shape `adminStore` publishes and the root reads: the corpus under
 * `entities`, and one projected `entry` per record carrying the record itself under `entity`.
 */
export function worldScopeLeg(records) {
  return {
    available: true,
    seeded: { entities: true, defaults: true, membership: true },
    entities: records.map((record) => ({ ...record })),
    entries: records.map((record) => ({
      id: record.id,
      entity: { ...record },
      defaults: null,
      membershipCount: 1,
      systems: [{ systemId: 'alchemy', member: true, enabled: true }],
    })),
  };
}

/** A system resolved iteratively, which is what opens the Crafting counters and actions. */
export const ITERATIVE_SYSTEM = Object.freeze({
  systemCraftingModes: {
    alchemy: {
      resolutionMode: 'iterative',
      visibilityMode: 'global',
      iterative: {
        version: 2,
        counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
        actions: [],
      },
    },
  },
});
