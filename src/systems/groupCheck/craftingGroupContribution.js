/**
 * A Group Contribution built from a group roll the active GM evaluated (`data-models/spec.md`
 * § Open Group Check Record and § Group Contribution Privacy). No field is read from the request.
 */
import { helperOutcome, helpRollAdds, helpTargetAnchor } from './openCheckRulesHelp.js';

const PRIVATE_ROLL_MODES = new Set(['gmroll', 'blindroll', 'selfroll']);

/** A roll is private when its check was secret to the roller or its roll mode hides it. */
export function isPrivateGroupRoll(result) {
  const visibility = result?.visibility ?? {};
  return visibility.secret === true || PRIVATE_ROLL_MODES.has(visibility.rollMode);
}

/**
 * What a public roll adds to the record: whether it reached the check's pass mark, what a help
 * roll adds, and a final roll's dice.
 */
function publicFields({ parsed, result, facts, settings, total, zeroPool, target }) {
  const anchor = helpTargetAnchor(facts);
  const targetDelta = target === undefined || anchor === null ? 0 : target - anchor;
  const outcome = helperOutcome(facts, { total, targetDelta, zeroPool });
  const dice = parsed.role === 'final' && Array.isArray(result.data?.diceGroups);
  return {
    passed: outcome.passed,
    ...(parsed.role === 'help' && { adds: helpRollAdds(settings.help, outcome) }),
    ...(dice && { diceGroups: result.data.diceGroups }),
  };
}

/**
 * The contribution `actor`'s evaluated group roll `result` records under `parsed`, or null when
 * the roll has no finite total. A roll-under check keeps the target its roll was graded against;
 * any other keeps none, because that target is the subject's DC and may be secret.
 */
export function groupContribution({ parsed, actor, userId, result, settings, recordedAt }) {
  const data = result?.data ?? {};
  const zeroPool = data.zeroPool === true;
  const total = zeroPool ? 0 : data.total;
  if (typeof total !== 'number' || !Number.isFinite(total)) return null;
  const facts = result.groupRoll.facts;
  const under = facts.family === 'under' && Number.isFinite(data.target);
  const target = under ? data.target : undefined;
  const entry = {
    key: parsed.key,
    role: parsed.role,
    stageId: parsed.stageId,
    actorUuid: actor.uuid,
    userId,
    total,
    private: isPrivateGroupRoll(result),
    disadvantage: result.groupDisadvantage === true,
    recordedAt,
    ...(zeroPool && { zeroPool: true }),
    ...(under && { target }),
  };
  if (entry.private) return entry;
  return {
    ...entry,
    ...publicFields({ parsed, result, facts, settings, total, zeroPool, target }),
  };
}
