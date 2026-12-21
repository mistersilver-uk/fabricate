/**
 * The bounded part of a selection the PR capture renders: every case a changed file selects
 * specifically, then one case per surface for a file that selects many, up to a fixed budget.
 * The result is always a non-empty subset of the full selection whenever that is non-empty, so
 * the gate, which judges against the full selection, is unchanged.
 */
import {
  VIEW_LAB_CASES,
  compareSurfaceRepresentative,
  isInertSourceLine,
  isLabInput,
  labSurfaceKey,
  mapChangedFilesToCases,
  normalizePath,
  parsePatch,
} from './viewLabCases.js';

/** The most application cases one capture renders without the full-selection label: two shards. */
export const FRAME_BUDGET = 60;

/** A file selecting at most this many cases selects specific states, and keeps them all. */
export const SPECIFIC_CASE_LIMIT = 12;

/** The label that renders the full selection; `select` reads it from the PR's current labels. */
export const FULL_SELECTION_LABEL = 'screenshots-full';

const REGISTRY_ORDER = new Map(VIEW_LAB_CASES.map((viewCase, index) => [viewCase.id, index]));

/** Whether a PR's labels request the full selection. */
export function hasFullSelectionLabel(labels = []) {
  return labels.some((label) => String(label).trim() === FULL_SELECTION_LABEL);
}

/**
 * Whether a `.js` product file's patch changes only lines `isInertSourceLine` calls inert. A
 * missing, empty or unparseable patch never is, since the files API omits large ones.
 */
export function isCommentOnlyPatch(file, patch) {
  const path = normalizePath(file);
  if (!path.endsWith('.js') || isLabInput(path)) return false;
  const hunks = parsePatch(patch);
  return (
    hunks !== null &&
    hunks.every((hunk) =>
      hunk.every(({ marker, text }) => marker === ' ' || isInertSourceLine(text))
    )
  );
}

/** One case per surface, each the best photograph of it, ties going to registry order. */
function surfaceRepresentatives(cases) {
  const bySurface = new Map();
  for (const viewCase of cases) {
    const key = labSurfaceKey(viewCase);
    const held = bySurface.get(key);
    if (!held || compareSurfaceRepresentative(viewCase, held) < 0) bySurface.set(key, viewCase);
  }
  return [...bySurface.values()];
}

/** The three tiers' case sets: specific states, product-file surfaces, lab-input surfaces. */
function tieredCases(files, patches, inFull) {
  const tiers = [new Map(), new Map(), new Map()];
  for (const file of files) {
    if (isCommentOnlyPatch(file, patches?.[file])) continue;
    const cases = mapChangedFilesToCases([file], { patches }).filter((viewCase) =>
      inFull.has(viewCase.id)
    );
    const specific = cases.length <= SPECIFIC_CASE_LIMIT;
    const tier = specific ? 0 : 1 + Number(isLabInput(file));
    for (const viewCase of specific ? cases : surfaceRepresentatives(cases)) {
      tiers[tier].set(viewCase.id, viewCase);
    }
  }
  return tiers;
}

/**
 * The cases one capture renders for a changed-file set: the full selection with `full`, else each
 * tier in registry order without repeats, truncated at {@link FRAME_BUDGET}, and the full
 * selection's first case when that leaves nothing. Independent of the order of `files`.
 */
export function budgetedCaseSelection(files = [], { patches, full = false } = {}) {
  const fullSelection = mapChangedFilesToCases(files, { patches });
  if (full) return fullSelection;
  const inFull = new Set(fullSelection.map((viewCase) => viewCase.id));
  const chosen = new Map();
  for (const tier of tieredCases(files, patches, inFull)) {
    const ordered = [...tier.values()].sort(
      (a, b) => REGISTRY_ORDER.get(a.id) - REGISTRY_ORDER.get(b.id)
    );
    for (const viewCase of ordered) if (!chosen.has(viewCase.id)) chosen.set(viewCase.id, viewCase);
  }
  const budgeted = [...chosen.values()].slice(0, FRAME_BUDGET);
  return budgeted.length === 0 && fullSelection.length > 0 ? [fullSelection[0]] : budgeted;
}

/** The managed block's note for the selected cases a bounded capture left out, or ''. */
export function omittedCasesNote(omitted) {
  const count = Number(omitted);
  if (!Number.isInteger(count) || count <= 0) return '';
  return (
    `${count} selected case(s) were left out to bound this capture. ` +
    `Apply the \`${FULL_SELECTION_LABEL}\` label, then push or re-run this workflow, to render them all.`
  );
}
