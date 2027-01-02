/**
 * System Validation's group check findings, all non-blocking warnings, each carrying `activity`:
 * a required group check the whole system cannot make as a group (`groupCheckUnavailable`), each
 * subject of a required check that cannot be made as a group for a reason of its own
 * (`groupCheckIneligibleSubject`), and stages that force disadvantage the check cannot take
 * (`groupDisadvantageUnavailable`).
 */
import { trimString } from '../../utils/scalars.js';
import { resolveActiveCraftingCheckFormula } from '../checkModifierResolver.js';
import { resolveSalvageCheck } from '../salvageCheckUsability.js';

import { forcedDisadvantageApplies } from './forcedDisadvantage.js';
import { groupEligibility, normalizeGroupSettings } from './groupSettings.js';
import { GROUP_CHECK_FIELDS } from './groupSubjectIds.js';

const plain = (record) => (typeof record?.toJSON === 'function' ? record.toJSON() : record);

/** Reasons that come from the system's mode or check, so no subject can fix them. */
const SYSTEM_REASONS = new Set(['ineligible-mode', 'no-check']);
/** A stand-in subject that passes every per-subject rule, to read the system's own reason. */
const PROBES = { crafting: { id: '', steps: [] }, salvage: { id: '', salvage: { enabled: true } } };
const ACTIVE_CHECKS = {
  crafting: resolveActiveCraftingCheckFormula,
  salvage: resolveSalvageCheck,
};
const SUBJECT_ISSUES = {
  crafting: {
    kind: 'recipe',
    fallbackName: 'recipe',
    nav: { view: 'recipe-edit', tab: 'overview' },
  },
  salvage: { kind: 'salvage', fallbackName: 'component', nav: { view: 'items' } },
};

/** The subjects each kind is made from, less `subjectsOff`: every recipe, and each component with salvage on. */
function subjectsOf(system, kind, { recipes, components }, off) {
  const salvageOn = system.features?.salvage === true;
  const source = kind === 'crafting' ? recipes : salvageOn && components;
  const list = Array.isArray(source) ? source : [];
  return list
    .map(plain)
    .filter((subject) => subject && (kind === 'crafting' || subject.salvage?.enabled === true))
    .filter((subject) => !off.has(String(subject.id ?? '')));
}

function unavailableIssue(system, kind, reason) {
  return {
    kind: 'system',
    entityId: null,
    entityName: String(system.name ?? ''),
    severity: 'warning',
    code: 'groupCheckUnavailable',
    activity: kind,
    reason,
    message: 'Group checks are required, but this check cannot be made as a group.',
    nav: { view: 'system-overview' },
  };
}

function ineligibleIssue(kind, subject, reason) {
  const shape = SUBJECT_ISSUES[kind];
  return {
    kind: shape.kind,
    entityId: subject.id ?? null,
    entityName: trimString(subject.name) || subject.id || shape.fallbackName,
    severity: 'warning',
    code: 'groupCheckIneligibleSubject',
    activity: kind,
    reason,
    message: 'Group checks are required, but this cannot be made as a group.',
    nav: shape.nav,
  };
}

/** Whether the stored settings roll stages that can force disadvantage. */
const canForceDisadvantage = (group) =>
  group.rollShape === 'stages' &&
  group.stages.length >= 2 &&
  group.sameCharacter === 'disadvantage';

function disadvantageIssues(system, kind, evaluation) {
  const active = ACTIVE_CHECKS[kind](system);
  const applies = forcedDisadvantageApplies({
    advantage: active.config?.advantage,
    evaluation,
    authoredFormula: active.rollFormula,
  });
  if (applies) return [];
  return [
    {
      kind: 'system',
      entityId: null,
      entityName: String(system.name ?? ''),
      severity: 'warning',
      code: 'groupDisadvantageUnavailable',
      activity: kind,
      message: 'Stages should roll at disadvantage, but this check cannot roll at disadvantage.',
      nav: { view: 'system-overview' },
    },
  ];
}

/** One activity's findings; each subject's eligibility is worked out once. */
function activityIssues(system, kind, lists) {
  const group = normalizeGroupSettings(system[GROUP_CHECK_FIELDS[kind]]?.group);
  if (!group || group.level === 'off') return [];
  const required = group.level === 'required';
  const forces = canForceDisadvantage(group);
  if (!required && !forces) return [];
  const subjects = subjectsOf(system, kind, lists, new Set(group.subjectsOff));
  if (subjects.length === 0) return [];
  const overall = groupEligibility({ kind, system, subject: PROBES[kind] });
  if (SYSTEM_REASONS.has(overall.reason)) {
    return required ? [unavailableIssue(system, kind, overall.reason)] : [];
  }
  const issues = [];
  let eligible = null;
  for (const subject of subjects) {
    const eligibility = groupEligibility({ kind, system, subject });
    if (eligibility.eligible) eligible ??= eligibility;
    else if (required) issues.push(ineligibleIssue(kind, subject, eligibility.reason));
  }
  if (eligible && forces) {
    issues.push(...disadvantageIssues(system, kind, eligible.evaluation));
  }
  return issues;
}

/** The group check findings for one system; an activity with nothing to check reads no subject. */
export function collectGroupCheckIssues(system, lists = {}) {
  if (!system || typeof system !== 'object') return [];
  return Object.keys(GROUP_CHECK_FIELDS).flatMap((kind) => activityIssues(system, kind, lists));
}
