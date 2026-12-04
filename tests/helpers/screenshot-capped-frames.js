/** Synthetic published frame sets and readers for the capped screenshot block (issue 3195). */

import { parseScreenshotEvidenceImages } from '../../scripts/lib/screenshotEvidenceMatching.js';
import {
  evidenceNoteForCaseId,
  labelForCaseId,
  publishableCases,
} from '../../scripts/lib/viewLabCases.js';

export const CAPPED_BASE_URL = 'https://test-bucket.s3.eu-west-2.amazonaws.com';

/** The first `count` publishable case ids, so ids, labels and notes have real lengths. */
export function realCaseIds(count, { exclude = [] } = {}) {
  const skipped = new Set(exclude);
  const ids = publishableCases()
    .map((viewCase) => viewCase.id)
    .filter((id) => !skipped.has(id))
    .slice(0, count);
  if (ids.length !== count) throw new Error(`only ${ids.length} publishable cases, not ${count}`);
  return ids;
}

/** `uploadScreenshotObjects`-shaped records for these ids under one PR and head. */
export function uploadedFrames({ prNumber, headSha, ids, baseUrl = CAPPED_BASE_URL }) {
  return ids.map((viewId) => {
    const key = `pr-screenshots/${prNumber}/${headSha}/${viewId}.png`;
    return {
      viewId,
      label: labelForCaseId(viewId) || viewId,
      note: evidenceNoteForCaseId(viewId) || '',
      url: `${baseUrl}/${key}`,
      key,
    };
  });
}

/** The case ids the managed block embeds as images, in body order. */
export function embeddedCaseIds(body, prNumber) {
  return parseScreenshotEvidenceImages(body, { prNumber }).inBlock.map((frame) => frame.caseId);
}

/** The compact list's `- <group> (n): a, b` lines, parsed, in body order. */
export function compactListGroups(body) {
  const start = body.indexOf('**Only in the linked set**');
  if (start === -1) return [];
  return [...body.slice(start).matchAll(/^- (\S+) \((\d+)\): (.+)$/gm)].map((match) => ({
    group: match[1],
    count: Number(match[2]),
    ids: match[3].split(', '),
  }));
}
