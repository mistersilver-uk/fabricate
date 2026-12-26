/**
 * Checks › Gathering's sandbox rail, mounted over the real Checks route model with a stub engine
 * service: a held failed attempt's "What happens" result row names the Failure set only when the
 * engine says the attempt awards it, in d100 and in Simple, and says nothing is awarded otherwise.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';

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
const SANDBOX = 'FABRICATE.Admin.Manager.Checks.Gathering.Sandbox';
const SYSTEM = Object.freeze({
  id: 'herbalism',
  features: { gathering: true },
  gatheringCraftingCheck: {
    enabled: true,
    failureResultPolicy: 'perRecord',
    simple: { rollFormula: '1d20', dc: 15, thresholdMode: 'meet' },
    d100: { failureRule: 'natural1' },
  },
});
const TASKS = Object.freeze([{ id: 'moss', name: 'Moss' }]);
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

/** A failed attempt in `mode`, holding a Failure set the engine does or does not award. */
function failedAttempt(mode, awards) {
  const checkResult =
    mode === 'd100'
      ? { roll: 1, itemRows: [], events: [], failedBy: { rule: 'natural1' } }
      : { events: [] };
  return {
    mode,
    awards,
    firedIds: [],
    check: mode === 'd100' ? null : { success: false, value: 3, data: { total: 3, dc: 15 } },
    outcome: { status: 'failed', checkResult, resultGroups: [{ id: 'set-failure' }] },
    stamina: { enabled: false },
    node: { enabled: false },
  };
}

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

/** ChecksView over a real route model in `mode`, its stub service answering `attempt`. */
async function open(mode, attempt) {
  const services = { runGatheringSandbox: async () => attempt };
  const route = createChecksRouteModel({
    store: () => ({}),
    services: () => services,
    selectedSystem: () => SYSTEM,
    selectedSystemId: () => SYSTEM.id,
    salvageResolutionMode: () => 'simple',
    gatheringResolutionMode: () => mode,
    gatheringConfig: () => ({ rules: {}, events: [] }),
    gatheringTasks: () => TASKS,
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
      gatheringTasks: TASKS,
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
  target.querySelector('[data-checks-simulator-roll]').click();
  await settle();
  return target.querySelector('[data-checks-simulator-fact="result"]')?.textContent ?? '';
}

describe('the sandbox rail’s award on a failed attempt', () => {
  before(async () => {
    View = await managerComponent(VIEW);
    ({ createChecksRouteModel } = await managerModule(MODEL));
    restoreI18n = installKeyedI18n({ fillSlots: true });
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

  for (const mode of ['d100', 'simple']) {
    it(`${mode}: names the Failure set while it is awarded, and nothing otherwise`, async () => {
      const awarded = await open(mode, failedAttempt(mode, true));
      assert.ok(mentions(awarded, `${SANDBOX}.FailureSet`), `${mode}: awarded`);
      unmount(mounted);
      target.remove();
      const withheld = await open(mode, failedAttempt(mode, false));
      assert.ok(mentions(withheld, `${SANDBOX}.Nothing`), `${mode}: not awarded`);
      assert.equal(mentions(withheld, `${SANDBOX}.FailureSet`), false, `${mode}: no set named`);
    });
  }
});
