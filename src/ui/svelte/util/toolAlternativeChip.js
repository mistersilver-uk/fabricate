import { statusChipTone } from './statusChipTone.js';

/**
 * An any-one-of Tools group as both the Crafting tab's Tools table and the Journal's stage card draw
 * it: one caption key, and each alternative's held chip, its `status` `success` when the crafter
 * holds it and `neutral` when not, with the Chip tone the status map gives that status.
 */
export const TOOL_ANY_ONE_OF_KEY = 'FABRICATE.App.Crafting.Io.AnyOneOf';
/** The caption of an alternative needing several Tools together, drawn over its Tools' rows. */
export const TOOL_ALL_OF_KEY = 'FABRICATE.App.Crafting.Io.AllOfTogether';

export function toolAlternativeChip(option, localize) {
  const held = option?.available === true;
  const status = held ? 'success' : 'neutral';
  return {
    status,
    tone: statusChipTone(status),
    label: localize(held ? 'FABRICATE.App.Crafting.Io.Have' : 'FABRICATE.App.Crafting.Io.Missing'),
  };
}
