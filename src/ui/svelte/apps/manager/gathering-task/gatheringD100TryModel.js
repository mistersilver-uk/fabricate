/**
 * What a d100 task's try-out roll shows, as the engine answered it: each drop rule's chance, the
 * hits the attempt's one d100 made and, apart from them, the hits the Rewards rule kept, and why a
 * failed attempt fails. Granted needs the engine's own succeeded-and-awards answer. Before a roll
 * the chances are the authored ones; after it, the engine's for the picked character. Pure; every
 * string comes through the injected `text(key, fallback, data)`.
 */
import { d100Rule } from '../../../../../systems/gatheringD100Rule.js';
import { clampDropRate } from '../../../../../systems/gatheringRichStateInternals.js';
import { summariseCondition } from '../checks/checkTriggerSummary.js';

import { tryCheck, tryTotal } from './gatheringTaskTryModel.js';

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const asArray = (value) => (Array.isArray(value) ? value : []);
const number = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const signed = (n) => (n < 0 ? `\u{2212}${Math.abs(n)}` : `+${n}`);

/** A rule's name: its component's, else the rule's own, else its component id. */
function ruleName(row, components) {
  const component = asArray(components).find((entry) => entry?.id === row?.componentId);
  return component?.name || row?.name || row?.componentId || row?.id || '';
}

/** The chance a player reads, capped at the faces the failure rule lets through. */
const listed = (rate, failing) => d100Rule.listedRate(clampDropRate(rate), failing);

/** The task's enabled drop rules at their authored chances, the task's own modifier included. */
export function d100AuthoredChances({ task, system, components }) {
  const failing = d100Rule.failingFaces(system);
  const modifier = number(task?.gatheringModifier?.value ?? task?.gatheringModifier);
  return asArray(task?.dropRows ?? task?.itemDrops)
    .filter((row) => row && row.enabled !== false)
    .map((row, index) => ({
      id: `${row.id ?? 'drop'}:${index}`,
      name: ruleName(row, components),
      percent: listed(number(row.dropRate) + modifier, failing),
    }));
}

/**
 * One thrown rule as the engine settled it: the chance it was read at (its final chance, the
 * task's modifier and a trigger's shift), the least face that hits it, and its verdict.
 */
function thrownRule(row, { components, failing, kept, failed }) {
  const lift = number(row.modifier) + number(row.dropChanceShift);
  const percent = listed(number(row.finalDropRate) + lift, failing);
  const needs = number(row.threshold) - lift;
  let verdict = null;
  if (!failed)
    verdict = row.dropped === true ? (kept.has(row.resultRowId) ? 'granted' : 'unkept') : 'missed';
  return {
    id: row.resultRowId ?? row.id,
    name: ruleName(row, components),
    base: clampDropRate(row.dropRate),
    percent,
    // A face the failure rule fails hits nothing, so the least hit sits above it.
    needs: needs > 100 ? null : Math.max(1 + number(failing), needs),
    verdict,
  };
}

/** The trigger that failed the attempt, as Checks names it: its condition. */
function failingTrigger(result, system, text) {
  const triggers = asArray(system?.gatheringCraftingCheck?.d100?.checkBreakage?.triggers);
  const fired = asArray(result?.firedIds);
  const trigger = triggers.find(
    (entry) => entry?.outcome === 'failure' && fired.includes(entry.id)
  );
  if (!trigger) return '';
  const fragment = summariseCondition(trigger.condition ?? {}, { inSentence: true });
  const data = Object.fromEntries(
    Object.entries(fragment.data ?? {}).map(([key, entry]) => [
      key,
      entry && typeof entry === 'object' ? text(entry.key, entry.fallback) : entry,
    ])
  );
  return text(fragment.key, fragment.fallback, data);
}

/** Why the attempt failed: the failure rule, a trigger, or an event under the event rule. */
function failedWhy(check, result, system, text) {
  const failedBy = check?.failedBy ?? null;
  const face = tryTotal(result);
  if (failedBy?.rule === 'natural1') {
    return text(
      `${KEY}D100FailedNatural1`,
      'A natural 1 fails the attempt, so no drop rule is read.'
    );
  }
  if (failedBy?.rule === 'threshold') {
    return text(
      `${KEY}D100FailedBelow`,
      '{face} is under {below}, so the failure rule fails the attempt and no drop rule is read.',
      { face, below: failedBy.below }
    );
  }
  if (failedBy?.rule === 'trigger') {
    const condition = failingTrigger(result, system, text);
    return condition
      ? text(
          `${KEY}D100FailedTrigger`,
          'The trigger “{condition}” fails the attempt, so no drop rule is read.',
          { condition }
        )
      : text(
          `${KEY}D100FailedTriggerAny`,
          'A check trigger fails the attempt, so no drop rule is read.'
        );
  }
  return text(`${KEY}D100FailedEvent`, 'An event fails the attempt, under the event outcome rule.');
}

/** What a failed attempt awards: the Failure set's components where the engine awards it. */
function failedAwards(result, components, text) {
  const results =
    result?.awards === true
      ? asArray(result.outcome?.resultGroups).flatMap((group) => asArray(group?.results))
      : [];
  const names = results.map((entry) => ruleName(entry, components)).filter(Boolean);
  return names.length > 0
    ? text(`${KEY}D100FailedAwards`, 'It awards the Failure set: {names}.', {
        names: names.join(', '),
      })
    : text(`${KEY}D100FailedNothing`, 'It awards nothing.');
}

/** How the hits were read: each was kept, or how many the Rewards rule did not keep. */
function keptNote(hits, granted, text) {
  if (hits === 0) return text(`${KEY}D100NoHit`, 'No drop rule hit this face.');
  if (granted === hits) return '';
  return text(`${KEY}D100Unkept`, '{hits} rules hit; the Rewards rule kept {granted}.', {
    hits,
    granted,
  });
}

/** A trigger's shift on every drop chance, in words, or ''. */
function shiftNote(rows, text) {
  const shift = number(rows.find((row) => number(row.dropChanceShift) !== 0)?.dropChanceShift);
  if (shift === 0) return '';
  return text(`${KEY}D100Shift`, 'A trigger moves every drop chance by {shift} points.', {
    shift: signed(shift),
  });
}

const chip = (state, key, fallback, tone, text) => ({
  label: text(`${KEY}${key}`, fallback),
  tone,
  state,
});

/**
 * The rail's reading of a held d100 attempt, or null before a roll or with no face:
 * `{ chip, rules, hits, granted, note, summary }`. `chip.state` is one of `granted`, `nothing`,
 * `failed` and `refused`; `rules` are the thrown rules with their verdicts, null on a failure.
 */
export function d100TryReading({ system, result, components = [], text }) {
  const check = tryCheck(result);
  if (check?.provider !== 'd100' || tryTotal(result) === null || result?.refusal === 'start') {
    return null;
  }
  const rows = asArray(check.itemRows);
  const failed = result?.outcome?.status === 'failed';
  const refused = Boolean(result?.refusal);
  const awarded = !refused && !failed && result?.awards === true;
  const kept = new Set(awarded ? asArray(check.items).map((item) => item?.resultRowId) : []);
  const failing = d100Rule.failingFaces(system);
  const rules = rows.map((row) =>
    thrownRule(row, { components, failing, kept, failed: failed || refused })
  );
  const hits = rules.filter(
    (rule) => rule.verdict === 'granted' || rule.verdict === 'unkept'
  ).length;
  const granted = rules.filter((rule) => rule.verdict === 'granted').length;
  let head;
  let note;
  if (refused) {
    head = chip('refused', 'Refused', 'Refused', 'danger', text);
    note = String(result?.message ?? '');
  } else if (failed) {
    head = chip('failed', 'Failed', 'Failed', 'danger', text);
    note = `${failedWhy(check, result, system, text)} ${failedAwards(result, components, text)}`;
  } else {
    head =
      granted > 0
        ? chip('granted', 'Granted', 'Granted', 'positive', text)
        : chip('nothing', 'Nothing', 'Nothing', 'neutral', text);
    note = [keptNote(hits, granted, text), shiftNote(rows, text)].filter(Boolean).join(' ');
  }
  return {
    chip: head,
    rules,
    hits,
    granted,
    note,
    reached: null,
    summary:
      failed || refused
        ? note
        : text(`${KEY}D100Summary`, '{hits} hit, {granted} granted.', { hits, granted }),
  };
}
