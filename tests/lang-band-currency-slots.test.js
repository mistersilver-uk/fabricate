/**
 * The Choose one band's coin templates name their amount by its unit alone: each carries exactly
 * the slots below, so no coin line repeats the currency's name after its unit.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const LANG = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const BAND = LANG.FABRICATE.App.Crafting.Band;

const slotsOf = (template) =>
  [...new Set([...template.matchAll(/\{(\w+)\}/gu)].map((match) => match[1]))].sort((a, b) =>
    a.localeCompare(b)
  );

for (const [key, slots] of [
  ['NeedMoreCurrency', ['count', 'unit']],
  ['PartCurrency', ['need', 'unit']],
  ['ReasonCurrency', ['group', 'have', 'need', 'unit']],
  ['UsedAboveCurrency', ['count', 'unit']],
]) {
  test(`Band.${key} carries exactly the slots ${slots.join(', ')}`, () => {
    assert.equal(typeof BAND[key], 'string', `Band.${key} is a template`);
    assert.deepEqual(slotsOf(BAND[key]), slots);
  });
}
