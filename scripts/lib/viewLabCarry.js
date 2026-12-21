/**
 * Whether a capture renders its required cases again or carries the frames the pull request
 * already publishes forward to the new head, as pure functions, and the record each publication
 * leaves beside its frames for the next capture to read. A carry needs every path changed since
 * the previous frames rendered to be one no frame can depict.
 */
import { parseScreenshotEvidenceImages } from './screenshotEvidenceMatching.js';

/** The record a publication writes beside its frames: `{ head, rendered, cases, runs }`. */
export const PUBLICATION_RECORD = 'published.json';

const COMMIT_SHA = /^[0-9a-f]{40}$/;
const CASE_ID = /^[a-z0-9-]+$/;

/**
 * Top-level directories no frame is drawn from. `docs/` is absent because the lab draws its images;
 * its markdown carries as markdown anywhere does.
 */
const NON_RENDER_DIRECTORY = /^(?:openspec|\.agents|\.claude)\//;

/** The producer's own tests directory, whose files the lab renders from. */
const LAB_TESTS_DIRECTORY = 'tests/view-lab/';

/**
 * Files outside the lab's own directory that the lab imports, which therefore can change a frame.
 * `tests/view-lab-carry.test.js` fails when the lab imports a test file this list does not name.
 */
export const LAB_TEST_IMPORTS = Object.freeze([
  'tests/fixtures/published-components/fillBarTones.js',
  'tests/helpers/scriptedRollDie.js',
]);

/** Whether changing one path cannot change any frame the producer renders. */
export function isNonRenderPath(path) {
  const file = String(path ?? '');
  if (file.endsWith('.md') || NON_RENDER_DIRECTORY.test(file)) return true;
  return (
    file.startsWith('tests/') &&
    !file.startsWith(LAB_TESTS_DIRECTORY) &&
    !LAB_TEST_IMPORTS.includes(file)
  );
}

/**
 * The head the managed block's published frames carry, or null when the block carries none, more
 * than one, or one that is not a full commit SHA.
 */
export function previousPublicationHead(body, prNumber) {
  const { inBlock } = parseScreenshotEvidenceImages(body, { prNumber });
  const heads = new Set(inBlock.filter((frame) => frame.caseId).map((frame) => frame.headSha));
  if (heads.size !== 1) return null;
  const [head] = heads;
  return COMMIT_SHA.test(head ?? '') ? head : null;
}

const runUrlOrNull = (url) => (typeof url === 'string' && /^https:\/\/\S+$/.test(url) ? url : null);

/**
 * A publication record read back for `head`, or null when the text is not one, names another head,
 * or names a rendered commit or case that is not well formed.
 */
export function parsePublicationRecord(text, head) {
  let record;
  try {
    record = JSON.parse(String(text));
  } catch {
    return null;
  }
  if (!record || typeof record !== 'object' || record.head !== head) return null;
  if (!COMMIT_SHA.test(record.rendered ?? '')) return null;
  const { cases } = record;
  if (!Array.isArray(cases) || cases.some((id) => typeof id !== 'string' || !CASE_ID.test(id))) {
    return null;
  }
  const runs = Object.fromEntries(cases.map((id) => [id, runUrlOrNull(record.runs?.[id])]));
  return { head, rendered: record.rendered, cases: [...cases], runs };
}

/** The publication record's JSON, each case mapped to the run that rendered its frame. */
export function serializePublicationRecord({ head, rendered, cases, runs = {} }) {
  const runOf = Object.fromEntries(cases.map((id) => [id, runUrlOrNull(runs[id])]));
  return `${JSON.stringify({ head, rendered, cases, runs: runOf }, null, 2)}\n`;
}

/**
 * Which required cases render and which carry forward from `publication`, given `delta`, the paths
 * changed since it rendered; a null `publication` or `delta` carries nothing. `verify` is whether
 * the harvested chrome is needed: whenever anything renders, and for any selection without a carry.
 */
export function planCarry({
  selected = [],
  required = [],
  render = false,
  library = '',
  publication = null,
  delta = null,
}) {
  const carries = render && publication && Array.isArray(delta) && delta.every(isNonRenderPath);
  const published = new Set(carries ? publication.cases : []);
  const carry = required.filter((id) => published.has(id));
  const rerender = render ? required.filter((id) => !published.has(id)) : [];
  const verify = library !== '' || (carry.length > 0 ? rerender.length > 0 : selected.length > 0);
  return { rerender, carry, from: carry.length > 0 ? publication.head : '', verify };
}

/** A plan as the `select` job's outputs. */
export function carryOutputs({ rerender, carry, from, verify }) {
  return {
    apps: rerender.join(','),
    carry: carry.join(','),
    carry_head: from,
    verify: String(verify),
  };
}

/** The managed block's note naming where the carried frames came from and the runs that drew them. */
export function carriedFramesNote({ from = '', cases = [], runs = {} } = {}) {
  if (cases.length === 0) return '';
  const links = [...new Set(cases.map((id) => runs[id]).filter(Boolean))];
  const drawnBy = links.length > 0 ? `, rendered by ${links.join(', ')}` : '';
  return (
    `${cases.length} frame(s) carried forward unchanged from head \`${from.slice(0, 12)}\`${drawnBy}, ` +
    'because nothing changed since then can change what they depict.'
  );
}
