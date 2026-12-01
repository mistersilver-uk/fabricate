/**
 * Compose the GM Session Supply adjustments over the one Journal run authority, whose ledger,
 * claim and queue they share; Foundry globals are read here, never in the service.
 */
import { EVENT_SCENE_SOCKET } from '../systems/eventSceneCoordinator.js';
import { readSupplyPolicy } from '../systems/iterative/sessionSupply.js';
import {
  applySessionAdjustments,
  createSessionAdjustAuthority,
} from '../systems/sessionAdjustAuthority.js';

/**
 * @param {{ fabricate: object, authority: object }} deps `authority` is the instance the Journal
 *   commands use; a second would be a second local queue racing the first for the claim page.
 * @returns {object} The service `Fabricate#adjustCraftingSessions` submits to.
 */
export function createSessionAdjustmentsForFabricate({ fabricate, authority }) {
  const runManager = fabricate.craftingRunManager;
  const readPolicy = (systemId) =>
    readSupplyPolicy(fabricate.craftingSystemManager?.getSystem(systemId)?.iterative, (time) =>
      runManager.durationToSeconds(time)
    );
  return createSessionAdjustAuthority({
    authority,
    currentUser: () => game.user ?? null,
    activeGM: () => game.users?.activeGM ?? null,
    getUser: (userId) => game.users?.get(userId) ?? null,
    emit: (message, options) => game.socket?.emit(EVENT_SCENE_SOCKET, message, options ?? {}),
    randomId: () => foundry.utils.randomID(),
    adjust: (request) =>
      applySessionAdjustments(request, {
        getActor: (actorId) => game.actors?.get(actorId) ?? null,
        readPolicy,
        now: () => runManager._nowWorldTime(),
      }),
  });
}
