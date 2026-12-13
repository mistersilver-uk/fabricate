import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unreferencedLeaves, withoutComments } from './helpers/langKeyReferences.js';

const KEY = 'FABRICATE.Ping.Label';

/** The orphans among `[KEY]` when `files` is the whole corpus. */
const orphansIn = (files) =>
  unreferencedLeaves([KEY], Object.keys(files), (file) => files[file]).orphans;

test('a key named only in a comment is unreferenced', () => {
  const cases = {
    'a.js': `// ${KEY}\nexport const x = 1;\n`,
    'b.js': `/** Uses ${KEY}\n * and more */\nexport const x = 1;\n`,
    'c.js': `export const x = 1; /* ${KEY} */\n`,
    'd.mjs': `export const x = 1; // ${KEY}\n`,
    'e.svelte': `<!-- ${KEY} -->\n<p>hi</p>\n<script>\n  // ${KEY}\n  let a = 1;\n</script>\n`,
    'f.svelte': `<!--\n  ${KEY}\n-->\n<style>\n  /* ${KEY} */\n</style>\n`,
  };
  for (const [file, text] of Object.entries(cases)) {
    assert.deepEqual(orphansIn({ [file]: text }), [KEY], file);
  }
});

test('a key in a string or template literal is referenced', () => {
  const cases = [
    `export const x = '${KEY}';\n`,
    `export const x = "${KEY}"; // trailing\n`,
    `export const x = \`${KEY}\`;\n`,
    `/* note */ export const x = t('${KEY}');\n`,
  ];
  for (const text of cases) assert.deepEqual(orphansIn({ 'a.js': text }), [], text);
  assert.deepEqual(orphansIn({ 'a.svelte': `<!-- c -->\n<p>{t('${KEY}')}</p>\n` }), []);
});

test('comment markers inside string literals do not start a comment', () => {
  const cases = [
    `const url = '//'; export const x = '${KEY}';\n`,
    `const glob = "/*"; export const x = "${KEY}";\n`,
    `export const x = ['/*', '${KEY}'];\n`,
    `const u = \`https://x\`; export const x = \`${KEY}\`;\n`,
  ];
  for (const text of cases) assert.deepEqual(orphansIn({ 'a.js': text }), [], text);
});

test('withoutComments keeps code and blanks only comment text', () => {
  assert.equal(withoutComments('a.js', 'const a = 1; // x\n').trimEnd(), 'const a = 1;');
  assert.equal(withoutComments('a.svelte', 'a<!-- x -->b'), 'ab');
  assert.equal(withoutComments('a.js', "'//' /* y */").trimEnd(), "'//'");
});
