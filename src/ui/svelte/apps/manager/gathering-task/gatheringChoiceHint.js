/**
 * A result card's help line with the sentence on turning a result into a choice after its own
 * lead, so every set that may hold a choice words it alike and its fallback is written once.
 */

const CHOICE_HINT_KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.Results.ChoiceHint';
const CHOICE_HINT_FALLBACK =
  'Use a result’s “or…” to turn it into a choice, picked by the player or drawn by a roll.';

/** `lead`, then the choice sentence, through the card's `text(key, fallback)`. */
export function withChoiceHint(text, lead) {
  return [lead, text(CHOICE_HINT_KEY, CHOICE_HINT_FALLBACK)].filter(Boolean).join(' ');
}
