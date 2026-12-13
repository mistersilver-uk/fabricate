import { isSafeFlagKeySegment } from '../../config/flags.js';

/** The stable `code` of each reason a crafting system id is refused. */
export const SYSTEM_ID_CODES = Object.freeze({
  INVALID_SYSTEM_ID: 'CRAFTING_SYSTEM_ID_INVALID',
});

/** Throws a coded `Error` naming `id` when it cannot key a durable flag map. */
export function assertValidSystemId(id) {
  if (!isSafeFlagKeySegment(id)) {
    throw Object.assign(
      new Error(
        `Invalid crafting system id "${id}": a system id must match /^[A-Za-z0-9_-]+$/ (no dots or spaces), because it is used as a durable-flag map key.`
      ),
      { code: SYSTEM_ID_CODES.INVALID_SYSTEM_ID }
    );
  }
}
