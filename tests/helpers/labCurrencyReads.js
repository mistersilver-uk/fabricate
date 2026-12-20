/**
 * The lab world's currency reads, built by the facade's own `journalCurrencyReads` over the world's
 * currency config and the actor-property spender the lab's ladder spends through.
 */
import { journalCurrencyReads } from '../../src/bootstrap/journalFacade.js';
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';

/** `RunJournalBuilder` currency dependencies for a lab `content` world and its `getSystem`. */
export function labCurrencyReads(content, getSystem) {
  const seams = {
    getCraftingSystemManager: () => ({ getSystem }),
    getCurrencyConfig: () => content.currencyConfig,
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  return journalCurrencyReads(() => seams);
}
