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
