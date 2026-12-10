/**
 * The words of a step's Post-goal Rest, shared by the recipe Preview and the Journal: its duration
 * as authored ("1 day 18 hours"), its name as authored (never lowercased) and the readings of the
 * authored rest and of the rest a step is pending. Pure: `localize` is injected.
 */
import {
  authoredStepGroups,
  normalizeStepIterative,
  REST_TIME_UNITS,
} from '../../../models/iterativeStepConfig.js';

const K = Object.freeze({
  resting: 'FABRICATE.App.Journal.Status.resting',
  value: 'FABRICATE.App.Journal.Iterative.Step.RestValue',
  restHint: 'FABRICATE.App.Journal.Iterative.Workpiece.RestHint',
  restOver: 'FABRICATE.App.Journal.Status.restOver',
  restingUntil: 'FABRICATE.App.Journal.Iterative.Card.Resting',
});

/** `one` for a count of exactly 1, else `many`. */
export const plural = (count, one, many) => (count === 1 ? one : many);

/** Each rest unit's singular and plural words, keyed as `REST_TIME_UNITS` names them. */
const REST_UNITS = Object.freeze({
  years: [
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestYearOne',
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestYearMany',
  ],
  months: [
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestMonthOne',
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestMonthMany',
  ],
  days: [
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestDayOne',
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestDayMany',
  ],
  hours: [
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestHourOne',
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestHourMany',
  ],
  minutes: [
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestMinuteOne',
    'FABRICATE.Admin.Manager.Recipe.Iterative.Preview.RestMinuteMany',
  ],
});

/** "1 day 18 hours" over a rest's non-zero units, largest first. */
export function restDuration(time, localize) {
  return REST_TIME_UNITS.filter((unit) => time[unit] > 0)
    .map((unit) => {
      const [one, many] = REST_UNITS[unit];
      return time[unit] === 1 ? localize(one) : localize(many, { count: time[unit] });
    })
    .join(' ');
}

/** The rest's own name, or "Resting" when it has none. */
export const restLabel = (rest, localize) => rest?.label || localize(K.resting);

/** `{ label, duration }` of a step config's rest, else `null`; `step` is the raw step `iterative`. */
export function authoredRest(step, localize) {
  const rest = normalizeStepIterative(step)?.rest;
  if (!rest) return null;
  return { label: restLabel(rest, localize), duration: restDuration(rest.time, localize) };
}

/** "1 day (Tempering)", the Then rests fact's value. */
export const restFactText = (rest, localize) => localize(K.value, rest);

/**
 * The rest the focus step is pending, `{ readyAt, label, description, duration, set }`, or `null`;
 * `pending` is the run's pending rest. A viewer the recipe is hidden from reads no description and no set.
 */
export function pendingRest({ pending, focusStepIndex, step, recipeLike, redacted, localize }) {
  if (!pending || pending.stepIndex !== focusStepIndex) return null;
  const authored = normalizeStepIterative(step)?.rest;
  const group = authoredStepGroups(recipeLike, focusStepIndex).find(
    (entry) => entry?.id === pending.terminal.resultGroupId
  );
  return {
    readyAt: pending.readyAt,
    label: restLabel(authored, localize),
    description: redacted ? '' : (authored?.description ?? ''),
    duration: authored ? restDuration(authored.time, localize) : '',
    set: redacted ? '' : (group?.name ?? ''),
  };
}

/**
 * The focus step's rest: the one it is `rest`ing now, and the `restHint` a worked step carries
 * when its goal ends in a rest, "When Heat reaches 60, the piece rests 1 day (Tempering) ...".
 */
export function restFields({
  pending,
  focusStepIndex,
  step,
  recipeLike,
  redacted,
  localize,
  goal,
  ended,
}) {
  const rest = pendingRest({ pending, focusStepIndex, step, recipeLike, redacted, localize });
  const ahead = ended || redacted || !goal ? null : authoredRest(step, localize);
  const restHint = ahead
    ? localize(K.restHint, { counter: goal.label, n: goal.value, ...ahead })
    : '';
  return { rest, restHint };
}

/** Whether a pending `rest` is due at world time `now`; a `now` that is not finite never is. */
export const restDue = (rest, now) => Number.isFinite(now) && now >= rest.readyAt;

/**
 * The journal's one reading of a pending `rest` at world time `now`, `{ label, readyAt, due, when,
 * note }`, or `null` for none. `whenOf(at)` words a moment; it is asked for `readyAt` even once the
 * rest is due, so `when` is always the worded ready moment. The label is read as authored.
 */
export function restReading(rest, { now, whenOf = () => '', localize }) {
  if (!rest) return null;
  const { label, readyAt } = rest;
  const due = restDue(rest, now);
  const when = whenOf(readyAt);
  const note = due ? localize(K.restOver, { label }) : localize(K.restingUntil, { label, when });
  return { label, readyAt, due, when, note };
}
