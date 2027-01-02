/**
 * System Validation's group check findings, both non-blocking warnings: each subject of a
 * required group check that cannot be made as a group (`groupCheckIneligibleSubject`), and a
 * check whose stages force disadvantage that it cannot take (`groupDisadvantageUnavailable`).
 */
import { trimString } from '../../utils/scalars.js';
import { resolveActiveCraftingCheckFormula } from '../checkModifierResolver.js';
import { resolveSalvageCheck } from '../salvageCheckUsability.js';

import { forcedDisadvantageApplies } from './forcedDisadvantage.js';
import { groupEligibility, isGroupSubject, normalizeGroupSettings } from './groupSettings.js';
import { GROUP_CHECK_FIELDS } from './groupSubjectIds.js';

const plain = (record) => (typeof record?.toJSON === 'function' ? record.toJSON() : record);

/** The subjects each kind is made from: every recipe, and each component with salvage on. */
function subjectsOf(system, kind, { recipes, components }) {
  if (kind === 'crafting') return (Array.isArray(recipes) ? recipes : []).map(plain);
  if (system?.features?.salvage !== true) return [];
  const list = Array.isArray(components) ? components : [];
  return list.map(plain).filter((component) => component?.salvage?.enabled === true);
}

const ISSUE_SHAPES = {
  crafting: {
    kind: 'recipe',
    fallbackName: 'recipe',
    nav: { view: 'recipe-edit', tab: 'overview' },
  },
  salvage: { kind: 'salvage', fallbackName: 'component', nav: { view: 'items' } },
};

function ineligibleIssue(kind, subject, reason) {
  const shape = ISSUE_SHAPES[kind];
  return {
    kind: shape.kind,
    entityId: subject.id ?? null,
    entityName: trimString(subject.name) || subject.id || shape.fallbackName,
    severity: 'warning',
    code: 'groupCheckIneligibleSubject',
    activity: kind,
    reason,
    message:
      'The group check is required, but this cannot be made as a group, so one character makes it alone.',
    nav: shape.nav,
  };
}

function ineligibleSubjectIssues(system, kind, subjects) {
  const group = system?.[GROUP_CHECK_FIELDS[kind]]?.group;
  if (group?.level !== 'required') return [];
  const off = new Set(Array.isArray(group.subjectsOff) ? group.subjectsOff : []);
  const issues = [];
  for (const subject of subjects) {
    if (!subject || off.has(String(subject.id ?? ''))) continue;
    const eligibility = groupEligibility({ kind, system, subject });
    if (!eligibility.eligible) issues.push(ineligibleIssue(kind, subject, eligibility.reason));
  }
  return issues;
}

const ACTIVE_CHECKS = {
  crafting: resolveActiveCraftingCheckFormula,
  salvage: resolveSalvageCheck,
};

/** The first group subject of this kind whose stages force disadvantage, as `isGroupSubject` answers. */
function stagedDisadvantageSubject(system, kind, subjects) {
  for (const subject of subjects) {
    const grouped = isGroupSubject({ kind, system, subject });
    const effective = grouped?.effective;
    if (effective?.rollShape === 'stages' && effective.sameCharacter === 'disadvantage') {
      return grouped;
    }
  }
  return null;
}

function disadvantageIssue(system, kind, subjects) {
  const grouped = stagedDisadvantageSubject(system, kind, subjects);
  if (!grouped) return [];
  const active = ACTIVE_CHECKS[kind](system);
  const applies = forcedDisadvantageApplies({
    advantage: active.config?.advantage,
    evaluation: grouped.evaluation,
    authoredFormula: active.rollFormula,
  });
  if (applies) return [];
  return [
    {
      kind: 'system',
      entityId: null,
      entityName: String(system?.name ?? ''),
      severity: 'warning',
      code: 'groupDisadvantageUnavailable',
      activity: kind,
      message:
        'A character rolling a second stage should roll at disadvantage, but this check cannot roll at disadvantage, so that stage is rolled normally.',
      nav: { view: 'system-overview' },
    },
  ];
}

/** The system with each check's `group` rebuilt, so a stored shape the normalizer missed reads safely. */
function withNormalizedGroups(system) {
  const out = { ...system };
  for (const field of Object.values(GROUP_CHECK_FIELDS)) {
    const check = system[field];
    if (check?.group !== undefined)
      out[field] = { ...check, group: normalizeGroupSettings(check.group) };
  }
  return out;
}

/** The group check findings for one system, from the recipes and components it holds. */
export function collectGroupCheckIssues(raw, { recipes, components } = {}) {
  if (!raw || typeof raw !== 'object') return [];
  const system = withNormalizedGroups(raw);
  const issues = [];
  for (const kind of Object.keys(GROUP_CHECK_FIELDS)) {
    const subjects = subjectsOf(system, kind, { recipes, components });
    issues.push(
      ...ineligibleSubjectIssues(system, kind, subjects),
      ...disadvantageIssue(system, kind, subjects)
    );
  }
  return issues;
}
