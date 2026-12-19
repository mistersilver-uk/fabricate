/** The System Check members, `describeSystemCheck` and `rollSystemCheck`, and their owner gate. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveEligibleModifierIds } from '../src/systems/checkModifierResolver.js';
import { runFormulaPassFail, runFormulaRouted } from '../src/systems/checkRoll.js';
import { resolveBulkCheckDecision, rollActorCheck } from '../src/systems/companionCheckRoll.js';
import {
  CHECK_ROLL_MESSAGE_KEYS,
  COMPANION_CALL_SITES,
  COMPANION_OUTCOMES,
  gateCompanionCallSite,
} from '../src/systems/companionContract.js';
import { describeSystemCheck, rollSystemCheck } from '../src/systems/companionSystemCheck.js';
import {
  SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS,
  SYSTEM_CHECK_ROLL_MESSAGE_KEYS,
  systemCheckRollResult,
} from '../src/systems/companionSystemCheckContract.js';
import { buildInteractiveRollOptions } from '../src/ui/svelte/apps/crafting/rollPrompt.js';

import {
  assertLocalizationKey,
  assertMessageDataCovers,
  assertMessageIsFromTable,
} from './helpers/companionContractOutcomes.js';
import { countEvaluation } from './helpers/countFixtures.js';
import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';

const { gmAction, broadcast, ownerAction } = COMPANION_CALL_SITES;
const O = COMPANION_OUTCOMES;
const ACTOR = { id: 'actor-1', name: 'Idrin', getRollData: () => ({ skill: 14 }) };

let posts = [];

/** A `globalThis.Roll` whose every roll totals `total`, recording what it built and posted. */
function installRoll(total = 12) {
  const built = [];
  class FakeRoll {
    constructor(formula) {
      built.push(String(formula));
      this.formula = formula;
      this.total = total;
      this.dice = [{ number: 1, faces: 20, total, results: [{ result: total, active: true }] }];
    }
    async evaluate() {
      return this;
    }
    async toMessage(messageData, options) {
      posts.push(options);
      return { id: 'msg' };
    }
    static validate() {
      return true;
    }
  }
  FakeRoll.replaceFormulaData = (formula, data) =>
    String(formula).replaceAll(/@([\w.]+)/g, (_match, key) => String(data?.[key] ?? 0));
  Object.assign(globalThis, { Roll: FakeRoll });
  return built;
}

/** Chat and the client's own roll mode; `v14` installs the V14 `applyMode` applier. */
function installClient({ rollMode = 'blindroll', v14 = false } = {}) {
  posts = [];
  Object.assign(globalThis, {
    ChatMessage: {
      create: async () => ({ id: 'msg' }),
      getSpeaker: ({ actor } = {}) => ({ alias: actor?.name ?? '' }),
      ...(v14 && { applyMode: () => {} }),
    },
    game: { settings: { get: () => rollMode }, i18n: { localize: (key) => key } },
  });
}

const MODIFIERS = Object.freeze([
  { id: 'm-keen', label: 'Keen', expression: '2' },
  { id: 'm-steady', label: 'Steady', expression: '1', min: 0, max: 3 },
  { id: 'm-unmarked', label: 'Unmarked', expression: '5' },
]);

const TIERS = Object.freeze([
  { id: 't-pass', name: 'Pass', success: true, dc: 0 },
  { id: 't-great', name: 'Great', success: true, dc: 5 },
]);

/** A crafting system whose `slot` (simple or routed) carries `check`. */
function makeSystem({ mode = 'simple', check = {}, policy = 'addAll', marked } = {}) {
  return {
    id: 'sys-1',
    resolutionMode: mode,
    modifiers: MODIFIERS,
    craftingCheck: {
      defaultModifierPolicy: policy,
      defaultModifierIds: marked ?? ['m-keen', 'm-steady'],
      simple: { rollFormula: '1d20', dc: 10, ...check },
      routed: {
        rollFormula: '1d20',
        dc: 10,
        type: 'relative',
        relativeOutcomes: TIERS,
        ...check,
      },
      progressive: { rollFormula: '1d20' },
    },
    salvageResolutionMode: 'progressive',
    salvageCraftingCheck: { progressive: { rollFormula: '1d20' } },
    gatheringCraftingCheck: { routed: { rollFormula: '1d20', dc: 10, relativeOutcomes: TIERS } },
  };
}

/** The leaf's seam bag over `system`; `runner` replaces both runners with a recording stub. */
function makeSeams({ system = makeSystem(), isGm = true, elected = true, prompt, runner } = {}) {
  const calls = { prompt: 0, inputs: [] };
  const record = (run) => (input) => {
    calls.inputs.push(input);
    return (runner ?? run)(input);
  };
  return {
    calls,
    seams: {
      isGm,
      isElectedExecutor: () => elected,
      hasDiceEngine: () => typeof globalThis.Roll === 'function',
      localize: (_key, fallback) => fallback,
      prompt:
        prompt ??
        (async () => {
          calls.prompt += 1;
          return { confirmed: true };
        }),
      buildRollOptions: buildInteractiveRollOptions,
      runPassFail: record(runFormulaPassFail),
      runRouted: record(runFormulaRouted),
      resolveSystem: (id) => (id === system.id ? system : null),
      readGatheringMode: () => 'routed',
      librariesStore: null,
    },
  };
}

const roll = (request, { seams }) =>
  rollSystemCheck(
    { actor: ACTOR, callSite: gmAction, systemId: 'sys-1', checkKind: 'crafting', ...request },
    seams
  );

/** A recording runner answering a pass, for the tests that read only what reached it. */
const STUB_RUNNER = () => ({ success: true, outcome: 'pass', value: 1, data: { total: 1 } });

describe('rollSystemCheck answers by resolution mode', () => {
  it('grades a simple slot: passed and margin, no outcomeId, and the evaluation snapshot', async () => {
    installClient();
    installRoll(13);
    const answer = await roll({}, makeSeams({ system: makeSystem({ marked: [] }) }));
    assert.equal(answer.outcome, O.checkPassed);
    assert.equal(answer.success, true);
    assert.equal(answer.passed, true);
    assert.equal(answer.margin, 3);
    assert.equal(answer.outcomeId, null);
    assert.equal(answer.total, 13);
    assert.deepEqual(answer.evaluation, {
      formula: answer.evaluation.formula,
      target: 10,
      appliedModifierIds: [],
      outcomeId: null,
      margin: 3,
    });
    assert.equal(typeof answer.evaluation.formula, 'string');
    assert.ok(Object.isFrozen(answer) && Object.isFrozen(answer.evaluation));
    assertMessageIsFromTable(answer, SYSTEM_CHECK_ROLL_MESSAGE_KEYS, 'a passed system check');
  });

  it('routes a routed slot: outcomeId and the margin against that tier, never a pass', async () => {
    installClient();
    installRoll(16);
    const seams = makeSeams({ system: makeSystem({ mode: 'routedByCheck', marked: [] }) });
    const answer = await roll({}, seams);
    assert.equal(answer.outcome, O.rolled);
    assert.equal(answer.passed, null);
    assert.equal(answer.outcomeId, 't-great');
    assert.equal(answer.margin, 1, 'sixteen against the Great tier at fifteen');
    assert.equal(answer.evaluation.outcomeId, 't-great');
    assert.equal(answer.evaluation.target, 15);
  });

  const UNSUPPORTED = [
    ['progressive', makeSystem({ mode: 'progressive' })],
    [
      'alchemy none',
      { ...makeSystem(), resolutionMode: 'alchemy', alchemy: { checkMode: 'none' } },
    ],
    ['a slot with no formula', makeSystem({ check: { rollFormula: '  ' } })],
    [
      'an iterative check switched off',
      { ...makeSystem({ mode: 'iterative' }), iterative: { check: { enabled: false } } },
    ],
  ];
  for (const [label, system] of UNSUPPORTED) {
    it(`refuses ${label} as checkModeUnsupported before any roll, and describes it disabled`, async () => {
      installClient();
      installRoll();
      const bag = makeSeams({ system });
      const answer = await roll({}, bag);
      assert.equal(answer.outcome, O.checkModeUnsupported);
      assert.equal(answer.success, false);
      assert.equal(answer.evaluation, null);
      assert.equal(bag.calls.inputs.length, 0);
      const described = describeSystemCheck(
        { systemId: 'sys-1', checkKind: 'crafting' },
        bag.seams
      );
      assert.equal(described.outcome, O.read);
      assert.equal(described.enabled, false);
    });
  }

  it('refuses a salvage progressive slot and rolls a gathering routed one', async () => {
    installClient();
    installRoll(11);
    const bag = makeSeams();
    assert.equal((await roll({ checkKind: 'salvage' }, bag)).outcome, O.checkModeUnsupported);
    const gathered = await roll({ checkKind: 'gathering' }, bag);
    assert.equal(gathered.outcome, O.rolled);
    assert.equal(gathered.outcomeId, 't-pass');
  });
});

describe('margin is benefit-positive under each compare mode', () => {
  // [mode, direction, compare, total, passed, margin]: gte and gt over, lte and lt under.
  const ROWS = [
    ['gte', 'over', 'meet', 13, true, 3],
    ['gte at the target', 'over', 'meet', 10, true, 0],
    ['gt', 'over', 'exceed', 7, false, -3],
    ['gt at the target', 'over', 'exceed', 10, false, 0],
    ['lte', 'under', 'meet', 7, true, 3],
    ['lte at the target', 'under', 'meet', 10, true, 0],
    ['lt', 'under', 'exceed', 13, false, -3],
    ['lt at the target', 'under', 'exceed', 10, false, 0],
  ];
  for (const [mode, direction, compare, total, passed, margin] of ROWS) {
    it(`${mode}: ${total} against 10 answers passed ${passed} and margin ${margin}`, async () => {
      installClient();
      installRoll(total);
      const evaluation = { product: 'sum', direction, target: { source: 'fixed' } };
      const system = makeSystem({ check: { evaluation }, marked: [] });
      const answer = await roll({ overrides: { compare } }, makeSeams({ system }));
      assert.equal(answer.passed, passed);
      assert.equal(answer.margin, margin);
      assert.equal(answer.evaluation.margin, margin);
    });
  }
});

describe('an override applies only under its own target source', () => {
  const ATTRIBUTE = {
    product: 'sum',
    direction: 'over',
    target: { source: 'attribute', expression: '@skill', adjustmentKind: 'add', baseAdjustment: 0 },
  };
  const ROWS = [
    ['dc under a fixed target', {}, { dc: 17 }, 'dc', 17],
    ['dc under a character value is dormant', { evaluation: ATTRIBUTE }, { dc: 17 }, 'dc', 14],
    ['adjustment under a character value', { evaluation: ATTRIBUTE }, { adjustment: 3 }, 'dc', 17],
    ['adjustment under a fixed target is dormant', {}, { adjustment: 3 }, 'dc', 10],
    ['successes under a count', { evaluation: countEvaluation() }, { successes: 3 }, 'dc', 3],
    ['successes under a sum is dormant', {}, { successes: 3 }, 'dc', 10],
    ['compare under a sum', {}, { compare: 'exceed' }, 'thresholdMode', 'exceed'],
    [
      'compare under a count is dormant',
      { evaluation: countEvaluation(), thresholdMode: 'meet' },
      { compare: 'exceed' },
      'thresholdMode',
      'meet',
    ],
  ];
  for (const [label, check, overrides, field, expected] of ROWS) {
    it(label, async () => {
      installClient();
      installRoll();
      const bag = makeSeams({ system: makeSystem({ check }), runner: STUB_RUNNER });
      const answer = await roll({ overrides }, bag);
      assert.equal(answer.outcome, O.checkPassed);
      assert.equal(bag.calls.inputs[0][field], expected);
    });
  }

  it('refuses a malformed active override, and ignores a malformed dormant one', async () => {
    installClient();
    installRoll();
    const bag = makeSeams({ runner: STUB_RUNNER });
    for (const overrides of [{ dc: 1.5 }, { compare: 'gte' }, 'dc', []]) {
      assert.equal((await roll({ overrides }, bag)).outcome, O.evaluationInvalid);
    }
    assert.equal((await roll({ overrides: { adjustment: 'x' } }, bag)).outcome, O.checkPassed);
  });

  it('refuses an adjustment its kind rejects, as the target gate does', async () => {
    installClient();
    installRoll();
    const multiply = { ...ATTRIBUTE, target: { ...ATTRIBUTE.target, adjustmentKind: 'multiply' } };
    const bag = makeSeams({ system: makeSystem({ check: { evaluation: multiply } }) });
    assert.equal((await roll({ overrides: { adjustment: 0 } }, bag)).outcome, O.evaluationInvalid);
  });
});

describe('modifierIds picks from the eligible set', () => {
  it('applies the policy default set for null or an omitted list', async () => {
    installClient();
    installRoll();
    for (const request of [{}, { modifierIds: null }]) {
      const answer = await roll(request, makeSeams());
      assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-keen', 'm-steady']);
    }
    const highest = await roll({}, makeSeams({ system: makeSystem({ policy: 'highest' }) }));
    assert.deepEqual(highest.evaluation.appliedModifierIds, ['m-keen'], 'the policy selects');
  });

  it('intersects an explicit list with the eligible ids, dropping an ineligible one', async () => {
    installClient();
    installRoll();
    const bag = makeSeams();
    const answer = await roll({ modifierIds: ['m-unmarked', 'm-steady', 'm-ghost'] }, bag);
    assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-steady']);
    const rolled = bag.calls.inputs[0].craftingModifier;
    assert.deepEqual(resolveEligibleModifierIds(rolled), ['m-steady'], 'the roll applies the same');
    const none = await roll(
      { modifierIds: [] },
      makeSeams({ system: makeSystem({ policy: 'highest' }) })
    );
    assert.deepEqual(none.evaluation.appliedModifierIds, []);
    assert.equal((await roll({ modifierIds: 'm-keen' }, makeSeams())).outcome, O.evaluationInvalid);
  });

  it('applies every id of an explicit list, whatever the policy would select', async () => {
    installClient();
    installRoll();
    const system = makeSystem({ policy: 'highest' });
    const answer = await roll({ modifierIds: ['m-keen', 'm-steady'] }, makeSeams({ system }));
    assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-keen', 'm-steady']);
  });
});

describe('the runners receive the slot as authored', () => {
  it('passes the triggers, the offer options and a clamped routing', async () => {
    installClient();
    installRoll();
    const triggers = [{ id: 'trigger-1', on: 'failure' }];
    const check = { checkBreakage: { triggers }, offerSituationalBonus: false };
    const simple = makeSeams({ system: makeSystem({ check }), runner: STUB_RUNNER });
    await roll({}, simple);
    assert.deepEqual(simple.calls.inputs[0].triggers, triggers);
    assert.equal(simple.calls.inputs[0].rollOptions.offerSituationalBonus, false);
    const routed = makeSeams({
      system: makeSystem({ mode: 'routedByCheck' }),
      runner: STUB_RUNNER,
    });
    await roll({}, routed);
    assert.equal(routed.calls.inputs[0].clampToNearest, true);
  });

  it('answers no outcomeId for a simple slot, whatever its runner reports', async () => {
    installClient();
    const runner = () => ({ ...STUB_RUNNER(), data: { total: 1, outcomeId: 't-pass' } });
    const answer = await roll({}, makeSeams({ runner }));
    assert.equal(answer.outcome, O.checkPassed);
    assert.equal(answer.outcomeId, null);
    assert.equal(answer.evaluation.outcomeId, null);
  });
});

describe('the roll prompt, chat and refusals', () => {
  it('posts only an interactive roll, under the client mode when the caller chose none', async () => {
    installClient({ rollMode: 'blindroll' });
    installRoll();
    await roll({ interactive: false }, makeSeams());
    assert.equal(posts.length, 0);
    const bag = makeSeams();
    await roll({ interactive: true }, bag);
    assert.equal(bag.calls.prompt, 1);
    assert.deepEqual(
      posts.map((options) => options.rollMode),
      ['blindroll']
    );
  });

  it('passes the V14 chat mode, and a forwarded roll mode wins over the client', async () => {
    installClient({ rollMode: 'blindroll', v14: true });
    installRoll();
    await roll({ interactive: true }, makeSeams());
    await roll({ interactive: true, rollDecision: { rollMode: 'gmroll' } }, makeSeams());
    assert.deepEqual(
      posts.map((options) => options.messageMode),
      ['blind', 'gm']
    );
  });

  it('answers cancelled for a dismissed prompt and a declined forwarded decision', async () => {
    installClient();
    installRoll();
    const dismissed = makeSeams({ prompt: async () => ({ confirmed: false }) });
    const answer = await roll({ interactive: true }, dismissed);
    assert.equal(answer.outcome, O.cancelled);
    assert.equal(answer.total, null);
    const declined = await roll(
      { interactive: true, rollDecision: { confirmed: false } },
      makeSeams()
    );
    assert.equal(declined.outcome, O.cancelled);
    assert.equal(posts.length, 0);
  });

  it('refuses the request faults before any roll', async () => {
    installClient();
    installRoll();
    const bag = makeSeams();
    const cases = [
      [{ rollDecision: { bonus: '1' } }, O.invalidRollDecision],
      [{ systemId: 'ghost' }, O.systemNotFound],
      [{ checkKind: 'alchemy' }, O.invalidCheckKind],
      [{ checkKind: 'constructor', systemId: 'ghost' }, O.invalidCheckKind],
    ];
    for (const [request, outcome] of cases) {
      assert.equal((await roll(request, bag)).outcome, outcome);
    }
    delete globalThis.Roll;
    assert.equal((await roll({}, bag)).outcome, O.engineUnavailable);
    assert.equal(bag.calls.inputs.length, 0);
  });

  it('refuses a character-value target the actor cannot answer', async () => {
    installClient();
    installRoll();
    const evaluation = {
      product: 'sum',
      direction: 'over',
      target: { source: 'attribute', expression: '@missing.path' },
    };
    const answer = await roll({}, makeSeams({ system: makeSystem({ check: { evaluation } }) }));
    assert.equal(answer.outcome, O.targetUnresolved);
  });

  it('refuses an unreadable dice pool as poolUnresolved and a malformed one as evaluationInvalid', async () => {
    installClient();
    installRoll();
    const answer = async (pool) => {
      const evaluation = countEvaluation(pool);
      return (await roll({}, makeSeams({ system: makeSystem({ check: { evaluation } }) }))).outcome;
    };
    assert.equal(await answer({ base: '@missing.path' }), O.poolUnresolved);
    assert.equal(await answer({ threshold: '@missing.path' }), O.poolUnresolved);
    const unbounded = { enabled: true, faces: { kind: 'from', value: 1 }, once: false };
    assert.equal(await answer({ explode: unbounded }), O.evaluationInvalid);
  });

  it('answers rollFailed with the detail when the dice engine throws', async () => {
    installClient();
    installRoll();
    Object.assign(globalThis, {
      Roll: class {
        constructor() {
          throw new Error('broken');
        }
      },
    });
    const answer = await roll({}, makeSeams());
    assert.equal(answer.outcome, O.rollFailed);
    assertMessageDataCovers(answer, 'a failed system check');
  });
});

describe('the call-site rule admits ownerAction for rollSystemCheck alone', () => {
  const seams = { isElectedExecutor: () => true };

  it('rollActorCheck and resolveBulkCheckDecision refuse ownerAction as invalidCallSite', async () => {
    installClient();
    installRoll();
    const request = { actor: ACTOR, callSite: ownerAction, formula: '1d20', dc: 10 };
    const answer = await rollActorCheck(request, { ...seams, localize: (_k, f) => f });
    assert.equal(answer.outcome, O.invalidCallSite);
    assert.equal(answer.message, CHECK_ROLL_MESSAGE_KEYS[O.invalidCallSite]);
    const bulk = await resolveBulkCheckDecision(
      { callSite: ownerAction, formulas: ['1d20'] },
      seams
    );
    assert.equal(bulk.outcome, O.invalidCallSite);
    assert.equal(gateCompanionCallSite({ callSite: ownerAction }, seams), O.invalidCallSite);
  });

  // [isGm, callSite, elected, outcome]: the published matrix, plus a typo and an unelected GM.
  const MATRIX = [
    [true, gmAction, true, O.checkPassed],
    [true, broadcast, true, O.checkPassed],
    [true, broadcast, false, O.notElected],
    [true, ownerAction, true, O.checkPassed],
    [false, gmAction, true, O.gmOnly],
    [false, broadcast, true, O.gmOnly],
    [false, ownerAction, true, O.checkPassed],
    [false, 'owner', true, O.invalidCallSite],
    [true, undefined, true, O.invalidCallSite],
  ];
  for (const [isGm, callSite, elected, outcome] of MATRIX) {
    it(`${isGm ? 'a GM' : 'an owner'} on ${callSite} answers ${outcome}`, async () => {
      installClient();
      installRoll(13);
      const bag = makeSeams({ isGm, elected, system: makeSystem({ marked: [] }) });
      assert.equal((await roll({ callSite }, bag)).outcome, outcome);
    });
  }
});

describe('describeSystemCheck', () => {
  it('describes the slot, and only a GM answer carries each modifier expression', () => {
    for (const isGm of [true, false]) {
      const { seams } = makeSeams({ isGm, system: makeSystem({ policy: 'playerPicks' }) });
      const described = describeSystemCheck({ systemId: 'sys-1', checkKind: 'crafting' }, seams);
      assert.equal(described.outcome, O.read);
      assert.equal(described.success, true);
      assert.equal(described.enabled, true);
      assert.equal(described.product, 'sum');
      assert.equal(described.resolutionMode, 'simple');
      assert.equal(described.formula, '1d20');
      assert.equal(described.modifierPolicy, 'playerPicks');
      assert.equal(described.maxModifierPicks, null, 'unlimited answers null');
      assert.deepEqual(
        described.modifiers.map((row) => [row.id, row.bounds.min, row.bounds.max]),
        [
          ['m-keen', null, null],
          ['m-steady', 0, 3],
        ]
      );
      assert.equal(
        described.modifiers.every((row) => Object.hasOwn(row, 'expression')),
        isGm,
        isGm ? 'a GM reads each expression' : 'a player answer omits every expression'
      );
      assert.ok(Object.isFrozen(described.modifiers[0].bounds));
      assertMessageIsFromTable(described, SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS, 'a description');
    }
  });

  it('answers nothing rolled on a refusal, whatever roll it is handed', () => {
    const roll = { total: 7, outcomeId: 't-pass', margin: 2 };
    const answer = systemCheckRollResult(O.gmOnly, roll);
    for (const field of ['passed', 'total', 'outcomeId', 'margin', 'evaluation']) {
      assert.equal(answer[field], null, field);
    }
  });

  it('refuses an unknown kind and an unknown system, with nothing described', () => {
    const { seams } = makeSeams();
    const kind = describeSystemCheck({ systemId: 'sys-1', checkKind: 'brewing' }, seams);
    assert.equal(kind.outcome, O.invalidCheckKind);
    const system = describeSystemCheck({ systemId: 'ghost', checkKind: 'crafting' }, seams);
    assert.equal(system.outcome, O.systemNotFound);
    for (const refused of [kind, system]) {
      assert.equal(refused.success, false);
      assert.equal(refused.enabled, null);
      assert.deepEqual([refused.modifiers, refused.defaultModifierIds], [[], []]);
    }
  });

  it('names the slot a routed check rolls, with its name and a cap', () => {
    const system = makeSystem({ mode: 'routedByCheck', check: { name: 'Smithing' } });
    system.craftingCheck.maxModifierPicks = 1;
    const { seams } = makeSeams({ system });
    const described = describeSystemCheck({ systemId: 'sys-1', checkKind: 'crafting' }, seams);
    assert.deepEqual(
      [described.resolutionMode, described.name, described.maxModifierPicks],
      ['routed', 'Smithing', 1]
    );
  });
});

describe('the facade gates rollSystemCheck on the owner predicate', () => {
  const GM = { id: 'user-gm', isGM: true };
  const PLAYER = { id: 'user-player', isGM: false };

  function makeFacade(user, { ready = true, system = makeSystem({ marked: [] }) } = {}) {
    const owned = makeFacadeActor('owned', { ownerUserIds: [PLAYER.id] });
    const other = makeFacadeActor('other');
    installFacadeGame({ user, actors: [owned, other] });
    const facade = new FabricateFacadeUnderTest({
      ready,
      craftingSystemManager: { getSystem: (id) => (id === system.id ? system : null) },
      systemCheckSeams: makeSeams({ isGm: user.isGM, system, runner: STUB_RUNNER }).seams,
    });
    return { facade, owned, other };
  }
  const request = (actorId, callSite = ownerAction) => ({
    actorId,
    callSite,
    systemId: 'sys-1',
    checkKind: 'crafting',
  });

  it('answers gmOnly alike for a player on an unowned actor and on an unknown one', async () => {
    const { facade } = makeFacade(PLAYER);
    for (const actorId of ['other', 'ghost', null]) {
      const answer = await facade.rollSystemCheck(request(actorId));
      assert.equal(answer.outcome, O.gmOnly, `${actorId} probes nothing`);
      assert.equal(answer.message, SYSTEM_CHECK_ROLL_MESSAGE_KEYS[O.gmOnly]);
    }
    assert.equal((await facade.rollSystemCheck(request('owned'))).outcome, O.checkPassed);
  });

  it('asks OWNER of the resolved actor itself, not only of the resolver', async () => {
    const { facade, other } = makeFacade(PLAYER);
    facade._resolveCraftingActor = () => other;
    assert.equal((await facade.rollSystemCheck(request('other'))).outcome, O.gmOnly);
  });

  it('lets a GM name any actor and answers noActor for an unknown one', async () => {
    const { facade } = makeFacade(GM);
    assert.equal((await facade.rollSystemCheck(request('other', gmAction))).outcome, O.checkPassed);
    assert.equal((await facade.rollSystemCheck(request('ghost', gmAction))).outcome, O.noActor);
  });

  it('refuses notReady after the gate, and describes nothing before readiness', async () => {
    const { facade } = makeFacade(PLAYER, { ready: false });
    assert.equal((await facade.rollSystemCheck(request('other'))).outcome, O.gmOnly);
    assert.equal((await facade.rollSystemCheck(request('owned'))).outcome, O.notReady);
    const described = await facade.describeSystemCheck({
      systemId: 'sys-1',
      checkKind: 'crafting',
    });
    assert.equal(described.outcome, O.notReady);
  });

  it('ranks the default set against an actor the caller owns, and an unowned one as none', async () => {
    installRoll();
    const system = makeSystem({ policy: 'highest', marked: ['m-keen', 'm-skill'] });
    system.modifiers = [...MODIFIERS, { id: 'm-skill', label: 'Skill', expression: '@skill' }];
    const { facade, owned, other } = makeFacade(PLAYER, { system });
    delete facade._systemCheckSeams;
    for (const actor of [owned, other]) actor.getRollData = () => ({ skill: 9 });
    const ranked = async (actorId) =>
      (await facade.describeSystemCheck({ systemId: 'sys-1', checkKind: 'crafting', actorId }))
        .defaultModifierIds;
    assert.deepEqual(await ranked('owned'), ['m-skill']);
    assert.deepEqual(await ranked('other'), ['m-keen']);
  });

  it('describes for a player through the production seams, with no expression', async () => {
    const { facade } = makeFacade(PLAYER, { system: makeSystem() });
    delete facade._systemCheckSeams;
    const described = await facade.describeSystemCheck({
      systemId: 'sys-1',
      checkKind: 'crafting',
      actorId: 'other',
    });
    assert.equal(described.outcome, O.read);
    assert.equal(described.modifiers.length, 2);
    assert.ok(described.modifiers.every((row) => !Object.hasOwn(row, 'expression')));
  });

  it('every message key resolves to a string in lang/en.json', () => {
    for (const keys of [SYSTEM_CHECK_ROLL_MESSAGE_KEYS, SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS]) {
      for (const [outcome, key] of Object.entries(keys)) assertLocalizationKey(key, outcome);
    }
  });
});
