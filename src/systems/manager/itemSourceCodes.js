/** Stable `code`s on the errors the item-source import paths throw, so callers and tests can tell them apart without the message. */
export const ITEM_SOURCE_ERROR_CODES = Object.freeze({
  SYSTEM_NOT_FOUND: 'ITEM_SOURCE_SYSTEM_NOT_FOUND',
  COMPONENT_NOT_FOUND: 'ITEM_SOURCE_COMPONENT_NOT_FOUND',
  PACK_NOT_FOUND: 'ITEM_SOURCE_PACK_NOT_FOUND',
  NON_ITEM_DOCUMENT: 'ITEM_SOURCE_NON_ITEM_DOCUMENT',
  SOURCE_ALREADY_CLAIMED: 'ITEM_SOURCE_ALREADY_CLAIMED',
  SOURCE_CLAIMED_BY_BOTH: 'ITEM_SOURCE_CLAIMED_BY_BOTH',
});

/** An `Error` carrying one of the stable item-source `code`s; the message is the caller's. */
export const itemSourceError = (code, message) => Object.assign(new Error(message), { code });

const nameOf = (component) => component.name || component.id;

/** The error for a component source reference `conflict` already claims. */
export const sourceAlreadyClaimedError = (conflict) =>
  itemSourceError(
    ITEM_SOURCE_ERROR_CODES.SOURCE_ALREADY_CLAIMED,
    `Component source reference already belongs to "${nameOf(conflict)}" (${conflict.id})`
  );

/** The error for a component source reference `ref` that `existing` and `component` both claim. */
export const sourceClaimedByBothError = (ref, existing, component) =>
  itemSourceError(
    ITEM_SOURCE_ERROR_CODES.SOURCE_CLAIMED_BY_BOTH,
    `Component source reference "${ref}" is claimed by both "${nameOf(existing)}" (${existing.id}) and "${nameOf(component)}" (${component.id})`
  );
