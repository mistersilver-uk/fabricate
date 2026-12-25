/**
 * A blocked blind place's notice names only the reasons its listing keeps for the place, each by
 * its short label over the sentence it states, and its Attempt repeats them in no tooltip. A
 * reason on the opaque row, its data included, never reaches the pane.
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
  tmpPrefix: 'fabricate-gathering-blind-notice-',
  componentPath: 'src/ui/svelte/apps/gathering/GatheringView.svelte',
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
// A kept reason as the engine builds it: its message is its key, localized.
const reason = (code, messageKey) => ({ code, messageKey, message: localized(messageKey) });
const PAUSED = reason('GAME_PAUSED', 'FABRICATE.Gathering.Blocked.GamePaused');
const NO_CANDIDATE = reason('BLIND_NO_CANDIDATE', 'FABRICATE.Gathering.Blocked.BlindNoCandidate');
const ROW_TOOL = {
  code: 'TOOL_BLOCKED',
  message: 'sentinel-tool-message',
  data: { taskId: 'sentinel-task', missingToolIds: ['sentinel-tool'] },
};

/** A blocked blind place whose listing keeps `kept`, its opaque row carrying `row`. */
const blindPlace = (kept, row) => ({
  id: 'env-blind',
  name: 'Thicket',
  img: '',
  description: '',
  locked: false,
  selectionMode: 'blind',
  revealPolicy: 'never',
  risk: 'safe',
  attemptable: false,
  blockedReasons: kept,
  discoveredTaskCount: 0,
  composedTaskCount: 2,
  biomeTags: [],
  tasks: [
    { action: 'blindGather', label: 'Blind', blind: true, attemptable: false, blockedReasons: row },
  ],
  discoveredTasks: [],
  events: [],
});

const settle = async () => {
  for (let turn = 0; turn < 6; turn += 1) await new Promise((done) => setTimeout(done, 0));
};

describe('a blocked blind place names the reasons it keeps', () => {
  let env;

  before(() => harness.setup());
  after(() => harness.teardown());
  beforeEach(() => {
    env = installFoundryBridgeEnv({ labels: createKeyedI18n() });
    globalThis.game.user = { isGM: false };
  });
  afterEach(() => {
    harness.remount();
    env.restore();
  });

  async function mountPlace(place) {
    const services = {
      listGatheringForActor: () =>
        Promise.resolve({ visible: true, selectedActorId: 'Actor.a', environments: [place] }),
      startGatheringAttempt: () => Promise.resolve({ accepted: false, blockedReasons: [] }),
      getGatheringDropBreakdown: () => Promise.resolve({ drops: [] }),
    };
    const root = await harness.mount({ services });
    await settle();
    const attempt = root.querySelector(':scope [data-gathering-blind-attempt]');
    const notice = root.querySelector(':scope [data-gathering-blind-attempt-reason]');
    assert.ok(attempt && notice, 'the blind Attempt and its notice are drawn');
    return { root, attempt, notice };
  }

  it('names a kept place reason by its label over its sentence, and none of the row', async () => {
    const { root, attempt, notice } = await mountPlace(blindPlace([PAUSED], [PAUSED, ROW_TOOL]));
    const label = localized(`${DETAIL}Callout.Paused`);
    const title = localized(`${DETAIL}CannotAttempt`, { reason: label });
    assert.ok(notice.textContent.includes(title), 'the first line names the label');
    assert.ok(
      notice.textContent.includes(localized(PAUSED.messageKey)),
      'the second, its sentence'
    );
    assert.equal(attempt.getAttribute('title'), null, 'the Attempt repeats it in no tooltip');
    assert.equal(attempt.getAttribute('aria-describedby'), notice.id);
    const pane = root.querySelector(':scope [data-gathering-detail]') ?? root;
    for (const secret of ['TOOL_BLOCKED', 'sentinel-tool', 'sentinel-task', ROW_TOOL.message]) {
      assert.equal(pane.innerHTML.includes(secret), false, `${secret} stays off the pane`);
    }
  });

  it('states the generic answer as nothing to gather over its sentence', async () => {
    const { notice } = await mountPlace(blindPlace([NO_CANDIDATE], [NO_CANDIDATE]));
    const label = localized(`${DETAIL}Callout.NothingToGather`);
    assert.ok(notice.textContent.includes(localized(`${DETAIL}CannotAttempt`, { reason: label })));
    assert.ok(notice.textContent.includes(localized(NO_CANDIDATE.messageKey)));
  });
});
