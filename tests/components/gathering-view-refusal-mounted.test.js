/**
 * The gathering view keeps a GM's refusal of a misconfigured task for its task inspector, per
 * window, for the actor, environment and task it was refused on. It drops the refusal when the
 * listing no longer matches that selection, when the configuration changes, and when the task is
 * attempted again, and it never keeps a result that returns after its selection was left.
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
  tmpPrefix: 'fabricate-gathering-view-refusal-',
  componentPath: 'src/ui/svelte/apps/gathering/GatheringView.svelte',
});

const task = (id) => ({ id, name: id, attemptable: true, blockedReasons: [], successChance: 0.5 });
const environment = (id, tasks) => ({
  id,
  name: id,
  img: '',
  description: '',
  locked: false,
  selectionMode: 'targeted',
  revealPolicy: 'never',
  risk: 'safe',
  attemptable: true,
  discoveredTaskCount: 0,
  composedTaskCount: tasks.length,
  biomeTags: [],
  tasks: tasks.map(task),
  discoveredTasks: [],
  events: [],
});
const ENVIRONMENTS = [environment('env-1', ['t1', 't2']), environment('env-2', ['t3'])];
const refusal = (taskId) => ({
  accepted: false,
  blockedReasons: [
    {
      code: 'TASK_MISCONFIGURED',
      data: { taskId, errors: ['Gathering task requires at least one result group'] },
    },
  ],
});

const settle = async () => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
};

describe('GatheringView keeps a GM refusal for its own selection', () => {
  let env;
  let world;

  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: true };
    world = { actorId: 'Actor.a', attempt: (opts) => Promise.resolve(refusal(opts.taskId)) };
  });
  afterEach(() => {
    harness.remount();
    env.restore();
  });

  const services = () => ({
    listGatheringForActor: () =>
      Promise.resolve({
        visible: true,
        selectedActorId: world.actorId,
        environments: ENVIRONMENTS,
      }),
    startGatheringAttempt: (opts) => world.attempt(opts),
    getGatheringDropBreakdown: () =>
      Promise.resolve({ drops: [], awardMode: null, awardLimit: 1, eventPolicy: null }),
  });

  async function mountView() {
    const root = await harness.mount({ services: services() });
    await settle();
    return root;
  }
  const kept = (root) =>
    root.querySelector(':scope [data-gathering-task-detail] [data-gathering-misconfiguration]');
  const click = async (root, selector) => {
    const control = root.querySelector(`:scope ${selector}`);
    assert.ok(control, `${selector} is drawn`);
    control.click();
    await settle();
  };
  const attempt = (root) => click(root, '[data-gathering-task-detail] [data-gathering-attempt]');
  const pickTask = (root, id) => click(root, `[data-task-id="${id}"] .gathering-task-summary`);
  const pickEnvironment = (root, id) => click(root, `button[data-environment-id="${id}"]`);
  const call = (name) => env.hooks.fire(name, {});

  /** Mount, refuse the first task as a GM, and see the refusal kept. */
  async function refused() {
    const root = await mountView();
    await attempt(root);
    assert.ok(Boolean(kept(root)), 'the refusal survives its own listing reload');
    return root;
  }

  it('keeps nothing for a player', async () => {
    globalThis.game.user = { isGM: false };
    const root = await mountView();
    await attempt(root);
    assert.equal(Boolean(kept(root)), false);
  });

  it('drops the refusal when another task is selected, and does not restore it', async () => {
    const root = await refused();
    await pickTask(root, 't2');
    assert.equal(Boolean(kept(root)), false, 'not shown on another task');
    await pickTask(root, 't1');
    assert.equal(Boolean(kept(root)), false, 'dropped, not hidden');
  });

  it('drops the refusal when another environment is selected', async () => {
    const root = await refused();
    await pickEnvironment(root, 'env-2');
    await pickEnvironment(root, 'env-1');
    await pickTask(root, 't1');
    assert.equal(Boolean(kept(root)), false);
  });

  it('drops the refusal when the listing is for another actor', async () => {
    const root = await refused();
    world.actorId = 'Actor.b';
    call('fabricate.gatheringEnvironmentsChanged');
    await settle();
    assert.equal(Boolean(kept(root)), false, 'another actor is not shown the refusal');
    world.actorId = 'Actor.a';
    call('fabricate.gatheringEnvironmentsChanged');
    await settle();
    assert.equal(Boolean(kept(root)), false, 'nor is it restored for the first actor');
  });

  it('keeps the refusal through a reload of the same listing', async () => {
    const root = await refused();
    call('fabricate.gatheringEnvironmentsChanged');
    await settle();
    assert.ok(Boolean(kept(root)), 'the same actor, environment and task keep it');
  });

  it('drops the refusal when the configuration changes, as a fix to the task does', async () => {
    const root = await refused();
    call('fabricate.craftingDataChanged');
    await settle();
    assert.equal(Boolean(kept(root)), false);
  });

  it('drops the refusal when the task is attempted again', async () => {
    const root = await refused();
    world.attempt = () => Promise.resolve({ accepted: true });
    await attempt(root);
    assert.equal(Boolean(kept(root)), false);
  });

  it('keeps each window its own: a second view shows no refusal of the first', async () => {
    const first = await refused();
    const firstView = harness.component;
    const second = await mountView();
    try {
      assert.equal(Boolean(kept(second)), false, 'the second window keeps nothing');
      assert.ok(Boolean(kept(first)), 'the first window keeps its own');
    } finally {
      firstView.$destroy();
      first.remove();
    }
  });

  it('drops a result that returns after its selection was left', async () => {
    let answer;
    world.attempt = (opts) =>
      new Promise((done) => {
        answer = () => done(refusal(opts.taskId));
      });
    const root = await mountView();
    await attempt(root);
    // Left and come back to before the answer: the attempt's selection was still left.
    await pickTask(root, 't2');
    await pickTask(root, 't1');
    answer();
    await settle();
    assert.equal(Boolean(kept(root)), false, 'the late refusal is not kept');
  });
});
