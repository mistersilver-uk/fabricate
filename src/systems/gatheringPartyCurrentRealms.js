/**
 * One party's current realms as a viewer may read them, independent of any crafting system. It
 * answers `buildLocationSummaryForViewer`'s summary, or `{ outcome: 'partyNotFound' }` for an
 * unknown party and, to a non-GM, for a party holding none of the actors they own. A disabled
 * party, or realms off, resolves to `unresolved`. It writes nothing.
 */

import { buildLocationSummaryForViewer } from './gatheringLocation.js';
import { getDiscoveredRealmIds } from './gatheringRealmDiscovery.js';

export const PARTY_NOT_FOUND = 'partyNotFound';

function resolveQuietly(resolveActor, uuid) {
  try {
    return resolveActor(uuid) ?? null;
  } catch {
    return null;
  }
}

/** The party's member actors, each once; a member that fails to resolve is skipped unnamed. */
export function partyMemberActors(party, resolveActor) {
  const members = new Set();
  for (const uuid of Array.isArray(party?.memberActorUuids) ? party.memberActorUuids : []) {
    const actor = resolveQuietly(resolveActor, uuid);
    if (actor) members.add(actor);
  }
  return [...members];
}

/** Whether `viewer` holds `OWNER` of `actor`, read `=== true`. */
export const viewerOwns = (actor, viewer) => actor?.testUserPermission?.(viewer, 'OWNER') === true;

/** The party's member actors that `viewer` owns. */
function ownedMemberActors(party, viewer, resolveActor) {
  return partyMemberActors(party, resolveActor).filter((actor) => viewerOwns(actor, viewer));
}

function unionDiscoveredRealmIds(actors) {
  const union = new Set();
  for (const actor of actors)
    for (const realmId of getDiscoveredRealmIds(actor)) union.add(realmId);
  return union;
}

/**
 * A GM `viewer` reads the summary unredacted. A non-GM's discoveries are the union over the
 * members they own. `resolveActor(uuid)` may throw, which skips that member.
 */
export function resolvePartyCurrentRealmsForViewer({
  partyId = null,
  viewer = null,
  partyStore = null,
  locationService = null,
  realmsEnabled = false,
  revealMode = 'manual',
  resolveActor = () => null,
} = {}) {
  const party = partyId ? (partyStore?.get?.(partyId) ?? null) : null;
  if (!party) return { outcome: PARTY_NOT_FOUND };
  const isGM = viewer?.isGM === true;
  const owned = isGM ? [] : ownedMemberActors(party, viewer, resolveActor);
  if (!isGM && owned.length === 0) return { outcome: PARTY_NOT_FOUND };
  const context =
    party.enabled === true && realmsEnabled === true
      ? (locationService?.resolveCurrentRealms?.({ partyId: party.id }) ?? {})
      : {};
  return buildLocationSummaryForViewer({
    context,
    isGM,
    revealMode,
    discoveredRealmIds: unionDiscoveredRealmIds(owned),
  });
}
