/**
 * The DC a player's listing states for a placed task is the DC the engine reads: a relative Routed
 * check's row, its tiers' bands and the Journal's preview of a run all carry the place's combined
 * biome DC shift, and a Simple check, which reads no shift, states the engine's DC unshifted.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { gatheringCheckTarget } from '../src/systems/gatheringCheckTarget.js';
import { takeRunSnapshot } from '../src/systems/gatheringRunSnapshot.js';
import { routedYieldTiers } from '../src/ui/presenters/gatheringRoutedTiers.js';
import { gatheringLiveYield } from '../src/ui/presenters/gatheringRunYield.js';

import {
  composedWorld,
  PLAYER,
  playerWorld,
  SENTINEL,
  sentinelTask,
} from './helpers/gatheringPlayerWorld.js';

const SHIFTED = Object.freeze({
  biomes: ['mountain', 'forest'],
  biomeCheckTerms: [
    { biomeId: 'mountain', formula: null, dcShift: -2 },
    { biomeId: 'forest', formula: null, dcShift: 3 },
  ],
});

/** The sentinel row, the placed task and the world, in a place of Mountain and Forest. */
async function listed(mode, { terms = true } = {}) {
  const world = await playerWorld({
    mode,
    selectionMode: 'targeted',
    tasks: [sentinelTask(terms ? SHIFTED : {})],
    rules: { biomeModifierAggregation: 'strongestOfEach' },
    env: { biomes: ['mountain', 'forest'] },
    routedFailure: 'none',
  });
  world.actor.getRollData = () => ({});
  world.system.gatheringCraftingCheck.simple.rollFormula = '1d20';
  const listing = await world.engine.listForActor({ viewer: PLAYER, actor: world.actor });
  const row = listing.environments[0].tasks.find((entry) => entry.id === SENTINEL.task);
  const environment = composedWorld(world);
  const task = environment.tasks.find((entry) => entry.id === SENTINEL.task);
  return { world, row, task, environment };
}

const engineDc = ({ world, task }, slot) =>
  gatheringCheckTarget(world.system.gatheringCraftingCheck[slot], task, world.actor).target;

test('a relative Routed row states the DC the engine reads, shifted by the place', async () => {
  const shifted = await listed('routed');
  const plain = await listed('routed', { terms: false });
  assert.equal(plain.row.check.dc, SENTINEL.dc);
  assert.equal(shifted.row.check.dc, SENTINEL.dc + 1, 'strongest of −2 and +3 is +1');
  assert.equal(shifted.row.check.dc, engineDc(shifted, 'routed'));
  assert.equal(plain.row.check.dc, engineDc(plain, 'routed'));
  const bands = (rows) => rows.outcomes.tiers.map((tier) => tier.band);
  const dc = SENTINEL.dc + 1;
  assert.deepEqual(bands(shifted.row), [`≥${dc}`, `<${dc}`], 'every band starts at the DC');
  assert.deepEqual(bands(plain.row), [`≥${SENTINEL.dc}`, `<${SENTINEL.dc}`]);
});

test('the Journal previews a started run with the bands its row listed', async () => {
  const { world, row, task, environment } = await listed('routed');
  const { system } = world;
  const snapshot = takeRunSnapshot({ system, environment, task });
  const run = { craftingSystemId: system.id, economyEvidence: { runtimeSnapshot: snapshot } };
  const yieldOf = (result, index) => ({ id: String(index) });
  const readers = {
    routedTiers: (at, atSystem) =>
      routedYieldTiers({ task: at, system: atSystem, localize: world.engine.localize, yieldOf }),
    ladderRule: () => null,
    actualRoll: () => null,
  };
  // A live task edited since the start: the preview reads the snapshot's task.
  const context = { task: { ...task, biomeCheck: undefined }, snapshot };
  const preview = gatheringLiveYield({ run, system, context, readers });
  assert.deepEqual(
    preview.tiers.map((tier) => tier.band),
    row.outcomes.tiers.map((tier) => tier.band)
  );
  assert.equal(preview.tiers[0].band, `≥${SENTINEL.dc + 1}`);
});

test('a Simple row states the engine DC, which no biome shifts', async () => {
  for (const terms of [true, false]) {
    const simple = await listed('simple-on', { terms });
    assert.equal(simple.row.check.dc, SENTINEL.dc, `terms: ${terms}`);
    assert.equal(simple.row.check.dc, engineDc(simple, 'simple'), `terms: ${terms}`);
  }
});
