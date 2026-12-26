/**
 * One drop row's (or event's) d100 throw: its condition and character modifiers folded into a
 * final chance, and whether `roll + modifier` reaches that chance's threshold. A d100 trigger's
 * `dropChanceShift` moves the throw against an item row's chance, never a row at 0%, and is
 * recorded on the row only when it is not 0. An event's failure tie chance is recorded as
 * `failureChance`, apart from its character modifiers.
 */
import {
  applyDropModifierContributions,
  matchingConditionModifierEntries,
} from './gatheringDropChance.js';
import { cloneJson, dropThreshold } from './gatheringRichStateInternals.js';

export function rollDropRow({
  row,
  index,
  roll,
  modifier,
  conditions = {},
  biomes = [],
  biomeAggregation = 'strongestOfEach',
  dropModifierMode = 'additive',
  characterModifierContributions = [],
  dropChanceShift = 0,
}) {
  const effectiveRoll = Number(roll) + Number(modifier || 0);
  const conditionEntries = matchingConditionModifierEntries(
    row.conditionModifiers,
    conditions,
    biomes,
    biomeAggregation,
    dropModifierMode
  );
  // `conditionModifier` keeps its meaning, the signed additive condition delta only.
  const conditionModifier = conditionEntries
    .filter((entry) => entry.mode !== 'multiplicative')
    .reduce((sum, entry) => sum + (Number(entry.contribution) || 0), 0);
  // Character-only additive total and multiplicative product, kept as their own evidence fields;
  // a failure tie's chance (`source: 'failure'`) counts in the chance but is recorded apart.
  const allCharacter = Array.isArray(characterModifierContributions)
    ? characterModifierContributions
    : [];
  const charList = allCharacter.filter((entry) => entry?.source !== 'failure');
  const failureChance = allCharacter
    .filter((entry) => entry?.source === 'failure')
    .reduce((sum, entry) => sum + (Number(entry.contribution) || 0), 0);
  const characterModifierTotal = charList
    .filter((entry) => entry && typeof entry === 'object' && entry.mode !== 'multiplicative')
    .reduce((sum, entry) => sum + (Number(entry.contribution) || 0), 0);
  const characterModifierFactor = charList
    .filter((entry) => entry && typeof entry === 'object' && entry.mode === 'multiplicative')
    .reduce((product, entry) => {
      const value = Number(entry.value) || 0;
      const factor = entry.operator === '-' ? 1 - value / 100 : 1 + value / 100;
      return product * Math.max(0, factor);
    }, 1);
  const allEntries = [...conditionEntries, ...allCharacter];
  const { finalRate } = applyDropModifierContributions(Number(row.dropRate), allEntries);
  const finalDropRate = finalRate;
  const threshold = dropThreshold(finalDropRate);
  // A fired d100 trigger's shift reaches a row with a chance; a 0% row is left as it would be.
  const shift = finalDropRate > 0 ? dropChanceShift : 0;
  return {
    ...cloneJson(row),
    rank: index,
    roll: Number(roll),
    modifier: Number(modifier || 0),
    conditionModifier,
    characterModifierTotal,
    characterModifierFactor,
    finalDropRate,
    effectiveRoll,
    threshold,
    dropped: effectiveRoll + shift >= threshold,
    ...(shift && { dropChanceShift: shift }),
    ...(failureChance && { failureChance }),
  };
}
