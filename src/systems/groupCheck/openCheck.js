/**
 * The Open Group Check record, `groupCheck` on the starter's run (`data-models/spec.md` § Open
 * Group Check Record). `normalizeOpenGroupCheck` rebuilds it from an allowlist and never throws:
 * a record it cannot rebuild answers as damaged, holding its source untouched.
 */
import { isPlainObject, stringOnlyIdList } from '../../utils/scalars.js';

import { effectiveGroupSettings, normalizeGroupSettings } from './groupSettings.js';

export const OPEN_GROUP_CHECK_VERSION = 1;
/** A stage assigned to no one in particular: any eligible character may roll it. */
export const ANY_CHARACTER = 'any';

const KINDS = ['crafting', 'salvage'];
const STATUSES = ['open', 'finished', 'cancelled', 'expired'];
const CLOSE_REASONS = ['finished', 'cancelled', 'expired'];
const ROLES_BY_SHAPE = { oneRoll: ['help', 'final'], stages: ['stage'] };

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isBoolean = (value) => typeof value === 'boolean';
const nullOr = (test) => (value) => value == null || test(value);

/** The record's scalar fields; an absent nullable field reads null. */
const RECORD_FIELDS = [
  ['id', isNonEmptyString],
  ['kind', (value) => KINDS.includes(value)],
  ['status', (value) => STATUSES.includes(value)],
  ['openedAt', isFiniteNumber],
  ['openedByUserId', isNonEmptyString],
  ['expiresAt', nullOr(isFiniteNumber)],
  ['starterOnly', isBoolean],
  ['materialsTaken', isBoolean],
  ['closedAt', nullOr(isFiniteNumber)],
  ['closeReason', nullOr((value) => CLOSE_REASONS.includes(value))],
];
const CONTRIBUTION_FIELDS = [
  ['actorUuid', isNonEmptyString],
  ['userId', isNonEmptyString],
  ['total', isFiniteNumber],
  ['private', isBoolean],
  ['disadvantage', isBoolean],
  ['at', isFiniteNumber],
];
/** Optional contribution fields: absent is kept absent, and a present invalid value damages. */
const OPTIONAL_FIELDS = [
  ['passed', isBoolean],
  ['adds', (value) => isFiniteNumber(value) && value >= 0],
  ['target', isFiniteNumber],
  ['zeroPool', isBoolean],
  ['dice', Array.isArray],
];
/** What a private contribution never stores (§ Group Contribution Privacy). */
const PUBLIC_ONLY = new Set(['passed', 'adds', 'dice']);

/** The `contributionKey` of a roll: `final`, `stage:<stageId>` or `help:<actorUuid>`. */
export function contributionKey(role, { stageId = null, actorUuid = null } = {}) {
  if (role === 'final') return 'final';
  return role === 'stage' ? `stage:${stageId}` : `help:${actorUuid}`;
}

class Damage {
  constructor(reason) {
    this.reason = reason;
  }
}

function fieldsOf(raw, table, prefix) {
  const out = {};
  for (const [field, valid] of table) {
    if (!valid(raw[field])) return new Damage(`${prefix}${field}`);
    out[field] = raw[field] ?? null;
  }
  return out;
}

function snapshotSettings(raw) {
  const stored = normalizeGroupSettings(raw);
  return stored && stored.level !== 'off' ? effectiveGroupSettings(stored) : null;
}

function optionalFieldsOf(raw, role) {
  const out = {};
  for (const [field, valid] of OPTIONAL_FIELDS) {
    if (raw[field] === undefined) continue;
    if (!valid(raw[field])) return new Damage(`contribution.${field}`);
    const publicOnly = PUBLIC_ONLY.has(field) && raw.private === true;
    if (publicOnly || (field === 'dice' && role !== 'final')) continue;
    out[field] = raw[field];
  }
  return out;
}

function normalizeContribution(raw, settings) {
  if (!isPlainObject(raw)) return new Damage('contribution');
  if (!ROLES_BY_SHAPE[settings.rollShape].includes(raw.role))
    return new Damage('contribution.role');
  const fields = fieldsOf(raw, CONTRIBUTION_FIELDS, 'contribution.');
  if (fields instanceof Damage) return fields;
  const staged = raw.role === 'stage';
  const stageId = staged ? raw.stageId : null;
  if (staged && settings.stages.every((stage) => stage.id !== stageId)) {
    return new Damage('contribution.stageId');
  }
  const key = contributionKey(raw.role, { stageId, actorUuid: fields.actorUuid });
  if (raw.key !== key) return new Damage('contribution.key');
  const optional = optionalFieldsOf(raw, raw.role);
  if (optional instanceof Damage) return optional;
  return { key, role: raw.role, stageId, ...fields, ...optional };
}

/** The contributions in order; a later entry repeating a key is dropped, so the first stands. */
function normalizeContributions(raw, settings) {
  if (!Array.isArray(raw)) return new Damage('contributions');
  const byKey = new Map();
  for (const entry of raw) {
    const contribution = normalizeContribution(entry, settings);
    if (contribution instanceof Damage) return contribution;
    if (!byKey.has(contribution.key)) byKey.set(contribution.key, contribution);
  }
  return [...byKey.values()];
}

/** Every Group Stage's assignment: a stored character, else `any`; unknown stage ids drop. */
function normalizeAssignments(raw, settings) {
  if (settings.rollShape !== 'stages') return {};
  const stored = isPlainObject(raw) ? raw : {};
  return Object.fromEntries(
    settings.stages.map(({ id }) => [
      id,
      isNonEmptyString(stored[id]) ? stored[id].trim() : ANY_CHARACTER,
    ])
  );
}

function rebuild(raw, starterUuid) {
  if (!isPlainObject(raw)) return new Damage('record');
  if (raw.version !== OPEN_GROUP_CHECK_VERSION) return new Damage('version');
  const fields = fieldsOf(raw, RECORD_FIELDS, '');
  if (fields instanceof Damage) return fields;
  const settings = snapshotSettings(raw.settings);
  if (!settings) return new Damage('settings');
  const contributions = normalizeContributions(raw.contributions, settings);
  if (contributions instanceof Damage) return contributions;
  const asked = stringOnlyIdList(raw.asked).filter((uuid) => uuid !== starterUuid);
  const declined = stringOnlyIdList(raw.declined).filter(
    (uuid) => settings.rollShape !== 'oneRoll' || asked.includes(uuid)
  );
  return {
    version: OPEN_GROUP_CHECK_VERSION,
    ...fields,
    settings,
    asked,
    declined,
    assignments: normalizeAssignments(raw.assignments, settings),
    contributions,
  };
}

/**
 * The record rebuilt, or `{ damaged: true, reason, id, kind, source }` when it cannot be: a
 * damaged check takes no rolls, and `source` is the stored value, kept for a GM close.
 * `starterUuid` is the host run's actor, which `asked` never holds.
 */
export function normalizeOpenGroupCheck(raw, { starterUuid = null } = {}) {
  const rebuilt = rebuild(raw, starterUuid);
  if (!(rebuilt instanceof Damage)) return rebuilt;
  return {
    damaged: true,
    reason: rebuilt.reason,
    id: isNonEmptyString(raw?.id) ? raw.id : null,
    kind: KINDS.includes(raw?.kind) ? raw.kind : null,
    source: raw,
  };
}

export const isDamagedGroupCheck = (check) => !isPlainObject(check) || check.damaged === true;

/**
 * The check's status as read now: `damaged` for a damaged record, and `finished` once its run is
 * no longer active, unless it was closed as `cancelled` or `expired`.
 */
export function openGroupCheckStatus(check, { runActive = true } = {}) {
  if (isDamagedGroupCheck(check)) return 'damaged';
  if (check.status === 'cancelled' || check.status === 'expired') return check.status;
  return runActive === true ? check.status : 'finished';
}

/**
 * The check a starter already holds for this kind, crafting system and subject, or null: one
 * that reads `open`, or a damaged one, which holds its place until a GM closes it. `entries`
 * are `{ systemId, subjectId, runActive, check }`, one per run of the starter's, `check` as
 * normalized; a damaged check whose kind cannot be read holds both kinds.
 */
export function findHeldGroupCheck(entries, { kind, systemId, subjectId }) {
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (entry?.systemId !== systemId || entry?.subjectId !== subjectId) continue;
    const status = openGroupCheckStatus(entry.check, { runActive: entry.runActive });
    const damaged = status === 'damaged';
    const sameKind = entry.check?.kind === kind || (damaged && entry.check?.kind == null);
    if (sameKind && (damaged || status === 'open')) return entry;
  }
  return null;
}
