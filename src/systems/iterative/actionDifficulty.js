/**
 * An iterative action's Action Difficulty (`resolution-modes` § Iterative Check Slot): the
 * recipe's override for the action, else the action's own pick, else the recipe's Check tier,
 * else the check's default. A pick names one of the routed check's difficulty tiers or holds a
 * custom value for the field the check's evaluation reads; a custom value for another field is a
 * Dormant Override, ignored and never cleared.
 */
import { arrayOrEmpty, isPlainObject } from '../../utils/scalars.js';
import { activeCheckEvaluation, isValidTargetAdjustment } from '../checkTarget.js';
import { selectedCheckTier } from '../craftingCheckRefusal.js';
import { difficultyFault } from '../normalize/iterativeCheck.js';

const CUSTOM_FIELDS = Object.freeze(['dc', 'adjustment', 'successes']);

/** The custom field a pick is read from: `successes` under a count, `adjustment` for a character value, else `dc`. */
export function difficultyField(routed) {
  const evaluation = activeCheckEvaluation(routed);
  if (evaluation.product === 'count') return 'successes';
  return evaluation.target.source === 'attribute' ? 'adjustment' : 'dc';
}

const tierNamed = (routed, tierId) =>
  arrayOrEmpty(routed?.tiers).find((tier) => tier?.id === tierId) ?? null;

const answer = (source, tier = null, custom = null) => ({
  source,
  tierId: tier?.id ?? null,
  custom,
  label: tier ? tier.name || tier.id : null,
});

/** The tier `sel.tierId` names, else a `{ field, value }` custom record, else `null`. */
function pick(sel, routed) {
  const tier = typeof sel?.tierId === 'string' ? tierNamed(routed, sel.tierId) : null;
  if (tier) return { tier, custom: null };
  const field = difficultyField(routed);
  const value = sel?.[field];
  return Number.isFinite(value) ? { tier: null, custom: { field, value } } : null;
}

/** The recipe's override entry for `actionId`, or `null`. */
const overrideFor = (recipe, actionId) =>
  arrayOrEmpty(recipe?.iterative?.actionDifficulty).find((entry) => entry?.actionId === actionId) ??
  null;

/**
 * `{ source, tierId, custom, label }`: `source` is `'recipe'`, `'action'`, `'recipeTier'` or
 * `'system'`; `custom` is `{ field, value }` for a custom pick; `label` is the tier's name.
 * `withoutOverride` skips the recipe's override. A `fixed` routed check always answers `system`.
 */
export function resolveActionDifficulty(
  { routed, recipe, action },
  { withoutOverride = false } = {}
) {
  if (!routed || routed.type === 'fixed') return answer('system');
  const override = withoutOverride ? null : overrideFor(recipe, action?.id);
  if (override) {
    const chosen = pick(override.difficulty, routed);
    return chosen ? answer('recipe', chosen.tier, chosen.custom) : answer('recipe');
  }
  const own = pick(action?.difficulty, routed);
  if (own) return answer('action', own.tier, own.custom);
  const recipeTier = selectedCheckTier(routed, recipe);
  return recipeTier ? answer('recipeTier', recipeTier) : answer('system');
}

/** The kept custom values `pick` ignores because the check reads another field, as `{ field, value }`. */
export function dormantDifficulty(sel, routed) {
  const field = difficultyField(routed);
  return CUSTOM_FIELDS.filter((name) => name !== field && Number.isFinite(sel?.[name])).map(
    (name) => ({ field: name, value: sel[name] })
  );
}

/**
 * A well-formed difficulty's readiness codes against the live check: `iterativeUnknownDifficultyTier`
 * for a `tierId` naming no difficulty tier, and `iterativeDifficultyInvalidForKind` for a custom
 * adjustment its kind rejects. A `fixed` check reads no difficulty, so it raises neither.
 */
export function difficultyIssueCodes(difficulty, routed, difficultyTierIds) {
  if (!routed || routed.type === 'fixed' || !isPlainObject(difficulty)) return [];
  if (difficultyFault(difficulty)) return [];
  const { adjustment, tierId } = difficulty;
  const kind = activeCheckEvaluation(routed).target.adjustmentKind;
  const invalidForKind =
    difficultyField(routed) === 'adjustment' &&
    Number.isFinite(adjustment) &&
    !isValidTargetAdjustment(kind, adjustment);
  return [
    ...(tierId != null && !difficultyTierIds.has(tierId) ? ['iterativeUnknownDifficultyTier'] : []),
    ...(invalidForKind ? ['iterativeDifficultyInvalidForKind'] : []),
  ];
}
