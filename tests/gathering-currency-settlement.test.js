/**
 * A gathering currency credit when the run's writes fail, on the real effect runner, blind store
 * and boot recovery: a credit is stated for the GM before it is paid, paid once whatever is
 * retried or recovered, paid to the gatherer alone under the run's own marker, and a run that
 * cannot go on is flagged for the GM rather than left planned.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { COMPANION_EFFECT_MARKER_KEY } from '../src/config/flags.js';
import { SETTING_KEYS } from '../src/config/settings.js';

import { BLIND_ENVIRONMENT_ID, BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { playerViewer } from './helpers/gatheringAttemptHarness.js';
import { BAIT, consumedWorld, holdItem } from './helpers/gatheringConsumedWorld.js';
import {
  attempt,
  currencyWorld,
  GOLD,
  goldOf,
  interruptCredit,
  ORE,
  purseActor,
  restoreCurrencyWorld,
  rewardsEffect,
  settled,
} from './helpers/gatheringCurrencyWorld.js';
import { TASK_ID } from './helpers/gatheringEconomyWorld.js';
import { bootRecovery, onlyRun, phases } from './helpers/gatheringEffectCrash.js';

afterEach(restoreCurrencyWorld);

/** The first journal write whose transitions match `match` is refused, then writes go through. */
function refuseJournalWrite(runManager, match) {
  const update = runManager.updateExecutionJournal.bind(runManager);
  runManager.updateExecutionJournal = async (actor, runId, transitions, options) => {
    if ([transitions].flat().some(match)) {
      runManager.updateExecutionJournal = update;
      throw new Error('the journal write was lost');
    }
    return update(actor, runId, transitions, options);
  };
}

const begins = (effectId) => (transition) =>
  transition.type === 'effectApplying' && transition.effectId === effectId;

describe('a gathering currency credit cut short', () => {
  it('stays credited once and flagged for the GM after recovery and a retry', async () => {
    const economy = currencyWorld();
    const started = await economy.start();
    interruptCredit(economy.world.actor);
    await settled(economy.execute(started));
    await bootRecovery(economy.world);
    await settled(economy.execute(started));
    const run = onlyRun(economy);
    assert.equal(run.executionJournal.status, 'recoveryRequired');
    assert.equal(phases(run).rewards, 'applying');
    assert.equal(goldOf(economy.world.actor), 30, 'credited once, never again');
  });

  it('flags a run stopped after its Items with the credit not begun, paying nothing', async () => {
    const economy = currencyWorld();
    const started = await economy.start();
    refuseJournalWrite(economy.world.runManager, begins('rewards'));
    const failed = await settled(economy.execute(started));
    assert.equal(failed?.code, 'RECOVERY_REQUIRED');
    await bootRecovery(economy.world);
    await settled(economy.execute(started));
    const run = onlyRun(economy);
    assert.equal(run.executionJournal.status, 'recoveryRequired', 'left for the GM');
    assert.deepEqual([phases(run).results, phases(run).rewards], ['applied', 'planned']);
    assert.deepEqual(
      rewardsEffect(run).planned.map(({ unit, amount }) => [unit, amount]),
      [['gp', 25]],
      'with what was due'
    );
    assert.equal(goldOf(economy.world.actor), 5, 'and nothing paid');
  });

  it('pays once, and flags the run, when the write that begins the next effect is lost', async () => {
    const economy = currencyWorld();
    const started = await economy.start();
    refuseJournalWrite(economy.world.runManager, begins('presentation'));
    const failed = await settled(economy.execute(started));
    assert.equal(failed?.code, 'RECOVERY_REQUIRED');
    assert.equal(phases(onlyRun(economy)).rewards, 'applied');
    await settled(economy.execute(started));
    await bootRecovery(economy.world);
    const run = onlyRun(economy);
    assert.equal(run.executionJournal.status, 'recoveryRequired', 'whichever effect it was');
    assert.equal(phases(run).presentation, 'planned');
    assert.equal(goldOf(economy.world.actor), 30, 'the gold moved once');
  });
});

describe('a gathering currency credit whose stored plan is gone', () => {
  it('is left for the GM on an opaque blind run, not acknowledged as paid', async () => {
    const economy = currencyWorld({ selectionMode: 'blind' });
    const started = await economy.start();
    const store = economy.world.engine.blindRunStore;
    const get = store.get.bind(store);
    store.get = (runId) => {
      const record = get(runId);
      return record && { ...record, currencyPlan: undefined };
    };
    const failed = await settled(economy.execute(started));
    assert.equal(failed?.code, 'RECOVERY_REQUIRED');
    const run = onlyRun(economy);
    assert.equal(run.executionJournal.status, 'recoveryRequired');
    assert.notEqual(phases(run).rewards, 'applied');
    assert.equal(goldOf(economy.world.actor), 5);
  });
});

describe('a gathering currency credit paid', () => {
  it('goes to the gatherer while a companion pays the items the task uses up', async () => {
    const economy = currencyWorld({
      build: consumedWorld,
      requirements: [{ options: [{ quantity: 2, match: BAIT }] }],
    });
    const friend = purseActor('companion', 7);
    const bait = holdItem(friend, { id: 'friend-bait', quantity: 3, componentId: 'comp-bait' });
    const started = await economy.start({ sources: [friend] });
    assert.deepEqual(economy.run(started.runId).componentSourceActorUuids, [
      'Actor.actor-blind',
      'Actor.companion',
    ]);
    await economy.execute(started);
    assert.equal(economy.quantity(bait), 1, "the companion's bait is spent");
    assert.equal(goldOf(friend), 7, "the companion's gold is unchanged");
    assert.equal(goldOf(economy.world.actor), 30, 'the gatherer gains exactly the credit');
  });

  it("marks the gatherer's purse with this run and the rewards effect", async () => {
    const economy = currencyWorld();
    const { run } = await attempt(economy);
    const marker = economy.world.actor._source.flags.fabricate[COMPANION_EFFECT_MARKER_KEY];
    assert.equal(marker.runId, run.id);
    assert.equal(marker.effectId, 'rewards');
  });

  it('pays two runs of one actor settling together each its own amount', async () => {
    const economy = currencyWorld();
    const { world } = economy;
    const config = world.settings.get(SETTING_KEYS.GATHERING_CONFIG);
    const [first] = config.systems[BLIND_SYSTEM_ID].tasks;
    const second = structuredClone(first);
    Object.assign(second, { id: 'task-second', name: 'Second' });
    second.resultGroups[0].results = [{ ...GOLD, id: 'r-silver', quantity: 4 }];
    config.systems[BLIND_SYSTEM_ID].tasks.push(second);
    world.environments[0].taskIds?.push?.('task-second');
    const startTask = (taskId, token) =>
      world.engine.startVersionedRun({
        viewer: playerViewer,
        actor: world.actor,
        environmentId: BLIND_ENVIRONMENT_ID,
        taskId,
        executionGrant: { token },
        requestId: `request-${token}`,
      });
    // Both terminals are planned before either credit, and the credits then land one by one.
    const creator = world.engine.resultCreator;
    let planned = 0;
    let bothPlanned;
    const gate = new Promise((resolve) => (bothPlanned = resolve));
    let credits = gate;
    world.engine.resultCreator = {
      ...creator,
      plan: async (payload) => {
        const answer = await creator.plan(payload);
        if (++planned === 2) bothPlanned();
        return answer;
      },
      credit: (payload) => (credits = credits.then(() => creator.credit(payload))),
    };
    const one = await startTask(TASK_ID, 'start');
    const two = await startTask('task-second', 'start-two');
    assert.ok(one.runId && two.runId, 'both runs started');
    await Promise.all([economy.execute(one), economy.execute(two, { token: 'execute-two' })]);
    assert.equal(planned, 2);
    const paid = (started) => rewardsEffect(economy.run(started.runId)).receipt.currencyCredits;
    assert.deepEqual(
      paid(one).map(({ amount }) => amount),
      [25]
    );
    assert.deepEqual(
      paid(two).map(({ amount }) => amount),
      [4]
    );
    assert.equal(goldOf(world.actor), 34);
  });
});

/** Everything a start could spend or write, as one comparable value. */
function worldState(economy, items) {
  const { world } = economy;
  return JSON.stringify({
    stamina: economy.stamina(),
    environments: world.environments,
    items: items.map((item) => economy.quantity(item)),
    gold: goldOf(world.actor),
    created: world.created.length,
    active: world.runManager.getActiveRuns(world.actor).map((run) => run.id),
    history: world.runManager.getRunHistory(world.actor).length,
  });
}

describe('a gathering currency the world cannot credit', () => {
  it('refuses the start with nothing spent, written or begun', async () => {
    const economy = currencyWorld({
      build: consumedWorld,
      requirements: [{ options: [{ quantity: 1, match: BAIT }] }],
      eventPolicy: 'exclusive',
    });
    const { world } = economy;
    const bait = holdItem(world.actor, { id: 'bait', quantity: 2, componentId: 'comp-bait' });
    await world.runManager.createRun(world.actor, {
      craftingSystemId: BLIND_SYSTEM_ID,
      environmentId: BLIND_ENVIRONMENT_ID,
      taskId: 'task-elsewhere',
    });
    economy.system.requirements.currency.enabled = false;
    const before = worldState(economy, [bait]);
    const started = await economy.start();
    assert.equal(started.success, false);
    assert.equal(worldState(economy, [bait]), before);
  });
});

describe('the credit effect as a player receives it', () => {
  /** An opaque blind run's effects as the player's client reads them off the run. */
  async function blindEffects(results) {
    const economy = currencyWorld({ selectionMode: 'blind', results });
    const { run } = await attempt(economy);
    restoreCurrencyWorld();
    return run.executionJournal.effects;
  }

  it('is the same on an opaque blind run with and without a currency', async () => {
    assert.deepEqual(await blindEffects([ORE, GOLD]), await blindEffects([ORE]));
  });

  it('is absent from a run that can be seen and awards no currency', async () => {
    const { run } = await attempt(currencyWorld({ results: [ORE] }));
    assert.equal(rewardsEffect(run), null);
  });
});
