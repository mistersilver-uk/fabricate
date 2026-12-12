/**
 * The problems `lab:check` finds on a page or a catalogue, held as `{ code, ...data }` records
 * so each is told apart by its code and the values the test supplied, never by its wording.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { PRIMITIVE_LAB_PROBLEM_CODES as PROBLEM } from '../scripts/lib/primitiveLabErrors.js';
import {
  findLiveLabelProblems,
  findMountProblems,
  findPartialProblems,
  findSectionProblems,
  findUnstableSizes,
  findUnwidenedInsetSpecimens,
  findWideBesideSpecimens,
  renderProblem,
} from '../scripts/lib/primitiveLabProblems.js';
import {
  describeLiveLabelMismatch,
  describeMountFailure,
  describePartialMismatch,
  describeSectionMismatch,
  describeUnstableSizes,
  describeUnwidenedInsetSpecimens,
  describeWideBesideSpecimens,
} from '../scripts/lib/primitiveLabSmoke.js';

test('the mounted-set comparison catches a count, an identity and a multiplicity disagreement', () => {
  const expected = ['a.svelte', 'b.svelte'];
  assert.deepEqual(
    findMountProblems({ expected, mounted: [...expected], reported: 2 }),
    [],
    'an agreeing page must produce no failure'
  );
  assert.equal(describeMountFailure({ expected, mounted: [...expected], reported: 2 }), null);
  const never = findMountProblems({ expected, mounted: ['a.svelte'], reported: 1 });
  assert.deepEqual(
    never.map((problem) => problem.code),
    [PROBLEM.MOUNT_TOTALS, PROBLEM.MOUNT_NEVER]
  );
  assert.deepEqual(never[1].paths, ['b.svelte']);
  const unknown = findMountProblems({ expected, mounted: ['a.svelte', 'z.svelte'], reported: 2 });
  assert.deepEqual(
    unknown.map((problem) => problem.code),
    [PROBLEM.MOUNT_TOTALS, PROBLEM.MOUNT_NEVER, PROBLEM.MOUNT_UNCATALOGUED],
    'the count agrees and the identity does not'
  );
  assert.deepEqual(unknown[2].paths, ['z.svelte']);
  const silent = findMountProblems({ expected, mounted: [...expected], reported: 0 });
  assert.deepEqual(silent, [{ code: PROBLEM.MOUNT_TOTALS, catalogued: 2, reported: 0, roots: 2 }]);
  const doubled = findMountProblems({
    expected: ['a.svelte', 'a.svelte', 'b.svelte'],
    mounted: ['a.svelte', 'b.svelte'],
    reported: 3,
  });
  assert.deepEqual(
    doubled.at(-1),
    {
      code: PROBLEM.MOUNT_MULTIPLICITY,
      entries: [{ path: 'a.svelte', catalogued: 2, mounted: 1 }],
    },
    'a path catalogued twice and mounted once must be reported by name and by both counts'
  );
  assert.deepEqual(
    findMountProblems({
      expected,
      mounted: ['a.svelte', 'a.svelte', 'b.svelte'],
      reported: 2,
    }).at(-1).entries,
    [{ path: 'a.svelte', catalogued: 1, mounted: 2 }],
    'a path mounted more often than catalogued is a disagreement even when the count agrees'
  );
});

test('iframes that moved after ready are reported by name, and steady ones are not', () => {
  const steady = [{ specimen: 'a.svelte', width: 300, height: 40 }];
  assert.equal(describeUnstableSizes(steady, [{ ...steady[0] }]), null);
  assert.deepEqual(findUnstableSizes(steady, [{ ...steady[0] }]), []);
  assert.deepEqual(findUnstableSizes(steady, [{ specimen: 'a.svelte', width: 300, height: 52 }]), [
    {
      code: PROBLEM.SIZE_MOVED,
      specimen: 'a.svelte',
      before: { width: 300, height: 40 },
      after: { width: 300, height: 52 },
    },
  ]);
  assert.deepEqual(
    findUnstableSizes(steady, [{ specimen: 'a.svelte', width: 310, height: 40 }])[0].after,
    { width: 310, height: 40 }
  );
  assert.deepEqual(findUnstableSizes(steady, []), [
    {
      code: PROBLEM.SIZE_MOVED,
      specimen: 'a.svelte',
      before: { width: 300, height: 40 },
      after: null,
    },
    { code: PROBLEM.SIZE_COUNT_DIFFERS, atReady: 1, later: 0 },
  ]);
});

/** Two library sections as `readLabExpectations` reads them, the second with no lede. */
const SECTIONS = Object.freeze([
  { id: 'controls', number: '06', title: 'Controls', ledes: ['Every API below.'] },
  { id: 'pickers', number: '07', title: 'Pickers & bars', ledes: [] },
]);

/** The same sections as the page draws them, every part with a box. */
function drawnSections() {
  return SECTIONS.map((section) => ({
    ...section,
    title: ` ${section.title}\n`,
    ledes: section.ledes.map((lede) => lede.replace(' ', '\n  ')),
    unseen: [],
  }));
}

test('a page that drew every section, number, title and lede passes, whitespace aside', () => {
  assert.equal(describeSectionMismatch(SECTIONS, drawnSections()), null);
});

test('a missing section, a wrong title, a lost lede and a part with no box are each reported', () => {
  const drawn = drawnSections();
  assert.deepEqual(findSectionProblems(SECTIONS, drawn.slice(0, 1)), [
    { code: PROBLEM.SECTIONS_ORDER, drawn: ['controls'], expected: ['controls', 'pickers'] },
  ]);
  assert.deepEqual(findSectionProblems(SECTIONS, [{ ...drawn[0], title: 'Inputs' }, drawn[1]]), [
    {
      code: PROBLEM.SECTION_PART_DIFFERS,
      id: 'controls',
      part: 'title',
      got: 'Inputs',
      want: 'Controls',
    },
  ]);
  assert.deepEqual(findSectionProblems(SECTIONS, [{ ...drawn[0], ledes: [] }, drawn[1]]), [
    { code: PROBLEM.SECTION_LEDES_DIFFER, id: 'controls', got: 0, want: 1 },
  ]);
  assert.deepEqual(
    findSectionProblems(SECTIONS, [{ ...drawn[0], unseen: ['number', 'lede 1'] }, drawn[1]]),
    [{ code: PROBLEM.SECTION_BOX_UNSEEN, id: 'controls', parts: ['number', 'lede 1'] }]
  );
  assert.deepEqual(
    findSectionProblems([{ ...SECTIONS[0], number: null }], [{ ...drawn[0], number: null }]),
    [{ code: PROBLEM.SECTION_PART_ABSENT, id: 'controls', part: 'number' }]
  );
  assert.deepEqual(findSectionProblems([], []), [{ code: PROBLEM.SECTIONS_NONE }]);
});

test('every beside specimen carries one live label, directly before it, keyed by entry', () => {
  const label = (entry, extra = {}) => ({ entry, text: 'live', paired: true, ...extra });
  const expected = { '<Stepper>': 1, '<Chip>': 1 };
  assert.equal(
    describeLiveLabelMismatch({ expected, labels: [label('<Stepper>'), label('<Chip>')] }),
    null
  );
  assert.deepEqual(findLiveLabelProblems({ expected, labels: [label('<Stepper>')] }), [
    { code: PROBLEM.LABEL_COUNT_DIFFERS, entry: '<Chip>', want: 1, paired: 0 },
  ]);
  assert.deepEqual(
    findLiveLabelProblems({
      expected: { '<Stepper>': 1 },
      labels: [label('<Stepper>', { paired: false })],
    }).slice(-1),
    [{ code: PROBLEM.LABEL_UNPAIRED, entries: ['<Stepper>'] }]
  );
});

test('a doubled label on one entry does not stand in for a missing one on another', () => {
  const labels = [1, 2].map(() => ({ entry: '<Stepper>', text: 'live', paired: true }));
  const problems = findLiveLabelProblems({ expected: { '<Stepper>': 1, '<Chip>': 1 }, labels });
  assert.equal(labels.length, 2, 'the page total matches the expected total of 2');
  assert.deepEqual(problems, [
    { code: PROBLEM.LABEL_COUNT_DIFFERS, entry: '<Chip>', want: 1, paired: 0 },
    { code: PROBLEM.LABEL_COUNT_DIFFERS, entry: '<Stepper>', want: 1, paired: 2 },
  ]);
  assert.deepEqual(findLiveLabelProblems({ expected: {}, labels }), [
    { code: PROBLEM.LABEL_COUNT_DIFFERS, entry: '<Stepper>', want: 0, paired: 2 },
  ]);
});

test('a label that does not read live is reported', () => {
  assert.deepEqual(
    findLiveLabelProblems({
      expected: { '<Stepper>': 1 },
      labels: [{ entry: '<Stepper>', text: '', paired: true }],
    }),
    [{ code: PROBLEM.LABEL_TEXT_DIFFERS, entry: '<Stepper>', text: '' }]
  );
});

test('every partial specimen says so, once, in the chip directly before it', () => {
  const caption = (entry, text, paired = true) => ({ entry, text, paired });
  const expected = { '<Rail>': ['first section only'], '<ListRow>': ['b', 'a'] };
  const whole = [
    caption('<Rail>', 'first section only'),
    caption('<ListRow>', 'a'),
    caption('<ListRow>', 'b'),
  ];
  assert.equal(describePartialMismatch({ expected, captions: whole }), null);
  assert.deepEqual(findPartialProblems({ expected, captions: whole.slice(1) }), [
    { code: PROBLEM.PARTIAL_DIFFERS, entry: '<Rail>', want: ['first section only'], got: [] },
  ]);
  assert.deepEqual(
    findPartialProblems({ expected: {}, captions: [caption('<Rail>', 'x', false)] }).at(-1),
    { code: PROBLEM.PARTIAL_UNPAIRED, entries: ['<Rail>'] }
  );
  assert.deepEqual(
    findPartialProblems({
      expected,
      captions: [...whole.slice(0, 2), caption('<ListRow>', 'c')],
    }),
    [{ code: PROBLEM.PARTIAL_DIFFERS, entry: '<ListRow>', want: ['a', 'b'], got: ['a', 'c'] }]
  );
});

test('a filling specimen beside its drawing is no wider than the drawing', () => {
  const pair = { entry: '<NavSidebar>', specimen: 'NavSidebar.svelte', width: 72, drawn: 72 };
  assert.equal(describeWideBesideSpecimens([pair, { ...pair, width: 72.6, drawn: 71.8 }]), null);
  assert.equal(describeWideBesideSpecimens([{ ...pair, drawn: 56, inset: 8 }]), null);
  assert.deepEqual(findWideBesideSpecimens([{ ...pair, drawn: 56, inset: 4 }]), [
    {
      code: PROBLEM.SPECIMEN_TOO_WIDE,
      entry: '<NavSidebar>',
      specimen: 'NavSidebar.svelte',
      width: 72,
      drawn: 56,
    },
  ]);
  assert.deepEqual(findWideBesideSpecimens([{ ...pair, width: 300 }]), [
    { ...pair, code: PROBLEM.SPECIMEN_TOO_WIDE, width: 300 },
  ]);
});

test('a slot whose row has an inset is widened by it unless its drawing is capped', () => {
  const slot = { entry: '<SlotTile>', specimen: 'SlotTile.svelte', width: 72, drawn: 56, inset: 8 };
  assert.equal(describeUnwidenedInsetSpecimens([slot, { ...slot, width: 71.5 }]), null);
  assert.deepEqual(findUnwidenedInsetSpecimens([{ ...slot, width: 56 }]), [
    {
      code: PROBLEM.INSET_NOT_WIDENED,
      entry: '<SlotTile>',
      specimen: 'SlotTile.svelte',
      width: 56,
      drawn: 56,
      inset: 8,
    },
  ]);
  assert.equal(describeUnwidenedInsetSpecimens([{ ...slot, width: 56, capped: true }]), null);
  assert.equal(describeUnwidenedInsetSpecimens([{ ...slot, width: 56, inset: undefined }]), null);
});

/**
 * Each describer on an input that fails it, with the `find*` records it words, the separator it
 * joins them with, and the test-supplied values its output must carry.
 */
const FAILING = [
  {
    name: 'describeMountFailure',
    describe: describeMountFailure,
    find: findMountProblems,
    args: [
      {
        expected: ['a.svelte', 'a.svelte', 'b.svelte'],
        mounted: ['a.svelte', 'c.svelte'],
        reported: 2,
      },
    ],
    separator: '\n  ',
    values: ['a.svelte', 'b.svelte', 'c.svelte'],
  },
  {
    name: 'describeSectionMismatch',
    describe: describeSectionMismatch,
    find: findSectionProblems,
    args: [
      SECTIONS,
      [
        { ...drawnSections()[0], title: 'Inputs', ledes: [], unseen: ['number'] },
        drawnSections()[1],
      ],
    ],
    separator: '\n  ',
    values: ['controls', 'Inputs'],
  },
  {
    name: 'describeLiveLabelMismatch',
    describe: describeLiveLabelMismatch,
    find: findLiveLabelProblems,
    args: [
      {
        expected: { '<Stepper>': 1, '<Chip>': 1 },
        labels: [
          { entry: '<Stepper>', text: 'live', paired: true },
          { entry: '<Stepper>', text: 'live', paired: true },
          { entry: '<Chip>', text: '', paired: false },
        ],
      },
    ],
    separator: '\n  ',
    values: ['<Stepper>', '<Chip>'],
  },
  {
    name: 'describePartialMismatch',
    describe: describePartialMismatch,
    find: findPartialProblems,
    args: [
      {
        expected: { '<Rail>': ['first section only'] },
        captions: [{ entry: '<Rail>', text: 'x', paired: false }],
      },
    ],
    separator: '\n  ',
    values: ['<Rail>', 'first section only'],
  },
  {
    name: 'describeWideBesideSpecimens',
    describe: describeWideBesideSpecimens,
    find: findWideBesideSpecimens,
    args: [[{ entry: '<NavSidebar>', specimen: 'NavSidebar.svelte', width: 72.6, drawn: 56 }]],
    separator: '; ',
    values: ['<NavSidebar>', 'NavSidebar.svelte', '73'],
  },
  {
    name: 'describeUnwidenedInsetSpecimens',
    describe: describeUnwidenedInsetSpecimens,
    find: findUnwidenedInsetSpecimens,
    args: [
      [{ entry: '<SlotTile>', specimen: 'SlotTile.svelte', width: 72.6, drawn: 80, inset: 8 }],
    ],
    separator: '; ',
    values: ['<SlotTile>', 'SlotTile.svelte', '73'],
  },
  {
    name: 'describeUnstableSizes',
    describe: describeUnstableSizes,
    find: findUnstableSizes,
    args: [
      [
        { specimen: 'a.svelte', width: 300, height: 40 },
        { specimen: 'b.svelte', width: 120, height: 30 },
      ],
      [{ specimen: 'a.svelte', width: 300, height: 52 }],
    ],
    separator: '; ',
    values: ['a.svelte', 'b.svelte'],
  },
];

for (const row of FAILING) {
  test(`${row.name} words each record its find function returns, joined as the describer joins`, () => {
    const problems = row.find(...row.args);
    assert.ok(problems.length > 0, 'the input must fail');
    const text = row.describe(...row.args);
    assert.equal(text, problems.map(renderProblem).join(row.separator));
    for (const value of row.values) {
      assert.ok(text.includes(value), `${value} is missing from the rendered failure`);
    }
  });
}

test('a mount failure joins every record in order, the multiplicity one included', () => {
  const options = {
    expected: ['a.svelte', 'a.svelte', 'b.svelte'],
    mounted: ['a.svelte', 'c.svelte'],
    reported: 2,
  };
  const problems = findMountProblems(options);
  assert.deepEqual(
    problems.map((problem) => problem.code),
    [
      PROBLEM.MOUNT_TOTALS,
      PROBLEM.MOUNT_NEVER,
      PROBLEM.MOUNT_UNCATALOGUED,
      PROBLEM.MOUNT_MULTIPLICITY,
    ]
  );
  assert.deepEqual(problems.at(-1), {
    code: PROBLEM.MOUNT_MULTIPLICITY,
    entries: [{ path: 'a.svelte', catalogued: 2, mounted: 1 }],
  });
  const text = describeMountFailure(options);
  assert.equal(text.split('\n  ').length, problems.length);
  assert.equal(text, problems.map(renderProblem).join('\n  '));
});

test('an empty library is reported as having no sections to check', () => {
  assert.equal(describeSectionMismatch([], []), renderProblem(findSectionProblems([], [])[0]));
});
