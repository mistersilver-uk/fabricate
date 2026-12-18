/**
 * A manifest key's `refusedWhen` on the published seam: M23 refuses the key passed while the data
 * key it names holds exactly `true`, on mount, on update and in `mountMany` before any item is
 * drawn, `describe` states nothing of it, and
 * registration refuses one that names no sound flag.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPublishedComponents } from '../src/ui/publishedComponentSeam.js';

import {
  FakeTarget,
  PREFIX,
  exactly,
  fakeRuntime,
  refusal,
  seamWith,
} from './helpers/publishedComponentFakes.js';

const GROUPED = Object.freeze({
  name: 'Grouped',
  path: 'src/ui/svelte/components/Grouped.svelte',
  version: 1,
  props: {
    options: { kind: 'data', required: true },
    multiple: { kind: 'data' },
    activation: { kind: 'data', refusedWhen: 'multiple' },
    onChange: { kind: 'callback', required: true, args: 1 },
  },
  rest: true,
  root: 'any',
  component: Object.freeze({ role: 'Grouped' }),
});

const MESSAGE = '"activation" is refused when "multiple" is true';
const props = (overrides = {}) => ({ options: [], onChange: () => {}, ...overrides });

describe('a refusedWhen key', () => {
  const mountOf = (ui, overrides) =>
    ui.mount('Grouped', { target: new FakeTarget(), props: props(overrides) });

  it('M23: refuses the key passed while the flag it names is true, on mount and on update', () => {
    const { ui } = seamWith({ table: [GROUPED] });
    assert.throws(() => mountOf(ui, { multiple: true, activation: 'manual' }), refusal(MESSAGE));
    const handle = mountOf(ui, { activation: 'manual' });
    assert.throws(
      () => handle.update(props({ multiple: true, activation: 'manual' })),
      refusal(MESSAGE)
    );
  });

  it('M23: refuses a mountMany whose later item passes the key beside the flag, drawing no item', () => {
    const { ui } = seamWith({ table: [GROUPED] });
    const first = new FakeTarget();
    const items = [
      { target: first, props: props({ activation: 'manual' }) },
      { target: new FakeTarget(), props: props({ multiple: true, activation: 'manual' }) },
    ];
    assert.throws(() => ui.mountMany('Grouped', items), refusal(MESSAGE));
    assert.throws(() => ui.mountMany('Grouped', items.toReversed()), refusal(MESSAGE));
    assert.doesNotThrow(() => ui.mount('Grouped', { target: first, props: props() }), 'unheld');
  });

  for (const [claim, overrides] of [
    ['the flag is absent', { activation: 'manual' }],
    ['the flag is not exactly true', { multiple: 'true', activation: 'manual' }],
    ['the key is absent beside the flag', { multiple: true }],
    ['the key is undefined beside the flag', { multiple: true, activation: undefined }],
  ]) {
    it(`takes the key where ${claim}`, () => {
      const { ui } = seamWith({ table: [GROUPED] });
      assert.doesNotThrow(() => mountOf(ui, overrides));
    });
  }

  it('states no refusedWhen in describe', () => {
    const { ui } = seamWith({ table: [GROUPED] });
    assert.deepEqual(ui.describe('Grouped').props.activation, { kind: 'data', required: false });
  });

  const refusing = (spec, extra = {}) => ({
    ...GROUPED,
    props: { ...GROUPED.props, ...extra, activation: spec },
  });
  for (const [claim, entry, other] of [
    ['an unpublished key', refusing({ kind: 'data', refusedWhen: 'nope' }), 'nope'],
    ['itself', refusing({ kind: 'data', refusedWhen: 'activation' }), 'activation'],
    ['a required key', refusing({ kind: 'data', refusedWhen: 'options' }), 'options'],
    [
      'a requiredWhen key',
      refusing(
        { kind: 'data', refusedWhen: 'hint' },
        { hint: { kind: 'data', requiredWhen: 'multiple' } }
      ),
      'hint',
    ],
    [
      'a text key',
      refusing({ kind: 'data', refusedWhen: 'hint' }, { hint: { kind: 'text' } }),
      'hint',
    ],
    [
      'a required key it sits on',
      refusing({ kind: 'data', required: true, refusedWhen: 'multiple' }),
      'multiple',
    ],
    [
      'a requiredWhen key it sits on',
      refusing({ kind: 'data', requiredWhen: 'multiple', refusedWhen: 'multiple' }),
      'multiple',
    ],
    ['a list', refusing({ kind: 'data', refusedWhen: ['multiple'] }), '["multiple"]'],
  ]) {
    it(`refuses at registration a refusedWhen on ${claim}`, () => {
      const seam = createPublishedComponents({ table: [entry], isReady: () => true });
      assert.throws(
        () => seam.register({ ...fakeRuntime().runtime, components: {} }),
        (error) => {
          assert.equal(error.constructor, Error);
          assert.match(
            error.message,
            exactly(`${PREFIX}Grouped "activation" has an unknown refusedWhen "${other}"`)
          );
          return true;
        }
      );
    });
  }
});
