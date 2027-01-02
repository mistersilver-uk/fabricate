// The functional prototype's world: one crafting system per way of rolling, and a monster harvest.
import { component, componentCategoryVocabulary, ICON_BASE, recipe, simpleSet } from '../world/labContent.js';

export const SYS = { RUNE: 'px-runework', TONIC: 'px-tonics', FORGE: 'px-forge', HUNT: 'px-hunt' };
const mod = (id, label, icon, expression) => ({ id, label, icon: `fa-solid fa-${icon}`, expression });
const fromOf = (c) => (id, name, icon, extra) => component(id, name, icon, { categories: [c], ...extra });
const stock = fromOf('Stock'), goods = fromOf('Finished goods'), parts = fromOf('Parts');
const reclaim = (id, rows, routing = {}) => ({ enabled: true, ingredientQuantity: 1, toolIds: [], outcomeRouting: routing, resultGroups: rows.map(([name, list], i) => ({ id: `${id}-${i}`, name, results: list.map(([componentId, quantity]) => ({ id: `${id}-${i}-${componentId}`, componentId, quantity })) })) });
const system = (id, name, description, icon, comps, extra) => ({
  id, name, description, img: `${ICON_BASE}/${icon}`, enabled: true, visibilityMode: 'global',
  features: { essences: false, recipeCategories: true, itemTags: false, gathering: false, multiStepRecipes: false, salvage: true, craftingChecks: true },
  essenceDefinitions: [], itemTags: [], components: comps, componentCategories: componentCategoryVocabulary(comps),
  recipeItemDefinitions: [], tools: [], gatheringRealmSettings: { enabled: false }, ...extra,
});
const use = { consumeIngredientsOnFail: false, breakToolsOnFail: false };

// ---------- Runework: add the dice, higher is better, graded into outcomes ----------
const RUNES = [
  ['signal', 'Chalk a Signal Rune', 'Signal Rune', 'sundries/scrolls/scroll-runed-brown.webp', 'rw-simple'],
  ['lamp', 'Etch a Ward Lamp', 'Ward Lamp', 'sundries/lights/lantern-iron-yellow.webp', 'rw-simple'],
  ['blade', 'Inscribe a Runeblade', 'Runeblade', 'weapons/swords/sword-guard-blue.webp', null],
  ['ring', 'Engrave a Warding Ring', 'Warding Ring', 'equipment/finger/ring-band-engraved-lines-gold.webp', 'rw-fine'],
  ['shield', 'Carve a Rune Shield', 'Rune Shield', 'equipment/shield/heater-crystal-blue.webp', 'rw-fine'],
  ['hammer', 'Bind a Thunder Hammer', 'Thunder Hammer', 'weapons/hammers/hammer-double-steel.webp', 'rw-greater'],
];
const SLAG = ['rw-slag', 'Ruined Slag', 'commodities/metal/fragments-steel-barbed.webp'];
const RUNE_PARTS = [
  stock('rw-bar', 'Rune Bar', 'commodities/metal/ingot-plain-steel.webp'),
  stock('rw-chalk', 'Binding Chalk', 'commodities/materials/bowl-powder-grey.webp'),
  ...RUNES.flatMap(([id, , name, icon]) => [goods(`rw-${id}`, name, icon), goods(`rw-${id}-fine`, `Masterwork ${name}`, icon)]),
  fromOf('Waste')(...SLAG, { salvage: reclaim('rw-slag', [['Clean reclaim', [['rw-bar', 1], ['rw-chalk', 1]]], ['Partial reclaim', [['rw-chalk', 1]]]], { Masterwork: 'rw-slag-0', Standard: 'rw-slag-1' }) }),
];
const tiersOf = (p, dc) => [
  { id: `${p}-masterwork`, name: 'Masterwork', success: true, breakTools: false, dc: 5 },
  { id: `${p}-standard`, name: 'Standard', success: true, breakTools: false, dc: 0 },
  { id: `${p}-ruined`, name: 'Ruined', success: false, breakTools: false, dc: -5 },
];
const routed = (p, dc, tiers = []) => ({ type: 'relative', rollFormula: '1d20', dc, thresholdMode: 'meet', relativeOutcomes: tiersOf(p), tiers });
const RUNE_MODS = [mod('rw-lore', 'Rune lore', 'book-open', '@abilities.int.mod'), mod('rw-etch', 'Etching hand', 'pen-nib', '@abilities.dex.mod'), mod('rw-chisel', 'Inscriber’s chisel', 'hammer', '@prof')];
const runework = system(SYS.RUNE, 'Ashfall Runework', 'Rune inscription, graded by how well the work went.', 'weapons/swords/sword-guard-blue.webp', RUNE_PARTS, {
  resolutionMode: 'routedByCheck', categories: ['Inscription'], modifiers: RUNE_MODS,
  craftingCheck: { enabled: true, consumption: use, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: RUNE_MODS.map((m) => m.id),
    routed: routed('rw', 12, [{ id: 'rw-simple', name: 'Simple marks', dc: 10 }, { id: 'rw-fine', name: 'Fine engraving', dc: 15 }, { id: 'rw-greater', name: 'Greater runes', dc: 20 }]) },
  salvageResolutionMode: 'routed',
  salvageCraftingCheck: { enabled: true, consumption: { ...use, consumeComponentOnFail: false }, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: ['rw-lore', 'rw-etch'], routed: routed('rws', 13) },
});
const runeRecipes = RUNES.map(([id, name, out, icon, tier], i) => recipe(`rw-r-${id}`, name, SYS.RUNE, icon, {
  description: 'The same work every time; the roll decides what you are left holding.', categories: ['Inscription'], complex: true, ...(tier && { checkTierId: tier }),
  ingredientSets: [simpleSet(`rw-set-${id}`, { 'rw-bar': i > 3 ? 2 : 1, 'rw-chalk': i < 2 ? 1 : 2 })],
  resultGroups: [
    { id: `rw-g-${id}-m`, name: `Masterwork ${out}`, checkOutcomeIds: ['rw-masterwork'], results: [{ componentId: `rw-${id}-fine`, quantity: 1 }] },
    { id: `rw-g-${id}-s`, name: out, checkOutcomeIds: ['rw-standard'], results: [{ componentId: `rw-${id}`, quantity: 1 }] },
  ],
}));

// ---------- Tonics: add the dice, lower is better, against the character's own skill ----------
const TONICS = [
  ['cough', 'Brew a Cough Syrup', 'Cough Syrup', 'consumables/potions/bottle-round-corked-orange.webp', 'tn-easy', { 'tn-honey': 1, 'tn-fern': 1 }],
  ['heal', 'Steep a Healing Draught', 'Healing Draught', 'consumables/potions/bottle-round-corked-red.webp', null, { 'tn-moss': 2, 'tn-vial': 1 }],
  ['sleep', 'Distil a Sleeping Draught', 'Sleeping Draught', 'consumables/potions/bottle-conical-corked-purple.webp', null, { 'tn-bell': 2, 'tn-vial': 1 }],
  ['anti', 'Render an Antivenom', 'Antivenom', 'consumables/potions/bottle-conical-corked-green.webp', 'tn-hard', { 'tn-fern': 2, 'tn-bell': 1, 'tn-vial': 1 }],
];
const TONIC_PARTS = [
  stock('tn-fern', 'Bitterfern', 'consumables/plants/fern-leaf-bundle-green.webp'), stock('tn-moss', 'Redleaf Moss', 'consumables/plants/leaf-herb-red.webp'),
  stock('tn-bell', 'Moonbell', 'commodities/flowers/cornflower-blue.webp'), stock('tn-honey', 'Heather Honey', 'consumables/food/honey-jar-gold.webp'),
  stock('tn-vial', 'Empty Vial', 'consumables/potions/bottle-bulb-empty-glass.webp'),
  ...TONICS.map(([id, , name, icon]) => goods(`tn-${id}`, name, icon, { salvage: reclaim(`tn-${id}`, [['Recovered stock', [['tn-vial', 1], ['tn-fern', 1]]]]) })),
];
const TONIC_MODS = [mod('tn-lore', 'Plant lore', 'leaf', '@skills.nat.mod'), mod('tn-hand', 'Steady hand', 'hand', '@abilities.dex.mod')];
const under = (extra) => ({ product: 'sum', direction: 'under', target: { source: 'attribute', expression: '@skills.herb.value', adjustmentKind: 'add', baseAdjustment: 0, ...extra } });
const tonics = system(SYS.TONIC, 'Hollowmere Tonics', 'Roll under your own Herbalism. The better you are, the easier it gets.', 'consumables/potions/bottle-round-corked-red.webp', TONIC_PARTS, {
  resolutionMode: 'simple', categories: ['Draughts'], modifiers: TONIC_MODS,
  craftingCheck: { enabled: true, consumption: use, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: TONIC_MODS.map((m) => m.id),
    simple: { rollFormula: '1d20', dc: 12, dcMode: 'static', thresholdMode: 'meet', evaluation: under(), tiers: [{ id: 'tn-easy', name: 'Kitchen remedies', dc: 12, adjustment: 3 }, { id: 'tn-hard', name: 'Apothecary work', dc: 12, adjustment: -3 }] } },
  salvageResolutionMode: 'simple',
  salvageCraftingCheck: { enabled: true, consumption: { ...use, consumeComponentOnFail: false }, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: ['tn-hand'], simple: { rollFormula: '1d20', dc: 12, thresholdMode: 'meet', evaluation: under({ baseAdjustment: 1 }) } },
});
const tonicRecipes = TONICS.map(([id, name, , icon, tier, needs]) => recipe(`tn-r-${id}`, name, SYS.TONIC, icon, {
  description: 'Slow heat, a clean spoon and no distractions.', categories: ['Draughts'], ...(tier && { checkTierId: tier }), ingredientSets: [simpleSet(`tn-set-${id}`, needs)], resultGroups: [{ id: `tn-g-${id}`, results: [{ componentId: `tn-${id}`, quantity: 1 }] }],
}));

// ---------- Forge: roll a pool and count successes ----------
const FORGE = [
  ['shoe', 'Shoe a Warhorse', 'Warhorse Shoes', 'tools/smithing/horseshoe-steel.webp', 'fg-simple', { 'fg-ingot': 1 }],
  ['sword', 'Forge a Longsword', 'Longsword', 'weapons/swords/sword-guard.webp', null, { 'fg-ingot': 2, 'fg-leather': 1 }],
  ['tower', 'Forge a Tower Shield', 'Tower Shield', 'equipment/shield/heater-steel-worn.webp', 'fg-fine', { 'fg-ingot': 3, 'fg-haft': 1 }],
  ['plate', 'Raise a Breastplate', 'Breastplate', 'equipment/chest/breastplate-collared-steel.webp', 'fg-master', { 'fg-ingot': 4, 'fg-leather': 2 }],
];
const FORGE_PARTS = [
  stock('fg-ingot', 'Iron Ingot', 'commodities/metal/ingot-worn-iron.webp'), stock('fg-leather', 'Oiled Leather', 'commodities/leather/leather-bolt-brown.webp'), stock('fg-haft', 'Ash Haft', 'commodities/wood/kindling-stick-brown.webp'),
  ...FORGE.map(([id, , name, icon]) => goods(`fg-${id}`, name, icon, { salvage: reclaim(`fg-${id}`, [['Reclaimed stock', [['fg-ingot', 1]]]]) })),
];
const FORGE_MODS = [mod('fg-heat', 'Heat sense', 'fire', '@forge.heat'), mod('fg-rhythm', 'Steady rhythm', 'drum', '@forge.rhythm')];
const pool = (direction, x) => ({ product: 'count', direction, pool: x });
const forge = system(SYS.FORGE, 'Karrun Forgecraft', 'Roll a handful of dice and count the ones that ring true.', 'tools/smithing/anvil.webp', FORGE_PARTS, {
  resolutionMode: 'simple', categories: ['Smithing'], modifiers: FORGE_MODS,
  craftingCheck: { enabled: true, consumption: use, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: FORGE_MODS.map((m) => m.id),
    simple: { rollFormula: '', dc: 12, thresholdMode: 'meet', evaluation: pool('over', { die: 10, base: '@skills.smith.rank + 1', threshold: '7', required: 2, modifierDestination: 'pool', explode: { enabled: true, faces: { kind: 'best' } } }),
      tiers: [['fg-simple', 'Simple work', 1], ['fg-fine', 'Fine work', 3], ['fg-master', 'Masterwork', 4]].map(([id, name, successes]) => ({ id, name, dc: 12, successes })) } },
  salvageResolutionMode: 'simple',
  salvageCraftingCheck: { enabled: true, consumption: { ...use, consumeComponentOnFail: false }, failureResultPolicy: 'perRecord', defaultModifierPolicy: 'addAll', defaultModifierIds: ['fg-heat'], simple: { rollFormula: '', dc: 12, thresholdMode: 'meet', evaluation: pool('under', { die: 20, base: '2', threshold: '12', required: 2, modifierDestination: 'threshold' }) } },
});
const forgeRecipes = FORGE.map(([id, name, , icon, tier, needs]) => recipe(`fg-r-${id}`, name, SYS.FORGE, icon, {
  description: 'Two to hold it, one to strike it.', categories: ['Smithing'], ...(tier && { checkTierId: tier }), ingredientSets: [simpleSet(`fg-set-${id}`, needs)], resultGroups: [{ id: `fg-g-${id}`, results: [{ componentId: `fg-${id}`, quantity: 1 }] }],
}));

// ---------- Monster Harvesting: Assessment and Carving, spent down a list ----------
const HUNT_PARTS = [['teeth', 'Wyvern Teeth', 'svg', 5], ['hide', 'Wyvern Hide', 'svg', 10], ['stinger', 'Wyvern Stinger', 'svg', 5], ['venom', 'Wyvern Venom', 'webp', 10], ['heart', 'Wyvern Heart', 'svg', 10]].map(([id, name, ext, difficulty]) => parts(`mh-${id}`, name, `gc/${id}.${ext}`, { difficulty }))
  .concat([['beak', 'Owlbear Beak', 'teeth', 5], ['pelt', 'Owlbear Pelt', 'hide', 10], ['oheart', 'Owlbear Heart', 'heart', 10], ['fang', 'Spider Fang', 'stinger', 5], ['silk', 'Silk Gland', 'venom', 10]].map(([id, name, art, difficulty]) => parts(`mh-${id}`, name, `gc/${art}.${art === 'venom' ? 'webp' : 'svg'}`, { difficulty })));
const BODIES = [['wyvern', 'Dead Wyvern', ['teeth', 'hide', 'stinger', 'venom', 'heart']], ['owlbear', 'Dead Owlbear', ['beak', 'pelt', 'oheart']], ['spider', 'Dead Giant Spider', ['fang', 'silk']]].map(([id, name, list]) => fromOf('Carcasses')(`mh-${id}`, name, `gc/${id}.svg`, { difficulty: 1, salvage: reclaim(`mh-${id}`, [['Parts', list.map((p) => [`mh-${p}`, 1])]]) }));
const HUNT_MODS = [mod('mh-int', 'Intelligence', 'brain', '@abilities.int.mod'), mod('mh-dex', 'Dexterity', 'hand', '@abilities.dex.mod'), mod('mh-sur', 'Survival', 'campground', '@skills.sur.bonus'), mod('mh-arc', 'Arcana', 'hat-wizard', '@skills.arc.bonus'), mod('mh-med', 'Medicine', 'kit-medical', '@skills.med.bonus'), mod('mh-nat', 'Nature', 'seedling', '@skills.nat.bonus')];
const HUNT_COMPS = [...BODIES, ...HUNT_PARTS];
const hunt = system(SYS.HUNT, 'Monster Harvesting', 'Take a monster apart while the good parts are still good.', 'gc/teeth.svg', HUNT_COMPS, {
  resolutionMode: 'simple', categories: ['Parts'], modifiers: HUNT_MODS, craftingCheck: { enabled: false },
  salvageResolutionMode: 'progressive',
  salvageCraftingCheck: { enabled: true, consumption: { ...use, consumeComponentOnFail: true }, failureResultPolicy: 'perRecord', progressive: { rollFormula: '1d20', thresholds: { success: 5 }, awardMode: 'equal' }, defaultModifierPolicy: 'playerPicks', maxModifierPicks: 2, defaultModifierIds: HUNT_MODS.map((m) => m.id) },
});

const components = [...RUNE_PARTS, ...TONIC_PARTS, ...FORGE_PARTS, ...HUNT_COMPS];
export const buildContent = () => structuredClone({
  systems: [runework, tonics, forge, hunt], recipes: [...runeRecipes, ...tonicRecipes, ...forgeRecipes], environments: [],
  gatheringConfig: { systems: {}, tasks: [], events: [] }, components, tools: [], recipeItems: [],
});

// ---------- The party, and one person outside it ----------
const PEOPLE = [
  ['brenna', 'Brenna Karrunsdottir', { int: 1, dex: 3 }, { smith: 4, herb: 9, nat: 1 }, { sur: 3, nat: 0 }, { heat: 2, rhythm: 1 }, { 'mh-wyvern': 2, 'mh-owlbear': 2, 'mh-spider': 1, 'rw-slag': 3, 'fg-sword': 2, 'tn-sleep': 1 }],
  ['idrin', 'Idrin Ashfall', { int: 4, dex: 0 }, { smith: 2, herb: 12, nat: 2 }, { sur: 3, nat: 3 }, { heat: 0, rhythm: 1 }, { 'tn-heal': 2 }],
  ['vosk', 'Vosk', { int: 0, dex: 2 }, { smith: 3, herb: 7, nat: 1 }, { sur: 3, med: 3 }, { heat: 1, rhythm: 2 }, { 'fg-shoe': 2 }],
  ['pell', 'Pell Marrowind', { int: 2, dex: 1 }, { smith: 1, herb: 10, nat: 1 }, { arc: 3 }, { heat: 1, rhythm: 0 }, {}],
];
const PACK = { 'rw-bar': 9, 'rw-chalk': 12, 'tn-fern': 7, 'tn-moss': 6, 'tn-bell': 6, 'tn-honey': 3, 'tn-vial': 8, 'fg-ingot': 14, 'fg-leather': 6, 'fg-haft': 4 };
export const PARTY_NAME = 'The Ashfall Company';
export const PARTY_IDS = ['px-brenna', 'px-idrin', 'px-vosk'];
export const ACTORS = { definitions: PEOPLE.map(([id, name]) => ({ id: `px-${id}`, name, img: null })), inventories: Object.fromEntries(PEOPLE.map(([id, , , , , , own]) => [`px-${id}`, { ...PACK, ...own }])) };
export function seedStats(actors) {
  PEOPLE.forEach(([, , ab, ranks, sk, fg], i) => {
    const s = actors[i].system;
    s.abilities = { int: { mod: ab.int }, dex: { mod: ab.dex }, str: { mod: 2 } };
    s.skills = { smith: { rank: ranks.smith }, herb: { value: ranks.herb }, nat: { mod: ranks.nat, bonus: sk.nat ?? 0 }, sur: { bonus: sk.sur ?? 0 }, arc: { bonus: sk.arc ?? 0 }, med: { bonus: sk.med ?? 0 } };
    s.forge = fg;
  });
}
