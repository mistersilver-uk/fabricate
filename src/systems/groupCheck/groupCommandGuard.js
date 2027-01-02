/**
 * The Journal run actions of an Open Group Check and the guard on its host run, the starter's run
 * that carries `groupCheck` (`data-models/spec.md` § Group Check Commands). `contribute` and
 * `decline` are addressed to the rolling character's own actor, and name the host actor in
 * `payload.host.actorUuid` and the host run in `runId`.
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
});

/** A group refusal as a command reply; `detail` is present only when given. */
export const groupRefusal = (reason, detail = null) => ({
  success: false,
  reason,
  ...(detail && { detail }),
});

/** The actions addressed across runs, which the host run's revision does not bind. */
const UNBOUND_ACTIONS = new Set(['contribute', 'decline', 'finish']);
export const bindsRunRevision = (request) => !UNBOUND_ACTIONS.has(request?.action);

/** The actions that name a host run they are not addressed to. */
export const addressedAcrossRuns = (request) =>
  request?.action === 'contribute' || request?.action === 'decline';

export const holdsGroupCheck = (run) => run != null && run.groupCheck != null;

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
  if (!GROUP_COMMAND_ACTIONS.includes(request?.action)) return true;
  if (request.runType !== 'crafting') return false;
  if (!addressedAcrossRuns(request)) return true;
  if (!validText(request.payload?.host?.actorUuid)) return false;
  if (request.action === 'decline') return true;
  return parseContributionKey(request.payload.contributionKey, request.actorUuid) !== null;
}

/**
 * The operation a command's grants and prepare token bind. A contribute binds the host run's check
 * id, its key, whether the record forces disadvantage on it and, on a final roll, the help by
 * modifier it takes, so a preparation never settles another check or slot, and one made before a
 * forcing roll or a modifier help landed is prepared again.
 */
export function groupBoundOperation(request, run) {
  if (request.action !== 'contribute') return request.action;
  const parsed = parseContributionKey(request.payload?.contributionKey, request.actorUuid);
  const check = normalizeOpenGroupCheck(run?.groupCheck);
  const forced = parsed?.role === 'stage' && forcesGroupDisadvantage(check, request.actorUuid);
  const help = parsed?.role === 'final' ? modifierHelpOnFinal(check) : 0;
  const bound = `contribute:${run?.groupCheck?.id ?? ''}:${parsed?.key ?? ''}`;
  return `${bound}${forced ? ':disadvantage' : ''}${help > 0 ? `:help=${help}` : ''}`;
}

/**
 * `group-check-open` for an action on a run holding a check, other than the group actions,
 * `chooseAward`, and the release of a prepared roll, which spends nothing.
 */
export function hostRunRefusal(request, run) {
  if (!holdsGroupCheck(run) || GROUP_COMMAND_ACTIONS.includes(request.action)) return null;
  if (request.action === 'chooseAward' || request.action === 'releaseCheck') return null;
  return groupRefusal(GROUP_COMMAND_REFUSALS.checkOpen);
}
