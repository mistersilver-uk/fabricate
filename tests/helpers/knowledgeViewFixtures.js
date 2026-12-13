/** Fixtures for the mounted Knowledge view: raw seam-shaped records run through the real projection. */
import {
  KNOWLEDGE_TAB_RECIPE_ITEMS,
  projectKnowledgeSnapshot,
} from '../../src/ui/svelte/apps/manager/knowledge/knowledgeStudio.js';

export function rawCopy(overrides = {}) {
  return {
    itemId: 'i1',
    itemUuid: 'Actor.a1.Item.i1',
    name: 'Alchemist Cook Book',
    img: 'icons/sundries/books/book-worn-brown.webp',
    quantity: 1,
    definitionId: 'ri1',
    definitionName: 'Alchemist Cook Book',
    matchTier: 'identity',
    recipeCount: 2,
    limitUses: true,
    maxUses: 5,
    timesUsed: 1,
    inert: false,
    learnScope: 'perInstance',
    ...overrides,
  };
}

export function rawLearned(overrides = {}) {
  return {
    recipeId: 'r1',
    recipeName: 'Healing Draught',
    recipeImg: 'icons/consumables/potions/bottle-round-corked-red.webp',
    recipeCategory: 'potions',
    craftingSystemId: 'alchemy',
    learnedAt: 1_700_000_000,
    sourceItemUuid: 'Actor.a1.Item.i1',
    sourceOwned: true,
    sourceCapped: true,
    sourceItemName: 'Alchemist Cook Book',
    ...overrides,
  };
}

export function rawCharacter(overrides = {}) {
  return {
    id: 'a1',
    name: 'Aria Thorn',
    img: 'icons/svg/mystery-man.svg',
    ownedCopies: [rawCopy()],
    learnedRecipes: [rawLearned()],
    otherSystemCount: 0,
    orphanCount: 0,
    ...overrides,
  };
}

export function makeKnowledge({
  characters,
  definitionCount = 2,
  systemId = 'alchemy',
  ...options
} = {}) {
  return projectKnowledgeSnapshot(
    { systemId, definitionCount, characters: characters ?? [rawCharacter()] },
    {
      active: true,
      defaultTab: KNOWLEDGE_TAB_RECIPE_ITEMS,
      selectedActorId: 'a1',
      ...options,
    }
  );
}

export function makeProps(overrides = {}) {
  return {
    knowledge: makeKnowledge(),
    selectedSystemName: 'Alchemy',
    onSelectActor: () => {},
    onExpend: () => {},
    onDelete: () => {},
    onErase: () => {},
    onResetSystem: () => {},
    onResetAll: () => {},
    ...overrides,
  };
}
