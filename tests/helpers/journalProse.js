/**
 * An effect journal with the engine's unkeyed English replaced by `PROSE`, so a trace pins where a
 * message, reason or card failure reason sits and never its wording.
 */
export const PROSE = '‹prose›';

const PROSE_KEYS = new Set(['message', 'reason', 'failureReason']);
const CARD_REASON = /(FABRICATE\.Chat\.FailureReason:) .*?(?= FABRICATE\.|$)/g;

function collectProse(value, found) {
  if (Array.isArray(value)) {
    for (const item of value) collectProse(item, found);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (PROSE_KEYS.has(key) && typeof inner === 'string' && inner !== '') found.add(inner);
      else collectProse(inner, found);
    }
  }
  return found;
}

function redact(value, prose) {
  if (typeof value === 'string') {
    return prose.has(value) ? PROSE : value.replaceAll(CARD_REASON, `$1 ${PROSE}`);
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, prose));
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [key, redact(inner, prose)])
  );
}

/**
 * Every non-empty string under a `message`, `reason` or `failureReason` key, wherever else it
 * recurs whole, and each card's failure reason read as `PROSE`; `kept` names test-supplied strings
 * that stay as written.
 */
export function withoutProse(entries, kept = []) {
  const prose = collectProse(entries, new Set());
  for (const value of kept) prose.delete(value);
  return redact(entries, prose);
}
