/** The codes and failure strings of what the published-component exclusion list breaks. A leaf: it imports nothing. */

/** The remedy every failure of a publishable component names. */
export const REMEDY =
  'publish it, or add it to scripts/lib/publishedComponentExclusions.json with a reason';

/** Stable identities for what the exclusion list and the published set break. */
export const EXCLUSION_FAILURE_CODES = Object.freeze({
  EXCLUSIONS_MISSING: 'EXCLUSIONS_MISSING',
  REASON_MALFORMED: 'REASON_MALFORMED',
  PART_OF_NOT_A_ROW: 'PART_OF_NOT_A_ROW',
  LISTED_TWICE: 'LISTED_TWICE',
  LISTED_AND_PUBLISHED: 'LISTED_AND_PUBLISHED',
  LISTED_NOT_A_CANDIDATE: 'LISTED_NOT_A_CANDIDATE',
  LISTED_FAILS_STATIC_RULE: 'LISTED_FAILS_STATIC_RULE',
  PUBLISHABLE_UNACCOUNTED: 'PUBLISHABLE_UNACCOUNTED',
});

/** How each issue code renders as the failure string a reader sees. */
const RENDERERS = Object.freeze({
  [EXCLUSION_FAILURE_CODES.EXCLUSIONS_MISSING]: ({ path }) => `${path} is missing`,
  [EXCLUSION_FAILURE_CODES.REASON_MALFORMED]: ({ path }) =>
    `${path} has no reason of the form "<code>: <text>"`,
  [EXCLUSION_FAILURE_CODES.PART_OF_NOT_A_ROW]: ({ path, part }) =>
    `${path} is part of ${part}, which is no design-system row`,
  [EXCLUSION_FAILURE_CODES.LISTED_TWICE]: ({ path }) => `${path} is listed twice`,
  [EXCLUSION_FAILURE_CODES.LISTED_AND_PUBLISHED]: ({ path }) => `${path} is listed and published`,
  [EXCLUSION_FAILURE_CODES.LISTED_NOT_A_CANDIDATE]: ({ path }) =>
    `${path} is listed and is no design-system candidate`,
  [EXCLUSION_FAILURE_CODES.LISTED_FAILS_STATIC_RULE]: ({ path, rule }) =>
    `${path} is listed and fails a static rule: ${rule}`,
  [EXCLUSION_FAILURE_CODES.PUBLISHABLE_UNACCOUNTED]: ({ path }) =>
    `${path} is publishable and neither published nor listed: ${REMEDY}`,
});

/** The failure string an issue record renders as. */
export const renderExclusionIssue = (issue) => RENDERERS[issue.code](issue);

/** A row's reason: a code from the closed set, then free text. */
const REASON =
  /^(?:no-consumer|domain-coupled|event-argument|item-spread|part-of:(?<part>\S+?)|pending:#\d+): \S.*$/u;

/** The issue record of a row's `reason`, or `null` when it holds a code and its text. */
function reasonIssue({ path, reason }, paths) {
  const match = REASON.exec(typeof reason === 'string' ? reason.trim() : '');
  if (!match) return { code: EXCLUSION_FAILURE_CODES.REASON_MALFORMED, path };
  const part = match.groups.part;
  return part && !paths.has(part)
    ? { code: EXCLUSION_FAILURE_CODES.PART_OF_NOT_A_ROW, path, part }
    : null;
}

/**
 * What the exclusion list and the published set break at one side, as `{ code, path, … }` records:
 * a missing list, a row with no reason or a repeated path, a listed path that is published, is no
 * candidate or fails a static rule, and a publishable candidate that is neither published nor
 * listed. `report` is `ratchetReport(context)`; `exclusionsPath` names the list.
 */
export function issuesOf(context, report, exclusionsPath) {
  const { exclusions, rows } = context;
  if (exclusions === null) {
    return [{ code: EXCLUSION_FAILURE_CODES.EXCLUSIONS_MISSING, path: exclusionsPath }];
  }
  const candidates = new Set(report.candidates);
  const published = new Set(report.published);
  const listed = new Set();
  const paths = new Set(rows.map((row) => row.path));
  const issues = [];
  for (const row of exclusions) {
    const fault = reasonIssue(row, paths);
    if (fault) issues.push(fault);
    if (listed.has(row.path)) {
      issues.push({ code: EXCLUSION_FAILURE_CODES.LISTED_TWICE, path: row.path });
    }
    listed.add(row.path);
    if (published.has(row.path)) {
      issues.push({ code: EXCLUSION_FAILURE_CODES.LISTED_AND_PUBLISHED, path: row.path });
    }
    if (!candidates.has(row.path)) {
      issues.push({ code: EXCLUSION_FAILURE_CODES.LISTED_NOT_A_CANDIDATE, path: row.path });
    }
    if (Object.hasOwn(report.staticFailures, row.path)) {
      issues.push({
        code: EXCLUSION_FAILURE_CODES.LISTED_FAILS_STATIC_RULE,
        path: row.path,
        rule: report.staticFailures[row.path][0],
      });
    }
  }
  const unaccounted = report.publishable.filter(
    (path) => !published.has(path) && !listed.has(path)
  );
  return [
    ...issues,
    ...unaccounted.map((path) => ({ code: EXCLUSION_FAILURE_CODES.PUBLISHABLE_UNACCOUNTED, path })),
  ];
}

/** An issue's identity: its code, the path it names, then the part it names, if any. */
export const exclusionIdentity = ({ code, path, part }) =>
  part ? [code, path, part] : [code, path];
