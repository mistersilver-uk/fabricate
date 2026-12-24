/**
 * The `validationTarget` of the five published controls that carry it (`Select`, `Stepper`,
 * `DurationField`, `RadioCardGroup`, `SetPicker`), mounted through the shipped seam: each writes
 * `data-validation-target` on its one focusable control, and a companion's own lookup of that
 * attribute lands focus there. A blank value writes nothing.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { focusValidationTarget } from '../../src/ui/svelte/apps/manager/validationFocus.js';
import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  harnessLoaders,
  recordEscapes,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-validation-target-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

const ADDRESS = 'row-address';
const SELECTOR = `[data-validation-target="${ADDRESS}"]`;
const noop = () => {};

let seamParts;
let escaped;
let shells;
let handles;
let stopRecording;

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
  shells = [];
  handles = [];
});

afterEach(() => {
  for (const handle of handles) handle.destroy();
  for (const shell of shells) shell.remove();
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
});

/** `name` mounted with `props` under a Fabricate window; the target the control drew into. */
function mountControl(name, props) {
  const target = fabricateTarget(shells);
  const handle = shippedSeam({ ...seamParts, report: noop }).mount(name, { target, props });
  handles.push(handle);
  flushSync();
  return target;
}

const targetsIn = (target) => [...target.querySelectorAll('[data-validation-target]')];

/** What a companion does: look the address up and focus it; the element focus reached. */
async function focusByAddress(target) {
  const focused = await focusValidationTarget(target, ADDRESS);
  assert.ok(Boolean(focused), 'a focusable control carries the address');
  assert.ok(document.activeElement === focused, 'focus is on that control');
  return focused;
}

const OPTIONS = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
];
const CARDS = ['a', 'b', 'c'].map((value) => ({ value, label: value.toUpperCase() }));

describe('the published Select', () => {
  const props = { options: OPTIONS, ariaLabel: 'Pick', value: 'a', onChange: noop };

  it('stamps its trigger button, which focusValidationTarget focuses', async () => {
    const target = mountControl('Select', { ...props, validationTarget: ADDRESS });
    const focused = await focusByAddress(target);
    assert.equal(focused.localName, 'button');
    assert.equal(focused.getAttribute('role'), 'combobox');
    assert.equal(targetsIn(target).length, 1);
  });

  it('writes nothing for a blank address', () => {
    const target = mountControl('Select', { ...props, validationTarget: '' });
    assert.equal(targetsIn(target).length, 0);
  });
});

describe('the published Stepper', () => {
  const props = {
    value: 2,
    ariaLabel: 'Count',
    decrementLabel: 'Less',
    incrementLabel: 'More',
    onChange: noop,
  };

  it('stamps its input, not an adjunct button', async () => {
    const target = mountControl('Stepper', { ...props, validationTarget: ADDRESS });
    const focused = await focusByAddress(target);
    assert.equal(focused.localName, 'input');
    assert.equal(targetsIn(target).length, 1);
  });

  it('stamps the formatted mode’s input too, and nothing when blank', () => {
    const formatted = {
      ...props,
      format: 'signed',
      min: -3,
      max: 3,
    };
    const target = mountControl('Stepper', { ...formatted, validationTarget: ADDRESS });
    assert.equal(target.querySelector(SELECTOR)?.getAttribute('role'), 'spinbutton');
    assert.equal(targetsIn(mountControl('Stepper', props)).length, 0);
  });
});

describe('the published DurationField', () => {
  const props = { value: { days: 1 }, units: ['days', 'hours'], ariaLabel: 'Time', onChange: noop };

  it('stamps only the first unit input of the inline form', async () => {
    const target = mountControl('DurationField', { ...props, validationTarget: ADDRESS });
    const focused = await focusByAddress(target);
    assert.equal(focused.localName, 'input');
    assert.equal(focused.closest('[data-recipe-duration-unit]').dataset.recipeDurationUnit, 'days');
    assert.equal(targetsIn(target).length, 1);
  });

  it('stamps the trigger of the popover form', async () => {
    const target = mountControl('DurationField', {
      ...props,
      layout: 'popover',
      validationTarget: ADDRESS,
    });
    const focused = await focusByAddress(target);
    assert.ok(focused.hasAttribute('data-recipe-duration-trigger'));
    assert.equal(targetsIn(target).length, 1);
  });

  it('writes nothing for a blank address', () => {
    assert.equal(targetsIn(mountControl('DurationField', props)).length, 0);
  });
});

describe('the published RadioCardGroup', () => {
  const props = { options: CARDS, legend: 'Mode', onChange: noop };
  const carrier = (target) => target.querySelector(SELECTOR);

  it('follows the checked radio, the roving tab stop', async () => {
    const target = mountControl('RadioCardGroup', {
      ...props,
      value: 'b',
      validationTarget: ADDRESS,
    });
    const focused = await focusByAddress(target);
    assert.equal(focused.value, 'b');
    assert.equal(targetsIn(target).length, 1);
  });

  it('takes the first radio when none is checked', async () => {
    const target = mountControl('RadioCardGroup', {
      ...props,
      value: '',
      validationTarget: ADDRESS,
    });
    assert.equal((await focusByAddress(target)).value, 'a');
  });

  it('skips a disabled first radio, and a checked one that is disabled', () => {
    const first = mountControl('RadioCardGroup', {
      ...props,
      value: '',
      disabledOptions: [{ value: 'a', reason: 'Soon' }],
      validationTarget: ADDRESS,
    });
    assert.equal(carrier(first).value, 'b');
    const checked = mountControl('RadioCardGroup', {
      ...props,
      value: 'b',
      disabledOptions: [{ value: 'b', reason: 'Soon' }],
      validationTarget: ADDRESS,
    });
    assert.equal(carrier(checked).value, 'a');
  });

  it('writes nothing when every radio is off, or the address is blank', () => {
    const off = mountControl('RadioCardGroup', {
      ...props,
      disabled: true,
      validationTarget: ADDRESS,
    });
    assert.equal(targetsIn(off).length, 0);
    assert.equal(targetsIn(mountControl('RadioCardGroup', props)).length, 0);
  });

  it('keeps the address off the fieldset root and stamps one first checkbox under multiple', () => {
    const target = mountControl('RadioCardGroup', {
      ...props,
      multiple: true,
      value: ['b'],
      validationTarget: ADDRESS,
    });
    const found = targetsIn(target);
    assert.equal(found.length, 1);
    assert.equal(found[0].localName, 'input');
    assert.equal(found[0].value, 'a');
  });
});

describe('the published SetPicker', () => {
  const props = {
    options: [{ id: 'x', label: 'Ex' }],
    value: [],
    label: 'Realms',
    onChange: noop,
  };

  it('stamps the Add button, which focusValidationTarget focuses', async () => {
    const target = mountControl('SetPicker', { ...props, validationTarget: ADDRESS });
    const focused = await focusByAddress(target);
    assert.equal(focused.localName, 'button');
    assert.equal(targetsIn(target).length, 1);
  });

  it('writes nothing for a blank address', () => {
    assert.equal(targetsIn(mountControl('SetPicker', props)).length, 0);
  });
});
