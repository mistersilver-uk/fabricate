/**
 * The Journal run actions of an Open Group Check and the guard on its host run, the starter's run
 * that carries `groupCheck` (`data-models/spec.md` § Group Check Commands).
 */
import { validText } from '../journalRunReply.js';

import { contributionKey, normalizeOpenGroupCheck } from './openCheck.js';
import { forcesGroupDisadvantage } from './openCheckRules.js';
import { modifierHelpOnFinal } from './openCheckRulesHelp.js';

export const GROUP_COMMAND_ACTIONS = Object.freeze([
  'openGroup',
  'contribute',
  'decline',
  'finish',
]);

/** The refusals the group commands add to the rules' own (`GROUP_RULE_REFUSALS`). */
export const GROUP_COMMAND_REFUSALS = Object.freeze({
  checkOpen: 'group-check-open',
  tokenActor: 'token-actor-refused',
  hostNotFound: 'host-not-found',
  worldTimeUnknown: 'world-time-unknown',
  alreadyOpen: 'already-open',
  ineligible: 'group-check-ineligible',
  durationUnavailable: 'group-duration-unavailable',
  stageNotReady: 'group-stage-not-ready',
  recovering: 'check-recovering',
  incomplete: 'check-incomplete',
  materialsUnavailable: 'materials-unavailable',
});

/** A group refusal as a command reply; `detail` is present only when given. */
export const groupRefusal = (reason, detail = null) => ({
  success: false,
  reason,
  ...(detail && { detail }),
});

/** Whether `request` releases the prepare token of a closed group roll prompt. */
export const releasesGroupRoll = (request) =>
  request?.action === 'releaseCheck' && request.payload?.releases === 'contribute';

/** Whether the command's craft makes its own execution grants: a group contribute or finish. */
export const grantsOwnCraft = (request) => ['contribute', 'finish'].includes(request?.action);

/** The actions the host run's revision does not bind; a cancel is unbound on a host run only. */
const UNBOUND_ACTIONS = new Set(['contribute', 'decline', 'finish']);
export const bindsRunRevision = (request, run) =>
  !UNBOUND_ACTIONS.has(request?.action) &&
  !releasesGroupRoll(request) &&
  !(request?.action === 'cancel' && holdsGroupCheck(run));

/** The requests that name a host run they are not addressed to. */
export const addressedAcrossRuns = (request) =>
  request?.action === 'contribute' || request?.action === 'decline' || releasesGroupRoll(request);

/** The host and key a closed group roll prompt's release carries; nothing for another command. */
export const releaseScope = (command) =>
  command?.action === 'contribute'
    ? { host: command.payload?.host, contributionKey: command.payload?.contributionKey }
    : {};

export const holdsGroupCheck = (run) => run?.groupCheck != null;

/**
 * A `contributionKey` as `{ key, role, stageId }`, or null. A help key always names the rolling
 * actor, so a key naming another character is read as that actor's own.
 */
export function parseContributionKey(key, actorUuid) {
  if (key === 'final') return { key, role: 'final', stageId: null };
  if (typeof key !== 'string') return null;
  if (key.startsWith('stage:') && key.length > 'stage:'.length) {
    return { key, role: 'stage', stageId: key.slice('stage:'.length) };
  }
  if (!key.startsWith('help:')) return null;
  return { key: contributionKey('help', { actorUuid }), role: 'help', stageId: null };
}

/** A group action is a crafting command, and a contribute or decline names its host and key. */
export function validGroupRequest(request) {
  const release = releasesGroupRoll(request);
  if (!GROUP_COMMAND_ACTIONS.includes(request?.action) && !release) return true;
  if (request.runType !== 'crafting') return false;
  if (!addressedAcrossRuns(request)) return true;
  if (!validText(request.payload?.host?.actorUuid)) return false;
  if (request.action === 'decline') return true;
  return parseContributionKey(request.payload.contributionKey, request.actorUuid) !== null;
}

/**
 * The operation a contribute's grants and prepare token bind, and its release: the check, key,
 * forced disadvantage and final-roll modifier help, so a moved record prepares again.
 */
export function groupBoundOperation(request, run) {
  if (releasesGroupRoll(request)) {
    return groupBoundOperation({ ...request, action: 'contribute' }, run);
  }
  if (request.action !== 'contribute') return request.action;
  const parsed = parseContributionKey(request.payload?.contributionKey, request.actorUuid);
  const check = normalizeOpenGroupCheck(run?.groupCheck);
  const forced = parsed?.role === 'stage' && forcesGroupDisadvantage(check, request.actorUuid);
  const help = parsed?.role === 'final' ? modifierHelpOnFinal(check) : 0;
  const parts = ['contribute', run?.groupCheck?.id ?? '', parsed?.key ?? ''];
  if (forced) parts.push('disadvantage');
  if (help > 0) parts.push(`help=${help}`);
  return parts.join(':');
}

/**
 * `group-check-open` for an action on a run holding a check, other than the group actions, a
 * cancel, which closes the check, `chooseAward`, and the release of a prepared roll.
 */
export function hostRunRefusal(request, run) {
  if (!holdsGroupCheck(run) || GROUP_COMMAND_ACTIONS.includes(request.action)) return null;
  if (['chooseAward', 'releaseCheck', 'cancel'].includes(request.action)) return null;
  return groupRefusal(GROUP_COMMAND_REFUSALS.checkOpen);
}
