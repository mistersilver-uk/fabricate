/**
 * The words a Modifier (an Action Adjustment) row reads: its three choices, the grouped "from"
 * options with "All actions" first, and its summary as a `RuleSentence` fragment tree. Every key is
 * a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { actionCategoryKey } from '../../../../../../systems/iterative/actionCategory.js';
import { arrayOrEmpty } from '../../../../../../utils/scalars.js';

/** The op choices, in the order the sentence reads them. */
export const modifierOpOptions = (text) => [
  { value: 'add', label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.OpAdd', 'Increase') },
  {
    value: 'subtract',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.OpSubtract', 'Decrease'),
  },
  {
    value: 'multiply',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.OpMultiply', 'Multiply'),
  },
];

/** What a Modifier changes: an action's cost, or an effect's increase or reduction. */
export const modifierTargetOptions = (text) => [
  { value: 'cost', label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.TargetCost', 'cost') },
  {
    value: 'increase',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.TargetIncrease', 'increase'),
  },
  {
    value: 'reduction',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.TargetReduction', 'reduction'),
  },
];

/** The value a `Select` holds for "all counters", never an iterative id; a write turns it into `null`. */
export const ALL_COUNTERS = '*';

/** "all counters", then each counter, plus a stored counter the library lacks under its id. */
export function modifierCounterOptions(counters, counterId, text) {
  const options = [
    {
      value: ALL_COUNTERS,
      label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.AllCounters', 'all counters'),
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
export const modifierFromGroups = (text) => [
  { id: 'all', label: '' },
  {
    id: 'categories',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.GroupCategories', 'Categories'),
  },
  {
    id: 'actions',
    label: text('FABRICATE.Admin.Manager.Iterative.Modifiers.GroupActions', 'Actions'),
  },
];

/** What the "from" trigger reads: lowercase "all actions", as the summary says it, else the chosen row's label. */
export function modifierFromLabel(options, id, text) {
  if (id === 'all') {
    return text('FABRICATE.Admin.Manager.Iterative.Modifiers.FromAllActions', 'all actions');
  }
  return options.find((option) => option.id === id)?.label ?? '';
}

/** The listed category option a stored category `from` names, ignoring case and surrounding space. */
const foldedCategory = (options, from) =>
  from?.kind === 'category'
    ? options.find(
        (entry) =>
          entry.group === 'categories' &&
          actionCategoryKey(entry.label) === actionCategoryKey(from.category)
      )
    : undefined;

/** The popover id the stored `from` selects: the listed category it folds to, else its own id. */
export const fromSelectedId = (options, from) =>
  foldedCategory(options, from)?.id ?? fromOptionId(from);

/**
 * Every "from" choice, each with its group and a hook, keeping a stored one the library lacks; a
 * stored category that folds to a listed one is that one, never a second row.
 */
export function modifierFromOptions({ categories, actions, from }, text) {
  const option = (id, label, group) => ({ id, label, group, dataId: id });
  const options = [
    option(
      'all',
      text('FABRICATE.Admin.Manager.Iterative.Modifiers.AllActions', 'All actions'),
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
  add: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.Add',
  subtract: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.Subtract',
  multiply: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.Multiply',
});
const TARGET_WORDS = Object.freeze({
  cost: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.TargetCost',
  increase: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.TargetIncrease',
  reduction: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.TargetReduction',
});

function fromFragment(from, actions) {
  if (from?.kind === 'category') {
    return {
      key: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.FromCategory',
      params: { category: from.category },
    };
  }
  if (from?.kind === 'action') {
    const action = actions.find((entry) => entry.id === from.actionId);
    return {
      key: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.FromAction',
      params: { action: action?.label ?? from.actionId },
    };
  }
  return { key: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.FromAll' };
}

function whileClause(when) {
  const count = arrayOrEmpty(when?.rules).length;
  if (count === 0) return null;
  if (count === 1)
    return { key: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.WhileOne', params: {} };
  const key =
    when.combine === 'any'
      ? 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.WhileAny'
      : 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.WhileAll';
  return { key, params: { count } };
}

/**
 * The Modifier's summary as `RuleSentence`'s `{ frameKey, clauseKeys, joinKey, params }`, such as
 * "Multiplies the cost of Heat for Fire actions by 0.5, while its rule holds.", or `null` for an
 * op or target outside its enum, so no sentence guesses a change the Modifier does not make.
 */
export function modifierSentence(entry, { counters, actions }) {
  const opKey = OP_CLAUSES[entry.op];
  const targetKey = TARGET_WORDS[entry.target];
  if (!opKey || !targetKey) return null;
  const counter = counters.find((item) => item.id === entry.counterId);
  const rules = whileClause(entry.when);
  return {
    frameKey: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.Frame',
    clauseKeys: rules ? [opKey, rules.key] : [opKey],
    joinKey: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.Join',
    params: {
      [opKey]: {
        amount: entry.amount,
        target: { key: targetKey },
        counter:
          entry.counterId == null
            ? { key: 'FABRICATE.Admin.Manager.Iterative.Modifiers.Sentence.AllCounters' }
            : (counter?.label ?? entry.counterId),
        from: fromFragment(entry.from, actions),
      },
      ...(rules && { [rules.key]: rules.params }),
    },
  };
}
