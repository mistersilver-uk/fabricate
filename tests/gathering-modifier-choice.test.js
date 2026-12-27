/**
 * Player picks on a versioned gathering roll: the prompt offers the choice, the GM rolls only what
 * the player chose among the offered ids, and a blind run offers nothing.
 *
 * Wiring mirrors production (`src/bootstrap/composeServices.js`): a real GatheringEngine,
 * GatheringRunManager and Journal command service pair (player and GM, socket relayed), with
 * `installGatheringJournalRunAuthority` given the production `evaluatePreparedRunCheck`. The only
 * doubles are the Foundry `Roll` and `ChatMessage` globals and the library store's two reads.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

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
import { prepareGatheringModifiers } from '../src/systems/versionedCheckDescriptor.js';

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
  // A difficulty a Progressive step can spend, so that mode's start reaches its roll.
  {
    id: 'herb',
    name: 'Herb',
    img: 'icons/herb.webp',
    registeredItemUuid: HERB_UUID,
    difficulty: 1,
  },
];
const GLOBAL_KEYS = ['game', 'foundry', 'Roll', 'ChatMessage', 'fromUuidSync'];
/** Two flat entries (+2, and +3 from roll data) and one rolling entry (1d4). */
const LIBRARY = [
  { id: 'steady', label: 'Steady hands', expression: '2' },
  { id: 'keen', label: 'Keen eye', expression: '@abilities.wis.mod' },
  { id: 'lucky', label: 'Lucky', expression: '1d4' },
];
const LIBRARY_IDS = LIBRARY.map((entry) => entry.id);
const MODES = ['simple', 'routed', 'progressive'];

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

/** Each die rolls min(10, faces); labels are stripped. */
function evaluateText(formula) {
  const text = String(formula)
    .replaceAll(/\[[^\]]*\]/g, '')
    .replaceAll(/(\d*)d(\d+)/g, (_m, n, f) => String((Number(n) || 1) * Math.min(10, Number(f))));
  if (!/^[\d+\-*/().,\s]*$/.test(text)) throw new Error(`unreadable ${formula}`);
  return text
    .split('+')
    .map((part) => Number(part.replaceAll(/[()\s]/g, '')))
    .reduce((sum, value) => sum + value, 0);
}

/** A Foundry `Roll` double that records every formula evaluated asynchronously. */
function installDice() {
  const dice = { evaluated: [] };
  class FakeRoll {
    constructor(formula, data = {}) {
      this.formula = String(formula);
      this.data = data;
      this.dice = [];
      this.total = 0;
    }

    static validate() {
      return true;
    }

    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll(/@([\w.]+)/g, (_m, path) =>
        String(path.split('.').reduce((value, key) => value?.[key], data) ?? 0)
      );
    }

    static fromData(data) {
      return Object.assign(new FakeRoll(data.formula), { total: data.total });
    }

    evaluateSync() {
      this.total = evaluateText(FakeRoll.replaceFormulaData(this.formula, this.data));
      return this;
    }

    async evaluate() {
      this.evaluateSync();
      dice.evaluated.push(this.formula);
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
  return { mainRolls: () => dice.evaluated.filter((formula) => formula.includes('1d20')) };
}

const libraryStore = (library) => ({
  isSeeded: () => true,
  listModifiers: () => structuredClone(library),
});

function installWorldGlobals({ actor, clock, library }) {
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
    fabricate: { getCharacterLibrariesStore: () => libraryStore(library) },
  });
  let sequence = 0;
  setGlobal('foundry', {
    utils: {
      randomID: () => `fid-${++sequence}`,
      deepClone: (value) => structuredClone(value),
      getProperty: (object, path) =>
        String(path)
          .split('.')
          .reduce((v, k) => v?.[k], object),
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

/** A gathering check under `policy` over the whole library, at most two picks. */
function gatheringWorldFixture(mode, policy) {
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
  checks[mode] = { ...checks[mode], rollFormula: '1d20', dc: 15 };
  checks.defaultModifierPolicy = policy;
  checks.defaultModifierIds = LIBRARY_IDS;
  checks.maxModifierPicks = 2;
  return fixture;
}

/** Player requests; the elected GM describes, evaluates and executes over a relayed socket. */
function commandWorld(
  mode,
  { policy = 'playerPicks', answer = { confirmed: true }, onPrompt = () => {} } = {}
) {
  const library = structuredClone(LIBRARY);
  const { system, environment, taskId } = gatheringWorldFixture(mode, policy);
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: [PLAYER.id] });
  actor.getRollData = () => ({ abilities: { wis: { mod: 3 } } });
  const clock = { now: 1000, worldTime: 100 };
  installWorldGlobals({ actor, clock, library });
  let runSequence = 0;
  const runManager = new GatheringRunManager({
    randomID: () => `run-${++runSequence}`,
    nowWorldTime: () => clock.worldTime,
    getUserId: () => PLAYER.id,
    getActors: () => [actor],
  });
  const engine = buildEngine({
    system,
    store: {
      list: () => [environment],
      get: (id) => (id === environment.id ? environment : null),
    },
    actor,
    viewer: PLAYER,
    runManager,
    publications: [],
    nowWorldTime: () => clock.worldTime,
    createResultCreator: createGatheringResultCreator,
    rollD100: () => 1,
    stageJournal: [],
  });
  const authorityWorld = replicatedAuthorityFixture({ now: () => clock.now });
  const users = new Map([
    [GM.id, GM],
    [PLAYER.id, PLAYER],
  ]);
  const prompts = [];
  const handoffs = [];
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine,
    runManager,
    getService: () => services.gm,
    getUser: (id) => users.get(id) ?? null,
  });
  let requestSequence = 0;
  const relay = (message) => {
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
        prompts.push(structuredClone(descriptor));
        onPrompt(library);
        return answer;
      },
      postRollHandoff: async (handoff) => {
        handoffs.push(handoff);
        return { success: true };
      },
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
  return { engine, actor, prompts, handoffs, gather, system, environment };
}

/** The one main roll a gathering attempt under `answer` makes. */
async function rolledFormula(mode, options = {}) {
  const dice = installDice();
  const world = commandWorld(mode, options);
  await world.gather({ interactive: options.interactive ?? true });
  const rolls = dice.mainRolls();
  assert.equal(rolls.length, 1, 'one main check roll');
  return { formula: rolls[0], prompts: world.prompts, handoffs: world.handoffs };
}

describe('Player picks on a versioned gathering roll', () => {
  for (const mode of MODES) {
    it(`offers the choice in the ${mode} prompt and rolls only the chosen modifiers`, async () => {
      const { formula, prompts } = await rolledFormula(mode, {
        answer: { confirmed: true, modifierIds: ['keen', 'lucky'] },
      });
      const [prompt] = prompts;
      assert.deepEqual(
        prompt.modifierChoice.modifiers.map(({ id }) => id),
        LIBRARY_IDS
      );
      assert.equal(prompt.modifierChoice.maxPicks, 2);
      assert.deepEqual(prompt.selectedModifiers, [], 'the choice replaces the chips');
      assert.equal(prompt.formula, '1d20', 'the shown formula holds no library term');
      assert.equal(formula, '1d20 + 3[Modifiers] + (1d4)[Modifiers]');
    });
  }

  it('never rolls an id the prompt did not offer, nor more than the cap', async () => {
    const foreign = await rolledFormula('simple', {
      answer: { confirmed: true, modifierIds: ['forged', 'keen'] },
    });
    assert.equal(foreign.formula, '1d20 + 3[Modifiers]');
    const overCap = await rolledFormula('simple', {
      answer: { confirmed: true, modifierIds: ['lucky', 'keen', 'steady'] },
    });
    assert.equal(overCap.formula, '1d20 + 5[Modifiers]', 'the first two in eligible order');
  });

  it('names only the chosen modifiers on the posted roll', async () => {
    const { handoffs } = await rolledFormula('simple', {
      answer: { confirmed: true, modifierIds: ['steady', 'keen'] },
    });
    assert.equal(handoffs.length, 1);
    assert.match(handoffs[0].flavor, /Steady hands, Keen eye/);
    assert.doesNotMatch(handoffs[0].flavor, /Lucky/);
  });

  it('rolls no modifier when the player clears every pick', async () => {
    const { formula } = await rolledFormula('simple', {
      answer: { confirmed: true, modifierIds: [] },
    });
    assert.equal(formula, '1d20');
  });

  it('rolls the offered value when the library changes while the prompt is open', async () => {
    const { formula } = await rolledFormula('simple', {
      answer: { confirmed: true, modifierIds: ['steady'] },
      onPrompt: (library) => {
        library.find(({ id }) => id === 'steady').expression = '50';
      },
    });
    assert.equal(formula, '1d20 + 2[Modifiers]');
  });

  it('rolls the same default picks for a confirmed prompt as for a roll with no prompt', async () => {
    const confirmed = await rolledFormula('simple');
    const unprompted = await rolledFormula('simple', { interactive: false });
    assert.equal(unprompted.prompts.length, 0, 'no prompt opens');
    assert.equal(confirmed.formula, unprompted.formula);
    assert.match(confirmed.formula, /\[Modifiers\]/, 'the defaults apply modifiers');
  });

  it('offers no choice under any other rule', async () => {
    const { prompts } = await rolledFormula('simple', { policy: 'addAll' });
    assert.equal(prompts[0].modifierChoice ?? null, null);
    assert.equal(prompts[0].selectedModifiers.length, 3, 'the chips name what applies');
    assert.match(prompts[0].formula, /\[Modifiers\]/, 'the shown formula holds them');
  });

  describe('when a choice is offered', () => {
    /** The prompt fields over the first `eligible` library modifiers. */
    function prepared({ eligible = 3, cap = 2, rollFormula = '1d20', evaluation } = {}) {
      installDice();
      const world = commandWorld('simple');
      const check = world.system.gatheringCraftingCheck;
      check.defaultModifierIds = LIBRARY_IDS.slice(0, eligible);
      check.maxModifierPicks = cap;
      return prepareGatheringModifiers({
        system: world.system,
        task: world.environment.tasks[0],
        actor: world.actor,
        secret: false,
        rollFormula,
        shown: rollFormula,
        evaluation,
      }).promptFields;
    }

    it('needs two eligible modifiers: one is a chip, not a choice', () => {
      const one = prepared({ eligible: 1 });
      assert.equal(one.modifierChoice ?? null, null);
      assert.equal(one.selectedModifiers.length, 1);
      assert.equal(prepared({ eligible: 2 }).modifierChoice.modifiers.length, 2);
    });

    it('never says more picks than there are modifiers', () => {
      assert.equal(prepared({ eligible: 2, cap: 9 }).modifierChoice.maxPicks, 2);
    });

    it('needs a formula, except on a count check', () => {
      for (const rollFormula of [null, '', '  ', '@craftingmod']) {
        assert.equal(prepared({ rollFormula }).modifierChoice ?? null, null, String(rollFormula));
      }
      const counted = prepared({ rollFormula: '', evaluation: { product: 'count' } });
      assert.equal(counted.modifierChoice.modifiers.length, 3);
    });
  });

  it('describes a blind run with no choice and no chips, and rolls the default picks', async () => {
    const dice = installDice();
    const world = commandWorld('simple');
    const task = world.environment.tasks[0];
    const describeRun = (taskId) =>
      world.engine._versionedCheckDescriptor({
        actor: world.actor,
        run: { taskId },
        system: world.system,
        environment: world.environment,
        task,
      });
    const blind = describeRun(`blind:${world.environment.id}`);
    const open = describeRun(task.id);
    assert.equal(blind.publicPrompt.modifierChoice ?? null, null);
    assert.deepEqual(blind.publicPrompt.selectedModifiers, []);
    assert.equal(blind.privateEvaluation.checkConfig.modifierChoice ?? null, null);
    assert.ok(open.privateEvaluation.checkConfig.modifierChoice, 'an open run offers it');
    await evaluatePreparedRunCheck(blind.privateEvaluation, world.actor, {});
    await evaluatePreparedRunCheck(open.privateEvaluation, world.actor, {});
    const [blindRoll, openRoll] = dice.mainRolls();
    assert.equal(blindRoll, openRoll, 'a blind run rolls the default picks');
    assert.match(blindRoll, /\[Modifiers\]/);
  });
});
