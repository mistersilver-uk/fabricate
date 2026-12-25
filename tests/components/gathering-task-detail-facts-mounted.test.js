/**
 * The task inspector's facts a player reads before attempting: the wait a timed task takes, beside
 * the stamina and node lines, and the d100 failure rule among the find hints, which also decides
 * what the event hint may promise.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  OUTCOME_LADDER_RAW_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-detail-facts-',
  rawModules: [
    ...OUTCOME_LADDER_RAW_MODULES,
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...STATUS_TONE_RAW_MODULES,
    'src/gatheringImageDefaults.js',
    'src/ui/svelte/util/rollPromptOrigin.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/apps/gathering/gatheringBlockedReasons.js',
    'src/ui/svelte/util/dropRateTier.js',
    'src/systems/foundryCalendar.js',
    'src/ui/svelte/util/overlayHost.js',
  ],
  compiledModules: [
    ...PLAYER_APP_COMPILED_MODULES,
    ...GATHERING_DROPS_COMPILED_MODULES,
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
    'src/ui/svelte/apps/gathering/ChanceBar.svelte',
    'src/ui/svelte/components/BandedBar.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const TASK = Object.freeze({ id: 'task-1', name: 'Vein', attemptable: true, blockedReasons: [] });
const DROP = Object.freeze({ id: 'drop-1', name: 'Ore', quantity: 1, finalChance: 0.5 });

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

async function mountDetail(task, breakdown = null) {
  const services = breakdown ? { getGatheringDropBreakdown: async () => breakdown } : null;
  const root = await harness.mount({ task, hasTasks: true, environmentId: 'env-1', services });
  await settle();
  return root;
}

const hintsOf = (root) =>
  [...root.querySelectorAll(':scope [data-gathering-drops-hints] li')].map((li) =>
    li.textContent.trim()
  );
const ruleHintOf = (root) => root.querySelector(':scope [data-gathering-failure-rule]');

describe('GatheringTaskDetail facts before an attempt', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names a timed task’s wait in the authored-duration words', async () => {
    const root = await mountDetail({ ...TASK, duration: { seconds: 6 * 3600 + 30 * 60 } });
    const line = root.querySelector(':scope [data-gathering-duration]');
    assert.ok(Boolean(line), 'the wait has its own line');
    const words = [
      localized('FABRICATE.App.Journal.Duration.HourMany', { count: 6 }),
      localized('FABRICATE.App.Journal.Duration.MinuteMany', { count: 30 }),
    ].join(' ');
    assert.equal(line.textContent.trim(), localized(`${DETAIL}Duration`, { duration: words }));
    assert.ok(
      line.closest('[data-gathering-economy-summary]'),
      'it sits with the stamina and node lines'
    );
  });

  it('draws no wait line for a task that takes no time', async () => {
    for (const duration of [null, undefined, { seconds: 0 }]) {
      const root = await mountDetail({ ...TASK, duration });
      assert.ok(!root.querySelector(':scope [data-gathering-duration]'), String(duration));
      await harness.remount();
    }
  });

  it('draws the stamina line and no wait line for an untimed task that costs stamina', async () => {
    const root = await mountDetail({ ...TASK, duration: null, rich: { stamina: { cost: 3 } } });
    assert.ok(root.querySelector(':scope [data-gathering-stamina-cost]'), 'the stamina line');
    assert.ok(!root.querySelector(':scope [data-gathering-duration]'), 'no wait line');
  });

  it('orders the find hints: how finds are awarded, the failure rule, then events', async () => {
    const breakdown = {
      resolutionMode: 'd100',
      awardMode: 'highestRankedDrop',
      eventPolicy: 'successWithEvent',
      failureRule: { rule: 'natural1', below: 2 },
      drops: [DROP],
    };
    const hints = hintsOf(await mountDetail(TASK, breakdown));
    assert.equal(hints.length, 3, 'three hints');
    assert.equal(hints[1], localized(`${DETAIL}FailureRuleNatural1`));
    assert.equal(hints[2], localized(`${DETAIL}EventImpactEither`));
  });

  for (const [failureRule, key, data] of [
    [{ rule: 'natural1', below: 2 }, 'FailureRuleNatural1', undefined],
    [{ rule: 'threshold', below: 12 }, 'FailureRuleBelow', { below: 12 }],
  ]) {
    it(`states the ${failureRule.rule} failure rule as a find hint, from the breakdown’s bar`, async () => {
      const breakdown = {
        resolutionMode: 'd100',
        awardMode: 'highestRankedDrop',
        eventPolicy: 'successWithEvent',
        failureRule,
        drops: [DROP],
      };
      const root = await mountDetail(TASK, breakdown);
      const hint = ruleHintOf(root);
      assert.ok(Boolean(hint), 'the rule is a hint line');
      assert.equal(hint.dataset.gatheringFailureRule, failureRule.rule);
      assert.equal(hint.textContent.trim(), localized(`${DETAIL}${key}`, data));
      assert.ok(
        hintsOf(root).includes(localized(`${DETAIL}EventImpactEither`)),
        'an event no longer promises success where the attempt can fail'
      );
      assert.ok(!hintsOf(root).includes(localized(`${DETAIL}EventImpactSuccess`)));
    });
  }

  it('states no rule, and keeps the event’s promise, when no face fails', async () => {
    const breakdown = {
      resolutionMode: 'd100',
      awardMode: 'highestRankedDrop',
      eventPolicy: 'successWithEvent',
      failureRule: null,
      drops: [DROP],
    };
    const root = await mountDetail(TASK, breakdown);
    assert.ok(!ruleHintOf(root), 'no rule line');
    assert.ok(hintsOf(root).includes(localized(`${DETAIL}EventImpactSuccess`)));
  });

  it('keeps the failing event’s sentence under a failure rule', async () => {
    const breakdown = {
      resolutionMode: 'd100',
      awardMode: 'highestRankedDrop',
      eventPolicy: 'failureWithEvent',
      failureRule: { rule: 'natural1', below: 2 },
      drops: [DROP],
    };
    const root = await mountDetail(TASK, breakdown);
    assert.ok(hintsOf(root).includes(localized(`${DETAIL}EventImpactFailure`)));
    assert.ok(!hintsOf(root).includes(localized(`${DETAIL}EventImpactEither`)));
  });
});
