/**
 * Checks › Gathering's On failure tab in a d100 system: the callout says when an attempt fails,
 * and then the results-on-failure switch is stated as stored, as Simple's is, with a button to
 * Rules, where it is set.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { mountOnFailure, onFailureHarness, settle } from '../helpers/checksGatheringOnFailure.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const harness = onFailureHarness('fabricate-checks-gathering-d100-on-failure-');

const KEY = 'FABRICATE.Admin.Manager.Checks.Gathering.OnFailure';
const CALLOUT = '[data-gathering-percentile-callout="on-failure"]';
const RESULT = '[data-gathering-failure-result="d100"]';
const STAMINA = '[data-gathering-failure-stamina]';

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
  globalThis.game.actors = { contents: [], get: () => undefined };
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const text = (root, selector) => root.querySelector(selector)?.textContent ?? '';
const precedes = (first, second) =>
  Boolean(first.compareDocumentPosition(second) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING);

describe('Checks › Gathering On failure in d100', () => {
  it('says when an attempt fails, then what a failed attempt awards', async () => {
    const { root } = await mountOnFailure(harness, 'd100');
    const panel = root.querySelector('[role="tabpanel"]');
    const order = [CALLOUT, RESULT, STAMINA].map((selector) => panel.querySelector(selector));
    for (const [index, node] of order.entries()) assert.ok(Boolean(node), `region ${index}`);
    assert.ok(precedes(order[0], order[1]) && precedes(order[1], order[2]), 'in that order');
    const callout = text(root, CALLOUT);
    const when = localized('FABRICATE.Admin.Manager.Checks.Gathering.D100.OnFailure');
    assert.ok(callout.includes(when), 'the callout states when an attempt fails');
  });

  it('states the switch as it is stored and opens it on Rules', async () => {
    for (const [policy, state] of [
      ['never', 'D100Off'],
      ['perRecord', 'D100On'],
      ['always', 'D100On'],
    ]) {
      const { root, opened } = await mountOnFailure(harness, 'd100', { policy });
      const strip = text(root, RESULT);
      assert.ok(strip.includes(localized(`${KEY}.SimpleTitle`)), `${policy}: titled`);
      assert.ok(strip.includes(localized(`${KEY}.${state}`)), `${policy}: ${state}`);
      assert.ok(strip.includes(localized(`${KEY}.SimpleShared`)), `${policy}: where it is set`);
      root.querySelector(`${RESULT} [data-gathering-failure-open-rules]`).click();
      await settle();
      assert.deepEqual(opened, ['rules'], policy);
      harness.remount();
    }
  });
});
