/**
 * The routed crafting check's strip facts: what each of the roll, its product, its direction, what
 * it is measured against and its outcomes states, and the one line saying what that means.
 */
import { interpolate } from '../checks/checksCopy.js';
import { routedCheckFacts } from '../recipe/routedCheckFacts.js';

/** The Outcomes value: "Pass or fail" for two tiers, else how many there are. */
function outcomesValue(count, text) {
  if (count === 2)
    return text('FABRICATE.Admin.Manager.Checks.Mode.OutcomesPassFail', 'Pass or fail');
  if (count === 1) return text('FABRICATE.Admin.Manager.Iterative.CheckFactTiersOne', '1 outcome');
  return interpolate(
    text('FABRICATE.Admin.Manager.Iterative.CheckFactTiers', '{count} outcome tiers'),
    {
      count,
    }
  );
}

function productFact({ evaluation }, text) {
  const count = evaluation.product === 'count';
  const under = evaluation.direction === 'under';
  const pool = evaluation.pool;
  return {
    key: 'product',
    icon: 'fas fa-plus',
    label: text('FABRICATE.Admin.Manager.Checks.Count.ProductTitle', 'What the roll produces'),
    value: count
      ? text('FABRICATE.Admin.Manager.Checks.Count.ProductCount', 'Count successes')
      : text('FABRICATE.Admin.Manager.Checks.Count.ProductSum', 'Add the dice'),
    detail: count
      ? interpolate(
          under
            ? text(
                'FABRICATE.Admin.Manager.Iterative.CheckFactCountDetailUnder',
                'Success on {threshold} or lower on each d{die}.'
              )
            : text(
                'FABRICATE.Admin.Manager.Iterative.CheckFactCountDetailOver',
                'Success on {threshold} or higher on each d{die}.'
              ),
          { threshold: pool.threshold, die: pool.die }
        )
      : text(
          'FABRICATE.Admin.Manager.Iterative.CheckFactSumDetail',
          'The dice are added into one total.'
        ),
  };
}

function directionFact({ evaluation }, text) {
  const under = evaluation.direction === 'under';
  let detail = text(
    'FABRICATE.Admin.Manager.Iterative.CheckFactDirectionOver',
    'The total must meet or beat the target.'
  );
  if (evaluation.product === 'count') {
    detail = text(
      'FABRICATE.Admin.Manager.Iterative.CheckFactDirectionCount',
      'Each die is read on its own. More successes is always better.'
    );
  } else if (under) {
    detail = text(
      'FABRICATE.Admin.Manager.Iterative.CheckFactDirectionUnder',
      'The total must stay at or under the target.'
    );
  }
  return {
    key: 'direction',
    icon: 'fas fa-arrows-up-down',
    label: text('FABRICATE.Admin.Manager.Checks.Evaluation.DirectionTitle', 'Which way is better'),
    value: under
      ? text('FABRICATE.Admin.Manager.Checks.Evaluation.DirectionUnder', 'Lower is better')
      : text('FABRICATE.Admin.Manager.Checks.Evaluation.DirectionOver', 'Higher is better'),
    detail,
  };
}

/** A `fixed`-type check reads no target, so only a relative one is measured against anything. */
function againstFact({ evaluation }, text) {
  const attribute = evaluation.target.source === 'attribute';
  if (evaluation.product === 'count') {
    return {
      value: text('FABRICATE.Admin.Manager.Iterative.CheckFactAgainstCount', 'Successes needed'),
      detail: text(
        'FABRICATE.Admin.Manager.Iterative.CheckFactAgainstCountDetail',
        'Set per action.'
      ),
    };
  }
  return attribute
    ? {
        value: text('FABRICATE.Admin.Manager.Checks.Evaluation.SourceAttribute', 'Character value'),
        detail: text(
          'FABRICATE.Admin.Manager.Iterative.CheckFactAgainstAttributeDetail',
          'The character’s value, adjusted per action.'
        ),
      }
    : {
        value: text('FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixed', 'Fixed difficulty'),
        detail: text(
          'FABRICATE.Admin.Manager.Iterative.CheckFactAgainstFixedDetail',
          'A DC, set per action.'
        ),
      };
}

/**
 * The strip's facts for `routed`, each `{ key, icon, label, value, detail? }`, in reading order.
 * `text` is the shell's localizer, `(key, fallback)`.
 */
export function routedCheckStripModel(routed, text) {
  const facts = routedCheckFacts(routed);
  const names = facts.tiers
    .map((tier) => tier.name.trim())
    .filter(Boolean)
    .join(', ');
  const against =
    routed?.type === 'fixed'
      ? []
      : [
          {
            key: 'against',
            icon: 'fas fa-bullseye',
            label: text('FABRICATE.Admin.Manager.Iterative.CheckFactAgainst', 'Measured against'),
            ...againstFact(facts, text),
          },
        ];
  return [
    {
      key: 'formula',
      icon: 'fas fa-dice-d20',
      label: text('FABRICATE.Admin.Manager.Iterative.CheckFactFormula', 'Roll'),
      value: routed?.rollFormula || '—',
      detail: '',
    },
    productFact(facts, text),
    directionFact(facts, text),
    ...against,
    {
      key: 'outcomes',
      icon: 'fas fa-layer-group',
      label: text('FABRICATE.Admin.Manager.Iterative.CheckFactOutcomes', 'Outcomes'),
      value: outcomesValue(facts.tiers.length, text),
      detail: names,
      passFail: facts.tiers.length === 2,
    },
  ];
}
