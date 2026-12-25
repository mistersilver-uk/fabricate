/**
 * A Simple gathering check rolled from the Journal: the player's client prompts, and the elected
 * GM's client describes, evaluates and executes it through the production authority, over a real
 * engine, run manager and command service with socket messages relayed between two users.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createGatheringResultCreator } from '../src/gatheringResultCreation.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
  JOURNAL_RUN_SOCKET_KIND,
} from '../src/systems/journalRunCommands.js';
import { executePublicGather } from '../src/systems/publicGatheringAttempt.js';

import {
  buildEngine,
  compendiumSourceItem,
  GatheringDocumentActor,
  gatheringFixture,
} from './helpers/real-gathering-attempt.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';

const GM = Object.freeze({ id: 'gm', isGM: true });
const PLAYER = Object.freeze({ id: 'user-gathering', isGM: false });
const HERB_UUID = 'Compendium.fixture.materials.Item.herb';
const HERB = compendiumSourceItem({ uuid: HERB_UUID, name: 'Herb', img: 'icons/herb.webp' });
const COMPONENTS = [
  {
    id: 'herb',
    name: 'Herb',
    img: 'icons/herb.webp',
    registeredItemUuid: HERB_UUID,
    difficulty: 1,
  },
];
const GLOBAL_KEYS = ['game', 'foundry', 'Roll', 'ChatMessage', 'fromUuidSync'];

function setGlobal(key, value) {
  Object.defineProperty(globalThis, key, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}

let savedGlobals;
beforeEach(() => {
  savedGlobals = Object.fromEntries(GLOBAL_KEYS.map((key) => [key, globalThis[key]]));
});
afterEach(() => {
  for (const [key, value] of Object.entries(savedGlobals)) {
    if (value === undefined) delete globalThis[key];
    else setGlobal(key, value);
  }
});

/** A task of `mode`, Simple's stamped to roll, whose system rolls 1d20 against DC 15. */
function simpleFixture({ selectionMode = 'targeted', rollFormula = '1d20', mode = 'simple' } = {}) {
  const fixture = gatheringFixture({
    selectionMode,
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
  checks[mode] = { ...checks[mode], rollFormula, dc: 15 };
  return selectionMode === 'blind' ? { ...fixture, taskId: null } : fixture;
}

/** A sum of numbers and dice, each die landing on its lower of 10 and its highest face. */
function sumOf(formula) {
  const terms = String(formula)
    .replaceAll(/\[[^\]]*\]|[()\s]/g, '')
    .split('+');
  return terms.reduce((sum, term) => {
    const [count, faces] = term.split('d').map(Number);
    return sum + (faces === undefined ? count : count * Math.min(10, faces));
  }, 0);
}

/** A `Roll` double totalling `totalOf` each formula, recording each evaluation's options. */
function stubDice(total) {
  const totalOf = typeof total === 'function' ? total : () => total;
  const dice = { evaluations: [] };
  class FakeRoll {
    formula;
    total;

    static validate() {
      return true;
    }

    static fromData(data) {
      return Object.assign(new FakeRoll(data.formula), { total: data.total });
    }

    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll('@wis', String(data.wis));
    }

    constructor(formula) {
      this.formula = formula;
    }

    evaluateSync() {
      this.total = totalOf(this.formula);
      return this;
    }

    async evaluate(options) {
      this.total = totalOf(this.formula);
      dice.evaluations.push({ formula: this.formula, options });
      return this;
    }

    toJSON() {
      return { class: 'Roll', formula: this.formula, total: this.total };
    }

    async toMessage() {
      return {};
    }
  }
  setGlobal('Roll', FakeRoll);
  setGlobal('ChatMessage', {
    getSpeaker: ({ actor } = {}) => ({ alias: actor?.name ?? null }),
    create: async (data) => data,
  });
  return dice;
}

function installWorldGlobals({ actor, clock }) {
  setGlobal('game', {
    user: PLAYER,
    users: new Map([
      [GM.id, GM],
      [PLAYER.id, PLAYER],
    ]),
    actors: [actor],
    time: {
      get worldTime() {
        return clock.worldTime;
      },
    },
    settings: { get: () => 'publicroll' },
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
}

/** The player requests, the elected GM evaluates and executes; the socket relays between them. */
function commandWorld({ library = [], policy = 'addAll', ...fixture } = {}) {
  const { system, environment, taskId } = simpleFixture(fixture);
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: [PLAYER.id] });
  const clock = { now: 1000, worldTime: 100 };
  installWorldGlobals({ actor, clock });
  if (library.length > 0) {
    actor.getRollData = () => ({ wis: 3 });
    Object.assign(system.gatheringCraftingCheck, {
      defaultModifierPolicy: policy,
      defaultModifierIds: library.map((entry) => entry.id),
    });
    const store = { isSeeded: () => true, listModifiers: () => structuredClone(library) };
    game.fabricate = { getCharacterLibrariesStore: () => store };
  }
  let runSequence = 0;
  const runManager = new GatheringRunManager({
    randomID: () => `run-${++runSequence}`,
    nowWorldTime: () => clock.worldTime,
    getUserId: () => PLAYER.id,
    getActors: () => [actor],
  });
  const engine = buildEngine({
    system,
    store: { list: () => [environment], get: (id) => (id === environment.id ? environment : null) },
    actor,
    viewer: PLAYER,
    runManager,
    publications: [],
    nowWorldTime: () => clock.worldTime,
    createResultCreator: createGatheringResultCreator,
    rollD100: () => 1,
    stageJournal: [],
  });
  engine.blindRunStore = mapBlindStore();
  const authorityWorld = replicatedAuthorityFixture({ now: () => clock.now });
  const users = new Map([
    [GM.id, GM],
    [PLAYER.id, PLAYER],
  ]);
  const seen = { prompts: [], describedOn: [], evaluations: [], messages: [] };
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine,
    runManager,
    getService: () => services.gm,
    getUser: (id) => users.get(id) ?? null,
  });
  const describeCheck = operations.describeCheck;
  operations.describeCheck = (args) => {
    seen.describedOn.push(game.user.id);
    return describeCheck(args);
  };
  let requestSequence = 0;
  const relay = (message) => {
    seen.messages.push(message);
    const toGm = message.kind === JOURNAL_RUN_SOCKET_KIND.REQUEST;
    queueMicrotask(() =>
      toGm
        ? services.gm.handleSocketMessage(message, PLAYER.id)
        : services.player.handleSocketMessage(message, GM.id)
    );
  };
  const make = (user) =>
    createJournalRunCommandService({
      authority: authorityWorld.authority,
      operations: { gathering: operations },
      currentUser: () => user,
      activeGM: () => GM,
      getUser: (id) => users.get(id) ?? null,
      resolveUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
      emit: (message) => relay(message),
      randomId: () => `${user.id}-${++requestSequence}`,
      timeoutMs: 2000,
      now: () => clock.now,
      promptCheck: async (descriptor) => {
        seen.prompts.push({ descriptor, on: game.user.id });
        return { confirmed: true, bonus: '0' };
      },
      postRollHandoff: async () => ({ success: true }),
    });
  services.gm = make(GM);
  services.player = make(PLAYER);
  installGatheringJournalRunAuthority({
    engine,
    service: services.player,
    // The production evaluator, recording whose request it graded and on which client.
    evaluatePreparedRunCheck: (preparation, evaluatedActor, decision, options) => {
      seen.evaluations.push({ sender: options?.user?.id ?? null, on: game.user.id });
      return evaluatePreparedRunCheck(preparation, evaluatedActor, decision, options);
    },
  });
  const gather = ({ interactive = true } = {}) =>
    executePublicGather({
      requestStart: () =>
        engine.requestStart({
          actor,
          environmentId: environment.id,
          taskId,
          lifecycleVersion: 1,
          completionMode: 'manual',
        }),
      actor,
      executeCommand: (command, options) =>
        services.player.executeJournalRunCommand(command, options),
      interactive,
      additionalDice: 0,
    });
  /** Run `fn` with `game.user` as the GM, as the GM's client handles a relayed request. */
  const asGm = () => {
    const handle = services.gm.handleSocketMessage;
    services.gm.handleSocketMessage = (...args) => {
      game.user = GM;
      return Promise.resolve(handle(...args)).finally(() => {
        game.user = PLAYER;
      });
    };
  };
  asGm();
  return { engine, actor, runManager, seen, gather };
}

for (const [total, status, items] of [
  [18, 'succeeded', 1],
  [3, 'failed', 0],
]) {
  test(`a player's Simple gather rolling ${total} is graded on the GM's client: ${status}`, async () => {
    stubDice(total);
    const world = commandWorld();
    const result = await world.gather();

    assert.equal(world.seen.prompts.length, 1, JSON.stringify(result));
    assert.equal(world.seen.prompts[0].on, PLAYER.id, "the player's client prompts");
    assert.equal(world.seen.prompts[0].descriptor.formula, '1d20');
    assert.equal(world.seen.prompts[0].descriptor.target, 15);
    assert.ok(world.seen.describedOn.length > 0, 'the check is described');
    assert.ok(
      world.seen.describedOn.every((user) => user === GM.id),
      'on the GM client'
    );
    assert.deepEqual(
      world.seen.evaluations,
      [{ sender: PLAYER.id, on: GM.id }],
      "the GM's client grades the player's request once"
    );
    const [record] = world.runManager.getRunHistory(world.actor);
    assert.equal(record?.status, status, JSON.stringify(result));
    assert.deepEqual(record.resolutionSnapshot, { kind: 'check', mode: 'simple' });
    assert.equal(world.actor.items.length, items);
  });
}

const LIBRARY = [
  { id: 'steady', label: 'Steady hands', expression: '2' },
  { id: 'keen', label: 'Keen eye', expression: '@wis' },
  { id: 'lucky', label: 'Lucky', expression: '1d4' },
];
const WITH_LIBRARY = '1d20 + 5[Modifiers] + (1d4)[Modifiers]';
/** What the prompt's answer adds: the player's situational bonus of 0. */
const ANSWERED = ' + (0)';

for (const mode of ['simple', 'routed', 'progressive']) {
  for (const interactive of [true, false]) {
    const how = interactive ? 'prompted' : 'unprompted';
    test(`${mode}, ${how}: the GM's client rolls the library modifiers the player is shown`, async () => {
      const dice = stubDice(sumOf);
      const world = commandWorld({ mode, library: LIBRARY });
      const result = await world.gather({ interactive });

      assert.deepEqual(
        dice.evaluations.map(({ formula }) => formula),
        [interactive ? WITH_LIBRARY + ANSWERED : WITH_LIBRARY],
        JSON.stringify(result)
      );
      const [record] = world.runManager.getRunHistory(world.actor);
      assert.equal(record.status, 'succeeded', 'the bare die would miss the DC of 15');
      assert.equal(record.checkResult.data.total, 19);
      assert.equal(world.seen.prompts.length, interactive ? 1 : 0);
      if (!interactive) return;
      const { formula, displayFormula, selectedModifiers } = world.seen.prompts[0].descriptor;
      assert.equal(formula, WITH_LIBRARY);
      assert.equal(displayFormula, '1d20', 'the chips carry the modifiers');
      assert.deepEqual(
        selectedModifiers.map(({ label, display }) => [label, display]),
        [
          ['Steady hands', '+2'],
          ['Keen eye', '+3'],
          ['Lucky', '+1d4'],
        ]
      );
    });
  }
}

test('Highest rolls the single best library modifier', async () => {
  const dice = stubDice(sumOf);
  const world = commandWorld({ library: LIBRARY, policy: 'highest' });
  await world.gather();
  assert.deepEqual(
    dice.evaluations.map(({ formula }) => formula),
    ['1d20 + 3[Modifiers]' + ANSWERED]
  );
  assert.deepEqual(
    world.seen.prompts[0].descriptor.selectedModifiers.map(({ label }) => label),
    ['Keen eye']
  );
});

test('a blind gather rolls the library modifiers, and its prompt names none of them', async () => {
  const dice = stubDice(sumOf);
  const world = commandWorld({ library: LIBRARY, selectionMode: 'blind' });
  const result = await world.gather();
  assert.deepEqual(
    dice.evaluations.map(({ formula }) => formula),
    [WITH_LIBRARY + ANSWERED],
    JSON.stringify(result)
  );
  const { descriptor } = world.seen.prompts[0];
  assert.deepEqual(descriptor.selectedModifiers, []);
  const sent = JSON.stringify([
    descriptor,
    world.seen.messages,
    world.runManager.getRunHistory(world.actor),
  ]);
  for (const hidden of ['Modifiers]', ...LIBRARY.map(({ label }) => label)]) {
    assert.ok(!sent.includes(hidden), `${hidden} stays with the GM`);
  }
});

/** A blind-run secret store keyed by run id, so a blind run hydrates its drawn task. */
function mapBlindStore() {
  const records = new Map();
  return {
    get: (runId) => records.get(runId) ?? null,
    reserve: async (record) => {
      records.set(record.runId, record);
      return record;
    },
    reservedUnits: () => 0,
    canWrite: () => true,
    release: async (runId) => ({ released: records.delete(runId) }),
  };
}

/** A `Roll` the start's probe and roll accept, and one that cannot read `bogus(`. */
class Unreadable {
  total = null;

  constructor(formula) {
    if (String(formula).includes('bogus')) throw new Error('unparsable');
  }

  evaluateSync() {
    this.total = 20;
    return this;
  }
}

/** A ready run started while its formula read, described once the dice engine cannot read it. */
async function describeUnreadable(selectionMode, mode = 'simple') {
  stubDice(18);
  const { system, environment, taskId } = simpleFixture({
    selectionMode,
    mode,
    rollFormula: '1d20 + bogus(',
  });
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: [PLAYER.id] });
  const clock = { now: 1000, worldTime: 100 };
  installWorldGlobals({ actor, clock });
  const runManager = new GatheringRunManager({
    randomID: () => 'run-1',
    nowWorldTime: () => clock.worldTime,
    getUserId: () => PLAYER.id,
    getActors: () => [actor],
  });
  const engine = buildEngine({
    system,
    store: { list: () => [environment], get: (id) => (id === environment.id ? environment : null) },
    actor,
    viewer: PLAYER,
    runManager,
    publications: [],
    nowWorldTime: () => clock.worldTime,
    createResultCreator: createGatheringResultCreator,
    rollD100: () => 1,
    stageJournal: [],
  });
  engine.blindRunStore = mapBlindStore();
  engine.installVersionedRunAuthority({
    // What the run facade passes on for a stage that describes no check.
    consumeExecutionGrant: async (_grant, context) => ({
      operationId: `op-${context.requestId}`,
      resolvedCheckResult: { success: true, outcome: null, value: null, engineEvaluated: true },
    }),
  });
  const started = await engine.startVersionedRun({
    actor,
    viewer: PLAYER,
    environmentId: environment.id,
    taskId,
    requestId: 'start',
    executionGrant: 'grant',
  });
  const run = runManager.getActiveRuns(actor)[0];
  assert.ok(run, `the run started: ${JSON.stringify(started)}`);
  setGlobal('Roll', Unreadable);
  const described = await engine.describeVersionedStageCheck({
    actor,
    runId: run.id,
    preparationGrant: 'grant',
    requestId: 'describe',
  });
  const execute = () =>
    engine.executeVersionedStage({
      actor,
      runId: run.id,
      expectedRevision: run.revision,
      executionGrant: 'grant',
      requestId: 'execute',
      trigger: 'explicitUser',
    });
  return { described, execute, actor, runManager };
}

for (const mode of ['simple', 'routed', 'progressive']) {
  test(`${mode}: an unreadable formula is refused at describe, not skipped`, async () => {
    const { described } = await describeUnreadable('targeted', mode);
    assert.deepEqual(described, {
      required: false,
      blocked: 'lifecycle-refused',
      detail: { code: 'TASK_MISCONFIGURED' },
    });
  });

  test(`${mode}: a blind run that can no longer start names nothing and is cleared`, async () => {
    const { described, execute, actor, runManager } = await describeUnreadable('blind', mode);
    assert.deepEqual(described, { required: false }, 'the same answer in every mode');

    const result = await execute();
    assert.equal(result.success, false, JSON.stringify(result));
    assert.deepEqual(runManager.getActiveRuns(actor), [], 'the player is free to gather again');
    assert.equal(actor.items.length, 0, 'nothing is awarded');
  });
}
