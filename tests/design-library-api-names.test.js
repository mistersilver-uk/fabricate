/**
 * The design library's "Svelte API" reader: a bold run's leading identifier is a name the block
 * states, and an ARIA attribute a component declares by its own name is read whole, so a block
 * that omits one still leaves it unnamed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { parseDesignLibrary } from './helpers/designLibrary.js';

const block = (rows) =>
  `<div class="spec"><div class="spec-head"><h4>&lt;Probe&gt;</h4></div><div class="notes">` +
  `<h5>Svelte API</h5><ul>${rows.map((row) => `<li>${row}</li>`).join('')}</ul></div></div>`;
const apiNames = (rows) => parseDesignLibrary(block(rows)).blocks[0].apiNames;

test('reads an ARIA attribute whole beside camel-case names and split runs', () => {
  assert.deepEqual(
    apiNames(['<b>value</b> &middot; <b>aria-describedby</b>, ids', '<b>ariaLabel · hint</b>']),
    ['value', 'aria-describedby', 'ariaLabel', 'hint']
  );
});

test('leaves an ARIA attribute the block omits unnamed, and reads no prefix of one as it', () => {
  const names = apiNames(['<b>value</b>', '<b>aria</b> words']);
  assert.ok(!names.includes('aria-describedby'));
  assert.deepEqual(names, ['value', 'aria']);
});
