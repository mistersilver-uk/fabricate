/**
 * Gathering settings' Readiness findings: the system validation report's gathering issues, the
 * same ones the snapshot headline counts, as rows ordered critical, warning, then info, each with
 * where it lives and, when its record is an environment or a task, what opens it. Pure: every word
 * comes through `text(key, fallback, data)`.
 */
import { issueLinkKey } from '../systemOverviewDeepLinks.js';
import { issueMessage } from '../systemValidationGroups.js';

import { isGatheringIssue } from './gatheringSystemSnapshot.js';

const SEVERITIES = Object.freeze(['critical', 'warning', 'info']);
const TONES = Object.freeze({ critical: 'danger', warning: 'warning', info: 'info' });

// Where a finding lives, by the record its link opens: `[icon, key, fallback]`.
const WHERE = Object.freeze({
  environment: [
    'fas fa-tree',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereEnvironment',
    'Environments · {name}',
  ],
  task: [
    'fas fa-person-hiking',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereTask',
    'Tasks · {name}',
  ],
  event: [
    'fas fa-bolt',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereEvent',
    'Events · {name}',
  ],
  gatheringTask: [
    'fas fa-person-hiking',
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.WhereTask',
    'Tasks · {name}',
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
});

// What this screen opens, by link key: the record kind and the id it takes.
const OPENS = Object.freeze({
  environment: ['environment', (issue) => issue.environmentId],
  task: ['environment', (issue) => issue.environmentId],
  event: ['environment', (issue) => issue.environmentId],
  gatheringTask: ['task', (issue) => issue.entityId],
});
const OPEN_LABELS = Object.freeze({
  environment: [
    'FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenEnvironment',
    'Open environment',
  ],
  task: ['FABRICATE.Admin.Manager.GatheringSettings.Findings.OpenTask', 'Open task'],
});

const severityOf = (issue) => (SEVERITIES.includes(issue?.severity) ? issue.severity : 'info');

function open(issue, key, text) {
  const [kind, idOf] = OPENS[key] ?? [];
  const id = kind ? idOf(issue) : null;
  return id ? { kind, id: String(id), label: text(...OPEN_LABELS[kind]) } : null;
}

function finding(issue, index, text) {
  const key = issueLinkKey(issue);
  const severity = severityOf(issue);
  const [icon, whereKey, fallback] = WHERE[key] ?? WHERE.environment;
  return {
    id: `${issue.code}:${issue.entityId ?? issue.environmentId ?? ''}:${index}`,
    code: issue.code,
    severity,
    tone: TONES[severity],
    title: issueMessage(issue, text),
    where: { icon, text: text(whereKey, fallback, { name: issue.entityName ?? '' }) },
    open: open(issue, key, text),
  };
}

/**
 * @param {{ issues?: object[] } | null} validation The system validation report.
 * @param {(key: string, fallback: string, data?: object) => string} text
 * @returns {{ counts: { critical: number, warning: number, info: number }, findings: object[] }}
 */
export function gatheringReadinessFindings(validation, text) {
  const issues = Array.isArray(validation?.issues) ? validation.issues : [];
  const rows = issues.filter(isGatheringIssue).map((issue, index) => finding(issue, index, text));
  const counts = Object.fromEntries(
    SEVERITIES.map((severity) => [severity, rows.filter((row) => row.severity === severity).length])
  );
  const rank = (row) => SEVERITIES.indexOf(row.severity);
  return { counts, findings: rows.toSorted((a, b) => rank(a) - rank(b)) };
}
