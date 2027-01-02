/**
 * The operations check's scenarios, in run order. Each descriptor has an `id` and an async
 * `run(ctx)` answering `{ failures, witness, observations, declaredErrors }`; scripts/README.md
 * documents `ctx`.
 */

import { relayTwoGms, twoTabsOneClaim } from './scenarios/claimAndRelay.mjs';
import {
  consumerHandlerAfterReadyScenario,
  consumerHandlerAtReadyScenario,
} from './scenarios/consumerHandler.mjs';
import { groupCheckScenario } from './scenarios/groupCheck.mjs';
import {
  groupCraftCutOffScenario,
  groupFinishInterruptedScenario,
} from './scenarios/groupCheckInterrupted.mjs';
import {
  handoffDroppedWriteScenario,
  lateWriteAfterHandoverScenario,
  lateWriteAfterReleaseScenario,
} from './scenarios/handover.mjs';
import {
  lostAcknowledgementAloneScenario,
  lostAcknowledgementScenario,
} from './scenarios/interruptions.mjs';

export const SCENARIOS = Object.freeze([
  twoTabsOneClaim,
  relayTwoGms,
  handoffDroppedWriteScenario,
  lateWriteAfterHandoverScenario,
  lateWriteAfterReleaseScenario,
  lostAcknowledgementScenario,
  lostAcknowledgementAloneScenario,
  consumerHandlerAfterReadyScenario,
  consumerHandlerAtReadyScenario,
  groupCheckScenario,
  groupFinishInterruptedScenario,
  groupCraftCutOffScenario,
]);

export const SCENARIO_IDS = Object.freeze(SCENARIOS.map((scenario) => scenario.id));

/** The scenarios a run walks: all of them, or only those `--only` names. */
export function selectScenarios(only) {
  return only ? SCENARIOS.filter((scenario) => only.includes(scenario.id)) : [...SCENARIOS];
}
