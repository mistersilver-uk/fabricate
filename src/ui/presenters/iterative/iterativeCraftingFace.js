/**
 * The two faces of an iterative recipe on the player Crafting tab (issue 3011): the goal it works
 * toward before a workpiece exists, with the recipe Character Prerequisites the actor fails (issue
 * 3088), and the workpiece the actor's first active run of it holds. A viewer who is not a GM sees
 * no hidden counter in either, as on every other iterative surface.
 */
import { iterativeStepsOf } from '../../../models/iterativeStepConfig.js';
import { actorRollData } from '../../../systems/checkTarget.js';
import { unmetRecipePrerequisites } from '../../../systems/iterative/attemptPrerequisites.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';
import { CRAFTING_BROWSE_STATUS } from '../craftingBrowseStatus.js';

import { hiddenCounterIds } from './iterativeCounters.js';
import { labelReader } from './iterativeLabels.js';
import { listText, ruleText } from './iterativeRuleText.js';
import { readIterativeRun } from './iterativeRunRead.js';

const UNKNOWN_COMPONENT_KEY = 'FABRICATE.Labels.UnknownComponent';
const UNMET_KEY = 'FABRICATE.App.Crafting.Iterative.RequirementsUnmet';

const rulesText = (rules, combine, labels, localize) =>
  listText(
    arrayOrEmpty(rules).map((rule) => ruleText(rule, labels, localize)),
    combine,
    localize
  );

/** What the recipe's result groups name, once each, with a quantity past one: "Longsword ×2". */
function producedNames(recipe, components, localize) {
  const steps = arrayOrEmpty(recipe?.steps);
  const groups = arrayOrEmpty(steps.length > 0 ? steps.at(-1)?.resultGroups : recipe?.resultGroups);
  const byId = new Map(arrayOrEmpty(components).map((entry) => [entry.id, entry.name]));
  const names = groups
    .flatMap((group) => (group?.role === 'failure' ? [] : arrayOrEmpty(group?.results)))
    .map((result) => {
      const name = byId.get(result?.componentId) || localize(UNKNOWN_COMPONENT_KEY);
      return Number(result?.quantity) > 1 ? `${name} ×${Number(result.quantity)}` : name;
    });
  return [...new Set(names)].join(', ');
}

/** `{ succeeds, fails, produces }`: the first step's rules and the result groups, as plain text. */
function goalOf({ recipe, system, components, gm, localize }) {
  const [first] = iterativeStepsOf(recipe);
  const hidden = hiddenCounterIds({
    instances: recipe?.iterative?.counters,
    step: first?.iterative,
    gm,
  });
  const labels = labelReader(system?.iterative ?? {}, hidden);
  return {
    succeeds: rulesText(first?.iterative?.success, 'all', labels, localize),
    fails: rulesText(first?.iterative?.failure, 'any', labels, localize),
    produces: producedNames(recipe, components, localize),
  };
}

/** The counters on the run's focus step this viewer may see, each with its label and value. */
function visibleCounters({ run, read, gm }) {
  const terms = run.termsSnapshot ?? {};
  const view = iterativeStepsOf(terms.recipe).find(
    (entry) => entry.stepIndex === read.focusStepIndex
  );
  const hidden = hiddenCounterIds({
    instances: terms.recipe?.iterative?.counters,
    step: view?.iterative,
    gm,
  });
  const labels = labelReader(terms.iterative ?? {}, hidden);
  return arrayOrEmpty(read.state?.counters)
    .filter((row) => labels.counter(row?.counterId))
    .map((row) => ({
      counterId: row.counterId,
      label: labels.counter(row.counterId),
      value: Number(row.value),
    }));
}

/**
 * The step's authored name, from the run's accepted terms when it carries them: a stepless recipe's
 * one step has none, whatever default name the run recorded for it.
 */
function stepNameOf(run, stepIndex) {
  const terms = run.termsSnapshot?.recipe;
  if (terms) return arrayOrEmpty(terms.steps)[stepIndex]?.name || '';
  return run.steps?.[stepIndex]?.stepName || '';
}

/**
 * The run's step, the counters this viewer may see on it, and the session it takes next. A run
 * this release cannot read states no counters or session, but is still continued, never restarted.
 */
function workpieceOf({ run, gm }) {
  const read = readIterativeRun(run);
  if (!read) return null;
  const stepIndex = read.currentStepIndex ?? read.focusStepIndex;
  const live = read.supported && read.started && read.state?.terminal == null;
  return {
    runId: run.id,
    stepIndex,
    stepName: stepNameOf(run, stepIndex),
    stepCount: arrayOrEmpty(run.steps).length,
    counters: read.supported ? visibleCounters({ run, read, gm }) : [],
    nextSession: live ? Number(read.state.sessionCount ?? 0) + 1 : null,
  };
}

/** The recipe's prerequisite ids `actor` fails, on its live roll data; none when it names none. */
function unmetPrerequisiteIds({ recipe, definitions, actor }) {
  if (arrayOrEmpty(recipe?.iterative?.prerequisiteIds).length === 0) return [];
  return unmetRecipePrerequisites({ recipe, definitions, rollData: actorRollData(actor) });
}

/**
 * `{ unmet: [{ id, name }], actor, names }`: the recipe Character Prerequisites `actor` fails, judged
 * as the start refusal judges them, on its live roll data against the system's read union, named by
 * their definitions, or by id once gone. Nothing is judged with no actor.
 */
function prerequisitesOf({ recipe, definitions, actor, localize }) {
  if (!actor) return { unmet: [], actor: '', names: '' };
  const ids = unmetPrerequisiteIds({ recipe, definitions, actor });
  const named = new Map(arrayOrEmpty(definitions).map((entry) => [String(entry?.id), entry?.name]));
  const unmet = ids.map((id) => ({ id, name: named.get(id) || id }));
  const names = listText(
    unmet.map((entry) => entry.name),
    'all',
    localize
  );
  return { unmet, actor: actor.name ?? '', names };
}

/** The recipe ids whose first run in `runs` holds a workpiece, as the detail's face reads one. */
export function workpieceRecipeIds(runs) {
  const first = new Map();
  for (const run of arrayOrEmpty(runs)) {
    if (!first.has(run?.recipeId)) first.set(run?.recipeId, run);
  }
  return new Set(
    [...first].filter(([, run]) => readIterativeRun(run) !== null).map(([recipeId]) => recipeId)
  );
}

/**
 * `{ goal, workpiece }` for an iterative recipe: `workpiece` is `null` until the actor's active
 * run of it exists, and `goal` always reads the recipe. Until then it also holds the `requirements`
 * the crafting `actor` fails; a run holds none, since only a new workpiece is judged. The caller
 * supplies the system's Character Prerequisite `definitions` and published `components`.
 */
export function iterativeCraftingFace({
  recipe,
  system,
  run,
  gm = false,
  actor = null,
  definitions,
  components,
  localize,
}) {
  const goal = goalOf({ recipe, system, components, gm, localize });
  if (run) return { goal, workpiece: workpieceOf({ run, gm }) };
  return {
    goal,
    workpiece: null,
    requirements: prerequisitesOf({ recipe, definitions, actor, localize }),
  };
}

/**
 * The browse row's iterative flags, `{ inProgress, prerequisitesUnmet }`: whether `craftingActor`
 * holds a workpiece of the recipe, else whether it fails a recipe prerequisite, judged as the face
 * judges it. `definitionsFor(system)` is called only once the gates pass.
 */
export function rowFlags({ recipe, system, craftingActor, holdsWorkpiece, definitionsFor }) {
  if (system?.resolutionMode !== 'iterative') return { inProgress: false };
  if (holdsWorkpiece(recipe.id)) return { inProgress: true };
  if (!craftingActor) return { inProgress: false };
  const definitions = definitionsFor(system);
  const prerequisitesUnmet =
    unmetPrerequisiteIds({ recipe, definitions, actor: craftingActor }).length > 0;
  return { inProgress: false, prerequisitesUnmet };
}

/**
 * `(recipe, system) => flags` for one browse pass. The actor's Workpiece ids are read once, on the
 * first iterative row, and `resolveDefinitions(system)` once per system.
 */
export function rowFlagsReader({ craftingActor, runManager, resolveDefinitions }) {
  let workpieceIds = null;
  const holdsWorkpiece = (recipeId) => {
    workpieceIds ??= workpieceRecipeIds(
      craftingActor ? runManager?.getActiveRuns?.(craftingActor) : []
    );
    return workpieceIds.has(recipeId);
  };
  const resolved = new Map();
  const definitionsFor = (system) => {
    const key = system?.id ?? system;
    if (!resolved.has(key)) resolved.set(key, resolveDefinitions(system));
    return resolved.get(key);
  };
  return (recipe, system) =>
    rowFlags({ recipe, system, craftingActor, holdsWorkpiece, definitionsFor });
}

/**
 * `model` with the iterative `face` (`iterativeCraftingFace` input) projected onto it. While the
 * actor fails a recipe prerequisite and nothing else blocks the start, its status is
 * `PREREQUISITES_UNMET` and its one blocking reason the face's sentence, so the row, header and body
 * agree.
 */
export function withPrerequisiteStatus(model, face, localize) {
  const iterative = iterativeCraftingFace({ localize, ...face });
  const prerequisites = iterative.requirements;
  if (!prerequisites?.unmet?.length) return { ...model, iterative };
  if (model.browseStatus !== CRAFTING_BROWSE_STATUS.AVAILABLE) return { ...model, iterative };
  const sentence = localize(UNMET_KEY, { actor: prerequisites.actor, names: prerequisites.names });
  const browseStatus = CRAFTING_BROWSE_STATUS.PREREQUISITES_UNMET;
  return { ...model, iterative, browseStatus, blockingReasons: [sentence] };
}
