/**
 * The gathering task's Resource node card on Smithing's Prospect the Seam, one per state: no pool
 * and the Add node pool button, a pool just added from the defaults, each respawn rule as stored,
 * dice that cannot be rolled, a stored interval of 0, and resource nodes off with and without a
 * pool kept.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { chooseSelectOption, managerCase } from './caseFactories.js';

const SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  GATHERING_TASK_EDITOR_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/gatheringTaskSelectOptions\.js$/,
  /^src\/systems\/gatheringNodeConfig\.js$/,
]);

const OPEN_PROSPECT_TASK = Object.freeze([
  'Gathering',
  { selector: '#manager-gathering-nav-tasks' },
  {
    selector:
      '[data-gathering-task-id="sm-task-prospect"] .fabricate-icon-button[aria-label^="Edit"]',
  },
]);
const CARD = '.fabricate-manager [data-gathering-task-nodes]';
const HINT = (state) => `.fabricate-manager [data-gathering-task-nodes-hint="${state}"]`;

function nodeCase({ id, label, flag, expectSelector, end = [], ...rest }) {
  return managerCase({
    id,
    label: `Manager — Gathering task resource node card: ${label}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-smithing', gatheringSystemMode: flag },
    steps: [...OPEN_PROSPECT_TASK, ...end],
    expectView: 'gathering-task-edit',
    expectSelector,
    kinds: ['manager', 'environments'],
    sourceMatches: SOURCES,
    ...rest,
  });
}

const scrollTo = (selector) => ({ selector, scroll: true });

export const CASES = Object.freeze([
  nodeCase({
    id: 'manager-gathering-task-nodes-no-pool',
    label: 'no pool, Add node pool',
    flag: 'nodes-no-pool',
    end: [scrollTo('[data-gathering-task-nodes-hint]')],
    expectSelector: `${HINT('no-pool')} [data-gathering-task-node-add]`,
    expectCenterHit: '[data-gathering-task-node-add]',
  }),
  // The defaults hold five nodes refilled every 12 hours, so the added pool shows them.
  nodeCase({
    id: 'manager-gathering-task-nodes-added',
    label: 'pool added from the defaults',
    flag: 'nodes-no-pool',
    end: [{ selector: '[data-gathering-task-node-add]' }, scrollTo('[data-gathering-task-nodes]')],
    expectSelector: `${CARD} [data-gathering-task-node-gain-mode]`,
    expectNoHorizontalOverflow: '[data-gathering-task-nodes]',
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-fixed',
    label: 'adds a fixed number',
    flag: 'nodes-fixed',
    end: [scrollTo('[data-gathering-task-nodes]')],
    expectSelector: `${CARD} [data-gathering-task-node-gain-amount]`,
    expectContained: [
      '[data-gathering-task-node-count]',
      '[data-gathering-task-node-interval]',
      '[data-gathering-task-node-gain-amount]',
    ].map((target) => ({ container: '[data-gathering-task-nodes]', target })),
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-refill',
    label: 'refills to full',
    flag: 'nodes-refill',
    end: [scrollTo('[data-gathering-task-nodes]')],
    expectSelector: `${CARD} [data-gathering-task-node-note="overTime"]`,
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-dice-invalid',
    label: 'dice that cannot be rolled',
    flag: 'nodes-dice-invalid',
    end: [scrollTo('[data-gathering-task-nodes]')],
    expectSelector: `${CARD} [data-gathering-task-node-amount][aria-invalid="true"]`,
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-interval-zero',
    label: 'a stored interval of 0',
    flag: 'nodes-interval-zero',
    end: [scrollTo('[data-gathering-task-nodes]')],
    expectSelector: `${CARD} [data-gathering-task-node-interval]`,
  }),
  // Manual restock and Never are chosen in the Respawn list, as a GM does: the lab's boot migration
  // reads a seeded never-regenerating pool as manual. Both hide Every and Each interval.
  ...[
    ['manual', 'Manual restock'],
    ['never', 'Never'],
  ].map(([state, label]) => {
    const policy = state === 'never' ? 'nonRegenerating' : state;
    return nodeCase({
      id: `manager-gathering-task-nodes-${state}`,
      label: `${label} chosen`,
      flag: 'nodes-fixed',
      end: [
        ...chooseSelectOption('[data-gathering-task-node-respawn]', policy),
        scrollTo('[data-gathering-task-nodes]'),
      ],
      expectSelector: `${CARD}:not(:has([data-gathering-task-node-interval])) [data-gathering-task-node-note="${policy}"]`,
    });
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-off',
    label: 'resource nodes off',
    flag: 'nodes-off',
    end: [scrollTo('[data-gathering-task-nodes-hint]')],
    expectSelector: `${HINT('off')}:not(:has([data-gathering-task-node-add]))`,
  }),
  nodeCase({
    id: 'manager-gathering-task-nodes-off-kept',
    label: 'resource nodes off, pool kept',
    flag: 'nodes-off-kept',
    end: [scrollTo('[data-gathering-task-nodes-hint]')],
    expectSelector: `${HINT('off-kept')}:not(:has([data-gathering-task-node-count]))`,
  }),
]);
