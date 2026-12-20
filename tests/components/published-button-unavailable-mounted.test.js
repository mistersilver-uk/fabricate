/**
 * The published `Button`'s `unavailable` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, under a Fabricate window root: `aria-disabled` and the
 * `is-unavailable` face, never `disabled`, so the button keeps its tab stop and its focus across an
 * update; the press swallowed, a submit's included; the reason read through `description`; only
 * `true` drawing it; and an update that clears it reaching `onclick` again.
 * Limit: happy-dom lays out nothing and paints no face, so the face's paint is the rendered
 * button-states suite's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const LABEL = 'Claim rewards';
const REASON = 'Finish the activity to claim its rewards.';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-button-unavailable-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let stopRecording;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
  assert.deepEqual(reports, [], 'nothing was reported');
});

/** A button mounted with `props` over a label and a recording `onclick`. */
function mountButton(props = {}) {
  const press = recorder();
  const target = fabricateTarget(targets, 'fabricate');
  const given = { children: LABEL, onclick: press.record, ...props };
  const handle = ui().mount('Button', { target, props: given });
  const update = (next) => handle.update({ children: LABEL, onclick: press.record, ...next });
  return {
    target,
    handle,
    update,
    calls: press.calls,
    button: () => target.querySelector('button'),
  };
}

/** A node's authored classes, without Svelte's scope hash. */
const authoredClasses = (node) => [...node.classList].filter((name) => !name.startsWith('svelte-'));

/** The text of every element a node's `aria-describedby` names, in order. */
const describedText = (node) =>
  (node.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => node.ownerDocument.querySelector(`#${id}`)?.textContent);

describe('the published Button, unavailable', () => {
  it('writes aria-disabled and its face, never disabled, keeps its tab stop and swallows the press', async () => {
    const { handle, calls, button } = mountButton({ unavailable: true, description: REASON });
    await settle();
    const node = button();
    assert.equal(node.getAttribute('aria-disabled'), 'true');
    assert.ok(!node.hasAttribute('aria-busy'), 'it is not busy');
    assert.ok(!node.disabled && !node.hasAttribute('disabled'), 'it keeps its tab stop');
    assert.equal(node.tabIndex, 0);
    assert.deepEqual(authoredClasses(node), ['fabricate-button', 'is-unavailable']);
    assert.deepEqual(describedText(node), [REASON], 'the reason is its description');
    node.focus();
    assert.ok(node.ownerDocument.activeElement === node, 'it takes focus');
    node.click();
    assert.deepEqual(calls, [], 'an unavailable press calls nothing');
    handle.destroy();
  });

  it('keeps focus on a focused button an update makes unavailable, and presses again once cleared', async () => {
    const { handle, update, calls, button } = mountButton();
    await settle();
    const node = button();
    node.focus();
    assert.equal(update({ unavailable: true, description: REASON }), true);
    await settle();
    assert.ok(button() === node, 'the same button node');
    assert.ok(node.ownerDocument.activeElement === node, 'focus stays on the button');
    node.click();
    assert.deepEqual(calls, []);
    assert.equal(update({ unavailable: false }), true);
    await settle();
    assert.ok(!node.hasAttribute('aria-disabled'));
    assert.deepEqual(authoredClasses(node), ['fabricate-button']);
    node.click();
    assert.deepEqual(calls, [[]], 'available again, the press reaches onclick with no argument');
    handle.destroy();
  });

  it('swallows the submit of an unavailable submit button', async () => {
    const mounted = mountButton({ type: 'submit', unavailable: true });
    const form = mounted.target.ownerDocument.createElement('form');
    mounted.target.before(form);
    form.append(mounted.target);
    const submitted = [];
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      submitted.push('submit');
    });
    await settle();
    mounted.button().click();
    assert.deepEqual([mounted.calls, submitted], [[], []]);
    mounted.handle.destroy();
  });

  for (const value of [false, 'true', 1]) {
    it(`leaves the button available for ${JSON.stringify(value)}`, async () => {
      const { handle, calls, button } = mountButton({ unavailable: value });
      await settle();
      assert.ok(!button().hasAttribute('aria-disabled'));
      assert.deepEqual(authoredClasses(button()), ['fabricate-button']);
      button().click();
      assert.deepEqual(calls, [[]]);
      handle.destroy();
    });
  }

  it('describes unavailable as optional data', () => {
    assert.deepEqual(ui().describe('Button').props.unavailable, { kind: 'data', required: false });
  });
});
