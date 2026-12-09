/**
 * The ten retired `manager-*` root classes and the retired `fab-manager-button` token stay
 * out of live code and styles, and each primitive still writes the root that replaced its class.
 * The scan reads working-tree files and sees a token written whole; it misses a class built
 * piecewise (`'manager-' + 'button'`, `manager-${kind}`, `class="manager-{kind}"`), SCSS `&-`
 * nesting, and CSS or JS escapes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import postcssScss from 'postcss-scss';
import { parse } from 'svelte/compiler';

import { parseModule } from './helpers/moduleAst.js';
import { walkTemplate } from './helpers/primitiveAdoptionContract.js';
import { RETIRED_CLASSES } from './helpers/retiredManagerClasses.js';
import { collectWorkingTreeSources, repoRoot } from './helpers/sourceScan.js';

const SCANNED_ROOTS = Object.freeze([
  'src',
  'styles',
  'tests',
  'scripts',
  'openspec/specs',
  'docs',
]);
const SCANNED_EXTENSIONS = Object.freeze([
  '.js',
  '.mjs',
  '.cjs',
  '.svelte',
  '.css',
  '.scss',
  '.html',
]);
const SKIPPED = Object.freeze([
  'tests/retired-manager-classes.test.js',
  'tests/helpers/retiredManagerClasses.js',
]);

/** One of the eleven exact tokens: a name character either side makes it a family descendant. */
const RETIRED_TOKEN = new RegExp(
  String.raw`(?<![\w-])(?:${Object.keys(RETIRED_CLASSES).join('|')})(?![\w-])`,
  'u'
);

/** `text` with each `[start, end)` range blanked, newlines kept so line numbers hold. */
function blankRanges(text, ranges) {
  const pieces = [];
  let cursor = 0;
  for (const [start, end] of ranges.toSorted((left, right) => left[0] - right[0])) {
    if (end <= cursor) continue;
    const from = Math.max(start, cursor);
    pieces.push(text.slice(cursor, from), text.slice(from, end).replaceAll(/[^\n]/gu, ' '));
    cursor = end;
  }
  pieces.push(text.slice(cursor));
  return pieces.join('');
}

/** The `[start, end)` of every comment in a stylesheet whose first character sits at `offset`. */
function cssCommentRanges(css, offset = 0) {
  const ranges = [];
  postcssScss.parse(css).walkComments((comment) => {
    ranges.push([offset + comment.source.start.offset, offset + comment.source.end.offset + 1]);
  });
  return ranges;
}

/** The `[start, end)` of every JavaScript comment in `code`, which begins at `offset`. */
function jsCommentRanges(code, offset = 0) {
  return parseModule(code).ast.comments.map(({ range }) => [offset + range[0], offset + range[1]]);
}

/**
 * The `[start, end)` of every Svelte comment: markup comments, script comments, style comments, and
 * the comments the compiler attaches to a template expression. A comment it leaves unattached
 * stays in the scanned text, so the miss is a stray report, never a hidden class.
 */
function svelteCommentRanges(source) {
  const ast = parse(source, { modern: true });
  const ranges = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (node.type === 'Comment') ranges.push([node.start, node.end]);
    for (const attached of [node.leadingComments, node.trailingComments].flat()) {
      if (attached) ranges.push([attached.start, attached.end]);
    }
    for (const [key, child] of Object.entries(node)) {
      if (key !== 'parent' && key !== 'metadata') visit(child);
    }
  };
  visit(ast.fragment);
  for (const script of [ast.module, ast.instance]) {
    if (!script) continue;
    const { start, end } = script.content;
    ranges.push(...jsCommentRanges(source.slice(start, end), start));
  }
  if (ast.css) ranges.push(...cssCommentRanges(ast.css.content.styles, ast.css.content.start));
  return ranges;
}

/** The `[start, end)` of every `<!-- -->` comment in markup. */
function htmlCommentRanges(source) {
  return [...source.matchAll(/<!--[\s\S]*?-->/gu)].map((match) => [
    match.index,
    match.index + match[0].length,
  ]);
}

/**
 * A file's live code: comments blanked by a parser, never by pattern, so a quote or a URL in code
 * cannot hide one. `.html` has only its `<!-- -->` comments blanked.
 */
function codeOf(file, source) {
  if (file.endsWith('.svelte')) return blankRanges(source, svelteCommentRanges(source));
  if (file.endsWith('.css') || file.endsWith('.scss')) {
    return blankRanges(source, cssCommentRanges(source));
  }
  if (file.endsWith('.html')) return blankRanges(source, htmlCommentRanges(source));
  return blankRanges(source, jsCommentRanges(source));
}

/** Every line of live code naming a retired token, as `file:line text`. */
function retiredTokenLines(corpus) {
  const hits = [];
  for (const [file, text] of Object.entries(corpus)) {
    // A file naming no token cannot hold a live one, so only the rest is parsed.
    if (SKIPPED.some((prefix) => file.startsWith(prefix)) || !RETIRED_TOKEN.test(text)) continue;
    for (const [index, line] of codeOf(file, text).split('\n').entries()) {
      if (RETIRED_TOKEN.test(line)) hits.push(`${file}:${index + 1} ${line.trim().slice(0, 140)}`);
    }
  }
  return hits;
}

// ratchet-exempt(source-pin): a whole-tree absence gate for ten retired class names, not a pin on any site's shape
const corpus = collectWorkingTreeSources(SCANNED_ROOTS, SCANNED_EXTENSIONS);

test('no retired manager root class is written in live code or styles', () => {
  for (const root of SCANNED_ROOTS) {
    const files = Object.keys(corpus).filter((file) => file.startsWith(`${root}/`));
    assert.ok(files.length > 0, `the scan read nothing under ${root}/, so its absence is vacuous`);
  }
  const hits = retiredTokenLines(corpus);
  assert.deepEqual(
    hits,
    [],
    'a retired class is back. Name its primitive root instead (`RETIRED_CLASSES`):\n  ' +
      hits.join('\n  ')
  );
});

test('the absence scan reds on a retired class in live code of every scanned kind', () => {
  const planted = {
    'src/ui/svelte/apps/Planted.svelte':
      '<section class="fabricate-card manager-inspector-card"></section>',
    'src/ui/svelte/apps/PlantedScript.svelte':
      "<script>\n  const name = 'manager-field';\n</script>",
    'src/ui/svelte/apps/PlantedDirective.svelte':
      '<script>\n  let on = true;\n</script>\n<b class:manager-toolbar={on}></b>',
    'tests/components/planted.test.js': "root.querySelector('.manager-pagination')",
    'scripts/foundry-smoke/planted.mjs': "page.locator('manager-icon-button')",
    'src/ui/svelte/components/PlantedModal.svelte':
      '<style>:global(.manager-modal) .fab-well { color: red }</style>',
    // The retired `fab-manager-button` token, planted as a rung chained beside the root.
    'styles/planted.css': '.fabricate-button.fabricate-button.fab-manager-button { height: 34px }',
    'styles/after-string.css': '.a::before { content: "/* x" }\n.manager-search { color: red }',
    'openspec/specs/planted.html': '<p class="manager-search"></p>',
    'openspec/specs/plantedText.html': '<p class="fabricate-field">manager-modal</p>',
    'openspec/specs/plantedTemplate.html': '<template><i class="manager-button"></i></template>',
    'openspec/specs/plantedStyle.html': '<style>.manager-field { color: red }</style>',
    'openspec/specs/plantedScript.html': "<script>const c = 'manager-action-menu';</script>",
    'tests/components/survivors.test.js':
      "const names = 'manager-pagination-nav manager-status-toggle-track fab-manager-buttons';",
    'tests/components/modal-survivors.test.js':
      "const rule = '.manager-modal-footer [data-manager-modal] var(--manager-modal-width)';",
  };
  assert.deepEqual(
    retiredTokenLines(planted).map((hit) => hit.slice(0, hit.indexOf(':'))),
    [
      'src/ui/svelte/apps/Planted.svelte',
      'src/ui/svelte/apps/PlantedScript.svelte',
      'src/ui/svelte/apps/PlantedDirective.svelte',
      'tests/components/planted.test.js',
      'scripts/foundry-smoke/planted.mjs',
      'src/ui/svelte/components/PlantedModal.svelte',
      'styles/planted.css',
      'styles/after-string.css',
      'openspec/specs/planted.html',
      'openspec/specs/plantedText.html',
      'openspec/specs/plantedTemplate.html',
      'openspec/specs/plantedStyle.html',
      'openspec/specs/plantedScript.html',
    ],
    'the scan must red on each planted token and on none of the out-of-scope names'
  );
});

test('the absence scan ignores a retired class named only in a comment', () => {
  const commented = {
    'src/a.js': [
      '// manager-modal',
      'const a = 1; /* manager-button */',
      "const url = 'http://x'; // manager-field",
    ].join('\n'),
    'src/a.mjs': '/* manager-search */\nexport const a = 1; // manager-toolbar',
    'src/a.cjs': '// manager-field\nmodule.exports = 1; /* manager-modal */',
    'src/B.svelte': [
      '<!-- manager-search -->',
      '<script>',
      '  // manager-toolbar',
      '</script>',
      '<p>x</p>',
      '<style>',
      '  /* manager-modal */',
      '</style>',
    ].join('\n'),
    'styles/c.css': '/* manager-pagination */ .a { color: red }',
    'styles/c.scss': '/* manager-pagination */\n// manager-modal\n.a { color: red }',
    'openspec/specs/d.html': '<!-- manager-field --><p class="fabricate-field">x</p>',
  };
  assert.deepEqual(retiredTokenLines(commented), [], 'a comment is history, not live code');
  const live = {
    'src/a.js': "const url = 'http://x'; const c = 'manager-modal'; // manager-field",
  };
  assert.equal(retiredTokenLines(live).length, 1, 'a string after a URL is still live code');
});

// The class tokens a Svelte template writes, as text or as string literals in an array it binds.
function writtenClassTokens(source, file) {
  const ast = parse(source, { modern: true });
  const literalsOf = (name) => {
    const tokens = [];
    const visit = (node, parentIsArray) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const child of node) visit(child, parentIsArray);
        return;
      }
      if (node.type === 'Literal' && typeof node.value === 'string' && parentIsArray) {
        tokens.push(...node.value.split(/\s+/u));
      }
      for (const [key, child] of Object.entries(node)) {
        if (key !== 'parent') visit(child, node.type === 'ArrayExpression' && key === 'elements');
      }
    };
    const declarations = ast.instance?.content.body.flatMap((statement) =>
      statement.type === 'VariableDeclaration' ? statement.declarations : []
    );
    for (const declaration of declarations ?? []) {
      if (declaration.id.name === name) visit(declaration.init, false);
    }
    return tokens;
  };
  const tokens = [];
  walkTemplate(ast.fragment, (element) => {
    const attribute = element.attributes.find((item) => item.name === 'class');
    if (!attribute || attribute.value === true) return;
    for (const part of [attribute.value].flat()) {
      if (part.type === 'Text') tokens.push(...part.data.split(/\s+/u));
      else if (part.expression?.type === 'Identifier')
        tokens.push(...literalsOf(part.expression.name));
    }
  });
  assert.ok(tokens.length > 0, `${file} writes no class this reader can see`);
  return tokens.filter(Boolean);
}

test('each retired class’s root is written by its primitive’s template', () => {
  for (const [token, { root, primitive }] of Object.entries(RETIRED_CLASSES)) {
    const written = writtenClassTokens(readFileSync(join(repoRoot, primitive), 'utf8'), primitive);
    assert.ok(
      written.includes(root),
      `${primitive} does not write \`${root}\`, which replaced \`${token}\``
    );
  }
});

test('the root reader reds when a template stops writing its root', () => {
  const composed = (literals) =>
    [
      '<script>',
      `  const classes = $derived([${literals}, extraClass]);`,
      '</script>',
      '<b class={classes}></b>',
    ].join('\n');
  const read = (literals) => writtenClassTokens(composed(literals), 'Synthetic.svelte');
  assert.ok(read("'fabricate-button', 'is-size-38'").includes('fabricate-button'));
  assert.ok(!read("'is-size-38'").includes('fabricate-button'), 'the reader still finds it');
});
