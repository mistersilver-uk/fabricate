/**
 * What a character's Session Supply reads in the Journal (`ui-journal-app`): the supply a run
 * carries and the character's per iterative system, the top bar's sessions chips, a card's note
 * when no session is left, and the actions caption. Everything is a function of a supply and the
 * journal's world time, so a tick recomputes it with no actor write. Pure: `localize` is injected.
 */
import {
  actorSupplyRead,
  readSupplyPolicy,
  supplyView,
} from '../../../systems/iterative/sessionSupply.js';
import { arrayOrEmpty, cloneJson } from '../../../utils/scalars.js';

const K = Object.freeze({
  countOne: 'FABRICATE.App.Journal.Iterative.Supply.CountOne',
  countMany: 'FABRICATE.App.Journal.Iterative.Supply.CountMany',
  countBanked: 'FABRICATE.App.Journal.Iterative.Supply.CountBanked',
  unreadable: 'FABRICATE.App.Journal.Iterative.Supply.Unreadable',
  named: 'FABRICATE.App.Journal.Iterative.Supply.Named',
  nextIn: 'FABRICATE.App.Journal.Iterative.Supply.NextIn',
  noSessions: 'FABRICATE.App.Journal.Iterative.Card.NoSessions',
  unavailable: 'FABRICATE.App.Journal.Iterative.Card.SupplyUnavailable',
  captionOne: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionLimitedOne',
  captionMany: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionLimitedMany',
  captionEmpty: 'FABRICATE.App.Journal.Iterative.Workpiece.CaptionEmpty',
});

/** Each span unit's singular and plural keys. */
const SPAN = Object.freeze({
  day: [
    'FABRICATE.App.Journal.Iterative.Supply.DayOne',
    'FABRICATE.App.Journal.Iterative.Supply.DayMany',
  ],
  hour: [
    'FABRICATE.App.Journal.Iterative.Supply.HourOne',
    'FABRICATE.App.Journal.Iterative.Supply.HourMany',
  ],
  minute: [
    'FABRICATE.App.Journal.Iterative.Supply.MinuteOne',
    'FABRICATE.App.Journal.Iterative.Supply.MinuteMany',
  ],
  second: [
    'FABRICATE.App.Journal.Iterative.Supply.SecondOne',
    'FABRICATE.App.Journal.Iterative.Supply.SecondMany',
  ],
});

const MINUTE = 60;
const HOUR = 3600;
/** The sources that accrue sessions from game time, the only ones a bank limits. */
const TIMED = new Set(['time', 'both']);
const DAY = 86_400;
/** The notes a card keeps whatever the supply holds: the step is not worked, or is unreadable. */
const KEEPS_NOTE = new Set(['ended', 'waiting', 'resting']);

/** `supplyView` of a run's `supply` at world time `now`, or `null` for a run carrying none. */
export const supplyViewOf = (supply, now) =>
  supply ? supplyView(supply.entry, supply.policy, now, supply.derived) : null;

/** `[keys, amount]`: days past a day less an hour, else hours, minutes or seconds. */
function spanUnit(seconds, dayLength) {
  if (seconds > dayLength - HOUR) return [SPAN.day, seconds / dayLength];
  if (seconds >= HOUR - MINUTE / 2) return [SPAN.hour, seconds / HOUR];
  if (seconds >= MINUTE - 0.5) return [SPAN.minute, seconds / MINUTE];
  return [SPAN.second, seconds];
}

/**
 * A span in the unit its size picks, rounded to the nearest whole one and at least one: "2 days"
 * past 23 hours of a 24-hour day, "3 hours", "45 minutes", "1 second". A count that rounds up to a
 * whole larger unit reads in it, so 59 minutes 30 seconds is "1 hour".
 */
export function timeLeftText(seconds, localize, dayLength = DAY) {
  const [[one, many], amount] = spanUnit(seconds, dayLength);
  const n = Math.max(1, Math.round(amount));
  return localize(n === 1 ? one : many, { n });
}

/** Whether the system counts no sessions, so there is no supply to state. */
const isUnlimited = ({ policy }) => policy.readable && policy.mode === 'none';

/** `empty`: a readable limited supply with none to spend. */
const isEmpty = (view) => view.limited && view.readable && view.available < 1;

/** "{n} Crafting Sessions", "{n}/{bank}" under a bank, and the singular only with no bank shown. */
function countOf(view, bank, localize) {
  if (!view.readable) return localize(K.unreadable);
  const n = view.available;
  if (bank !== null) return localize(K.countBanked, { n, bankLimit: bank });
  return localize(n === 1 ? K.countOne : K.countMany, { n });
}

/** "Next in {span}" while game time will add a session, else `''`: GM grants only, or a full bank. */
function nextInOf(view, policy, localize) {
  if (!view.readable || !TIMED.has(policy.mode)) return '';
  if (view.bankLimited && view.available >= view.bankLimit) return '';
  const dayLength = policy.unit === 'days' ? policy.period / policy.every : DAY;
  const span = timeLeftText(view.nextIn ?? policy.period, localize, dayLength);
  return localize(K.nextIn, { span });
}

/**
 * One top-bar chip per supply in `supplies` (`supplyOf`'s shape), in their order:
 * `{ systemId, tone, label, value, bank, named }`. A system with unlimited sessions has no supply to
 * state and draws none. A label is prefixed with its system's name only when two or more chips show.
 */
export function sessionChips(supplies, now, localize) {
  const counted = arrayOrEmpty(supplies).filter((supply) => supply && !isUnlimited(supply));
  const named = counted.length > 1;
  return counted.map((supply) => {
    const view = supplyViewOf(supply, now);
    const bank = view.bankLimited && TIMED.has(supply.policy.mode) ? view.bankLimit : null;
    const count = countOf(view, bank, localize);
    return {
      systemId: supply.systemId,
      tone: !view.readable || isEmpty(view) ? 'warning' : 'info',
      label: named ? localize(K.named, { system: supply.systemName, title: count }) : count,
      value: nextInOf(view, supply.policy, localize),
      bank,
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
 * `toSeconds` reads the policy's period. `entry` is a copy, since a flag read hands out the
 * document's own object and this reaches the public facade.
 */
export function supplyOf({ systemId, actor, system, toSeconds }) {
  const { raw, derived } = actor
    ? actorSupplyRead(actor, systemId)
    : { raw: undefined, derived: null };
  return {
    systemId,
    systemName: system?.name ?? systemId,
    policy: readSupplyPolicy(system?.iterative, toSeconds),
    entry: cloneJson(raw),
    derived,
  };
}

/**
 * `actor`'s supply (`supplyOf`) per enabled iterative-mode system in `systems`, in their order;
 * `[]` with no actor. `toSeconds` reads each policy's period.
 */
export function actorSupplies({ actor, systems, toSeconds }) {
  if (!actor) return [];
  return arrayOrEmpty(systems)
    .filter((system) => system?.resolutionMode === 'iterative' && system.enabled !== false)
    .map((system) => supplyOf({ systemId: system.id, actor, system, toSeconds }));
}
