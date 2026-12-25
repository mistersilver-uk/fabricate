/** The caps on one companion operation plan, checked at acceptance only, never on a stored one. */
import { canonicalJson } from '../utils/canonicalJson.js';
import { isPlainObject } from '../utils/scalars.js';

/** The effect kind another module owns, and the most characters of canonical JSON its `data` holds. */
export const CONSUMER_EFFECT_KIND = 'consumerEffect';
export const COMPANION_CONSUMER_DATA_MAX = 16_384;

// Each write rewrites the whole record twice under the claim: cost grows with writes squared.
export const COMPANION_PLAN_WRITES_MAX = 256;
// Every transition rewrites the plan too, so its size bounds each write of its run.
export const COMPANION_PLAN_CHARACTERS_MAX = 131_072;

const listLength = (value) => (Array.isArray(value) ? value.length : 0);

/**
 * The writes one effect asks for, at least one; a take's documents are known only once it reads,
 * so it counts its costs.
 */
function plannedWrites({ kind, payload }) {
  const recipients = Array.isArray(payload?.recipients) ? payload.recipients : [];
  const entries = (key) =>
    recipients.reduce((sum, recipient) => sum + listLength(recipient?.[key]), 0);
  const counts = {
    componentAward: () => entries('awards'),
    currencyCredit: () => recipients.length,
    recipeKnowledgeGrant: () => entries('recipeIds'),
    pooledHoldingsConsume: () => listLength(payload?.costs),
  };
  return Math.max(1, Object.hasOwn(counts, kind) ? counts[kind]() : 1);
}

/** Whether a consumer effect's `data` exceeds its cap. */
export const consumerDataTooLarge = ({ kind, payload }) =>
  kind === CONSUMER_EFFECT_KIND &&
  isPlainObject(payload) &&
  canonicalJson(payload.data ?? null).length > COMPANION_CONSUMER_DATA_MAX;

/** The cap a normalized plan passes, `{ limit, max }`, or `null`. */
export function companionPlanLimitExcess(plan, payloads = true) {
  const writes = plan.effects.reduce((sum, effect) => sum + plannedWrites(effect), 0);
  if (writes > COMPANION_PLAN_WRITES_MAX) {
    return { limit: 'planWrites', max: COMPANION_PLAN_WRITES_MAX };
  }
  if (canonicalJson(plan).length > COMPANION_PLAN_CHARACTERS_MAX) {
    return { limit: 'planCharacters', max: COMPANION_PLAN_CHARACTERS_MAX };
  }
  if (payloads && plan.effects.some(consumerDataTooLarge)) {
    return { limit: 'consumerData', max: COMPANION_CONSUMER_DATA_MAX };
  }
  return null;
}
