/**
 * The try-out roll's held result, the shared roll mounted by itself: it is held only for
 * the draft, mode, check and character it was rolled for, a roll that answers after any of them
 * moved is never shown, a cancelled roll leaves the rail as it was, the chosen character is the
 * one rolled for, and the result is scrolled into view without taking focus from Roll.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-try-roll-held-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/apps/manager/gathering-task/GatheringTaskTryRoll.svelte',
});
/** A mode's reading: one chip, whatever was rolled. */
const read = () => ({ chip: { label: 'chip', tone: 'positive', state: 'granted' } });

const settle = () => new Promise((done) => setTimeout(done, 0));
const RESULT = '[data-gathering-task-try-result]';
const ACTORS = [
  { id: 'a1', name: 'Krusk', img: '' },
  { id: 'a2', name: 'Brenna', img: '' },
];
const TIERS = [{ id: 'tier-steady', name: 'Steady', success: true, dc: 0 }];
const system = (dc = 15) => ({
  id: 's1',
  gatheringCraftingCheck: {
    enabled: true,
    routed: { rollFormula: '1d20', dc, relativeOutcomes: TIERS },
  },
});
const draft = () => ({
  id: 't1',
  name: 'Fell a Tree',
  enabled: true,
  resultGroups: [{ id: 'g1', name: 'Timber', checkOutcomeIds: ['tier-steady'], results: [] }],
});
const ANSWER = Object.freeze({
  mode: 'routed',
  check: {
    outcome: 'tier-steady',
    data: { total: 17, dc: 15, outcomeId: 'tier-steady', diceGroups: [{ sum: 17 }] },
  },
  outcome: { status: 'succeeded', resultGroups: [{ id: 'g1' }] },
  awards: true,
});

let restoreI18n;
let requests;
let answers;

/** Mount the rail; each roll takes the next of `answers`, a value or a promise. */
async function mountRail(queued) {
  requests = [];
  answers = [...queued];
  const studio = {
    editing: draft(),
    mode: 'routed',
    system: system(),
    staminaOn: false,
    nodeEconomy: null,
    components: [],
    currencyUnits: [],
    trySandbox: (request) => {
      requests.push(request);
      return answers.shift();
    },
  };
  const target = await harness.mount({ studio, actors: ACTORS, read });
  return { target, studio };
}

async function roll(target) {
  target.querySelector('[data-gathering-task-try-roll]').click();
  await settle();
  await settle();
}

async function choose(target, actorId) {
  target.querySelector('[data-gathering-task-try-actor]').click();
  await settle();
  document.querySelector(`[data-popover-option="${actorId}"]`).click();
  await settle();
}

describe('the try-out roll it holds', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
    // The world's actors, as the picker's choice resolves one.
    globalThis.game.actors = { get: (id) => ACTORS.find((actor) => actor.id === id) ?? null };
  });
  afterEach(() => harness.remount());
  after(() => {
    delete globalThis.game?.actors;
    restoreI18n?.();
    harness.teardown();
  });

  it('never shows a roll that answers after the draft moved', async () => {
    let answer;
    const late = new Promise((done) => (answer = done));
    const { target, studio } = await mountRail([late]);
    await roll(target);
    await harness.setProps({ studio: { ...studio, editing: { ...draft(), name: 'Renamed' } } });
    answer(ANSWER);
    await settle();
    await settle();
    assert.ok(target.querySelector(RESULT) === null, 'the late roll is dropped');
    assert.ok(target.querySelector('[data-gathering-task-try-chip]') === null);
  });

  it('rolls for the chosen character, and drops the roll when another is chosen', async () => {
    const { target } = await mountRail([ANSWER]);
    await choose(target, 'a1');
    await roll(target);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].actor?.name, 'Krusk', 'the chosen character was rolled for');
    assert.ok(target.querySelector(RESULT), 'held for Krusk');
    await choose(target, 'a2');
    assert.ok(target.querySelector(RESULT) === null, 'Brenna has not rolled');
  });

  it('drops the roll when the mode or the check moves', async () => {
    const { target, studio } = await mountRail([ANSWER, ANSWER]);
    await roll(target);
    await harness.setProps({ studio: { ...studio, system: system(20) } });
    await settle();
    assert.ok(target.querySelector(RESULT) === null, 'the check moved');
    await harness.setProps({ studio: { ...studio, system: system(15) } });
    await roll(target);
    assert.ok(target.querySelector(RESULT), 'rolled again');
    await harness.setProps({ studio: { ...studio, system: system(15), mode: 'simple' } });
    await settle();
    assert.ok(target.querySelector(RESULT) === null, 'the mode moved');
  });

  it('leaves the held roll as it was when a roll is cancelled', async () => {
    const { target } = await mountRail([ANSWER, { refusal: 'cancelled' }]);
    await roll(target);
    await roll(target);
    assert.equal(requests.length, 2);
    assert.equal(target.querySelector('[data-gathering-task-try-total]')?.textContent.trim(), '17');
  });

  it('scrolls the result into view and keeps focus on Roll', async () => {
    const scrolled = [];
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function scrollIntoView(options) {
      scrolled.push([this.hasAttribute('data-gathering-task-try-result'), options]);
    };
    try {
      const { target } = await mountRail([ANSWER]);
      const button = target.querySelector('[data-gathering-task-try-roll]');
      button.focus();
      await roll(target);
      assert.deepEqual(scrolled, [[true, { block: 'nearest' }]]);
      assert.ok(document.activeElement === button, 'focus stays on Roll');
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });
});
