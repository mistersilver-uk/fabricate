/**
 * The PR-body budget for the managed screenshot block (issue 3195), and what stands in for the
 * frames past it: a counts line, a plain-text compact list, and an HTML index of every frame.
 */
import { VIEW_LAB_CASE_FILES } from './viewLabCases.js';

/** The whole PR body's length cap, under GitHub's documented 65,536-character body limit. */
export const SCREENSHOT_BODY_MAX = 60_000;

const OTHER_SURFACE = 'other';

/** Case id to its case file's basename, the surface the list and index group by. */
const SURFACE_BY_ID = new Map(
  VIEW_LAB_CASE_FILES.flatMap(({ path, cases }) => {
    const surface = path.slice(path.lastIndexOf('/') + 1, -'.js'.length);
    return cases.map((viewCase) => [viewCase.id, surface]);
  })
);

const SURFACE_ORDER = Object.freeze([...new Set(SURFACE_BY_ID.values()), OTHER_SURFACE]);

/** Frames grouped by surface, groups in registry order, members in their given order. */
function groupBySurface(frames) {
  const groups = new Map(SURFACE_ORDER.map((surface) => [surface, []]));
  for (const frame of frames)
    groups.get(SURFACE_BY_ID.get(frame.viewId) ?? OTHER_SURFACE).push(frame);
  return [...groups].filter(([, members]) => members.length > 0);
}

/** The primary cases' frames first; each part keeps its given order. */
export function orderPrimaryFirst(frames, primaryCases = []) {
  const primary = new Set(primaryCases);
  return [
    ...frames.filter((frame) => primary.has(frame.viewId)),
    ...frames.filter((frame) => !primary.has(frame.viewId)),
  ];
}

/** The largest `k` in `[1, total]` that `fits`, or 0 when not even 1 does. */
export function largestFittingPrefix(total, fits) {
  if (total < 1 || !fits(1)) return 0;
  let low = 1;
  let high = total;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** An id as plain list text: never `![`, `<img` or Markdown link syntax, so no matcher reads it. */
const listText = (id) => String(id).replaceAll(/[^\w.-]/g, '_');

/** One `- <surface> (n): id, id` line per surface, under a bold heading. */
export function compactListMarkdown(frames) {
  const lines = groupBySurface(frames).map(
    ([surface, members]) =>
      `- ${surface} (${members.length}): ${members.map((frame) => listText(frame.viewId)).join(', ')}`
  );
  return `**Only in the linked set**\n\n${lines.join('\n')}`;
}

const LINKABLE_URL = /^https:\/\/[^\s()<>[\]]+$/;

/** The line under `## Screenshots` stating how much of the set the body carries. */
export function countsLine({ embedded, total, indexUrl, runUrl, listed }) {
  const where = listed ? 'are listed below and shown in the' : 'are only in the';
  const run = LINKABLE_URL.test(runUrl ?? '') ? ` ([capture run](${runUrl}))` : '';
  const budget = SCREENSHOT_BODY_MAX.toLocaleString('en-US');
  return (
    `Embedded ${embedded} of ${total} frames to keep this body under ${budget} characters; ` +
    `the other ${total - embedded} ${where} [full set](${indexUrl})${run}.`
  );
}

/** The `::warning::` for a body still over budget, naming the larger of its two fixed parts. */
export function overBudgetWarning({ bodyLength, authorLength, libraryLength }) {
  const cause =
    authorLength >= libraryLength
      ? `the author text outside the screenshot block is ${authorLength} characters`
      : `the Library section is ${libraryLength} characters`;
  const budget = SCREENSHOT_BODY_MAX.toLocaleString('en-US');
  return `::warning::The PR body is ${bodyLength} characters, over the ${budget} budget even with one frame embedded: ${cause}.`;
}

const HTML_ESCAPES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

const escapeHtml = (value) =>
  String(value ?? '').replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

function figureHtml(frame, baseUrl) {
  const label = escapeHtml(frame.label);
  const note = frame.note ? `<br>${escapeHtml(frame.note)}` : '';
  const src = escapeHtml([baseUrl, frame.key].join('/'));
  return (
    `<figure><img loading="lazy" src="${src}" alt="${label}">` +
    `<figcaption>${label} <code>${escapeHtml(frame.viewId)}</code>${note}</figcaption></figure>`
  );
}

/** Every frame grouped by surface; every interpolated string is escaped and every URL is `baseUrl`'s. */
export function buildScreenshotIndexHtml({ title, baseUrl, frames }) {
  const sections = groupBySurface(frames).map(
    ([surface, members]) =>
      `<section><h2>${escapeHtml(surface)} (${members.length})</h2>\n` +
      `${members.map((frame) => figureHtml(frame, baseUrl)).join('\n')}\n</section>`
  );
  const heading = escapeHtml(title);
  return (
    `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${heading}</title></head>\n` +
    `<body><h1>${heading}</h1>\n${sections.join('\n')}\n</body></html>\n`
  );
}
