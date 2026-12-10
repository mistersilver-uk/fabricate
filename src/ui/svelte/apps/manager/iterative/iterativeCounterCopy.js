/**
 * The sentences a Counter row and its body say: what limits it, where it is used, and which of its
 * bounds are inverted. Every key is a literal, because `lang-keys-no-orphans` cannot see a built one.
 */
import { arrayOrEmpty } from '../../../../../utils/scalars.js';
import { interpolate } from '../checks/checksCopy.js';

import { usageCounts } from './iterativeLibraryModel.js';

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const bound = (value) => (isNumber(value) ? String(value) : '—');

/** The one-line limit summary on a Counter's row. */
export function counterLimitText(counter, text) {
  const { min, max } = counter;
  if (counter.limit === 'global') {
    return interpolate(
      text('FABRICATE.Admin.Manager.Iterative.LimitGlobalRow', 'Global {min} to {max}'),
      {
        min: bound(min),
        max: bound(max),
      }
    );
  }
  if (counter.limit === 'perRecipe') {
    return interpolate(
      text(
        'FABRICATE.Admin.Manager.Iterative.LimitPerRecipeRow',
        'Per recipe · default {min} to {max}'
      ),
      { min: bound(min), max: bound(max) }
    );
  }
  return text('FABRICATE.Admin.Manager.Iterative.LimitNone', 'No limit');
}

/** One count's part: `one` for exactly one, `many` with `{count}` above one, else nothing. */
function countPart(count, one, many) {
  if (count === 1) return [one()];
  return count > 1 ? [interpolate(many(), { count })] : [];
}

/** "N actions · N steps · N other uses", or "Not used yet", each count agreeing with its number. */
export function counterUsageText(uses, text) {
  const counts = usageCounts(uses);
  const parts = [
    ...countPart(
      counts.actions,
      () => text('FABRICATE.Admin.Manager.Iterative.UsageActionOne', '1 action'),
      () => text('FABRICATE.Admin.Manager.Iterative.UsageActions', '{count} actions')
    ),
    ...countPart(
      counts.steps,
      () => text('FABRICATE.Admin.Manager.Iterative.UsageStepOne', '1 step'),
      () => text('FABRICATE.Admin.Manager.Iterative.UsageSteps', '{count} steps')
    ),
    ...countPart(
      counts.others,
      () => text('FABRICATE.Admin.Manager.Iterative.UsageOtherOne', '1 other use'),
      () => text('FABRICATE.Admin.Manager.Iterative.UsageOthers', '{count} other uses')
    ),
  ];
  return parts.length > 0
    ? parts.join(' · ')
    : text('FABRICATE.Admin.Manager.Iterative.UsageNone', 'Not used yet');
}

const useKinds = (text) => ({
  cost: text('FABRICATE.Admin.Manager.Iterative.UseCost', '{name} · cost'),
  effect: text('FABRICATE.Admin.Manager.Iterative.UseEffect', '{name} · effect'),
  costEffect: text('FABRICATE.Admin.Manager.Iterative.UseCostEffect', '{name} · cost and effect'),
  rule: text('FABRICATE.Admin.Manager.Iterative.UseRule', '{name} · rule'),
  actionAdjustment: text('FABRICATE.Admin.Manager.Iterative.UseAdjustment', '{name} · adjustment'),
  everySession: text('FABRICATE.Admin.Manager.Iterative.UseEverySession', '{name} · every session'),
  startRule: text('FABRICATE.Admin.Manager.Iterative.UseStartRule', '{name} · starting counters'),
});

/** One use as a line: an action as "Hammer · cost and effect", or a step as "Recipe › Step". */
export function counterUseLines(uses, text) {
  const kinds = useKinds(text);
  const named = (use) =>
    kinds[use.kind] ? interpolate(kinds[use.kind], { name: use.label }) : use.label;
  const actions = uses.actions.map(named);
  const steps = uses.steps.map((step) =>
    interpolate(text('FABRICATE.Admin.Manager.Iterative.UseStep', '{recipe} › {step}'), {
      recipe: step.recipeName,
      step:
        step.stepName ||
        interpolate(text('FABRICATE.Admin.Manager.Iterative.UseStepFallback', 'Step {number}'), {
          number: step.stepIndex + 1,
        }),
    })
  );
  return [...actions, ...steps, ...arrayOrEmpty(uses.others).map(named)];
}

/** The sentence naming inverted bounds, or `''` when the counter has none. */
export function counterBoundsError(counter, text) {
  const { min, max } = counter;
  if (counter.limit === 'none' || !isNumber(min) || !isNumber(max) || min <= max) return '';
  const perRecipe = counter.limit === 'perRecipe';
  return interpolate(
    perRecipe
      ? text(
          'FABRICATE.Admin.Manager.Iterative.BoundsInvertedDefault',
          'Default min {min} is above default max {max}.'
        )
      : text('FABRICATE.Admin.Manager.Iterative.BoundsInverted', 'Min {min} is above max {max}.'),
    { min, max }
  );
}
