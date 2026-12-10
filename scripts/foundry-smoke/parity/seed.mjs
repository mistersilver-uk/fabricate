/**
 * The parity capture's world seed, run in the GM page through `page.evaluate`. `buildForgecraft` is
 * the Forgecraft demo builder as a function that returns its ids and gives the kit to a named actor;
 * the other seeds add what the prototypes draw beyond it.
 */

import { parityId } from './determinism.mjs';

/** The keys of the items `buildForgecraft` creates; each is created under its `ids.items` id. */
export const FORGECRAFT_ITEM_KEYS = Object.freeze([
  'steel',
  'iron',
  'ore',
  'charcoal',
  'coal',
  'grip',
  'guard',
  'haft',
  'hammer',
  'anvil',
  'scrap',
  'longsword',
  'fineLongsword',
  'masterLongsword',
  'spearhead',
  'fineSpearhead',
  'horseshoe',
]);

/** The pinned ids `buildForgecraft` creates its folder, items and each `kit` entry's copies under. */
export function forgecraftIds(kit) {
  const copies = (key, quantity) =>
    Array.from({ length: quantity }, (_, copy) => parityId('kit', `${key}:${copy}`));
  return {
    folder: parityId('folder', 'forgecraft'),
    items: Object.fromEntries(FORGECRAFT_ITEM_KEYS.map((key) => [key, parityId('item', key)])),
    kit: kit.map(([key, quantity]) => copies(key, quantity)),
  };
}

/**
 * Build the Forgecraft system, its items, prerequisite and recipes; give `kit` to `actorId`. Every
 * document is created under its `ids` id (`forgecraftIds`) and found by it, never by position.
 */
export async function buildForgecraft({ actorId, kit, ids }) {
  const SYSTEM_NAME = 'Forgecraft';
  const FOLDER_NAME = 'Forgecraft demo';
  const api = game.fabricate;
  const csm = api.getCraftingSystemManager();
  const recipes = api.getRecipeManager();
  // ---------------------------------------------------------------- items
  const INGOT = 'icons/commodities/metal/ingot-iron.webp';
  const ITEMS = [
    // Components
    {
      key: 'steel',
      name: 'Steel ingot',
      img: INGOT,
      desc: 'A bar of folded steel, ready for the anvil.',
      tags: ['Metal'],
      ess: { fire: 1, earth: 1 },
    },
    {
      key: 'iron',
      name: 'Iron ingot',
      img: INGOT,
      desc: 'A plain bar of wrought iron.',
      tags: ['Metal'],
      ess: { earth: 1 },
    },
    {
      key: 'ore',
      name: 'Iron ore',
      img: 'icons/svg/mountain.svg',
      desc: 'Rough ore, heavy with iron.',
      tags: ['Ore'],
      ess: { earth: 2 },
    },
    {
      key: 'charcoal',
      name: 'Charcoal',
      img: 'icons/svg/fire.svg',
      desc: 'Hardwood charcoal that burns hot and clean, but quickly.',
      tags: ['Fuel'],
      ess: { fire: 2 },
    },
    {
      key: 'coal',
      name: 'Coal',
      img: 'icons/svg/fire.svg',
      desc: 'Dense black coal. Burns long and hot.',
      tags: ['Fuel'],
      ess: { fire: 2, earth: 1 },
    },
    {
      key: 'grip',
      name: 'Leather grip',
      img: 'icons/svg/item-bag.svg',
      desc: 'A wrapped leather grip for a sword or tool handle.',
      tags: ['Leather', 'Fitting'],
      ess: { vitality: 1 },
    },
    {
      key: 'guard',
      name: 'Iron crossguard',
      img: 'icons/svg/sword.svg',
      desc: 'A forged crossguard, drilled for a tang.',
      tags: ['Metal', 'Fitting'],
      ess: { earth: 1 },
    },
    {
      key: 'haft',
      name: 'Ash haft',
      img: 'icons/svg/tree.svg',
      desc: 'A straight length of seasoned ash.',
      tags: ['Wood'],
      ess: { earth: 1 },
    },
    // Tools
    {
      key: 'hammer',
      name: 'Smith’s hammer',
      img: 'icons/svg/item-bag.svg',
      desc: 'A cross-peen hammer for drawing out hot metal.',
      tags: [],
      ess: {},
    },
    {
      key: 'anvil',
      name: 'Anvil',
      img: 'icons/svg/item-bag.svg',
      desc: 'A heavy steel anvil with a horn and hardy hole.',
      tags: [],
      ess: {},
    },
    // Products
    {
      key: 'scrap',
      name: 'Steel scrap',
      img: 'icons/svg/item-bag.svg',
      desc: 'Burnt, cracked steel. Good only for the scrap pile.',
      tags: ['Metal'],
      ess: {},
    },
    {
      key: 'longsword',
      name: 'Longsword',
      img: 'icons/svg/sword.svg',
      desc: 'A serviceable steel longsword.',
      tags: [],
      ess: {},
    },
    {
      key: 'fineLongsword',
      name: 'Fine longsword',
      img: 'icons/svg/sword.svg',
      desc: 'A well-finished longsword with a clean, even surface.',
      tags: [],
      ess: {},
    },
    {
      key: 'masterLongsword',
      name: 'Masterwork longsword',
      img: 'icons/svg/sword.svg',
      desc: 'A flawless longsword, the work of a master smith.',
      tags: [],
      ess: {},
    },
    {
      key: 'spearhead',
      name: 'Spearhead',
      img: 'icons/svg/thrust.svg',
      desc: 'A plain steel spearhead.',
      tags: [],
      ess: {},
    },
    {
      key: 'fineSpearhead',
      name: 'Fine spearhead',
      img: 'icons/svg/thrust.svg',
      desc: 'A keen, well-tempered spearhead.',
      tags: [],
      ess: {},
    },
    {
      key: 'horseshoe',
      name: 'Horseshoe',
      img: 'icons/svg/item-bag.svg',
      desc: 'An iron horseshoe, punched for nails.',
      tags: ['Metal'],
      ess: {},
    },
  ];

  const ESSENCES = [
    { id: 'fire', name: 'Fire', icon: 'fas fa-fire' },
    { id: 'earth', name: 'Earth', icon: 'fas fa-mountain' },
    { id: 'vitality', name: 'Vitality', icon: 'fas fa-heart' },
  ];
  const ITEM_TAGS = ['Metal', 'Ore', 'Fuel', 'Leather', 'Wood', 'Fitting'];

  const types = [...(game.documentTypes?.Item ?? [])];
  const itemType = types.includes('loot') ? 'loot' : types.find((t) => t !== 'base') || types[0];
  const idOf = (key) => {
    if (!ids.items[key]) throw new Error(`no pinned id for the item ${key}`);
    return ids.items[key];
  };
  const folder = await Folder.create(
    { _id: ids.folder, name: FOLDER_NAME, type: 'Item' },
    { keepId: true }
  );
  const created = await Item.createDocuments(
    ITEMS.map((entry) => ({
      _id: idOf(entry.key),
      name: entry.name,
      type: itemType,
      img: entry.img,
      folder: folder.id,
      system: { description: { value: `<p>${entry.desc}</p>` } },
    })),
    { keepId: true }
  );
  const createdById = new Map(created.map((item) => [item.id, item]));
  const itemByKey = new Map(ITEMS.map((entry) => [entry.key, createdById.get(idOf(entry.key))]));
  if (itemByKey.size !== created.length || [...itemByKey.values()].some((item) => !item)) {
    throw new Error(`seeded ${created.length} Forgecraft items of ${ITEMS.length}`);
  }

  // -------------------------------------------------------------- system
  const system = await csm.createSystem({
    name: SYSTEM_NAME,
    description:
      'Iterative smithing: work a piece session by session, managing its heat and integrity.',
  });
  const systemId = system.id;

  const componentId = {};
  for (const entry of ITEMS) {
    const added = await csm.addItemFromUuid(systemId, itemByKey.get(entry.key).uuid);
    componentId[entry.key] = added.item.id;
  }
  const metaById = new Map(ITEMS.map((entry) => [componentId[entry.key], entry]));
  const withMeta = csm.getSystem(systemId);
  const components = withMeta.components.map((component) => {
    const meta = metaById.get(component.id);
    if (!meta) return component;
    return {
      ...component,
      description: meta.desc,
      tags: [...meta.tags],
      essences: { ...meta.ess },
    };
  });

  // A Tool registered as the UI registers one: through `upsertTool` over the source Item, which
  // snapshots its name, image and source links, leaves `componentId` null and stamps
  // `roles[systemId].toolId` on that Item, so every copy handed to an actor is recognised as the
  // Tool by that durable stamp, never by its name. Writing the Tool object by hand left the stamp
  // off and linked it to the Component instead.
  const tool = (id, key, label) => ({
    data: { id, label, breakage: { mode: 'limitedUses', maxUses: null } },
    itemUuid: itemByKey.get(key).uuid,
  });
  const TOOLS = [tool('smithsHammer', 'hammer', 'Smith’s hammer'), tool('anvil', 'anvil', 'Anvil')];

  // ------------------------------------------------- iterative library
  const rule = (counterId, op, value) => ({ source: 'counter', counterId, op, value });
  const counterEffect = (id, counterId, op, amount, ...when) => ({
    id,
    when: when[0] ?? { combine: 'all' },
    target: { kind: 'counter', counterId },
    op,
    amount: String(amount),
  });
  const onOutcome = (outcomeId) => ({ combine: 'all', checkOutcomeIds: [outcomeId] });
  const cost = (id, counterId, amount) => ({
    id,
    counterId,
    amount: String(amount),
    needsEnough: true,
  });
  const coldStrike = (id) =>
    counterEffect(id, 'integrity', 'subtract', 8, {
      combine: 'all',
      rules: [rule('heat', '<', 30)],
    });
  const material = (id, options) => ({
    id,
    options: options.map(([key, quantity], index) => ({
      id: `${id}${index + 1}`,
      quantity,
      match: { type: 'component', componentId: componentId[key] },
    })),
  });
  const action = (id, label, extra) => ({
    id,
    label,
    categories: [],
    usesSession: true,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [],
    ...extra,
  });

  const PREREQUISITE = {
    id: 'smithsTools',
    name: 'Proficient with Smith’s Tools',
    path: 'tools.smith.value',
    op: 'gte',
    value: 1,
  };

  const library = {
    version: 4,
    counters: [
      {
        id: 'shape',
        label: 'Shape',
        description: 'How close the piece is to its final form.',
        limit: 'perRecipe',
        min: 0,
      },
      {
        id: 'finish',
        label: 'Finish',
        description: 'Surface quality. Decides Standard, Fine or Masterwork.',
        limit: 'none',
      },
      {
        id: 'integrity',
        label: 'Integrity',
        description: 'How much more working the metal can take.',
        limit: 'perRecipe',
        min: 0,
        max: 100,
      },
      {
        id: 'heat',
        label: 'Heat',
        description:
          'Working heat in the piece. Below 30 it’s too cold to strike safely; 70 or more burns it.',
        limit: 'global',
        min: 0,
        max: 80,
      },
      {
        id: 'fit',
        label: 'Fit',
        description: 'How well the guard, grip and blade sit together.',
        limit: 'perRecipe',
        min: 0,
      },
    ],
    actions: [
      action('hammer', 'Hammer', {
        description: 'Steady blows that draw the piece toward its shape.',
        categories: ['Strike'],
        costs: [cost('hammerHeat', 'heat', 10), cost('hammerWear', 'integrity', 3)],
        check: 'roll',
        effects: [
          counterEffect('hammerMiss', 'shape', 'add', 5, onOutcome('failure')),
          counterEffect('hammerHit', 'shape', 'add', 10, onOutcome('success')),
          counterEffect('hammerGreat', 'shape', 'add', 15, onOutcome('great')),
          coldStrike('hammerCold'),
        ],
      }),
      action('power', 'Power strike', {
        description: 'Heavy, risky blows that move a lot of metal at once.',
        categories: ['Strike'],
        costs: [cost('powerHeat', 'heat', 15), cost('powerWear', 'integrity', 6)],
        check: 'roll',
        effects: [
          counterEffect('powerMiss', 'integrity', 'subtract', 8, onOutcome('failure')),
          counterEffect('powerHit', 'shape', 'add', 20, onOutcome('success')),
          counterEffect('powerGreat', 'shape', 'add', 30, onOutcome('great')),
          coldStrike('powerCold'),
        ],
      }),
      action('planish', 'Planish', {
        description: 'Light, overlapping blows that smooth the surface.',
        categories: ['Strike'],
        availability: { combine: 'all', rules: [rule('shape', '>=', 50)] },
        costs: [cost('planishHeat', 'heat', 5), cost('planishWear', 'integrity', 4)],
        effects: [
          counterEffect('planishFinish', 'finish', 'add', '4 + 3 * @abilities.dex.mod'),
          coldStrike('planishCold'),
        ],
        prerequisiteIds: [PREREQUISITE.id],
      }),
      action('hotspot', 'Work the hot spot', {
        description: 'Strike while the metal glows just right.',
        availability: {
          combine: 'all',
          rules: [{ source: 'circumstance', op: 'in', circumstanceIds: ['good', 'excellent'] }],
        },
        costs: [cost('hotspotHeat', 'heat', 5)],
        effects: [
          counterEffect('hotspotShape', 'shape', 'add', 8),
          counterEffect('hotspotFinish', 'finish', 'add', 8),
        ],
      }),
      action('fitHilt', 'Fit the hilt', {
        description: 'Seat the guard and grip on the tang.',
        costs: [cost('fitHeat', 'heat', 5), cost('fitWear', 'integrity', 3)],
        check: 'roll',
        effects: [
          counterEffect('fitMiss', 'fit', 'add', 5, onOutcome('failure')),
          counterEffect('fitHit', 'fit', 'add', 12, onOutcome('success')),
          counterEffect('fitGreat', 'fit', 'add', 18, onOutcome('great')),
          coldStrike('fitCold'),
        ],
      }),
      action('normalise', 'Normalise', {
        description: 'Heat and slowly cool the piece to relieve its stresses.',
        costs: [cost('normaliseHeat', 'heat', 20)],
        materials: [material('normaliseFuel', [['charcoal', 1]])],
        effects: [counterEffect('normaliseMend', 'integrity', 'add', 15)],
      }),
      action('stoke', 'Stoke the forge', {
        description: 'Feed the fire and work the bellows.',
        materials: [
          material('stokeFuel', [
            ['coal', 1],
            ['charcoal', 2],
          ]),
        ],
        effects: [
          counterEffect('stokeHeat', 'heat', 'add', 30),
          {
            id: 'stokeRoar',
            when: { combine: 'all' },
            target: { kind: 'status', statusId: 'roaring' },
            op: 'apply',
            amount: '2',
          },
        ],
      }),
    ],
    sessionSupply: {
      mode: 'both',
      start: 3,
      every: 8,
      unit: 'hours',
      bankLimited: true,
      bankLimit: 5,
    },
    actionAdjustments: [
      {
        id: 'roaringForge',
        name: 'Roaring forge',
        op: 'multiply',
        target: 'cost',
        counterId: 'heat',
        from: { kind: 'all' },
        amount: '0.5',
        when: { combine: 'all', rules: [{ source: 'status', op: 'in', statusIds: ['roaring'] }] },
      },
    ],
    componentRules: [
      {
        componentId: componentId.steel,
        rules: [
          {
            id: 'steelIntegrity',
            counterId: 'integrity',
            op: 'add',
            amount: '2',
            per: 'unit',
            cap: 6,
          },
        ],
      },
      {
        componentId: componentId.charcoal,
        rules: [{ id: 'charcoalHeat', counterId: 'heat', op: 'add', amount: '5', per: 'unit' }],
      },
      {
        componentId: componentId.grip,
        rules: [
          {
            id: 'gripIntegrity',
            counterId: 'integrity',
            op: 'add',
            // A poor dexterity would subtract, so the rule floors its amount at 0.
            amount: '@abilities.dex.mod',
            per: 'once',
            floorAtZero: true,
          },
        ],
      },
      {
        componentId: componentId.guard,
        rules: [
          { id: 'guardIntegrity', counterId: 'integrity', op: 'add', amount: '5', per: 'once' },
        ],
      },
    ],
    statuses: [
      {
        id: 'roaring',
        label: 'Roaring forge',
        description: 'The forge has just been stoked. Heat costs are halved.',
        maxStacks: 1,
      },
    ],
    everySession: [
      {
        id: 'cooling',
        when: { combine: 'all', rules: [] },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'subtract',
        amount: '5',
      },
      {
        id: 'burning',
        when: { combine: 'all', rules: [rule('heat', '>=', 70)] },
        target: { kind: 'counter', counterId: 'integrity' },
        op: 'subtract',
        amount: '5',
      },
    ],
    circumstances: {
      enabled: true,
      startId: 'normal',
      roll: '1d100',
      list: [
        {
          id: 'normal',
          label: 'Normal',
          description: 'Nothing unusual about the metal.',
          tint: null,
          range: { min: 1, max: 70 },
          next: null,
          checkBonus: 0,
        },
        {
          id: 'good',
          label: 'Good',
          description: 'A hot spot glows. Checks this session get +2.',
          tint: null,
          range: { min: 71, max: 95 },
          next: { circumstanceId: 'normal', always: true },
          checkBonus: 2,
        },
        {
          id: 'excellent',
          label: 'Excellent',
          description: 'The whole piece is at its best. Checks this session get +5.',
          tint: null,
          range: { min: 96, max: 100 },
          next: { circumstanceId: 'poor', always: true },
          checkBonus: 5,
        },
        {
          id: 'poor',
          label: 'Poor',
          description: 'Always follows Excellent. Checks this session get −3.',
          tint: null,
          range: null,
          next: { circumstanceId: 'normal', always: true },
          checkBonus: -3,
        },
      ],
    },
  };

  // Relative, as `world.mjs`'s `relativeCheck` builds it (this body runs serialized in the page).
  const routed = {
    name: 'Smithing check',
    rollFormula: '1d20 + @abilities.str.mod + @prof',
    type: 'relative',
    dc: 10,
    relativeOutcomes: [
      { id: 'failure', name: 'Failure', success: false, dc: -100 },
      { id: 'success', name: 'Success', success: true, dc: 0 },
      { id: 'great', name: 'Great Success', success: true, dc: 10 },
    ],
    fixedOutcomes: [],
  };

  const current = csm.getSystem(systemId);
  await csm.updateSystem(systemId, {
    resolutionMode: 'iterative',
    visibilityMode: 'global',
    features: { ...current.features, chatOutput: true, multiStepRecipes: true, essences: true },
    itemTags: ITEM_TAGS,
    essences: ESSENCES,
    components,
    craftingCheck: { ...current.craftingCheck, routed },
    iterative: library,
  });

  for (const { data, itemUuid } of TOOLS) await csm.upsertTool(systemId, data, { itemUuid });

  // ------------------------------------------------ Character Prerequisite
  const libraries = api.getCharacterLibrariesStore?.();
  if (libraries?.saveCharacterPrerequisites) {
    const held = libraries.listCharacterPrerequisites().filter((row) => row.id !== PREREQUISITE.id);
    await libraries.saveCharacterPrerequisites([...held, PREREQUISITE]);
  } else {
    throw new Error('the Character Prerequisite store is unavailable');
  }

  // ------------------------------------------------------------ recipes
  const group = (key, quantity) => ({
    name: itemByKey.get(key).name,
    options: [{ quantity, match: { type: 'component', componentId: componentId[key] } }],
  });
  const ingredients = (...groups) => [{ ingredientGroups: groups }];
  const produce = (name, key, quantity, end, rules = []) => ({
    name,
    producedWhen: [{ end, rules }],
    results: [{ componentId: componentId[key], quantity }],
  });
  const scrapOnFailure = produce('Steel scrap', 'scrap', 1, 'failure');
  const stepConfig = (actionIds, success, failure, extra = {}) => ({
    actions: { mode: 'only', actionIds },
    hiddenCounterIds: [],
    lockedCounterIds: [],
    success,
    failure,
    ...extra,
  });
  const counter = (counterId, start, extra = {}) => ({ counterId, start, visible: true, ...extra });
  const integrityGone = [rule('integrity', '<=', 0)];

  const longsword = await recipes.createRecipe({
    name: 'Forge a Longsword',
    description: 'Forge the blade, then fit the hilt. Finish decides Standard, Fine or Masterwork.',
    craftingSystemId: systemId,
    img: itemByKey.get('longsword').img,
    steps: [
      {
        id: 's1',
        name: 'Forge the blade',
        ingredientSets: ingredients(group('steel', 3), group('charcoal', 2)),
        toolIds: ['smithsHammer'],
        resultGroups: [scrapOnFailure],
        iterative: stepConfig(
          ['hammer', 'power', 'planish', 'hotspot', 'normalise', 'stoke'],
          [rule('shape', '>=', 100)],
          integrityGone,
          { hiddenCounterIds: ['fit'], lockedCounterIds: ['fit'] }
        ),
      },
      {
        id: 's2',
        name: 'Hilt and fit',
        ingredientSets: ingredients(group('grip', 1), group('guard', 1), group('charcoal', 1)),
        toolIds: ['anvil'],
        resultGroups: [
          produce('Masterwork longsword', 'masterLongsword', 1, 'success', [
            rule('finish', '>=', 80),
          ]),
          produce('Fine longsword', 'fineLongsword', 1, 'success', [rule('finish', '>=', 40)]),
          produce('Longsword', 'longsword', 1, 'success'),
        ],
        iterative: stepConfig(
          ['fitHilt', 'planish', 'normalise', 'stoke'],
          [rule('fit', '>=', 40)],
          integrityGone,
          { hiddenCounterIds: ['shape'], lockedCounterIds: ['shape'] }
        ),
      },
    ],
    iterative: {
      counters: [
        counter('shape', 0, { target: 100 }),
        counter('finish', 0),
        counter('integrity', 60, { startFormula: '48 + 2 * @abilities.con.mod', max: 60 }),
        counter('heat', 40, { max: 80 }),
        counter('fit', 0, { target: 40 }),
      ],
      prerequisiteIds: [PREREQUISITE.id],
    },
  });

  const spear = await recipes.createRecipe({
    name: 'Forge a Spearhead',
    description: 'Forge and temper a spearhead. It rests a day to temper before it is ready.',
    craftingSystemId: systemId,
    img: itemByKey.get('spearhead').img,
    ingredientSets: ingredients(group('steel', 1), group('charcoal', 1)),
    toolIds: ['smithsHammer'],
    resultGroups: [
      scrapOnFailure,
      produce('Fine spearhead', 'fineSpearhead', 1, 'success', [rule('finish', '>=', 30)]),
      produce('Spearhead', 'spearhead', 1, 'success'),
    ],
    iterative: {
      counters: [
        counter('shape', 0, { target: 60 }),
        counter('finish', 0),
        counter('integrity', 40, { max: 40 }),
        counter('heat', 40, { max: 80 }),
      ],
      step: stepConfig(
        ['hammer', 'power', 'planish', 'normalise', 'stoke'],
        [rule('shape', '>=', 60)],
        integrityGone,
        {
          rest: {
            time: { years: 0, months: 0, days: 1, hours: 0, minutes: 0 },
            label: 'Tempering',
            description: 'Quenched, then left to temper.',
          },
        }
      ),
    },
  });

  const horseshoes = await recipes.createRecipe({
    name: 'Forge Horseshoes',
    description: 'Shape a set of four horseshoes from iron.',
    craftingSystemId: systemId,
    img: itemByKey.get('horseshoe').img,
    ingredientSets: ingredients(group('iron', 2)),
    toolIds: ['smithsHammer'],
    resultGroups: [produce('Horseshoes', 'horseshoe', 4, 'success')],
    iterative: {
      counters: [
        counter('shape', 0, { target: 40 }),
        counter('integrity', 30, { max: 30 }),
        counter('heat', 40, { max: 80 }),
      ],
      step: stepConfig(
        ['hammer', 'power', 'hotspot', 'normalise', 'stoke'],
        [rule('shape', '>=', 40)],
        integrityGone
      ),
    },
  });

  const actor = game.actors.get(actorId);
  const stacked = game.system.id === 'dnd5e';
  const given = kit.flatMap(([key, quantity], index) => {
    const source = itemByKey.get(key);
    const data = source.toObject();
    delete data._id;
    delete data.folder;
    data.flags = { ...data.flags, core: { ...data.flags?.core, sourceId: source.uuid } };
    data._stats = { ...data._stats, compendiumSource: source.uuid };
    if (stacked) return [{ ...data, _id: ids.kit[index][0], system: { ...data.system, quantity } }];
    return ids.kit[index].map((_id) => ({ ...foundry.utils.deepClone(data), _id }));
  });
  await actor.createEmbeddedDocuments('Item', given, { keepId: true });
  for (const recipe of [longsword, spear, horseshoes]) {
    if (recipes.getRecipe(recipe.id)?.enabled !== true) {
      await recipes.updateRecipe(recipe.id, { enabled: true }, { notify: false });
    }
  }
  return {
    systemId,
    recipeIds: { longsword: longsword.id, spear: spear.id, horseshoes: horseshoes.id },
    componentIds: componentId,
    itemIds: ITEMS.map((entry) => itemByKey.get(entry.key).id),
    folderId: folder.id,
  };
}
