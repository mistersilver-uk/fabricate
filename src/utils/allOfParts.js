/**
 * When an All-of Alternative's part names nothing, read once for the editor's danger edge and the
 * Validation tab's blocking issue, so the two cannot disagree. A part is read through the model's
 * own match normalisation, so a bare `componentId` counts as the `match` it saves as.
 */

import { getMatchHandler, normalizeMatch } from '../models/match/matchTypes.js';

/** A part's match signature, or `null` when it names nothing usable. */
export function partSignature(part) {
  const match = normalizeMatch(part ?? {});
  return getMatchHandler(match).signature(match);
}

/** Whether an All-of holds fewer than two parts, or any part naming nothing. */
export const allOfIncomplete = (parts) =>
  !Array.isArray(parts) || parts.length < 2 || parts.some((part) => !partSignature(part));

/** Whether a result row names its subject: a taught recipe, a currency unit, else a component. */
export function resultPartNamed(result) {
  if (result?.kind === 'knowledge') return Boolean(result.recipeId);
  if (result?.kind === 'currency') return Boolean(result.unit);
  return Boolean(result?.componentId);
}

/** Whether a result All-of holds fewer than two rows, or any row naming nothing. */
export const resultAllOfIncomplete = (parts) =>
  !Array.isArray(parts) || parts.length < 2 || parts.some((part) => !resultPartNamed(part));
