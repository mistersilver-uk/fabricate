/**
 * A misconfigured task is refused only when it is attempted, and the gathering view keeps a GM's
 * refusal for the selection it was made on, handing it to the task inspector as `refusedReasons`:
 * the inspector then names every failing rule in a sentence of its own, in the notice's body text.
 * Which refusal is kept, and when it is dropped, is the view's (`gathering-view-refusal-mounted`).
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import {
  FOUNDRY_BRIDGE_RAW_MODULES,
  LOCALIZE_OR_RAW_MODULES,
} from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  GATHERING_DROPS_COMPILED_MODULES,
  OUTCOME_LADDER_RAW_MODULES,
  PLAYER_APP_COMPILED_MODULES,
  STATUS_TONE_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-detail-misconfiguration-',
  rawModules: [
    ...OUTCOME_LADDER_RAW_MODULES,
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

const ERRORS = [
  'Gathering task requires at least one result group',
  'Progressive gathering task requires exactly one result group',
  'Gathering result group "<Herbs>" duplicates "herbs"',
  'Some rule no table names.',
];
const TASK = { id: 'task-1', name: 'Gather Iron', attemptable: true, blockedReasons: [] };
const REFUSED = [{ code: 'TASK_MISCONFIGURED', data: { taskId: 'task-1', errors: ERRORS } }];
const RULE = 'FABRICATE.App.Gathering.Detail.Rule.';

const reasonIn = (root) => root.querySelector(':scope [data-gathering-attempt-reason]');
const mountDetail = (props = {}) =>
  harness.mount({ task: TASK, hasTasks: true, environmentId: 'env-1', ...props });

describe('GatheringTaskDetail with a kept misconfiguration refusal', () => {
  let restoreI18n;
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n();
  });
  beforeEach(() => {
    globalThis.game.user = { isGM: true };
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n();
    harness.teardown();
  });

  it('names each failing rule once, localized, in the notice body text', async () => {
    const root = await mountDetail({ refusedReasons: REFUSED });
    const reason = reasonIn(root);
    assert.ok(reason?.hasAttribute('data-gathering-misconfiguration'), 'the reason is marked');
    const detail = reason.querySelector(':scope .fab-notice-detail');
    assert.ok(detail, 'the rules are the notice detail, in the body face');
    assert.ok(reason.querySelector(':scope .fab-notice-evidence') === null, 'never mono evidence');
    // "At least one" and "exactly one" result set are one rule; a name loses its angle brackets.
    assert.equal(
      detail.textContent.trim(),
      [
        localized(`${RULE}ResultSetCount`),
        localized(`${RULE}ResultSetDuplicate`, { name: 'Herbs', other: 'herbs' }),
        'Some rule no table names.',
      ].join(' '),
      'one sentence per rule'
    );
    assert.ok(!detail.textContent.includes('<'), 'no angle bracket');
    const attempt = root.querySelector(':scope [data-gathering-attempt]');
    assert.equal(attempt.getAttribute('aria-describedby'), reason.id, 'Attempt is described');
  });

  it('draws no rule for a player, even one handed a misconfiguration refusal', async () => {
    globalThis.game.user = { isGM: false };
    const root = await mountDetail({ refusedReasons: REFUSED });
    assert.ok(reasonIn(root) === null, 'a player is shown no failing rule');
  });

  it('shows no reason without a kept refusal, or for one with no misconfiguration', async () => {
    assert.ok(reasonIn(await mountDetail()) === null, 'no refusal, no reason');
    await harness.remount();
    const other = await mountDetail({ refusedReasons: [{ code: 'TOOL_BLOCKED' }] });
    assert.ok(reasonIn(other) === null, 'no misconfiguration, no reason');
  });

  it('keeps a blocked task to its own reason, never a kept refusal', async () => {
    const blocked = { ...TASK, attemptable: false, blockedReasons: [{ code: 'GAME_PAUSED' }] };
    const root = await mountDetail({ task: blocked, refusedReasons: REFUSED });
    assert.ok(reasonIn(root), 'the blocked reason shows');
    assert.ok(!reasonIn(root).hasAttribute('data-gathering-misconfiguration'));
  });
});
