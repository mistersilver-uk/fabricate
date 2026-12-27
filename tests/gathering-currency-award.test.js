/**
 * A gathering result set's currency, through the real engine: credited to the gatherer as a run
 * journal effect of its own, at the amount the terminal plan resolved, never twice; refused before
 * anything is spent when the world cannot credit it, again at a timed run's maturity; and told to
 * nobody, amount, unit or count, on an opaque blind run.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { RECOVERABLE_EFFECT_KINDS } from '../src/systems/gatheringEffectRecovery.js';
import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';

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
import { withRoll } from './helpers/seededRoll.js';

afterEach(restoreCurrencyWorld);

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
    const credited = { resultId: 'r-gold', unit: 'gp', amount: 25, unitName: 'gp' };
    assert.deepEqual(effect.planned, [{ kind: 'currency', ...credited }], 'stored before it ran');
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

  it('pays the plan the run stored, not one held in memory', async () => {
    const economy = currencyWorld();
    const { runManager } = economy.world;
    const completeRun = runManager.completeRun.bind(runManager);
    runManager.completeRun = (actor, run, status, terminal, options) => {
      const stored = options.executionPlan.effects.find((effect) => effect.effectId === 'rewards');
      stored.planned[0].amount = 7;
      return completeRun(actor, run, status, terminal, options);
    };
    await attempt(economy);
    assert.equal(goldOf(economy.world.actor), 12, 'the stored seven gold, not the planned 25');
  });

  it('keeps an interrupted credit stated for the GM, and never pays it again', async () => {
    const economy = currencyWorld();
    const started = await economy.start();
    interruptCredit(economy.world.actor);
    const failed = await settled(economy.execute(started));
    assert.match(failed?.message ?? '', /"rewards" requires recovery/);
    const run = economy.run(started.runId);
    const effect = rewardsEffect(run);
    assert.equal(effect.phase, 'applying');
    assert.deepEqual(
      effect.planned.map(({ unit, amount }) => [unit, amount]),
      [['gp', 25]],
      'the stored plan states what was due'
    );
    assert.equal(goldOf(economy.world.actor), 30, 'the interrupted write landed once');
    await settled(economy.execute(started));
    assert.equal(goldOf(economy.world.actor), 30, 'nothing is paid again');
  });

  it('keeps an interrupted blind credit only in the GM record, unnamed to the player', async () => {
    const economy = currencyWorld({ selectionMode: 'blind' });
    const started = await economy.start();
    interruptCredit(economy.world.actor);
    const failed = await settled(economy.execute(started));
    assert.ok(failed && !/rewards/.test(failed.message), failed?.message);
    const record = economy.world.engine.blindRunStore.get(started.runId);
    assert.deepEqual(
      record.currencyPlan.map(({ unit, amount }) => [unit, amount]),
      [['gp', 25]],
      'the GM-only record states what was due'
    );
    const playerView = JSON.stringify(economy.run(started.runId));
    for (const secret of ['r-gold', '"gp"', '"amount"']) {
      assert.equal(playerView.includes(secret), false, secret);
    }
    await settled(economy.execute(started));
    assert.equal(goldOf(economy.world.actor), 30, 'nothing is paid again');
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
      restoreCurrencyWorld();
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

  it('refuses a Failure set currency only while results on failure are on', () => {
    for (const [policy, refused] of [
      ['never', false],
      ['always', true],
    ]) {
      const economy = currencyWorld({ results: [ORE] });
      economy.system.gatheringCraftingCheck.failureResultPolicy = policy;
      economy.task.resultGroups.push({
        id: 'lose',
        name: 'Failure',
        role: 'failure',
        results: [{ ...GOLD, unit: 'pp' }],
      });
      const { engine, actor } = economy.world;
      const attemptAt = { actor, system: economy.system, task: economy.task };
      const matured = engine._validateMaturedTask({ ...attemptAt, versionedContext: {} });
      const errors = matured?.details?.errors ?? [];
      assert.equal(
        errors.some((error) => /"pp"/.test(error)),
        refused,
        errors.join('; ')
      );
      restoreCurrencyWorld();
    }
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
