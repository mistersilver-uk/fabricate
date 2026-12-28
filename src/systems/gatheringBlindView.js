/** What a viewer may learn about a blind place's tasks; the Player Environment Listing pins it. */
import { isBlindWaitingTaskId } from './gatheringEngineInternals.js';
import { resolveEventVisibility, visibleEvents } from './gatheringEventVisibility.js';

/** A blind place seen by anyone but a GM, reveals ignored, as a blind draw names no task. */
export function blindIgnoringReveals({ environment, viewer }) {
  return environment?.selectionMode === 'blind' && viewer?.isGM !== true;
}

/**
 * Whether a run's record keeps its task secret: a blind place seen by a non-GM, or a run that
 * started blind, which stays blind whoever finishes it and however its place has changed since.
 */
export function keepsRunBlind({ environment, viewer, waitingRun = null }) {
  return blindIgnoringReveals({ environment, viewer }) || isBlindWaitingTaskId(waitingRun?.taskId);
}

/** One listed task for a viewer: `opaque` is an unrevealed blind task seen by a non-GM. */
export function blindView({ environment, viewer, revealed = false }) {
  return {
    opaque: blindIgnoringReveals({ environment, viewer }) && revealed !== true,
    eventTier: resolveEventVisibility(environment, viewer),
    gm: viewer?.isGM === true,
  };
}

/** A task's events: none to a non-GM listing of a blind place; one placeholder each in evidence. */
export function blindListingEvents({ environment, viewer, view, opaqueBlind }) {
  if (view) {
    const blind = !view.gm && environment?.selectionMode === 'blind';
    return blind ? [] : visibleEvents(environment, viewer);
  }
  if (!opaqueBlind) return visibleEvents(environment, viewer);
  return (Array.isArray(environment?.events) ? environment.events : []).map(() => ({
    matched: true,
  }));
}
