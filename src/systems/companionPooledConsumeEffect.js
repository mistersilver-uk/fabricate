/**
 * The `pooledHoldingsConsume` companion effect kind: one subwrite, `take`, charging every cost of
 * the payload from its payers' pooled holdings through `runPooledHoldingsTake`. The intent is saved
 * by `beforeWrite` before any write, and the write context's `claimHeld` is checked before each
 * batch that writes. Nothing proves a take after the fact, so its probe always answers `uncertain`.
 */
import {
  COMPANION_OUTCOMES,
  POOLED_ACTORS_MAX,
  POOLED_COSTS_MAX,
  POOLED_COST_TYPES,
  POOLED_UNSERVED_COST_TYPES,
} from './companionContract.js';
import {
  effectFailureOf,
  exactObject,
  nonblank,
  resolveRecipientActors,
} from './companionEffectSupport.js';
import { runPooledHoldingsTake } from './companionPooledConsumption.js';
import { prepareWorldCurrencyCredit } from './currencyAffordance.js';

const { component: COMPONENT, currency: CURRENCY, tag: TAG, tool: TOOL } = POOLED_COST_TYPES;
const COST_KEYS = Object.freeze({
  [COMPONENT]: ['type', 'systemId', 'componentId', 'quantity'],
  [TAG]: ['type', 'systemId', 'tag', 'quantity'],
  [CURRENCY]: ['type', 'unitId', 'amount'],
});
const UNSUPPORTED_COST_TYPES = new Set([TOOL, ...POOLED_UNSERVED_COST_TYPES]);
const COUNT_KEYS = new Set(['quantity', 'amount']);
const UNCERTAIN = Object.freeze({ status: 'uncertain', receipt: null });

const listWithin = (value, max) => Array.isArray(value) && value.length > 0 && value.length <= max;
const invalid = (detail) => ({ failure: effectFailureOf('invalidPayload', detail) });

/** One cost's refusal, or `null`: an exact shape per type, nonblank ids and a positive count. */
function costRefusal(cost) {
  if (UNSUPPORTED_COST_TYPES.has(cost?.type)) {
    return effectFailureOf(COMPANION_OUTCOMES.costTypeUnsupported, cost.type);
  }
  const keys = Object.hasOwn(COST_KEYS, cost?.type) ? COST_KEYS[cost.type] : null;
  if (!keys || !exactObject(cost, keys)) return effectFailureOf('invalidPayload', 'costs');
  const valid = keys.every((key) =>
    COUNT_KEYS.has(key) ? Number.isSafeInteger(cost[key]) && cost[key] > 0 : nonblank(cost[key])
  );
  return valid ? null : effectFailureOf('invalidPayload', 'costs');
}

function readPayload(payload) {
  if (!exactObject(payload, ['payerActorIds', 'costs'])) return invalid(null);
  const ids = payload.payerActorIds;
  const unique = listWithin(ids, POOLED_ACTORS_MAX) && new Set(ids).size === ids.length;
  if (!unique || ids.some((id) => !nonblank(id))) return invalid('payerActorIds');
  if (!listWithin(payload.costs, POOLED_COSTS_MAX)) return invalid('costs');
  for (const cost of payload.costs) {
    const failure = costRefusal(cost);
    if (failure) return { failure };
  }
  return { payload };
}

/**
 * `structuredObserved`, or `opaqueMacro` when a currency cost is charged under the `macro`
 * strategy or under one that cannot be read now, which the pre-check then refuses before any write.
 */
function replayClassOf(costs, actorId, seams) {
  const currency = costs.filter((cost) => cost.type === CURRENCY);
  // The strategy is the world's, so any one resolved payer reads it.
  if (currency.length === 0) return 'structuredObserved';
  const priced = currency
    .map(({ unitId, amount }) => prepareWorldCurrencyCredit({ actorId, unitId, amount }, seams))
    .find((prepared) => !prepared.outcome);
  return priced && priced.strategy !== 'macro' ? 'structuredObserved' : 'opaqueMacro';
}

// The settlement.

const settled = (watch, status, receipt, failure) => ({
  status,
  intent: watch.intent,
  receipt,
  failure,
  claimLost: watch.claimLost,
  beforeWriteThrew: watch.threw,
});

const failureOf = (reason, ledger, message = null) =>
  effectFailureOf(reason, {
    message,
    rolledBack: ledger.rolledBack,
    rows: ledger.rows,
    unconfirmed: ledger.unconfirmed,
  });

const NOTHING_WRITTEN = Object.freeze({ rolledBack: true, rows: [], unconfirmed: [] });
const NOTHING_KNOWN = Object.freeze({ rolledBack: false, rows: [], unconfirmed: [] });

const shareOf = (take) =>
  (Array.isArray(take.share) ? take.share : []).map(({ unitId, amount }) => ({ unitId, amount }));

function takeLine(take) {
  const { actorUuid, documentUuid, quantity, unitId } = take;
  return { actorUuid, documentUuid, quantity, unitId, share: shareOf(take) };
}

/** Row outcomes that name no cause of their own; any other names why its row refused. */
const ROW_TOKENS_WITHOUT_CAUSE = new Set([
  COMPANION_OUTCOMES.consumed,
  COMPANION_OUTCOMES.consumeFailed,
  COMPANION_OUTCOMES.notAttempted,
]);

/**
 * What the answer leaves outstanding: each row that still has takes or refused on its own, and each
 * unconfirmed line. `rolledBack` holds only when the ledger reads whole, the run did not throw and
 * nothing is outstanding.
 */
function ledgerOf(answer, whole) {
  const ledger = Array.isArray(answer?.result?.ledger) ? answer.result.ledger : [];
  const rows = ledger
    .filter((row) => Array.isArray(row?.takes))
    .filter((row) => row.takes.length > 0 || !ROW_TOKENS_WITHOUT_CAUSE.has(row.outcome))
    .map((row) => ({ index: row.index, outcome: row.outcome, takes: row.takes.map(takeLine) }));
  const unconfirmed = (Array.isArray(answer?.unconfirmed) ? answer.unconfirmed : []).map(
    ({ actorUuid, documentUuid, unitId, quantity }) => ({
      actorUuid,
      documentUuid,
      unitId,
      quantity,
    })
  );
  const moved = rows.some((row) => row.takes.length > 0) || unconfirmed.length > 0;
  return { rolledBack: whole && answer?.threw !== true && !moved, rows, unconfirmed };
}

/**
 * Whether the answer has one row per intent row, at its index and of its type, and every document
 * it reduced was saved at its planned remainder.
 */
function rowsWhole(intent, answer) {
  const ledger = answer?.result?.ledger;
  if (!Array.isArray(ledger) || ledger.length !== intent.rows.length) return false;
  const saved = Array.isArray(answer.saved) ? answer.saved : [];
  if (saved.some((entry) => entry?.remaining == null || entry.remaining !== entry.planned)) {
    return false;
  }
  return ledger.every(
    (row, index) =>
      row?.index === index && row.type === intent.rows[index].type && Array.isArray(row.takes)
  );
}

/**
 * The quantity a reduced line's document is planned to keep once its batch saves: every planned
 * line on that document at that `available` belongs to one batch, whichever rows share it.
 */
function plannedRemainder(intent, line) {
  const lines = intent.rows.flatMap((row) => (Array.isArray(row.planned) ? row.planned : []));
  const batch = lines.filter(
    (other) => other.documentUuid === line.documentUuid && other.available === line.available
  );
  return line.available - batch.reduce((total, other) => total + other.quantity, 0);
}

/** One receipt take, or `null` when the answer disagrees with the plan or what was saved. */
function receiptTake(take, line, intent, saved) {
  const receipt = { ...takeLine(take), remaining: null };
  if (intent.rows[line.row].type === CURRENCY) return receipt;
  const planned = intent.rows[line.row].planned[line.position];
  if (planned?.documentUuid !== take.documentUuid || planned.quantity !== take.quantity) {
    return null;
  }
  if (planned.deletes === true) return receipt;
  const remainder = plannedRemainder(intent, planned);
  const entry = saved.find(
    (candidate) =>
      candidate?.documentUuid === planned.documentUuid && candidate.planned === remainder
  );
  return entry ? { ...receipt, remaining: entry.remaining } : null;
}

function receiptRow(row, intent, saved) {
  const plannedRow = intent.rows[row.index];
  if (plannedRow.type !== CURRENCY && row.takes.length !== plannedRow.planned.length) return null;
  const takes = row.takes.map((take, position) =>
    receiptTake(take, { row: row.index, position }, intent, saved)
  );
  if (takes.includes(null)) return null;
  const { index, type, systemId, componentId, tag, unitId, requested, consumed } = row;
  return { index, type, systemId, componentId, tag, unitId, requested, consumed, takes };
}

/** The receipt from what the write answered, or `null` for a `ledgerMismatch`. */
function receiptOf(intent, answer) {
  const saved = Array.isArray(answer.saved) ? answer.saved : [];
  const rows = answer.result.ledger.map((row) => receiptRow(row, intent, saved));
  if (rows.includes(null)) return null;
  return { actorUuids: [...intent.actorUuids], rows };
}

/** The review-required reason, in precedence order, or `null`. */
function uncertainReason(watch, answer, ledger, whole) {
  const consumed = answer.result?.outcome === COMPANION_OUTCOMES.consumed;
  if (!consumed && ledger.rows.some((row) => row.takes.length > 0)) {
    return 'compensationIncomplete';
  }
  if (watch.claimLost || answer.aborted === true) return 'claimLostDuringTake';
  if (answer.threw === true) return 'takeThrew';
  if (ledger.unconfirmed.length > 0) return 'writeUnconfirmed';
  return whole ? null : 'ledgerMismatch';
}

/** The reason a take answered before its intent was saved. */
function earlyReason(answer) {
  if (answer.tooLarge === true) return 'takeTooLarge';
  return answer.result?.outcome ?? COMPANION_OUTCOMES.consumeFailed;
}

function settleAnswer(watch, answer) {
  const message = answer.threw === true ? (answer.thrownMessage ?? null) : null;
  if (watch.intent === null) {
    const early = { ...ledgerOf(answer, true), rolledBack: true };
    return settled(watch, 'knownFailure', null, failureOf(earlyReason(answer), early, message));
  }
  if (!watch.cleared) return settled(watch, 'notAttempted', null, null);
  const whole = rowsWhole(watch.intent, answer);
  const ledger = ledgerOf(answer, whole);
  const reason = uncertainReason(watch, answer, ledger, whole);
  if (reason) return settled(watch, 'uncertain', null, failureOf(reason, ledger, message));
  if (answer.result.outcome !== COMPANION_OUTCOMES.consumed) {
    const refusal = answer.drifted === true ? 'holdingsChanged' : answer.result.outcome;
    return settled(watch, 'knownFailure', null, failureOf(refusal, ledger));
  }
  const receipt = receiptOf(watch.intent, answer);
  if (!receipt) {
    return settled(
      watch,
      'uncertain',
      null,
      failureOf('ledgerMismatch', { ...ledger, rolledBack: false })
    );
  }
  return settled(watch, 'applied', receipt, null);
}

/** A run that threw answered nothing: before the intent it wrote nothing, after it anything. */
function settleThrow(watch, error) {
  const message = error?.message ?? String(error);
  if (watch.intent === null) {
    const failure = failureOf(COMPANION_OUTCOMES.consumeFailed, NOTHING_WRITTEN, message);
    return settled(watch, 'knownFailure', null, failure);
  }
  if (!watch.cleared) return settled(watch, 'notAttempted', null, null);
  const reason = watch.claimLost ? 'claimLostDuringTake' : 'takeThrew';
  return settled(watch, 'uncertain', null, failureOf(reason, NOTHING_KNOWN, message));
}

// The write.

/** The hooks the runner calls, recording what this kind saw: the intent, the answer, the claim. */
function watchedHooks(watch, { beforeWrite, claimHeld }) {
  return {
    beforeWrite: async (planned) => {
      watch.intent = structuredClone(planned);
      try {
        watch.cleared = (await beforeWrite(watch.intent)) === true;
      } catch (error) {
        watch.threw = true;
        throw error;
      }
      return watch.cleared;
    },
    continueTaking: async () => {
      try {
        if ((await claimHeld()) === true) return true;
      } catch (error) {
        console.error('Fabricate | A pooled consume could not prove its claim', error);
      }
      watch.claimLost = true;
      return false;
    },
  };
}

/** Take once; a context without `claimHeld` writes nothing, since no batch could be checked. */
async function writeTake({ actors, costs, seams, runTake }, context) {
  const watch = { intent: null, cleared: false, threw: false, claimLost: false };
  if (typeof context?.claimHeld !== 'function') {
    return settled(
      watch,
      'knownFailure',
      null,
      failureOf('claimCheckUnavailable', NOTHING_WRITTEN)
    );
  }
  let answer;
  try {
    const request = { callSite: 'gmAction', costs };
    answer = await runTake(actors, request, seams, watchedHooks(watch, context));
  } catch (error) {
    return settleThrow(watch, error);
  }
  return settleAnswer(watch, answer);
}

/**
 * The kind. `seams.runTake` replaces `runPooledHoldingsTake`; the rest are the pooled consume's
 * seams, with `resolveActor(actorId)` answering world actors only.
 */
export function createPooledHoldingsConsumeKind(seams) {
  const runTake = seams.runTake ?? runPooledHoldingsTake;
  function plan(input) {
    const read = readPayload(input);
    if (read.failure) return read;
    const { payerActorIds, costs } = read.payload;
    const recipients = payerActorIds.map((actorId) => ({ actorId }));
    const resolved = resolveRecipientActors(recipients, seams.resolveActor);
    if (resolved.failure) return resolved;
    const { actors } = resolved;
    const take = { actors, costs, seams, runTake };
    const unit = {
      subwriteId: 'take',
      target: { actorUuids: actors.map((actor) => actor.uuid) },
      write: (context) => writeTake(take, context),
      probe: () => ({ ...UNCERTAIN }),
    };
    return { replayClass: replayClassOf(costs, payerActorIds[0], seams), units: [unit] };
  }
  return Object.freeze({ plan });
}
