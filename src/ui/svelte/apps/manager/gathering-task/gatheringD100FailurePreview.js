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

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const asArray = (value) => (Array.isArray(value) ? value : []);
const signed = (n) => (n < 0 ? `\u{2212}${Math.abs(n)}` : `+${n}`);

/** How the system fails an attempt, in a word or two: the failure rule, else a trigger or event. */
function failsOn(routes, text) {
  if (routes.rule === 'natural1') return text(`${KEY}FailsNatural1`, 'Natural 1');
  if (routes.rule === 'threshold') {
    return text(`${KEY}FailsBelow`, 'Under {below}', { below: routes.below });
  }
  return routes.triggers > 0
    ? text(`${KEY}FailsTrigger`, 'A trigger')
    : text(`${KEY}FailsEvent`, 'An event');
}

/** A Failure set result in words: its component or currency unit, with its amount. */
function resultWords(entry, components, units) {
  if (entry?.kind === 'currency') {
    const unit = asArray(units).find((each) => each?.id === entry.unit);
    return `${entry.quantity ?? ''} ${unit?.abbreviation || unit?.label || entry.unit || ''}`.trim();
  }
  const component = asArray(components).find((each) => each?.id === entry?.componentId);
  const name = component?.name || entry?.componentId || '';
  const amount = String(entry?.quantityFormula ?? '').trim() || Number(entry?.quantity ?? 1);
  return amount === 1 ? name : `${amount} × ${name}`;
}

/** What a failure awards: the set's results while the policy awards it, else nothing. */
function failureAwards(task, awards, components, units, text) {
  const set = asArray(task?.resultGroups).find((group) => group?.role === 'failure');
  const results = awards ? asArray(set?.results) : [];
  const words = results.map((entry) => resultWords(entry, components, units)).filter(Boolean);
  return words.length > 0 ? words.join(', ') : text(`${KEY}Nothing`, 'Nothing');
}

/** One tie's event at its authored chance, and that chance once the tie applies. */
function tieRow(tie, event, mode, text) {
  const base = clampDropRate(event?.dropRate);
  if (tie.mode === 'forced') {
    return { id: tie.id, name: event.name, base, after: 100, forced: true };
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
  return { id: tie.id, name: event.name, base, after: finalRate, forced: false, shift };
}

/**
 * The Failure rail's reading, or null while the system cannot fail an attempt:
 * `{ failsOn, awards, ties, tiesRead, modeNote }`. `ties` are the ties whose event the system
 * still has; `tiesRead` is false where only an event fails the attempt, which reads no tie.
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
    awards: failureAwards(task, awards, components, currencyUnits, text),
    ties,
    tiesRead: routes.ties,
    modeNote:
      mode === 'multiplicative'
        ? text(`${KEY}TieScale`, 'A shift scales the event’s chance, as the Modifier mode says.')
        : text(`${KEY}TiePoints`, 'A shift adds percentage points, as the Modifier mode says.'),
  };
}
