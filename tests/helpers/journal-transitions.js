/** An intercepted journal write carries one transition or an ordered batch of them. */
export const journalSteps = (transition) =>
  (Array.isArray(transition) ? transition : [transition]).filter(Boolean);

/** Whether the write includes a step of `type`, for `effectId` when one is named. */
export const hasJournalStep = (transition, type, effectId) =>
  journalSteps(transition).some(
    (step) => step.type === type && (effectId === undefined || step.effectId === effectId)
  );
