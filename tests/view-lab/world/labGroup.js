// Prototype fixture: Ashfall Runework with DC tiers, more recipes, and a choice of modifier rule.
const RULES = { group: {}, 'group-highest': { defaultModifierPolicy: 'highest' }, 'group-recipe': { defaultModifierPolicy: 'bySubject' } };
const MORE = [
  ['rw-r-chalk', 'Chalk a Signal Rune', 'sundries/scrolls/scroll-runed-brown.webp', 'rw-tier-simple'],
  ['rw-r-lamp', 'Etch a Ward Lamp', 'sundries/lights/lantern-iron-yellow.webp', 'rw-tier-simple'],
  ['rw-r-ring', 'Engrave a Warding Ring', 'equipment/finger/ring-band-engraved-lines-gold.webp', 'rw-tier-fine'],
  ['rw-r-shield', 'Carve a Rune Shield', 'equipment/shield/heater-crystal-blue.webp', 'rw-tier-fine'],
  ['rw-r-greathammer', 'Bind a Thunder Hammer', 'weapons/hammers/hammer-double-steel.webp', 'rw-tier-greater'],
];
export const isGroup = (s) => Object.hasOwn(RULES, s ?? '');
export function seedGroup(content, state) {
  const system = content.systems.find((s) => s.id === 'lab-runework');
  const check = structuredClone(system.craftingCheck);
  check.routed.tiers = [
    { id: 'rw-tier-simple', name: 'Simple marks', dc: 10 },
    { id: 'rw-tier-fine', name: 'Fine engraving', dc: 15 },
    { id: 'rw-tier-greater', name: 'Greater runes', dc: 20 },
  ];
  system.craftingCheck = { ...check, ...RULES[state] };
  const blade = content.recipes.find((r) => r.id === 'rw-r-blade');
  content.recipes = content.recipes.filter((r) => r.id !== 'rw-r-coin-claimed');
  content.recipes.push(...MORE.map(([id, name, img, checkTierId]) => ({ ...structuredClone(blade), id, name, checkTierId, img: blade.img.replace(/icons\/.*/, `icons/${img}`) })));
}
