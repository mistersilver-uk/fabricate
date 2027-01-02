import { localize } from '../../util/foundryBridge.js';
import { formatTimeRequirementCompact } from '../../util/localizedRecipeDuration.js';

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;

/**
 * A recipe's time to make as a card reads it, or `''` when the summary does not know it. Nothing
 * takes no time, and reads Instantaneous.
 */
export function recipeCardTime(durationMinutes) {
  if (typeof durationMinutes !== 'number' || !(durationMinutes >= 0)) return '';
  if (durationMinutes === 0) return localize('FABRICATE.App.Crafting.Detail.Instantaneous');
  const whole = Math.round(durationMinutes);
  return formatTimeRequirementCompact({
    days: Math.floor(whole / MINUTES_PER_DAY),
    hours: Math.floor((whole % MINUTES_PER_DAY) / MINUTES_PER_HOUR),
    minutes: whole % MINUTES_PER_HOUR,
  });
}
