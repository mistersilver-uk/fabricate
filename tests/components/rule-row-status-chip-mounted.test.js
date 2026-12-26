/**
 * `RuleRow`'s `status`: a state the rule is in now, drawn as a second pill after the outcome chip
 * with an accent edge on the row, and drawn not at all without the prop.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const component = (name) => `src/ui/svelte/components/${name}.svelte`;
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-rule-row-status-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
  ],
  compiledModules: [
    component('Button'),
    component('IconButton'),
    component('RuleSentence'),
    component('Kicker'),
    component('Well'),
    component('RuleRow'),
  ],
  componentPath: component('RuleRow'),
});

before(() => harness.setup());
afterEach(() => harness.remount());
after(() => harness.teardown());

const SCHEMA = {
  head: () => ({
    glyph: 'fas fa-bolt',
    tone: 'success',
    title: 'Roll total is at least 1',
    chip: 'Refunds',
  }),
  steps: [],
  sentence: () => null,
};
const mountRow = (props = {}) =>
  harness.mount({ schema: SCHEMA, value: { id: 'r' }, collapsible: true, onChange() {}, ...props });

describe('RuleRow status (mounted)', () => {
  it('adds the state pill after the outcome chip, and keeps the chip', async () => {
    const root = await mountRow({ status: { label: 'Fired' } });
    const chips = [...root.querySelectorAll('.fabricate-rule-row-chip')];
    assert.deepEqual(
      chips.map((chip) => chip.textContent.trim()),
      ['Refunds', 'Fired'],
      'the outcome chip first, then the state'
    );
    assert.ok(chips[1].hasAttribute('data-rule-row-status'));
    assert.ok(chips[1].classList.contains('is-accent'), 'an untoned state takes the accent');
    assert.ok(root.querySelector('.fabricate-rule-row').classList.contains('has-status'));
  });

  it('takes the tone it is given', async () => {
    const root = await mountRow({ status: { label: 'Fired', tone: 'warning' } });
    assert.ok(root.querySelector('[data-rule-row-status]').classList.contains('is-warning'));
  });

  it('draws neither the pill nor the edge without a status', async () => {
    for (const status of [undefined, null, { label: '' }]) {
      const root = await mountRow(status === undefined ? {} : { status });
      assert.ok(root.querySelector('[data-rule-row-status]') === null, 'no state pill');
      assert.ok(!root.querySelector('.fabricate-rule-row').classList.contains('has-status'));
      assert.ok(root.querySelector('[data-rule-row-chip]'), 'the outcome chip still draws');
      harness.remount();
    }
  });

  it('draws neither on a row that does not collapse', async () => {
    const root = await mountRow({ status: { label: 'Fired' }, collapsible: false });
    assert.ok(root.querySelector('[data-rule-row-status]') === null, 'no state pill');
    assert.ok(!root.querySelector('.fabricate-rule-row').classList.contains('has-status'));
  });
});
