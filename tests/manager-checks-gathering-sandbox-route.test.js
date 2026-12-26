/**
 * The Checks rail's gathering sandbox through the real route model: a roll hands the manager's
 * `runGatheringSandbox` the system with the page's STAGED check in it, the chosen task and place,
 * the edited mode and the actor, and holds its answer only while all of those still describe it.
 * The route itself writes nothing: no store call is made by a roll.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { SvelteMap } from 'svelte/reactivity';

import { flushSync } from '../node_modules/svelte/src/index-client.js';

import { createSvelteModuleCompiler } from './helpers/compile-svelte-module.js';

const MODULE_PATH = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';

const SYSTEM = Object.freeze({
  id: 'herbalism',
  resolutionMode: 'simple',
  features: { gathering: true },
  gatheringCraftingCheck: {
    enabled: true,
    simple: { rollFormula: '1d20', dc: 15 },
    routed: { rollFormula: '1d12', dc: 10 },
    progressive: { rollFormula: '1d8' },
  },
});
const TASKS = Object.freeze([
  { id: 'moss', name: 'Moss', dcOverride: 9 },
  {
    id: 'root',
    name: 'Root',
    resultGroups: [{ role: 'success', results: [{ componentId: 'herb' }] }],
  },
]);
const place = (id) => ({
  id,
  name: id,
  craftingSystemId: 'herbalism',
  enabled: true,
  compositionMode: 'manual',
  enabledTaskIds: ['moss', 'root'],
});
const PLACES = Object.freeze([place('glade'), place('cave')]);

describe("the Checks rail's gathering sandbox", () => {
  let compiler;
  let createChecksRouteModel;

  before(async () => {
    compiler = createSvelteModuleCompiler('fabricate-checks-sandbox-route-');
    ({ createChecksRouteModel } = await compiler.loadWithClosure(MODULE_PATH));
  });
  after(() => compiler.cleanup());

  /** A model whose service answers each roll with `answer(request)`, or holds it until released. */
  function openModel({ hold = false, answer = null, tasks = TASKS, services: given } = {}) {
    const live = new SvelteMap([
      ['system', SYSTEM],
      ['mode', 'simple'],
    ]);
    const requests = [];
    const writes = [];
    const pending = [];
    const services = given ?? {
      runGatheringSandbox: (request) => {
        requests.push(request);
        if (answer) return answer(request);
        const value = { firedIds: [], rolled: requests.length };
        if (!hold) return Promise.resolve(value);
        return new Promise((settle) => {
          pending.push(() => settle(value));
        });
      },
    };
    const write =
      (name) =>
      (...args) => {
        writes.push([name, args]);
      };
    const store = new Proxy({}, { get: (_target, name) => write(name) });
    const model = createChecksRouteModel({
      store: () => store,
      services: () => services,
      selectedSystem: () => live.get('system'),
      selectedSystemId: () => live.get('system').id,
      gatheringResolutionMode: () => live.get('mode'),
      gatheringConfig: () => ({ rules: { dropModifierMode: 'additive' }, events: [] }),
      gatheringTasks: () => tasks,
      environments: () => PLACES,
      components: () => [{ id: 'herb', difficulty: 7 }],
      currentView: () => 'checks-gathering',
    });
    const bag = () => model.gatheringCheckProps.gatheringCheck;
    return { requests, writes, pending, bag, live, sandbox: () => bag().sandbox };
  }

  it('rolls the staged check, the chosen task and place, the edited mode and the actor', async () => {
    const { bag, sandbox, requests, writes } = openModel();
    bag().update.simple({ ...bag().drafts.simple, rollFormula: '2d10' });
    sandbox().chooseTask('root');
    flushSync();
    const actor = { id: 'a1' };
    await sandbox().roll(actor, 'a1');
    assert.equal(requests.length, 1);
    const [request] = requests;
    assert.equal(request.taskId, 'root');
    assert.equal(request.environmentId, 'glade');
    assert.equal(request.mode, 'simple');
    assert.equal(request.actor, actor);
    assert.equal(request.system.gatheringCraftingCheck.simple.rollFormula, '2d10', 'the draft');
    assert.equal(SYSTEM.gatheringCraftingCheck.simple.rollFormula, '1d20', 'the store untouched');
    assert.deepEqual(writes, [], 'a roll writes nothing');
    assert.equal(sandbox().resultFor('a1')?.rolled, 1);
  });

  it('drops the held attempt once the actor, the task or the staged check moves', async () => {
    const { bag, sandbox } = openModel();
    const rolled = async () => {
      await sandbox().roll({ id: 'a1' }, 'a1');
      flushSync();
      assert.ok(sandbox().resultFor('a1'), 'held');
    };
    await rolled();
    assert.equal(sandbox().resultFor('a2'), null, 'another actor');
    sandbox().chooseTask('root');
    flushSync();
    assert.equal(sandbox().resultFor('a1'), null, 'another task');
    await rolled();
    bag().update.simple({ ...bag().drafts.simple, dc: 12 });
    flushSync();
    assert.equal(sandbox().resultFor('a1'), null, 'another staged check');
  });

  it('never holds an attempt whose inputs moved while it rolled, and rolls one at a time', async () => {
    const { sandbox, requests, pending } = openModel({ hold: true });
    const first = sandbox().roll({ id: 'a1' }, 'a1');
    flushSync();
    assert.equal(sandbox().rolling, true);
    const second = sandbox().roll({ id: 'a1' }, 'a1');
    assert.equal(requests.length, 1, 'a second press waits for the first');
    sandbox().chooseTask('root');
    flushSync();
    for (const release of pending) release();
    await Promise.all([first, second]);
    flushSync();
    assert.equal(sandbox().rolling, false);
    assert.equal(sandbox().resultFor('a1'), null);
  });

  it('drops the held attempt on a mode or place change, and keeps it through a re-render', async () => {
    const { sandbox, live } = openModel();
    const rolled = async () => {
      await sandbox().roll({ id: 'a1' }, 'a1');
      flushSync();
      assert.ok(sandbox().resultFor('a1'), 'held');
    };
    await rolled();
    live.set('system', { ...SYSTEM });
    flushSync();
    assert.ok(sandbox().resultFor('a1'), 'an equal system, rebuilt, is the same attempt');
    sandbox().chooseEnvironment('cave');
    flushSync();
    assert.equal(sandbox().resultFor('a1'), null, 'another place');
    await rolled();
    live.set('mode', 'routed');
    flushSync();
    assert.equal(sandbox().resultFor('a1'), null, 'another mode');
  });

  it('hands each mode its own staged slot, the staged drop rule, and a plain system', async () => {
    const { bag, sandbox, live, requests } = openModel();
    bag().update.dropModifierMode('multiplicative');
    bag().update.d100({ ...bag().drafts.d100, failureRule: 'staged' });
    for (const mode of ['simple', 'routed', 'progressive', 'd100']) {
      live.set('mode', mode);
      flushSync();
      await sandbox().roll({ id: 'a1' }, 'a1');
    }
    assert.deepEqual(
      requests.map((request) => request.mode),
      ['simple', 'routed', 'progressive', 'd100']
    );
    const check = requests[3].system.gatheringCraftingCheck;
    assert.equal(check.d100.failureRule, 'staged', "d100's staged slot");
    assert.equal(check.routed.rollFormula, '1d12');
    for (const request of requests) {
      assert.deepEqual(request.rules, { dropModifierMode: 'multiplicative' });
      assert.doesNotThrow(() => structuredClone(request.system), 'no state proxy crosses');
    }
    flushSync();
    assert.ok(sandbox().resultFor('a1'), 'the d100 attempt is held');
    bag().update.dropModifierMode('additive');
    flushSync();
    assert.equal(sandbox().resultFor('a1'), null, 'another drop rule');
  });

  it('holds a refusal that says why, and keeps the rail as it was on a cancel', async () => {
    let next = () => Promise.resolve({ firedIds: [] });
    const { sandbox } = openModel({ answer: () => next() });
    const rollFor = async () => {
      await sandbox().roll({ id: 'a1' }, 'a1');
      flushSync();
      return sandbox().resultFor('a1');
    };
    const rolled = await rollFor();
    next = () => Promise.resolve({ refusal: 'cancelled' });
    assert.equal(await rollFor(), rolled, 'a cancel leaves the held attempt');
    next = () => Promise.reject(new Error('the dice tray broke'));
    assert.deepEqual(await rollFor(), { refusal: 'error', message: 'the dice tray broke' });
    next = () => Promise.resolve({ refusal: 'task-misconfigured-outcome', message: 'unrouted' });
    assert.equal((await rollFor()).refusal, 'task-misconfigured-outcome');
    assert.equal(sandbox().rolling, false);
  });

  it('refuses a roll with no task or no engine, without calling one', async () => {
    const empty = openModel({ tasks: [] });
    await empty.sandbox().roll({ id: 'a1' }, 'a1');
    flushSync();
    assert.deepEqual(empty.requests, []);
    assert.equal(empty.sandbox().resultFor('a1')?.refusal, 'task');
    const engineless = openModel({ services: {} });
    await engineless.sandbox().roll({ id: 'a1' }, 'a1');
    flushSync();
    assert.equal(engineless.sandbox().resultFor('a1')?.refusal, 'engine');
  });

  it("grades at the chosen task's difficulty and spends its own order", () => {
    const { sandbox, live } = openModel();
    assert.equal(sandbox().record.dc, 9, "moss's own DC, not the check's 15");
    assert.equal(sandbox().order, null, 'only Progressive spends an order');
    live.set('mode', 'progressive');
    sandbox().chooseTask('root');
    flushSync();
    assert.equal(sandbox().record, null, 'Progressive reads no DC');
    assert.deepEqual(sandbox().order, { difficulties: [7], fromTask: true });
  });
});
