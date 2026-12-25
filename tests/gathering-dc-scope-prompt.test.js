/**
 * One DC for every attempt in the roll prompt: a gathering roll-under check against a character
 * value names a task's adjustment override in its target basis only while the check reads each
 * task's own difficulty, on Routed's roll, Simple's roll and the versioned descriptor alike.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { rollSimpleCheck } from '../src/systems/gatheringSimpleCheck.js';

import { installKeyedI18n } from './helpers/localizedCopy.js';
import { gatheringFixture } from './helpers/real-gathering-attempt.js';
import { stubPromptSurface } from './helpers/rollPromptDialogStub.js';
import { installRoll } from './helpers/systemCheckFixtures.js';

/** A relative routed check, roll-under against the character's craft value. */
const routedCheck = (dcScope) => ({
  rollFormula: '1d20',
  dc: 10,
  thresholdMode: 'meet',
  type: 'relative',
  relativeOutcomes: [
    { id: 't-fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
    { id: 't-botch', name: 'Botch', success: false, breakTools: false, dc: -10 },
  ],
  fixedOutcomes: [],
  evaluation: {
    product: 'sum',
    direction: 'under',
    target: { source: 'attribute', expression: '@skills.craft.value', adjustmentKind: 'add' },
  },
  dcScope,
});

test('one DC for every attempt names no task adjustment in a gathering roll-under basis', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const actor = {
    uuid: 'Actor.g',
    name: 'Scavenger',
    system: {},
    getRollData: () => ({ skills: { craft: { value: 14 } } }),
  };
  const { system, environment, task } = gatheringFixture({ mode: 'routed' });
  const engine = new GatheringEngine({ localize: (key) => key });
  // The basis Routed's roll, Simple's roll and the descriptor name, for a task's override or none.
  const bases = async (dcScope, adjustmentOverride) => {
    const routed = routedCheck(dcScope);
    const overridden = { ...task, name: 'Forage', resolutionMode: 'routed', adjustmentOverride };
    const roll = { rollFormula: '1d20', actor, task: overridden, interactive: true };
    installRoll(12);
    const surface = stubPromptSurface(() => null);
    try {
      await engine._rollRoutedFormula({ routed, ...roll });
      const rolled = surface.view.targetBasis;
      await rollSimpleCheck({ check: routed, ...roll });
      Object.assign(system.gatheringCraftingCheck, { routed });
      const described = engine._versionedCheckDescriptor({
        actor,
        run: { taskId: task.id },
        system,
        environment,
        task: overridden,
      });
      return [rolled, surface.view.targetBasis, described.publicPrompt.targetBasis];
    } finally {
      surface.restore();
    }
  };
  const unread = await bases('task', null);
  assert.deepEqual(await bases('system', -2), unread, 'the kept -2 is not named');
  const read = await bases('task', -2);
  for (const [index, basis] of read.entries()) {
    assert.notDeepEqual(basis, unread[index], `each task’s own difficulty names it at ${index}`);
  }
});
