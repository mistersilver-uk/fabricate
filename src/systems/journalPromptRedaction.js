/**
 * The generic prompt an initiator gets when they may not see a check's subject: the decisions it
 * offers stay, and its name, image, formula, target and modifiers stay on the GM.
 */
import { publicAdvantageOffer } from './checkAdvantage.js';

/** A count check's wording keys; its pool, threshold, die, faces and required count stay out. */
function countPromptWording(prompt) {
  if (prompt?.product !== 'count') return {};
  return {
    product: 'count',
    direction: prompt.direction === 'under' ? 'under' : 'over',
    comparison: prompt.comparison === 'exceed' ? 'exceed' : 'meet',
    modifierDestination: prompt.modifierDestination === 'threshold' ? 'threshold' : 'pool',
  };
}

/** `descriptor` with its public prompt reduced to the generic one. */
export function redactedCheckDescriptor(descriptor) {
  const prompt = descriptor?.publicPrompt;
  return {
    ...descriptor,
    publicPrompt: {
      allowsSituationalModifier: prompt?.allowsSituationalModifier === true,
      allowAdvantage: prompt?.allowAdvantage === true,
      advantageOffer: publicAdvantageOffer(prompt?.advantageOffer),
      offerSituationalBonus: prompt?.offerSituationalBonus !== false,
      ...countPromptWording(prompt),
    },
  };
}
