/**
 * The gathering view starts a Progressive task with the order its inspector draws, after a move,
 * and starts any other task with no order at all. What the start names is read at the press: a
 * second press while the order's write is pending starts nothing more, and a player who moves to
 * another task or actor before the write lands starts nothing, as salvage does.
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

  /** A write the test lands by hand, so the press, the write and the start can be told apart. */
  function heldWrite() {
    const held = { writes: [] };
    held.write = (key, ids) =>
      new Promise((resolve) => {
        held.writes.push({ key, ids: [...ids], land: resolve });
      });
    held.landAll = async () => {
      for (const write of held.writes) write.land();
      await settle();
    };
    return held;
  }

  async function mountView({ write = () => Promise.resolve(), actorBar = undefined } = {}) {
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
        setProgressiveResultOrder: write,
        ...(actorBar && { actorBar }),
      },
    });
    await settle();
    return root;
  }
  /** The shared actor bar, as far as the view reads it; its selection is changed by hand. */
  const actorBarOn = (selectedActorId) => ({
    selectedActorId,
    selectedActor: { id: selectedActorId, name: selectedActorId },
    selectableActors: [],
    selectActor() {},
    setConditionVisibility() {},
    setGatheringConsumes() {},
    setRealmContext() {},
    setStaminaPool() {},
  });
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

  /** Mount, pick the Progressive task, move a step, and press Attempt with its write held open. */
  async function pressedWithWriteHeld(actorBar) {
    const held = heldWrite();
    const root = await mountView({ write: held.write, actorBar });
    await click(root, '[data-task-id="t1"] .gathering-task-summary');
    await click(root, '[data-progressive-stage="a"] [data-sortable-move="down"]');
    await attempt(root);
    assert.equal(held.writes.length, 1, 'the order is being written');
    assert.equal(starts.length, 0, 'nothing starts before the write lands');
    return { root, held };
  }

  it('starts the pressed task once, however often Attempt is pressed while the write lands', async () => {
    const { root, held } = await pressedWithWriteHeld(undefined);
    await attempt(root);
    await held.landAll();
    assert.equal(starts.length, 1, 'one start');
    assert.deepEqual([starts[0].taskId, starts[0].resultOrder], ['t1', ['b', 'a']]);
  });

  it('sends the order drawn at the press, even after a move while the write lands', async () => {
    const { root, held } = await pressedWithWriteHeld(undefined);
    await click(root, '[data-progressive-stage="a"] [data-sortable-move="up"]');
    await held.landAll();
    assert.equal(starts.length, 1);
    assert.deepEqual(starts[0].resultOrder, ['b', 'a'], 'the order the player pressed Attempt on');
  });

  it('starts nothing when the player picks another task before the write lands', async () => {
    const { root, held } = await pressedWithWriteHeld(undefined);
    await click(root, '[data-task-id="t2"] .gathering-task-summary');
    await held.landAll();
    assert.equal(starts.length, 0, 'neither task starts');
  });

  it('starts nothing when the player picks another actor before the write lands', async () => {
    const actorBar = actorBarOn('Actor.a');
    const { held } = await pressedWithWriteHeld(actorBar);
    actorBar.selectedActorId = 'Actor.b';
    await held.landAll();
    assert.equal(starts.length, 0, 'no start for either actor');
  });

  it('starts the pressed actor’s attempt when nothing moved', async () => {
    const actorBar = actorBarOn('Actor.a');
    const { held } = await pressedWithWriteHeld(actorBar);
    await held.landAll();
    assert.equal(starts.length, 1);
    assert.equal(starts[0].rememberedActorId, 'Actor.a');
  });

  it('starts another task with no order', async () => {
    const root = await mountView();
    await click(root, '[data-task-id="t2"] .gathering-task-summary');
    await attempt(root);
    assert.equal(starts.length, 1);
    assert.equal('resultOrder' in starts[0], false);
  });
});
