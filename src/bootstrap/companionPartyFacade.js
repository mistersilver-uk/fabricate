/**
 * The party half of the companion contract on `game.fabricate`: `readPartyHoldings` and
 * `formatCurrencyAmounts`. Method shorthand, for the reason `./gatheringFacade.js` states.
 */

import { COMPANION_OUTCOMES } from '../systems/companionContract.js';
import {
  currencyAmountsFormatResult,
  partyHoldingsReadResult,
} from '../systems/companionPartyContract.js';
import {
  answerRelayedPartyCurrency,
  readPartyHoldings as readPartyPool,
  resolvePartyPool,
} from '../systems/companionPartyHoldings.js';
import { readPooledHoldings as readPooledHoldingsAcrossActors } from '../systems/companionPooledHoldings.js';
import { formatCurrencyAmounts as formatWorldCurrencyAmounts } from '../systems/currencyAmountFormat.js';

import { resolvePooledActor } from './companionFacade.js';

export const companionPartyFacade = {
  /** The pooled read over `actors`, its `balance` macro run only where `isGm` is `true`. */
  _partyPooledReader(isGm) {
    return (actors, request) =>
      readPooledHoldingsAcrossActors(actors, request, { ...this._pooledHoldingsSeams(), isGm });
  },

  /** The party's members as `viewer` may read them; compendium and unresolved members skipped. */
  _partyPoolFor(partyId, viewer) {
    return resolvePartyPool({
      partyId,
      viewer,
      partyStore: this.gatheringPartyStore,
      resolveActor: resolvePooledActor,
    });
  },

  /** For a GM or a player owning one member; § The Party Holdings Read. */
  async readPartyHoldings({ partyId = null, costs = null } = {}) {
    const pool = this._partyPoolFor(partyId, game.user);
    if (pool.outcome || this.ready !== true) {
      return partyHoldingsReadResult(pool.outcome ?? COMPANION_OUTCOMES.notReady);
    }
    const isGm = game.user?.isGM === true;
    const macroWorld = this.currencyConfigStore?.get?.()?.spendStrategy === 'macro';
    const relay = this.companionPartyRelay;
    return await readPartyPool(
      pool,
      { costs },
      {
        readPooled: this._partyPooledReader(isGm),
        relayCurrency: !isGm && macroWorld && relay ? (request) => relay.request(request) : null,
      }
    );
  },

  /** The elected GM's side of a relayed read, for the server-attested `sender`. */
  async _answerPartyCurrency(request, sender) {
    if (game.user?.isGM !== true || this.ready !== true) {
      return { status: 'refused', reason: COMPANION_OUTCOMES.notReady };
    }
    return await answerRelayedPartyCurrency(request, sender, {
      partyStore: this.gatheringPartyStore,
      resolveActor: resolvePooledActor,
      readPooled: this._partyPooledReader(true),
    });
  },

  /** Ungated: it formats the caller's own amounts against the world ladder and reads no actor. */
  async formatCurrencyAmounts({ amounts = null } = {}) {
    if (this.ready !== true) return currencyAmountsFormatResult(COMPANION_OUTCOMES.notReady);
    const world = this.currencyConfigStore?.get?.() ?? null;
    return formatWorldCurrencyAmounts(
      { amounts },
      { units: Array.isArray(world?.units) ? world.units : [], locale: game.i18n?.lang ?? null }
    );
  },
};
