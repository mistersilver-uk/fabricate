/**
 * Driving a converted `<Select>` from a mounted suite. `root` is always the harness's
 * mount target — the element `createMountedComponentHarness` gives `rootClass` to.
 */
import assert from 'node:assert/strict';

import { flushSync, tick } from '../../node_modules/svelte/src/index-client.js';

/** The portaled panel a `<Select>` opens, addressed from the application root it lands on. */
const PANEL = '.fabricate-select-popover';

/**
 * Opens a converted select's panel and returns it.
 *
 * @param {HTMLElement} root The harness mount target, which is the portal host.
 * @param {string} triggerSelector A selector for the trigger — normally the call site's own
 *   stable `data-*` hook, which rides across the conversion onto the trigger button.
 * @returns {HTMLElement} The open panel.
 */
export function openSelectPanel(root, triggerSelector) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);
  if (trigger.getAttribute('aria-expanded') !== 'true') {
    trigger.click();
    flushSync();
  }
  const panel = root.querySelector(PANEL);
  assert.ok(
    Boolean(panel),
    `${triggerSelector} opened no panel. The panel is portaled to the nearest application root, ` +
      'so a suite whose production host is not the manager must pass `rootClass`'
  );
  // AND IT IS THIS TRIGGER'S PANEL.
  const list = panel.querySelector('[role="listbox"]');
  assert.ok(Boolean(list), `${triggerSelector} opened a panel that renders no option list`);
  assert.equal(
    trigger.getAttribute('aria-controls'),
    list.id,
    `${triggerSelector} did not open the panel found: the trigger drives another list`
  );
  return panel;
}

/**
 * Chooses a value on a converted select, the way a GM does: open, then click the row.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @param {string|number} value The option's own value, as the caller declared it.
 */
export function chooseSelectOption(root, triggerSelector, value) {
  const panel = openSelectPanel(root, triggerSelector);
  const wanted = String(value);
  const row = panel.querySelector(`[data-popover-option="${wanted}"]`);
  assert.ok(
    Boolean(row),
    `${triggerSelector} offers no option ${wanted}; it offers ` +
      (optionValuesIn(panel).join(', ') || '(nothing)')
  );
  row.click();
  flushSync();
}

/**
 * Closes a converted select's panel, the way clicking away from it does.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 */
export function closeSelectPanel(root, triggerSelector) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);
  if (trigger.getAttribute('aria-expanded') !== 'true') return;
  trigger.click();
  flushSync();
  assert.equal(
    trigger.getAttribute('aria-expanded'),
    'false',
    `${triggerSelector} did not close when its trigger was clicked a second time`
  );
}

/**
 * Every value a converted select currently offers, in rendered order.
 *
 * @param {HTMLElement} panel An open panel.
 * @returns {string[]} The values, in rendered order.
 */
export function optionValuesIn(panel) {
  return [...panel.querySelectorAll('[role="option"]')].map(
    (row) => row.getAttribute('data-popover-option') ?? ''
  );
}

/**
 * Every value a converted select offers, opening it first.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @returns {string[]} The values, in rendered order.
 */
export function selectOptionValues(root, triggerSelector) {
  return optionValuesIn(openSelectPanel(root, triggerSelector));
}

/**
 * Every label a converted select offers, opening it first.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @returns {string[]} The rendered labels, in rendered order.
 */
export function selectOptionLabels(root, triggerSelector) {
  const panel = openSelectPanel(root, triggerSelector);
  return [...panel.querySelectorAll('[role="option"]')].map((row) =>
    row.textContent.replaceAll(/\s+/g, ' ').trim()
  );
}

/**
 * The value a converted select currently shows on its trigger.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @returns {string} The rendered trigger text.
 */
export function selectTriggerText(root, triggerSelector) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);
  return trigger.querySelector('.fabricate-select-value')?.textContent?.trim() ?? '';
}

/**
 * The accessible NAME a converted trigger actually resolves to, asserted non-empty.
 * WHY A POSITIVE ASSERTION RATHER THAN A WARNING COUNT.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger — normally the call site's own hook.
 * @returns {string} The resolved name, so a suite can pin it against a pre-conversion value.
 */
export function assertSelectHasResolvedName(root, triggerSelector) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);

  const labelledBy = trigger.getAttribute('aria-labelledby');
  if (labelledBy) {
    // THE DOCUMENT, not `root`. The caption may sit outside the harness mount target when a
    // suite mounts a portaled surface, and an `aria-labelledby` is resolved against the whole
    // document either way — so scoping the lookup here would report a working name as broken.
    // An IDREF list, as the routing overview's badge-and-connector name is.
    const captions = labelledBy
      .split(/\s+/u)
      .filter(Boolean)
      .map((id) => trigger.ownerDocument.getElementById(id));
    const caption = captions.every(Boolean) ? captions : null;
    const name = (caption ?? [])
      .map((element) => element.textContent)
      .join(' ')
      .replaceAll(/\s+/gu, ' ')
      .trim();
    assert.ok(
      name.length > 0,
      `${triggerSelector} points \`aria-labelledby\` at "${labelledBy}", which names ` +
        `${caption ? 'an empty element' : 'no element in the document'}. A demoted wrapper whose ` +
        'caption never received its `id` fails here — and the primitive does not warn about it, ' +
        'because it was given a name prop.'
    );
    return name;
  }

  const ariaLabel = trigger.getAttribute('aria-label') ?? '';
  assert.ok(
    ariaLabel.trim().length > 0,
    `${triggerSelector} resolves to no accessible name at all: no \`aria-labelledby\` and no ` +
      '`aria-label` on the trigger'
  );
  return ariaLabel.trim();
}

/**
 * Asserts the open panel is named by the trigger's own `aria-labelledby`, on both the dialog and
 * its list, then closes it.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @returns {string} The id list naming all three.
 */
export function assertSelectPanelNamedByTrigger(root, triggerSelector) {
  const labelledBy = root.querySelector(triggerSelector)?.getAttribute('aria-labelledby') ?? '';
  assert.ok(labelledBy, `${triggerSelector} is not named by \`aria-labelledby\``);
  const panel = openSelectPanel(root, triggerSelector);
  assert.equal(panel.getAttribute('aria-labelledby'), labelledBy, 'the panel shares its name');
  assert.equal(
    panel.querySelector('[role="listbox"]').getAttribute('aria-labelledby'),
    labelledBy,
    'and so does the list inside it'
  );
  closeSelectPanel(root, triggerSelector);
  return labelledBy;
}

/** Press a key on whatever holds focus, then let the primitive's queued focus moves run. */
async function pressFocused(key) {
  const event = new globalThis.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  globalThis.document.activeElement.dispatchEvent(event);
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done, 0));
  flushSync();
}

/** Asserts the panel is shut and the trigger holds focus again. */
function assertClosedOnTrigger(trigger, why) {
  assert.equal(trigger.getAttribute('aria-expanded'), 'false', `${why}: the panel is shut`);
  assert.ok(trigger.ownerDocument.activeElement === trigger, `${why}: focus is on the trigger`);
}

/**
 * Drives a converted select from the keyboard: ArrowDown opens it on the focused
 * trigger and Escape shuts it with nothing chosen; ArrowDown reopens it and walks to `value`, and
 * Enter commits that row. Focus must be back on the trigger after both.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {string} triggerSelector A selector for the trigger.
 * @param {string|number} value The option to commit, as the caller declared it.
 */
export async function chooseSelectOptionByKeyboard(root, triggerSelector, value) {
  const trigger = root.querySelector(triggerSelector);
  assert.ok(Boolean(trigger), `no converted select trigger matches ${triggerSelector}`);
  // An earlier pointer choice's focus return lands first, so it cannot take focus off this trigger.
  await tick();
  trigger.focus();
  await pressFocused('ArrowDown');
  assert.equal(trigger.getAttribute('aria-expanded'), 'true', 'ArrowDown opens the list');
  await pressFocused('Escape');
  assertClosedOnTrigger(trigger, 'Escape');

  await pressFocused('ArrowDown');
  const wanted = String(value);
  const rows = root.querySelectorAll(':scope .fabricate-select-popover [role="option"]').length;
  const active = () =>
    root
      .querySelector(`[id="${trigger.getAttribute('aria-activedescendant')}"]`)
      ?.getAttribute('data-popover-option');
  for (let press = 0; press < rows && active() !== wanted; press += 1) {
    await pressFocused('ArrowDown');
  }
  assert.equal(active(), wanted, `ArrowDown never reached ${wanted} on ${triggerSelector}`);
  await pressFocused('Enter');
  assertClosedOnTrigger(trigger, 'Enter');
}

/**
 * The rail's "Preview against" caption, asserted against the record triggers it names.
 * `expected` is the number of record selectors the route renders: 0 where the progressive sandbox
 * or an off check replaces it, otherwise 1 — and the caption count must equal the trigger count.
 *
 * @param {HTMLElement} root The harness mount target.
 * @param {number} expected The number of record triggers the route renders.
 * @param {string} [label] The caption's text; the English default fits the unkeyed harness.
 */
export function assertPreviewRecordCaptions(root, expected, label = 'Preview against') {
  const triggers = root.querySelectorAll('[data-checks-preview-record]');
  const captions = root.querySelectorAll('[data-checks-preview-record-caption]');
  assert.equal(triggers.length, expected, 'the route renders the expected record selectors');
  assert.equal(captions.length, triggers.length, 'one caption per record selector, none without');
  if (expected === 0) return;
  const ids = [...captions].map((caption) => caption.id);
  assert.equal(new Set(ids).size, ids.length, 'caption ids are unique, so two rails never collide');
  for (const [index, caption] of [...captions].entries()) {
    const trigger = triggers[index];
    assert.ok(caption.id.length > 0, 'every caption carries an id');
    assert.equal(caption.textContent.trim(), label, 'the caption is the localized key');
    assert.equal(trigger.getAttribute('aria-labelledby'), caption.id, 'and names its own trigger');
    assert.equal(
      assertSelectHasResolvedName(trigger.parentElement, '[data-checks-preview-record]'),
      label,
      'so the trigger resolves its name through it'
    );
  }
}
