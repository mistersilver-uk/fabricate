/**
 * The wiring probes `tests/bootstrap/fabricate-boot-contract.test.js` runs against one real boot:
 * identities the composition root hands its collaborators, the single-writer gates
 * asked as three users, and the boot-registered hook and socket handlers called with core-shaped
 * payloads. Every spy is restored, so the descriptors the contract measures afterwards are intact.
 */

/** The listener `main.js` registered for one hook event, or `null` when it registered none. */
export function handlerOf(event) {
  const entry = [...globalThis.Hooks.registrations.values()].find((row) => row.event === event);
  return entry?.handler ?? null;
}

/** Replace one member with a recorder, returning the restore; a prototype member is shadowed. */
function spyOn(target, name, replacement) {
  const own = Object.getOwnPropertyDescriptor(target, name);
  target[name] = replacement;
  return () => (own ? Object.defineProperty(target, name, own) : delete target[name]);
}

/** An identity claim that cannot pass on two absent operands. */
const sameLiveObject = (actual, expected) => expected != null && actual === expected;

/** What the composition root hands each engine, and which listeners share one handler. */
export function wiringReferences(facade, runtime) {
  const engine = runtime.getGatheringEngine();
  const took = (field, expected) => sameLiveObject(engine?.[field], expected);
  return {
    gatheringEngineTookEnvironmentStore: took('environmentStore', facade.gatheringEnvironmentStore),
    gatheringEngineTookRunManager: took('runManager', facade.gatheringRunManager),
    gatheringEngineTookRichState: took('richState', facade.gatheringRichStateService),
    gatheringEngineTookEvaluator: took('evaluator', facade.gatheringGateAndCheckEvaluator),
    gatheringEngineTookSystemManager: took('systemManager', facade.craftingSystemManager),
    gatheringEngineTookSelectableActors: took(
      'getSelectableActors',
      runtime.getGatheringSelectableActors
    ),
    gatheringEngineTookRunViewer: took('getRunViewer', runtime.getGatheringRunViewer),
    gatheringEngineTookLocalize: took('localize', runtime.localizeGathering),
    gatheringEngineTookLocationResolver: took('locationResolver', facade.gatheringLocationService),
    gatheringEngineTookTravelStore: took('travelStore', facade.gatheringRealmStore),
    gatheringEngineTookBlindRunStore: took('blindRunStore', facade.gatheringBlindRunStore),
    gatheringEngineTookComplicationWriter: took(
      'complicationDeliveryWriter',
      facade.complicationDeliveryWriter
    ),
    gatheringEngineTookPauseCheck: took('isGamePaused', runtime.isCurrentWorldPaused),
    gatheringEngineSelectsByOwnership: selectsByOwnership(engine),
    gatheringEngineTookJournalAuthority: engine?.versionedRunAuthority != null,
    gatheringEngineHasToolSeams:
      typeof engine?.toolAvailability?.check === 'function' &&
      typeof engine?.toolBreakage?.plan === 'function',
    recipeManagerResolvesLiveSystemManager: sameLiveObject(
      facade.recipeManager?._getCraftingSystemManager?.(),
      facade.craftingSystemManager
    ),
    recipeManagerResolvesLiveSystem: resolvesLiveSystem(facade),
    currencyStoreIsTheWorldStore:
      facade.currencyConfigStore instanceof facade.api.CurrencyConfigStore,
    richStateDepletesThroughWriter: probeDepletionSeam(facade),
    createSettingSharesUpdateSettingListener: sameLiveObject(
      handlerOf('createSetting'),
      handlerOf('updateSetting')
    ),
    journalPageDeleteSharesCreateRefresh: sameLiveObject(
      handlerOf('deleteJournalEntryPage'),
      handlerOf('createJournalEntryPage')
    ),
    userConnectedSharesUpdateUserBootstrap: sameLiveObject(
      handlerOf('userConnected'),
      handlerOf('updateUser')
    ),
  };
}

/** Whether the engine's attempt predicate is the per-user ownership rule, asked of two players. */
function selectsByOwnership(engine) {
  const owner = { id: 'probe-owner', isGM: false };
  const stranger = { id: 'probe-stranger', isGM: false };
  const actor = { testUserPermission: (user, level) => level === 'OWNER' && user === owner };
  return (
    engine?.isActorSelectable?.({ actor, viewer: owner }) === true &&
    engine.isActorSelectable({ actor, viewer: stranger }) === false
  );
}

/** Whether the recipe manager's system resolver answers the live manager's own record. */
function resolvesLiveSystem(facade) {
  const [first] = facade.craftingSystemManager.getSystems();
  const expected = facade.craftingSystemManager.getSystem(first?.id);
  return sameLiveObject(facade.recipeManager.getCraftingSystem?.(first?.id), expected);
}

/** Whether the rich-state node service's depletion seam reaches the GM-routed writer. */
function probeDepletionSeam(facade) {
  const reached = [];
  const writer = facade.gatheringNodeDepletionWriter;
  const restore = spyOn(writer, 'deplete', (payload) => reached.push(payload));
  try {
    facade.gatheringRichStateService?.nodeService?.depleteEnvironmentNode?.({ probe: true });
  } finally {
    restore();
  }
  return reached.length === 1 && reached[0].probe === true;
}

/** A connected role-3 ASSISTANT: `isGM` holds for it in core, and it is never `activeGM` here. */
export const ASSISTANT_GM = Object.freeze({
  id: 'user-lab-assistant-gm',
  name: 'Assistant GM',
  isGM: true,
  role: 3,
  active: true,
});

/** Run `work` as `user`, awaited, so an async pass meets one user throughout; the lab GM returns. */
export async function asLabUser(user, work) {
  const game = globalThis.game;
  const previous = game.user;
  game.user = user;
  try {
    return await work();
  } finally {
    game.user = previous;
  }
}

const RECORDED_CONSOLE = Object.freeze(['info', 'debug', 'log', 'warn', 'error']);
const RECORDED_NOTIFICATIONS = Object.freeze(['info', 'warn', 'error']);

/**
 * Run `work` with every console level and notification channel recorded rather than printed.
 *
 * @returns {Promise<{posted: Array, logged: Array, result: unknown}>} `[level, message, options]`
 * per notification and `[level, ...args]` per console line.
 */
export async function recordNoticeOutput(work) {
  const posted = [];
  const logged = [];
  const originalConsole = Object.fromEntries(
    RECORDED_CONSOLE.map((level) => [level, console[level]])
  );
  const { notifications } = globalThis.ui;
  for (const level of RECORDED_CONSOLE) {
    console[level] = (...args) => logged.push([level, ...args]);
  }
  const post = (level) => (message, options) => posted.push([level, message, options]);
  globalThis.ui.notifications = {
    ...notifications,
    ...Object.fromEntries(RECORDED_NOTIFICATIONS.map((level) => [level, post(level)])),
  };
  try {
    return { posted, logged, result: await work() };
  } finally {
    Object.assign(console, originalConsole);
    globalThis.ui.notifications = notifications;
  }
}

/** Ask each wired single-writer gate as the active GM, an assistant GM and a player. */
export function probeGmGates(facade, runtime) {
  const game = globalThis.game;
  // The lab GM is `game.users.activeGM`, standing in for the role-4 GAMEMASTER.
  const activeGm = game.user;
  const assistantGm = ASSISTANT_GM;
  const player = game.users.get('user-lab-player');
  const gates = {
    gatheringResumeTimedRuns: () => runtime.getGatheringEngine().resumeTimedRuns(),
    craftingRunResume: () => facade.craftingRunManager._isPrimaryGM(),
    salvageRunResume: () => facade.salvageRunManager._isPrimaryGM(),
  };
  const askAs = (user, gate) => {
    game.user = user;
    try {
      return gate();
    } finally {
      game.user = activeGm;
    }
  };
  return Object.fromEntries(
    Object.entries(gates).map(([name, gate]) => [
      name,
      {
        activeGmAllowed: askAs(activeGm, gate) === true,
        assistantGmRefused: askAs(assistantGm, gate) === false,
        playerRefused: askAs(player, gate) === false,
      },
    ])
  );
}

/** Which collaborator each replicated-setting key reaches through the shared bridge listener. */
export function probeSettingBridge(facade) {
  const reached = [];
  const record = (name) => () => {
    reached.push(name);
    return false;
  };
  const restores = [
    spyOn(facade.craftingSystemManager, 'reload', record('craftingSystemManager.reload')),
    spyOn(facade.recipeManager, 'reload', record('recipeManager.reload')),
    spyOn(facade.gatheringEnvironmentStore, 'load', record('gatheringEnvironmentStore.load')),
  ];
  try {
    const bridge = handlerOf('createSetting');
    for (const key of ['craftingSystems', 'recipes', 'gatheringEnvironments']) {
      bridge({ key: `fabricate.${key}` }, {}, 'user-lab-gm');
    }
  } finally {
    for (const restore of restores) restore();
  }
  return reached;
}

/** One world actor the Post-goal Rest scan reads, with `getActiveRuns` recording its reads. */
function spyOnRestScan(facade, record) {
  const actor = { id: 'probe-actor' };
  return [
    spyOn(globalThis.game, 'actors', [actor]),
    spyOn(facade.craftingRunManager, 'getActiveRuns', (read) => {
      record(read.id);
      return [];
    }),
  ];
}

/** What one `updateWorldTime` reaches, the handler dispatching without awaiting. */
export async function probeWorldTimeDispatch(facade, runtime) {
  const reached = {};
  const record = (name) => (argument) => {
    reached[name] = [...(reached[name] ?? []), argument];
  };
  const engine = runtime.getGatheringEngine();
  const restores = [
    spyOn(facade.craftingRunManager, 'processWorldTime', record('craftingRuns')),
    spyOn(facade.craftingEngine, 'processVersionedWorldTime', record('versionedCrafting')),
    spyOn(facade.craftingEngine, 'processPendingSalvageRuns', record('salvage')),
    spyOn(engine, 'processWorldTime', record('gathering')),
    ...spyOnRestScan(facade, record('iterativeRests')),
  ];
  const tick = () => new Promise((settle) => setTimeout(settle, 0));
  try {
    handlerOf('updateWorldTime')(4242, 1, {}, 'user-lab-gm');
    await tick();
    // Guarded: a crafting processor that throws must not starve the gathering one.
    restores.push(
      spyOn(facade.craftingRunManager, 'processWorldTime', () => {
        throw new Error('probe: the crafting processor failed');
      })
    );
    const { error } = console;
    console.error = () => {};
    try {
      handlerOf('updateWorldTime')(4343, 1, {}, 'user-lab-gm');
      await tick();
    } finally {
      console.error = error;
    }
  } finally {
    for (const restore of restores.reverse()) restore();
  }
  return reached;
}

/** The `/craft <name>` chat command, answered through the public craft facade. */
export function probeCraftCommand(facade) {
  const game = globalThis.game;
  const actor = { id: 'probe-actor' };
  const recipe = { id: 'probe-recipe' };
  const crafted = [];
  const previousCharacter = game.user.character;
  game.user.character = actor;
  const restores = [
    spyOn(facade, 'craft', (...args) => {
      crafted.push(args);
      return Promise.resolve({ success: true, message: 'crafted' });
    }),
    spyOn(facade.recipeManager, 'getRecipes', () => [recipe]),
  ];
  try {
    const answer = handlerOf('chatMessage')(globalThis.ui?.chat ?? {}, '/craft Probe Recipe', {
      speaker: {},
      user: game.user.id,
    });
    return {
      suppressesChat: answer === false,
      delegatesToFacadeCraft:
        crafted.length === 1 && crafted[0][0] === actor && crafted[0][1] === recipe,
    };
  } finally {
    game.user.character = previousCharacter;
    for (const restore of restores) restore();
  }
}

/** One addressed complication, as a delivery payload carries it. */
const PROBE_COMPLICATION = Object.freeze({
  componentId: 'c',
  complicationId: 'k',
  resultId: 'r',
  activity: 'salvage',
  bucket: 'stageMissed',
});

/** What the composed complication writer emits from a player client, and what it mints. */
export function probeComplicationWriter(facade) {
  const game = globalThis.game;
  const activeGm = game.user;
  const emitted = [];
  const restores = [
    spyOn(globalThis.foundry.utils, 'randomID', () => 'minted-probe'),
    spyOn(game.socket, 'emit', (...args) => emitted.push(args)),
  ];
  game.user = game.users.get('user-lab-player');
  try {
    facade.complicationDeliveryWriter.deliver({
      craftingSystemId: 'probe-system',
      actorUuid: 'Actor.probe',
      complications: [PROBE_COMPLICATION],
    });
  } finally {
    game.user = activeGm;
    for (const restore of restores) restore();
  }
  return { channel: emitted[0]?.[0] ?? null, resolutionId: emitted[0]?.[1]?.resolutionId ?? null };
}

/** A console line reduced to its links and the API names it cites (dotted or camelCase). */
export function citedNames(line) {
  const text = String(line);
  const links = text.match(/\bhttps?:\/\/\S+/g) ?? [];
  const names = text
    .replaceAll(/\bhttps?:\/\/\S+/g, '')
    .match(/\b[a-z]\w*(?:\.\w+)*/g)
    ?.filter((token) => /[A-Z.]/.test(token));
  return links.length > 0 ? { names: names ?? [], links } : (names ?? []);
}

/** The inbound depletion and complication routes on the one `module.fabricate` listener. */
export function probeSocketRoutes(facade, listener) {
  const sender = 'user-lab-player';
  const warned = [];
  const originalWarn = console.warn;
  console.warn = (_message, details) => warned.push(details ?? {});
  const depleted = [];
  const restore = spyOn(
    facade.gatheringRichStateService,
    'applyEnvironmentNodeDepletion',
    (args) => {
      depleted.push(args);
      if (args.taskId === 'throws') throw new Error('the apply failed');
    }
  );
  const deplete = (taskId) =>
    listener({ action: 'gatheringNodeDeplete', environmentId: 'env', taskId }, sender);
  const complication = (resolutionId) =>
    listener(
      {
        action: 'complicationDeliver',
        craftingSystemId: 'probe-system',
        actorUuid: 'Actor.probe-missing',
        resolutionId,
        complications: [PROBE_COMPLICATION],
      },
      sender
    );
  // A refusal is told apart by the structured details it logs, never by its wording. Both
  // addressed-actor refusals (unresolvable, not owned) log `actorUuid`, so they count as one.
  const holds = (details, key) => typeof details === 'object' && Object.hasOwn(details, key);
  const count = (...keys) =>
    warned.filter((details) => keys.every((key) => holds(details, key))).length;
  const companionKinds = [];
  // The composed service is frozen, so the probe stands a recorder in for it on the facade.
  const restoreCompanion = spyOn(facade, 'companionOperations', {
    handleSocketMessage: (payload) => companionKinds.push(payload.kind),
  });
  try {
    for (const kind of ['request', 'reply']) {
      listener({ kind: `fabricate.companionOperation.${kind}` }, sender);
    }
    let depletionThrowContained = true;
    try {
      deplete('throws');
    } catch {
      depletionThrowContained = false;
    }
    // The action is retired: nothing applies it, and its sender is warned about once a window.
    for (let index = 0; index < 30; index += 1) deplete(`task-${index}`);
    complication('resolution-0');
    const appliedOnce = count('actorUuid');
    complication('resolution-0');
    const afterDuplicate = count('actorUuid');
    for (let index = 1; index <= 100; index += 1) complication(`resolution-${index}`);
    return {
      depletionThrowContained,
      retiredDepletionsApplied: depleted.length,
      retiredActionWarnings: count('action', 'senderId'),
      complicationDuplicateDropped: appliedOnce === 1 && afterDuplicate === 1,
      complicationActorRefusals: count('actorUuid'),
      complicationRateLimitRefusals: count('senderId', 'craftingSystemId'),
      companionOperationKindsRouted: companionKinds,
    };
  } finally {
    restoreCompanion();
    restore();
    console.warn = originalWarn;
  }
}

/**
 * Record the `fabricate:` startup marks, and the ready-time order of the first world-time pass
 * against `fabricate.ready` (which the `callAll` recorder appends).
 */
export async function installReadyRecorders(loadModule) {
  const { performance } = globalThis;
  const { mark } = performance;
  const startupMarks = [];
  const readySequence = [];
  const restores = [
    spyOn(performance, 'mark', function recordMark(name, ...rest) {
      if (String(name).startsWith('fabricate:')) startupMarks.push(name);
      return mark.call(this, name, ...rest);
    }),
  ];
  for (const [path, className, method, label] of READY_MARKERS) {
    const { prototype } = (await loadModule(path))[className];
    const original = prototype[method];
    restores.push(
      spyOn(prototype, method, function recordReadyStep(...args) {
        readySequence.push(label);
        return original.apply(this, args);
      })
    );
  }
  const restore = () => {
    for (const undo of restores.reverse()) undo();
  };
  return { startupMarks, readySequence, restore };
}

/** The ready-time steps whose relative order is load-bearing, each recorded on its prototype. */
const READY_MARKERS = Object.freeze([
  [
    '/src/systems/CraftingSystemManager.js',
    'CraftingSystemManager',
    'initialize',
    'craftingSystemManager.initialize',
  ],
  [
    '/src/systems/GatheringEnvironmentStore.js',
    'GatheringEnvironmentStore',
    'load',
    'gatheringEnvironmentStore.load',
  ],
  [
    '/src/systems/CraftingRunManager.js',
    'CraftingRunManager',
    'processWorldTime',
    'craftingRuns.processWorldTime',
  ],
]);

/** The run-cleanup seams the environment store was handed, each reaching the run manager. */
export function probeEnvironmentRunCleanup(facade) {
  const reached = [];
  const runs = facade.gatheringRunManager;
  const record =
    (name) =>
    (...args) =>
      reached.push([name, ...args]);
  const restores = ['removeRunsForSystem', 'removeRunsForEnvironment', 'removeRunsForTask'].map(
    (name) => spyOn(runs, name, record(name))
  );
  try {
    const cleanup = facade.gatheringEnvironmentStore.runCleanup;
    cleanup.removeRunsForSystem('system-probe');
    cleanup.removeRunsForEnvironment('environment-probe');
    cleanup.removeRunsForTask('task-probe', { probe: true });
  } finally {
    for (const restore of restores) restore();
  }
  return reached;
}

const nextTask = () => new Promise((settle) => setTimeout(settle, 0));

/**
 * Which journal-authority seam each boot-registered document and user hook reaches. A user hook
 * bootstraps, then the Post-goal Rest scan reads the world's actors; a rejected bootstrap skips it.
 */
export async function probeJournalAuthorityHooks(facade) {
  const reached = [];
  const commands = facade.journalRunCommands;
  let bootstrapped = () => Promise.resolve();
  const restores = [
    spyOn(commands, 'refreshJournalRunAuthorityAvailability', () => reached.push('refresh')),
    spyOn(commands, 'bootstrapJournalRunAuthority', () => {
      reached.push('bootstrap');
      return bootstrapped();
    }),
    ...spyOnRestScan(facade, () => {
      reached.push('rest-scan');
    }),
  ];
  const user = globalThis.game.user;
  const { error } = console;
  try {
    for (const [event, args] of [
      ['createJournalEntryPage', [{}, {}, 'user-lab-gm']],
      ['deleteJournalEntryPage', [{}, {}, 'user-lab-gm']],
      ['updateUser', [user, { active: true }, {}, 'user-lab-gm']],
      ['userConnected', [user, true]],
    ]) {
      handlerOf(event)?.(...args);
      await nextTask();
    }
    bootstrapped = () => Promise.reject(new Error('probe: the bootstrap failed'));
    console.error = () => {};
    handlerOf('userConnected')?.(user, true);
    await nextTask();
  } finally {
    console.error = error;
    for (const restore of restores) restore();
  }
  return reached;
}

/** How many times the Post-goal Rest scan read the world's actors for each user a hook fired as. */
export async function probeRestScanGate(facade) {
  const reads = [];
  const restores = [
    spyOn(facade.journalRunCommands, 'bootstrapJournalRunAuthority', () => Promise.resolve()),
    ...spyOnRestScan(facade, (id) => {
      reads.push(id);
    }),
  ];
  const game = globalThis.game;
  const asUser = async (user) => {
    reads.length = 0;
    await asLabUser(user, async () => {
      handlerOf('updateUser')?.(user, { active: true }, {}, 'user-lab-gm');
      await nextTask();
    });
    return reads.length;
  };
  try {
    return {
      activeGm: await asUser(game.user),
      assistantGm: await asUser(ASSISTANT_GM),
      player: await asUser(game.users.get('user-lab-player')),
    };
  } finally {
    for (const restore of restores) restore();
  }
}

/**
 * The scene gate asked for an environment on scene B while this client views scene A:
 * a remote requester viewing B is judged on B, and this client's own user on its canvas.
 */
export function probeGatheringSceneFollowsRequester(runtime) {
  const game = globalThis.game;
  const sceneA = { id: 'probe-scene-a', uuid: 'Scene.probe-scene-a' };
  const sceneB = { id: 'probe-scene-b', uuid: 'Scene.probe-scene-b' };
  const actor = { getDependentTokens: () => [{ parent: sceneB }] };
  const ask = (viewer) => {
    const answer = runtime.getGatheringEngine().sceneAccess.canAttempt({
      environment: { sceneUuid: sceneB.uuid },
      actor,
      viewer,
    });
    return answer.allowed ? 'allowed' : answer.messageKey;
  };
  const restores = [
    spyOn(game, 'scenes', { current: sceneA, get: (id) => (id === sceneB.id ? sceneB : null) }),
    spyOn(game.user, 'viewedScene', sceneB.id),
  ];
  try {
    return {
      remoteViewerOnSceneB: ask({ id: 'probe-remote-player', viewedScene: sceneB.id }),
      currentUserViewingSceneB: ask(game.user),
    };
  } finally {
    for (const restore of restores) restore();
  }
}

/** The system ids the engine's result creator asks the LIVE crafting system manager for. */
export async function probeGatheringResultCreator(facade, runtime) {
  const asked = [];
  const manager = facade.craftingSystemManager;
  const restore = spyOn(manager, 'getSystem', (id) => {
    asked.push(id);
    return null;
  });
  try {
    await runtime.getGatheringEngine().resultCreator.plan({
      system: { id: 'probe' },
      resultGroups: [{ results: [{ componentId: 'x' }] }],
    });
  } finally {
    restore();
  }
  return asked;
}

/** The composed importer's fields, each swapped for a recorder AFTER construction. */
const IMPORTER_SEAM_FIELDS = Object.freeze([
  'gatheringEnvironmentStore',
  'gatheringRealmStore',
  'componentScopeStore',
  'essenceScopeStore',
  'toolScopeStore',
]);

/**
 * What the shared importer's seams reach, with the arguments they forward, once each facade field
 * has been replaced, which only a LAZY seam follows; what its setting pair reads and writes; and
 * which users its GM gate admits.
 */
export async function probeImporterSeams(facade) {
  const game = globalThis.game;
  const importer = facade.compendiumImporter;
  const reached = [];
  const recorder = (field) =>
    Object.fromEntries(
      ['list', 'load', 'save', 'replaceForSystem', 'get', 'isSeeded'].map((method) => [
        method,
        (...args) => reached.push(`${field}.${method} ${JSON.stringify(args)}`) > 0,
      ])
    );
  const settings = [];
  const heldRecipeIds = [];
  const probeActor = { id: 'probe-actor' };
  const restores = [
    ...IMPORTER_SEAM_FIELDS.map((field) => spyOn(facade, field, recorder(field))),
    // Holds a recipe only for the world's own actor, so a seam reading anything else reports none.
    spyOn(game, 'actors', [probeActor]),
    spyOn(facade, 'craftingRunManager', {
      getActiveRuns: (actor) => (actor === probeActor ? [{ recipeId: 'probe-held-recipe' }] : []),
    }),
    spyOn(game.settings, 'get', (namespace, key) => settings.push(`get ${namespace}.${key}`)),
    spyOn(game.settings, 'set', (namespace, key, value) =>
      settings.push(`set ${namespace}.${key} ${JSON.stringify(value)}`)
    ),
  ];
  try {
    const environments = importer._environmentStore;
    environments.list();
    environments.load();
    environments.replaceForSystem('probe-system', [{ id: 'probe-environment' }]);
    importer._travelStore.get();
    importer._travelStore.save({ probe: 'travel' });
    for (const [kind, seam] of Object.entries(importer._scopeStoreSeams)) {
      seam.isSeeded('entities');
      seam.get();
      seam.save({ probe: kind });
    }
    importer._getSetting('gatheringConfig');
    importer._setSetting('gatheringConfig', { probe: 'gatheringConfig' });
    heldRecipeIds.push(...importer._activeRunRecipeIds());
  } finally {
    for (const restore of restores) restore();
  }
  const admits = (user) => asLabUser(user, () => importer._isGM());
  return {
    reached,
    settings,
    heldRecipeIds,
    admits: {
      activeGm: await admits(game.user),
      assistantGm: await admits(ASSISTANT_GM),
      player: await admits(game.users.get('user-lab-player')),
    },
  };
}
