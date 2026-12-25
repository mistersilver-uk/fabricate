/**
 * Compose the internal companion operation authority over the Journal run authority it shares a
 * ledger, claim and local queue with, and wire in the effect executor and this browser's copy of
 * the ledger for its recovery pass. `./companionOperationFacade.js` publishes it; nothing here submits.
 */

import { consumerEffectRegistry } from '../systems/companionConsumerEffects.js';
import { createCompanionOperationAuthority } from '../systems/companionOperationAuthority.js';
import { createCompanionOperationEffectExecutor } from '../systems/companionOperationEffects.js';
import { createCompanionOperationStore } from '../systems/companionOperationStore.js';
import { createPartyCurrencyRelay } from '../systems/companionPartySocket.js';
import { EVENT_SCENE_SOCKET } from '../systems/eventSceneCoordinator.js';
import { isRunLedger } from '../systems/journalRunAuthority.js';

import { knowledgeGrantSeams } from './companionFacade.js';

/**
 * The effect kinds' world seams, from the bags the public credit, award and grant members use.
 * `resolveActor` answers world actors by id; the grant's two recipe seams are renamed as
 * `createCompanionEffectKinds` names them, since `resolveSystem` there takes a system id.
 * Consumer effects run through this page's handler registry.
 */
function companionEffectSeamsFor(fabricate) {
  const knowledge = knowledgeGrantSeams(fabricate);
  return {
    ...fabricate._worldCurrencySeams(),
    ...fabricate._componentAwardSeams(),
    resolveActor: (actorId) => fabricate._resolveCraftingActor(actorId),
    resolveRecipe: knowledge.resolveRecipe,
    resolveRecipeSystem: knowledge.resolveSystem,
    isKnowledgeObservable: knowledge.isObservable,
    readFlag: knowledge.readFlag,
    writeFlag: knowledge.writeFlag,
    consumerHandlers: consumerEffectRegistry,
  };
}

/**
 * An executor whose seams are read when each run, `probe` or `inspect` starts. An absent system, recipe,
 * knowledge-visibility or currency-config manager resolves nothing, which fails the effect before
 * any write; an absent crafting engine finds no stack, so an award creates a new item.
 */
export function createDeferredEffectExecutor(fabricate) {
  const current = () => createCompanionOperationEffectExecutor(companionEffectSeamsFor(fabricate));
  const execute = (run) => current()(run);
  execute.probe = (query) => current().probe(query);
  execute.inspect = (query) => current().inspect(query);
  execute.unregistered = (record) => current().unregistered(record);
  return Object.freeze(execute);
}

/** This browser's copy of the one Run Authority ledger, or `null`; no server call is made. */
function localRunLedger() {
  const ledgers = [...(game.journal ?? [])].filter(isRunLedger);
  return ledgers.length === 1 ? ledgers[0] : null;
}

/**
 * @param {{authority: object, fabricate: object}} deps `authority` is the one instance the Journal
 *   commands also use; a second instance would be a second local queue racing the first for the
 *   same claim page. `fabricate` supplies the effect seams.
 * @returns {object} The internal companion operation service.
 */
export function createCompanionOperationsForFabricate({ authority, fabricate }) {
  return createCompanionOperationAuthority({
    authority,
    createStore: createCompanionOperationStore,
    currentUser: () => game.user ?? null,
    activeGM: () => game.users?.activeGM ?? null,
    getUser: (userId) => game.users?.get(userId) ?? null,
    emit: (message, options) => game.socket?.emit(EVENT_SCENE_SOCKET, message, options ?? {}),
    randomId: () => foundry.utils.randomID(),
    clock: () => Date.now(),
    executor: createDeferredEffectExecutor(fabricate),
    readLocalLedger: localRunLedger,
  });
}

/** The relayed party currency read, on the same socket; the GM side answers through `fabricate`. */
export function createPartyCurrencyRelayForFabricate(fabricate) {
  return createPartyCurrencyRelay({
    currentUser: () => game.user ?? null,
    activeGM: () => game.users?.activeGM ?? null,
    getUser: (userId) => game.users?.get(userId) ?? null,
    emit: (message, options) => game.socket?.emit(EVENT_SCENE_SOCKET, message, options ?? {}),
    randomId: () => foundry.utils.randomID(),
    answer: (request, sender) => fabricate._answerPartyCurrency(request, sender),
  });
}
