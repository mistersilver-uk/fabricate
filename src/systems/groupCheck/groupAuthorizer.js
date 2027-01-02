/**
 * The participation rules applied to one command on an Open Group Check (`data-models/spec.md`
 * § Group Check Participation). The command authorizer runs them under the claim before any roll,
 * and the commit runs them again on the host run it re-reads; each run derives the eligible
 * characters afresh from the live actors and parties.
 */
import { GROUP_COMMAND_REFUSALS, groupRefusal, parseContributionKey } from './groupCommandGuard.js';
import { isDamagedGroupCheck, normalizeOpenGroupCheck } from './openCheck.js';
import {
  declineRefusal,
  eligibleCharacters,
  finalRollRefusal,
  helpRefusal,
  stageRollRefusal,
} from './openCheckRules.js';

/** The rule a contribution's key answers to, or the refusal of help the commands cannot take. */
function contributionRefusal(context, parsed) {
  if (parsed.role === 'final') return finalRollRefusal(context);
  if (parsed.role === 'stage') return stageRollRefusal(context, parsed.stageId);
  const refused = helpRefusal(context);
  if (refused) return refused;
  const byModifier = context.check.settings.help.method === 'modifier';
  return byModifier ? GROUP_COMMAND_REFUSALS.methodUnavailable : null;
}

/** A `finish` is taken only on a check that reads open. */
function finishRefusal({ check, runActive }) {
  if (isDamagedGroupCheck(check)) return 'check-damaged';
  return check.status === 'open' && runActive === true ? null : 'check-closed';
}

function ruleRefusal(action, context, parsed) {
  if (action === 'decline') return declineRefusal(context);
  if (action === 'finish') return finishRefusal(context);
  return contributionRefusal(context, parsed);
}

/**
 * A refusal; `already-contributed` names the total stored at the requested key, or, for a
 * decline, at the character's first contribution.
 */
function refusalFor(code, check, actorUuid, parsed) {
  if (code !== 'already-contributed') return groupRefusal(code);
  const own = check.contributions.find((entry) =>
    parsed ? entry.key === parsed.key : entry.actorUuid === actorUuid
  );
  return groupRefusal(code, own ? { total: own.total } : null);
}

/**
 * The refusal of `action` by `actor` on the check `run` holds, or null. `starter` is the host
 * run's actor and `runActive` whether the run is still active; `actors` and `parties` are the
 * world actors and Gathering Parties as read now, and `now` the world time in seconds.
 */
export function groupCommandRefusal({
  action,
  payload,
  actor,
  starter,
  run,
  runActive,
  actors,
  parties,
  now,
}) {
  if (actor?.isToken === true || starter?.isToken === true) {
    return groupRefusal(GROUP_COMMAND_REFUSALS.tokenActor);
  }
  if (!starter) return groupRefusal(GROUP_COMMAND_REFUSALS.hostNotFound);
  if (run?.groupCheck == null) return groupRefusal('check-closed');
  const starterUuid = starter.uuid;
  const check = normalizeOpenGroupCheck(run.groupCheck, { starterUuid });
  const settings = isDamagedGroupCheck(check) ? null : check.settings;
  const eligible = eligibleCharacters({ settings, starterUuid, actors, parties });
  const context = { check, actorUuid: actor?.uuid, starterUuid, eligible, now, runActive };
  const parsed =
    action === 'contribute' ? parseContributionKey(payload?.contributionKey, actor?.uuid) : null;
  const code = ruleRefusal(action, context, parsed);
  return code ? refusalFor(code, check, actor?.uuid, parsed) : null;
}
