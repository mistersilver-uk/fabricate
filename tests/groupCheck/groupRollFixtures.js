/** The checks, dice and runners the group seam suites share. */
import { CraftingEngine } from '../../src/systems/CraftingEngine.js';
import { preparedCountCheck } from '../helpers/countFixtures.js';
import { installTermBearingRoll } from '../helpers/termBearingRoll.js';

export const OVER = Object.freeze({
  product: 'sum',
  direction: 'over',
  target: { source: 'fixed' },
});
export const UNDER = Object.freeze({
  product: 'sum',
  direction: 'under',
  target: { source: 'fixed' },
});
export const ACTOR = Object.freeze({
  id: 'roller',
  uuid: 'Actor.roller',
  name: 'Roller',
  getRollData: () => ({}),
});
export const TIERS = Object.freeze([
  { id: 'fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
  { id: 'botch', name: 'Botch', success: false, breakTools: false, dc: -5 },
]);
export const LIBRARY = Object.freeze([
  { id: 'flat', label: 'Flat', expression: '2' },
  { id: 'big', label: 'Big', expression: '5' },
  { id: 'third', label: 'Third', expression: '1' },
]);
/** Each library modifier's flat value, read from the library the checks use. */
export const VALUE = Object.fromEntries(
  LIBRARY.map(({ id, expression }) => [id, Number(expression)])
);
export const HELP = Object.freeze([{ source: 'group', label: 'Help', form: 'scalar', value: 3 }]);
export const MODES = Object.freeze(['simple', 'routed', 'progressive']);
export const replaced = (replacesRoll) => ({ replacesRoll });

/**
 * Installs the term-bearing dice, which roll the middle face, and a `game` with a user. Returns
 * the formulas constructed and evaluated, and `restore()`.
 */
export function installSumDice() {
  const constructed = [];
  const rolled = [];
  const dice = installTermBearingRoll({
    onConstruct: (roll) => {
      constructed.push(roll._formula);
    },
    extend: (Base) =>
      class extends Base {
        async evaluate(options) {
          await super.evaluate(options);
          rolled.push(this._formula);
          return this;
        }
      },
  });
  Reflect.set(globalThis, 'game', { user: { id: 'user-1', name: 'GM' } });
  return {
    constructed,
    rolled,
    restore() {
      dice.restore();
      Reflect.deleteProperty(globalThis, 'game');
    },
  };
}

const PREPARED_MODES = Object.freeze({
  simple: 'simple',
  routed: 'routedByCheck',
  progressive: 'progressive',
});

/**
 * A prepared summed check of `kind` against 14 over `formula`; `group` joins its decision policy
 * and `config` its check config.
 */
export function preparedSum({
  kind = 'simple',
  evaluation = OVER,
  group = null,
  triggers = [],
  thresholdMode = 'meet',
  formula = '1d20',
  advantage,
  config = {},
} = {}) {
  const graded = kind !== 'progressive';
  return {
    mode: PREPARED_MODES[kind],
    slot: kind,
    rollFormula: formula,
    checkConfig: {
      rollFormula: formula,
      dc: 14,
      evaluation,
      advantage,
      checkBreakage: { triggers },
      ...config,
    },
    decisionPolicy: {
      dc: graded ? 14 : null,
      target: graded ? 14 : null,
      targetSource: graded ? 'fixed' : null,
      targetTerms: graded ? [{ kind: 'anchor', value: 14 }] : null,
      thresholdMode,
      type: kind === 'routed' ? 'relative' : null,
      relativeOutcomes: kind === 'routed' ? TIERS : [],
      fixedOutcomes: [],
      clampToNearest: kind === 'routed',
      minOutcomeId: null,
      ...(group && { group }),
    },
  };
}

/** A prepared count check of `kind`, needing 2, with the GM's `group`; `count` edits its policy. */
export function preparedCount(kind, group, count = {}) {
  const preparation = preparedCountCheck({ count: { required: 2, ...count } });
  Object.assign(preparation, { mode: PREPARED_MODES[kind], slot: kind });
  Object.assign(preparation.decisionPolicy, { type: 'relative', relativeOutcomes: TIERS });
  if (group) preparation.decisionPolicy.group = group;
  return preparation;
}

export const COMPONENT = Object.freeze({ id: 'ore', name: 'Ore', salvage: { enabled: true } });

/** The authored salvage check of `mode`, rolling `1d20` against 14 unless `check` says otherwise. */
function salvageCheck(mode, check) {
  const base = { rollFormula: '1d20', checkBreakage: { triggers: [] }, ...check };
  if (mode === 'progressive') return base;
  const graded = { dc: 14, thresholdMode: 'meet', ...base };
  if (mode === 'simple') return graded;
  return { type: 'relative', relativeOutcomes: TIERS, fixedOutcomes: [], ...graded };
}

/**
 * A salvage system rolling `mode` over `check`, whose library modifiers are `marked` under
 * `policy`; `settings` adds check-level modifier settings.
 */
export function salvageSystem({
  mode = 'simple',
  check = {},
  marked = [],
  policy = 'addAll',
  settings = {},
} = {}) {
  return {
    id: 'sys',
    salvageResolutionMode: mode,
    modifiers: LIBRARY,
    salvageCraftingCheck: {
      defaultModifierPolicy: policy,
      defaultModifierIds: marked,
      ...settings,
      [mode]: salvageCheck(mode, check),
    },
  };
}

/** One salvage check through the real runners, non-interactive unless `request` says otherwise. */
export function salvage(system, request = {}, component = COMPONENT) {
  return new CraftingEngine({}, null, {})._runSalvageCraftingCheck(component, system, ACTOR, {
    interactive: false,
    ...request,
  });
}
