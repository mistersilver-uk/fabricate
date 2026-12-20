/**
 * One stage fixture for the Choose one band, fed to the engine report and the band presenter alike:
 * a fixed requirement overlapping an option, two bands sharing an item, a tag slot taking a stack an
 * option needs, and two parts of one All-of drawing on one stack.
 */
export const NAMES = Object.freeze({
  steel: 'Steel Ingot',
  oak: 'Oak Haft',
  leather: 'Leather Strip',
  sinew: 'Sinew',
  bone: 'Bone Grip',
  rivet: 'Iron Rivets',
  resin: 'Pine Resin',
});

export const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
export const tagged = (tag, quantity = 1) => ({
  quantity,
  match: { type: 'tags', tags: [tag], tagMatch: 'any' },
});
export const coins = (unit, amount) => ({ quantity: 1, match: { type: 'currency', unit, amount } });

export const stack = (componentId, quantity, tags = []) => ({
  uuid: `${componentId}-stack`,
  id: `${componentId}-stack`,
  componentId,
  tags,
  name: NAMES[componentId] ?? componentId,
  system: { quantity },
});

export const matchesItem = (_recipe, option, item) => {
  const match = option?.match;
  if (match?.type === 'component') return match.componentId === item.componentId;
  if (match?.type === 'tags') return match.tags.some((tag) => item.tags?.includes(tag));
  return false;
};

export const deps = Object.freeze({
  matchesItem,
  componentName: (_recipe, id) => NAMES[id] ?? id,
  componentImg: () => null,
  essenceDefinition: () => null,
  essenceName: () => '',
  currencyUnits: () => [],
});

/**
 * Groups, in authored order: a fixed 2 Steel Ingot; a tag slot of 1 "bone"; the first band (4
 * Steel Ingot, or an All-of of Oak Haft and 3 Sinew); the second band (1 Steel Ingot, or an All-of
 * of 2 "bone" and 2 Bone Grip, both drawing on the one bone stack the tag slot also takes from).
 */
export const STAGE_GROUPS = Object.freeze([
  { id: 'g-fixed', options: [component('steel', 2)] },
  { id: 'g-tag', options: [tagged('bone', 1)] },
  {
    id: 'g-band-1',
    options: [component('steel', 4), { allOf: [component('oak'), component('sinew', 3)] }],
  },
  {
    id: 'g-band-2',
    options: [component('steel', 1), { allOf: [tagged('bone', 2), component('bone', 2)] }],
  },
]);

/** Six Steel Ingot, one Oak Haft, one Sinew and three Bone Grip, held. */
export const STAGE_ITEMS = Object.freeze([
  stack('steel', 6),
  stack('oak', 1),
  stack('sinew', 1),
  stack('bone', 3, ['bone']),
]);

const afford = (balance) => (match) => balance >= Number(match?.amount);
const affordTogether = (balance) => (spends) =>
  spends.reduce((sum, spend) => sum + Number(spend?.amount), 0) <= balance;
const purse = (balance) => ({ balanceIn: () => balance, worth: () => 1 });

/**
 * Bands where a part-by-part count could disagree with the solver, each over group `g`: a tag part
 * sharing a stack with an exact part, the same with the tag part authored and listed first, a coin
 * option the purse pays exactly beside a fixed coin cost, a coin option the purse holds but the
 * spender refuses, one the purse cannot pay beside the fixed cost above it, and a group the
 * resolver reports short through its bare `{ group }` fallback, an entry that names no row of any
 * option.
 */
export const VERDICT_CASES = Object.freeze({
  tagSharesStack: {
    groups: [
      {
        id: 'g',
        options: [component('steel'), { allOf: [tagged('bone', 2), component('bone', 2)] }],
      },
    ],
    items: [stack('steel', 1), stack('bone', 3, ['bone']), stack('antler', 2, ['bone'])],
  },
  tagListedFirst: {
    groups: [
      { id: 'g', options: [component('steel'), { allOf: [tagged('bone'), component('bone')] }] },
    ],
    items: [stack('bone', 1, ['bone']), stack('antler', 1, ['bone'])],
  },
  coinsAbove: {
    groups: [
      { id: 'fixed', options: [coins('sp', 20)] },
      { id: 'g', options: [component('oak'), coins('sp', 15)] },
    ],
    items: [],
    affordCurrency: afford(35),
    affordSpendsTogether: affordTogether(35),
    balance: purse(35),
  },
  coinsRefused: {
    groups: [{ id: 'g', options: [component('oak'), coins('sp', 15)] }],
    items: [],
    overrides: { g: { optionIndex: 1 } },
    affordCurrency: () => false,
    affordSpendsTogether: affordTogether(30),
    balance: purse(30),
  },
  coinsExhausted: {
    groups: [
      { id: 'fixed', options: [coins('sp', 6)] },
      { id: 'g', options: [component('oak'), coins('sp', 6)] },
    ],
    items: [],
    overrides: { g: { optionIndex: 1 } },
    affordCurrency: afford(10),
    affordSpendsTogether: affordTogether(10),
    balance: purse(10),
  },
  shortfallNamesNoRow: {
    groups: [{ id: 'g', options: [component('steel'), component('oak')] }],
    items: [stack('steel', 1), stack('oak', 1)],
    reshape: (selection) => ({
      ...selection,
      success: false,
      missingGroups: [{ group: { id: 'g' } }],
    }),
  },
});
