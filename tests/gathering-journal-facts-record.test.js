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
import { presentHistory } from '../src/ui/svelte/apps/journal/historyPresentation.js';

import { BLIND_GM, BLIND_PLAYER } from './helpers/gathering-blind-runs.js';
import { BAIT, consumedWorld } from './helpers/gatheringConsumedWorld.js';
import { COST, economyWorld, TASK_ID } from './helpers/gatheringEconomyWorld.js';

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

function project(
  economy,
  viewer,
  { identityHidden = false, blindSecret = false, getComponent = () => null, placeGone = false } = {}
) {
  const { world } = economy;
  // The player owns the gatherer, as a player's own character is.
  world.actor.testUserPermission = (user, level) =>
    user?.isGM === true || (level === 'OWNER' && user?.id === BLIND_PLAYER.id);
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => world.systems[0],
    getGatheringTask: (_environmentId, taskId) => (placeGone ? null : world.composedTask(taskId)),
    getGatheringBlindSecret: blindSecret ? (runId) => world.blindStore.get(runId) : null,
    isGatheringIdentityHidden: () => identityHidden,
    getResultItem: () => null,
    getComponent,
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

describe('a run that started blind', () => {
  async function blindStartedRun({ gmFinishes = false } = {}) {
    const economy = economyWorld({
      timed: true,
      passes: true,
      mode: 'progressive',
      selectionMode: 'blind',
    });
    const started = await economy.start();
    // The GM makes the place targeted mid-run, or finishes the run as themselves.
    if (gmFinishes) economy.world.engine.getRunViewer = async () => BLIND_GM;
    else economy.world.environments[0].selectionMode = 'targeted';
    await economy.execute(started);
    const [run] = economy.world.runManager.getRunHistory(economy.world.actor);
    return { economy, run };
  }

  it('stores neither field once its place turns targeted, as a blind start stays blind', async () => {
    // Break: gate on the viewer rule alone, and the now-targeted run stores both.
    const { economy, run } = await blindStartedRun();
    assert.equal(run.status, 'succeeded');
    const stored = economy.world.actor.flags.fabricate;
    assert.deepEqual(keysNamed(stored, 'startNode'), []);
    assert.deepEqual(keysNamed(stored, 'startStamina'), []);
    assert.deepEqual(keysNamed(stored, 'steps'), []);
  });

  it('stores neither field when a GM finishes it', async () => {
    const { economy } = await blindStartedRun({ gmFinishes: true });
    const stored = economy.world.actor.flags.fabricate;
    assert.deepEqual(keysNamed(stored, 'startNode'), []);
    assert.deepEqual(keysNamed(stored, 'steps'), []);
  });
});

describe('a run Fabricate closed through the engine', () => {
  const requirements = [{ options: [{ quantity: 1, match: BAIT }] }];
  const items = [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }];

  /** A timed start whose place the GM deletes; the clock passes and the run is advanced. */
  async function closedRun(options = {}) {
    const world = consumedWorld({ requirements, items, timed: true, passes: true, ...options });
    const started = await world.start();
    world.world.deleteEnvironment();
    await world.execute(started);
    const [run] = world.history();
    return { economy: world, run };
  }

  it('keeps what its start spent on its closing plan, with the items it used up', async () => {
    // Break: plan the release with nothing, and the closed run keeps no receipt of its start.
    const { run } = await closedRun();
    assert.equal(run.status, 'cancelled');
    assert.deepEqual(run.executionJournal.intent.reason, 'missingReference');
    const release = run.executionJournal.effects.find(
      (effect) => effect.kind === 'releaseGatheringReservation'
    );
    assert.equal(release.planned.startStamina.charged, COST);
    assert.equal(release.planned.startNode.consumed, 1);
    assert.deepEqual(
      run.economyEvidence.consumed.items.map((item) => item.quantity),
      [1]
    );
  });

  it('reads in the Journal as closed by Fabricate, with what its start spent', async () => {
    // Break: key the close on `cleared` alone, and the run reads as the player's cancel.
    const { economy } = await closedRun();
    const row = project(economy, BLIND_PLAYER, { placeGone: true });
    assert.equal(row.cleared, true);
    assert.deepEqual(row.gatheringFacts.spent, { stamina: COST, node: 1 });
    assert.equal(row.gatheringFacts.usedUp.length, 1);
    assert.equal(presentHistory(row, (key) => key.split('.').at(-1)).closed, 'ClosedCleared');
  });

  it('keeps nothing of a start that was blind', async () => {
    // Break: plan the release without the blind gate, and the blind start's spend is kept.
    const { economy, run } = await closedRun({ selectionMode: 'blind' });
    assert.equal(run.status, 'cancelled');
    assert.deepEqual(keysNamed(economy.world.actor.flags.fabricate, 'startNode'), []);
    assert.deepEqual(keysNamed(economy.world.actor.flags.fabricate, 'startStamina'), []);
  });
});

describe('where the step names come from', () => {
  it("reads each step's name live by component, and never the live task's steps", async () => {
    // Break: read the steps of the live task, which the GM gave a second step.
    const { economy } = await finishedRun({ passes: true, mode: 'progressive' });
    const { world } = economy;
    const live = world.composedTask(TASK_ID);
    const extra = { id: 'r-new', componentId: 'comp-new', quantity: 1 };
    world.composedTask = () => ({
      ...live,
      resultGroups: [
        { ...live.resultGroups[0], results: [extra, ...live.resultGroups[0].results] },
      ],
    });
    const named = project(economy, BLIND_PLAYER, {
      getComponent: (_systemId, componentId) => ({ name: `Live ${componentId}` }),
    });
    assert.deepEqual(
      named.gatheringFacts.steps.map((step) => [step.id, step.name]),
      [['r', 'Live comp-ore']]
    );
    const deleted = project(economy, BLIND_PLAYER);
    assert.equal(deleted.gatheringFacts.steps[0].name, null, 'the presenter names it unknown');
  });
});

describe('a run Fabricate cleared as misconfigured', () => {
  const requirements = [{ options: [{ quantity: 1, match: BAIT }] }];
  const items = [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }];

  /** A timed Routed start whose stored check the GM broke; the run is advanced. */
  async function clearedRun({ consumes = true } = {}) {
    const world = consumedWorld({
      requirements: consumes ? requirements : [],
      items,
      timed: true,
      passes: true,
      mode: 'routed',
    });
    const started = await world.start();
    const { actor, runManager } = world.world;
    const container = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
    container.active[started.runId].economyEvidence.runtimeSnapshot.check.routed.rollFormula = null;
    await actor.setFlag('fabricate', 'gatheringRuns', container);
    runManager.invalidateCache(actor);
    await world.execute(started);
    return { economy: world, run: world.history()[0] ?? null };
  }

  it('keeps what a consuming start spent on its closing plan, and reads it in the Journal', async () => {
    // Break: plan the consumed cleanup's release with nothing, and its spend is lost.
    const { economy, run } = await clearedRun();
    assert.equal(run.executionJournal.intent.status, 'cleared');
    const release = run.executionJournal.effects.find(
      (effect) => effect.kind === 'releaseGatheringReservation'
    );
    assert.equal(release.planned.startStamina.charged, COST);
    assert.equal(release.planned.startNode.consumed, 1);
    const row = project(economy, BLIND_PLAYER);
    assert.equal(row.cleared, true);
    assert.deepEqual(row.gatheringFacts.spent, { stamina: COST, node: 1 });
    assert.equal(row.gatheringFacts.usedUp.length, 1);
  });

  it('reads what a start that consumed nothing spent, and no used-up items', async () => {
    // Break: clear such a run outright, and its spend reaches no Journal.
    const { economy, run } = await clearedRun({ consumes: false });
    assert.equal(run.executionJournal.intent.status, 'cleared');
    const { cleared, gatheringFacts } = project(economy, BLIND_PLAYER);
    assert.equal(cleared, true);
    assert.deepEqual(gatheringFacts.spent, { stamina: COST, node: 1 });
    assert.deepEqual(gatheringFacts.usedUp ?? [], []);
    assert.equal(economy.world.runManager.getActiveRuns(economy.world.actor).length, 0);
  });
});
