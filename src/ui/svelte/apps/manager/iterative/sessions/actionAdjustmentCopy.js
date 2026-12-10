/**
 * The words an Action Adjustment row reads: its three choices, the grouped "from"
 * options with "All actions" first, and its summary as a `RuleSentence` fragment tree. Every key is
 * a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { actionCategoryKey } from '../../../../../../systems/iterative/actionCategory.js';
import { arrayOrEmpty } from '../../../../../../utils/scalars.js';

/** The op choices, in the order the sentence reads them. */
export const actionAdjustmentOpOptions = (text) => [
  { value: 'add', label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.OpAdd', 'Increase') },
  {
    value: 'subtract',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.OpSubtract', 'Decrease'),
  },
  {
    value: 'multiply',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.OpMultiply', 'Multiply'),
  },
];

/** What an Action Adjustment changes: an action's cost, or an effect's increase or reduction. */
export const actionAdjustmentTargetOptions = (text) => [
  {
    value: 'cost',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.TargetCost', 'cost'),
  },
  {
    value: 'increase',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.TargetIncrease', 'increase'),
  },
  {
    value: 'reduction',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.TargetReduction', 'reduction'),
  },
];

/** The value a `Select` holds for "all counters", never an iterative id; a write turns it into `null`. */
export const ALL_COUNTERS = '*';

/** "all counters", then each counter, plus a stored counter the library lacks under its id. */
export function actionAdjustmentCounterOptions(counters, counterId, text) {
  const options = [
    {
      value: ALL_COUNTERS,
      label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.AllCounters', 'all counters'),
    },
    ...counters.map((counter) => ({ value: counter.id, label: counter.label })),
  ];
  const missing = counterId != null && counters.every((counter) => counter.id !== counterId);
  return missing ? [...options, { value: counterId, label: counterId }] : options;
}

/** The popover id of a stored `from`. */
export function fromOptionId(from) {
  if (from?.kind === 'category') return `category:${from.category}`;
  if (from?.kind === 'action') return `action:${from.actionId}`;
  return 'all';
}

/** The `from` a popover id writes. */
export function fromOfOption(id) {
  if (id.startsWith('category:')) return { kind: 'category', category: id.slice(9) };
  if (id.startsWith('action:')) return { kind: 'action', actionId: id.slice(7) };
  return { kind: 'all' };
}

/** The popover's groups: "All actions" sits in the unlabelled first, because ungrouped rows render last. */
export const actionAdjustmentFromGroups = (text) => [
  { id: 'all', label: '' },
  {
    id: 'categories',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.GroupCategories', 'Categories'),
  },
  {
    id: 'actions',
    label: text('FABRICATE.Admin.Manager.Iterative.Adjustments.GroupActions', 'Actions'),
  },
];

/** What the "from" trigger reads: lowercase "all actions", as the summary says it, else the chosen row's label. */
export function actionAdjustmentFromLabel(options, id, text) {
  if (id === 'all') {
    return text('FABRICATE.Admin.Manager.Iterative.Adjustments.FromAllActions', 'all actions');
  }
  return options.find((option) => option.id === id)?.label ?? '';
}

/** The first of `entries` whose name (`nameOf`) folds to `stored`, ignoring case and surrounding space. */
function listedCategory(entries, stored, nameOf = (entry) => entry) {
  const key = actionCategoryKey(stored);
  return arrayOrEmpty(entries).find((entry) => actionCategoryKey(nameOf(entry)) === key);
}

/** The listed category option a stored category `from` names. */
const foldedCategory = (options, from) =>
  from?.kind === 'category'
    ? listedCategory(
        options.filter((entry) => entry.group === 'categories'),
        from.category,
        (entry) => entry.label
      )
    : undefined;

/** The popover id the stored `from` selects: the listed category it folds to, else its own id. */
export const fromSelectedId = (options, from) =>
  foldedCategory(options, from)?.id ?? fromOptionId(from);

/**
 * Every "from" choice, each with its group and a hook, keeping a stored one the library lacks; a
 * stored category that folds to a listed one is that one, never a second row.
 */
export function actionAdjustmentFromOptions({ categories, actions, from }, text) {
  const option = (id, label, group) => ({ id, label, group, dataId: id });
  const options = [
    option(
      'all',
      text('FABRICATE.Admin.Manager.Iterative.Adjustments.AllActions', 'All actions'),
      'all'
    ),
    ...categories.map((name) => option(`category:${name}`, name, 'categories')),
    ...actions.map((action) => option(`action:${action.id}`, action.label, 'actions')),
  ];
  const stored = fromOptionId(from);
  if (foldedCategory(options, from) || options.some((entry) => entry.id === stored)) return options;
  const group = from?.kind === 'category' ? 'categories' : 'actions';
  return [...options, option(stored, from?.category ?? from?.actionId ?? stored, group)];
}

const OP_CLAUSES = Object.freeze({
  add: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.Add',
  subtract: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.Subtract',
  multiply: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.Multiply',
});
const TARGET_WORDS = Object.freeze({
  cost: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.TargetCost',
  increase: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.TargetIncrease',
  reduction: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.TargetReduction',
});

/** The "from" clause; a stored category is named as the listed one it folds to, else as stored. */
function fromFragment(from, actions, categories) {
  if (from?.kind === 'category') {
    const listed = listedCategory(categories, from.category);
    return {
      key: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.FromCategory',
      params: { category: listed ?? from.category },
    };
  }
  if (from?.kind === 'action') {
    const action = actions.find((entry) => entry.id === from.actionId);
    return {
      key: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.FromAction',
      params: { action: action?.label ?? from.actionId },
    };
  }
  return { key: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.FromAll' };
}

function whileClause(when) {
  const count = arrayOrEmpty(when?.rules).length;
  if (count === 0) return null;
  if (count === 1)
    return { key: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.WhileOne', params: {} };
  const key =
    when.combine === 'any'
      ? 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.WhileAny'
      : 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.WhileAll';
  return { key, params: { count } };
}

/**
 * The Action Adjustment's summary as `RuleSentence`'s `{ frameKey, clauseKeys, joinKey, params }`, such as
 * "Multiplies the cost of Heat for Fire actions by 0.5, while its rule holds.", or `null` for an
 * op or target outside its enum, so no sentence guesses a change the Action Adjustment does not make.
 */
export function actionAdjustmentSentence(entry, { counters, actions, categories = [] }) {
  const opKey = OP_CLAUSES[entry.op];
  const targetKey = TARGET_WORDS[entry.target];
  if (!opKey || !targetKey) return null;
  const counter = counters.find((item) => item.id === entry.counterId);
  const rules = whileClause(entry.when);
  return {
    frameKey: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.Frame',
    clauseKeys: rules ? [opKey, rules.key] : [opKey],
    joinKey: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.Join',
    params: {
      [opKey]: {
        amount: entry.amount,
        target: { key: targetKey },
        counter:
          entry.counterId == null
            ? { key: 'FABRICATE.Admin.Manager.Iterative.Adjustments.Sentence.AllCounters' }
            : (counter?.label ?? entry.counterId),
        from: fromFragment(entry.from, actions, categories),
      },
      ...(rules && { [rules.key]: rules.params }),
    },
  };
}
