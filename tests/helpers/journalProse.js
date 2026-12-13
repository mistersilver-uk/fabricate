/**
 * An effect journal with the engine's unkeyed English replaced by numbered `‹prose:n›` tokens, so a
 * trace pins where a message, reason or card failure reason sits, and which of them are the same
 * string, but never their wording. Tokens are numbered in first-seen order.
 */
import { byCode } from './codedJournal.js';

const PROSE_KEYS = new Set(['message', 'reason', 'failureReason']);
const CARD_REASON = /(FABRICATE\.Chat\.FailureReason:) (.*?)(?= FABRICATE\.|$)/g;
const isProse = (text) => /\s/.test(text) && !text.startsWith('FABRICATE.');

function collectProse(value, found) {
  if (Array.isArray(value)) {
    for (const item of value) collectProse(item, found);
  } else if (value !== null && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (PROSE_KEYS.has(key) && typeof inner === 'string' && isProse(inner)) found.add(inner);
      else collectProse(inner, found);
    }
  }
  return found;
}

function redactor(prose, kept) {
  const numbers = new Map();
  const token = (text) => {
    if (!numbers.has(text)) numbers.set(text, numbers.size + 1);
    return `‹prose:${numbers.get(text)}›`;
  };
  const redact = (value) => {
    if (typeof value === 'string') {
      if (prose.has(value)) return token(value);
      return value.replaceAll(CARD_REASON, (whole, label, reason) =>
        kept.has(reason) || reason.startsWith('FABRICATE.') ? whole : `${label} ${token(reason)}`
      );
    }
    if (Array.isArray(value)) return value.map(redact);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, redact(inner)]));
  };
  return redact;
}

/**
 * The journal `byCode` leaves, with every whitespace-bearing string under a `message`, `reason` or
 * `failureReason` key, wherever else it recurs whole, and each card's failure reason read as a
 * numbered token; single tokens, lang keys and the test-supplied `kept` strings stay as written.
 */
export function withoutProse(entries, kept = []) {
  const coded = byCode(entries);
  const keptSet = new Set(kept);
  const prose = collectProse(coded, new Set());
  for (const value of keptSet) prose.delete(value);
  return redactor(prose, keptSet)(coded);
}
