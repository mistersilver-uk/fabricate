/** Stable `code`s on the errors the item-source import paths throw, so callers and tests can tell them apart without the message. */
export const ITEM_SOURCE_ERROR_CODES = Object.freeze({
  SYSTEM_NOT_FOUND: 'ERR_ITEM_SOURCE_SYSTEM_NOT_FOUND',
  PACK_NOT_FOUND: 'ERR_ITEM_SOURCE_PACK_NOT_FOUND',
  NON_ITEM_DOCUMENT: 'ERR_ITEM_SOURCE_NON_ITEM_DOCUMENT',
  SOURCE_ALREADY_CLAIMED: 'ERR_ITEM_SOURCE_ALREADY_CLAIMED',
  SOURCE_CLAIMED_BY_BOTH: 'ERR_ITEM_SOURCE_CLAIMED_BY_BOTH',
});
