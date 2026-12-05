/**
 * The run's progress bar: one stage per step, each step's rules and counters filtered for the viewer,
 * its started-with and ended-with counters, and the focus step's goal progress. Pure: `track` carries
 * the run, its views and the viewer's readers.
 */
import { authoredStepGroups } from '../../../models/iterativeStepConfig.js';
import { readIterativeStepState } from '../../../systems/iterative/iterativeStepState.js';
import { stateFacts } from '../../../systems/iterative/stepTerms.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { authoredRest } from './iterativeRest.js';
import { listText, ruleText } from './iterativeRuleText.js';
import { startPartsText } from './iterativeStartParts.js';
import { namedCounters } from './iterativeVerdict.js';

const K = Object.freeze({
  stepName: 'FABRICATE.App.Journal.Iterative.Step.Name',
  startFormula: 'FABRICATE.App.Journal.Iterative.Meta.StartFormula',
  startHeld: 'FABRICATE.App.Journal.Iterative.Meta.StartHeld',
  startFormulaHeld: 'FABRICATE.App.Journal.Iterative.Meta.StartFormulaHeld',
  startParts: 'FABRICATE.App.Journal.Iterative.Meta.StartParts',
  counter: 'FABRICATE.App.Journal.Iterative.Counter.Named',
  progressNote: 'FABRICATE.App.Journal.Iterative.Progress.Note',
  progressNoteSingle: 'FABRICATE.App.Journal.Iterative.Progress.NoteSingle',
});

/** What a step's success routes would give: each routed group's results, named for the viewer. */
function producedYields(groups, mapResult) {
  const routed = groups.filter((group) =>
    arrayOrEmpty(group?.producedWhen).some((line) => line?.end === 'success')
  );
  return {
    groups: routed.length,
    items: routed.flatMap((group) =>
      arrayOrEmpty(group.results).map((result, index) => ({
        id: `${group.id}-${index}`,
        ...mapResult(result),
      }))
    ),
  };
}

const stepState = (run, index) => {
  const read = readIterativeStepState(run?.steps?.[index]?.iterative);
  return read?.supported ? read.state : null;
};

/** A started row's key: its formula and hold, read only when no contribution moved it. */
function startKey(row) {
  const formula = row.formulaValue != null;
  if (formula && row.clamped) return K.startFormulaHeld;
  if (formula) return K.startFormula;
  return row.clamped ? K.startHeld : K.counter;
}

/**
 * "Shape 0, Heat 64 (Iron bar +4), Integrity 12 (formula 14, held at 12)", the hidden rows left out,
 * so a contribution to a hidden counter is never read. `names` names the consumed components.
 */
export function startedWithRows(state, { labels, names = new Map(), localize }) {
  return arrayOrEmpty(state?.startedWith)
    .filter((row) => labels.counter(row?.counterId))
    .map((row) => {
      const counter = labels.counter(row.counterId);
      const parts = startPartsText(row, { names, localize });
      const reading = parts
        ? localize(K.startParts, { counter, value: row.value, parts })
        : localize(startKey(row), { counter, value: row.value, formula: row.formulaValue });
      const shown = { counterId: row.counterId, label: counter, value: row.value };
      return { ...shown, text: reading, parts: Boolean(parts) };
    });
}

export function namedRows(state, labels) {
  return arrayOrEmpty(state?.counters)
    .filter((row) => labels.counter(row?.counterId))
    .map((row) => ({
      counterId: row.counterId,
      label: labels.counter(row.counterId),
      value: Number(row.value),
    }));
}

function stageStatus(runStep, state) {
  if (state?.terminal?.kind === 'success' || runStep?.status === 'succeeded') return 'succeeded';
  if (state?.terminal?.kind === 'failure' || runStep?.status === 'failed') return 'failed';
  return state ? 'inProgress' : 'pending';
}

/** One step's bar and frozen-card facts, its rules and counters filtered for the viewer. */
export function stageOf(index, track) {
  const { run, views, recipeLike, localize, redacted, live } = track;
  const runStep = arrayOrEmpty(run.steps)[index];
  const state = stepState(run, index);
  const labels = track.labelsOf(index);
  const step = views[index]?.iterative ?? null;
  const visibleRules = (rules) =>
    arrayOrEmpty(rules).filter((rule) => ruleText(rule, labels, localize));
  const success = live ? visibleRules(step?.success) : [];
  const failure = live ? visibleRules(step?.failure) : [];
  const groupId = state?.terminal?.resultGroupId ?? null;
  const set = authoredStepGroups(recipeLike, index).find((group) => group?.id === groupId);
  const carried =
    live && index === track.focusStepIndex + 1 ? namedRows(track.focusState, labels) : [];
  return {
    index,
    name: redacted
      ? localize(K.stepName, { index: index + 1 })
      : runStep?.stepName || recipeLike?.steps?.[index]?.name || '',
    status: stageStatus(runStep, state),
    sessions: Number(state?.sessionCount ?? 0),
    success,
    failure,
    doneWhen: listText(
      success.map((rule) => ruleText(rule, labels, localize)),
      'all',
      localize
    ),
    failsWhen: listText(
      failure.map((rule) => ruleText(rule, labels, localize)),
      'any',
      localize
    ),
    check: live ? (track.checkLabel ?? null) : null,
    ...(live && track.checkName && { checkName: track.checkName }),
    set: !redacted && live && set ? (set.name ?? null) : null,
    produces:
      !redacted && live
        ? producedYields(authoredStepGroups(recipeLike, index), track.mapResult)
        : { groups: 0, items: [] },
    startsWith: state
      ? namedCounters(
          startedWithRows(state, { labels, names: track.namesOf(index), localize }),
          localize
        )
      : '',
    endedWith: state?.terminal ? namedCounters(namedRows(state, labels), localize) : '',
    carriedWith: namedCounters(carried, localize),
    carriedIds: carried.map((row) => row.counterId),
    rest: !redacted && live ? authoredRest(step, localize) : null,
  };
}

/** `{ stages, current, percent, note }` for `RunProgress`: one bar per step, the focus step's goal. */
export function progressOf(track, { goal, state, ended }) {
  const stages = arrayOrEmpty(track.run.steps).map((_, index) => stageOf(index, track));
  const focus = track.focusStepIndex;
  const value = goal ? Number(stateFacts(state).counters.get(goal.counterId)) : null;
  const percent =
    goal && Number.isFinite(value) && goal.value > 0
      ? Math.min(100, Math.max(0, (value / goal.value) * 100))
      : 0;
  let note = '';
  if (goal && !ended && Number.isFinite(value)) {
    const data = { index: focus + 1, counter: goal.label, value, n: goal.value };
    note = track.localize(stages.length > 1 ? K.progressNote : K.progressNoteSingle, data);
  }
  return { stages, current: focus, percent: ended ? 0 : percent, note };
}
