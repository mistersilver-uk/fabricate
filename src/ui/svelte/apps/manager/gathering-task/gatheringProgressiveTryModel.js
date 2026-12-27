/**
 * What a Progressive task's try-out roll shows, as the engine answered it: the award steps in the
 * order the total is spent down them, each with its component, its DC and the total that reaches
 * it, and after a roll the state the engine's own award report gives it, with what each of its
 * component's complications does. A step's state and its complications come from the attempt's
 * `resolutionMeta` read through the shared complication planner, never from the total here; the
 * thresholds come from the shared `progressiveStageThresholds`, the one the award loop is pinned
 * against. Pure; every string comes through the injected `text(key, fallback, data)`.
 */
import { readAwardRule } from '../../../../../systems/gatheringProgressiveStages.js';
import { planComplications } from '../../../../../utils/complicationPlan.js';
import { progressiveStageThresholds } from '../../../../../utils/progressiveStageThresholds.js';

import { resultWords } from './gatheringResultWords.js';
import { tryCheck, tryTotal } from './gatheringTaskTryModel.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const asArray = (value) => (Array.isArray(value) ? value : []);

/** The engine's buckets as the ladder names them; an event-failed attempt's covered steps only
 * read as reached, since nothing was granted. */
const STATES = Object.freeze({
  full: 'granted',
  partial: 'partial',
  met: 'skipped',
  halted: 'notReached',
  unreached: 'notReached',
});
const COVERED = new Set(['full', 'partial', 'met']);

/** The task's award steps: the first success set's results, in authored order. */
function stepResults(task) {
  const set = asArray(task?.resultGroups).find((group) => group && group.role !== 'failure');
  return asArray(set?.results).filter(Boolean);
}

/** A step's cost: its component's difficulty, as the engine reads it, or null with none. */
function costOf(result, components) {
  const id = result?.componentId ?? result?.systemItemId;
  const component = asArray(components).find((entry) => entry?.id === id);
  const difficulty = Number(component?.difficulty);
  return Number.isFinite(difficulty) ? difficulty : null;
}

/**
 * The task's award steps before a roll, in spent order: `{ id, componentId, name, img, dc,
 * threshold, complications }`, where `dc` is null for a component with no difficulty and
 * `threshold`, the least total that reaches the step under the system's award mode, null for a
 * step no total reaches. `complications` are the component's gathering ones. With `text`, a
 * step's name carries its amount, such as `2 × Bitterbark`.
 */
export function progressiveSteps({ task, system, components = [], text = null }) {
  const results = stepResults(task);
  const { awardMode } = readAwardRule(system?.gatheringCraftingCheck?.progressive);
  const thresholds = progressiveStageThresholds({
    results,
    costFor: (result) => costOf(result, components),
    awardMode,
  });
  return results.map((result, index) => {
    const id = result.componentId ?? result.systemItemId ?? '';
    const component = asArray(components).find((entry) => entry?.id === id);
    return {
      id: result.id ?? `step:${index}`,
      componentId: id,
      // With `text`, the step's amount too, worded as every rail words a result.
      name:
        (text && resultWords(result, { components, text })) || component?.name || result.name || id,
      img: component?.img || '',
      dc: costOf(result, components),
      threshold: thresholds[index],
      complications: asArray(component?.complications).filter(
        (entry) => entry?.id && entry.activities?.gathering === true
      ),
    };
  });
}

/** The sentence that says how the total is spent, read from the system's award card. */
export function progressiveAwardNote(system, text) {
  const { awardMode, awardStages } = readAwardRule(system?.gatheringCraftingCheck?.progressive);
  if (awardMode === 'partial') {
    return text(
      `${KEY}ProgressiveAwardPartial`,
      'The total is spent down the steps in order, every step it covers is granted, and the step it runs out on is granted too.'
    );
  }
  if (awardStages === 'highest') {
    return text(
      `${KEY}ProgressiveAwardHighest`,
      'The total is spent down the steps in order, and only the last step it covers is granted.'
    );
  }
  return text(
    `${KEY}ProgressiveAwardAll`,
    'The total is spent down the steps in order, and every step it covers is granted.'
  );
}

/** Why no attempt of the task can award anything before a roll, or '': no step, or a step whose
 * component has no usable DC, which the engine refuses. */
export function progressiveBlocked(steps, text) {
  if (steps.length === 0) {
    return text(
      `${KEY}ProgressiveNoSteps`,
      'This task has no award step, so an attempt awards nothing. Add one to roll it.'
    );
  }
  const unusable = steps.find((step) => step.threshold === null);
  if (!unusable) return '';
  return text(
    `${KEY}ProgressiveNoDc`,
    '{name} has no DC of 1 or more, so a player’s attempt is refused. Set its DC on the component.',
    { name: unusable.name }
  );
}

/** The award report the engine published, as the complication planner reads it. */
function awardOf(meta) {
  return {
    awarded: asArray(meta.awardedResultIds),
    remaining: Number(meta.remaining ?? 0),
    partialResult: meta.partialResultId ?? null,
    haltedResult: meta.haltedResultId ?? null,
    skippedResults: asArray(meta.skippedResultIds),
    metResults: asArray(meta.metResultIds),
  };
}

/** Each complication's state on this roll: `fires`, `undecided` where its own dice decide when an
 * attempt commits, which the sandbox never rolls, or `clear`. */
function complicationStates(step, firings) {
  return step.complications.map((complication) => {
    const firing = firings.find(
      (entry) => entry.resultId === step.id && entry.complicationId === complication.id
    );
    let state = 'clear';
    if (firing) state = firing.needsDice ? 'undecided' : 'fires';
    return { id: complication.id, name: complication.name || complication.id, state };
  });
}

/** The engine's plan for this attempt, `{ stages, firings }`, as its commit would plan it. */
function attemptPlan({ steps, meta, system, result, fires }) {
  const triggers = asArray(system?.gatheringCraftingCheck?.progressive?.checkBreakage?.triggers);
  const plan = planComplications({
    activity: 'gathering',
    stages: steps.map((step) => ({
      resultId: step.id,
      componentId: step.componentId || null,
      complications: step.complications,
    })),
    award: awardOf(meta),
    matchedTriggerIds: asArray(result?.firedIds),
    checkTriggerIds: triggers.map((trigger) => trigger?.id).filter(Boolean),
  });
  return { stages: plan.stages, firings: fires ? plan.firings : [] };
}

const chip = (state, key, fallback, tone, text) => ({
  label: text(`${KEY}${key}`, fallback),
  tone,
  state,
});

/** The steps with this attempt's states: from the engine's buckets, every covered step reading
 * `reached` where an event failed the attempt. */
function rolledSteps(steps, plan, voided) {
  return steps.map((step, index) => {
    const bucket = plan.stages[index]?.bucket;
    let state = STATES[bucket] ?? null;
    if (voided) state = COVERED.has(bucket) ? 'reached' : 'notReached';
    return {
      ...step,
      state,
      complications: complicationStates(step, voided ? [] : plan.firings),
    };
  });
}

/**
 * The rail's reading of a held Progressive attempt, or null before a roll or with no total:
 * `{ chip, steps, total, cut, granted, note, diceNote, summary, reached }`. `chip.state` is one of `granted`,
 * `nothing`, `failed` and `refused`; each step carries `state` (`granted`, `partial`, `skipped`,
 * `notReached`, or `reached` on an event-failed attempt; null on a refused one) and its
 * complications' states; `total` is the total the cut is drawn at, null on a refused attempt; `cut` is the index of the first step the total did not cover.
 * `complicationsOn` is whether the system's rules fire component complications at all.
 */
export function progressiveTryReading({
  task,
  system,
  result,
  components = [],
  complicationsOn = true,
  text,
}) {
  const check = tryCheck(result);
  const total = tryTotal(result);
  if (!check || total === null || result?.refusal === 'start') return null;
  const base = progressiveSteps({ task, system, components, text });
  const meta = result?.outcome?.checkResult?.resolutionMeta;
  if (result?.refusal || !meta) {
    const blocked = progressiveBlocked(base, text);
    return {
      chip: chip('refused', 'Refused', 'Refused', 'danger', text),
      steps: base.map((step) => ({ ...step, state: null, complications: [] })),
      total: null,
      cut: -1,
      granted: 0,
      diceNote: '',
      note: blocked || String(result?.message ?? ''),
      summary: blocked || String(result?.message ?? ''),
      reached: null,
    };
  }
  const voided = meta.voidedBy === 'event';
  const plan = attemptPlan({ steps: base, meta, system, result, fires: complicationsOn });
  const steps = rolledSteps(base, plan, voided);
  const granted = steps.filter((step) => step.state === 'granted' || step.state === 'partial');
  const cut = steps.findIndex((step) => step.state === 'notReached');
  let head;
  let note;
  if (voided) {
    head = chip('failed', 'Failed', 'Failed', 'danger', text);
    note = text(`${KEY}ProgressiveVoided`, 'An event failed the attempt, so nothing was granted.');
  } else {
    head =
      granted.length > 0
        ? chip('granted', 'Granted', 'Granted', 'positive', text)
        : chip('nothing', 'Nothing', 'Nothing', 'neutral', text);
    note = text(`${KEY}ProgressiveGrantedCount`, '{granted} of {steps} steps granted.', {
      granted: granted.length,
      steps: steps.length,
    });
  }
  const undecided = steps.some((step) => step.complications.some((c) => c.state === 'undecided'));
  return {
    chip: head,
    steps,
    total,
    cut: cut === -1 ? steps.length : cut,
    granted: granted.length,
    note,
    diceNote: undecided
      ? text(
          `${KEY}ProgressiveDiceNote`,
          'A complication with its own dice is decided when a real attempt commits; none are rolled here.'
        )
      : '',
    summary: note,
    reached: null,
  };
}
