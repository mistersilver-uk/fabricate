/**
 * The Open Group Check record, `groupCheck` on the starter's run (`data-models/spec.md` § Open
 * Group Check Record). `normalizeOpenGroupCheck` rebuilds it from an allowlist and never throws:
 * a record it cannot rebuild answers as damaged, holding its source untouched.
 */
import { isPlainObject } from '../../utils/scalars.js';

import { effectiveGroupSettings, normalizeGroupSettings } from './groupSettings.js';

export const OPEN_GROUP_CHECK_VERSION = 1;
/** A stage assigned to no one in particular: any eligible character may roll it. */
export const ANY_CHARACTER = 'any';

const KINDS = new Set(['crafting', 'salvage']);
const STATUSES = new Set(['open', 'finished', 'cancelled', 'expired']);
const CLOSE_REASONS = new Set(['finished', 'cancelled', 'expired']);
const ROLES_BY_SHAPE = { oneRoll: ['help', 'final'], stages: ['stage'] };

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isBoolean = (value) => typeof value === 'boolean';
const nullOr = (test) => (value) => value == null || test(value);

/** The record's scalar fields; an absent nullable field reads null. */
const RECORD_FIELDS = [
  ['id', isNonEmptyString],
  ['kind', (value) => KINDS.has(value)],
  ['status', (value) => STATUSES.has(value)],
  ['openedAt', isFiniteNumber],
  ['openedByUserId', isNonEmptyString],
  ['expiresAt', nullOr(isFiniteNumber)],
  ['starterOnly', isBoolean],
  ['materialsTaken', isBoolean],
  ['closedAt', nullOr(isFiniteNumber)],
  ['closeReason', nullOr((value) => CLOSE_REASONS.has(value))],
];
const CONTRIBUTION_FIELDS = [
  ['actorUuid', isNonEmptyString],
  ['userId', isNonEmptyString],
  ['total', isFiniteNumber],
  ['private', isBoolean],
  ['disadvantage', isBoolean],
  ['recordedAt', isFiniteNumber],
];
/** Optional contribution fields: absent is kept absent, and a present invalid value damages. */
const OPTIONAL_FIELDS = [
  ['passed', isBoolean],
  ['adds', (value) => isFiniteNumber(value) && value >= 0],
  ['target', isFiniteNumber],
  ['zeroPool', isBoolean],
  ['diceGroups', (value) => Array.isArray(value) && value.every(isPlainObject)],
];
/** What a private contribution never stores; it may keep `target` and `zeroPool`. */
const PUBLIC_ONLY = new Set(['passed', 'adds', 'diceGroups']);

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
    if (publicOnly || (field === 'diceGroups' && role !== 'final')) continue;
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
  const stageKnown = settings.stages.some((stage) => stage.id === stageId);
  if (staged ? !stageKnown : raw.stageId != null) return new Damage('contribution.stageId');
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

/** A de-duplicated list of non-empty strings, or damage when it is not one. */
function uuidListOf(raw, field) {
  const list = raw[field];
  if (!Array.isArray(list) || !list.every(isNonEmptyString)) return new Damage(field);
  return [...new Set(list.map((uuid) => uuid.trim()))];
}

/**
 * Every stage's assignment: a stored character, else `any`. An entry for an unknown stage is
 * dropped, and a one-roll check keeps none.
 */
function normalizeAssignments(raw, settings) {
  if (!isPlainObject(raw)) return new Damage('assignments');
  if (settings.rollShape !== 'stages') return {};
  const out = {};
  for (const { id } of settings.stages) {
    const named = Object.hasOwn(raw, id) ? raw[id] : ANY_CHARACTER;
    if (!isNonEmptyString(named)) return new Damage('assignments');
    out[id] = named.trim();
  }
  return out;
}

/** An open check has no close; a closed one is closed for the reason its status names. */
function closeDamage({ status, closedAt, closeReason }) {
  if (status === 'open') return closedAt === null && closeReason === null ? null : 'closeReason';
  return closeReason === status ? null : 'closeReason';
}

/**
 * `asked`, `declined` and `assignments`. The starter in `asked`, and a decline by someone not
 * asked on a one-roll check, are dropped quietly, because party changes and edits can cause them.
 */
function participantsOf(raw, settings, starterUuid) {
  const asked = uuidListOf(raw, 'asked');
  if (asked instanceof Damage) return asked;
  const declined = uuidListOf(raw, 'declined');
  if (declined instanceof Damage) return declined;
  const assignments = normalizeAssignments(raw.assignments, settings);
  if (assignments instanceof Damage) return assignments;
  const others = asked.filter((uuid) => uuid !== starterUuid);
  const oneRoll = settings.rollShape === 'oneRoll';
  return {
    asked: others,
    declined: declined.filter((uuid) => !oneRoll || others.includes(uuid)),
    assignments,
  };
}

function rebuild(raw, starterUuid) {
  if (!isPlainObject(raw)) return new Damage('record');
  if (raw.version !== OPEN_GROUP_CHECK_VERSION) return new Damage('version');
  const fields = fieldsOf(raw, RECORD_FIELDS, '');
  if (fields instanceof Damage) return fields;
  const closed = closeDamage(fields);
  if (closed) return new Damage(closed);
  const settings = snapshotSettings(raw.settings);
  if (!settings) return new Damage('settings');
  const participants = participantsOf(raw, settings, starterUuid);
  if (participants instanceof Damage) return participants;
  const contributions = normalizeContributions(raw.contributions, settings);
  if (contributions instanceof Damage) return contributions;
  return {
    version: OPEN_GROUP_CHECK_VERSION,
    ...fields,
    settings,
    ...participants,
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
    kind: KINDS.has(raw?.kind) ? raw.kind : null,
    source: raw,
  };
}

export const isDamagedGroupCheck = (check) => !isPlainObject(check) || check.damaged === true;

/**
 * The check's status as read now: `damaged` for a damaged record, and `finished` once its run is
 * no longer active, unless its stored status is `cancelled` or `expired`.
 */
export function openGroupCheckStatus(check, { runActive = true } = {}) {
  if (isDamagedGroupCheck(check)) return 'damaged';
  if (check.status === 'cancelled' || check.status === 'expired') return check.status;
  return runActive === true ? check.status : 'finished';
}

/**
 * The check a starter already holds for this kind, crafting system and subject, or null: one
 * that reads `open`, or a damaged one on a run that is still active, which holds its place until
 * a GM closes it. `entries` are `{ systemId, subjectId, runActive, check }`, one per run that
 * carries `groupCheck`, `check` as normalized; a run with no check holds nothing, and a damaged
 * check whose kind cannot be read holds both kinds.
 */
export function findHeldGroupCheck(entries, { kind, systemId, subjectId }) {
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (entry?.check == null) continue;
    if (entry.systemId !== systemId || entry.subjectId !== subjectId) continue;
    const status = openGroupCheckStatus(entry.check, { runActive: entry.runActive });
    const damaged = status === 'damaged' && entry.runActive === true;
    const sameKind = entry.check.kind === kind || (damaged && entry.check.kind == null);
    if (sameKind && (damaged || status === 'open')) return entry;
  }
  return null;
}
