/**
 * The published `DurationField` on Fabricate's real Svelte runtime, through a fresh seam
 * registered with the adapter's own table, with the module sheet loaded: the names `ariaLabel`
 * and `unitLabels` give its group, steppers, trigger and panel, the value each step reports and
 * the key outside `units` it hands back, the popover form's panel drawn on the standalone layer,
 * every refusal the entry adds, and both forms drawn and styled in a companion's own shell, with
 * no Fabricate root above them.
 * Limit: happy-dom computes no accessible name and lays out nothing, so
 * `published-standalone-root-rendered-duration-field.test.js` measures both forms in Chromium.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { readStylesheet } from '../../scripts/lib/stylesheetSource.js';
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
const NAME = 'DurationField';
const LAYER = '.fabricate.fabricate-standalone-overlay';
const PANEL = '.fabricate-popover';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-duration-field-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let targets;
let handles;
let stopRecording;
let sheet;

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
  sheet = document.createElement('style');
  sheet.textContent = readStylesheet();
  document.head.append(sheet);
  stopRecording = recordEscapes((error) => {
    escaped.push(error);
  });
});

after(() => {
  stopRecording();
  sheet.remove();
  return harness.teardown();
});

beforeEach(() => {
  reports = [];
  escaped = [];
  targets = [];
  handles = [];
});

afterEach(async () => {
  for (const handle of handles) handle.destroy();
  for (const shell of targets) shell.remove();
  await settle();
  assert.ok(document.querySelector(PANEL) === null, 'no panel outlives its mount');
  assert.ok(document.querySelector(LAYER) === null, 'no standalone layer outlives its panel');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
  assert.deepEqual(reports, [], 'no fault was reported');
});

/** The props of a field over two units, with `overrides` over them. */
const base = (overrides = {}) => ({
  value: { days: 2, hours: 4 },
  ariaLabel: 'Brewing time',
  onChange() {},
  ...overrides,
});

/** A field mounted with `props` over the base into `target`, writing each value back by `update`. */
function mountField(props = {}, target = fabricateTarget(targets, 'fabricate fabricate-app')) {
  const change = recorder();
  let current;
  const onChange = (next) => {
    change.record(next);
    current = { ...current, value: next };
    handle.update(current);
  };
  current = base({ ...props, onChange });
  const handle = ui().mount(NAME, { target, props: current });
  handles.push(handle);
  flushSync();
  return { target, handle, calls: change.calls };
}

const unit = (scope, name) => scope.querySelector(`[data-recipe-duration-unit="${name}"]`);
const stepper = (scope, name, edge) => unit(scope, name).querySelector(`[data-stepper-${edge}]`);

/** Past the microtask focus moves on and one animation frame. */
const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

describe('the published DurationField names', () => {
  it('names the inline group by ariaLabel and each stepper by its unit’s word', async () => {
    const props = base({ unitLabels: { days: 'Suns' } });
    const word = props.unitLabels.days;
    const { target } = mountField(props);
    await settle();
    const group = target.querySelector('[role="group"]');
    assert.equal(group.getAttribute('aria-label'), props.ariaLabel);
    const input = stepper(target, 'days', 'input');
    assert.equal(input.getAttribute('aria-label'), word, 'the caller’s word');
    for (const edge of ['increment', 'decrement']) {
      assert.ok(
        stepper(target, 'days', edge).getAttribute('aria-label').endsWith(` ${word}`),
        `the ${edge} button ends in the caller’s word`
      );
    }
    assert.equal(
      unit(target, 'days').querySelector('.manager-recipe-duration-column-label').textContent,
      word
    );
    assert.ok(stepper(target, 'hours', 'input').getAttribute('aria-label').length > 0);
  });

  it('names the trigger by ariaLabel and its summary, and the panel by ariaLabel', async () => {
    const props = { layout: 'popover', value: { hours: 6 }, ariaLabel: 'Open for' };
    const { target } = mountField(props);
    await settle();
    const trigger = target.querySelector('[data-recipe-duration-trigger]');
    assert.ok(trigger.getAttribute('aria-label').startsWith(`${props.ariaLabel}: `));
    assert.equal(trigger.getAttribute('aria-haspopup'), 'dialog');
    trigger.click();
    flushSync();
    await frame();
    await settle();
    const panel = document.querySelector(PANEL);
    assert.equal(panel.getAttribute('aria-label'), props.ariaLabel);
    assert.equal(panel.getAttribute('role'), 'dialog');
  });
});

describe('the published DurationField value', () => {
  it('reports the whole next value on each step, and null once every unit counts zero', async () => {
    const { target, calls } = mountField({ value: { hours: 1 } });
    await settle();
    stepper(target, 'hours', 'increment').click();
    await settle();
    assert.deepEqual(calls.at(-1), [{ hours: 2, minutes: 0, days: 0, months: 0, years: 0 }]);
    stepper(target, 'hours', 'decrement').click();
    await settle();
    stepper(target, 'hours', 'decrement').click();
    await settle();
    assert.deepEqual(calls.at(-1), [null]);
  });

  it('hands a key outside units back unchanged, and round-trips weeks', async () => {
    const { target, calls } = mountField({
      value: { years: 3, weeks: 1 },
      units: ['weeks', 'days'],
      ariaLabel: 'Deadline',
    });
    await settle();
    assert.deepEqual(
      [...target.querySelectorAll('[data-recipe-duration-unit]')].map(
        (column) => column.dataset.recipeDurationUnit
      ),
      ['weeks', 'days']
    );
    stepper(target, 'weeks', 'increment').click();
    await settle();
    assert.deepEqual(calls.at(-1), [{ years: 3, weeks: 2, days: 0 }]);
  });

  it('draws summary on the trigger and the compact reading while a unit counts', async () => {
    const summary = '2 suns, 4 bells';
    const inline = mountField({ summary });
    const popover = mountField({ summary, layout: 'popover' });
    await settle();
    assert.equal(inline.target.querySelector('[data-recipe-duration-label]').textContent, summary);
    const trigger = popover.target.querySelector('[data-recipe-duration-trigger]');
    assert.equal(trigger.textContent.trim(), summary);
    assert.ok(trigger.getAttribute('aria-label').endsWith(`: ${summary}`));
    assert.ok(trigger.getAttribute('title').startsWith(summary));
  });

  it('reads emptyLabel, not summary, while every unit counts zero', async () => {
    const props = { value: null, summary: '2 suns', emptyLabel: 'No deadline' };
    const { target } = mountField({ ...props, layout: 'popover' });
    await settle();
    const trigger = target.querySelector('[data-recipe-duration-trigger]');
    assert.equal(trigger.textContent.trim(), props.emptyLabel);
  });

  it('keeps a key outside the duration units when every unit steps to zero', async () => {
    const { target, calls } = mountField({ value: { hours: 1, seconds: 30 } });
    await settle();
    stepper(target, 'hours', 'decrement').click();
    await settle();
    assert.deepEqual(calls.at(-1), [
      { hours: 0, seconds: 30, minutes: 0, days: 0, months: 0, years: 0 },
    ]);
  });

  it('clears the drawn units on a right-click and keeps every other key', async () => {
    const { target, calls } = mountField({
      layout: 'popover',
      value: { hours: 6, weeks: 2, note: 'x' },
      units: ['days', 'hours'],
    });
    await settle();
    const trigger = target.querySelector('[data-recipe-duration-trigger]');
    trigger.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await settle();
    assert.deepEqual(calls.at(-1), [{ hours: 0, weeks: 2, note: 'x', days: 0 }]);
  });

  it('calls nothing on mount, update or destroy', async () => {
    const { handle, calls } = mountField();
    await settle();
    handle.update(base({ value: { days: 5 } }));
    await settle();
    assert.deepEqual(calls, []);
  });
});

describe('what the published DurationField refuses', () => {
  /** The refusal `mount` throws for `props` over the base, with nothing rendered. */
  function assertRefused(props, tail) {
    const target = fabricateTarget(targets);
    assert.throws(() => ui().mount(NAME, { target, props: base(props) }), {
      name: 'TypeError',
      message: REFUSAL + tail,
    });
    assert.equal(target.childNodes.length, 0, 'nothing is rendered');
  }

  for (const [claim, props, tail] of [
    ['an absent ariaLabel', { ariaLabel: undefined }, `${NAME} requires a non-empty "ariaLabel"`],
    ['an empty ariaLabel', { ariaLabel: '' }, `${NAME} requires a non-empty "ariaLabel"`],
    ['an absent onChange', { onChange: undefined }, `${NAME} requires a non-empty "onChange"`],
    ['a string for onChange', { onChange: 'change' }, '"onChange" must be a function'],
  ]) {
    it(`refuses ${claim} on mount`, () => {
      assertRefused(props, tail);
    });
  }

  for (const key of ['class', 'data-x', 'aria-label', 'timeRequirement']) {
    it(`refuses ${key}, which it does not publish`, () => {
      assertRefused({ [key]: 'x' }, `"${key}" is not a prop of ${NAME}`);
    });
  }
});

describe('the published DurationField in a companion’s own shell', () => {
  it('draws the inline form inside one standalone style root, styled by the module sheet', async () => {
    const target = companionTarget(targets);
    const { calls } = mountField({}, target);
    await settle();
    const field = standaloneRootIn(target).firstElementChild;
    assert.ok(field.classList.contains('fabricate-duration-field'));
    assert.ok(target.closest('.fabricate-manager') === null, 'no manager root above it');
    const columns = field.querySelector('.manager-recipe-duration-columns');
    assert.equal(getComputedStyle(columns).display, 'grid', 'the columns are the field’s own grid');
    assert.equal(getComputedStyle(field).display, 'flex');
    const card = unit(field, 'days');
    assert.equal(getComputedStyle(card).borderTopStyle, 'solid', 'each unit is a card');
    stepper(field, 'days', 'increment').click();
    await settle();
    assert.deepEqual(calls.at(-1), [{ days: 3, hours: 4, minutes: 0, months: 0, years: 0 }]);
  });

  it('opens the popover form’s panel on the standalone layer, and destroy leaves the shell empty', async () => {
    const target = companionTarget(targets);
    const { handle } = mountField({ layout: 'popover', value: { hours: 6 } }, target);
    await settle();
    const trigger = standaloneRootIn(target).querySelector('[data-recipe-duration-trigger]');
    // happy-dom applies no component's scoped CSS, so the 34px the action density draws is
    // measured in Chromium by the rendered standalone suite; here the density is the chip's own.
    assert.ok(trigger.classList.contains('is-action'), 'the chip at its action density');
    assert.ok(trigger.classList.contains('is-truncated'), 'the chip truncates its words');
    trigger.click();
    flushSync();
    await frame();
    await settle();
    const panel = document.querySelector(`${LAYER} ${PANEL} [data-recipe-duration-panel]`);
    assert.ok(panel, 'the panel is on the standalone layer');
    assert.equal(
      getComputedStyle(panel.querySelector('.manager-recipe-duration-columns')).display,
      'grid'
    );
    handle.destroy();
    handles = handles.filter((held) => held !== handle);
    await settle();
    assert.equal(target.childNodes.length, 0);
  });
});
