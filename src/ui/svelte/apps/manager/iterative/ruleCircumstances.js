/**
 * What a rule list and an amount read about the library's circumstances: every listed one as
 * `{ id, label }`, on or off, and whether they are on. Shared by the action editor and the Every
 * session card, which both read the route model's guarded `circumstances` block.
 */
import { circumstancesOn } from '../../../../../systems/iterative/circumstanceAdvance.js';
import { arrayOrEmpty } from '../../../../../utils/scalars.js';

import { labelled } from './counterRuleSources.js';

/** `{ list, on }` over a library's `circumstances` block, or `null` for none. */
export function ruleCircumstances(block) {
  const list = labelled(arrayOrEmpty(block?.list).filter((entry) => typeof entry?.id === 'string'));
  return { list, on: circumstancesOn({ circumstances: block }) };
}
