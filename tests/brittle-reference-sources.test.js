/**
 * Proof for the text segments the brittle-reference guard reads: each reader's contexts and line
 * numbers, wrapped comment blocks, and that test data and JSON fixtures yield nothing.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { segmentsOf } from '../scripts/lib/brittleReferenceSources.js';

/** `[line, context, text]` triples, for compact comparison. */
const triples = (file, text) =>
  segmentsOf(file, text).map(({ line, context, text: body }) => [line, context, body]);

test('reads JS comments, joining consecutive line comments into one block', () => {
  const found = triples(
    'src/a.js',
    '// one\n// two\n\nconst x = 1; // trailing\n\n/* block\n * more */\n'
  );
  assert.deepEqual(found, [
    [1, 'comment', ' one\n two'],
    [4, 'comment', ' trailing'],
    [6, 'comment', ' block\n * more '],
  ]);
});

test('reads string literals and template chunks outside tests, with their lines', () => {
  const found = triples('src/a.js', 'const a = "plain";\nconst b = `x${a}\ny`;\n');
  assert.deepEqual(found, [
    [1, 'string', 'plain'],
    [2, 'string', 'x'],
    [2, 'string', '\ny'],
  ]);
});

test('reads only titles and assertion messages in a test, never other string literals', () => {
  const source = [
    "test('a title', () => {",
    "  const data = 'fixture text';",
    "  assert.equal(data, 'expected text', 'the message');",
    "  assert.throws(() => run('input'), /x/, `tpl ${data}`);",
    "  assert.ok(data, 'ok message');",
    '});',
    'it.skip(`skipped ${data}`);',
    "describe.only('suite', () => {});",
    "t.test('sub', () => {});",
    '',
  ].join('\n');
  const found = triples('tests/a.test.js', source).filter(([, context]) => context !== 'comment');
  assert.deepEqual(found, [
    [1, 'title', 'a title'],
    [3, 'message', 'the message'],
    [4, 'message', 'tpl '],
    [4, 'message', ''],
    [5, 'message', 'ok message'],
    [7, 'title', 'skipped '],
    [7, 'title', ''],
    [8, 'title', 'suite'],
    [9, 'title', 'sub'],
  ]);
});

test('reads test comments, but yields nothing for a JSON fixture under tests', () => {
  assert.deepEqual(triples('tests/a.test.js', '// note\nconst v = "data";'), [
    [1, 'comment', ' note'],
  ]);
  assert.deepEqual(segmentsOf('tests/fixtures/x.json', '{"a": "value"}'), []);
});

test('reads JSON string values outside tests, never keys', () => {
  assert.deepEqual(triples('lang/en.json', '{"key": "one",\n"b": {"c": "two"}}'), [
    [1, 'string', 'one'],
    [2, 'string', 'two'],
  ]);
});

test('reads Svelte markup comments, text, attributes, script and style at file lines', () => {
  const source = [
    '<!-- note -->',
    '<p title="tip">hello {name}</p>',
    '<script>',
    '  // inside',
    '  const s = "lit";',
    '</script>',
    '<style>',
    '  /* sheet */',
    '  p { content: "css"; }',
    '</style>',
  ].join('\n');
  assert.deepEqual(triples('src/a.svelte', source), [
    [1, 'comment', ' note '],
    [2, 'string', 'tip'],
    [2, 'string', 'hello '],
    [4, 'comment', ' inside'],
    [5, 'string', 'lit'],
    [8, 'comment', 'sheet'],
    [9, 'string', 'css'],
  ]);
});

test('reads CSS and SCSS comments, joining line comments, and declaration strings', () => {
  const found = triples('styles/a.scss', '/* top */\n// one\n// two\na { content: "x y"; }\n');
  assert.deepEqual(found, [
    [1, 'comment', 'top'],
    [2, 'comment', 'one\ntwo'],
    [4, 'string', 'x y'],
  ]);
});

test('reads HTML comments, text, attribute values and inline script', () => {
  const source = '<!-- c -->\n<a href="u">go</a>\n<script>\n// js\n</script>\n';
  assert.deepEqual(triples('p.html', source), [
    [1, 'comment', ' c '],
    [2, 'string', 'u'],
    [2, 'prose', 'go'],
    [4, 'comment', ' js'],
  ]);
});

test('tells Markdown prose from code spans and fences, joining a wrapped paragraph', () => {
  const source = 'wraps a\nline with `span` here\n\n```js\nfenced\n```\ntail\n';
  const found = triples('docs/a.md', source);
  assert.deepEqual(found[0], [2, 'string', 'span']);
  assert.deepEqual(found[1][0], 1);
  assert.equal(found[1][1], 'prose');
  assert.match(found[1][2], /^wraps a\nline with {8}here$/);
  assert.deepEqual(found.slice(2), [
    [5, 'string', 'fenced'],
    [7, 'prose', 'tail'],
  ]);
});

test('names the file when a source cannot be parsed, and ignores other extensions', () => {
  assert.throws(() => segmentsOf('src/bad.js', 'const = ;'), /cannot read src\/bad\.js/);
  assert.deepEqual(segmentsOf('src/a.png', '// not text'), []);
});

test('reports a CSS comment at its first non-blank line', () => {
  assert.deepEqual(triples('styles/a.css', '/*\n\n note\n*/\na { color: red; }\n'), [
    [3, 'comment', 'note'],
  ]);
});

test('reads HTML script bodies at file lines, and skips a data script', () => {
  const source =
    '<script type="application/json">{"a": "text"}</script>\n<script type="module" data-x=">">\n// js\n</script>\n';
  assert.deepEqual(triples('p.html', source), [
    [1, 'string', 'application/json'],
    [2, 'string', 'module'],
    [2, 'string', '>'],
    [3, 'comment', ' js'],
  ]);
});

test('marks a template title chunk after the first as not leading', () => {
  const found = segmentsOf('tests/a.test.js', 'test(`${n} 100 Items`, () => {});');
  assert.deepEqual(
    found.map(({ text, lead }) => [text, lead]),
    [
      ['', undefined],
      [' 100 Items', false],
    ]
  );
});

test('reads a pathological line of backticks in linear time', () => {
  const started = performance.now();
  const found = segmentsOf('docs/a.md', `${'` ``'.repeat(100_000)}\n`);
  assert.ok(found.length > 0);
  assert.ok(performance.now() - started < 1000, 'a backtick run must not backtrack');
});

test('reads a pathological unclosed HTML tag in linear time', () => {
  const started = performance.now();
  segmentsOf('p.html', `<a b="${'x'.repeat(50_000)}`);
  assert.ok(performance.now() - started < 200, 'an unclosed tag must not backtrack');
});

test('pairs code spans by backtick run length', () => {
  const found = triples('docs/a.md', 'a ``b ` c`` d `e` f ``g`\n');
  assert.deepEqual(found.slice(0, 2), [
    [1, 'string', 'b ` c'],
    [1, 'string', 'e'],
  ]);
  assert.match(found[2][2], /^a {11}d {5}f ``g`$/);
});
