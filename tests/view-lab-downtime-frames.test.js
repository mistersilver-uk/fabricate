/** Each Core Downtime preview frame asserts its own panel and the rail child that opens it. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { getCaseById } from '../scripts/lib/viewLabCases.js';
import { CORE_DOWNTIME_PREVIEW_TAB_IDS } from '../src/ui/svelte/apps/manager/downtime/worldDowntimePreviewProvider.js';

for (const id of CORE_DOWNTIME_PREVIEW_TAB_IDS) {
  test(`the ${id} frame targets its own panel and rail child, with no tab strip`, () => {
    const viewCase = getCaseById(`manager-world-downtime-${id}`);
    assert.ok(Boolean(viewCase), `${id} has a frame`);

    const rail = `[data-world-downtime-item="${id}"]`;
    const railSteps = viewCase.steps.filter((step) =>
      step.selector.startsWith('[data-world-downtime-item=')
    );
    assert.deepEqual(
      railSteps.map((step) => step.selector),
      [rail],
      'the frame opens its own rail child, and no other'
    );
    assert.equal(viewCase.expectSelector, `[data-downtime-panel="${id}"]`);
    assert.ok(
      viewCase.expectAttributes.some(
        (entry) =>
          entry.selector === rail && entry.name === 'aria-current' && entry.value === 'true'
      ),
      'the rail child is the current one'
    );
    assert.ok(
      !JSON.stringify(viewCase).includes('data-downtime-tab'),
      'the route draws no tab strip, so no frame names one'
    );
  });
}
