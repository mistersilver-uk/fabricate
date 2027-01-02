/**
 * Group check settings on `craftingCheck.group` and `salvageCraftingCheck.group`: the stored
 * shape as the GM set it, the effective settings a check is used with, subject eligibility and
 * the required-group refusal (`data-models/spec.md` § Group Check Settings).
 */
import { localizeWith } from '../../utils/localizeWithFallback.js';
import { isPlainObject, stringOnlyIdList } from '../../utils/scalars.js';
import { durationToSeconds } from '../../utils/timeRequirementSeconds.js';
import { resolveActiveCraftingCheckFormula } from '../checkModifierResolver.js';
import { activeCheckEvaluation } from '../checkTarget.js';
import { resolveSalvageCheck } from '../salvageCheckUsability.js';

import { GROUP_CHECK_FIELDS } from './groupSubjectIds.js';
import { isTrustedGroupContext } from './trustedGroupContext.js';

const LEVELS = ['off', 'optional', 'required'];
const MAX_STAGES = 6;
const STAGE_NAME_LENGTH = 80;
/** The largest stored value of one duration unit, so the total stays a safe integer. */
const MAX_DURATION_UNIT = 9999;
const DEFAULT_DURATION = Object.freeze({ minutes: 0, hours: 8, days: 0, months: 0, years: 0 });

const CRAFTING_GROUP_MODES = new Set([
  'simple',
  'routedByIngredients',
  'routedByCheck',
  'progressive',
]);
const SALVAGE_GROUP_MODES = new Set(['simple', 'routed', 'progressive']);

const oneOf = (value, options) => (options.includes(value) ? value : options[0]);

/** An integer in `[min, max]`, else `fallback`; out-of-range values are not clamped. */
function integerIn(value, min, max, fallback) {
  const typed = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  const number = Number(value);
  if (!typed || !Number.isFinite(number)) return fallback;
  const whole = Math.trunc(number);
  return whole >= min && whole <= max ? whole : fallback;
}

function normalizeHelp(raw) {
  const help = isPlainObject(raw) ? raw : {};
  const max = integerIn(help.max, 1, 10, 3);
  return {
    min: Math.min(integerIn(help.min, 0, 10, 0), max),
    max,
    method: oneOf(help.method, ['roll', 'modifier']),
    adds: oneOf(help.adds, ['fixed', 'margin']),
    amount: integerIn(help.amount, 1, 20, 2),
    cap: help.cap === null ? null : integerIn(help.cap, 1, 40, 5),
  };
}

/** Strings only, de-duplicated, and pruned to the catalogue only when the basis is a `Set`. */
function normalizeStageModifierIds(ids, validIds) {
  if (!Array.isArray(ids)) return null;
  const kept = new Set();
  for (const id of ids) {
    if (typeof id !== 'string') continue;
    if (validIds instanceof Set && !validIds.has(id)) continue;
    kept.add(id);
  }
  return [...kept];
}

function normalizeStages(raw, validIds) {
  const seen = new Set();
  const stages = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    if (!isPlainObject(entry) || typeof entry.id !== 'string') continue;
    const id = entry.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    stages.push({
      id,
      name: typeof entry.name === 'string' ? entry.name.trim().slice(0, STAGE_NAME_LENGTH) : '',
      modifierIds: normalizeStageModifierIds(entry.modifierIds, validIds),
    });
  }
  return stages.slice(0, MAX_STAGES);
}

function normalizeDuration(raw) {
  if (!isPlainObject(raw)) return { ...DEFAULT_DURATION };
  return Object.fromEntries(
    Object.keys(DEFAULT_DURATION).map((unit) => [
      unit,
      integerIn(raw[unit], 0, MAX_DURATION_UNIT, 0),
    ])
  );
}

/** The stored group settings rebuilt from an allowlist, or `undefined` when there is no valid `level`. */
export function normalizeGroupSettings(raw, validCatalogueIds = null) {
  if (!isPlainObject(raw) || !LEVELS.includes(raw.level)) return;
  return {
    level: raw.level,
    who: oneOf(raw.who, ['party', 'anyCharacter']),
    rollShape: oneOf(raw.rollShape, ['oneRoll', 'stages']),
    help: normalizeHelp(raw.help),
    stages: normalizeStages(raw.stages, validCatalogueIds),
    stageModifiers: oneOf(raw.stageModifiers, ['shared', 'perStage']),
    combine: oneOf(raw.combine, ['average', 'sum']),
    sameCharacter: oneOf(raw.sameCharacter, ['allowed', 'disadvantage', 'refused']),
    openUntil: oneOf(raw.openUntil, ['finished', 'duration']),
    duration: normalizeDuration(raw.duration),
    setAside: raw.setAside !== false,
    subjectsOff: stringOnlyIdList(raw.subjectsOff),
  };
}

/** `{ group }` for a check that carries valid settings, else `{}`, so an absent key stays absent. */
export function groupSettingsField(raw, validCatalogueIds) {
  const group = normalizeGroupSettings(raw, validCatalogueIds);
  return group ? { group } : {};
}

/**
 * The settings a check is used with, or null when it is not a group check. `slot` is the
 * check slot rolled, `evaluation` its evaluation record and `modifierPolicy` the check's policy.
 */
export function effectiveGroupSettings(group, { slot, evaluation, modifierPolicy } = {}) {
  if (!isPlainObject(group) || group.level === 'off') return null;
  const effective = structuredClone(group);
  const { help } = effective;
  if (effective.stages.length < 2) effective.rollShape = 'oneRoll';
  if (effective.level === 'required') help.min = Math.min(Math.max(1, help.min), help.max);
  if (slot === 'progressive') help.method = 'modifier';
  if (evaluation?.product === 'sum' && evaluation?.direction === 'under') {
    effective.combine = 'average';
  }
  if (modifierPolicy === 'bySubject') effective.stageModifiers = 'shared';
  if (effective.stageModifiers === 'shared') {
    for (const stage of effective.stages) stage.modifierIds = null;
  }
  effective.durationSeconds = durationToSeconds(effective.duration);
  if (effective.durationSeconds === 0) effective.openUntil = 'finished';
  return effective;
}

const ineligible = (reason) => ({ eligible: false, reason });

/** Only `simple` mode reads the crafting check's on/off switch; the other modes roll a usable check. */
function craftingCheckSwitchedOn(system, mode) {
  if (mode !== 'simple') return true;
  return system?.craftingCheck?.enabled === true || system?.features?.craftingChecks === true;
}

function craftingEligibility(system, recipe) {
  const active = resolveActiveCraftingCheckFormula(system);
  if (!CRAFTING_GROUP_MODES.has(active.mode)) return ineligible('ineligible-mode');
  const steps = Array.isArray(recipe?.steps) ? recipe.steps.length : 0;
  if (steps > 1) return ineligible('multi-step');
  if (!craftingCheckSwitchedOn(system, active.mode) || !active.checkUsable) {
    return ineligible('no-check');
  }
  return { eligible: true, slot: active.slot, evaluation: activeCheckEvaluation(active.config) };
}

function salvageEligibility(system, component) {
  if (!system?.features?.salvage || component?.salvage?.enabled !== true) {
    return ineligible('salvage-disabled');
  }
  const active = resolveSalvageCheck(system);
  if (active.unsupportedMode || !SALVAGE_GROUP_MODES.has(active.mode)) {
    return ineligible('ineligible-mode');
  }
  if (!active.checkUsable) return ineligible('no-check');
  return { eligible: true, slot: active.mode, evaluation: activeCheckEvaluation(active.config) };
}

/** Whether a recipe (`crafting`) or component (`salvage`) can be made as a group at all. */
export function groupEligibility({ kind, system, subject }) {
  if (kind === 'crafting') return craftingEligibility(system, subject);
  if (kind === 'salvage') return salvageEligibility(system, subject);
  return ineligible('ineligible-mode');
}

/** The effective settings for a group subject, or null when the subject is made as today. */
export function isGroupSubject({ kind, system, subject }) {
  const check = system?.[GROUP_CHECK_FIELDS[kind]];
  const group = check?.group;
  if (!isPlainObject(group)) return null;
  const eligibility = groupEligibility({ kind, system, subject });
  if (!eligibility.eligible) return null;
  if (group.subjectsOff?.includes?.(String(subject?.id ?? ''))) return null;
  const { slot, evaluation } = eligibility;
  const effective = effectiveGroupSettings(group, {
    slot,
    evaluation,
    modifierPolicy: check.defaultModifierPolicy,
  });
  return effective ? { effective, slot, evaluation } : null;
}

/** The refusal a required group subject answers outside a trusted group context of its `kind`. */
export function groupRequirementRefusal({ kind, system, subject, trusted = null }) {
  if (isGroupSubject({ kind, system, subject })?.effective.level !== 'required') return null;
  if (isTrustedGroupContext(trusted) && trusted.kind === kind) return null;
  const key = 'FABRICATE.Group.Refusal.Required';
  return {
    success: false,
    refused: true,
    reason: 'group-check-required',
    message: localizeWith(
      (id) => globalThis.game?.i18n?.localize?.(id),
      key,
      undefined,
      'This needs a group check, so one character can’t do it alone.'
    ),
  };
}
