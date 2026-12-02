/**
 * The GM's view of the iterative library, as pure functions: the id a new entry is minted with,
 * the name rule a Counter keeps, where a Counter, Crafting Action or Recipe Value is used, and each
 * Crafting Action's issue counts as Validation reports them.
 */
import { iterativeStepsOf } from '../../../../../models/iterativeStepConfig.js';
import { isIterativeId } from '../../../../../systems/iterative/counterRule.js';
import { analyzeIterativeExpression } from '../../../../../systems/iterative/expression.js';
import { evaluateIterativeReadiness } from '../../../../../systems/iterative/iterativeReadiness.js';
import { arrayOrEmpty, isPlainObject, trimString } from '../../../../../utils/scalars.js';

const ID_FALLBACKS = Object.freeze({
  counter: 'counter',
  action: 'action',
  cost: 'cost',
  effect: 'effect',
  material: 'material',
  actionAdjustment: 'actionAdjustment',
  recipeValue: 'recipeValue',
  startRule: 'startRule',
  circumstance: 'circumstance',
  status: 'status',
  everySession: 'everySession',
});

const capitalize = (word) => word.charAt(0).toUpperCase() + word.slice(1);
// A word typed in capitals reads as one acronym, so only its first letter keeps its case.
const settle = (word) => (word === word.toUpperCase() ? word.toLowerCase() : word);

function camelCase(label) {
  const words = trimString(label)
    .split(/[^A-Za-z0-9]+/u)
    .filter(Boolean)
    .map(settle);
  if (words.length === 0) return '';
  const [first, ...rest] = words;
  return `${first.charAt(0).toLowerCase()}${first.slice(1)}${rest.map(capitalize).join('')}`;
}

/**
 * The id a new entry of an `ID_FALLBACKS` kind is created with: its label in camelCase, or the
 * kind's fallback when the label holds no ASCII letter or digit, with a numeric suffix until it is
 * absent from `takenIds`. It is minted once and never rewritten, so a rename edits no reference.
 */
export function deriveIterativeId(label, kind, takenIds = []) {
  const fallback = ID_FALLBACKS[kind];
  if (!fallback) throw new Error(`no iterative id fallback for "${kind}"`);
  const camel = camelCase(label);
  const base = /^[a-z]/u.test(camel) ? camel : camel ? `${fallback}${capitalize(camel)}` : fallback;
  const taken = new Set(takenIds);
  let id = base;
  for (let suffix = 2; taken.has(id); suffix += 1) id = `${base}${suffix}`;
  if (!isIterativeId(id)) throw new Error(`derived iterative id "${id}" is not a valid id`);
  return id;
}

/**
 * `material` with an `option<n>` id minted for each option that carries no valid one, `n` the
 * lowest the material's other options leave free, as the choice group emits its alternatives bare.
 */
export function withMaterialOptionIds(material) {
  const options = arrayOrEmpty(material?.options);
  const taken = new Set(options.map((option) => option?.id).filter(isIterativeId));
  let next = 1;
  const mint = () => {
    while (taken.has(`option${next}`)) next += 1;
    taken.add(`option${next}`);
    return `option${next}`;
  };
  return {
    ...material,
    options: options.map((option) =>
      isIterativeId(option?.id) ? option : { ...option, id: mint() }
    ),
  };
}

const nameKey = (label) => trimString(label).toLowerCase();

/** `'empty'` or `'duplicate'` when `label` may not name entry `id` of `entries` (counters, statuses), else `null`. */
export function libraryNameFault(entries, id, label) {
  const key = nameKey(label);
  if (key === '') return 'empty';
  const clash = arrayOrEmpty(entries).some(
    (entry) => entry.id !== id && nameKey(entry.label) === key
  );
  return clash ? 'duplicate' : null;
}

/** A label no other entry of `entries` holds: `base`, then `base 2`, `base 3` and so on. */
export function uniqueLibraryLabel(entries, base) {
  let label = base;
  let n = 2;
  while (libraryNameFault(entries, '', label)) {
    label = `${base} ${n}`;
    n += 1;
  }
  return label;
}

/** The ids of every entry of `entries` whose persisted name another entry shares. */
export function duplicateLibraryIds(entries) {
  const list = arrayOrEmpty(entries);
  const tally = new Map();
  for (const entry of list)
    tally.set(nameKey(entry.label), (tally.get(nameKey(entry.label)) ?? 0) + 1);
  return new Set(
    list.filter((e) => nameKey(e.label) !== '' && tally.get(nameKey(e.label)) > 1).map((e) => e.id)
  );
}

/** The list a list-source rule names: the `field` a caller asks for, as `source` and its id list. */
const LIST_RULES = Object.freeze({
  previousAction: { source: 'previousAction', list: 'actionIds' },
  status: { source: 'status', list: 'statusIds' },
});

const ruleNames = (rule, field, id) => {
  if (!isPlainObject(rule)) return false;
  if (field === 'counterId') return rule.source === 'counter' && rule.counterId === id;
  const { source, list } = LIST_RULES[field];
  return rule.source === source && arrayOrEmpty(rule[list]).includes(id);
};

export const anyRule = (rules, field, id) =>
  arrayOrEmpty(rules).some((rule) => ruleNames(rule, field, id));

function expressionReads(text, profile, id) {
  const { roots } = analyzeIterativeExpression(text, profile);
  return ['counter', 'min', 'max', 'target'].some((kind) => roots[kind].includes(id));
}

/** Every rule list an action carries: its availability and each effect's `when`. */
export const actionRuleLists = (action) => [
  action?.availability?.rules,
  ...arrayOrEmpty(action?.effects).map((effect) => effect?.when?.rules),
];

/** `'costEffect'`, `'cost'` or `'effect'` for where an action's use lies, else `null`. */
function costEffectKind(cost, effect) {
  if (cost && effect) return 'costEffect';
  if (cost || effect) return cost ? 'cost' : 'effect';
  return null;
}

/** How `action` uses counter `id`: `'costEffect'`, `'cost'`, `'effect'` or `'rule'`, else `null`. */
function counterUseKind(action, id) {
  const cost = arrayOrEmpty(action?.costs).some(
    (entry) => entry?.counterId === id || expressionReads(entry?.amount, 'cost', id)
  );
  const effect = arrayOrEmpty(action?.effects).some(
    (entry) => entry?.target?.counterId === id || expressionReads(entry?.amount, 'effect', id)
  );
  return (
    costEffectKind(cost, effect) ??
    (actionRuleLists(action).some((rules) => anyRule(rules, 'counterId', id)) ? 'rule' : null)
  );
}

const actionUsesAction = (action, id) =>
  actionRuleLists(action).some((rules) => anyRule(rules, 'previousAction', id));

/** `'rule'` when another action holds a `previousAction` rule naming `id`; an action is never its own use. */
const actionUseKind = (action, id) =>
  action?.id !== id && actionUsesAction(action, id) ? 'rule' : null;

/** Each step of `recipe` as `{ recipeId, recipeName, stepIndex, stepName, view }`. */
function stepsOf(recipe) {
  return iterativeStepsOf(recipe).map((view) => ({
    recipeId: recipe?.id ?? '',
    recipeName: trimString(recipe?.name) || recipe?.id || '',
    stepIndex: view.stepIndex,
    stepName: trimString(recipe?.steps?.[view.stepIndex]?.name),
    view,
  }));
}

export const stepRuleLists = ({ view }) => [
  view.iterative?.success,
  view.iterative?.failure,
  ...view.resultGroups.flatMap((group) =>
    arrayOrEmpty(group.producedWhen).map((line) => line?.rules)
  ),
];

function stepUsesCounter(step, id) {
  const config = step.view.iterative;
  return (
    arrayOrEmpty(config?.hiddenCounterIds).includes(id) ||
    arrayOrEmpty(config?.lockedCounterIds).includes(id) ||
    stepRuleLists(step).some((rules) => anyRule(rules, 'counterId', id))
  );
}

function stepUsesAction(step, id) {
  const actions = step.view.iterative?.actions;
  const allowed = actions?.mode === 'only' && arrayOrEmpty(actions.actionIds).includes(id);
  return allowed || stepRuleLists(step).some((rules) => anyRule(rules, 'previousAction', id));
}

const publicStep = ({ view, ...step }) => step;

export function usesOf({ actions, recipes, useKind, stepNames, instances = false, id }) {
  const steps = arrayOrEmpty(recipes).flatMap((recipe) => {
    const whole =
      instances && arrayOrEmpty(recipe?.iterative?.counters).some((e) => e?.counterId === id);
    return stepsOf(recipe)
      .filter((step) => whole || stepNames(step, id))
      .map(publicStep);
  });
  const named = arrayOrEmpty(actions).flatMap((action) => {
    const kind = useKind(action, id);
    return kind ? [{ id: action.id, label: trimString(action.label) || action.id, kind }] : [];
  });
  return { actions: named, steps };
}

const adjustmentUse = (entry) => ({
  kind: 'actionAdjustment',
  id: entry?.id,
  label: trimString(entry?.name) || entry?.id,
});

/** The Action Adjustments for which `names(adjustment)` holds, as `others` rows. */
export const adjustmentUses = (library, names) =>
  arrayOrEmpty(library?.actionAdjustments)
    .filter(isPlainObject)
    .filter((entry) => names(entry))
    .map(adjustmentUse);

const everySessionUse = (entry) => ({
  kind: 'everySession',
  id: entry?.id,
  label: trimString(entry?.description) || entry?.id,
});

/** The every-session effects for which `names(entry)` holds, as `others` rows. */
export const everySessionUses = (library, names) =>
  arrayOrEmpty(library?.everySession)
    .filter(isPlainObject)
    .filter((entry) => names(entry))
    .map(everySessionUse);

/** Whether an every-session effect names counter `id`: its target, its amount, or an Only when rule. */
const everySessionNamesCounter = (entry, id) =>
  entry.target?.counterId === id ||
  expressionReads(entry.amount, 'everySession', id) ||
  anyRule(entry.when?.rules, 'counterId', id);

/** Whether an adjustment names counter `id`: its counter, its amount, or a While rule. */
const adjustmentNamesCounter = (entry, id) =>
  entry.counterId === id ||
  expressionReads(entry.amount, entry.target === 'cost' ? 'cost' : 'actionAdjustment', id) ||
  anyRule(entry.when?.rules, 'counterId', id);

/** Each component one of whose Starting Counter Rules `names`, labelled by `components`' name. */
function startRuleUses(library, names, components = []) {
  const nameOf = new Map(arrayOrEmpty(components).map((entry) => [entry?.id, entry?.name]));
  return arrayOrEmpty(library?.componentRules)
    .filter((entry) => arrayOrEmpty(entry?.rules).some((rule) => names(rule)))
    .map((entry) => ({
      kind: 'startRule',
      id: entry.componentId,
      label: trimString(nameOf.get(entry.componentId)) || entry.componentId,
    }));
}

/**
 * Where counter `id` is used: the Crafting Actions that name it in a cost, an effect target, a rule
 * or an expression, each with how it uses it, the recipe steps that name it, and as `others` the
 * Action Adjustments, the every-session effects and the components' Starting Counter Rules that
 * name it. A recipe holding a Counter Instance of it counts every one of its steps, because the
 * counter is live in each.
 * `components` (`{ id, name }`) name a rule's component.
 * @returns {{ actions: object[], steps: object[], others: {kind: string, id: string, label: string}[] }}
 */
export function counterUses(library, recipes, id, components = []) {
  return {
    ...usesOf({
      actions: library?.actions,
      recipes,
      useKind: counterUseKind,
      stepNames: stepUsesCounter,
      instances: true,
      id,
    }),
    others: [
      ...adjustmentUses(library, (entry) => adjustmentNamesCounter(entry, id)),
      ...everySessionUses(library, (entry) => everySessionNamesCounter(entry, id)),
      ...startRuleUses(
        library,
        (rule) => rule?.counterId === id || expressionReads(rule?.amount, 'start', id),
        components
      ),
    ],
  };
}

/** A recipe as `{ recipeId, recipeName }`, for a use that names the recipe rather than a step. */
const recipeRef = (recipe) => ({
  recipeId: recipe?.id ?? '',
  recipeName: trimString(recipe?.name) || recipe?.id || '',
});

/** Each recipe whose Action Difficulty overrides name action `id`, as `{ recipeId, recipeName }`. */
const overridingRecipes = (recipes, id) =>
  arrayOrEmpty(recipes)
    .filter((recipe) =>
      arrayOrEmpty(recipe?.iterative?.actionDifficulty).some((entry) => entry?.actionId === id)
    )
    .map(recipeRef);

/**
 * Where Crafting Action `id` is used: the steps whose allow-list or rules name it, the actions
 * other than itself whose availability or effects hold a `previousAction` rule naming it, the
 * recipes whose difficulty overrides name it, and as `others` the Action Adjustments that name it
 * in their `from` or a While rule.
 * @returns {{ actions: object[], steps: object[], overrides: object[], others: object[] }}
 */
export function actionUses(library, recipes, id) {
  return {
    ...usesOf({
      actions: library?.actions,
      recipes,
      useKind: actionUseKind,
      stepNames: stepUsesAction,
      id,
    }),
    overrides: overridingRecipes(recipes, id),
    others: adjustmentUses(
      library,
      (entry) =>
        (entry.from?.kind === 'action' && entry.from.actionId === id) ||
        anyRule(entry.when?.rules, 'previousAction', id)
    ),
  };
}

/** `{ actions, steps, others }` counts of one {@link counterUses} or {@link actionUses} answer. */
export const usageCounts = (uses) => ({
  actions: uses.actions.length,
  steps: uses.steps.length,
  others: arrayOrEmpty(uses.others).length,
});

const readsValue = (text, profile, id) =>
  analyzeIterativeExpression(text, profile).roots.recipe.includes(id);

/** How `action` reads Recipe Value `id`: `'costEffect'`, `'cost'` or `'effect'`, else `null`. */
function valueUseKind(action, id) {
  const reads = (entries, profile) =>
    arrayOrEmpty(entries).some((entry) => readsValue(entry?.amount, profile, id));
  return costEffectKind(reads(action?.costs, 'cost'), reads(action?.effects, 'effect'));
}

/**
 * Where Recipe Value `id` is used, for its delete confirmation: the Crafting Actions whose cost or
 * effect amount reads `@recipe.<id>`, the recipe steps that set it, as `formulas` the recipes
 * whose start formulas read it, and as `others` the Action Adjustments and the components'
 * Starting Counter Rules whose amount reads it.
 * @returns {{ actions: object[], steps: object[], formulas: object[], others: object[] }}
 */
export function recipeValueUses(library, recipes, id, components = []) {
  const formulaReads = (recipe) =>
    arrayOrEmpty(recipe?.iterative?.counters).some((entry) =>
      readsValue(entry?.startFormula, 'start', id)
    );
  return {
    ...usesOf({
      actions: library?.actions,
      recipes,
      useKind: valueUseKind,
      stepNames: (step) =>
        arrayOrEmpty(step.view.iterative?.values).some((entry) => entry?.recipeValueId === id),
      id,
    }),
    formulas: arrayOrEmpty(recipes).filter(formulaReads).map(recipeRef),
    others: [
      ...adjustmentUses(library, (entry) =>
        readsValue(entry.amount, entry.target === 'cost' ? 'cost' : 'actionAdjustment', id)
      ),
      ...startRuleUses(library, (rule) => readsValue(rule?.amount, 'start', id), components),
    ],
  };
}

const bump = (counts, id) => counts.set(id, (counts.get(id) ?? 0) + 1);

/**
 * Each Crafting Action's issue counts as Validation reports them, as `Map`s of id to count: `all`
 * holds every issue and `blocking` only the critical ones, because a warning never stops a player.
 * `references` are what materials are judged against, as `evaluateIterativeReadiness` takes them.
 */
export function actionIssueCounts(system, recipes, references = {}) {
  const counts = { blocking: new Map(), all: new Map() };
  for (const issue of evaluateIterativeReadiness(system, arrayOrEmpty(recipes), references)) {
    if (issue.entityKind !== 'action') continue;
    bump(counts.all, issue.entityId);
    if (issue.severity === 'critical') bump(counts.blocking, issue.entityId);
  }
  return counts;
}
