/**
 * What a character's Session Supply reads in the Journal (`ui-journal-app`): the supply a run
 * carries, the pool chip's rows per system, a card's note when no session is left, and the actions
 * caption. Everything is a function of the run's own supply and the journal's world time, so a
 * tick recomputes it with no actor write. Pure: `localize` is injected.
 */
import {
  actorSupplyRead,
  readSupplyPolicy,
  supplyView,
} from '../../../systems/iterative/sessionSupply.js';
import { arrayOrEmpty } from '../../../utils/scalars.js';

const K = Object.freeze({
  titleUnlimited: 'FABRICATE.App.Journal.Iterative.Supply.TitleUnlimited',
  titleNone: 'FABRICATE.App.Journal.Iterative.Supply.TitleNone',
  titleOne: 'FABRICATE.App.Journal.Iterative.Supply.TitleOne',
  titleMany: 'FABRICATE.App.Journal.Iterative.Supply.TitleMany',
  titleUnreadable: 'FABRICATE.App.Journal.Iterative.Supply.TitleUnreadable',
  named: 'FABRICATE.App.Journal.Iterative.Supply.Named',
  subUnlimited: 'FABRICATE.App.Journal.Iterative.Supply.SubUnlimited',
  subFull: 'FABRICATE.App.Journal.Iterative.Supply.SubFull',
  subNext: 'FABRICATE.App.Journal.Iterative.Supply.SubNext',
  subNextUnbanked: 'FABRICATE.App.Journal.Iterative.Supply.SubNextUnbanked',
  subUnreadable: 'FABRICATE.App.Journal.Iterative.Supply.SubUnreadable',
  grantsBoth: 'FABRICATE.App.Journal.Iterative.Supply.GrantsBoth',
  grantsGm: 'FABRICATE.App.Journal.Iterative.Supply.GrantsGm',
  hourOne: 'FABRICATE.App.Journal.Iterative.Supply.HourOne',
  hourMany: 'FABRICATE.App.Journal.Iterative.Supply.HourMany',
  dayOne: 'FABRICATE.App.Journal.Iterative.Supply.DayOne',
  dayMany: 'FABRICATE.App.Journal.Iterative.Supply.DayMany',
  noSessions: 'FABRICATE.App.Journal.Iterative.Card.NoSessions',
  unavailable: 'FABRICATE.App.Journal.Iterative.Card.SupplyUnavailable',
  captionOne: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionLimitedOne',
  captionMany: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionLimitedMany',
  captionEmpty: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionEmpty',
});

const HOUR = 3600;
/** The sources that accrue sessions from game time, the only ones a bank limits. */
const TIMED = new Set(['time', 'both']);
const DAY = 86_400;
/** The notes a card keeps whatever the supply holds: the step is not worked, or is unreadable. */
const KEEPS_NOTE = new Set(['ended', 'waiting', 'resting']);

/** `supplyView` of a run's `supply` at world time `now`, or `null` for a run carrying none. */
export const supplyViewOf = (supply, now) =>
  supply ? supplyView(supply.entry, supply.policy, now, supply.derived) : null;

/** Whole hours, or whole days once a day is left, rounded up: "3 hours", "1 day". */
export function timeLeftText(seconds, localize, dayLength = DAY) {
  if (seconds >= dayLength) {
    const days = Math.ceil(seconds / dayLength);
    return localize(days === 1 ? K.dayOne : K.dayMany, { n: days });
  }
  const hours = Math.max(1, Math.ceil(seconds / HOUR));
  return localize(hours === 1 ? K.hourOne : K.hourMany, { n: hours });
}

/** `empty`: a readable limited supply with none to spend. */
const isEmpty = (view) => view.limited && view.readable && view.available < 1;

function titleOf(view, localize) {
  if (!view.readable) return localize(K.titleUnreadable);
  if (!view.limited) return localize(K.titleUnlimited);
  if (view.available < 1) return localize(K.titleNone);
  return view.available === 1 ? localize(K.titleOne) : localize(K.titleMany, { n: view.available });
}

const toneOf = (view) => {
  if (!view.readable || isEmpty(view)) return 'warning';
  return view.limited ? 'accent' : 'neutral';
};

/** `{ sub, text }`: the sub-line's kind and its words, with the GM-grant clause the mode adds. */
function subLine(view, policy, localize) {
  if (!view.readable) return { sub: 'unreadable', text: localize(K.subUnreadable) };
  if (!view.limited) return { sub: 'unlimited', text: localize(K.subUnlimited) };
  const grant = { both: localize(K.grantsBoth), gm: localize(K.grantsGm) }[policy.mode] ?? '';
  if (policy.mode === 'gm') return { sub: 'granted', text: grant };
  const { bankLimit } = view;
  if (view.bankLimited && view.available >= bankLimit) {
    return {
      sub: 'full',
      text: [localize(K.subFull, { bankLimit }), grant].filter(Boolean).join(' '),
    };
  }
  const seconds = view.nextIn ?? policy.period;
  const dayLength = policy.unit === 'days' ? policy.period / policy.every : DAY;
  const span = timeLeftText(seconds, localize, dayLength);
  const next = view.bankLimited
    ? localize(K.subNext, { span, bankLimit })
    : localize(K.subNextUnbanked, { span });
  return { sub: 'next', text: [next, grant].filter(Boolean).join(' ') };
}

/**
 * One chip row per system holding one of `activeRuns`' iterative runs, in first-seen order:
 * `{ systemId, tone, title, text, sub, bank, named }`. A title is prefixed with its system's name
 * only when two or more rows show.
 */
export function supplyRows(activeRuns, now, localize) {
  const supplies = new Map();
  for (const run of arrayOrEmpty(activeRuns)) {
    const supply = run?.iterative?.supply;
    if (supply && !supplies.has(supply.systemId)) supplies.set(supply.systemId, supply);
  }
  const named = supplies.size > 1;
  return [...supplies.values()].map((supply) => {
    const view = supplyViewOf(supply, now);
    const title = titleOf(view, localize);
    return {
      systemId: supply.systemId,
      tone: toneOf(view),
      title: named ? localize(K.named, { system: supply.systemName, title }) : title,
      ...subLine(view, supply.policy, localize),
      bank: view.bankLimited && TIMED.has(supply.policy.mode) ? view.bankLimit : null,
      named,
    };
  });
}

/** Whether a worked step has a limited, readable supply with none left (the "No sessions" badge). */
export function supplyIsEmpty(run, now) {
  const view = supplyViewOf(run?.iterative?.supply, now);
  return view !== null && run.iterative.nextSession != null && isEmpty(view);
}

/**
 * `card` as the supply leaves it at `view`: disabled "No sessions left to spend" when none is left,
 * "Sessions can’t be counted" when the policy is unreadable. A free card, an unlimited supply, a
 * card whose step is ended, waiting or resting, and a card refused `version-unsupported` stay.
 */
export function withSupply(card, view, localize) {
  if (!view || card.free || KEEPS_NOTE.has(card.note) || card.reason === 'version-unsupported') {
    return card;
  }
  const refusals = {
    empty: ['noSessions', K.noSessions, 'session-supply-empty'],
    unavailable: ['supplyUnavailable', K.unavailable, 'session-supply-unavailable'],
  };
  let kind = null;
  if (!view.readable) kind = 'unavailable';
  else if (isEmpty(view)) kind = 'empty';
  if (!kind) return card;
  const [note, key, reason] = refusals[kind];
  return { ...card, enabled: false, reason, note, noteText: localize(key), noteTone: 'warning' };
}

/** `iterative.cards`, each as the supply at `view` leaves it (`withSupply`); `[]` for none. */
export function readyCards(iterative, view, localize) {
  return arrayOrEmpty(iterative?.cards).map((card) => withSupply(card, view, localize));
}

/** `ready` while the run can take an attempt and its supply at `now` leaves a card enabled, else `inProgress`. */
export function readyStatus(run, now, localize) {
  const cards = readyCards(run?.iterative, supplyViewOf(run?.iterative?.supply, now), localize);
  return run?.actions?.takeAction === true && cards.some((card) => card.enabled)
    ? 'ready'
    : 'inProgress';
}

/** `{ kind: 'limited' | 'empty', text }` for the actions caption, or `null` to keep the shipped one. */
export function supplyCaption(view, localize) {
  if (!view?.readable || !view.limited) return null;
  if (view.available < 1) return { kind: 'empty', text: localize(K.captionEmpty) };
  const n = view.available;
  return { kind: 'limited', text: localize(n === 1 ? K.captionOne : K.captionMany, { n }) };
}

/**
 * `{ systemId, systemName, policy, entry, derived }`: the actor's supply for the run's system;
 * `toSeconds` reads the policy's period.
 */
export function supplyOf({ systemId, actor, system, toSeconds }) {
  const { raw, derived } = actor
    ? actorSupplyRead(actor, systemId)
    : { raw: undefined, derived: null };
  return {
    systemId,
    systemName: system?.name ?? systemId,
    policy: readSupplyPolicy(system?.iterative, toSeconds),
    entry: raw,
    derived,
  };
}
