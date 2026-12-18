/**
 * The duration field on the manager tree, mounted with the app localizer: both forms draw one
 * vertical stepper per unit drawn, every step reports the whole next value, a value whose every
 * unit counts zero reports `null`, a `units` subset draws only its units and hands a key outside
 * them back unchanged, `weeks` round-trips where a caller names it, and the popover form's
 * keyboard paths are the shared popover's: focus enters the panel, Tab and Shift+Tab wrap inside
 * it, and Escape closes it with focus back on the trigger.
 * Limit: happy-dom lays nothing out, so no clause here reads a placement;
 * `overlay-portal-host-position.test.js` reads the panel at its trigger in Chromium.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
} from './manager-mounted-shared.js';

const FIELD = 'src/ui/svelte/components/DurationField.svelte';
const RECIPE = 'FABRICATE.Admin.Manager.Recipe';
const CORE_UNITS = Object.freeze(['years', 'months', 'days', 'hours', 'minutes']);

let DurationField;
let mounted;
let target;
let restoreI18n;

async function settle() {
  for (let index = 0; index < 4; index += 1) await Promise.resolve();
  await tick();
  flushSync();
}

/** Past the microtask focus moves on and one animation frame, where focus returns. */
async function frame() {
  await new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
  await settle();
}

/** The field over `props`, writing each reported value back as a caller does. */
async function mountField(props = {}) {
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.append(target);
  const reported = [];
  const live = new SvelteMap([['value', props.value ?? null]]);
  mounted = mount(DurationField, {
    target,
    context: managerLocalizer(),
    props: {
      ...props,
      get value() {
        return live.get('value');
      },
      onChange: (next) => {
        reported.push(next === null ? null : structuredClone(next));
        live.set('value', next);
      },
    },
  });
  await settle();
  return { reported, value: () => live.get('value') };
}

const $ = (selector) => document.querySelector(selector);
const drawnUnits = (scope = target) =>
  [...scope.querySelectorAll('[data-recipe-duration-unit]')].map(
    (column) => column.dataset.recipeDurationUnit
  );
const stepper = (unit, edge, scope = document) =>
  scope.querySelector(`[data-recipe-duration-unit="${unit}"] [data-stepper-${edge}]`);

async function press(element, what) {
  assert.ok(Boolean(element), `${what} did not render`);
  element.click();
  await settle();
}

/** A cancelable keydown of `key` on `element`, as the browser dispatches it. */
function key(element, name, init = {}) {
  const event = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    composed: true,
    ...init,
  });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

before(async () => {
  DurationField = await managerComponent(FIELD);
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
afterEach(async () => {
  if (mounted) unmount(mounted);
  mounted = null;
  target?.remove();
  await settle();
  assert.equal($('.fabricate-popover'), null, 'no panel outlives its field');
});
after(() => {
  restoreI18n();
  disposeManagerSuite();
});

describe('the inline duration field', () => {
  it('draws one vertical stepper per core unit, in a group the caller names', async () => {
    await mountField({ value: { days: 2, hours: 4 }, ariaLabel: 'Brewing time' });
    const group = $('[data-recipe-duration-steppers]');
    assert.equal(group.getAttribute('role'), 'group');
    assert.equal(group.getAttribute('aria-label'), 'Brewing time');
    assert.deepEqual(drawnUnits(), CORE_UNITS, 'weeks is left out unless a caller names it');
    for (const column of target.querySelectorAll('.fab-stepper')) {
      assert.ok(column.classList.contains('is-vertical'), 'each stepper stands vertical');
    }
    assert.equal(stepper('days', 'input', target).value, '2');
    assert.ok(group.closest('.fabricate-duration-field'), 'the family root');
  });

  it('reports the whole next value on a step, appending the units a value lacks in ascending order', async () => {
    const { reported } = await mountField({ value: null, ariaLabel: 'Brewing time' });
    await press(stepper('hours', 'increment'), 'the hours increment');
    assert.deepEqual(reported, [{ minutes: 0, hours: 1, days: 0, months: 0, years: 0 }]);
    assert.deepEqual(Object.keys(reported[0]), ['minutes', 'hours', 'days', 'months', 'years']);
  });

  it('reports null once every unit counts zero', async () => {
    const { reported } = await mountField({ value: { hours: 1 }, ariaLabel: 'Brewing time' });
    await press(stepper('hours', 'decrement'), 'the hours decrement');
    assert.deepEqual(reported, [null]);
  });

  it('draws only a units subset, in descending order, and hands a key outside it back unchanged', async () => {
    const value = { years: 2, days: 3 };
    const { reported } = await mountField({
      value,
      units: ['hours', 'days', 'bogus'],
      ariaLabel: 'Delay',
    });
    assert.deepEqual(drawnUnits(), ['days', 'hours'], 'an unknown name is dropped');
    await press(stepper('days', 'decrement'), 'the days decrement');
    await press(stepper('days', 'decrement'), 'the days decrement');
    await press(stepper('days', 'decrement'), 'the days decrement');
    assert.deepEqual(reported.at(-1), { years: 2, days: 0, hours: 0 }, 'years keeps its count');
    assert.notEqual(reported.at(-1), null, 'a non-zero key outside the units keeps the value');
  });

  it('round-trips weeks where the caller names it, and never converts it', async () => {
    const { reported } = await mountField({
      value: { weeks: 1, days: 3 },
      units: ['months', 'weeks', 'days', 'hours'],
      unitLabels: { weeks: 'Tendays' },
      ariaLabel: 'Deadline',
    });
    assert.deepEqual(drawnUnits(), ['months', 'weeks', 'days', 'hours']);
    assert.equal(
      $('[data-recipe-duration-unit="weeks"] .manager-recipe-duration-column-label').textContent,
      'Tendays',
      'the caller’s word for the unit'
    );
    await press(stepper('weeks', 'increment'), 'the weeks increment');
    assert.deepEqual(reported.at(-1), { weeks: 2, days: 3, hours: 0, months: 0 });
    await press(stepper('days', 'increment'), 'the days increment');
    assert.deepEqual(reported.at(-1), { weeks: 2, days: 4, hours: 0, months: 0 });
  });

  it('draws the compact reading only beside showLabel, and the caller’s emptyLabel while empty', async () => {
    await mountField({ value: null, emptyLabel: 'No deadline', ariaLabel: 'Deadline' });
    assert.equal($('[data-recipe-duration-label]').textContent.trim(), 'No deadline');
    unmount(mounted);
    target.remove();
    await mountField({ value: { hours: 2 }, showLabel: false, ariaLabel: 'Deadline' });
    assert.equal($('[data-recipe-duration-label]'), null);
  });

  it('disables every stepper while disabled', async () => {
    await mountField({ value: { hours: 2 }, disabled: true, ariaLabel: 'Deadline' });
    for (const button of target.querySelectorAll(':scope [data-recipe-duration-unit] button')) {
      assert.equal(button.disabled, true);
    }
  });
});

describe('the popover duration field', () => {
  const trigger = () => $('[data-recipe-duration-trigger]');
  const panel = () => $('.fabricate-popover');

  async function open(props = {}) {
    const field = await mountField({
      value: { hours: 6 },
      layout: 'popover',
      ariaLabel: 'Open for',
      ...props,
    });
    await press(trigger(), 'the trigger');
    await frame();
    return field;
  }

  it('draws a chip trigger that names the field and its summary, and opens a dialog panel', async () => {
    await mountField({ value: { hours: 6 }, layout: 'popover', ariaLabel: 'Open for' });
    const chip = trigger();
    assert.equal(chip.localName, 'button');
    assert.equal(chip.getAttribute('type'), 'button');
    assert.equal(chip.getAttribute('aria-haspopup'), 'dialog');
    assert.equal(chip.getAttribute('aria-expanded'), 'false');
    assert.ok(chip.getAttribute('aria-label').startsWith('Open for: '), 'the field’s name leads');
    assert.ok(chip.closest('.fabricate-duration-field.is-popover'));
    assert.equal(panel(), null, 'closed until pressed');
    await press(chip, 'the trigger');
    await frame();
    assert.equal(chip.getAttribute('aria-expanded'), 'true');
    assert.equal(panel().getAttribute('aria-label'), 'Open for');
    assert.equal(chip.getAttribute('aria-controls'), panel().id);
    assert.deepEqual(drawnUnits(panel()), CORE_UNITS);
  });

  it('moves focus into the panel on open, onto its first control', async () => {
    await open();
    assert.ok(
      document.activeElement === stepper('years', 'increment', panel()),
      'the first unit’s first control'
    );
  });

  it('wraps Tab and Shift+Tab inside the panel', async () => {
    await open();
    const first = stepper('years', 'increment', panel());
    const controls = [...panel().querySelectorAll('button:not(:disabled), input')];
    const last = controls.at(-1);
    last.focus();
    assert.equal(key(last, 'Tab').defaultPrevented, true, 'Tab from the last control is held');
    assert.ok(document.activeElement === first, 'Tab from the last wraps to the first');
    assert.equal(key(first, 'Tab', { shiftKey: true }).defaultPrevented, true);
    assert.ok(document.activeElement === last, 'Shift+Tab from the first wraps to the last');
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    await open();
    const escape = key(document.activeElement, 'Escape');
    assert.equal(escape.defaultPrevented, true, 'the Escape is the panel’s');
    await frame();
    await frame();
    assert.equal(panel(), null, 'the panel closed');
    assert.equal(trigger().getAttribute('aria-expanded'), 'false');
    assert.ok(document.activeElement === trigger(), 'focus is back on the trigger');
  });

  it('closes on an outside press, and toggles closed on a second press of the trigger', async () => {
    await open();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await settle();
    assert.equal(panel(), null, 'an outside press closes it');
    await press(trigger(), 'the trigger');
    await frame();
    assert.ok(panel(), 'opened again');
    await press(trigger(), 'the trigger');
    assert.equal(panel(), null, 'a second press closes it');
  });

  it('reports a step in the panel and clears the whole value on a right-click', async () => {
    const { reported } = await open();
    await press(stepper('hours', 'increment', panel()), 'the hours increment');
    assert.deepEqual(reported.at(-1), { hours: 7, minutes: 0, days: 0, months: 0, years: 0 });
    trigger().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    await settle();
    assert.equal(reported.at(-1), null);
    assert.equal(panel(), null, 'a clear closes the panel');
  });

  it('reads the caller’s emptyLabel, or the localized Add duration, while empty', async () => {
    await mountField({ value: null, layout: 'popover', ariaLabel: 'Open for' });
    assert.equal(trigger().textContent.trim(), rendered(`${RECIPE}.AddDuration`));
    assert.ok(trigger().classList.contains('is-empty'));
    unmount(mounted);
    target.remove();
    await mountField({
      value: null,
      layout: 'popover',
      emptyLabel: 'Never',
      ariaLabel: 'Open for',
    });
    assert.equal(trigger().textContent.trim(), 'Never');
  });

  it('opens nothing while disabled', async () => {
    await mountField({
      value: { hours: 6 },
      layout: 'popover',
      disabled: true,
      ariaLabel: 'Open for',
    });
    assert.equal(trigger().disabled, true);
    await press(trigger(), 'the trigger');
    await frame();
    assert.equal(panel(), null);
  });
});
