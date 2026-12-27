/**
 * Gathering settings' Rules tab, mounted in the tab view over a fake store: each select writes its
 * own field, the rarest modes and the limit steppers, d100's Rewards under its mode heading, a
 * legacy system's Rewards in the shared grid, Progressive's readonly event rules, and a tab that
 * writes nothing until a control changes.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_RULE_VALUES,
  normalizeGatheringRules,
} from '../../src/systems/gatheringRules.js';
import {
  REWARDS_RULE,
  SHARED_RULES,
} from '../../src/ui/svelte/apps/manager/gathering-settings/gatheringRuleDefs.js';
import {
  ECONOMY_SERVICES,
  fakeStore,
  gatheringSettingsHarness,
  realStore,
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
const EVENT_RULES = SHARED_RULES.filter((rule) => rule.rollsEvents || rule.forcedEvents);
const FORCED_RULES = SHARED_RULES.filter((rule) => rule.forcedEvents);

const tabButton = (root, id) => root.querySelector(`#manager-gathering-settings-tab-${id}`);

/** The view on its Rules tab over a `slice` whose stored rules are `rules`; `update` answers each
 * write, `writes` logs them and `notices` the error notices the GM was shown. */
async function rulesTab({ slice = { resolutionMode: 'd100' }, rules, update = () => true } = {}) {
  const { store } = fakeStore(slice);
  const writes = [];
  const notices = [];
  store.updateGatheringRules = (systemId, patch) => {
    writes.push([systemId, patch]);
    return update(patch);
  };
  const error = (message) => {
    notices.push(message);
  };
  const services = { ...ECONOMY_SERVICES, notify: { error } };
  const snapshot = { ...snapshotOf(), rules };
  const root = await harness.mount({ services, systemId: 'sys-1', store, snapshot });
  await settled(() => tabButton(root, 'rules').click());
  return {
    root,
    writes,
    notices,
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
    assert.ok(root.querySelector('[data-gathering-mode-rules="routed"]'), 'Routed’s own section');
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

  it('shows both limit steppers under both limited modes, and writes the count', async () => {
    for (const mode of ['limitedDrops', 'limitedRarestDrops']) {
      const { root, writes } = await rulesTab({
        rules: {
          rewardSelectionMode: mode,
          rewardLimit: 2,
          eventSelectionMode: mode,
          eventLimit: 7,
        },
      });
      const stepper = root.querySelector('[data-gathering-rule-stepper="rewardLimit"]');
      const events = root.querySelector('[data-gathering-rule-stepper="eventLimit"]');
      assert.equal(events?.querySelector('[data-stepper-input]').value, '7', mode);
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

  // A write that fails and one the store refuses both keep the stored value and tell the GM.
  for (const [label, update] of [
    ['fails', () => Promise.reject(new Error('refused'))],
    ['is refused', () => false],
  ]) {
    it(`keeps the stored value and tells the GM when a write ${label}`, async () => {
      const scope = '#manager-gathering-rule-reveal-scope';
      const { root, writes, notices } = await rulesTab({ rules: { revealScope: 'party' }, update });
      await settled(() => chooseSelectOption(root, scope, 'global'));
      assert.equal(writes.length, 1);
      assert.ok(selectTriggerText(root, scope).includes(rendered(`${R}.RevealScopeParty`)));
      assert.deepEqual(notices, [
        rendered('FABRICATE.Admin.Manager.GatheringSettings.Rules.SaveFailed'),
      ]);
    });
  }

  it('tells the GM nothing when a write lands', async () => {
    const { root, notices } = await rulesTab({ rules: {} });
    await settled(() => chooseSelectOption(root, '#manager-gathering-rule-reveal-scope', 'global'));
    assert.deepEqual(notices, []);
  });

  it('focuses a card’s select from its title, opening nothing', async () => {
    const { root } = await rulesTab();
    const select = root.querySelector('#manager-gathering-rule-events');
    await settled(() => root.querySelector('#manager-gathering-rule-events-caption').click());
    assert.ok(select.ownerDocument.activeElement === select, 'the title focuses its trigger');
    assert.equal(select.getAttribute('aria-expanded'), 'false', 'and opens nothing');
  });

  it('follows the saved mode, not one staged on Readiness', async () => {
    const { root } = await rulesTab();
    await settled(() => tabButton(root, 'readiness').click());
    await settled(() => root.querySelector('[data-gathering-mode-option="progressive"]').click());
    assert.ok(root.querySelector('[data-gathering-mode-change="progressive"]'), 'staged');
    await settled(() => tabButton(root, 'rules').click());
    assert.ok(root.querySelector('[data-gathering-mode-rules="d100"]'), 'd100’s section stays');
    for (const rule of EVENT_RULES) {
      assert.notEqual(root.querySelector(trigger(rule)).getAttribute('aria-disabled'), 'true');
    }
  });

  // Only Progressive with its events off rolls none, so every other case decides them.
  for (const resolutionMode of ['d100', 'routed', 'simple', 'progressive', undefined]) {
    it(`leaves the event rules to decide under ${resolutionMode ?? 'no stored mode'}`, async () => {
      const { root } = await rulesTab({ slice: { resolutionMode } });
      for (const rule of EVENT_RULES) {
        assert.notEqual(root.querySelector(trigger(rule)).getAttribute('aria-disabled'), 'true');
        const effect = root.querySelector(`#${rule.id}-effect`).textContent.trim();
        assert.notEqual(effect, rendered(`${R}.ProgressiveNoEvents`), rule.field);
        assert.ok(!effect.includes(rendered(`${R}.ProgressiveForcedOnly`)), rule.field);
      }
    });
  }

  it('stores a first edit on a system with no stored rules, through the real store', async () => {
    const { settings, store } = await realStore();
    assert.equal(settings.gatheringConfig.systems['sys-1'].rules, undefined);
    const snapshot = { ...snapshotOf(), rules: undefined };
    const root = await harness.mount({
      services: ECONOMY_SERVICES,
      systemId: 'sys-1',
      store,
      snapshot,
    });
    await settled(() => tabButton(root, 'rules').click());
    await settled(() => chooseSelectOption(root, trigger(REWARDS_RULE), 'limitedRarestDrops'));
    await settled(() => {});
    const stored = settings.gatheringConfig.systems['sys-1'].rules;
    assert.equal(stored?.rewardSelectionMode, 'limitedRarestDrops');
    assert.equal(stored.rewardLimit, 1, 'with the default limit');
  });
});

describe('the Rules tab of a progressive system with its events off', () => {
  it('draws the Events rule readonly with its reason, and writes nothing from it', async () => {
    const { root, writes } = await rulesTab({
      slice: { resolutionMode: 'progressive' },
      rules: { eventSelectionMode: 'limitedDrops', eventLimit: 2, progressiveEvents: false },
    });
    const locked = EVENT_RULES.filter((rule) => !FORCED_RULES.includes(rule));
    assert.deepEqual(
      locked.map((rule) => rule.field),
      ['eventSelectionMode']
    );
    for (const rule of locked) {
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

  // A trigger can still force an event, which these two rules decide.
  it('keeps Event outcome and Event visibility editable, saying what they still decide', async () => {
    const { root, writes } = await rulesTab({
      slice: { resolutionMode: 'progressive' },
      rules: { eventPolicy: 'failureWithEvent', progressiveEvents: false },
    });
    assert.deepEqual(
      FORCED_RULES.map((rule) => rule.field),
      ['eventPolicy', 'eventVisibility']
    );
    for (const rule of FORCED_RULES) {
      const effect = root.querySelector(`#${rule.id}-effect`).textContent.trim();
      assert.ok(effect.endsWith(rendered(`${R}.ProgressiveForcedOnly`)), rule.field);
      assert.notEqual(effect, rendered(`${R}.ProgressiveForcedOnly`), 'after what the value does');
      const next = rule.field === 'eventPolicy' ? 'successWithEvent' : 'full';
      await settled(() => chooseSelectOption(root, trigger(rule), next));
    }
    assert.deepEqual(
      writes.map((write) => Object.keys(write.at(-1))),
      [['eventPolicy'], ['eventVisibility']]
    );
  });
});

describe('the rule definitions', () => {
  // Event outcome's options are exactly the policies the store keeps, so none is left out.
  it('offer every value each field keeps, and each offered value keeps itself', () => {
    for (const rule of [REWARDS_RULE, ...SHARED_RULES]) {
      const offered = rule.options.map(([value]) => value);
      assert.deepEqual(new Set(offered), GATHERING_RULE_VALUES[rule.field], rule.field);
      for (const value of offered) {
        assert.equal(normalizeGatheringRules({ [rule.field]: value })[rule.field], value);
      }
    }
  });
});
