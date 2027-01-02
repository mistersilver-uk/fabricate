/**
 * Who may take part in an Open Group Check, and when it is complete (`data-models/spec.md`
 * § Group Check Participation). Pure: callers pass the actors, parties, settings and record, and
 * nothing here reads a Foundry global. Each rule answers null, or a stable refusal code.
 */
import { ANY_CHARACTER, contributionKey, isDamagedGroupCheck } from './openCheck.js';

export const GROUP_RULE_REFUSALS = Object.freeze([
  'check-damaged',
  'check-closed',
  'check-complete',
  'check-expired',
  'already-contributed',
  'slot-taken',
  'not-eligible',
  'not-asked',
  'helper-declined',
  'already-declined',
  'help-full',
  'helpers-needed',
  'staged-no-help',
  'staged-no-final',
  'one-roll-no-stages',
  'stage-unknown',
  'stage-assigned',
  'not-starter',
  'starter-cannot-help',
  'starter-cannot-decline',
  'starter-only',
  'starter-only-one-roll',
  'starter-only-required',
  'same-character-refused',
  'last-stage-same-character',
  'one-character-every-stage',
  'too-few-asked',
  'too-many-asked',
  'too-few-characters',
]);

/** The world actors other than the starter and any synthetic token actor, by uuid. */
function otherWorldActors(actors, starterUuid) {
  const existing = new Map();
  for (const actor of Array.isArray(actors) ? actors : []) {
    const uuid = actor?.uuid;
    if (typeof uuid === 'string' && uuid && uuid !== starterUuid && actor.isToken !== true) {
      existing.set(uuid, actor);
    }
  }
  return existing;
}

/**
 * The characters other than the starter who may take part, derived on every call and never
 * stored. `actors` is the world actor collection (`{ uuid, hasPlayerOwner }`) and `parties` the
 * Gathering Parties; a party entry naming no existing actor is left out.
 */
export function eligibleCharacters({ settings, starterUuid, actors, parties }) {
  const existing = otherWorldActors(actors, starterUuid);
  if (settings?.who === 'anyCharacter') {
    return [...existing.values()]
      .filter((actor) => actor.hasPlayerOwner === true)
      .map((a) => a.uuid);
  }
  const members = new Set();
  for (const party of Array.isArray(parties) ? parties : []) {
    const list = party?.enabled === true && Array.isArray(party.memberActorUuids);
    if (!list || !party.memberActorUuids.includes(starterUuid)) continue;
    for (const uuid of party.memberActorUuids) if (existing.has(uuid)) members.add(uuid);
  }
  return [...members];
}

const contributionAt = (check, key) => check.contributions.find((entry) => entry.key === key);
const helpersOf = (check) => check.contributions.filter((entry) => entry.role === 'help');
const stagesRolledBy = (check, actorUuid) =>
  check.contributions.filter((entry) => entry.role === 'stage' && entry.actorUuid === actorUuid);

/** Whether the check is complete: its final roll, or every stage, is recorded. */
export function isCheckComplete(check) {
  if (isDamagedGroupCheck(check)) return false;
  if (check.settings.rollShape !== 'stages') return Boolean(contributionAt(check, 'final'));
  return check.settings.stages.every(({ id }) =>
    contributionAt(check, contributionKey('stage', { stageId: id }))
  );
}

/** The helpers recorded so far; a helper counts whether or not their help passed. */
export const helperCount = (check) => (isDamagedGroupCheck(check) ? 0 : helpersOf(check).length);

/**
 * A damaged, closed or expired check, or one whose key is filled or that is already complete. A
 * check with an `expiresAt` reads as expired when `now` is not a finite world time.
 */
function rollStateRefusal({ check, now, runActive = true }, key, actorUuid) {
  if (isDamagedGroupCheck(check)) return 'check-damaged';
  if (check.status !== 'open' || runActive !== true) return 'check-closed';
  const filled = key ? contributionAt(check, key) : null;
  if (filled) return filled.actorUuid === actorUuid ? 'already-contributed' : 'slot-taken';
  if (isCheckComplete(check)) return 'check-complete';
  const expired =
    Number.isFinite(check.expiresAt) && !(Number.isFinite(now) && now < check.expiresAt);
  return expired ? 'check-expired' : null;
}

/**
 * A stage's assignment as read now: a named character who is no longer eligible reads
 * `any`; the starter always stays. `eligible` is `eligibleCharacters`' answer.
 */
export function stageAssignment({ check, stageId, starterUuid, eligible }) {
  const named = check.assignments?.[stageId] ?? ANY_CHARACTER;
  if (named === ANY_CHARACTER || named === starterUuid) return named;
  return eligible.includes(named) ? named : ANY_CHARACTER;
}

/**
 * Whether `actorUuid` may help now. `context` is `{ check, actorUuid, starterUuid, eligible, now,
 * runActive }`, shared by every roll rule; `now` is world seconds.
 */
export function helpRefusal(context) {
  const { check, actorUuid, starterUuid, eligible } = context;
  const state = rollStateRefusal(context, contributionKey('help', { actorUuid }), actorUuid);
  if (state) return state;
  if (check.settings.rollShape !== 'oneRoll') return 'staged-no-help';
  if (actorUuid === starterUuid) return 'starter-cannot-help';
  if (!check.asked.includes(actorUuid)) return 'not-asked';
  if (check.declined.includes(actorUuid)) return 'helper-declined';
  if (!eligible.includes(actorUuid)) return 'not-eligible';
  return helpersOf(check).length >= check.settings.help.max ? 'help-full' : null;
}

/** Whether the starter may make the final roll now; recording it closes the check to helpers. */
export function finalRollRefusal(context) {
  const { check, actorUuid, starterUuid } = context;
  const state = rollStateRefusal(context, 'final', actorUuid);
  if (state) return state;
  if (check.settings.rollShape !== 'oneRoll') return 'staged-no-final';
  if (actorUuid !== starterUuid) return 'not-starter';
  return helpersOf(check).length < check.settings.help.min ? 'helpers-needed' : null;
}

function sameCharacterRefusal(check, actorUuid) {
  const rolled = stagesRolledBy(check, actorUuid).length;
  if (rolled > 0 && check.settings.sameCharacter === 'refused') return 'same-character-refused';
  const last = rolled === check.settings.stages.length - 1;
  return last && check.settings.level === 'required' ? 'last-stage-same-character' : null;
}

/** Whether `actorUuid` may roll the stage `stageId` now. */
export function stageRollRefusal(context, stageId) {
  const { check, actorUuid, starterUuid, eligible } = context;
  const key = contributionKey('stage', { stageId });
  const state = rollStateRefusal(context, key, actorUuid);
  if (state) return state;
  if (check.settings.rollShape !== 'stages') return 'one-roll-no-stages';
  if (check.settings.stages.every(({ id }) => id !== stageId)) return 'stage-unknown';
  const starter = actorUuid === starterUuid;
  if (!starter && !eligible.includes(actorUuid)) return 'not-eligible';
  if (check.starterOnly && !starter) return 'starter-only';
  const assigned = stageAssignment({ check, stageId, starterUuid, eligible });
  if (assigned !== ANY_CHARACTER && assigned !== actorUuid) return 'stage-assigned';
  return sameCharacterRefusal(check, actorUuid);
}

/** Whether `actorUuid` may decline now: an eligible character who has not taken part. */
export function declineRefusal(context) {
  const { check, actorUuid, starterUuid, eligible } = context;
  const state = rollStateRefusal(context, null, actorUuid);
  if (state) return state;
  if (actorUuid === starterUuid) return 'starter-cannot-decline';
  if (check.contributions.some((entry) => entry.actorUuid === actorUuid)) {
    return 'already-contributed';
  }
  if (check.declined.includes(actorUuid)) return 'already-declined';
  if (!eligible.includes(actorUuid)) return 'not-eligible';
  const oneRoll = check.settings.rollShape === 'oneRoll';
  return oneRoll && !check.asked.includes(actorUuid) ? 'not-asked' : null;
}

/**
 * Whether a stage roll by `actorUuid` takes forced disadvantage: under `sameCharacter:
 * disadvantage`, when the character has already rolled in the check or it is `starterOnly`.
 */
export function forcesGroupDisadvantage(check, actorUuid) {
  if (isDamagedGroupCheck(check)) return false;
  const { settings } = check;
  if (settings.rollShape !== 'stages' || settings.sameCharacter !== 'disadvantage') return false;
  return check.starterOnly || check.contributions.some((entry) => entry.actorUuid === actorUuid);
}

function oneRollOpenRefusal({ settings, starterUuid, eligible, asked, starterOnly }) {
  if (starterOnly) return 'starter-only-one-roll';
  const list = [...new Set(asked)];
  if (list.some((uuid) => uuid === starterUuid || !eligible.includes(uuid))) return 'not-eligible';
  if (list.length < Math.max(1, settings.help.min)) return 'too-few-asked';
  return list.length > settings.help.max ? 'too-many-asked' : null;
}

function assignmentRefusal({ settings, starterUuid, eligible, assignments }) {
  const stored = assignments ?? {};
  const named = settings.stages.map(({ id }) =>
    Object.hasOwn(stored, id) ? stored[id] : ANY_CHARACTER
  );
  const people = named.filter((uuid) => uuid !== ANY_CHARACTER);
  if (people.some((uuid) => uuid !== starterUuid && !eligible.includes(uuid))) {
    return 'not-eligible';
  }
  if (people.length === named.length && new Set(people).size === 1) {
    return 'one-character-every-stage';
  }
  const refused = settings.sameCharacter === 'refused';
  return refused && new Set(people).size < people.length ? 'same-character-refused' : null;
}

function stagedOpenRefusal(input) {
  const { settings, eligible, starterOnly } = input;
  const refused = settings.sameCharacter === 'refused';
  if (starterOnly && settings.level === 'required') return 'starter-only-required';
  if (starterOnly) return refused ? 'same-character-refused' : null;
  const needed = refused ? settings.stages.length - 1 : 1;
  if (eligible.length < needed) return 'too-few-characters';
  return assignmentRefusal(input);
}

/**
 * Whether a check may open with these effective settings. `asked` lists the characters a
 * one-roll check asks, `assignments` maps stage id to a character or `any`, and `eligible` is
 * `eligibleCharacters`' answer.
 */
export function openRefusal({
  settings,
  starterUuid,
  eligible,
  asked = [],
  assignments = {},
  starterOnly = false,
}) {
  const input = { settings, starterUuid, eligible, asked, assignments, starterOnly };
  return settings.rollShape === 'stages' ? stagedOpenRefusal(input) : oneRollOpenRefusal(input);
}
