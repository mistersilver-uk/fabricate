/**
 * A gathering result set's choice group through the real engine and result creator: a rolled
 * group drawn once when the terminal is planned and recorded with the terminal before any effect,
 * a group the player picks left pending on the run, and the one rule that says which sets may hold
 * a group (#3875).
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { gatheringAwardStartRefusals } from '../src/systems/gatheringCurrencyAward.js';
import { validateTaskConfiguration } from '../src/systems/gatheringTaskValidation.js';
import { switchOffReadiness } from '../src/systems/manager/gatheringSwitchOff.js';
import { taskResultSetErrors } from '../src/ui/svelte/stores/adminGatheringResultValidation.js';

import {
  choice,
  choiceWorld,
  COIN,
  gather,
  GEM,
  goldOf,
  heldItems,
  ORE,
  restoreCurrencyWorld,
  rolled,
  SALT,
} from './helpers/gatheringChoiceWorld.js';
import { withRoll } from './helpers/seededRoll.js';

afterEach(restoreCurrencyWorld);

const effectOf = (run, effectId) =>
  run.executionJournal.effects.find((effect) => effect.effectId === effectId);

/** A dice engine over the world's own whose `formula` evaluations answer `totals` in turn, and
 *  which counts every evaluation of each formula. */
function sequenceRoll(formula, totals = []) {
  const Base = globalThis.Roll;
  const counts = {};
  class SequenceRoll extends Base {
    async evaluate(options) {
      counts[this.formula] = (counts[this.formula] ?? 0) + 1;
      const evaluated = await super.evaluate(options);
      if (this.formula === formula && totals.length > 0) {
        Object.defineProperty(this, 'total', { value: totals.shift(), configurable: true });
      }
      return evaluated;
    }
  }
  return { Roll: SequenceRoll, counts };
}

describe('a rolled choice group in a gathering result set', () => {
  it('awards the one member its selection roll reads, and records that draw', async () => {
    const economy = choiceWorld({ results: [ORE, rolled([GEM, SALT], { selectionFormula: '2' })] });
    const { run } = await gather(economy);
    assert.deepEqual(heldItems(economy.world.actor), [
      ['Ore', 1],
      ['Salt', 3],
    ]);
    assert.deepEqual(run.groupAwards, [
      {
        choiceId: 'choice',
        chooser: 'rolled',
        awardStrategy: 'anyOne',
        count: 1,
        selections: [{ alternativeId: 'm-salt', roll: { formula: '2', total: 2 } }],
      },
    ]);
    assert.equal(run.pendingAwardChoices, undefined, 'a rolled group owes no pick');
  });

  it('rolls each selection once, at the plan, and awards exactly what it recorded', async () => {
    const economy = choiceWorld({ results: [rolled([GEM, SALT], { selectionFormula: '1d3' })] });
    const dice = sequenceRoll('1d3', [1]);
    const { run } = await withRoll(dice.Roll, () => gather(economy));
    assert.equal(dice.counts['1d3'], 1, 'one selection roll across plan and award');
    const [drawn] = run.groupAwards[0].selections;
    assert.equal(drawn.alternativeId, 'm-gem');
    assert.deepEqual(heldItems(economy.world.actor), [['Gem', 2]]);
  });

  it('awards two draws of one member at the two amounts the plan rolled', async () => {
    const member = { ...GEM, quantityFormula: '1d6' };
    const group = rolled([member, SALT], {
      awardStrategy: 'upTo',
      awardCount: 2,
      withReplacement: true,
      selectionFormula: '1',
    });
    const economy = choiceWorld({ results: [group] });
    const dice = sequenceRoll('1d6', [2, 5]);
    const { run } = await withRoll(dice.Roll, () => gather(economy));
    const planned = effectOf(run, 'results').planned;
    assert.deepEqual(
      planned.map((entry) => [entry.resultRowId, entry.quantity]),
      [
        ['win:choice:0:m-gem', 2],
        ['win:choice:0:m-gem:2', 5],
      ]
    );
    assert.deepEqual(
      heldItems(economy.world.actor),
      [
        ['Gem', 2],
        ['Gem', 5],
      ],
      'each draw at its own amount'
    );
  });

  it('credits a drawn currency member through the rewards effect, from its stored plan', async () => {
    const economy = choiceWorld({ results: [rolled([COIN, GEM], { selectionFormula: '1' })] });
    const { run } = await gather(economy);
    assert.deepEqual(
      effectOf(run, 'rewards').planned.map(({ resultId, amount }) => [resultId, amount]),
      [['m-coin', 4]]
    );
    assert.equal(goldOf(economy.world.actor), 9, 'four gold, once');
    assert.deepEqual(heldItems(economy.world.actor), [], 'the member not drawn is not awarded');
  });

  it('credits no currency member the selection did not draw', async () => {
    const economy = choiceWorld({ results: [rolled([GEM, COIN], { selectionFormula: '1' })] });
    const { run } = await gather(economy);
    assert.equal(effectOf(run, 'rewards'), undefined, 'no credit is planned');
    assert.equal(goldOf(economy.world.actor), 5);
    assert.deepEqual(heldItems(economy.world.actor), [['Gem', 2]]);
  });

  it('draws nothing when a broken tool voids the success', async () => {
    const economy = choiceWorld({
      results: [rolled([GEM, SALT], { selectionFormula: '1' })],
      toolBreaks: true,
    });
    const dice = sequenceRoll('1');
    const { run } = await withRoll(dice.Roll, () => gather(economy));
    assert.equal(dice.counts['1'] ?? 0, 0, 'no selection roll');
    assert.equal(run.groupAwards, undefined);
    assert.deepEqual(heldItems(economy.world.actor), []);
  });

  it('is refused, unplanned, by the award rather than drawn there', async () => {
    const economy = choiceWorld({ results: [rolled([GEM, SALT], { selectionFormula: '1' })] });
    const group = economy.task.resultGroups;
    await assert.rejects(
      economy.world.engine.resultCreator.create({
        actor: economy.world.actor,
        system: economy.system,
        resultGroups: structuredClone(group),
      }),
      { code: 'RESULT_CHOICE_UNPLANNED' }
    );
    assert.deepEqual(heldItems(economy.world.actor), []);
  });
});

describe('a gathering choice the player picks', () => {
  it("stays pending on the run, awarding nothing from it, beside the set's other results", async () => {
    const economy = choiceWorld();
    const { run } = await gather(economy);
    assert.deepEqual(heldItems(economy.world.actor), [['Ore', 1]]);
    assert.deepEqual(run.pendingAwardChoices, [
      {
        choiceId: 'choice',
        resultGroupId: 'win',
        resultRowId: 'win:choice:1',
        awardStrategy: 'anyOne',
        count: 1,
        alternatives: [
          { id: 'm-gem', componentId: 'comp-gem', quantity: 2 },
          { id: 'm-salt', componentId: 'comp-salt', quantity: 3 },
        ],
      },
    ]);
    assert.equal(run.groupAwards, undefined);
  });

  it('is created when a timed run matures, never at its start', async () => {
    const economy = choiceWorld({ timed: true });
    const started = await economy.start();
    assert.equal(economy.run(started.runId).pendingAwardChoices, undefined, 'none while waiting');
    await economy.execute(started);
    assert.equal(economy.run(started.runId).pendingAwardChoices?.length, 1);
  });

  it('is refused before anything is spent on an attempt with no run journal', () => {
    const economy = choiceWorld();
    const { engine, actor } = economy.world;
    const start = { actor, system: economy.system, task: economy.task };
    const errors = gatheringAwardStartRefusals(engine, start);
    assert.equal(errors.length, 1, errors.join('; '));
    assert.deepEqual(gatheringAwardStartRefusals(engine, { ...start, versionedContext: {} }), []);
    const matured = engine._validateMaturedTask(start);
    assert.ok(matured?.details?.errors.includes(errors[0]), 'the maturity check refuses it too');
  });

  it('names its members on an opaque run only once the attempt is over, and no draw', async () => {
    const economy = choiceWorld({
      selectionMode: 'blind',
      timed: true,
      results: [
        ORE,
        choice([GEM, SALT]),
        rolled([SALT, GEM], { id: 'roll', selectionFormula: '1' }),
      ],
    });
    const started = await economy.start();
    const before = JSON.stringify(economy.world.actor.flags);
    for (const secret of ['m-gem', 'comp-gem', 'm-salt']) {
      assert.equal(before.includes(secret), false, `${secret} before the attempt`);
    }
    await economy.execute(started);
    const run = economy.run(started.runId);
    assert.deepEqual(
      run.pendingAwardChoices.map((owed) => owed.alternatives.map((member) => member.id)),
      [['m-gem', 'm-salt']],
      "the player's own pending choice"
    );
    assert.equal(run.groupAwards, undefined, 'the rolled draw is not written');
    const after = JSON.stringify(economy.world.actor.flags.fabricate.gatheringRuns);
    assert.equal(after.includes('"roll"'), false, 'the rolled group is named nowhere');
  });
});

describe('a Failure set choice group', () => {
  for (const [policy, awarded] of [
    ['never', false],
    ['always', true],
  ]) {
    it(`is drawn on a failed attempt only while the policy awards results (${policy})`, async () => {
      const economy = choiceWorld({ results: [ORE], passes: false });
      economy.system.gatheringCraftingCheck.failureResultPolicy = policy;
      economy.task.resultGroups.push({
        id: 'lose',
        name: 'Scraps',
        role: 'failure',
        results: [rolled([GEM, SALT], { selectionFormula: '1' })],
      });
      const { run } = await gather(economy);
      assert.equal(run.status, 'failed');
      assert.equal(Boolean(run.groupAwards), awarded);
      assert.deepEqual(heldItems(economy.world.actor), awarded ? [['Gem', 2]] : []);
    });
  }
});

describe('which gathering result sets may hold a choice group', () => {
  const group = choice([GEM, SALT]);
  const sets = (results, extra = {}) => [{ id: 'win', name: 'Yield', results, ...extra }];
  const check = {
    enabled: true,
    simple: { rollFormula: '1d20', dc: 10 },
    routed: { rollFormula: '1d20' },
  };
  const choiceErrors = (errors) => errors.filter((error) => /choice/i.test(error));
  const startErrors = (task) =>
    choiceErrors(validateTaskConfiguration(task, { gatheringCraftingCheck: check }));
  const saveErrors = (branch, resultGroups) =>
    choiceErrors(taskResultSetErrors(branch, resultGroups, { components: [] }, 'Task'));

  it('a Simple, Routed or d100 Failure set may, a Progressive stage may not, at save and start', () => {
    assert.deepEqual(startErrors({ resolutionMode: 'simple', resultGroups: sets([group]) }), []);
    assert.deepEqual(saveErrors('simple', sets([group])), []);
    assert.deepEqual(saveErrors('routed', sets([group])), []);
    const failure = sets([group], { role: 'failure', name: 'Scraps' });
    assert.deepEqual(saveErrors('d100', failure), []);
    const d100 = { resolutionMode: 'd100', dropRows: [{ ...ORE, dropRate: 50 }] };
    assert.deepEqual(startErrors({ ...d100, resultGroups: failure }), []);
    const stage = sets([group]);
    assert.equal(startErrors({ resolutionMode: 'progressive', resultGroups: stage }).length, 1);
    assert.equal(saveErrors('progressive', stage).length, 1);
  });

  it('never with a knowledge or an all-of alternative, at save and start alike', () => {
    const knowledge = { id: 'm-k', kind: 'knowledge', recipeId: 'recipe', quantity: 1 };
    const allOf = {
      id: 'm-all',
      allOf: [
        { ...GEM, id: 'a1' },
        { ...SALT, id: 'a2' },
      ],
    };
    const errorsWith = (member) => {
      const resultGroups = sets([choice([GEM, member])]);
      const task = { resolutionMode: 'simple', resultGroups };
      return [
        validateTaskConfiguration(task, { gatheringCraftingCheck: check }).length,
        taskResultSetErrors('simple', resultGroups, { components: [] }, 'Task').length,
      ];
    };
    const [startBase, saveBase] = errorsWith(SALT);
    for (const member of [knowledge, allOf]) {
      const [start, save] = errorsWith(member);
      assert.ok(start > startBase, `${member.id} refused at start`);
      assert.ok(save > saveBase, `${member.id} refused at save`);
    }
  });

  it('lets a task switched off for its choice group come back under Simple, not under d100', () => {
    const task = {
      id: 'task',
      resolutionMode: 'straight',
      enabled: false,
      modeSwitchOff: { mode: 'straight', reason: 'choiceGroup' },
      resultGroups: sets([ORE, group]),
    };
    const readiness = (resolutionMode) =>
      switchOffReadiness({ task, slice: { resolutionMode }, system: {} })?.ready;
    assert.equal(readiness('simple'), true);
    assert.equal(readiness('d100'), false);
  });
});
