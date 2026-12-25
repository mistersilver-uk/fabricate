/**
 * The d100 odds model: each task's chance of nothing, its average awarded drops, its share of its
 * rules and its rarest rule, settled face by face under the failure rule and the reward rules, and
 * matching the real engine's attempt at every face.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { d100OddsByTask, d100TaskOdds } from '../src/systems/gatheringD100Odds.js';
import { anyFindChance } from '../src/systems/gatheringD100Settle.js';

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
  });

  it('finds nothing as often as the shared "at least one find" chance misses', () => {
    for (const rates of [[50, 50], [100, 7], [30, 60, 10], [0], [1, 2, 3]]) {
      const odds = d100TaskOdds(
        task(
          't',
          rates.map((rate, at) => row(`r${at}`, rate))
        ),
        {
          rules: ALL,
        }
      );
      const missed = 1 - anyFindChance(rates.map((rate) => rate / 100));
      assert.ok(Math.abs(odds.nothing - missed) < 1e-9, `${rates}: ${odds.nothing}`);
    }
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
      assert.ok(Math.abs(odds.rarest.chance - chance) < 1e-9, `${JSON.stringify(d100)}: chance`);
    }
  });

  it("shifts every drop rule by the task's own modifier, but not the failure rule's face", () => {
    const rows = [row('ore', 40)];
    const natural1 = ruled({ failureRule: 'natural1' });
    for (const [gatheringModifier, chance] of [
      [10, 0.5],
      [-10, 0.3],
      [{ value: 100 }, 0.99],
    ]) {
      const shifted = task('t', rows, { gatheringModifier });
      const odds = d100TaskOdds(shifted, { system: natural1, rules: ALL });
      assert.ok(Math.abs(odds.rarest.chance - chance) < 1e-9, JSON.stringify(gatheringModifier));
      assert.ok(Math.abs(odds.nothing - (1 - chance)) < 1e-9, 'nothing is what is left');
    }
  });

  it('finds nothing and names no rarest rule for a task with no enabled drop rule', () => {
    const odds = d100TaskOdds(task('t', [row('ore', 80, { enabled: false })]), { rules: ALL });
    assert.deepEqual([odds.rules, odds.nothing, odds.drops], [0, 1, 0]);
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
  const ROWS = [
    row('ore', 100),
    row('herb', 50),
    row('gem', 7),
    row('ore', 93, { id: 'row-ore-late' }),
  ];
  const RULES = [
    { rewardSelectionMode: 'allDrops' },
    { rewardSelectionMode: 'highestRankedDrop' },
    { rewardSelectionMode: 'limitedDrops', rewardLimit: 2 },
    { rewardSelectionMode: 'rarestDrop' },
    { rewardSelectionMode: 'limitedRarestDrops', rewardLimit: 2 },
  ];
  const FAILURES = [
    { failureRule: 'none' },
    { failureRule: 'natural1' },
    { failureRule: 'threshold', failureBelow: 4 },
  ];

  /** The real attempt whose shared d100 shows `face`: the drop rule ids it awarded. */
  async function awardedAt(face, { rules, d100, gatheringModifier }) {
    const fixture = gatheringFixture({ components: COMPONENTS, dropRows: structuredClone(ROWS) });
    if (gatheringModifier) fixture.task.gatheringModifier = gatheringModifier;
    fixture.system.gatheringCraftingCheck = { enabled: true, d100 };
    fixture.environment.rules = { ...rules, eventSelectionMode: 'allDrops' };
    const result = await runRealGatheringAttempt({ ...fixture, sources: SOURCES, rolls: [face] });
    assert.equal(result.error, null, JSON.stringify(result.error));
    return result.actor.items.map((item) => item.name);
  }

  /** Every face's real award against the model's figures for one setting. */
  async function sweep(setting) {
    let awarded = 0;
    let empty = 0;
    let gem = 0;
    for (let face = 1; face <= 100; face += 1) {
      const names = await awardedAt(face, setting);
      awarded += names.length;
      if (names.length === 0) empty += 1;
      if (names.includes('gem')) gem += 1;
    }
    const subject = task('t', ROWS, { gatheringModifier: setting.gatheringModifier });
    const odds = d100TaskOdds(subject, { system: ruled(setting.d100), rules: setting.rules });
    const label = JSON.stringify(setting);
    assert.ok(Math.abs(odds.drops - awarded / 100) < 1e-9, `${label}: ${odds.drops} vs ${awarded}`);
    assert.ok(Math.abs(odds.nothing - empty / 100) < 1e-9, `${label}: ${odds.nothing} vs ${empty}`);
    return { odds, gem };
  }

  it('matches every reward rule under every failure rule, face by face', async () => {
    for (const rules of RULES) {
      for (const d100 of FAILURES) await sweep({ rules, d100 });
    }
  });

  it("matches the task's own modifier at +10 and -10, the rarest rule's chance included", async () => {
    for (const gatheringModifier of [10, -10]) {
      const rules = RULES[0];
      const d100 = FAILURES[1];
      const { odds, gem } = await sweep({ rules, d100, gatheringModifier });
      assert.ok(Math.abs(odds.rarest.chance - gem / 100) < 1e-9, `${gatheringModifier}: gem`);
    }
  });
});
