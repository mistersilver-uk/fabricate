/**
 * What a player reads of the Circumstance a workpiece's session is worked in (issue 3090, D-5): the
 * banner's state, its badge in the circumstance's tint, its description and what follows. Ended and
 * resting steps carry their state on the badge, never a kicker, so an authored rest name is shown as
 * authored. Pure: `localize` is injected.
 */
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
  resting: 'FABRICATE.App.Journal.Iterative.Card.Resting',
  restOver: 'FABRICATE.App.Journal.Status.restOver',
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
function bannerState(view, now) {
  if (view.rest) return now >= view.rest.readyAt ? 'due' : 'resting';
  if (view.circumstance.ended) return 'ended';
  return view.circumstance.current ? 'working' : null;
}

function restingBadge(state, rest, localize, when) {
  const label =
    state === 'due'
      ? localize(K.restOver, { label: rest.label })
      : localize(K.resting, { label: rest.label, when });
  return { label, tone: 'info' };
}

/**
 * The banner's `InfoStrip` reading for a workpiece view, `{ state, id, next, label, ariaLabel, badge,
 * note, facts }`, or `null` while its run's circumstances are off or none is listed. `now` is the
 * journal's world time and `when` the rest's ready moment, already worded.
 */
export function circumstanceBanner(view, now, localize, when = '') {
  if (!view?.circumstance) return null;
  const state = bannerState(view, now);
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
      : restingBadge(state, view.rest, localize, when);
  return {
    ...base,
    label: '',
    ariaLabel: localize(K.kicker),
    badge,
    note: NOTES[state] ? localize(NOTES[state]) : '',
  };
}
