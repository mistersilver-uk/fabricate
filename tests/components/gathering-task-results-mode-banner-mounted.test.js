/**
 * The gathering task Results tab's mode callout, mounted in the task editor: one per mode, after
 * the readiness notices and before the first card, its Resolution mode button opening Gathering
 * settings, and none in a world below the mode upgrade.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-mode-banner-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

async function mountResults(mode) {
  const opened = [];
  const studio = {
    mode,
    switchOff: null,
    routedTiers: [],
    openModeSettings: () => {
      opened.push(mode);
    },
  };
  const root = await harness.mount({
    task: { id: 'task-1', name: 'Fell a Tree', dropRows: [], resultGroups: [] },
    activeTab: 'results',
    studio,
    gatheringCheck: { enabled: true, simple: { dc: 15 }, routed: { dc: 15 } },
  });
  const panel = root.querySelector('[data-gathering-task-panel="results"]');
  return { root, panel, opened, callout: () => panel.querySelector('[data-checks-mode-callout]') };
}

describe('the Results tab’s mode callout', () => {
  for (const mode of ['d100', 'simple', 'routed', 'progressive']) {
    it(`states the ${mode} mode first, and its button opens Gathering settings`, async () => {
      const view = await mountResults(mode);
      const callout = view.callout();
      assert.equal(callout?.dataset.checksModeCallout, `gathering:${mode}`);
      const first = [...view.panel.children].find(
        (child) => !child.matches('[data-notice-position]')
      );
      assert.ok(first === callout, 'the callout leads every card');
      callout.querySelector('[data-checks-mode-open]').click();
      assert.deepEqual(view.opened, [mode]);
    });
  }

  it('draws no callout in a world below the mode upgrade, only the not-upgraded callout', async () => {
    const view = await mountResults(null);
    assert.ok(!view.callout(), 'no mode to state');
    assert.ok(view.panel.querySelector('[data-gathering-not-upgraded]'));
  });
});
