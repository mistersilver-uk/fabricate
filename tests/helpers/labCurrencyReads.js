/**
 * The lab world's currency reads, wired as `journalFacade` wires them for the Journal: the per-option
 * probe, the joint purse predicate and the balance, over the world's own currency config and the
 * actor-property spender the lab's ladder spends through.
 */
import { ActorPropertyCoinSpender } from '../../src/systems/CoinSpenders.js';
import {
  buildCurrencyAffordProbe,
  buildCurrencySpendsAffordProbe,
} from '../../src/systems/currencyAffordance.js';
import { buildCurrencyBalanceProbe } from '../../src/systems/currencyBalanceProbe.js';

/** `RunJournalBuilder` currency dependencies for a lab `content` world and its `getSystem`. */
export function labCurrencyReads(content, getSystem) {
  const seams = {
    getCraftingSystemManager: () => ({ getSystem }),
    getCurrencyConfig: () => content.currencyConfig,
    actorPropertyCoinSpender: new ActorPropertyCoinSpender(),
  };
  return {
    affordCurrency: ({ actor, recipe, match }) =>
      buildCurrencyAffordProbe(actor, recipe, seams)(match),
    currencySpendsProbe: ({ actor, recipe }) =>
      buildCurrencySpendsAffordProbe(actor, recipe, seams),
    currencyBalance: ({ actor, recipe }) => buildCurrencyBalanceProbe(actor, recipe, seams),
  };
}
