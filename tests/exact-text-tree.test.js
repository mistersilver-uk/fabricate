/**
 * The exact-text rule over the whole `tests/**` tree: no test asserts a product sentence (a
 * `lang/en.json` value or a literal that `src/` or `scripts/` throws) by its English wording. Copy
 * is asserted by localization key and slots, and a refusal by its code, class or the ids it names.
 * There is no allow-list: a test that needs the wording asserts the key or the code instead.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { exactTextHits, readProductText } from '../scripts/lib/exactTextAssertions.js';

import { collectWorkingTreeSources } from './helpers/sourceScan.js';

/** Below this the scan is truncated rather than clean; `tests/` holds over a thousand modules. */
const SCAN_FLOOR = 900;

test('no test asserts a product sentence by its exact English wording', () => {
  const product = readProductText({
    ...collectWorkingTreeSources(['lang'], ['.json']),
    // ratchet-exempt(source-pin): reads the thrown sentences as the rule's corpus, never as a pin
    ...collectWorkingTreeSources(['src', 'scripts'], ['.js', '.mjs']),
  });
  const tests = collectWorkingTreeSources(['tests'], ['.js', '.mjs']);
  assert.ok(
    Object.keys(tests).length >= SCAN_FLOOR,
    `scanned ${Object.keys(tests).length} test modules, expected at least ${SCAN_FLOOR}`
  );
  const hits = Object.entries(tests).flatMap(([file, text]) => exactTextHits(file, text, product));
  assert.deepEqual(
    hits.map(({ file, line, excerpt }) => [file, line, excerpt].join(':')),
    [],
    'assert the localization key and slots, or the refusal code, instead of the English'
  );
});
