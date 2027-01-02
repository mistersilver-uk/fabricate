/**
 * A GM realm and a player realm, each composed through `createJournalCommandsForFabricate` and the
 * default `createJournalAuthorityForFabricate`, joined by a socket relay. Each realm reads its own
 * `game` from an AsyncLocalStorage, so the GM's command runs as the GM while the player waits.
 * `startVersionedRun` stands in for the crafting engine the GM's `start` operation calls, and
 * `gm` and `player` add fields to each realm's crafting facade. `actors` are resolved by uuid
 * beside the player's own, and `world` adds fields to each realm's `game`.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

import { createJournalCommandsForFabricate } from '../../src/bootstrap/journalOperations.js';
import { JOURNAL_RUN_SOCKET_KIND } from '../../src/systems/journalRunCommands.js';
import { installUpdateSemantics, makeGetFlag } from '../view-lab/world/labFlags.js';

const GLOBALS = ['game', 'foundry', 'Hooks', 'fromUuid', 'ui', 'CONFIG', 'JournalEntry'];

/** The run-authority JournalEntry whose fixed-id claim page the Foundry adapter creates. */
export function authorityLedger() {
  const pages = new Map();
  const ledger = installUpdateSemantics({
    id: 'ledger',
    flags: { fabricate: { journalRunAuthorityLedger: true } },
    pages,
  });
  ledger.getFlag = makeGetFlag(ledger);
  ledger.createEmbeddedDocuments = async (_type, sources) =>
    sources
      .filter((source) => !pages.has(source._id))
      .map((source) => {
        const page = Object.assign(structuredClone(source), { id: source._id });
        page.getFlag = makeGetFlag(page);
        pages.set(page.id, page);
        return page;
      });
  ledger.deleteEmbeddedDocuments = async (_type, ids) =>
    ids.map((id) => [id, pages.get(id)]).flatMap(([id, page]) => (pages.delete(id) ? [page] : []));
  return ledger;
}

export function installGlobals(values) {
  const saved = GLOBALS.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, descriptor] of Object.entries(values)) {
    const writable = Object.hasOwn(descriptor, 'value');
    Object.defineProperty(globalThis, key, {
      configurable: true,
      ...descriptor,
      ...(writable && { writable }),
    });
  }
  return () => {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
}

/**
 * @returns {{traffic: Array, notices: Array, start: Function, send: Function, handled: Function,
 *   restore: Function, actor: object}} `traffic` lists each GM message as `[kind, acceptedByPlayer]`;
 *   `start()` sends the player's `start` command and `send(command, options)` any other, not
 *   interactive unless `options` says so, and `sendAsGm(command)` from the GM's client; `users`
 *   is the user directory both realms read; `handled()`
 *   resolves once the GM has answered the last one.
 */
export function bootstrapJournalRealms({
  startVersionedRun,
  gm: gmExtras = {},
  player: playerExtras = {},
  actors: extraActors = [],
  world = {},
}) {
  const store = new AsyncLocalStorage();
  const player = { id: 'player', isGM: false };
  const gm = { id: 'gm', isGM: true };
  const users = { activeGM: gm, get: (id) => [player, gm].find((user) => user.id === id) ?? null };
  const actor = {
    uuid: 'Actor.a',
    id: 'a',
    testUserPermission: (user, level) => level === 'OWNER' && user?.id === player.id,
  };
  const traffic = [];
  const notices = [];
  const services = {};
  let handled = Promise.resolve(null);
  const socket = {
    emit(_channel, message) {
      const senderId = (store.getStore() ?? realms.player).user.id;
      if (message.kind === JOURNAL_RUN_SOCKET_KIND.REQUEST) {
        handled = store.run(realms.gm, () => services.gm.handleSocketMessage(message, senderId));
        return;
      }
      const accepted = store.run(realms.player, () =>
        services.player.acceptReply(message, senderId)
      );
      traffic.push([message.kind, accepted]);
    },
  };
  const i18n = { localize: (key) => key };
  const realms = {
    player: { ...world, user: player, users, socket, i18n, journal: [] },
    gm: { ...world, user: gm, users, socket, i18n, journal: [authorityLedger()] },
  };
  const known = [actor, ...extraActors];
  let ids = 0;
  const notify = (level) => (text) => {
    notices.push([level, text]);
  };
  const restore = installGlobals({
    game: { get: () => store.getStore() ?? realms.player },
    foundry: { value: { utils: { randomID: () => `id-${++ids}` } } },
    Hooks: { value: { callAll: () => true } },
    fromUuid: { value: async (uuid) => known.find((entry) => entry.uuid === uuid) ?? null },
    ui: { value: { notifications: { info: notify('info'), warn: notify('warn') } } },
  });
  services.player = createJournalCommandsForFabricate({
    ...playerExtras,
    craftingEngine: { installVersionedRunAuthority: () => {} },
  });
  // Composed last, so the run-write progress sink is the GM's, as on the GM's own client.
  const nothingToReconstruct = { reconstructVersionedExecutions: async () => ({ success: true }) };
  const gmFabricate = {
    ...gmExtras,
    craftingEngine: {
      installVersionedRunAuthority: () => {},
      startVersionedRun,
      ...gmExtras.craftingEngine,
    },
    craftingRunManager: { ...nothingToReconstruct, ...gmExtras.craftingRunManager },
    gatheringRunManager: nothingToReconstruct,
  };
  services.gm = store.run(realms.gm, () => createJournalCommandsForFabricate(gmFabricate));
  gmFabricate.journalRunCommands = services.gm;
  const start = () =>
    services.player.executeJournalRunCommand(
      {
        actorUuid: actor.uuid,
        runType: 'crafting',
        runId: '',
        expectedRevision: 0,
        action: 'start',
        payload: { recipeId: 'recipe-1' },
      },
      { interactive: false }
    );
  const send = (command, { interactive = false } = {}) =>
    services.player.executeJournalRunCommand(
      { actorUuid: actor.uuid, runType: 'crafting', ...command },
      { interactive }
    );
  /** `command` sent from the GM's own client, as a GM answering for a character does. */
  const sendAsGm = (command) =>
    store.run(realms.gm, () =>
      services.gm.executeJournalRunCommand(
        { actorUuid: actor.uuid, runType: 'crafting', ...command },
        { interactive: false }
      )
    );
  return { traffic, notices, start, send, sendAsGm, users, handled: () => handled, restore, actor };
}
