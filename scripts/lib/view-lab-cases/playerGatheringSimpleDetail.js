/**
 * A Simple task's inspector in the player's Gathering tab, under the `simple-detail` seeds of the
 * `gatheringSystemMode` lab flag: Tend the Slow Bloom's gathering check card and what each outcome
 * gives, with results on failure off, with a formula that cannot be read, which refuses the
 * attempt, and blocked by a tool, by stamina, by an empty node and by the weather, where the card
 * and outcomes still show. Shadow Thicket draws a discovered Simple task's inspector, and its
 * opaque tasks at each event tier, which show no check and no outcome. The narrow case draws a task
 * that needs no roll at 1024px, the window's least width, and a task whose outcomes pay currency,
 * scrolled to what it might find.
 */

import { PLAYER_DETAIL_HEADER } from './caseConstants.js';
import { playerCase } from './caseFactories.js';

const envCard = (id) => ({ selector: `.gathering-env-card[data-environment-id="${id}"]` });
const pick = (taskId) => ({
  selector: `.gathering-task-row[data-task-id="${taskId}"] .gathering-task-summary`,
});
const SOURCES = [/^src\/ui\/svelte\/apps\/gathering\//, PLAYER_DETAIL_HEADER];
const SLOWBLOOM = 'hb-task-slowbloom';
const CARD = '[data-gathering-check-card="rolls"]';

/** One player gathering case under a `gatheringSystemMode` seed, scrolled to `scrollTo` if given. */
function detailCase({
  id,
  label,
  mode,
  env = 'hb-env-ridge',
  taskId,
  expectSelector,
  position,
  scrollTo,
}) {
  return playerCase({
    id,
    label,
    smokeLabels: [],
    reaches: 'beyond',
    query: { tab: 'gathering', gatheringSystemMode: mode },
    steps: [
      envCard(env),
      ...(taskId ? [pick(taskId)] : []),
      ...(scrollTo ? [{ selector: scrollTo, scroll: true }] : []),
    ],
    expectSelector,
    ...(position && { position }),
    kinds: position ? ['player', 'gathering', 'responsive'] : ['player', 'gathering'],
    sourceMatches: SOURCES,
  });
}

const tierCase = (tier, mode, label) =>
  detailCase({
    id: `player-gathering-simple-blind-${tier}`,
    label: `Player app — Gathering blind place of Simple tasks, ${label}`,
    mode,
    env: 'hb-env-thicket',
    expectSelector: '[data-gathering-blind-attempt]',
  });

export const CASES = Object.freeze([
  detailCase({
    id: 'player-gathering-simple-detail',
    label: 'Player app — Gathering Simple task’s check and what each outcome gives',
    mode: 'simple-detail',
    taskId: SLOWBLOOM,
    expectSelector: `${CARD} [data-check-dc]`,
  }),
  detailCase({
    id: 'player-gathering-simple-failure-off',
    label: 'Player app — Gathering Simple task whose failure awards nothing',
    mode: 'simple-detail-failure-off',
    taskId: SLOWBLOOM,
    expectSelector: '[data-gathering-outcomes="rolls"] [data-outcome-empty]',
  }),
  detailCase({
    id: 'player-gathering-simple-unreadable-formula',
    label: 'Player app — Gathering Simple task whose formula cannot be read for this character',
    mode: 'simple-detail-unreadable',
    taskId: SLOWBLOOM,
    expectSelector: '[data-gathering-attempt][data-gathering-attempt-blocked="true"]',
  }),
  detailCase({
    id: 'player-gathering-simple-tool-blocked',
    label: 'Player app — Gathering Simple task blocked by a missing tool',
    mode: 'simple-detail-tool-blocked',
    taskId: SLOWBLOOM,
    expectSelector: `[data-gathering-attempt-reason] ~ ${CARD}`,
  }),
  detailCase({
    id: 'player-gathering-simple-stamina-blocked',
    label: 'Player app — Gathering Simple task blocked by stamina',
    mode: 'simple-detail-stamina-blocked',
    taskId: SLOWBLOOM,
    expectSelector: `[data-gathering-attempt-reason] ~ ${CARD}`,
  }),
  detailCase({
    id: 'player-gathering-simple-node-blocked',
    label: 'Player app — Gathering Simple task blocked by an empty node',
    mode: 'simple-detail-node-blocked',
    taskId: SLOWBLOOM,
    expectSelector: `[data-gathering-attempt-reason] ~ ${CARD}`,
  }),
  detailCase({
    id: 'player-gathering-simple-conditions-blocked',
    label: 'Player app — Gathering Simple task waiting on the weather',
    mode: 'simple-detail-conditions-blocked',
    taskId: SLOWBLOOM,
    expectSelector: `[data-gathering-attempt-reason] ~ ${CARD}`,
  }),
  detailCase({
    id: 'player-gathering-simple-blind-discovered',
    label: 'Player app — Gathering discovered Simple task in a blind place',
    mode: 'simple-detail-discovered',
    env: 'hb-env-thicket',
    taskId: 'hb-task-forage',
    expectSelector: CARD,
  }),
  tierCase('danger-only', 'simple-detail-danger-only', 'danger level only'),
  tierCase('encounter-chance', 'simple-detail-encounter-chance', 'with the event chance'),
  tierCase('full', 'simple-detail-full', 'with every event named'),
  detailCase({
    id: 'player-gathering-simple-no-roll-narrow',
    label: 'Player app — Gathering Simple task that needs no roll, at 1024px',
    mode: 'simple',
    taskId: 'hb-task-ridgemoss',
    expectSelector: '[data-gathering-check-card="no-roll"]',
    position: { width: 1024, height: 860 },
  }),
  // What each outcome yields when a set pays currency: gold on a pass, copper on a failure.
  detailCase({
    id: 'player-gathering-simple-currency',
    label: 'Player app — Gathering Simple task whose outcomes pay currency',
    mode: 'simple-currency',
    taskId: SLOWBLOOM,
    expectSelector: '[data-gathering-outcomes="rolls"] [data-outcome-yield]',
  }),
  detailCase({
    id: 'player-gathering-simple-currency-narrow',
    label: 'Player app — Gathering Simple task whose outcomes pay currency, at 1024px',
    mode: 'simple-currency',
    taskId: SLOWBLOOM,
    expectSelector: '[data-gathering-outcomes="rolls"] [data-outcome-yield]',
    // "What you might find" sits below the fold at this width, so the frame scrolls to it.
    scrollTo: '[data-gathering-outcomes="rolls"]',
    position: { width: 1024, height: 860 },
  }),
]);
