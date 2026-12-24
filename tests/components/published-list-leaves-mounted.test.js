/**
 * The published list and toolbar leaves on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table: `ArmedDangerButton`'s arm, confirm and disarm paths and
 * their callbacks, `LogList`'s open control with its data-attribute members, `WorldClockChip`'s tone,
 * `FilterBar`'s named landmark and slot, `ListState`'s three forms and its Try again action, and
 * `RadioCardGroup`'s visible legend and hint, each under a companion's shell too.
 * Limit: happy-dom lays out nothing, so geometry is the rendered suites'.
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
  companionTarget,
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
  standaloneRootIn,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-list-leaves-',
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
  assert.deepEqual(reports, [], 'no callback or render fault was reported');
});

/** A keydown of `key` on `element`, bubbling and cancelable as the browser dispatches it. */
function press(element, key) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  return event;
}

function refused(name, props, tail) {
  const target = fabricateTarget(targets);
  assert.throws(() => ui().mount(name, { target, props }), {
    name: 'TypeError',
    message: REFUSAL + tail,
  });
  assert.equal(target.childNodes.length, 0, 'nothing is rendered');
}

const DELETE = Object.freeze({
  idleLabel: 'Delete',
  armedLabel: 'Confirm delete',
  idleAriaLabel: 'Delete the Iron ingot',
  armedAriaLabel: 'Confirm delete of the Iron ingot',
});

function mountDelete(props = {}) {
  const calls = { arm: recorder(), disarm: recorder(), confirm: recorder() };
  const target = fabricateTarget(targets);
  const given = {
    ...DELETE,
    onArm: calls.arm.record,
    onDisarm: calls.disarm.record,
    onConfirm: calls.confirm.record,
    ...props,
  };
  const handle = ui().mount('ArmedDangerButton', { target, props: given });
  return { target, handle, given, calls, button: () => target.querySelector('button') };
}

describe('the published ArmedDangerButton', () => {
  it('arms on the first press and confirms on the second, each callback with no argument', async () => {
    const { handle, given, calls, button } = mountDelete();
    assert.equal(button().getAttribute('aria-label'), DELETE.idleAriaLabel);
    assert.equal(button().textContent.trim(), DELETE.idleLabel);
    button().click();
    assert.deepEqual(calls.arm.calls, [[]]);
    assert.deepEqual(calls.confirm.calls, []);
    handle.update({ ...given, armed: true });
    await settle();
    assert.equal(button().getAttribute('aria-label'), DELETE.armedAriaLabel);
    assert.equal(button().dataset.armed, 'true');
    button().click();
    assert.deepEqual(calls.confirm.calls, [[]]);
    assert.deepEqual(calls.arm.calls, [[]], 'an armed press confirms and never re-arms');
  });

  it('disarms on Escape and on blur while armed, and on neither while idle or busy', async () => {
    const { handle, given, calls, button } = mountDelete();
    assert.equal(press(button(), 'Escape').defaultPrevented, false, 'an idle Escape is left alone');
    button().dispatchEvent(new FocusEvent('blur'));
    assert.deepEqual(calls.disarm.calls, []);
    handle.update({ ...given, armed: true });
    await settle();
    assert.equal(press(button(), 'Escape').defaultPrevented, true);
    assert.deepEqual(calls.disarm.calls, [[]]);
    button().dispatchEvent(new FocusEvent('blur'));
    assert.deepEqual(calls.disarm.calls, [[], []]);
    handle.update({ ...given, armed: true, busy: true, busyLabel: 'Deleting' });
    await settle();
    press(button(), 'Escape');
    button().dispatchEvent(new FocusEvent('blur'));
    assert.deepEqual(calls.disarm.calls, [[], []], 'a busy control keeps its token');
    assert.equal(button().getAttribute('aria-disabled'), 'true');
    assert.equal(button().getAttribute('aria-label'), 'Deleting');
  });

  it('refuses a press while disabled, and keeps the armed glyph when armedIcon is empty', async () => {
    const { handle, given, calls, button } = mountDelete({ disabled: true });
    button().click();
    assert.deepEqual(calls.arm.calls, []);
    handle.update({ ...given, armed: true, armedIcon: '' });
    await settle();
    assert.ok(
      button().querySelector('i.fa-triangle-exclamation'),
      'the armed face keeps its glyph'
    );
  });

  it('refuses a missing label or callback, a busy face with no busyLabel and the withheld token', () => {
    const callbacks = { onArm() {}, onDisarm() {}, onConfirm() {} };
    for (const key of ['idleLabel', 'armedLabel']) {
      refused(
        'ArmedDangerButton',
        { ...DELETE, ...callbacks, [key]: '' },
        `ArmedDangerButton requires a non-empty "${key}"`
      );
    }
    for (const key of Object.keys(callbacks)) {
      refused(
        'ArmedDangerButton',
        { ...DELETE, ...callbacks, [key]: undefined },
        `ArmedDangerButton requires a non-empty "${key}"`
      );
    }
    refused(
      'ArmedDangerButton',
      { ...DELETE, ...callbacks, busy: true },
      'ArmedDangerButton requires a non-empty "busyLabel" when "busy" is truthy'
    );
    refused(
      'ArmedDangerButton',
      { ...DELETE, ...callbacks, token: 'delete:a1' },
      '"token" is not a prop of ArmedDangerButton'
    );
    refused(
      'ArmedDangerButton',
      { ...DELETE, ...callbacks, idleAriaLabel: 'Remove it' },
      `"idleAriaLabel" must contain the text of "idleLabel" (${JSON.stringify(DELETE.idleLabel)} is not in "Remove it")`
    );
    refused(
      'ArmedDangerButton',
      { ...DELETE, ...callbacks, armedAriaLabel: 'Sure?' },
      `"armedAriaLabel" must contain the text of "armedLabel" (${JSON.stringify(DELETE.armedLabel)} is not in "Sure?")`
    );
    refused(
      'ArmedDangerButton',
      { ...DELETE, ...callbacks, showTitle: false },
      '"showTitle" is not a prop of ArmedDangerButton'
    );
  });

  for (const armed of ['true', 'false', 1, null]) {
    it(`reads armed ${JSON.stringify(armed)} as idle, so a press arms and never confirms`, () => {
      const { calls, button } = mountDelete({ armed });
      assert.equal(button().dataset.armed, 'false');
      assert.equal(button().getAttribute('aria-label'), DELETE.idleAriaLabel);
      button().click();
      assert.deepEqual(calls.arm.calls, [[]]);
      assert.deepEqual(calls.confirm.calls, [], 'no delete is confirmed on the first press');
    });
  }

  it('titles each face with its consequence, or its visible words where it has none', async () => {
    const { handle, given, button } = mountDelete();
    assert.equal(button().title, DELETE.idleAriaLabel);
    handle.update({ ...given, idleAriaLabel: undefined });
    await settle();
    assert.equal(button().title, DELETE.idleLabel);
    assert.equal(button().getAttribute('aria-label'), null, 'the visible words are the name');
    handle.update({ ...given, idleAriaLabel: undefined, armed: true, armedAriaLabel: undefined });
    await settle();
    assert.equal(button().title, DELETE.armedLabel);
  });

  it('marks the busy face data-busy and never armed', async () => {
    const { handle, given, button } = mountDelete();
    assert.equal(button().dataset.busy, 'false');
    handle.update({ ...given, armed: true, busy: true, busyLabel: 'Deleting' });
    await settle();
    assert.equal(button().dataset.busy, 'true');
    assert.ok(!button().classList.contains('is-armed'));
  });

  it('stops an armed Escape at the button, and lets an idle one reach a listener above', async () => {
    const { target, handle, given, button } = mountDelete();
    const heard = [];
    target.parentElement.addEventListener('keydown', (event) => {
      heard.push(event.key);
    });
    press(button(), 'Escape');
    assert.deepEqual(heard, ['Escape'], 'an idle Escape bubbles');
    handle.update({ ...given, armed: true });
    await settle();
    press(button(), 'Escape');
    assert.deepEqual(heard, ['Escape'], 'an armed Escape stops at the button');
  });
});

const ENTRIES = Object.freeze([
  {
    key: 'r1',
    text: 'Forged an iron ingot',
    when: 'Day 3',
    props: { 'data-run': 'r1', onclick: 'alert(1)', 'data-action': 'close', 'data-n': { a: 1 } },
    outcome: {
      icon: 'fa-check',
      label: 'Success',
      tone: 'success',
      props: { 'data-x': '1', 'data-tooltip': 'Tip', class: 'x' },
    },
  },
  { key: 'r2', text: 'Brewed a tonic', when: 'Day 4', tone: 'danger' },
]);

describe('the published LogList', () => {
  function mountLog(props = {}) {
    const open = recorder();
    const target = fabricateTarget(targets);
    const given = { ariaLabel: 'Finished runs', entries: ENTRIES, onOpen: open.record, ...props };
    const handle = ui().mount('LogList', { target, props: given });
    return {
      target,
      handle,
      given,
      open,
      controls: () => [...target.querySelectorAll('[role="button"]')],
    };
  }

  it('names the list, draws each entry, and writes only the data hooks of its props', () => {
    const { target, controls } = mountLog();
    const list = target.querySelector('[role="list"]');
    assert.equal(list.getAttribute('aria-label'), 'Finished runs');
    assert.equal(target.querySelectorAll('[role="listitem"]').length, ENTRIES.length);
    assert.equal(controls()[0].getAttribute('data-run'), ENTRIES[0].props['data-run']);
    const outcome = controls()[0].querySelector(':scope .fab-log-list-outcome');
    assert.equal(outcome.getAttribute('data-x'), ENTRIES[0].outcome.props['data-x']);
    assert.ok(
      !target.querySelector('[onclick], [data-action], [data-n], [data-tooltip], .x'),
      'no other name is written'
    );
    assert.equal(controls().length, ENTRIES.length);
    for (const [index, { text, when }] of ENTRIES.entries()) {
      assert.ok(controls()[index].textContent.includes(text), text);
      assert.ok(controls()[index].textContent.includes(when), when);
    }
    assert.ok(controls()[0].querySelector(':scope .fab-log-list-outcome i.fas.fa-check'));
  });

  for (const icon of ['', '  ', undefined]) {
    it(`draws the outcome chip with no glyph for the icon ${JSON.stringify(icon)}`, () => {
      const outcome = { icon, label: 'Success', tone: 'success' };
      const { controls } = mountLog({ entries: [{ key: 'r1', text: 'Forged', outcome }] });
      const chip = controls()[0].querySelector('.fab-log-list-outcome');
      assert.equal(chip.textContent.trim(), 'Success');
      assert.ok(chip.querySelector('i') === null, 'no glyph is drawn');
    });
  }

  for (const [claim, entries, message] of [
    ['entries that are not an array', { key: 'r1' }, '"entries" must be an array'],
    ['a null entry', [ENTRIES[1], null], '"entries[1]" must be a plain object'],
    ['an entry with no key', [{ text: 'Forged' }], '"entries[0].key" must be a non-empty string'],
    [
      'a key that is a number',
      [{ key: 1, text: 'Forged' }],
      '"entries[0].key" must be a non-empty string',
    ],
    ['an empty key', [{ key: '', text: 'Forged' }], '"entries[0].key" must be a non-empty string'],
    ['a repeated key', [ENTRIES[1], { ...ENTRIES[1] }], '"entries[1].key" repeats "r2"'],
  ]) {
    it(`refuses ${claim} on mount and on update`, () => {
      refused('LogList', { ariaLabel: 'Runs', entries }, message);
      const { handle, given } = mountLog();
      assert.throws(() => handle.update({ ...given, entries }), {
        name: 'TypeError',
        message: REFUSAL + message,
      });
    });
  }

  it('calls onOpen with the entry on a press, Enter and Space, and marks the selected entry pressed', async () => {
    const { handle, given, open, controls } = mountLog();
    controls()[0].click();
    assert.equal(press(controls()[1], 'Enter').defaultPrevented, true);
    press(controls()[1], ' ');
    press(controls()[1], 'Tab');
    assert.deepEqual(
      open.calls.map((args) => [args.length, args[0].key]),
      [
        [1, 'r1'],
        [1, 'r2'],
        [1, 'r2'],
      ]
    );
    assert.deepEqual(open.calls[0][0].props, { 'data-run': ENTRIES[0].props['data-run'] });
    assert.deepEqual(open.calls[0][0].outcome.props, { 'data-x': '1' });
    handle.update({ ...given, selectedKey: 'r2' });
    await settle();
    assert.deepEqual(
      controls().map((control) => control.getAttribute('aria-pressed')),
      ['false', 'true']
    );
  });

  it('draws inert entries with no onOpen, and refuses an empty ariaLabel or no entries', () => {
    const { controls } = mountLog({ onOpen: undefined });
    assert.equal(controls().length, 0);
    refused(
      'LogList',
      { entries: ENTRIES, ariaLabel: '' },
      'LogList requires a non-empty "ariaLabel"'
    );
    refused('LogList', { ariaLabel: 'Runs' }, 'LogList requires a non-empty "entries"');
  });
});

describe('the published LogList actions', () => {
  const HIDE = { id: 'hide', label: 'Hide', icon: 'fas fa-eye-slash', role: 'ghost' };
  const REOPEN = { id: 7, label: 'Reopen', disabled: true, disabledReason: 'Shared run' };

  function mountActions(props = {}) {
    const open = recorder();
    const act = recorder();
    const target = fabricateTarget(targets);
    const given = {
      ariaLabel: 'Finished runs',
      entries: [ENTRIES[0], { ...ENTRIES[1], actions: [REOPEN], sub: 'Aldric', chips: [] }],
      idStem: 'runs',
      rowActions: [HIDE],
      onOpen: open.record,
      onRowAction: act.record,
      ...props,
    };
    const handle = ui().mount('LogList', { target, props: given });
    return { target, handle, given, open, act };
  }

  it('names each action by its label, calls onRowAction with the key and id, and never opens', () => {
    const { target, open, act } = mountActions();
    const hide = target.querySelector('#runs-r1-hide');
    const reopen = target.querySelector('#runs-r2-7');
    assert.equal(hide.getAttribute('aria-label'), HIDE.label);
    assert.ok(!target.querySelector('#runs-r2-hide'), "the entry's own actions win");
    hide.click();
    reopen.click();
    assert.deepEqual(act.calls, [['r1', 'hide']], 'an unavailable action calls nothing');
    assert.equal(reopen.getAttribute('aria-disabled'), 'true');
    assert.deepEqual(open.calls, [], 'a press never opens the entry');
  });

  it('passes an entry’s hidden, tag, struck and spoken chips and details through the seam', () => {
    const detail = { ...ENTRIES[1], hidden: true, tag: { label: 'Group', title: 'Shared' } };
    const { target } = mountActions({
      entries: [
        { ...ENTRIES[0], chips: [{ label: 'Sword', struck: true, struckLabel: 'declined' }] },
        { ...detail, details: [{ label: 'Cost', chips: [{ label: '2 days' }] }] },
      ],
    });
    const [first, second] = target.querySelectorAll('.fab-log-list-entry');
    assert.equal(
      first.querySelector(':scope .fab-log-list-chips .manager-chip.is-struck').textContent.trim(),
      'Sword, declined'
    );
    assert.ok(second.classList.contains('is-hidden'));
    assert.equal(second.querySelector('.fab-log-list-tag').getAttribute('title'), 'Shared');
    assert.ok(second.querySelector(':scope .fab-log-list-detail .fab-kicker'));
  });

  it('draws the divided form through the seam, and the cards for any other layout', async () => {
    const { target, handle, given } = mountActions({ layout: 'divided' });
    const list = () => target.querySelector('.fab-log-list');
    assert.ok(list().classList.contains('is-divided'));
    assert.ok(target.querySelector('#runs-r1-hide'), 'the row actions are kept');
    handle.update({ ...given, layout: 'rows' });
    await settle();
    assert.ok(!list().classList.contains('is-divided'), 'an unknown layout draws the cards');
  });

  it('draws no action for an entry whose actions are empty, and refuses a non-function callback', () => {
    const { target } = mountActions({ rowActions: [], onRowAction: undefined });
    assert.equal(target.querySelectorAll('#runs-r1-hide').length, 0);
    refused(
      'LogList',
      { ariaLabel: 'Runs', entries: ENTRIES, onRowAction: 'x' },
      '"onRowAction" must be a function'
    );
  });
});

describe('the published WorldClockChip and FilterBar', () => {
  it('draws the clock label and value, and its warning tone only for warning', async () => {
    const target = fabricateTarget(targets);
    const given = { label: 'World time', value: 'Day 3, 14:00' };
    const handle = ui().mount('WorldClockChip', { target, props: given });
    const line = () => target.querySelector('.fab-world-clock-line');
    assert.equal(target.querySelector('.fab-world-clock-value').textContent, given.value);
    assert.ok(!line().classList.contains('is-warning'));
    handle.update({ ...given, tone: 'warning' });
    await settle();
    assert.ok(line().classList.contains('is-warning'));
    handle.update({ ...given, tone: 'danger' });
    await settle();
    assert.ok(!line().classList.contains('is-warning'), 'any other tone reads as info');
    refused('WorldClockChip', { label: '' }, 'WorldClockChip requires a non-empty "label"');
  });

  it('draws the icon it is given, and no value for an empty one', () => {
    const target = fabricateTarget(targets);
    ui().mount('WorldClockChip', {
      target,
      props: { label: 'World time', value: '', icon: 'fas fa-moon' },
    });
    assert.ok(target.querySelector(':scope .fab-world-clock-chip i.fa-moon'));
    assert.ok(target.querySelector('.fab-world-clock-value') === null, 'no value is drawn');
  });

  it('draws a named region holding the companion slot, and refuses no name', () => {
    const target = fabricateTarget(targets);
    const handle = ui().mount('FilterBar', {
      target,
      props: { ariaLabel: 'Filter runs', children: true, 'data-bar': 'runs' },
    });
    const bar = target.querySelector('section.fabricate-filter-bar');
    assert.equal(bar.getAttribute('aria-label'), 'Filter runs');
    assert.equal(bar.dataset.bar, 'runs');
    const slot = handle.slot('children');
    slot.append(document.createElement('input'));
    assert.ok(bar.contains(slot.querySelector('input')));
    refused('FilterBar', { ariaLabel: '' }, 'FilterBar requires a non-empty "ariaLabel"');
  });
});

describe('the published ListState', () => {
  function mountState(props) {
    const retry = recorder();
    const target = fabricateTarget(targets);
    const given = { children: true, onRetry: retry.record, ...props };
    const handle = ui().mount('ListState', { target, props: given });
    return { target, handle, given, retry };
  }

  it('draws loading over error and the body, with its status line and the skeleton rows', () => {
    const { target } = mountState({ loading: true, loadingLabel: 'Loading runs', error: 'Failed' });
    const region = target.querySelector('[aria-busy="true"]');
    assert.equal(region.querySelector('[role="status"]').textContent, 'Loading runs');
    assert.equal(region.querySelectorAll('.fabricate-list-state-row').length, 3);
    assert.ok(!target.querySelector('.fab-notice'), 'loading masks the error');
  });

  it('calls onRetry with no argument from the error notice’s Try again action', () => {
    const { target, retry } = mountState({ error: 'Runs failed to load', retryLabel: 'Try again' });
    const action = target.querySelector(':scope .fab-notice button');
    assert.equal(action.textContent.trim(), 'Try again');
    action.click();
    action.click();
    assert.deepEqual(retry.calls, [[], []]);
  });

  it('draws no action without retryLabel, and renders the slot once neither form holds', async () => {
    const { target, handle, given } = mountState({ error: 'Runs failed to load' });
    assert.ok(target.querySelector('.fab-notice'));
    assert.ok(!target.querySelector(':scope .fab-notice button'));
    handle.update({ ...given, error: '' });
    await settle();
    handle.slot('children').append(document.createElement('ul'));
    assert.ok(target.querySelector('ul'), 'the ready body is the companion’s slot');
  });

  it('refuses loading with no loadingLabel and a retryLabel with no onRetry', () => {
    refused(
      'ListState',
      { loading: true },
      'ListState requires a non-empty "loadingLabel" when "loading" is truthy'
    );
    refused(
      'ListState',
      { error: 'Failed', retryLabel: 'Try again' },
      'ListState requires a non-empty "onRetry" when "retryLabel" is truthy'
    );
    refused(
      'ListState',
      { loading: true, loadingLabel: ' '.repeat(3) },
      'ListState requires a non-blank string "loadingLabel"'
    );
    refused(
      'ListState',
      { error: 'Failed', retryLabel: ' ', onRetry() {} },
      'ListState requires a non-blank string "retryLabel"'
    );
  });

  for (const loading of ['true', 'false', 1, null]) {
    it(`reads loading ${JSON.stringify(loading)} as not loading, and draws the body`, () => {
      const { target } = mountState({ loading, loadingLabel: 'Loading runs' });
      assert.ok(target.querySelector('[aria-busy]') === null, 'no loading region');
      assert.ok(target.querySelector('[role="status"]') === null, 'no status line');
    });
  }
});

describe('the published RadioCardGroup legend and hint', () => {
  it('marks the legend visible only under legendVisible, and draws the hint as a note under it', async () => {
    const target = fabricateTarget(targets);
    const given = { options: [{ value: 'a', label: 'Arcana' }], legend: 'Skill', onChange() {} };
    const handle = ui().mount('RadioCardGroup', { target, props: given });
    const group = () => target.querySelector('fieldset');
    assert.ok(!group().classList.contains('is-legend-visible'));
    assert.ok(!group().querySelector('[role="note"]'), 'no hint draws no note');
    const next = { ...given, legendVisible: true, hint: 'Pick one the player has' };
    handle.update(next);
    await settle();
    assert.ok(group().classList.contains('is-legend-visible'));
    assert.equal(group().querySelector('legend').textContent, next.legend);
    const note = group().querySelector(':scope > legend + [role="note"]');
    assert.equal(note.textContent.trim(), next.hint);
    assert.ok(note.id, 'the note has an id');
    assert.equal(group().getAttribute('aria-describedby').split(' ', 1)[0], note.id);
  });

  it('describes the group by its hint first, then its count note', () => {
    const target = fabricateTarget(targets);
    const props = {
      options: [{ value: 'a', label: 'Arcana' }],
      legend: 'Skill',
      onChange() {},
      hint: 'Pick one the player has',
      multiple: true,
      value: [],
      max: 1,
      countTemplate: '{picked}/{max}',
    };
    ui().mount('RadioCardGroup', { target, props });
    const group = target.querySelector('fieldset');
    const ids = [
      group.querySelector('[role="note"]'),
      group.querySelector('[data-radio-card-count]'),
    ];
    assert.equal(group.getAttribute('aria-describedby'), ids.map(({ id }) => id).join(' '));
  });

  for (const legendVisible of ['true', 'false', 1, null]) {
    it(`keeps the legend hidden for legendVisible ${JSON.stringify(legendVisible)}`, () => {
      const target = fabricateTarget(targets);
      const props = { options: [{ value: 'a', label: 'Arcana' }], legend: 'Skill', onChange() {} };
      ui().mount('RadioCardGroup', { target, props: { ...props, legendVisible } });
      assert.ok(!target.querySelector('fieldset').classList.contains('is-legend-visible'));
    });
  }
});

describe('the list leaves in a companion’s own shell', () => {
  for (const [name, props] of [
    ['ArmedDangerButton', { ...DELETE, onArm() {}, onDisarm() {}, onConfirm() {} }],
    ['LogList', { ariaLabel: 'Finished runs', entries: ENTRIES }],
    ['WorldClockChip', { label: 'World time' }],
    ['FilterBar', { ariaLabel: 'Filter runs' }],
  ]) {
    it(`draws ${name} under the standalone style root`, () => {
      const target = companionTarget(targets);
      const handle = ui().mount(name, { target, props });
      assert.ok(standaloneRootIn(target).firstElementChild, `${name} draws in the root`);
      handle.destroy();
      assert.equal(target.childNodes.length, 0);
    });
  }

  it('draws ListState directly in the target, writing no standalone style root, as Notice does', () => {
    const target = companionTarget(targets);
    const handle = ui().mount('ListState', {
      target,
      props: { loading: true, loadingLabel: 'Loading runs' },
    });
    assert.ok(target.firstElementChild.classList.contains('fabricate-list-state'));
    assert.ok(!target.querySelector('.fabricate-standalone-root'), 'no style root');
    handle.destroy();
    assert.equal(target.childNodes.length, 0);
  });
});
