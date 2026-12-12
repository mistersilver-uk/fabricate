/**
 * The problems the lab's comparisons find, as data. Each `find*` returns `{ code, ...data }`
 * records (codes from `PRIMITIVE_LAB_PROBLEM_CODES`); `renderProblem` words one, so the prose
 * `lab:check` prints is derived from the structure and cannot drift from it.
 */
import path from 'node:path';

import { LIVE_LABEL_TEXT } from '../../tests/view-lab/primitives/liveness.js';

import { CATALOGUE_DIRECTORY } from './primitiveLabCatalogue.js';
import { PRIMITIVE_LAB_PROBLEM_CODES as CODES } from './primitiveLabErrors.js';

/** Slack for a fractional drawing width against the whole pixels an iframe is sized in. */
export const WIDTH_TOLERANCE_PX = 1;

/** Collapse whitespace, so a rendered text compares with its source text. */
export function collapsed(text) {
  return text === null ? null : text.replaceAll(/\s+/g, ' ').trim();
}

const byCodePoint = (left, right) => (left < right ? -1 : Number(left > right));

/** How many times each path appears. */
function tally(paths) {
  const counts = new Map();
  for (const entry of paths) counts.set(entry, (counts.get(entry) ?? 0) + 1);
  return counts;
}

const describeMultiplicity = (entry) =>
  entry.path + ': catalogued ' + entry.catalogued + ', mounted ' + entry.mounted;
const sizeOf = (size) => size.width + 'x' + size.height;

const RENDERERS = {
  [CODES.CATALOGUE_EMPTY]: ({ directory }) =>
    `no catalogue rows under ${directory}. The smoke compares the ` +
    'page against this set, so an empty catalogue would make it pass over a page that mounted ' +
    'nothing. Add the catalogue files before running the smoke.',
  [CODES.MOUNT_TOTALS]: ({ catalogued, reported, roots }) =>
    `the catalogue holds ${catalogued} rows; the page reported ${reported} mounted and ` +
    `carries ${roots} specimen roots`,
  [CODES.MOUNT_NEVER]: ({ paths }) => `never mounted: ${paths.join(', ')}`,
  [CODES.MOUNT_UNCATALOGUED]: ({ paths }) => `mounted but not catalogued: ${paths.join(', ')}`,
  [CODES.MOUNT_MULTIPLICITY]: ({ entries }) =>
    'mounted a different number of times than catalogued: ' +
    `${entries.map(describeMultiplicity).join('; ')}. A path ` +
    'drawn in many places is expected; one drawn in fewer places than the catalogue claims is ' +
    'a drawing that was replaced by nothing, or a specimen that mounted outside the document.',
  [CODES.SECTIONS_NONE]: () => 'the library yielded no `section[id]`, so nothing was checked',
  [CODES.SECTIONS_ORDER]: ({ drawn, expected }) =>
    `the page drew sections ${drawn.join(', ')}; the library has ${expected.join(', ')}`,
  [CODES.SECTION_PART_ABSENT]: ({ id, part }) => `#${id} has no ${part} in the library`,
  [CODES.SECTION_PART_DIFFERS]: ({ id, part, got, want }) =>
    `#${id} drew ${part} ${JSON.stringify(got)}, not ${want}`,
  [CODES.SECTION_LEDES_DIFFER]: ({ id, got, want }) =>
    `#${id} drew ${got} lede(s); the library has ${want}`,
  [CODES.SECTION_BOX_UNSEEN]: ({ id, parts }) => `#${id} drew no box for ${parts.join(', ')}`,
  [CODES.LABEL_COUNT_DIFFERS]: ({ entry, want, paired }) =>
    `${entry} has ${want} specimen(s) beside their drawing and ${paired} "live" label(s)` +
    ' directly before one',
  [CODES.LABEL_UNPAIRED]: ({ entries }) =>
    `a label is not directly before its specimen in ${entries.join(', ')}`,
  [CODES.LABEL_TEXT_DIFFERS]: ({ entry, text }) =>
    `a label in ${entry} reads ${JSON.stringify(text)}, not "live"`,
  [CODES.PARTIAL_DIFFERS]: ({ entry, want, got }) =>
    `${entry} catalogues partial ${JSON.stringify(want)} and the page says ${JSON.stringify(got)}`,
  [CODES.PARTIAL_UNPAIRED]: ({ entries }) =>
    `a partial caption is not directly before its specimen in ${entries.join(', ')}`,
  [CODES.SPECIMEN_TOO_WIDE]: ({ entry, specimen, width, drawn }) =>
    `${entry} / ${specimen}: ${Math.round(width)}px beside a ${Math.round(drawn)}px drawing`,
  [CODES.INSET_NOT_WIDENED]: ({ entry, specimen, width, drawn, inset }) =>
    `${entry} / ${specimen}: ${Math.round(width)}px for a ${Math.round(drawn)}px drawing ` +
    `with a ${inset}px inset`,
  [CODES.SIZE_MOVED]: ({ specimen, before, after }) =>
    `${specimen}: ${before.width}x${before.height} at ready, ` +
    `${after ? sizeOf(after) : 'gone'} after`,
  [CODES.SIZE_COUNT_DIFFERS]: ({ atReady, later }) => `${atReady} iframes at ready, ${later} after`,
};

/**
 * Word one problem record.
 *
 * @param {{code: string}} problem A record from a `find*` function.
 * @returns {string} Its message.
 */
export function renderProblem(problem) {
  return RENDERERS[problem.code](problem);
}

/**
 * The empty-catalogue problem.
 *
 * @param {string} root Absolute repository root.
 * @returns {{code: string, directory: string}} The record.
 */
export function findEmptyCatalogue(root) {
  return { code: CODES.CATALOGUE_EMPTY, directory: path.join(root, CATALOGUE_DIRECTORY) };
}

/**
 * Every mounted count, identity or multiplicity disagreement, as a multiset comparison.
 *
 * @param {object} options Options.
 * @param {string[]} options.expected Catalogue paths, one per row, duplicates included.
 * @param {string[]} options.mounted Paths the page reported mounting.
 * @param {number} options.reported The page's own mounted value.
 * @returns {object[]} Problem records, empty when everything agrees.
 */
export function findMountProblems({ expected, mounted, reported }) {
  const wanted = tally(expected);
  const found = tally(mounted);
  const missing = [...wanted.keys()].filter((entry) => !found.has(entry));
  const extra = [...found.keys()].filter((entry) => !wanted.has(entry));
  const miscounted = [...wanted]
    .filter(([entry, count]) => found.has(entry) && found.get(entry) !== count)
    .map(([entry, count]) => ({ path: entry, catalogued: count, mounted: found.get(entry) }));
  if (
    reported === expected.length &&
    missing.length === 0 &&
    extra.length === 0 &&
    miscounted.length === 0
  ) {
    return [];
  }
  const problems = [
    { code: CODES.MOUNT_TOTALS, catalogued: expected.length, reported, roots: mounted.length },
  ];
  if (missing.length > 0) problems.push({ code: CODES.MOUNT_NEVER, paths: missing });
  if (extra.length > 0) problems.push({ code: CODES.MOUNT_UNCATALOGUED, paths: extra });
  if (miscounted.length > 0) problems.push({ code: CODES.MOUNT_MULTIPLICITY, entries: miscounted });
  return problems;
}

/**
 * Every disagreement between the sections the page drew and the library's.
 *
 * @param {object[]} expected The library's sections.
 * @param {object[]} rendered The sections read off the page.
 * @returns {object[]} Problem records, empty when the page drew every section.
 */
export function findSectionProblems(expected, rendered) {
  if (expected.length === 0) return [{ code: CODES.SECTIONS_NONE }];
  const problems = [];
  const ids = (sections) => sections.map((section) => section.id);
  if (ids(rendered).join(', ') !== ids(expected).join(', ')) {
    problems.push({ code: CODES.SECTIONS_ORDER, drawn: ids(rendered), expected: ids(expected) });
  }
  const drawn = new Map(rendered.map((section) => [section.id, section]));
  for (const want of expected) {
    const got = drawn.get(want.id);
    if (!got) continue;
    for (const part of ['number', 'title']) {
      if (want[part] === null) {
        problems.push({ code: CODES.SECTION_PART_ABSENT, id: want.id, part });
      } else if (collapsed(got[part]) !== collapsed(want[part])) {
        problems.push({
          code: CODES.SECTION_PART_DIFFERS,
          id: want.id,
          part,
          got: got[part],
          want: want[part],
        });
      }
    }
    if (JSON.stringify(got.ledes.map(collapsed)) !== JSON.stringify(want.ledes)) {
      problems.push({
        code: CODES.SECTION_LEDES_DIFFER,
        id: want.id,
        got: got.ledes.length,
        want: want.ledes.length,
      });
    }
    if (got.unseen.length > 0) {
      problems.push({ code: CODES.SECTION_BOX_UNSEEN, id: want.id, parts: got.unseen });
    }
  }
  return problems;
}

/**
 * Every disagreement between the "live" labels on the page and the beside specimens, entry by
 * entry.
 *
 * @param {object} options Options.
 * @param {Record<string, number>} options.expected Beside specimens per entry heading.
 * @param {{entry: string, text: string, paired: boolean}[]} options.labels Every label on the page.
 * @returns {object[]} Problem records, empty when every beside specimen is labelled once.
 */
export function findLiveLabelProblems({ expected, labels }) {
  const problems = [];
  const entries = new Set([...Object.keys(expected), ...labels.map((label) => label.entry)]);
  for (const entry of [...entries].sort(byCodePoint)) {
    const want = expected[entry] ?? 0;
    const paired = labels.filter((label) => label.entry === entry && label.paired).length;
    if (paired !== want) problems.push({ code: CODES.LABEL_COUNT_DIFFERS, entry, want, paired });
  }
  const unpaired = labels.filter((label) => !label.paired).map((label) => label.entry);
  if (unpaired.length > 0) problems.push({ code: CODES.LABEL_UNPAIRED, entries: unpaired });
  for (const label of labels) {
    if (collapsed(label.text) === LIVE_LABEL_TEXT) continue;
    problems.push({ code: CODES.LABEL_TEXT_DIFFERS, entry: label.entry, text: label.text });
  }
  return problems;
}

/**
 * Every disagreement between the partial qualifiers on the page and the catalogue's.
 *
 * @param {object} options Options.
 * @param {Record<string, string[]>} options.expected Each entry's `partial` values.
 * @param {{entry: string, text: string, paired: boolean}[]} options.captions Every qualifier.
 * @returns {object[]} Problem records, empty when every partial specimen says so.
 */
export function findPartialProblems({ expected, captions }) {
  const problems = [];
  const sorted = (list) => list.map(collapsed).sort(byCodePoint);
  const entries = new Set([...Object.keys(expected), ...captions.map((caption) => caption.entry)]);
  for (const entry of [...entries].sort(byCodePoint)) {
    const want = sorted(expected[entry] ?? []);
    const got = sorted(
      captions.filter((caption) => caption.entry === entry && caption.paired).map((c) => c.text)
    );
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      problems.push({ code: CODES.PARTIAL_DIFFERS, entry, want, got });
    }
  }
  const unpaired = captions.filter((caption) => !caption.paired).map((caption) => caption.entry);
  if (unpaired.length > 0) problems.push({ code: CODES.PARTIAL_UNPAIRED, entries: unpaired });
  return problems;
}

/**
 * Every filling specimen standing beside its drawing that is wider than the drawing.
 *
 * @param {object[]} pairs Each specimen's width, its drawing's, and its inset, as rendered.
 * @returns {object[]} Problem records, empty when none is wider than its drawing.
 */
export function findWideBesideSpecimens(pairs) {
  return pairs
    .filter(({ width, drawn, inset = 0 }) => width > drawn + 2 * inset + WIDTH_TOLERANCE_PX)
    .map(({ entry, specimen, width, drawn }) => ({
      code: CODES.SPECIMEN_TOO_WIDE,
      entry,
      specimen,
      width,
      drawn,
    }));
}

/**
 * Every specimen whose row has an `inset` but whose slot is not widened by it.
 *
 * @param {object[]} specimens Each specimen's slot width, drawing width, inset and cap.
 * @returns {object[]} Problem records, empty when every inset row is widened.
 */
export function findUnwidenedInsetSpecimens(specimens) {
  return specimens
    .filter(
      ({ width, drawn, inset = 0, capped = false }) =>
        inset > 0 && !capped && width < drawn + 2 * inset - WIDTH_TOLERANCE_PX
    )
    .map(({ entry, specimen, width, drawn, inset }) => ({
      code: CODES.INSET_NOT_WIDENED,
      entry,
      specimen,
      width,
      drawn,
      inset,
    }));
}

/**
 * Every iframe whose size moved between ready and a later read.
 *
 * @param {{specimen: string, width: number, height: number}[]} atReady Sizes at ready.
 * @param {{specimen: string, width: number, height: number}[]} later Sizes read afterwards.
 * @returns {object[]} Problem records, empty when every iframe held its size.
 */
export function findUnstableSizes(atReady, later) {
  const problems = atReady
    .map((before, index) => ({ before, after: later[index] }))
    .filter(
      ({ before, after }) =>
        after === undefined || before.width !== after.width || before.height !== after.height
    )
    .map(({ before, after }) => ({
      code: CODES.SIZE_MOVED,
      specimen: before.specimen,
      before: { width: before.width, height: before.height },
      after: after ? { width: after.width, height: after.height } : null,
    }));
  if (atReady.length !== later.length) {
    problems.push({ code: CODES.SIZE_COUNT_DIFFERS, atReady: atReady.length, later: later.length });
  }
  return problems;
}
