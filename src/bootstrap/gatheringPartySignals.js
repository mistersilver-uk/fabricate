/**
 * The two party change signals, `fabricate.gathering.partyMembershipChanged` and
 * `partyRealmsChanged`, fired on each client for what that client's user may read. Each trigger
 * compares the state after every store has reloaded with this client's last snapshot.
 */

import { subscribeTravelMarkerMove } from '../canvas/travelMarkerMove.js';
import { GATHERING_HOOKS } from '../config/hooks.js';
import { FABRICATE_SETTINGS_NAMESPACE, SETTING_KEYS } from '../config/settings.js';
import { changedPartyRealms, membershipChange } from '../systems/gatheringPartySignalState.js';
import { runContainerDiffPaths } from '../systems/runFlagInvalidation.js';
import { hasByPath } from '../utils/objectPath.js';

import { resolvePooledActor } from './companionFacade.js';

const settingKey = (key) => `${FABRICATE_SETTINGS_NAMESPACE}.${key}`;
const PARTIES_KEY = settingKey(SETTING_KEYS.GATHERING_PARTIES);
/** World settings that can move a party's resolved realms without changing its members. */
const REALM_KEYS = new Set([
  settingKey(SETTING_KEYS.TRAVEL_CONFIG),
  settingKey(SETTING_KEYS.CRAFTING_SYSTEMS),
]);

/**
 * A member's discovered-realm flag, the legacy key included, and its ownership, in every
 * update-operator form; then a delete or replace of any namespace holding the flag, which a plain
 * write of that namespace is not, since it may carry only other flags.
 */
const READING_DIFF_PATHS = Object.freeze([
  ...[
    'flags.fabricate.fabricate.discoveredGatheringRealms',
    'flags.fabricate.fabricate.discoveredGatheringRegions',
    'ownership',
  ].flatMap(runContainerDiffPaths),
  ...['flags.fabricate.fabricate', 'flags.fabricate', 'flags']
    .flatMap(runContainerDiffPaths)
    .filter((path) => /(^|\.)(-=|==)[^.]+$/.test(path)),
]);

/** Whether an `updateActor` diff may touch a member's discoveries or who owns it. */
export const touchesPartyReading = (changes) =>
  Boolean(changes && typeof changes === 'object') &&
  READING_DIFF_PATHS.some((path) => hasByPath(changes, path));

/** How long a burst of Scene Region edits waits before one comparison runs. */
export const REGION_SETTLE_MS = 250;

/**
 * The signal state over `partyStore`. `readRealms(partyId)` answers the viewer's redacted current
 * realms or `{ outcome }`, `viewer()` the current user, and `callAll(hook, payload)` fires.
 */
export function createGatheringPartySignals({
  partyStore,
  readRealms,
  resolveActor,
  viewer,
  callAll,
  schedule = (run) => setTimeout(run, REGION_SETTLE_MS),
  cancel = (handle) => clearTimeout(handle),
}) {
  const seams = () => ({ viewer: viewer(), resolveActor, readRealms });
  let parties = partyStore?.list?.() ?? [];
  let fingerprints = changedPartyRealms(new Map(), parties, seams()).fingerprints;

  const announceRealms = () => {
    const changed = changedPartyRealms(fingerprints, parties, seams());
    fingerprints = changed.fingerprints;
    for (const partyId of changed.partyIds) {
      callAll(GATHERING_HOOKS.PARTY_REALMS_CHANGED, Object.freeze({ partyId }));
    }
  };
  const announceMembership = () => {
    const next = partyStore?.list?.() ?? [];
    const change = membershipChange(parties, next, seams());
    parties = next;
    if (!change) return;
    callAll(
      GATHERING_HOOKS.PARTY_MEMBERSHIP_CHANGED,
      Object.freeze({
        partyIds: Object.freeze(change.partyIds),
        actorUuids: Object.freeze(change.actorUuids),
      })
    );
  };
  const isMember = (uuid) =>
    parties.some(
      (party) => Array.isArray(party?.memberActorUuids) && party.memberActorUuids.includes(uuid)
    );
  const isMarker = (uuid) =>
    Boolean(uuid) && parties.some((party) => party?.travelActorUuid === uuid);
  let pendingRegionCompare = null;

  return {
    /** After the setting bridge has reloaded the stores for `key`. */
    onSettingChange(key) {
      if (key === PARTIES_KEY) announceMembership();
      if (key === PARTIES_KEY || REALM_KEYS.has(key)) announceRealms();
    },
    onActorUpdate(actor, changes) {
      if (isMember(actor?.uuid) && touchesPartyReading(changes)) announceRealms();
    },
    /** A member actor created or deleted: its discoveries and ownership come or go with it. */
    onActorPresence(actor) {
      if (isMember(actor?.uuid)) announceRealms();
    },
    onTravelMarkerMove(actorUuid) {
      if (isMarker(actorUuid)) announceRealms();
    },
    /** A Scene Region created, edited or deleted, perhaps under a marker: one compare per burst. */
    onRegionChange() {
      if (parties.every((party) => !party?.travelActorUuid)) return;
      if (pendingRegionCompare !== null) cancel(pendingRegionCompare);
      pendingRegionCompare = schedule(() => {
        pendingRegionCompare = null;
        guarded(announceRealms)();
      });
    },
    isMarker,
  };
}

/** A signal handler never throws into the Foundry hook that called it. */
function guarded(handler) {
  return (...args) => {
    try {
      handler(...args);
    } catch (error) {
      console.error('Fabricate | Failed to compare gathering parties', error);
    }
  };
}

/** Wire the signals for this client at `ready`; answers the setting-change leg the bridge calls. */
export function installGatheringPartySignals(fabricate) {
  let signals;
  try {
    signals = createGatheringPartySignals({
      partyStore: fabricate.gatheringPartyStore,
      readRealms: (partyId) => fabricate.getGatheringPartyCurrentRealms({ partyId }),
      // A member that does not resolve, or sits in a compendium, is skipped unnamed.
      resolveActor: resolvePooledActor,
      viewer: () => game.user,
      callAll: (hook, payload) => Hooks.callAll(hook, payload),
    });
  } catch (error) {
    console.error('Fabricate | Failed to start the gathering party signals', error);
    return () => {};
  }
  Hooks.on('updateActor', guarded(signals.onActorUpdate));
  for (const hook of ['createActor', 'deleteActor']) {
    Hooks.on(hook, guarded(signals.onActorPresence));
  }
  for (const hook of ['createRegion', 'updateRegion', 'deleteRegion']) {
    Hooks.on(hook, guarded(signals.onRegionChange));
  }
  subscribeTravelMarkerMove(guarded(signals.onTravelMarkerMove), { isMarker: signals.isMarker });
  return guarded(signals.onSettingChange);
}
