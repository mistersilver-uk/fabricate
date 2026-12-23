/**
 * The resolution modes whose recipes may offer an All-of Alternative. The validator refuses one
 * under any other mode, and the editor offers `and` under exactly these, so both read this module.
 */
const ALL_OF_MODES = new Set(['simple', 'routedByIngredients', 'routedByCheck']);

/** Whether a recipe under `mode` may offer an All-of Alternative. */
export const acceptsAllOf = (mode) => ALL_OF_MODES.has(mode);
