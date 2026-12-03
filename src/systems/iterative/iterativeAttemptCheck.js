/**
 * What the authority checks of an Iterative Attempt before it rolls and again under its claim:
 * the step state, the gate, the action, Tool presence, preflight with the character's Session
 * Supply, and the action's materials. A `check: 'roll'` action describes the routed check at its
 * Action Difficulty, keyed to its action id, unless the check in the run's terms is off.
 */
import { actorRollData } from '../checkTarget.js';
import { CraftingLifecycleExecutionError } from '../CraftingLifecycleExecutor.js';
import { getRunLifecycleContract, normalizeRevision } from '../runLifecycleState.js';
import { recipeWithDifficulty, resolveRunRecipe } from '../runTerms.js';
import { describeVersionedCheck } from '../versionedCheckDescriptor.js';

import { resolveActionDifficulty } from './actionDifficulty.js';
import { buildAttemptLibrary } from './attemptLibrary.js';
import { resolveAttemptMaterials } from './attemptMaterialEffects.js';
import { materialsOf } from './attemptMaterials.js';
import { iterativeCheckOff } from './checkLanding.js';
import {
  appliedCircumstanceBonus,
  circumstanceCheckContributions,
} from './circumstanceCheckBonus.js';
import {
  ITERATIVE_ATTEMPT_REFUSALS,
  ITERATIVE_INSPECTION_REFUSALS,
  ITERATIVE_RUN_REFUSALS,
  refusalReply,
} from './iterativeRefusals.js';
import { readIterativeStepState } from './iterativeStepState.js';
import { preflightAttempt } from './resolveAttempt.js';
import { actorSpendPatch, readSupplyPolicy } from './sessionSupply.js';

/** The run's current step: its recipe view, state and selected set, or the refusal it starts with. */
function currentStep(engine, run) {
  if (!run?.termsSnapshot?.iterative) {
    return { refusal: refusalReply(ITERATIVE_RUN_REFUSALS.unsupportedOperation, { detail: {} }) };
  }
  const recipe = resolveRunRecipe(run, engine.recipeManager);
  const stepIndex = Number(run.currentStepIndex);
  const step = engine._executionSteps(recipe)[stepIndex];
  const record = run.steps?.[stepIndex];
  const read = readIterativeStepState(record?.iterative);
  if (!step || !read) {
    return {
      refusal: refusalReply(ITERATIVE_INSPECTION_REFUSALS.stepNotStarted, { detail: {} }),
    };
  }
  if (!read.supported) {
    return {
      refusal: refusalReply(ITERATIVE_ATTEMPT_REFUSALS.versionUnsupported, {
        detail: { stateVersion: read.state.version },
      }),
    };
  }
  if (!engine._versionedGateReady(run)) {
    return {
      refusal: refusalReply(ITERATIVE_INSPECTION_REFUSALS.stepTimePending, { detail: {} }),
    };
  }
  const selectedId = record.selectionPlan?.selectedIngredientSetId;
  const selectedSet = engine._selectedIngredientSet(step, selectedId);
  return { recipe, stepIndex, step, selectedSet, state: read.state };
}

/** The preflight refusals a Session Supply refusal never overtakes. */
const BEFORE_SUPPLY = new Set([
  ITERATIVE_ATTEMPT_REFUSALS.versionUnsupported,
  ITERATIVE_ATTEMPT_REFUSALS.stepEnded,
  ITERATIVE_ATTEMPT_REFUSALS.prerequisiteUnmet,
]);

/**
 * The session a Crafting Session spends, as `{ spend: { policy, readPolicy, now, systemId } }`:
 * `spend: null` for a free action or a system with no limit, else its refusal. `readPolicy` reads
 * the system's live policy again, for the single run write.
 */
function inspectSupply(engine, { actor, run, recipe, action, now }) {
  if (action.usesSession === false) return { spend: null };
  const runManager = engine._craftingRunManager();
  const readPolicy = () =>
    readSupplyPolicy(engine._getRecipeSystem(recipe)?.iterative, (time) =>
      runManager.durationToSeconds(time)
    );
  const policy = readPolicy();
  const spend = {
    policy,
    readPolicy,
    now,
    systemId: recipe.craftingSystemId ?? run.craftingSystemId,
  };
  const patch = actorSpendPatch(actor, policy, spend);
  if (patch === null) return { spend: null };
  return patch.ok ? { spend } : { refusal: refusalReply(patch.reason, { detail: patch.detail }) };
}

/**
 * Inspects an attempt of `actionId` on `run` for `actor`: a `{ refusal }` with nothing spent, or
 * the recipe, step, state, terms library, action, roll data, started-stage preparation, Tools,
 * `materials`, the `{ selection, used }` its materials resolve to (`null` for none), the world
 * time `now` every later write of the attempt uses, and the session `spend` it owes.
 */
export async function inspectIterativeAttempt(
  engine,
  { actor, componentSourceActors, run, actionId, materialChoices }
) {
  const current = currentStep(engine, run);
  if (current.refusal) return current;
  const { recipe, stepIndex, step, selectedSet, state } = current;
  const terms = run.termsSnapshot;
  const library = buildAttemptLibrary(terms.iterative, terms.recipe, stepIndex);
  const action = library.actions.find((entry) => entry?.id === actionId);
  if (!action) {
    const detail = { actionId };
    return { refusal: refusalReply(ITERATIVE_INSPECTION_REFUSALS.actionNotFound, { detail }) };
  }
  const stage = { run, actor, componentSourceActors, recipe, step, stepIndex, selectedSet };
  const prepared = await engine._reconstructStartedVersionedStage(stage);
  if (!prepared.valid) {
    return {
      refusal: refusalReply(ITERATIVE_INSPECTION_REFUSALS.toolsUnavailable, { detail: {} }),
    };
  }
  const rollData = actorRollData(actor);
  const preflight = preflightAttempt({ state, action, library, rollData });
  if (!preflight.ok && BEFORE_SUPPLY.has(preflight.reason)) {
    return { refusal: refusalReply(preflight.reason, { detail: preflight.detail }) };
  }
  const now = engine._craftingRunManager()._nowWorldTime();
  const supply = inspectSupply(engine, { actor, run, recipe, action, now });
  if (supply.refusal) return supply;
  if (!preflight.ok) {
    return { refusal: refusalReply(preflight.reason, { detail: preflight.detail }) };
  }
  const tools = prepared.toolValidation.tools; // ratchet-exempt(world-scope): not-a-system
  const { spend } = supply;
  const inspected = { ...current, library, action, rollData, prepared, tools, now, spend };
  if (materialsOf(action).length === 0 && !(materialChoices?.length > 0)) {
    return { ...inspected, materials: null };
  }
  const materials = await resolveAttemptMaterials(engine, {
    action,
    materialChoices,
    componentSourceActors,
    actor,
    recipe,
    prepared,
    tools,
  });
  return materials.refusal ? materials : { ...inspected, materials };
}

/**
 * The resolver's check summary from the routed result the authority evaluated, with the
 * circumstance bonus its prepared check applied.
 */
export function iterativeCheckSummary(resolvedCheckResult) {
  const outcomeId = resolvedCheckResult?.data?.outcomeId ?? null;
  return {
    success: outcomeId !== null && resolvedCheckResult?.success === true,
    outcomeId,
    value: Number(resolvedCheckResult?.value),
    circumstanceBonus: appliedCircumstanceBonus(resolvedCheckResult),
  };
}

/**
 * The active run a describe reads, refusing one that cannot take an attempt now; `{ stale }` when
 * an `expectedRevision` is given and the live run has moved past it.
 */
function describableRun(engine, actor, runId, expectedRevision) {
  const runManager = engine._craftingRunManager();
  runManager?.invalidateCache?.(actor?.id);
  const run = runManager?.getActiveRun?.(actor, runId) ?? null;
  const moved = (live) =>
    expectedRevision !== undefined &&
    normalizeRevision(live.runRevision) !== normalizeRevision(expectedRevision);
  if (run && getRunLifecycleContract(run) === 'current' && !run.pauseState) {
    return moved(run) ? { stale: normalizeRevision(run.runRevision) } : { run };
  }
  throw new CraftingLifecycleExecutionError(
    'The crafting stage is not available for a check',
    'STAGE_NOT_EXECUTABLE'
  );
}

/** The run's terms recipe as the action's check is described: at its resolved Action Difficulty. */
function difficultyRecipe(run, { recipe, action }) {
  const routed = run.termsSnapshot.craftingCheck?.routed ?? null;
  const resolved = resolveActionDifficulty({ routed, recipe, action });
  return recipeWithDifficulty(recipe, resolved, action.label ?? '');
}

/**
 * Describes the check of one Iterative Attempt under a `describeCheck` grant: a refusal as
 * `{ required: false, blocked, detail }`, `stale-run` before any roll when the live run is past
 * `expectedRevision`, nothing for a `check: 'none'` action or while the terms' check is off, else
 * the routed descriptor, at the action's difficulty with the circumstance's bonus, naming `actionId`.
 */
export async function describeIterativeAttemptCheck(
  engine,
  {
    actor,
    componentSourceActors,
    runId,
    actionId,
    materialChoices,
    preparationGrant,
    requestId,
    expectedRevision,
  }
) {
  await engine._consumeVersionedGrant(preparationGrant, {
    operation: 'describeCheck',
    actor,
    runId,
    expectedRevision: null,
    requestId,
  });
  const { run, stale } = describableRun(engine, actor, runId, expectedRevision);
  if (!run) {
    const detail = { currentRevision: stale };
    return { required: false, blocked: ITERATIVE_RUN_REFUSALS.staleRun, detail };
  }
  const inspected = await inspectIterativeAttempt(engine, {
    actor,
    componentSourceActors,
    run,
    actionId,
    materialChoices,
  });
  if (inspected.refusal) {
    const { reason, detail } = inspected.refusal;
    // `detail` holds the fields the prepared-check reply spreads, so the refusal's detail nests.
    return { required: false, blocked: reason, detail: { detail } };
  }
  const { action, library, state, step, stepIndex, selectedSet, tools } = inspected;
  if (action.check !== 'roll' || iterativeCheckOff(library.check)) return { required: false };
  const descriptor = await describeVersionedCheck(engine, {
    actor,
    componentSourceActors,
    recipe: difficultyRecipe(run, inspected),
    step,
    stepIndex,
    selectedSet,
    prepareTools: async () => tools,
    contributions: circumstanceCheckContributions(library, state),
  });
  return { ...descriptor, privateEvaluation: { ...descriptor.privateEvaluation, actionId } };
}
