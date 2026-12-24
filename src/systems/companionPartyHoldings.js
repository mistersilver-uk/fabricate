/**
 * The Party Holdings Read: `game.fabricate.readPartyHoldings`, what an enabled gathering party
 * holds between its members, for a GM or a player owning one of them. The answer is the total
 * only, so it never says which member carries what. Members are resolved from the party store,
 * never from the caller, and one that does not resolve is skipped without being named. The pooled
 * read does the counting; under `macro` a player's currency readings come from the elected GM.
 */

import { COMPANION_OUTCOMES, POOLED_COST_TYPES } from './companionContract.js';
import { partyHoldingsReadResult } from './companionPartyContract.js';
import { partyMemberActors, viewerOwns } from './gatheringPartyCurrentRealms.js';

/** The most currency costs one read sends the GM, each one balance macro run per member. */
export const PARTY_RELAYED_COSTS_MAX = 8;

/** The reading outcomes a GM's relayed currency reading may answer. */
const RELAYED_OUTCOMES = Object.freeze([
  COMPANION_OUTCOMES.read,
  COMPANION_OUTCOMES.unitNotFound,
  COMPANION_OUTCOMES.balanceNotConfigured,
  COMPANION_OUTCOMES.readFailed,
]);

/**
 * The enabled party's members for `viewer`, or `{ outcome }`: an unknown or disabled party, and a
 * non-GM owning none of its members, answer `partyNotFound` alike; a GM's party resolving no
 * member answers `noActor`.
 */
export function resolvePartyPool({ partyId, viewer, partyStore, resolveActor }) {
  const party = typeof partyId === 'string' && partyId !== '' ? partyStore?.get?.(partyId) : null;
  if (!party || party.enabled !== true) return { outcome: COMPANION_OUTCOMES.partyNotFound };
  const actors = partyMemberActors(party, resolveActor);
  if (viewer?.isGM !== true && actors.every((actor) => !viewerOwns(actor, viewer))) {
    return { outcome: COMPANION_OUTCOMES.partyNotFound };
  }
  if (actors.length === 0) return { outcome: COMPANION_OUTCOMES.noActor };
  return { outcome: null, partyId: party.id, actors };
}

/** The costs whose currency reading this client could not see, by index, within the bound. */
function unseenCurrencyCosts(costs, readings) {
  const unseen = readings
    .map((reading, index) => ({ reading, index }))
    .filter(
      ({ reading }) =>
        reading.type === POOLED_COST_TYPES.currency &&
        reading.outcome === COMPANION_OUTCOMES.balanceNotConfigured
    );
  if (unseen.length === 0 || unseen.length > PARTY_RELAYED_COSTS_MAX) return [];
  return unseen.map(({ reading, index }) => ({
    index,
    cost: { type: reading.type, name: costs[index].name, quantity: reading.requested },
  }));
}

/** A GM's reading as `{ outcome, available }`, or `null` for one this client cannot trust. */
function relayedReading(reading) {
  if (!RELAYED_OUTCOMES.includes(reading?.outcome)) return null;
  if (reading.outcome !== COMPANION_OUTCOMES.read) return { outcome: reading.outcome };
  return Number.isSafeInteger(reading.available) && reading.available >= 0
    ? { outcome: reading.outcome, available: reading.available }
    : null;
}

/** The readings with each unseen currency cost replaced by the GM's answer, where one came. */
async function withRelayedCurrency(pool, costs, readings, relayCurrency) {
  const unseen = unseenCurrencyCosts(costs, readings);
  if (unseen.length === 0) return readings;
  const answer = await relayCurrency({
    partyId: pool.partyId,
    costs: unseen.map(({ cost }) => cost),
  });
  if (answer?.status !== 'answered' || !Array.isArray(answer.readings)) return readings;
  if (answer.readings.length !== unseen.length) return readings;
  const merged = [...readings];
  for (const [position, { index }] of unseen.entries()) {
    const reading = relayedReading(answer.readings[position]);
    if (reading) merged[index] = { ...readings[index], available: null, ...reading };
  }
  return merged;
}

/**
 * Read the pool through `readPooled(actors, { costs })`. `relayCurrency`, given only to a player
 * in a `macro` world, asks the elected GM for the currency readings this client cannot see.
 */
export async function readPartyHoldings(pool, { costs }, { readPooled, relayCurrency = null }) {
  const pooled = await readPooled(pool.actors, { costs });
  if (pooled?.outcome !== COMPANION_OUTCOMES.read) {
    return partyHoldingsReadResult(
      pooled?.outcome ?? COMPANION_OUTCOMES.readFailed,
      pooled?.messageData ?? null
    );
  }
  const readings = relayCurrency
    ? await withRelayedCurrency(pool, costs, pooled.readings, relayCurrency)
    : pooled.readings;
  return partyHoldingsReadResult(COMPANION_OUTCOMES.read, null, {
    partyId: pool.partyId,
    readings,
  });
}

/**
 * The elected GM's answer to a relayed read for `sender`: the party is resolved again and
 * `sender`'s membership re-checked; only `{ outcome, available }` per cost goes back.
 */
export async function answerRelayedPartyCurrency({ partyId, costs }, sender, seams) {
  const pool = resolvePartyPool({ ...seams, partyId, viewer: sender });
  if (pool.outcome) return { status: 'refused', reason: pool.outcome };
  const pooled = await seams.readPooled(pool.actors, { costs });
  if (pooled?.outcome !== COMPANION_OUTCOMES.read) {
    return { status: 'refused', reason: pooled?.outcome ?? COMPANION_OUTCOMES.readFailed };
  }
  return {
    status: 'answered',
    readings: pooled.readings.map((reading) => ({
      outcome: reading.outcome,
      available: reading.available,
    })),
  };
}
