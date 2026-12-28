/**
 * A result set's results in words, each with its amount: a component by its name, a currency
 * result by its unit, a rolled amount by its formula, and a choice group by how many alternatives
 * it offers and who chooses. One helper, so a failed roll's note and
 * the Failure rail word the same set alike. Pure; every string comes through the injected
 * `text(key, fallback, data)`.
 */
import {
  currencyUnitDisplayName,
  findCurrencyUnit,
} from '../../../../../systems/currencyProfile.js';
import { isChoiceGroup } from '../../../../../utils/choiceGroupShape.js';

const asArray = (value) => (Array.isArray(value) ? value : []);

/** A result's amount: its formula when it rolls one, else its fixed quantity, else 1. */
function amountOf(entry) {
  const formula = typeof entry?.quantityFormula === 'string' ? entry.quantityFormula.trim() : '';
  if (formula) return formula;
  const quantity = Number(entry?.quantity);
  return Number.isFinite(quantity) ? quantity : 1;
}

// The dot keeps both its neighbours, so the clause after it never wraps away from the count.
const CHOICE_WORDS = Object.freeze({
  'anyOne:player': [
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultChoicePlayer',
    'choice of {count}\u{A0}·\u{A0}player picks',
  ],
  'anyOne:rolled': [
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultChoiceRolled',
    'choice of {count}\u{A0}·\u{A0}rolled',
  ],
  'upTo:player': [
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultChoiceUpToPlayer',
    'up to {draw} of {count}\u{A0}·\u{A0}player picks',
  ],
  'upTo:rolled': [
    'FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultChoiceUpToRolled',
    'up to {draw} of {count}\u{A0}·\u{A0}rolled',
  ],
});

/** A choice group in words: its alternatives counted, how many it awards when that is up to N,
 *  read as the draw, and whether the player picks or a roll. */
function choiceWords(group, text) {
  const strategy = group.awardStrategy === 'upTo' ? 'upTo' : 'anyOne';
  const chooser = group.chooser === 'rolled' ? 'rolled' : 'player';
  const [key, fallback] = CHOICE_WORDS[`${strategy}:${chooser}`];
  const draw = String(group.awardCountFormula || group.awardCount || '').trim();
  const count = group.alternatives.length;
  return text(key, fallback, { count, draw });
}

/** One result in words, or '' for a result that names nothing. */
export function resultWords(entry, { components = [], currencyUnits = [], text }) {
  if (isChoiceGroup(entry)) return choiceWords(entry, text);
  const amount = amountOf(entry);
  if (entry?.kind === 'currency') {
    const unit = currencyUnitDisplayName(findCurrencyUnit(currencyUnits, entry.unit));
    const name = unit || String(entry.unit ?? '');
    return name
      ? text('FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultCurrency', '{amount} {unit}', {
          amount,
          unit: name,
        })
      : '';
  }
  const component = asArray(components).find((each) => each?.id === entry?.componentId);
  const name = component?.name || entry?.name || entry?.componentId || '';
  if (!name) return '';
  return amount === 1
    ? name
    : text('FABRICATE.Admin.Manager.Environment.Tasks.Try.ResultAmount', '{amount} × {name}', {
        amount,
        name,
      });
}

/** Every result of `results` in words, in order, skipping any that names nothing. */
export function resultsWords(results, options) {
  return asArray(results)
    .map((entry) => resultWords(entry, options))
    .filter(Boolean);
}

/** Words as a FactRow's segments: each but the last carries its comma, so a line breaks between
 * results and never inside one. */
export const asSegments = (words) =>
  words.map((word, index) => (index < words.length - 1 ? `${word}, ` : word));
