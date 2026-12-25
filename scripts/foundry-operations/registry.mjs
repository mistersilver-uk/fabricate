/**
 * The operations check's scenarios, in run order. Each descriptor has an `id` and an async
 * `run(ctx)` answering `{ failures, witness, observations, declaredErrors }`; scripts/README.md
 * documents `ctx`.
 */

import { relayTwoGms, twoTabsOneClaim } from './scenarios/claimAndRelay.mjs';

export const SCENARIOS = Object.freeze([twoTabsOneClaim, relayTwoGms]);

export const SCENARIO_IDS = Object.freeze(SCENARIOS.map((scenario) => scenario.id));

/** The scenarios a run walks: all of them, or only those `--only` names. */
export function selectScenarios(only) {
  return only ? SCENARIOS.filter((scenario) => only.includes(scenario.id)) : [...SCENARIOS];
}
