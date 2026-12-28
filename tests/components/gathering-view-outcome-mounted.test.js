/**
 * The gathering view's in-app outcome: after Attempt, the task inspector shows the run the
 * Journal lists under the reply's run id, and never the reply itself. A refusal and a dismissed
 * prompt draw none, another task or character clears it, and in an opaque place it takes the
 * inspector's place with its verdict alone. Each test names the break that must fail it, and
 * compares strings, booleans and counts.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  ...FABRICATE_APP_ROOT_HARNESS,
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-view-outcome-',
  componentPath: 'src/ui/svelte/apps/gathering/GatheringView.svelte',
});

const task = (id, extra = {}) => ({
  id,
  name: `Task ${id}`,
  attemptable: true,
  blockedReasons: [],
  ...extra,
});
const environment = (id, tasks, fields = {}) => ({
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
  tasks: tasks.map((entry) => (typeof entry === 'string' ? task(entry) : entry)),
  discoveredTasks: [],
  events: [],
  ...fields,
});
const OPAQUE = environment('env-blind', [], { selectionMode: 'blind', composedTaskCount: 2 });
const tier = (id) => ({ id, name: id, yields: [] });
const ROUTED = task('t-routed', { outcomes: { tiers: [tier('tier-a'), tier('tier-b')] } });
const progressive = {
  orderId: 'sys-1:t-steps',
  awardMode: 'equal',
  allowReorder: false,
  steps: ['s1', 's2'].map((id, index) => ({
    id,
    name: id,
    img: '',
    difficulty: 2,
    threshold: index,
  })),
};
const STEPPED = task('t-steps', { resolutionMode: 'progressive', progressive });
const ENVIRONMENTS = [
  environment('env-1', ['t1', 't2']),
  OPAQUE,
  environment('env-2', [ROUTED, STEPPED]),
];

// What the reply carries and the record must never be read from: a task, an item and a cost.
const SECRET_TASK = 'Hidden Seam';
const SECRET_ITEM = 'Starmetal';
const reply = (fields = {}) => ({
  accepted: true,
  terminal: true,
  status: 'succeeded',
  runId: 'run-1',
  taskName: SECRET_TASK,
  createdResults: [{ name: SECRET_ITEM, quantity: 9 }],
  staminaSpent: 7,
  ...fields,
});
const ORE = { name: 'Iron Ore', img: '', quantity: 3, actorUuid: 'Actor.a', componentId: 'ore' };
const FACTS = {
  spent: { stamina: 2, node: 1 },
  usedUp: [],
  tools: [],
  events: [],
  steps: [],
  cause: null,
  check: null,
  outcomeId: null,
};
/** The Journal's projection of the run, as `listJournalForActor` lists it. */
const projected = (fields = {}) => ({
  id: 'run-1',
  runType: 'gathering',
  status: 'succeeded',
  redacted: false,
  createdResults: [ORE],
  currencyCredits: [],
  gatheringYield: { mode: 'simple', rolled: false, check: null },
  gatheringFacts: FACTS,
  ...fields,
});

const settle = async () => {
  for (let turn = 0; turn < 8; turn += 1) await new Promise((done) => setTimeout(done, 0));
};

describe('GatheringView shows the outcome of an attempt', () => {
  let env;
  let world;

  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
    world = {
      actorId: 'a',
      attempt: () => Promise.resolve(reply()),
      journal: { history: [projected()], activeRuns: [] },
      journalReads: 0,
      opened: [],
    };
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
    navigateToJournalRun: (...args) => {
      world.opened.push(args);
    },
    listJournalForActor: () => ((world.journalReads += 1), Promise.resolve(world.journal)),
    getWorldTimeComponents: (at) => ({ day: 2, hour: Math.floor(at / 60), minute: 0 }),
    getGatheringDropBreakdown: () =>
      Promise.resolve({ drops: [], awardMode: null, awardLimit: 1, eventPolicy: null }),
  });

  async function mountView() {
    const root = await harness.mount({ services: services() });
    await settle();
    return root;
  }
  const click = async (root, selector) => {
    const control = root.querySelector(`:scope ${selector}`);
    assert.ok(control, `${selector} is drawn`);
    control.click();
    await settle();
  };
  const attempt = (root) => click(root, '[data-gathering-task-detail] [data-gathering-attempt]');
  const pickTask = (root, id) => click(root, `[data-task-id="${id}"] .gathering-task-summary`);
  const pickEnvironment = (root, id) => click(root, `button[data-environment-id="${id}"]`);
  const card = (root) => root.querySelector(':scope [data-gathering-outcome]');
  const phase = (root) => card(root)?.getAttribute('data-gathering-outcome') ?? null;
  const count = (root, hook) => card(root)?.querySelectorAll(`[${hook}]`).length ?? 0;

  it('shows a success with its award pills from the Journal', async () => {
    // Break: draw nothing for a found run.
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'succeeded');
    assert.equal(count(root, 'data-gathering-outcome-awarded'), 1);
    assert.match(card(root).textContent, /Iron Ore/);
    assert.ok(
      card(root).textContent.includes(localized('FABRICATE.App.Gathering.Outcome.Gathered'))
    );
  });

  it("opens the run in the Journal as a gathering run, for the listing's gatherer", async () => {
    // Break: open it as crafting's run, and the Journal selects nothing.
    const root = await mountView();
    await attempt(root);
    await click(root, '[data-gathering-outcome-journal]');
    assert.deepEqual(world.opened, [['run-1', 'a', 'gathering']]);
  });

  it('lists no created item for a failure the Journal recorded none for', async () => {
    // Break: draw the reply's results, and the failure lists Starmetal.
    world.attempt = () => Promise.resolve(reply({ status: 'failed' }));
    world.journal = {
      history: [projected({ status: 'failed', createdResults: [] })],
      activeRuns: [],
    };
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'failed');
    assert.equal(count(root, 'data-gathering-outcome-awarded'), 0);
    assert.equal(card(root).textContent.includes(SECRET_ITEM), false);
  });

  it('shows a timed start as waiting, with Ready at', async () => {
    // Break: wait for a finished run, and the timed start stays busy.
    world.attempt = () => Promise.resolve(reply({ terminal: false, status: 'waitingTime' }));
    const running = projected({ status: 'waitingTime', gatheringFacts: null });
    world.journal = { history: [], activeRuns: [{ ...running, timeGate: { availableAt: 60 } }] };
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'waiting');
    assert.equal(count(root, 'data-gathering-outcome-ready-at'), 1);
  });

  it('draws no outcome for a dismissed prompt', async () => {
    // Break: watch a cancelled reply.
    world.attempt = () => Promise.resolve({ cancelled: true, runId: 'run-1' });
    const root = await mountView();
    await attempt(root);
    assert.equal(card(root), null);
  });

  it('keeps the refusal notice and draws no outcome', async () => {
    // Break: watch a refused reply.
    world.attempt = () =>
      Promise.resolve({ accepted: false, runId: 'run-1', blockedReasons: [{ code: 'X' }] });
    const root = await mountView();
    await attempt(root);
    assert.equal(card(root), null);
    assert.equal(env.notifications.warn.length, 1);
  });

  it('clears the outcome when another task is selected', async () => {
    // Break: keep the outcome on a key change, and the second task shows the first's.
    const root = await mountView();
    await attempt(root);
    await pickTask(root, 't2');
    assert.equal(card(root), null);
    await pickTask(root, 't1');
    assert.equal(card(root), null, 'dropped, not hidden');
  });

  it('clears the outcome when the listing is for another character', async () => {
    const root = await mountView();
    await attempt(root);
    world.actorId = 'b';
    env.hooks.fire('fabricate.gatheringEnvironmentsChanged', {});
    await settle();
    assert.equal(card(root), null);
  });

  it('ends in the outcome when the reply lands before the record', async () => {
    // Break: read once and never again, and the head stays busy.
    const saved = globalThis.foundry;
    Object.assign(globalThis, { foundry: { utils: { hasProperty: hasPath } } });
    world.journal = { history: [], activeRuns: [] };
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'busy', 'no verdict yet');
    world.journal = { history: [projected()], activeRuns: [] };
    env.hooks.fire('updateActor', { id: 'a' }, { flags: { fabricate: { gatheringRuns: {} } } });
    await settle();
    assert.equal(phase(root), 'succeeded');
    Object.assign(globalThis, { foundry: saved });
  });

  it('marks the Routed tier the roll reached, from the record', async () => {
    // Break: drop the reached id, and no tier says "Your roll".
    world.journal = {
      history: [
        projected({
          gatheringYield: { mode: 'routed', rolled: true },
          gatheringFacts: { ...FACTS, outcomeId: 'tier-b' },
        }),
      ],
      activeRuns: [],
    };
    const root = await mountView();
    await pickEnvironment(root, 'env-2');
    await pickTask(root, 't-routed');
    await attempt(root);
    const marked = [...root.querySelectorAll(':scope [data-outcome-rolled="true"]')];
    assert.deepEqual(
      marked.map((row) => row.textContent.includes('tier-b')),
      [true]
    );
  });

  it("gives each award step the Journal's state chip", async () => {
    // Break: draw the steps without their states.
    const steps = [
      { id: 's1', name: 's1', state: 'skipped' },
      { id: 's2', name: 's2', state: 'reached' },
    ];
    world.journal = {
      history: [
        projected({ gatheringYield: { mode: 'progressive' }, gatheringFacts: { ...FACTS, steps } }),
      ],
      activeRuns: [],
    };
    const root = await mountView();
    await pickEnvironment(root, 'env-2');
    await pickTask(root, 't-steps');
    await attempt(root);
    const chips = [...root.querySelectorAll(':scope [data-gathering-step-state]')];
    assert.deepEqual(
      chips.map((chip) => chip.getAttribute('data-gathering-step-state')),
      ['skipped', 'reached']
    );
  });

  it('in an opaque place, names no task, item or cost, and offers the Journal', async () => {
    // Break: read the reply, and the hidden task, its item and its cost are drawn.
    world.attempt = () => Promise.resolve(reply({ runId: 'run-blind' }));
    world.journal = {
      history: [projected({ id: 'run-blind', taskId: 'blind', gatheringFacts: null })],
      activeRuns: [],
    };
    const root = await mountView();
    await pickEnvironment(root, 'env-blind');
    await click(root, '[data-gathering-blind-attempt]');
    const text = card(root)?.textContent ?? '';
    assert.equal(card(root)?.hasAttribute('data-gathering-outcome-hidden'), true);
    assert.equal(count(root, 'data-gathering-outcome-journal'), 1);
    for (const secret of [SECRET_TASK, SECRET_ITEM, 'Iron Ore']) {
      assert.equal(text.includes(secret), false, `${secret} is not named`);
    }
    assert.equal(count(root, 'data-gathering-outcome-spent'), 0);
  });
});

/** `foundry.utils.hasProperty`: whether `object` holds `path`, dot-separated. */
function hasPath(object, path) {
  let at = object;
  for (const part of path.split('.')) {
    if (at == null || typeof at !== 'object' || !Object.hasOwn(at, part)) return false;
    at = at[part];
  }
  return true;
}
