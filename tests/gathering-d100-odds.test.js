/**
 * The d100 odds model: each task's chance of nothing, its average awarded drops, its share of its
 * rules and its rarest rule, settled face by face under the failure rule and the reward rules, and
 * matching the real engine's attempt at every face.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100OddsByTask, d100TaskOdds } from '../src/systems/gatheringD100Odds.js';

import {
  compendiumSourceItem,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const ITEMS = ['herb', 'ore', 'gem'];
const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = Object.fromEntries(
  ITEMS.map((id) => [uuidOf(id), compendiumSourceItem({ uuid: uuidOf(id), name: id, img: null })])
);
const COMPONENTS = ITEMS.map((id) => ({
  id,
  name: id,
  img: null,
  registeredItemUuid: uuidOf(id),
  difficulty: 1,
}));
const row = (componentId, dropRate, extra = {}) => ({
  id: `row-${componentId}`,
  componentId,
  quantity: 1,
  dropRate,
  enabled: true,
  ...extra,
});
const task = (id, dropRows, extra = {}) => ({ id, name: id, dropRows, ...extra });
const ruled = (d100) => ({ gatheringCraftingCheck: { d100 } });
const ALL = { rewardSelectionMode: 'allDrops', rewardLimit: 99 };

describe('the d100 odds of one task', () => {
  it('reads two rules at 50% as one shared roll: nothing half the time', () => {
    const odds = d100TaskOdds(task('t', [row('ore', 50), row('herb', 50)]), { rules: ALL });
    assert.equal(odds.nothing, 0.5);
    assert.equal(odds.drops, 1);
    assert.equal(odds.share, 0.5);
  });

  it('caps a certain drop at the faces the failure rule lets through', () => {
    const certain = task('t', [row('ore', 100)]);
    for (const [d100, nothing, chance] of [
      [undefined, 0, 1],
      [{ failureRule: 'natural1' }, 0.01, 0.99],
      [{ failureRule: 'threshold', failureBelow: 15 }, 0.14, 0.86],
    ]) {
      const odds = d100TaskOdds(certain, { system: ruled(d100), rules: ALL });
      assert.ok(Math.abs(odds.nothing - nothing) < 1e-9, `${JSON.stringify(d100)}: nothing`);
      assert.ok(Math.abs(odds.drops - chance) < 1e-9, `${JSON.stringify(d100)}: drops`);
      assert.equal(odds.rarest.chance, chance);
    }
  });

  it('finds nothing and names no rarest rule for a task with no enabled drop rule', () => {
    const odds = d100TaskOdds(task('t', [row('ore', 80, { enabled: false })]), { rules: ALL });
    assert.deepEqual([odds.rules, odds.nothing, odds.drops, odds.share], [0, 1, 0, 0]);
    assert.equal(odds.rarest, null);
  });

  it('names the least likely rule as rarest, the earlier one on a tie', () => {
    const odds = d100TaskOdds(task('t', [row('ore', 60), row('herb', 20), row('gem', 20)]), {
      rules: ALL,
    });
    assert.equal(odds.rarest.row.componentId, 'herb');
    assert.equal(odds.rarest.chance, 0.2);
  });

  it('counts only the rules the reward rule awards', () => {
    const rows = [row('ore', 100), row('herb', 50), row('gem', 10)];
    for (const [rules, drops] of [
      [ALL, 1.6],
      [{ rewardSelectionMode: 'highestRankedDrop' }, 1],
      [{ rewardSelectionMode: 'limitedDrops', rewardLimit: 2 }, 1.5],
    ]) {
      const odds = d100TaskOdds(task('t', rows), { rules });
      assert.ok(Math.abs(odds.drops - drops) < 1e-9, `${rules.rewardSelectionMode}: ${odds.drops}`);
    }
  });
});

describe('the d100 odds of every task', () => {
  it('lists enabled tasks, the likeliest to find nothing first, then the smallest haul', () => {
    const listed = d100OddsByTask(
      [
        task('rich', [row('ore', 100), row('herb', 100)]),
        task('off', [row('ore', 10)], { enabled: false }),
        task('bare', []),
        task('thin', [row('ore', 40)]),
        task('sure', [row('ore', 100)]),
      ],
      { rules: ALL }
    );
    assert.deepEqual(
      listed.map((entry) => entry.task.id),
      ['bare', 'thin', 'sure', 'rich']
    );
  });
});

describe('the odds against the real engine', () => {
  const ROWS = [row('ore', 100), row('herb', 50), row('gem', 7)];
  const RULES = { rewardSelectionMode: 'limitedRarestDrops', rewardLimit: 2 };
  const D100 = { failureRule: 'threshold', failureBelow: 4 };

  /** The real attempt whose shared d100 shows `face`: how many drop rules it awarded. */
  async function awardedAt(face) {
    const fixture = gatheringFixture({ components: COMPONENTS, dropRows: structuredClone(ROWS) });
    fixture.system.gatheringCraftingCheck = { enabled: true, d100: D100 };
    fixture.environment.rules = { ...RULES, eventSelectionMode: 'allDrops' };
    const result = await runRealGatheringAttempt({ ...fixture, sources: SOURCES, rolls: [face] });
    assert.equal(result.error, null, JSON.stringify(result.error));
    return result.actor.items.length;
  }

  it('awards on average what the engine awards over all 100 faces, and finds nothing as often', async () => {
    let awarded = 0;
    let empty = 0;
    for (let face = 1; face <= 100; face += 1) {
      const count = await awardedAt(face);
      awarded += count;
      if (count === 0) empty += 1;
    }
    const odds = d100TaskOdds(task('t', ROWS), { system: ruled(D100), rules: RULES });
    assert.ok(Math.abs(odds.drops - awarded / 100) < 1e-9, `${odds.drops} against ${awarded}`);
    assert.ok(Math.abs(odds.nothing - empty / 100) < 1e-9, `${odds.nothing} against ${empty}`);
  });
});
