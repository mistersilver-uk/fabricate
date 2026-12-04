/**
 * What a player reads of the Circumstance a workpiece's session is worked in (issue 3090, D-5): the
 * banner's state, its badge in the circumstance's tint, its description and what follows. Ended and
 * resting steps carry their state on the badge, never a kicker, so an authored rest name is shown as
 * authored. Pure: `localize` is injected.
 */
import {
  allowedCircumstanceIds,
  circumstancesOn,
  currentCircumstance,
} from '../../../systems/iterative/circumstanceAdvance.js';
import { arrayOrEmpty, isPlainObject } from '../../../utils/scalars.js';

import { thresholdText } from './iterativeRuleText.js';

const K = Object.freeze({
  kicker: 'FABRICATE.App.Journal.Iterative.Circumstance.Kicker',
  follows: 'FABRICATE.App.Journal.Iterative.Circumstance.Then',
  thenOn: 'FABRICATE.App.Journal.Iterative.Circumstance.ThenOn',
  thenOnRange: 'FABRICATE.App.Journal.Iterative.Circumstance.ThenOnRange',
  range: 'FABRICATE.App.Journal.Iterative.Circumstance.Range',
  rolled: 'FABRICATE.App.Journal.Iterative.Circumstance.Rolled',
  endedNote: 'FABRICATE.App.Journal.Iterative.Circumstance.EndedNote',
  restingNote: 'FABRICATE.App.Journal.Iterative.Circumstance.RestingNote',
  ended: 'FABRICATE.App.Journal.Iterative.Card.Ended',
});

const FOLLOW_ICON = 'fas fa-forward';

/** The note under each unworked state's badge; a passed rest's badge says all there is. */
const NOTES = Object.freeze({ ended: K.endedNote, resting: K.restingNote });

/** "31–60", "31 or more" or "60 or less"; `''` for no range or the whole of 1–100. */
function rangeText(range, localize) {
  const min = range?.min ?? null;
  const max = range?.max ?? null;
  if ((min === null && max === null) || (min === 1 && max === 100)) return '';
  if (max === null) return thresholdText('>=', min, localize);
  if (min === null) return thresholdText('<=', max, localize);
  return localize(K.range, { min, max });
}

/** "Then Normal", "Then Poor on 1d100 31–60", or "Next is rolled". */
function followText(follow, localize) {
  if (follow?.kind === 'always') return localize(K.follows, { label: follow.label });
  if (follow?.kind !== 'rolled') return localize(K.rolled);
  const range = rangeText(follow.range, localize);
  const data = { label: follow.label, roll: follow.roll, range };
  return localize(range ? K.thenOnRange : K.thenOn, data);
}

/** `working`, `ended`, `resting` or `due`; `null` when a worked step names no circumstance. */
function bannerState(view, rest) {
  if (rest) return rest.due ? 'due' : 'resting';
  if (view.circumstance.ended) return 'ended';
  return view.circumstance.current ? 'working' : null;
}

/**
 * The banner's `InfoStrip` reading for a workpiece view, `{ state, id, next, label, ariaLabel, badge,
 * note, facts }`, or `null` while its run's circumstances are off or none is listed. `rest` is the
 * journal's `restReading` of the view's pending rest, or `null`.
 */
export function circumstanceBanner(view, rest, localize) {
  if (!view?.circumstance) return null;
  const state = bannerState(view, rest);
  if (!state) return null;
  const current = view.circumstance.current;
  const base = { state, id: current?.id ?? null, next: null, facts: [] };
  if (state === 'working') {
    const follow = view.circumstance.follow;
    return {
      ...base,
      next: follow.kind,
      label: localize(K.kicker),
      ariaLabel: '',
      badge: { label: current.label, tone: '', tint: current.tint ?? '' },
      note: current.description,
      facts: [{ icon: FOLLOW_ICON, value: followText(follow, localize) }],
    };
  }
  const badge =
    state === 'ended'
      ? { label: localize(K.ended), tone: 'neutral' }
      : { label: rest.note, tone: 'info' };
  return {
    ...base,
    label: '',
    ariaLabel: localize(K.kicker),
    badge,
    note: NOTES[state] ? localize(NOTES[state]) : '',
  };
}

/** What follows `current` on this step: always or on a roll, or the roll when the step skips it. */
function followOf(current, stepTerms) {
  const next = current.next;
  if (!isPlainObject(next) || !allowedCircumstanceIds(stepTerms).includes(next.circumstanceId)) {
    return { kind: 'roll' };
  }
  const label = currentCircumstance(stepTerms, next.circumstanceId)?.label || next.circumstanceId;
  if (next.always !== false) return { kind: 'always', label };
  return { kind: 'rolled', label, roll: next.roll, range: next.range };
}

/**
 * The banner's view of the focus step, `{ ended, current, follow }`, or `null` while the run's
 * circumstances are off or none is listed; `current` is `null` when the state names none.
 */
export function circumstanceOf(stepTerms, state, ended) {
  if (
    !state ||
    !circumstancesOn(stepTerms) ||
    arrayOrEmpty(stepTerms.circumstances.list).length === 0
  ) {
    return null;
  }
  const entry = currentCircumstance(stepTerms, state.circumstanceId);
  const current = entry && {
    id: entry.id,
    label: entry.label || entry.id,
    tint: entry.tint ?? null,
    description: typeof entry.description === 'string' ? entry.description : '',
  };
  return { ended, current, follow: entry && !ended ? followOf(entry, stepTerms) : null };
}
