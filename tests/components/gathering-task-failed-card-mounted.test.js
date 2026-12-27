/**
 * The d100 Failure rail's failed-attempt card, mounted through the rail: its yields are the ones
 * the player's inspector lists "On a fail", and none while results on failure are off; what fails
 * the attempt, with no check trigger; the time, stamina and node the failure-cost policy really
 * spends; a forced tie's event named and a chance tie's only counted; and no events part where
 * no tie can fire.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { failureStaminaRefund } from '../../src/systems/gatheringFailureCosts.js';
import { d100FailureRoutes } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringFailureTab.js';
import { playerPreviewTask } from '../../src/ui/svelte/apps/manager/gathering-task/gatheringTaskPlayerPreviewModel.js';
import {
  GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  GATHERING_TASK_RESULTS_RAIL_PATH,
  GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
} from '../helpers/gatheringTaskResultsRailModules.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-task-failed-card-',
  rawModules: GATHERING_TASK_RESULTS_RAIL_RAW_MODULES,
  compiledModules: GATHERING_TASK_RESULTS_RAIL_COMPILED_MODULES,
  componentPath: GATHERING_TASK_RESULTS_RAIL_PATH,
});

const KEY = 'FABRICATE.Admin.Manager.Environment.Tasks.FailedCard.';
const TRY = 'FABRICATE.Admin.Manager.Environment.Tasks.Try.';
const DETAIL = 'FABRICATE.App.Gathering.Detail.';
const COMPONENTS = [
  { id: 'cap', name: 'Frostcap', img: '' },
  { id: 'bark', name: 'Bitterbark', img: '' },
];
const EVENTS = [
  { id: 'wolves', name: 'Wolves on the Ridge', dropRate: 20 },
  { id: 'storm', name: 'Sudden Squall', dropRate: 10 },
  { id: 'quiet', name: 'Quiet Snowfall', dropRate: 30, enabled: false },
];
const FORCED = { id: 'tie-wolves', eventId: 'wolves', mode: 'forced' };
const CHANCE = { id: 'tie-storm', eventId: 'storm', mode: 'chance', value: 25 };
const OFF = { id: 'tie-quiet', eventId: 'quiet', mode: 'forced' };

const system = ({ policy = 'always', check = {} } = {}) => ({
  id: 's1',
  gatheringCraftingCheck: {
    enabled: true,
    failureResultPolicy: policy,
    d100: { failureRule: 'natural1' },
    ...check,
  },
});
const draft = ({ ties = [], staminaCost = 0, timeRequirement = null } = {}) => ({
  id: 't1',
  name: 'Scrape Ridge Moss',
  enabled: true,
  dropRows: [{ id: 'a', componentId: 'bark', quantity: 1, dropRate: 50, enabled: true }],
  resultGroups: [
    {
      id: 'f',
      role: 'failure',
      results: [{ id: 'r1', type: 'component', componentId: 'cap', quantity: 2 }],
    },
  ],
  failureEvents: ties,
  staminaCost,
  ...(timeRequirement && { timeRequirement }),
});

let restoreI18n;

function mountCard({
  task = draft(),
  sys = system(),
  staminaOn = false,
  nodeEconomy = null,
  rules = {},
} = {}) {
  const studio = {
    editing: task,
    editorTab: 'failure',
    mode: 'd100',
    system: sys,
    rules,
    systemConfig: { events: EVENTS },
    staminaOn,
    nodeEconomy,
    components: COMPONENTS,
    currencyUnits: [],
    trySandbox: async () => null,
  };
  return harness.mount({ studio, actors: [] });
}

const cardOf = (target) => target.querySelector('[data-gathering-task-failed-card]');
const noteOf = (card) =>
  card.querySelector(':scope [data-gathering-task-failed-note]')?.textContent ?? '';
const failsOf = (card) =>
  [
    ...card.querySelectorAll(
      ':scope [data-gathering-task-failed-fails] .manager-gathering-task-failed-card-route'
    ),
  ].map((node) => node.textContent.trim());
const trigger = (id, effects) => ({
  id,
  label: `Trigger label ${id}`,
  condition: { type: 'd100Face', operator: '<=', value: 5 },
  outcome: 'failure',
  ...effects,
});
const triggered = (triggers, d100 = { failureRule: 'natural1' }) =>
  system({ check: { d100: { ...d100, checkBreakage: { triggers } } } });
const chip = (card, id) => card.querySelector(`[data-gathering-task-failed-chip="${id}"]`);
const yieldNames = (card) =>
  [
    ...card.querySelectorAll(':scope [data-gathering-task-failed-yields] .fab-outcome-yield-name'),
  ].map((node) => node.textContent.trim());

describe("the d100 Failure rail's failed-attempt card", () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  afterEach(() => harness.remount());
  after(() => {
    restoreI18n?.();
    harness.teardown();
  });

  it("lists the yields the player's inspector lists on a fail, and none when the policy forbids them", async () => {
    const card = cardOf(await mountCard());
    const row = playerPreviewTask({
      task: draft(),
      mode: 'd100',
      system: system(),
      components: COMPONENTS,
      localize: (key) => key,
    });
    assert.deepEqual(
      yieldNames(card),
      row.failureYields.map((item) => item.name),
      "the card's yields are the player row's"
    );
    assert.deepEqual(yieldNames(card), ['Frostcap'], 'the control: the Failure set is listed');
    harness.remount();
    const off = cardOf(await mountCard({ sys: system({ policy: 'never' }) }));
    assert.deepEqual(yieldNames(off), [], 'results on failure off list no Failure set');
    assert.ok(mentions(off.textContent, `${DETAIL}OutcomeEmpty`), 'it awards nothing, said so');
    assert.ok(!off.textContent.includes('Frostcap'));
  });

  it('says what fails the attempt, and never a check trigger', async () => {
    const triggers = [{ id: 'x', outcome: 'failure', when: 'natural', value: 2 }];
    const sys = system({
      check: { d100: { failureRule: 'natural1', checkBreakage: { triggers } } },
    });
    assert.equal(
      d100FailureRoutes(sys.gatheringCraftingCheck, {}).triggers,
      1,
      'the precondition: the system fails an attempt by its trigger too'
    );
    const card = cardOf(await mountCard({ sys }));
    const routes = [
      ...card.querySelectorAll(
        ':scope [data-gathering-task-failed-fails] .manager-gathering-task-failed-card-route'
      ),
    ].map((node) => node.textContent.trim());
    assert.deepEqual(routes, [rendered(`${TRY}FailsNatural1`)], 'the rule alone, no trigger');
    assert.ok(!mentions(card.textContent, `${TRY}FailsTrigger`), 'no trigger is named');
  });

  it('names an event a forced tie makes happen, and only counts one a chance tie may fire', async () => {
    const card = cardOf(await mountCard({ task: draft({ ties: [FORCED, CHANCE, OFF] }) }));
    const named = [...card.querySelectorAll('[data-gathering-task-failed-event]')];
    assert.deepEqual(
      named.map((node) => node.textContent.includes('Wolves on the Ridge')),
      [true],
      'the forced tie is named, once'
    );
    assert.ok(!card.textContent.includes('Sudden Squall'), "the chance tie's event is not named");
    assert.ok(!card.textContent.includes('Quiet Snowfall'), 'a switched-off event is not named');
    const chance = card.querySelector('[data-gathering-task-failed-chance]');
    assert.equal(chance.textContent.trim(), rendered(`${KEY}ChanceOne`));
  });

  it('draws no events part while no tie can fire', async () => {
    const none = cardOf(await mountCard());
    assert.ok(none.querySelector('[data-gathering-task-failed-events]') === null, 'no ties');
    harness.remount();
    const zero = { ...CHANCE, value: -100 };
    const dead = cardOf(await mountCard({ task: draft({ ties: [OFF, zero] }) }));
    assert.ok(
      dead.querySelector('[data-gathering-task-failed-events]') === null,
      'a switched-off event and a chance shifted to nothing cannot fire'
    );
    harness.remount();
    const control = cardOf(await mountCard({ task: draft({ ties: [CHANCE] }) }));
    assert.ok(control.querySelector('[data-gathering-task-failed-events]'), 'the control');
  });

  it('states the stamina and node the failure-cost policy spends, as the engine settles them', async () => {
    const pool = { enabled: true, max: 3 };
    const nodeEconomy = { enabled: true };
    for (const [failureStamina, failureDepletesNode] of [
      ['full', true],
      ['half', false],
      ['none', true],
    ]) {
      const sys = system({ check: { failureStamina, failureDepletesNode } });
      const task = { ...draft({ staminaCost: 5 }), nodes: pool };
      const card = cardOf(await mountCard({ task, sys, staminaOn: true, nodeEconomy }));
      const spent = 5 - failureStaminaRefund(5, failureStamina);
      const stamina = chip(card, 'stamina').textContent.trim();
      assert.equal(
        stamina,
        spent > 0
          ? rendered(`${KEY}Stamina`, { spent: String(spent) })
          : rendered(`${KEY}StaminaNone`),
        `${failureStamina}: the stamina it spends`
      );
      const note = card.querySelector('[data-gathering-task-failed-note]').textContent;
      const sentence = {
        full: 'NoteStaminaFull',
        half: 'NoteStaminaHalf',
        none: 'NoteStaminaNone',
      };
      const said = rendered(`${KEY}${sentence[failureStamina]}`, {
        cost: '5',
        spent: String(spent),
        ...(failureStamina === 'half' && { charged: '5', back: '2' }),
      });
      assert.ok(note.includes(said), `${failureStamina}: the policy's sentence`);
      if (failureStamina === 'half') {
        // An odd cost splits unevenly: 5 charged, 2 back, so the chip's net is the larger 3.
        assert.equal(spent, 3, 'the engine keeps the larger half');
        assert.equal(stamina, rendered(`${KEY}Stamina`, { spent: '3' }), 'the chip is the net');
      }
      const node = failureDepletesNode ? 'NodeSpent' : 'NodeKept';
      assert.equal(chip(card, 'node').textContent.trim(), rendered(`${KEY}${node}`));
      assert.ok(note.includes(rendered(`${KEY}Note${node}`)));
      harness.remount();
    }
  });

  it('draws no stamina or node chip where neither economy is on, and the time it takes', async () => {
    const task = draft({ staminaCost: 5, timeRequirement: { hours: 6 } });
    const card = cardOf(await mountCard({ task }));
    assert.ok(chip(card, 'stamina') === null, 'stamina off draws no stamina chip');
    assert.ok(chip(card, 'node') === null, 'no pool draws no node chip');
    assert.ok(!mentions(chip(card, 'time').textContent, `${KEY}Immediate`), 'a timed task');
    harness.remount();
    const now = cardOf(await mountCard());
    assert.ok(mentions(chip(now, 'time').textContent, `${KEY}Immediate`), 'the control');
  });

  it('reads a pool taken on success as kept on every failure, and one taken on start by the policy', async () => {
    const nodeEconomy = { enabled: true };
    const cases = [
      ['onStart', true, 'NodeSpent'],
      ['onStart', false, 'NodeKept'],
      ['onSuccess', true, 'NodeKept'],
      ['onSuccess', false, 'NodeKept'],
    ];
    for (const [depletionTiming, failureDepletesNode, word] of cases) {
      const task = { ...draft(), nodes: { enabled: true, max: 3, depletionTiming } };
      const sys = system({ check: { failureDepletesNode } });
      const card = cardOf(await mountCard({ task, sys, nodeEconomy }));
      const label = `${depletionTiming}, policy ${failureDepletesNode ? 'on' : 'off'}`;
      assert.equal(chip(card, 'node').textContent.trim(), rendered(`${KEY}${word}`), label);
      assert.ok(noteOf(card).includes(rendered(`${KEY}Note${word}`)), `${label}: the sentence`);
      harness.remount();
    }
  });

  it('says some failed rolls change the costs where a failing trigger has a stamina or node effect', async () => {
    const effects = {
      stamina: { stamina: { mode: 'refundAll' } },
      change: { stamina: { mode: 'change', amount: 2 } },
      node: { depletesNode: true },
    };
    for (const [kind, effect] of Object.entries(effects)) {
      const sys = triggered([trigger(`t-${kind}`, effect)]);
      const card = cardOf(await mountCard({ sys }));
      assert.ok(mentions(noteOf(card), `${KEY}NoteTriggers`), `${kind}: the sentence`);
      assert.ok(!card.textContent.includes(`Trigger label t-${kind}`), `${kind}: no trigger named`);
      harness.remount();
    }
    const plain = cardOf(await mountCard({ sys: triggered([trigger('t-plain', {})]) }));
    assert.ok(
      !mentions(noteOf(plain), `${KEY}NoteTriggers`),
      'the control: no effect, no sentence'
    );
  });

  it("counts a failing trigger's forced event in the chance line, never naming it", async () => {
    const sys = triggered([trigger('t-event', { forceEventId: 'storm' })]);
    const card = cardOf(await mountCard({ sys }));
    const chance = card.querySelector(':scope [data-gathering-task-failed-chance]');
    assert.equal(chance?.textContent.trim(), rendered(`${KEY}ChanceOne`));
    assert.ok(!card.textContent.includes('Sudden Squall'), 'the event is not named');
    assert.ok(!card.textContent.includes('Trigger label t-event'), 'nor the trigger');
    assert.ok(!mentions(noteOf(card), `${KEY}NoteTriggers`), 'an event alone changes no cost');
  });

  it('says a task that consumes items still uses them up', async () => {
    const consumedRequirements = [
      {
        id: 'c1',
        options: [{ id: 'o1', quantity: 1, match: { type: 'component', componentId: 'bark' } }],
      },
    ];
    const card = cardOf(await mountCard({ task: { ...draft(), consumedRequirements } }));
    assert.ok(mentions(noteOf(card), `${KEY}NoteConsumed`), 'the sentence');
    harness.remount();
    const none = cardOf(await mountCard());
    assert.ok(!mentions(noteOf(none), `${KEY}NoteConsumed`), 'the control');
  });

  it('lists a breaking tool where the task requires one and the rules fail on a break', async () => {
    const task = { ...draft(), toolIds: ['tool-axe'] };
    const breaks = cardOf(await mountCard({ task }));
    assert.deepEqual(failsOf(breaks), [
      rendered(`${TRY}FailsNatural1`),
      rendered(`${KEY}FailsToolBreak`),
    ]);
    harness.remount();
    const despite = cardOf(
      await mountCard({ task, rules: { toolBreakagePolicy: 'successDespiteBreak' } })
    );
    assert.deepEqual(failsOf(despite), [rendered(`${TRY}FailsNatural1`)], 'success despite break');
    harness.remount();
    const toolless = cardOf(await mountCard());
    assert.deepEqual(failsOf(toolless), [rendered(`${TRY}FailsNatural1`)], 'no tool required');
  });

  it('draws no Fails on part where only a trigger fails the attempt, the reading above stating it', async () => {
    const sys = triggered([trigger('t-only', {})], { failureRule: 'none' });
    const card = cardOf(await mountCard({ sys }));
    assert.ok(card, 'the card still draws');
    assert.ok(card.querySelector(':scope [data-gathering-task-failed-fails]') === null);
  });

  it('reads no tie where only an event fails the attempt, as the engine reads none', async () => {
    const sys = system({ check: { d100: { failureRule: 'none' } } });
    const rules = { eventPolicy: 'failureWithEvent' };
    const card = cardOf(await mountCard({ sys, rules, task: draft({ ties: [FORCED] }) }));
    assert.deepEqual(failsOf(card), [rendered(`${TRY}FailsEvent`)], 'the event route alone');
    assert.ok(card.querySelector(':scope [data-gathering-task-failed-events]') === null, 'no ties');
  });

  it('names the threshold bar exactly', async () => {
    const sys = system({ check: { d100: { failureRule: 'threshold', failureBelow: 12 } } });
    const card = cardOf(await mountCard({ sys }));
    assert.deepEqual(failsOf(card), [rendered(`${TRY}FailsBelow`, { below: '12' })]);
  });
});
