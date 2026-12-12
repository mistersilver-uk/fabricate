/** Shared fixtures and drivers for the check editors' roll-under authoring suites. */
import assert from 'node:assert/strict';

import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';

/** The character value every suite reads, and the path that reads it. */
export const CRAFT_EXPRESSION = '@skills.craft.value';
export const IDRIN = Object.freeze({
  name: 'Idrin',
  rollData: { skills: { craft: { value: 55 } } },
});
export const SERA = Object.freeze({ name: 'Sera', rollData: { skills: { craft: { value: 40 } } } });

/** The Difficulty card's character-value fields, and what the expression field draws in them. */
export const attributeFields = (root) => root.querySelector('[data-check-attribute-fields]');
export const readingOf = (root) => attributeFields(root).querySelector('[data-expr-input-reading]');
export const statusOf = (root) => attributeFields(root).querySelector('[data-expr-input-status]');

export const evaluation = (overrides = {}, target = {}) =>
  normalizeCheckEvaluation({
    product: 'sum',
    direction: 'under',
    ...overrides,
    target: {
      source: 'attribute',
      expression: CRAFT_EXPRESSION,
      adjustmentKind: 'multiply',
      baseAdjustment: null,
      ...target,
    },
  });

/** A record whose base adjustment is set, so a switch that resets it is visible. */
export const BASE_HALF = evaluation({}, { baseAdjustment: 0.5 });

/** Fields a switch could reset, each held off its default so a reset is visible. */
export const KEPT_FIELDS = Object.freeze({
  thresholdMode: 'exceed',
  dcMode: 'dynamic',
  macroUuid: 'Macro.keep',
});

/** A controlled mount: every emission is fed back as the next `value`, as the route model does. */
export async function mountControlled(harness, value, props = {}) {
  const state = { value, emitted: [] };
  const root = await harness.mount({
    value,
    section: '',
    ...props,
    onChange: (next) => {
      state.value = next;
      state.emitted.push(next);
    },
  });
  state.root = root;
  state.act = async (fn) => {
    fn(root);
    await harness.setProps({ value: state.value });
  };
  return state;
}

export function choose(root, attr, value) {
  const radio = root.querySelector(`[${attr}="${value}"] input[type="radio"]`);
  assert.ok(radio, `a radio exists for ${attr}="${value}"`);
  radio.checked = true;
  radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
}

/** Type into a formatted Stepper and commit with Enter, as a GM does. */
export function typeFormatted(input, text) {
  assert.ok(input, 'the formatted input exists');
  input.value = text;
  input.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
  );
}

export function bandList(root, strip) {
  const group = root.querySelector(`[${strip}] [aria-describedby]`);
  assert.ok(group, 'the read-only strip is described by its band list');
  const list = root.querySelector(`#${group.getAttribute('aria-describedby')}`);
  return [...list.querySelectorAll('li')].map((item) => item.textContent.trim());
}
