/**
 * The one definition of "the same Crafting Action category": names equal ignoring letter case
 * (`toLowerCase`, not locale folding) and surrounding space. It is applied only when comparing;
 * stored category names keep their authored spelling.
 */
import { trimString } from '../../utils/scalars.js';

/** The comparison key of an action category name; `''` for a blank or non-string name. */
export const actionCategoryKey = (name) => trimString(name).toLowerCase();
