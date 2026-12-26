/**
 * Checks › Gathering's sandbox rail mounted over the REAL Checks route model, as the manager shell
 * wires it, with a stub engine service: Roll reaches the service, the held attempt draws its card
 * and marks the trigger it fired, and a roll with no task to roll draws a refusal that says why.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import { installFixedFaceRoll } from '../helpers/fixedFaceRoll.js';
import { installKeyedI18n, mentions } from '../helpers/localizedCopy.js';

import {
  disposeManagerSuite,
  managerComponent,
  managerLocalizer,
  managerModule,
} from './manager-mounted-shared.js';

const VIEW = 'src/ui/svelte/apps/manager/checks/ChecksView.svelte';
const MODEL = 'src/ui/svelte/apps/manager/checks/checksRouteModel.svelte.js';
const FIRED = 'pass-high';

const SYSTEM = Object.freeze({
  id: 'herbalism',
  resolutionMode: 'simple',
  features: { gathering: true },
  gatheringCraftingCheck: {
    enabled: true,
    progressive: { rollFormula: '1d20', awardMode: 'equal', checkBreakage: { triggers: [] } },
    simple: {
      rollFormula: '1d20',
      dc: 15,
      thresholdMode: 'meet',
      checkBreakage: {
        triggers: [
          {
            id: FIRED,
            condition: { type: 'rollTotal', operator: '>=', value: 15 },
            outcome: 'none',
          },
        ],
      },
    },
  },
});
// Moss is graded at its own DC 12, not the check's 15.
const TASKS = Object.freeze([{ id: 'moss', name: 'Moss', dcOverride: 12 }]);
const PLACES = Object.freeze([
  {
    id: 'glade',
    name: 'Glade',
    craftingSystemId: 'herbalism',
    enabled: true,
    compositionMode: 'manual',
    enabledTaskIds: ['moss'],
  },
]);
const ACTOR = Object.freeze({ id: 'sera', name: 'Sera', type: 'character', hasPlayerOwner: true });

/** The engine's answer for a Simple attempt that rolled 17 against 15 and fired one trigger. */
const ATTEMPT = Object.freeze({
  mode: 'simple',
  firedIds: [FIRED],
  check: { success: true, value: 17, data: { total: 17, formula: '1d20', dc: 15 } },
  outcome: { status: 'succeeded', checkResult: { events: [] }, resultGroups: [] },
  stamina: { enabled: false },
  node: { enabled: false },
});

let View;
let createChecksRouteModel;
let restoreI18n;
let mounted = null;
let target = null;

const settle = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  await tick();
  flushSync();
};

/** ChecksView over a real route model, its gathering props passed as the shell spreads them. */
async function open({ tasks = TASKS, mode = 'simple', check = {} } = {}) {
  const requests = [];
  const services = {
    runGatheringSandbox: async (request) => {
      requests.push(request);
      return ATTEMPT;
    },
  };
  const gatheringCraftingCheck = { ...SYSTEM.gatheringCraftingCheck, ...check };
  const live = new SvelteMap([['system', { ...SYSTEM, gatheringCraftingCheck }]]);
  const route = createChecksRouteModel({
    store: () => ({}),
    services: () => services,
    selectedSystem: () => live.get('system'),
    selectedSystemId: () => SYSTEM.id,
    salvageResolutionMode: () => 'simple',
    gatheringResolutionMode: () => mode,
    gatheringConfig: () => ({ rules: {}, events: [] }),
    gatheringTasks: () => tasks,
    environments: () => PLACES,
    components: () => [],
    selectedSystemModifiers: () => [],
    currentView: () => 'checks-gathering',
  });
  const gathering = () => route.gatheringCheckProps;
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(View, {
    target,
    context: managerLocalizer(),
    props: {
      activity: 'gathering',
      features: SYSTEM.features,
      gatheringResolutionMode: mode,
      gatheringTasks: tasks,
      get gatheringCheck() {
        return gathering().gatheringCheck;
      },
      get gatheringCheckRouted() {
        return gathering().gatheringCheckRouted;
      },
      get gatheringCheckProgressive() {
        return gathering().gatheringCheckProgressive;
      },
      get activation() {
        return route.checkActivation;
      },
    },
  });
  await settle();
  return { requests };
}

const $ = (selector) => target.querySelector(selector);

async function press(selector) {
  const control = $(selector);
  assert.ok(Boolean(control), `${selector} is not on the page`);
  control.click();
  await settle();
}

describe("Checks › Gathering's sandbox, over the real route", () => {
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createChecksRouteModel } = await managerModule(MODEL));
    restoreI18n = installKeyedI18n({ fillSlots: true });
    // The odds panel reads the formula's dice through Roll.
    installFixedFaceRoll(9);
    globalThis.game.actors = { contents: [ACTOR], get: (id) => (id === ACTOR.id ? ACTOR : null) };
  });

  afterEach(async () => {
    if (mounted) unmount(mounted);
    target?.remove();
    mounted = null;
    target = null;
    await new Promise((resolve) => setImmediate(resolve));
  });

  after(() => {
    delete globalThis.Roll;
    restoreI18n();
    return disposeManagerSuite();
  });

  it('rolls through the service, draws the attempt, then marks the trigger it fired', async () => {
    const { requests } = await open();
    await press('[data-checks-simulator-roll]');
    assert.equal(requests.length, 1, 'Roll reached the engine service');
    assert.equal(requests[0].taskId, 'moss');
    assert.ok($('[data-checks-simulator-readout]'), 'the attempt is drawn');
    assert.equal($('[data-checks-simulator-band]')?.dataset.checksSimulatorBand, 'success');
    assert.equal($('[data-checks-simulator-target]')?.dataset.checksSimulatorTarget, '12');
    await press('[data-checks-section-button="triggers"]');
    assert.ok($(`[data-trigger="${FIRED}"] [data-rule-row-status]`), 'the fired chip');
  });

  it("draws the outcome strip at the chosen task's own difficulty", async () => {
    const { simple } = SYSTEM.gatheringCraftingCheck;
    const tiers = [{ id: 'easy', name: 'Easy', dc: 5 }];
    await open({ check: { simple: { ...simple, evaluation: { direction: 'under' }, tiers } } });
    await press('[data-checks-section-button="outcomes"]');
    assert.ok($('[data-simple-band-scale]').textContent.includes('"target":"12"'));
    assert.equal($('[data-simple-band-record]'), null, 'no second choice of what to preview');
  });

  it("draws a Routed check's tiers from the chosen task's own difficulty", async () => {
    const relativeOutcomes = [
      { id: 'win', name: 'Win', dc: 0, success: true },
      { id: 'lose', name: 'Lose', dc: -5, success: false },
    ];
    const routed = { rollFormula: '1d20', dc: 15, type: 'relative', relativeOutcomes };
    await open({ check: { routed }, mode: 'routed' });
    await press('[data-checks-section-button="outcomes"]');
    assert.equal($('[data-band-strip-handle]').getAttribute('aria-valuenow'), '12');
  });

  it('draws a refusal that says why when there is no task to roll', async () => {
    const { requests } = await open({ tasks: [] });
    await press('[data-checks-simulator-roll]');
    assert.deepEqual(requests, [], 'nothing reached the engine');
    assert.ok($('[data-checks-simulator-state="pre-roll"]') === null, 'not the waiting state');
    assert.equal($('[data-checks-simulator-band]')?.dataset.checksSimulatorBand, 'refused');
    const detail = $('[data-checks-simulator-band-detail]')?.textContent ?? '';
    assert.ok(mentions(detail, 'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox.RefusedTask'));
  });

  it("charts a Progressive task's own order, and names it when a result has no difficulty", async () => {
    const results = [{ componentId: 'herb' }];
    const tasks = [{ id: 'moss', name: 'Moss', resultGroups: [{ role: 'success', results }] }];
    await open({ tasks, mode: 'progressive' });
    const reason = $('[data-checks-odds-reason]')?.dataset.checksOddsReason;
    assert.equal(reason, 'no-task-order', 'not the typed order a gathering rail never shows');
    const copy = $('[data-checks-odds-reason]').textContent;
    assert.ok(mentions(copy, 'FABRICATE.Admin.Manager.Checks.Odds.ReasonNoTaskOrder'));
    assert.ok($('[data-checks-preview-difficulties]') === null, 'no typed order');
  });
});
