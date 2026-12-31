/**
 * The worlds the two map lessons play in, seeded into a real Foundry world: the View Lab has no
 * canvas. Content is built with the lab's own helpers, then given real document ids.
 */
import { readFileSync } from 'node:fs';

import { DND5E_CURRENCY_PRESETS } from '../../src/config/currencyPresets.js';
import {
  component as labComponent,
  recipe as labRecipe,
  simpleSet,
} from '../../tests/view-lab/world/labContent.js';

/** Foundry accepts only sixteen-character ids, so each short name is padded to one. */
export const realId = (name) =>
  name
    .replaceAll(/[^a-z\d]/gi, '')
    .padEnd(16, '0')
    .slice(0, 16);

/** Foundry serves its own icons, so the lab's path to its copy of them comes off. */
const ICON_BASE = 'icons';
const component = (id, name, icon, extra = {}) => ({
  ...labComponent(id, name, icon, extra),
  img: `${ICON_BASE}/${icon}`,
});
const recipe = (id, name, system, icon, extra) => ({
  ...labRecipe(id, name, system, icon, extra),
  img: `${ICON_BASE}/${icon}`,
});

const STEEL = realId('steel');
const SHOES = realId('horseshoes');
const FORGE = realId('forge');
const HERB = realId('moonpetal');
const MUSHROOM = realId('mushroom');
const CRYSTAL = realId('crystal');
export const SYSTEM = realId('village');
export const FORAGE = realId('pickherbs');

const SMITH = [
  component(STEEL, 'Steel Ingot', 'commodities/metal/ingot-steel.webp'),
  component(SHOES, 'Horseshoes', 'tools/smithing/horseshoe-steel-grey.webp'),
];
const HERBS = [component(HERB, 'Moonpetal Herb', 'commodities/flowers/cornflower-blue.webp')];
const WILD = [
  component(MUSHROOM, 'Brown Mushroom', 'consumables/mushrooms/convex-bolete-brown.webp'),
  component(CRYSTAL, 'Mountain Crystal', 'commodities/gems/gem-rough-cushion-blue.webp'),
];

const BIOMES = [
  { id: 'forest', label: 'Forest', icon: 'fas fa-tree', colorToken: '' },
  { id: 'mountain', label: 'Mountain', icon: 'fas fa-mountain', colorToken: '' },
];
const WEATHER = [{ id: 'clear', label: 'Clear', icon: 'fas fa-sun', colorToken: '' }];
const DAY = [{ id: 'day', label: 'Day', icon: 'fas fa-sun', colorToken: '' }];

const system = (config) => ({
  id: SYSTEM,
  enabled: true,
  visibilityMode: 'global',
  resolutionMode: 'simple',
  salvageResolutionMode: 'simple',
  gatheringResolutionMode: 'd100',
  requirements: { currency: { enabled: true } },
  essenceDefinitions: [],
  categories: [],
  itemTags: [],
  componentCategories: [],
  recipeItemDefinitions: [],
  tools: [],
  gatheringRealmSettings: { enabled: false },
  ...config,
  features: { essences: false, gathering: true, salvage: false, ...config.features },
});
const task = (id, name, icon, description, componentId, biome, extra = {}) => ({
  id,
  craftingSystemId: SYSTEM,
  name,
  description,
  img: `${ICON_BASE}/${icon}`,
  enabled: true,
  biomes: [biome],
  dropRows: [{ id: `row-${componentId}`, componentId, quantity: 2, dropRate: 100, enabled: true }],
  ...extra,
});
const place = (id, name, icon, description, biome, taskId) => ({
  id: realId(id),
  craftingSystemId: SYSTEM,
  name,
  description,
  enabled: true,
  selectionMode: 'targeted',
  compositionMode: 'automatic',
  img: `${ICON_BASE}/${icon}`,
  biomes: [biome],
  dangerTags: [],
  dangerLevel: 'safe',
  enabledTaskIds: [taskId],
  enabledEventIds: [],
});
const library = (tasks) => {
  const vocabularies = {
    biomes: BIOMES,
    danger: ['safe', 'hazardous', 'unsafe', 'extreme'],
    weather: WEATHER,
    timeOfDay: DAY,
  };
  return {
    vocabularies,
    conditions: { weather: 'clear', timeOfDay: 'day' },
    tasks,
    events: [],
    systems: {
      [SYSTEM]: {
        rules: {
          rewardSelectionMode: 'allDrops',
          rewardLimit: 1,
          eventSelectionMode: 'allDrops',
          eventLimit: 1,
        },
        tasks,
        events: [],
        conditions: {
          weather: { enabled: true, current: 'clear', values: WEATHER },
          timeOfDay: { enabled: true, current: 'day', values: DAY },
        },
        characterModifiers: [],
      },
    },
  };
};

const FORGE_TOOL = {
  id: FORGE,
  name: 'Village Forge',
  description: 'Hot, loud and far too heavy to carry.',
  componentId: null,
  registeredItemUuid: `Item.${FORGE}`,
  originItemUuid: `Item.${FORGE}`,
  img: `${ICON_BASE}/tools/smithing/furnace-fire-metal-orange.webp`,
  aliasItemUuids: [],
  breakage: { mode: 'none' },
};

const GREEN = realId('villagegreen');
/** A smithy and a herb patch, both reachable on foot. */
const village = {
  map: { file: 'map-village.webp', name: 'The Village' },
  token: { x: 800, y: 600 },
  pack: { [STEEL]: 4 },
  systems: [
    system({
      name: 'Village Crafts',
      description: 'What the village makes, and where it makes it.',
      img: `${ICON_BASE}/tools/smithing/anvil.webp`,
      components: [...SMITH, ...HERBS],
      tools: [FORGE_TOOL],
    }),
  ],
  recipes: [
    recipe(
      realId('forgeshoes'),
      'Forge Horseshoes',
      SYSTEM,
      'tools/smithing/horseshoe-steel-grey.webp',
      {
        description: 'Bend, punch, repeat until lucky.',
        ingredientSets: [simpleSet('s1', { [STEEL]: 1 })],
        resultGroups: [
          { id: 'rg', name: 'Result', results: [{ id: 'r1', componentId: SHOES, quantity: 1 }] },
        ],
        toolIds: [FORGE],
      }
    ),
  ],
  environments: [
    place(
      GREEN,
      'Village Green',
      'environment/wilderness/tree-oak.webp',
      'Grass, gossip and a few useful weeds.',
      'forest',
      FORAGE
    ),
  ],
  gathering: library([
    task(
      FORAGE,
      'Pick Moonpetals',
      'commodities/flowers/cornflower-blue.webp',
      'They only open for people who ask nicely.',
      HERB,
      'forest',
      { defaultEnvironmentId: GREEN }
    ),
  ]),
};

const PICK = realId('pickmushrooms');
const CHIP = realId('chipcrystal');
/** Two places to gather in, a river apart. */
const region = {
  map: { file: 'map-region.webp', name: 'The Borderlands' },
  token: { x: 900, y: 600 },
  pack: {},
  regions: [
    { name: 'Western forest', x: 60, y: 120, width: 740, height: 960 },
    { name: 'Eastern peaks', x: 1180, y: 160, width: 740, height: 880 },
  ],
  systems: [
    system({
      name: 'Wild Lands',
      description: 'What grows out there, and where.',
      img: `${ICON_BASE}/environment/wilderness/tree-oak.webp`,
      components: WILD,
    }),
  ],
  recipes: [],
  environments: [
    place(
      'woods',
      'Whispering Woods',
      'environment/wilderness/tree-oak.webp',
      'It’s mostly the wind. Mostly.',
      'forest',
      PICK
    ),
    place(
      'peaks',
      'Frostback Peaks',
      'environment/wilderness/cave-entrance-mountain-blue.webp',
      'Bring a coat. Bring two.',
      'mountain',
      CHIP
    ),
  ],
  gathering: library([
    task(
      PICK,
      'Forage for Mushrooms',
      'consumables/mushrooms/crimini-button-brown.webp',
      'The brown ones are fine. Leave the red ones.',
      MUSHROOM,
      'forest'
    ),
    task(
      CHIP,
      'Chip out Crystals',
      'commodities/gems/gem-rough-cushion-blue.webp',
      'They grow in the cracks, out of the wind.',
      CRYSTAL,
      'mountain'
    ),
  ]),
};

export const MAP_WORLDS = Object.freeze({ village, region });

/** The smoke harness's throwaway world, and the only one these lessons may clear. */
export const WORLD_ID = 'fabricate-smoke-ci';

/** Replace the throwaway world's content with one lesson's, leaving its GM user alone. */
export async function seedMapWorld(page, name, mapDirectory) {
  const world = MAP_WORLDS[name];
  // ratchet-exempt(lint): Node 22 has no `Uint8Array.toBase64`.
  const image = readFileSync(`${mapDirectory}/${world.map.file}`).toString('base64');
  return page.evaluate(
    async ({ world, image, currency, worldId }) => {
      const { Actor, Item, JournalEntry, Scene, User, Folder, game, foundry } = globalThis;
      // Everything below empties the world, so it must never be one that somebody plays in.
      if (game.world.id !== worldId) {
        throw new Error(`refusing to clear the world "${game.world.id}": expected "${worldId}"`);
      }
      for (const Type of [Scene, Actor, Item, JournalEntry, Folder]) {
        const ids = game.collections.get(Type.documentName).map(({ id }) => id);
        if (ids.length > 0) await Type.deleteDocuments(ids);
      }
      const put = (key, value) => game.settings.set('fabricate', key, value);
      await put('craftingSystems', world.systems);
      await put('recipes', world.recipes);
      await put('gatheringEnvironments', world.environments);
      await put('gatheringConfig', world.gathering);
      await put('gatheringParties', []);
      await put('travelConfig', game.settings.settings.get('fabricate.travelConfig').default);
      await put('currencyConfig', currency);
      await put('premiumIconsAdDismissed', true);
      await put('experimentalFeatures', false);

      const [{ components, tools }] = world.systems;
      const items = [...components, ...tools].map(({ id, name: label, img, description = '' }) => ({
        _id: id,
        name: label,
        img,
        type: 'loot',
        system: { description: { value: description } },
      }));
      await Item.createDocuments(items, { keepId: true });

      const player =
        game.users.getName('Wren’s player') ??
        (await User.create({ name: 'Wren’s player', role: 1, color: '#4f9d8f' }));
      const portrait = 'icons/environment/people/archer.webp';
      const wren = await Actor.create({
        name: 'Wren',
        type: 'character',
        img: portrait,
        ownership: { default: 0, [player.id]: 3 },
        prototypeToken: {
          name: 'Wren',
          actorLink: true,
          disposition: 1,
          texture: { src: portrait },
          sight: { enabled: false },
          displayName: 50,
        },
      });
      await player.update({ character: wren.id });
      const held = Object.entries(world.pack).map(([id, quantity]) => {
        const source = game.items.get(id);
        const data = source.toObject();
        delete data._id;
        data.system.quantity = quantity;
        data._stats = { ...data._stats, compendiumSource: source.uuid };
        return data;
      });
      if (held.length > 0) await wren.createEmbeddedDocuments('Item', held);

      // ratchet-exempt(lint): `Uint8Array.fromBase64` is newer than the browsers Foundry supports.
      const bytes = Uint8Array.from(globalThis.atob(image), (c) => c.codePointAt(0));
      const file = new globalThis.File([bytes], world.map.file, { type: 'image/webp' });
      const { path } = await foundry.applications.apps.FilePicker.implementation.upload(
        'data',
        `worlds/${game.world.id}`,
        file,
        {},
        { notify: false }
      );
      const scene = await Scene.create({
        name: world.map.name,
        width: 2000,
        height: 1200,
        padding: 0,
        grid: { type: 1, size: 100, alpha: 0.12 },
        background: { src: path },
        levels: [{ name: world.map.name, background: { src: path } }],
        tokenVision: false,
        ownership: { default: 2 },
        initial: { x: 1000, y: 600, scale: 0.8 },
        regions: (world.regions ?? []).map(({ name: label, ...box }) => ({
          name: label,
          shapes: [{ type: 'rectangle', ...box }],
        })),
      });
      const token = await wren.getTokenDocument(world.token);
      await scene.createEmbeddedDocuments('Token', [token.toObject()]);
      await scene.activate();
      return { scene: scene.id, wren: wren.id };
    },
    {
      world,
      image,
      worldId: WORLD_ID,
      currency: {
        spendStrategy: 'actorProperty',
        providerId: '',
        macros: { canAfford: '', increment: '', decrement: '' },
        units: structuredClone(DND5E_CURRENCY_PRESETS),
      },
    }
  );
}
