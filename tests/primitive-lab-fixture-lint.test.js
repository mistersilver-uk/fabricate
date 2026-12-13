/**
 * The fixture linter's renderer: every verdict code words a non-empty sentence that carries its
 * own data, and no two codes word alike. The wording itself is not pinned.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  FIXTURE_PROBLEM_CODES,
  describeFixtureProblem,
} from './helpers/primitiveLabFixtureLint.js';

const C = FIXTURE_PROBLEM_CODES;

const SAMPLES = Object.freeze({
  [C.WORD_AUTHORED]: { word: 'wordvalue' },
  [C.IMPORT_OUTSIDE_CLOSED_LIST]: { resolved: 'src/resolvedvalue.js' },
  [C.RAW_ELEMENT]: { element: 'elementvalue' },
  [C.COMPONENT_NOT_RENDERED]: {},
  [C.ALIAS_PROPS_NOT_SPREAD]: { element: 'elementvalue' },
  [C.ALIAS_PROP_UNDECLARED]: { name: 'namevalue', path: 'src/pathvalue.svelte' },
  [C.PRIMITIVE_NOT_SHIPPED]: { element: 'elementvalue' },
  [C.PRIMITIVE_PROP_UNDECLARED]: {
    element: 'elementvalue',
    name: 'namevalue',
    path: 'src/pathvalue.svelte',
  },
  [C.CONTENT_NOT_RENDERED]: {},
  [C.ROW_SNIPPET_NOT_PASSED_ON]: { name: 'namevalue' },
  [C.DECLARED_SNIPPET_NOT_PASSED_ON]: { name: 'namevalue' },
  [C.STYLE_BLOCK]: {},
  [C.HTML_TAG]: {},
  [C.PRESENTATION_AUTHORED]: { element: 'elementvalue', name: 'namevalue' },
  [C.EVENT_METHOD_CALLED]: { method: 'methodvalue' },
  [C.ACT_WITHOUT_REACHED]: {},
  [C.DATA_KEY_UNDECLARED]: { key: 'keyvalue' },
});

test('the sample table covers every verdict code', () => {
  assert.deepEqual(
    Object.keys(SAMPLES).toSorted((a, b) => a.localeCompare(b)),
    Object.values(C).toSorted((a, b) => a.localeCompare(b))
  );
  assert.ok(Object.entries(C).every(([key, value]) => key === value));
});

test('each code renders a non-empty sentence carrying its data', () => {
  for (const [code, data] of Object.entries(SAMPLES)) {
    const text = describeFixtureProblem({ code, ...data });
    assert.ok(typeof text === 'string' && text.trim() !== '', code);
    for (const value of Object.values(data)) assert.ok(text.includes(value), `${code}: ${value}`);
  }
});

test('no two codes render alike', () => {
  const texts = Object.entries(SAMPLES).map(([code, data]) =>
    describeFixtureProblem({ code, ...data })
  );
  assert.equal(new Set(texts).size, texts.length);
});
