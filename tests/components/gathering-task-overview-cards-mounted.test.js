/**
 * The gathering task editor's Overview cards, mounted per mode: their one order, the Task DC and
 * Check modifiers cards only where the mode rolls a check, and Stamina only while stamina is on.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const CARDS = {
  identity: '[data-gathering-task-core-editor]',
  biomes: '[data-gathering-task-biomes]',
  when: '[data-gathering-task-availability]',
  // With no pool the card is its hint form.
  node: '[data-gathering-task-nodes], [data-gathering-task-nodes-hint]',
  dc: '[data-gathering-task-dc]',
  checkModifiers: '[data-gathering-task-check-modifiers]',
  stamina: '[data-gathering-task-stamina]',
  tools: '[data-gathering-task-required-tools]',
};
// One difficulty tier, so the Task DC card draws its tier select wherever it is drawn.
const CHECK = { dc: 15, thresholdMode: 'meet', tiers: [{ id: 'hard', name: 'Hard', dc: 19 }] };
const CHECK_ON = { enabled: true, simple: CHECK, routed: CHECK };
const CHECK_OFF = { ...CHECK_ON, enabled: false };

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-overview-cards-');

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

/** The Overview cards a mount draws, named by `CARDS` and in document order. */
async function overviewCards(props) {
  const root = await harness.mount({
    task: { id: 'task-1', name: 'Mine', dropRows: [], biomes: [] },
    activeTab: 'overview',
    gatheringModifierPolicy: 'bySubject',
    staminaEnabled: true,
    ...props,
  });
  const panel = root.querySelector('[data-gathering-task-panel="overview"]');
  return [...panel.querySelectorAll(Object.values(CARDS).join(', '))].map(
    (node) => Object.keys(CARDS).find((name) => node.matches(CARDS[name])) ?? node.outerHTML
  );
}

describe('the task Overview’s cards', () => {
  const ALL = ['identity', 'biomes', 'when', 'node', 'dc', 'checkModifiers', 'stamina', 'tools'];
  const NO_CHECK = ['identity', 'biomes', 'when', 'node', 'stamina', 'tools'];
  const cases = [
    ['routed', { resolutionMode: 'routed', gatheringCheck: CHECK_ON }, ALL],
    ['simple, check on', { resolutionMode: 'simple', gatheringCheck: CHECK_ON }, ALL],
    ['simple, check off', { resolutionMode: 'simple', gatheringCheck: CHECK_OFF }, NO_CHECK],
    ['d100', { resolutionMode: 'd100', gatheringCheck: CHECK_ON }, NO_CHECK],
    [
      'progressive',
      { resolutionMode: 'progressive', gatheringCheck: CHECK_ON },
      NO_CHECK.toSpliced(4, 0, 'checkModifiers'),
    ],
  ];
  for (const [label, props, expected] of cases) {
    it(`draws ${label} in one order`, async () => {
      assert.deepEqual(await overviewCards(props), expected);
      const tierSelect = harness.target
        .querySelector('[data-gathering-task-dc]')
        ?.querySelector('[data-gathering-task-check-tier]');
      assert.equal(Boolean(tierSelect), expected.includes('dc'), 'the DC card holds its tiers');
    });
  }

  it('draws Check modifiers only under bySubject, and Stamina only while stamina is on', async () => {
    const cards = await overviewCards({
      resolutionMode: 'routed',
      gatheringCheck: CHECK_ON,
      gatheringModifierPolicy: 'addAll',
      staminaEnabled: false,
    });
    assert.deepEqual(cards, ['identity', 'biomes', 'when', 'node', 'dc', 'tools']);
  });
});
