/**
 * The pending-reward notice on a player's task detail: shown while a finished run of the task here
 * owes the character a pick, cleared once this client settles it, and opening that run, a gathering
 * one, in the Journal for the remembered character.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-detail-award-pending-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    ...LOCALIZE_OR_RAW_MODULES,
    ...STATUS_TONE_RAW_MODULES,
    'src/gatheringImageDefaults.js',
    'src/ui/svelte/util/rollPromptOrigin.js',
    'src/ui/svelte/util/formatDuration.js',
    'src/ui/svelte/util/gatheringFormat.js',
    'src/ui/svelte/apps/gathering/gatheringBlockedReasons.js',
    'src/ui/svelte/util/dropRateTier.js',
    'src/systems/foundryCalendar.js',
    'src/ui/svelte/util/overlayHost.js',
  ],
  compiledModules: [
    ...PLAYER_APP_COMPILED_MODULES,
    ...GATHERING_DROPS_COMPILED_MODULES,
    'src/ui/svelte/apps/gathering/GatheringTaskRequirements.svelte',
    'src/ui/svelte/apps/gathering/ChanceBar.svelte',
    'src/ui/svelte/components/BandedBar.svelte',
    'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte',
});

const TASK = Object.freeze({ id: 'task-1', name: 'Vein', attemptable: true, blockedReasons: [] });
const NOTICE = '[data-gathering-award-pending]';
const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

/** The detail for `task`, a Journal whose settled runs are `settled`, and the opens it asked. */
async function mount(task, settled = []) {
  const opened = [];
  const services = {
    getGatheringDropBreakdown: async () => ({ drops: [] }),
    journal: { awardChoiceSettled: (runId) => settled.includes(runId) },
    navigateToJournalRun: (...args) => {
      opened.push(args);
    },
  };
  const root = await harness.mount({
    task,
    hasTasks: true,
    environmentId: 'env-1',
    services,
    rememberedActorId: 'actor-1',
  });
  await settle();
  return { root, opened };
}

describe("a player's task detail while a run of the task owes a pick", () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  const owing = { ...TASK, awardPending: { runIds: ['run-9'] } };

  it("shows crafting's notice, whose action opens that gathering run in the Journal", async () => {
    const { root, opened } = await mount(owing);
    const notice = root.querySelector(`:scope ${NOTICE}`);
    assert.equal(notice !== null, true, 'the notice is drawn');
    assert.equal(
      notice.textContent.includes(localized('FABRICATE.App.Crafting.Run.AwardPending')),
      true
    );
    notice.querySelector('button').click();
    assert.deepEqual(opened, [['run-9', 'actor-1', 'gathering']]);
  });

  it('opens the newest run this client has not settled, and shows while one is left', async () => {
    const two = { ...TASK, awardPending: { runIds: ['run-new', 'run-old'] } };
    const { root, opened } = await mount(two, ['run-new']);
    root.querySelector(`:scope ${NOTICE} button`).click();
    assert.deepEqual(opened, [['run-old', 'actor-1', 'gathering']]);
    harness.remount();
    const both = await mount(two, ['run-new', 'run-old']);
    assert.equal(both.root.querySelector(`:scope ${NOTICE}`) === null, true, 'all settled');
  });

  it('draws no notice once the pick is settled, nor for a task that owes none', async () => {
    const settled = await mount(owing, ['run-9']);
    assert.equal(settled.root.querySelector(`:scope ${NOTICE}`) === null, true);
    harness.remount();
    const none = await mount(TASK);
    assert.equal(none.root.querySelector(`:scope ${NOTICE}`) === null, true);
  });
});
