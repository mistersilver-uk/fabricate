/**
 * The System Check members over a gathering system in Simple: the slot rolls a pass/fail grade
 * once Simple's own check is active, and is refused before any roll while it is not, through the
 * gathering resolution the facade reads.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';
import { describeSystemCheck } from '../src/systems/companionSystemCheck.js';
import { resolveGatheringResolution } from '../src/systems/gatheringResolutionMode.js';

import {
  installClient,
  installRoll,
  makeSeams,
  makeSystem,
  roll,
} from './helpers/systemCheckFixtures.js';

const O = COMPANION_OUTCOMES;

/** The seam bag, its gathering resolution read by the real resolver over a stored Simple slice. */
function simpleSeams(simple, enabled = true) {
  const system = makeSystem({ gathering: { enabled, simple } });
  const bag = makeSeams({ system });
  bag.seams.readGatheringResolution = (target) =>
    resolveGatheringResolution({ slice: { resolutionMode: 'simple' }, system: target });
  return bag;
}

const request = { checkKind: 'gathering' };

describe("a gathering system's Simple slot", () => {
  it('rolls a pass/fail grade against its own DC once its check is active', async () => {
    installClient();
    installRoll(13);
    const bag = simpleSeams({ rollFormula: '1d20', dc: 12 });
    const passed = await roll(request, bag);
    assert.equal(passed.outcome, O.checkPassed);
    assert.equal(passed.passed, true);
    assert.equal(passed.margin, 1);
    assert.equal(passed.outcomeId, null);
    installRoll(11);
    assert.equal((await roll(request, bag)).outcome, O.checkFailed);
    const described = describeSystemCheck({ systemId: 'sys-1', ...request }, bag.seams);
    assert.equal(described.enabled, true);
    assert.equal(described.resolutionMode, 'simple');
    assert.equal(described.target.value, 12);
  });

  it('describes and rolls against its own DC under either difficulty source', async () => {
    installClient();
    installRoll(12);
    for (const dcScope of ['task', 'system']) {
      const bag = simpleSeams({ rollFormula: '1d20', dc: 13, dcScope });
      const described = describeSystemCheck({ systemId: 'sys-1', ...request }, bag.seams);
      assert.equal(described.target.value, 13, dcScope);
      const rolled = await roll(request, bag);
      assert.deepEqual([rolled.outcome, rolled.evaluation.target], [O.checkFailed, 13], dcScope);
    }
  });

  it('refuses before any roll with no formula, or with its check switched off', async () => {
    for (const bag of [
      simpleSeams({ rollFormula: '' }),
      simpleSeams({ rollFormula: '1d20' }, false),
    ]) {
      installClient();
      installRoll(13);
      const answer = await roll(request, bag);
      assert.equal(answer.outcome, O.checkModeUnsupported);
      assert.equal(bag.calls.inputs.length, 0, 'nothing is rolled');
      const described = describeSystemCheck({ systemId: 'sys-1', ...request }, bag.seams);
      assert.equal(described.enabled, false);
    }
  });
});
