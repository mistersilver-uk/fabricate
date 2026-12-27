/**
 * What a failed d100 attempt of the draft would do, read from the draft and the system alone: how
 * the system fails it, what the Failure set awards under the results-on-failure policy, and each
 * event tied to failing with its authored chance before and after the tie, read under the system's
 * Modifier mode as the engine reads it. Chances are the authored ones, before place, weather and
 * time of day. Pure; every string comes through the injected `text(key, fallback, data)`.
 */
import { applyDropModifierContributions } from '../../../../../systems/gatheringDropChance.js';
import { clampDropRate } from '../../../../../systems/gatheringRichStateInternals.js';

import { d100FailureRoutes, failureEventsOf } from './gatheringFailureTab.js';
import { asSegments, resultsWords } from './gatheringResultWords.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const asArray = (value) => (Array.isArray(value) ? value : []);
const signed = (n) => (n < 0 ? `\u{2212}${Math.abs(n)}` : `+${n}`);

/** Every route that fails an attempt, a word or two each, as segments: the failure rule, the
 * check triggers that fail it, and an event under the event outcome rule. */
function failsOn(routes, text) {
  const words = [];
  if (routes.rule === 'natural1') words.push(text(`${KEY}FailsNatural1`, 'Natural 1'));
  if (routes.rule === 'threshold') {
    words.push(text(`${KEY}FailsBelow`, 'Under {below}', { below: routes.below }));
  }
  if (routes.triggers > 0) words.push(text(`${KEY}FailsTrigger`, 'A trigger'));
  if (routes.events) words.push(text(`${KEY}FailsEvent`, 'An event'));
  return asSegments(words);
}

/** What a failure awards, as segments: the set's results while the policy awards it, else
 * Nothing and why. */
function failureAwards(task, awards, words, text) {
  const set = asArray(task?.resultGroups).find((group) => group?.role === 'failure');
  if (!awards) {
    return [text(`${KEY}NothingPolicy`, 'Nothing: results on failure are off')];
  }
  const named = resultsWords(set?.results, words);
  return named.length > 0
    ? asSegments(named)
    : [text(`${KEY}NothingEmpty`, 'Nothing: the Failure set is empty')];
}

/** One tie's event at its authored chance, and that chance once the tie applies; a tie to a
 * switched-off event stays listed, marked off, since nothing it says can happen. */
function tieRow(tie, event, mode, text) {
  const base = clampDropRate(event?.dropRate);
  if (event.enabled === false) {
    return { id: tie.id, name: event.name, base, after: base, forced: false, off: true };
  }
  if (tie.mode === 'forced') {
    return { id: tie.id, name: event.name, base, after: 100, forced: true, off: false };
  }
  const value = Number(tie.value) || 0;
  const entry = {
    mode,
    operator: value < 0 ? '-' : '+',
    value: Math.abs(value),
    contribution: value,
  };
  const { finalRate } = applyDropModifierContributions(base, [entry]);
  const shift =
    mode === 'multiplicative'
      ? text(`${KEY}ShiftScale`, '{value}%', { value: signed(value) })
      : text(`${KEY}ShiftPoints`, '{value} pts', { value: signed(value) });
  return { id: tie.id, name: event.name, base, after: finalRate, forced: false, off: false, shift };
}

/**
 * The Failure rail's reading, or null while the system cannot fail an attempt:
 * `{ failsOn, awards, ties, tiesRead, modeNote }`. `failsOn` and `awards` are FactRow segments;
 * `ties` are the ties whose event the system still has, switched off or not; `tiesRead` is false
 * where only an event fails the attempt, which reads no tie.
 */
export function d100FailurePreview({
  task,
  system,
  rules,
  events = [],
  awards = false,
  components = [],
  currencyUnits = [],
  text,
}) {
  const routes = d100FailureRoutes(system?.gatheringCraftingCheck, rules);
  if (!routes) return null;
  const mode = rules?.dropModifierMode === 'multiplicative' ? 'multiplicative' : 'additive';
  const ties = failureEventsOf(task)
    .map((tie) => [tie, asArray(events).find((event) => event?.id === tie.eventId)])
    .filter(([, event]) => event)
    .map(([tie, event]) => tieRow(tie, event, mode, text));
  return {
    failsOn: failsOn(routes, text),
    awards: failureAwards(task, awards, { components, currencyUnits, text }, text),
    ties,
    tiesRead: routes.ties,
    modeNote:
      mode === 'multiplicative'
        ? text(
            `${KEY}TieScale`,
            'A shift scales the event’s chance, as Modifier mode on Checks › Gathering is set.'
          )
        : text(
            `${KEY}TiePoints`,
            'A shift adds percentage points, as Modifier mode on Checks › Gathering is set.'
          ),
  };
}
