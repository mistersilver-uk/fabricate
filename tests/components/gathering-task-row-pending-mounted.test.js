/**
 * A task row that waits for the world upgrade draws the Pending chip alone: until the upgrade no
 * other reason can be acted on, so a second chip would only crowd the row.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { GATHERING_TASK_ROW_HARNESS } from '../helpers/gatheringTaskRowHarness.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...GATHERING_TASK_ROW_HARNESS,
  tmpPrefix: 'fabricate-task-row-pending-',
});

const chipsOf = (root) => [
  ...root.querySelectorAll(':scope [data-gathering-callouts] .manager-chip'),
];

describe('GatheringTaskRow before the world upgrade', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('draws only the Pending chip on a row that waits for the world upgrade', async () => {
    const root = await harness.mount({
      task: {
        id: 'task-pending',
        name: 'Vein',
        attemptable: false,
        blockedReasons: [{ code: 'GATHERING_NOT_UPGRADED' }, { code: 'TOOL_BLOCKED' }],
      },
    });
    const chips = chipsOf(root);
    assert.equal(chips.length, 1, 'one chip: nothing else matters until the upgrade');
    assert.ok(chips[0].textContent.includes('Chip.Pending'));
  });

  it('draws every reason once the world is upgraded', async () => {
    const root = await harness.mount({
      task: {
        id: 'task-tools',
        name: 'Vein',
        attemptable: false,
        blockedReasons: [{ code: 'GAME_PAUSED' }, { code: 'TOOL_BLOCKED' }],
      },
    });
    assert.equal(chipsOf(root).length, 2);
  });
});
