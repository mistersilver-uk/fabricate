/** Duck-typed actors, items, and the uuid document index. */

import {
  installSourceSemantics,
  installUpdateSemantics,
  makeGetFlag,
  makeSetFlag,
  seedFabricateFlag,
} from './labFlags.js';

const PORTRAIT_BASE = '/@foundry-chrome/icons';

/**
 * Foundry's `Document#toObject()`: a deep clone of the document's own source data.
 *
 * @param {object} document The lab document to equip.
 * @returns {object} The same document.
 */
function installToObject(document) {
  document.toObject = () => ({
    _id: document.id,
    name: document.name,
    img: document.img ?? null,
    type: document.type ?? 'loot',
    system: structuredClone(document.system ?? {}),
    flags: structuredClone(document.flags ?? {}),
  });
  return document;
}

/**
 * Foundry's `Document#delete()`: the document removes itself from its parent's collection.
 * Load-bearing: without it no bulk salvage run could complete in the lab.
 *
 * @param {object} item The item to equip.
 * @param {object} actor The actor whose collection holds it.
 * @returns {object} The same item.
 */
function installDeleteSemantics(item, actor) {
  item.delete = async () => {
    const [removed] = await actor.deleteEmbeddedDocuments('Item', [item.id]);
    return removed ?? item;
  };
  return item;
}

/**
 * One owned item. `system.quantity` is where dnd5e keeps stack size, which is what Fabricate reads.
 *
 * @param {string} componentId Component this stack is an instance of.
 * @param {object} component The component definition, for name and image.
 * @param {number} quantity Stack size.
 * @param {number} index Disambiguator for the item id.
 * @returns {object} A duck-typed item.
 */
function ownedItem(componentId, component, quantity, index) {
  const item = {
    // The uuid is what `Ingredient.matches` compares against `originItemUuid`, so it must be the
    // component's OWN declared origin rather than one derived from the id.
    uuid: component?.originItemUuid ?? `Item.${componentId}`,
    id: `item-${componentId}-${index}`,
    name: component?.name ?? componentId,
    img: component?.img ?? null,
    type: 'loot',
    system: { quantity, description: { value: '' } },
    flags: {},
    isOwner: true,
  };
  // Real V13 flag semantics rather than `() => null`.
  item.getFlag = makeGetFlag(item);
  item.setFlag = makeSetFlag(item);
  installUpdateSemantics(item);
  installToObject(item);
  return item;
}

/**
 * One owned copy of a recipe item — a book or scroll in a character's pack.
 *
 * @param {{id: string, uuid: string, name: string, icon: string, usage?: object}} copy Fixture
 * spec.
 * @returns {object} A duck-typed owned item.
 */
function recipeItemCopy({ id, uuid, name, icon, usage = null }) {
  const item = {
    uuid,
    id,
    name,
    img: `${PORTRAIT_BASE}/${icon}`,
    type: 'loot',
    system: { quantity: 1, description: { value: '' } },
    flags: {},
    isOwner: true,
  };
  item.getFlag = makeGetFlag(item);
  item.setFlag = makeSetFlag(item);
  // Same doubly-nested depth as every other Fabricate item flag, and the reason a copy can read
  // "2 of 3 remaining", "Spent" or "Inert" at all: with the flag absent the projection sees zero
  // uses on every copy and the whole chip vocabulary collapses to one face.
  if (usage) seedFabricateFlag(item, ['fabricate', 'recipeItemUsage'], { ...usage });
  installToObject(item);
  return item;
}

/** Owned stacks per actor, keyed by component id. */
const INVENTORIES = {
  'lab-actor-brenna': {
    'sm-iron-ore': 12,
    'sm-copper-ore': 6,
    'sm-iron-ingot': 5,
    'sm-steel-ingot': 4,
    'sm-coal': 9,
    'sm-leather': 3,
    'sm-oak-haft': 4,
    'sm-whetstone': 2,
    'sm-ruby': 1,
    // The world's one BROKEN stack, and still salvageable — see {@link BROKEN_STACKS}.
    'sm-longsword': 1,
    'sm-tool-hammer': 1,
    'sm-tool-anvil': 1,
    'sm-tool-tongs': 1,
    'hb-healing-potion': 2,
    // Routed stock, deliberately ASYMMETRIC.
    'jw-ingot-silver': 2,
    'jw-wire': 2,
    // The multi-step routed batch. Held so `gl-r-lens` reads CRAFTABLE: an empty
    // first step whose materials are missing photographs a missing-materials banner, not the
    // terminal-step Produces row the frame exists to show.
    'gl-silica': 4,
    'gl-soda': 1,
    'rw-bar': 2,
    'rw-chalk': 4,
    // The world's only working routed salvage (`rw-slag` — Jewelry's routed config is the
    // misconfigured fixture).
    'rw-slag': 2,
    // Its required tool. Without this the row is BLOCKED on `toolsUnavailable` rather than
    // queued, which is a different frame entirely — the tools-blocked case already owns that
    // one, and routed mode would have stayed unphotographable.
    'rw-tool-mallet': 1,
    // ONE stack, registered as a component in TWO systems (see SHARED_AIR_SHARD_UUID).
    'sm-air-shard': 1,
    // Progressive salvage lives on herbalism, so its salvageable component has to be held by
    // the actor the inventory opens on — Brenna — or the panel is unreachable.
    'hb-cracked-alembic': 1,
    // The misconfigured (routed, no formula) salvage config.
    'jw-bent-clasp': 1,
  },
  'lab-actor-idrin': {
    'hb-moonleaf': 8,
    'hb-sunroot': 5,
    'hb-bitterbark': 6,
    'hb-frostcap': 3,
    'hb-emberbloom': 2,
    'hb-spring-water': 7,
    'hb-empty-vial': 10,
    'hb-mortar-dust': 4,
    'hb-healing-potion': 3,
    'hb-salve': 2,
    'hb-tool-mortar': 1,
    'hb-tool-alembic': 1,
    'al-sulphur': 4,
    'al-saltpetre': 3,
    'al-quicksilver': 2,
    'al-flask': 5,
  },
  'lab-actor-vosk': {
    'sm-iron-ore': 20,
    'sm-coal': 15,
    'sm-oak-haft': 8,
    'sm-leather': 6,
    'hb-moonleaf': 4,
    'hb-spring-water': 5,
    'al-sulphur': 2,
    // The gold billet lives on the mule, not the crafter — so the routed recipe's second route is
    // reachable only through the multi-source picker.
    'jw-ingot-gold': 3,
    'rw-bar': 6,
    // The required-tool disclosure needs ONE tool held and one missing, and availability is scoped
    // to the target salvage actor (`rowSources[0]`, crafting-actor-first).
    'sm-tool-tongs': 1,
    'sm-toolchest': 1,
  },
};

/**
 * Stacks seeded BROKEN, per actor and by component id. IT IS REACHABLE IN PRODUCTION, which is the
 * bar a fixture has to clear.
 */
const BROKEN_STACKS = Object.freeze({
  'lab-actor-brenna': ['sm-longsword'],
});

/** Owned RECIPE-ITEM copies — the books and scrolls the GM Knowledge surface audits. */
const RECIPE_ITEM_COPIES = {
  'lab-actor-brenna': [
    {
      id: 'copy-primer-partial',
      uuid: 'Item.hb-primer',
      name: "Warden's Primer",
      icon: 'sundries/books/book-embossed-steel-green.webp',
      usage: { timesUsed: 1 },
    },
    {
      id: 'copy-scroll',
      uuid: 'Item.hb-scroll',
      name: 'Frostcap Scroll',
      icon: 'sundries/scrolls/scroll-bound-leather-tan.webp',
    },
    {
      id: 'copy-primer-inert',
      uuid: 'Item.hb-primer',
      name: "Warden's Primer",
      icon: 'sundries/books/book-embossed-steel-green.webp',
      // `inert` is an INDEPENDENT projected fact, never folded into `spent`: a copy can be inert
      // with charges left, and the row renders both a remaining-uses chip and an Inert chip.
      usage: { timesUsed: 0, inert: true },
    },
    {
      id: 'copy-primer-spent',
      uuid: 'Item.hb-primer',
      name: "Warden's Primer",
      icon: 'sundries/books/book-embossed-steel-green.webp',
      usage: { timesUsed: 3 },
    },
  ],
  'lab-actor-vosk': [
    {
      id: 'copy-codex',
      uuid: 'Item.hb-codex',
      name: 'Warden Party Codex',
      icon: 'sundries/books/book-embossed-gold-red.webp',
      usage: { timesUsed: 1 },
    },
  ],
};

/**
 * Learned recipes per actor, keyed exactly as `flags.fabricate.fabricate.learnedRecipes` is.
 */
const LEARNED_RECIPES = {
  // The crafting actor learns exactly the two progressive recipes and nothing else.
  'lab-actor-brenna': {
    // Learned two days before the lab world's clock, so its row reads New beside the kiln's.
    'hb-r-stillroom': { sourceItemUuid: null, learnedAt: 1_190_000, learnedAtWorld: 1_036_800 },
    'hb-r-kiln': { sourceItemUuid: null, learnedAt: 1_195_000 },
  },
  'lab-actor-idrin': {
    // Both name a book Idrin does not carry, which is the `lostCopy` rung — and, because the
    // source is not owned, erasing either frees no learn budget, which is the no-refund clause the
    // row states positively rather than leaving the GM to infer.
    'hb-r-healing': { sourceItemUuid: 'Item.hb-book', learnedAt: 1_036_800 },
    'hb-r-salve': { sourceItemUuid: 'Item.hb-book', learnedAt: 1_123_200 },
    // An auto-learn: no source at all, so the ladder falls to its bottom rung.
    'hb-r-grind': { sourceItemUuid: null, learnedAt: 1_209_500 },
    // The two GM-grant rungs.
    'hb-r-tincture': {
      sourceItemUuid: null,
      learnedAt: 1_214_000,
      granted: true,
      grantedBy: 'Greenwarden Milestones',
    },
    'hb-r-antitoxin': { sourceItemUuid: null, learnedAt: 1_216_400, granted: true },
  },
  'lab-actor-vosk': {
    // STILL sourced by an owned `total`-scope copy — the ordering hazard.
    'hb-r-oil': { sourceItemUuid: 'Item.hb-codex', learnedAt: 1_180_000 },
  },
};

const ACTOR_DEFINITIONS = [
  {
    id: 'lab-actor-brenna',
    name: 'Brenna Karrunsdottir',
    img: `${PORTRAIT_BASE}/skills/trades/smithing-anvil-silver-red.webp`,
  },
  {
    id: 'lab-actor-idrin',
    name: 'Idrin Ashfall',
    img: `${PORTRAIT_BASE}/tools/laboratory/alembic-glass-ball-blue.webp`,
  },
  {
    id: 'lab-actor-vosk',
    name: 'Vosk',
    img: `${PORTRAIT_BASE}/commodities/leather/fur-brown-gold.webp`,
  },
  // The one NON-player-character actor in the lab world, and it is APPENDED rather than inserted:
  // `labWorld.js` picks `lab-party`'s travel actor by position out of the character subset, and the
  // manager's "Preview as" and knowledge rosters read this list in order.
  {
    id: 'lab-actor-wagon',
    name: 'The Ashfall Wagon',
    type: 'vehicle',
    img: `${PORTRAIT_BASE}/environment/settlement/wagon.webp`,
  },
  // Three more characters, appended after the wagon so the character order the parties index by is
  // unchanged: a name too long for its row, one with no portrait, and one already in another party.
  {
    id: 'lab-actor-tessaly',
    name: 'Tessaly Quillfeather-Ashgrove of the Seven Lanterns',
    img: `${PORTRAIT_BASE}/skills/trades/smithing-anvil-silver-red.webp`,
  },
  {
    id: 'lab-actor-pell',
    name: 'Pell',
    img: null,
  },
  {
    id: 'lab-actor-oswin',
    name: 'Oswin Garrow',
    img: `${PORTRAIT_BASE}/commodities/leather/fur-brown-gold.webp`,
  },
];

/**
 * Build the lab's actors with their inventories.
 *
 * @param {object} content Output of `buildLabContent()`.
 * @returns {object[]} Duck-typed actors.
 */
export function buildLabActors(content) {
  return buildCastActors(content, { definitions: ACTOR_DEFINITIONS, inventories: INVENTORIES });
}

/**
 * Build another world's actors from its own definitions and inventories, as the demo world does.
 * The lab's other tables are keyed by lab actor ids and match none of them.
 *
 * @param {object} content The world content the stacks are instances of.
 * @param {{definitions: object[], inventories: object}} cast The actors and their stacks.
 * @returns {object[]} Duck-typed actors.
 */
export function buildCastActors(content, { definitions, inventories }) {
  const componentsById = new Map(content.components.map((component) => [component.id, component]));
  for (const tool of content.tools) componentsById.set(tool.id, tool);

  return definitions.map((definition) => {
    // A seed's extra stacks (`content.labActorStacks`) join the actor's own.
    const stacks = { ...inventories[definition.id], ...content.labActorStacks?.[definition.id] };
    const broken = new Set(BROKEN_STACKS[definition.id] ?? []);
    const items = Object.entries(stacks).map(([componentId, quantity], index) => {
      const item = ownedItem(componentId, componentsById.get(componentId), quantity, index);
      if (broken.has(componentId)) seedFabricateFlag(item, ['fabricate', 'toolBroken'], true);
      return item;
    });
    for (const copy of RECIPE_ITEM_COPIES[definition.id] ?? []) {
      items.push(recipeItemCopy(copy));
    }
    const actor = {
      ...definition,
      uuid: `Actor.${definition.id}`,
      // Read from the definition, and it MUST be: this line sits after the `...definition`
      // spread, so a hardcoded `'character'` silently overwrote any type a definition
      // declared — a `type: 'vehicle'` actor would have become a player character with no
      // error, falsifying every claim made for it.
      type: definition.type ?? 'character',
      // Iterated with `[...actor.items]` throughout the engine, so a plain array is enough.
      items,
      system: {
        currency: { gp: 45, sp: 12, cp: 30 },
        abilities: { int: { mod: 3 }, str: { mod: 2 } },
        // `.mod` ONLY, and only these two keys.
        skills: { med: { mod: 4 }, nat: { mod: 2 } },
      },
      flags: structuredClone(content.actorFlags?.[definition.id] ?? {}),
      isOwner: true,
      testUserPermission: () => true,
      // `checkRoll.js` and `checkModifierResolver.js` resolve `@`-expressions against this.
      getRollData() {
        return { ...this.system, prof: 3 };
      },
      /**
       * The smoke's seed stocks the crafter through this, so an actor has to accept embedded items
       * or every inventory-dependent frame renders empty.
       */
      async createEmbeddedDocuments(type, specs = [], options = {}) {
        if (type !== 'Item') return [];
        // Counted past any id in use: a pack that shrank and grew again would otherwise mint one twice.
        let next = items.length;
        const mintId = () => {
          while (items.some((item) => item.id === `item-${definition.id}-${next}`)) next += 1;
          return `item-${definition.id}-${next++}`;
        };
        const created = specs.map((spec) => {
          // Foundry mints a fresh id and IGNORES a payload's `_id` unless the caller asks to keep
          // it, which is what `keepId` is for.
          const id = (options?.keepId === true && spec._id) || mintId();
          const item = {
            documentName: 'Item',
            uuid: `${actor.uuid}.Item.${id}`,
            id,
            name: spec.name,
            img: spec.img ?? null,
            type: spec.type ?? 'loot',
            system: { quantity: 1, description: { value: '' }, ...(spec.system ?? {}) },
            flags: spec.flags ?? {},
            isOwner: true,
            parent: actor,
          };
          // The same V13 semantics the statically-built stacks get. An embedded item is where tool
          // wear and breakage flags land, so a literal-key lookup here renders every tool pristine.
          item.getFlag = makeGetFlag(item);
          item.setFlag = makeSetFlag(item);
          installUpdateSemantics(item);
          installToObject(item);
          // A crafted or awarded stack is consumed by exactly the same engine branch as a seeded
          // one, so it needs the same self-removal. See {@link installDeleteSemantics}.
          installDeleteSemantics(item, actor);
          return item;
        });
        items.push(...created);
        return created;
      },
      /** The batched stack write: each `{ _id, ...patch }` updates the owned Item with that id. */
      async updateEmbeddedDocuments(type, updates = []) {
        if (type !== 'Item') return [];
        return Promise.all(
          updates.map(({ _id, ...patch }) => items.find((item) => item.id === _id)?.update(patch))
        );
      },
      async deleteEmbeddedDocuments(type, ids = []) {
        if (type !== 'Item') return [];
        const removed = items.filter((item) => ids.includes(item.id));
        for (const item of removed) items.splice(items.indexOf(item), 1);
        return removed;
      },
    };
    actor.getFlag = makeGetFlag(actor);
    actor.setFlag = makeSetFlag(actor);
    installUpdateSemantics(actor);
    installSourceSemantics(actor);
    // Installed HERE rather than in `ownedItem`/`recipeItemCopy`, because an item can only remove
    // itself from a collection that exists — and the actor holding it is built after its items.
    for (const item of items) {
      item.parent = actor;
      installDeleteSemantics(item, actor);
    }
    const learned = LEARNED_RECIPES[definition.id];
    // `flags.fabricate.fabricate.learnedRecipes`, which is where production's dotted-top-level-key
    // `update` lands it after V13 expands the path — the same doubly-nested depth every Fabricate
    // read normalises to.
    if (learned)
      seedFabricateFlag(actor, ['fabricate', 'learnedRecipes'], structuredClone(learned));
    return actor;
  });
}

/** Puts one copy of a recipe item in `actor`'s pack, which deletes itself once it is used up. */
export function giveRecipeItem(actor, copy) {
  const item = recipeItemCopy(copy);
  item.parent = actor;
  installDeleteSemantics(item, actor);
  actor.items.push(item);
  return item;
}

/** The knowledge book {@link seedLearnableBook} hands Brenna: its learn cap covers all three recipes. */
const LEARNABLE_BOOK = Object.freeze({
  id: 'hb-herbal',
  name: 'Hedgerow Herbal',
  registeredItemUuid: 'Item.hb-herbal',
  originItemUuid: 'Item.hb-herbal',
  img: `${PORTRAIT_BASE}/sundries/books/book-embossed-roots-green.webp`,
  recipeIds: ['hb-r-healing', 'hb-r-antitoxin', 'hb-r-oil'],
  caps: {
    item: { limitUses: false },
    learn: { limitLearning: true, learnsAllowed: 3, learnScope: 'perInstance' },
  },
});

/**
 * Stock Brenna with a held book she can learn whole, which is what draws the Read & learn header
 * action. Behind a world flag, because a held book with members reveals those recipes in her
 * crafting list and journal and so moves every player frame that reads either.
 *
 * @param {object} content Output of `buildLabContent()`, before the document index is built.
 * @param {object[]} actors Output of {@link buildLabActors}.
 */
export function seedLearnableBook(content, actors) {
  const herbalism = content.systems.find((system) => system.id === 'lab-herbalism');
  herbalism.recipeItemDefinitions = [...herbalism.recipeItemDefinitions, LEARNABLE_BOOK];
  content.recipeItems = [...content.recipeItems, LEARNABLE_BOOK];
  const brenna = actors.find((actor) => actor.id === 'lab-actor-brenna');
  giveRecipeItem(brenna, {
    id: 'copy-herbal',
    uuid: LEARNABLE_BOOK.registeredItemUuid,
    name: LEARNABLE_BOOK.name,
    icon: 'sundries/books/book-embossed-roots-green.webp',
  });
}

/**
 * Hands every actor one more stack, for a world that adds a component after the cast is built.
 * Call it before {@link buildDocumentIndex}, which indexes the stacks.
 *
 * @param {object} content Output of `buildLabContent()`, holding the component.
 * @param {object[]} actors Output of {@link buildLabActors}.
 * @param {string} componentId The component the stack is an instance of.
 * @param {number} quantity Stack size.
 */
export function stockComponent(content, actors, componentId, quantity) {
  const component = content.components.find((entry) => entry.id === componentId);
  for (const actor of actors) {
    const item = ownedItem(componentId, component, quantity, actor.items.length);
    item.parent = actor;
    installDeleteSemantics(item, actor);
    actor.items.push(item);
  }
}

/**
 * Build the `fromUuid` index. This is not optional decoration.
 *
 * @param {object} content Output of `buildLabContent()`.
 * @param {object[]} actors Output of {@link buildLabActors}.
 * @returns {Map<string, object>} Documents keyed by uuid.
 */
export function buildDocumentIndex(content, actors) {
  const documents = new Map();

  for (const component of [...content.components, ...content.tools, ...content.recipeItems]) {
    const uuid = component.originItemUuid ?? `Item.${component.id}`;
    const document = {
      uuid,
      id: component.id,
      name: component.name,
      img: component.img ?? null,
      type: 'loot',
      system: { quantity: 1, description: { value: component.description ?? '' } },
      flags: {},
    };
    // `sourceUuid.js` resolves component and tool identity through `roles` on the ORIGIN item, so
    // an index entry answering `null` sends every lookup to the name-matching fallback tier rather
    // than the flag tier production reaches first.
    document.getFlag = makeGetFlag(document);
    document.setFlag = makeSetFlag(document);
    // A crafted output is a CLONE of the registered source item, taken through
    // `sourceItem.toObject()`. See {@link installToObject}.
    installToObject(document);
    documents.set(uuid, document);
  }

  for (const actor of actors) documents.set(actor.uuid, actor);

  documents.set('Scene.lab-map', {
    uuid: 'Scene.lab-map',
    id: 'lab-scene',
    name: 'The Verdant Reach',
    img: `${PORTRAIT_BASE}/environment/wilderness/tree-spruce-green.webp`,
  });
  documents.set('Scene.lab-map.Region.grove', {
    uuid: 'Scene.lab-map.Region.grove',
    id: 'grove',
    name: 'Sunlit Grove',
  });

  return documents;
}
