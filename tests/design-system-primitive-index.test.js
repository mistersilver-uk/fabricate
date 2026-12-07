/**
 * The primitive routing index names every library primitive, routes each to a path the manifest
 * records for it and to a real `### Requirement:` heading, and stays within its line budget.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DESIGN_SYSTEM_PRIMITIVES,
  NOT_A_PRIMITIVE,
} from '../scripts/lib/designSystemPrimitives.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import {
  parseDesignLibrary,
  primitiveNamesIn,
  readDesignLibrary,
} from './helpers/designLibrary.js';

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const INDEX_PATH = '.agents/skills/fabricate-ux-designer/references/primitive-index.md';

/** The most lines the index may hold, counted without its trailing newline. */
const MAX_INDEX_LINES = 150;

/** A raw `<h4>` element and the body the parser decodes. */
const RAW_H4 = /<h4\b[^>]*>([\s\S]*?)<\/h4>/g;

/** Literal markup opening with a capital: the parser drops it, so the name never reaches a count. */
const LITERAL_NAME = /<([A-Z][A-Za-z0-9]*)/g;

/**
 * The index's table rows, header and separator rows excluded.
 *
 * @param {string} indexText the index's Markdown
 * @returns {{ names: string[], paths: string[], heading: string, target: boolean }[]}
 */
function indexRows(indexText) {
  return indexText
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
    )
    .filter((cells) => cells[1] !== 'Primitive' && !/^-+$/.test(cells[0]))
    .map(([, primitive, paths, , heading]) => ({
      names: primitiveNamesIn(primitive),
      paths: [...paths.matchAll(/`([^`]+)`/g)].map((match) => match[1]),
      heading,
      target: primitive.includes('(target)'),
    }));
}

/** @returns {Map<string, Set<string>>} each manifest name against the paths its rows record */
function recordedPaths(primitives) {
  const byName = new Map();
  for (const row of primitives) {
    if (row.library === null) continue;
    for (const name of primitiveNamesIn(row.library)) {
      if (!byName.has(name)) byName.set(name, new Set());
      byName.get(name).add(row.path);
    }
  }
  return byName;
}

/** @returns {string[]} names a block's own or per-name status marks `target` */
function targetNames(library) {
  return library.blocks.flatMap((block) =>
    block.names.filter((name) => (block.perNameStatus[name] ?? block.status) === 'target')
  );
}

/** @returns {string[]} findings for row paths the manifest does not record for that row's names */
function pathFindings(rows, byName) {
  return rows.flatMap((row) => {
    const owned = row.names.map((name) => byName.get(name) ?? new Set());
    const foreign = row.paths
      .filter((file) => owned.every((paths) => !paths.has(file)))
      .map((file) => `path:${row.names.join('+')}:${file}`);
    const unpathed = row.names.filter(
      (name, at) => owned[at].size > 0 && row.paths.every((file) => !owned[at].has(file))
    );
    return [...foreign, ...unpathed.map((name) => `unpathed:${name}`)];
  });
}

/** @returns {string[]} anchor findings for each count the gate relies on being above zero */
function anchorFindings(library, indexNames, rows) {
  const anchors = {
    'library-headings': library.headingCount,
    'library-names': library.names.length,
    'index-names': indexNames.size,
    'index-paths': rows.flatMap((row) => row.paths).length,
  };
  return Object.entries(anchors)
    .filter(([, count]) => count === 0)
    .map(([anchor]) => `anchor:${anchor}`);
}

/**
 * Every way the index text disagrees with the library markup, the manifest rows (members and
 * recorded non-members alike) and the spec text. Pure: it reads nothing but its inputs.
 *
 * @returns {string[]} finding keys in code-point order, empty when the index is complete
 */
function checkIndex({ indexText, libraryHtml, primitives, specText }) {
  const library = parseDesignLibrary(libraryHtml);
  const libraryNames = new Set(library.names);
  const indexNames = new Set(primitiveNamesIn(indexText));
  const rows = indexRows(indexText);
  const headings = new Set([...specText.matchAll(/^### Requirement: (.+)$/gm)].map((m) => m[1]));
  const targets = new Set(targetNames(library));
  const marked = new Set(rows.flatMap((row) => (row.target ? row.names : [])));
  const lineCount = indexText.replace(/\n$/, '').split('\n').length;
  const literals = [...libraryHtml.matchAll(RAW_H4)].flatMap((match) =>
    [...match[1].matchAll(LITERAL_NAME)].map((name) => name[1])
  );

  return [
    ...[...libraryNames].filter((name) => !indexNames.has(name)).map((name) => `missing:${name}`),
    ...[...indexNames].filter((name) => !libraryNames.has(name)).map((name) => `stale:${name}`),
    ...pathFindings(rows, recordedPaths(primitives)),
    ...rows.filter((row) => !headings.has(row.heading)).map((row) => `heading:${row.heading}`),
    ...[...libraryNames]
      .filter((name) => targets.has(name) !== marked.has(name))
      .map((name) => `target:${name}`),
    ...(lineCount > MAX_INDEX_LINES ? [`lines:${lineCount}`] : []),
    ...anchorFindings(library, indexNames, rows),
    ...literals.map((name) => `literal-h4:${name}`),
  ].sort(byCodePoint);
}

const TREE = {
  indexText: readFileSync(path.join(REPO_ROOT, INDEX_PATH), 'utf8'),
  libraryHtml: readDesignLibrary(),
  primitives: [...DESIGN_SYSTEM_PRIMITIVES, ...NOT_A_PRIMITIVE],
  specText: readFileSync(path.join(REPO_ROOT, 'openspec/specs/design-system/spec.md'), 'utf8'),
};

/**
 * `text` with exactly one occurrence of `from` replaced, so a control never runs unperturbed.
 *
 * @returns {string} the mutated text
 */
function replacedOnce(text, from, to) {
  assert.equal(text.split(from).length - 1, 1, `expected exactly one ${JSON.stringify(from)}`);
  return text.replace(from, to);
}

/** The index padded with name-free prose lines to exactly `count` lines. */
function indexOfLength(count) {
  const lines = TREE.indexText.replace(/\n$/, '').split('\n');
  assert.ok(lines.length <= count, 'the index already exceeds the padded length');
  return `${[...lines, ...Array.from({ length: count - lines.length }, () => 'Filler.')].join('\n')}\n`;
}

/** The library with one extra block whose `<h4>` holds `heading` verbatim. */
function libraryWithHeading(heading) {
  const block = `<div class="spec"><div class="spec-head"><h4>${heading}</h4></div></div>`;
  return replacedOnce(TREE.libraryHtml, '</body>', `${block}</body>`);
}

const TREE_ROWS = indexRows(TREE.indexText);
const RECORDED = recordedPaths(TREE.primitives);
/** A shipped row with one name and one path, the subject every seeded offender perturbs. */
const SUBJECT = TREE_ROWS.find(
  (row) => row.names.length === 1 && row.paths.length === 1 && !row.target
);
const SUBJECT_NAME = SUBJECT.names[0];
const SUBJECT_LINE = TREE.indexText
  .split('\n')
  .find((line) => line.startsWith('|') && line.includes(`\`<${SUBJECT_NAME}>\``));
/** A path the manifest records for some other row but not for the subject's name. */
const FOREIGN_PATH = TREE_ROWS.flatMap((row) => row.paths).find(
  (file) => !RECORDED.get(SUBJECT_NAME).has(file)
);

/** The tree's index with the subject's table line rewritten by `rewrite`. */
function withSubjectLine(rewrite) {
  return replacedOnce(TREE.indexText, SUBJECT_LINE, rewrite(SUBJECT_LINE));
}

test('the index on the tree is complete, routed and within budget', () => {
  assert.deepEqual(checkIndex(TREE), []);
});

test('a library name missing from the index fails', () => {
  const indexText = replacedOnce(TREE.indexText, `${SUBJECT_LINE}\n`, '');
  assert.deepEqual(checkIndex({ ...TREE, indexText }), [`missing:${SUBJECT_NAME}`]);
});

test('an index name the library does not yield fails', () => {
  const indexText = `${TREE.indexText}Also \`<Ghost>\`.\n`;
  assert.deepEqual(checkIndex({ ...TREE, indexText }), ['stale:Ghost']);
});

test('a path the manifest does not record for that row’s name fails', () => {
  const indexText = withSubjectLine((line) =>
    replacedOnce(line, `\`${SUBJECT.paths[0]}\``, `\`${FOREIGN_PATH}\``)
  );
  assert.deepEqual(checkIndex({ ...TREE, indexText }), [
    `path:${SUBJECT_NAME}:${FOREIGN_PATH}`,
    `unpathed:${SUBJECT_NAME}`,
  ]);
});

test('a heading that is not a spec requirement fails', () => {
  const renamed = `${SUBJECT.heading} (renamed)`;
  const indexText = withSubjectLine((line) =>
    replacedOnce(line, `| ${SUBJECT.heading} |`, `| ${renamed} |`)
  );
  assert.deepEqual(checkIndex({ ...TREE, indexText }), [`heading:${renamed}`]);
});

test('a target marking that disagrees with the library fails', () => {
  const indexText = withSubjectLine((line) =>
    replacedOnce(line, `\`<${SUBJECT_NAME}>\``, `\`<${SUBJECT_NAME}>\` (target)`)
  );
  assert.deepEqual(checkIndex({ ...TREE, indexText }), [`target:${SUBJECT_NAME}`]);
});

test('the line budget admits 150 lines and refuses 151', () => {
  assert.deepEqual(checkIndex({ ...TREE, indexText: indexOfLength(MAX_INDEX_LINES) }), []);
  assert.deepEqual(checkIndex({ ...TREE, indexText: indexOfLength(MAX_INDEX_LINES + 1) }), [
    `lines:${MAX_INDEX_LINES + 1}`,
  ]);
});

test('a library with no names fails its anchors rather than passing vacuously', () => {
  const findings = checkIndex({
    ...TREE,
    libraryHtml: '<!doctype html><html><body></body></html>',
  });
  assert.deepEqual(
    findings.filter((finding) => finding.startsWith('anchor:')),
    ['anchor:library-headings', 'anchor:library-names']
  );
});

test('an empty index fails its anchors rather than passing vacuously', () => {
  const findings = checkIndex({ ...TREE, indexText: '' });
  assert.deepEqual(
    findings.filter((finding) => finding.startsWith('anchor:')),
    ['anchor:index-names', 'anchor:index-paths']
  );
});

test('an entity-escaped heading counts as a library name', () => {
  assert.deepEqual(checkIndex({ ...TREE, libraryHtml: libraryWithHeading('&lt;Foo&gt;') }), [
    'missing:Foo',
  ]);
});

test('a literal capitalised tag in an h4, which the parser drops, fails', () => {
  assert.deepEqual(checkIndex({ ...TREE, libraryHtml: libraryWithHeading('<Foo>') }), [
    'literal-h4:Foo',
  ]);
});
