/**
 * The gathering result card's run facts (#3883 P3b): the reason a failed run failed, its Routed
 * outcome, how many award steps it awarded, what its start used up and "nothing brought back",
 * modelled by `gatheringChatModel` from the run in memory through `gatheringRunFacts`, and drawn by
 * `buildGatheringChatContent`. Each hidden state keeps every one of them off the card, alone.
 * Assertions read keys and markers, never English.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { gatheringChatModel, keepsChatFacts } from '../src/systems/gatheringChatModel.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { blindWaitingTaskId } from '../src/systems/gatheringEngineInternals.js';
import { buildGatheringChatContent } from '../src/ui/presenters/GatheringChatCard.js';

const COMPONENTS = new Map([
  ['comp-oil', { id: 'comp-oil', name: 'Lamp Oil', img: 'icons/oil.png' }],
  ['comp-iron', { id: 'comp-iron', name: 'Iron Ore', img: 'icons/iron.png' }],
  ['comp-pick', { id: 'comp-pick', name: 'Miner Pick', img: 'icons/pick.png' }],
]);
// Every placeholder the card fills, after the key, so an assertion reads which key and which data.
const PLACEHOLDERS = ['outcome', 'event', 'face', 'below', 'n', 'm'].map(
  (name) => '{' + name + '}'
);
const localize = (key) => [key, ...PLACEHOLDERS].join('|');
const deps = { componentsById: COMPONENTS, localize };

// The new lines' markers; none of them is drawn wherever the facts are kept.
const FACT_MARKERS = Object.freeze({
  reason: 'data-gather-chat-reason',
  steps: 'data-gather-chat-steps',
  consumed: 'fabricate-gather-chat__section--consumed',
  outcome: 'fabricate-gather-chat__result',
  nothingBack: 'FABRICATE.Chat.GatherNothingBack',
});

const applied = (kind, receipt) => ({ effectId: kind, kind, phase: 'applied', receipt });

/** A failed Simple run that used up its oil and broke its pick: the run as the engine holds it. */
function failedSimpleRun() {
  return {
    id: 'run-1',
    status: 'failed',
    resolutionSnapshot: { kind: 'check', mode: 'simple' },
    checkResult: { success: false, data: { total: 4, dc: 12 }, events: [] },
    economyEvidence: {
      stamina: { charged: 4, refundedAmount: 2 },
      consumed: { items: [{ componentId: 'comp-oil', itemUuid: 'Actor.a.Item.oil', quantity: 2 }] },
    },
    executionJournal: {
      effects: [
        applied('commitGatheringEconomy', { stamina: { charged: 4 } }),
        applied('refundGatheringStamina', { refundedAmount: 2 }),
      ],
    },
  };
}

/** A Progressive run whose report reads Reached, Partial, Skipped and Not reached. */
function progressiveRun() {
  return {
    id: 'run-2',
    status: 'succeeded',
    resolutionSnapshot: { kind: 'check', mode: 'progressive' },
    checkResult: {
      success: true,
      events: null,
      resolutionMeta: {
        awardedResultIds: ['s-1', 's-2'],
        partialResultId: 's-2',
        metResultIds: ['s-3'],
        skippedResultIds: [],
        steps: [
          { id: 's-1', componentId: 'comp-iron' },
          { id: 's-2', componentId: 'comp-iron' },
          { id: 's-3', componentId: 'comp-iron' },
          { id: 's-4', componentId: 'comp-iron' },
        ],
      },
    },
    economyEvidence: { stamina: { spent: 3 } },
    executionJournal: { effects: [] },
  };
}

/** A Routed success that landed on the named outcome. */
function routedRun() {
  return {
    id: 'run-3',
    status: 'succeeded',
    resolutionSnapshot: { kind: 'check', mode: 'routed' },
    checkResult: {
      success: true,
      outcome: 'Rich seam',
      data: { total: 17, target: 12, margin: 5, outcomeId: 'tier-rich' },
      events: [],
    },
    economyEvidence: { stamina: { spent: 3 } },
    executionJournal: { effects: [] },
  };
}

function attemptOf(run, overrides = {}) {
  return {
    actor: { name: 'Aria' },
    task: { id: 'task-1', name: 'Prospect the Seam' },
    status: run.status,
    run,
    createdResults: [],
    usedTools: [
      { componentId: 'comp-pick', broken: true, itemRef: { itemUuid: 'Item.pick' } },
      { componentId: 'comp-iron', broken: false },
    ],
    checkResult: run.checkResult,
    complications: [],
    ...overrides,
  };
}

/** The markup of `html` from `marker` to the end of its section. */
function sectionOf(html, marker) {
  const start = html.indexOf(marker);
  return start === -1 ? '' : html.slice(start, html.indexOf('</section>', start));
}

const card = (attempt) => buildGatheringChatContent(gatheringChatModel(attempt, deps), localize);
const drawn = (html) =>
  Object.fromEntries(
    Object.entries(FACT_MARKERS).map(([name, mark]) => [name, html.includes(mark)])
  );

test('the reason line reads its cause key with its data, after the crafting reason label', () => {
  const cases = [
    [{ code: 'check' }, 'FABRICATE.Chat.GatherReason.Check|'],
    [{ code: 'routedOutcome', outcome: 'Thin vein' }, 'GatherReason.RoutedOutcome|Thin vein|'],
    [{ code: 'routedOutcome', outcome: null }, 'FABRICATE.Chat.GatherReason.Check|'],
    [{ code: 'routedOutside' }, 'FABRICATE.Chat.GatherReason.RoutedOutside|'],
    [{ code: 'noStep' }, 'FABRICATE.Chat.GatherReason.NoStep|'],
    [{ code: 'tool' }, 'FABRICATE.Chat.GatherReason.Tool|'],
    [{ code: 'event', events: ['Rockfall'] }, 'GatherReason.Event||Rockfall|'],
    [{ code: 'event', events: [] }, 'FABRICATE.Chat.GatherReason.EventUnnamed|'],
    [{ code: 'trigger', face: null }, 'FABRICATE.Chat.GatherReason.Trigger|'],
    [{ code: 'trigger', face: 7 }, 'GatherReason.D100Trigger|||7|'],
    [{ code: 'd100Natural1', face: 1 }, 'FABRICATE.Chat.GatherReason.D100Natural1|'],
    [{ code: 'd100Below', face: 12, below: 20 }, 'GatherReason.D100Below|||12|20|'],
  ];
  for (const [cause, expected] of cases) {
    const html = buildGatheringChatContent(
      { status: 'failed', actorName: 'Aria', facts: { cause, steps: null, usedUp: [] } },
      localize
    );
    const reason = html.match(/data-gather-chat-reason="[^"]*">([^<]*)</)?.[1] ?? '';
    assert.equal(html.match(/data-gather-chat-reason="([^"]*)"/)?.[1], cause.code, 'its code');
    assert.ok(reason.startsWith('FABRICATE.Chat.FailureReason|'), `${cause.code}: the label`);
    assert.ok(reason.includes(expected), `${cause.code} reads ${expected}, got ${reason}`);
    assert.equal(reason.includes(`: ${cause.code}`), false, `${cause.code}: never the bare code`);
  }
});

test('a generic cause, or a run that succeeded, draws no reason line', () => {
  const failed = buildGatheringChatContent(
    { status: 'failed', facts: { cause: { code: 'generic' }, usedUp: [] } },
    localize
  );
  const succeeded = buildGatheringChatContent(
    { status: 'succeeded', facts: { cause: { code: 'check' }, usedUp: [] } },
    localize
  );
  assert.equal(failed.includes(FACT_MARKERS.reason), false, 'generic names no reason');
  assert.equal(succeeded.includes(FACT_MARKERS.reason), false, 'a success has no reason');
});

test('a failed Simple run reads the check cause from the run itself', () => {
  const html = card(attemptOf(failedSimpleRun()));
  assert.ok(html.includes('FABRICATE.Chat.GatherReason.Check|'), 'the check failed');
});

test('the steps line counts Reached and Partial, not Skipped or Not reached', () => {
  const model = gatheringChatModel(attemptOf(progressiveRun()), deps);
  assert.deepEqual(model.facts.steps, { awarded: 2, total: 4 });
  const steps = card(attemptOf(progressiveRun())).match(/data-gather-chat-steps>([^<]*)</)?.[1];
  assert.equal(steps, 'FABRICATE.Chat.GatherStepsAwarded|{outcome}|{event}|{face}|{below}|2|4');
});

test('a Routed card names its outcome in the result pill, never its id', () => {
  const html = card(attemptOf(routedRun()));
  const pill = html.match(/fabricate-gather-chat__result[^"]*">(?:<i[^>]*><\/i>)?([^<]*)</)?.[1];
  assert.equal(pill, 'Rich seam');
  assert.ok(html.includes('fabricate-gather-chat__result--success'), 'in the success tone');
  assert.equal(html.includes('tier-rich'), false, 'the outcome id is never printed');
});

test('a run that is not Routed draws no outcome pill', () => {
  assert.equal(card(attemptOf(progressiveRun())).includes(FACT_MARKERS.outcome), false);
});

test('one Consumed section lists what the start used up; broken tools stay apart', () => {
  const html = card(attemptOf(failedSimpleRun()));
  const sections = html.match(/<section class="[^"]*"/g) ?? [];
  const consumed = sectionOf(html, FACT_MARKERS.consumed);
  const tools = sectionOf(html, 'fabricate-gather-chat__section--tools');
  assert.equal(sections.filter((s) => s.includes('--consumed')).length, 1, 'one Consumed section');
  assert.ok(consumed.includes('FABRICATE.Chat.Consumed|'), 'crafting’s Consumed heading');
  assert.ok(consumed.includes('2× Lamp Oil'), 'the oil the start used up');
  assert.equal(consumed.includes('Miner Pick'), false, 'a broken tool is not consumed');
  assert.ok(tools.includes('Miner Pick'), 'the broken tool stays under Tools Broken');
  assert.equal(html.includes('Iron Ore'), false, 'an unbroken tool is never listed');
});

test('a failed run that brought nothing back says so; one that brought something does not', () => {
  const empty = card(attemptOf(failedSimpleRun()));
  const awarded = card(
    attemptOf(failedSimpleRun(), {
      createdResults: [{ componentId: 'comp-iron', itemUuid: 'Item.i', quantity: 1 }],
    })
  );
  assert.ok(empty.includes(FACT_MARKERS.nothingBack), 'nothing brought back');
  assert.equal(empty.includes('FABRICATE.Chat.GatherNothing|'), false, 'not the success line');
  assert.equal(awarded.includes(FACT_MARKERS.nothingBack), false, 'an award is listed instead');
});

test('with no hidden state the card draws every new line', () => {
  const failed = drawn(card(attemptOf(failedSimpleRun())));
  assert.deepEqual(
    { reason: failed.reason, consumed: failed.consumed, nothingBack: failed.nothingBack },
    { reason: true, consumed: true, nothingBack: true }
  );
  assert.equal(drawn(card(attemptOf(progressiveRun()))).steps, true, 'the steps line');
  assert.equal(drawn(card(attemptOf(routedRun()))).outcome, true, 'the outcome pill');
});

// One state per test, the others off, against each run that draws a line.
const HIDDEN_STATES = Object.freeze({
  'an opaque place': { opaqueBlind: true },
  'a hidden task identity': { identityHidden: true },
  'a run that started blind, whose check was secret': { startedBlind: true },
});
const NONE_DRAWN = Object.freeze(
  Object.fromEntries(Object.keys(FACT_MARKERS).map((name) => [name, false]))
);

for (const [state, flags] of Object.entries(HIDDEN_STATES)) {
  test(`${state} keeps every run fact off the card`, () => {
    for (const run of [failedSimpleRun(), progressiveRun(), routedRun()]) {
      const attempt = attemptOf(run, flags);
      assert.equal(gatheringChatModel(attempt, deps).facts, null, `${run.id}: no facts`);
      assert.deepEqual(drawn(card(attempt)), NONE_DRAWN, `${run.id}: no new line`);
    }
  });
}

test('a check result recorded blind keeps every run fact off the card', () => {
  for (const run of [failedSimpleRun(), progressiveRun(), routedRun()]) {
    const attempt = attemptOf(run, { checkResult: { ...run.checkResult, blind: true } });
    assert.equal(keepsChatFacts(attempt), true, `${run.id}: kept`);
    assert.deepEqual(drawn(card(attempt)), NONE_DRAWN, `${run.id}: no new line`);
  }
});

test('a hidden card keeps today’s verdict, events and broken tools', () => {
  const run = failedSimpleRun();
  run.checkResult.events = [{ name: 'Rockfall', img: 'icons/rock.png' }];
  const html = card(attemptOf(run, { opaqueBlind: true, identityHidden: true }));
  assert.ok(html.includes('FABRICATE.Chat.GatherFailure|'), 'the verdict');
  assert.ok(html.includes('Rockfall'), 'the event that fired');
  assert.ok(html.includes('Miner Pick'), 'the broken tool');
});

// The engine's wiring: a timed run that started blind completes on the GM's client, where the
// place no longer reads as opaque, so only the start's blind marker keeps the facts off.
test('a timed run that started blind posts no run facts from the GM’s client', async () => {
  const posted = [];
  Reflect.set(globalThis, 'ChatMessage', {
    create: async (data) => {
      posted.push(data);
    },
    getSpeaker: () => ({ alias: 'Aria' }),
  });
  const engine = new GatheringEngine({
    systemManager: { getItems: () => [...COMPONENTS.values()] },
  });
  const run = failedSimpleRun();
  const terminal = (waitingRun) =>
    engine._terminalStart({
      viewer: { isGM: true },
      actor: { name: 'Aria' },
      system: { id: 'sys-1', features: { chatOutput: true } },
      environment: { id: 'env-1', selectionMode: 'blind' },
      task: { id: 'task-1', name: 'Prospect the Seam' },
      status: 'failed',
      run,
      createdResults: [],
      usedTools: [],
      checkResult: run.checkResult,
      initiatedBy: 'timed',
      waitingRun,
    });
  await terminal({ taskId: 'task-1' });
  await terminal({ taskId: blindWaitingTaskId({ id: 'env-1' }) });
  assert.equal(posted.length, 2, 'both post a card');
  assert.equal(posted[0].content.includes(FACT_MARKERS.reason), true, 'a targeted start: facts');
  assert.deepEqual(drawn(posted[1].content), NONE_DRAWN, 'a blind start: none');
});

// Review round (N1, D2, D3, U3, C3, T2): names, a pending choice, one step, the failed card's
// order, a run that keeps its check result only on itself, and the empty success line.

/** The card's used-up, gathered and broken-tool names for `components`, from records that name
 *  their item as the run recorded it. */
function namedCard(components, record = { name: 'Recorded Oil', img: 'icons/recorded.png' }) {
  const run = failedSimpleRun();
  run.economyEvidence.consumed.items = [{ ...record, componentId: 'comp-oil', quantity: 1 }];
  const attempt = attemptOf(run, {
    status: 'succeeded',
    createdResults: [{ ...record, componentId: 'comp-oil', quantity: 1 }],
    usedTools: [{ ...record, componentId: 'comp-oil', broken: true }],
  });
  const html = buildGatheringChatContent(
    gatheringChatModel(attempt, { componentsById: components, localize }),
    localize
  );
  return {
    usedUp: sectionOf(html, FACT_MARKERS.consumed),
    gathered: html.slice(0, html.indexOf(FACT_MARKERS.consumed)),
    tools: sectionOf(html, 'fabricate-gather-chat__section--tools'),
  };
}

test('every card item reads the name the run recorded, after its component is renamed or deleted', () => {
  const renamed = new Map([['comp-oil', { id: 'comp-oil', name: 'Renamed Oil', img: 'r.png' }]]);
  for (const [label, components] of [
    ['renamed', renamed],
    ['deleted', new Map()],
  ]) {
    const shown = namedCard(components);
    for (const [where, markup] of Object.entries(shown)) {
      assert.ok(markup.includes('Recorded Oil'), `${label}: ${where} keeps the recorded name`);
      assert.ok(markup.includes('icons/recorded.png'), `${label}: ${where} keeps its picture`);
      assert.equal(markup.includes('Renamed Oil'), false, `${label}: ${where} never the live name`);
    }
  }
});

test('an item the run did not name reads its live component, else the unknown label', () => {
  const live = namedCard(COMPONENTS, {});
  const gone = namedCard(new Map(), {});
  for (const where of ['usedUp', 'gathered', 'tools']) {
    assert.ok(live[where].includes('Lamp Oil'), `${where}: the component's name`);
  }
  assert.ok(gone.usedUp.includes('FABRICATE.Labels.UnknownComponent|'), 'an unknown item');
  assert.ok(gone.gathered.includes('FABRICATE.Labels.UnknownComponent|'), 'an unknown find');
  assert.ok(gone.tools.includes('FABRICATE.App.Gathering.Detail.UnknownTool|'), 'an unknown tool');
});

test('a run still owing a pick draws neither empty line, failed or succeeded', () => {
  const owing = (run) => ({ ...run, pendingAwardChoices: [{ id: 'choice-1', settledAt: null }] });
  const failed = card(attemptOf(owing(failedSimpleRun())));
  const succeeded = card(attemptOf(owing(routedRun())));
  assert.equal(gatheringChatModel(attemptOf(owing(routedRun())), deps).awardPending, true);
  assert.equal(failed.includes(FACT_MARKERS.nothingBack), false, 'no "nothing brought back"');
  assert.equal(succeeded.includes('FABRICATE.Chat.GatherNothing|'), false, 'no "nothing found"');
  const settled = { ...routedRun(), pendingAwardChoices: [{ id: 'choice-1', settledAt: 5 }] };
  assert.equal(gatheringChatModel(attemptOf(settled), deps).awardPending, false, 'once settled');
});

test('a success with nothing found keeps today’s empty line', () => {
  const html = card(attemptOf(routedRun()));
  assert.ok(html.includes('FABRICATE.Chat.GatherNothing|'), 'nothing was found this time');
  assert.ok(html.includes('fabricate-gather-chat--empty'), 'on the empty card');
});

test('one award step reads its own key', () => {
  const html = buildGatheringChatContent(
    { status: 'succeeded', facts: { cause: null, steps: { awarded: 1, total: 1 }, usedUp: [] } },
    localize
  );
  const steps = html.match(/data-gather-chat-steps>([^<]*)</)?.[1] ?? '';
  assert.ok(steps.startsWith('FABRICATE.Chat.GatherStepAwarded|'), steps);
});

test('a failed card draws no steps line; a success draws it in its own class', () => {
  const posted = (status, awarded) =>
    buildGatheringChatContent(
      {
        status,
        facts: { cause: { code: 'event', events: ['Rockfall'] }, steps: { awarded, total: 4 } },
      },
      localize
    );
  for (const awarded of [0, 1]) {
    const failed = posted('failed', awarded);
    assert.equal(failed.includes(FACT_MARKERS.reason), true, `the reason, ${awarded} reached`);
    assert.equal(failed.includes(FACT_MARKERS.steps), false, `no steps, ${awarded} reached`);
  }
  const succeeded = posted('succeeded', 1);
  assert.equal(succeeded.includes('class="fabricate-gather-chat__steps"'), true, 'its own class');
  assert.equal(
    /class="fabricate-gather-chat__notice"[^>]*data-gather-chat-steps/.test(succeeded),
    false
  );
});

test('a run that holds its check result only on itself reads its cause from there', () => {
  const html = card(attemptOf(failedSimpleRun(), { checkResult: undefined }));
  assert.ok(html.includes('FABRICATE.Chat.GatherReason.Check|'), 'the run’s own check failed');
});
