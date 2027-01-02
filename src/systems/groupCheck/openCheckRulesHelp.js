/**
 * Help and the combined result of an Open Group Check (`resolution-modes/spec.md` § Group Help
 * and § Combined Group Result). Pure. A check's grading facts are `{ family, anchor,
 * passTarget, band, exceed }`: `family` is `over`, `under`, `count` or `progressive`; `anchor`
 * is the starter's anchor (the successes needed on a count check); `passTarget` is the lowest
 * successful tier's threshold on a relative routed check, else the anchor; `band` is the lowest
 * successful fixed band `{ start, end }` on a fixed routed check, which has no comparison; `exceed`
 * is the strict comparison against a target.
 */
import { isDamagedGroupCheck } from './openCheck.js';
import { isCheckComplete } from './openCheckRules.js';
import { targetDeltaFor } from './settleGroupRoll.js';

export const GROUP_COMBINE_REFUSALS = Object.freeze([
  'check-damaged',
  'check-incomplete',
  'target-missing',
  'anchor-unresolved',
  'combine-not-finite',
]);

const UNDER = { direction: 'under' };
const finiteOrNull = (value) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * A helper's pass mark, on the roll's own scale: the lowest passing total rolling high or on a
 * count check, the highest passing total rolling under, or null on a progressive check, where
 * every helper passes. It is the pass target, moved by one under `exceed`, or the near edge of the
 * lowest successful fixed band: its `start` rolling high and its `end` rolling under.
 */
export function helperPassMark({
  family,
  anchor = null,
  passTarget = anchor,
  band = null,
  exceed,
}) {
  if (family === 'progressive') return null;
  if (family === 'count') return finiteOrNull(anchor);
  if (band) return finiteOrNull(family === 'under' ? band.end : band.start);
  const target = finiteOrNull(passTarget);
  if (target === null) return null;
  const step = exceed === true ? 1 : 0;
  return family === 'under' ? target - step : target + step;
}

/**
 * The anchor a help roll's own target is measured from rolling under: the starter's anchor, or 0
 * on a fixed band check with none, which grades against 0. Null when there is none to read.
 */
export function helpTargetAnchor({ anchor = null, band = null }) {
  return finiteOrNull(anchor) ?? (band ? 0 : null);
}

/**
 * Whether a fraction short of the mark still passes: `exceed` passes any total past the target,
 * and a fixed band floors the value it holds, so rolling under it runs to just below `end + 1`.
 */
function passesShortOfMark({ family, band = null, exceed }) {
  if (family === 'count') return false;
  return band ? family === 'under' : exceed === true;
}

/**
 * Whether one help roll passed, and how far it beat the pass mark, a fraction kept. A roll that
 * reaches the mark passes, even beyond the best fixed band. `total` is the roll's total (the net on
 * a count check), `targetDelta` its own benefits' move of the mark rolling under, and a zero pool
 * never passes.
 */
export function helperOutcome(facts, { total, targetDelta = 0, zeroPool = false }) {
  if (facts.family === 'progressive') return { passed: true, margin: null };
  const mark = helperPassMark(facts);
  if (mark === null || zeroPool === true || finiteOrNull(total) === null) {
    return { passed: false, margin: null };
  }
  const margin =
    facts.family === 'under' ? mark + (finiteOrNull(targetDelta) ?? 0) - total : total - mark;
  return { passed: passesShortOfMark(facts) ? margin > -1 : margin >= 0, margin };
}

/** What one help roll adds: nothing when it failed, else the fixed amount or its margin. */
export function helpRollAdds(help, { passed, margin }) {
  if (!passed) return 0;
  return help.adds === 'margin' ? Math.max(0, margin ?? 0) : help.amount;
}

/** What help by modifier adds: the scalar library contribution, floored and at least 0. */
export function modifierHelpAdds(scalar) {
  return typeof scalar === 'number' && Number.isFinite(scalar)
    ? Math.max(0, Math.floor(scalar))
    : 0;
}

const capped = (help, total) => (help.cap === null ? total : Math.min(total, help.cap));

/**
 * What one recorded helper adds. A public help roll's stored `adds` stands; a private one is
 * derived from its total, and rolling under from its own `target` less the starter's anchor.
 */
function helperAdds(contribution, settings, facts) {
  if (settings.help.method === 'modifier') {
    return modifierHelpAdds(contribution.adds ?? contribution.total);
  }
  if (!contribution.private && typeof contribution.adds === 'number') return contribution.adds;
  const ownTarget = finiteOrNull(contribution.target);
  const anchor = helpTargetAnchor(facts);
  const under = facts.family === 'under' && ownTarget !== null && anchor !== null;
  const outcome = helperOutcome(facts, {
    total: contribution.total,
    targetDelta: under ? ownTarget - anchor : 0,
    zeroPool: contribution.zeroPool === true,
  });
  return helpRollAdds(settings.help, outcome);
}

/**
 * The help total, bounded by `help.cap`: `{ method, total }`. Help by modifier is placed on the
 * final roll as a `group` benefit; help by roll is added by the combine.
 */
export function groupHelpTotal(check, facts) {
  if (isDamagedGroupCheck(check)) return { method: null, total: 0 };
  const { settings } = check;
  let total = 0;
  for (const entry of check.contributions) {
    if (entry.role === 'help') total += helperAdds(entry, settings, facts);
  }
  return { method: settings.help.method, total: capped(settings.help, total) };
}

/** The help by modifier the starter's final roll takes as a `group` benefit, capped; else 0. */
export function modifierHelpOnFinal(check) {
  if (isDamagedGroupCheck(check) || check.settings.help.method !== 'modifier') return 0;
  return groupHelpTotal(check, {}).total;
}

const refusal = (reason) => ({ refusal: reason });
const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function underDelta(facts, target) {
  const anchor = finiteOrNull(facts.anchor);
  if (anchor === null) return null;
  return targetDeltaFor(anchor, UNDER, target);
}

function stagedResult(check, facts) {
  const stages = check.contributions.filter((entry) => entry.role === 'stage');
  const totals = stages.map((entry) => (entry.zeroPool === true ? 0 : entry.total));
  const average = check.settings.combine === 'average' || facts.family === 'under';
  const total = average ? mean(totals) : totals.reduce((sum, value) => sum + value, 0);
  if (facts.family !== 'under') return { total, diceGroups: [], targetDelta: 0, zeroPool: false };
  const targets = stages.map((entry) => finiteOrNull(entry.target));
  if (targets.includes(null)) return refusal('target-missing');
  const targetDelta = underDelta(facts, mean(targets));
  if (targetDelta === null) return refusal('anchor-unresolved');
  return { total, diceGroups: [], targetDelta, zeroPool: false };
}

function oneRollResult(check, facts) {
  const final = check.contributions.find((entry) => entry.role === 'final');
  const rollHelp = check.settings.help.method === 'roll' ? groupHelpTotal(check, facts).total : 0;
  const diceGroups = !final.private && Array.isArray(final.diceGroups) ? final.diceGroups : [];
  if (facts.family === 'under') {
    const target = finiteOrNull(final.target);
    if (target === null) return refusal('target-missing');
    const targetDelta = underDelta(facts, target + rollHelp);
    if (targetDelta === null) return refusal('anchor-unresolved');
    return { total: final.total, diceGroups, targetDelta, zeroPool: false };
  }
  const zeroPool = facts.family === 'count' && final.zeroPool === true && rollHelp === 0;
  return { total: final.total + rollHelp, diceGroups, targetDelta: 0, zeroPool };
}

/**
 * The combined result of a complete check, as `{ replacesRoll }` for the group seam, or `{
 * refusal }` with a stable code. A staged result is the sum or unrounded mean of the stage
 * totals, a zero-pool stage counting 0, and rolling under the mean of their targets; a one-roll
 * result is the final roll plus the roll help, which rolling under raises the final target instead.
 */
export function combineGroupResult(check, facts) {
  if (isDamagedGroupCheck(check)) return refusal('check-damaged');
  if (!isCheckComplete(check)) return refusal('check-incomplete');
  const staged = check.settings.rollShape === 'stages';
  const result = staged ? stagedResult(check, facts) : oneRollResult(check, facts);
  if (result.refusal) return result;
  const finite = Number.isFinite(result.total) && Number.isFinite(result.targetDelta);
  return finite ? { replacesRoll: result } : refusal('combine-not-finite');
}
