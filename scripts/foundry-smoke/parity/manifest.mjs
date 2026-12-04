/**
 * The parity capture's verdict rules, kept pure so `tests/foundry-parity-capture.test.js` can redden
 * them: which manifest makes a run green, and when a replayed window no longer matches its capture.
 */

/** A replayed window may sit at most this far from where Foundry drew it, per edge. */
export const RECT_TOLERANCE_PX = 1;

/**
 * Every problem that keeps a capture run from being green. `rowIds` is the row table, `matrixIds`
 * the posted matrix, `expectedUnreachable` the ids a driver may report unreachable, and `exists`
 * answers whether a recorded file is really on disk.
 */
export function manifestProblems({
  rowIds,
  matrixIds,
  expectedUnreachable,
  entries,
  minimumReached,
  exists = () => true,
}) {
  const problems = [];
  const rowSet = new Set(rowIds);
  const matrixSet = new Set(matrixIds);
  for (const id of matrixSet) if (!rowSet.has(id)) problems.push(`matrix row ${id} has no driver`);
  for (const id of rowSet)
    if (!matrixSet.has(id)) problems.push(`driver ${id} is not a matrix row`);

  const seen = new Map();
  for (const entry of entries) seen.set(entry.id, (seen.get(entry.id) ?? 0) + 1);
  for (const id of rowIds) {
    const count = seen.get(id) ?? 0;
    if (count === 0) problems.push(`row ${id} is missing from the manifest`);
    if (count > 1) problems.push(`row ${id} appears ${count} times in the manifest`);
  }
  for (const id of seen.keys()) {
    if (!rowSet.has(id)) problems.push(`manifest entry ${id} names no row`);
  }

  const allowed = new Set(expectedUnreachable);
  for (const entry of entries) {
    if (entry.status === 'threw') problems.push(`row ${entry.id} threw: ${entry.error}`);
    if (entry.status === 'unreachable' && !allowed.has(entry.id)) {
      problems.push(`row ${entry.id} was unreachable without being expected: ${entry.reason}`);
    }
    if (entry.status === 'unreachable' && !(entry.reason?.trim().length >= 20)) {
      problems.push(`row ${entry.id} is unreachable with no stated reason`);
    }
    if (
      entry.status === 'reached' &&
      !(entry.png && exists(entry.png) && entry.html && exists(entry.html))
    ) {
      problems.push(`row ${entry.id} was reached but lacks its PNG or page bundle`);
    }
  }
  const reached = entries.filter((entry) => entry.status === 'reached').length;
  if (reached < minimumReached) {
    problems.push(`only ${reached} rows were reached; the run needs at least ${minimumReached}`);
  }
  return problems;
}

/** Why a replayed window cannot stand in for the captured one, or `null` when it can. */
export function rectDrift(captured, replayed, tolerance = RECT_TOLERANCE_PX) {
  if (!captured || !replayed) return 'the window rect is missing on one side';
  const edges = ['left', 'top', 'width', 'height'];
  const off = edges.filter(
    (edge) => !(Math.abs((captured[edge] ?? NaN) - (replayed[edge] ?? NaN)) <= tolerance)
  );
  if (off.length === 0) return null;
  return off
    .map((edge) => `${edge} captured ${captured[edge]} replayed ${replayed[edge]}`)
    .join(', ');
}

/**
 * The secrets found in a text: every non-empty secret value that occurs in it, by name. An empty or
 * very short value is skipped, since it would match every file.
 */
/** A secret shorter than this is not sought, since it would match every file; the scan says so. */
export const MINIMUM_SECRET_LENGTH = 6;

export function leakedSecrets(text, secrets, publicPhrases = []) {
  // A public phrase (the repository's own Pages or GitHub URL) may contain a secret's value by
  // coincidence; it is cut out before the search, so only a value outside it counts.
  const searched = publicPhrases
    .filter((phrase) => typeof phrase === 'string' && phrase.length > 0)
    .reduce((rest, phrase) => rest.split(phrase).join(' '), text);
  // Each value is also sought in the forms HTML and JSON serialisation write it in.
  const forms = (value) => [
    value,
    value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;'),
    JSON.stringify(value).slice(1, -1),
  ];
  return Object.entries(secrets)
    .filter(([, value]) => typeof value === 'string' && value.length >= MINIMUM_SECRET_LENGTH)
    .filter(([, value]) => forms(value).some((form) => searched.includes(form)))
    .map(([name]) => name);
}

/**
 * Record that `rowId` failed with `message` into `entries`: a row already recorded keeps its entry,
 * flipped to threw (only its restore failed), and each of its `themedIds` not yet recorded is
 * entered as thrown with it, so a failed row never leaves its theme rows missing.
 */
export function recordRowFailure(entries, rowId, message, themedIds = []) {
  const recorded = entries.find((entry) => entry.id === rowId);
  if (recorded) {
    recorded.status = 'threw';
    recorded.error = `restore failed after recording: ${message}`;
  } else {
    entries.push({ id: rowId, status: 'threw', error: message });
  }
  for (const id of themedIds) {
    if (entries.every((entry) => entry.id !== id)) {
      entries.push({ id, status: 'threw', error: `${rowId} threw first` });
    }
  }
  return entries;
}

/** Every problem of a finished capture: a stop that ended the walk early, then the manifest's. */
export function captureProblems({ fatal = [], ...manifest }) {
  return [
    ...fatal.map((message) => `the capture stopped: ${message}`),
    ...manifestProblems(manifest),
  ];
}
