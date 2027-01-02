/**
 * The gathering view's in-app outcome: after Attempt, the task inspector shows the run the
 * Journal lists under the reply's run id, and never the reply itself. A refusal and a dismissed
 * prompt draw none, another task or character clears it, and in an opaque place it takes the
 * inspector's place with its verdict alone; in a hidden place that lists a discovered task it is
 * the place's, over whatever task is selected. Every reply and Journal row is the real engine's and
 * Journal builder's (`realOutcomeShapes`), with only the award, which the world cannot make, set
 * on it. Each test names the break that must fail it, and compares strings, booleans and counts.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { FABRICATE_APP_ROOT_HARNESS } from '../helpers/fabricateAppRootModules.js';
import { installFoundryBridgeEnv } from '../helpers/foundryBridgeEnv.js';
import { realOutcomeShapes } from '../helpers/gatheringOutcomeShapes.js';
import { createKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const UNTIMED = await realOutcomeShapes({ passes: true });
const FAILED = await realOutcomeShapes({ passes: false });
const TIMED = await realOutcomeShapes({ passes: true, timed: true });
const ROUTED_RUN = await realOutcomeShapes({ passes: true, mode: 'routed' });
const STEPS_RUN = await realOutcomeShapes({ passes: true, mode: 'progressive' });
const BLIND_RUN = await realOutcomeShapes({ passes: true, selectionMode: 'blind' });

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
// A hidden place that lists the task an earlier attempt discovered there.
const HIDDEN = environment('env-hidden', [], {
  selectionMode: 'blind',
  revealPolicy: 'onAttempt',
  composedTaskCount: 2,
  discoveredTaskCount: 1,
  discoveredTasks: [
    task('t-found', { outcomes: { tiers: [{ id: 'pass', name: 'pass', yields: [] }] } }),
  ],
});
const tier = (id) => ({ id, name: id, yields: [] });
const REACHED_TIER = ROUTED_RUN.listing.history[0].gatheringFacts.outcomeId;
const ROUTED = task('t-routed', { outcomes: { tiers: [tier('tier-Ruined'), tier(REACHED_TIER)] } });
const progressive = {
  orderId: 'sys-1:t-steps',
  awardMode: 'equal',
  allowReorder: false,
  steps: STEPS_RUN.listing.history[0].gatheringFacts.steps.map(({ id }, index) => ({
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
  HIDDEN,
  environment('env-2', [ROUTED, STEPPED]),
];

// What a reply may carry and the record must never be read from: a task, an item and a cost.
const SECRET_TASK = 'Hidden Seam';
const SECRET_ITEM = 'Starmetal';
const reply = (shapes = UNTIMED, fields = {}) => ({
  ...shapes.reply,
  taskName: SECRET_TASK,
  createdResults: [{ name: SECRET_ITEM, quantity: 9 }],
  staminaSpent: 7,
  ...fields,
});
// The economy world records no item, so the award is set on the real row, as the Journal maps one.
const ORE = {
  actorUuid: 'Actor.a',
  componentId: 'ore',
  itemUuid: null,
  quantity: 3,
  name: 'Iron Ore',
  img: '',
};
/** The Journal's real row for `shapes`' run, as `listJournalForActor` lists it. */
const projected = (shapes = UNTIMED, fields = {}) => ({
  ...shapes.listing.history[0],
  createdResults: [ORE],
  ...fields,
});
const listed = (...history) => ({ history, activeRuns: [] });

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
      journal: listed(projected()),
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
        environments: world.environments ?? ENVIRONMENTS,
      }),
    startGatheringAttempt: (opts) => world.attempt(opts),
    navigateToJournalRun: (...args) => {
      world.opened.push(args);
    },
    listJournalForActor: () => {
      world.journalReads += 1;
      return world.journalFails
        ? Promise.reject(new Error('read'))
        : Promise.resolve(world.journal);
    },
    getWorldTime: () => world.now ?? 0,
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

  it('reads a success still owed a pick as Gathered, with the owed-choice notice below it', async () => {
    // Break: wait for the run in history alone, or draw the notice above the outcome.
    const runId = UNTIMED.reply.runId;
    const owing = { ...projected(), awardChoicePending: true };
    world.journal = { history: [], activeRuns: [owing] };
    const root = await mountView();
    const taskId = root.querySelector('[data-detail-task-id]').dataset.detailTaskId;
    // The reload after the attempt lists the pick this run owes on its task.
    world.attempt = () => {
      const [first, ...rest] = ENVIRONMENTS;
      const tasks = first.tasks.map((entry) =>
        entry.id === taskId ? { ...entry, awardPending: { runIds: [runId] } } : entry
      );
      world.environments = [{ ...first, tasks }, ...rest];
      return Promise.resolve(reply());
    };
    await attempt(root);
    assert.equal(phase(root), 'succeeded');
    assert.ok(
      card(root).textContent.includes(localized('FABRICATE.App.Gathering.Outcome.Gathered'))
    );
    const notice = root.querySelector('[data-gathering-award-pending]');
    assert.equal(notice !== null, true, 'the notice is drawn');
    assert.equal(
      Boolean(card(root).compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING),
      true,
      'below the outcome'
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
    world.attempt = () => Promise.resolve(reply(FAILED));
    world.journal = FAILED.listing;
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'failed');
    assert.equal(count(root, 'data-gathering-outcome-awarded'), 0);
    assert.equal(card(root).textContent.includes(SECRET_ITEM), false);
  });

  it('shows a timed start as waiting, its head saying when it is ready', async () => {
    // Break: wait for a finished run, and the timed start stays busy.
    world.attempt = () => Promise.resolve(TIMED.started);
    world.journal = TIMED.before;
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'waiting');
    assert.equal(count(root, 'data-gathering-outcome-ready-at'), 1);
    assert.equal(count(root, 'data-gathering-outcome-place'), 0, 'an ordinary task names no place');
    // Break: stop following the clock, and the head names a moment that has passed.
    world.now = TIMED.before.activeRuns[0].timeGate.availableAt;
    env.hooks.fire('updateWorldTime', world.now);
    await settle();
    assert.equal(phase(root), 'waiting');
    const ready = localized('FABRICATE.App.Journal.Countdown.ReadyToFinish');
    assert.ok(card(root).textContent.includes(ready));
  });

  it('keeps the attempt when the GM changes the data while the roll prompt is open', async () => {
    // Break: clear the outcome on a data change, and the reply that lands next draws nothing.
    let answer;
    world.attempt = () => new Promise((resolve) => (answer = resolve));
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'busy');
    env.hooks.fire('fabricate.craftingDataChanged', {});
    await settle();
    assert.equal(phase(root), 'busy', 'the prompt is still open');
    answer(reply());
    await settle();
    assert.equal(phase(root), 'succeeded');
  });

  it('draws no outcome for a dismissed prompt', async () => {
    // Break: watch a cancelled reply.
    world.attempt = () => Promise.resolve({ ...UNTIMED.started, cancelled: true });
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
    world.journal = UNTIMED.planned;
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'busy', 'no verdict while the awards are planned');
    world.journal = listed(projected());
    env.hooks.fire('updateActor', { id: 'a' }, { flags: { fabricate: { gatheringRuns: {} } } });
    await settle();
    assert.equal(phase(root), 'succeeded');
    Object.assign(globalThis, { foundry: saved });
  });

  it('marks the Routed tier the roll reached, from the record', async () => {
    // Break: drop the reached id, and no tier says "Your roll".
    world.attempt = () => Promise.resolve(reply(ROUTED_RUN));
    world.journal = ROUTED_RUN.listing;
    const root = await mountView();
    await pickEnvironment(root, 'env-2');
    await pickTask(root, 't-routed');
    await attempt(root);
    const marked = [...root.querySelectorAll(':scope [data-outcome-rolled="true"]')];
    assert.deepEqual(
      marked.map((row) => row.textContent.includes(REACHED_TIER)),
      [true]
    );
  });

  it("gives each award step the Journal's state chip", async () => {
    // Break: draw the steps without their states.
    world.attempt = () => Promise.resolve(reply(STEPS_RUN));
    world.journal = STEPS_RUN.listing;
    const root = await mountView();
    await pickEnvironment(root, 'env-2');
    await pickTask(root, 't-steps');
    await attempt(root);
    const chips = [...root.querySelectorAll(':scope [data-gathering-step-state]')];
    assert.deepEqual(
      chips.map((chip) => chip.getAttribute('data-gathering-step-state')),
      STEPS_RUN.listing.history[0].gatheringFacts.steps.map((step) => step.state)
    );
  });

  it('in an opaque place, names no task, item or cost, and offers the Journal', async () => {
    // Break: read the reply, and the hidden task, its item and its cost are drawn.
    world.attempt = () => Promise.resolve(reply(BLIND_RUN));
    world.journal = BLIND_RUN.listing;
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

  /** Fire a write to the gatherer's runs, as Foundry's `updateActor` does. */
  async function writeRuns() {
    env.hooks.fire('updateActor', { id: 'a' }, { flags: { fabricate: { gatheringRuns: {} } } });
    await settle();
  }
  const withHasProperty = async (body) => {
    const saved = globalThis.foundry;
    Object.assign(globalThis, { foundry: { utils: { hasProperty: hasPath } } });
    try {
      await body();
    } finally {
      Object.assign(globalThis, { foundry: saved });
    }
  };
  const blindAttempt = (root) => click(root, '[data-gathering-blind-attempt]');

  it('in a hidden place that lists a discovered task, shows the attempt busy, then its verdict', async () => {
    // Break: key a blind attempt by its task, and the selected discovered task drops it at once.
    await withHasProperty(async () => {
      world.attempt = () => Promise.resolve(reply(UNTIMED));
      world.journal = UNTIMED.planned;
      const root = await mountView();
      await pickEnvironment(root, 'env-hidden');
      assert.ok(root.querySelector(':scope [data-detail-task-id="t-found"]'), 'the found task');
      await blindAttempt(root);
      assert.equal(phase(root), 'busy');
      world.journal = listed(projected());
      await writeRuns();
      assert.equal(phase(root), 'succeeded');
      // Break: mark the selected task's ladder, and its pass tier claims the place's roll.
      assert.equal(root.querySelectorAll(':scope [data-outcome-rolled="true"]').length, 0);
      // Break: leave the place out, and the card reads as the found task's own outcome.
      const place = root.querySelector(':scope [data-gathering-outcome-place]');
      assert.equal(place?.textContent.trim(), HIDDEN.name);
      assert.equal(card(root).textContent.includes(HIDDEN.discoveredTasks[0].name), false);
    });
  });

  it("keeps a blind outcome when the attempt adds the place's first discovered task", async () => {
    // Break: clear the outcome when the reload selects the newly discovered task.
    world.attempt = () => Promise.resolve(reply(UNTIMED));
    const unfound = environment('env-hidden', [], {
      selectionMode: 'blind',
      revealPolicy: 'onAttempt',
      composedTaskCount: 2,
    });
    world.environments = [ENVIRONMENTS[0], unfound];
    const root = await mountView();
    await pickEnvironment(root, 'env-hidden');
    world.environments = [ENVIRONMENTS[0], HIDDEN];
    await blindAttempt(root);
    assert.ok(
      root.querySelector(':scope [data-detail-task-id="t-found"]'),
      'the reload selects it'
    );
    assert.equal(phase(root), 'succeeded');
  });

  it('drops a blind outcome when the player picks a task themselves', async () => {
    // Break: keep it on the player's own pick, and the place's outcome sits over their choice.
    const two = {
      ...HIDDEN,
      discoveredTasks: [...HIDDEN.discoveredTasks, task('t-other')],
      discoveredTaskCount: 2,
    };
    world.environments = [ENVIRONMENTS[0], two];
    const root = await mountView();
    await pickEnvironment(root, 'env-hidden');
    await blindAttempt(root);
    assert.equal(phase(root), 'succeeded');
    await pickTask(root, 't-other');
    assert.equal(card(root), null);
  });

  it('stops listening for the run once the window closes', async () => {
    // Break: leave the wait running past the view, and a closed window still reads the Journal.
    await withHasProperty(async () => {
      world.journal = UNTIMED.planned;
      const root = await mountView();
      await attempt(root);
      assert.equal(phase(root), 'busy');
      harness.remount();
      const reads = world.journalReads;
      await writeRuns();
      assert.equal(world.journalReads, reads);
    });
  });

  it('says in words that the result is not here yet when the Journal cannot be read', async () => {
    // Break: draw the lost card with no words, and it is an empty box beside a button.
    world.journalFails = true;
    const root = await mountView();
    await attempt(root);
    assert.equal(phase(root), 'lost');
    const live = card(root).querySelector('[data-gathering-outcome-live]');
    assert.ok(live.textContent.trim().length > 0, 'the lost card says something');
    assert.ok(live.textContent.includes(localized('FABRICATE.App.Gathering.Outcome.Lost')));
    assert.ok(live.textContent.includes(localized('FABRICATE.App.Gathering.Outcome.LostLine')));
    assert.equal(count(root, 'data-gathering-outcome-journal'), 1);
  });

  it('announces the head and the message only, not the facts', async () => {
    // Break: make the whole card the live region, and every pill is read out.
    const root = await mountView();
    await attempt(root);
    assert.equal(card(root).hasAttribute('aria-live'), false);
    const live = card(root).querySelectorAll('[aria-live]');
    assert.equal(live.length, 1);
    assert.equal(live[0].querySelectorAll('[data-gathering-outcome-awarded]').length, 0);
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
