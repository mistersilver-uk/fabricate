/**
 * The stored shape of a gathering run at flags.fabricate.gatheringRuns: what a write picks from
 * its caller's data, and how a stored record or container is read back. `now` is the manager's
 * clock, read only where a time gate names no start.
 */
import { cloneJson, stringOrNull } from '../utils/scalars.js';
import { durationToSeconds } from '../utils/timeRequirementSeconds.js';

import { groupEvidenceFields, trimRunHistory } from './choiceGroupAward.js';
import { observeExecutionJournal } from './runExecutionJournal.js';
import { historyEvidenceFields, itemReceipt } from './runHistoryEvidence.js';
import { RUN_JOURNAL_KEYS } from './runJournalReconstruction.js';
import {
  getRunLifecycleContract,
  isTerminalRunStatus,
  preserveRunLifecycleFields,
} from './runLifecycleState.js';

export const HISTORY_LIMIT = 50;

const ACTIVE_STATUSES = new Set(['inProgress', 'waitingTime']);

export function isActiveGatheringStatus(status) {
  return ACTIVE_STATUSES.has(status);
}

/** `now` as given, else a refusal that names it: a reader without a clock cannot date a gate. */
function requireClock(now) {
  if (typeof now === 'function') return now;
  throw Object.assign(new TypeError('Fabricate | Reading a gathering run needs a `now` clock'), {
    code: 'RUN_CLOCK_REQUIRED',
  });
}

export function normalizeGatheringRunContainer(raw = {}, { actor = null, now } = {}) {
  requireClock(now);
  const active = {};
  const latestActiveByTask = new Map();
  const activeEntries =
    raw?.active && typeof raw.active === 'object' && !Array.isArray(raw.active)
      ? Object.entries(raw.active)
      : [];

  for (const [runId, record] of activeEntries) {
    const run = normalizeGatheringRun(
      { ...record, id: record?.id || runId },
      { actor, terminal: false, now }
    );
    if (!run) continue;
    const previous = latestActiveByTask.get(run.taskId);
    if (!previous || compareRunFreshness(run, previous) >= 0) {
      latestActiveByTask.set(run.taskId, run);
    }
  }

  for (const run of latestActiveByTask.values()) {
    active[run.id] = run;
  }

  const history = (Array.isArray(raw?.history) ? raw.history : [])
    .map((record) => normalizeGatheringRun(record, { actor, terminal: true, now }))
    .filter(Boolean)
    .sort(compareNewestFirst);

  return { active, history: trimRunHistory(history, HISTORY_LIMIT) };
}

export function normalizeGatheringRun(record = {}, { actor = null, terminal = false, now } = {}) {
  requireClock(now);
  if (!record || typeof record !== 'object') return null;
  if (!terminal && isTerminalRunStatus(record.status)) return null;

  const identity = normalizeRunIdentity(record, actor);
  if (!identity) return null;

  if (getRunLifecycleContract(record) === 'unsupported') {
    return { ...cloneJson(record), ...identity.refs };
  }

  const status = normalizeStatus(record.status, terminal);
  if (terminal && !isTerminalRunStatus(status)) return null;
  if (!terminal && !ACTIVE_STATUSES.has(status)) return null;

  const run = {
    ...identity.base,
    status,
    startedAtWorldTime: numberOrDefault(record.startedAtWorldTime, 0),
    updatedAtWorldTime: numberOrDefault(record.updatedAtWorldTime, record.startedAtWorldTime, 0),
    ...preserveRunLifecycleFields(record),
  };

  for (const key of RUN_JOURNAL_KEYS) {
    const journal = record[key];
    if (getRunLifecycleContract(record) !== 'current' || !journal || typeof journal !== 'object')
      continue;
    run[key] = observeExecutionJournal(journal);
  }

  if (terminal) {
    run.completedAtWorldTime = numberOrDefault(record.completedAtWorldTime, run.updatedAtWorldTime);
  }

  const timeGate = normalizeGatheringTimeGate(record.timeGate, now);
  if (timeGate) run.timeGate = timeGate;
  if (!terminal && status === 'waitingTime' && !timeGate) return null;

  copyGatheringRunEvidence(run, record);
  Object.assign(run, historyEvidenceFields(record), groupEvidenceFields(record));
  if (getRunLifecycleContract(record) === 'current') delete run.historySettlement;
  run.usedTools = normalizeRunItems(record.usedTools);
  run.createdResults =
    terminal && status === 'cancelled' ? [] : normalizeRunItems(record.createdResults);

  return run;
}

export function normalizeGatheringTimeGate(data, now) {
  requireClock(now);
  if (!data || typeof data !== 'object') return null;
  const initiatedAt = numberOrDefault(data.initiatedAt, now());
  const declaredSeconds = numberOrDefault(data.requiredSeconds, null);
  const durationSeconds = declaredSeconds ?? durationToSeconds(data);
  const availableAt = numberOrDefault(data.availableAt, initiatedAt + durationSeconds);
  const requiredSeconds = durationSeconds > 0 ? durationSeconds : availableAt - initiatedAt;

  if (!Number.isFinite(requiredSeconds) || requiredSeconds <= 0) return null;
  if (!Number.isFinite(initiatedAt) || !Number.isFinite(availableAt)) return null;

  return {
    requiredSeconds,
    availableAt,
    initiatedAt,
  };
}

export function pickRunPayload(data = {}) {
  const payload = {};
  for (const field of [
    'craftingSystemId',
    'environmentId',
    'taskId',
    'timeGate',
    'checkResult',
    'economyEvidence',
    'conditionSnapshot',
    'characterModifierSnapshot',
    'riskLevel',
    'realmIds',
    'componentSourceActorUuids',
    'encounterOutcome',
    'chatMessageIds',
    'revealEvents',
    'usedTools',
    'createdResults',
    'lifecycleVersion',
    'runRevision',
    'completionMode',
    'pauseState',
    'pausedDurationSeconds',
    'executionJournal',
    'awardChoiceJournal',
    'resolutionSnapshot',
    'historySettlement',
    'groupAwards',
    'pendingAwardChoices',
  ]) {
    if (data[field] !== undefined) payload[field] = data[field];
  }
  return payload;
}

export function pickTerminalIdentity(data = {}) {
  const payload = {};
  for (const field of ['craftingSystemId', 'environmentId', 'taskId']) {
    const value = stringOrNull(data?.[field]);
    if (value) payload[field] = value;
  }
  return payload;
}

export function terminalRunPayload(status, payload = {}, { preserveMissingTimeGate = false } = {}) {
  const terminalPayload = { ...historyEvidenceFields(payload), ...groupEvidenceFields(payload) };
  if (!preserveMissingTimeGate || payload.timeGate !== undefined) {
    terminalPayload.timeGate = payload.timeGate;
  }
  if (payload.checkResult !== undefined) terminalPayload.checkResult = payload.checkResult;
  if (payload.economyEvidence !== undefined)
    terminalPayload.economyEvidence = payload.economyEvidence;
  if (payload.conditionSnapshot !== undefined)
    terminalPayload.conditionSnapshot = payload.conditionSnapshot;
  if (payload.characterModifierSnapshot !== undefined)
    terminalPayload.characterModifierSnapshot = payload.characterModifierSnapshot;
  if (payload.riskLevel !== undefined) terminalPayload.riskLevel = payload.riskLevel;
  if (payload.encounterOutcome !== undefined)
    terminalPayload.encounterOutcome = payload.encounterOutcome;
  if (payload.chatMessageIds !== undefined) terminalPayload.chatMessageIds = payload.chatMessageIds;
  if (payload.revealEvents !== undefined) terminalPayload.revealEvents = payload.revealEvents;
  if (payload.usedTools !== undefined) terminalPayload.usedTools = payload.usedTools;
  terminalPayload.createdResults = status === 'cancelled' ? [] : payload.createdResults;
  return terminalPayload;
}

export function compareNewestFirst(a, b) {
  return -compareRunFreshness(a, b);
}

function compareRunFreshness(a, b) {
  const aTime = Number(a.completedAtWorldTime ?? a.updatedAtWorldTime ?? a.startedAtWorldTime ?? 0);
  const bTime = Number(b.completedAtWorldTime ?? b.updatedAtWorldTime ?? b.startedAtWorldTime ?? 0);
  if (aTime !== bTime) return aTime - bTime;
  return String(a.id).localeCompare(String(b.id));
}

function normalizeRunItems(items) {
  if (!Array.isArray(items)) return [];
  return (
    items
      .filter((item) => item && typeof item === 'object')
      .map((item) => {
        const entry = itemReceipt(item);
        // Preserve the display name/image (when present) so the journal can list
        // gathered items; absent for legacy/lean records.
        const componentId = stringOrNull(item.componentId);
        const name = stringOrNull(item.name);
        const img = stringOrNull(item.img);
        if (componentId) entry.componentId = componentId;
        if (name) entry.name = name;
        if (img) entry.img = img;
        return entry;
      })
      // Mirrors the engine's normalizeRunItems: a planned award has no uuid until its
      // document exists, so `componentId` is an equally valid identity. A uuid-only
      // filter silently emptied the journal for component-sourced awards.
      .filter((item) => item.actorUuid && (item.itemUuid || item.componentId))
  );
}

function normalizeStatus(status, terminal) {
  if (terminal) {
    return isTerminalRunStatus(status) ? status : null;
  }
  return ACTIVE_STATUSES.has(status) ? status : 'inProgress';
}

function numberOrDefault(...values) {
  for (const value of values) {
    if (value == null || value === '') continue;
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return null;
}

function normalizeRunIdentity(record, actor) {
  const refs = {
    id: stringOrNull(record.id),
    craftingSystemId: stringOrNull(record.craftingSystemId),
    environmentId: stringOrNull(record.environmentId),
    taskId: stringOrNull(record.taskId),
  };
  if (Object.values(refs).some((value) => !value)) return null;
  return {
    refs,
    base: {
      id: refs.id,
      actorUuid: stringOrNull(record.actorUuid) || stringOrNull(actor?.uuid),
      userId: stringOrNull(record.userId),
      craftingSystemId: refs.craftingSystemId,
      environmentId: refs.environmentId,
      taskId: refs.taskId,
    },
  };
}

function copyGatheringRunEvidence(run, record) {
  for (const field of [
    'checkResult',
    'economyEvidence',
    'conditionSnapshot',
    'characterModifierSnapshot',
    'encounterOutcome',
  ]) {
    if (record[field] && typeof record[field] === 'object') {
      run[field] = cloneJson(record[field]);
    }
  }
  if (record.riskLevel) run.riskLevel = stringOrNull(record.riskLevel);
  for (const field of ['chatMessageIds', 'realmIds', 'componentSourceActorUuids']) {
    if (Array.isArray(record[field])) run[field] = record[field].map(stringOrNull).filter(Boolean);
  }
  if (Array.isArray(record.revealEvents)) run.revealEvents = cloneJson(record.revealEvents);
}
