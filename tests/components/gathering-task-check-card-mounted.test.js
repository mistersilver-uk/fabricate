/**
 * A Simple task's inspector: the Gathering check card in the chance bar's slot, or one sentence
 * when the task needs no roll, and what each outcome gives inside "What you might find", with no
 * chance drawn. A blocked task still shows both. A Routed row's outcome tiers draw as it sends
 * them, each with its band, and a Routed or Progressive check takes the same card.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from 'svelte';

import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import { SHIPPED, importClosure } from '../helpers/publishedComponentGate.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const componentPath = 'src/ui/svelte/apps/gathering/GatheringTaskDetail.svelte';
const closure = [
  ...new Set([...importClosure(componentPath, SHIPPED), ...FOUNDRY_BRIDGE_RAW_MODULES]),
];
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-task-check-card-',
  rawModules: closure.filter((path) => path.endsWith('.js') && !path.endsWith('.svelte.js')),
  runeModules: closure.filter((path) => path.endsWith('.svelte.js')),
  compiledModules: closure.filter((path) => path.endsWith('.svelte')),
  componentPath,
});

const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const YIELD = Object.freeze({ id: 'bloom', name: 'Emberbloom', quantity: '×1d2' });
const ROLLING = Object.freeze({
  rolls: true,
  dc: 15,
  rollFormula: '1d20',
  resolvedFormula: '1d20 + 3',
  formulaResolved: true,
  skill: null,
  mandatory: true,
  optional: false,
  usable: true,
});

/** A transparent Simple task row as the listing sends it. */
const simpleTask = (overrides = {}) => ({
  id: 'slowbloom',
  name: 'Tend the Slow Bloom',
  attemptable: true,
  blockedReasons: [],
  resolutionMode: 'simple',
  successChance: null,
  check: ROLLING,
  outcomes: { success: [YIELD], failure: [{ id: 'bark', name: 'Bitterbark', quantity: '×1' }] },
  ...overrides,
});

const settle = () => new Promise((done) => setTimeout(done, 0)).then(() => flushSync());

async function mountTask(task, services = null) {
  const root = await harness.mount({
    task,
    hasTasks: true,
    environmentId: 'env-1',
    services,
  });
  await settle();
  return root;
}

const tierNames = (root) =>
  [...root.querySelectorAll(':scope [data-outcome-tier]')].map((tier) =>
    tier.querySelector('header')?.textContent.trim()
  );

describe("a Simple task's check and outcomes in its inspector", () => {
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

  it('draws the check card for a rolling task, titled for gathering, with its DC', async () => {
    const root = await mountTask(simpleTask());
    const card = root.querySelector(':scope [data-gathering-check-card="rolls"]');
    assert.ok(card, 'the check card is drawn');
    assert.ok(card.textContent.includes(localized(`${DETAIL}CheckLabel`)));
    assert.ok(card.querySelector('[data-check-dc]').textContent.includes('15'));
    assert.ok(card.querySelector('[data-check-formula]').textContent.includes('1d20 + 3'));
    assert.ok(root.querySelector(':scope [data-gathering-success-value]') === null, 'no bar');
  });

  it('lists the pass and fail tiers apart, a dice amount as its expression', async () => {
    const root = await mountTask(simpleTask());
    const ladder = root.querySelector(':scope [data-gathering-outcomes="rolls"]');
    assert.ok(ladder, 'the outcome ladder is drawn');
    const [pass, fail] = root.querySelectorAll(':scope [data-outcome-tier]');
    assert.ok(pass.textContent.includes(localized(`${DETAIL}OutcomePass`)));
    assert.ok(pass.textContent.includes('Emberbloom') && pass.textContent.includes('×1d2'));
    assert.ok(fail.textContent.includes(localized(`${DETAIL}OutcomeFail`)));
    assert.ok(fail.textContent.includes('Bitterbark'));
    assert.equal(pass.textContent.includes('Bitterbark'), false, 'the Failure set is no success');
    assert.equal(/\d+%/.test(root.textContent), false, 'no chance is drawn');
  });

  it('says a failed attempt awards nothing where the task sends no Failure set', async () => {
    const root = await mountTask(simpleTask({ outcomes: { success: [YIELD] } }));
    const fail = root.querySelectorAll(':scope [data-outcome-tier]')[1];
    assert.equal(
      fail.querySelector('[data-outcome-empty]').textContent.trim(),
      localized(`${DETAIL}OutcomeEmpty`)
    );
  });

  it('draws one sentence and one tier for a task that needs no roll', async () => {
    const root = await mountTask(
      simpleTask({ check: { rolls: false }, outcomes: { success: [YIELD] } })
    );
    const line = root.querySelector(':scope [data-gathering-check-card="no-roll"]');
    assert.ok(line.textContent.includes(localized(`${DETAIL}CheckOff`)));
    assert.ok(root.querySelector(':scope [data-recipe-section="check"]') === null, 'no card');
    assert.ok(root.querySelector(':scope [data-gathering-outcomes="no-roll"]'));
    assert.equal(tierNames(root).length, 1);
    assert.equal(/\d+%/.test(root.textContent), false, 'no chance is drawn');
  });

  it('draws no Required badge, and names how the roll compares with the DC', async () => {
    const comparison = localized('FABRICATE.App.Crafting.Check.Beat');
    const root = await mountTask(simpleTask({ check: { ...ROLLING, comparison } }));
    const card = root.querySelector(':scope [data-gathering-check-card="rolls"]');
    const head = card.querySelector('.fabricate-info-strip-head');
    assert.equal(
      head.textContent.includes(localized('FABRICATE.App.Crafting.Check.Mandatory')),
      false
    );
    assert.ok(card.querySelector('[data-check-dc]').textContent.includes(comparison));
  });

  it("refuses a check it cannot work out in the Can't attempt strip, not a second notice", async () => {
    const check = {
      ...ROLLING,
      rollFormula: '1d20 + @x',
      resolvedFormula: null,
      formulaResolved: false,
    };
    const messageKey = `${DETAIL}CheckUnavailableDetail`;
    const reason = { code: 'CHECK_UNAVAILABLE', messageKey, message: localized(messageKey) };
    const root = await mountTask(
      simpleTask({ check, attemptable: false, blockedReasons: [reason] })
    );
    const card = root.querySelector(':scope [data-gathering-check-card]');
    assert.ok(card.querySelector('[data-check-formula-error]') === null, 'no second notice');
    const formula = card.querySelector('[data-check-formula]');
    assert.ok(formula.textContent.includes('1d20 + @x'), 'the formula as crafting shows it');
    const strip = root.querySelector(':scope [data-gathering-attempt-reason]');
    const label = localized(`${DETAIL}Callout.CheckUnavailable`);
    assert.ok(strip.textContent.includes(localized(`${DETAIL}CannotAttempt`, { reason: label })));
    const cause = root.querySelector(':scope [data-gathering-blocked]');
    assert.ok(cause.textContent.includes(localized(messageKey)), 'the cause below, once');
    assert.equal(strip.textContent.includes(localized(messageKey)), false);
    const attempt = root.querySelector(':scope [data-gathering-attempt]');
    assert.equal(attempt.disabled, true);
    assert.equal(attempt.getAttribute('aria-describedby'), strip.id);
  });

  it('draws no second notice for a target it cannot work out', async () => {
    const target = { unresolved: 'The target cannot be read' };
    const check = { ...ROLLING, dc: null, target };
    const reason = { code: 'CHECK_UNAVAILABLE', messageKey: `${DETAIL}CheckUnavailableDetail` };
    const root = await mountTask(
      simpleTask({ check, attemptable: false, blockedReasons: [reason] })
    );
    assert.ok(root.querySelector(':scope [data-gathering-check-card="rolls"]'));
    assert.ok(root.querySelector(':scope [data-gathering-attempt-reason]'), 'the strip says it');
    assert.ok(root.querySelector(':scope [data-check-target-unresolved]') === null);
  });

  it('fetches no drop breakdown for a Simple task, whose outcomes ride on its row', async () => {
    const asked = [];
    const services = {
      getGatheringDropBreakdown: (args) => {
        asked.push(args.taskId);
        return null;
      },
    };
    await mountTask(simpleTask(), services);
    assert.deepEqual(asked, []);
    harness.remount();
    await mountTask(simpleTask({ check: undefined, outcomes: undefined }), services);
    assert.deepEqual(asked, ['slowbloom'], 'the control: a task without outcomes fetches');
  });

  it('keeps the check and outcomes for a blocked task, beneath its reason', async () => {
    const blockedReasons = [{ code: 'TOOL_BLOCKED', message: 'tool' }];
    const root = await mountTask(simpleTask({ attemptable: false, blockedReasons }));
    assert.ok(root.querySelector(':scope [data-gathering-attempt-reason]'), 'the reason shows');
    assert.ok(root.querySelector(':scope [data-gathering-check-card="rolls"]'));
    assert.ok(root.querySelector(':scope [data-gathering-outcomes]'));
  });
});

/** A transparent Routed task row as the listing sends it: one tier per outcome. */
const routedTask = () => ({
  ...simpleTask({ id: 'ridge', resolutionMode: 'routed' }),
  check: { ...ROLLING, ladder: 'outcomes' },
  outcomes: {
    tiers: [
      { id: 'meagre', name: 'Meagre', band: '<15', fail: true, yields: [] },
      { id: 'fair', name: 'Fair', band: '≥15, <20', fail: false, yields: [YIELD] },
      { id: 'rich', name: 'Rich', band: '≥20', fail: false, refused: true, yields: [] },
    ],
  },
});

describe("a Routed or Progressive task's check and outcomes in its inspector", () => {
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

  it('draws each Routed outcome as its row sends it, with its band, and fetches nothing', async () => {
    const asked = [];
    const services = {
      getGatheringDropBreakdown: (args) => {
        asked.push(args.taskId);
        return null;
      },
    };
    const task = routedTask();
    const root = await mountTask(task, services);
    assert.deepEqual(asked, [], 'the outcomes ride on the row');
    const tiers = [...root.querySelectorAll(':scope [data-outcome-tier]')];
    assert.deepEqual(
      tiers.map((tier) => tier.dataset.outcomeTier),
      task.outcomes.tiers.map(({ id }) => id)
    );
    const bands = tiers.map((tier) => tier.querySelector('[data-outcome-band]'));
    assert.deepEqual(
      bands.map((band) => [band.textContent.trim(), band.dataset.outcomeBand]),
      [
        [task.outcomes.tiers[0].band, 'danger'],
        [task.outcomes.tiers[1].band, 'neutral'],
        [task.outcomes.tiers[2].band, 'neutral'],
      ]
    );
    assert.ok(tiers[1].textContent.includes(YIELD.name));
    const empty = tiers.map((tier) =>
      tier.querySelector('[data-outcome-empty]')?.textContent.trim()
    );
    assert.deepEqual(empty, [
      localized(`${DETAIL}OutcomeEmpty`),
      undefined,
      localized(`${DETAIL}OutcomeNeedsSetup`),
    ]);
    assert.ok(root.querySelector(':scope [data-gathering-check-card="rolls"]'), 'the card');
    assert.ok(!root.querySelector(':scope [role="meter"], :scope [data-gathering-success]'));
  });

  it("draws a Progressive task's check card, which names no DC", async () => {
    const check = { ...ROLLING, dc: null, ladder: 'steps' };
    const task = simpleTask({ resolutionMode: 'progressive', check, outcomes: undefined });
    const root = await mountTask(task);
    const card = root.querySelector(':scope [data-gathering-check-card="rolls"]');
    assert.ok(card, 'the check card is drawn');
    assert.ok(card.querySelector('[data-check-dc]') === null, 'no DC line');
    const target = '[data-check-target], [data-check-successes-needed]';
    assert.ok(card.querySelector(target) === null, 'no target of any kind');
    assert.ok(!root.querySelector(':scope [role="meter"], :scope [data-gathering-success]'));
    assert.ok(card.querySelector('[data-check-formula]').textContent.includes('1d20 + 3'));
  });
});
