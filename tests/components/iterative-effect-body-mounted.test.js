/**
 * `EffectBody` forwards each control's edit to `change` as an update of the staged effect: the
 * description, the compare op and value, the tiers, the success choice and the amount, with an
 * emptied key left absent rather than set to `undefined`.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/EffectBody.svelte';
const text = (key) => game.i18n.localize(key);
const OUTCOMES = [
  { id: 'miss', name: 'Miss' },
  { id: 'hit', name: 'Hit' },
];

let View;
let restoreI18n;
let mounted = null;
let target = null;
let held = null;

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

/** Mounts the body over `effect`; every `change(update)` is applied to a clone, kept in `held`. */
async function open(effect, props = {}) {
  if (mounted) unmount(mounted);
  target?.remove();
  held = structuredClone(effect);
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    props: {
      effect: structuredClone(effect),
      rolls: true,
      outcomes: OUTCOMES,
      counters: [{ id: 'heat', label: 'Heat' }],
      text,
      change: (update) => update(held),
      ...props,
    },
  });
  await settle();
}

const $ = (selector) => target.querySelector(selector);
const press = async (selector) => {
  $(selector).click();
  await settle();
};
const type = async (selector, value) => {
  const field = $(selector);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
};
const base = (when = { combine: 'all' }, extra = {}) => ({
  id: 'shape',
  when,
  target: { kind: 'counter', counterId: 'heat' },
  op: 'add',
  amount: '1',
  ...extra,
});

describe('EffectBody forwards its controls to change', () => {
  before(async () => {
    View = await managerComponent(VIEW);
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(() => {
    restoreI18n();
    return disposeManagerSuite();
  });

  it('writes the description, and emptying it leaves the key absent', async () => {
    await open(base());
    await type('[data-iterative-effect-description]', 'Cools the work');
    assert.deepStrictEqual(held, base(undefined, { description: 'Cools the work' }));
    await type('[data-iterative-effect-description]', ' '.repeat(3));
    assert.deepStrictEqual(held, base());
  });

  it('writes the compare op and value, and clearing the compare drops the key', async () => {
    await open(base({ combine: 'all', value: { op: '>=', value: 4 } }));
    chooseSelectOption(target, '[data-iterative-effect-compare-op]', '<');
    await settle();
    assert.deepStrictEqual(held.when, { combine: 'all', value: { op: '<', value: 4 } });
    await open(held);
    await type('[data-iterative-effect-compare-value]', '7');
    assert.deepStrictEqual(held.when, { combine: 'all', value: { op: '<', value: 7 } });
    await open(held);
    await press('[data-iterative-effect-compare-clear]');
    assert.deepStrictEqual(held.when, { combine: 'all' });
  });

  it('reads an effect with no combine as All', async () => {
    await open(base({}));
    assert.ok($('[data-iterative-effect-combine="all"]').classList.contains('is-active'));
    assert.ok(!$('[data-iterative-effect-combine="any"]').classList.contains('is-active'));
    assert.ok(
      mentions(
        $('[data-iterative-effect-footnote]').textContent,
        'FABRICATE.Admin.Manager.Iterative.WhenFootAll'
      )
    );
  });

  it('leaves checkOutcomeIds absent once the last tier is unticked', async () => {
    await open(base({ combine: 'all', checkOutcomeIds: ['hit'] }));
    $('[data-iterative-effect-outcome="hit"]').click();
    await settle();
    assert.deepStrictEqual(held.when, { combine: 'all' });
    await open(held);
    $('[data-iterative-effect-outcome="miss"]').click();
    await settle();
    assert.deepStrictEqual(held.when, { combine: 'all', checkOutcomeIds: ['miss'] });
  });

  it('leaves success absent for Either and writes a boolean for Succeeded or Failed', async () => {
    await open(base({ combine: 'all', success: true }));
    await press('[data-iterative-effect-success="any"]');
    assert.deepStrictEqual(held.when, { combine: 'all' });
    await open(held);
    await press('[data-iterative-effect-success="no"]');
    assert.deepStrictEqual(held.when, { combine: 'all', success: false });
    await open(held);
    await press('[data-iterative-effect-success="yes"]');
    assert.deepStrictEqual(held.when, { combine: 'all', success: true });
  });
});
