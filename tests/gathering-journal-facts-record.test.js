/**
 * The two fields a finished gathering run now stores for the Journal — the node its start took
 * (`startNode` on the terminal economy receipt) and the Progressive steps in the order spent
 * (`resolutionMeta.steps`) — written by the real engine, kept across a reload, never written for
 * a run that started blind, and projected as `gatheringFacts` only where the viewer may see them.
 * Each test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveProgressiveAward } from '../src/systems/gatheringProgressiveAward.js';
import { GatheringRunManager } from '../src/systems/GatheringRunManager.js';
import { closedByFabricate } from '../src/ui/presenters/gatheringRunFacts.js';
import { RunJournalBuilder } from '../src/ui/presenters/RunJournalBuilder.js';

import { BLIND_GM, BLIND_PLAYER } from './helpers/gathering-blind-runs.js';
import { economyWorld } from './helpers/gatheringEconomyWorld.js';

/** Every value under `key` anywhere in `value`, with the key path that holds it. */
function keysNamed(value, key, path = []) {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([name, child]) => [
    ...(name === key ? [[...path, name].join('.')] : []),
    ...keysNamed(child, key, [...path, name]),
  ]);
}

async function finishedRun(options) {
  const economy = economyWorld({ timed: true, ...options });
  const started = await economy.start();
  await economy.execute(started);
  const [run] = economy.world.runManager.getRunHistory(economy.world.actor);
  return { economy, run };
}

const economyEffect = (run) =>
  run.executionJournal.effects.find((effect) => effect.kind === 'commitGatheringEconomy');

function project(economy, viewer, { identityHidden = false, blindSecret = false } = {}) {
  const { world } = economy;
  // The player owns the gatherer, as a player's own character is.
  world.actor.testUserPermission = (user, level) =>
    user?.isGM === true || (level === 'OWNER' && user?.id === BLIND_PLAYER.id);
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => world.systems[0],
    getGatheringTask: (_environmentId, taskId) => world.composedTask(taskId),
    getGatheringBlindSecret: blindSecret ? (runId) => world.blindStore.get(runId) : null,
    isGatheringIdentityHidden: () => identityHidden,
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  }).buildListing({ actor: world.actor, viewer }).history[0];
}

describe('what a finished run stores', () => {
  it('keeps the node its start took as startNode on the terminal receipt', async () => {
    // Break: plan the terminal economy without `startNode`, and the receipt's node stays null.
    const { run } = await finishedRun({ passes: true });
    const { receipt } = economyEffect(run);
    assert.equal(receipt.node, null, "the terminal receipt's own node is null");
    assert.equal(receipt.startNode.consumed, 1);
    assert.equal(receipt.startNode.authoritative, true);
  });

  it('stores a null startNode for an onSuccess pool, whose start took nothing', async () => {
    const { run } = await finishedRun({ passes: false, depletionTiming: 'onSuccess' });
    assert.equal(economyEffect(run).receipt.startNode, null);
  });

  it('lists each Progressive step in the order the total spent them', async () => {
    // Break: resolve the award without `steps`, and the meta has none.
    const { run } = await finishedRun({ passes: true, mode: 'progressive' });
    assert.deepEqual(run.checkResult.resolutionMeta.steps, [{ id: 'r', componentId: 'comp-ore' }]);
  });

  it('keeps both fields across a save and a reload', async () => {
    // Break: the run manager's normaliser drops either field, and the reloaded record loses it.
    const { economy } = await finishedRun({ passes: true, mode: 'progressive' });
    const [reloaded] = new GatheringRunManager().getRunHistory(economy.world.actor);
    assert.equal(economyEffect(reloaded).receipt.startNode.consumed, 1);
    assert.deepEqual(reloaded.checkResult.resolutionMeta.steps, [
      { id: 'r', componentId: 'comp-ore' },
    ]);
  });

  it('stores neither field for a run that started blind, whose receipt stays opaque', async () => {
    // Break: gate the fields anywhere but where `startStamina` is, and the blind run stores them.
    const { economy, run } = await finishedRun({
      passes: true,
      mode: 'progressive',
      selectionMode: 'blind',
    });
    const stored = economy.world.actor.flags.fabricate;
    assert.deepEqual(keysNamed(stored, 'startNode'), []);
    assert.deepEqual(keysNamed(stored, 'steps'), []);
    assert.deepEqual(economyEffect(run).receipt, { applied: true });
  });
});

describe('the award report of a blind attempt', () => {
  const args = {
    system: {
      id: 'system-steps',
      components: [{ id: 'comp-ore', difficulty: 1 }],
      gatheringCraftingCheck: { progressive: { awardMode: 'equal' } },
    },
    task: {
      id: 'task-steps',
      resolutionMode: 'progressive',
      resultGroups: [{ id: 'set', results: [{ id: 'r', componentId: 'comp-ore', quantity: 1 }] }],
    },
    checkResult: { success: true, value: 5, data: { total: 5 } },
  };
  const meta = (environment, viewer) =>
    resolveProgressiveAward({ ...args, environment, viewer }).checkResult.resolutionMeta;

  it("lists no steps for a player's blind attempt, before anything redacts it", () => {
    // Break: write `steps` whatever the place, and the blind attempt's report lists them.
    assert.equal(Object.hasOwn(meta({ selectionMode: 'blind' }, BLIND_PLAYER), 'steps'), false);
    assert.deepEqual(meta({ selectionMode: 'targeted' }, BLIND_PLAYER).steps, [
      { id: 'r', componentId: 'comp-ore' },
    ]);
  });
});

describe('who reads the facts', () => {
  it('gives a player the facts of their own finished run', async () => {
    const { economy } = await finishedRun({ passes: false });
    const row = project(economy, BLIND_PLAYER);
    assert.deepEqual(row.gatheringFacts.spent, { stamina: 3, node: 1 });
    assert.equal(row.gatheringFacts.cause.code, 'check');
  });

  it('gives a player none of an identity-hidden run, and a GM all of it', async () => {
    // Break: drop the withheld guard, and the hidden run's facts reach the player.
    const { economy } = await finishedRun({ passes: false });
    assert.equal(project(economy, BLIND_PLAYER, { identityHidden: true }).gatheringFacts, null);
    assert.equal(
      project(economy, BLIND_GM, { identityHidden: true }).gatheringFacts.cause.code,
      'check'
    );
  });

  it('gives nobody the facts of a finished run that started blind', async () => {
    // Break: drop the blind guard, and the player reads the facts of an opaque record.
    const { economy } = await finishedRun({ passes: true, selectionMode: 'blind' });
    assert.equal(project(economy, BLIND_PLAYER).gatheringFacts, null);
    // The blind store forgets the drawn task once the run ends, so the GM no longer sees it
    // either, and the record holds nothing to show.
    assert.equal(economy.world.blindStore.get('run-1'), null);
    assert.equal(project(economy, BLIND_GM, { blindSecret: true }).gatheringFacts, null);
  });

  it("strips the forced marks from a player's events, and keeps them for the GM", async () => {
    // Break: skip `withVisibleForcedMarks`, and the player reads that the event was forced.
    const quake = { id: 'event-quake', name: 'Quake', dropRate: 0, enabled: true };
    const forcing = {
      id: 'force-quake',
      condition: { type: 'rollTotal', operator: '>=', value: 1 },
      outcome: 'none',
      breakTools: false,
      forceEventId: quake.id,
    };
    const { economy } = await finishedRun({ passes: true, events: [quake], triggers: [forcing] });
    const [playerEvent] = project(economy, BLIND_PLAYER).gatheringFacts.events;
    assert.equal(playerEvent.name, 'Quake');
    assert.equal(Object.hasOwn(playerEvent, 'forced'), false);
    assert.equal(Object.hasOwn(playerEvent, 'forcedBy'), false);
    assert.equal(project(economy, BLIND_GM).gatheringFacts.events[0].forced, true);
  });
});

describe('a run Fabricate closed', () => {
  it('reads as closed by Fabricate when the engine cancelled it for a missing reference', () => {
    // Break: key only on `cleared`, and the engine-cancelled run reads "You cancelled this run".
    assert.equal(closedByFabricate({ status: 'cancelled', reason: 'missingReference' }), true);
    assert.equal(closedByFabricate({ status: 'cleared' }), true);
    assert.equal(closedByFabricate({ status: 'cancelled', reason: 'player' }), false);
    assert.equal(closedByFabricate(null), false);
  });
});
