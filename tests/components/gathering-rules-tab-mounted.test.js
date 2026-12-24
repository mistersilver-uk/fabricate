/**
 * Gathering settings' Rules tab, mounted in the tab view over a fake store: each select writes its
 * own field, the rarest modes and the limit steppers, d100's Rewards under its mode heading, a
 * legacy system's Rewards in the shared grid, Progressive's readonly event rules, and a tab that
 * writes nothing until a control changes.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  REWARDS_RULE,
  SHARED_RULES,
} from '../../src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js';
import {
  ECONOMY_SERVICES as services,
  fakeStore,
  gatheringSettingsHarness,
  settled,
  snapshotOf,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  selectOptionValues,
  selectTriggerText,
} from '../helpers/select-control.js';

const harness = gatheringSettingsHarness('fabricate-gathering-rules-tab-');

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

const R = 'FABRICATE.Admin.Manager.Environment.Rules';
const trigger = (rule) => `#${rule.id}`;
const EVENT_RULES = SHARED_RULES.filter((rule) => rule.rollsEvents);

/** The view on its Rules tab over a `slice` whose stored rules are `rules`; `update` answers each
 * write, and `writes` logs them. */
async function rulesTab({ slice = { resolutionMode: 'd100' }, rules, update = () => true } = {}) {
  const { store } = fakeStore(slice);
  const writes = [];
  store.updateGatheringRules = (systemId, patch) => {
    writes.push([systemId, patch]);
    return update(patch);
  };
  const snapshot = { ...snapshotOf(), rules };
  const root = await harness.mount({ services, systemId: 'sys-1', store, snapshot });
  await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
  return {
    root,
    writes,
    setRules: (next) => harness.setProps({ snapshot: { ...snapshot, rules: next } }),
  };
}

/** An option of `rule` other than `current`. */
const another = (rule, current) => rule.options.map(([value]) => value).find((v) => v !== current);

describe('the Rules tab', () => {
  it('opens after Readiness and draws every shared rule, then d100 Rewards under its heading', async () => {
    const { root } = await rulesTab();
    const tabs = [...root.querySelectorAll('[data-gathering-settings-tab]')];
    assert.deepEqual(
      tabs.map((tab) => tab.dataset.gatheringSettingsTab),
      ['readiness', 'rules', 'economy', 'conditions']
    );
    const shared = root.querySelector('[data-gathering-rules-shared]');
    assert.deepEqual(
      [...shared.querySelectorAll('[data-gathering-rule]')].map(
        (card) => card.dataset.gatheringRule
      ),
      SHARED_RULES.map((rule) => rule.field)
    );
    const section = root.querySelector('[data-gathering-mode-rules="d100"]');
    assert.ok(section?.querySelector(trigger(REWARDS_RULE)), 'Rewards is d100 roll’s own rule');
  });

  it('gives a system that stores no mode its Rewards first in the shared grid, and no mode section', async () => {
    const { root } = await rulesTab({ slice: {} });
    const shared = root.querySelector('[data-gathering-rules-shared]');
    assert.equal(
      shared.querySelector('[data-gathering-rule]').dataset.gatheringRule,
      REWARDS_RULE.field
    );
    assert.ok(!root.querySelector('[data-gathering-mode-rules]'), 'no mode section');
  });

  it('draws no Rewards for a system that resolves by check', async () => {
    const { root } = await rulesTab({ slice: { resolutionMode: 'routed' } });
    assert.ok(!root.querySelector(trigger(REWARDS_RULE)));
    assert.ok(!root.querySelector('[data-gathering-mode-rules]'));
  });

  it('writes each select to its own field, and nothing until one changes', async () => {
    const { root, writes } = await rulesTab({ rules: {} });
    assert.deepEqual(writes, [], 'drawing the tab writes nothing');
    for (const rule of [REWARDS_RULE, ...SHARED_RULES]) {
      const shown = selectTriggerText(root, trigger(rule));
      const current = rule.options.find(([, key]) => shown.includes(rendered(key)))?.[0];
      assert.ok(current, `${rule.field} shows one of its options`);
      const next = another(rule, current);
      writes.length = 0;
      chooseSelectOption(root, trigger(rule), next);
      assert.deepEqual(writes, [['sys-1', { [rule.field]: next }]], rule.field);
    }
  });

  it('shows the defaults for a system that stores no rules', async () => {
    const { root } = await rulesTab({ rules: undefined });
    assert.ok(
      selectTriggerText(root, trigger(REWARDS_RULE)).includes(rendered(`${R}.HighestRankedDrop`))
    );
    assert.ok(
      selectTriggerText(root, '#manager-gathering-rule-events').includes(
        rendered(`${R}.EventAllDrops`)
      )
    );
  });

  it('offers both rarest modes for Rewards and Events, and no per-event outcome', async () => {
    const { root, writes } = await rulesTab({ rules: {} });
    const events = SHARED_RULES[0];
    for (const rule of [REWARDS_RULE, events]) {
      for (const mode of ['rarestDrop', 'limitedRarestDrops']) {
        writes.length = 0;
        chooseSelectOption(root, trigger(rule), mode);
        assert.deepEqual(writes, [['sys-1', { [rule.field]: mode }]]);
      }
    }
    assert.deepEqual(selectOptionValues(root, '#manager-gathering-rule-outcome'), [
      'successWithEvent',
      'failureWithEvent',
    ]);
  });

  it('shows the limit stepper under both limited modes, and writes its count', async () => {
    for (const mode of ['limitedDrops', 'limitedRarestDrops']) {
      const { root, writes } = await rulesTab({
        rules: { rewardSelectionMode: mode, rewardLimit: 2 },
      });
      const stepper = root.querySelector('[data-gathering-rule-stepper="rewardLimit"]');
      assert.ok(stepper, mode);
      const increase = `button[aria-label="${rendered(`${R}.IncreaseRewardLimit`)}"]`;
      await settled(() => stepper.querySelector(increase).click());
      assert.deepEqual(writes.at(-1), ['sys-1', { rewardLimit: 3 }], mode);
      await harness.remount();
    }
    const { root } = await rulesTab({ rules: { rewardSelectionMode: 'rarestDrop' } });
    assert.ok(
      !root.querySelector('[data-gathering-rule-stepper]'),
      'no stepper outside the limited modes'
    );
  });

  it('says what the chosen value does, and follows the stored value', async () => {
    const { root, setRules } = await rulesTab({ rules: { eventVisibility: 'full' } });
    const effect = () =>
      root.querySelector('#manager-gathering-rule-event-visibility-effect')?.textContent.trim();
    assert.equal(effect(), rendered(`${R}.Effective.EventVisibilityFull`));
    await setRules({ eventVisibility: 'dangerLevelOnly' });
    assert.equal(effect(), rendered(`${R}.Effective.EventVisibilityDangerOnly`));
  });

  it('keeps the stored value shown when a write is refused', async () => {
    const { root, writes } = await rulesTab({
      rules: { revealScope: 'party' },
      update: () => Promise.reject(new Error('refused')),
    });
    await settled(() => chooseSelectOption(root, '#manager-gathering-rule-reveal-scope', 'global'));
    assert.equal(writes.length, 1);
    assert.ok(
      selectTriggerText(root, '#manager-gathering-rule-reveal-scope').includes(
        rendered(`${R}.RevealScopeParty`)
      )
    );
  });
});

describe('the Rules tab of a progressive system', () => {
  it('draws the event rules readonly with their reason, and writes nothing from them', async () => {
    const { root, writes } = await rulesTab({
      slice: { resolutionMode: 'progressive' },
      rules: { eventSelectionMode: 'limitedDrops', eventLimit: 2 },
    });
    for (const rule of EVENT_RULES) {
      const button = root.querySelector(trigger(rule));
      assert.equal(button.getAttribute('aria-disabled'), 'true', rule.field);
      const effect = root.querySelector(`#${rule.id}-effect`).textContent.trim();
      assert.equal(effect, rendered(`${R}.ProgressiveNoEvents`), rule.field);
      await settled(() => button.click());
      assert.ok(!root.querySelector('[role="listbox"]'), `${rule.field} opens no list`);
    }
    const stepper = root.querySelector('[data-gathering-rule-stepper="eventLimit"]');
    assert.ok([...stepper.querySelectorAll('button')].every((button) => button.disabled));
    assert.deepEqual(writes, []);
    const tool = root.querySelector('#manager-gathering-rule-tool-breakage');
    assert.notEqual(tool.getAttribute('aria-disabled'), 'true', 'the other rules still apply');
  });
});
