/**
 * The described step's Iterative Attempts, newest first, each with what it checked, paid and
 * changed, and what it used up. A delta on a counter this viewer may not see is left out, a check
 * rolled privately reads as such, and a private run names no material. Every-session changes sum
 * per counter on the ledger's Then line, the statuses an attempt changed read as sentences, and each names the
 * Circumstance it was worked in and the one it left for the next session. A paid or changed delta
 * an Action Adjustment moved names its Action Adjustments.
 */
import { arrayOrEmpty } from '../../../utils/scalars.js';

import { deltaText } from './iterativeCards.js';
import { materialLabel } from './iterativeMaterials.js';
import { commaText } from './iterativeRuleText.js';
import { asSentence, namedChip, statusChangeSentences } from './workpieceStatuses.js';

const K = Object.freeze({
  check: 'FABRICATE.App.Journal.Iterative.Attempts.Check',
  noCheck: 'FABRICATE.App.Journal.Iterative.Card.NoCheck',
  private: 'FABRICATE.App.Journal.Iterative.Ledger.CheckPrivate',
  noPaid: 'FABRICATE.App.Journal.Iterative.Attempts.NoPaid',
  nothing: 'FABRICATE.App.Journal.Iterative.Attempts.Nothing',
  afterwards: 'FABRICATE.App.Journal.Iterative.Attempts.Then',
  ledgerBonus: 'FABRICATE.App.Journal.Iterative.Ledger.CheckBonus',
  ledgerPenalty: 'FABRICATE.App.Journal.Iterative.Ledger.CheckPenalty',
  ledgerNamed: 'FABRICATE.App.Journal.Iterative.Ledger.CheckCircumstance',
  adjusted: 'FABRICATE.App.Journal.Iterative.Ledger.Adjusted',
  success: 'FABRICATE.Check.Evidence.Success',
  failure: 'FABRICATE.Check.Evidence.Failure',
});

/** Each routed tier's name by outcome id, from a check config's fixed and relative outcomes. */
export function outcomeNames(craftingCheck) {
  const routed = craftingCheck?.routed;
  return new Map(
    [...arrayOrEmpty(routed?.fixedOutcomes), ...arrayOrEmpty(routed?.relativeOutcomes)]
      .filter((entry) => typeof entry?.id === 'string' && typeof entry?.name === 'string')
      .map((entry) => [entry.id, entry.name])
  );
}

/** A check's outcome label: its routed tier's name, else the shipped Success or Failure. */
export const outcomeLabel = (check, outcomes, localize) =>
  outcomes.get(check?.outcomeId) ?? localize(check?.success ? K.success : K.failure);

/**
 * Whether the check adds a bonus to a summed total it must beat, so the ledger states the sum; an
 * unknown evaluation (`null`) never does.
 */
const sumsOver = (evaluation) =>
  evaluation != null &&
  (evaluation.product ?? 'sum') === 'sum' &&
  (evaluation.direction ?? 'over') === 'over';

const signed = (value) => (value > 0 ? `+${value}` : `−${Math.abs(value)}`);

/** The bonus a checked entry's `circumstance` (`{ label, checkBonus }`) states, 0 for none. */
function statedBonus(circumstance, value) {
  const bonus = Number(circumstance?.checkBonus ?? 0);
  return circumstance && Number.isFinite(bonus) && Number.isFinite(value) ? bonus : 0;
}

/**
 * The ledger's reading of a checked entry with a non-zero `bonus`: "{outcome} · {raw} + {bonus}
 * {circumstance} = {value}" under sum/over, else "{outcome} · {value} · {circumstance} {±bonus}".
 */
function ledgerText({ outcome, value }, { bonus, label }, evaluation, localize) {
  const named = { outcome, value, circumstance: label };
  if (!sumsOver(evaluation)) return localize(K.ledgerNamed, { ...named, bonus: signed(bonus) });
  const key = bonus > 0 ? K.ledgerBonus : K.ledgerPenalty;
  return localize(key, { ...named, raw: value - bonus, bonus: Math.abs(bonus) });
}

const unchecked = (text, isPrivate) => ({
  text,
  ledgerText: text,
  ledgerBonus: 0,
  tone: null,
  private: isPrivate,
  outcome: null,
  value: null,
  success: null,
});

/**
 * What the Check reading says: private, none (no check, or one the check being off landed), or
 * "{outcome} · {value}" in its tone, with its parts. `ledgerText`, which only the ledger reads, adds
 * the `ledgerBonus` of the entry's `circumstance` (`{ label, checkBonus }`) under the check's
 * `evaluation`.
 */
export function checkReading(check, context) {
  const { rolls, privately, outcomes, localize, circumstance = null, evaluation = null } = context;
  if (privately || (check == null && rolls)) return unchecked(localize(K.private), true);
  if (check == null || check.landed === true) return unchecked(localize(K.noCheck), false);
  const outcome = outcomeLabel(check, outcomes, localize);
  const reading = {
    text: localize(K.check, { outcome, value: check.value }),
    tone: check.success ? 'positive' : 'warning',
    private: false,
    outcome,
    value: check.value,
    success: check.success === true,
  };
  const bonus = statedBonus(circumstance, check.value);
  const ledger =
    bonus === 0
      ? reading.text
      : ledgerText(reading, { bonus, label: circumstance.label }, evaluation, localize);
  return { ...reading, ledgerText: ledger, ledgerBonus: bonus };
}

/** The deltas on counters this viewer may see, each worded "{counter} +{n}" or "{counter} −{n}". */
export function deltaChips(deltas, { labels, localize }) {
  return arrayOrEmpty(deltas)
    .filter((row) => labels.counter(row?.counterId) && Number(row.delta) !== 0)
    .map(({ counterId, delta }) => ({
      counterId,
      delta,
      label: deltaText(
        delta > 0 ? 'add' : 'subtract',
        labels.counter(counterId),
        Math.abs(delta),
        localize
      ),
    }));
}

/** Each material the attempt used up, named through its `match`, or none without `names`. */
function usedChips(used, { names, privately, localize }) {
  if (!names || privately) return [];
  return arrayOrEmpty(used).map((row) => ({
    materialId: row.materialId,
    label: materialLabel(row, names, localize),
  }));
}

/**
 * The every-session rows summed per counter this viewer may see, in first-row order, a total of 0
 * left out; each chip's `title` joins the descriptions of the effects that moved it as sentences,
 * and its `ariaLabel` reads its label then that title.
 */
export function everySessionChips(rows, context) {
  const totals = new Map();
  for (const row of arrayOrEmpty(rows)) {
    const delta = Number(row?.delta);
    if (!Number.isFinite(delta) || delta === 0) continue;
    const held = totals.get(row.counterId) ?? { delta: 0, ids: [] };
    totals.set(row.counterId, {
      delta: held.delta + delta,
      ids: [...held.ids, row.everySessionId],
    });
  }
  return [...totals].flatMap(([counterId, { delta, ids }]) =>
    deltaChips([{ counterId, delta }], context).map((chip) => {
      const title = ids
        .map((id) => asSentence(context.labels.everySession?.(id)))
        .filter(Boolean)
        .join(' ');
      return { ...chip, title, ariaLabel: namedChip(chip.label, title, context.localize) };
    })
  );
}

/** "Heat +25, Integrity −1", "Nothing" when none, then " · then {list}" when every session moved any. */
function changedWords(changed, after, localize) {
  const words =
    changed.length > 0
      ? commaText(
          changed.map((chip) => chip.label),
          localize
        )
      : localize(K.nothing);
  if (after.length === 0) return words;
  const list = commaText(
    after.map((chip) => chip.label),
    localize
  );
  return localize(K.afterwards, { changed: words, list });
}

/** `{ id, label }` of a circumstance, named by its id once the library no longer labels it. */
function namedCircumstance(id, labels) {
  if (typeof id !== 'string' || id === '') return null;
  return { id, label: labels.circumstance?.(id) || id };
}

/**
 * The Action Adjustments an entry applied, one row per kind and counter this viewer may see, each
 * naming its Action Adjustments in application order: `{ kind: 'cost' | 'effect', counterId, adjustments }`.
 */
function appliedAdjustments(entry, { labels, localize }) {
  const named = new Map();
  for (const row of arrayOrEmpty(entry?.adjustments)) {
    const counterId = labels.entryCounter?.(row?.kind, entry.actionId, row?.entryId);
    if (!counterId || !labels.counter(counterId)) continue;
    const key = `${row.kind}:${counterId}`;
    const held = named.get(key) ?? { kind: row.kind, counterId, names: [] };
    for (const id of arrayOrEmpty(row.adjustmentIds)) {
      const name = labels.adjustment?.(id);
      if (name && !held.names.includes(name)) held.names.push(name);
    }
    named.set(key, held);
  }
  return [...named.values()]
    .filter((row) => row.names.length > 0)
    .map(({ kind, counterId, names }) => ({
      kind,
      counterId,
      adjustments: commaText(names, localize),
    }));
}

/**
 * `chips` with the `adjustments` of `kind` that moved each one's counter, and `ledgerLabel`, which
 * only the ledger reads: "{delta} ({adjustments})", else the label.
 */
function withAdjustments(chips, { adjustments, kind, localize }) {
  const of = new Map(
    adjustments.filter((row) => row.kind === kind).map((row) => [row.counterId, row.adjustments])
  );
  return chips.map((chip) => {
    const named = of.get(chip.counterId) ?? null;
    const ledgerLabel = named
      ? localize(K.adjusted, { delta: chip.label, adjustments: named })
      : chip.label;
    return { ...chip, adjustments: named, ledgerLabel };
  });
}

function attemptRow(entry, context) {
  const { labels, localize, actionRolls } = context;
  const worked = entry.circumstance ?? null;
  const circumstance = namedCircumstance(worked?.id, labels);
  const adjustments = appliedAdjustments(entry, context);
  const paid = withAdjustments(deltaChips(entry.paid, context), {
    adjustments,
    kind: 'cost',
    localize,
  });
  const changed = withAdjustments(deltaChips(entry.changed, context), {
    adjustments,
    kind: 'effect',
    localize,
  });
  const after = everySessionChips(entry.everySession, context);
  return {
    attempt: entry.attempt,
    sessionNumber: entry.sessionNumber ?? null,
    requestId: entry.requestId ?? null,
    actionId: entry.actionId,
    action: labels.action(entry.actionId) ?? entry.actionId,
    circumstance,
    nextCircumstance: namedCircumstance(worked?.nextId, labels),
    check: checkReading(entry.check, {
      ...context,
      rolls: actionRolls(entry.actionId),
      circumstance: circumstance && { label: circumstance.label, checkBonus: worked.checkBonus },
    }),
    paid,
    paidText:
      paid.length > 0
        ? commaText(
            paid.map((chip) => chip.label),
            localize
          )
        : localize(K.noPaid),
    changed,
    changedText: changedWords(changed, after, localize),
    everySessionChips: after,
    statusSentences: statusChangeSentences(entry.statusChanges, labels, localize),
    used: usedChips(entry.used, context),
  };
}

/**
 * The step's logged attempts, newest first. `context` holds the viewer's `labels`,
 * `actionRolls(actionId)`, the routed `outcomes`, the check's `evaluation`, whether every check
 * reads `privately`, `localize`, and the `names` the used-up materials read.
 */
export function attemptRows(state, context) {
  return arrayOrEmpty(state?.log)
    .toReversed()
    .map((entry) => attemptRow(entry, context));
}
