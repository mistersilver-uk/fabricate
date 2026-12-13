/** Stable `code`s on the notice records a deletion cascade reports. */
export const CASCADE_NOTICE_CODES = Object.freeze({
  SIGNATURE_CONFLICTS_DISABLED: 'CASCADE_SIGNATURE_CONFLICTS_DISABLED',
});

/**
 * Tell the GM which recipes a deletion disabled for conflicting signatures, and return the
 * structured record of that notice (`{ code, count, names }`).
 */
export function notifySignatureConflictsDisabled(disabled) {
  const names = disabled.map((d) => d.name);
  globalThis.ui?.notifications?.info?.(
    `Disabled ${disabled.length} recipe(s) with conflicting signatures: ${names.join(', ')}`
  );
  return {
    code: CASCADE_NOTICE_CODES.SIGNATURE_CONFLICTS_DISABLED,
    count: disabled.length,
    names,
  };
}
