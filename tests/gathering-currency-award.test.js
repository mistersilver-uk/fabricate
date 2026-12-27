/**
 * A gathering result set's currency, through the real engine: credited to the gatherer as a run
 * journal effect of its own, at the amount the terminal plan resolved, never twice; refused before
 * anything is spent when the world cannot credit it, again at a timed run's maturity; and told to
 * nobody, amount, unit or count, on an opaque blind run.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { SETTING_KEYS } from '../src/config/settings.js';
import { createGatheringResultCreator } from '../src/gatheringResultCreation.js';
import { ActorPropertyCoinSpender } from '../src/systems/CoinSpenders.js';
import { RECOVERABLE_EFFECT_KINDS } from '../src/systems/gatheringEffectRecovery.js';
import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';

import { applyDocumentUpdate } from './helpers/companionRewardWorld.js';
import { BLIND_SYSTEM_ID } from './helpers/gathering-blind-runs.js';
import { economyWorld, mergingActor } from './helpers/gatheringEconomyWorld.js';
import { installTriggerGlobals } from './helpers/gatheringTriggerWorld.js';
import { withRoll } from './helpers/seededRoll.js';

const LADDER = [
  { id: 'gp', label: 'Gold', abbreviation: 'gp', actorPath: 'system.currency.gp', contains: [] },
];
const GOLD = { id: 'r-gold', kind: 'currency', unit: 'gp', quantity: 25 };
const ORE = { id: 'r', componentId: 'comp-ore', quantity: 1 };

let restore = null;
afterEach(() => {
  restore?.();
  restore = null;
});

/** An actor whose currency lives on `_source`, as the world's credit writer reads and writes it. */
function purseActor(id, gp) {
  const actor = mergingActor({ id, uuid: `Actor.${id}` });
  actor._source = { system: { currency: { gp } }, flags: {} };
  Object.defineProperty(actor, 'system', { get: () => actor._source.system });
  actor.update = async (payload) => {
    applyDocumentUpdate(actor._source, payload);
    return actor;
  };
  return actor;
}

const goldOf = (actor) => actor._source.system.currency.gp;

/**
 * A world whose Simple task's set holds `results`, its Items recorded rather than written and its
 * currency credited for real, under a system whose currency is on unless `currency` is false.
 */
function currencyWorld({ results = [ORE, GOLD], currency = true, ...options } = {}) {
  restore = installTriggerGlobals().restore;
  const economy = economyWorld({ passes: true, ...options });
  const { world } = economy;
  world.actor = purseActor('actor-blind', 5);
  const [system] = world.systems;
  system.requirements = { currency: { enabled: currency } };
  const { tasks } = world.settings.get(SETTING_KEYS.GATHERING_CONFIG).systems[BLIND_SYSTEM_ID];
  tasks[0].resultGroups = [{ id: 'win', name: 'Yield', results: structuredClone(results) }];
  const currencySeams = {
    getCurrencyConfig: () => ({ spendStrategy: 'actorProperty', units: LADDER, macros: {} }),
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  const creator = createGatheringResultCreator(null, { currencySeams });
  world.engine.resultCreator = {
    ...creator,
    create: async (payload) => {
      world.created.push(payload);
      return [];
    },
  };
  return { ...economy, system, task: tasks[0] };
}

/** One attempt from start to its terminal commit, with the run it left. */
async function attempt(economy, { sources = undefined } = {}) {
  const started = await economy.start(sources && { actor: economy.world.actor });
  if (!started?.runId) return { started, run: null };
  const response = await economy.execute(started);
  return { started, response, run: economy.run(started.runId) };
}

const rewardsEffect = (run) =>
  run?.executionJournal?.effects.find((effect) => effect.effectId === 'rewards') ?? null;

describe('a gathering currency award', () => {
  it('credits the gatherer as its own effect after the Items, and records the credit', async () => {
    const economy = currencyWorld();
    const { run } = await attempt(economy);
    assert.equal(run.status, 'succeeded');
    assert.equal(goldOf(economy.world.actor), 30, 'twenty-five gold credited');
    const ids = run.executionJournal.effects.map((effect) => effect.effectId);
    assert.ok(ids.indexOf('rewards') === ids.indexOf('results') + 1, ids.join(','));
    const effect = rewardsEffect(run);
    assert.equal(effect.kind, 'awardRewards');
    assert.equal(effect.phase, 'applied');
    assert.deepEqual(effect.planned, ['r-gold']);
    assert.deepEqual(effect.receipt.currencyCredits, [
      { resultId: 'r-gold', unit: 'gp', amount: 25, unitName: 'gp' },
    ]);
    assert.equal(economy.world.created.length, 1, 'the Items were still awarded');
  });

  it('credits a rolled amount once, at the total the plan resolved', async () => {
    const economy = currencyWorld({ results: [{ ...GOLD, quantityFormula: '2d6' }] });
    const rolls = [];
    class CountedRoll extends globalThis.Roll {
      evaluate(options) {
        rolls.push(this.formula);
        return super.evaluate(options);
      }
    }
    const { run } = await withRoll(CountedRoll, () => attempt(economy));
    assert.deepEqual(rolls, ['2d6'], 'the amount is rolled once, when the terminal is planned');
    const [credit] = rewardsEffect(run).receipt.currencyCredits;
    assert.ok(credit.rolled, 'the credit records its roll');
    assert.ok(credit.amount >= 2 && credit.amount <= 12, String(credit.amount));
    assert.equal(goldOf(economy.world.actor), 5 + credit.amount, 'the purse moved by that total');
  });

  it('credits the gatherer, never a companion named to pay the costs', async () => {
    const economy = currencyWorld();
    const companion = purseActor('actor-companion', 7);
    const started = await economy.world.engine.startVersionedRun({
      viewer: { id: 'user-blind-player', isGM: false },
      actor: economy.world.actor,
      environmentId: economy.world.environments[0].id,
      taskId: economy.task.id,
      executionGrant: { token: 'start' },
      requestId: 'request-start',
      componentSourceActors: [companion],
    });
    await economy.execute(started);
    assert.equal(goldOf(economy.world.actor), 30, 'the gatherer is credited');
    assert.equal(goldOf(companion), 7, 'the companion is not');
  });

  it('pays once when the same execute is sent again', async () => {
    const economy = currencyWorld();
    const { started } = await attempt(economy);
    await economy.execute(started);
    assert.equal(goldOf(economy.world.actor), 30, 'credited once');
  });

  it('leaves a credit cut short for the GM, never replayed by recovery', () => {
    assert.equal(RECOVERABLE_EFFECT_KINDS.includes('awardRewards'), false);
  });

  it('refuses the start before anything is spent while the world cannot credit it', async () => {
    for (const [label, change] of [
      ['currency off', (economy) => (economy.system.requirements.currency.enabled = false)],
      ['unit unknown', (economy) => (economy.task.resultGroups[0].results[1].unit = 'pp')],
    ]) {
      const economy = currencyWorld();
      change(economy);
      const stamina = structuredClone(economy.stamina());
      const { started, run } = await attempt(economy);
      assert.equal(run, null, label);
      assert.equal(started.success, false, label);
      assert.deepEqual(economy.stamina(), stamina, `${label}: no stamina spent`);
      assert.equal(goldOf(economy.world.actor), 5, label);
      assert.equal(economy.world.created.length, 0, `${label}: no Items`);
      restore();
      restore = null;
    }
  });

  it('refuses a timed run at maturity, awarding nothing, once currency is switched off', async () => {
    const economy = currencyWorld({ timed: true });
    const started = await economy.start();
    assert.ok(started.runId, 'the start was accepted');
    economy.system.requirements.currency.enabled = false;
    await economy.execute(started);
    assert.equal(economy.world.created.length, 0, 'no Items were awarded');
    assert.equal(goldOf(economy.world.actor), 5, 'and no currency');
    assert.equal(rewardsEffect(economy.run(started.runId)), null, 'no credit was planned');
  });

  it('is refused by the maturity check and by the terminal plan, each on its own', async () => {
    const economy = currencyWorld();
    economy.system.requirements.currency.enabled = false;
    const { engine, actor } = economy.world;
    const attemptAt = { actor, system: economy.system, task: economy.task };
    const versionedContext = { operationId: 'op' };
    const matured = engine._validateMaturedTask({ ...attemptAt, versionedContext });
    assert.equal(matured?.kind, 'task-misconfigured-config');
    assert.ok(matured.details.errors.some((error) => /currency enabled/.test(error)));
    const planned = await engine.resultCreator.plan({
      ...attemptAt,
      resultGroups: [{ results: [GOLD] }],
    });
    assert.deepEqual(
      planned.diagnostics?.map((entry) => entry.code),
      ['CURRENCY_REWARD_REFUSED']
    );
    assert.equal(goldOf(actor), 5);
  });

  it('refuses a currency on an attempt with no run journal to credit it in', () => {
    const economy = currencyWorld();
    const { engine, actor } = economy.world;
    const matured = engine._validateMaturedTask({
      actor,
      system: economy.system,
      task: economy.task,
    });
    assert.ok(matured.details.errors.some((error) => /run journal/.test(error)));
  });

  it('names no amount, unit or count on an opaque blind run', async () => {
    const economy = currencyWorld({ selectionMode: 'blind' });
    const { run, response } = await attempt(economy);
    assert.equal(goldOf(economy.world.actor), 30, 'the blind gatherer is still credited');
    const effect = rewardsEffect(run);
    assert.equal(effect.planned ?? null, null);
    assert.deepEqual(effect.receipt, { applied: true });
    for (const text of [JSON.stringify(run), JSON.stringify(response)]) {
      for (const secret of ['r-gold', '"gp"', '25'])
        assert.equal(text.includes(secret), false, secret);
    }
  });

  it('stands on every opaque blind award, so its presence tells nothing', async () => {
    const economy = currencyWorld({ selectionMode: 'blind', results: [ORE] });
    const { run } = await attempt(economy);
    assert.deepEqual(rewardsEffect(run)?.receipt, { applied: true });
  });
});

describe('where a gathering currency may stand', () => {
  const sets = (results) => [{ id: 'win', name: 'Yield', results }];

  it('in a Simple, Routed or d100 Failure set, and not on a Progressive stage', () => {
    const check = { enabled: true, simple: { rollFormula: '1d20', dc: 10 } };
    const kindErrors = (task) =>
      validateTaskConfiguration(task, { gatheringCraftingCheck: check }).filter((error) =>
        /must award a component|currency/.test(error)
      );
    assert.deepEqual(kindErrors({ resolutionMode: 'simple', resultGroups: sets([GOLD]) }), []);
    const failure = [{ id: 'f', name: 'Scraps', role: 'failure', results: [GOLD] }];
    const d100 = { resolutionMode: 'd100', dropRows: [{ ...ORE, dropRate: 50 }] };
    assert.deepEqual(kindErrors({ ...d100, resultGroups: failure }), []);
    assert.deepEqual(kindErrors({ resolutionMode: 'progressive', resultGroups: sets([GOLD]) }), [
      'Gathering result must award a component',
    ]);
  });

  it('never as a knowledge result, nor a currency with no unit', () => {
    const errors = validateTaskConfiguration({
      resolutionMode: 'simple',
      resultGroups: sets([
        { id: 'k', kind: 'knowledge', recipeId: 'x' },
        { ...GOLD, unit: '' },
      ]),
    });
    assert.ok(errors.includes('Gathering result must award a component'), errors.join(' | '));
    assert.ok(errors.includes('A gathering currency needs a unit'), errors.join(' | '));
  });
});
