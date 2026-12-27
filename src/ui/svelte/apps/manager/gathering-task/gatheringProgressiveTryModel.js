/**
 * What a Progressive task's try-out roll shows, as the engine answered it: the award steps in the
 * order the total is spent down them, each with its component, its DC and the total that reaches
 * it, and after a roll the state the engine's own award report gives it, with what each of its
 * component's complications does. A step's state and its complications come from the attempt's
 * `resolutionMeta` read through the shared complication planner, never from the total here; the
 * thresholds come from the shared `progressiveStageThresholds`, the one the award loop is pinned
 * against. A complication's trigger is the sentence the component's editor reads, through the
 * shared `complicationSummary`. Pure; every string comes through the injected
 * `text(key, fallback, data)`.
 */
import { readAwardRule } from '../../../../../systems/gatheringProgressiveStages.js';
import { planComplications } from '../../../../../utils/complicationPlan.js';
import { parseDiceGroups } from '../../../../../utils/craftingCheckExpression.js';
import { progressiveStageThresholds } from '../../../../../utils/progressiveStageThresholds.js';
import { complicationSummary } from '../../../../model/complicationSummary.js';
import { checkTriggerOptions } from '../checks/checkTriggerSummary.js';
import { complicationMacroNames, complicationTriggerLabels } from '../complicationVocabularies.js';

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
 * Each gathering complication's trigger sentence, as the component's editor words it: the
 * system's macros and its Progressive gathering check's triggers named, the sentence's clauses
 * through `text`. Without `text`, no sentence.
 */
function triggerSentences(system, text) {
  if (!text) return () => '';
  const block = system?.gatheringCraftingCheck?.progressive;
  const phrase = (fragment) =>
    text(
      fragment.key,
      fragment.fallback,
      Object.fromEntries(
        Object.entries(fragment.data ?? {}).map(([key, entry]) => [
          key,
          entry && typeof entry === 'object' ? text(entry.key, entry.fallback) : entry,
        ])
      )
    );
  const options = checkTriggerOptions('gathering', block, {
    diceGroups: parseDiceGroups(block?.rollFormula || ''),
    phrase,
  });
  const triggers = complicationTriggerLabels(options, 'gathering');
  const macros = complicationMacroNames(system?.availableScriptMacros);
  return (complication) =>
    complicationSummary(complication, {
      translate: text,
      macroName: macros.get(complication?.macroUuid) || '',
      triggerName: triggers.get(complication?.when?.checkTrigger) || '',
    });
}

/**
 * The task's award steps before a roll, in spent order: `{ id, componentId, name, img, dc,
 * threshold, complications }`, where `dc` is null for a component with no difficulty and
 * `threshold`, the least total that reaches the step under the system's award mode, null for a
 * step no total reaches. `complications` are the component's gathering ones, each
 * `{ id, name, trigger, when, … }` with its trigger sentence. With `text`, a step's name carries
 * its amount, such as `2 × Bitterbark`.
 */
export function progressiveSteps({ task, system, components = [], text = null }) {
  const results = stepResults(task);
  const { awardMode } = readAwardRule(system?.gatheringCraftingCheck?.progressive);
  const thresholds = progressiveStageThresholds({
    results,
    costFor: (result) => costOf(result, components),
    awardMode,
  });
  const sentence = triggerSentences(system, text);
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
      complications: asArray(component?.complications)
        .filter((entry) => entry?.id && entry.activities?.gathering === true)
        .map((entry) => ({ ...entry, trigger: sentence(entry) })),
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

/**
 * The one note a ladder whose steps hold complications carries while the gathering rules switch
 * component complications off, so none reads a state; else ''.
 */
export function progressiveComplicationsOff(steps, complicationsOn, text) {
  if (complicationsOn || steps.every((step) => step.complications.length === 0)) return '';
  return text(
    `${KEY}ProgressiveComplicationsOff`,
    'Component complications are off in the gathering rules, so none of these fires.'
  );
}

/** Why no attempt of the task can award anything before a roll, or '': no step, or a step whose
 * component has no usable DC, which the engine refuses. */
export function progressiveBlocked(steps, text) {
  if (steps.length === 0) {
    return text(
      `${KEY}ProgressiveNoSteps`,
      'This task has no award step yet, so it can’t be saved or attempted. Add one to roll it.'
    );
  }
  const unusable = steps.find((step) => step.threshold === null);
  if (!unusable) return '';
  return text(
    `${KEY}ProgressiveNoDc`,
    'Set a DC of 1 or more on {name}: without one, Save is blocked and a player’s attempt is refused.',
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
 * attempt commits, which the sandbox never rolls, or `clear`; null for every one while the rules
 * switch complications off, since none is evaluated. */
function complicationStates(step, firings) {
  return step.complications.map((complication) => {
    let state = null;
    if (firings) {
      const firing = firings.find(
        (entry) => entry.resultId === step.id && entry.complicationId === complication.id
      );
      state = 'clear';
      if (firing) state = firing.needsDice ? 'undecided' : 'fires';
    }
    return {
      id: complication.id,
      name: complication.name || complication.id,
      trigger: complication.trigger ?? '',
      state,
    };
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
  return { stages: plan.stages, firings: fires ? plan.firings : null };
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
      complications: complicationStates(step, voided && plan.firings ? [] : plan.firings),
    };
  });
}

/** What the attempt's states come to: how many steps are granted and partial, the count note. */
function countNote(steps, text) {
  const granted = steps.filter((step) => step.state === 'granted').length;
  const partial = steps.filter((step) => step.state === 'partial').length;
  if (partial === 0) {
    return text(`${KEY}ProgressiveGrantedCount`, '{granted} of {steps} steps granted.', {
      granted,
      steps: steps.length,
    });
  }
  return text(
    `${KEY}ProgressiveGrantedPartialCount`,
    '{granted} granted and {partial} partial, of {steps} steps.',
    { granted, partial, steps: steps.length }
  );
}

/** Where the total ran out, by rank and name: on the step it paid part of, before the first step
 * it did not cover, or nowhere. */
function stopSentence(steps, cut, text) {
  const partial = steps.findIndex((step) => step.state === 'partial');
  const at = partial === -1 ? cut : partial;
  if (at >= steps.length)
    return text(`${KEY}ProgressiveCoveredAll`, 'The total covered every step.');
  const data = { rank: at + 1, name: steps[at].name };
  return partial === -1
    ? text(`${KEY}ProgressiveStoppedBefore`, 'Stopped before step {rank}, {name}.', data)
    : text(`${KEY}ProgressiveRanOutOn`, 'The total ran out on step {rank}, {name}.', data);
}

/** What the live region adds to the note: where the total stopped, and what its complications
 * do. */
function spokenFacts(steps, cut, text) {
  const facts = [stopSentence(steps, cut, text)];
  const states = steps.flatMap((step) => step.complications.map((entry) => entry.state));
  if (states.some(Boolean)) {
    facts.push(
      text(
        `${KEY}ProgressiveComplicationCount`,
        'Complications that fire: {fires}; undecided: {undecided}.',
        {
          fires: states.filter((state) => state === 'fires').length,
          undecided: states.filter((state) => state === 'undecided').length,
        }
      )
    );
  }
  return facts;
}

/**
 * The rail's reading of a held Progressive attempt, or null before a roll, with no total or
 * without the engine's award report, which a sandbox answer with a total always carries (a step
 * no total can spend is refused at start, with no roll): `{ chip, steps, total, cut, granted,
 * partial, note, diceNote, summary, reached }`. `chip.state` is `granted`, `nothing` or `failed`;
 * each step carries `state` (`granted`, `partial`, `skipped`, `notReached`, or `reached` on an
 * event-failed attempt) and its complications' states; `cut` is the index of the first step the
 * total did not cover. `note` is the visible count, and `summary` the live region's sentence: the
 * same note, then where the total stopped and how many complications fire and are undecided.
 * `complicationsOn` is whether the system's rules fire component complications at all; off, no
 * complication reads a state.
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
  const meta = result?.outcome?.checkResult?.resolutionMeta;
  if (!check || total === null || result?.refusal || !meta) return null;
  const base = progressiveSteps({ task, system, components, text });
  const voided = meta.voidedBy === 'event';
  const plan = attemptPlan({ steps: base, meta, system, result, fires: complicationsOn });
  const steps = rolledSteps(base, plan, voided);
  const granted = steps.filter((step) => step.state === 'granted').length;
  const partial = steps.filter((step) => step.state === 'partial').length;
  const found = steps.findIndex((step) => step.state === 'notReached');
  const cut = found === -1 ? steps.length : found;
  let head;
  let note;
  let spoken = [];
  if (voided) {
    head = chip('failed', 'Failed', 'Failed', 'danger', text);
    note = text(`${KEY}ProgressiveVoided`, 'An event failed the attempt, so nothing was granted.');
  } else {
    head =
      granted + partial > 0
        ? chip('granted', 'Granted', 'Granted', 'positive', text)
        : chip('nothing', 'Nothing', 'Nothing', 'neutral', text);
    note = countNote(steps, text);
    spoken = spokenFacts(steps, cut, text);
  }
  const undecided = steps.some((step) => step.complications.some((c) => c.state === 'undecided'));
  return {
    chip: head,
    steps,
    total,
    cut,
    granted,
    partial,
    note,
    diceNote: undecided
      ? text(
          `${KEY}ProgressiveDiceNote`,
          'A complication with its own dice is decided when a real attempt commits; none are rolled here.'
        )
      : '',
    summary: [note, ...spoken].join(' '),
    reached: null,
  };
}
