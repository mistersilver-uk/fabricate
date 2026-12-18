/**
 * The published `RollDataExpressionInput` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, under a Fabricate window root: the expression `value`
 * shows, the text a typed edit and a pressed token hand `onChange`, the names `ariaLabel` and
 * `tokensLabel` give the field and its token group, the companion's `aria-describedby` and
 * `aria-invalid`, the latter met by a published `Field`'s invalid face, and every refusal the entry
 * adds. Asserted by hook and attribute, never by English the field supplies.
 * Limit: happy-dom lays out nothing, so the field's look is the View Lab's published specimen's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';
const NAME = 'RollDataExpressionInput';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-expression-',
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
  assert.deepEqual(reports, [], 'the seam reported nothing');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const FIELD = 'Reward amount';
const TOKENS = Object.freeze(['@level', '@prof']);

/** A field mounted with `props` over a labelled one, its `onChange` recorded. */
function mountField(props = {}) {
  const change = recorder();
  const target = fabricateTarget(targets);
  const handle = ui().mount(NAME, {
    target,
    props: { value: '2d6', ariaLabel: FIELD, onChange: change.record, ...props },
  });
  return {
    target,
    handle,
    calls: change.calls,
    input: () => target.querySelector('input'),
    tokens: () => [...target.querySelectorAll('[data-expr-token]')],
  };
}

describe('the published RollDataExpressionInput', () => {
  it('shows the value byte for byte, and hands onChange the typed text alone', async () => {
    const { input, calls } = mountField({ value: ' 1d4 + 2' });
    assert.equal(input().value, ' 1d4 + 2');
    input().value = '1d4 + 3';
    input().dispatchEvent(new globalThis.window.Event('input', { bubbles: true }));
    await settle();
    assert.deepEqual(calls, [['1d4 + 3']]);
  });

  it('hands onChange the whole expression once for a pressed token', async () => {
    const { input, tokens, calls } = mountField({ tokens: TOKENS, tokensLabel: 'Add a term' });
    await settle();
    input().setSelectionRange(3, 3);
    tokens()[1].click();
    await settle();
    assert.deepEqual(calls, [['2d6 + @prof']]);
  });

  it('draws the placeholder, and disables the field and every token together', () => {
    const { input, tokens } = mountField({
      value: '',
      placeholder: '@level',
      disabled: true,
      tokens: TOKENS,
      tokensLabel: 'Add a term',
    });
    assert.equal(input().getAttribute('placeholder'), '@level');
    assert.deepEqual(
      [input(), ...tokens()].map((control) => control.disabled),
      [true, true, true]
    );
  });

  it('lands a data-* key on the field', () => {
    const { input } = mountField({ 'data-acme-formula': 'reward' });
    assert.equal(input().dataset.acmeFormula, 'reward');
  });
});

describe('the published RollDataExpressionInput names', () => {
  it('names the field by ariaLabel, the token group by tokensLabel and each token by its text', () => {
    const { target, input, tokens } = mountField({ tokens: TOKENS, tokensLabel: 'Add a term' });
    assert.equal(input().getAttribute('aria-label'), FIELD);
    assert.equal(target.querySelector('[role="group"]').getAttribute('aria-label'), 'Add a term');
    assert.deepEqual(
      tokens().map((token) => token.textContent.trim()),
      [...TOKENS]
    );
  });
});

describe('the published RollDataExpressionInput describes its field', () => {
  it('writes the companion’s aria-describedby on the field, and none without it', () => {
    assert.equal(
      mountField({ 'aria-describedby': 'acme-hint' }).input().getAttribute('aria-describedby'),
      'acme-hint'
    );
    assert.ok(!mountField().input().hasAttribute('aria-describedby'));
  });

  it('writes aria-invalid on the field in a published Field, whose invalid face it meets, and removes it', () => {
    const target = fabricateTarget(targets);
    const field = ui().mount('Field', {
      target,
      props: { as: 'div', children: true, invalid: true },
    });
    const described = { 'aria-invalid': 'true', 'aria-describedby': 'acme-problem' };
    const props = { value: '2d', ariaLabel: FIELD, onChange: () => {}, ...described };
    const handle = ui().mount(NAME, { target: field.slot('children'), props });
    const input = target.querySelector('input');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    assert.ok(input.matches('.fabricate-field.is-invalid input[aria-invalid="true"]'));
    handle.update({ ...props, 'aria-invalid': undefined });
    flushSync();
    assert.ok(!input.hasAttribute('aria-invalid'));
  });
});

describe('the published RollDataExpressionInput refuses', () => {
  const refused = (props, tail, target = fabricateTarget(targets)) => {
    const all = { value: '', ariaLabel: FIELD, onChange() {}, ...props };
    assert.throws(() => ui().mount(NAME, { target, props: all }), {
      name: 'TypeError',
      message: `${REFUSAL}${tail}`,
    });
    assert.equal(target.childNodes.length, 0);
  };

  it('an absent or empty ariaLabel', () => {
    refused({ ariaLabel: undefined }, `${NAME} requires a non-empty "ariaLabel"`);
    refused({ ariaLabel: '' }, `${NAME} requires a non-empty "ariaLabel"`);
  });

  it('tokens without a tokensLabel', () => {
    refused(
      { tokens: TOKENS },
      `${NAME} requires a non-empty "tokensLabel" when "tokens" is truthy`
    );
  });

  it('the resolver and its statement, which are not published', () => {
    refused({ resolve: () => 1 }, '"resolve" must not hold a function');
    refused({ unresolvedLabel: 'No value' }, '"unresolvedLabel" is not a data attribute');
  });

  it('a name the field reserves, since its rest lands on the field itself', () => {
    refused({ 'data-action': 'x' }, `"data-action" is reserved on ${NAME}`);
  });

  it('a target with no Fabricate window ancestor', () => {
    refused({}, `${NAME} needs a Fabricate window ancestor`, companionTarget(targets));
  });
});
