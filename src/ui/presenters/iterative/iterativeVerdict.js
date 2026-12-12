/**
 * The verdict a step's end states: what the step left, the counter rule that chose it, and what
 * comes next. A redacted run names only "Step N", and no counter this viewer may not see is named.
 * Built from a workpiece projection, never from a raw reply, so the `hiddenCounterIds` filter
 * holds.
 */
import { evaluateCounterRule } from '../../../systems/iterative/counterRule.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { listText, thresholdText } from './iterativeRuleText.js';

const K = Object.freeze({
  succeeded: 'FABRICATE.App.Journal.Iterative.Verdict.Succeeded',
  succeededSet: 'FABRICATE.App.Journal.Iterative.Verdict.SucceededSet',
  failed: 'FABRICATE.App.Journal.Iterative.Verdict.Failed',
  failedSet: 'FABRICATE.App.Journal.Iterative.Verdict.FailedSet',
  reaches: 'FABRICATE.App.Journal.Iterative.Verdict.Reaches',
  next: 'FABRICATE.App.Journal.Iterative.Verdict.Next',
  nextCarries: 'FABRICATE.App.Journal.Iterative.Verdict.NextCarries',
  finished: 'FABRICATE.App.Journal.Iterative.Verdict.Finished',
  failedBefore: 'FABRICATE.App.Journal.Iterative.Verdict.FailedBefore',
  failedReached: 'FABRICATE.App.Journal.Iterative.Verdict.FailedReached',
  leaves: 'FABRICATE.App.Journal.Iterative.Verdict.Leaves',
  leavesNothing: 'FABRICATE.App.Journal.Iterative.Verdict.LeavesNothing',
  redactedNext: 'FABRICATE.App.Journal.Iterative.Verdict.RedactedNext',
  counter: 'FABRICATE.App.Journal.Iterative.Counter.Named',
  resting: 'FABRICATE.App.Journal.Iterative.Verdict.Resting',
  restingBare: 'FABRICATE.App.Journal.Iterative.Verdict.RestingBare',
  restReady: 'FABRICATE.App.Journal.Iterative.Verdict.RestReady',
  restReadyIn: 'FABRICATE.App.Journal.Iterative.Verdict.RestReadyIn',
  restNoSpeed: 'FABRICATE.App.Journal.Iterative.Verdict.RestNoSpeed',
  restNoSpeedGives: 'FABRICATE.App.Journal.Iterative.Verdict.RestNoSpeedGives',
  restDue: 'FABRICATE.App.Journal.Iterative.Verdict.RestDue',
  restOver: 'FABRICATE.App.Journal.Status.restOver',
});

const TONES = Object.freeze({
  success: { tone: 'success', icon: 'fas fa-flag-checkered' },
  failure: { tone: 'danger', icon: 'fas fa-heart-crack' },
});

const sentences = (...parts) => parts.filter(Boolean).join(' ');

/** When the rest ends; just the time left when the world has no calendar to name a moment. */
const readyText = ({ when, left, localize }) =>
  localize(when ? K.restReady : K.restReadyIn, { when, left });

/** "Shape 65, Integrity 7 and Heat 25" for the counters a verdict may name. */
export function namedCounters(counters, localize) {
  return listText(
    arrayOrEmpty(counters).map(({ label, value }) =>
      localize(K.counter, { counter: label, value })
    ),
    'all',
    localize
  );
}

function successDetail({ set, counters, carried, next, localize }) {
  const values = new Map(counters.map((row) => [row.counterId, row]));
  const chose = set?.rule && values.get(set.rule.counterId);
  const reaches =
    chose &&
    localize(K.reaches, {
      counter: chose.label,
      value: chose.value,
      set: set.name,
      threshold: thresholdText(set.rule.op, set.rule.value, localize),
    });
  if (!next) return sentences(reaches, localize(K.finished));
  const named = namedCounters(carried, localize);
  const onward = named
    ? localize(K.nextCarries, { index: next.index + 1, name: next.name, counters: named })
    : localize(K.next, { index: next.index + 1, name: next.name });
  return sentences(reaches, onward);
}

function failureDetail({ set, counters, failure, goal, localize }) {
  const facts = { counters: new Map(counters.map((row) => [row.counterId, row.value])) };
  const rule = arrayOrEmpty(failure).find((entry) => evaluateCounterRule(entry, facts));
  const broke = rule && counters.find((row) => row.counterId === rule.counterId);
  let why = null;
  if (broke && goal) {
    why = localize(K.failedBefore, {
      counter: broke.label,
      value: broke.value,
      goal: goal.label,
      n: goal.value,
    });
  } else if (broke) why = localize(K.failedReached, { counter: broke.label, value: broke.value });
  const left = set ? localize(K.leaves, { set: set.name }) : localize(K.leavesNothing);
  return sentences(why, left);
}

/**
 * `{ end, tone, icon, title, detail, yields }` for a step that ended in `end`. `set` is the
 * selected route `{ name, rule, yields }` or `null`, `counters` the final counters the viewer may
 * see, `carried` those the next step shows (default `counters`), `failure` the step's visible
 * failure rules, and `next` the following step `{ index, name }`.
 */
export function iterativeVerdict({
  end,
  step,
  redacted,
  set = null,
  counters = [],
  carried = counters,
  failure = [],
  goal = null,
  next = null,
  localize,
}) {
  const success = end === 'success';
  const named = !redacted && set?.name;
  // A redacted run never hands its set's name to the localizer, so no translation can show it.
  const data = named ? { step, set: set.name } : { step };
  const titleKeys = success ? [K.succeededSet, K.succeeded] : [K.failedSet, K.failed];
  const title = localize(named ? titleKeys[0] : titleKeys[1], data);
  let detail;
  if (redacted) detail = success ? localize(next ? K.redactedNext : K.finished) : '';
  else if (success) detail = successDetail({ set, counters, carried, next, localize });
  else detail = failureDetail({ set, counters, failure, goal, localize });
  return {
    end: success ? 'success' : 'failure',
    ...TONES[success ? 'success' : 'failure'],
    title,
    detail,
    yields: redacted ? [] : arrayOrEmpty(set?.yields),
  };
}

/**
 * The verdict of the step `iterative` describes, for a `stepEnd` (`{ kind, resultGroupId }`) whose
 * final `counters` the caller derived from that projection's own `hiddenCounterIds`-filtered
 * counters; the next step carries only the ones its stage lists in `carriedIds`.
 */
export function iterativeStepEndVerdict(iterative, { stepEnd, counters }, localize) {
  const focus = iterative.focusStepIndex;
  const stages = arrayOrEmpty(iterative.progress?.stages);
  const route = arrayOrEmpty(iterative.routes?.rows).find(
    (entry) => entry.id === stepEnd?.resultGroupId
  );
  const next = stepEnd?.kind === 'success' ? stages[focus + 1] : null;
  const carriedIds = new Set(arrayOrEmpty(next?.carriedIds));
  return iterativeVerdict({
    end: stepEnd?.kind,
    step: stages[focus]?.name ?? '',
    redacted: iterative.redacted === true,
    set: route ?? null,
    counters,
    carried: counters.filter((row) => carriedIds.has(row.counterId)),
    failure: stages[focus]?.failure,
    goal: iterative.goal,
    next: next ? { index: focus + 1, name: next.name } : null,
    localize,
  });
}

/**
 * The verdict of a step resting after its goal, `end` `resting` or, once `due`, `restDue`: what
 * the step reached and the rest's name as authored, then its description, when it is ready (`when`,
 * in `left` of game time) and what it will give. `rest` is the run's pending rest, `goal` the
 * counter the step works toward (`null` for a redacted run, which names only `step`).
 */
export function iterativeRestVerdict({ rest, goal, step, due, when, left, localize }) {
  const icon = 'fas fa-hourglass-half';
  if (due) {
    return {
      end: 'restDue',
      tone: 'info',
      icon,
      title: localize(K.restOver, { label: rest.label }),
      detail: localize(K.restDue),
      yields: [],
    };
  }
  const title = goal
    ? localize(K.resting, { counter: goal.label, n: goal.value, label: rest.label })
    : localize(K.restingBare, { step, label: rest.label });
  const speed = rest.set
    ? localize(K.restNoSpeedGives, { set: rest.set })
    : localize(K.restNoSpeed);
  return {
    end: 'resting',
    tone: 'info',
    icon,
    title,
    detail: sentences(rest.description, readyText({ when, left, localize }), speed),
    yields: [],
  };
}
