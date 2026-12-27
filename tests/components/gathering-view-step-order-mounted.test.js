/**
 * The gathering view starts a Progressive task with the order its inspector draws, after a move,
 * and starts any other task with no order at all.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...FABRICATE_APP_ROOT_HARNESS,
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-view-step-order-',
  componentPath: 'src/ui/svelte/apps/gathering/GatheringView.svelte',
});

const step = (id, threshold) => ({ id, name: id, img: '', difficulty: 2, threshold });
const progressive = {
  orderId: 'sys-1:t1',
  awardMode: 'equal',
  allowReorder: true,
  steps: [step('a', 2), step('b', 4)],
};
const task = (id, extra = {}) => ({
  id,
  name: id,
  attemptable: true,
  blockedReasons: [],
  successChance: 0.5,
  ...extra,
});
const ENVIRONMENT = {
  id: 'env-1',
  name: 'env-1',
  img: '',
  description: '',
  locked: false,
  selectionMode: 'targeted',
  revealPolicy: 'never',
  risk: 'safe',
  attemptable: true,
  discoveredTaskCount: 0,
  composedTaskCount: 2,
  biomeTags: [],
  tasks: [task('t1', { resolutionMode: 'progressive', progressive }), task('t2')],
  discoveredTasks: [],
  events: [],
};

const settle = async () => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
};

describe('GatheringView sends a Progressive task’s order with its start', () => {
  let env;
  let starts;

  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
    starts = [];
  });
  afterEach(() => {
    harness.remount();
    env.restore();
  });

  async function mountView() {
    const root = await harness.mount({
      services: {
        listGatheringForActor: () =>
          Promise.resolve({
            visible: true,
            selectedActorId: 'Actor.a',
            environments: [ENVIRONMENT],
          }),
        startGatheringAttempt: (opts) => {
          starts.push(opts);
          return Promise.resolve({ accepted: true, success: true });
        },
        getGatheringDropBreakdown: () =>
          Promise.resolve({ drops: [], awardMode: null, awardLimit: 1, eventPolicy: null }),
        getProgressiveResultOrder: () => ({}),
        setProgressiveResultOrder: () => Promise.resolve(),
      },
    });
    await settle();
    return root;
  }
  const click = async (root, selector) => {
    const control = root.querySelector(`:scope ${selector}`);
    assert.ok(Boolean(control), `${selector} is drawn`);
    control.click();
    await settle();
  };
  const attempt = (root) => click(root, '[data-gathering-task-detail] [data-gathering-attempt]');

  it('starts with the order drawn after a move', async () => {
    const root = await mountView();
    await click(root, '[data-task-id="t1"] .gathering-task-summary');
    await click(root, '[data-progressive-stage="a"] [data-sortable-move="down"]');
    await attempt(root);
    assert.equal(starts.length, 1);
    assert.deepEqual(starts[0].resultOrder, ['b', 'a']);
    assert.equal(starts[0].taskId, 't1');
  });

  it('starts another task with no order', async () => {
    const root = await mountView();
    await click(root, '[data-task-id="t2"] .gathering-task-summary');
    await attempt(root);
    assert.equal(starts.length, 1);
    assert.equal('resultOrder' in starts[0], false);
  });
});
