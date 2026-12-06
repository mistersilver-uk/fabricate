/**
 * Proof for the brittle-reference shapes: every shape code planted as a positive, every exclusion
 * with a negative, the allowed IDs and phases read from synthetic trees, and the prefilter.
 * Planted samples live in data strings, which the guard never reads.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  brittleHitsIn,
  declaredIds,
  dedupeHits,
  declaredPhases,
  findHits,
  passesPrefilter,
  readAllowed,
} from '../scripts/lib/brittleReferences.js';

const SPEC_FILE = 'openspec/specs/mounts/spec.md';
const NONE = readAllowed({ specTexts: {}, codeTexts: {} });

const ids = (count) =>
  Array.from({ length: count }, (_, index) => `| M${index + 1} | row | text |`);
const SPEC_TEXTS = { [SPEC_FILE]: `${ids(22).join('\n')}\n\n## D100 Gathering\n` };
const CODE = {
  'scripts/lib/map.js': "export const A = 'phase-D0';\nexport const B = 'phase-e';\n",
};
const ALLOWED = readAllowed({ specTexts: SPEC_TEXTS, codeTexts: CODE });

/** The shape codes hit by one segment of `text` read as `context`. */
function codesOf(context, text, { file = 'src/a.js', allowed = NONE } = {}) {
  return findHits({ file, line: 1, context, text }, allowed).map((hit) => hit.shape);
}

const POSITIVES = [
  ['issue-citation', 'see issue 1234 here'],
  ['issue-citation', 'issues 12, 34 and 56'],
  ['issue-citation', 'issue-123 shape'],
  ['issue-citation', 'issue #5'],
  ['issue-citation', 'PR 99'],
  ['issue-citation', 'pull request #12'],
  ['issue-citation', 'github.com/o/r/issues/77'],
  ['issue-citation', 'github.com/o/r/pull/78'],
  ['issue-citation', 'pre-1234 shape'],
  ['issue-citation', 'post-#1234 shape'],
  ['issue-citation', 'fixes #1234'],
  ['issue-citation', 'fixes #12345'],
  ['line-reference', 'at src/a.js:12'],
  ['line-reference', 'at tools/a.ts:3'],
  ['line-reference', 'in ci.yml:3'],
  ['line-reference', 'the spec.md:44 row'],
  ['line-reference', 'the call (:42)'],
  ['line-reference', 'see line 7'],
  ['line-reference', 'see lines 7 to 9'],
  ['line-reference', 'the proto:12 row'],
  ['review-label', 'finding AD25'],
  ['review-label', 'finding QE9'],
  ['review-label', 'finding UX12a'],
  ['review-label', 'finding D-026'],
  ['review-label', 'finding T-123'],
  ['review-label', 'finding C12'],
  ['review-label', 'finding F1a'],
  ['review-label', 'finding M23'],
  ['review-label', 'in round 2'],
  ['review-label', 'in revision 3'],
  ['review-label', 'the review round'],
  ['review-label', 'the parity round'],
  ['review-label', 'QE r3'],
  ['review-label', 'item 1234 r2'],
  ['review-label', 'the fix (r2)'],
  ['review-label', 'see AC-3'],
  ['review-label', 'see criterion 4'],
  ['review-label', 'the Gap-list row'],
  ['review-label', 'Phase 1: do'],
  ['review-label', 'Phase B'],
  ['review-label', 'Phase 2a'],
  ['ruling-citation', 'per ruling M13'],
  ['ruling-citation', 'per rulings M1 and M2'],
  ['ruling-citation', 'ruled 2026-01-02'],
  ['ruling-citation', 'the maintainer ruling'],
  ['ruling-citation', 'the maintainer ruling M13'],
];

test('every shape code has a planted positive', () => {
  for (const [code, text] of POSITIVES) {
    assert.ok(
      codesOf('comment', text).includes(code),
      `${code} must match ${JSON.stringify(text)}`
    );
  }
  const covered = new Set(POSITIVES.map(([code]) => code));
  for (const code of ['issue-citation', 'line-reference', 'review-label', 'ruling-citation']) {
    assert.ok(covered.has(code), `${code} needs a positive`);
  }
});

test('title-issue-lead reads only a title, and only when the number leads it', () => {
  for (const text of [
    '1234: fix',
    '1234/2 fix',
    '1234 r2',
    '1234 Fix it',
    ' 123 Fix',
    '\n 1234: fix',
  ]) {
    assert.ok(codesOf('title', text).includes('title-issue-lead'), `title ${text}`);
  }
  for (const text of ['covers 1234: fix', '12 Fix', '1234 fix']) {
    assert.ok(!codesOf('title', text).includes('title-issue-lead'), `title ${text}`);
  }
  assert.deepEqual(codesOf('comment', '1234: fix'), []);
});

test('title-issue-lead reads the first chunk of a template title only', () => {
  const chunk = (lead) => ({
    file: 'tests/a.test.js',
    line: 1,
    context: 'title',
    text: ' 100 Items',
    lead,
  });
  assert.deepEqual(
    findHits(chunk(true), NONE).map((hit) => hit.shape),
    ['title-issue-lead']
  );
  assert.deepEqual(findHits(chunk(false), NONE), []);
  const found = brittleHitsIn('tests/a.test.js', 'test(`${count} 100 Items`, () => {});', NONE);
  assert.deepEqual(found, []);
});

test('spec-provenance reads only prose under openspec/specs', () => {
  const prose = [
    "the maintainer's ruling",
    "the maintainer's parity ruling",
    'the Driver ruling',
    'the M5 ruling',
    'maintainer feedback: do',
    'a rule (maintainer decision)',
    'a rule (maintainer parity)',
  ];
  for (const text of prose) {
    assert.ok(codesOf('prose', text, { file: SPEC_FILE }).includes('spec-provenance'), text);
    assert.deepEqual(codesOf('prose', text, { file: 'docs/a.md' }), [], `outside specs: ${text}`);
    assert.deepEqual(codesOf('comment', text, { file: SPEC_FILE }), [], `comment: ${text}`);
  }
  for (const text of [
    '(maintainer-only)',
    '(the maintainer)',
    'a design ruling',
    'only a maintainer decision may',
  ]) {
    assert.deepEqual(codesOf('prose', text, { file: SPEC_FILE }), [], text);
  }
});

test('a string reads only the word-based shapes', () => {
  const words = [
    'issue 1234',
    'issues 1 and 2',
    'PR 12',
    'pull request 12',
    'a.md:3',
    'proto:9',
    'github.com/o/r/pull/9',
    'ruling M13',
    'ruled 2026-01-02',
    'maintainer ruling',
    'Gap-list row',
    'AC-2',
    'criterion 4',
    'review round',
    'parity round',
  ];
  for (const text of words) assert.notDeepEqual(codesOf('string', text), [], `string ${text}`);
  const data = [
    '#1234',
    'issue-123',
    'src/a.js:12',
    '(:4)',
    'line 7',
    'AD25',
    'round 2',
    'Phase B',
  ];
  for (const text of data) assert.deepEqual(codesOf('string', text), [], `string ${text}`);
});

test('a citation that wraps across a comment line break is one hit at its own line', () => {
  const wrapped = [
    ' see issue\n 1234',
    ' see PR\n * 99',
    ' a\n see issue\n // 12',
    ' see issue\n # 12',
    ' see pull\n * request 12',
    ' see PR\n * #12',
    ' in\n * round 2',
    ' in\n * revision 2',
    ' the review\n * round',
    ' the parity\n * round',
    ' the Gap-list\n * rows',
    ' ruled\n * 2026-01-02',
    ' the maintainer\n * ruling',
    ' rulings\n * M1 and M2',
    ' see\n * criterion 4',
    ' in Phase\n * B',
    ' see line\n * 7',
    ' PR#12 and issue#12',
  ];
  for (const text of wrapped) {
    assert.ok(codesOf('comment', text).length > 0, JSON.stringify(text));
  }
  const [hit] = findHits(
    { file: 'src/a.js', line: 10, context: 'comment', text: ' a\n see PR\n 99' },
    NONE
  );
  assert.equal(hit.line, 11);
});

test('a wrapped spec-provenance shape is read under the specs', () => {
  for (const text of [
    "the maintainer's\n * ruling",
    '(maintainer\n * decision)',
    'the Driver\n ruling',
  ]) {
    assert.ok(codesOf('prose', text, { file: SPEC_FILE }).includes('spec-provenance'), text);
  }
});

const NEGATIVES = [
  '#333',
  '#1111',
  '#11111',
  '#99999',
  'item #2',
  'the #3 spot',
  '#A1b',
  '0xA1b',
  'color #1234ab',
  '&#8212; dash',
  '#123456',
  'A4 paper',
  'Q1 Q2 Q3 Q4',
  'success criterion 2.5.8',
  'D4 D6 D8 D10 D12 D20 D100 F10 F11 F12 F1 F9',
  'roll 2d6 and d20',
  'clause (a) and (b)',
  'ratchet-exempt(duplication)',
  'CAPTURE_PHASE_D0 constant',
  'ad25 a1 n1 r2 q9',
  'pr is fine, issue tracker, line of sight, the round table',
  'Step 1: first then Step 2: next',
  'prNumber = 1133',
  'a maintainer decision may only',
  'width 12px; 8 + 4 = 12; 0x1F',
  'maintainer-only (the maintainer)',
  'pre-12 and pre-1.0 and post-2',
  'D-123456 and T-1234',
];

test('the pattern-level exclusions never match', () => {
  for (const text of NEGATIVES) assert.deepEqual(codesOf('comment', text), [], text);
});

test('a spec-declared ID is exempt from review-label only', () => {
  for (let index = 1; index <= 22; index += 1) {
    assert.deepEqual(codesOf('comment', `the mount M${index} row`, { allowed: ALLOWED }), []);
  }
  assert.deepEqual(codesOf('comment', 'D100 dice', { allowed: ALLOWED }), []);
  assert.deepEqual(codesOf('comment', 'M23 is new', { allowed: ALLOWED }), ['review-label']);
  const cited = codesOf('comment', 'the maintainer ruling M13', { allowed: ALLOWED });
  assert.ok(cited.includes('ruling-citation'), 'the declared mount code does not hide the ruling');
  assert.ok(!cited.includes('review-label'));
  assert.ok(codesOf('comment', 'M13 row', { allowed: NONE }).includes('review-label'));
});

test('declared IDs come from table first cells and heading first tokens only', () => {
  const read = declaredIds({
    'a.md':
      '| AB-12 | x |\n|  `C1x` | y |\n| not | z |\n## QE5 Heading\nprose cites A99 here\n| x | M7 |',
  });
  assert.deepEqual(
    [...read].sort((a, b) => a.localeCompare(b)),
    ['AB-12', 'C1x', 'QE5']
  );
});

test('a phase is declared by a phase literal in code, and only by that', () => {
  const declared = declaredPhases({
    'src/a.js': "// phase-1 here\nconst a = 'phase-D0'; const c = 'phase-E'; const d = 'x';",
    'scripts/foundry-smoke/scenarios/b.mjs': "export const B = 'phase-B'; const n = `phase-C`;",
    'scripts/foundry-smoke/scenarios/c.mjs':
      "const f = 'phase-F'; const x = `phase-${n}`; const y = `phase-9${n}`;",
    'tests/a.test.js': "const t = 'phase-T';",
    'docs/a.js': "const t = 'phase-Z';",
  });
  assert.deepEqual(
    [...declared].sort((a, b) => a.localeCompare(b)),
    ['B', 'C', 'D0', 'E', 'F']
  );
  assert.deepEqual(codesOf('comment', 'Phase E and Phase D0 and D0', { allowed: ALLOWED }), []);
  assert.deepEqual(codesOf('comment', 'Phase F follows', { allowed: ALLOWED }), ['review-label']);
  assert.deepEqual(codesOf('comment', 'Phase 1: first', { allowed: ALLOWED }), ['review-label']);
});

test('an undeclared phase is a hit in HTML prose and passes in a string segment', () => {
  assert.deepEqual(brittleHitsIn('src/a.js', "const m = 'Phase 3 ships';", ALLOWED), []);
  assert.deepEqual(
    brittleHitsIn('p.html', '<p>Phase 3 ships and Phase E</p>', ALLOWED).map((hit) => hit.shape),
    ['review-label']
  );
});

test('a hit is reported once per file, line and shape code', () => {
  const hit = { file: 'a', line: 1, shape: 'issue-citation', excerpt: 'x' };
  const other = { ...hit, shape: 'line-reference' };
  assert.deepEqual(dedupeHits([hit, { ...hit, excerpt: 'y' }, other, { ...hit, line: 2 }]), [
    hit,
    other,
    { ...hit, line: 2 },
  ]);
});

test('data never reaches a pattern, in a test file or a scanner fixture', () => {
  const source = [
    "const fixture = { at: 'src/a.js:12', merge: 'Merge pull request #2950' };",
    'const prNumber = 1133;',
    "assert.equal(fixture.at, 'src/a.js:12', 'the fixture holds');",
    "test('reads the fixture', () => {});",
    '',
  ].join('\n');
  assert.deepEqual(brittleHitsIn('tests/a.test.js', source, ALLOWED), []);
  assert.deepEqual(brittleHitsIn('tests/a.json', '{"x": "see issue 1234"}', ALLOWED), []);
});

test('a title, a message, a comment and a source string each carry a hit', () => {
  const test_ =
    "test('covers PR 99', () => {\n  assert.ok(true, 'see issue 1234');\n});\n// at src/a.js:4\n";
  const found = brittleHitsIn('tests/a.test.js', test_, ALLOWED);
  assert.deepEqual(
    found.map((hit) => [hit.line, hit.shape]),
    [
      [4, 'line-reference'],
      [1, 'issue-citation'],
      [2, 'issue-citation'],
    ]
  );
  const code = brittleHitsIn('src/a.js', "const m = 'proto:12';\n", ALLOWED);
  assert.deepEqual(
    code.map((hit) => hit.shape),
    ['line-reference']
  );
  assert.equal(code[0].excerpt, 'proto:12');
});

test('a reworded step list passes and a leftover phase-numbered step is a hit', () => {
  assert.deepEqual(brittleHitsIn('src/a.js', '// Step 1: read\n// Step 2: write\n', ALLOWED), []);
  const left = brittleHitsIn('src/a.js', '// Phase 1: read\n// Step 2: write\n', ALLOWED);
  assert.deepEqual(
    left.map((hit) => [hit.line, hit.shape]),
    [[1, 'review-label']]
  );
});

test('every planted shape passes the prefilter, and a plain file does not', () => {
  for (const [code, text] of POSITIVES) {
    assert.ok(passesPrefilter('src/a.js', `// ${text}\n`), `${code} must pass: ${text}`);
  }
  for (const text of ['1234: fix', "the maintainer's ruling", 'maintainer feedback: x']) {
    assert.ok(passesPrefilter('src/a.js', text), text);
  }
  assert.ok(!passesPrefilter('src/a.js', 'const total = items.length;\n'));
});

test('a test file passes the prefilter on an assert call alone', () => {
  const plain = 'assert.equal(a, b);\n';
  assert.ok(passesPrefilter('tests/a.test.js', plain));
  assert.ok(!passesPrefilter('src/a.js', plain));
  assert.ok(!passesPrefilter('tests/a.test.js', 'const asserted = 1;\n'));
});
