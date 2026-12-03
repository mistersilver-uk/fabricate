/**
 * The recipe editor Preview's dry run (`ui-entity-editors` § Iterative Recipe Preview): the terms a
 * workpiece of the staged draft would start with, stepped through the shipped step start and
 * Iterative Attempt resolution, each attempt using up its materials' first options (issue 3070).
 * Every function returns a new dry run and mutates no input; the one twister a `createDryRun`
 * builds is shared by every dry run derived from it.
 */
import {
  authoredStepGroups,
  iterativeStepsOf,
} from '../../../../../../../models/iterativeStepConfig.js';
import { Recipe } from '../../../../../../../models/Recipe.js';
import { actorRollData } from '../../../../../../../systems/checkTarget.js';
import {
  buildAttemptLibrary,
  stateFacts,
} from '../../../../../../../systems/iterative/attemptLibrary.js';
import {
  chooseMaterialOptions,
  materialsOf,
  materialUse,
} from '../../../../../../../systems/iterative/attemptMaterials.js';
import { unmetRecipePrerequisites } from '../../../../../../../systems/iterative/attemptPrerequisites.js';
import {
  allowedCircumstanceIds,
  circumstancesOn,
} from '../../../../../../../systems/iterative/circumstanceAdvance.js';
import {
  iterativeStartBlocker,
  iterativeStartRefusal,
} from '../../../../../../../systems/iterative/iterativeCraftGate.js';
import { materialAvailable } from '../../../../../../../systems/iterative/iterativeReadiness.js';
import { consumedStartUnits } from '../../../../../../../systems/iterative/iterativeStartInputs.js';
import { prepareIterativeStepStart } from '../../../../../../../systems/iterative/iterativeStepStart.js';
import { appendAttemptEntry } from '../../../../../../../systems/iterative/iterativeStepState.js';
import { stepOf } from '../../../../../../../systems/iterative/preflightAttempt.js';
import {
  endingRules,
  preflightAttempt,
  resolveAttempt,
} from '../../../../../../../systems/iterative/resolveAttempt.js';
import { snapshotRunTerms } from '../../../../../../../systems/runTerms.js';
import { arrayOrEmpty, cloneJson } from '../../../../../../../utils/scalars.js';
import { cloneRollData } from '../../../checks/checkPreview.js';

import { createPreviewRollDie } from './previewDice.js';

/** A refusal in the Journal command reply's shape, which the refusal copy reads. */
export const dryRunRefusal = (reason, detail = {}) => ({ success: false, reason, detail });

/** `dryRun` with `refusal` as its latest outcome and nothing else changed. */
export const refuseDryRun = (dryRun, refusal) => ({ ...dryRun, last: { refusal } });

/** The terms a workpiece of `draft` would start with under the saved `system`. */
export function dryRunTerms(draft, system) {
  return snapshotRunTerms(Recipe.fromJSON(cloneJson(draft)), system);
}

/** A dry run before its first step starts; `actor` is `null` for No actor. */
export function createDryRun({ terms, actor = null, seed, Twister }) {
  return {
    terms,
    actor,
    stepIndex: 0,
    phase: 'ready',
    state: null,
    steps: [],
    produced: [],
    last: null,
    ended: null,
    requestCount: 0,
    treatedAsMet: [],
    rollDie: createPreviewRollDie(seed, Twister),
  };
}

const withStep = (steps, stepIndex, state) => {
  const next = [...steps];
  next[stepIndex] = { iterative: state };
  return next;
};

/**
 * What step `stepIndex` of `recipe` consumes as `iterativeStartInputs` rows: each ingredient's first
 * component option at its quantity, since every ingredient counts as available. A tag option feeds none.
 */
export function dryRunConsumed(recipe, stepIndex) {
  const steps = arrayOrEmpty(recipe?.steps);
  const sets = arrayOrEmpty(
    steps.length > 0 ? steps[stepIndex]?.ingredientSets : recipe?.ingredientSets
  );
  const plan = arrayOrEmpty(sets[0]?.ingredientGroups).flatMap((group) => {
    const option = arrayOrEmpty(group?.options).find((entry) => entry?.match?.type === 'component');
    return option ? [{ quantity: option.quantity ?? 1, ingredient: option }] : [];
  });
  return consumedStartUnits(plan);
}

/**
 * The recipe's Character Prerequisites as `{ id, name, known, met, treated }`, judged on the
 * character's live roll data against `prerequisites`, the live union; an id it lacks is unmet and
 * not `known`, named by its id. `treated` holds only for an unmet one the GM treats as met.
 * With no union given (`null`) nothing is judged.
 */
export function dryRunRequirements(dryRun, prerequisites = null) {
  if (prerequisites == null) return [];
  const recipe = dryRun.terms?.recipe;
  const ids = [
    ...new Set(
      arrayOrEmpty(recipe?.iterative?.prerequisiteIds)
        .filter((id) => typeof id === 'string')
        .map((id) => id.trim())
        .filter(Boolean)
    ),
  ];
  if (ids.length === 0) return [];
  const rollData = actorRollData(dryRun.actor);
  const unmet = new Set(unmetRecipePrerequisites({ recipe, definitions: prerequisites, rollData }));
  const names = new Map(
    arrayOrEmpty(prerequisites).map((entry) => [String(entry?.id), entry?.name])
  );
  const treated = new Set(arrayOrEmpty(dryRun.treatedAsMet));
  return ids.map((id) => ({
    id,
    name: names.get(id) || id,
    known: names.has(id),
    met: !unmet.has(id),
    treated: unmet.has(id) && treated.has(id),
  }));
}

/** Whether the requirements gate the ready face: only step 1's start checks them. */
export const dryRunGating = (dryRun) => dryRun.phase === 'ready' && dryRun.stepIndex === 0;

/**
 * `dryRun` with the unmet requirement `id` treated as met when `on`, else not, while the
 * requirements gate the start; else `dryRun`.
 */
export function treatDryRunRequirement(dryRun, id, on, prerequisites = null) {
  if (!dryRunGating(dryRun)) return dryRun;
  const row = dryRunRequirements(dryRun, prerequisites).find((entry) => entry.id === id);
  if (!row || row.met || row.treated === on) return dryRun;
  const others = arrayOrEmpty(dryRun.treatedAsMet).filter((entry) => entry !== id);
  return { ...dryRun, treatedAsMet: on ? [...others, id] : others };
}

const startReferences = (prerequisites) =>
  Array.isArray(prerequisites) ? { characterPrerequisites: prerequisites } : {};

/** `system` judged as an iterative one; `null` with no system, which a prerequisite union may not lack. */
function judgedSystem(system, prerequisites) {
  if (system) return { ...system, resolutionMode: 'iterative' };
  if (Array.isArray(prerequisites)) {
    throw new TypeError('A prerequisite union is judged under a system, and none was given.');
  }
  return null;
}

/** The runtime start refusal for the ready step, or `null`; "Treat as met" ids are removed from `prerequisiteIds`. */
export function dryRunStartRefusal(
  dryRun,
  { system = null, recipe = dryRun.terms?.recipe, prerequisites = null } = {}
) {
  const judged = judgedSystem(system, prerequisites);
  if (!judged) return null;
  const references = startReferences(prerequisites);
  const refusal = iterativeStartRefusal(judged, recipe, dryRun.actor, {
    prerequisites: prerequisites ?? [],
    references,
  });
  if (refusal?.reason !== 'recipe-prerequisite-unmet') return refusal;
  if (prerequisites == null || dryRun.stepIndex !== 0) return null;
  const treated = new Set(arrayOrEmpty(dryRun.treatedAsMet));
  const prerequisiteIds = arrayOrEmpty(refusal.detail.prerequisiteIds).filter(
    (id) => !treated.has(id)
  );
  return prerequisiteIds.length > 0 ? { ...refusal, detail: { prerequisiteIds } } : null;
}

/** The full readiness issue behind an `iterative-not-ready` start refusal, else `null`. */
export function dryRunStartBlocker({ system = null, recipe, prerequisites = null }) {
  const judged = judgedSystem(system, prerequisites);
  return judged ? iterativeStartBlocker(judged, recipe, startReferences(prerequisites)) : null;
}

/**
 * Starts the ready step as a workpiece does: live starts on step 1, carried counters after it, then
 * the contributions of what this step consumes. The runtime start refusal comes first, judged
 * under `system` against `recipe` (the terms' own by default) and `prerequisites`, the live union.
 */
export function startDryRunStep(dryRun, { system = null, recipe, prerequisites = null } = {}) {
  if (dryRun.phase !== 'ready') return dryRun;
  const refusal = dryRunStartRefusal(dryRun, { system, recipe, prerequisites });
  if (refusal) return refuseDryRun(dryRun, refusal);
  const { terms, steps, stepIndex, actor, rollDie } = dryRun;
  const run = { termsSnapshot: terms, steps };
  const consumed = dryRunConsumed(terms.recipe, stepIndex);
  const prepared = prepareIterativeStepStart({ run, stepIndex, actor, rollDie, consumed });
  if (!prepared) return refuseDryRun(dryRun, dryRunRefusal('iterative-not-ready'));
  if (prepared.refusal) return refuseDryRun(dryRun, prepared.refusal);
  const { state } = prepared;
  return {
    ...dryRun,
    phase: 'running',
    state,
    steps: withStep(steps, stepIndex, state),
    last: null,
  };
}

/** The circumstances the running step allows, in list order; none while off or before a start. */
export function dryRunCircumstances(dryRun) {
  if (dryRun.phase !== 'running') return [];
  const { terms, stepIndex } = dryRun;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  if (!circumstancesOn(library)) return [];
  const allowed = new Set(allowedCircumstanceIds(library));
  return arrayOrEmpty(library.circumstances.list).filter((entry) => allowed.has(entry?.id));
}

/**
 * The running dry run in the circumstance `id`, as a GM's pick for the next session; `dryRun`
 * itself off the running face or for an id the step does not allow. Only the dry run changes.
 */
export function setDryRunCircumstance(dryRun, id) {
  const allowed = dryRunCircumstances(dryRun).some((entry) => entry.id === id);
  if (!allowed || dryRun.state.circumstanceId === id) return dryRun;
  const state = { ...dryRun.state, circumstanceId: id };
  return { ...dryRun, state, steps: withStep(dryRun.steps, dryRun.stepIndex, state) };
}

/**
 * What a press of `actionId` reads, or `{ refusal }` before any check is decided: a step not
 * started, an action outside the library, then preflight's own refusals.
 */
export function inspectDryRunAction(dryRun, actionId) {
  if (dryRun.phase === 'ready') return { refusal: dryRunRefusal('step-not-started') };
  const { terms, stepIndex, state, actor } = dryRun;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  const action = library.actions.find((entry) => entry?.id === actionId);
  if (!action) return { refusal: dryRunRefusal('action-not-found', { actionId }) };
  const rollData = cloneRollData(actor);
  const prerequisiteRollData = actorRollData(actor);
  const preflight = preflightAttempt({ state, action, library, rollData, prerequisiteRollData });
  if (!preflight.ok) return { refusal: dryRunRefusal(preflight.reason, preflight.detail) };
  return { action, library, rollData, prerequisiteRollData };
}

/** The rules that ended the step: every success rule, or the first failure rule that holds. */
function endedRules(kind, library, state) {
  const step = stepOf(library);
  if (kind === 'success') return cloneJson(arrayOrEmpty(step.success));
  // Facts here follow the session countdown, which the runtime's end precedes; naming the deciding rules on the resolver's terminal would close that.
  return cloneJson(endingRules({ ...step, success: [] }, stateFacts(state))?.rules ?? []);
}

function endStep(dryRun, { kind, resultGroupId }, library) {
  const groups = authoredStepGroups(dryRun.terms.recipe, dryRun.stepIndex);
  const group = groups.find((entry) => entry?.id === resultGroupId);
  const produced = group
    ? [...dryRun.produced, { stepIndex: dryRun.stepIndex, group: cloneJson(group) }]
    : dryRun.produced;
  const rules = endedRules(kind, library, dryRun.state);
  return { ...dryRun, phase: 'ended', ended: { kind, resultGroupId, rules }, produced };
}

/**
 * Each material's pick with everything held, as the authority's default is with every source
 * covering and `materialBasis` saying what exists; a material nothing supplies takes its first
 * option, or none when it has none.
 */
export function firstOptionPicks(action, materialBasis = null) {
  const available = materialBasis ? materialAvailable(materialBasis) : () => true;
  const judge = { available, cover: () => ({ covers: true, held: 0 }) };
  return materialsOf(action).flatMap((material) => {
    const options = arrayOrEmpty(material?.options);
    if (options.length === 0) return [];
    const chosen = chooseMaterialOptions({ materials: [material] }, [], judge);
    return chosen.ok ? chosen.picks : [{ material, option: options[0], index: 0 }];
  });
}

/**
 * One simulated Iterative Attempt with the decided `check` summary (`null` for no check). A
 * refusal changes nothing but `last`; `checkResult` is how the check was decided, kept for display,
 * and `materialBasis` what the system holds, so a material skips an option it cannot supply.
 */
export function takeDryRunAction(
  dryRun,
  actionId,
  check = null,
  { resolve = resolveAttempt, checkResult = null, materialBasis = null } = {}
) {
  const inspected = inspectDryRunAction(dryRun, actionId);
  if (inspected.refusal) return refuseDryRun(dryRun, inspected.refusal);
  const { action, library, rollData, prerequisiteRollData } = inspected;
  const { state, rollDie, stepIndex } = dryRun;
  const input = { state, action, library, rollData, prerequisiteRollData, check, rollDie };
  const outcome = resolve(input);
  if (!outcome.ok) return refuseDryRun(dryRun, dryRunRefusal(outcome.reason, outcome.detail));
  const requestCount = dryRun.requestCount + 1;
  const entry = { ...outcome.entry, used: materialUse(firstOptionPicks(action, materialBasis)) };
  const next = appendAttemptEntry(outcome.next, entry, `preview-${requestCount}`);
  const recorded = {
    ...dryRun,
    state: next,
    steps: withStep(dryRun.steps, stepIndex, next),
    requestCount,
    last: { entry, checkResult },
  };
  return outcome.terminal ? endStep(recorded, outcome.terminal, library) : recorded;
}

/** The number of steps the terms' recipe runs. */
export const dryRunStepCount = (dryRun) => iterativeStepsOf(dryRun.terms?.recipe).length;

/** After a success on a non-final step, that next step's ready face; otherwise `dryRun` itself. */
export function nextDryRunStep(dryRun) {
  const finalStep = dryRun.stepIndex >= dryRunStepCount(dryRun) - 1;
  if (dryRun.phase !== 'ended' || dryRun.ended?.kind !== 'success' || finalStep) return dryRun;
  const stepIndex = dryRun.stepIndex + 1;
  return { ...dryRun, stepIndex, phase: 'ready', state: null, ended: null, last: null };
}
