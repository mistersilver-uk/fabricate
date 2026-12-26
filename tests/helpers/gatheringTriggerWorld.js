/**
 * A versioned gathering world for the trigger-fact tests, wired as production composes it
 * (`src/bootstrap/composeServices.js`): a real GatheringEngine, GatheringRunManager and Journal
 * command service pair (player and GM, socket relayed), with `installGatheringJournalRunAuthority`
 * given the production `evaluatePreparedRunCheck`. The doubles are Foundry's globals, a
 * term-bearing `Roll` whose terms carry their totals as an evaluated core Roll's do, and the
 * library store's two reads. Every socket message, hook payload and chat card is kept.
 */
import { SETTING_KEYS } from '../../src/config/settings.js';
import { createGatheringResultCreator } from '../../src/gatheringResultCreation.js';
import { evaluatePreparedRunCheck } from '../../src/systems/checkRoll.js';
import { GatheringBlindRunStore } from '../../src/systems/GatheringBlindRunStore.js';
import { GatheringRunManager } from '../../src/systems/GatheringRunManager.js';
import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
  JOURNAL_RUN_SOCKET_KIND,
} from '../../src/systems/journalRunCommands.js';
import { executePublicGather } from '../../src/systems/publicGatheringAttempt.js';

import {
  buildEngine,
  compendiumSourceItem,
  GatheringDocumentActor,
  gatheringFixture,
} from './real-gathering-attempt.js';
import { replicatedAuthorityFixture } from './replicatedJournalAuthority.js';
import { installTermBearingRoll } from './termBearingRoll.js';

export const GM = Object.freeze({ id: 'gm', isGM: true });
export const PLAYER = Object.freeze({ id: 'user-gathering', isGM: false });
const HERB_UUID = 'Compendium.fixture.materials.Item.herb';
const HERB = compendiumSourceItem({ uuid: HERB_UUID, name: 'Herb', img: 'icons/herb.webp' });
const COMPONENTS = [
  { id: 'herb', name: 'Herb', img: 'icons/herb.webp', registeredItemUuid: HERB_UUID },
];

/** Two flat entries (+2, and +3 from roll data) and one rolling entry (1d4, which rolls 3). */
export const LIBRARY = Object.freeze([
  { id: 'steady', label: 'Steady hands', expression: '2' },
  { id: 'keen', label: 'Keen eye', expression: '@abilities.wis.mod' },
  { id: 'lucky', label: 'Lucky', expression: '1d4' },
]);

const GLOBAL_KEYS = ['game', 'foundry', 'ChatMessage', 'Hooks', 'fromUuidSync'];

/** What a hook or chat card carries, as JSON: functions dropped and a repeated object cut. */
export function serialized(value) {
  const seen = new WeakSet();
  return JSON.stringify(value, (_key, entry) => {
    if (typeof entry === 'function') return undefined;
    if (entry && typeof entry === 'object') {
      if (seen.has(entry)) return '[repeated]';
      seen.add(entry);
    }
    return entry;
  });
}

function setGlobal(key, value) {
  Object.defineProperty(globalThis, key, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}

/**
 * Each evaluated top-level term's `total`, as core sets it: a number's own value, and a
 * parenthesised or function term's sub-roll. The term-bearing double leaves them unset.
 */
const withTermTotals = (Base) =>
  class TermTotalRoll extends Base {
    async evaluate(options) {
      await super.evaluate(options);
      for (const term of this.terms) {
        if (term.constructor.name === 'NumericTerm') term.total = term.number;
        else if (term.total == null && typeof term.term === 'string') {
          term.total = (await new this.constructor(term.term).evaluate()).total;
        }
      }
      return this;
    }
  };

/**
 * Install Foundry's globals and the dice; every die rolls its middle face (a d20 rolls 11, a
 * d4 rolls 3). Answers what the world emitted and the undo, which the caller runs after the test.
 */
export function installTriggerGlobals({ actor = null } = {}) {
  const saved = Object.fromEntries(GLOBAL_KEYS.map((key) => [key, globalThis[key]]));
  const emitted = { chat: [], hooks: [], rolls: [] };
  setGlobal('game', {
    user: PLAYER,
    users: new Map([
      [GM.id, GM],
      [PLAYER.id, PLAYER],
    ]),
    actors: actor ? [actor] : [],
    time: { worldTime: 100 },
    settings: { get: () => 'publicroll' },
    fabricate: {
      getCharacterLibrariesStore: () => ({
        isSeeded: () => true,
        listModifiers: () => structuredClone(LIBRARY),
      }),
    },
  });
  let sequence = 0;
  setGlobal('foundry', {
    utils: {
      randomID: () => `fid-${++sequence}`,
      deepClone: (value) => structuredClone(value),
      getProperty: (object, path) =>
        String(path)
          .split('.')
          .reduce((value, key) => value?.[key], object),
      setProperty: (object, path, value) => {
        const keys = String(path).split('.');
        const leaf = keys.pop();
        keys.reduce((node, key) => (node[key] ??= {}), object)[leaf] = value;
        return object;
      },
    },
  });
  setGlobal('fromUuidSync', (uuid) => (uuid === HERB_UUID ? HERB : null));
  setGlobal('ChatMessage', {
    getSpeaker: ({ actor: speaker } = {}) => ({ alias: speaker?.name ?? null }),
    create: async (data) => {
      emitted.chat.push(serialized(data));
      return data;
    },
  });
  const hook = (name, ...args) => {
    emitted.hooks.push({ name, args: serialized(args) });
  };
  setGlobal('Hooks', { call: hook, callAll: hook, on: () => 0, off: () => {} });
  const dice = installTermBearingRoll({
    extend: (Base) =>
      class RecordedRoll extends withTermTotals(Base) {
        async evaluate(options) {
          await super.evaluate(options);
          if (/1d20/.test(this.formula)) emitted.rolls.push(this);
          return this;
        }

        async toMessage(data = {}) {
          emitted.chat.push(serialized({ ...data, formula: this.formula }));
          return {};
        }
      },
  });
  const restore = () => {
    dice.restore();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete globalThis[key];
      else setGlobal(key, value);
    }
  };
  return { emitted, restore };
}

/**
 * A gathering check in `mode` over the library (or its `ids`) under `policy`, at DC 15, its
 * `slot` patch merged in. A Routed task awards on its Yield tier.
 */
export function triggerFixture(mode, { policy = 'addAll', slot = {}, ids = null } = {}) {
  const fixture = gatheringFixture({
    mode,
    components: COMPONENTS,
    resultGroups: [
      {
        id: 'win',
        name: mode === 'routed' ? 'Yield' : 'Success',
        results: [{ id: 'r', componentId: 'herb', quantity: 1 }],
      },
    ],
    failureResultPolicy: 'never',
  });
  fixture.task.checkEnabled = true;
  const checks = fixture.system.gatheringCraftingCheck;
  checks[mode] = { ...checks[mode], rollFormula: '1d20', dc: 15, ...slot };
  checks.defaultModifierPolicy = policy;
  checks.defaultModifierIds = ids ?? LIBRARY.map(({ id }) => id);
  return fixture;
}

/** Player requests; the elected GM describes, evaluates and executes over a relayed socket. */
export function triggerWorld(mode, options = {}) {
  const { system, environment, task, taskId } = triggerFixture(mode, options);
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: [PLAYER.id] });
  actor.getRollData = () => ({ abilities: { wis: { mod: 3 } } });
  const globals = installTriggerGlobals({ actor });
  const clock = { now: 1000, worldTime: 100 };
  let runSequence = 0;
  const runManager = new GatheringRunManager({
    randomID: () => `run-${++runSequence}`,
    nowWorldTime: () => clock.worldTime,
    getUserId: () => PLAYER.id,
    getActors: () => [actor],
  });
  const publications = [];
  const engine = buildEngine({
    system,
    store: { list: () => [environment], get: (id) => (id === environment.id ? environment : null) },
    actor,
    viewer: PLAYER,
    runManager,
    publications,
    nowWorldTime: () => clock.worldTime,
    createResultCreator: createGatheringResultCreator,
    rollD100: () => 1,
    stageJournal: [],
  });
  // The GM-only blind record, kept as the world setting keeps it.
  const blindRecords = new Map([[SETTING_KEYS.GATHERING_BLIND_RUNS, {}]]);
  engine.installBlindRunStore({
    store: new GatheringBlindRunStore({
      getSetting: (key) => blindRecords.get(key),
      setSetting: async (key, value) => blindRecords.set(key, structuredClone(value)),
      settingKey: SETTING_KEYS.GATHERING_BLIND_RUNS,
      isActiveGM: () => true,
      isRunActive: () => true,
      nowWorldTime: () => clock.worldTime,
    }),
  });
  const users = new Map([
    [GM.id, GM],
    [PLAYER.id, PLAYER],
  ]);
  const socket = [];
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine,
    runManager,
    getService: () => services.gm,
    getUser: (id) => users.get(id) ?? null,
  });
  const relay = (message) => {
    socket.push(structuredClone(message));
    const toGm = message.kind === JOURNAL_RUN_SOCKET_KIND.REQUEST;
    queueMicrotask(() =>
      toGm
        ? services.gm.handleSocketMessage(message, PLAYER.id)
        : services.player.handleSocketMessage(message, GM.id)
    );
  };
  let requestSequence = 0;
  const authority = replicatedAuthorityFixture({ now: () => clock.now }).authority;
  const make = (user) =>
    createJournalRunCommandService({
      authority,
      operations: { gathering: operations },
      currentUser: () => user,
      activeGM: () => GM,
      getUser: (id) => users.get(id) ?? null,
      resolveUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
      emit: relay,
      randomId: () => `${user.id}-${++requestSequence}`,
      timeoutMs: 2000,
      now: () => clock.now,
      promptCheck: async () => options.answer ?? { confirmed: true },
      postRollHandoff: async () => ({ success: true }),
    });
  services.gm = make(GM);
  services.player = make(PLAYER);
  installGatheringJournalRunAuthority({
    engine,
    service: services.player,
    evaluatePreparedRunCheck,
  });
  const handle = services.gm.handleSocketMessage;
  services.gm.handleSocketMessage = (...args) => {
    game.user = GM;
    return Promise.resolve(handle(...args)).finally(() => {
      game.user = PLAYER;
    });
  };
  /** A player's gather of the task, or, with `blind`, of whatever the site picks. */
  const gather = ({ blind = false } = {}) =>
    executePublicGather({
      requestStart: () =>
        engine.requestStart({
          actor,
          environmentId: environment.id,
          taskId: blind ? null : taskId,
          lifecycleVersion: 1,
          completionMode: 'manual',
        }),
      actor,
      executeCommand: (command, commandOptions) =>
        services.player.executeJournalRunCommand(command, commandOptions),
      interactive: true,
      additionalDice: 0,
    });
  /** The engine's private descriptor for `taskId` (or a blind waiting id). */
  const describe = (runTaskId = taskId) =>
    engine._versionedCheckDescriptor({
      actor,
      run: { taskId: runTaskId },
      system,
      environment,
      task,
    });
  return {
    ...globals,
    engine,
    actor,
    system,
    environment,
    task,
    gather,
    describe,
    socket,
    publications,
    blindRecords: () => blindRecords.get(SETTING_KEYS.GATHERING_BLIND_RUNS),
  };
}
