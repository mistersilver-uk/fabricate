/**
 * A stage's required tools as the Journal reads them: the held state of each tool, and of each
 * alternative of an any-one-of tool, from the recipe manager's own answer.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveStageToolStates } from '../src/systems/stageReadiness.js';
import { presentStageTools } from '../src/ui/svelte/apps/journal/historyPresentation.js';

const manager = (states) => ({
  getToolsForSet: () => states.map((_, index) => ({ id: `t${index}` })),
  resolveToolStates: () => states,
});
const probe = (states) =>
  resolveStageToolStates({
    recipeManager: manager(states),
    recipe: { id: 'r', steps: [{ id: 's' }] },
    recipeStep: { id: 's' },
    ingredientSet: null,
  });

describe('resolveStageToolStates', () => {
  it('carries each alternative of an any-one-of tool with whether it is held', () => {
    const [group, single] = probe([
      {
        name: 'Striker',
        available: true,
        alternatives: [
          { name: 'Hammer', img: 'h.png', available: false, needsRepair: true },
          { name: 'Mallet', available: true },
        ],
      },
      { name: 'Tongs', available: false },
    ]);
    assert.deepEqual(group.alternatives, [
      { name: 'Hammer', img: 'h.png', available: false, needsRepair: true },
      { name: 'Mallet', img: null, available: true, needsRepair: false },
    ]);
    assert.equal(group.available, true);
    assert.ok(!('alternatives' in single), 'a single tool carries none');
  });
});

describe('presentStageTools', () => {
  const localize = (key) => key;
  const S = 'FABRICATE.App.Journal.StepDetails.';

  it('states held, lacking and needing repair as chips', () => {
    const rows = presentStageTools(
      [
        { id: 'a', name: 'Hammer', available: true },
        { id: 'b', name: 'Tongs', available: false },
        { id: 'c', name: 'Anvil', available: false, needsRepair: true },
      ],
      localize
    );
    assert.deepEqual(
      rows.map((row) => [row.chip.tone, row.chip.label]),
      [
        ['positive', `${S}ToolAvailable`],
        ['danger', `${S}ToolUnavailable`],
        ['warning', `${S}ToolRepair`],
      ]
    );
  });

  it('draws an authored tool with no held state as the plain row it was', () => {
    const [row] = presentStageTools([{ id: 'a', name: 'Hammer', img: 'h.png' }], localize);
    assert.equal(row.chip, null);
    assert.equal(row.name, 'Hammer');
  });

  it('lists the alternatives of an any-one-of tool, each held or missing', () => {
    const [row] = presentStageTools(
      [
        {
          id: 'g',
          name: 'Striker',
          available: true,
          alternatives: [
            { name: 'Hammer', available: false },
            { name: 'Mallet', available: true },
          ],
        },
      ],
      localize
    );
    const IO = 'FABRICATE.App.Crafting.Io.';
    assert.equal(row.groupCaption, `${IO}AnyOneOf`, 'the Tools table’s caption key');
    assert.deepEqual(
      row.alternatives.map((option) => [option.name, option.chip.label, option.chip.tone]),
      [
        ['Hammer', `${IO}Missing`, 'neutral'],
        ['Mallet', `${IO}Have`, 'positive'],
      ]
    );
  });
});
