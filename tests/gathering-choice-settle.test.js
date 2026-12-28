/**
 * Settling a finished gathering run's pending award choice through crafting's settle (#3875): the
 * picked Item created or stacked through the gathering creator on the gatherer, a picked currency
 * credited, each once per request, the pick rules crafting's, and the attempt's own journal left
 * as it was.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { withGatheringAwardChoice } from '../src/systems/gatheringAwardChoiceSettle.js';
import {
  authorizeAwardChoice,
  awardChoiceDismissalRefusal,
} from '../src/systems/journalRunAwardChoice.js';
import {
  createGatheringJournalRunOperations,
  createJournalRunCommandService,
  installGatheringJournalRunAuthority,
} from '../src/systems/journalRunCommands.js';

import {
  choice,
  choiceWorld,
  COIN,
  gather,
  GEM,
  goldOf,
  heldItems,
  ORE,
  restoreCurrencyWorld,
  SALT,
} from './helpers/gatheringChoiceWorld.js';
import { replicatedAuthorityFixture } from './helpers/replicatedJournalAuthority.js';
import { withRoll } from './helpers/seededRoll.js';

afterEach(restoreCurrencyWorld);

const GM = Object.freeze({ id: 'gm', isGM: true });
const USERS = new Map([
  ['gm', GM],
  ['owner', { id: 'owner', isGM: false }],
  ['stranger', { id: 'stranger', isGM: false }],
]);

/** The GM's real command service over `economy`, gathering's operations wrapped as `main.js`
 *  wraps them, and `send(runId, picks, sender, requestId)` a page's `chooseAward`. */
function commandWorld(economy) {
  const { world } = economy;
  world.actor.testUserPermission = (user, level) => level === 'OWNER' && user?.id === 'owner';
  const fixture = replicatedAuthorityFixture({ now: () => 1000 });
  let sequence = 0;
  const services = {};
  const operations = createGatheringJournalRunOperations({
    engine: world.engine,
    runManager: world.runManager,
    getService: () => services.gm,
    getUser: (id) => USERS.get(id) ?? null,
  });
  services.gm = createJournalRunCommandService({
    authority: fixture.authority,
    operations: { gathering: withGatheringAwardChoice(operations, () => world.engine) },
    currentUser: () => GM,
    activeGM: () => GM,
    getUser: (id) => USERS.get(id) ?? null,
    resolveUuid: async (uuid) => (uuid === world.actor.uuid ? world.actor : null),
    emit: () => {},
    randomId: () => `gm-${++sequence}`,
    timeoutMs: 2000,
    now: () => 1000,
  });
  installGatheringJournalRunAuthority({
    engine: world.engine,
    service: services.gm,
    evaluatePreparedRunCheck: () => ({ engineEvaluated: true, success: true, data: {} }),
  });
  const send = (runId, picks, sender, requestId) =>
    services.gm.handleRequest(
      {
        requestId,
        sessionId: `session-${sender}`,
        actorUuid: world.actor.uuid,
        runType: 'gathering',
        runId,
        expectedRevision: economy.run(runId).runRevision,
        action: 'chooseAward',
        payload: { choiceId: 'choice', picks },
      },
      sender
    );
  return { send };
}

const MORE_ORE = Object.freeze({ id: 'm-ore', componentId: 'comp-ore', quantity: 2 });

/** A Roll whose every total is `total`. */
const fixedRoll = (total) =>
  class extends globalThis.Roll {
    async evaluate() {
      await super.evaluate();
      Object.defineProperty(this, 'total', { value: total, configurable: true });
      return this;
    }
  };

/** Hold the next Item creation, `before` or after its Items exist: `reached` settles there, and
 *  the creation goes on once `release` is called. */
function holdCreation(economy, before) {
  const creator = economy.world.engine.resultCreator;
  const { create } = creator;
  const reached = Promise.withResolvers();
  const held = Promise.withResolvers();
  const pause = () => {
    reached.resolve();
    return held.promise;
  };
  creator.create = async (payload) => {
    if (before) await pause();
    const receipts = await create(payload);
    if (!before) await pause();
    return receipts;
  };
  return { reached: reached.promise, release: held.resolve };
}

describe("settling a gathering run's award choice", () => {
  it('awards the picked Item through the gathering creator, records the pick, and keeps the attempt journal', async () => {
    const economy = choiceWorld({ results: [ORE, choice([MORE_ORE, GEM])] });
    const { run } = await gather(economy);
    const journal = structuredClone(run.executionJournal);
    const settled = await economy.choose(run.id, ['m-ore']);
    assert.equal(settled.success, true);
    assert.equal(settled.disposition, 'awarded');
    const receipt = economy.created.at(-1);
    assert.deepEqual(
      [receipt.componentId, receipt.resultRowId, receipt.quantity],
      ['comp-ore', 'win:choice:1:m-ore', 2],
      "awarded through the gathering creator and its stack guard, on the gatherer's Items"
    );
    assert.equal(receipt.actorUuid, economy.world.actor.uuid);
    const after = economy.run(run.id);
    const [owed] = after.pendingAwardChoices;
    assert.deepEqual([owed.picks, owed.outcome, owed.settledAt], [['m-ore'], 'awarded', 1000]);
    assert.deepEqual(after.groupAwards.at(-1).selections, [{ alternativeId: 'm-ore' }]);
    assert.equal(after.awardChoiceJournal.status, 'committed');
    assert.deepEqual(after.executionJournal, journal, 'the attempt journal is untouched');
  });

  it('answers a repeated request with its committed outcome and awards nothing more', async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    await economy.choose(run.id, ['m-gem']);
    const again = await economy.choose(run.id, ['m-gem']);
    assert.equal(again.success, true);
    assert.equal(again.disposition, 'awarded');
    assert.deepEqual(heldItems(economy.world.actor), [
      ['Ore', 1],
      ['Gem', 2],
    ]);
  });

  it('refuses a second request for a settled choice, at the command and at the settle', async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    const request = (requestId) => ({
      runType: 'gathering',
      requestId,
      payload: { choiceId: 'choice', picks: ['m-salt'] },
    });
    assert.equal(authorizeAwardChoice({ run, request: request('first') }), true);
    await economy.choose(run.id, ['m-gem'], { requestId: 'first' });
    const settledRun = economy.run(run.id);
    assert.equal(authorizeAwardChoice({ run: settledRun, request: request('first') }), true);
    assert.equal(
      authorizeAwardChoice({ run: settledRun, request: request('second') }).reason,
      'award-choice-settled'
    );
    const refused = await economy.choose(run.id, ['m-salt'], { requestId: 'second' });
    assert.equal(refused.success, false);
    assert.equal(refused.code, 'AWARD_CHOICE_ALREADY_SETTLED');
    assert.equal(heldItems(economy.world.actor).length, 2, 'nothing more is awarded');
  });

  it("reads the stored run, not this client's cached copy, before it awards", async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    economy.run(run.id);
    const stored = economy.world.actor.flags.fabricate.gatheringRuns.history[0];
    Object.assign(stored.pendingAwardChoices[0], {
      picks: ['m-salt'],
      settledAt: 900,
      outcome: 'awarded',
    });
    const refused = await economy.choose(run.id, ['m-gem'], { requestId: 'late' });
    assert.equal(refused.success, false, 'another client settled it');
    assert.deepEqual(heldItems(economy.world.actor), [['Ore', 1]]);
  });

  it('awards once when two requests race for one choice', async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    const answers = await Promise.allSettled([
      economy.choose(run.id, ['m-gem'], { requestId: 'first' }),
      economy.choose(run.id, ['m-salt'], { requestId: 'second' }),
    ]);
    const values = answers.map((answer) => answer.value);
    const awarded = values.findIndex((value) => value?.disposition === 'awarded');
    const loser = values[1 - awarded];
    assert.deepEqual([loser?.success, loser?.code], [false, 'STALE_RUN_REVISION'], 'a refusal');
    const [owed] = economy.run(run.id).pendingAwardChoices;
    assert.deepEqual(owed.picks, [['m-gem'], ['m-salt']][awarded], "the winner's pick alone");
    assert.deepEqual(heldItems(economy.world.actor), [
      ['Ore', 1],
      [
        ['Gem', 2],
        ['Salt', 3],
      ][awarded],
    ]);
  });

  for (const [when, before] of [
    ['before its award', true],
    ['after its award and before its commit', false],
  ]) {
    it(`refuses a second request that arrives while the first is held ${when}`, async () => {
      const economy = choiceWorld();
      const { run } = await gather(economy);
      const { reached, release } = holdCreation(economy, before);
      const first = economy.choose(run.id, ['m-gem'], { requestId: 'first' });
      await reached;
      const second = await economy.choose(run.id, ['m-salt'], { requestId: 'second' });
      release();
      assert.equal(second.success, false);
      assert.match(JSON.stringify(second), /still in progress/);
      assert.equal((await first).disposition, 'awarded');
      assert.deepEqual(economy.run(run.id).pendingAwardChoices[0].picks, ['m-gem']);
      assert.deepEqual(heldItems(economy.world.actor), [
        ['Ore', 1],
        ['Gem', 2],
      ]);
    });
  }

  it('awards a picked member at the amount its settle rolled, an Item or a currency', async () => {
    const members = [GEM, COIN].map((member) => ({ ...member, quantityFormula: '1d6' }));
    for (const [pick, read] of [
      ['m-gem', ({ world }) => heldItems(world.actor).at(-1)[1]],
      ['m-coin', ({ world }, before) => goldOf(world.actor) - before],
    ]) {
      const economy = choiceWorld({ results: [choice(members)] });
      const { run } = await gather(economy);
      const before = goldOf(economy.world.actor);
      const settled = await withRoll(fixedRoll(6), () => economy.choose(run.id, [pick]));
      assert.equal(settled.disposition, 'awarded', JSON.stringify(settled));
      assert.equal(read(economy, before), 6, `${pick}: the roll, not the stored amount`);
    }
  });

  it('refuses more picks than the choice allows', async () => {
    const group = choice([GEM, SALT], { awardStrategy: 'upTo', awardCount: 1 });
    const economy = choiceWorld({ results: [group] });
    const { run } = await gather(economy);
    const refused = await economy.choose(run.id, ['m-gem', 'm-salt']);
    assert.equal(refused.code, 'AWARD_PICK_TOO_MANY');
    assert.deepEqual(heldItems(economy.world.actor), []);
  });

  it("is refused while the run's other awards need recovery", async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    const stored = economy.world.actor.flags.fabricate.gatheringRuns.history[0];
    stored.executionJournal.status = 'recoveryRequired';
    economy.world.runManager.invalidateCache();
    await assert.rejects(economy.choose(run.id, ['m-gem']), { code: 'RECOVERY_REQUIRED' });
    assert.equal(heldItems(economy.world.actor).length, 1, "only the attempt's own Ore");
    assert.equal(economy.run(run.id).pendingAwardChoices[0].settledAt, undefined);
  });

  it('credits a picked currency once', async () => {
    const economy = choiceWorld({ results: [choice([COIN, GEM])] });
    const { run } = await gather(economy);
    await economy.choose(run.id, ['m-coin']);
    await economy.choose(run.id, ['m-coin']);
    assert.equal(goldOf(economy.world.actor), 9);
    assert.deepEqual(
      economy.run(run.id).currencyCredits?.map(({ amount }) => amount),
      [4]
    );
  });

  it("awards the run's gatherer through the Journal's chooseAward, and blocks dismissal until then", async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    assert.equal(awardChoiceDismissalRefusal(run)?.reason, 'award-choice-pending');
    const operations = withGatheringAwardChoice({}, () => economy.world.engine);
    const result = await operations.chooseAward({
      actor: economy.world.actor,
      run,
      payload: { choiceId: 'choice', picks: ['m-salt'] },
      executionGrant: { token: 'pick' },
      requestId: 'request-pick',
      expectedRevision: run.runRevision,
    });
    assert.equal(result.success, true);
    assert.deepEqual(heldItems(economy.world.actor).at(-1), ['Salt', 3]);
    assert.equal(awardChoiceDismissalRefusal(economy.run(run.id)), null);
  });

  it("settles through the GM's command service for the gatherer's owner, and nobody else", async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    const { send } = commandWorld(economy);
    const refused = await send(run.id, ['m-gem'], 'stranger', 'request-stranger');
    assert.equal(refused.success, false, 'a user who owns neither the gatherer nor the world');
    assert.equal(economy.run(run.id).pendingAwardChoices[0].settledAt, undefined);
    const settled = await send(run.id, ['m-gem'], 'owner', 'request-owner');
    assert.equal(settled.success, true, JSON.stringify(settled));
    const again = await send(run.id, ['m-salt'], 'gm', 'request-gm');
    assert.equal(again.success, false, 'a second request for the settled choice');
    assert.deepEqual(heldItems(economy.world.actor), [
      ['Ore', 1],
      ['Gem', 2],
    ]);
  });
});
