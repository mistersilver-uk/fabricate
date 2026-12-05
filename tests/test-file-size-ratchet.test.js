/**
 * Bounds the oversized test and View Lab case files against the base commit on whole-file size
 * only (issue 3172), in the `file-size` family, so its markers apply. `describe` and `it`
 * callbacks are functions, so a function gate would fail every test added to a large suite.
 */
import assert from 'node:assert/strict';
import { extname } from 'node:path';
import test, { after } from 'node:test';

import { compareToBase, reportComparison } from './helpers/mergeBaseRatchet.js';
import { collectWorkingTreeSources } from './helpers/sourceScan.js';
import { FAMILY, SCANNED_EXTENSIONS, SRC_FILE_SIZE_GATE } from './helpers/srcFileSizeGate.js';
import { createTempGitRepo } from './helpers/temp-git-repo.js';
import {
  FILE_THRESHOLDS,
  markerOnlyLines,
  measureModuleFunctions,
  oversized,
  physicalLines,
  thresholdOf,
} from './helpers/unitSizes.js';

const CORPUS_ROOTS = Object.freeze(['tests', 'scripts/lib/view-lab-cases']);

/** Below this the scan is truncated rather than clean; the corpus holds ~2,390 scanned files. */
const SCAN_FLOOR_TESTS = 1900;

const GUIDANCE =
  `A test or View Lab case file is oversized past ${FILE_THRESHOLDS['.js']} lines (.js, .mjs) ` +
  `or ${FILE_THRESHOLDS['.svelte']} (.svelte); its functions are not measured. "is new" means a ` +
  'file crossed its threshold in this change, "rose" that an oversized one grew: move a cohesive ' +
  'group of tests or cases into a sibling file instead of adding to the large one.';

const inCorpus = (file) =>
  CORPUS_ROOTS.some((root) => file.startsWith(`${root}/`)) &&
  SCANNED_EXTENSIONS.includes(extname(file));

/** Every listed file's physical lines, less the lines that are only a marker. */
function measureFiles(readFile, listFiles) {
  return listFiles().flatMap((file) => {
    const text = readFile(file);
    if (text === undefined) return [];
    const amount = physicalLines(text) - markerOnlyLines(text).length;
    return [{ file, id: 'file', amount, lines: [1], limit: thresholdOf(file) }];
  });
}

const pairFiles = (baseEntries, headEntries) => ({
  base: baseEntries.filter(oversized),
  head: headEntries.filter(oversized),
});

const compareTestFileSizes = (options = {}) =>
  compareToBase({
    family: FAMILY,
    corpusRoot: '.',
    include: inCorpus,
    measure: measureFiles,
    pair: pairFiles,
    ...options,
  });

test('no test or View Lab case file became oversized or grew against the base commit', (t) => {
  const result = reportComparison(t, compareTestFileSizes(), GUIDANCE);
  if (result.compared) t.diagnostic(`compared ${result.changedCount} changed path(s)`);
});

test('the measurement still sees the whole test corpus and its oversized files', (t) => {
  const corpus = collectWorkingTreeSources([...CORPUS_ROOTS], [...SCANNED_EXTENSIONS]);
  const files = Object.keys(corpus);
  const big = measureFiles(
    (file) => corpus[file],
    () => files
  )
    .filter(oversized)
    .sort((left, right) => right.amount - left.amount);
  t.diagnostic(`${files.length} files scanned, ${big.length} oversized`);
  for (const entry of big.slice(0, 5)) t.diagnostic(`${entry.file}: ${entry.amount}`);
  assert.ok(files.length > SCAN_FLOOR_TESTS, `only ${files.length} files scanned`);
  assert.ok(
    big.length > 0,
    'no oversized file found; a truncated scan would look exactly like this'
  );
});

const repos = [];
after(() => {
  for (const repo of repos) repo.dispose();
});

/** A repository whose first commit holds `files`; each gate compares its working tree with it. */
function testRepo(files) {
  const repo = createTempGitRepo('test-file-size-ratchet-');
  repos.push(repo);
  repo.write(files);
  const first = repo.commitAll('base');
  const options = { cwd: repo.dir, env: { RATCHET_BASE: first } };
  return {
    git: repo.git,
    write: repo.write,
    compare: () => compareTestFileSizes(options),
    compareSrc: () => compareToBase({ ...SRC_FILE_SIZE_GATE, ...options }),
  };
}

const filler = (count) => 'void 0;\n'.repeat(count);
const markup = (count) => '<p>x</p>\n'.repeat(count);
const EXEMPT = ['ratchet', 'exempt(file-size):'].join('-');

/** A test file holding one `it` callback that spans exactly `size` physical lines. */
const itCallback = (size) => `it('x', () => {\n${'  void 0;\n'.repeat(size - 2)}});\n`;

/** A module holding one exported function that spans exactly `size` physical lines. */
const srcFunction = (size) => `export function long() {\n${'  void 0;\n'.repeat(size - 2)}}\n`;

test('wiring: a test, case or fixture file that crosses or grows past its threshold fails', (t) => {
  const repo = testRepo({
    'tests/a.test.js': filler(820),
    'scripts/lib/view-lab-cases/c.js': filler(820),
  });
  repo.write({ 'tests/b.js': filler(800), 'tests/fixtures/X.svelte': markup(500) });
  assert.deepEqual(repo.compare().failures, []);
  repo.write({
    'tests/a.test.js': filler(821),
    'tests/b.js': filler(801),
    'scripts/lib/view-lab-cases/c.js': filler(821),
    'tests/fixtures/X.svelte': markup(501),
  });
  const result = repo.compare();
  assert.deepEqual(result.failures, [
    'scripts/lib/view-lab-cases/c.js: file rose from 820 to 821',
    'tests/a.test.js: file rose from 820 to 821',
    'tests/b.js: file is new (801)',
    'tests/fixtures/X.svelte: file is new (501)',
  ]);
  assert.throws(() => reportComparison(t, result, GUIDANCE), {
    message: /file-size: 4 regression[\s\S]*its functions are not measured/,
  });
});

test('a long `it` callback is not reported, while `src/` still fails on a long function', () => {
  const repo = testRepo({ 'tests/grown.test.js': filler(820), 'src/keep.js': filler(5) });
  repo.write({
    'tests/long.test.js': itCallback(150),
    'tests/grown.test.js': filler(821),
    'src/a.js': srcFunction(150),
  });
  const result = repo.compare();
  assert.equal(result.compared, true);
  assert.deepEqual(result.failures, ['tests/grown.test.js: file rose from 820 to 821']);
  assert.deepEqual(repo.compareSrc().failures, ['src/a.js: function long is new (150)']);
});

test('a shrink passes and is reported as shrank, while a grown sibling still fails', () => {
  const repo = testRepo({ 'tests/a.test.js': filler(900), 'tests/b.test.js': filler(820) });
  repo.write({ 'tests/a.test.js': filler(850) });
  const shrunk = repo.compare();
  assert.equal(shrunk.compared, true);
  assert.deepEqual(shrunk.failures, []);
  assert.deepEqual(shrunk.shrank, ['tests/a.test.js: file fell from 900 to 850']);
  repo.write({ 'tests/b.test.js': filler(821) });
  const grown = repo.compare();
  assert.equal(grown.compared, true);
  assert.deepEqual(grown.failures, ['tests/b.test.js: file rose from 820 to 821']);
  assert.deepEqual(grown.shrank, ['tests/a.test.js: file fell from 900 to 850']);
});

test('a reasoned head marker exempts a file, and an empty one fails', () => {
  const repo = testRepo({ 'tests/a.test.js': filler(5), 'tests/b.test.js': filler(5) });
  repo.write({
    'tests/a.test.js': `// ${EXEMPT} one table of cases\n${filler(900)}`,
    'tests/b.test.js': `// ${EXEMPT}\n${filler(900)}`,
  });
  const result = repo.compare();
  assert.deepEqual(result.exempted, ['tests/a.test.js: file is new (900): one table of cases']);
  assert.deepEqual(result.failures, [
    'tests/b.test.js: file is new (900); its ratchet-exempt marker gives no reason',
    'tests/b.test.js:1 has a ratchet-exempt(file-size) marker with no reason; write why the ' +
      'regression is legitimate after the colon',
  ]);
});

test('an oversized file renamed with git mv passes unless it grew', () => {
  const repo = testRepo({ 'tests/old.test.js': filler(820) });
  repo.git('mv', 'tests/old.test.js', 'tests/new.test.js');
  assert.deepEqual(repo.compare().failures, []);
  repo.write({ 'tests/new.test.js': filler(821) });
  assert.deepEqual(repo.compare().failures, ['tests/new.test.js: file rose from 820 to 821']);
});

test('a split passes when the oversized file shrinks and its new sibling is within the threshold', () => {
  const repo = testRepo({ 'tests/big.test.js': filler(900) });
  repo.write({ 'tests/big.test.js': filler(850), 'tests/big-part.test.js': filler(800) });
  const result = repo.compare();
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.shrank, ['tests/big.test.js: file fell from 900 to 850']);
  repo.write({ 'tests/big-part.test.js': filler(801) });
  assert.deepEqual(repo.compare().failures, ['tests/big-part.test.js: file is new (801)']);
});

test('a .json or .css change under tests/ is skipped as corpus-unchanged', () => {
  const repo = testRepo({ 'tests/a.json': '{}\n', 'tests/a.css': 'a {}\n', 'src/a.js': '' });
  repo.write({ 'tests/a.json': '{"a": 1}\n', 'tests/a.css': 'b {}\n', 'src/a.js': filler(900) });
  assert.equal(repo.compare().skipped, 'corpus-unchanged');
  repo.write({ 'tests/a.js': filler(801) });
  const live = repo.compare();
  assert.equal(live.compared, true);
  assert.deepEqual(live.failures, ['tests/a.js: file is new (801)']);
});

test('an unparsable oversized .js fixture is measured without parsing', () => {
  const broken = '}{ (\n'.repeat(801);
  assert.throws(() => measureModuleFunctions(broken), 'the fixture does not parse');
  const repo = testRepo({ 'tests/keep.js': '' });
  repo.write({ 'tests/fixtures/broken.js': broken });
  assert.deepEqual(repo.compare().failures, ['tests/fixtures/broken.js: file is new (801)']);
});
