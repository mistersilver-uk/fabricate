/**
 * What a player may read about one recipe line (`data-models` § Disclosure): its description
 * source, whether the Item sheet may open and, on a result, whether it is hidden until made.
 * It imports `scalars.js` alone: the mounted harnesses copy both raw beside the models.
 */
import { trimString } from '../utils/scalars.js';

/** The stored description choices; an absent `description` shows the component's own. */
export const DISCLOSURE_DESCRIPTIONS = Object.freeze(['none', 'own']);

/** The resolution modes whose recipes the Crafting tab's standard body draws. */
const READING_MODES = new Set(['simple', 'routedByIngredients', 'routedByCheck', 'progressive']);

/** Whether disclosures are offered and read under a system's normalized `resolutionMode`. */
export function readsDisclosure(resolutionMode) {
  return READING_MODES.has(resolutionMode);
}

function descriptionEntry(raw) {
  if (raw.description === 'none') return { description: 'none' };
  const ownText = trimString(raw.text);
  return raw.description === 'own' && ownText ? { description: 'own', text: ownText } : {};
}

function hiddenEntry(raw) {
  const hiddenName = trimString(raw.hiddenName);
  const hiddenHint = trimString(raw.hiddenHint);
  return {
    hidden: true,
    ...(hiddenName && { hiddenName }),
    ...(hiddenHint && { hiddenHint }),
  };
}

/**
 * The canonical disclosure of `raw`, or `null` for the default (the component's description,
 * no sheet, not hidden). Text is trimmed, `component` and `own` with blank text are the default,
 * unknown keys are dropped, and the hidden fields are kept only where `hideable` (a component result) and `hidden` is `true`.
 */
export function normalizeDisclosure(raw, { hideable = false } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const disclosure = {
    ...descriptionEntry(raw),
    ...(raw.openSheet === true && { openSheet: true }),
    ...(hideable && raw.hidden === true && hiddenEntry(raw)),
  };
  return Object.keys(disclosure).length > 0 ? disclosure : null;
}
