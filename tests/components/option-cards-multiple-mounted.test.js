/**
 * The published `RadioCardGroup` under `multiple`, on Fabricate's real Svelte runtime through a
 * fresh seam: a `SelectionCheckbox` box per card, a press appending or removing its value, a
 * declined change put back, the cap that disables every unchosen card and leaves a chosen one
 * enabled, a value already over the cap, the count note and cap reason in the group description,
 * a card's own reason winning, and `activation` refused beside it (M23).
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { fill } from '../../src/utils/fillPlaceholders.js';
import { recorder } from '../helpers/publishedComponentFakes.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  harnessLoaders,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const REFUSAL = 'Fabricate | published components: ';
const OPTIONS = Object.freeze([
  { value: 'forage', label: 'Forage', description: 'Gather what grows nearby.' },
  { value: 'hunt', label: 'Hunt' },
  { value: 'mine', label: 'Mine' },
  { value: 'fish', label: 'Fish' },
]);
const COUNT = 'picked {picked} of {max}';
const CAP = 'cap reached';
const OWN = Object.freeze([{ value: 'fish', reason: 'no water' }]);

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-option-cards-multiple-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let escaped;
let targets;
let stopRecording;

const ui = () => shippedSeam({ ...seamParts, report: () => {} });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components, loaders: harnessLoaders(harness) };
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  return harness.teardown();
});

beforeEach(() => {
  escaped = [];
  targets = [];
});

afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

const groupProps = (onChange, overrides = {}) => ({
  options: OPTIONS,
  legend: 'Activities',
  multiple: true,
  max: 2,
  value: ['forage'],
  countTemplate: COUNT,
  capReason: CAP,
  disabledOptions: OWN,
  onChange,
  ...overrides,
});

/** A group mounted under a Fabricate window, recording its `onChange` calls unless `onChange` is given. */
function mountGroup(overrides = {}, onChange = undefined) {
  const change = recorder();
  const target = fabricateTarget(targets);
  const props = groupProps(onChange ?? change.record, overrides);
  const handle = ui().mount('RadioCardGroup', { target, props });
  const box = (value) => target.querySelector(`input[type="checkbox"][value="${value}"]`);
  return {
    target,
    handle,
    props,
    calls: change.calls,
    box,
    boxes: () => [...target.querySelectorAll('input[type="checkbox"]')],
    card: (value) => target.querySelector(`[data-radio-card-option="${value}"]`),
    note: () => target.querySelector('[data-radio-card-count]'),
  };
}

/** A group that accepts each change by passing it back from inside `onChange`. */
function acceptingGroup(overrides = {}) {
  const companion = {};
  const onChange = (value) => {
    companion.handle.update(groupProps(onChange, { ...overrides, value }));
  };
  const mounted = mountGroup(overrides, onChange);
  companion.handle = mounted.handle;
  return mounted;
}

const checkedValues = (boxes) => boxes.filter((node) => node.checked).map((node) => node.value);
const enabledValues = (boxes) => boxes.filter((node) => !node.disabled).map((node) => node.value);

describe('a multiple RadioCardGroup', () => {
  it('draws one checkbox per option and no radio, each named by its label and sharing one name', async () => {
    const { target, handle, boxes } = mountGroup();
    await settle();
    assert.equal(target.querySelectorAll('input[type="radio"]').length, 0);
    assert.deepEqual(
      boxes().map((node) => node.value),
      OPTIONS.map(({ value }) => value)
    );
    assert.deepEqual(checkedValues(boxes()), ['forage']);
    assert.equal(new Set(boxes().map((node) => node.name)).size, 1);
    for (const [index, node] of boxes().entries()) {
      const named = target.querySelector(`[id="${node.getAttribute('aria-labelledby')}"]`);
      assert.equal(named?.textContent, OPTIONS[index].label);
    }
    handle.destroy();
  });

  it('calls onChange with the value appended on a press, and with it removed on a second', async () => {
    const { handle, calls, card } = mountGroup({ value: ['forage', 'hunt'], max: 3 });
    await settle();
    card('mine').click();
    card('hunt').click();
    assert.deepEqual(calls, [[['forage', 'hunt', 'mine']], [['forage']]]);
    handle.destroy();
  });

  it('puts the box back when the companion declines, and draws an accepted change', async () => {
    const declined = mountGroup();
    await settle();
    declined.card('hunt').click();
    assert.deepEqual(declined.calls, [[['forage', 'hunt']]]);
    await settle();
    assert.deepEqual(checkedValues(declined.boxes()), ['forage'], 'the press is put back');
    const accepted = acceptingGroup();
    await settle();
    accepted.card('hunt').click();
    await settle();
    assert.deepEqual(checkedValues(accepted.boxes()), ['forage', 'hunt']);
    assert.ok(accepted.card('hunt').classList.contains('is-active'));
    declined.handle.destroy();
    accepted.handle.destroy();
  });

  it('disables every unchosen card at the cap, leaves the chosen ones enabled, and lifts the cap on a removal', async () => {
    const { handle, boxes, card } = acceptingGroup({ disabledOptions: [] });
    await settle();
    card('hunt').click();
    await settle();
    assert.deepEqual(enabledValues(boxes()), ['forage', 'hunt']);
    assert.ok(card('mine').classList.contains('is-disabled'));
    card('mine').click();
    await settle();
    assert.deepEqual(checkedValues(boxes()), ['forage', 'hunt'], 'a capped card takes no press');
    card('forage').click();
    await settle();
    assert.deepEqual(checkedValues(boxes()), ['hunt']);
    assert.deepEqual(
      enabledValues(boxes()),
      OPTIONS.map(({ value }) => value)
    );
    handle.destroy();
  });

  it('draws a value over the cap as given and disables every further pick', async () => {
    const value = ['forage', 'hunt', 'mine'];
    const { handle, boxes, note } = mountGroup({ value, disabledOptions: [] });
    await settle();
    assert.deepEqual(checkedValues(boxes()), value);
    assert.deepEqual(enabledValues(boxes()), value);
    assert.equal(note().textContent, `${fill(COUNT, { picked: 3, max: 2 })} ${CAP}`);
    handle.destroy();
  });

  it('draws a non-array value as no choice', async () => {
    const { handle, boxes } = mountGroup({ value: 'forage' });
    await settle();
    assert.deepEqual(checkedValues(boxes()), []);
    handle.destroy();
  });

  it('calls nothing for a disabled group', async () => {
    const { handle, calls, boxes, card } = mountGroup({ disabled: true });
    await settle();
    assert.ok(boxes().every((node) => node.matches(':disabled')));
    card('hunt').click();
    assert.deepEqual(calls, []);
    handle.destroy();
  });
});

describe('the group description of a multiple RadioCardGroup', () => {
  const idsOf = (node, name) => (node.getAttribute(name) ?? '').split(' ');

  it('fills the count note, describes the fieldset by it and announces it politely', async () => {
    const { target, handle, note } = mountGroup();
    await settle();
    assert.equal(note().textContent, fill(COUNT, { picked: 1, max: 2 }));
    assert.equal(note().getAttribute('aria-live'), 'polite');
    assert.ok(idsOf(target.querySelector('fieldset'), 'aria-describedby').includes(note().id));
    handle.destroy();
  });

  it('adds the cap reason to the note at the cap, and draws a card’s own reason on that card alone', async () => {
    const { handle, note, card, box } = mountGroup({ value: ['forage', 'hunt'] });
    await settle();
    assert.equal(note().textContent, `${fill(COUNT, { picked: 2, max: 2 })} ${CAP}`);
    const own = card('fish').querySelector('[data-radio-card-reason]');
    assert.equal(own?.textContent, OWN[0].reason, 'the card’s own reason wins');
    assert.ok(idsOf(box('fish'), 'aria-describedby').includes(own.id));
    assert.ok(!card('mine').querySelector('[data-radio-card-reason]'), 'a capped card draws none');
    assert.ok(box('mine').disabled, 'and leaves the tab order');
    handle.destroy();
  });

  it('fills an empty max where no cap is set, and draws no note without a template or reason', async () => {
    const open = mountGroup({ max: undefined });
    const bare = mountGroup({ countTemplate: '', capReason: '' });
    await settle();
    assert.equal(open.note().textContent, fill(COUNT, { picked: 1, max: '' }));
    assert.ok(!bare.note(), 'no note');
    assert.ok(!bare.target.querySelector('fieldset').hasAttribute('aria-describedby'));
    open.handle.destroy();
    bare.handle.destroy();
  });
});

describe('what a multiple RadioCardGroup refuses', () => {
  it('M23: refuses activation beside multiple, on mount and on update, and takes it without', async () => {
    const message = `${REFUSAL}"activation" is refused when "multiple" is true`;
    const target = fabricateTarget(targets);
    assert.throws(
      () =>
        ui().mount('RadioCardGroup', {
          target,
          props: groupProps(() => {}, { activation: 'automatic' }),
        }),
      { name: 'TypeError', message }
    );
    assert.equal(target.childNodes.length, 0, 'nothing is rendered');
    const { handle, props } = mountGroup({
      multiple: false,
      value: 'forage',
      activation: 'manual',
    });
    await settle();
    assert.throws(() => handle.update({ ...props, multiple: true }), { message });
    handle.destroy();
  });
});
