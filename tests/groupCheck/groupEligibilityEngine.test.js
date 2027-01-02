/**
 * Group check eligibility agrees with the engine on whether a crafting check rolls: for every
 * eligible mode, with the check's on/off switch and `features.craftingChecks` each on and off,
 * and with a formula present and blank (`data-models/spec.md` § Group Check Settings).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const { CraftingEngine } = await import('../../src/systems/CraftingEngine.js');
const { groupEligibility } = await import('../../src/systems/groupCheck/groupSettings.js');

const MODES = ['simple', 'routedByIngredients', 'routedByCheck', 'progressive'];
const RUNNERS = ['_runSimpleCheck', '_runRoutedCheck', '_runProgressiveCheck'];
const RECIPE = { id: 'r1', craftingSystemId: 'sys-1', name: 'Widget', steps: [] };

function craftingSystem({ mode, enabled, featureOn, rollFormula }) {
  const slot = { rollFormula, dc: 10 };
  return {
    id: 'sys-1',
    resolutionMode: mode,
    features: { craftingChecks: featureOn },
    craftingCheck: {
      enabled,
      simple: { ...slot },
      routed: { ...slot, type: 'relative', relativeOutcomes: [] },
      progressive: { ...slot },
    },
  };
}

/** Whether `_runCraftingCheck` enters one of its check runners for this system. */
async function engineRolls(system) {
  const engine = new CraftingEngine({}, null, null);
  const previous = globalThis.game.fabricate;
  globalThis.game.fabricate = {
    getCraftingSystemManager: () => ({ getSystem: () => system }),
    getResolutionModeService: () => null,
  };
  const entered = [];
  for (const name of RUNNERS) {
    engine[name] = async () => {
      entered.push(name);
      return { success: true, outcome: null, data: {} };
    };
  }
  try {
    await engine._runCraftingCheck(RECIPE, { id: 'a1', items: [] }, [], null);
  } finally {
    globalThis.game.fabricate = previous;
  }
  return entered.length > 0;
}

function* cases() {
  for (const mode of MODES) {
    for (const enabled of [true, false]) {
      for (const featureOn of [true, false]) {
        for (const rollFormula of ['1d20', '']) yield { mode, enabled, featureOn, rollFormula };
      }
    }
  }
}

test('a recipe is eligible exactly when the engine rolls its crafting check', async () => {
  let rolled = 0;
  for (const shape of cases()) {
    const system = craftingSystem(shape);
    const rolls = await engineRolls(system);
    if (rolls) rolled += 1;
    const { eligible } = groupEligibility({ kind: 'crafting', system, subject: RECIPE });
    assert.equal(eligible, rolls, JSON.stringify(shape));
  }
  assert.ok(rolled > 0 && rolled < [...cases()].length, 'the matrix holds both answers');
});

test('with both switches off only the simple mode stops rolling', async () => {
  for (const mode of MODES) {
    const system = craftingSystem({ mode, enabled: false, featureOn: false, rollFormula: '1d20' });
    assert.equal(await engineRolls(system), mode !== 'simple', mode);
  }
});
