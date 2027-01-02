/**
 * The host run's check described for the character making a group roll (`resolution-modes/
 * spec.md` § Group Check Rolls): their own roll data, modifiers, pool and held Tools, graded
 * against the starter's anchor. The stage's modifier subset, any forced disadvantage and the
 * help by modifier a final roll takes are read from the Open Group Check record, never from the
 * request.
 */
import { resolveRunRecipe } from '../runTerms.js';
import { describeVersionedCheck } from '../versionedCheckDescriptor.js';

import { groupGradingFacts, groupRollPreparation } from './groupRollFacts.js';
import { forcesGroupDisadvantage } from './openCheckRules.js';
import { modifierHelpOnFinal } from './openCheckRulesHelp.js';

/** The group help term's flavour label: fixed ASCII, as every check term label is. */
export const GROUP_HELP_TERM_LABEL = 'Help';

/** The `group` benefit a final roll takes for help by modifier; none for another roll or for 0. */
function groupHelpContributions(check, { role }) {
  const value = role === 'final' ? modifierHelpOnFinal(check) : 0;
  if (value <= 0) return [];
  return [{ source: 'group', label: GROUP_HELP_TERM_LABEL, form: 'scalar', value }];
}

/**
 * The engine with the check's target read for `starter`: the roller's evaluation and count pool
 * stand, and the anchor, its source and its terms, a DC macro's included, are the starter's.
 */
function anchoredEngine(engine, starter) {
  return Object.create(engine, {
    _versionedCheckTarget: {
      value: (activeCheck, recipe, actor) => {
        const own = engine._versionedCheckTarget(activeCheck, recipe, actor);
        const anchor = engine._versionedCheckTarget(activeCheck, recipe, starter);
        return { ...own, target: anchor.target, source: anchor.source, terms: anchor.terms };
      },
    },
    _resolveSimpleCheckDc: {
      value: (system, config, recipe, set, _actor, target) =>
        engine._resolveSimpleCheckDc(system, config, recipe, set, starter, target),
    },
  });
}

/** The Tools the subject requires that `actor` holds, each validated against their own items. */
async function heldTools(engine, { actor, recipe, step, selectedSet }) {
  const executionRecipe = engine._buildStepRecipeView(recipe, step);
  const required = engine.recipeManager?.getToolsForSet?.(executionRecipe, selectedSet) ?? [];
  const held = [];
  for (const tool of required) {
    const { valid, tools: owned = [] } =
      (await engine._validateTools([actor], executionRecipe, [tool], null, actor)) ?? {};
    if (valid) held.push(...owned);
  }
  return held;
}

/** A Group Stage's own modifier subset under `perStage`, else null for the subject's picks. */
function stageModifierIds(check, { role, stageId }) {
  if (role !== 'stage' || check.settings.stageModifiers !== 'perStage') return null;
  return check.settings.stages.find((stage) => stage.id === stageId)?.modifierIds ?? null;
}

/**
 * Describes the host run's current stage for `actor`'s roll under `parsed`, a parsed
 * `contributionKey`. Answers the Journal descriptor, whose private evaluation is graded as a group
 * roll and carries `groupRoll: { checkId, key, facts }`, or `{ required: false, blocked }`.
 */
export async function describeGroupRoll(engine, { run, starter, actor, check, parsed }) {
  const recipe = resolveRunRecipe(run, engine?.recipeManager);
  const stepIndex = Number(run?.currentStepIndex);
  const step = recipe ? engine._executionSteps(recipe)[stepIndex] : null;
  const selection = engine._lockedStageSelection(run, stepIndex, null);
  const selectedSet = step
    ? engine._selectedIngredientSet(step, selection.selectedIngredientSetId)
    : null;
  if (!selectedSet) return { required: false, blocked: 'unsupported-operation' };
  const described = await describeVersionedCheck(anchoredEngine(engine, starter), {
    actor,
    componentSourceActors: [actor],
    recipe,
    step,
    stepIndex,
    selectedSet,
    prepareTools: () => heldTools(engine, { actor, recipe, step, selectedSet }),
    contributions: groupHelpContributions(check, parsed),
    modifierIdsAllowed: stageModifierIds(check, parsed),
  });
  if (!described?.required) return { required: false, blocked: 'roll-unavailable' };
  const prepared = groupRollPreparation(described.privateEvaluation);
  const forced = parsed.role === 'stage' && forcesGroupDisadvantage(check, actor.uuid);
  return {
    ...described,
    privateEvaluation: {
      ...prepared,
      decisionPolicy: {
        ...prepared.decisionPolicy,
        ...(forced && { group: { forceDisadvantage: true } }),
      },
      groupRoll: {
        checkId: check.id,
        key: parsed.key,
        facts: groupGradingFacts(described.privateEvaluation),
      },
    },
  };
}
