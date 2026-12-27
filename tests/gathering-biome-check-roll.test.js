/**
 * When a biome check term (#3874) rolls: after the player answers a prompt and never before it,
 * once per prepared check, never as 0 when it cannot roll, skipped where the dice grammar cannot
 * write it, and naming no biome in a blind place or a secret check.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import {
  rollPassFailCheck,
  withBiomeBenefit,
  withBiomeTerm,
} from '../src/systems/gatheringBiomeCheckRoll.js';
import { placedBiomeCheck } from '../src/systems/gatheringBiomeCheckTerm.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { BLIND_WAITING_TASK_PREFIX } from '../src/systems/gatheringEngineInternals.js';
import { rollSimpleCheck } from '../src/systems/gatheringSimpleCheck.js';
import { evaluatePreparedJournalCheck } from '../src/systems/journalPreparedCheck.js';
import { createJournalRunPrivatePreparation } from '../src/systems/journalRunPrivatePreparation.js';

import {
  actor,
  biomeRuntime,
  installBiomeRoll,
  placedTask,
  routedCheck,
} from './helpers/biomeCheckRoll.js';
import { installKeyedI18n } from './helpers/localizedCopy.js';
import { gatheringFixture } from './helpers/real-gathering-attempt.js';

const SUM_OVER = { product: 'sum', direction: 'over', target: { source: 'fixed' } };

/** A Simple pass/fail input against DC 15 whose prompt answers `answer` and records each ask. */
function promptedInput(answer) {
  const asked = [];
  return {
    asked,
    input: {
      formula: '1d20',
      dc: 15,
      actor,
      label: 'Gathering',
      evaluation: SUM_OVER,
      rollOptions: {
        interactive: true,
        prompt: async (shown) => {
          asked.push(shown);
          return answer;
        },
      },
    },
  };
}

const biomeRolls = (roll) => roll.built.filter((formula) => formula === '1d4');

test('a cancelled prompt rolls no term, and the prompt never shows it', async (t) => {
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const { asked, input } = promptedInput({ confirmed: false });
  const first = await rollPassFailCheck(biomeRuntime('simple'), input);
  const second = await rollPassFailCheck(biomeRuntime('simple'), input);
  assert.equal(first.cancelled, true);
  assert.equal(second.cancelled, true);
  assert.deepEqual(biomeRolls(roll), [], 'cancelling twice rolled no biome expression');
  assert.equal(asked.length, 2);
  for (const shown of asked) assert.doesNotMatch(JSON.stringify(shown), /Biome|1d4/);
});

test('a confirmed prompt is asked once, then the term rolls once into the check', async (t) => {
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const { asked, input } = promptedInput({ confirmed: true });
  const rolled = await rollPassFailCheck(biomeRuntime('simple'), input);
  assert.equal(asked.length, 1, 'the answer is replayed, never asked again');
  assert.deepEqual(biomeRolls(roll), ['1d4']);
  assert.ok(roll.built.includes('1d20 + 3[Biome]'));
  assert.equal(rolled.success, true, '12 + 3 meets DC 15');
});

test('a term that does not roll refuses the check, never counting as 0', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const roll = installBiomeRoll({ main: 16, terms: { '1d4': NaN } });
  t.after(roll.restore);
  const penalty = [{ biomeId: 'forest', formula: '1d4', dcShift: null }];
  const legacy = await rollSimpleCheck({
    check: { rollFormula: '1d20', dc: 15 },
    rollFormula: '1d20',
    actor,
    task: biomeRuntime('simple', penalty),
    interactive: false,
  });
  assert.equal(legacy.misconfigured, true);
  assert.equal(legacy.data.targetRefusal, 'modifier-unrolled');
  assert.equal(roll.built.includes('1d20'), false, 'the check itself never rolled');
  assert.doesNotMatch(legacy.message, /biome|forest/i, 'the refusal names no biome');

  let reached = false;
  const evaluate = withBiomeTerm(async () => {
    reached = true;
    return { success: true };
  });
  const preparation = {
    rollFormula: '1d20',
    checkConfig: { biomeCheck: { aggregation: 'cumulative', formulas: ['1d4'] } },
  };
  const refused = await evaluate(preparation, actor, {}, { label: 'Gathering' });
  assert.equal(refused.misconfigured, true);
  assert.equal(reached, false, 'the authority refuses before its check rolls');
});

test('a total goes through the check modifier guard: a decimal writes, an exponent skips', () => {
  const place = (value) =>
    withBiomeBenefit({ formula: '1d20', evaluation: SUM_OVER }, value, 'Biome');
  assert.equal(place(0.5).formula, '1d20 + 0.5[Biome]', 'the grammar writes a decimal constant');
  const exponent = place(1e-7);
  assert.equal(exponent.formula, '1d20', 'the grammar has no exponent, so 1e-7 appends nothing');
  assert.deepEqual(exponent.contributions, []);
  assert.equal(place(-2).formula, '1d20 - 2[Biome]');
});

test('DC shifts combine under each Biome modifiers rule', () => {
  const shifted = (aggregation) =>
    placedTask(
      {
        biomes: ['forest', 'swamp', 'marsh'],
        terms: [
          { biomeId: 'forest', dcShift: 4 },
          { biomeId: 'swamp', dcShift: 2 },
          { biomeId: 'marsh', dcShift: -3 },
        ],
      },
      { biomes: ['forest', 'swamp', 'marsh'], aggregation }
    ).biomeCheck.dcShift;
  assert.equal(shifted('cumulative'), 3, '4 + 2 − 3');
  assert.equal(shifted('strongestOfEach'), 1, 'the largest raise and the largest cut: 4 − 3');
  assert.equal(shifted('dominant'), 4, 'the largest magnitude');
});

/** The one-use prepare token a GM issues for `privateEvaluation`, and its store. */
function issuedToken(privateEvaluation) {
  let id = 0;
  const store = createJournalRunPrivatePreparation({
    now: () => 1000,
    currentUser: () => ({ id: 'gm' }),
    activeGM: () => ({ id: 'gm' }),
    nextRandomId: () => `id-${(id += 1)}`,
  });
  const state = { prepareTokens: {} };
  const binding = {
    operation: 'execute',
    actorUuid: actor.uuid,
    runType: 'gathering',
    runId: 'run-1',
    expectedRevision: 1,
  };
  const issued = { requestId: 'prepare', senderId: 'player' };
  const token = store.issue(state, issued, { ...binding, privateEvaluation }, 2000);
  const consumePrepareToken = (value, expected) =>
    store.consume(state, { requestId: 'execute', senderId: 'player' }, value, expected);
  return { token, binding, consumePrepareToken };
}

test('a prepared check sent twice rolls its term once', async (t) => {
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const engine = new GatheringEngine({ localize: (key) => key });
  engine.versionedRunAuthority = { evaluatePreparedRunCheck };
  const privateEvaluation = {
    mode: 'simple',
    rollFormula: '1d20',
    checkConfig: {
      rollFormula: '1d20',
      biomeCheck: { aggregation: 'cumulative', formulas: ['1d4'] },
    },
    decisionPolicy: { dc: 15, target: 15, targetSource: 'fixed', thresholdMode: 'meet' },
  };
  const { token, binding, consumePrepareToken } = issuedToken(privateEvaluation);
  const request = { requestId: 'execute', senderId: 'player', payload: { prepareToken: token } };
  const send = () =>
    evaluatePreparedJournalCheck({
      request,
      context: { actor, run: { id: 'run-1' }, sender: { id: 'player' } },
      binding,
      evaluate: (args) => engine.evaluatePreparedVersionedCheck(args),
      consumePrepareToken,
      currentRealmIsActiveGm: () => true,
      spent: {},
    });
  const first = await send();
  const replay = await send();
  assert.equal(first.checkResult?.success, true);
  assert.equal(replay.response?.success, false, 'the spent token answers no second roll');
  assert.deepEqual(biomeRolls(roll), ['1d4']);
});

test('a secret check hands no record a player reads that names a biome', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const engine = new GatheringEngine({ localize: (key) => key });
  engine.versionedRunAuthority = { evaluatePreparedRunCheck };
  const { system, environment } = gatheringFixture({ mode: 'routed' });
  system.gatheringCraftingCheck.routed = routedCheck();
  const task = biomeRuntime('routed');
  const described = engine._versionedCheckDescriptor({
    actor,
    run: { taskId: `${BLIND_WAITING_TASK_PREFIX}${task.id}` },
    system,
    environment,
    task,
  });
  const result = await engine.evaluatePreparedVersionedCheck({
    actor,
    privateEvaluation: described.privateEvaluation,
  });
  assert.deepEqual(biomeRolls(roll), ['1d4'], 'the secret check still rolls its term');
  assert.ok(roll.built.includes('1d20 + 3'), 'unlabelled');
  const { triggerFacts: _gmOnly, ...readable } = result;
  assert.doesNotMatch(JSON.stringify(readable), /biome|forest|1d4/i);
  assert.doesNotMatch(JSON.stringify(described.publicPrompt), /biome|forest|1d4/i);
});

test('a blind place marks its rows, so an older roll there names no biome', async (t) => {
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const normalized = { biomeCheckTerms: [{ biomeId: 'forest', formula: '1d4', dcShift: null }] };
  const rules = { biomeModifierAggregation: 'cumulative' };
  const blind = { biomes: ['forest'], selectionMode: 'blind' };
  const placed = placedBiomeCheck(normalized, { environment: blind, rules });
  assert.equal(placed.biomeCheck.blind, true);
  const targeted = placedBiomeCheck(normalized, { environment: { biomes: ['forest'] }, rules });
  assert.equal(Object.hasOwn(targeted.biomeCheck, 'blind'), false);
  const task = { id: 'task-a', resolutionMode: 'simple', checkEnabled: true, ...placed };
  const { input } = promptedInput({ confirmed: true });
  await rollPassFailCheck(task, input);
  assert.ok(roll.built.includes('1d20 + 3'), 'the total rides unlabelled');
  assert.equal(roll.built.includes('1d20 + 3[Biome]'), false);
});
