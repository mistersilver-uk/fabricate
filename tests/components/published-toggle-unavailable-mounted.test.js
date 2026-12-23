/**
 * The published `StatusToggle`'s `unavailable`: a switch that cannot be pressed right now, as a
 * contract that has closed. Only `true` draws it: `aria-disabled` and the `is-disabled` face, never
 * `disabled`, so the switch keeps its tab stop and its focus across an update, and the press is
 * swallowed; the reason is the companion's own visible text, which `aria-describedby` names and
 * which the switch keeps; an update that clears it reaches `onclick` again.
 * Limit: happy-dom computes no description, so Chromium's is `published-toggle-unavailable-rendered.test.js`'s.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';

const { ui, freshTarget } = publishedEntrySeam('fabricate-published-toggle-unavailable-');
const REASON_ID = 'acme-contract-closed';

/** A switch mounted beside the companion's reason, with `props` over its own. */
function mountSwitch(props = {}) {
  const target = freshTarget();
  const reason = target.ownerDocument.createElement('p');
  reason.id = REASON_ID;
  reason.textContent = 'This contract has closed, so it cannot be offered.';
  target.before(reason);
  const pressed = recorder();
  const base = {
    on: true,
    label: 'Offered',
    semantics: 'switch',
    onclick: pressed.record,
    'aria-describedby': REASON_ID,
  };
  const handle = ui().mount('StatusToggle', {
    target,
    props: { ...base, unavailable: true, ...props },
  });
  return {
    handle,
    base,
    pressed: pressed.calls,
    button: () => target.querySelector('button'),
    done: () => reason.remove(),
  };
}

describe('the published StatusToggle unavailable', () => {
  it('describes it as an optional data key', () => {
    assert.deepEqual(ui().describe('StatusToggle').props.unavailable, {
      kind: 'data',
      required: false,
    });
  });

  it('keeps the tab stop and the reason, and swallows the press', async () => {
    const { button, pressed, done } = mountSwitch();
    await settle();
    const control = button();
    assert.equal(control.getAttribute('aria-disabled'), 'true');
    assert.ok(!control.disabled, 'never disabled');
    assert.ok(control.classList.contains('is-disabled'), 'the unavailable face');
    assert.equal(control.getAttribute('aria-describedby'), REASON_ID, 'the reason names it');
    control.focus();
    assert.ok(document.activeElement === control, 'it takes focus');
    control.click();
    assert.deepEqual(pressed, [], 'the press is swallowed');
    done();
  });

  it('keeps focus across an update that clears it, and the next press reaches onclick', async () => {
    const { handle, base, button, pressed, done } = mountSwitch();
    await settle();
    const control = button();
    control.focus();
    assert.equal(handle.update(base), true);
    await settle();
    assert.ok(button() === control && document.activeElement === control, 'the same, focused');
    assert.ok(!control.hasAttribute('aria-disabled'));
    control.click();
    assert.equal(pressed.length, 1, 'the press reaches onclick');
    done();
  });

  for (const unavailable of ['true', 1, false]) {
    it(`draws the pressable switch for ${JSON.stringify(unavailable)}`, async () => {
      const { button, pressed, done } = mountSwitch({ unavailable });
      await settle();
      assert.ok(!button().hasAttribute('aria-disabled'));
      button().click();
      assert.equal(pressed.length, 1);
      done();
    });
  }
});
