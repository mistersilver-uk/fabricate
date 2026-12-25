/**
 * The player's Gathering tab under each resolution mode's own facts, seeded by the
 * `gatheringSystemMode` lab flag: Simple's task strip with its check on and off, and the d100 failure
 * rule among the find hints, with a natural 1 and with a bar of 15. A Routed and a Progressive task
 * whose check cannot be worked out for the character refuse the attempt and name the cause. Tend the Slow Bloom takes six
 * hours, so its inspector names the wait; the narrow case draws the strips and the wait at 1024px,
 * the window's least width.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const RIDGE = { selector: '.gathering-env-card[data-environment-id="hb-env-ridge"]' };
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const SOURCES = [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER];

/** One player gathering case under a `gatheringSystemMode` seed, a task of Frostmark Ridge picked. */
function modeCase({ id, label, mode, taskId, expectSelector, position }) {
  return playerCase({
    id,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: mode },
    steps: [RIDGE, pick(taskId)],
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  modeCase({
    id: 'player-gathering-simple-check-on',
    label: 'Player app — Gathering Simple tasks that roll a pass-or-fail check',
    mode: 'simple-check-on',
    taskId: 'hb-task-slowbloom',
    expectSelector: '[data-gathering-check][data-gathering-check-rolls="true"]',
  }),
  modeCase({
    id: 'player-gathering-simple-check-off',
    label: 'Player app — Gathering Simple tasks that need no roll',
    mode: 'simple',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-check][data-gathering-check-rolls="false"]',
  }),
  modeCase({
    id: 'player-gathering-d100-natural1',
    label: 'Player app — Gathering d100 finds where a natural 1 fails the attempt',
    mode: 'd100-natural1',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-drops-hints] [data-gathering-failure-rule="natural1"]',
  }),
  modeCase({
    id: 'player-gathering-d100-threshold',
    label: 'Player app — Gathering d100 finds where a roll below 15 fails the attempt',
    mode: 'd100-threshold',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-drops-hints] [data-gathering-failure-rule="threshold"]',
  }),
  modeCase({
    id: 'player-gathering-routed-unreadable-formula',
    label: 'Player app — Gathering Routed task whose check cannot be worked out',
    mode: 'routed-unreadable',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-attempt][data-gathering-attempt-blocked="true"]',
  }),
  modeCase({
    id: 'player-gathering-progressive-unreadable-formula',
    label: 'Player app — Gathering Progressive task whose check cannot be worked out',
    mode: 'progressive-unreadable',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-attempt][data-gathering-attempt-blocked="true"]',
  }),
  modeCase({
    id: 'player-gathering-modes-narrow',
    label: 'Player app — Gathering Simple task strips and a timed task’s wait, at 1024px',
    mode: 'simple-check-on',
    taskId: 'hb-task-slowbloom',
    expectSelector: '[data-gathering-economy-summary] [data-gathering-duration]',
    position: { width: 1024, height: 860 },
  }),
]);
