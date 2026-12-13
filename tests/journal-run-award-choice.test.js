/**
 * `chooseAward` through the Journal command service. The edge admits it with a
 * valid payload, authorizes it by actor ownership alone, refuses a settled choice and a
 * non-crafting run, and holds a run that owes a pick out of dismissal; the last tests drive the
 * real engine through the service, as the player and as the GM.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { AWARD_PICK_CODES } from '../src/systems/choiceGroupAward.js';
import { createJournalRunCommandService } from '../src/systems/journalRunCommands.js';
import { serializedOperationResult } from '../src/systems/journalRunReply.js';

import { coin, craftWithGroup, gem, lore, pickGroup } from './helpers/choiceGroupWorld.js';
import {
  CAPTURE,
  chooseAward,
  installCaptureMacros,
  macroWorld,
} from './helpers/iterativeMacroWorld.js';

const USERS = new Map([
  ['player', { id: 'player', isGM: false }],
  ['other', { id: 'other', isGM: false }],
  ['gm', { id: 'gm', isGM: true }],
]);

const owed = (extra = {}) => ({
  choiceId: 'pick',
  awardStrategy: 'upTo',
  count: 2,
  alternatives: [{ id: 'coin' }],
  ...extra,
});

const terminalRun = (choice = owed(), extra = {}) => ({
  id: 'run-1',
  lifecycleVersion: 1,
  runRevision: 4,
  status: 'succeeded',
  steps: [{ pendingAwardChoices: [choice] }],
  ...extra,
});

/** The command service over stub operations; `sender` is the realm that sends, `gm` the elected GM. */
function service({
  run = terminalRun(),
  sender = 'gm',
  gm = 'gm',
  operations = null,
  dismissed = {},
} = {}) {
  const calls = [];
  const actor = {
    uuid: 'Actor.a',
    testUserPermission: (user, level) => level === 'OWNER' && user?.id === 'player',
  };
  const sent = [];
  let sequence = 0;
  const commands = createJournalRunCommandService({
    authority: {
      availability: () => ({ available: true, reason: null }),
      run: async (request, handler) => {
        sent.push(request.requestId);
        return handler({ createExecutionGrant: (binding) => binding });
      },
      consumeExecutionGrant: () => null,
    },
    currentUser: () => USERS.get(sender),
    activeGM: () => USERS.get(gm) ?? null,
    getUser: (id) => USERS.get(id) ?? null,
    resolveUuid: async (uuid) => (uuid === actor.uuid ? actor : null),
    emit: () => {},
    randomId: () => `random-${(sequence += 1)}`,
    timeoutMs: 20,
    getDismissals: () => dismissed,
    setDismissals: async (next) => Object.assign(dismissed, next),
    operations: operations ?? {
      crafting: {
        getRun: () => run,
        // The crafting source-owner check, which a settle must never consult.
        authorize: async () => false,
        chooseAward: async (args) => {
          calls.push(args);
          return { success: true, disposition: 'awarded', run };
        },
      },
      gathering: { getRun: () => ({ ...run, runType: 'gathering' }) },
    },
  });
  return { commands, calls, sent, dismissed };
}

const choose = (extra = {}) => ({
  actorUuid: 'Actor.a',
  runType: 'crafting',
  runId: 'run-1',
  expectedRevision: 4,
  action: 'chooseAward',
  payload: { choiceId: 'pick', picks: ['coin'] },
  ...extra,
});

test('chooseAward is a mutating command, settled by the operation with its payload', async () => {
  const { commands, calls } = service();
  const reply = await commands.executeJournalRunCommand(choose());
  assert.equal(reply.success, true, reply.reason);
  assert.equal(reply.disposition, 'awarded');
  assert.equal(calls.length, 1, 'the crafting source-owner check was not consulted');
  assert.deepEqual(calls[0].payload, { choiceId: 'pick', picks: ['coin'] });
  assert.equal(calls[0].executionGrant.operation, 'chooseAward', 'its grant names the settle');
});

test('a malformed chooseAward payload is refused as an invalid command', async () => {
  for (const payload of [
    {},
    { choiceId: 'pick' },
    { choiceId: '', picks: [] },
    { choiceId: 'pick', picks: [3] },
  ]) {
    const { commands, calls } = service();
    const reply = await commands.executeJournalRunCommand(choose({ payload }));
    assert.equal(reply.reason, 'invalid-command', JSON.stringify(payload));
    assert.equal(calls.length, 0);
  }
});

test('only the actor owner or a GM may settle, and a GM settle reaches the same operation', async () => {
  const { commands, calls } = service();
  const nonOwner = await commands.handleRequest(
    { ...choose(), requestId: 'r1', sessionId: 's' },
    'other'
  );
  assert.equal(nonOwner.reason, 'owner-required');
  const owner = await commands.handleRequest(
    { ...choose(), requestId: 'r2', sessionId: 's' },
    'player'
  );
  assert.equal(owner.success, true);
  const gm = await commands.handleRequest({ ...choose(), requestId: 'r3', sessionId: 's' }, 'gm');
  assert.equal(gm.success, true);
  assert.equal(calls.length, 2);
});

test('a gathering run cannot settle an award choice', async () => {
  const { commands, calls } = service();
  const reply = await commands.executeJournalRunCommand(choose({ runType: 'gathering' }));
  assert.equal(reply.reason, 'unsupported-operation');
  assert.equal(calls.length, 0);
});

test('a settled choice is refused award-choice-settled unless it is the settle replaying', async () => {
  const settled = owed({ picks: ['coin'], settledAt: 9, outcome: 'awarded' });
  const journal = { status: 'committed', requestId: 'first-settle' };
  const { commands, calls } = service({
    run: terminalRun(settled, { awardChoiceJournal: journal }),
  });
  const fresh = await commands.executeJournalRunCommand(choose());
  assert.equal(fresh.reason, 'award-choice-settled');
  const replay = await commands.executeJournalRunCommand(choose({ requestId: 'first-settle' }));
  assert.equal(replay.success, true, 'the settle replaying its own request reaches the engine');
  assert.equal(calls.length, 1);
});

test('with no GM connected the settle is refused active-gm-missing and nothing runs', async () => {
  const { commands, calls, sent } = service({ sender: 'player', gm: 'nobody' });
  const reply = await commands.executeJournalRunCommand(choose());
  assert.equal(reply.reason, 'active-gm-missing');
  assert.equal(calls.length, 0);
  assert.deepEqual(sent, []);
});

test('a settle keeps the request id its caller names, so a replay answers from the ledger', async () => {
  const { commands, sent } = service();
  await commands.executeJournalRunCommand(choose({ requestId: 'caller-settle' }));
  await commands.executeJournalRunCommand(choose());
  assert.equal(sent[0], 'caller-settle');
  assert.match(sent[1], /^random-/, 'a settle naming none mints its own');
});

test('any other command mints its own request ids, so a check follow-up never replays', async () => {
  const sent = [];
  const commands = createJournalRunCommandService({
    authority: {
      availability: () => ({ available: true, reason: null }),
      // The first send answers a required check, as the ledger records it; the follow-up settles.
      run: async (request) => {
        sent.push(request.requestId);
        return sent.length === 1
          ? { success: true, checkRequired: true, prepareToken: 'token', promptDescriptor: {} }
          : { success: true };
      },
      consumeExecutionGrant: () => null,
    },
    currentUser: () => USERS.get('gm'),
    activeGM: () => USERS.get('gm'),
    getUser: (id) => USERS.get(id) ?? null,
    resolveUuid: async () => null,
    emit: () => {},
    randomId: () => `random-${sent.length}`,
  });
  const reply = await commands.executeJournalRunCommand(
    choose({ action: 'execute', payload: {}, requestId: 'caller-execute' }),
    { interactive: false }
  );
  assert.equal(reply.success, true);
  assert.equal(sent.length, 2, 'the check was answered by a second send');
  assert.ok(!sent.includes('caller-execute'), "the caller's id is never reused");
  assert.notEqual(sent[0], sent[1], 'the follow-up is a request of its own');
});

test('a run owing a pick cannot be dismissed until it is settled or needs recovery', async () => {
  const target = { actorUuid: 'Actor.a', runType: 'crafting', runId: 'run-1' };
  const pending = service();
  assert.equal((await pending.commands.dismissJournalRun(target)).reason, 'award-choice-pending');
  assert.deepEqual(pending.dismissed, {}, 'nothing was hidden');
  const settled = owed({ picks: [], settledAt: 9, outcome: 'forfeited' });
  assert.equal(
    (await service({ run: terminalRun(settled) }).commands.dismissJournalRun(target)).success,
    true
  );
  const stuck = terminalRun(owed(), { awardChoiceJournal: { status: 'recoveryRequired' } });
  assert.equal((await service({ run: stuck }).commands.dismissJournalRun(target)).success, true);
});

test('the reply names a pick the run still owes, and only then', () => {
  assert.equal(
    serializedOperationResult({ success: true, run: terminalRun() }).awardChoicePending,
    true
  );
  const settled = terminalRun(owed({ picks: ['coin'], settledAt: 1, outcome: 'awarded' }));
  assert.ok(!('awardChoicePending' in serializedOperationResult({ success: true, run: settled })));
});

test('the stage that left a pick answers awardChoicePending through the reply', async () => {
  const { executed } = await craftWithGroup(pickGroup());
  assert.equal(executed.awardChoicePending, true, 'the engine names it');
  assert.equal(serializedOperationResult(executed).awardChoicePending, true, 'the reply keeps it');
  const none = pickGroup({ awardCount: undefined, awardCountFormula: '1d2-2' });
  const { executed: plain } = await craftWithGroup(none, { script: { '1d2-2': [0] } });
  assert.ok(!('awardChoicePending' in plain), 'a stage owing nothing says nothing');
});

test('the reply carries a refusal code through, and only a non-empty one', () => {
  const refusal = { success: false, code: 'AWARD_PICK_UNKNOWN', run: terminalRun() };
  assert.equal(serializedOperationResult(refusal).code, 'AWARD_PICK_UNKNOWN');
  for (const code of ['', undefined, null, 7]) {
    const reply = serializedOperationResult({ ...refusal, code });
    assert.ok(!('code' in reply), `a ${JSON.stringify(code)} code is left out`);
  }
});

/** The real engine behind the command service, the sender owning the crafter unless a GM. */
function realService(world, { senderId }) {
  const { engine, actor, manager } = world;
  const users = new Map([
    ['history-player', { id: 'history-player', isGM: false }],
    ['history-gm', { id: 'history-gm', isGM: true }],
  ]);
  actor.uuid ??= 'Actor.crafter';
  actor.testUserPermission = (user, level) => level === 'OWNER' && user?.id === 'history-player';
  let sequence = 0;
  return createJournalRunCommandService({
    authority: {
      availability: () => ({ available: true, reason: null }),
      run: async (_request, handler) => handler({ createExecutionGrant: (binding) => binding }),
      consumeExecutionGrant: () => null,
    },
    currentUser: () => users.get('history-gm'),
    activeGM: () => users.get('history-gm'),
    getUser: (id) => users.get(id) ?? null,
    resolveUuid: async () => actor,
    emit: () => {},
    randomId: () => `${senderId}-${(sequence += 1)}`,
    operations: {
      crafting: {
        getRun: ({ runId }) => manager().getRun(actor, runId),
        authorize: async () => false,
        chooseAward: ({ run, payload, executionGrant, requestId, expectedRevision }) =>
          engine.settleAwardChoice({
            actor,
            runId: run.id,
            expectedRevision,
            executionGrant,
            requestId,
            choiceId: payload.choiceId,
            picks: payload.picks,
          }),
      },
    },
  });
}

const settleThrough = (commands, world, picks, extra = {}) =>
  commands.handleRequest(
    {
      requestId: extra.requestId ?? `settle-${picks.join('-')}`,
      sessionId: 'session',
      actorUuid: world.actor.uuid,
      runType: 'crafting',
      runId: world.runId,
      expectedRevision: world.run().runRevision,
      action: 'chooseAward',
      payload: { choiceId: 'pick', picks },
    },
    extra.senderId ?? 'history-player'
  );

test('the owner settles through the Journal, once, and the replay awards nothing', async () => {
  const { gp, learned, record, first, replay, tooMany, settledAgain } = await craftWithGroup(
    pickGroup(),
    {
      act: async (world) => {
        await world.execute();
        const commands = realService(world, { senderId: 'history-player' });
        const over = await settleThrough(commands, world, ['gem', 'coin', 'lore']);
        const answer = await settleThrough(commands, world, ['coin', 'lore']);
        const again = await commands.handleRequest(
          {
            requestId: 'settle-coin-lore',
            sessionId: 'session',
            actorUuid: world.actor.uuid,
            runType: 'crafting',
            runId: world.runId,
            expectedRevision: world.run().runRevision,
            action: 'chooseAward',
            payload: { choiceId: 'pick', picks: ['coin', 'lore'] },
          },
          'history-player'
        );
        return {
          tooMany: over,
          first: answer,
          replay: again,
          settledAgain: await settleThrough(commands, world, ['gem'], { requestId: 'later' }),
        };
      },
    }
  );
  assert.equal(tooMany.success, false, 'three picks against a ceiling of two');
  assert.equal(tooMany.code, AWARD_PICK_CODES.TOO_MANY);
  assert.equal(first.success, true, first.message ?? first.reason);
  assert.equal(replay.success, true, 'the same request answers its committed outcome');
  assert.equal(settledAgain.reason, 'award-choice-settled');
  assert.equal(gp, 4, 'credited exactly once');
  assert.deepEqual(learned, ['historical-recipe']);
  assert.equal(record.awardChoiceJournal.status, 'committed');
  assert.deepEqual(record.steps[0].pendingAwardChoices[0].picks, ['coin', 'lore']);
});

test('a GM settles a player run and the credit lands on the run actor', async () => {
  const group = pickGroup({
    awardStrategy: 'anyOne',
    awardCount: undefined,
    alternatives: [coin(), lore],
  });
  const { gp, two, settled } = await craftWithGroup(group, {
    act: async (world) => {
      await world.execute();
      const commands = realService(world, { senderId: 'history-gm' });
      const both = await settleThrough(commands, world, ['coin', 'lore'], {
        senderId: 'history-gm',
      });
      return {
        two: both,
        settled: await settleThrough(commands, world, ['coin'], { senderId: 'history-gm' }),
      };
    },
  });
  assert.equal(two.success, false, 'two picks under any one of');
  assert.equal(settled.success, true, settled.message ?? settled.reason);
  assert.equal(gp, 4, "the run actor's purse was credited");
});

for (const [label, steps, status] of [
  ['an archived', 1, 'succeeded'],
  ['an active', 2, 'inProgress'],
]) {
  test(`a late pick on ${label} run reads the iterative facts its step ended with`, async () => {
    const world = macroWorld({ choice: true, steps });
    assert.equal((await world.start()).success, true);
    await world.take('blast');
    await world.take('stoke');
    const settled = await chooseAward(world, ['gem']);
    assert.equal(settled.success, true, JSON.stringify(settled));
    const run = world.manager.getRun(world.actor, world.runId) ?? world.historyRun();
    assert.equal(run.status, status);
    const [award, pick] = world.seen;
    assert.equal(world.seen.length, 2, 'the award, then the pick');
    assert.deepEqual(pick.iterative, award.iterative);
    assert.deepEqual(pick.iterative.terminal, {
      kind: 'success',
      attempt: 2,
      resultGroupId: 's0-plain',
    });
    assert.equal(pick.context.checkResult, null);
  });
}

test('a late pick on the second step reads that step, not the first', async () => {
  const world = macroWorld({ choice: true, steps: 2 });
  assert.equal((await world.start()).success, true);
  await world.take('blast');
  await world.take('stoke');
  const first = await chooseAward(world, ['dross']);
  assert.equal(first.success, true, JSON.stringify(first));
  const begun = await world.begin();
  assert.equal(begun.success, true, JSON.stringify(begun));
  // The counters carry over at heat 4, so one `stoke` ends step 2 on its Plain group.
  await world.take('stoke');
  const settled = await chooseAward(world, ['gem']);
  assert.equal(settled.success, true, JSON.stringify(settled));
  assert.equal(world.seen.length, 3, 'two step awards, then the pick');
  const [, award, pick] = world.seen;
  assert.equal(pick.iterative.terminal.resultGroupId, 's1-plain');
  assert.deepEqual(pick.iterative, award.iterative);
});

test('a pick on a non-iterative versioned step hands its macro no iterative key', async () => {
  const seen = [];
  const group = pickGroup({ alternatives: [gem({ propertyMacroUuid: CAPTURE }), coin()] });
  await craftWithGroup(group, {
    act: async (world) => {
      world.system.features.propertyMacros = true;
      const calls = installCaptureMacros();
      await world.execute();
      const settled = await world.settle(['gem']);
      assert.equal(settled.success, true, JSON.stringify(settled));
      seen.push(...calls);
    },
  });
  assert.equal(seen.length, 1, 'the member macro ran');
  assert.equal(Object.hasOwn(seen[0].context, 'iterative'), false);
});
