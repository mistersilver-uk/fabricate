/**
 * Migration-first resolution-mode change, pure and with no I/O: a recipe is MIGRATED wherever
 * possible and deleted only when a per-recipe STRUCTURAL constraint cannot be met, SYSTEM-LEVEL gaps
 * never deleting one. `resolution-modes/spec.md` § Mode Invariant owns the 6x6 matrix and
 * `destructive-changes-and-migrations/spec.md` § Change Crafting System Resolution Mode the pass.
 */

import { Recipe } from '../models/Recipe.js';
import { arrayOrEmpty, isPlainObject } from '../utils/scalars.js';

import { evaluateIterativeReadiness, needsIterativeSetup } from './iterative/iterativeReadiness.js';
import { isRecipeIncomplete } from './systemValidation.js';

// Only ALCHEMY routes via a recipe-level `resultSelection.provider`; the two routed crafting modes
// derive their basis from the system mode. A recipe leaving `iterative` follows `routedByCheck`'s
// row.
const ROUTED_MODES = new Set(['routedByIngredients', 'routedByCheck']);
const ROUTED_SOURCES = new Set([...ROUTED_MODES, 'iterative']);
const CHECK_ROUTED_SOURCES = new Set(['routedByCheck', 'iterative']);
const SEEDED_FAILURE_LINE = Object.freeze({ end: 'failure', rules: [] });
const SINGLE_GROUP_MODES = new Set(['simple', 'progressive']);

/** The stable `code` of each reason a mode change reports; `reasons` renders the same entries. */
export const MODE_CHANGE_REASON_CODES = Object.freeze({
  MODE_UNCHANGED: 'MODE_UNCHANGED',
  MULTI_STEP_NOT_MIGRATABLE: 'MULTI_STEP_NOT_MIGRATABLE',
  NARROWING_IMPOSSIBLE: 'NARROWING_IMPOSSIBLE',
  INGREDIENT_SETS_COLLAPSED: 'INGREDIENT_SETS_COLLAPSED',
  RESULT_SELECTION_CLEARED: 'RESULT_SELECTION_CLEARED',
  RESULT_SELECTION_ABSENT: 'RESULT_SELECTION_ABSENT',
  NO_ALCHEMY_RESHAPING: 'NO_ALCHEMY_RESHAPING',
  ROUTING_CARRIED: 'ROUTING_CARRIED',
  ROUTING_CARRIED_REAUTHOR: 'ROUTING_CARRIED_REAUTHOR',
  ROUTING_REAUTHOR: 'ROUTING_REAUTHOR',
  FAILURE_LINE_SEEDED: 'FAILURE_LINE_SEEDED',
  FAILURE_GROUP_DROPPED: 'FAILURE_GROUP_DROPPED',
  NO_ITERATIVE_RESHAPING: 'NO_ITERATIVE_RESHAPING',
  NO_SELECTION_TO_CLEAR: 'NO_SELECTION_TO_CLEAR',
});

const _issue = (code, message, params = {}) => ({ code, params, message });

/** A result carrying both the structured `issues` and the `reasons` rendered from them. */
const _result = (base, issues) => ({
  ...base,
  reasons: issues.map((issue) => issue.message),
  issues,
});

/**
 * Classify a mode change for one recipe WITHOUT mutating it, for the UI dry run that reports
 * migrate and delete counts before committing.
 */
export function classifyModeChange(recipeJSON, fromMode, toMode, system = {}) {
  return migrateRecipeForModeChange(_clone(recipeJSON), fromMode, toMode, system);
}

/**
 * Migrate one recipe for a mode change, mutating `recipeJSON` in place when a transform applies.
 * For a no-mutation dry run use {@link classifyModeChange}.
 */
export function migrateRecipeForModeChange(recipeJSON, fromMode, toMode, _system = {}) {
  if (!isPlainObject(recipeJSON)) {
    return _result({ outcome: 'carry', recipe: recipeJSON }, []);
  }
  if (fromMode === toMode) {
    return _result({ outcome: 'lossless', recipe: recipeJSON }, [
      _issue(MODE_CHANGE_REASON_CODES.MODE_UNCHANGED, 'mode unchanged'),
    ]);
  }
  if (toMode === 'iterative') return _migrateIntoIterative(recipeJSON);

  // Structural deletion: alchemy does not support multi-step recipes.
  if (toMode === 'alchemy' && _stepCount(recipeJSON) > 1) {
    return _result({ outcome: 'delete', recipe: null }, [
      _issue(
        MODE_CHANGE_REASON_CODES.MULTI_STEP_NOT_MIGRATABLE,
        'multi-step recipe cannot be migrated into alchemy mode',
        { toMode }
      ),
    ]);
  }

  // Structural deletion: narrowing into a single-group mode requires exactly one ingredient set AND
  // one success result group, which seed or clear alone cannot reshape.
  if (SINGLE_GROUP_MODES.has(toMode) && !_isOneByOne(recipeJSON)) {
    return _result({ outcome: 'delete', recipe: null }, [
      _issue(
        MODE_CHANGE_REASON_CODES.NARROWING_IMPOSSIBLE,
        `recipe has multiple ingredient sets or success result groups and cannot be narrowed to ${toMode} mode`,
        { toMode }
      ),
    ]);
  }

  // Migrating INTO alchemy clears any stale `resultSelection` and collapses a multi-INGREDIENT-SET
  // recipe to its first set; multi-STEP was already deleted above. The system-level `checkMode` is
  // seeded separately, and this per-recipe pass never seeds a provider.
  if (toMode === 'alchemy') return _migrateIntoAlchemy(recipeJSON, toMode);

  // A routed target derives its basis from the system mode and never carries a `resultSelection`.
  // RI↔RC is carried verbatim; every other source has its selection dropped. Stale routing data is
  // surfaced as a re-authoring validation issue via `reconcile`, never silently mis-routed.
  if (ROUTED_MODES.has(toMode)) {
    const reconcile =
      toMode === 'routedByCheck' ||
      (toMode === 'routedByIngredients' && CHECK_ROUTED_SOURCES.has(fromMode));
    const fromRouted = ROUTED_SOURCES.has(fromMode);
    if (fromRouted) {
      // RI↔RC, and out of iterative: carry verbatim (and reconcile stale routing).
      return _result({ outcome: 'carry', recipe: recipeJSON, reconcile }, [
        reconcile
          ? _issue(
              MODE_CHANGE_REASON_CODES.ROUTING_CARRIED_REAUTHOR,
              `carried into ${toMode}; routing data must be re-authored for the new basis`,
              { toMode }
            )
          : _issue(MODE_CHANGE_REASON_CODES.ROUTING_CARRIED, 'routing carried for the new mode'),
      ]);
    }
    const cleared = recipeJSON.resultSelection != null;
    if (cleared) recipeJSON.resultSelection = null;
    return _result({ outcome: cleared ? 'cleared' : 'carry', recipe: recipeJSON, reconcile }, [
      cleared
        ? _clearedIssue(toMode)
        : _issue(
            MODE_CHANGE_REASON_CODES.RESULT_SELECTION_ABSENT,
            `no resultSelection to clear for ${toMode} mode`,
            { toMode }
          ),
      ...(reconcile
        ? [
            _issue(
              MODE_CHANGE_REASON_CODES.ROUTING_REAUTHOR,
              `routing data must be re-authored for ${toMode}`,
              { toMode }
            ),
          ]
        : []),
    ]);
  }

  // The target routes via no recipe-level provider: clear any selection so the recipe conforms.
  const issues = [];
  if (recipeJSON.resultSelection != null) {
    recipeJSON.resultSelection = null;
    issues.push(_clearedIssue(toMode));
  }
  const dropped = toMode === 'progressive' ? _dropFailureGroupForProgressive(recipeJSON) : null;
  if (dropped) issues.push(dropped);
  return issues.length > 0
    ? _result({ outcome: 'cleared', recipe: recipeJSON }, issues)
    : _result({ outcome: 'lossless', recipe: recipeJSON }, [
        _issue(MODE_CHANGE_REASON_CODES.NO_SELECTION_TO_CLEAR, 'no routed selection to clear'),
      ]);
}

/**
 * Migrating into `iterative` deletes nothing: each scope's `resultSelection` clears, each scope
 * keeps its first ingredient set, and each reserved failure group with no `producedWhen` gains the
 * failure line; `checkOutcomeIds`, `outcomeRouting` and `resultGroupId` stay, unread.
 */
function _migrateIntoAlchemy(recipeJSON, toMode) {
  const issues = [];
  let changed = false;
  if (Array.isArray(recipeJSON.ingredientSets) && recipeJSON.ingredientSets.length > 1) {
    recipeJSON.ingredientSets = recipeJSON.ingredientSets.slice(0, 1);
    changed = true;
    issues.push(
      _issue(
        MODE_CHANGE_REASON_CODES.INGREDIENT_SETS_COLLAPSED,
        'collapsed multiple ingredient sets to the first set for alchemy mode',
        { toMode }
      )
    );
  }
  if (recipeJSON.resultSelection != null) {
    recipeJSON.resultSelection = null;
    changed = true;
    issues.push(_clearedIssue('alchemy'));
  }
  return _result(
    { outcome: changed ? 'cleared' : 'lossless', recipe: recipeJSON },
    issues.length > 0
      ? issues
      : [_issue(MODE_CHANGE_REASON_CODES.NO_ALCHEMY_RESHAPING, 'no alchemy reshaping required')]
  );
}

function _migrateIntoIterative(recipeJSON) {
  const issues = [];
  for (const scope of [recipeJSON, ...arrayOrEmpty(recipeJSON.steps)]) {
    if (!isPlainObject(scope)) continue;
    if (scope.resultSelection != null) {
      scope.resultSelection = null;
      issues.push(_clearedIssue('iterative'));
    }
    if (Array.isArray(scope.ingredientSets) && scope.ingredientSets.length > 1) {
      scope.ingredientSets = scope.ingredientSets.slice(0, 1);
      issues.push(
        _issue(
          MODE_CHANGE_REASON_CODES.INGREDIENT_SETS_COLLAPSED,
          'collapsed multiple ingredient sets to the first set for iterative mode',
          { toMode: 'iterative' }
        )
      );
    }
    for (const group of arrayOrEmpty(scope.resultGroups)) {
      if (!_isFailureGroup(group) || arrayOrEmpty(group.producedWhen).length > 0) continue;
      group.producedWhen = [structuredClone(SEEDED_FAILURE_LINE)];
      issues.push(
        _issue(
          MODE_CHANGE_REASON_CODES.FAILURE_LINE_SEEDED,
          'seeded the failure line on the failure result set for iterative mode',
          { toMode: 'iterative' }
        )
      );
    }
  }
  return issues.length > 0
    ? _result({ outcome: 'cleared', recipe: recipeJSON }, issues)
    : _result({ outcome: 'lossless', recipe: recipeJSON }, [
        _issue(MODE_CHANGE_REASON_CODES.NO_ITERATIVE_RESHAPING, 'no iterative reshaping required'),
      ]);
}

/**
 * Dry-run a mode change over a system's recipes for the confirm, never mutating its input. Every
 * field is always present: the into-`iterative` counts (`inertTierLinks`, `needsSetup`) are 0
 * otherwise, the out-of-`iterative` ones (`inertLibrary`, `incompleteAfter`) zeros, and
 * `multiStepOff` is true only into `alchemy` with Multi-step on.
 */
export function summarizeModeChange(recipes, fromMode, toMode, system = {}) {
  const into = fromMode !== toMode && toMode === 'iterative';
  const out = fromMode !== toMode && fromMode === 'iterative';
  const summary = {
    migrated: 0,
    deleted: [],
    droppedIngredientSets: [],
    droppedFailureSets: [],
    inertTierLinks: 0,
    needsSetup: 0,
    inertLibrary: {
      counters: out ? arrayOrEmpty(system?.iterative?.counters).length : 0,
      actions: out ? arrayOrEmpty(system?.iterative?.actions).length : 0,
    },
    incompleteAfter: 0,
    multiStepOff:
      fromMode !== toMode && toMode === 'alchemy' && system?.features?.multiStepRecipes === true,
  };
  const iterativeSystem = { ...system, resolutionMode: 'iterative' };
  for (const recipe of recipes ?? []) {
    const source = typeof recipe?.toJSON === 'function' ? recipe.toJSON() : recipe;
    const name = source?.name || source?.id;
    const { outcome, recipe: next } = classifyModeChange(source, fromMode, toMode, system);
    if (outcome === 'delete') {
      summary.deleted.push(name);
      continue;
    }
    summary.migrated += 1;
    summary.droppedIngredientSets.push(..._droppedIngredientSets(name, source, next));
    if (_hasFailureGroup(source) && !_hasFailureGroup(next)) summary.droppedFailureSets.push(name);
    if (into) {
      summary.inertTierLinks += _tierLinkCount(next);
      if (needsIterativeSetup(evaluateIterativeReadiness(iterativeSystem, [next]))) {
        summary.needsSetup += 1;
      }
    }
    if (out && isRecipeIncomplete(Recipe.fromJSON(structuredClone(next)), next, toMode)) {
      summary.incompleteAfter += 1;
    }
  }
  return summary;
}

/** One `{ recipe, step, sets }` entry per scope that lost a set; a flat scope's `step` is null. */
function _droppedIngredientSets(name, source, next) {
  const scopes = [
    [source, next, null],
    ...arrayOrEmpty(source?.steps).map((step, index) => [step, next?.steps?.[index], index]),
  ];
  return scopes.flatMap(([before, after, step]) => {
    const keptIds = new Set(arrayOrEmpty(after?.ingredientSets).map((set) => set?.id));
    const sets = arrayOrEmpty(before?.ingredientSets).flatMap((set, index) =>
      keptIds.has(set?.id) ? [] : [{ name: set?.name, index }]
    );
    return sets.length > 0 ? [{ recipe: name, step, sets }] : [];
  });
}

/** The `ResultGroup.checkOutcomeIds` entries across every scope, which `iterative` never reads. */
function _tierLinkCount(recipe) {
  return [recipe, ...arrayOrEmpty(recipe?.steps)]
    .flatMap((scope) => arrayOrEmpty(scope?.resultGroups))
    .reduce((count, group) => count + arrayOrEmpty(group?.checkOutcomeIds).length, 0);
}

/** Number of authoring steps on the recipe (0 for a flat recipe). */
function _stepCount(recipe) {
  return Array.isArray(recipe.steps) ? recipe.steps.length : 0;
}

/**
 * Whether the recipe is "1×1" — exactly one ingredient set and one success result group across
 * every scope; the reserved failure group is not counted. A recipe with explicit steps is never
 * 1×1, although `simple` and `progressive` validate a step at a time.
 */
function _isOneByOne(recipe) {
  if (_stepCount(recipe) > 0) return false;
  const ingredientSets = Array.isArray(recipe.ingredientSets) ? recipe.ingredientSets : [];
  const resultGroups = Array.isArray(recipe.resultGroups) ? recipe.resultGroups : [];
  return ingredientSets.length <= 1 && resultGroups.filter((g) => !_isFailureGroup(g)).length <= 1;
}

const _isFailureGroup = (group) => group?.role === 'failure';

const _hasFailureGroup = (recipe) =>
  Array.isArray(recipe?.resultGroups) && recipe.resultGroups.some(_isFailureGroup);

const _clearedIssue = (toMode) =>
  _issue(
    MODE_CHANGE_REASON_CODES.RESULT_SELECTION_CLEARED,
    `cleared resultSelection for ${toMode} mode`,
    {
      toMode,
    }
  );

/** `progressive` has no failure set: remove every one, returning the issue or `null`. */
function _dropFailureGroupForProgressive(recipeJSON) {
  if (!_hasFailureGroup(recipeJSON)) return null;
  recipeJSON.resultGroups = recipeJSON.resultGroups.filter((group) => !_isFailureGroup(group));
  return _issue(
    MODE_CHANGE_REASON_CODES.FAILURE_GROUP_DROPPED,
    'dropped the failure result set for progressive mode',
    { toMode: 'progressive' }
  );
}

function _clone(value) {
  if (value === null || value === undefined) return value;
  return structuredClone(value);
}
