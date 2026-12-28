/**
 * The gathering result card's states. The Attempt click runs a real gathering attempt, and its card
 * is posted from one of the Journal's persisted seam records instead, read as the engine holds it in
 * memory, so each state draws one verdict, cause and haul whatever the dice roll.
 */
import { GatheringEngine } from '../../src/systems/GatheringEngine.js';

import { GATHERING_FACT_RUNS } from './world/labGatheringFacts.js';

const SYSTEM_ID = 'lab-smithing';

/** Each `rollPromptState` to its record and the hidden-place flags its card is posted under. */
export const GATHERING_CHAT_STATES = Object.freeze({
  'gathering-chat-failed-reason': { record: 'usedUp' },
  'gathering-chat-routed': { record: 'routed', node: { remaining: 3, authoritative: true } },
  'gathering-chat-steps': { record: 'steps', node: { remaining: 2, authoritative: true } },
  'gathering-chat-nothing-brought-back': { record: 'eventFailed' },
  'gathering-chat-blind': { record: 'usedUp', hidden: { opaqueBlind: true, identityHidden: true } },
  // A Simple success that found nothing, which states it on today's empty line.
  'gathering-chat-nothing-found': { record: 'routed', foundNothing: true },
  // A Progressive attempt an event failed after its total reached a step: the reason, then the
  // steps it reached, in the card's own ink.
  'gathering-chat-failed-progressive': { record: 'steps', failedByEvent: true },
});

/** The Progressive record failed by an event the place's rule fails on, its award not voided. */
function failedByEvent(run) {
  const rockfall = { id: 'chat-event-rockfall', name: 'Rockfall' };
  return {
    ...run,
    status: 'failed',
    createdResults: [],
    checkResult: { ...run.checkResult, events: [rockfall], eventPolicy: 'failureWithEvent' },
  };
}

/** The Routed record read as a Simple success that brought nothing back. */
function foundNothing(run) {
  const { outcome: _outcome, ...checkResult } = run.checkResult;
  return { ...run, checkResult, resolutionSnapshot: { kind: 'check', mode: 'simple' } };
}

/** The stamina the engine merges onto the run in memory: the economy receipt and any refund. */
function memoryStamina(run) {
  const effects = run.executionJournal?.effects ?? [];
  const receipt = effects.find((effect) => effect.kind === 'commitGatheringEconomy')?.receipt;
  const refund = effects.find((effect) => effect.kind === 'refundGatheringStamina')?.receipt;
  return { ...receipt?.stamina, ...refund };
}

/** The attempt's card fields, from the state's record, for the attempt's own actor and task. */
function postedAttempt(spec, attempt) {
  const context = {
    actorUuid: attempt.actor?.uuid ?? 'Actor.lab',
    userId: 'lab-user',
    now: 10 * 3600,
    hour: 3600,
  };
  const recorded = GATHERING_FACT_RUNS[spec.record](context, attempt.task);
  const shaped = spec.failedByEvent ? failedByEvent(recorded) : recorded;
  const stored = spec.foundNothing ? foundNothing(shaped) : shaped;
  const run = {
    ...stored,
    economyEvidence: {
      ...stored.economyEvidence,
      stamina: memoryStamina(stored),
      ...(spec.node && { node: spec.node }),
    },
  };
  return {
    ...attempt,
    status: run.status,
    run,
    createdResults: spec.foundNothing || spec.failedByEvent ? [] : run.createdResults,
    usedTools: run.executionJournal.effects.find((e) => e.kind === 'applyGatheringTools')?.receipt,
    checkResult: run.checkResult,
    complications: [],
    identityHidden: false,
    opaqueBlind: false,
    startedBlind: false,
    ...spec.hidden,
  };
}

/** Turn the system's chat output on and post the state's card in place of the attempt's own. */
export async function seedGatheringChat(world, state) {
  const spec = GATHERING_CHAT_STATES[state];
  if (!spec) return;
  const manager = world.fabricate.craftingSystemManager;
  const system = manager.getSystem(SYSTEM_ID);
  await manager.updateSystem(SYSTEM_ID, { features: { ...system.features, chatOutput: true } });
  const post = GatheringEngine.prototype._postGatheringChatMessage;
  GatheringEngine.prototype._postGatheringChatMessage = function postState(attempt) {
    return post.call(this, postedAttempt(spec, attempt));
  };
}
