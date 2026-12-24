/**
 * An essence's label in a recipe's requirements: "3x Fire essence" for an amount, "Fire essence"
 * for the name alone, each one localized template. A name that already holds the essence noun as
 * a whole word, case ignored, reads as itself, so "Tide Essence" is "3x Tide Essence", never
 * "3x Tide Essence essence"; "Quintessence" holds the noun only inside a word and keeps it.
 */

import { localizeWith } from '../utils/localizeWithFallback.js';

const foundryFormat = (key, data) => globalThis.game?.i18n?.format?.(key, data);

const NOUN_KEY = 'FABRICATE.Labels.Essence.Noun';
const NAMED_KEY = 'FABRICATE.Labels.Essence.Named';
const AMOUNT_KEY = 'FABRICATE.Labels.Essence.Amount';
const AMOUNT_NAMED_KEY = 'FABRICATE.Labels.Essence.AmountNamed';

// A letter or digit on neither side, in any script, so the noun matches as a whole word.
const WORD_EDGE_BEFORE = String.raw`(?<![\p{L}\p{N}])`;
const WORD_EDGE_AFTER = String.raw`(?![\p{L}\p{N}])`;

const escaped = (text) => text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);

/** Whether `name` holds `noun` as a whole word, case ignored, in any script. */
export function namesEssenceNoun(name, noun) {
  const word = String(noun ?? '').trim();
  if (!word) return false;
  const pattern = new RegExp(WORD_EDGE_BEFORE + escaped(word) + WORD_EDGE_AFTER, 'iu');
  return pattern.test(String(name ?? ''));
}

const nounOf = (localize) => localizeWith(localize, NOUN_KEY, undefined, 'essence');

/** "Fire essence", or the name alone when it already holds the noun. */
export function essenceNameLabel(name, localize = foundryFormat) {
  const label = String(name ?? '');
  if (namesEssenceNoun(label, nounOf(localize))) return label;
  return localizeWith(localize, NAMED_KEY, { name: label }, `${label} essence`);
}

/** "3x Fire essence", or "3x Tide Essence" when the name already holds the noun. */
export function essenceAmountLabel(amount, name, localize = foundryFormat) {
  const label = String(name ?? '');
  if (namesEssenceNoun(label, nounOf(localize))) {
    return localizeWith(localize, AMOUNT_NAMED_KEY, { amount, name: label }, `${amount}x ${label}`);
  }
  return localizeWith(localize, AMOUNT_KEY, { amount, name: label }, `${amount}x ${label} essence`);
}
