/**
 * A d100 drop row's dice amount on a real attempt: a selected row is rolled once against the
 * gathering character and awards that total, a total of zero creates nothing, a fixed row is
 * unchanged, and a start whose amount the character cannot roll, or that cannot be rolled at
 * all, is refused before any run is made.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  compendiumSourceItem,
  GatheringDocumentActor,
  gatheringFixture,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';
import { countingRoll } from './helpers/seededRoll.js';

const uuidOf = (id) => `Compendium.fixture.materials.Item.${id}`;
const SOURCES = {
  [uuidOf('ore')]: compendiumSourceItem({ uuid: uuidOf('ore'), name: 'ore', img: null }),
};

/** One d100 task whose single 100% row awards `ore` at `quantity`, rolled from `quantityFormula`. */
function world({ quantityFormula, quantity = 1, timeRequirement = null } = {}) {
  const fixture = gatheringFixture({
    components: [{ id: 'ore', name: 'ore', img: null, registeredItemUuid: uuidOf('ore') }],
    dropRows: [
      {
        id: 'row-ore',
        componentId: 'ore',
        quantity,
        ...(quantityFormula !== undefined && { quantityFormula }),
        dropRate: 100,
        enabled: true,
      },
    ],
    timeRequirement,
  });
  fixture.system.gatheringCraftingCheck = { enabled: true, d100: { failureRule: 'none' } };
  return fixture;
}

const answered = (face) => ({
  success: true,
  outcome: null,
  value: face,
  data: { d100: { roll: face, situationalBonus: 0 } },
  engineEvaluated: true,
});

/** A versioned attempt on face 50 by a character whose roll data is `rollData`, the double
 *  `Roll` installed once the harness has set its own. */
async function attempt(fixture, { rollData = {}, ...options } = {}) {
  const dice = countingRoll();
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor.getRollData = () => rollData;
  const result = await runRealGatheringAttempt({
    ...fixture,
    actor,
    sources: SOURCES,
    versioned: true,
    resolvedCheckResult: answered(50),
    rolls: [50, 50],
    beforeStart: () => {
      // ratchet-exempt(lint): the harness installs its own Roll before this seam and restores it.
      globalThis.Roll = dice.Roll;
    },
    ...options,
  });
  return { result, rolls: dice.rolls, held: result.actor.items.map((i) => i.system?.quantity) };
}

describe('a d100 drop row with a dice amount', () => {
  for (const [label, timeRequirement, options] of [
    ['at once', null, {}],
    ['after a wait', { minutes: 1 }, { matureWorldTime: 1000 }],
  ]) {
    it(`is rolled once and awards that total, ${label}`, async () => {
      const { result, rolls, held } = await attempt(
        world({ quantityFormula: ' 2d3 + 1 ', timeRequirement }),
        options
      );
      assert.equal(result.error, null, JSON.stringify(result.error));
      assert.equal(result.record.status, 'succeeded');
      assert.deepEqual(rolls, ['2d3 + 1'], 'one roll, of the trimmed expression');
      assert.deepEqual(held, [7], 'never its fixed quantity of 1');
    });
  }

  it('creates nothing on a total of zero', async () => {
    const { result, rolls } = await attempt(world({ quantityFormula: '@abilities.luck' }), {
      rollData: { abilities: { luck: 0 } },
    });
    assert.equal(result.error, null, JSON.stringify(result.error));
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(rolls, ['@abilities.luck']);
    assert.deepEqual(result.actor.items, [], 'an empty award creates no item');
  });

  it('a fixed row rolls nothing and awards its quantity', async () => {
    const { rolls, held } = await attempt(world({ quantity: 3 }));
    assert.deepEqual(rolls, []);
    assert.deepEqual(held, [3]);
  });

  it('awards the fixed quantity for a waiting run whose start snapshot has no expression', async () => {
    const { result, rolls, held } = await attempt(
      world({ quantityFormula: '2d3 + 1', quantity: 4, timeRequirement: { minutes: 1 } }),
      {
        matureWorldTime: 1000,
        beforeMature: async ({ actor, runManager }) => {
          const runs = structuredClone(actor.getFlag('fabricate', 'gatheringRuns'));
          for (const run of Object.values(runs.active)) {
            for (const row of run.economyEvidence.runtimeSnapshot.task.dropRows) {
              delete row.quantityFormula;
            }
          }
          await actor.setFlag('fabricate', 'gatheringRuns', runs);
          runManager.invalidateCache(actor);
        },
      }
    );
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(rolls, [], 'the live expression is not read');
    assert.deepEqual(held, [4]);
  });
});

describe('a start refuses a dice amount before any run is made', () => {
  it('one this character cannot roll', async () => {
    const { result, rolls } = await attempt(world({ quantityFormula: '@abilities.str.mod + 1' }), {
      rollData: { abilities: { str: { mod: 'strong' } } },
    });
    assert.deepEqual(rolls, [], 'nothing was rolled');
    assert.equal(result.record, undefined, 'no run was made');
    assert.equal(result.response?.accepted, false);
  });

  it('the same amount another character can roll starts', async () => {
    const { result, held } = await attempt(world({ quantityFormula: '@abilities.str.mod + 1' }), {
      rollData: { abilities: { str: { mod: 2 } } },
    });
    assert.equal(result.record.status, 'succeeded');
    assert.deepEqual(held, [3]);
  });

  it('one that cannot be rolled at all', async () => {
    const { result } = await attempt(world({ quantityFormula: '2d' }));
    assert.equal(result.record, undefined, 'no run was made');
    assert.equal(result.response?.accepted, false);
  });
});
