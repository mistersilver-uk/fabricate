/**
 * The Checks Studio's per-mode explanation, as data: a callout naming the mode, one paragraph on
 * what it does with a roll, and three facts. Pure, and covering every mode, so
 * `tests/check-mode-callout.test.js` proves exhaustiveness both ways.
 *
 * Alchemy has two entries, not three: there is no `crafting:none`, alchemy at `checkMode: 'none'`
 * being the off state of an optional check, so `checkModeKey` returns `''`.
 * Its simple check states `check:optional` unlike its tiered sibling.
 *
 * The `MODES` table is one copy-paste block, so keep edits inside it small: SonarCloud's CPD
 * measures new-code density over the lines a PR touches.
 */

import { gatheringModeIcon } from '../gatheringModeOptions.js';

const NAMESPACE = 'FABRICATE.Admin.Manager.Checks.Mode.';

const FACT_ICONS = Object.freeze({
  check: 'fas fa-dice-d20',
  outcomes: 'fas fa-code-branch',
  results: 'fas fa-box-open',
  difficulty: 'fas fa-gauge-high',
});

const FACT_LABELS = Object.freeze({
  check: ['FactCheck', 'Check'],
  outcomes: ['FactOutcomes', 'Outcomes'],
  results: ['FactResults', 'Results'],
  difficulty: ['FactDifficulty', 'Difficulty'],
});

/** Resolve a `[key, fallback]` pair to its localization key under the mode namespace. */
function copy(pair) {
  return { key: `${NAMESPACE}${pair[0]}`, fallback: pair[1] };
}

function fact(id, value) {
  return {
    id,
    icon: FACT_ICONS[id],
    label: copy(FACT_LABELS[id]),
    value: copy(value),
  };
}

/** `Check ·` values, shared across modes so two modes never spell one state differently. */
const REQUIRED = ['StateRequired', 'Required'];
const OPTIONAL = ['StateOptional', 'Optional'];
const FIXED_D100 = ['StateFixedD100', 'Fixed d100'];
// Iterative: each Crafting Action rolls at its own difficulty.
const PER_ACTION = ['StatePerAction', 'Per action'];

/**
 * Every mode, keyed `<activity>:<mode>`. `crafting:alchemy` is keyed by the ALCHEMY CHECK MODE,
 * because that is the choice deciding what alchemy rolls.
 */
const BASE_MODES = {
  'crafting:routedByCheck': {
    icon: 'fas fa-dice-d20',
    title: ['RoutedByCheck', 'Routed by check'],
    body: [
      'RoutedByCheckBody',
      'One roll is rolled once and mapped onto a band. Each band is a named tier; recipes ' +
        'bind their result sets to those tiers, so one recipe can produce a ruined, an ' +
        'ordinary or a masterwork result.',
    ],
    facts: ['check:required', 'outcomes:tiers', 'results:tiers'],
  },
  'crafting:routedByIngredients': {
    icon: 'fas fa-flask',
    title: ['RoutedByIngredients', 'Routed by ingredients'],
    body: [
      'RoutedByIngredientsBody',
      'The ingredient set a crafter brings decides which result set is produced. The check ' +
        'is a pass/fail gate over that choice rather than the thing that chooses.',
    ],
    facts: ['check:optional', 'outcomes:passFail', 'results:ingredients'],
  },
  'crafting:simple': {
    icon: 'fas fa-circle-check',
    title: ['Simple', 'Simple'],
    body: [
      'SimpleBody',
      'One roll is measured against the difficulty. The recipe produces its single result ' +
        'set when the roll clears it, and nothing when it does not.',
    ],
    facts: ['check:optional', 'outcomes:passFail', 'results:single'],
  },
  'crafting:progressive': {
    icon: 'fas fa-stairs',
    title: ['Progressive', 'Progressive'],
    body: [
      'ProgressiveBody',
      'The roll produces a value rather than a verdict, and that value is spent down an ' +
        'ordered list of results until it runs out.',
    ],
    facts: ['check:required', 'outcomes:ordered', 'results:spent'],
  },
  'crafting:alchemySimple': {
    icon: 'fas fa-dice-d20',
    title: ['AlchemySimple', 'Simple check'],
    body: [
      'AlchemySimpleBody',
      'A pass/fail check you can switch off. On a pass the success result set is produced; ' +
        'on a fail, the recipe’s failure result set is, if it has one.',
    ],
    facts: ['check:optional', 'outcomes:passFail', 'results:successFailure'],
  },
  'crafting:alchemyTiered': {
    icon: 'fas fa-stairs',
    title: ['AlchemyTiered', 'Tiered check'],
    body: [
      'AlchemyTieredBody',
      'A mandatory routed check. The roll is mapped onto a named tier, and each success tier ' +
        'routes to the result set bound to it.',
    ],
    facts: ['check:required', 'outcomes:tiers', 'results:tiers'],
  },
  'salvage:routed': {
    icon: 'fas fa-dice-d20',
    title: ['RoutedByCheck', 'Routed by check'],
    body: [
      'SalvageRoutedBody',
      'One roll is rolled once and mapped onto a band. Each band is a named tier, and a ' +
        'salvageable item binds its result sets to those tiers.',
    ],
    facts: ['check:required', 'outcomes:tiers', 'results:tiers'],
  },
  'salvage:simple': {
    icon: 'fas fa-circle-check',
    title: ['Simple', 'Simple'],
    body: [
      'SalvageSimpleBody',
      'One roll is measured against the difficulty. A cleared roll returns the item’s ' +
        'salvage results, and a missed one returns nothing.',
    ],
    facts: ['check:optional', 'outcomes:passFail', 'results:single'],
  },
  'salvage:progressive': {
    icon: 'fas fa-stairs',
    title: ['Progressive', 'Progressive'],
    body: [
      'SalvageProgressiveBody',
      'The roll produces a value rather than a verdict, and that value is spent down the ' +
        'item’s ordered salvage results until it runs out.',
    ],
    facts: ['check:required', 'outcomes:ordered', 'results:spent'],
  },
  'crafting:iterative': {
    icon: 'fas fa-arrows-rotate',
    title: ['Iterative', 'Iterative'],
    body: [
      'IterativeBody',
      'Actions that roll the check roll it once per session. The outcome decides which of their ' +
        'effects apply.',
    ],
    facts: ['check:optional', 'outcomes:tiers', 'difficulty:perAction'],
  },
  'gathering:d100': {
    icon: gatheringModeIcon('d100'),
    title: ['GatheringD100', 'd100 roll'],
    body: [
      'GatheringD100Body',
      'Each attempt rolls one d100, and every drop rule on the task is read against that one roll.',
    ],
    facts: ['check:fixedD100', 'outcomes:perDrop', 'results:perDrop'],
  },
};

/** Gathering's Check modes keep a salvage mode's shape and state their own body. */
const MODES = Object.freeze({
  ...BASE_MODES,
  // Simple's check is optional, so its facts follow the switch: `offFacts` while it is off.
  'gathering:simple': {
    icon: gatheringModeIcon('simple'),
    title: ['GatheringSimple', 'Simple'],
    body: [
      'GatheringSimpleBody',
      'With the check on, a passed roll awards the task’s Success set and a failed one its ' +
        'Failure set. With it off, an attempt that meets its requirements awards the Success set.',
    ],
    facts: ['check:optional', 'outcomes:passFail', 'results:successFailure'],
    offFacts: ['check:off', 'outcomes:noRoll', 'results:successSet'],
  },
  'gathering:routed': {
    ...BASE_MODES['salvage:routed'],
    icon: gatheringModeIcon('routed'),
    body: [
      'GatheringRoutedBody',
      'The roll lands on one of the check’s outcomes, and the task awards the result set that outcome is assigned to.',
    ],
  },
  'gathering:progressive': {
    ...BASE_MODES['salvage:progressive'],
    icon: gatheringModeIcon('progressive'),
    body: [
      'GatheringProgressiveBody',
      'The roll yields a value, not a verdict, which is spent down the task’s ordered results ' +
        'until it runs out.',
    ],
  },
});

const FACT_VALUES = Object.freeze({
  'check:required': REQUIRED,
  'check:optional': OPTIONAL,
  'check:fixedD100': FIXED_D100,
  'check:off': ['StateOff', 'Off'],
  'outcomes:tier': ['OutcomesTier', '{count} tier'],
  'outcomes:tiers': ['OutcomesTiers', '{count} tiers'],
  'outcomes:passFail': ['OutcomesPassFail', 'Pass or fail'],
  'outcomes:ordered': ['OutcomesOrdered', 'An ordered list'],
  'outcomes:perDrop': ['OutcomesPerDrop', 'One per drop'],
  'outcomes:noRoll': ['OutcomesNoRoll', 'No roll'],
  'results:tiers': ['ResultsTiers', 'Bound to tiers'],
  'results:ingredients': ['ResultsIngredients', 'Chosen by ingredients'],
  'results:single': ['ResultsSingle', 'One result set'],
  'results:spent': ['ResultsSpent', 'Spent down the list'],
  'results:successFailure': ['ResultsSuccessFailure', 'Success or failure set'],
  'results:perDrop': ['ResultsPerDrop', 'Per drop rule'],
  'results:successSet': ['ResultsSuccessSet', 'Success set'],
  'difficulty:perAction': PER_ACTION,
});

/** Every key this module can describe, for the exhaustiveness gate. */
export const CHECK_MODE_KEYS = Object.freeze(Object.keys(MODES));

/**
 * The key for one (activity, mode) pair. Alchemy is folded onto its CHECK MODE here rather than
 * at every call site, so the one place knowing `alchemy` is not itself a check mode is this one.
 * @param {object} args
 * @param {string} args.activity `crafting` | `salvage` | `gathering`.
 * @param {string} args.mode The authored resolution mode for that activity.
 * @param {string} [args.alchemyCheckMode] `none` | `simple` | `tiered`, for `crafting:alchemy`.
 * @returns {string} The `MODES` key, or `''` when the pair is not one this studio renders.
 */
export function checkModeKey({ activity, mode, alchemyCheckMode = '' } = {}) {
  if (activity === 'crafting' && mode === 'alchemy') {
    if (alchemyCheckMode === 'simple') return 'crafting:alchemySimple';
    if (alchemyCheckMode === 'tiered') return 'crafting:alchemyTiered';
    // `none` is the OFF state, whose route renders no roll section, so `''` makes the caller
    // render nothing rather than a description of a mode the GM did not choose.
    return '';
  }
  const key = `${activity}:${mode}`;
  return Object.hasOwn(MODES, key) ? key : '';
}

/**
 * Describe one resolution mode, returning `null` for a pair this studio does not render so a
 * caller renders NOTHING rather than a callout about another mode: a missing explanation is a
 * gap, a confident wrong one is a lie.
 * @param {object} args
 * @param {string} args.activity `crafting` | `salvage` | `gathering`.
 * @param {string} args.mode The authored resolution mode.
 * @param {string} [args.alchemyCheckMode] The alchemy check mode, when `mode` is `alchemy`.
 * @param {number} [args.outcomeCount] Authored outcome tiers, for the `{count} tiers` fact.
 * @param {boolean} [args.checkOn] Whether the check is on; a mode with `offFacts` states them off.
 * @returns {{key: string, icon: string, title: object, body: object,
 *   facts: object[]}|null}
 */
export function describeCheckMode({
  activity,
  mode,
  alchemyCheckMode = '',
  outcomeCount = 0,
  checkOn = true,
} = {}) {
  const key = checkModeKey({ activity, mode, alchemyCheckMode });
  if (!key) return null;
  const entry = MODES[key];
  const facts = checkOn === false && entry.offFacts ? entry.offFacts : entry.facts;
  return {
    key,
    icon: entry.icon,
    title: copy(entry.title),
    body: copy(entry.body),
    facts: facts.map((listed) => {
      // A count of exactly 1 reads "1 tier"; 0 and every other count keep the plural.
      const token =
        listed === 'outcomes:tiers' && Number(outcomeCount) === 1 ? 'outcomes:tier' : listed;
      return {
        ...fact(token.slice(0, token.indexOf(':')), FACT_VALUES[token]),
        // Interpolated through the same `{count}` syntax Foundry's `i18n.format` uses, so the
        // fallback path renders a number rather than a literal `{count}`.
        data: { count: String(Number(outcomeCount) || 0) },
      };
    }),
  };
}
