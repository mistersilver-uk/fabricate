/**
 * Gathering settings' Readiness findings: the system validation report's gathering issues, the
 * same ones the snapshot headline counts, as rows ordered critical, warning, then info. A finding
 * about a record is titled with the record's name, its Validation sentence the body; one about no
 * record (the gathering check, the Tasks library) is titled with the sentence. Each names the kind
 * of place it lives in, or none for a link key this table does not know, and what opens it: the
 * System Overview deep link for its issue, and nothing only where that link has no record to open.
 * Pure: every word comes through `text(key, fallback, data)`.
 */
import { createOverviewDeepLinks, issueLinkKey } from '../systemOverviewDeepLinks.js';
import { issueMessage } from '../systemValidationGroups.js';

import { isGatheringIssue } from './gatheringSystemSnapshot.js';

const SEVERITIES = Object.freeze(['critical', 'warning', 'info']);
const TONES = Object.freeze({ critical: 'danger', warning: 'warning', info: 'info' });

// The kind of place a finding lives in, by link key: `[icon, key, fallback]`.
const WHERE = Object.freeze({
  environment: [
    'fas fa-tree',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereEnvironment',
    'Environments',
  ],
  task: [
    'fas fa-person-hiking',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereTask',
    'Tasks',
  ],
  event: ['fas fa-bolt', 'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereEvent', 'Events'],
  gatheringTask: [
    'fas fa-person-hiking',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereTask',
    'Tasks',
  ],
  gatheringLibrary: [
    'fas fa-list-check',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereTasks',
    'Tasks',
  ],
  gatheringCheck: [
    'fas fa-dice-d20',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereCheck',
    'Checks · Gathering',
  ],
  gatheringRules: [
    'fas fa-scale-balanced',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereRules',
    'Gathering settings · Rules',
  ],
});
// The link keys whose finding is about a named record.
const RECORDS = new Set(['environment', 'task', 'event', 'gatheringTask']);

// The System Overview deep links, read for the record each one targets; the host opens them.
const { links: LINKS } = createOverviewDeepLinks({});
// What an Open button says, by link key: `[kind, key, fallback]`.
const OPENS = Object.freeze({
  environment: [
    'environment',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenEnvironment',
    'Open environment',
  ],
  gatheringTask: [
    'task',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenTask',
    'Open task',
  ],
  gatheringCheck: [
    'check',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenCheck',
    'Open check',
  ],
  gatheringLibrary: [
    'tasks',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenTasks',
    'Open tasks',
  ],
  gatheringRules: [
    'rules',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenEventsSwitch',
    'Open events switch',
  ],
});
// Task and event issues open their owning environment.
const OPEN_KEYS = Object.freeze({ task: 'environment', event: 'environment' });

const severityOf = (issue) => (SEVERITIES.includes(issue?.severity) ? issue.severity : 'info');
const nameOf = (value) => String(value ?? '').trim();

/** The name of the record an Open opens: the owning environment's, else the issue's own. */
function openedName(issue, kind, environments) {
  if (['check', 'tasks', 'rules'].includes(kind)) return '';
  if (kind === 'environment' && issue.kind !== 'environment') {
    const owner = environments.find((environment) => environment?.id === issue.environmentId);
    return nameOf(owner?.name);
  }
  return nameOf(issue.entityName);
}

/** The finding's Open, or `null` where its deep link has no record to open. */
function open(issue, key, text, environments) {
  const [kind, labelKey, fallback] = OPENS[OPEN_KEYS[key] ?? key] ?? [];
  const target = Object.hasOwn(LINKS, key) ? LINKS[key].targetId(issue) : null;
  if (!kind || !target) return null;
  const label = text(labelKey, fallback);
  const name = openedName(issue, kind, environments);
  const ariaLabel = name
    ? text('FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenNamed', '{action} {name}', {
        action: label,
        name,
      })
    : label;
  return { kind, label, ariaLabel };
}

function finding(issue, index, text, environments) {
  const key = issueLinkKey(issue);
  const severity = severityOf(issue);
  const place = WHERE[key];
  const message = issueMessage(issue, text);
  const record = RECORDS.has(key) ? nameOf(issue.entityName) : '';
  return {
    id: `${issue.code}:${issue.entityId ?? issue.environmentId ?? ''}:${index}`,
    code: issue.code,
    issue,
    severity,
    tone: TONES[severity],
    title: record || message,
    text: record ? message : '',
    where: place ? { icon: place[0], text: text(place[1], place[2]) } : null,
    open: open(issue, key, text, environments),
  };
}

/**
 * @param {{ issues?: object[] } | null} validation The system validation report.
 * @param {(key: string, fallback: string, data?: object) => string} text
 * @param {object[]} [environments] The system's environments, which name an owning environment.
 * @returns {{ counts: { critical: number, warning: number, info: number }, findings: object[] }}
 */
export function gatheringReadinessFindings(validation, text, environments = []) {
  const issues = Array.isArray(validation?.issues) ? validation.issues : [];
  const places = Array.isArray(environments) ? environments : [];
  const rows = issues
    .filter(isGatheringIssue)
    .map((issue, index) => finding(issue, index, text, places));
  const counts = Object.fromEntries(
    SEVERITIES.map((severity) => [severity, rows.filter((row) => row.severity === severity).length])
  );
  const rank = (row) => SEVERITIES.indexOf(row.severity);
  return { counts, findings: rows.toSorted((a, b) => rank(a) - rank(b)) };
}
