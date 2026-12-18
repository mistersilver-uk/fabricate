/**
 * A crafting actor's currency balance read in one unit, for the Choose one band's currency tile.
 * Synchronous spenders only: a macro spender reads asynchronously, so its balance is unknown here.
 */
import { resolveCurrencyContext } from './currencyAffordance.js';

/** `{ balanceIn(unitId), worth(unitId) }`; `balanceIn` answers null whenever no balance is readable. */
export function buildCurrencyBalanceProbe(craftingActor, recipe, seams = {}) {
  const context = resolveCurrencyContext(recipe, seams);
  const units = context.profile?.units ?? [];
  const worth = (unitId) => Number(context.profile?.metadata?.get(unitId)?.baseValue) || 0;
  const readable =
    Boolean(craftingActor) &&
    context.enabled === true &&
    !context.error &&
    !context.spenderUnavailableReason &&
    context.config?.spendStrategy !== 'macro' &&
    typeof context.spender?.readCoins === 'function';
  return {
    worth,
    balanceIn(unitId) {
      const unit = units.find((entry) => entry.id === unitId);
      if (!readable || !unit || worth(unitId) <= 0) return null;
      const coins = context.spender.readCoins(craftingActor, {
        profile: context.profile,
        unit,
        units,
      });
      if (!coins || coins.valid === false) return null;
      return Math.floor(Number(coins.copperValue) / worth(unitId));
    },
  };
}
