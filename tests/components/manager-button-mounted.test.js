/**
 * The manager's labelled push-button, mounted.
 * `is-warning-action` is the sharpest of them. Five of the six roles emit `is-${role}` and
 * `warning` does not: the sheet declares `.fabricate-button.is-warning-action` and declares
 * `.fabricate-button.is-warning` NOWHERE. That asymmetry is the entire reason `ROLE_CLASSES`
 * is a named constant instead of a template, and it is exactly the shape a future tidy-up
 * removes in good faith — collapsing five entries plus an exception back into one
 * interpolation reads like cleaning up an inconsistency rather than deleting a fact. It
 * would not break a single mounted assertion elsewhere, it would not fail a lint rule, and
 * the button would keep rendering; it would simply render UNPAINTED, which is precisely how
 * `CompositionList`'s second force-include button shipped with no warning treatment while
 * the amber rule shipped with no call site. So the class is asserted by literal here, and
 * the absence of `is-warning` is asserted alongside it, because the defect was a plausible
 * spelling and not a typo.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { createRawSnippet } from '../../node_modules/svelte/src/index-client.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const componentPath = 'src/ui/svelte/components/Button.svelte';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-manager-button-',
  compiledModules: ['src/ui/svelte/components/Button.svelte'],
  componentPath,
});

before(async () => harness.setup());
after(() => harness.teardown());
afterEach(() => harness.remount());

const button = () => document.body.querySelector('.fabricate-button');

describe('Button emits the element and classes its call sites are styled against', () => {
  it('renders a real <button type="button"> with no role modifier by default', async () => {
    await harness.mount({});
    const node = button();
    // `tagName`, not the class string: `<svelte:element>` computes the tag from props.
    assert.equal(node.tagName, 'BUTTON');
    assert.equal(node.getAttribute('type'), 'button');
    // A manager button inside a `<form>`-adjacent card must never submit by accident.
    assert.equal(node.className, 'fabricate-button');
  });

  it('emits is-warning-action for the warning role, and never is-warning', async () => {
    await harness.mount({ role: 'warning' });
    const node = button();
    // The sheet declares `.fabricate-button.is-warning-action` and no `.fabricate-button.is-warning`.
    assert.ok(node.classList.contains('is-warning-action'), node.className);
    assert.ok(!node.classList.contains('is-warning'), node.className);
  });

  it('emits is-${role} for the four roles whose class does match their name', async () => {
    for (const role of ['primary', 'ghost', 'danger', 'dashed']) {
      await harness.mount({ role });
      assert.equal(
        button().className,
        `fabricate-button is-${role}`,
        `the ${role} role`
      );
      harness.remount();
    }
  });

  it('renders neutral for an unrecognised role rather than an unstyled is-* class', async () => {
    await harness.mount({ role: 'nonsense' });
    // A typo must show up as the default button, never as a class the sheet does not declare.
    assert.equal(button().className, 'fabricate-button');
  });

  it('renders neutral for a role that names an inherited member of the mapping', async () => {
    // `ROLE_CLASSES[role]` reads Object.prototype too.
    for (const role of ['toString', 'constructor', 'hasOwnProperty']) {
      await harness.mount({ role });
      assert.equal(
        button().className,
        'fabricate-button',
        `role="${role}"`
      );
      harness.remount();
    }
  });

  it('emits is-full-width only when fullWidth is set, and never as a role', async () => {
    await harness.mount({ role: 'dashed', fullWidth: true });
    assert.equal(
      button().className,
      'fabricate-button is-dashed is-full-width'
    );
    harness.remount();
    await harness.mount({ role: 'dashed' });
    // `dashed` states the VERB (append to the list above me); the container states the width.
    assert.ok(!button().classList.contains('is-full-width'), button().className);
  });

  // ── The 38px rung ─────────────────────────────────────────────────────────────────────
  it('emits NO size class by default, so every shipped button keeps its 34px control', async () => {
    await harness.mount({ role: 'primary' });
    assert.equal(button().className, 'fabricate-button is-primary');
  });

  it('emits is-size-38 when asked, between its own modifiers and the caller class', async () => {
    await harness.mount({ role: 'primary', size: '38', fullWidth: true, class: 'manager-thing' });
    // The documented order, and the same one `SearchField` states for the same token:
    assert.equal(
      button().className,
      'fabricate-button is-primary is-full-width is-size-38 manager-thing'
    );
  });

  it('emits is-size-28 for the 28px rung', async () => {
    await harness.mount({ role: 'dashed', size: '28' });
    assert.equal(button().className, 'fabricate-button is-dashed is-size-28');
  });

  it('takes the rung as a number too, since a caller will write size={38}', async () => {
    await harness.mount({ size: 38 });
    assert.equal(button().className, 'fabricate-button is-size-38');
  });

  it('DROPS an unrecognised rung rather than emitting a class the sheet does not paint', async () => {
    // A retired rung, a rung the sheet has no rule for, an adjective.
    for (const size of ['36', '40', 34, 'tall', '', 'toString']) {
      await harness.mount({ size });
      assert.equal(
        button().className,
        'fabricate-button',
        `size="${String(size)}" is not a rung this button offers`
      );
      harness.remount();
    }
  });

  // ── The leading icon ──────────────────────────────────────────────────────────────────
  it('draws one hidden <i> carrying the icon class as the first child', async () => {
    const children = createRawSnippet(() => ({ render: () => '<span>Add</span>' }));
    await harness.mount({ icon: 'fas fa-plus', children });
    const node = button();
    const glyphs = node.querySelectorAll('i');
    assert.equal(glyphs.length, 1);
    assert.equal(node.children.length, 2);
    assert.equal(node.firstElementChild, glyphs[0]);
    assert.equal(node.children[1].textContent, 'Add');
    assert.equal(glyphs[0].className, 'fas fa-plus');
    assert.equal(glyphs[0].getAttribute('aria-hidden'), 'true');
  });

  it('draws no <i> for an empty icon, and none by default', async () => {
    await harness.mount({ icon: '' });
    assert.ok(button().querySelector('i') === null);
    harness.remount();
    await harness.mount({});
    assert.ok(button().querySelector('i') === null);
  });

  it('leaves the root class unchanged by an icon', async () => {
    await harness.mount({ role: 'ghost', icon: 'fas fa-plus' });
    assert.equal(button().className, 'fabricate-button is-ghost');
  });

  // ── The busy state ────────────────────────────────────────────────────────────────────
  it('writes aria-busy and aria-disabled for busy, and never disabled', async () => {
    await harness.mount({ role: 'primary', busy: true });
    const node = button();
    assert.equal(node.getAttribute('aria-busy'), 'true');
    assert.equal(node.getAttribute('aria-disabled'), 'true');
    assert.equal(node.disabled, false, 'busy keeps the tab stop that `disabled` would drop');
    assert.equal(node.className, 'fabricate-button is-primary');
  });

  it('writes neither busy attribute while idle', async () => {
    await harness.mount({});
    assert.ok(!button().hasAttribute('aria-busy'), 'no aria-busy while idle');
    assert.ok(!button().hasAttribute('aria-disabled'), 'no aria-disabled while idle');
  });

  it('swallows a press while busy and forwards it once settled', async () => {
    const presses = [];
    const onclick = () => {
      presses.push('press');
    };
    await harness.mount({ busy: true, onclick });
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    button().dispatchEvent(event);
    assert.deepEqual(presses, [], 'a busy press reaches no callback');
    assert.equal(event.defaultPrevented, true, 'and its default (a submit, a link) is prevented');
    harness.remount();
    await harness.mount({ onclick });
    button().click();
    assert.deepEqual(presses, ['press']);
  });

  it('swallows an anchor press while busy, so the link does not navigate', async () => {
    const presses = [];
    const onclick = () => {
      presses.push('press');
    };
    await harness.mount({ tag: 'a', href: '/docs', busy: true, onclick });
    assert.equal(button().tagName, 'A', 'the anchor form renders');
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    button().dispatchEvent(event);
    assert.deepEqual(presses, [], 'a busy anchor press reaches no callback');
    assert.equal(event.defaultPrevented, true);
    assert.equal(button().getAttribute('aria-disabled'), 'true');
  });

  // ── THE UNAVAILABLE STATE: the readable disabled form ───────────
  it('writes aria-disabled and is-unavailable for unavailable, and never disabled', async () => {
    await harness.mount({ role: 'primary', unavailable: true, description: 'Blocked for now.' });
    const node = button();
    assert.equal(node.getAttribute('aria-disabled'), 'true');
    assert.ok(!node.hasAttribute('aria-busy'), 'unavailable is not in flight');
    assert.equal(node.disabled, false, 'unavailable keeps the tab stop and focus');
    assert.equal(node.className, 'fabricate-button is-primary is-unavailable');
    node.focus();
    assert.ok(document.activeElement === node, 'focus() lands on an unavailable button');
  });

  it('swallows a press while unavailable and forwards it once available', async () => {
    const presses = [];
    const onclick = () => {
      presses.push('press');
    };
    await harness.mount({ unavailable: true, onclick });
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    button().dispatchEvent(event);
    assert.deepEqual(presses, [], 'an unavailable press reaches no callback');
    assert.equal(event.defaultPrevented, true);
    harness.remount();
    await harness.mount({ unavailable: false, onclick });
    button().click();
    assert.deepEqual(presses, ['press']);
    assert.ok(!button().classList.contains('is-unavailable'));
  });

  it('renders disabled when disabled and busy are both set', async () => {
    await harness.mount({ busy: true, disabled: true });
    assert.equal(button().disabled, true);
  });

  it('appends the pass-through class after its own, never in place of them', async () => {
    await harness.mount({ role: 'ghost', class: 'is-subtle manager-thing' });
    // A `class` arriving through the rest spread would REPLACE the primitive's classes and
    // silently unstyle the button while every `data-*` selector kept resolving.
    assert.equal(
      button().className,
      'fabricate-button is-ghost is-subtle manager-thing'
    );
  });

  it('renders a real anchor for tag="a", carrying href and never type or disabled', async () => {
    await harness.mount({ tag: 'a', href: 'https://example.com/docs' });
    const node = button();
    assert.equal(node.tagName, 'A');
    assert.equal(node.getAttribute('href'), 'https://example.com/docs');
    // Both are invalid on an anchor, and a browser renders them without complaint.
    assert.ok(!node.hasAttribute('type'), 'an anchor must not carry a type attribute');
    assert.ok(!node.hasAttribute('disabled'), 'an anchor must not carry a disabled attribute');
  });

  it('defaults rel to noreferrer under target="_blank" and yields to an explicit rel', async () => {
    await harness.mount({ tag: 'a', href: '/x', target: '_blank' });
    assert.equal(button().getAttribute('rel'), 'noreferrer');
    harness.remount();
    await harness.mount({ tag: 'a', href: '/x', target: '_blank', rel: 'noopener noreferrer' });
    // The default is a floor, not a policy: a caller wanting `noopener noreferrer` keeps it.
    assert.equal(button().getAttribute('rel'), 'noopener noreferrer');
    harness.remount();
    await harness.mount({ tag: 'a', href: '/x' });
    assert.ok(!button().hasAttribute('rel'), 'no rel without target="_blank"');
    assert.ok(!button().hasAttribute('target'), 'no target attribute when the prop is unset');
  });

  it('falls back to a button for an empty href and for an unrecognised tag', async () => {
    await harness.mount({ tag: 'a', href: ' ' });
    // An anchor with no href is not focusable.
    assert.equal(button().tagName, 'BUTTON');
    assert.equal(button().getAttribute('type'), 'button');
    harness.remount();
    await harness.mount({ tag: 'div', href: '/x' });
    assert.equal(button().tagName, 'BUTTON');
  });

  it('forwards disabled on a button, and ignores it with a warning on an anchor', async () => {
    const warnings = [];
    const original = console.warn;
    console.warn = (...args) => {
      warnings.push(args.join(' '));
    };
    try {
      await harness.mount({ disabled: true });
      assert.ok(button().disabled, 'a button must carry its disabled state');
      assert.deepEqual(warnings, [], 'and says nothing about it');
      harness.remount();

      await harness.mount({ tag: 'a', href: '/x', disabled: true });
      assert.equal(button().tagName, 'A');
      assert.ok(!button().hasAttribute('disabled'), 'an anchor must not carry disabled');
      // Silently dropping it would leave a call site believing it had disabled the control.
      assert.ok(
        warnings.length === 1 && warnings[0].includes('`disabled`'),
        `expected one warning naming \`disabled\`, got ${JSON.stringify(warnings)}`
      );
    } finally {
      console.warn = original;
    }
  });

  it('forwards rest attributes and an explicit button type', async () => {
    await harness.mount({ type: 'submit', 'data-recipe-action': 'delete', title: 'Delete' });
    const node = button();
    assert.equal(node.getAttribute('type'), 'submit');
    // Every `data-*` hook a converted call site relies on travels through the rest spread.
    assert.equal(node.getAttribute('data-recipe-action'), 'delete');
    assert.equal(node.getAttribute('title'), 'Delete');
  });
});
