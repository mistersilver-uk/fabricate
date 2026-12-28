/**
 * The Journal's record of a finished gathering run draws its own facts, from real attempts: what
 * it spent, its Progressive steps with Try a roll's words, and why it failed, in a sentence that
 * never names a trigger, in the order the spec gives. A failed record whose cause is recorded
 * closes without restating it, and a run Fabricate closed reads that it did. A record whose facts
 * are withheld draws none of them. Copy is read as keys (`localizedIn`), never as wording.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import { BLIND_PLAYER } from '../helpers/gathering-blind-runs.js';
import { BAIT, consumedWorld } from '../helpers/gatheringConsumedWorld.js';
import { economyWorld } from '../helpers/gatheringEconomyWorld.js';
import { installKeyedI18n, localized, localizedIn } from '../helpers/localizedCopy.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const HISTORY = 'FABRICATE.App.Journal.History';
const STEP = 'FABRICATE.Admin.Manager.Environment.Tasks.Try';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-run-detail-gathering-facts-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

/** One finished attempt, projected for the player who owns the gatherer. */
async function record(options, { identityHidden = false, closed = false } = {}) {
  const economy = closed
    ? consumedWorld({
        requirements: [{ options: [{ quantity: 1, match: BAIT }] }],
        items: [{ id: 'bait', quantity: 2, componentId: 'comp-bait' }],
        timed: true,
        ...options,
      })
    : economyWorld({ timed: true, ...options });
  const started = await economy.start();
  // A place the GM deleted mid-run: Fabricate closes the run when it is advanced.
  if (closed) economy.world.deleteEnvironment();
  await economy.execute(started);
  const { world } = economy;
  world.actor.testUserPermission = (user, level) =>
    user?.isGM === true || (level === 'OWNER' && user?.id === BLIND_PLAYER.id);
  return new RunJournalBuilder({
    gatheringRunSource: world.runManager,
    getSystem: () => world.systems[0],
    getGatheringTask: (_environmentId, taskId) => (closed ? null : world.composedTask(taskId)),
    isGatheringIdentityHidden: () => identityHidden,
    getResultItem: () => null,
    getComponent: () => null,
    localize: (key) => key,
    nowWorldTime: () => world.clock.worldTime,
  }).buildListing({ actor: world.actor, viewer: BLIND_PLAYER }).history[0];
}

const services = { journal: { busyRunId: '', execute() {} }, getWorldTimeComponents: () => null };
const mount = (run) => harness.mount({ run, services, journal: services.journal });
const text = (target, selector) => target.querySelector(selector)?.textContent ?? '';
const stepStates = (target) =>
  [...target.querySelectorAll('[data-history-step-state]')].map((chip) => chip.textContent.trim());
/** The keys rendered under `selector`, in order. */
const keysIn = (target, selector = '*') =>
  localizedIn(text(target, selector === '*' ? ':scope' : selector)).map((entry) => entry.key);
const closingKey = (target) => keysIn(target, '[data-journal-guidance]').at(-1);
const CAUSES = [
  'trigger',
  'd100Natural1',
  'd100Below',
  'check',
  'routedOutcome',
  'routedOutside',
  'noStep',
  'event',
  'tool',
  'generic',
];

describe('a finished gathering record', () => {
  before(async () => {
    await harness.setup();
    installKeyedI18n();
  });
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('says what it spent, net of the refund, and the node its start took', async () => {
    const run = await record({ passes: false, policy: { failureStamina: 'half' } });
    const target = await mount(run);
    const spent = text(target, '[data-history-spent]');
    assert.ok(spent.includes(localized(`${HISTORY}.SpentStamina`, { n: 2 })), spent);
    assert.ok(spent.includes(localized(`${HISTORY}.SpentNode`)), 'the node the start took');
  });

  it('says why it failed, and that the check did it', async () => {
    const target = await mount(await record({ passes: false }));
    assert.ok(keysIn(target, '[data-journal-verdict]').includes(`${HISTORY}.FailedCheck`));
  });

  it('reads a forced failure as a trigger, never naming it or the check', async () => {
    // Break: swap the trigger and check branches, and the forced failure reads as the check.
    // The authority's graded answer, as a trigger that forced the failure leaves it.
    const graded = {
      success: false,
      value: 18,
      outcome: null,
      data: { total: 18, formula: '1d20', forcedOutcome: 'failure', triggerLabel: 'Snapped twig' },
    };
    const run = await record({ passes: true, graded });
    assert.equal(run.status, 'failed');
    const target = await mount(run);
    const banner = keysIn(target, '[data-journal-verdict]');
    assert.ok(banner.includes(`${HISTORY}.FailedTrigger`));
    assert.equal(target.textContent.includes('Snapped twig'), false, 'the trigger is not named');
    assert.equal(banner.includes(`${HISTORY}.FailedCheck`), false);
  });

  it('lists its Progressive steps with their words', async () => {
    const target = await mount(await record({ passes: true, mode: 'progressive' }));
    assert.ok(target.querySelector('[data-history-steps]'));
    assert.deepEqual(stepStates(target), [localized(`${STEP}.StepReached`)]);
  });

  it('says an event voided its steps, and names the event as the cause', async () => {
    // Break: ignore `voidedBy`, and the voided step reads Reached.
    const run = await record({
      passes: true,
      mode: 'progressive',
      eventPolicy: 'failureWithEvent',
    });
    const target = await mount(run);
    // Break: drop the caption, and the voided award's heading stands over nothing.
    assert.deepEqual(keysIn(target, '[data-history-items="steps"]'), [
      `${HISTORY}.AwardSteps`,
      `${HISTORY}.NoStepAwarded`,
    ]);
    assert.equal(
      text(target, '[data-history-steps-voided]'),
      localized(`${HISTORY}.NoStepAwarded`)
    );
    assert.deepEqual(stepStates(target), []);
    const cause = localizedIn(text(target, '[data-journal-verdict]')).find(
      (entry) => entry.key === `${HISTORY}.FailedEvent`
    );
    assert.ok(cause?.data.event.includes('Rockfall'), 'the event is named in the banner');
  });

  it('draws none of its facts when its identity is hidden', async () => {
    // Break: drop the withheld guard, and the hidden record draws its spend and steps.
    const run = await record({ passes: true, mode: 'progressive' }, { identityHidden: true });
    const target = await mount(run);
    for (const selector of [
      '[data-history-spent]',
      '[data-history-steps]',
      '[data-history-items="events"]',
      '[data-history-items="used-up"]',
    ]) {
      assert.equal(Boolean(target.querySelector(selector)), false, selector);
    }
  });

  it('lists four step states as four chips, in the order recorded', async () => {
    // Break: read every step as Reached, and the four chips read alike.
    const run = await record({ passes: true, mode: 'progressive' });
    const states = ['reached', 'partial', 'skipped', 'notReached'];
    const steps = states.map((state, index) => ({ id: `s${index}`, name: `Step ${index}`, state }));
    const target = await mount({ ...run, gatheringFacts: { ...run.gatheringFacts, steps } });
    assert.deepEqual(
      stepStates(target),
      ['StepReached', 'StepPartial', 'StepSkipped', 'StepNotReached'].map((key) =>
        localized(`${STEP}.${key}`)
      )
    );
  });

  it('draws its facts in order: steps, spent, used up, tools, then events', async () => {
    // Break: draw the events before the tools, and the order breaks.
    const run = await record({ passes: true, mode: 'progressive' });
    const facts = {
      ...run.gatheringFacts,
      usedUp: [{ name: 'Herb', quantity: 1 }],
      tools: [{ name: 'Pick', quantity: 1, broken: false }],
      events: [{ id: 'e', name: 'Rockfall' }],
    };
    const target = await mount({ ...run, gatheringFacts: facts });
    const order = [...target.querySelectorAll('[data-history-items], [data-history-spent]')].map(
      (node) => node.getAttribute('data-history-items') ?? 'spent'
    );
    assert.deepEqual(
      order.filter((kind) => kind !== 'produced'),
      ['steps', 'spent', 'used-up', 'tools', 'events']
    );
  });

  it("wraps a broken tool's name, which carries a detail, and cuts no other card's", async () => {
    // Break: truncate every card's name, and a long broken tool's name is cut short.
    const run = await record({ passes: false });
    const tools = [
      { name: 'Miner’s Pick of the Deep Seam', quantity: 1, broken: true },
      { name: 'Hooded Lantern', quantity: 1, broken: false },
    ];
    const target = await mount({ ...run, gatheringFacts: { ...run.gatheringFacts, tools } });
    const rows = [
      ...target.querySelectorAll(':scope [data-history-items="tools"] [data-list-row]'),
    ];
    assert.deepEqual(
      rows.map((row) => row.classList.contains('is-truncated')),
      [false, true]
    );
  });

  for (const code of CAUSES) {
    it(`closes a failed record whose cause is ${code} without restating a cause`, async () => {
      // Break: drop the recorded-cause note, and the record says it failed its final check.
      const run = await record({ passes: false });
      const target = await mount({
        ...run,
        gatheringFacts: { ...run.gatheringFacts, cause: { code } },
      });
      assert.equal(closingKey(target), `${HISTORY}.ClosedFailedRecorded`);
    });
  }

  it('reads a run Fabricate closed as closed by Fabricate, with what its start used up', async () => {
    // Break: draw the cancelled kicker for it, and the closed run reads as spent when cancelled.
    const run = await record({ passes: true }, { closed: true });
    const target = await mount(run);
    assert.equal(closingKey(target), `${HISTORY}.ClosedCleared`);
    assert.equal(keysIn(target, '[data-history-items="used-up"]')[0], `${HISTORY}.UsedUp`);
    assert.ok(text(target, '[data-history-spent]').includes(localized(`${HISTORY}.SpentNode`)));
  });
});
