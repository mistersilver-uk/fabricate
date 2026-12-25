/** What a viewer may learn about a blind place's tasks; the Player Environment Listing pins it. */
import { resolveEventVisibility } from './gatheringEventVisibility.js';

/** A blind place seen by anyone but a GM, reveals ignored: the start, run and history paths read
 *  it, because a reveal never names the task a blind attempt draws. */
export function blindIgnoringReveals({ environment, viewer }) {
  return environment?.selectionMode === 'blind' && viewer?.isGM !== true;
}

/**
 * One listed task for a viewer. `opaque` is an unrevealed blind task seen by a non-GM, so a task
 * the viewer's actor discovered at the place's reveal scope is clear.
 *
 * @returns {{opaque: boolean, eventTier: string, gm: boolean}}
 */
export function blindView({ environment, viewer, revealed = false }) {
  return {
    opaque: blindIgnoringReveals({ environment, viewer }) && revealed !== true,
    eventTier: resolveEventVisibility(environment, viewer),
    gm: viewer?.isGM === true,
  };
}
