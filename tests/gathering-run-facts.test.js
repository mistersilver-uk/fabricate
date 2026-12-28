/**
 * `gatheringRunFacts`, the one reader of a finished gathering run, on record shapes copied from
 * real stored runs (Foundry rows GA65, GA96, GA101, GA106 and GA116), with invented ids and names.
 * Each test names the break that must fail it.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringRunFacts } from '../src/ui/presenters/gatheringRunFacts.js';

const PLAYER = { id: 'player', isGM: false };
const GM = { id: 'gm', isGM: true };
const mapItem = (entry) => ({
  name: entry?.name ?? (entry?.componentId ? `component ${entry.componentId}` : null),
  componentId: entry?.componentId ?? null,
  quantity: entry?.quantity ?? null,
});
const facts = (run, viewer = PLAYER, task = null) =>
  gatheringRunFacts(run, { viewer, mapItem, task });

const applied = (kind, receipt, planned = null) => ({ kind, planned, phase: 'applied', receipt });
const nodeTaken = (consumed = 1) => ({
  taskId: 'task-moss',
  scope: 'environment',
  consumed,
  remaining: 2,
  authoritative: true,
});
const economy = ({ stamina = { spent: 4, base: 4, charged: 4 }, node = null, startNode } = {}) =>
  applied(
    'commitGatheringEconomy',
    { node, stamina, ...(startNode !== undefined && { startNode }) },
    { phase: 'timedMaturity' }
  );

/** A finished Simple run as GA65 stores one: a failed check, half the stamina back. */
function simpleRun({ status = 'failed', effects = [], checkResult = {}, ...rest } = {}) {
  return {
    id: 'run-simple',
    status,
    taskId: 'task-moss',
    resolutionSnapshot: { kind: 'check', mode: 'simple' },
    checkResult: {
      value: 1,
      success: status !== 'failed',
      data: { total: 1, target: 15, margin: -14 },
      events: [],
      eventPolicy: 'successWithEvent',
      ...checkResult,
    },
    executionJournal: { intent: { status }, effects },
    economyEvidence: { stamina: { cost: 4 }, nodes: { current: 3, max: 3 } },
    usedTools: [],
    ...rest,
  };
}

/** A Progressive run as GA116 stores one, with the award report on its check result. */
function progressiveRun(meta, { status = 'succeeded', ...rest } = {}) {
  return {
    id: 'run-steps',
    status,
    taskId: 'task-moss',
    resolutionSnapshot: { kind: 'check', mode: 'progressive' },
    checkResult: { success: true, value: 9, data: { total: 9 }, resolutionMeta: meta },
    executionJournal: { effects: [economy({ stamina: null })] },
    economyEvidence: { stamina: null },
    ...rest,
  };
}

const STEPS = ['step-herb', 'step-root', 'step-bark', 'step-resin'].map((id) => ({
  id,
  componentId: id.replace('step-', 'comp-'),
}));
const ids = (steps) => steps.map((step) => [step.id, step.state]);

describe('what a run spent', () => {
  it('reads net stamina from the receipts: charged 4, refunded 2', () => {
    // Break: read `economyEvidence.stamina`, the gross listing cost of 4.
    const run = simpleRun({
      effects: [economy(), applied('refundGatheringStamina', { refundedAmount: 2 })],
    });
    assert.equal(facts(run).spent.stamina, 2);
  });

  it("counts a trigger's extra charge in the net", () => {
    // Break: net stamina ignoring `extraCharged`.
    const run = simpleRun({
      effects: [
        economy(),
        applied('refundGatheringStamina', { refundedAmount: 0, extraCharged: 2 }),
      ],
    });
    assert.equal(facts(run).spent.stamina, 6);
  });

  it('shows the node the start took, which the terminal receipt keeps as startNode', () => {
    // Break: read only the terminal receipt's `node`, which is null for a node taken at the start.
    const run = simpleRun({ status: 'succeeded', effects: [economy({ startNode: nodeTaken() })] });
    assert.deepEqual(facts(run).spent, { stamina: 4, node: 1 });
  });

  it('leaves out a node that was given back', () => {
    // Break: ignore the restore receipt, and the given-back node reads as spent.
    const run = simpleRun({
      effects: [
        economy({ startNode: nodeTaken() }),
        applied('restoreGatheringNode', { restored: 1, remaining: 3 }),
      ],
    });
    assert.equal(facts(run).spent.node, null);
  });

  it('shows no node for a run recorded before startNode, never minus one or zero', () => {
    // Break: show the node count whatever it is, so the old run reads -1 (or 0).
    const run = simpleRun({
      effects: [economy(), applied('restoreGatheringNode', { restored: 1, remaining: 3 })],
    });
    assert.equal(facts(run).spent.node, null);
  });

  it('shows no node for an onSuccess pool whose attempt failed', () => {
    const run = simpleRun({ effects: [economy({ startNode: null })] });
    assert.deepEqual(facts(run).spent, { stamina: 4, node: null });
  });

  it('reads a cancelled run from its start receipt, and its used-up items once', () => {
    // GA96's cancelled run keeps its start journal, which lists the same herb twice over.
    const herb = { itemUuid: 'Actor.a.Item.h', name: 'Pale herb', quantity: 1 };
    const run = {
      id: 'run-cancelled',
      status: 'cancelled',
      executionJournal: {
        effects: [
          applied('consumeIngredients', { items: [herb] }),
          applied(
            'commitGatheringEconomy',
            { node: nodeTaken(), stamina: { spent: 4, base: 4, charged: 4 } },
            { phase: 'waitingStart' }
          ),
        ],
      },
      economyEvidence: { consumed: { items: [herb] } },
    };
    const read = facts(run);
    assert.deepEqual(read.spent, { stamina: 4, node: 1 });
    assert.deepEqual(
      read.usedUp.map((item) => item.name),
      ['Pale herb'],
      'counted once'
    );
    assert.deepEqual(read.steps, [], 'a cancelled run reached no step');
  });

  it('reads no used-up items from an opaque count', () => {
    const run = simpleRun({ economyEvidence: { consumed: { count: 2 } } });
    assert.deepEqual(facts(run).usedUp, []);
  });
});

describe('Progressive steps', () => {
  it('reads highest-only as Skipped, Skipped, Reached, then Not reached', () => {
    // Break: derive the states from the receipts, which list only the granted step.
    const meta = {
      awardedResultIds: ['step-bark'],
      metResultIds: ['step-herb', 'step-root'],
      skippedResultIds: [],
      partialResultId: null,
      haltedResultId: 'step-resin',
      steps: STEPS,
    };
    assert.deepEqual(ids(facts(progressiveRun(meta)).steps), [
      ['step-herb', 'skipped'],
      ['step-root', 'skipped'],
      ['step-bark', 'reached'],
      ['step-resin', 'notReached'],
    ]);
  });

  it('reads the partial step as Partial', () => {
    // Break: ignore `partialResultId`, and the partial step reads as Reached.
    const meta = {
      awardedResultIds: ['step-herb', 'step-root'],
      partialResultId: 'step-root',
      skippedResultIds: ['step-bark'],
      steps: STEPS.slice(0, 3),
    };
    assert.deepEqual(ids(facts(progressiveRun(meta)).steps), [
      ['step-herb', 'reached'],
      ['step-root', 'partial'],
      ['step-bark', 'skipped'],
    ]);
  });

  it('says an event voided the award instead of listing steps', () => {
    // Break: ignore `voidedBy`, and the voided steps read as Reached.
    const meta = { awardedResultIds: ['step-herb'], voidedBy: 'event', steps: STEPS };
    const read = facts(progressiveRun(meta, { status: 'failed' }));
    assert.equal(read.voidedBy, 'event');
    assert.deepEqual(read.steps, []);
  });

  it('says a broken tool voided an award the total had reached', () => {
    // Break: read "nothing awarded" from `createdResults`, which a voided run leaves empty, so the
    // cause reads as the check.
    const meta = { awardedResultIds: ['step-herb'], steps: STEPS };
    const run = progressiveRun(meta, {
      status: 'failed',
      createdResults: [],
      usedTools: [{ componentId: 'comp-pick', broken: true }],
    });
    const read = facts(run);
    assert.equal(read.voidedBy, 'tool');
    assert.deepEqual(read.cause, { code: 'tool' });
  });

  it("follows the run's own steps after the live task is reordered and renamed", () => {
    // Break: read the task, which now lists other steps in another order.
    const meta = { awardedResultIds: ['step-herb'], steps: STEPS.slice(0, 2) };
    const task = {
      resolutionMode: 'progressive',
      resultGroups: [{ id: 'set', results: [{ id: 'step-new', componentId: 'comp-new' }] }],
    };
    assert.deepEqual(ids(facts(progressiveRun(meta), PLAYER, task).steps), [
      ['step-herb', 'reached'],
      ['step-root', 'notReached'],
    ]);
  });

  it('lists a run recorded before its steps from its task, in its kept order', () => {
    const meta = { awardedResultIds: ['step-root'], resultOrder: ['step-root', 'step-herb'] };
    const task = {
      resolutionMode: 'progressive',
      resultGroups: [{ id: 'set', results: STEPS.slice(0, 2) }],
    };
    assert.deepEqual(ids(facts(progressiveRun(meta), PLAYER, task).steps), [
      ['step-root', 'reached'],
      ['step-herb', 'notReached'],
    ]);
  });

  it('reads a stored `events: null` as no events', () => {
    const run = progressiveRun({ awardedResultIds: ['step-herb'], steps: STEPS });
    run.checkResult.events = null;
    run.checkResult.eventPolicy = null;
    assert.deepEqual(facts(run).events, []);
  });
});

describe('why a failed run failed', () => {
  const cause = (run) => facts(run).cause;

  it('names a trigger without naming it, before the check it forced', () => {
    // Break: swap the trigger and check branches, and a forced failure reads as the check.
    const run = simpleRun({
      checkResult: { data: { forcedOutcome: 'failure', triggerLabel: 'Snapped twig' } },
    });
    assert.deepEqual(cause(run), { code: 'trigger', face: null });
  });

  it('reads a Routed trigger as a trigger, not as the outcome it routed to', () => {
    const run = simpleRun({
      resolutionSnapshot: { kind: 'check', mode: 'routed' },
      checkResult: { success: false, outcome: 'Ruined', data: { forcedOutcome: 'failure' } },
    });
    assert.equal(cause(run).code, 'trigger');
  });

  it('keeps the d100 rule its own cause, with its face', () => {
    const run = simpleRun({
      checkResult: { provider: 'd100', failedBy: { rule: 'natural1', below: 2, face: 1 } },
    });
    assert.deepEqual(cause(run), { code: 'd100Natural1', face: 1, below: 2 });
  });

  it('names a failed Simple check', () => {
    assert.equal(cause(simpleRun()).code, 'check');
  });

  it('names the Routed outcome a check landed on, and one outside every outcome', () => {
    const routed = (data, outcome) =>
      simpleRun({
        resolutionSnapshot: { kind: 'check', mode: 'routed' },
        checkResult: { success: false, outcome, data },
      });
    assert.deepEqual(cause(routed({ outcomeId: 'tier-ruined' }, 'Ruined')), {
      code: 'routedOutcome',
      outcome: 'Ruined',
    });
    assert.equal(cause(routed({}, null)).code, 'routedOutside');
  });

  it('names a Progressive total that reached no step', () => {
    const run = progressiveRun({ awardedResultIds: [], steps: STEPS }, { status: 'failed' });
    assert.equal(cause(run).code, 'noStep');
  });

  it('reads the event, not the check, when a Simple check passed and an event failed it', () => {
    // Break: swap the event and check branches; or read the event as a trigger.
    const run = simpleRun({
      checkResult: {
        success: true,
        events: [{ id: 'ev', name: 'Rockslide' }],
        eventPolicy: 'failureWithEvent',
      },
    });
    assert.deepEqual(cause(run), { code: 'event', events: ['Rockslide'] });
  });

  it('reads the event when a Routed check passed and an event failed it', () => {
    const run = simpleRun({
      resolutionSnapshot: { kind: 'check', mode: 'routed' },
      checkResult: {
        success: true,
        outcome: 'Plenty',
        data: { outcomeId: 'tier-plenty' },
        events: [{ id: 'ev', name: 'Rockslide' }],
        eventPolicy: 'failureWithEvent',
      },
    });
    assert.equal(cause(run).code, 'event');
  });

  it('names no cause on a run that did not fail', () => {
    assert.equal(cause(simpleRun({ status: 'succeeded' })), null);
  });

  it('answers a code only, never a sentence or the trigger', () => {
    // Break: pass the record's trigger fields through into the cause.
    const run = simpleRun({
      checkResult: {
        failedBy: { rule: 'trigger', face: 7, triggerId: 'trig', label: 'Snapped twig' },
        provider: 'd100',
      },
    });
    assert.deepEqual(
      Object.keys(cause(run)).toSorted((left, right) => left.localeCompare(right)),
      ['code', 'face']
    );
  });
});

describe('what a player and a GM are told of events', () => {
  const forced = {
    id: 'ev-ambush',
    name: 'Ambush',
    img: 'icons/ambush.svg',
    forced: true,
    dropped: true,
    roll: null,
    forcedBy: 'failure',
  };
  const run = simpleRun({ checkResult: { provider: 'd100', events: [forced] } });

  it('strips the forced marks before a player reads an event', () => {
    // Break: skip `withVisibleForcedMarks`, and the player reads `forced` and `forcedBy`.
    assert.deepEqual(facts(run, PLAYER).events, [
      { id: 'ev-ambush', name: 'Ambush', img: 'icons/ambush.svg' },
    ]);
  });

  it("keeps them for a GM, who sees the run's whole record", () => {
    assert.deepEqual(facts(run, GM).events[0], {
      id: 'ev-ambush',
      name: 'Ambush',
      img: 'icons/ambush.svg',
      forced: true,
      forcedBy: 'failure',
    });
  });
});

describe('tools and the Routed check', () => {
  it('reads tools from the receipt, else from the tools the run recorded', () => {
    const receiptTool = {
      componentId: 'comp-pick',
      itemRef: { actorUuid: 'Actor.a', itemUuid: 'Actor.a.Item.p', quantity: 1 },
      broken: true,
    };
    const fromReceipt = simpleRun({ effects: [applied('applyGatheringTools', [receiptTool])] });
    assert.deepEqual(
      facts(fromReceipt).tools.map((tool) => [tool.componentId, tool.broken]),
      [['comp-pick', true]]
    );
    const fromRun = simpleRun({
      effects: [applied('applyGatheringTools', [])],
      usedTools: [{ componentId: 'comp-saw', broken: false }],
    });
    assert.deepEqual(
      facts(fromRun).tools.map((tool) => [tool.componentId, tool.broken]),
      [['comp-saw', false]]
    );
  });

  it('gives a Routed record its executed check, for Needed and Margin', () => {
    // GA106's stored Routed success: target 12, total 31, margin 19.
    const run = simpleRun({
      status: 'succeeded',
      resolutionSnapshot: { kind: 'check', mode: 'routed' },
      checkResult: {
        success: true,
        outcome: 'Plenty',
        data: {
          dc: 12,
          total: 31,
          rollFormula: '1d1 + 30',
          resolvedFormula: '1d1 + 30',
          product: 'sum',
          direction: 'over',
          comparison: 'meet',
          target: 12,
          margin: 19,
          outcomeId: 'tier-plenty',
        },
      },
    });
    const { check } = facts(run);
    assert.ok(check, 'a Routed record carries its check');
    assert.equal(facts(simpleRun({ status: 'succeeded' })).check, null, 'a Simple one does not');
  });
});
