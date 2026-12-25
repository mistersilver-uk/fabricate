/**
 * The gathering task's Resource node card on Smithing's Prospect the Seam, one per state: no pool
 * and the Add node pool button, a pool just added from the defaults, each respawn rule as stored,
 * dice that cannot be rolled, a stored interval of 0, and resource nodes off with and without a
 * pool kept. Then the Economy tab's Resource nodes card on Herbalism, one per state: the two
 * switches, the defaults under each respawn rule, a refused write, the 1000x720 window, and its
 * strip with no pool, a pool needing a restock and one gone for good.
 */

import { GATHERING_ROUTE_MODEL_PATTERN, GATHERING_TASK_EDITOR_PATTERN } from './caseConstants.js';
import { chooseSelectOption, gatheringTab, managerCase } from './caseFactories.js';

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

const ECONOMY_SOURCES = Object.freeze([
  GATHERING_ROUTE_MODEL_PATTERN,
  /^src\/ui\/svelte\/apps\/manager\/gathering-settings\/(?:GatheringNodeEconomyCard\.svelte|nodeEconomyCopy\.js|GatheringSettingsView\.svelte)$/,
  /^src\/ui\/svelte\/apps\/manager\/GatheringEconomyView\.svelte$/,
  /^src\/ui\/svelte\/apps\/manager\/gathering-task\/NodePoolFields\.svelte$/,
]);
const ECONOMY_CARD = '.fabricate-manager [data-economy-nodes-card]';
const DEFAULTS = `${ECONOMY_CARD} [data-economy-node-defaults]`;
const STRIP = (lines) => `${ECONOMY_CARD} [data-economy-node-strip="${lines}"]`;

function economyCase({ id, label, flag, end = [], query = {}, ...rest }) {
  return managerCase({
    id,
    label: `Manager — Gathering settings economy tab: ${label}`,
    reaches: 'beyond',
    smokeLabels: [],
    query: { system: 'lab-herbalism', gatheringSystemMode: flag, ...query },
    steps: [...gatheringTab('economy'), ...end],
    expectView: 'environments',
    kinds: ['manager', 'environments'],
    sourceMatches: ECONOMY_SOURCES,
    ...rest,
  });
}

const toCard = [scrollTo('[data-economy-nodes-card]')];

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
  economyCase({
    id: 'manager-gathering-economy-nodes-off',
    label: 'resource nodes off, the defaults kept',
    flag: 'economy-nodes-off',
    end: toCard,
    expectSelector: `${ECONOMY_CARD}:not(:has([data-economy-node-defaults])) [data-economy-nodes-off]`,
  }),
  economyCase({
    id: 'manager-gathering-economy-nodes-on',
    label: 'resource nodes on, stamina off, a fixed number every 3 days',
    flag: 'economy-nodes-on',
    end: toCard,
    expectSelector: `${DEFAULTS} [data-gathering-task-node-gain-amount]`,
    expectContained: [
      '[data-gathering-task-node-count]',
      '[data-gathering-task-node-interval]',
      '[data-gathering-task-node-gain-amount]',
    ].map((target) => ({ container: '[data-economy-nodes-card]', target })),
  }),
  economyCase({
    id: 'manager-gathering-economy-both-on',
    label: 'stamina and resource nodes both on, a pool gone for good',
    flag: 'd100-economy',
    end: toCard,
    expectSelector: STRIP('pools gone'),
  }),
  ...[
    ['refill', 'refills to full every week', '[data-gathering-task-node-gain-mode]'],
    ['dice', 'dice', '[data-gathering-task-node-amount]'],
    [
      'dice-invalid',
      'dice that cannot be rolled',
      '[data-gathering-task-node-amount][aria-invalid="true"]',
    ],
    [
      'dice-data',
      'dice reading character data',
      '[data-gathering-task-node-amount][aria-invalid="true"]',
    ],
    ['chance', 'a stored Chance', '[data-gathering-task-node-chance]'],
    ['singular', 'one node, regaining one a day', '[data-gathering-task-node-gain-amount]'],
  ].map(([state, label, target]) =>
    economyCase({
      id: `manager-gathering-economy-${state}`,
      label,
      flag: `economy-${state}`,
      end: toCard,
      expectSelector: `${DEFAULTS} ${target}`,
    })
  ),
  // Manual restock and Never are chosen, as a GM does; both hide Every and Each interval.
  ...[
    ['manual', 'manual'],
    ['never', 'nonRegenerating'],
  ].map(([state, policy]) =>
    economyCase({
      id: `manager-gathering-economy-${state}`,
      label: `${state === 'never' ? 'Never' : 'Manual restock'} chosen`,
      flag: 'economy-nodes-on',
      end: [...chooseSelectOption('[data-gathering-task-node-respawn]', policy), ...toCard],
      expectSelector: `${DEFAULTS}:not(:has([data-gathering-task-node-interval])) [data-economy-node-summary]`,
    })
  ),
  economyCase({
    id: 'manager-gathering-economy-refused',
    label: 'a refused write puts the stored count back',
    flag: 'economy-nodes-on',
    query: { saveFails: '1' },
    end: [{ selector: `${DEFAULTS} [data-stepper-increment]` }, ...toCard],
    expectSelector: `${ECONOMY_CARD} [data-economy-nodes-announcement]:not(:empty)`,
  }),
  economyCase({
    id: 'manager-gathering-economy-narrow',
    label: 'the 1000x720 window',
    flag: 'economy-nodes-on',
    position: Object.freeze({ width: 1000, height: 720 }),
    end: toCard,
    expectSelector: `${DEFAULTS} [data-gathering-task-node-gain-amount]`,
    expectNoHorizontalOverflow: '[data-economy-nodes-card]',
  }),
  economyCase({
    id: 'manager-gathering-economy-no-pools',
    label: 'no task has a node pool yet',
    flag: 'economy-no-pools',
    end: [scrollTo('[data-economy-node-strip]')],
    expectSelector: STRIP('none'),
  }),
  economyCase({
    id: 'manager-gathering-economy-restock',
    label: 'a pool empty in the grove, waiting for a restock',
    flag: 'economy-restock',
    end: [scrollTo('[data-economy-node-strip]')],
    expectSelector: STRIP('pools restock'),
  }),
]);
