/** The Preview controller without a DOM: its epoch, seeds, terms, runner and disposal. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { forgeRecipe } from '../helpers/iterativeCommandWorld.js';
import { forgeSystem } from '../helpers/iterativePreviewWorld.js';

import { managerModule } from './manager-mounted-shared.js';
import {
  BRENNA,
  countedController,
  createPreviewController,
  draftOf,
  DRY_RUN,
  installPreviewSuite,
  ironworks,
  PREVIEW_CHECK,
  settle,
} from './recipe-preview-iterative-harness.js';

installPreviewSuite();

describe('the controller', () => {
  const world = ironworks();
  const terms = async () => {
    const { dryRunTerms } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js'
    );
    return dryRunTerms(await draftOf(world, 'iw-r-spear'), world.system);
  };

  /** A controller synced and started on Spear, whose `rollCheck` waits on `release`. */
  async function pendingPress() {
    let release;
    const rollCheck = () =>
      new Promise((resolve) => {
        release = resolve;
      });
    const { controller, seeds } = countedController({ rollCheck });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { mode: 'roll', plan });
    await settle();
    return { controller, seeds, reply, release: (value) => release(value), synced };
  }

  const HIT = { check: { success: true, outcomeId: 'success', value: 14 }, checkResult: null };

  it('drops a reply started before a Restart', async () => {
    const { controller, reply, release } = await pendingPress();
    assert.equal(controller.pending.actionId, 'hammer');
    controller.restart();
    const fresh = controller.dryRun;
    release(HIT);
    assert.deepEqual(await reply, { dropped: true });
    assert.ok(controller.dryRun === fresh, 'the new dry run is untouched');
    assert.equal(controller.dryRun.requestCount, 0);
  });

  it('drops a reply started before a character or terms change, or disposal', async () => {
    for (const change of ['actor', 'terms', 'dispose']) {
      const { controller, reply, release, synced } = await pendingPress();
      if (change === 'dispose') controller.dispose();
      else {
        const next = change === 'actor' ? { actorId: BRENNA.id } : { actorId: 'none' };
        const edited =
          change === 'terms' ? { ...synced, recipe: { ...synced.recipe, name: 'X' } } : synced;
        controller.sync({ recipeId: 'iw-r-spear', actor: null, terms: edited, ...next });
      }
      const before = controller.dryRun;
      release(HIT);
      assert.deepEqual(await reply, { dropped: true }, change);
      assert.ok(controller.dryRun === before, `${change}: nothing written`);
      assert.equal(controller.pending, null, change);
    }
  });

  it('takes a reply under the same epoch, and a rejection commits nothing but the refusal', async () => {
    const taken = await pendingPress();
    taken.release(HIT);
    assert.deepEqual(await taken.reply, { dropped: false, ended: false });
    assert.equal(taken.controller.dryRun.requestCount, 1);
    let reject;
    const { controller } = countedController({
      rollCheck: () =>
        new Promise((resolve, fail) => {
          reject = fail;
        }),
    });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    const reply = controller.press('hammer', { plan });
    await settle();
    reject(new Error('the runner failed'));
    await reply;
    assert.equal(controller.pending, null, 'every control re-enables');
    assert.equal(controller.dryRun.requestCount, 0);
    assert.equal(controller.dryRun.last.refusal.reason, 'roll-unavailable');
  });

  it('takes one press at a time, answering a second as dropped', async () => {
    let calls = 0;
    const { controller } = countedController({
      rollCheck: () => {
        calls += 1;
        return new Promise(() => {});
      },
    });
    const synced = await terms();
    controller.sync({ recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const { previewCheckPlan } = await managerModule(
      'src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js'
    );
    const plan = previewCheckPlan({ terms: synced, system: world.system, actor: null });
    controller.press('hammer', { plan });
    await settle();
    const second = controller.press('hammer', { plan });
    const answer = await Promise.race([
      second,
      new Promise((resolve) => setImmediate(() => resolve('hung'))),
    ]);
    assert.deepEqual(answer, { dropped: true });
    assert.equal(calls, 1, 'one roll in flight');
    assert.equal(controller.pending.actionId, 'hammer', 'the first press is still pending');
  });

  it('mints its seed from the clock by default', async () => {
    const realNow = Date.now;
    const seen = [];
    const Twister = class {
      constructor(seed) {
        seen.push(seed);
      }
      random() {
        return 0.5;
      }
    };
    Date.now = () => 7;
    try {
      const controller = createPreviewController({ Twister });
      const synced = await terms();
      controller.sync({ recipeId: 'iw-r-dagger', actorId: 'none', actor: null, terms: synced });
      controller.dryRun.rollDie(6);
    } finally {
      Date.now = realNow;
    }
    assert.deepEqual(seen, [7]);
  });

  it('answers why each sync reset, and nothing for the same key', async () => {
    const { controller, seeds } = countedController();
    const synced = await terms();
    const input = { recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced };
    const state = () => [seeds.length, controller.epoch, controller.resetNotice];
    assert.equal(controller.sync(input), 'created');
    assert.deepEqual(state(), [1, 1, false]);
    assert.equal(controller.sync(input), null, 'the same key resets nothing');
    assert.equal(controller.sync({ ...input }), null, 'and keeps answering so');
    assert.deepEqual(state(), [1, 1, false]);
    const brenna = { ...input, actorId: BRENNA.id, actor: BRENNA };
    assert.equal(controller.sync(brenna), 'actor');
    assert.deepEqual(state(), [2, 2, false], 'a character change shows no notice');
    const edited = { ...synced, recipe: { ...synced.recipe, name: 'Forge a Sabre' } };
    assert.equal(controller.sync({ ...brenna, terms: edited }), 'terms');
    assert.deepEqual(state(), [3, 3, true], 'a terms change shows the notice');
    assert.equal(controller.sync({ ...brenna, terms: edited }), null);
    assert.equal(controller.sync({ ...brenna, recipeId: 'iw-r-dagger', terms: edited }), 'created');
    assert.deepEqual(state(), [4, 4, false], 'another recipe starts fresh, with no notice');
    controller.sync({ ...brenna, recipeId: 'iw-r-dagger', terms: synced });
    assert.equal(controller.resetNotice, true);
    assert.equal(controller.sync({ ...input, recipeId: 'iw-r-dagger', terms: synced }), 'actor');
    assert.equal(controller.resetNotice, false, 'a character change clears a standing notice');
  });

  it('keeps the dry run for a repeat sync, and regates it when the components or units change', async () => {
    const { controller, seeds } = countedController();
    const synced = await terms();
    const components = [{ id: 'iw-iron' }];
    const currencyUnits = [{ id: 'gp' }];
    const input = { recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced };
    controller.sync({ ...input, components, currencyUnits });
    const first = controller.dryRun;
    assert.deepEqual(first.gate.materials, { components, currencyUnits });
    assert.equal(controller.sync({ ...input, components, currencyUnits }), null);
    assert.ok(controller.dryRun === first, 'an unchanged repeat sync keeps the dry run');
    const staged = [{ id: 'sp' }];
    for (const changed of [
      { components, currencyUnits: staged },
      { components: [{ id: 'iw-steel' }], currencyUnits: staged },
    ]) {
      const before = controller.dryRun;
      assert.equal(controller.sync({ ...input, ...changed }), null, 'nothing resets');
      assert.ok(controller.dryRun !== before, JSON.stringify(changed));
      // The dry run is deep `$state`, so its arrays read back proxied; `withDryRunGate`'s unit test compares by reference.
      assert.deepEqual(controller.dryRun.gate.materials, changed);
    }
    assert.equal(seeds.length, 1);
  });

  it('keeps one dry run when only the recipe’s clock stamp changes', async () => {
    const { controller, seeds } = countedController();
    const synced = await terms();
    const input = { recipeId: 'iw-r-spear', actorId: 'none', actor: null, terms: synced };
    controller.sync(input);
    const stamped = (stamp) => ({ ...synced, recipe: { ...synced.recipe, metadata: stamp } });
    assert.equal(controller.sync({ ...input, terms: stamped({ createdAt: 1 }) }), null);
    assert.equal(controller.sync({ ...input, terms: stamped({ createdAt: 2 }) }), null);
    assert.equal(seeds.length, 1);
  });

  it('refuses a second press while one is pending, rolling the check once', async () => {
    const { controller, reply, release } = await pendingPress();
    const before = controller.dryRun;
    assert.deepEqual(await controller.press('hammer', { plan: null }), { dropped: true });
    assert.ok(controller.dryRun === before, 'the refused press changed nothing');
    assert.equal(controller.pending.actionId, 'hammer', 'the first press is still the pending one');
    release(HIT);
    assert.deepEqual(await reply, { dropped: false, ended: false });
  });

  it('answers whether a press ended the step, and forwards its mode, tier and check result', async () => {
    const calls = [];
    const RESULT = { mode: 'rolled', raw: { marker: 'runner' } };
    const rollCheck = async (plan) => {
      calls.push(plan);
      return { check: { success: true, outcomeId: 'hit', value: 14 }, checkResult: RESULT };
    };
    const { controller } = countedController({ rollCheck });
    const { dryRunTerms } = await managerModule(DRY_RUN);
    const { previewAgainst, previewCheckPlan } = await managerModule(PREVIEW_CHECK);
    const system = forgeSystem({ modifiers: [] });
    const synced = dryRunTerms(forgeRecipe({ steps: 2 }).toJSON(), system);
    controller.sync({ recipeId: 'forge-recipe', actorId: 'none', actor: null, terms: synced });
    controller.start();
    const plan = previewCheckPlan({ terms: synced, system, actor: null });
    assert.deepEqual(await controller.press('hammer', { plan }), { dropped: false, ended: false });
    assert.deepEqual(calls, [plan], 'Roll mode hands the plan to the runner');
    assert.deepEqual(
      controller.dryRun.last.checkResult,
      { ...RESULT, against: previewAgainst(plan) },
      'the runner’s result is kept, with what it was measured against'
    );
    const choose = { mode: 'choose', outcomeId: 'hit', plan };
    assert.deepEqual(await controller.press('hammer', choose), { dropped: false, ended: false });
    assert.equal(calls.length, 1, 'Choose mode rolls nothing');
    assert.deepEqual(controller.dryRun.last.checkResult, { mode: 'chosen', outcomeId: 'hit' });
    assert.equal(controller.dryRun.last.entry.check.outcomeId, 'hit');
    assert.deepEqual(await controller.press('blast', { plan }), { dropped: false, ended: true });
    assert.equal(controller.dryRun.phase, 'ended');
    controller.next();
    assert.deepEqual(
      [controller.dryRun.phase, controller.dryRun.stepIndex],
      ['ready', 1],
      'Next moves to the second step’s ready face'
    );
  });

  it('keeps Restart and an empty announcement safe before the first sync', () => {
    const { controller, seeds } = countedController();
    controller.restart();
    assert.deepEqual([controller.dryRun, seeds.length, controller.epoch], [null, 0, 0]);
    controller.announce('Simulation restarted.');
    assert.equal(controller.announcement, 'Simulation restarted.');
    controller.announce(null);
    assert.equal(controller.announcement, '', 'no sentence clears the live region');
    assert.equal(controller.start(), false, 'there is nothing to start');
    assert.deepEqual(controller.next(), undefined);
    assert.equal(controller.dryRun, null);
  });
});
