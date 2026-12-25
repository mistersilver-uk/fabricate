/**
 * The System Check members' wiring: what reaches the runners and the roll options, the facade's
 * production seams, each activity's modifier context, the answer tables, and `ownerAction` on the
 * other call-site members.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { awardComponents } from '../src/systems/companionComponentAward.js';
import {
  CHECK_ROLL_DEFAULT_LABEL,
  COMPANION_CALL_SITES,
  COMPANION_OUTCOMES,
  COMPONENT_AWARD_MESSAGE_KEYS,
  CURRENCY_CREDIT_MESSAGE_KEYS,
  POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS,
} from '../src/systems/companionContract.js';
import { consumePooledHoldings } from '../src/systems/companionPooledConsumption.js';
import { describeSystemCheck } from '../src/systems/companionSystemCheck.js';
import {
  SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS,
  SYSTEM_CHECK_ROLL_MESSAGE_KEYS,
  systemCheckDescription,
  systemCheckRollResult,
} from '../src/systems/companionSystemCheckContract.js';
import { creditWorldCurrency } from '../src/systems/currencyAffordance.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';

import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';
import {
  ACTOR,
  installClient,
  installRoll,
  makeSeams,
  makeSystem,
  MODIFIERS,
  posts,
  roll,
  STUB_RUNNER,
} from './helpers/systemCheckFixtures.js';

const { gmAction, ownerAction } = COMPANION_CALL_SITES;
const O = COMPANION_OUTCOMES;
const describeCrafting = (seams, request = {}) =>
  describeSystemCheck({ systemId: 'sys-1', checkKind: 'crafting', ...request }, seams);

describe('the runners and the roll options receive the request', () => {
  it("forwards a decision's bonus, roll mode and advantage, and nothing else", async () => {
    installClient();
    installRoll();
    const bag = makeSeams({ runner: STUB_RUNNER });
    const rollDecision = { bonus: 2, rollMode: 'gmroll', advantage: 'advantage', extra: true };
    await roll({ interactive: true, rollDecision }, bag);
    assert.deepEqual(bag.calls.inputs[0].rollOptions.rollDecision, {
      bonus: 2,
      rollMode: 'gmroll',
      advantage: 'advantage',
    });
  });

  it('prompts a fixed routed slot with no target, and a relative one with its target', async () => {
    installClient();
    installRoll();
    const fixed = [{ id: 't-low', start: 1, end: 20, success: true }];
    const check = { type: 'fixed', fixedOutcomes: fixed, relativeOutcomes: [] };
    const fixedBag = makeSeams({
      system: makeSystem({ mode: 'routedByCheck', check }),
      runner: STUB_RUNNER,
    });
    await roll({}, fixedBag);
    assert.equal(fixedBag.calls.inputs[0].rollOptions.dc, undefined);
    const relativeBag = makeSeams({
      system: makeSystem({ mode: 'routedByCheck' }),
      runner: STUB_RUNNER,
    });
    await roll({}, relativeBag);
    assert.equal(relativeBag.calls.inputs[0].rollOptions.dc, 10);
    assert.equal(relativeBag.calls.inputs[0].type, 'relative');
  });

  it('labels the roll by the request, then the check name, then the default', async () => {
    installClient();
    installRoll();
    const labelled = async (request, check) => {
      const bag = makeSeams({ system: makeSystem({ check }), runner: STUB_RUNNER });
      await roll(request, bag);
      const [input] = bag.calls.inputs;
      assert.equal(input.rollOptions.activity, input.label);
      return input.label;
    };
    assert.equal(await labelled({ label: '  Forge  ' }, { name: 'Smithing' }), 'Forge');
    assert.equal(await labelled({ label: ' '.repeat(3) }, { name: ' Smithing ' }), 'Smithing');
    assert.equal(await labelled({}, {}), CHECK_ROLL_DEFAULT_LABEL.fallback);
  });

  it("rolls the slot's own formula for the request's actor", async () => {
    installClient();
    const built = installRoll();
    const bag = makeSeams({ system: makeSystem({ check: { rollFormula: '2d6+@skill' } }) });
    await roll({}, bag);
    assert.equal(bag.calls.inputs[0].formula, '2d6+@skill');
    assert.equal(bag.calls.inputs[0].actor, ACTOR);
    assert.ok(
      built.some((formula) => formula.includes('2d6') && formula.includes('14')),
      `the actor's roll data reaches the roll: ${built.join(' | ')}`
    );
  });

  it("ranks the applied modifiers against the actor's roll data", async () => {
    installClient();
    installRoll();
    const system = makeSystem({ policy: 'highest', marked: ['m-keen', 'm-skill'] });
    system.modifiers = [...MODIFIERS, { id: 'm-skill', label: 'Skill', expression: '@skill' }];
    const answer = await roll({}, makeSeams({ system }));
    assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-skill']);
  });

  it('applies a dc override to a relative routed slot', async () => {
    installClient();
    installRoll();
    const bag = makeSeams({ system: makeSystem({ mode: 'routedByCheck' }), runner: STUB_RUNNER });
    await roll({ overrides: { dc: 12 } }, bag);
    assert.equal(bag.calls.inputs[0].dc, 12);
  });

  it('accepts each prompt roll mode, and a decision naming none', async () => {
    installClient();
    installRoll();
    for (const rollMode of ['publicroll', 'gmroll', 'blindroll', 'selfroll', null, undefined]) {
      const answer = await roll({ interactive: true, rollDecision: { rollMode } }, makeSeams());
      assert.equal(answer.success, true, String(rollMode));
    }
  });

  it('reads only a true interactive as interactive', async () => {
    installClient();
    installRoll();
    const bag = makeSeams();
    await roll({ interactive: 'true' }, bag);
    assert.equal(bag.calls.prompt, 0);
    assert.equal(posts.length, 0);
    assert.equal(bag.calls.inputs[0].rollOptions.interactive, false);
  });
});

describe('a runner answer maps to an outcome', () => {
  const answerTo = async (result) => {
    installClient();
    installRoll();
    return roll({}, makeSeams({ runner: () => result }));
  };

  it('maps a misconfigured runner result as a target or pool refusal', async () => {
    const target = await answerTo({ misconfigured: true, value: null, data: {} });
    assert.equal(target.outcome, O.targetUnresolved);
    const pool = await answerTo({
      misconfigured: true,
      value: null,
      data: { targetRefusal: 'non-finite', refusedInput: 'base' },
    });
    assert.equal(pool.outcome, O.poolUnresolved);
  });

  it('carries a detail on rollFailed alone, and only a string one', async () => {
    const failed = await answerTo({ value: null, message: 42, data: {} });
    assert.equal(failed.outcome, O.rollFailed);
    assert.deepEqual(failed.messageData, { detail: '' });
    const passed = await answerTo(STUB_RUNNER());
    assert.equal(Object.hasOwn(passed, 'messageData'), false);
  });

  it('answers rollFailed with the thrown detail rather than throwing', async () => {
    installClient();
    installRoll();
    const { seams } = makeSeams();
    const failing = {
      ...seams,
      resolveSystem: () => {
        throw new Error('broken');
      },
    };
    const answer = await roll({}, { seams: failing });
    assert.equal(answer.outcome, O.rollFailed);
    assert.deepEqual(answer.messageData, { detail: 'broken' });
  });

  it('refuses the reference before asking for a dice engine', async () => {
    installClient();
    delete globalThis.Roll;
    const bag = makeSeams({ system: makeSystem({ mode: 'progressive' }) });
    assert.equal((await roll({ systemId: 'ghost' }, bag)).outcome, O.systemNotFound);
    assert.equal((await roll({}, bag)).outcome, O.checkModeUnsupported);
    assert.equal((await roll({}, makeSeams())).outcome, O.engineUnavailable);
  });
});

describe('each activity reads its own modifier context', () => {
  const WORLD = { id: 'm-world', label: 'World', expression: '3' };
  const store = { isSeeded: () => true, listModifiers: () => [WORLD] };
  const salvageSystem = () => ({
    ...makeSystem({
      salvage: {
        defaultModifierPolicy: 'addAll',
        defaultModifierIds: ['m-steady', 'm-world'],
        simple: { rollFormula: '1d20', dc: 10 },
      },
      gathering: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['m-unmarked'] },
    }),
    salvageResolutionMode: 'simple',
  });

  it("applies salvage's own marks and the world library", async () => {
    installClient();
    installRoll();
    const bag = makeSeams({ system: salvageSystem(), librariesStore: store });
    const answer = await roll({ checkKind: 'salvage' }, bag);
    assert.equal(answer.outcome, O.checkPassed);
    assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-steady', 'm-world']);
    const described = describeSystemCheck({ systemId: 'sys-1', checkKind: 'salvage' }, bag.seams);
    assert.deepEqual(described.defaultModifierIds, ['m-steady', 'm-world']);
    assert.deepEqual(
      described.modifiers.map((row) => row.id),
      ['m-steady', 'm-world']
    );
  });

  it("applies gathering's own marks", async () => {
    installClient();
    installRoll();
    const bag = makeSeams({ system: salvageSystem() });
    const answer = await roll({ checkKind: 'gathering' }, bag);
    assert.equal(answer.outcome, O.rolled);
    assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-unmarked']);
  });
});

describe('describeSystemCheck reads its fields defensively', () => {
  it('lists every eligible modifier, beyond the ones the policy selects', () => {
    const { seams } = makeSeams({ system: makeSystem({ policy: 'highest' }) });
    const described = describeCrafting(seams);
    assert.deepEqual(described.defaultModifierIds, ['m-keen']);
    assert.deepEqual(
      described.modifiers.map((row) => row.id),
      ['m-keen', 'm-steady']
    );
  });

  it('answers a GM null for a modifier with no expression', () => {
    const system = makeSystem();
    system.modifiers = [{ id: 'm-keen', label: 'Keen' }];
    const [row] = describeCrafting(makeSeams({ system, isGm: true }).seams).modifiers;
    assert.equal(row.expression, null);
  });

  it('answers an unnamed check, an unlabelled modifier and a missing formula as empty', () => {
    const system = makeSystem({ check: { name: 42 } });
    system.modifiers = [{ id: 'm-keen', label: 7, expression: '2' }];
    const described = describeCrafting(makeSeams({ system }).seams);
    assert.equal(described.name, null);
    assert.equal(described.modifiers[0].label, '');
    const blank = makeSystem({ check: { rollFormula: '  ' } });
    assert.equal(describeCrafting(makeSeams({ system: blank }).seams).formula, null);
  });
});

describe('the System Check answer tables', () => {
  it('freezes the applied ids and each modifier row', async () => {
    installClient();
    installRoll();
    const answer = await roll({}, makeSeams());
    assert.ok(Object.isFrozen(answer.evaluation.appliedModifierIds));
    const described = describeCrafting(makeSeams().seams);
    assert.ok(described.modifiers.every((row) => Object.isFrozen(row)));
  });

  it('describes nothing on a refusal, whatever record it is handed', () => {
    const record = {
      enabled: true,
      name: 'Smithing',
      defaultModifierIds: ['m-keen'],
      modifiers: [{ id: 'm-keen', label: 'Keen', bounds: { min: null, max: null } }],
    };
    const refused = systemCheckDescription(O.systemNotFound, record);
    assert.equal(refused.name, null);
    assert.deepEqual([refused.defaultModifierIds, refused.modifiers], [[], []]);
  });

  it('answers an undeclared outcome with each member generic refusal', () => {
    const later = 'someOutcomeFromALaterVersion';
    assert.equal(
      systemCheckDescription(later).message,
      SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS[O.systemNotFound]
    );
    assert.equal(
      systemCheckRollResult(later).message,
      SYSTEM_CHECK_ROLL_MESSAGE_KEYS[O.rollFailed]
    );
  });

  it('gives every outcome its own key', () => {
    for (const keys of [SYSTEM_CHECK_DESCRIBE_MESSAGE_KEYS, SYSTEM_CHECK_ROLL_MESSAGE_KEYS]) {
      const values = Object.values(keys);
      assert.equal(new Set(values).size, values.length);
    }
  });
});

describe('the other call-site members refuse ownerAction', () => {
  const seams = { isElectedExecutor: () => true };

  it('awardComponents, creditCurrency and consumePooledHoldings answer invalidCallSite', async () => {
    const callSite = ownerAction;
    const award = await awardComponents(
      ACTOR,
      { systemId: 'sys-1', awards: [{ componentId: 'c1', quantity: 1 }], callSite },
      seams
    );
    const credit = await creditWorldCurrency(ACTOR, { unitId: 'gp', amount: 5, callSite }, seams);
    const consume = await consumePooledHoldings([ACTOR], { callSite, costs: [] }, seams);
    for (const [answer, keys] of [
      [award, COMPONENT_AWARD_MESSAGE_KEYS],
      [credit, CURRENCY_CREDIT_MESSAGE_KEYS],
      [consume, POOLED_HOLDINGS_CONSUME_MESSAGE_KEYS],
    ]) {
      assert.equal(answer.outcome, O.invalidCallSite);
      assert.equal(answer.message, keys[O.invalidCallSite]);
    }
  });
});

describe('the facade rolls through its production seams', () => {
  const GM = { id: 'user-gm', isGM: true };
  const PLAYER = { id: 'user-player', isGM: false };
  const WORLD = { id: 'm-world', label: 'World', expression: '3' };

  /** A second system whose salvage slot differs from its crafting one in every field read. */
  function salvagingSystem() {
    return {
      ...makeSystem({
        salvage: {
          defaultModifierPolicy: 'addAll',
          defaultModifierIds: ['m-keen', 'm-steady', 'm-world'],
          simple: {
            rollFormula: '2d6+@skill',
            dc: 10,
            evaluation: { product: 'sum', direction: 'over', target: { source: 'fixed' } },
          },
        },
      }),
      id: 'sys-2',
      salvageResolutionMode: 'simple',
    };
  }

  /** `gathering` is `sys-2`'s raw gathering slice, read through the real rich-state service. */
  function standUp(user, { gathering, check = {} } = {}) {
    const owned = makeFacadeActor('owned', { ownerUserIds: [PLAYER.id] });
    owned.getRollData = () => ({ skill: 14 });
    installFacadeGame({ user, actors: [owned] });
    const base = salvagingSystem();
    const system = {
      ...base,
      gatheringCraftingCheck: { ...base.gatheringCraftingCheck, ...check },
    };
    const config = { systems: { 'sys-2': gathering } };
    // The injected check seams claim the opposite role, so only the production `isGm` can pass.
    const bag = makeSeams({ isGm: !user.isGM, system: makeSystem() });
    const facade = new FabricateFacadeUnderTest({
      ready: true,
      craftingSystemManager: { getSystem: (id) => (id === system.id ? system : null) },
      companionCheckSeams: bag.seams,
      characterLibrariesStore: { isSeeded: () => true, listModifiers: () => [WORLD] },
      gatheringRichStateService:
        gathering === undefined
          ? null
          : new GatheringRichStateService({
              getSetting: (key) => (key === 'gatheringConfig' ? config : null),
            }),
    });
    return { facade, owned, bag };
  }

  for (const [user, callSite] of [
    [GM, gmAction],
    [PLAYER, ownerAction],
  ]) {
    it(`forwards every request field for ${user.isGM ? 'a GM' : 'an owner'}`, async () => {
      installClient();
      const built = installRoll(20);
      const { facade, owned, bag } = standUp(user);
      const answer = await facade.rollSystemCheck({
        actorId: 'owned',
        callSite,
        systemId: 'sys-2',
        checkKind: 'salvage',
        modifierIds: ['m-steady', 'm-world'],
        overrides: { dc: 17 },
        label: 'Forge',
        interactive: true,
        rollDecision: { bonus: 2 },
      });
      assert.equal(answer.outcome, O.checkPassed);
      assert.equal(answer.evaluation.target, 17);
      assert.deepEqual(answer.evaluation.appliedModifierIds, ['m-steady', 'm-world']);
      assert.equal(bag.calls.prompt, 0, 'a forwarded decision stands in for the prompt');
      const [input] = bag.calls.inputs;
      assert.equal(input.actor, owned);
      assert.equal(input.label, 'Forge');
      assert.equal(input.rollOptions.rollDecision.bonus, 2);
      assert.equal(posts.length, 1);
      assert.ok(built.some((formula) => formula.includes('2d6') && formula.includes('14')));
    });
  }

  it('describes the forwarded reference, with each expression for a GM', async () => {
    installClient();
    const { facade } = standUp(GM);
    const described = await facade.describeSystemCheck({ systemId: 'sys-2', checkKind: 'salvage' });
    assert.equal(described.outcome, O.read);
    assert.equal(described.formula, '2d6+@skill');
    assert.deepEqual(
      described.modifiers.map((row) => [row.id, row.expression]),
      [
        ['m-keen', '2'],
        ['m-steady', '1'],
        ['m-world', '3'],
      ]
    );
  });

  it("reads gathering's mode from the system's slice, and no slot with no service", async () => {
    installClient();
    installRoll();
    const routed = standUp(GM, { gathering: { resolutionMode: 'routed' } });
    const read = await routed.facade.describeSystemCheck({
      systemId: 'sys-2',
      checkKind: 'gathering',
    });
    assert.equal(read.resolutionMode, 'routed');
    assert.equal(read.enabled, true);
    const rolled = await routed.facade.rollSystemCheck({
      actorId: 'owned',
      callSite: gmAction,
      systemId: 'sys-2',
      checkKind: 'gathering',
    });
    assert.equal(rolled.outcome, O.rolled);
    assert.equal(rolled.outcomeId, 't-pass', 'the routed runner matched a tier');
    const absent = standUp(GM);
    const fallback = await absent.facade.describeSystemCheck({
      systemId: 'sys-2',
      checkKind: 'gathering',
    });
    assert.deepEqual([fallback.resolutionMode, fallback.enabled], [null, false]);
  });

  // The world reads no migration version, so it is below the upgrade: only a stored mode counts.
  const ROUTED_CASES = [
    ['a stored routed mode with its check on', { resolutionMode: 'routed' }, {}, 'routed', true],
    [
      'a stored routed mode with its check off',
      { resolutionMode: 'routed' },
      { enabled: false },
      'routed',
      false,
    ],
    [
      'no mode, below the upgrade, for an old routed economy and routed task',
      { economy: { resolutionMode: 'routed' }, tasks: [{ id: 't', resolutionMode: 'routed' }] },
      {},
      null,
      false,
    ],
  ];
  for (const [label, gathering, check, mode, enabled] of ROUTED_CASES) {
    it(`reads ${label} through the rich-state resolution`, async () => {
      installClient();
      installRoll();
      const { facade } = standUp(GM, { gathering, check });
      const request = { systemId: 'sys-2', checkKind: 'gathering' };
      const read = await facade.describeSystemCheck(request);
      assert.deepEqual([read.resolutionMode, read.enabled], [mode, enabled]);
      const rolled = await facade.rollSystemCheck({
        ...request,
        actorId: 'owned',
        callSite: gmAction,
      });
      assert.equal(rolled.outcome, enabled ? O.rolled : O.checkModeUnsupported);
    });
  }
});
