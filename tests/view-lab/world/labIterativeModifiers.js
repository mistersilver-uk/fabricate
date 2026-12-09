/**
 * The Modifier and Recipe Value lab states (issue 3088), each over the Ironworks library it is
 * given, whose one Modifier is Forge bonus (+1 to Strike's Temper gain). Every Modifier belongs to
 * the Roaring status, which draws it. This module imports nothing, so the world files that install
 * it share no cycle.
 */
const adjustment = (id, name, extra = {}) => ({
  id,
  name,
  op: 'add',
  target: 'cost',
  counterId: null,
  from: { kind: 'all' },
  amount: '1',
  when: { combine: 'all', rules: [] },
  ...extra,
});

const ROARING = Object.freeze({
  id: 'roaring',
  label: 'Roaring',
  description: 'The forge is hot.',
  maxStacks: 2,
});

/** Adds the Roaring status and ties every Modifier to it, as the Statuses card draws them. */
const inRoaring = (library) => ({
  ...library,
  statuses: [{ ...ROARING }],
  actionAdjustments: library.actionAdjustments.map((entry) => ({
    ...entry,
    when: {
      combine: 'all',
      rules: [{ source: 'status', op: 'in', statusIds: ['roaring'] }, ...(entry.when?.rules ?? [])],
    },
  })),
});

/** Halves every Fire action's Heat cost, with no other While rule, so it applies whenever Roaring does. */
const steadyHands = () =>
  adjustment('steadyHands', 'Steady hands', {
    op: 'multiply',
    counterId: 'heat',
    from: { kind: 'category', category: 'Fire' },
    amount: '0.5',
  });

const QUALITY = Object.freeze({ id: 'quality', label: 'Quality', defaultValue: 2 });
const HEAT_CAP = Object.freeze({ id: 'heatCap', label: 'Heat cap', defaultValue: 10 });

/** Forge bonus reads the Quality recipe value and holds only while Heat is at least 3. */
function modifiers(library) {
  return inRoaring({
    ...library,
    actionAdjustments: [
      ...library.actionAdjustments.map((entry) => ({
        ...entry,
        amount: '@recipe.quality',
        when: {
          combine: 'all',
          rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 3 }],
        },
      })),
      steadyHands(),
    ],
    recipeValues: [{ ...QUALITY }, { ...HEAT_CAP }],
  });
}

/** The Sessions screen's Modifiers and Recipe values states. */
export const LAB_MODIFIER_STATES = Object.freeze({
  modifiers,
  // Steady hands stores its category as `fire`, which the picker reads as the listed Fire.
  modifierFromFolded: (library) => {
    const held = modifiers(library);
    const folded = (entry) =>
      entry.id === 'steadyHands'
        ? { ...entry, from: { kind: 'category', category: 'fire' } }
        : entry;
    return { ...held, actionAdjustments: held.actionAdjustments.map(folded) };
  },
  // No Modifier and no recipe value, so the Roaring-less Statuses card and Recipe values say so.
  modifiersEmpty: (library) => ({ ...library, actionAdjustments: [], recipeValues: [] }),
  // Forge bonus's amount does not parse, and Broken tithe's change is unknown, kept as authored.
  modifierInvalid: (library) =>
    inRoaring({
      ...library,
      actionAdjustments: [
        ...library.actionAdjustments.map((entry) => ({ ...entry, amount: '1 +' })),
        adjustment('brokenTithe', 'Broken tithe', { op: 'divide' }),
      ],
    }),
  // A Modifier on Strike's Slag cost, which Strike never pays, so it matches nothing.
  modifierMatchesNothing: (library) =>
    inRoaring({
      ...library,
      actionAdjustments: [
        adjustment('slagTithe', 'Slag tithe', {
          counterId: 'slag',
          from: { kind: 'action', actionId: 'strike' },
        }),
      ],
    }),
  recipeValues: modifiers,
  // Quality has no name and Heat cap's default cannot be read.
  recipeValueInvalid: (library) => ({
    ...library,
    recipeValues: [
      { ...QUALITY, label: '' },
      { ...HEAT_CAP, defaultValue: null },
    ],
  }),
  // Iron Bar adds 2 Heat per bar, up to 6, and 1 Temper once; Tempered Blade tracks only Heat.
  startRules: (library) => ({ ...library, componentRules: [ironBarRules()] }),
  // Iron Bar's rules were saved as something other than a list.
  startRulesUnreadable: (library) => ({
    ...library,
    componentRules: [{ componentId: 'iw-iron-bar', rules: 'kept' }],
  }),
  // Iron Bar's Heat amount does not parse.
  startRulesInvalid: (library) => ({
    ...library,
    componentRules: [
      { ...ironBarRules(), rules: [startRule('heatPerBar', 'heat', { amount: '2 +' })] },
    ],
  }),
});

const startRule = (id, counterId, extra = {}) => ({
  id,
  counterId,
  op: 'add',
  amount: '2',
  per: 'unit',
  ...extra,
});

/** Iron Bar's Starting Counter Rules. */
function ironBarRules() {
  return {
    componentId: 'iw-iron-bar',
    rules: [
      startRule('heatPerBar', 'heat', { cap: 6 }),
      startRule('temperOnce', 'temper', { amount: '1', per: 'once' }),
    ],
  };
}

/** Sets Tempered Blade's Iron Bar option's override to `rules`. */
function bladeOverride(content, rules) {
  const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
  blade.ingredientSets[0].ingredientGroups[0].options[0].startingCounterRules = rules;
}

/** The recipe states of a Tempered Blade ingredient's own Starting counters, over `authoring`. */
export const LAB_START_RULE_RECIPE_STATES = Object.freeze({
  ingredientOverride: (content) =>
    bladeOverride(content, [startRule('blade', 'heat', { amount: '1', per: 'once' })]),
  ingredientOverrideEmpty: (content) => bladeOverride(content, []),
  // Tempered Blade's Iron Bar may be swapped for any tagged item, which draws no Starting counters.
  ingredientTagOption: (content) => {
    const blade = content.recipes.find((entry) => entry.id === 'iw-r-blade');
    blade.ingredientSets[0].ingredientGroups[0].options.push({
      quantity: 1,
      match: { type: 'tags', tags: ['metal'], tagMatch: 'any' },
    });
  },
});
