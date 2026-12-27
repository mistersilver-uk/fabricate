/**
 * A Progressive task's award steps in the player's Gathering tab, under the `progressive-steps`
 * seeds of the `gatheringSystemMode` lab flag: Scrape Ridge Moss's three steps re-orderable at rest,
 * Bitterbark's "This can go wrong" forecast under it, at 1280px, 1064px (the narrowest width that
 * keeps three columns) and 1024px (the window's least width); after one move down, the forecast
 * moving with its step; fixed by the GM; under long component names; with the system's component
 * complications off; and blocked by a step with no DC. A discovered Progressive task in Shadow
 * Thicket, a blind place, lists no steps, and one caption says the place keeps them hidden.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const SOURCES = [
  /^src\/ui\/svelte\/apps\/gathering\//,
  PLAYER_DETAIL_HEADER,
  /^src\/ui\/svelte\/apps\/crafting\/detail\/ProgressiveStage(Row|Band)\.svelte$/,
  /^src\/utils\/(progressiveStageComplications|complicationPlan)\.js$/,
  /^src\/systems\/gatheringUnspendableSteps\.js$/,
  /^src\/ui\/svelte\/stores\/(gatheringStepOrder|playerResultOrder)/,
  /^src\/ui\/presenters\/gatheringProgressiveSteps\.js$/,
  /^src\/utils\/progressiveResultOrder\.js$/,
];
const RIDGEMOSS = 'hb-task-ridgemoss';
const STEPS = '[data-gathering-task-detail] [data-gathering-award-steps]';
const MOVED = `${STEPS} [data-progressive-stage="lab-${RIDGEMOSS}-hb-moonleaf"] [data-sortable-move="down"]`;
const NARROW = { width: 1024, height: 860 };
const BAND = `${STEPS} [data-progressive-stage="lab-${RIDGEMOSS}-hb-bitterbark"] [data-progressive-stage-complications]`;

/** One player case under a `progressive-steps` seed, Scrape Ridge Moss picked in Frostmark Ridge. */
function stepsCase({ id, label, mode, steps = [], expectSelector, position, env, taskId }) {
  return playerCase({
    id,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: mode },
    steps: [envCard(env ?? 'hb-env-ridge'), pick(taskId ?? RIDGEMOSS), ...steps],
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  stepsCase({
    id: 'player-gathering-progressive-steps',
    label: 'Player app — Gathering Progressive task’s award steps, re-orderable',
    mode: 'progressive-steps',
    expectSelector: BAND,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-1064',
    label:
      'Player app — Gathering Progressive award steps and their forecast at three columns’ least width',
    mode: 'progressive-steps',
    expectSelector: BAND,
    position: { width: 1064, height: 860 },
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-reordered',
    label: 'Player app — Gathering Progressive award steps after one move down',
    mode: 'progressive-steps',
    steps: [{ selector: MOVED }],
    expectSelector: `${STEPS} [data-progressive-stage="lab-${RIDGEMOSS}-hb-bitterbark"]:first-child [data-progressive-stage-complications]`,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-fixed',
    label: 'Player app — Gathering Progressive award steps the GM fixed',
    mode: 'progressive-steps-fixed',
    expectSelector: `${STEPS} [data-progressive-stage-fixed-note]`,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-narrow',
    label: 'Player app — Gathering Progressive award steps, at 1024px',
    mode: 'progressive-steps',
    // The steps sit below the stacked task list at this width, so the frame scrolls to them.
    steps: [{ selector: STEPS, scroll: true }],
    expectSelector: BAND,
    position: NARROW,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-long-names',
    label: 'Player app — Gathering Progressive award steps with long component names',
    mode: 'progressive-steps-long-names',
    expectSelector: `${STEPS} [data-progressive-stage-threshold]`,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-long-names-1064',
    label: 'Player app — Gathering Progressive long award-step names at three columns’ least width',
    mode: 'progressive-steps-long-names',
    expectSelector: `${STEPS} [data-progressive-stage-threshold]`,
    position: { width: 1064, height: 860 },
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-complications-off',
    label: 'Player app — Gathering Progressive award steps with component complications off',
    mode: 'progressive-steps-complications-off',
    expectSelector: `${STEPS}:not(:has([data-progressive-stage-complications]))`,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-no-dc',
    label: 'Player app — Gathering Progressive task blocked by an award step with no DC',
    mode: 'progressive-steps-no-dc',
    expectSelector: `${STEPS} [data-gathering-step-no-dc]`,
  }),
  stepsCase({
    id: 'player-gathering-progressive-steps-blind',
    label: 'Player app — Gathering discovered Progressive task in a blind place, with no steps',
    mode: 'progressive-steps-blind',
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    // No steps, and the caption that says the place keeps them hidden.
    expectSelector:
      '[data-gathering-task-detail]:not(:has([data-gathering-award-steps])) [data-gathering-award-steps-hidden]',
  }),
]);
