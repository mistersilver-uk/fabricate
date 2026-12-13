import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unreferencedLeaves, withoutComments } from './helpers/langKeyReferences.js';

const KEY = 'FABRICATE.Ping.Label';

/** The orphans among `[KEY]` when `files` is the whole corpus. */
const orphansIn = (files) =>
  unreferencedLeaves([KEY], Object.keys(files), (file) => files[file]).orphans;

const commentOnly = (cases) => () => {
  for (const [file, text] of Object.entries(cases)) {
    assert.deepEqual(orphansIn({ [file]: text }), [KEY], file);
  }
};

test(
  'a key named only in a script comment is unreferenced',
  commentOnly({
    'a.js': `// ${KEY}\nexport const x = 1;\n`,
    'b.js': `/** Uses ${KEY}\n * and more */\nexport const x = 1;\n`,
    'c.js': `export const x = 1; /* ${KEY} */\n`,
    'd.mjs': `export const x = 1; // ${KEY}\n`,
  })
);

test(
  'a key named only in a svelte comment is unreferenced',
  commentOnly({
    'e.svelte': `<!-- ${KEY} -->\n<p>hi</p>\n<script>\n  // ${KEY}\n  let a = 1;\n</script>\n`,
    'f.svelte': `<!--\n  ${KEY}\n-->\n<script>\n  /* ${KEY} */\n</script>\n`,
  })
);

test('text that only looks like a comment still credits the key', () => {
  const cases = {
    'regex.js': `const r = /\\/\\//; export const x = '${KEY}';\n`,
    'class.js': `const r = /[//]/; export const x = '${KEY}';\n`,
    'star.js': `const r = /a\\/*/; export const x = '${KEY}';\n`,
    'markup.svelte': `<p>a // b {localize('${KEY}')}</p>\n`,
    'multi.svelte': `<p>see /* here</p>\n<p>{localize('${KEY}')}</p>\n<p>end */</p>\n`,
    'tpl.svelte': `<p>{\`see https://x \${t('${KEY}')}\`}</p>\n`,
    'url.svelte': `<p>Read // {localize('${KEY}')}</p>\n<style>a { background: url(//x); }</style>\n`,
    'bad.js': `export const x = '${KEY}'; )(\n`,
  };
  for (const [file, text] of Object.entries(cases)) {
    assert.deepEqual(orphansIn({ [file]: text }), [], file);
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
  assert.equal(withoutComments('a.svelte', 'a<!-- x -->b').replaceAll(' ', ''), 'ab');
  assert.equal(withoutComments('a.js', "'//' /* y */").trimEnd(), "'//'");
});
