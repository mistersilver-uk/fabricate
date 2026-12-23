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

/** A focus arriving on `to`, as the document hears it whatever its row heard. */
function focusin(to) {
  to.dispatchEvent(new document.defaultView.FocusEvent('focusin', { bubbles: true }));
  flushSync();
}

/** Past the microtask focus moves on and one animation frame, where focus returns. */
const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));

describe('ArmedDangerButton as a confirm row draws its sentence, its keep control and a confirm in the verb’s tone', () => {
  it('stays armed when the press that armed it removes the focused idle button', async () => {
    const arming = {};
    const mounted = await mountRow({ armed: false, onArm: () => arming.press() });
    arming.press = () => mounted.handle.update({ ...mounted.base, armed: true });
    const idle = mounted.target.querySelector('button');
    idle.focus();
    // CHROMIUM BLURS A FOCUSED ELEMENT AS IT IS REMOVED, which happy-dom does not.
    const { remove } = idle;
    let blurred = 0;
    idle.remove = () => {
      blurred += 1;
      idle.dispatchEvent(new document.defaultView.FocusEvent('blur'));
      remove.call(idle);
    };
    idle.click();
    flushSync();
    await settle();
    assert.equal(blurred, 1, 'the idle button was not removed, so nothing blurred it');
    assert.equal(mounted.disarmed.length, 0, 'arming the row disarmed it');
    const confirm = mounted.target.querySelector(
      ':scope .fab-armed-row .fabricate-button:not(.is-ghost)'
    );
    assert.ok(confirm === document.activeElement, 'focus is not on the confirm');
  });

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

  it('draws a check on an accent confirm that names no glyph, and the triangle on a danger one', async () => {
    const accent = await mountRow({ tone: 'accent', armedIcon: '' });
    assert.ok(accent.confirm.querySelector('i.fa-check'), 'a check, not a warning');
    assert.ok(!accent.confirm.querySelector('i.fa-triangle-exclamation'));
    const danger = await mountRow({ armedIcon: '' });
    assert.ok(danger.confirm.querySelector('i.fa-triangle-exclamation'));
    const named = await mountRow({ tone: 'accent' });
    assert.ok(named.confirm.querySelector('i.fa-clock'), 'a named glyph wins');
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

  it('names a row with no sentence by armedAriaLabel, and leaves it no group with neither', async () => {
    const named = await mountRow({ consequence: '', armedAriaLabel: 'Extend the work' });
    assert.equal(named.row.getAttribute('role'), 'group');
    assert.equal(named.row.getAttribute('aria-label'), 'Extend the work');
    assert.equal(named.row.getAttribute('aria-labelledby'), null);
    const bare = await mountRow({ consequence: '' });
    assert.equal(bare.row.getAttribute('role'), null);
    assert.equal(bare.row.getAttribute('aria-label'), null);
    const sentenced = await mountRow({ armedAriaLabel: 'Extend the work' });
    assert.equal(sentenced.row.getAttribute('aria-label'), null, 'the sentence names it');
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

  it('leaves an Escape that ends an IME composition alone', async () => {
    const { confirm, disarmed } = await mountRow();
    confirm.dispatchEvent(
      new document.defaultView.KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      })
    );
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
    focusin(document.body);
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
    focusin(document.body);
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

  it('disarms when focus moves from inside the panel to a page control', async () => {
    const { panel, disarmed } = await openedField();
    focusin(panel.querySelector('input, button'));
    assert.equal(disarmed.length, 0, 'focus within the panel is inside');
    const outside = document.createElement('button');
    document.body.append(outside);
    focusin(outside);
    outside.remove();
    assert.equal(disarmed.length, 1, 'the panel is outside the row, so only the document hears it');
  });

  it('reports one focus move once, whether the row’s focusout or the document’s focusin heard it', async () => {
    const { confirm, disarmed } = await mountRow();
    const outside = document.createElement('button');
    document.body.append(outside);
    focusout(confirm, outside);
    focusin(outside);
    outside.remove();
    assert.equal(disarmed.length, 1);
  });

  it('stops listening to the document once the row is put away', async () => {
    const { update, disarmed } = await mountRow();
    await update({ armed: false });
    assert.equal(disarmed.length, 0, 'putting the row away reports nothing');
    const outside = document.createElement('button');
    document.body.append(outside);
    focusin(outside);
    outside.remove();
    assert.equal(disarmed.length, 0, 'nothing hears a focus move now');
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
    const { target, row, update, confirmed } = await mountRow({ armed: false });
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

  it('returns focus to the idle face when a row is put away with focus inside it', async () => {
    const { target, update } = await mountRow();
    await update({ armed: false });
    assert.ok(document.activeElement === target.querySelector('button'), 'the idle face has focus');
  });

  it('leaves focus alone when the row is put away after focus left it', async () => {
    const { update } = await mountRow();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    await update({ armed: false });
    assert.ok(document.activeElement === outside, 'focus stays where the user put it');
    outside.remove();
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

  const FACES = {
    idle: [{}, IDLE],
    armed: [{ armed: true }, ARMED],
    size38: [
      { size: '38' },
      '<button class="fabricate-button is-danger is-size-38" data-keyboard-focus="true" type="button" title="Delete" data-armed="false" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-trash"></i><span>Delete</span></button>',
    ],
    idleAriaLabel: [
      { idleAriaLabel: 'Delete the Iron ingot' },
      '<button class="fabricate-button is-danger" data-keyboard-focus="true" type="button" aria-label="Delete the Iron ingot" title="Delete the Iron ingot" data-armed="false" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-trash"></i><span>Delete</span></button>',
    ],
    armedAriaLabel: [
      { armed: true, armedAriaLabel: 'Confirm delete the Iron ingot' },
      '<button class="fabricate-button is-danger is-armed" data-keyboard-focus="true" type="button" aria-label="Confirm delete the Iron ingot" title="Confirm delete the Iron ingot" data-armed="true" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-triangle-exclamation"></i><span>Confirm delete</span></button>',
    ],
    busy: [
      { armed: true, busy: true, busyLabel: 'Deleting…' },
      '<button class="fabricate-button is-danger" data-keyboard-focus="true" type="button" aria-busy="true" aria-disabled="true" aria-label="Deleting…" title="Deleting…" data-armed="true" data-busy="true" data-arm-token=""><i aria-hidden="true" class="fas fa-spinner fa-spin"></i><span>Deleting…</span></button>',
    ],
    disabled: [
      { disabled: true },
      '<button class="fabricate-button is-danger" data-keyboard-focus="true" type="button" disabled="" title="Delete" data-armed="false" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-trash"></i><span>Delete</span></button>',
    ],
    disabledArmed: [
      { armed: true, disabled: true },
      '<button class="fabricate-button is-danger is-armed" data-keyboard-focus="true" type="button" disabled="" title="Confirm delete" data-armed="true" data-busy="false" data-arm-token=""><i aria-hidden="true" class="fas fa-triangle-exclamation"></i><span>Confirm delete</span></button>',
    ],
    // What only the row reads is ignored where no row is drawn.
    accentArmed: [{ armed: true, tone: 'accent' }, ARMED],
    extras: [{ consequence: 'Never drawn', field: true, tone: 'accent' }, IDLE],
    keepWhileIdle: [{ keepLabel: 'Keep it', tone: 'accent' }, IDLE],
  };

  for (const [name, [props, expected]] of Object.entries(FACES)) {
    it(`draws the ${name} face exactly as before`, async () => {
      const markup = await legacyMarkup(props);
      assert.equal(markup, expected);
    });
  }
});
