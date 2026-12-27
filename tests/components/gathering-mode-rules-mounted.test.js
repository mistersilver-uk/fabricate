/**
 * The Rules tab's mode section, mounted in the tab view over a fake store: each mode's own rules,
 * the failure switch over every stored policy, the events and complications switches, Simple's switch, live
 * only while the check is on, the section following the saved mode, a refused write's notice, and the failure switch
 * writing the gathering check through the real store.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { normalizeGatheringRules, rulesForPlace } from '../../src/systems/gatheringRules.js';
import {
  ECONOMY_SERVICES,
  gatheringSettingsHarness,
  mountModeRules,
  realStore,
  settled,
  snapshotOf,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-mode-rules-');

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

const RULES = 'FABRICATE.Admin.Manager.GatheringSettings.Rules';
const FAILURE = '#manager-gathering-rule-failure-tiers';
const SIMPLE = '#manager-gathering-rule-simple-failure';
const COMPLICATIONS = '#manager-gathering-rule-complications';
const EVENTS = '#manager-gathering-rule-progressive-events';
const effect = (root, id) => root.querySelector(`${id}-effect`)?.textContent.trim();
const checked = (root, id) => root.querySelector(id)?.getAttribute('aria-checked');

const modeRules = (options) => mountModeRules(harness, options);

describe('the Rules tab’s mode section', () => {
  // Each mode's own rule, and a system that stores no mode draws no section.
  for (const [mode, own, count = 1] of [
    ['d100', '#manager-gathering-rule-rewards', 2],
    ['routed', FAILURE],
    ['progressive', COMPLICATIONS, 2],
    ['simple', SIMPLE],
  ]) {
    it(`draws ${mode}’s own rules alone under its heading`, async () => {
      const { root, writes } = await modeRules({ mode });
      const section = root.querySelector(`[data-gathering-mode-rules="${mode}"]`);
      assert.ok(section?.querySelector(own), `${mode} draws its own rule`);
      assert.equal(section.querySelectorAll('.gathering-rule-card').length, count);
      assert.equal(root.querySelectorAll('[data-gathering-mode-rules]').length, 1);
      assert.deepEqual(writes, [], 'drawing the section writes nothing');
    });
  }

  it('draws no mode section for a system that stores no mode', async () => {
    const { root } = await modeRules({});
    assert.ok(!root.querySelector('[data-gathering-mode-rules]'));
    assert.ok(!root.querySelector('.gathering-mode-rules-heading'), 'and no mode heading');
  });

  // The switch is on unless the policy is `never`, and a press writes the other state's policy.
  for (const [policy, written] of [
    ['never', 'perRecord'],
    ['perRecord', 'never'],
    ['always', 'never'],
    ['junk', 'never'],
    [undefined, 'never'],
  ]) {
    it(`reads Map failure tiers for ${policy ?? 'no'} policy, and writes ${written}`, async () => {
      const { root, writes } = await modeRules({ mode: 'routed', policy });
      const on = policy !== 'never';
      assert.equal(checked(root, FAILURE), String(on), String(policy));
      assert.equal(effect(root, FAILURE), rendered(`${RULES}.FailureTiers${on ? 'On' : 'Off'}`));
      await settled(() => root.querySelector(FAILURE).click());
      assert.deepEqual(writes, [['policy', written]], String(policy));
    });
  }

  it('reads Component complications off only for a literal false, and writes the switch', async () => {
    for (const [rules, reading] of [
      [{}, 'true'],
      [{ progressiveComplications: false }, 'false'],
    ]) {
      const { root, writes } = await modeRules({ mode: 'progressive', rules });
      assert.equal(checked(root, COMPLICATIONS), reading, JSON.stringify(rules));
      const key = `${RULES}.Complications${reading === 'true' ? 'On' : 'Off'}`;
      assert.equal(effect(root, COMPLICATIONS), rendered(key));
      await settled(() => root.querySelector(COMPLICATIONS).click());
      const next = reading !== 'true';
      assert.deepEqual(writes, [['rules', 'sys-1', { progressiveComplications: next }]]);
      await harness.remount();
    }
  });

  it('reads Progressive’s Events off only for a literal false, and writes the switch', async () => {
    for (const [rules, reading] of [
      [{}, 'true'],
      [{ progressiveEvents: false }, 'false'],
    ]) {
      const { root, writes } = await modeRules({ mode: 'progressive', rules });
      const section = root.querySelector('[data-gathering-mode-rules="progressive"]');
      const cards = [...section.querySelectorAll(':scope [role="switch"]')];
      assert.deepEqual(
        cards.map((card) => `#${card.id}`),
        [EVENTS, COMPLICATIONS],
        'Events leads, beside Component complications'
      );
      assert.equal(checked(root, EVENTS), reading, JSON.stringify(rules));
      const key = `${RULES}.ProgressiveEvents${reading === 'true' ? 'On' : 'Off'}`;
      assert.equal(effect(root, EVENTS), rendered(key));
      await settled(() => root.querySelector(EVENTS).click());
      const next = reading !== 'true';
      assert.deepEqual(writes, [['rules', 'sys-1', { progressiveEvents: next }]]);
      await harness.remount();
    }
  });

  it('turns Progressive’s events on by removing the key, through the real store', async () => {
    const { store, settings } = await realStore({ mode: 'progressive' });
    const slice = settings.gatheringConfig.systems['sys-1'];
    slice.rules = { eventPolicy: 'failureWithEvent', progressiveEvents: false };
    const snapshot = { ...snapshotOf(), rules: slice.rules };
    const root = await harness.mount({
      services: ECONOMY_SERVICES,
      systemId: 'sys-1',
      store,
      snapshot,
    });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    await settled(() => root.querySelector(EVENTS).click());
    await settled(() => {});
    const stored = settings.gatheringConfig.systems['sys-1'].rules;
    assert.ok(!Object.hasOwn(stored, 'progressiveEvents'), JSON.stringify(stored));
    assert.equal(stored.eventPolicy, 'failureWithEvent', 'the other rules are kept');
  });

  // The state 1.40.0 leaves a system in that stored no rules: a press stores the rules the tab shows.
  it('stores whole rules when events are turned on where only the switch was stored', async () => {
    const { store, settings } = await realStore({ mode: 'progressive' });
    const slice = settings.gatheringConfig.systems['sys-1'];
    slice.rules = { progressiveEvents: false };
    const root = await harness.mount({
      services: ECONOMY_SERVICES,
      systemId: 'sys-1',
      store,
      snapshot: { ...snapshotOf(), rules: slice.rules },
    });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    await settled(() => root.querySelector(EVENTS).click());
    await settled(() => {});
    const stored = settings.gatheringConfig.systems['sys-1'].rules;
    assert.deepEqual(stored, normalizeGatheringRules({}));
  });

  it('turns Progressive’s events off as whole rules that a system authors, through the real store', async () => {
    const { store, settings } = await realStore({ mode: 'progressive' });
    delete settings.gatheringConfig.systems['sys-1'].rules;
    const root = await harness.mount({
      services: ECONOMY_SERVICES,
      systemId: 'sys-1',
      store,
      snapshot: snapshotOf(),
    });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    await settled(() => root.querySelector(EVENTS).click());
    await settled(() => {});
    const stored = settings.gatheringConfig.systems['sys-1'].rules;
    assert.ok(stored?.progressiveEvents === false, JSON.stringify(stored));
    const place = rulesForPlace(stored, stored, { eventPolicy: 'failureWithEvent' });
    assert.ok(place.hasSystemRules, 'the switch is stored with every other rule');
    assert.deepEqual(stored, normalizeGatheringRules({ progressiveEvents: false }));
  });

  // While the check is off: one reason, whatever the stored policy, and a press writes nothing.
  for (const policy of ['never', 'perRecord', 'always']) {
    it(`keeps Simple’s switch unavailable while its check is off, under ${policy}`, async () => {
      const { root, writes } = await modeRules({ mode: 'simple', policy });
      const toggle = root.querySelector(SIMPLE);
      assert.equal(toggle.getAttribute('aria-disabled'), 'true');
      assert.equal(toggle.disabled, false, 'it keeps its tab stop');
      assert.equal(checked(root, SIMPLE), policy === 'never' ? 'false' : 'true');
      assert.equal(effect(root, SIMPLE), rendered(`${RULES}.SimpleFailureUnavailable`));
      await settled(() => toggle.click());
      assert.deepEqual(writes, []);
    });
  }

  // While the check is on, Simple's switch writes the policy as Map failure tiers does.
  for (const [policy, reading, next] of [
    ['never', 'false', 'perRecord'],
    ['perRecord', 'true', 'never'],
    ['always', 'true', 'never'],
  ]) {
    it(`makes Simple’s switch live while its check is on, under ${policy}`, async () => {
      const { root, writes } = await modeRules({ mode: 'simple', policy, checkOn: true });
      const toggle = root.querySelector(SIMPLE);
      assert.notEqual(toggle.getAttribute('aria-disabled'), 'true');
      assert.equal(checked(root, SIMPLE), reading);
      const key = `${RULES}.SimpleFailure${reading === 'true' ? 'On' : 'Off'}`;
      assert.equal(effect(root, SIMPLE), rendered(key));
      await settled(() => toggle.click());
      assert.deepEqual(writes, [['policy', next]]);
    });
  }

  it('follows the saved mode, not one staged on Readiness', async () => {
    const { root } = await modeRules({ mode: 'routed', policy: 'perRecord' });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-readiness').click());
    await settled(() => root.querySelector('[data-gathering-mode-option="progressive"]').click());
    assert.ok(root.querySelector('[data-gathering-mode-change="progressive"]'), 'staged');
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    assert.ok(root.querySelector(`[data-gathering-mode-rules="routed"] ${FAILURE}`));
    assert.ok(!root.querySelector(COMPLICATIONS));
  });

  // A write that fails and one the store refuses both tell the GM, with the Rules tab's notice.
  for (const [label, answer] of [
    ['fails', () => Promise.reject(new Error('refused'))],
    ['is refused', () => false],
  ]) {
    it(`tells the GM when a switch’s write ${label}`, async () => {
      for (const [mode, id] of [
        ['routed', FAILURE],
        ['progressive', COMPLICATIONS],
      ]) {
        const { root, writes, notices } = await modeRules({ mode, policy: 'never', answer });
        await settled(() => root.querySelector(id).click());
        assert.equal(writes.length, 1, mode);
        assert.deepEqual(notices, [rendered(`${RULES}.SaveFailed`)], mode);
        await harness.remount();
      }
    });
  }

  it('tells the GM nothing when a switch’s write lands', async () => {
    const { root, notices } = await modeRules({ mode: 'routed', policy: 'never' });
    await settled(() => root.querySelector(FAILURE).click());
    assert.deepEqual(notices, []);
  });

  it('writes the gathering check’s failure result through the real store', async () => {
    const { store, systemWrites } = await realStore({
      mode: 'routed',
      check: { enabled: true, failureResultPolicy: 'never', routed: { dc: 12 } },
    });
    const snapshot = { ...snapshotOf(), rules: {}, failurePolicy: 'never' };
    const root = await harness.mount({
      services: ECONOMY_SERVICES,
      systemId: 'sys-1',
      store,
      snapshot,
    });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    await settled(() => root.querySelector(FAILURE).click());
    await settled(() => {});
    const check = systemWrites.at(-1)?.updates?.gatheringCraftingCheck;
    assert.equal(check?.failureResultPolicy, 'perRecord');
    assert.deepEqual(check.routed, { dc: 12 }, 'the rest of the check is kept');
  });

  it('tells the GM when the real store finds no system to write to', async () => {
    const { store, systemWrites, system } = await realStore({ mode: 'routed' });
    system.id = 'deleted-elsewhere';
    const notices = [];
    const error = (message) => {
      notices.push(message);
    };
    const root = await harness.mount({
      services: { ...ECONOMY_SERVICES, notify: { error } },
      systemId: 'sys-1',
      store,
      snapshot: { ...snapshotOf(), resolution: { mode: 'routed', source: 'system' }, rules: {} },
    });
    await settled(() => root.querySelector('#manager-gathering-settings-tab-rules').click());
    await settled(() => root.querySelector(FAILURE).click());
    await settled(() => {});
    assert.equal(systemWrites.length, 0, 'nothing is written');
    assert.equal(notices.length, 1, 'and the refusal is not silent');
  });
});
