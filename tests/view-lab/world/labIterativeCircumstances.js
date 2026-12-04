/**
 * The Circumstance lab states (issue 3090), each over the Ironworks library it is given: Normal
 * 1–60, Good 61–90 at +2 which Normal always follows, and Poor 91–100 at −2, starting Normal. This
 * module imports nothing, so the world files that install it share no cycle.
 */
const circumstance = (id, label, tint, range, extra = {}) => ({
  id,
  label,
  tint,
  range,
  next: null,
  checkBonus: 0,
  ...extra,
});

const follows = (circumstanceId, always = true, range = null) => ({
  circumstanceId,
  always,
  roll: '1d100',
  range: range ?? { min: 1, max: 100 },
});

/** The three circumstances, on, starting Normal. */
const circumstancesOn = () => ({
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    circumstance(
      'normal',
      'Normal',
      'mist',
      { min: 1, max: 60 },
      {
        description: 'The forge burns steady.',
      }
    ),
    circumstance(
      'good',
      'Good',
      'sage',
      { min: 61, max: 90 },
      {
        description: 'A hot spot glows.',
        checkBonus: 2,
        next: follows('normal'),
      }
    ),
    circumstance(
      'poor',
      'Poor',
      'rose',
      { min: 91, max: 100 },
      {
        description: 'The coal is wet.',
        checkBonus: -2,
      }
    ),
  ],
});

const withCircumstances = (library, circumstances) => ({ ...library, circumstances });

/** Edits the circumstance `id` of the on block with `patch`. */
const editing = (id, patch) => {
  const block = circumstancesOn();
  return {
    ...block,
    list: block.list.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
  };
};

/** The manager's Circumstances states, each a library made from the Ironworks one it is given. */
export const LAB_CIRCUMSTANCE_STATES = Object.freeze({
  circumstancesOn: (library) => withCircumstances(library, circumstancesOn()),
  // The same list, switched off.
  circumstancesOff: (library) =>
    withCircumstances(library, { ...circumstancesOn(), enabled: false }),
  // On, with nothing listed yet.
  circumstancesEmpty: (library) =>
    withCircumstances(library, { ...circumstancesOn(), startId: null, list: [] }),
  // A list that is not an array, kept as authored.
  circumstancesInvalid: (library) =>
    withCircumstances(library, { enabled: true, list: 'Normal, Good' }),
  // Good is followed by Poor only on a 1d100 roll of 31–60.
  circumstancesRolledFollower: (library) =>
    withCircumstances(
      library,
      editing('good', { next: follows('poor', false, { min: 31, max: 60 }) })
    ),
  // Good overlaps Normal, 91–100 matches nothing, and Poor can never be rolled.
  circumstancesFaults: (library) => {
    const block = circumstancesOn();
    const ranges = {
      normal: { min: 1, max: 70 },
      good: { min: 61, max: 90 },
      poor: { min: 120, max: 130 },
    };
    return withCircumstances(library, {
      ...block,
      list: block.list.map((entry) => ({ ...entry, range: ranges[entry.id] })),
    });
  },
  // No first session is chosen.
  circumstancesStartMissing: (library) =>
    withCircumstances(library, { ...circumstancesOn(), startId: null }),
  // Strike can be taken only in a Good session.
  circumstancesRule: (library) => ({
    ...withCircumstances(library, circumstancesOn()),
    actions: library.actions.map((action) =>
      action.id === 'strike'
        ? {
            ...action,
            availability: {
              ...action.availability,
              rules: [
                ...action.availability.rules,
                { source: 'circumstance', op: 'in', circumstanceIds: ['good'] },
              ],
            },
          }
        : action
    ),
  }),
});

/** Narrows `recipeId`'s step at `index` of the seeded `content` to `circumstances`. */
const narrowing = (content, recipeId, index, circumstances) => {
  const step = content.recipes.find((entry) => entry.id === recipeId).steps[index];
  step.iterative = { ...step.iterative, circumstances };
};

/**
 * The recipe step card's Circumstances states, each over the authored Ironworks `system` with the
 * three circumstances on.
 */
export const LAB_CIRCUMSTANCE_RECIPE_STATES = Object.freeze({
  // Etched Sword's second step leaves out Poor.
  stepCircumstances: (content, system) => {
    system.iterative = LAB_CIRCUMSTANCE_STATES.circumstancesOn(system.iterative);
    narrowing(content, 'iw-r-sword', 1, { mode: 'only', circumstanceIds: ['normal', 'good'] });
  },
  // Tempered Blade is one step, so its list reads "Circumstances".
  stepCircumstancesSingle: (_content, system) => {
    system.iterative = LAB_CIRCUMSTANCE_STATES.circumstancesOn(system.iterative);
  },
  // Etched Sword's second step allows none.
  stepNoCircumstance: (content, system) => {
    system.iterative = LAB_CIRCUMSTANCE_STATES.circumstancesOn(system.iterative);
    narrowing(content, 'iw-r-sword', 1, { mode: 'only', circumstanceIds: [] });
  },
});

/** Excellent, which the roll never picks: it only ever follows another circumstance. */
const EXCELLENT = () =>
  circumstance('excellent', 'Excellent', 'butter', null, {
    description: 'The iron sings under the hammer.',
    checkBonus: 4,
  });

/**
 * The player's Workpiece circumstances (issue 3090, P5), which a run's terms carry: the three plus
 * Excellent, each entry of `edits` patching the circumstance it names.
 */
export function workpieceCircumstances(edits = {}) {
  const block = circumstancesOn();
  return {
    ...block,
    list: [...block.list, EXCELLENT()].map((entry) =>
      edits[entry.id] ? { ...entry, ...edits[entry.id] } : entry
    ),
  };
}

/** Good, followed by Poor only on a 1d100 roll of 31–60. */
export const ROLLED_FOLLOWER = Object.freeze({
  good: { next: follows('poor', false, { min: 31, max: 60 }) },
});

/** Good with a long mixed-case name and a description holding one long unbroken word. */
export const LONG_GOOD = Object.freeze({
  good: {
    label: 'Gloriously Well-Tempered By The Forge’s Own Ember',
    description:
      'Radiant Blacksmith’s Glow: Supercalifragilisticexpialidocious_Anvil_Resonance_Hotspot.',
  },
});
