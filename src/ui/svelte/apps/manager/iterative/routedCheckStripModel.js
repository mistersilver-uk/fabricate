/**
 * The routed crafting check's strip facts: what each of the roll, its product, its direction, what
 * it is measured against and its outcomes states, and the one line saying what that means.
 */
import { interpolate } from '../checks/checksCopy.js';
import { routedCheckFacts } from '../recipe/routedCheckFacts.js';

const ROOT = 'FABRICATE.Admin.Manager';
const ITERATIVE = `${ROOT}.Iterative`;
const COUNT = `${ROOT}.Checks.Count`;
const EVALUATION = `${ROOT}.Checks.Evaluation`;

/** The Outcomes value: "Pass or fail" for two tiers, else how many there are. */
function outcomesValue(count, text) {
  if (count === 2) return text(`${ROOT}.Checks.Mode.OutcomesPassFail`, 'Pass or fail');
  if (count === 1) return text(`${ITERATIVE}.CheckFactTiersOne`, '1 outcome');
  return interpolate(text(`${ITERATIVE}.CheckFactTiers`, '{count} outcomes'), { count });
}

function productFact({ evaluation }, text) {
  const count = evaluation.product === 'count';
  const under = evaluation.direction === 'under';
  const pool = evaluation.pool;
  return {
    key: 'product',
    icon: 'fas fa-plus',
    label: text(`${COUNT}.ProductTitle`, 'What the roll produces'),
    value: count
      ? text(`${COUNT}.ProductCount`, 'Count successes')
      : text(`${COUNT}.ProductSum`, 'Add the dice'),
    detail: count
      ? interpolate(
          under
            ? text(
                `${ITERATIVE}.CheckFactCountDetailUnder`,
                'Success on {threshold} or lower on each d{die}.'
              )
            : text(
                `${ITERATIVE}.CheckFactCountDetailOver`,
                'Success on {threshold} or higher on each d{die}.'
              ),
          { threshold: pool.threshold, die: pool.die }
        )
      : text(`${ITERATIVE}.CheckFactSumDetail`, 'The dice are added into one total.'),
  };
}

function directionFact({ evaluation }, text) {
  const under = evaluation.direction === 'under';
  let detail = text(
    `${ITERATIVE}.CheckFactDirectionOver`,
    'The total must meet or beat the target.'
  );
  if (evaluation.product === 'count') {
    detail = text(
      `${ITERATIVE}.CheckFactDirectionCount`,
      'Each die is read on its own. More successes is always better.'
    );
  } else if (under) {
    detail = text(
      `${ITERATIVE}.CheckFactDirectionUnder`,
      'The total must stay at or under the target.'
    );
  }
  return {
    key: 'direction',
    icon: 'fas fa-arrows-up-down',
    label: text(`${EVALUATION}.DirectionTitle`, 'Which way is better'),
    value: under
      ? text(`${EVALUATION}.DirectionUnder`, 'Lower is better')
      : text(`${EVALUATION}.DirectionOver`, 'Higher is better'),
    detail,
  };
}

/** A `fixed`-type check reads no target, so only a relative one is measured against anything. */
function againstFact({ evaluation }, text) {
  const attribute = evaluation.target.source === 'attribute';
  if (evaluation.product === 'count') {
    return {
      value: text(`${ITERATIVE}.CheckFactAgainstCount`, 'Successes needed'),
      detail: text(`${ITERATIVE}.CheckFactAgainstCountDetail`, 'Set per action.'),
    };
  }
  return attribute
    ? {
        value: text(`${EVALUATION}.SourceAttribute`, 'Character value'),
        detail: text(
          `${ITERATIVE}.CheckFactAgainstAttributeDetail`,
          'The character’s value, adjusted per action.'
        ),
      }
    : {
        value: text(`${EVALUATION}.SourceFixed`, 'Fixed difficulty'),
        detail: text(`${ITERATIVE}.CheckFactAgainstFixedDetail`, 'A DC, set per action.'),
      };
}

/**
 * The strip's facts for `routed`, each `{ key, icon, label, value, detail? }`, in reading order.
 * `text` is the shell's localizer, `(key, fallback)`.
 */
export function routedCheckStripModel(routed, text) {
  const facts = routedCheckFacts(routed);
  const names = facts.tiers.map((tier) => tier.name).join(', ');
  const against =
    routed?.type === 'fixed'
      ? []
      : [
          {
            key: 'against',
            icon: 'fas fa-bullseye',
            label: text(`${ITERATIVE}.CheckFactAgainst`, 'Measured against'),
            ...againstFact(facts, text),
          },
        ];
  return [
    {
      key: 'formula',
      icon: 'fas fa-dice-d20',
      label: text(`${ITERATIVE}.CheckFactFormula`, 'Roll'),
      value: routed?.rollFormula || '—',
      detail: '',
    },
    productFact(facts, text),
    directionFact(facts, text),
    ...against,
    {
      key: 'outcomes',
      icon: 'fas fa-layer-group',
      label: text(`${ITERATIVE}.CheckFactOutcomes`, 'Outcomes'),
      value: outcomesValue(facts.tiers.length, text),
      detail: names,
      passFail: facts.tiers.length === 2,
    },
  ];
}
