/**
 * A future step's Check fact names the check (issue 3210): the routed check's name when it has one,
 * else the formula, and never over a check that is off.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { iterativeRunFields } from '../../src/ui/presenters/iterative/iterativeRunPresentation.js';
import { frozenFacts } from '../../src/ui/presenters/iterative/workpieceStepCard.js';
import {
  WORKPIECE_NOW,
  WORKPIECE_PLAYER,
  installWorkpieceEnv,
  workpieceContent,
  workpieceLocalize,
  workpieceModel,
  workpieceRuns,
} from '../helpers/iterativeJournalListing.js';
import { ITERATIVE_SCENARIOS } from '../view-lab/world/labIterativeRuns.js';

before(installWorkpieceEnv);

const STATE = 'iterative-future-step';

/** The run's progress stages with the routed check named `name` (or left as the lab has it). */
function stagesFor(name, { off = false } = {}) {
  const { content, system } = workpieceContent();
  const { active } = workpieceRuns(STATE, content.systems);
  const run = active[ITERATIVE_SCENARIOS[STATE].runId];
  const recipe = content.recipes.find((entry) => entry.id === run.recipeId) ?? null;
  if (off) run.termsSnapshot.iterative.check = { enabled: false };
  const named = structuredClone(system);
  named.craftingCheck = { ...named.craftingCheck, routed: { ...named.craftingCheck?.routed } };
  if (name === undefined) delete named.craftingCheck.routed.name;
  else named.craftingCheck.routed.name = name;
  const { iterative } = iterativeRunFields({
    run,
    model: workpieceModel(STATE, {}),
    actor: null,
    viewer: WORKPIECE_PLAYER,
    system: named,
    recipe,
    localize: workpieceLocalize,
    checkLabel: '1d20',
    worldTime: WORKPIECE_NOW,
  });
  return iterative.progress.stages;
}

describe('the future step’s Check fact', () => {
  test('carries the routed check’s name on each stage', () => {
    const stages = stagesFor('Smithing check');
    assert.ok(stages.length > 1);
    for (const stage of stages) assert.equal(stage.checkName, 'Smithing check');
  });

  test('leaves the stage as it was when the check has no name', () => {
    for (const stage of stagesFor(undefined)) {
      assert.equal('checkName' in stage, false);
      assert.equal(stage.check, '1d20');
    }
  });

  test('names nothing while the check is off, and the check reads as no check', () => {
    for (const stage of stagesFor('Smithing check', { off: true })) {
      assert.equal('checkName' in stage, false);
      assert.notEqual(stage.check, '1d20');
      assert.ok(stage.check, 'the no-check label stays');
    }
  });

  test('the card states the name, else the formula', () => {
    const localize = (key) => key;
    const formats = { duration: () => '' };
    const valueOf = (stage) =>
      frozenFacts({ stage, runStep: {}, view: 'future', heading: {}, localize, formats }).find(
        (fact) => fact.id === 'check'
      )?.value;
    assert.equal(valueOf({ check: '1d20', checkName: 'Smithing check' }), 'Smithing check');
    assert.equal(valueOf({ check: '1d20' }), '1d20');
  });
});
