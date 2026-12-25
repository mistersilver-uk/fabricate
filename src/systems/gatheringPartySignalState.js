/**
 * What the two party change signals compare, Foundry-free: each actor's enabled party, and each
 * party's current realms and member discoveries as one viewer may read them. A viewer hears only
 * about a party they are entitled to read: a GM every party, a player one holding an actor they own.
 */

import { partyMemberActors, viewerOwns } from './gatheringPartyCurrentRealms.js';
import { getDiscoveredRealmIds } from './gatheringRealmDiscovery.js';

const list = (value) => (Array.isArray(value) ? value : []);
const byCodeUnit = (left, right) => (left < right ? -1 : Number(left > right));

/** Each member uuid of an enabled party, to that party's id; a travel actor is not a member. */
export function enabledMemberships(parties) {
  const index = new Map();
  for (const party of list(parties)) {
    if (party?.enabled !== true) continue;
    for (const uuid of list(party.memberActorUuids)) index.set(uuid, party.id);
  }
  return index;
}

/** Whether `viewer` may hear about `party`: a GM always, a player owning one of its members. */
function viewerReads(party, { viewer, resolveActor }) {
  if (!party) return false;
  if (viewer?.isGM === true) return true;
  return partyMemberActors(party, resolveActor).some((actor) => viewerOwns(actor, viewer));
}

/**
 * The membership change from `before` to `after` that `viewer` may hear, `{ partyIds, actorUuids }`,
 * or `null`. A party is named when an actor joined or left its enabled membership and the viewer
 * reads it in either list; an actor is named when its old or new party is one of those.
 */
export function membershipChange(before, after, seams) {
  const was = enabledMemberships(before);
  const now = enabledMemberships(after);
  const moved = [...new Set([...was.keys(), ...now.keys()])].filter(
    (uuid) => was.get(uuid) !== now.get(uuid)
  );
  const touched = new Set(moved.flatMap((uuid) => [was.get(uuid), now.get(uuid)]));
  const partyIds = [...new Set([...list(after), ...list(before)].map((party) => party?.id))].filter(
    (partyId) =>
      touched.has(partyId) &&
      [before, after].some((parties) =>
        viewerReads(
          list(parties).find((party) => party?.id === partyId),
          seams
        )
      )
  );
  if (partyIds.length === 0) return null;
  const heard = new Set(partyIds);
  const actorUuids = moved.filter((uuid) => heard.has(was.get(uuid)) || heard.has(now.get(uuid)));
  return { partyIds, actorUuids };
}

/**
 * One party's realm state as `viewer` reads it, as a comparable string: `readRealms(partyId)`'s
 * redacted summary and the discoveries of the members the viewer may read. `null` when the viewer
 * may not read the party, which `readRealms` answers with an `outcome`.
 */
export function partyRealmsFingerprint(party, { viewer, resolveActor, readRealms }) {
  const summary = readRealms(party.id);
  if (!summary || summary.outcome) return null;
  const members = partyMemberActors(party, resolveActor).filter(
    (actor) => viewer?.isGM === true || viewerOwns(actor, viewer)
  );
  const discoveries = members
    .map((actor) => [String(actor.uuid), [...getDiscoveredRealmIds(actor)].sort(byCodeUnit)])
    .sort(([left], [right]) => byCodeUnit(left, right));
  return JSON.stringify({ summary, discoveries });
}

/**
 * Each party's fingerprint now, and the ids of those that changed to a readable one since
 * `previous`; a party the viewer may not read is never named.
 */
export function changedPartyRealms(previous, parties, seams) {
  const next = new Map();
  const partyIds = [];
  for (const party of list(parties)) {
    const print = partyRealmsFingerprint(party, seams);
    next.set(party.id, print);
    if (print !== null && print !== previous.get(party.id)) partyIds.push(party.id);
  }
  return { fingerprints: next, partyIds };
}
