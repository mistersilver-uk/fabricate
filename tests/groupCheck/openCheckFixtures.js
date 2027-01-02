/** Open Group Check records and characters that the record, rules and combine suites share. */
import {
  effectiveGroupSettings,
  normalizeGroupSettings,
} from '../../src/systems/groupCheck/groupSettings.js';
import {
  contributionKey,
  normalizeOpenGroupCheck,
} from '../../src/systems/groupCheck/openCheck.js';

export const STARTER = 'Actor.starter';
export const ANA = 'Actor.ana';
export const BEN = 'Actor.ben';
export const CAL = 'Actor.cal';

export const stage = (id) => ({ id, name: `Stage ${id}`, modifierIds: null });

/** Effective settings from stored `overrides`, as a check snapshots them at open. */
export function groupSettings(overrides = {}) {
  return effectiveGroupSettings(normalizeGroupSettings({ level: 'optional', ...overrides }));
}

/** Staged settings with the stage ids given. */
export const stagedSettings = (ids = ['a', 'b'], overrides = {}) =>
  groupSettings({ rollShape: 'stages', stages: ids.map(stage), ...overrides });

/** One contribution by `actorUuid`, keyed by its role. */
export function contribution(role, actorUuid, { stageId = null, total = 10, ...rest } = {}) {
  return {
    key: contributionKey(role, { stageId, actorUuid }),
    role,
    stageId: role === 'stage' ? stageId : null,
    actorUuid,
    userId: `User.${actorUuid}`,
    total,
    private: false,
    disadvantage: false,
    recordedAt: 100,
    ...rest,
  };
}

/** A stored record, open, with `overrides` laid over it. */
export function storedCheck(overrides = {}) {
  return {
    version: 1,
    id: 'gc-1',
    kind: 'crafting',
    status: 'open',
    settings: groupSettings(),
    openedAt: 100,
    openedByUserId: 'User.starter',
    expiresAt: null,
    asked: [ANA, BEN],
    declined: [],
    assignments: {},
    starterOnly: false,
    materialsTaken: true,
    contributions: [],
    closedAt: null,
    closeReason: null,
    ...overrides,
  };
}

/** The close fields a stored `status` needs: none while open, else closed for that reason. */
export const closedAs = (status) =>
  status === 'open' ? { status } : { status, closedAt: 200, closeReason: status };

/** A stored record normalized as the rules read it. */
export const openCheck = (overrides = {}) =>
  normalizeOpenGroupCheck(storedCheck(overrides), { starterUuid: STARTER });
