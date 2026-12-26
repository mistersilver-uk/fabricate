/**
 * d100's results-on-failure switch on the Rules tab, mounted in the tab view over a fake store: it
 * sits after Rewards, reads every stored policy as Simple's does, writes the gathering check's
 * failure result, and stays live whatever the check, since a d100 attempt fails with it on or off.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  gatheringSettingsHarness,
  mountModeRules,
  settled,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-mode-rules-d100-');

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
const SWITCH = '#manager-gathering-rule-d100-failure';
const checked = (root) => root.querySelector(SWITCH)?.getAttribute('aria-checked');
const effect = (root) => root.querySelector(`${SWITCH}-effect`)?.textContent.trim();

describe('d100’s results on failure', () => {
  it('follows Rewards in the d100 section and says where else it is set', async () => {
    const { root } = await mountModeRules(harness, { mode: 'd100', policy: 'perRecord' });
    const section = root.querySelector('[data-gathering-mode-rules="d100"]');
    const cards = [...section.querySelectorAll('.gathering-rule-card')];
    assert.ok(cards[0].querySelector('#manager-gathering-rule-rewards'), 'Rewards first');
    assert.ok(cards[1].querySelector(SWITCH), 'then the switch');
    assert.ok(cards[1].textContent.includes(rendered(`${RULES}.D100FailureHelp`)));
    assert.ok(cards[1].textContent.includes(rendered(`${RULES}.SameAsChecks`)));
  });

  for (const [policy, reading, next] of [
    ['never', 'false', 'perRecord'],
    ['perRecord', 'true', 'never'],
    ['always', 'true', 'never'],
    [undefined, 'true', 'never'],
  ]) {
    it(`reads ${policy ?? 'no'} policy as ${reading} and writes ${next}, check off`, async () => {
      const { root, writes } = await mountModeRules(harness, { mode: 'd100', policy });
      const toggle = root.querySelector(SWITCH);
      assert.notEqual(toggle.getAttribute('aria-disabled'), 'true', 'no check gates it');
      assert.equal(checked(root), reading);
      const key = `${RULES}.D100Failure${reading === 'true' ? 'On' : 'Off'}`;
      assert.equal(effect(root), rendered(key));
      await settled(() => toggle.click());
      assert.deepEqual(writes, [['policy', next]]);
    });
  }
});
