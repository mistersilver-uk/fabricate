/**
 * Stable identities for the refusals the Primitive Lab's readers throw, so a caller (or a test)
 * tells one from another without matching prose. A leaf: it imports nothing.
 */
export const PRIMITIVE_LAB_ERROR_CODES = Object.freeze({
  I18N_STUB_REQUIRED: 'I18N_STUB_REQUIRED',
  SEED_REQUIRED: 'SEED_REQUIRED',
  RELEASE_MALFORMED: 'RELEASE_MALFORMED',
  CATALOGUE_NOT_ARRAY: 'CATALOGUE_NOT_ARRAY',
  SLOT_NOT_OBJECT: 'SLOT_NOT_OBJECT',
  SLOT_KEY_UNKNOWN: 'SLOT_KEY_UNKNOWN',
  SLOT_SIZE_INVALID: 'SLOT_SIZE_INVALID',
  INSET_BESIDE_SLOT: 'INSET_BESIDE_SLOT',
  INSET_INVALID: 'INSET_INVALID',
  WINDOW_UNKNOWN: 'WINDOW_UNKNOWN',
  SNIPPETS_NOT_OBJECT: 'SNIPPETS_NOT_OBJECT',
  SNIPPET_UNKNOWN: 'SNIPPET_UNKNOWN',
  SNIPPET_NOT_NODES: 'SNIPPET_NOT_NODES',
  FIXTURE_UNKNOWN: 'FIXTURE_UNKNOWN',
  WAIT_TIMED_OUT: 'WAIT_TIMED_OUT',
});

/** An error of the given class carrying a stable `code`; the message is exactly as given. */
export function labError(ErrorClass, message, code) {
  return Object.assign(new ErrorClass(message), { code });
}
