/**
 * A recipe-item "book" teaching more than one page's worth of recipes.
 *
 * @returns {object} an inventory row the detail routes to the book body.
 */
export function makeBookItem() {
  return {
    key: 'sys:book1',
    componentId: 'book1',
    systemId: 'sys',
    name: 'Tome of Distillation',
    img: 'icons/book.webp',
    icon: null,
    tags: [],
    tier: null,
    isEssenceSource: false,
    isTool: false,
    isRecipeItem: true,
    learnable: true,
    totalQuantity: 1,
    sources: [{ actorId: 'a1', actorName: 'Akra', actorImg: null, quantity: 1 }],
    essences: [],
    usedBy: [],
    producedBy: [],
    requiredFor: [],
    contributors: [],
    recipes: Array.from({ length: 7 }, (unused, index) => ({
      id: `br${index}`,
      name: `Book Recipe ${index}`,
      img: null,
      description: '',
      learned: false,
    })),
  };
}

export function makeEssenceItem() {
  return {
    key: 'sys:fire',
    componentId: 'fire',
    name: 'Fire',
    img: null,
    icon: 'fas fa-fire',
    tags: [],
    tier: null,
    isEssenceSource: true,
    isTool: false,
    totalQuantity: 6,
    sources: [{ actorId: 'a1', actorName: 'Akra', actorImg: null, quantity: 6 }],
    essences: [],
    usedBy: [],
    producedBy: [],
    contributors: [{ componentId: 'c1', name: 'Iron', img: 'icons/iron.webp', quantity: 6 }],
  };
}

/** A bulk queue/report entry in the shape the store's `bulkEntries` produces. */
export function bulkEntry(overrides = {}) {
  return {
    key: 'sys:c1',
    name: 'Mordant Gland',
    img: 'icons/gland.webp',
    broken: false,
    systemId: 'sys',
    systemName: 'Alchemy',
    componentId: 'c1',
    systemsCount: 1,
    actorId: 'a1',
    actorName: 'Akra',
    actorQuantity: 7,
    blocked: false,
    blockedReason: null,
    missingTools: [],
    yieldRows: [{ name: 'Shard', img: 'icons/shard.webp', quantity: 2, guaranteedQuantity: 2 }],
    ...overrides,
  };
}
