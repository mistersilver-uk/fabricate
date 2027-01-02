/**
 * Pure recipe readiness and issue evaluation for the recipe editor's Validation tab. It consumes
 * the projected plain recipe and returns structured checks and issues with stable ids, which the
 * UI maps to localized copy; no Svelte, Foundry or store dependency, so it stays unit-testable.
 *
 * AN ISSUE CARRIES TWO INDEPENDENT ADDRESSES. `target` is the ROUTE — the editor tab hosting the
 * gap — and every issue has one. `focusTarget` is the CONTROL, the `data-validation-target` value
 * the offending control carries, emitted only where ONE element IS the offending thing; an issue
 * about the recipe as a whole, or about a set that does not exist yet, emits `target` alone and
 * its row action changes route without moving focus. That fallback is STATED rather than silent,
 * the mounted tests asserting which of the two a given row is. The three addresses are
 * `recipe-name`, `ingredient-group-<id>` and `result-group-<id>`.
 *
 * They are written as literals on both sides rather than imported, which would put this module in
 * the closure of every suite mounting a card that reads it. A pair of BEHAVIOURAL gates holds the
 * two sides together instead: `tests/components/recipe-validation-tab.test.js` reads the address
 * this file hands the row action, and `tests/components/recipe-edit-mounted.test.js` resolves that
 * address onto a real control. Either half alone would pass while the other drifted.
 *
 * @typedef {{ id: string, satisfied: boolean, owners?: string[] }} ReadinessCheck
 * @typedef {{ id: string, severity: 'critical' | 'warning' | 'info', blocks?: 'enable', target?: 'ingredients' | 'results' | 'overview', focusTarget?: string, stepId?: string, stepName?: string, iterativeCode?: string, entityName?: string }} ReadinessIssue
 * @typedef {{ id: string, name: string, success?: boolean }} RoutedOutcomeTier
 */

import { resultGroupRequired } from '../../../../../models/iterativeStepConfig.js';
import { getMatchHandler } from '../../../../../models/match/matchTypes.js';
import { partSignature } from '../../../../../utils/allOfParts.js';
import { isChoiceGroup, resultLeaves } from '../../../../../utils/choiceGroupShape.js';
import { groupParts } from '../../../../../utils/ingredientOptionLeaves.js';
import { buildRecipeActivationIssue } from '../../../../../utils/recipeActivationMessages.js';
import { trimString as trimmed } from '../../../../../utils/scalars.js';
import { groupProblems } from '../../../components/resultGroupEdits.js';

import { iterativeRecipeReadiness } from './iterative/iterativeRecipeReadiness.js';
import {
  ALL_OF_ISSUES,
  RESULT_ALL_OF_ISSUES,
  collectAllOfReadiness,
  resultAllOfIssues,
} from './recipeAllOfReadiness.js';
import { rollMissingIssues } from './recipeRollReadiness.js';
import { buildRoutingModel } from './recipeRoutingModel.js';

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

/**
 * A stable match signature for one alternative, used to detect exact duplicates within an OR group
 * or set. `null` for an option with no usable match.
 */
function optionSignature(option) {
  if (Array.isArray(option?.allOf)) {
    // An All-of is as distinct as its sorted parts; one part without a signature leaves it unknown.
    const parts = option.allOf.map(optionSignature);
    if (parts.length === 0 || parts.some((part) => !part)) return null;
    return `allOf(${parts.sort((a, b) => a.localeCompare(b)).join('+')})`;
  }
  return partSignature(option);
}

/**
 * The recipe's execution steps, exactly as the admin store's `_getRecipeExecutionSteps` resolves
 * them: explicit `recipe.steps` when non-empty, else one implicit step from the recipe-level sets.
 */
function getExecutionSteps(recipe) {
  const steps = asArray(recipe?.steps);
  if (steps.length > 0) {
    return steps.map((step, index) => ({
      id: step?.id || `step-${index + 1}`,
      name: trimmed(step?.name),
      ingredientSets: asArray(step?.ingredientSets),
      resultGroups: asArray(step?.resultGroups),
      toolIds: asArray(step?.toolIds),
      explicit: true,
    }));
  }

  return [
    {
      id: 'implicit-step',
      name: '',
      ingredientSets: asArray(recipe?.ingredientSets),
      resultGroups: asArray(recipe?.resultGroups),
      toolIds: asArray(recipe?.toolIds),
      explicit: false,
    },
  ];
}

/** The `{ stepId, stepName }` spread per-step issues carry; empty for a single-step recipe. */
function stepTag(step, isMultiStep) {
  return isMultiStep ? { stepId: step.id, stepName: step.name } : {};
}

/**
 * The `{ focusTarget }` spread, or nothing. An EMPTY address must produce NO key: the host resolves
 * any non-empty string, so an id-less group would report as focus-wired while focusing nothing.
 */
function focusTag(address) {
  return address ? { focusTarget: address } : {};
}

/** One requirement card's address, or '' for a draft group the store has not normalized yet. */
function ingredientGroupTarget(group) {
  const id = trimmed(group?.id);
  return id ? `ingredient-group-${id}` : '';
}

/** One option's own box inside a requirement, numbered from 1, or '' for an id-less group. */
function optionTarget(group, index) {
  const card = ingredientGroupTarget(group);
  return card ? `${card}-option-${index + 1}` : '';
}

/** One result-set card's address, or '' when the group carries no id. */
function resultGroupTarget(group) {
  const id = trimmed(group?.id);
  return id ? `result-group-${id}` : '';
}

/** Whether `step` lacks a result group it requires (`resultGroupRequired`). */
const missesResultGroup = (step, index, steps, iterativeMode) =>
  step.resultGroups.length === 0 && resultGroupRequired(index, steps.length, iterativeMode);

/** Missing-set and missing-group issues, one per offending step, blocking and critical. */
function collectMissingRequirementIssues(executionSteps, isMultiStep, iterativeMode) {
  const issues = [];
  for (const step of executionSteps) {
    if (step.ingredientSets.length === 0) {
      issues.push({
        id: 'noIngredientSet',
        severity: 'critical',
        blocks: 'enable',
        target: 'ingredients',
        ...stepTag(step, isMultiStep),
      });
    }
  }
  for (const [index, step] of executionSteps.entries()) {
    if (missesResultGroup(step, index, executionSteps, iterativeMode)) {
      issues.push({
        id: 'noResultGroup',
        severity: 'critical',
        blocks: 'enable',
        target: 'results',
        ...stepTag(step, isMultiStep),
      });
    }
  }
  return issues;
}

/**
 * A requirement's signature: its sorted, `&&`-joined option signatures, so two requirements sharing
 * one are exact duplicates. `null` when the group has no usable option signature.
 */
function requirementSignature(group) {
  const signatures = asArray(group?.options).map(optionSignature).filter(Boolean);
  if (signatures.length === 0) return null;
  return [...signatures].sort((a, b) => a.localeCompare(b)).join('&&');
}

/**
 * Duplicate-match issues for one ingredient set: a `duplicateAlternative` per OR group repeating an
 * option signature, plus one `duplicateRequirement` when two requirements share a signature.
 */
function collectSetDuplicateIssues(set, step, isMultiStep) {
  const issues = [];
  const seenSignatures = new Set();
  // The SECOND carrier of an already-seen signature, which is the one a GM would delete: the first
  // is the requirement they meant to author.
  let repeatedGroup = null;

  for (const group of asArray(set?.ingredientGroups)) {
    const signatures = asArray(group?.options).map(optionSignature).filter(Boolean);

    // Within an OR group: any repeated option signature is a duplicate.
    if (new Set(signatures).size !== signatures.length) {
      issues.push({
        id: 'duplicateAlternative',
        severity: 'critical',
        blocks: 'enable',
        target: 'ingredients',
        ...focusTag(ingredientGroupTarget(group)),
        ...stepTag(step, isMultiStep),
      });
    }

    const signature = requirementSignature(group);
    if (signature !== null) {
      if (seenSignatures.has(signature) && repeatedGroup === null) repeatedGroup = group;
      seenSignatures.add(signature);
    }
  }

  // Within a set: two requirements sharing a requirement signature duplicate.
  if (repeatedGroup !== null) {
    issues.push({
      id: 'duplicateRequirement',
      severity: 'critical',
      blocks: 'enable',
      target: 'ingredients',
      ...focusTag(ingredientGroupTarget(repeatedGroup)),
      ...stepTag(step, isMultiStep),
    });
  }

  return issues;
}

/**
 * Duplicate matches across a step's ingredient sets, then each All-of Alternative's own parts,
 * named from the readiness options' `componentOptions`.
 */
function collectMatchReadiness(executionSteps, isMultiStep, { componentOptions } = {}) {
  const issues = collectDuplicateMatchIssues(executionSteps, isMultiStep);
  const allOf = collectAllOfReadiness(
    executionSteps,
    (step, group, index) => ({
      ...focusTag(optionTarget(group, index)),
      ...stepTag(step, isMultiStep),
    }),
    componentOptions
  );
  return {
    issues: [...issues, ...allOf.issues],
    checks: [{ id: 'noDuplicateMatches', satisfied: issues.length === 0 }, ...allOf.checks],
  };
}

/**
 * The component ids a group's option parts expand to against the system catalogue: a component to
 * its own id, a tag option to every matching component's, and a currency option to nothing.
 */
function requirementComponentIds(group, systemComponents) {
  const ids = new Set();
  for (const option of groupParts(group)) {
    const expanded = getMatchHandler(option?.match).expandToComponentIds(
      option?.match,
      systemComponents
    );
    for (const id of expanded) ids.add(id);
  }
  return ids;
}

function setsIntersect(a, b) {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const value of small) {
    if (large.has(value)) return true;
  }
  return false;
}

/**
 * Overlapping-requirement detection for one set: two DISTINCT requirements whose options expand to
 * intersecting component-id sets are ambiguous, because a single component could satisfy both AND'd
 * requirements. At most one `requirementOverlap` warning per set.
 */
function collectSetOverlapIssues(set, step, isMultiStep, systemComponents) {
  if (systemComponents.length === 0) return [];

  const groups = [];
  for (const group of asArray(set?.ingredientGroups)) {
    const ids = requirementComponentIds(group, systemComponents);
    if (ids.size === 0) continue;
    groups.push({
      ids,
      signature: requirementSignature(group),
      address: ingredientGroupTarget(group),
    });
  }

  for (let i = 0; i < groups.length; i += 1) {
    for (let j = i + 1; j < groups.length; j += 1) {
      // Skip exact duplicates, which `duplicateRequirement` already flags.
      if (groups[i].signature !== null && groups[i].signature === groups[j].signature) continue;
      if (setsIntersect(groups[i].ids, groups[j].ids)) {
        return [
          {
            id: 'requirementOverlap',
            severity: 'warning',
            target: 'ingredients',
            // The LATER of the ambiguous pair, for the reason the duplicate case gives:
            // the earlier requirement is the one the GM authored deliberately.
            ...focusTag(groups[j].address),
            ...stepTag(step, isMultiStep),
          },
        ];
      }
    }
  }

  return [];
}

/** Duplicate-match detection across every step and set: no repeated match inside an OR group,
 *  and no duplicate requirements within a set. */
function collectDuplicateMatchIssues(executionSteps, isMultiStep) {
  const issues = [];
  for (const step of executionSteps) {
    for (const set of asArray(step.ingredientSets)) {
      issues.push(...collectSetDuplicateIssues(set, step, isMultiStep));
    }
  }
  return issues;
}

/** Overlapping-requirement detection across every step and set. With no component catalogue —
 *  the one-arg evaluator call — tag-versus-component expansion cannot resolve, so it is silent. */
function collectRequirementOverlapIssues(executionSteps, isMultiStep, systemComponents) {
  const issues = [];
  for (const step of executionSteps) {
    for (const set of asArray(step.ingredientSets)) {
      issues.push(...collectSetOverlapIssues(set, step, isMultiStep, systemComponents));
    }
  }
  return issues;
}

/**
 * Whether a step routes by tier, as the engine's `recipeUsesTierRouting` reads it: more than one
 * result group, or any group listing a tier id. Only a single group listing none is exempt.
 */
const usesTierRouting = (step) =>
  step.resultGroups.length > 1 ||
  step.resultGroups.some((group) => asArray(group?.checkOutcomeIds).length > 0);

/**
 * Routed check-mode authoring warnings, for the routed `check` provider and only for steps that
 * {@link usesTierRouting}. Two soft misconfigurations: a group listing no VALID outcome tier, and
 * an authored success tier no group produces. Both deep-link to the results tab rather than
 * blocking enable. Both read the routing model, one per step.
 *
 * `routedOutcomeTierOptions` is POLICY-CONDITIONAL and is passed in rather than derived here, so
 * this validator and the editor's picker read ONE set and a tier the editor offers can never be
 * one this function calls unroutable.
 */
function collectRoutedCheckIssues(executionSteps, isMultiStep, routedOutcomeTierOptions) {
  const models = executionSteps.map((step) =>
    buildRoutingModel({
      provider: 'check',
      ingredientSets: step.ingredientSets,
      resultGroups: step.resultGroups,
      tiers: routedOutcomeTierOptions,
    })
  );
  const issues = [];

  // The first group claiming no valid tier, by index, because a null entry claims none either.
  let hasUnroutedGroup = false;
  for (const [index, step] of executionSteps.entries()) {
    const [unroutedIndex] = models[index].unassigned;
    if (!usesTierRouting(step) || unroutedIndex === undefined) continue;
    hasUnroutedGroup = true;
    issues.push({
      id: 'unroutedResultGroup',
      severity: 'warning',
      target: 'results',
      ...focusTag(resultGroupTarget(step.resultGroups[unroutedIndex])),
      ...stepTag(step, isMultiStep),
    });
  }

  // An offered tier no step lists, required only where a step routes by tier: a single group
  // listing no tier routes on the exemption and needs no tiers produced.
  const producedTierIds = new Set(
    models
      .flatMap(({ sources }) => sources.filter(({ how }) => how === 'explicit'))
      .map(({ id }) => id)
  );
  const hasUnproducedTier =
    executionSteps.some(usesTierRouting) &&
    models[0].sources.some(({ id }) => !producedTierIds.has(id));
  if (hasUnproducedTier) {
    issues.push({ id: 'unproducedOutcomeTier', severity: 'warning', target: 'results' });
  }

  const checks = [
    { id: 'routedResultGroupsRouted', satisfied: !hasUnroutedGroup },
    { id: 'routedOutcomeTiersProduced', satisfied: !hasUnproducedTier },
  ];

  return { issues, checks };
}

/**
 * Under ingredient routing, the first result group per step that no set reaches by effective
 * routing, whatever its role: a soft warning on the results tab.
 */
function collectUnreachableGroupIssues(executionSteps, isMultiStep) {
  const issues = [];
  for (const step of executionSteps) {
    const { unreachable } = buildRoutingModel({
      provider: 'ingredientSet',
      ingredientSets: step.ingredientSets,
      resultGroups: step.resultGroups,
    });
    const [index] = unreachable;
    if (index === undefined) continue;
    issues.push({
      id: 'unreachableResultGroup',
      severity: 'warning',
      target: 'results',
      ...focusTag(resultGroupTarget(step.resultGroups[index])),
      ...stepTag(step, isMultiStep),
    });
  }
  return {
    issues,
    checks: [{ id: 'routedResultGroupsReachable', satisfied: issues.length === 0 }],
  };
}

/** A set's awardable rows: each flat result, and each choice group's alternatives. */
const awardRows = (group) => asArray(group?.results).flatMap(resultLeaves);

/**
 * A knowledge result naming a recipe its system does not hold, which every craft's pre-flight
 * refuses: one critical issue per offending set, and a check only on a recipe that
 * teaches. An unnamed knowledge row is the save path's to refuse, so it is not counted here.
 */
function collectTaughtRecipeReadiness(executionSteps, isMultiStep, systemRecipes) {
  const known = new Set(systemRecipes.map((recipe) => recipe?.id));
  const issues = [];
  let teaches = false;
  for (const step of executionSteps) {
    for (const group of step.resultGroups) {
      const taught = awardRows(group).filter((result) => result?.kind === 'knowledge');
      teaches ||= taught.length > 0;
      if (taught.every((result) => !result?.recipeId || known.has(result.recipeId))) continue;
      issues.push({
        id: 'missingTaughtRecipe',
        severity: 'critical',
        blocks: 'enable',
        target: 'results',
        ...focusTag(resultGroupTarget(group)),
        ...stepTag(step, isMultiStep),
      });
    }
  }
  const checks = teaches ? [{ id: 'taughtRecipesResolve', satisfied: issues.length === 0 }] : [];
  return { issues, checks };
}

/** A model-style label: the authored name, else the 1-based position. */
const positionLabel = (entity, index) => trimmed(entity?.name) || String(index + 1);

/**
 * A result id repeated within one scope (the recipe, or one step), which save refuses: one critical
 * issue per later duplicate, addressed to the set holding it and worded by the save path's own
 * `resultDuplicate` message. A result with no id yet is a draft's, not a repeat.
 */
function collectDuplicateResultIssues(executionSteps, isMultiStep) {
  const issues = [];
  for (const [stepIndex, step] of executionSteps.entries()) {
    const location = isMultiStep ? `Step "${positionLabel(step, stepIndex)}"` : 'Recipe';
    const seen = new Set();
    for (const group of step.resultGroups) {
      for (const [resultIndex, result] of asArray(group?.results).entries()) {
        const id = result?.id;
        if (!id) continue;
        if (seen.has(id)) {
          issues.push({
            id: 'resultDuplicate',
            severity: 'critical',
            blocks: 'enable',
            target: 'results',
            ...buildRecipeActivationIssue('resultDuplicate', {
              location,
              result: positionLabel(result, resultIndex),
            }),
            ...focusTag(resultGroupTarget(group)),
            ...stepTag(step, isMultiStep),
          });
        }
        seen.add(id);
      }
    }
  }
  return issues;
}

/** The issue each `groupProblems` code raises, in the order the Validation tab lists them; a set
 *  holding a group under progressive, which awards every stage in order, raises `progressive`. */
const CHOICE_GROUP_ISSUES = Object.freeze({
  progressive: 'choiceGroupInProgressive',
  tooFew: 'choiceGroupTooFew',
  settings: 'choiceGroupSettings',
  selection: 'choiceGroupSelection',
  ranges: 'choiceGroupRanges',
  count: 'choiceGroupCount',
});

/**
 * What blocks a result set's choice groups from saving: one critical issue per set and
 * problem, addressed to the set, then one per incomplete All-of, addressed to its box, and a
 * check only on a recipe that holds a group.
 */
function collectChoiceGroupReadiness(executionSteps, isMultiStep, options) {
  const names = { components: options.componentOptions, recipes: options.systemRecipes };
  const issues = [];
  let grouped = false;
  for (const step of executionSteps) {
    for (const [setIndex, set] of step.resultGroups.entries()) {
      const groups = asArray(set?.results).filter(isChoiceGroup);
      grouped ||= groups.length > 0;
      const found = new Set(groups.flatMap(groupProblems));
      if (options.progressive === true && groups.length > 0) found.add('progressive');
      for (const [code, id] of Object.entries(CHOICE_GROUP_ISSUES)) {
        if (!found.has(code)) continue;
        issues.push({
          id,
          severity: 'critical',
          blocks: 'enable',
          target: 'results',
          ...focusTag(resultGroupTarget(set)),
          ...stepTag(step, isMultiStep),
        });
      }
      const stepFields = stepTag(step, isMultiStep);
      issues.push(...resultAllOfIssues(groups, set, setIndex, stepFields, names));
    }
  }
  const checks = grouped ? [{ id: 'choiceGroupsValid', satisfied: issues.length === 0 }] : [];
  return { issues, checks };
}

/** What blocks a step's result sets from saving: their choice groups, and any repeated result id. */
function collectResultSetReadiness(executionSteps, isMultiStep, options) {
  const choiceGroups = collectChoiceGroupReadiness(executionSteps, isMultiStep, options);
  const duplicates = collectDuplicateResultIssues(executionSteps, isMultiStep);
  return {
    issues: [...choiceGroups.issues, ...duplicates],
    checks: [
      ...choiceGroups.checks,
      { id: 'noDuplicateResults', satisfied: duplicates.length === 0 },
    ],
  };
}

/**
 * Alchemy-only enable blockers: two checks the enable path enforces that are invisible to the
 * generic readiness list and used to throw only on the click.
 *
 *  - RESULT SELECTION: None/Simple check modes must resolve to exactly one SUCCESS result set, the
 *    reserved failure group not being a selectable outcome. Tiered routes by check outcome, so its
 *    cardinality is unconstrained here, and the empty case stays `noResultGroup`.
 *  - cross-recipe SIGNATURE COLLISION: each conflict is a reason the alchemy runtime cannot tell
 *    this recipe from another, precomputed by the caller through the same `SignatureValidator` the
 *    enable path uses and passed in CODED so the tab localizes without leaking ids.
 *
 * Both are critical and enable-blocking. With no alchemy context this returns nothing.
 */
function collectAlchemyReadiness(recipe, alchemy, signatureConflicts) {
  const issues = [];
  const checks = [];
  if (!alchemy) return { issues, checks };

  // None/Simple result-selection cardinality (Tiered routes by check outcome).
  if ((alchemy.checkMode || 'none') !== 'tiered') {
    const resultGroups = asArray(recipe?.resultGroups);
    const successGroups = resultGroups.filter((group) => group?.role !== 'failure');
    // The empty case is already `noResultGroup`'s, so this stays silent there — a vacuously
    // satisfied row beside that failing one reads contradictory — and speaks only to a PRESENT set.
    if (resultGroups.length > 0) {
      const invalid = successGroups.length !== 1;
      if (invalid) {
        issues.push({
          id: 'alchemyResultSelection',
          severity: 'critical',
          blocks: 'enable',
          target: 'results',
        });
      }
      checks.push({ id: 'alchemyResultSelection', satisfied: !invalid });
    }
  }

  const conflicts = asArray(signatureConflicts);
  for (const conflict of conflicts) {
    issues.push({
      id: 'signatureCollision',
      severity: 'critical',
      blocks: 'enable',
      target: 'ingredients',
      code: conflict?.code || 'signatureCollision',
      params: conflict?.params || {},
      message: conflict?.message || '',
    });
  }
  checks.push({ id: 'noSignatureCollision', satisfied: conflicts.length === 0 });

  return { issues, checks };
}

/**
 * Every check and issue for one projected recipe. `options` carries `systemComponents`, whose
 * absence no-ops overlap detection; `systemRecipes`, whose absence or emptiness no-ops the taught
 * recipe check; `routingProvider`, which gates the routed warnings on `check` and the unreachable
 * one on `ingredientSet`;
 * `routedOutcomeTierOptions`, the system's policy-conditional tiers; `progressive`, the system's
 * mode, under which a set may hold no choice group; and `alchemy` with
 * `signatureConflicts`, which drive the two enable blockers above and are ignored without it;
 * and `iterative`, the iterative route model's `recipeReadinessInput`, whose absence adds nothing.
 * `iterativeMode`, or a present `iterative`, waives the result group of a step before the last.
 * `componentOptions`, the system's `{ id, name }` components, names an All-of's repeated part, and
 * `systemRecipes` a repeated taught recipe.
 */
export function evaluateRecipeReadiness(recipe = {}, options = {}) {
  const systemComponents = Array.isArray(options.systemComponents) ? options.systemComponents : [];
  const systemRecipes = Array.isArray(options.systemRecipes) ? options.systemRecipes : [];
  const routingProvider = options.routingProvider || null;
  const routedOutcomeTierOptions = Array.isArray(options.routedOutcomeTierOptions)
    ? options.routedOutcomeTierOptions
    : [];
  const alchemy = options.alchemy && typeof options.alchemy === 'object' ? options.alchemy : null;
  const signatureConflicts = Array.isArray(options.signatureConflicts)
    ? options.signatureConflicts
    : [];
  const executionSteps = getExecutionSteps(recipe);
  const isMultiStep = executionSteps.length > 0 && executionSteps[0].explicit;
  const active = recipe?.enabled !== false;
  const iterativeMode = options.iterativeMode === true || Boolean(options.iterative);

  const hasName = Boolean(trimmed(recipe?.name));
  const hasIngredientSet = executionSteps.every((step) => step.ingredientSets.length > 0);
  const hasResultGroup = executionSteps.every(
    (step, index, steps) => !missesResultGroup(step, index, steps, iterativeMode)
  );
  const stepsNamed = executionSteps.every((step) => Boolean(step.name));

  const checks = [
    { id: 'hasName', satisfied: hasName },
    { id: 'hasIngredientSet', satisfied: hasIngredientSet },
    { id: 'hasResultGroup', satisfied: hasResultGroup },
  ];
  if (isMultiStep) {
    checks.push({ id: 'stepsNamed', satisfied: stepsNamed });
  }

  const issues = [];

  if (!hasName) {
    issues.push({
      id: 'noName',
      severity: 'critical',
      blocks: 'enable',
      target: 'overview',
      focusTarget: 'recipe-name',
    });
  }

  issues.push(...collectMissingRequirementIssues(executionSteps, isMultiStep, iterativeMode));

  appendReadiness({ checks, issues }, collectMatchReadiness(executionSteps, isMultiStep, options));

  const overlapIssues = collectRequirementOverlapIssues(
    executionSteps,
    isMultiStep,
    systemComponents
  );
  issues.push(...overlapIssues);
  checks.push({ id: 'noRequirementOverlap', satisfied: overlapIssues.length === 0 });

  // Only meaningful when the recipe routes its results by the routed `check` provider.
  if (routingProvider === 'check') {
    const routed = collectRoutedCheckIssues(executionSteps, isMultiStep, routedOutcomeTierOptions);
    issues.push(...routed.issues);
    checks.push(...routed.checks);
  } else if (routingProvider === 'ingredientSet') {
    const unreachable = collectUnreachableGroupIssues(executionSteps, isMultiStep);
    issues.push(...unreachable.issues);
    checks.push(...unreachable.checks);
  }

  // A recipe is always in its own system's roster, so an empty one was never supplied.
  if (systemRecipes.length > 0) {
    const taught = collectTaughtRecipeReadiness(executionSteps, isMultiStep, systemRecipes);
    issues.push(...taught.issues);
    checks.push(...taught.checks);
  }

  const resultSets = collectResultSetReadiness(executionSteps, isMultiStep, options);
  issues.push(...resultSets.issues);
  checks.push(...resultSets.checks);
  issues.push(...rollMissingIssues(executionSteps, isMultiStep, options));

  // The two blockers the enable path enforces and the generic readiness checks never inspect.
  const alchemyReadiness = collectAlchemyReadiness(recipe, alchemy, signatureConflicts);
  issues.push(...alchemyReadiness.issues);
  checks.push(...alchemyReadiness.checks);

  if (options.iterative)
    appendReadiness({ checks, issues }, iterativeRecipeReadiness(options.iterative));

  // A disabled recipe still saves, but cannot be ENABLED until the critical requirements above
  // are met; the projected `incomplete` is preferred, with the local gaps as the fallback.
  const incomplete =
    typeof recipe?.incomplete === 'boolean'
      ? recipe.incomplete
      : !hasName || !hasIngredientSet || !hasResultGroup;
  if (!active && incomplete) {
    issues.push({ id: 'disabledIncomplete', severity: 'warning', target: 'overview' });
  }

  return { checks, issues };
}

/** Appends `part`'s checks and issues to `into`'s, in order. */
function appendReadiness(into, part) {
  into.checks.push(...part.checks);
  into.issues.push(...part.issues);
}

export function countIssues(severity, issues = []) {
  return issues.filter((issue) => issue.severity === severity).length;
}

export function blocksEnable(issues = []) {
  return issues.some((issue) => issue.blocks === 'enable');
}

/**
 * THE NEGATIVE ISSUE(S) THAT OWN EACH CHECK, so an unsatisfied check borrows that issue's severity,
 * blocking flag, text and address. It lives here rather than in the tab because it is the join TWO
 * screens need — the tab draws a row per check and the editor shell badges the same state — and
 * while the tab owned it the shell counted `issues` instead, so the two answered one question from
 * two populations. `stepsNamed` IS DELIBERATELY ABSENT, which is why
 * {@link recipeValidationRowStates} exists: nothing raises an issue for an unnamed step, so that
 * check fails with no owner, which is a perfectly good amber row.
 */
export const CHECK_TO_ISSUES = Object.freeze({
  hasName: ['noName'],
  hasIngredientSet: ['noIngredientSet'],
  hasResultGroup: ['noResultGroup'],
  noDuplicateMatches: ['duplicateAlternative', 'duplicateRequirement'],
  allOfOptionsValid: ALL_OF_ISSUES,
  noRequirementOverlap: ['requirementOverlap'],
  routedResultGroupsRouted: ['unroutedResultGroup'],
  routedOutcomeTiersProduced: ['unproducedOutcomeTier'],
  routedResultGroupsReachable: ['unreachableResultGroup'],
  taughtRecipesResolve: ['missingTaughtRecipe'],
  choiceGroupsValid: [...Object.values(CHOICE_GROUP_ISSUES), ...RESULT_ALL_OF_ISSUES],
  noDuplicateResults: ['resultDuplicate'],
  alchemyResultSelection: ['alchemyResultSelection'],
  noSignatureCollision: ['signatureCollision'],
});

/**
 * One row's status word. `blocks: 'enable'` FIRST and severity second, because the block word is
 * literally "Blocks enable" and an issue stopping a recipe enabling while graded `warning` is a
 * blocker whatever it is called.
 */
function issueStatus(issue) {
  if (!issue) return 'warn';
  return issue.blocks === 'enable' || issue.severity === 'critical' ? 'block' : 'warn';
}

/** A failing check's owner: its first blocking issue, else its first issue of any kind. */
function ownerIssue(issues, owners) {
  const owned = issues.filter((entry) => owners.includes(entry.id));
  return owned.find((entry) => issueStatus(entry) === 'block') || owned[0] || null;
}

/**
 * EVERY ROW THE VALIDATION SURFACE DRAWS, in render order. ONE DERIVATION, TWO READERS: the tab
 * maps these onto copy and takes each status VERBATIM, and the editor shell counts them for its tab
 * badge, so neither computes a status of its own and the badge cannot contradict the tab's own
 * list. A check row comes first for every check, then one row per issue no failing check claimed.
 */
export function recipeValidationRowStates(readiness = {}) {
  const checks = Array.isArray(readiness?.checks) ? readiness.checks : [];
  const issues = Array.isArray(readiness?.issues) ? readiness.issues : [];
  const claimed = new Set();
  const rows = checks.map((check) => {
    const owners = check.owners ?? CHECK_TO_ISSUES[check.id] ?? [];
    const issue = check.satisfied ? null : ownerIssue(issues, owners);
    if (issue) claimed.add(issue);
    return { checkId: check.id, issue, status: check.satisfied ? 'pass' : issueStatus(issue) };
  });
  for (const issue of issues) {
    if (claimed.has(issue)) continue;
    rows.push({ checkId: '', issue, status: issueStatus(issue) });
  }
  return rows;
}

/** The count rail's three numbers, as a tally of the rows above. */
export function countRecipeReadiness(readiness = {}) {
  const tally = { passing: 0, warnings: 0, blocking: 0 };
  for (const row of recipeValidationRowStates(readiness)) {
    if (row.status === 'pass') tally.passing += 1;
    else if (row.status === 'block') tally.blocking += 1;
    else tally.warnings += 1;
  }
  return tally;
}
