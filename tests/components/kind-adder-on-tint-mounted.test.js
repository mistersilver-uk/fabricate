/**
 * `KindAdder`'s `onTint`: only `true` writes the on-tint class on its dashed trigger, the class the
 * choice group's box inks in the secondary ink, and every other value writes none.
 * Limit: happy-dom paints nothing, so the ink itself is `choice-group-hint-contrast.test.js`'s.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { choiceGroupHarness } from '../helpers/choiceGroupHarness.js';

const harness = choiceGroupHarness(
  'fabricate-kind-adder-on-tint-',
  'src/ui/svelte/components/KindAdder.svelte'
);
const ON_TINT = 'manager-recipe-kind-adder-on-tint';
const PROPS = Object.freeze({ kinds: ['component', 'tags'], label: 'Alternative', size: '28' });

describe('KindAdder onTint', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(() => harness.remount());

  const trigger = (root) => root.querySelector('.fabricate-button.is-dashed');

  it('writes the on-tint class on the trigger for true', async () => {
    assert.equal(
      trigger(await harness.mount({ ...PROPS, onTint: true })).classList.contains(ON_TINT),
      true
    );
  });

  it('writes it on a one-kind adder’s trigger too', async () => {
    const root = await harness.mount({ ...PROPS, kinds: ['component'], onTint: true });
    assert.equal(trigger(root).classList.contains(ON_TINT), true);
  });

  for (const onTint of [undefined, false, 'true', 1, null]) {
    it(`writes no on-tint class for ${JSON.stringify(onTint) ?? 'absent'}`, async () => {
      const props = onTint === undefined ? PROPS : { ...PROPS, onTint };
      assert.equal(trigger(await harness.mount(props)).classList.contains(ON_TINT), false);
    });
  }
});
