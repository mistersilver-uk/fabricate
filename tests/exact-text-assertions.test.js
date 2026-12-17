/**
 * Proof for the exact-text rule: a positive for each expected position against a synthetic `lang`
 * value and a thrown literal, and negatives for text the test made up, text it feeds in as input,
 * short copy, selectors and keys.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  exactTextHits,
  longestLiteralRun,
  readProductText,
} from '../scripts/lib/exactTextAssertions.js';

const PRODUCT = readProductText({
  'lang/en.json': JSON.stringify({
    craft: { blocked: 'Cannot craft {name} without a forge', short: 'Save it' },
  }),
  'src/engine.js':
    'export function run(n) { throw new RangeError(`Stage ${n} is not ready yet`); }',
  'scripts/tool.mjs': "export const fail = () => new Error('Missing the manifest file');",
  'src/quiet.js': 'export const log = () => console.log("Printed only to the console");',
});

const hitsOf = (body, file = 'tests/a.test.js') =>
  exactTextHits(file, `test('t', () => {\n${body}\n});`, PRODUCT);

const POSITIONS = {
  'equal, expected second': "assert.equal(view.text, 'Cannot craft Iron without a forge');",
  'equal, literal first': "assert.strictEqual('Cannot craft Iron without a forge', view.text);",
  'deepEqual array element': "assert.deepEqual(view.lines, ['Cannot craft Iron without a forge']);",
  notEqual: "assert.notEqual(view.text, 'Stage 4 is not ready yet');",
  'match regex': 'assert.match(view.text, /Cannot craft .+ without a forge/);',
  'doesNotMatch RegExp': "assert.doesNotMatch(view.text, new RegExp('Missing the manifest file'));",
  'throws string': "assert.throws(() => run(2), 'Stage 2 is not ready yet');",
  'throws regex': String.raw`assert.throws(() => run(2), /Stage \d is not ready yet/);`,
  'throws message validator':
    "assert.throws(() => run(2), { message: 'Stage 2 is not ready yet' });",
  'rejects validator': 'assert.rejects(load(), { message: /Missing the manifest file/ });',
  'ok includes': "assert.ok(view.text.includes('Cannot craft Iron without'));",
  'ok startsWith': "assert.ok(view.text.startsWith('Cannot craft Iron without'));",
  'ok endsWith': "assert.ok(view.text.endsWith('without a forge'));",
  'template with expression': 'assert.equal(view.text, `Cannot craft ${name} without a forge`);',
};

for (const [position, body] of Object.entries(POSITIONS)) {
  test(`flags an exact-text assertion: ${position}`, () => {
    const [hit] = hitsOf(body);
    assert.ok(hit, `${position} must be flagged`);
    assert.equal(hit.shape, 'exact-text');
    assert.equal(hit.file, 'tests/a.test.js');
    assert.equal(hit.line, 2);
  });
}

const PASSES = {
  'a name the test made up': "assert.equal(view.title, 'Gleaming Bronze Anvil');",
  'two-word copy': "assert.equal(view.text, 'Save it now');",
  'a selector': "assert.ok(root.querySelector('.fab-craft .fab-forge button'));",
  'a key': "assert.equal(view.key, 'craft.blocked.missing');",
  'console output only': "assert.equal(view.text, 'Printed only to the console');",
  'a message argument': "assert.equal(view.ready, true, 'Cannot craft Iron without a forge');",
  'a short prefix of a wildcard sentence': "assert.ok(view.text.startsWith('Cannot craft Iron'));",
  'a non-product ok': "assert.ok(view.text.includes('anything at all'));",
  'a variable operand': 'assert.equal(view.text, expected);',
};

for (const [name, body] of Object.entries(PASSES)) {
  test(`passes by construction: ${name}`, () => {
    assert.deepEqual(hitsOf(body), []);
  });
}

test('passes a literal the test also feeds in as input', () => {
  const body = [
    "const input = 'Cannot craft Iron without a forge';",
    'const view = render(input);',
    'assert.equal(view.text, input);',
    "assert.equal(view.echo, 'Cannot craft Iron without a forge');",
  ].join('\n');
  assert.deepEqual(hitsOf(body), []);
});

test('passes an input literal with escapes that the test also asserts', () => {
  const body = [
    String.raw`const input = 'Cannot craft Iron\'s kit without a forge';`,
    'const view = render(input);',
    'assert.equal(view.text, "Cannot craft Iron\'s kit without a forge");',
  ].join('\n');
  assert.deepEqual(hitsOf(body), []);
});

test('reads only tests modules that call assert', () => {
  const body = "assert.equal(view.text, 'Cannot craft Iron without a forge');";
  assert.equal(hitsOf(body, 'src/a.js').length, 0);
  assert.equal(hitsOf(body, 'tests/helpers/a.js').length, 1);
  assert.deepEqual(
    exactTextHits('tests/a.test.js', "const x = 'Cannot craft a thing without a forge';", PRODUCT),
    []
  );
});

test('takes the longest literal run of a regex after unescaping', () => {
  assert.equal(longestLiteralRun(String.raw`^Stage \d+ is not ready yet\.$`), 'is not ready yet.');
  assert.equal(longestLiteralRun(String.raw`a|[xyz]{2}\(open\) and more`), '(open) and more');
});

test('indexes a sentence whose other words are stop words', () => {
  const filler = Array.from({ length: 2100 }, (_, index) => [`f${index}`, 'alpha the beta gamma']);
  const product = readProductText({
    'lang/en.json': JSON.stringify({ ...Object.fromEntries(filler), pick: 'Select the token' }),
  });
  const source = "assert.equal(view.text, 'Select the token');";
  assert.equal(exactTextHits('tests/a.test.js', source, product).length, 1);
  const common = "assert.equal(view.text, 'alpha the beta gamma');";
  assert.deepEqual(exactTextHits('tests/a.test.js', common, product), []);
});

test('reads a pathological module path in linear time', () => {
  const file = `src/${'a.'.repeat(25_000)}x`;
  const started = performance.now();
  readProductText({ [file]: 'throw new Error("never read");' });
  exactTextHits(file.replace('src/', 'tests/'), 'assert.ok(true);', PRODUCT);
  assert.ok(performance.now() - started < 200, 'a long dotted path must not backtrack');
});
