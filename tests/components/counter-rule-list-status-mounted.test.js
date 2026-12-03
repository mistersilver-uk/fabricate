/**
 * `CounterRuleList`'s Active status source (issue 3089): offered only while statuses exist, always
 * rendered for a rule that names one, written as `op` `in` or `notIn` over a `SetPicker`, and marked
 * when it names a status the list lacks.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

import { chooseSelectOption, openSelectPanel } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte';
const COUNTERS = [{ id: 'heat', label: 'Heat' }];
const ACTIONS = [
  { id: 'hammer', label: 'Hammer' },
  { id: 'stoke', label: 'Stoke' },
];
const STATUSES = [
  { id: 'roaring', label: 'Roaring' },
  { id: 'sealed', label: 'Sealed' },
];
const STATUS_RULE = Object.freeze({ source: 'status', op: 'in', statusIds: ['roaring'] });
const text = (_key, fallback) => fallback;

let View;
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

async function open(props = {}) {
  const calls = [];
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    props: {
      rules: [STATUS_RULE],
      counterSources: COUNTERS,
      actions: ACTIONS,
      statuses: STATUSES,
      text,
      onChange: (next) => {
        calls.push(structuredClone(next));
      },
      ...props,
    },
  });
  await settle();
  return calls;
}

const $ = (selector) => target.querySelector(selector);
const rule = (index) => `[data-counter-rule="${index}"]`;
const sourceValues = (index) =>
  [
    ...openSelectPanel(target, `${rule(index)} [data-counter-rule-source]`).querySelectorAll(
      '[data-popover-option]'
    ),
  ].map((row) => row.getAttribute('data-popover-option'));

describe('CounterRuleList, the Active status source (issue 3089)', () => {
  before(async () => {
    View = await managerComponent(VIEW);
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
    target = null;
    await settle();
  });

  after(disposeManagerSuite);

  it('offers Active status, from Sessions, only while statuses exist', async () => {
    await open({ rules: [{ source: 'sessionCount', op: '>=', value: 1 }] });
    assert.deepEqual(sourceValues(0), ['counter:heat', 'sessionCount', 'previousAction', 'status']);
    const hint = document.querySelector('[data-popover-option="status"]').textContent;
    assert.match(hint, /Active status/);
    assert.match(hint, /from Sessions/);
  });

  it('does not offer Active status with no statuses', async () => {
    await open({ rules: [{ source: 'sessionCount', op: '>=', value: 1 }], statuses: [] });
    assert.deepEqual(sourceValues(0), ['counter:heat', 'sessionCount', 'previousAction']);
  });

  it('keeps an imported status rule and its row, and judges no ids, with no statuses prop', async () => {
    await open({ statuses: undefined, showFaults: true });
    assert.ok(Boolean($(`${rule(0)} [data-counter-rule-statuses]`)), 'the status rule renders');
    assert.equal($(`${rule(0)} [data-counter-rule-source]`).textContent.trim(), 'Active status');
    assert.ok(!$('[data-issue-code]'), 'a caller passing no statuses leaves the rule unmarked');
    assert.ok(sourceValues(0).includes('status'), 'its own source stays chosen and listed');
  });

  it('keeps an imported status rule, its row and its mark, with an empty statuses prop', async () => {
    await open({ statuses: [], showFaults: true });
    assert.ok(Boolean($(`${rule(0)} [data-counter-rule-statuses]`)), 'the status rule renders');
    assert.equal($(`${rule(0)} [data-counter-rule-source]`).textContent.trim(), 'Active status');
    assert.ok(
      Boolean($('[data-issue-code="iterativeUnknownStatus"]')),
      'an unknown status is marked'
    );
    assert.ok(sourceValues(0).includes('status'), 'its own source stays chosen and listed');
  });

  it('draws no mark for statuses the list holds, and marks one it lacks', async () => {
    await open();
    assert.ok(!$('[data-issue-code]'));
    unmount(mounted);
    target.remove();
    await open({ rules: [{ ...STATUS_RULE, statusIds: ['roaring', 'ghost'] }] });
    assert.ok(Boolean($('[data-issue-code="iterativeUnknownStatus"]')));
  });

  it('reads "includes" for an absent op and writes notIn from the polarity Select', async () => {
    const calls = await open({ rules: [{ source: 'status', statusIds: ['roaring'] }] });
    assert.match($(`${rule(0)} [data-counter-rule-polarity]`).textContent, /includes/);
    chooseSelectOption(target, `${rule(0)} [data-counter-rule-polarity]`, 'notIn');
    await settle();
    assert.deepEqual(calls.at(-1).rules, [
      { source: 'status', statusIds: ['roaring'], op: 'notIn' },
    ]);
  });

  it('adds a status through the SetPicker, keeping the polarity', async () => {
    const calls = await open({ rules: [{ ...STATUS_RULE, op: 'notIn' }] });
    $(`${rule(0)} [data-counter-rule-statuses]`).click();
    await settle();
    const panel = document.querySelector('.fabricate-set-picker-popover');
    assert.ok(Boolean(panel), 'the picker opens');
    panel.querySelector('[role="option"][title="Sealed"]').click();
    await settle();
    document.querySelector('[data-set-picker-apply]').click();
    await settle();
    assert.deepEqual(calls.at(-1).rules, [
      { source: 'status', op: 'notIn', statusIds: ['roaring', 'sealed'] },
    ]);
  });

  it('switches a rule to Active status with the includes polarity and no statuses', async () => {
    const calls = await open({ rules: [{ source: 'sessionCount', op: '>=', value: 1 }] });
    chooseSelectOption(target, `${rule(0)} [data-counter-rule-source]`, 'status');
    await settle();
    assert.deepEqual(calls.at(-1).rules, [{ source: 'status', op: 'in', statusIds: [] }]);
  });

  it('keeps Previous action a plain SetPicker of actions, with no polarity', async () => {
    const calls = await open({ rules: [{ source: 'previousAction', actionIds: ['hammer'] }] });
    assert.ok(!$(`${rule(0)} [data-counter-rule-polarity]`), 'no is-not for an action list');
    assert.ok(Boolean($(`${rule(0)} [data-counter-rule-actions]`)));
    $(`${rule(0)} [data-counter-rule-actions]`).click();
    await settle();
    document.querySelector('.fabricate-set-picker-popover [role="option"][title="Stoke"]').click();
    await settle();
    document.querySelector('[data-set-picker-apply]').click();
    await settle();
    assert.deepEqual(calls.at(-1).rules, [
      { source: 'previousAction', actionIds: ['hammer', 'stoke'] },
    ]);
  });

  it('hands focus to the adder and writes the list without the removed rule', async () => {
    const rules = [
      { source: 'sessionCount', op: '>=', value: 1 },
      { source: 'sessionCount', op: '<=', value: 9 },
    ];
    const calls = await open({ rules });
    $(`${rule(0)} [data-rule-row-remove]`).click();
    await settle();
    assert.deepEqual(calls.at(-1).rules, [rules[1]]);
    assert.ok(
      document.activeElement === $('[data-counter-rules-add] [data-rule-row-preset]'),
      'focus lands on the adder'
    );
  });
});
