/**
 * The tables and answers of `readPartyHoldings` and `formatCurrencyAmounts`. A Foundry-free leaf
 * beside `companionContract.js`, which declares their rows and the `partyNotFound` token.
 */

import { COMPANION_OUTCOMES, pooledHoldingsReadResult } from './companionContract.js';

/** The longest `amounts` list `formatCurrencyAmounts` takes; interpolated as `max`. */
export const FORMAT_AMOUNTS_MAX = 32;

/**
 * `readPartyHoldings`' call-level table; each reading keeps the pooled read's own key.
 * `InvalidCosts` and `InvalidActorUuids` interpolate `max`.
 */
export const PARTY_HOLDINGS_READ_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.read]: 'FABRICATE.Holdings.Party.Read',
  [COMPANION_OUTCOMES.readFailed]: 'FABRICATE.Holdings.Party.Failed',
  [COMPANION_OUTCOMES.partyNotFound]: 'FABRICATE.Holdings.Party.PartyNotFound',
  [COMPANION_OUTCOMES.invalidCosts]: 'FABRICATE.Holdings.Party.InvalidCosts',
  [COMPANION_OUTCOMES.invalidActorUuids]: 'FABRICATE.Holdings.Party.InvalidActorUuids',
  [COMPANION_OUTCOMES.noActor]: 'FABRICATE.Holdings.Party.NoActor',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.Holdings.Party.NotReady',
});

/** `formatCurrencyAmounts`' table; `InvalidAmount` interpolates `max`, `UnitNotFound` `unit`. */
export const CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS = Object.freeze({
  [COMPANION_OUTCOMES.read]: 'FABRICATE.Currency.Format.Read',
  [COMPANION_OUTCOMES.invalidAmount]: 'FABRICATE.Currency.Format.InvalidAmount',
  [COMPANION_OUTCOMES.unitNotFound]: 'FABRICATE.Currency.Format.UnitNotFound',
  [COMPANION_OUTCOMES.notReady]: 'FABRICATE.Currency.Format.NotReady',
});

/**
 * Build `readPartyHoldings`' answer, `{ success, partyId, readings, outcome, message }`: the pooled
 * read's readings with no actor set, so no answer names who carries what.
 */
export function partyHoldingsReadResult(outcome, messageData = null, record = null) {
  const pooled = pooledHoldingsReadResult(outcome, messageData, { readings: record?.readings });
  const read = pooled.success === true;
  const result = {
    success: read,
    partyId: read && typeof record?.partyId === 'string' ? record.partyId : null,
    readings: read ? pooled.readings : Object.freeze([]),
    outcome,
    message:
      PARTY_HOLDINGS_READ_MESSAGE_KEYS[outcome] ??
      PARTY_HOLDINGS_READ_MESSAGE_KEYS[COMPANION_OUTCOMES.readFailed],
  };
  if (messageData) result.messageData = messageData;
  return Object.freeze(result);
}

/** Build `formatCurrencyAmounts`' answer; a refusal answers `text: null` and no `parts`. */
export function currencyAmountsFormatResult(outcome, messageData = null, record = null) {
  const read = outcome === COMPANION_OUTCOMES.read;
  const result = {
    success: read,
    text: read && typeof record?.text === 'string' ? record.text : null,
    parts: Object.freeze(
      (read && Array.isArray(record?.parts) ? record.parts : []).map((part) =>
        Object.freeze({ ...part })
      )
    ),
    outcome,
    message:
      CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS[outcome] ??
      CURRENCY_AMOUNTS_FORMAT_MESSAGE_KEYS[COMPANION_OUTCOMES.invalidAmount],
  };
  if (messageData) result.messageData = messageData;
  return Object.freeze(result);
}
