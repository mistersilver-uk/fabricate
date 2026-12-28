/**
 * What a player reads of a task's biome check terms (#3874), under the `biome-terms-*` seeds of
 * the `gatheringSystemMode` lab flag. Frostmark Ridge carries Mountain, Forest and Coast, and Tend
 * the Slow Bloom's inspector draws a line per biome under its check card: Mountain a bonus, Forest
 * a penalty and Coast varies, with no expression and a card formula that leaves them out. Simple
 * at 1280, 1064 and 1024, Routed relative, where the DC shift counts too, and Shadow Thicket, a
 * blind place: Forage for Herbs discovered draws its Forest line, at 1280 and 1024, and
 * undiscovered, the opaque attempt draws none.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  /^src\/ui\/svelte\/apps\/gathering\/GatheringTaskDetail\.svelte$/,
  /^src\/ui\/svelte\/util\/biomeTermFacts\.js$/,
  /^src\/ui\/presenters\/gatheringTaskProjection\.js$/,
  PLAYER_DETAIL_HEADER,
]);
const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const LINES = '[data-gathering-biome-terms]';
const THREE =
  `${LINES}:has([data-gathering-biome-effect="helps"][data-gathering-biome-term="mountain"])` +
  ':has([data-gathering-biome-effect="hinders"][data-gathering-biome-term="forest"])' +
  ' [data-gathering-biome-effect="varies"][data-gathering-biome-term="coast"]';

/** One player gathering frame under `mode`, the task picked if given, at `width` if given. */
function factsCase({ id, label, mode, env = 'hb-env-ridge', taskId, expectSelector, width }) {
  return playerCase({
    id,
    label: `Player app — Gathering biome lines: ${label}`,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: mode },
    steps: [
      envCard(env),
      ...(taskId ? [pick(taskId)] : []),
      ...(taskId ? [{ selector: LINES, scroll: true }] : []),
    ],
    expectSelector,
    ...(width && { position: { width, height: 860 } }),
    kinds: width ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

export const CASES = Object.freeze([
  factsCase({
    id: 'player-gathering-biome-terms-simple',
    label: 'Simple, a bonus, a penalty and one that varies',
    mode: 'biome-terms-simple',
    taskId: 'hb-task-slowbloom',
    expectSelector: THREE,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-simple-1064',
    label: 'Simple at 1064px',
    mode: 'biome-terms-simple',
    taskId: 'hb-task-slowbloom',
    expectSelector: THREE,
    width: 1064,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-simple-1024',
    label: 'Simple at 1024px, the window’s least width',
    mode: 'biome-terms-simple',
    taskId: 'hb-task-slowbloom',
    expectSelector: THREE,
    width: 1024,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-routed',
    label: 'Routed relative, the DC shift read with each Roll',
    mode: 'biome-terms-routed',
    taskId: 'hb-task-slowbloom',
    expectSelector: THREE,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-discovered',
    label: 'a discovered task in a blind place',
    mode: 'biome-terms-discovered',
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    expectSelector: `${LINES} [data-gathering-biome-effect="helps"][data-gathering-biome-term="forest"]`,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-discovered-1024',
    label: 'a discovered task in a blind place, at 1024px',
    mode: 'biome-terms-discovered',
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    expectSelector: `${LINES} [data-gathering-biome-term="forest"]`,
    width: 1024,
  }),
  factsCase({
    id: 'player-gathering-biome-terms-opaque',
    label: 'the opaque attempt in a blind place, with no biome line',
    mode: 'biome-terms-opaque',
    env: 'hb-env-thicket',
    expectSelector: `.fabricate-app:not(:has(${LINES})) [data-gathering-blind-attempt]`,
  }),
]);
