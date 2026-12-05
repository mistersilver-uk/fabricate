/**
 * The Action Difficulty pick's pure model (issue 3087): what its Select offers, what a choice
 * writes, the bands and outcome ladder at a difficulty, and which actions a recipe may override.
 * It reads `resolveActionDifficulty` and `difficultyField`, so no screen resolves a difficulty twice.
 */
import { recipeAllowsAction } from '../../../../../models/iterativeStepConfig.js';
import { activeCheckEvaluation } from '../../../../../systems/checkTarget.js';
import { craftingCheckAnchorDc } from '../../../../../systems/craftingCheckRefusal.js';
import {
  difficultyField,
  difficultyIssueCodes,
  dormantDifficulty,
  resolveActionDifficulty,
} from '../../../../../systems/iterative/actionDifficulty.js';
import { hasActiveCheck } from '../../../../../systems/salvageCheckUsability.js';
import { formatCheckAdjustment } from '../../../../../utils/checkAdjustmentFormat.js';
import { fill } from '../../../../../utils/fillPlaceholders.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { paintBandTone } from '../checks/checkBandModel.js';
import { readonlyBandPicture } from '../checks/readonlyBandPicture.js';

export const DEFAULT_PICK = '__default';
export const CUSTOM_PICK = '__custom';

const BASE_ADJUSTMENT = Object.freeze({ add: 0, multiply: 1 });
/** A multiplier must stay above zero (`iterativeDifficultyInvalidForKind`); this is its floor. */
const MULTIPLIER_FLOOR = 0.01;

const tiersOf = (routed) => arrayOrEmpty(routed?.tiers).filter((tier) => tier?.id);

/** `{ field, unit, kind }`: the custom field, its drawn unit (`target` for roll-under) and the adjustment kind. */
export function difficultyUnit(routed) {
  const evaluation = activeCheckEvaluation(routed);
  const field = difficultyField(routed);
  const unit = field === 'dc' && evaluation.direction === 'under' ? 'target' : field;
  return { field, unit, kind: evaluation.target.adjustmentKind };
}

/** The check's own value for the pick's field: its DC, base adjustment or successes needed. */
function baseValue(routed) {
  const { field, kind } = difficultyUnit(routed);
  const evaluation = activeCheckEvaluation(routed);
  if (field === 'successes') return evaluation.pool.required;
  if (field === 'adjustment') return evaluation.target.baseAdjustment ?? BASE_ADJUSTMENT[kind];
  return craftingCheckAnchorDc(routed, null);
}

/** The number a resolution answers: a custom value, its tier's, else the base. */
export function resolvedValue(routed, resolved) {
  if (resolved?.custom) return resolved.custom.value;
  const { field } = difficultyUnit(routed);
  const tier = tiersOf(routed).find((entry) => entry.id === resolved?.tierId);
  return tier?.[field] ?? baseValue(routed);
}

const UNIT_KEYS = Object.freeze({
  dc: ['FABRICATE.Admin.Manager.Iterative.Difficulty.UnitDc', 'DC'],
  target: ['FABRICATE.Admin.Manager.Iterative.Difficulty.UnitTarget', 'Target'],
  successes: ['FABRICATE.Admin.Manager.Iterative.Difficulty.UnitSuccesses', 'Successes needed'],
  adjustment: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.UnitAdjustment',
    'Difficulty adjustment',
  ],
});

/** The name of a difficulty field (`dc`, `target`, `successes` or `adjustment`). */
export const fieldLabel = (field, text) => text(...UNIT_KEYS[field]);

/** "DC", "Target", "Successes needed" or "Difficulty adjustment". */
export const unitLabel = (routed, text) => fieldLabel(difficultyUnit(routed).unit, text);

const HINTS = Object.freeze({
  dc: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHintDc',
    'The total to meet or beat. Pick one of the check’s difficulty tiers, or set your own DC.',
  ],
  target: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHintTarget',
    'The total to stay at or under. Pick one of the check’s difficulty tiers, or set your own target.',
  ],
  successes: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHintSuccesses',
    'Net successes this action needs to succeed.',
  ],
  add: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHintAdjustmentAdd',
    'Added to the character’s value before rolling under it. Negative is harder.',
  ],
  multiply: [
    'FABRICATE.Admin.Manager.Iterative.Difficulty.FieldHintAdjustmentMultiply',
    'Multiplies the character’s value before rolling under it. Below 1 is harder.',
  ],
});

/** What the difficulty number is, per unit; an adjustment follows its `adjustmentKind`. */
export function fieldHint(routed, text) {
  const { unit, kind } = difficultyUnit(routed);
  return text(...(HINTS[unit === 'adjustment' ? kind : unit] ?? HINTS.dc));
}

/** One value as a unit reads it: "DC 12", "Target 9", "2 successes" or "+2". */
function formatValue(unit, kind, value, text) {
  if (unit === 'adjustment') return formatCheckAdjustment(kind, value) || '—';
  if (unit === 'successes') {
    return value === 1
      ? text('FABRICATE.Admin.Manager.Iterative.Difficulty.ValueSuccessOne', '1 success')
      : fill(
          text('FABRICATE.Admin.Manager.Iterative.Difficulty.ValueSuccesses', '{value} successes'),
          {
            value,
          }
        );
  }
  const template =
    unit === 'target'
      ? text('FABRICATE.Admin.Manager.Iterative.Difficulty.ValueTarget', 'Target {value}')
      : text('FABRICATE.Admin.Manager.Iterative.Difficulty.ValueDc', 'DC {value}');
  return fill(template, { value: Number.isFinite(value) ? value : '—' });
}

/** One value as the check's own unit reads it. */
export function valueLabel(routed, value, text) {
  const { unit, kind } = difficultyUnit(routed);
  return formatValue(unit, kind, value, text);
}

/** The custom values the check ignores, each `{ field, value, kind }` with `kind` the check's adjustment kind. */
export function dormantKept(difficulty, routed) {
  const { kind } = difficultyUnit(routed);
  return dormantDifficulty(difficulty, routed).map((kept) => ({ ...kept, kind }));
}

/** The Callout sentence naming one kept value in its own field's format ("DC 14", "3 successes"). */
export const dormantSentence = (kept, text) =>
  fill(
    text(
      'FABRICATE.Admin.Manager.Iterative.Difficulty.Dormant',
      'A custom {value} is kept for another kind of check. This check doesn’t read it.'
    ),
    { value: formatValue(kept.field, kept.kind, kept.value, text) }
  );

/** The kept values as a record, for a write to carry (`resolution-modes`: ignored, never cleared). */
const dormantRecord = (difficulty, routed) =>
  Object.fromEntries(
    dormantDifficulty(difficulty, routed).map(({ field, value }) => [field, value])
  );

const line = (text, label, value) =>
  fill(text('FABRICATE.Admin.Manager.Iterative.Difficulty.OptionLine', '{label} · {value}'), {
    label,
    value,
  });

/** What the Select shows as chosen: a tier id (even one the check lacks), Custom, or Default. */
export function selectionOf(difficulty, routed) {
  if (typeof difficulty?.tierId === 'string' && difficulty.tierId) return difficulty.tierId;
  return Number.isFinite(difficulty?.[difficultyField(routed)]) ? CUSTOM_PICK : DEFAULT_PICK;
}

/** "Default · DC n", each "{tier} · DC n" and "Custom · DC n"; `shown` is the number Custom would hold. */
export function pickOptions({ routed, shown, text, defaultHint = '' }) {
  const { field } = difficultyUnit(routed);
  const base = baseValue(routed);
  const label = (name, value) => line(text, name, valueLabel(routed, value, text));
  return [
    {
      value: DEFAULT_PICK,
      label: label(
        text('FABRICATE.Admin.Manager.Iterative.Difficulty.OptionDefault', 'Default'),
        base
      ),
      ...(defaultHint && { hint: defaultHint }),
    },
    ...tiersOf(routed).map((tier) => ({
      value: tier.id,
      label: label(tier.name || tier.id, tier[field] ?? base),
    })),
    {
      value: CUSTOM_PICK,
      label: label(
        text('FABRICATE.Admin.Manager.Iterative.Difficulty.OptionCustom', 'Custom'),
        shown
      ),
    },
  ];
}

/** The Stepper's props for the check's evaluation: successes 1–20, a multiplier above 0, else free. */
export function stepperProps(routed, { formatValue, parseValue, stops }) {
  const { unit, kind } = difficultyUnit(routed);
  if (unit === 'successes') return { step: 1, min: 1, max: 20 };
  if (unit === 'adjustment') {
    const multiply = kind === 'multiply';
    return {
      formatValue: (value) => formatValue(kind, value),
      parseValue: (value) => parseValue(kind, value),
      stops: multiply ? stops : [],
      ...(multiply && { min: MULTIPLIER_FLOOR }),
    };
  }
  return { step: 1, min: 0 };
}

/** A number the field's Stepper would keep: whole successes 1–20, a whole DC, a multiplier above 0. */
function seedOf(routed, value) {
  const { unit, kind } = difficultyUnit(routed);
  const number = Number.isFinite(value) ? value : baseValue(routed);
  if (unit === 'successes') return Math.min(20, Math.max(1, Math.trunc(number)));
  if (unit === 'adjustment')
    return kind === 'multiply' ? Math.max(MULTIPLIER_FLOOR, number) : number;
  return Math.trunc(number);
}

/**
 * The difficulty a choice writes, always carrying the values the check ignores: Default writes only
 * those (`null` when none remain), else `{ ...kept, tierId }` or `{ ...kept, [field]: n }`, so a
 * pick moved off Custom drops its value and a deleted tier cannot fall back to a stale one. Custom
 * keeps an existing value and otherwise starts from what the pick shows.
 */
export function difficultyForChoice(choice, { routed, difficulty, shown }) {
  const kept = dormantRecord(difficulty, routed);
  if (choice === DEFAULT_PICK) return Object.keys(kept).length > 0 ? kept : null;
  if (choice !== CUSTOM_PICK) return { ...kept, tierId: choice };
  const { field } = difficultyUnit(routed);
  const own = difficulty?.[field];
  return { ...kept, [field]: seedOf(routed, Number.isFinite(own) ? own : shown) };
}

/** The write for a Stepper edit of the custom value, carrying the ignored values. */
export const customDifficulty = (routed, value, difficulty = null) => ({
  ...dormantRecord(difficulty, routed),
  [difficultyUnit(routed).field]: value,
});

/** The readiness marks of one difficulty against the live check, as `{ code }`. */
export function difficultyFaults(difficulty, routed) {
  const tierIds = new Set(tiersOf(routed).map((tier) => tier.id));
  return difficultyIssueCodes(difficulty, routed, tierIds).map((code) => ({ code }));
}

/** `'unusable'`, `'fixed'` or `'relative'`: whether the check draws a difficulty at all. */
export function difficultyAnchor(routed) {
  if (!hasActiveCheck(routed)) return 'unusable';
  return routed?.type === 'fixed' ? 'fixed' : 'relative';
}

/** Whether the iterative check's switch is on; only an explicit `enabled: false` turns it off. */
export const checkIsOn = (check) => check?.enabled !== false;

/** The check's read-only band picture and outcome ladder tiers at `resolved`. */
export function difficultyPicture({ routed, resolved, text }) {
  const { field } = difficultyUnit(routed);
  const tier = tiersOf(routed).find((entry) => entry.id === resolved?.tierId) ?? null;
  const record = resolved?.custom ? { [field]: resolved.custom.value } : tier;
  const outcomes = arrayOrEmpty(routed?.relativeOutcomes);
  const picture = readonlyBandPicture(
    {
      graded: activeCheckEvaluation(routed),
      editableBands: false,
      type: 'relative',
      outcomes,
      comparison: routed?.thresholdMode === 'exceed' ? 'exceed' : 'meet',
      anchor: Number(record?.dc ?? craftingCheckAnchorDc(routed, null)),
      tier: record,
      character: null,
      modifiers: 0,
      paint: (band, tone, range) => ({ ...band, range, ...paintBandTone(tone) }),
    },
    text
  );
  const ladder = outcomes.map((outcome) => ({
    id: outcome.id,
    name: outcome.name || outcome.id,
    fail: outcome.success !== true,
    band: picture.bands.find((band) => band.id === outcome.id)?.range ?? '',
  }));
  return { bands: picture.bands, scale: picture.scale, ladder };
}

/** A character value of 10 under an adjustment, "for example": added, or multiplied and rounded down. */
export function exampleTarget(kind, adjustment, value = 10) {
  return kind === 'multiply' ? Math.floor(value * adjustment) : value + adjustment;
}

const overrides = (recipe) => arrayOrEmpty(recipe?.iterative?.actionDifficulty);

/** The rolling actions `recipe`'s steps allow that have no override yet, the adder's options. */
export function overridableActions(recipe, actions) {
  const held = new Set(overrides(recipe).map((entry) => entry?.actionId));
  const allows = recipeAllowsAction(recipe);
  return arrayOrEmpty(actions).filter(
    (action) => action.check === 'roll' && !held.has(action.id) && allows(action.id)
  );
}

/** Whether an override of `action` does anything here: it rolls, and a step allows it. */
export const overrideLives = (recipe, action) =>
  action?.check === 'roll' && recipeAllowsAction(recipe)(action.id);

/** The override an action would carry to keep what it uses without one, from the same resolution. */
export function prefillDifficulty({ routed, recipe, action }) {
  const resolved = resolveActionDifficulty({ routed, recipe, action }, { withoutOverride: true });
  if (resolved.custom) return { [resolved.custom.field]: resolved.custom.value };
  return resolved.source === 'system' || !resolved.tierId ? {} : { tierId: resolved.tierId };
}

/** The row's sub-line: where the action's difficulty would come from with the override removed. */
export function overrideDetail({ routed, recipe, action, text }) {
  const resolved = resolveActionDifficulty({ routed, recipe, action }, { withoutOverride: true });
  const value = valueLabel(routed, resolvedValue(routed, resolved), text);
  if (resolved.source === 'recipeTier') {
    return fill(
      text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.DetailCheckTier',
        'This recipe’s Check tier sets {tier} · {value}'
      ),
      { tier: resolved.label, value }
    );
  }
  if (resolved.source === 'action') {
    const label =
      resolved.label ?? text('FABRICATE.Admin.Manager.Iterative.Difficulty.OptionCustom', 'Custom');
    return fill(
      text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.DetailAction',
        'The action uses {label} · {value}'
      ),
      { label, value }
    );
  }
  return fill(
    text(
      'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.DetailDefault',
      'The action uses the default · {value}'
    ),
    { value }
  );
}

/** The Check tier select's hint while the recipe is iterative, else `''`. */
export function checkTierHint(text, iterative) {
  return iterative
    ? text(
        'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty.CheckTierHint',
        'Actions without their own difficulty roll against this tier.'
      )
    : '';
}
