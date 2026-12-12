/** World-scope projections and the system roster the `EssenceEditView` rules screens mount with. */

/**
 * A world essence scope projection with one membership record whose two sections differ.
 *
 * @param {{effectSource: boolean, macro: boolean}} inherited per-section inherit switches.
 * @param {boolean} [member]
 * @returns {object}
 */
export function scopeWith(inherited, member = true) {
  return {
    entityType: 'essence',
    sections: ['effectSource', 'macro'],
    enableable: true,
    taggable: false,
    sourceLinked: false,
    hasColorToken: true,
    available: true,
    seeded: { entities: true, defaults: true, membership: true },
    entities: [{ id: 'aether', name: 'Aether' }],
    entries: [
      {
        id: 'aether',
        entity: { id: 'aether', name: 'Aether' },
        defaults: { id: 'aether', effectSource: 'Item.world-ruby', macro: 'Macro.world-bind' },
        membershipCount: 2,
        inheritCounts: { effectSource: 1, macro: 1 },
        hasSourceLink: false,
        systems: [
          { systemId: 'sys-a', systemName: 'Mythwright Forge', member, enabled: true, inherited },
          {
            systemId: 'sys-b',
            systemName: 'Ironblood',
            member: true,
            enabled: true,
            inherited: {},
          },
        ],
      },
    ],
  };
}

export const SCOPE_PROPS = {
  actions: {},
  systems: [
    { id: 'sys-a', name: 'Mythwright Forge' },
    { id: 'sys-b', name: 'Ironblood' },
  ],
  systemId: 'sys-a',
};

/**
 * The world-scope shape the rules-screen tests mount.
 *
 * @param {{effectSource?: boolean, macro?: boolean}} [inherited]
 * @param {boolean} [member]
 * @returns {object}
 */
export function worldScope(inherited = { effectSource: false, macro: false }, member = true) {
  return {
    entityType: 'essence',
    sections: ['effectSource', 'macro'],
    enableable: true,
    taggable: false,
    sourceLinked: false,
    hasColorToken: true,
    available: true,
    seeded: { entities: true, defaults: true, membership: true },
    entities: [{ id: 'aether', name: 'Aether' }],
    entries: [
      {
        id: 'aether',
        entity: { id: 'aether', name: 'Aether', icon: 'fas fa-atom', colorToken: 'lavender' },
        defaults: { id: 'aether', effectSource: 'Item.world-ruby', macro: 'Macro.world-bind' },
        membershipCount: 3,
        inheritCounts: { effectSource: 1, macro: 1 },
        hasSourceLink: false,
        systems: [
          {
            systemId: 'sys-a',
            systemName: 'Karrun Forgecraft',
            member,
            enabled: true,
            inherited,
          },
          {
            systemId: 'sys-b',
            systemName: 'Ironblood',
            member: true,
            enabled: true,
            inherited: {},
          },
          {
            systemId: 'sys-c',
            systemName: 'Saltmarsh',
            member: true,
            enabled: true,
            inherited: {},
          },
        ],
      },
    ],
  };
}

export const ROSTER = [
  { id: 'sys-a', name: 'Karrun Forgecraft' },
  { id: 'sys-b', name: 'Ironblood' },
  { id: 'sys-c', name: 'Saltmarsh' },
];
