/**
 * A gathering task's difficulty tier in the roll prompt: a task that picks a tier shows the tier's
 * number, and under a character-value target names the tier in its basis, on Routed's roll,
 * Simple's roll and the versioned descriptor, each equal to the DC the roll is graded against.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { rollSimpleCheck } from '../src/systems/gatheringSimpleCheck.js';

import { installKeyedI18n } from './helpers/localizedCopy.js';
import { gatheringFixture } from './helpers/real-gathering-attempt.js';
import { stubPromptSurface } from './helpers/rollPromptDialogStub.js';
import { installRoll } from './helpers/systemCheckFixtures.js';

const HARD = { id: 'tier-hard', name: 'Hard', dc: 19, adjustment: 3, successes: 2 };
const ATTRIBUTE = {
  product: 'sum',
  direction: 'under',
  target: { source: 'attribute', expression: '@skills.craft.value', adjustmentKind: 'add' },
};
const check = (evaluation) => ({
  rollFormula: '1d20',
  dc: 10,
  thresholdMode: 'meet',
  type: 'relative',
  relativeOutcomes: [
    { id: 't-fine', name: 'Fine', success: true, breakTools: false, dc: 0 },
    { id: 't-botch', name: 'Botch', success: false, breakTools: false, dc: -10 },
  ],
  fixedOutcomes: [],
  tiers: [{ ...HARD }],
  ...(evaluation && { evaluation }),
});
const actor = {
  uuid: 'Actor.g',
  name: 'Scavenger',
  system: {},
  getRollData: () => ({ skills: { craft: { value: 14 } } }),
};

/** What `mode`'s roll and the descriptor show a task that picks Hard, beside the graded DC. */
async function shown(mode, evaluation) {
  const config = check(evaluation);
  const { system, environment, task } = gatheringFixture({ mode });
  const tiered = { ...task, resolutionMode: mode, checkTierId: HARD.id };
  const engine = new GatheringEngine({ localize: (key) => key });
  const roll = { rollFormula: '1d20', actor, task: tiered, interactive: true };
  installRoll(12);
  const surface = stubPromptSurface();
  try {
    const result =
      mode === 'routed'
        ? await engine._rollRoutedFormula({ routed: config, ...roll })
        : await rollSimpleCheck({ check: config, ...roll });
    const view = surface.view;
    Object.assign(system.gatheringCraftingCheck, { enabled: true, [mode]: config });
    const described = engine._versionedCheckDescriptor({
      actor,
      run: { taskId: task.id },
      system,
      environment,
      task: tiered,
    });
    // A fixed target is graded against its DC; a character-value one against the resolved target.
    const graded = evaluation ? result.data.target : result.data.dc;
    return { graded, data: result.data, view, prompt: described.publicPrompt };
  } finally {
    surface.restore();
  }
}

for (const mode of ['routed', 'simple']) {
  test(`${mode}'s prompt and descriptor show a task's tier DC, the one its roll is graded against`, async (t) => {
    t.after(installKeyedI18n({ fillSlots: true }));
    const { graded, view, prompt } = await shown(mode, null);
    assert.equal(graded, HARD.dc);
    assert.equal(view.dc, graded, 'the prompt');
    assert.equal(prompt.target, graded, 'the descriptor');
  });

  test(`${mode}'s prompt and descriptor name a task's tier in a character-value basis`, async (t) => {
    t.after(installKeyedI18n({ fillSlots: true }));
    const { graded, data, view, prompt } = await shown(mode, ATTRIBUTE);
    assert.equal(graded, 14 + HARD.adjustment, "the character's 14, adjusted by the tier's +3");
    assert.ok(
      data.targetTerms.some((term) => term.kind === 'adjustment' && term.label === HARD.name),
      "the roll's record names the tier"
    );
    assert.equal(view.dc, graded, 'the prompt');
    const basis = { expression: '@skills.craft.value', value: 14 };
    const adjustment = { kind: 'add', value: HARD.adjustment, label: HARD.name };
    assert.deepEqual(view.targetBasis, { ...basis, adjustment }, 'the prompt names the tier');
    assert.equal(prompt.target, graded, 'the descriptor');
    assert.deepEqual(prompt.targetBasis, view.targetBasis, 'the descriptor names it too');
  });
}
