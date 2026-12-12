/**
 * What `lab:check` and `lab:parity` share: the catalogue reader, the expected count,
 * the mounted-set comparison, the page attribute contract and the lab server. Each CLI owns its
 * browser and exit code, because `unicorn/no-exports-in-scripts` forbids a CLI that is a module.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { Window } from 'happy-dom';

import { readLibrarySections } from '../../tests/helpers/designLibrarySections.js';
import { insetOf } from '../../tests/view-lab/primitives/hostLayout.js';
import { resolveSlots } from '../../tests/view-lab/primitives/inject.js';
import {
  BESIDE,
  LIVE_LABEL_CLASS,
  PARTIAL_CLASS,
} from '../../tests/view-lab/primitives/liveness.js';

import { catalogueEntries } from './primitiveLabCatalogue.js';
import {
  collapsed,
  findEmptyCatalogue,
  findLiveLabelProblems,
  findMountProblems,
  findPartialProblems,
  findSectionProblems,
  findUnstableSizes,
  findUnwidenedInsetSpecimens,
  findWideBesideSpecimens,
  renderProblem,
} from './primitiveLabProblems.js';

export { CATALOGUE_DIRECTORY, catalogueEntries, catalogueFiles } from './primitiveLabCatalogue.js';

/** The lab page, relative to the Vite dev root (the repository root). */
export const LAB_PAGE_PATH = '/tests/view-lab/primitives.html';

/** The query the smoke navigates with; `mount.js` refuses any other mode. */
export const MOUNT_ALL_QUERY = 'mount=all';

/** Present on `<body>` only once every specimen has settled; absent means still working. */
export const READY_ATTRIBUTE = 'data-primitive-lab-ready';

/** Present on `<body>` when the boot itself failed; its value is the reason. */
export const ERROR_ATTRIBUTE = 'data-primitive-lab-error';

/** The count of specimens that mounted, published on `<body>`, compared by equality. */
export const MOUNTED_ATTRIBUTE = 'data-primitive-lab-mounted';

/**
 * Carried by each specimen's `<iframe>`, valued with its row's `path`. On the iframe, because
 * `page.evaluate` reads only the top document, never a specimen's own realm.
 */
export const SPECIMEN_ATTRIBUTE = 'data-primitive-lab-specimen';

/** The attribute as a constant selector, so `unicorn/require-css-escape` sees nothing dynamic. */
export const SPECIMEN_SELECTOR = `[${SPECIMEN_ATTRIBUTE}]`;

/** The label `liveness.js` puts before a specimen standing beside its drawing, as a selector. */
export const LIVE_LABEL_SELECTOR = `.${LIVE_LABEL_CLASS.trim().replaceAll(/\s+/g, '.')}`;

/** The qualifier a partial specimen's label or caption carries, as a selector. */
export const PARTIAL_SELECTOR = `.${PARTIAL_CLASS}`;

/** The library the page renders, and the manifest whose names decide each specimen's liveness. */
const LIBRARY_PATH = 'openspec/specs/design-system/library.html';
const MANIFEST_PATH = 'scripts/lib/designSystemPrimitives.json';

/** The one file in the catalogue directory that is not a catalogue file. */
export const CATALOGUE_README = 'README.md';

/**
 * How many specimens the page must report having mounted.
 *
 * @param {string} root Absolute repository root.
 * @returns {number} The catalogue's row count.
 */
export function expectedSpecimenCount(root) {
  return catalogueEntries(root).length;
}

/**
 * Every path the catalogue names, which is the identity set the page must have mounted.
 *
 * @param {string} root Absolute repository root.
 * @returns {string[]} Repository-relative POSIX paths, in catalogue order.
 */
export function cataloguePaths(root) {
  return catalogueEntries(root).map((entry) => entry.row.path);
}

/**
 * The refusal issued when the catalogue is empty, since an empty one would pass vacuously.
 *
 * @param {string} root Absolute repository root.
 * @returns {string} A message naming what to do about it.
 */
export function emptyCatalogueMessage(root) {
  return renderProblem(findEmptyCatalogue(root));
}

/**
 * Describe a mounted count, identity or multiplicity disagreement, all halves in one message. A
 * multiset, because a row whose drawing contains another's detaches it while the set still agrees.
 *
 * @param {object} options Options.
 * @param {string[]} options.expected Catalogue paths, one per row, duplicates included.
 * @param {string[]} options.mounted Paths the page reported mounting, one per specimen root.
 * @param {number} options.reported The page's own `data-primitive-lab-mounted` value.
 * @returns {string|null} The failure text, or null when everything agrees.
 */
export function describeMountFailure(options) {
  const problems = findMountProblems(options);
  return problems.length === 0 ? null : problems.map(renderProblem).join('\n  ');
}

/**
 * What the page must show, derived in Node from the library, catalogue and manifest it renders:
 * each section's number, title and ledes, how many specimens stand beside their drawing, in all
 * and per entry heading, and each entry's `partial` qualifiers.
 *
 * @param {string} root Absolute repository root.
 * @returns {{sections: {id: string, number: string|null, title: string|null, ledes: string[]}[],
 *   beside: number, besideByEntry: Record<string, number>, partialByEntry: Record<string,
 *   string[]>}} The expectations `lab:check` holds the page to.
 */
export function readLabExpectations(root) {
  const html = readFileSync(path.join(root, LIBRARY_PATH), 'utf8');
  const manifest = JSON.parse(readFileSync(path.join(root, MANIFEST_PATH), 'utf8'));
  const window = new Window();
  try {
    window.document.write(html);
    const { slots } = resolveSlots(
      window.document.body,
      catalogueEntries(root).map((entry) => entry.row),
      [...manifest.designSystemPrimitives, ...manifest.notAPrimitive]
    );
    const beside = slots.filter((slot) => slot.mode === BESIDE);
    const besideByEntry = {};
    const partialByEntry = {};
    const insetByPath = {};
    for (const slot of slots) {
      if (insetOf(slot.row) > 0) insetByPath[slot.row.path] = insetOf(slot.row);
      const heading = slot.host
        .closest('.spec')
        ?.querySelector(':scope > .spec-head > h4')?.textContent;
      const entry = collapsed(heading ?? '?');
      if (slot.mode === BESIDE) besideByEntry[entry] = (besideByEntry[entry] ?? 0) + 1;
      if (slot.row.partial)
        partialByEntry[entry] = [...(partialByEntry[entry] ?? []), slot.row.partial];
    }
    return {
      sections: readLibrarySections(html).sections,
      beside: beside.length,
      besideByEntry,
      partialByEntry,
      insetByPath,
    };
  } finally {
    window.close();
  }
}

/**
 * Compare the sections the page drew with the library's: the same ids in order, each drawing its
 * number, its title and every lede the library authors, each with a visible box.
 *
 * @param {{id: string, number: string|null, title: string|null, ledes: string[]}[]} expected The
 *   library's sections, from `readLabExpectations`.
 * @param {{id: string, number: string|null, title: string|null, ledes: string[], unseen:
 *   string[]}[]} rendered Read off the page; `unseen` names each part that drew no visible box.
 * @returns {string|null} Every disagreement, or null when the page drew every section.
 */
export function describeSectionMismatch(expected, rendered) {
  const problems = findSectionProblems(expected, rendered);
  if (expected.length === 0) return renderProblem(problems[0]);
  return problems.length === 0 ? null : problems.map(renderProblem).join('\n  ');
}

/**
 * Compare the "live" labels on the page with the specimens that stand beside their drawing, entry
 * by entry: each entry carries exactly as many labels directly before a specimen as it has beside
 * specimens, and each label reads "live". A total alone would let a doubled label on one entry
 * stand in for a missing one on another.
 *
 * @param {object} options Options.
 * @param {Record<string, number>} options.expected Beside specimens per entry heading, from
 *   `readLabExpectations`.
 * @param {{entry: string, text: string, paired: boolean}[]} options.labels Every label on the
 *   page, with its entry heading, its text, and whether a specimen follows it directly.
 * @returns {string|null} The disagreement, or null when every beside specimen is labelled once.
 */
export function describeLiveLabelMismatch(options) {
  const problems = findLiveLabelProblems(options);
  return problems.length === 0 ? null : problems.map(renderProblem).join('\n  ');
}

/**
 * Compare the partial qualifiers on the page with the catalogue's, entry by entry: each one sits in
 * a label or caption directly before its specimen and reads its row's `partial`.
 *
 * @param {object} options Options.
 * @param {Record<string, string[]>} options.expected Each entry's `partial` values, from
 *   `readLabExpectations`.
 * @param {{entry: string, text: string, paired: boolean}[]} options.captions Every qualifier on the
 *   page, with its entry heading, its text, and whether its chip directly precedes a specimen.
 * @returns {string|null} The disagreement, or null when every partial specimen says so.
 */
export function describePartialMismatch(options) {
  const problems = findPartialProblems(options);
  return problems.length === 0 ? null : problems.map(renderProblem).join('\n  ');
}

/**
 * Report a filling specimen standing beside its drawing that is wider than the drawing: it takes
 * the region the drawing gives it and adds none (`page.css`, `contain: inline-size`), bar the row
 * `inset` it pads itself by on both sides.
 *
 * @param {{entry: string, specimen: string, width: number, drawn: number, inset?: number}[]} pairs
 *   Every beside filling specimen's width, its drawing's, and its inset, as rendered.
 * @returns {string|null} The over-wide specimens, or null when none is wider than its drawing.
 */
export function describeWideBesideSpecimens(pairs) {
  const wide = findWideBesideSpecimens(pairs).map(renderProblem);
  return wide.length === 0 ? null : wide.join('; ');
}

/**
 * Report a specimen whose row has an `inset` but whose slot is not widened by it: the primitive
 * pads itself by the inset on both sides, so a slot no wider than the drawing clips it. A drawing
 * with its own `max-width` is exempt, as `layoutFor` exempts it: its width already holds the inset.
 *
 * @param {{entry: string, specimen: string, width: number, drawn: number, inset?: number,
 *   capped?: boolean}[]} specimens Every specimen's slot width, its drawing's, its row's inset,
 *   and whether the drawing was capped, as rendered.
 * @returns {string|null} The unwidened specimens, or null when every inset row is widened.
 */
export function describeUnwidenedInsetSpecimens(specimens) {
  const narrow = findUnwidenedInsetSpecimens(specimens).map(renderProblem);
  return narrow.length === 0 ? null : narrow.join('; ');
}

/** Opaque, because `eslint-plugin-import-x` crashes on Vite's exports map (see the View Lab CLI). */
const VITE_SPECIFIER = 'vite';

/**
 * Start the lab's Vite server on port 0 and report the URL it actually bound, so a parallel
 * worktree's server on the configured port can never answer.
 *
 * @param {string} root Absolute repository root.
 * @returns {Promise<{baseUrl: string, close: () => Promise<void>}>} The server handle.
 */
export async function startLabServer(root) {
  const { createServer } = await import(VITE_SPECIFIER);
  const server = await createServer({
    configFile: path.join(root, 'tests/view-lab/vite.config.js'),
    server: { port: 0, strictPort: false },
  });
  await server.listen();
  const resolved = server.resolvedUrls?.local?.[0];
  if (!resolved) {
    await server.close();
    throw new Error(
      'the lab server reported no local URL, so there is nothing to open. `resolvedUrls` is ' +
        'populated by `listen()`; an empty one means the server bound nothing.'
    );
  }
  return { baseUrl: resolved.replace(/\/$/, ''), close: () => server.close() };
}

/**
 * Compare the iframe sizes read when the page published ready with the sizes read a moment later.
 * Ready means every specimen is at its final size, so any iframe that moved afterwards was
 * published before a corrective resize.
 *
 * @param {{specimen: string, width: number, height: number}[]} atReady Sizes at ready.
 * @param {{specimen: string, width: number, height: number}[]} later Sizes read afterwards.
 * @returns {string|null} The disagreement, or null when every iframe held its size.
 */
export function describeUnstableSizes(atReady, later) {
  const moved = findUnstableSizes(atReady, later).map(renderProblem);
  return moved.length === 0 ? null : moved.join('; ');
}
