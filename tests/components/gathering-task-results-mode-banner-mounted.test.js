/**
 * The gathering task Results tab's mode callout, mounted in the task editor: one per mode, after
 * the readiness notices and before the first card, its Resolution mode button opening Gathering
 * settings, and none in a world below the mode upgrade.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const MODE = 'FABRICATE.Admin.Manager.Checks.Mode';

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

async function mountResults(mode, { check = { enabled: true }, routed = { dc: 15 } } = {}) {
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
    gatheringCheck: { ...check, simple: { dc: 15 }, routed },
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
      assert.ok(first.hasAttribute('data-tab-heading'), 'the heading block leads every card');
      assert.ok(first === callout.parentElement, 'and holds the callout');
      callout.querySelector('[data-checks-mode-open]').click();
      assert.deepEqual(view.opened, [mode]);
    });
  }

  /** The callout's `kind` fact, as its drawn value. */
  const factValue = (view, kind) =>
    view.callout().querySelector(`[data-checks-mode-fact="${kind}"] b`)?.textContent.trim();

  it('states an older run’s straight mode as Simple, and Simple’s check off by its own facts', async () => {
    const straight = await mountResults('straight');
    assert.equal(straight.callout()?.dataset.checksModeCallout, 'gathering:simple');
    assert.equal(factValue(straight, 'check'), localized(`${MODE}.StateOptional`));
    harness.remount();
    const off = await mountResults('simple', { check: { enabled: false } });
    assert.equal(factValue(off, 'check'), localized(`${MODE}.StateOff`));
  });

  it('counts the outcome tiers the routed check grades on, fixed bands or relative', async () => {
    const tiers = (count) => Array.from({ length: count }, (_, index) => ({ id: `t${index}` }));
    const both = { fixedOutcomes: tiers(3), relativeOutcomes: tiers(1) };
    const cases = [
      [{ type: 'fixed', ...both }, 'OutcomesTiers', 3],
      [{ type: 'relative', ...both }, 'OutcomesTier', 1],
    ];
    for (const [routed, key, count] of cases) {
      const view = await mountResults('routed', { routed });
      assert.equal(
        factValue(view, 'outcomes'),
        rendered(`${MODE}.${key}`, { count: String(count) })
      );
      harness.remount();
    }
  });

  it('draws no callout in a world below the mode upgrade, only the not-upgraded callout', async () => {
    const view = await mountResults(null);
    assert.ok(!view.callout(), 'no mode to state');
    assert.ok(view.panel.querySelector('[data-gathering-not-upgraded]'));
  });
});
