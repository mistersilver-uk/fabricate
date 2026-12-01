/**
 * A character's Session Supply, pure (`data-models` Session Supply Flag): the live policy read from
 * the library, the actor entry read from its flag, accrual from world time, and the spend and
 * adjustment patches. Accrual is computed when read and written only by a spend or an adjustment;
 * nothing here reads `game` or the clock.
 */
import {
  forcedDeletionEntry,
  getFabricateFlag,
  isWritableFlagKeySegment,
} from '../../config/flags.js';
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { iterativeLibraryVersionUnsupported } from '../normalize/iterativeLibrary.js';
import {
  normalizeSessionSupply,
  SESSION_SUPPLY_DEFAULTS,
  sessionSupplyFault,
} from '../normalize/iterativeSessionSupply.js';

const failure = (reason, detail = {}) => ({ ok: false, reason, detail });

/** Every reason a spend or an adjustment refuses; nothing is written for any. */
export const ITERATIVE_SUPPLY_REFUSALS = Object.freeze({
  empty: failure('session-supply-empty').reason,
  unavailable: failure('session-supply-unavailable').reason,
  grantsOff: failure('session-grants-off').reason,
  grantInvalid: failure('session-grant-invalid').reason,
});

const REASON = ITERATIVE_SUPPLY_REFUSALS;

export const SESSION_SUPPLY_FLAG_PATH = 'flags.fabricate.fabricate.sessionSupply';
/** The largest number of sessions one adjustment adds or removes. */
export const SESSION_ADJUSTMENT_LIMIT = 999;

const TIMED_MODES = new Set(['time', 'both']);
const GRANTED_MODES = new Set(['gm', 'both']);

const UNREADABLE_POLICY = Object.freeze({
  readable: false,
  mode: null,
  start: 0,
  every: null,
  unit: null,
  bankLimited: false,
  bankLimit: null,
  period: null,
});

const finiteOrNull = (value) => (Number.isFinite(value) ? value : null);

/** The larger finite of `left` and `right`, or `null` when neither is finite. */
function laterAnchor(left, right) {
  const finite = [left, right].filter(Number.isFinite);
  return finite.length > 0 ? Math.max(...finite) : null;
}

/** One accrual interval in seconds, through the timed step's own conversion. */
export function periodSeconds(policy, durationToSeconds) {
  return durationToSeconds({ [policy.unit]: policy.every });
}

/**
 * The library's `sessionSupply` with its defaults and `readable`: the one judge of whether a start
 * may begin and a Crafting Session may spend. A policy kept as authored, or a library newer than
 * this build, is unreadable, with no mode and nothing to hand out.
 */
export function supplyPolicyOf(library) {
  const raw = isPlainObject(library) ? library.sessionSupply : undefined;
  if (iterativeLibraryVersionUnsupported(library) || sessionSupplyFault(raw) !== null) {
    return UNREADABLE_POLICY;
  }
  return { readable: true, ...(normalizeSessionSupply(raw) ?? SESSION_SUPPLY_DEFAULTS) };
}

/** The policy every function here reads: {@link supplyPolicyOf} with its `period` in seconds. */
export function readSupplyPolicy(library, durationToSeconds) {
  const policy = supplyPolicyOf(library);
  if (!policy.readable) return policy;
  return { ...policy, period: periodSeconds(policy, durationToSeconds) };
}

/**
 * The actor's raw entry for `systemId` from its `sessionSupply` flag: `undefined` when it holds
 * none, and `null` for a flag that is not a map, so garbage never reads as the policy's `start`.
 */
export function supplyEntryOf(flag, systemId) {
  if (flag != null && !isPlainObject(flag)) return null;
  return isPlainObject(flag) && Object.hasOwn(flag, systemId) ? flag[systemId] : undefined;
}

/**
 * `{ available, accruedThrough }`: an absent entry holds `start` with no anchor; a present one
 * reads a non-negative integer `available`, else `0`, and a finite `accruedThrough`, else `null`.
 */
export function readSupplyEntry(raw, policy) {
  if (raw === undefined) return { available: policy.start, accruedThrough: null };
  const entry = isPlainObject(raw) ? raw : {};
  const { available } = entry;
  return {
    available: Number.isSafeInteger(available) && available >= 0 ? available : 0,
    accruedThrough: finiteOrNull(entry.accruedThrough),
  };
}

/** The earliest finite `startedAt` of an iterative run of `systemId` in `activeRuns`, or `null`. */
export function derivedSupplyAnchor(activeRuns, systemId) {
  const starts = arrayOrEmpty(activeRuns)
    .filter((run) => run?.craftingSystemId === systemId && run.termsSnapshot?.iterative)
    .map((run) => run.startedAt)
    .filter(Number.isFinite);
  return starts.length > 0 ? Math.min(...starts) : null;
}

/**
 * `entry` with the sessions world time has added since its anchor: the stored one, else
 * `derived`. A clock at or behind the anchor freezes it, a full bank accrues nothing, and the
 * part of an interval not yet elapsed is kept unless the bank fills.
 */
export function accrue(entry, policy, now, derived = null) {
  if (!TIMED_MODES.has(policy.mode) || !Number.isFinite(now) || !(policy.period > 0)) return entry;
  const { available } = entry;
  const anchor = entry.accruedThrough ?? finiteOrNull(derived);
  if (anchor === null) return { available, accruedThrough: now };
  if (now <= anchor) return { available, accruedThrough: anchor };
  const { bankLimited, bankLimit, period } = policy;
  if (bankLimited && available >= bankLimit) return { available, accruedThrough: now };
  const gained = Math.floor((now - anchor) / period);
  if (bankLimited && available + gained >= bankLimit) {
    return { available: bankLimit, accruedThrough: now };
  }
  return { available: available + gained, accruedThrough: anchor + gained * period };
}

/** The anchor a write keeps: the accrued one, or under `gm` the later of the stored and `now`. */
function writtenAnchor(read, accrued, policy, now) {
  if (TIMED_MODES.has(policy.mode)) return accrued.accruedThrough;
  return laterAnchor(read.accruedThrough ?? now, now);
}

/** The refusal for a policy or system id no write may name, else `null`. */
const unwritable = (policy, systemId) =>
  policy.readable && isWritableFlagKeySegment(systemId) ? null : failure(REASON.unavailable);

function supplyPatch({ raw, policy, now, systemId, derived }, change) {
  const read = readSupplyEntry(raw, policy);
  const accrued = accrue(read, policy, now, derived);
  const available = change(accrued.available);
  if (available === null) return failure(REASON.empty);
  const entry = { available, accruedThrough: writtenAnchor(read, accrued, policy, now) };
  return { ok: true, path: `${SESSION_SUPPLY_FLAG_PATH}.${systemId}`, entry };
}

/**
 * The patch spending one session, `null` under `mode: 'none'`, or a refusal: `unavailable` for an
 * unreadable policy or an unsafe `systemId`, `empty` when none has accrued. With `floor`, the
 * journalled spend the inspection already authorized, it floors at zero instead of refusing.
 */
export function spendPatch(raw, policy, now, systemId, derived = null, { floor = false } = {}) {
  if (policy.readable && policy.mode === 'none') return null;
  const refusal = unwritable(policy, systemId);
  if (refusal) return refusal;
  return supplyPatch({ raw, policy, now, systemId, derived }, (available) =>
    available < 1 && !floor ? null : Math.max(0, available - 1)
  );
}

const isAdjustment = (delta) =>
  Number.isSafeInteger(delta) && delta !== 0 && Math.abs(delta) <= SESSION_ADJUSTMENT_LIMIT;

/** The error code a run write throws for each spend refusal, before anything is written. */
const SPEND_ERROR_CODES = Object.freeze({
  [REASON.empty]: 'SESSION_SUPPLY_EMPTY',
  [REASON.unavailable]: 'SESSION_SUPPLY_UNAVAILABLE',
});

/** `{ raw, derived }`: `actor`'s entry for `systemId` and its derived anchor, read from its flags. */
export function actorSupplyRead(actor, systemId) {
  const runs = getFabricateFlag(actor, 'craftingRuns')?.active;
  return {
    raw: supplyEntryOf(getFabricateFlag(actor, 'sessionSupply'), systemId),
    derived: derivedSupplyAnchor(isPlainObject(runs) ? Object.values(runs) : [], systemId),
  };
}

/** {@link spendPatch} over `actor`'s own entry and derived anchor, read from its flags now. */
export function actorSpendPatch(actor, policy, { now, systemId }, options) {
  const { raw, derived } = actorSupplyRead(actor, systemId);
  return spendPatch(raw, policy, now, systemId, derived, options);
}

/**
 * A run write's `flagPatch` spending one session for `spend` (`{ now, systemId }`) under the policy
 * `readPolicy()` answers, from the entry of the actor it is handed: the update fields, `null` for
 * no spend, or a throw whose `code` names the refusal.
 */
export function spendFlagPatch(readPolicy, spend, options) {
  return (actor) => {
    const patch = actorSpendPatch(actor, readPolicy(), spend, options);
    if (patch === null) return null;
    if (!patch.ok) {
      const error = new Error(`Fabricate | session supply refused: ${patch.reason}`);
      throw Object.assign(error, { code: SPEND_ERROR_CODES[patch.reason] });
    }
    return { [patch.path]: patch.entry };
  };
}

/**
 * A `flagPatch` deleting each `sessionSupply` key `drops(systemId)` names, `null` when the actor
 * holds none; a key that is not a writable flag-key segment never reaches `forcedDeletionEntry`.
 */
export function supplyDeletionPatch(drops) {
  return (actor) => {
    const flag = getFabricateFlag(actor, 'sessionSupply');
    if (!isPlainObject(flag)) return null;
    const entries = Object.keys(flag)
      .filter((systemId) => isWritableFlagKeySegment(systemId) && drops(systemId))
      .map((systemId) => forcedDeletionEntry(SESSION_SUPPLY_FLAG_PATH, systemId));
    return entries.length > 0 ? Object.fromEntries(entries) : null;
  };
}

/**
 * The patch adding the signed `delta` to the accrued count, floored at zero and never capped, or
 * a refusal: `unavailable`, `grantsOff` outside `gm` and `both`, `grantInvalid` for a delta that
 * is not a non-zero whole number within the limit.
 */
export function adjustPatch(raw, policy, now, systemId, delta, derived = null) {
  const refusal = unwritable(policy, systemId);
  if (refusal) return refusal;
  if (!GRANTED_MODES.has(policy.mode)) return failure(REASON.grantsOff);
  if (!isAdjustment(delta)) return failure(REASON.grantInvalid);
  return supplyPatch({ raw, policy, now, systemId, derived }, (available) =>
    Math.max(0, available + delta)
  );
}

/** Seconds until the next session accrues, or `null` when none is coming. */
function nextIn({ available, accruedThrough }, policy, now, anchored) {
  if (!TIMED_MODES.has(policy.mode) || !anchored || !Number.isFinite(now)) return null;
  if (policy.bankLimited && available >= policy.bankLimit) return null;
  if (now < accruedThrough) return accruedThrough + policy.period - now;
  return policy.period - ((now - accruedThrough) % policy.period);
}

/**
 * The read side: `{ limited, readable, available, bankLimited, bankLimit, nextIn, anchored }`.
 * `available` is `null` under `mode: 'none'`, and an unreadable policy holds nothing to spend.
 */
export function supplyView(raw, policy, now, derived = null) {
  if (!policy.readable) {
    return {
      limited: true,
      readable: false,
      available: 0,
      bankLimited: false,
      bankLimit: null,
      nextIn: null,
      anchored: false,
    };
  }
  const read = readSupplyEntry(raw, policy);
  const anchored = read.accruedThrough !== null || finiteOrNull(derived) !== null;
  const accrued = accrue(read, policy, now, derived);
  const limited = policy.mode !== 'none';
  return {
    limited,
    readable: true,
    available: limited ? accrued.available : null,
    bankLimited: policy.bankLimited,
    bankLimit: policy.bankLimited ? policy.bankLimit : null,
    nextIn: nextIn(accrued, policy, now, anchored),
    anchored,
  };
}
