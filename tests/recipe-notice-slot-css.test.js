/** The Recipes notice slot stacks the refused-enable flash and the iterative setup notice (issue 3046). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SHEET = readFileSync(
  resolve(import.meta.dirname, '../styles/fabricate-manager-library.css'),
  'utf8'
);

/** The declarations of the one rule whose selector line is exactly `selector`. */
function declarationsOf(selector) {
  const opener = `\n${selector} {`;
  assert.equal(SHEET.split(opener).length, 2, `one rule for ${selector}`);
  const body = SHEET.slice(SHEET.indexOf(opener) + opener.length);
  return Object.fromEntries(
    body
      .slice(0, body.indexOf('}'))
      .split(';')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(/:\s*/, 2))
  );
}

describe('the Recipes notice slot', () => {
  it('stacks its notices in a column, a token apart', () => {
    const slot = declarationsOf('.fabricate-manager .manager-recipe-notice:has(.fab-notice)');
    assert.equal(slot.display, 'flex');
    assert.equal(slot['flex-direction'], 'column');
    assert.equal(slot.gap, 'var(--fab-space-2)');
  });
});
