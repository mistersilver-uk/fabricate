/**
 * The published `ArmedDangerButton` as an inline confirm row on Fabricate's real Svelte runtime,
 * through a fresh seam registered with the adapter's own table: its tones and rung, focus on the confirm, the three
 * disarms (Escape, keep, focus leaving), the busy and disabled faces, and the `field` slot, filled
 * with a real `DurationField` whose panel counts as inside the row and whose Escape never disarms.
 * Limit: happy-dom lays nothing out, so `armed-danger-button-row-rendered.test.js` measures the row in
 * Chromium.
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
  fabricateTarget,
  recordEscapes,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const REFUSAL = 'Fabricate | published components: ';
const NAME = 'ArmedDangerButton';
const PANEL = '.fabricate-popover';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-armed-danger-row-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let escaped;
let shells;
let handles;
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
  shells = [];
  handles = [];
});

afterEach(async () => {
  for (const handle of handles) handle.destroy();
  for (const shell of shells) shell.remove();
  await settle();
  assert.ok(!document.querySelector(PANEL), 'no panel outlives its mount');
  assert.deepEqual(escaped, [], 'nothing was thrown past the seam');
  assert.deepEqual(reports, [], 'no fault was reported');
});

const PROPS = Object.freeze({
  armed: true,
  idleLabel: 'Extend…',
  armedLabel: 'Extend',
  armedIcon: 'fas fa-clock',
  consequence: 'Give them more time. Nothing else changes.',
  keepLabel: 'Keep it',
});

/** A row mounted with `props` over `PROPS`, recording both callbacks. */
async function mountRow(props = {}) {
  const confirmed = recorder();
  const disarmed = recorder();
  const target = fabricateTarget(shells, 'fabricate fabricate-app');
  const base = {
    ...PROPS,
    onArm() {},
    onConfirm: confirmed.record,
    onDisarm: disarmed.record,
    ...props,
  };
  const handle = ui().mount(NAME, { target, props: base });
  handles.push(handle);
  flushSync();
  await settle();
  const row = target.querySelector('.fab-armed-row');
  return {
    target,
    handle,
    base,
    row,
    confirm: row?.querySelector('.fabricate-button:not(.is-ghost)'),
    keep: row?.querySelector('.fabricate-button.is-ghost'),
    confirmed: confirmed.calls,
    disarmed: disarmed.calls,
    update: async (next) => {
      handle.update({ ...base, ...next });
      flushSync();
      await settle();
    },
  };
}

/** A cancelable, composed Escape keydown on `element`. */
function escape(element) {
  const event = new document.defaultView.KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    cancelable: true,
    composed: true,
  });
  element.dispatchEvent(event);
  flushSync();
  return event;
}

/** A focusout from `from` towards `to`, as the browser reports a focus move. */
function focusout(from, to = null) {
  from.dispatchEvent(
    new document.defaultView.FocusEvent('focusout', {
      bubbles: true,
      composed: true,
      relatedTarget: to,
    })
  );
  flushSync();
}

/** Past the microtask focus moves on and one animation frame, where focus returns. */
const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

describe('ArmedDangerButton as a confirm row draws its sentence, its keep control and a confirm in the verb’s tone', () => {
  it('draws the sentence, a ghost keep and a danger confirm at the 28 rung by default', async () => {
    const { row, confirm, keep } = await mountRow();
    assert.equal(row.querySelector('.fab-armed-row-consequence').textContent, PROPS.consequence);
    assert.deepEqual(
      [keep.textContent.trim(), confirm.textContent.trim()],
      [PROPS.keepLabel, PROPS.armedLabel]
    );
    assert.ok(confirm.classList.contains('is-danger'), 'danger by default');
    assert.ok(keep.classList.contains('is-ghost'));
    for (const control of [keep, confirm]) assert.ok(control.classList.contains('is-size-28'));
    assert.ok(confirm.querySelector('i.fa-clock'), 'the verb’s glyph');
  });

  it('draws the confirm as a primary Button in the accent tone', async () => {
    const { confirm } = await mountRow({ tone: 'accent' });
    assert.ok(confirm.classList.contains('is-primary'));
    assert.ok(!confirm.classList.contains('is-danger'));
  });

  it('reads any other tone as danger, and draws the 28 rung whatever the size', async () => {
    const { confirm } = await mountRow({ tone: 'loud', size: '38' });
    assert.ok(confirm.classList.contains('is-danger'));
    assert.ok(confirm.classList.contains('is-size-28'));
  });

  it('names the group by its sentence', async () => {
    const { row } = await mountRow();
    const id = row.getAttribute('aria-labelledby');
    assert.equal(row.getAttribute('role'), 'group');
    assert.equal(document.querySelector(`#${id}`).textContent, PROPS.consequence);
  });
});

describe('ArmedDangerButton as a confirm row moves focus to the confirm', () => {
  it('focuses the confirm when it mounts', async () => {
    const { confirm } = await mountRow();
    assert.ok(document.activeElement === confirm, 'the confirm holds focus');
  });

  it('presses the confirm once, and never calls onDisarm', async () => {
    const { confirm, confirmed, disarmed } = await mountRow();
    confirm.click();
    flushSync();
    assert.equal(confirmed.length, 1);
    assert.equal(disarmed.length, 0);
  });
});

describe('ArmedDangerButton as a confirm row disarms on Escape, keep and focus leaving, and no other way', () => {
  it('calls onDisarm once for an Escape, stopped and prevented', async () => {
    const { confirm, disarmed } = await mountRow();
    let reached = false;
    document.body.addEventListener(
      'keydown',
      () => {
        reached = true;
      },
      { once: true }
    );
    const event = escape(confirm);
    assert.equal(disarmed.length, 1);
    assert.equal(event.defaultPrevented, true);
    assert.equal(reached, false, 'Foundry never hears it');
  });

  it('leaves an Escape another handler already consumed alone', async () => {
    const { row, confirm, disarmed } = await mountRow();
    row.addEventListener('keydown', (event) => event.preventDefault(), { capture: true });
    escape(confirm);
    assert.equal(disarmed.length, 0);
  });

  it('calls onDisarm for the keep control, and never onConfirm', async () => {
    const { keep, confirmed, disarmed } = await mountRow();
    keep.click();
    flushSync();
    assert.equal(disarmed.length, 1);
    assert.equal(confirmed.length, 0);
  });

  it('calls onDisarm when focus leaves for the page', async () => {
    const { confirm, disarmed } = await mountRow();
    const outside = document.createElement('button');
    document.body.append(outside);
    focusout(confirm, outside);
    outside.remove();
    assert.equal(disarmed.length, 1);
  });

  it('calls onDisarm when focus leaves for no node', async () => {
    const { confirm, disarmed } = await mountRow();
    focusout(confirm);
    assert.equal(disarmed.length, 1);
  });

  it('keeps the row armed while focus moves between its own controls', async () => {
    const { confirm, keep, disarmed } = await mountRow();
    focusout(confirm, keep);
    focusout(keep, confirm);
    assert.equal(disarmed.length, 0);
  });

  it('keeps the row armed for a press inside it that leaves no focus, until the task ends', async () => {
    const { row, keep, disarmed } = await mountRow();
    row.dispatchEvent(new document.defaultView.MouseEvent('pointerdown', { bubbles: true }));
    focusout(keep);
    assert.equal(disarmed.length, 0, 'a press never disarms');
    await settle();
    focusout(keep);
    assert.equal(disarmed.length, 1, 'a later blur does');
  });
});

describe('ArmedDangerButton as a confirm row keeps the confirm focused and inert while busy or disabled', () => {
  it('shows busyLabel, keeps focus and refuses a second press while busy', async () => {
    const { confirm, confirmed, update } = await mountRow({ busy: true, busyLabel: 'Extending…' });
    assert.equal(confirm.textContent.trim(), 'Extending…');
    assert.equal(confirm.getAttribute('aria-busy'), 'true');
    assert.ok(!confirm.disabled, 'never natively disabled');
    assert.ok(document.activeElement === confirm);
    confirm.click();
    assert.equal(confirmed.length, 0);
    await update({ busy: false });
    confirm.click();
    assert.equal(confirmed.length, 1, 'pressable once the write is over');
  });

  it('disarms nothing while busy', async () => {
    const { confirm, keep, disarmed } = await mountRow({ busy: true, busyLabel: 'Extending…' });
    escape(confirm);
    focusout(confirm);
    keep.click();
    flushSync();
    assert.equal(disarmed.length, 0);
  });

  it('draws a disabled confirm as unavailable: focusable, aria-disabled and swallowing the press', async () => {
    const { confirm, confirmed, disarmed } = await mountRow({ disabled: true });
    assert.equal(confirm.getAttribute('aria-disabled'), 'true');
    assert.ok(!confirm.disabled, 'never natively disabled');
    assert.ok(document.activeElement === confirm, 'still holds focus');
    confirm.click();
    assert.equal(confirmed.length, 0);
    escape(confirm);
    assert.equal(disarmed.length, 1, 'the row can still be put away');
  });
});

describe('ArmedDangerButton as a confirm row counts a panel opened from its field slot as inside the row', () => {
  /** A popover-form `DurationField` in the row's `field` slot, its panel open. */
  async function openedField(props = {}) {
    const row = await mountRow({ field: true, ...props });
    const slot = row.handle.slot('field');
    const target = document.createElement('span');
    slot.append(target);
    const field = ui().mount('DurationField', {
      target,
      props: { layout: 'popover', value: { hours: 6 }, ariaLabel: 'Extend by', onChange() {} },
    });
    handles.push(field);
    flushSync();
    await settle();
    const trigger = row.row.querySelector('[data-recipe-duration-trigger]');
    trigger.click();
    flushSync();
    await frame();
    await settle();
    return { ...row, trigger, panel: document.querySelector(PANEL) };
  }

  it('draws the field in the row, and keeps the row armed while its panel opens and takes focus', async () => {
    const { row, trigger, panel, confirm, disarmed } = await openedField();
    assert.ok(row.contains(trigger), 'the trigger is in the row');
    assert.ok(panel, 'the panel is open');
    assert.ok(!row.contains(panel), 'and outside the row’s own nodes');
    focusout(confirm, trigger);
    focusout(trigger, panel.querySelector('input, button'));
    focusout(trigger);
    assert.equal(disarmed.length, 0, 'focus in the panel, or on no node beside it, is inside');
  });

  it('keeps the row armed when an Escape the panel consumes closes it, and returns focus to the chip', async () => {
    const { trigger, panel, disarmed } = await openedField();
    const event = escape(panel.querySelector('input, button'));
    await frame();
    await settle();
    assert.equal(event.defaultPrevented, true, 'the panel consumed it');
    assert.ok(!document.querySelector(PANEL), 'the panel closed');
    assert.equal(disarmed.length, 0, 'the row stays armed');
    assert.ok(document.activeElement === trigger, 'focus returned to the chip');
  });

  it('disarms on the next Escape, which no panel holds', async () => {
    const { trigger, panel, disarmed } = await openedField();
    escape(panel.querySelector('input, button'));
    await frame();
    await settle();
    escape(trigger);
    assert.equal(disarmed.length, 1);
  });

  it('disarms for focus that leaves for the page once the panel is closed', async () => {
    const { trigger, panel, disarmed } = await openedField();
    escape(panel.querySelector('input, button'));
    await frame();
    await settle();
    focusout(trigger);
    assert.equal(disarmed.length, 1);
  });
});

describe('ArmedDangerButton as a confirm row is refused what the seam requires', () => {
  for (const key of ['armedLabel', 'onArm', 'onConfirm', 'onDisarm']) {
    it(`M9 for no ${key}`, () => {
      const props = { ...PROPS, onArm() {}, onConfirm() {}, onDisarm() {} };
      delete props[key];
      assert.throws(() => ui().mount(NAME, { target: fabricateTarget(shells), props }), {
        message: new RegExp(`^${REFUSAL}${NAME} requires a (non-empty|function) "${key}"`),
      });
    });
  }

  it('M9 for busy with no busyLabel', () => {
    const props = { ...PROPS, busy: true, onArm() {}, onConfirm() {}, onDisarm() {} };
    assert.throws(() => ui().mount(NAME, { target: fabricateTarget(shells), props }), {
      message: `${REFUSAL}${NAME} requires a non-empty "busyLabel" when "busy" is truthy`,
    });
  });
});

describe('ArmedDangerButton as a confirm row arms in place', () => {
  it('draws the single idle button until armed, then the row with focus on its confirm', async () => {
    const { target, row, update, confirmed } = await (async () => {
      const mounted = await mountRow({ armed: false });
      return { ...mounted, row: mounted.row };
    })();
    assert.equal(row, null, 'no row at rest');
    assert.equal(target.querySelectorAll('button').length, 1);
    await update({ armed: true });
    const armedRow = target.querySelector('.fab-armed-row');
    const confirm = armedRow.querySelector('.fabricate-button:not(.is-ghost)');
    assert.ok(document.activeElement === confirm, 'focus moved to the confirm on arm');
    confirm.click();
    flushSync();
    assert.equal(confirmed.length, 1, 'the confirm reaches onConfirm');
  });

  it('puts the row away when the caller disarms it', async () => {
    const { target, update } = await mountRow();
    await update({ armed: false });
    assert.ok(!target.querySelector('.fab-armed-row'), 'no row once disarmed');
    assert.equal(target.querySelectorAll('button').length, 1);
  });
});

describe('ArmedDangerButton as a confirm row leaves a control with no keep label as it was', () => {
  /** The markup a mount draws, without Svelte's scope hashes and block anchors. */
  async function legacyMarkup(props) {
    const target = fabricateTarget(shells);
    const handle = ui().mount(NAME, {
      target,
      props: {
        idleLabel: 'Delete',
        armedLabel: 'Confirm delete',
        onArm() {},
        onConfirm() {},
        onDisarm() {},
        ...props,
      },
    });
    handles.push(handle);
    flushSync();
    await settle();
    return target.innerHTML.replaceAll(/ svelte-[a-z0-9]+/g, '').replaceAll('<!---->', '');
  }

  // Recorded from the control before it could draw a row, and held to it by the same mounts on it.
  const IDLE =
    '<button class="fabricate-button is-danger" data-keyboard-focus="true" type="button" title="Delete" data-armed="false" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-trash"></i><span>Delete</span></button>';
  const ARMED =
    '<button class="fabricate-button is-danger is-armed" data-keyboard-focus="true" type="button" title="Confirm delete" data-armed="true" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-triangle-exclamation"></i><span>Confirm delete</span></button>';

  it('draws the idle face exactly as before', async () => {
    assert.equal(await legacyMarkup({}), IDLE);
  });

  it('draws the armed face exactly as before, a keep label apart', async () => {
    assert.equal(await legacyMarkup({ armed: true }), ARMED);
  });

  it('ignores a consequence, a field and a tone it draws no row for', async () => {
    assert.equal(await legacyMarkup({ consequence: 'Never drawn', field: true }), IDLE);
  });

  it('draws the idle face as before even with a keep label', async () => {
    assert.equal(await legacyMarkup({ keepLabel: 'Keep it' }), IDLE);
  });
});
