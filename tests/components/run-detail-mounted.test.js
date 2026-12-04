// Mounted coverage for RunDetail: the per-column "select a run" empty state.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it, before, after, afterEach } from 'node:test';

import { IngredientSet } from '../../src/models/IngredientSet.js';
import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { GatheringEngine } from '../../src/systems/GatheringEngine.js';
import { GatheringRichStateService } from '../../src/systems/GatheringRichStateService.js';
import { GatheringRunManager } from '../../src/systems/GatheringRunManager.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';
import {
  makeCraftingRun,
  makeGatheringRun,
  makeSucceededRun,
  createPersistedCraftingHistory,
  createPersistedGatheringHistory,
  createPersistedSalvageHistory,
  createPersistedFizzleHistory,
  legacyGatheringEvidence,
} from '../helpers/journal-fixtures.js';
import { assertIdentityHeader, primaryButtons } from '../helpers/playerDetailHeaderAssertions.js';
import {
  RUN_DETAIL_COMPILED_MODULES,
  RUN_DETAIL_RAW_MODULES,
  createMountedComponentHarness,
} from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-run-detail-',
  rawModules: [...RUN_DETAIL_RAW_MODULES],
  compiledModules: [...RUN_DETAIL_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/journal/RunDetail.svelte',
});

function services() {
  return { journal: { busyRunId: '', execute() {} }, getWorldTimeComponents: () => null };
}

const mount = (props) => harness.mount({ ...props, journal: props.services?.journal });

async function projectGatheringRecord(payload, status = 'succeeded', executionJournal = null) {
  const flags = {};
  const actor = {
    id: 'gatherer',
    uuid: 'Actor.gatherer',
    getFlag: (_scope, key) => flags[key],
    setFlag: async (_scope, key, value) => {
      flags[key] = JSON.parse(JSON.stringify(value));
      return actor;
    },
  };
  const manager = new GatheringRunManager({
    randomID: () => 'gathered',
    nowWorldTime: () => 100,
    getUserId: () => 'player',
  });
  await manager.createTerminalRun(
    actor,
    { craftingSystemId: 'system', environmentId: 'environment', taskId: 'forage' },
    status,
    payload
  );
  if (executionJournal)
    Object.assign(flags.gatheringRuns.history[0], {
      lifecycleVersion: 1,
      executionJournal: {
        operationId: 'gathering-operation',
        requestId: 'gathering-request',
        baseRunRevision: 0,
        ...structuredClone(executionJournal),
      },
    });
  return new RunJournalBuilder({ gatheringRunSource: new GatheringRunManager() }).buildListing({
    actor,
    viewer: { isGM: true },
  }).history[0];
}

/** Installs a DialogV2 that answers each render with `respond(options)`, and records them. */
async function withDialog(respond, body) {
  const dialogs = [];
  const priorFoundry = globalThis.foundry;
  Reflect.set(globalThis, 'foundry', {
    utils: { deepClone: (value) => ({ ...value }) },
    applications: {
      api: {
        DialogV2: class {
          constructor(options) {
            this.options = options;
          }
          render() {
            dialogs.push(this.options);
            respond(this.options);
          }
        },
      },
    },
  });
  try {
    await body(dialogs);
  } finally {
    Reflect.set(globalThis, 'foundry', priorFoundry);
  }
}

const press = (action) => (options) =>
  options.buttons.find((button) => button.action === action)?.callback?.();

describe('RunDetail mounted behavior', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  // Issue 1648, M10. An unbegun stage has no clock.
  const stageWaitingOn = (componentId, held) => {
    const route = (id, wanted) =>
      new IngredientSet({
        id,
        name: id,
        ingredientGroups: [
          {
            id: 'metal',
            name: 'Metal',
            options: [{ quantity: 1, match: { type: 'component', componentId: wanted } }],
          },
        ],
      });
    const executionSteps = [
      {
        id: 's0',
        toolIds: [],
        timeRequirement: { hours: 1 },
        ingredientSets: [route('route-iron', 'iron')],
      },
      {
        id: 's1',
        toolIds: [],
        timeRequirement: { hours: 1 },
        ingredientSets: componentId
          ? [route('route-only', componentId)]
          : [route('route-iron', 'iron'), route('route-silver', 'silver')],
      },
    ];
    const recipe = {
      id: 'recipe-1',
      name: 'Iron Sword',
      craftingSystemId: 'sys-1',
      checkTierId: null,
      steps: [{ id: 's0' }, { id: 's1' }],
      getExecutionSteps: () => executionSteps,
    };
    const run = {
      id: 'run-1',
      craftingSystemId: 'sys-1',
      recipeId: 'recipe-1',
      lifecycleVersion: 1,
      status: 'inProgress',
      startedAt: 10,
      updatedAt: 20,
      currentStepIndex: 1,
      componentSourceActorUuids: ['Actor.a'],
      steps: [
        {
          stepId: 's0',
          stepName: 'Forge',
          index: 0,
          status: 'succeeded',
          preparedConsumption: { consumedSummary: [] },
          createdResults: [],
        },
        { stepId: 's1', stepName: 'Temper', index: 1, status: 'inProgress' },
      ],
    };
    return new RunJournalBuilder({
      craftingRunManager: { getActiveRuns: () => [run], getRunHistory: () => [] },
      recipeManager: {
        getRecipe: () => recipe,
        ingredientMatchesItem: (_r, ingredient, item) => ingredient.match.componentId === item.id,
      },
      recipeVisibility: { evaluateRecipeAccess: () => ({ visible: true }) },
      getSystem: () => ({
        id: 'sys-1',
        name: 'Smithing',
        resolutionMode: 'simple',
        features: { multiStepRecipes: true },
      }),
      nowWorldTime: () => 100,
    }).buildListing({
      actor: { id: 'a', uuid: 'Actor.a', isOwner: true, items: held },
      viewer: { id: 'u', isGM: false },
    }).activeRuns[0];
  };

  const KEY = 'FABRICATE.App.Journal.';
  const NOT_RECORDED = `${KEY}History.NotRecorded`;
  const preview = (presentation, extra) =>
    makeCraftingRun({
      craftingYield: { source: 'preview', stageIndex: 0, presentation, entries: [], ...extra },
    });
  const progressive = (awardMode) =>
    preview('progressive', {
      progressive: { awardMode, stages: [{ name: 'Tonic', quantity: 2, cost: 5 }] },
    });
  const mountRun = (run) =>
    harness.mount({ run, services: services(), journal: services().journal });
  const text = (node) => node.textContent.trim();
  const factValue = (scope, label) => {
    const row = [...scope.querySelectorAll('[data-journal-fact]')].find(
      (fact) => text(fact.querySelector('.journal-fact-label')) === label
    );
    return row ? text(row.querySelector('.journal-fact-value')) : undefined;
  };

  // A run that is not iterative draws none of the workpiece hooks, and the same shared frame.
  const assertSharedFrame = (root, { type, runId, name, meta, status, guidance, started }) => {
    const detail = root.querySelector('[data-journal-detail]');
    assert.deepEqual(JSON.parse(detail.getAttribute('data-run-key')), [
      'Actor.actor-1',
      type,
      runId,
    ]);
    assert.ok(!root.querySelector('[data-workpiece], [data-iterative-idle]'));
    for (const element of root.querySelectorAll('*'))
      for (const attribute of element.getAttributeNames())
        assert.ok(!attribute.startsWith('data-iterative-'), attribute);
    const header = assertIdentityHeader(root, { primaries: 0, name });
    const spans = [...header.querySelectorAll(':scope .player-detail-header-meta > span')];
    assert.deepEqual(
      spans.map((span) => text(span)),
      [...meta, `${KEY}Status.${status}`]
    );
    assert.equal(header.querySelector('.fab-medallion-img').getAttribute('alt'), '');
    const thisRun = root.querySelector('[data-journal-this-run]');
    assert.equal(factValue(thisRun, `${KEY}About.Started`), started ?? NOT_RECORDED);
    const callout = root.querySelector('[data-journal-guidance]');
    assert.equal(callout.getAttribute('data-callout-tone'), 'neutral');
    assert.equal(text(callout), guidance);
    return header;
  };

  const CRAFTING = {
    type: 'crafting',
    runId: 'run-craft-1',
    name: 'Healing Potion',
    meta: ['Alchemy', 'Standard (DC)'],
    status: 'inProgress',
    guidance: `${KEY}WhatToExpect.Crafting`,
  };

  it('draws a crafting run waiting on its check: disabled actions, two stage bars, one current stage', async () => {
    const root = await mountRun(makeCraftingRun());
    const header = assertSharedFrame(root, CRAFTING);
    assert.equal(header.querySelector('.manager-chip').classList.contains('is-info'), true);
    assert.equal(
      header.querySelector(':scope .manager-chip > i').getAttribute('aria-hidden'),
      'true'
    );

    const bar = root.querySelector('[data-run-action-bar]');
    const action = (name) => bar.querySelector(`[data-run-action="${name}"]`);
    assert.equal(action('cancel-arm').getAttribute('aria-label'), `${KEY}Actions.CancelCraft`);
    assert.equal(
      action('cancel-arm').getAttribute('data-tooltip-text'),
      `${KEY}Actions.WaitingHint`
    );
    assert.equal(action('pause').getAttribute('title'), `${KEY}Actions.WaitingHint`);
    assert.equal(text(action('primary')), `${KEY}Actions.RollCheck`);
    assert.equal(action('primary').getAttribute('title'), `${KEY}Actions.WaitingHint`);
    for (const name of ['cancel-arm', 'pause', 'primary']) {
      assert.equal(action(name).tagName, 'BUTTON');
      assert.equal(action(name).disabled, true, name);
    }

    const bars = root.querySelector('[role="group"][aria-labelledby]');
    assert.equal(bars.querySelectorAll('[role="progressbar"]').length, 2);
    const kickerId = bars.getAttribute('aria-labelledby');
    assert.equal(text(root.querySelector(`[id="${kickerId}"]`)), `${KEY}Progress.Label`);
    const tracks = [...bars.querySelectorAll('[role="progressbar"]')];
    for (const [index, name] of ['Brew', 'Bottle'].entries()) {
      const track = tracks[index];
      assert.equal(track.getAttribute('aria-label'), name);
      assert.equal(track.getAttribute('aria-valuemin'), '0');
      assert.equal(track.getAttribute('aria-valuemax'), '100');
      assert.equal(track.getAttribute('aria-valuenow'), '0');
      assert.equal(
        track.getAttribute('aria-valuetext'),
        `FABRICATE.Common.StageBars.Position:{"percent":0,"index":${index + 1},"count":2}`
      );
      assert.equal(track.getAttribute('aria-current'), index === 0 ? 'step' : null);
    }

    const nav = root.querySelector('[data-stage-nav]');
    assert.equal(nav.getAttribute('aria-label'), `${KEY}Stage.Position:{"index":1,"count":2}`);
    const numbered = [...nav.querySelectorAll('[data-stage-nav-index]')];
    assert.deepEqual(
      numbered.map((button) => button.getAttribute('aria-label')),
      [`${KEY}Stage.Open:{"index":1,"name":"Brew"}`, `${KEY}Stage.Open:{"index":2,"name":"Bottle"}`]
    );
    assert.deepEqual(
      numbered.map((button) => button.getAttribute('aria-pressed')),
      ['true', 'false']
    );
    assert.deepEqual(
      numbered.map((button) => button.hasAttribute('data-current')),
      [true, false]
    );
    const previous = nav.querySelector('[data-stage-nav-previous]');
    const next = nav.querySelector('[data-stage-nav-next]');
    assert.equal(previous.disabled, true);
    assert.equal(next.disabled, false);
    assert.equal(previous.getAttribute('aria-label'), `${KEY}Stage.Previous`);
    assert.equal(next.getAttribute('aria-label'), `${KEY}Stage.Next`);
    assert.equal(previous.querySelector('i').getAttribute('aria-hidden'), 'true');
    assert.equal(next.querySelector('i').getAttribute('aria-hidden'), 'true');

    const card = root.querySelector('[data-stage-card="0"][data-stage-state="current"]');
    const produced = card.querySelector('[data-stage-io="produced"]');
    assert.equal(text(produced.querySelector('.fab-kicker')), `${KEY}History.Produces`);
    assert.equal(text(produced.querySelector('.fab-stage-card-summary')), NOT_RECORDED);
    const tools = card.querySelector('[data-stage-io="tools"]');
    assert.equal(text(tools.querySelector('.fab-kicker')), `${KEY}StepDetails.RequiredTools`);
    assert.equal(text(tools.querySelector('.fabricate-list-row-name')), 'Mortar & Pestle');

    const remaining = root.querySelector('[data-journal-time-remaining]');
    assert.equal(remaining.getAttribute('data-callout-tone'), 'warning');
    assert.equal(text(remaining), `${KEY}TimeRemaining.WhenPassed`);
    const time = root.querySelector('[data-journal-summary-card="time"]');
    assert.equal(
      factValue(time, `${KEY}Summary.Needs`),
      `${KEY}Duration.MinuteMany:{"count":16} ${KEY}Duration.SecondMany:{"count":40}`
    );
    assert.equal(factValue(time, `${KEY}Summary.Left`), '16m 40s');
    const check = root.querySelector('[data-journal-summary-card="check"]');
    assert.equal(factValue(check, `${KEY}Summary.DecidedBy`), '1d20 vs DC 12');
  });

  it('draws a gathering run with one progress bar and no stage chrome', async () => {
    const root = await mountRun(makeGatheringRun());
    assertSharedFrame(root, {
      type: 'gathering',
      runId: 'run-gather-1',
      name: 'Forage Herbs',
      meta: ['Wilds'],
      status: 'inProgress',
      guidance: `${KEY}WhatToExpect.Gathering`,
    });
    assert.ok(!root.querySelector('[data-run-action-bar], [data-stage-nav], [data-stage-card]'));
    const bars = [...root.querySelectorAll('[role="progressbar"]')];
    assert.equal(bars.length, 1);
    const [bar] = bars;
    assert.equal(
      text(root.querySelector(`[id="${bar.getAttribute('aria-labelledby')}"]`)),
      `${KEY}Progress.Label`
    );
    assert.equal(bar.getAttribute('aria-valuemin'), '0');
    assert.equal(bar.getAttribute('aria-valuemax'), '100');
    assert.equal(bar.getAttribute('aria-valuenow'), '0');
    const time = root.querySelector('[data-journal-summary-card="time"]');
    assert.equal(factValue(time, `${KEY}Summary.Left`), '1h 23m 20s');
    const check = root.querySelector('[data-journal-summary-card="check"]');
    assert.equal(factValue(check, `${KEY}Summary.DecidedBy`), `${KEY}Summary.CheckUnavailable`);
  });

  it('draws a succeeded run as a closed history record with no action bar', async () => {
    const root = await mountRun(makeSucceededRun());
    const header = assertSharedFrame(root, {
      ...CRAFTING,
      status: 'succeeded',
      guidance: `${KEY}History.ClosedSuccess:{"count":0}`,
    });
    assert.equal(header.querySelector('.manager-chip').classList.contains('is-positive'), true);
    assert.ok(root.querySelector('[data-journal-history-detail]'));
    assert.ok(!root.querySelector('[data-run-action-bar]'));
    const summary = root.querySelector('[data-history-summary="unknown"]');
    assert.equal(factValue(summary, `${KEY}History.DecidedBy`), NOT_RECORDED);
    const produced = root.querySelector('[data-history-items="produced"]');
    const row = produced.querySelector('.fabricate-list-row');
    assert.equal(text(row.querySelector('.fabricate-list-row-name')), 'Healing Potion');
    assert.equal(text(row.querySelector('.fabricate-list-row-quantity')), `${KEY}Quantity:{"n":3}`);
    const thisRun = root.querySelector('[data-journal-this-run]');
    assert.equal(factValue(thisRun, `${KEY}History.Closed`), NOT_RECORDED);
  });

  for (const [name, awardMode, expected] of [
    ['progressivePartial', 'partial', 'partial'],
    ['progressiveUnset', undefined, 'equal'],
  ]) {
    it(`draws a progressive yield for ${name} with the ${expected} award mode`, async () => {
      const root = await mountRun(progressive(awardMode));
      assertSharedFrame(root, CRAFTING);
      const yields = root.querySelector('[data-journal-crafting-yield="progressive"]');
      assert.equal(text(yields.querySelector('h3')), `${KEY}Yields.ProgressiveTitle`);
      assert.equal(text(yields.querySelector('p')), `${KEY}Yields.ProgressiveHint`);
      assert.equal(
        factValue(yields, `${KEY}Yields.AwardMode`),
        `${KEY}Yields.AwardModes.${expected}`
      );
      const row = yields.querySelector('.fabricate-list-row');
      assert.equal(text(row.querySelector('.fabricate-list-row-name')), '1. Tonic');
      assert.equal(
        text(row.querySelector('.fabricate-list-row-detail')),
        `${KEY}Yields.BudgetCost:{"quantity":2,"cost":5}`
      );
      assert.equal(text(row.querySelector('.fabricate-list-row-quantity')), '2');
    });
  }

  it('draws route yields, falling back for an unnamed route and noting an unrecorded one', async () => {
    const root = await mountRun(
      preview('routes', {
        routes: [
          { id: 'r1', name: '', entries: [{ id: 'tonic', name: 'Tonic', qty: 1 }] },
          { id: 'r2', name: 'Silver', entries: [] },
        ],
      })
    );
    assertSharedFrame(root, CRAFTING);
    const yields = root.querySelector('[data-journal-crafting-yield="routes"]');
    assert.equal(text(yields.querySelector(':scope > p')), `${KEY}History.FutureRoutes`);
    const [first, second] = yields.querySelectorAll(':scope > section');
    assert.equal(text(first.querySelector('.fab-kicker')), `${KEY}Stage.Route`);
    const row = first.querySelector('.fabricate-list-row');
    assert.equal(text(row.querySelector('.fabricate-list-row-name')), 'Tonic');
    assert.equal(text(row.querySelector('.fabricate-list-row-quantity')), `${KEY}Quantity:{"n":1}`);
    assert.equal(text(second.querySelector('.fab-kicker')), 'Silver');
    assert.equal(text(second.querySelector(':scope .fab-kicker + p')), NOT_RECORDED);
  });

  it('names what an unbegun stage waits on, telling a choice apart from a shortage', async () => {
    const iron = [{ id: 'iron', uuid: 'Actor.a.Item.iron', name: 'Iron', system: { quantity: 4 } }];
    const choice = await harness.mount({ run: stageWaitingOn(null, iron) });
    assert.equal(choice.querySelector('[data-run-attention]').dataset.runAttention, 'choice');
    assert.ok(
      choice.querySelector('[data-journal-awaiting-choice="true"]'),
      'the one state notice names the next move'
    );
    assert.equal(
      choice.querySelector('[data-journal-awaiting-choice]').getAttribute('data-notice-tone'),
      'info'
    );

    harness.remount();
    const shortage = await harness.mount({ run: stageWaitingOn('gold', iron) });
    assert.equal(shortage.querySelector('[data-run-attention]').dataset.runAttention, 'materials');
    assert.ok(
      !shortage.querySelector('[data-journal-awaiting-choice]'),
      'a shortage is not a choice'
    );
    assert.ok(shortage.querySelector('[data-journal-action-blocker="selectionRequired"]'));
  });

  it('asks for the one act an unbegun stage it can already meet still needs', async () => {
    // The SAME selectors the two states above are found by.
    const settled = await harness.mount({
      run: stageWaitingOn('iron', [
        { id: 'iron', uuid: 'Actor.a.Item.iron', name: 'Iron', system: { quantity: 4 } },
      ]),
    });
    assert.ok(settled.querySelector('[data-journal-detail]'), 'the run rendered');
    assert.equal(settled.querySelector('[data-run-attention]').dataset.runAttention, 'start');
    // It is not a refusal and not a choice: nothing is blocked and nothing is unpicked.
    assert.ok(!settled.querySelector('[data-journal-awaiting-choice]'));
    assert.ok(!settled.querySelector('[data-journal-action-blocker]'));
  });

  it('leads with an identity row that carries no primary, in flight or finished', async () => {
    // A run in flight spends its primary in the action bar beside the row, never inside it.
    const active = await harness.mount({
      run: stageWaitingOn('iron', [
        { id: 'iron', uuid: 'Actor.a.Item.iron', name: 'Iron', system: { quantity: 4 } },
      ]),
    });
    const header = active.querySelector('.journal-detail-header');
    const inBar = primaryButtons(header.querySelector('[data-journal-actions]'));
    assert.equal(inBar.length, 1, 'the begin control is the run’s primary');
    const row = assertIdentityHeader(active, { primaries: 0, outside: 1, name: 'Iron Sword' });
    assert.ok(header.contains(row), 'the row and the action bar share the detail header');
    assert.equal(row.querySelector('[data-run-attention]').dataset.runAttention, 'start');

    harness.remount();
    const finished = await harness.mount({ run: makeSucceededRun() });
    assertIdentityHeader(finished, { primaries: 0 });
  });

  it('renders the real settled d100 writer output after source/configuration lookup removal', async () => {
    const fixture = await createPersistedGatheringHistory({ mode: 'd100', versioned: true });
    const target = await harness.mount({ run: fixture.model });
    assert.equal(target.querySelectorAll('[data-yield-cut]').length, 1);
    assert.equal(target.querySelectorAll('[data-yield-entry]').length, 2);
    assert.match(target.querySelector('[data-yield-scale]').textContent, /Quantity.*"n":2/);
    assert.match(target.querySelector('[data-yield-scale]').textContent, /Quantity.*"n":1/);
  });

  it('renders a real confirmed award prefix with uncertainty ahead of closed-success guidance', async () => {
    const fixture = await createPersistedGatheringHistory({ refuseAt: 2 });
    const target = await harness.mount({ run: fixture.model });
    assert.ok(target.querySelector('[data-journal-recovery]'));
    const receipts = target.querySelector('[data-journal-recovery-evidence]');
    assert.equal(receipts.querySelectorAll('[data-list-row]').length, 1);
    assert.match(receipts.textContent, /Gathered 0/);
    assert.match(receipts.textContent, /Quantity.*"n":2/);
    assert.doesNotMatch(
      target.querySelector('[data-journal-guidance]').textContent,
      /ClosedSuccess/
    );
  });

  for (const timed of [false, true]) {
    it(`renders native salvage writer receipts and captured no-check meaning (timed=${timed})`, async () => {
      const fixture = await createPersistedSalvageHistory({ timed });
      assert.deepEqual(
        fixture.record.createdResults.map((entry) => entry.quantity),
        [2, 1]
      );
      assert.deepEqual(
        fixture.inventory.map((item) => item.quantity),
        [3]
      );
      const target = await harness.mount({ run: fixture.model });
      assert.match(
        target.querySelector('[data-history-items="consumed"]').textContent,
        /Carrier 1/
      );
      assert.match(
        target.querySelector('[data-history-items="produced"]').textContent,
        /Recovered material/
      );
      assert.match(target.querySelector('[data-history-summary]').textContent, /NoCheck/);
    });
  }

  it('renders native non-consuming fizzle as no check and not applicable without a synthetic stage', async () => {
    const fixture = await createPersistedFizzleHistory({ consume: false });
    const target = await harness.mount({ run: fixture.model });
    assert.match(target.querySelector('[data-history-summary]').textContent, /NoCheck/);
    assert.match(target.textContent, /NotApplicable/);
    assert.ok(!target.querySelector('[data-stage-card]'));
  });

  it('keeps one compact Tools used section through transient, ordinary and protected history', async () => {
    const { model } = await createPersistedCraftingHistory({ stageCount: 2 });
    const tool = {
      actorUuid: 'Actor.source',
      itemUuid: 'Actor.source.Item.hammer',
      name: 'Captured hammer',
      img: 'hammer.webp',
      quantity: 1,
    };
    model.steps[0].usedTools = [
      tool,
      { ...tool, itemUuid: 'Actor.source.Item.other', name: tool.name, img: 'other.webp' },
    ];
    model.steps[1].usedTools = [
      { ...tool, quantity: 2, broken: true },
      { toolId: 'virtual', name: 'Station', virtual: true, quantity: null },
    ];
    for (const commandResult of [null, { runKey: model.key }]) {
      harness.remount();
      const target = await harness.mount({ run: model, journal: { commandResult } });
      assert.equal(target.querySelectorAll('[data-history-items="tools"]').length, 1);
      const cards = [...target.querySelectorAll('[data-history-items="tools"] [data-list-row]')];
      assert.equal(cards.length, 3);
      assert.equal(cards[0].querySelector('img').getAttribute('src'), 'hammer.webp');
      assert.match(cards[0].textContent, /ToolBroken/);
      assert.ok(cards.every((card) => card.classList.contains('is-truncated')));
      assert.ok(!target.querySelector('[data-stage-fact^="tool-"]'));
    }
    harness.remount();
    const hidden = await harness.mount({ run: { ...model, redacted: true } });
    assert.ok(!hidden.querySelector('[data-history-items="tools"]'));
    assert.doesNotMatch(hidden.innerHTML, /hammer.webp|Captured hammer|other.webp/);
  });

  const forbiddenHistory =
    '[data-run-progress], [data-stage-nav], [data-journal-actions], [data-journal-summary], [data-journal-record], [data-journal-stage-details], [data-journal-time-remaining]';
  for (const mixed of [false, true]) {
    it(`renders each legacy row's known evidence independently (mixed=${mixed})`, async () => {
      const fixture = legacyGatheringEvidence();
      if (mixed) {
        fixture.result.items[1].effectiveRoll = 98;
        delete fixture.result.items[1].dropped;
        fixture.awards[1].itemUuid = 'Compendium.unrelated.materials.Item.gem';
        fixture.awards[1].name = 'Unattributed gem';
      }
      const record = {
        id: 'old-mining',
        taskId: 'mining',
        status: 'succeeded',
        craftingSystemId: fixture.systemId,
        checkResult: fixture.result,
        createdResults: fixture.awards,
      };
      const run = new RunJournalBuilder({
        gatheringRunSource: { getRunHistory: () => [record] },
        getSystem: () => ({ id: fixture.systemId, components: fixture.components }),
      }).buildListing({ actor: { id: 'a', uuid: 'Actor.a' }, viewer: { isGM: true } }).history[0];
      const target = await harness.mount({ run });
      assert.ok(!target.querySelector('[data-yield-cut]'));
      const ore = target.querySelector('[data-yield-entry="ore"]');
      const gem = target.querySelector('[data-yield-entry="gem"]');
      assert.ok(ore && gem);
      assert.match(ore.textContent, /RolledValue.*"roll":12/);
      assert.match(ore.textContent, /Quantity.*"n":2/);
      assert.match(gem.textContent, /RolledValue.*"roll":94/);
      if (mixed) {
        assert.match(gem.textContent, /EffectiveRollValue.*"roll":98/);
        assert.match(gem.textContent, /OutcomeNotRecorded/);
        assert.equal(gem.classList.contains('is-missed'), false);
        assert.match(gem.textContent, /NotRecorded/);
        const unmatched = target.querySelector('[data-history-items="produced"]');
        assert.equal(unmatched.querySelectorAll('[data-list-row]').length, 1);
        assert.match(unmatched.textContent, /Unattributed gem/);
        assert.doesNotMatch(unmatched.textContent, /Ore/);
      } else {
        assert.match(gem.textContent, /Quantity.*"n":1/);
        assert.ok(!target.querySelector('[data-history-items="produced"]'));
      }
      assert.ok(!target.querySelector(forbiddenHistory));
    });
  }
  it('renders all authored future requirement kinds without selecting or persisting them', async () => {
    const fixture = await createPersistedCraftingHistory({ previewOnly: true });
    const future = fixture.model.steps[1].inputPreview;
    assert.deepEqual(
      future.routes[0].groups.map((group) => group.options.map((option) => option.kind)),
      [['component', 'component'], ['essence'], ['tag'], ['currency'], ['item']]
    );
    assert.equal(future.routes[0].groups[1].options[0].need, 4);
    assert.deepEqual(fixture.after, fixture.before);
    assert.equal(fixture.record.steps[1].selectionPlan == null, true);
    const target = await harness.mount({ run: fixture.model, journal: { viewedStageIndex: 1 } });
    const inputs = target.querySelector('[data-stage-io="consumed"]');
    for (const name of ['Wax', 'Oil', 'Sun', 'fresh', 'gp', 'Bottle'])
      assert.ok(inputs.textContent.includes(name), name);
    assert.equal(inputs.querySelectorAll('button, input').length, 0);
    assert.ok(!target.querySelector('[data-journal-summary]'));
  });

  for (const status of ['succeeded', 'failed']) {
    it(`keeps zero crafting receipts visible without claiming positive awards (${status})`, async () => {
      const flags = {};
      const actor = {
        id: 'zero',
        uuid: 'Actor.zero',
        getFlag: (_scope, key) => flags[key],
        setFlag: async (_scope, key, value) => {
          flags[key] = structuredClone(value);
          return actor;
        },
      };
      const recipe = {
        id: 'zero',
        craftingSystemId: 'system',
        getExecutionSteps: () => [{ id: 'only', name: 'Zero award' }],
      };
      const savedFoundry = globalThis.foundry;
      globalThis.foundry = { utils: { randomID: () => 'zero-run' } };
      let run;
      try {
        const manager = new CraftingRunManager();
        const record = await manager.createRun(actor, recipe);
        const payload = {
          createdResults: [{ itemUuid: 'Item.zero', name: 'Zero material', quantity: 0 }],
          resolutionSnapshot: { kind: 'none', mode: 'simple' },
        };
        if (status === 'failed')
          await manager.completeStepFailure(actor, record, 0, 'No yield', payload);
        else await manager.completeStepSuccess(actor, record, 0, payload);
        run = new RunJournalBuilder({ craftingRunManager: new CraftingRunManager() }).buildListing({
          actor,
          viewer: { isGM: true },
        }).history[0];
      } finally {
        globalThis.foundry = savedFoundry;
      }
      const target = await harness.mount({ run });
      assert.equal(run.createdResults[0].quantity, 0);
      assert.ok(
        target
          .querySelector('[data-history-items="produced"]')
          .textContent.includes('Zero material')
      );
      const guidance = target.querySelector('[data-journal-guidance]').textContent;
      assert.match(guidance, status === 'failed' ? /ClosedFailedEmpty/ : /ClosedSuccessEmpty/);
      assert.doesNotMatch(
        guidance,
        /already in your inventory|results recorded above were awarded/
      );
    });
  }

  it('retains the d100 cut and thresholds alongside one unattributed actual award', async () => {
    const rows = [31, 81].map((threshold, index) => ({
      id: `drop-${index}`,
      componentId: 'herb',
      dropped: true,
      finalDropRate: 101 - threshold,
      threshold,
      effectiveRoll: 100,
    }));
    const awards = [
      {
        itemUuid: 'Actor.gatherer.Item.herb',
        componentId: 'herb',
        name: 'Shared herb',
        quantity: 4,
      },
    ];
    const run = await projectGatheringRecord(
      {
        checkResult: { provider: 'd100', value: 100, itemRows: rows, items: rows },
        createdResults: awards,
      },
      'succeeded',
      {
        status: 'committed',
        effects: [
          { effectId: 'results', kind: 'createGatheredResults', phase: 'applied', receipt: awards },
        ],
      }
    );
    const target = await harness.mount({ run });
    assert.ok(target.querySelector('[data-yield-scale]'));
    assert.match(target.textContent, /RecordedThreshold.*"threshold":31/);
    assert.match(target.textContent, /RecordedThreshold.*"threshold":81/);
    assert.equal(target.querySelectorAll('[data-history-items="produced"]').length, 1);
    assert.ok(target.querySelector('[data-history-unattributed]'));
  });

  it('does not call unavailable protected checks no-check while preserving owner controls', async () => {
    const run = makeCraftingRun({
      redacted: true,
      steps: [],
      currentStep: null,
      lifecycleContract: 'current',
      actions: { execute: true, cancel: true },
      status: 'ready',
      derivedStatus: 'ready',
    });
    const target = await harness.mount({ run });
    assert.match(
      target.querySelector('[data-journal-summary-card="check"]').textContent,
      /unavailable/i
    );
    assert.doesNotMatch(target.textContent, /Nothing to roll|It simply completes/);
    assert.equal(target.querySelector('[data-run-action="primary"]').disabled, false);
  });
  it('labels salvage awards Recovered rather than Crafted', async () => {
    const target = await harness.mount({
      run: makeSucceededRun({ runType: 'salvage', steps: [] }),
    });
    const results = target.querySelector('[data-history-items="produced"]');
    assert.match(results.textContent, /Recovered/);
    assert.doesNotMatch(results.textContent, /Crafted/);
  });
  it('does not render an empty essence band for a materials-only stage (issue 1648, M20)', async () => {
    // A stage that never needed essence still carries a captured `essenceSpend` receipt
    // (`{labels: {}, carriers: []}`) rather than an absent one, so the filter must test for
    // CONTENT, not presence.
    const run = makeSucceededRun({
      steps: [
        {
          stepId: 's1',
          stepName: 'Assemble',
          index: 0,
          status: 'succeeded',
          consumedIngredients: [
            {
              actorUuid: 'Actor.a',
              itemUuid: 'Actor.a.Item.iron',
              name: 'Iron Ingot',
              quantity: 2,
            },
          ],
          createdResults: [],
          usedTools: [],
          essenceSpend: { labels: {}, carriers: [] },
        },
      ],
    });
    const target = await harness.mount({ run });
    assert.ok(
      !target.querySelector('[data-essence-pool]'),
      'no essence card renders when nothing was spent'
    );
  });
  it('never expands an opaque applied count from private planned awards', async () => {
    const run = await projectGatheringRecord(
      {
        checkResult: { blind: true },
        createdResults: [
          {
            actorUuid: 'Actor.gatherer',
            itemUuid: 'Item.secret',
            name: 'PRIVATE_AWARD',
            quantity: 99,
          },
        ],
      },
      'succeeded',
      {
        status: 'committed',
        effects: [
          {
            effectId: 'results',
            kind: 'createGatheredResults',
            phase: 'applied',
            receipt: { count: 1 },
          },
        ],
      }
    );
    const target = await harness.mount({ run });
    assert.deepEqual(run.createdResults, []);
    assert.doesNotMatch(JSON.stringify(run), /PRIVATE_AWARD|Item.secret|99/);
    assert.ok(!target.querySelector('[data-history-items="produced"], [data-yield-scale]'));
  });
  for (const [status, phase, failed] of [
    ['planned', 'planned', false],
    ['planned', 'applying', false],
    ['planned', 'applied', false],
    ['committed', 'applied', false],
    ['committed', 'applied', true],
    ['recoveryRequired', 'applying', false],
    ['recoveryRequired', 'applied', true],
  ]) {
    it(`shows only confirmed awards and honest settlement copy for ${status}/${phase}/failed=${failed}`, async () => {
      const actual = [
        {
          actorUuid: 'Actor.gatherer',
          itemUuid: 'Item.actual',
          name: 'Actual shipment',
          quantity: 3,
        },
      ];
      const run = await projectGatheringRecord(
        {
          checkResult: { provider: 'd100', roll: 80 },
          createdResults: [{ ...actual[0], name: 'UNAPPLIED_PLAN', quantity: 99 }],
        },
        failed ? 'failed' : 'succeeded',
        {
          status,
          effects: [{ effectId: 'results', kind: 'createGatheredResults', phase, receipt: actual }],
        }
      );
      const target = await harness.mount({ run, journal: { commandResult: { runKey: run.key } } });
      assert.doesNotMatch(target.textContent, /UNAPPLIED_PLAN|99/);
      assert.equal(
        target.textContent.split('Actual shipment').length - 1,
        phase === 'applied' ? 1 : 0
      );
      assert.equal(Boolean(target.querySelector('[data-journal-settling]')), status === 'planned');
      assert.equal(
        Boolean(target.querySelector('[data-journal-recovery]')),
        status === 'recoveryRequired'
      );
      const guidance = target.querySelector('[data-journal-guidance]').textContent;
      if (status === 'planned') {
        assert.match(guidance, /SettlementPending/);
        assert.ok(!target.querySelector('[data-journal-verdict]'));
      } else if (status === 'committed') {
        assert.match(guidance, failed ? /ClosedFailureAwards/ : /ClosedSuccess/);
        assert.match(
          target.querySelector('[data-journal-history-detail]').textContent,
          /NotRecorded/,
          'missing scale is explained beside actual awards'
        );
      } else assert.match(guidance, /ClosedRecovery/);
      assert.ok(!target.querySelector('[data-yield-scale]'));
    });
  }

  it('history-just-resolved owns its single summary until the correlated notice clears', async () => {
    const { model } = await createPersistedCraftingHistory({ stageCount: 1 });
    const target = await harness.mount({
      run: model,
      journal: { commandResult: { runKey: model.key } },
    });
    assert.ok(target.querySelector('[data-history-items="transient-produced"]'));
    assert.ok(!target.querySelector('[data-history-summary]'));
    assert.equal(target.querySelectorAll('[data-essence-history-carrier]').length, 2);
    harness.remount();
    const reselected = await harness.mount({
      run: model,
      journal: { commandResult: { runKey: 'another-run' } },
    });
    assert.ok(reselected.querySelector('[data-history-summary="check"]'));
    assert.ok(!reselected.querySelector('[data-history-items="transient-produced"]'));
    assert.ok(!reselected.querySelector(forbiddenHistory));
  });

  it('spans the run-completed evidence across the notice rather than indenting it by the glyph', async () => {
    // Issue 1648: the consumed/produced grid rendered inside `.fab-notice-body`.
    const { model } = await createPersistedCraftingHistory({ stageCount: 1 });
    const target = await harness.mount({
      run: model,
      journal: { commandResult: { runKey: model.key } },
    });
    const notice = target.querySelector('[data-journal-verdict]');
    assert.ok(Boolean(notice), 'the run-completed card is the notice under test');
    const band = notice.querySelector('.fab-notice-evidence');
    assert.ok(Boolean(band), 'the evidence renders');
    assert.ok(
      band.parentElement === notice,
      "the band is the notice's own child, not the body column's"
    );
    assert.ok(
      !notice.querySelector('.fab-notice-body .fab-notice-evidence'),
      'nothing is left inset behind the glyph'
    );
    assert.ok(
      Boolean(band.querySelector('[data-history-items="transient-produced"]')),
      'the produced grid rides the band'
    );
    const body = notice.querySelector('.fab-notice-body');
    assert.ok(
      Boolean(body.querySelector('.fab-notice-title')),
      'the title still sits beside the glyph'
    );
  });

  // Issue 1773: a reward-only craft's credit and grant are stated in the banner the moment it ends.
  it('states a just-finished credit and grant in the run-completed banner', async () => {
    const { model } = await createPersistedCraftingHistory({ stageCount: 1 });
    const run = structuredClone(model);
    run.createdResults = [];
    Object.assign(run.steps[0], {
      consumedIngredients: [],
      createdResults: [],
      currencyCredits: [
        { resultId: 'coin', unit: 'gp', unitName: 'gp', amount: 9, label: 'Guild bounty' },
      ],
      knowledgeGrants: [
        {
          resultId: 'lore',
          recipeId: 'r-sword',
          recipeName: 'Forge Longsword',
          outcome: 'granted',
        },
      ],
    });
    const target = await harness.mount({ run, journal: { commandResult: { runKey: run.key } } });
    const band = target.querySelector(':scope [data-journal-verdict] .fab-notice-evidence');
    assert.ok(Boolean(band), 'the banner keeps its evidence band');
    const facts = [...band.querySelectorAll('[data-journal-fact]')].map((row) =>
      row.textContent.replaceAll(/\s+/g, ' ').trim()
    );
    assert.ok(
      facts.some((fact) => /Guild bounty\s*9 gp/.test(fact)),
      facts.join(' | ')
    );
    assert.ok(
      facts.some((fact) => /Forge Longsword/.test(fact)),
      facts.join(' | ')
    );
    assert.ok(Boolean(band.querySelector(':scope [data-journal-fact] i.fa-coins')));
  });

  // Issue 1648, M22. `Notice` renders its evidence band whenever the prop is supplied.
  it('withholds the run-completed evidence band when the banner has no rows of its own', async () => {
    const many = await createPersistedCraftingHistory({ stageCount: 2 });
    const multi = await harness.mount({
      run: many.model,
      journal: { commandResult: { runKey: many.model.key } },
    });
    const multiNotice = multi.querySelector('[data-journal-verdict]');
    assert.ok(Boolean(multiNotice), 'the run still reports that it completed');
    assert.ok(
      Boolean(multi.querySelector('[data-history-stages]')),
      'and its rows are on the stage cards'
    );
    // `assert.equal` on a happy-dom element OOMs while formatting the diff.
    assert.ok(
      !multiNotice.querySelector('.fab-notice-evidence'),
      'so the banner carries no band at all, rather than an empty one that adds a row gap'
    );

    harness.remount();
    const one = await createPersistedCraftingHistory({ stageCount: 1 });
    const single = await harness.mount({
      run: one.model,
      journal: { commandResult: { runKey: one.model.key } },
    });
    const band = single.querySelector('[data-journal-verdict] .fab-notice-evidence');
    assert.ok(Boolean(band), 'a single-stage banner does own rows, and keeps its band');
    assert.ok(Boolean(band.querySelector('[data-history-items="transient-produced"]')));
  });

  it('orders current purpose and produces above consumes, and names the check action', async () => {
    const base = makeCraftingRun();
    const step = {
      ...base.steps[0],
      presentationSnapshot: { name: 'Recorded stage', description: 'Recorded purpose' },
    };
    const run = makeCraftingRun({
      steps: [step],
      currentStep: step,
      craftingYield: {
        source: 'preview',
        stageIndex: 0,
        entries: [{ id: 'tonic', name: 'Tonic', qty: 2 }],
        presentation: 'entries',
      },
    });
    const target = await harness.mount({ run, now: 2000 });
    const card = target.querySelector('[data-stage-card]');
    assert.match(card.querySelector('.fab-stage-card-name').textContent, /Recorded purpose/);
    assert.ok(
      card
        .querySelector('[data-stage-io="produced"]')
        .compareDocumentPosition(card.querySelector('[data-journal-stage-details]')) & 4
    );
    assert.match(target.querySelector('[data-run-action="primary"]').textContent, /RollCheck/);
    assert.ok(!target.querySelector('[data-journal-record]'));
  });

  it("names a ready d100 run's action by whether it prompts, and keeps the wait label while it counts down", async () => {
    const d100 = (extra = {}) =>
      makeGatheringRun({
        lifecycleContract: 'current',
        gatheringYield: { mode: 'd100', entries: [], roll: null, tiers: [] },
        actions: { ...makeGatheringRun().actions, execute: true },
        ...extra,
      });
    const primary = async (run, now) => {
      const target = await harness.mount({ run, now, services: services() });
      const button = target.querySelector('[data-run-action="primary"]');
      const reading = { text: button.textContent.trim(), icon: button.innerHTML };
      harness.remount();
      return reading;
    };

    const untimed = await primary(d100({ timeGate: null }), 6000);
    assert.match(untimed.text, /Actions\.RollD100/u, 'an untimed run prompts for its roll');
    assert.match(untimed.icon, /fa-dice/u);

    const timedReady = await primary(d100(), 6000);
    assert.match(timedReady.text, /Actions\.Collect/u, 'a ready timed run resolves silently');
    assert.doesNotMatch(timedReady.text, /RollD100/u);
    assert.doesNotMatch(timedReady.icon, /fa-dice/u);

    const timedWaiting = await primary(d100(), 100);
    assert.match(timedWaiting.text, /Actions\.Wait/u, 'the countdown label is unchanged');
  });

  it('uses localized unknown identity without fabricating a missing amount', async () => {
    const run = makeSucceededRun({
      steps: [
        {
          status: 'succeeded',
          consumedIngredients: [
            { actorUuid: 'Actor.a', itemUuid: 'Actor.a.Item.gone', name: null, quantity: null },
          ],
        },
      ],
    });
    const target = await harness.mount({ run });
    const text = target.querySelector('[data-history-items="consumed"]').textContent;
    assert.match(text, /UnknownMaterial/);
    assert.match(text, /NotRecorded/);
    assert.doesNotMatch(text, /null|undefined|×1|×0/);
  });

  for (const [roll, extraModifier, hits] of [
    [1, 0, 0],
    [41, 0, 1],
    [100, 0, 2],
    [21, 10, 1],
  ]) {
    it(`native d100 history keeps actual outcomes and awards for ${roll}+${extraModifier}`, async () => {
      const task = {
        id: 'forage',
        resolutionMode: 'd100',
        dropRows: [
          { id: 'common', componentId: 'herb', name: 'Herb', quantity: 99, dropRate: 70 },
          { id: 'rare', componentId: 'seed', name: 'Seed', quantity: 99, dropRate: 20 },
        ],
      };
      const resolved = await new GatheringRichStateService({
        rollD100: () => roll,
      }).resolveD100Attempt({
        task,
        environment: { rules: { rewardSelectionMode: 'allDrops' } },
        extraModifier,
      });
      const actualAwards = resolved.items.map((row) => ({
        actorUuid: 'Actor.gatherer',
        componentId: row.componentId,
        name: row.name,
        quantity: 3,
      }));
      const run = await projectGatheringRecord(
        {
          checkResult: {
            provider: 'd100',
            roll: resolved.roll,
            itemRows: resolved.itemRows,
            items: resolved.items,
          },
          createdResults: actualAwards.map((award) => ({ ...award, quantity: 99 })),
        },
        'succeeded',
        {
          status: 'committed',
          effects: [
            {
              effectId: 'results',
              kind: 'createGatheredResults',
              phase: 'applied',
              receipt: actualAwards,
            },
          ],
        }
      );
      const target = await harness.mount({ run });
      assert.equal(target.querySelectorAll('[data-yield-cut]').length, 1);
      assert.ok(
        !target.querySelector(
          '[data-history-summary], [data-history-items="produced"], [data-outcome-ladder]'
        )
      );
      assert.equal(target.querySelectorAll('[data-yield-entry]').length, 2);
      assert.equal(target.querySelectorAll('.is-cleared').length, hits);
      assert.equal(target.querySelectorAll('.is-missed').length, 2 - hits);
      // Issue 2257 D15: a shared-model row reads its evidence under the name, beside its mark.
      for (const row of target.querySelectorAll('[data-yield-entry]')) {
        const listRow = row.querySelector('.fabricate-list-row.is-body-fill');
        assert.ok(
          listRow?.querySelector(
            ':scope > .fabricate-list-row-leading > .fab-medallion.is-glyph-chip'
          )
        );
        assert.ok(
          listRow.querySelector(
            ':scope > .fabricate-list-row-body > .fabricate-list-row-meta > [data-yield-reading]'
          )
        );
        const pill = listRow.querySelector(
          ':scope > .fabricate-list-row-trailing > .manager-chip.is-bare'
        );
        assert.equal(pill.classList.contains('is-secondary'), row.classList.contains('is-cleared'));
      }
      const order = [...target.querySelector('.fab-yield-rows').children];
      assert.equal(
        order.indexOf(target.querySelector('[data-yield-cut]')),
        hits,
        'the cut follows the recorded successes'
      );
      assert.match(target.querySelector('[data-yield-cut]').textContent, new RegExp(String(roll)));
      assert.equal(run.gatheringYield.entries[0].effectiveRoll, roll + extraModifier);
      assert.deepEqual(
        run.gatheringYield.entries.map((entry) => entry.qty),
        Array.from({ length: 2 }, (_entry, index) => (index < hits ? 3 : 0))
      );
      assert.doesNotMatch(target.querySelector('[data-yield-scale]').textContent, /99|NotRecorded/);
      if (hits === 0)
        assert.match(
          target.querySelector('[data-journal-guidance]').textContent,
          /ClosedSuccessEmpty/
        );
    });
  }
  for (const success of [true, false]) {
    it(`routed gathering renders its persisted check and outcome (success=${success})`, async () => {
      const outcome = success ? 'Fine' : 'Setback';
      const result = await GatheringEngine.prototype._resolveRoutedFormulaOutcome.call(
        Object.create(GatheringEngine.prototype),
        {
          routed: { dc: 15 },
          rollFormula: 'LIVE_FORMULA',
          task: { resultGroups: [{ id: 'result', name: outcome, results: [] }] },
          resolvedCheckResult: {
            success,
            outcome,
            value: 17,
            data: {
              resolvedFormula: '1d20 + 3',
              total: 17,
              dc: 15,
              privateConfiguration: 'SECRET',
            },
          },
        }
      );
      const run = await projectGatheringRecord(
        { checkResult: result.checkResult, createdResults: [] },
        success ? 'succeeded' : 'failed'
      );
      const target = await harness.mount({ run });
      assert.match(
        target.querySelector('[data-history-outcome-log]').textContent,
        new RegExp(outcome)
      );
      assert.ok(!target.querySelector('[data-outcome-ladder], [data-history-verdict-check]'));
      assert.equal(
        target.querySelectorAll('[data-history-summary="check"]').length,
        success ? 1 : 0
      );
      assert.equal(target.textContent.split('1d20 + 3').length - 1, 1, 'roll appears once');
      assert.doesNotMatch(target.textContent, /LIVE_FORMULA|SECRET/);
      assert.equal(run.gatheringYield.check.dc, 15);
    });
  }
  for (const [state, options, summary, count] of [
    ['history-checked-choice', { stageCount: 1 }, 'check', 1],
    ['history-resolution-simple', { stageCount: 1, checked: false }, 'none', 1],
    [
      'history-resolution-ingredients',
      { stageCount: 1, checked: false, mode: 'routedByIngredients' },
      'ingredients',
      1,
    ],
    ['history-checked-ingredients', { stageCount: 1, mode: 'routedByIngredients' }, 'check', 1],
    ['history-multi-success', {}, null, 2],
    ['history-multi-failure', { failLast: true }, null, 2],
    ['history-cancelled-before', { cancelAfter: 0 }, null, 0],
    ['finished-cancelled', { cancelAfter: 1, armNext: true }, null, 1],
    ['history-cancelled-multi', { stageCount: 3, cancelAfter: 2, armNext: true }, null, 2],
  ]) {
    it(`${state}: mounts the reloaded writer account without active controls`, async () => {
      const { model } = await createPersistedCraftingHistory(options);
      const target = await harness.mount({ run: model, services: services() });
      assert.ok(target.querySelector('[data-journal-history-detail]'));
      assert.ok(!target.querySelector(forbiddenHistory), state);
      assert.equal(
        target.querySelectorAll('[data-history-stages] [data-stage-card]').length,
        count > 1 ? count : 0
      );
      assert.equal(
        target.querySelector('[data-history-summary]')?.dataset.historySummary ?? null,
        summary
      );
      const history = target.querySelector('[data-journal-history-detail]');
      assert.doesNotMatch(
        history.textContent,
        /Later live purpose|Changed live|CHANGED_PRIVATE_FORMULA|\bnull\b|\bundefined\b/
      );
      assert.ok(target.querySelector('[data-journal-this-run]'));
      assert.ok(target.querySelector('[data-journal-guidance]'));
      if (count > 1) {
        const cards = [...target.querySelectorAll('[data-history-stages] [data-stage-card]')];
        for (const [index, card] of cards.entries()) {
          assert.match(
            card.querySelector('[data-stage-io="produced"]').textContent,
            new RegExp(`Award stage-${index}`)
          );
          assert.equal(card.querySelectorAll('[data-stage-fact="resolution"]').length, 1);
        }
      }
      if (count > 0) {
        assert.equal(target.querySelectorAll('[data-essence-history-carrier]').length, 2);
        assert.ok(
          !target.querySelector('[data-essence-history] input, [data-essence-history] button')
        );
      }
    });
  }

  it('preserves deleted-recipe evidence and redacts the real opaque writer account', async () => {
    const { model, deletedRecipeModel } = await createPersistedCraftingHistory({ opaque: true });
    let target = await harness.mount({ run: model, services: services() });
    assert.doesNotMatch(
      target.querySelector('[data-journal-history-detail]').textContent,
      /Carrier|Purpose|Recorded route|Award stage/
    );
    harness.remount();
    target = await harness.mount({ run: deletedRecipeModel, services: services() });
    assert.match(target.textContent, /Award stage-0/);
    assert.ok(!target.querySelector(forbiddenHistory));
  });

  it('owns a checked single failure roll once and preserves permitted failure awards', async () => {
    const { model } = await createPersistedCraftingHistory({ failLast: true, stageCount: 1 });
    const target = await harness.mount({ run: model, services: services() });
    assert.equal(target.querySelectorAll('[data-history-verdict-check]').length, 1);
    assert.ok(!target.querySelector('[data-history-summary="check"]'));
    assert.match(
      target.querySelector('[data-history-items="produced"]').textContent,
      /Award stage-0/
    );
    assert.match(
      target.querySelector('[data-journal-guidance]').textContent,
      /ClosedFailureAwards/
    );
  });

  // ── ONE RUN, ONE STATE, ONE NOTICE (issue 1648) ───────────────────────────────────────
  // The maintainer's own frame carried THREE alert blocks for a single paused run: a floating
  // blocker beside the Cancel/Resume controls, a "Run paused" notice under the header, and a
  // bottom callout whose entire content was a signpost back to the first.

  function blockedPausedRun(extraActions = {}) {
    return makeCraftingRun({
      derivedStatus: 'paused',
      pauseState: { pausedAt: 100, remainingSeconds: 900 },
      actions: {
        ...makeCraftingRun().actions,
        execute: false,
        pause: false,
        resume: false,
        cancel: false,
        disabledReason: 'recovery-required',
        ...extraActions,
      },
    });
  }

  it('states a blocked, paused run once — in one notice, with the actionable part first', async () => {
    const target = await harness.mount({ run: blockedPausedRun(), now: 0, services: services() });
    const detail = target.querySelector('[data-journal-detail]');
    const notices = detail.querySelectorAll('.fab-notice');
    assert.equal(notices.length, 1, 'one run state is reported by one notice');

    const notice = notices[0];
    assert.equal(notice.getAttribute('data-journal-action-blocker'), 'recovery-required');
    assert.equal(
      notice.getAttribute('data-journal-paused'),
      'true',
      'the paused state rides the SAME notice rather than minting a second one'
    );
    assert.match(
      notice.querySelector('.fab-notice-title').textContent,
      /Actions\.ClaimRetained/,
      'the refusal leads, because it is the part a reader can act on'
    );
    assert.match(notice.querySelector('.fab-notice-detail').textContent, /Notice\.PausedInline/);

    // The bottom callout is documentation again, not a pointer at a notice beside it.
    assert.doesNotMatch(
      detail.querySelector('[data-journal-guidance]').textContent,
      /WhatToExpect\.Blocked/
    );
    // And the controls and the sentence that refuses them are one block.
    assert.ok(
      Boolean(detail.querySelector('.journal-detail-state [data-journal-actions]')),
      'the action bar sits inside the state block'
    );
    assert.ok(Boolean(notice.closest('.journal-detail-state')), 'and so does the notice');
  });

  it('keeps a plain paused run on its own titled notice', async () => {
    // The control for the composition above: with nothing refusing it.
    const run = makeCraftingRun({
      derivedStatus: 'paused',
      pauseState: { pausedAt: 100, remainingSeconds: 900 },
    });
    const target = await harness.mount({ run, now: 0, services: services() });
    const notice = target.querySelector('[data-journal-detail] .fab-notice');
    assert.equal(notice.getAttribute('data-journal-paused'), 'true');
    assert.ok(!notice.hasAttribute('data-journal-action-blocker'));
    assert.match(notice.querySelector('.fab-notice-title').textContent, /Notice\.PausedTitle/);
  });

  it('gives an active GM the two dispositions the authority honours, and a player none', async () => {
    const claim = {
      claimId: 'claim-7',
      requestKind: 'command',
      failureReason: 'operation-failed',
      failureMessage: 'The run is already paused',
      claimedAt: 1000,
    };
    const player = await harness.mount({ run: blockedPausedRun(), now: 0, services: services() });
    assert.ok(
      !player.querySelector('[data-notice-action]'),
      'a player sees the explanation and no control they could not use'
    );
    harness.remount();

    const calls = [];
    const gmServices = {
      ...services(),
      notify: (message) => calls.push(['notify', message]),
      reconcileJournalRunAuthority: (options) => {
        calls.push(['reconcile', options]);
        return Promise.resolve({ success: true, disposition: options.disposition });
      },
    };
    gmServices.journal.load = (quiet) => calls.push(['load', quiet]);
    const dialogs = [];
    const priorFoundry = globalThis.foundry;
    globalThis.foundry = {
      // `normalizeDialogOptions` clones its options through `foundry.utils.deepClone`.
      utils: { deepClone: (value) => ({ ...value }) },
      applications: {
        api: {
          DialogV2: class {
            constructor(options) {
              this.options = options;
            }
            render() {
              dialogs.push(this.options);
              this.options.buttons.find((button) => button.action === 'reconciled')?.callback?.();
            }
          },
        },
      },
    };
    try {
      const target = await harness.mount({
        run: blockedPausedRun({ recoveryClaim: claim }),
        now: 0,
        services: gmServices,
        journal: gmServices.journal,
      });
      const action = target.querySelector('[data-notice-action]');
      assert.ok(Boolean(action), 'the GM is offered the door out of the retained claim');
      assert.match(action.textContent, /Recovery\.Action/);
      action.click();
      await new Promise((settle) => setTimeout(settle, 0));

      assert.equal(dialogs.length, 1, 'one dialog, offering exactly what reconcile accepts');
      assert.deepEqual(
        dialogs[0].buttons.map((button) => button.action),
        ['reconciled', 'abandoned', 'cancel']
      );
      assert.match(dialogs[0].content, /Recovery\.Effect/, 'it says what the choice does');
      assert.match(dialogs[0].content, /The run is already paused/, 'and names what is uncertain');
      assert.deepEqual(calls[0], ['reconcile', { claimId: 'claim-7', disposition: 'reconciled' }]);
      assert.deepEqual(calls[1], [
        'notify',
        'FABRICATE.App.Journal.Recovery.Released:{"disposition":"FABRICATE.App.Journal.Recovery.Disposition.reconciled"}',
      ]);
      assert.deepEqual(calls[2], ['load', true], 'and the run is re-read rather than left stale');
    } finally {
      globalThis.foundry = priorFoundry;
    }
  });

  describe('the retained-claim release flow', () => {
    const CLAIM = {
      claimId: 'claim-7',
      requestKind: 'command',
      failureReason: 'operation-failed',
      failureMessage: 'The run is already paused',
      claimedAt: 1000,
    };
    const tick = () => new Promise((settle) => setTimeout(settle, 0));

    function claimServices(reconcile) {
      const calls = [];
      const bag = {
        ...services(),
        notify: (message) => {
          calls.push(['notify', message]);
        },
        reconcileJournalRunAuthority: (options) => {
          calls.push(['reconcile', options]);
          return reconcile(options);
        },
      };
      bag.journal.load = (quiet) => {
        calls.push(['load', quiet]);
      };
      return { bag, calls };
    }

    async function openRelease(bag) {
      const target = await harness.mount({
        run: blockedPausedRun({ recoveryClaim: CLAIM }),
        now: 0,
        services: bag,
        journal: bag.journal,
      });
      const action = target.querySelector('[data-notice-action]');
      action.click();
      await tick();
      await tick();
      return action;
    }

    it('records the abandoned disposition, notifies it and re-reads the Journal', async () => {
      const { bag, calls } = claimServices(() => Promise.resolve({ success: true }));
      await withDialog(press('abandoned'), async () => {
        await openRelease(bag);
        assert.deepEqual(calls, [
          ['reconcile', { claimId: 'claim-7', disposition: 'abandoned' }],
          [
            'notify',
            'FABRICATE.App.Journal.Recovery.Released:{"disposition":"FABRICATE.App.Journal.Recovery.Disposition.abandoned"}',
          ],
          ['load', true],
        ]);
      });
    });

    for (const [label, respond] of [
      ['Cancel', press('cancel')],
      ['closing the window', (options) => options.close?.()],
      [
        'Enter, which presses the default',
        (options) => options.buttons.find((button) => button.default)?.callback?.(),
      ],
    ]) {
      it(`records, notifies and re-reads nothing on ${label}`, async () => {
        const { bag, calls } = claimServices(() => Promise.resolve({ success: true }));
        await withDialog(respond, async (dialogs) => {
          await openRelease(bag);
          assert.equal(dialogs.length, 1);
          assert.deepEqual(calls, []);
        });
      });
    }

    it('notifies the refusal by its localized reason and still re-reads the Journal', async () => {
      const { bag, calls } = claimServices(() =>
        Promise.resolve({ success: false, reason: 'claim-mismatch' })
      );
      await withDialog(press('reconciled'), async () => {
        await openRelease(bag);
        assert.deepEqual(calls.slice(1), [
          ['notify', 'FABRICATE.App.Journal.Reason.ClaimMismatch'],
          ['load', true],
        ]);
      });
    });

    it('notifies the release-failed wording when the reconcile throws', async () => {
      const { bag, calls } = claimServices(() => Promise.reject(new Error('boom')));
      const consoleError = console.error;
      console.error = () => {};
      try {
        await withDialog(press('reconciled'), async () => {
          await openRelease(bag);
          assert.deepEqual(calls.slice(1), [
            ['notify', 'FABRICATE.App.Journal.Recovery.ReleaseFailed'],
            ['load', true],
          ]);
        });
      } finally {
        console.error = consoleError;
      }
    });

    it('opens no second dialog while a release is recording, and one again after', async () => {
      let settleRelease = null;
      const { bag, calls } = claimServices(
        () => new Promise((settle) => (settleRelease = () => settle({ success: true })))
      );
      await withDialog(press('reconciled'), async (dialogs) => {
        const action = await openRelease(bag);
        assert.equal(dialogs.length, 1);
        action.click();
        await tick();
        assert.equal(dialogs.length, 1, 'a click while recording opens no dialog');
        settleRelease();
        await tick();
        await tick();
        assert.equal(calls.filter(([kind]) => kind === 'reconcile').length, 1);
        action.click();
        await tick();
        assert.equal(dialogs.length, 2, 'the control is live again once the release settles');
      });
    });
  });

  it('renders no action or stage for an absent run (the Journal owns the empty state)', async () => {
    const target = await mount({ run: null, now: 0, services: services() });
    assert.ok(!target.querySelector('[data-journal-actions]'));
    assert.ok(!target.querySelector('[data-stage-card]'));
  });

  // Issue 3196: the terminal-run anchor never reaches a live run. A terminal run renders
  // HistoricalRunDetail, so its anchor is covered through the store and `runStageAnchor` only.
  it('keeps a live null-index run with executed steps marked on the first step', async () => {
    const base = makeCraftingRun();
    const run = makeCraftingRun({
      stepIndex: null,
      steps: [
        { ...base.steps[0], status: 'succeeded' },
        { ...base.steps[1], status: 'succeeded' },
        { ...base.steps[1], index: 2, status: 'pending' },
      ],
    });
    const target = await harness.mount({ run, now: 0, services: services() });
    const bars = [...target.querySelectorAll(':scope [data-run-progress] [role="progressbar"]')];
    assert.deepEqual(
      bars.map((bar) => bar.getAttribute('aria-current') === 'step'),
      [true, false, false]
    );
  });

  it('renders the crafting step timeline, step details, and a Trigger button', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 0, services: services() });
    const detail = target.querySelector('[data-journal-detail]');
    assert.equal(detail.getAttribute('data-run-key'), makeCraftingRun().key);
    assert.ok(target.querySelector('[data-stage-nav]'), 'stage navigation rendered');
    assert.ok(target.querySelector('[data-stage-card]'), 'step details rendered');
    // Issue 1648: required tools are a four-column image-card group.
    const tools = target.querySelector('[data-stage-io="tools"]');
    assert.ok(Boolean(tools), 'the stage lists its required tools');
    assert.ok(tools.textContent.includes('Mortar & Pestle'), 'and names the authored tool');
    assert.ok(
      Boolean(tools.querySelector('.fab-stage-card-items.is-grid [data-list-row]')),
      'as a truncated-name image card in the four-column grid'
    );
    assert.ok(
      target.querySelector('[data-run-action="primary"]'),
      'primary action rendered for a crafting run'
    );
    // The active node (index 0) is time-gated.
    assert.equal(
      target.querySelector('[data-stage-card="0"]').getAttribute('data-stage-state'),
      'current'
    );
    assert.ok(target.querySelector('[data-stage-nav-index="1"]'));
  });

  // BOTH TITLE LOCATORS MOVED WITH THE MARKUP (issue 1514). `JournalCard` drew its heading as
  // a hand-rolled `.journal-card-title` `<h3>`; it is a `<Kicker as="h3">` now, so the class is
  // gone and `.fab-kicker` is the locator. A test that kept the old selector would not have
  // failed loudly — `querySelector` returns null and the assertion dies on `textContent`, which
  // is what these two did before this line was written.
  it('names the viewed stage for a multi-step run', async () => {
    const target = await harness.mount({ run: makeCraftingRun(), now: 0, services: services() });
    const title = target.querySelector('[data-stage-card] .fab-stage-card-name');
    assert.equal(title.textContent, 'Brew', 'multi-step keeps its authored stage name');
  });

  it('suppresses redundant stage heading and navigation for a single-step run', async () => {
    const step = {
      stepId: 's1',
      stepName: 'Brew',
      index: 0,
      status: 'waitingTime',
      timeGate: { availableAt: 1000, initiatedAt: 0, requiredSeconds: 1000 },
      detail: {
        requiredSeconds: 1000,
        tools: [{ id: 'tool-mortar', name: 'Mortar & Pestle', img: 'icons/tool.webp' }],
        checkLabel: null,
        failureText: null,
      },
      lastCheckResult: null,
    };
    const run = makeCraftingRun({
      multiStep: false,
      isFinalStep: true,
      stepLabel: '',
      steps: [step],
      currentStep: step,
      structureLabel: 'Single-Step Recipe',
    });
    const target = await harness.mount({ run, now: 0, services: services() });
    assert.ok(!target.querySelector('[data-stage-nav]'), 'single-step run omits navigation');
    assert.ok(
      !target.querySelector('.fab-stage-card-number'),
      'single-step run omits redundant numeral'
    );
    // M1 (issue 1648): a single-step recipe has no step to name.
    assert.ok(
      !target.querySelector('.fab-stage-card-name'),
      'single-step run with no authored description omits the step heading entirely'
    );
    assert.doesNotMatch(target.querySelector('[data-stage-card]').textContent, /Stage\.Number/);
  });

  it('gives a single-step stage its own description sentence and state chip', async () => {
    const step = {
      stepId: 's1',
      stepName: 'Step 1',
      index: 0,
      status: 'waitingTime',
      timeGate: { availableAt: 1000, initiatedAt: 0, requiredSeconds: 1000 },
      presentationSnapshot: { name: '', description: 'Draw a hemp cord through warm wax.' },
      detail: { requiredSeconds: 1000, tools: [], checkLabel: null, failureText: null },
      lastCheckResult: null,
    };
    const run = makeCraftingRun({
      multiStep: false,
      isFinalStep: true,
      stepLabel: '',
      steps: [step],
      currentStep: step,
      derivedStatus: 'ready',
      status: 'ready',
      actions: { ...makeCraftingRun().actions, execute: true },
    });
    const target = await harness.mount({ run, now: 2000, services: services() });
    const name = target.querySelector('.fab-stage-card-name');
    assert.equal(name.textContent, 'Draw a hemp cord through warm wax.');
    assert.doesNotMatch(target.querySelector('[data-stage-card]').textContent, /Step 1/);
    assert.ok(
      Boolean(target.querySelector('[data-stage-card] .manager-chip')),
      'the state chip stays on the right of that sentence'
    );
  });

  // D-025: a TIME card's AUTHORED requirement follows the prototype and reads "2 hours";
  // the LIVE "Left" countdown is a genuine H:M:S quantity and keeps its existing form.
  it('words the authored time requirement while the countdown beside it stays H:M:S', async () => {
    const step = {
      stepId: 's1',
      stepName: 'Brew',
      index: 0,
      status: 'waitingTime',
      timeGate: { availableAt: 7200, initiatedAt: 0, requiredSeconds: 7200 },
      detail: { requiredSeconds: 7200, tools: [], checkLabel: null, failureText: null },
      lastCheckResult: null,
    };
    const run = makeCraftingRun({
      multiStep: false,
      isFinalStep: true,
      stepLabel: '',
      steps: [step],
      currentStep: step,
    });
    const target = await harness.mount({ run, now: 1800, services: services() });
    const rows = [
      ...target.querySelectorAll('[data-journal-summary-card="time"] [data-journal-fact]'),
    ];
    assert.ok(rows.length >= 2, 'the TIME card renders a Needs row and a Left row');
    assert.match(rows[0].textContent, /Summary\.Needs/, 'first row is the authored requirement');
    assert.match(
      rows[0].textContent,
      /Duration\.HourMany:\{"count":2\}/,
      'the requirement reads as 2 hours'
    );
    assert.doesNotMatch(
      rows[0].textContent,
      /2h 0m 0s/,
      'the requirement is no longer the countdown form'
    );
    assert.match(rows[1].textContent, /Summary\.Left/, 'second row is the live countdown');
    assert.match(rows[1].textContent, /1h 30m 0s/, 'the countdown keeps H:M:S');
  });

  it('words the authored requirement on a stage the player is not working', async () => {
    const current = {
      stepId: 's1',
      stepName: 'Brew',
      index: 0,
      status: 'waitingTime',
      timeGate: { availableAt: 1000, initiatedAt: 0, requiredSeconds: 1000 },
      detail: { requiredSeconds: 1000, tools: [], checkLabel: null, failureText: null },
      lastCheckResult: null,
    };
    const future = {
      stepId: 's2',
      stepName: 'Bottle',
      index: 1,
      status: 'pending',
      timeGate: null,
      detail: { requiredSeconds: 5400, tools: [], checkLabel: null, failureText: null },
      lastCheckResult: null,
    };
    const svc = {
      journal: { busyRunId: '', execute() {}, viewedStageIndex: 1 },
      getWorldTimeComponents: () => null,
    };
    const target = await mount({
      run: makeCraftingRun({ steps: [current, future] }),
      now: 0,
      services: svc,
    });
    const fact = target.querySelector('[data-stage-fact="time"]');
    assert.ok(Boolean(fact), 'the frozen stage states the time it needs');
    assert.match(
      fact.textContent,
      /StepDetails\.RequiresTime/,
      'the row is the authored requirement'
    );
    assert.match(
      fact.textContent,
      /Duration\.HourOne:\{"count":1\} .*Duration\.MinuteMany:\{"count":30\}/,
      'a compound requirement states every non-zero unit'
    );
    assert.doesNotMatch(
      fact.textContent,
      /1h 30m 0s/,
      'the authored requirement is not the countdown form'
    );
  });

  it('disables Trigger while the gate is unmatured and enables it once ready', async () => {
    const waiting = await harness.mount({ run: makeCraftingRun(), now: 0, services: services() });
    assert.equal(
      waiting.querySelector('[data-run-action="primary"]').disabled,
      true,
      'waiting → disabled'
    );
    assert.ok(
      waiting.querySelector('[data-journal-time-remaining]'),
      'waiting → shows the time-remaining callout'
    );

    harness.remount();
    const ready = await harness.mount({ run: makeCraftingRun(), now: 2000, services: services() });
    assert.equal(
      ready.querySelector('[data-run-action="primary"]').disabled,
      false,
      'matured gate → enabled'
    );
  });

  it('treats an un-armed step (no time gate) as immediately triggerable', async () => {
    const run = makeCraftingRun({ timeGate: null, derivedStatus: 'inProgress' });
    const target = await harness.mount({ run, now: 0, services: services() });
    assert.equal(
      target.querySelector('[data-run-action="primary"]').disabled,
      false,
      'no gate → triggerable now'
    );
  });

  it('holds Trigger busy while the run is busy even after the gate has matured', async () => {
    const run = makeCraftingRun();
    const executed = [];
    // Matured gate (now past availableAt) would normally enable the button.
    const svc = {
      journal: {
        busyRunId: run.id,
        execute: (busyRun) => {
          executed.push(busyRun?.id);
        },
      },
      getWorldTimeComponents: () => null,
    };
    const target = await mount({ run, now: 2000, services: svc });
    // Busy, not disabled (issue 2540): Trigger keeps its tab stop and refuses the press.
    const trigger = target.querySelector('[data-run-action="primary"]');
    assert.equal(trigger.disabled, false, 'busy keeps the tab stop');
    assert.equal(trigger.getAttribute('aria-disabled'), 'true');
    assert.equal(trigger.getAttribute('aria-busy'), 'true');
    trigger.click();
    assert.deepEqual(executed, [], 'a busy Trigger swallows the press');
  });

  it('marks a failed step node with the failed state', async () => {
    const run = makeCraftingRun({
      status: 'failed',
      derivedStatus: 'failed',
      stepIndex: 0,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: 'Botched' },
          lastCheckResult: null,
        },
      ],
    });
    const target = await harness.mount({ run, now: 0, services: services() });
    assert.equal(
      target.querySelector('[data-journal-verdict]').getAttribute('data-journal-verdict'),
      'failed'
    );
    assert.ok(
      !target.querySelector('[data-journal-actions]'),
      'terminal run shows no actions panel'
    );
  });

  it('falls back to the last step detail for a terminal run with no currentStep', async () => {
    const run = makeSucceededRun({
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'succeeded',
          timeGate: null,
          detail: {
            requiredSeconds: 600,
            tools: [{ id: 'tool-mortar', name: 'Mortar & Pestle', img: 'icons/tool.webp' }],
            checkLabel: null,
            failureText: null,
          },
          lastCheckResult: null,
        },
        {
          stepId: 's2',
          stepName: 'Bottle',
          index: 1,
          status: 'succeeded',
          timeGate: null,
          detail: {
            requiredSeconds: 300,
            tools: [{ id: 'tool-flask', name: 'Flask', img: 'icons/tool.webp' }],
            checkLabel: null,
            failureText: null,
          },
          lastCheckResult: null,
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-stage-card]');
    assert.ok(details, 'step details render for a terminal run without a currentStep');
    assert.equal(
      target.querySelectorAll('[data-history-stages] [data-stage-card]').length,
      2,
      'all attempted stages render together'
    );
    assert.match(target.querySelector('[data-history-stages]').textContent, /Brew.*Bottle/s);
  });

  it('selects the last EXECUTED step for a multi-step run that failed early (issue 738)', async () => {
    // All recipe steps are pre-created.
    const run = makeSucceededRun({
      status: 'failed',
      derivedStatus: 'failed',
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: {
            requiredSeconds: null,
            tools: [{ id: 'tool-mortar', name: 'Mortar & Pestle', img: 'icons/tool.webp' }],
            checkLabel: null,
            failureText: 'Botched the brew',
          },
          lastCheckResult: { success: false, formula: '1d20', total: 7, dc: 12, value: 7 },
          requirements: [],
          consumedIngredients: [],
        },
        {
          stepId: 's2',
          stepName: 'Bottle',
          index: 1,
          status: 'pending',
          timeGate: null,
          detail: {
            requiredSeconds: null,
            tools: [{ id: 'tool-flask', name: 'Flask', img: 'icons/tool.webp' }],
            checkLabel: null,
            failureText: null,
          },
          lastCheckResult: null,
          requirements: [],
          consumedIngredients: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-journal-history-detail]');
    assert.ok(!target.querySelector('[data-stage-nav]'), 'history is not a stage browser');
    assert.ok(
      details.textContent.includes('Botched the brew'),
      'shows the failed step failure text'
    );
    assert.ok(!details.textContent.includes('Flask'), 'does not show the unreached pending step');
  });

  it('renders the bare rolled value when a step has a value but no formula (issue 738)', async () => {
    const run = makeSucceededRun({
      status: 'failed',
      derivedStatus: 'failed',
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: null },
          // Legacy record: only a bare value, no formula/total.
          lastCheckResult: { success: false, formula: null, total: null, value: 9, dc: null },
          requirements: [],
          consumedIngredients: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-journal-history-detail]');
    assert.ok(details, 'historical evidence renders for a legacy no-formula roll');
    assert.ok(details.textContent.includes('RollResultValue'), 'bare-value roll fallback rendered');
    assert.ok(details.textContent.includes('9'), 'shows the bare rolled value');
  });

  it('does not fabricate "vs DC 0" when a formula roll has no static DC (issue 738)', async () => {
    // Progressive / dynamic-DC checks persist `dc: null`. Number(null) === 0 is
    // finite, so an unguarded coercion would render the WithDc variant "vs DC 0".
    const run = makeSucceededRun({
      status: 'failed',
      derivedStatus: 'failed',
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: null },
          lastCheckResult: { success: false, formula: '1d20', total: 7, dc: null, value: 7 },
          requirements: [],
          consumedIngredients: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-journal-history-detail]');
    assert.ok(details.textContent.includes('RollResult'), 'a roll row is still rendered');
    assert.ok(
      !details.textContent.includes('WithDc'),
      'the WithDc variant is not used for a null DC'
    );
    assert.ok(!details.textContent.includes('"dc"'), 'no DC is interpolated into the roll');
  });

  it('does not fabricate "vs DC 0" for a bare-value roll with no static DC (issue 738)', async () => {
    const run = makeSucceededRun({
      status: 'failed',
      derivedStatus: 'failed',
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: null },
          lastCheckResult: { success: false, formula: null, total: null, value: 9, dc: null },
          requirements: [],
          consumedIngredients: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-journal-history-detail]');
    assert.ok(
      details.textContent.includes('RollResultValue'),
      'the bare-value roll row is rendered'
    );
    assert.ok(
      !details.textContent.includes('WithDc'),
      'the WithDc variant is not used for a null DC'
    );
  });

  it('renders duplicate-component requirement rows without an each_key crash (issue 738)', async () => {
    // Two ingredient groups can reference the same component.
    const run = makeSucceededRun({
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'succeeded',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: null },
          lastCheckResult: null,
          consumedIngredients: [
            {
              componentId: 'c-iron',
              itemUuid: null,
              quantity: 2,
              name: 'Iron',
              img: 'icons/iron.webp',
            },
            {
              componentId: 'c-iron',
              itemUuid: null,
              quantity: 1,
              name: 'Iron',
              img: 'icons/iron.webp',
            },
          ],
          requirements: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const rows = target.querySelectorAll('[data-history-items="consumed"] [data-list-row="dense"]');
    assert.equal(rows.length, 2, 'both same-component requirement rows render');
  });

  it('renders no roll row when a check result has neither formula nor value (issue 738)', async () => {
    const run = makeSucceededRun({
      status: 'failed',
      derivedStatus: 'failed',
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'failed',
          timeGate: null,
          detail: {
            requiredSeconds: null,
            tools: [],
            checkLabel: null,
            failureText: 'Botched the brew',
          },
          // A minimal recorded check with an explicit null value must not fabricate "Rolled 0".
          lastCheckResult: { success: false, formula: null, total: null, value: null, dc: null },
          requirements: [],
          consumedIngredients: [],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const details = target.querySelector('[data-journal-history-detail]');
    assert.ok(details, 'historical detail renders for the failed step');
    assert.ok(details.textContent.includes('Botched the brew'), 'shows the failure text');
    assert.ok(!details.textContent.includes('RollResultValue'), 'no bare-value roll row rendered');
    assert.ok(!details.textContent.includes('RollResult'), 'no roll row rendered at all');
  });

  it("lists a step's required and consumed ingredients (issue 738)", async () => {
    const run = makeSucceededRun({
      currentStep: null,
      steps: [
        {
          stepId: 's1',
          stepName: 'Brew',
          index: 0,
          status: 'succeeded',
          timeGate: null,
          detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText: null },
          lastCheckResult: null,
          requirements: [
            {
              componentId: 'c-herb',
              itemUuid: null,
              quantity: 2,
              name: 'Dried Herb',
              img: 'icons/herb.webp',
            },
          ],
          consumedIngredients: [
            {
              componentId: 'c-herb',
              itemUuid: 'Item.herb',
              quantity: 2,
              name: 'Dried Herb',
              img: 'icons/herb.webp',
            },
          ],
        },
      ],
    });
    const target = await harness.mount({ run, now: 5000, services: services() });
    const consumed = target.querySelector('[data-history-items="consumed"]');
    assert.ok(
      !target.querySelector('[data-stage-fact^="requirement-"]'),
      'history does not repeat authored requirements as actual spending'
    );
    assert.ok(consumed, 'consumed section rendered');
    assert.ok(consumed.querySelector('[data-list-row="dense"]'), 'actual consumption rendered');
    assert.equal(consumed.querySelector('img').getAttribute('src'), 'icons/herb.webp');
    assert.ok(consumed.textContent.includes('Dried Herb'), 'consumed name rendered');
  });

  it('calls store.execute when the enabled primary action is clicked', async () => {
    const advanced = [];
    const svc = {
      journal: { busyRunId: '', execute: (run) => advanced.push(run?.id) },
      getWorldTimeComponents: () => null,
    };
    const target = await mount({ run: makeCraftingRun(), now: 2000, services: svc });
    target.querySelector('[data-run-action="primary"]').click();
    assert.deepEqual(advanced, ['run-craft-1'], 'advance invoked with the run');
  });

  it('shows an auto-resolve note and no Trigger button for a gathering run', async () => {
    const target = await harness.mount({ run: makeGatheringRun(), now: 0, services: services() });
    assert.ok(
      !target.querySelector('[data-run-action="primary"]'),
      'no manual action for legacy gathering'
    );
    assert.match(target.textContent, /WhatToExpect.Gathering/, 'auto-resolve guidance shown');
    assert.ok(!target.querySelector('[data-stage-nav]'), 'no stage nav for gathering');
    assert.ok(
      target.querySelector('[data-journal-summary-card="time"]'),
      'gathering summary shown in the body'
    );
  });

  it('lists created results only when the run succeeded, and hides actions', async () => {
    const target = await harness.mount({
      run: makeSucceededRun(),
      now: 5000,
      services: services(),
    });
    const results = target.querySelector('[data-history-items="produced"]');
    assert.ok(results, 'results section shown for a succeeded run');
    assert.ok(results.textContent.includes('Healing Potion'), 'result name rendered');
    // The harness's localize stub echoes the key + data.
    const resultText = results.querySelector('.fabricate-list-row-quantity').textContent;
    assert.ok(resultText.includes('Quantity'), 'quantity badge uses the localized quantity key');
    assert.ok(resultText.includes('3'), 'quantity badge shows the produced count');
    assert.ok(
      !target.querySelector('[data-journal-actions]'),
      'terminal run shows no actions panel'
    );
  });
});

// Issue 1773 PR4: the award face, mounted through RunDetail on a closed run that owes a pick.
const ALTERNATIVES = Object.freeze([
  { id: 'gem', kind: 'component', name: 'Gem', quantity: 2, quantityFormula: null },
  { id: 'coin', kind: 'currency', name: 'Gold', quantity: 3, amountText: '3 gp' },
  { id: 'ore', kind: 'component', name: 'Ore', quantity: 1, quantityFormula: '1d4' },
]);

function owedChoice(extra = {}) {
  return {
    choiceId: 'pick',
    stepIndex: 0,
    awardStrategy: 'upTo',
    count: 2,
    countRoll: null,
    ceiling: 2,
    alternatives: ALTERNATIVES.map((entry) => ({ unclaimable: null, ...entry })),
    ...extra,
  };
}

function owedRun({ choices = [owedChoice()], blocker = null } = {}) {
  return {
    ...makeSucceededRun(),
    key: '["Actor.a","crafting","owed"]',
    id: 'owed',
    lifecycleContract: 'current',
    awardChoicePending: choices.length > 0,
    awardChoiceBlocker: blocker,
    awardChoices: choices,
    actions: { chooseAward: blocker === null, dismiss: false },
  };
}

/**
 * A journal whose settle answers as the reload would: `next` replaces the mounted run, and a
 * `refused` settle answers a refusal with the run unchanged.
 */
function settlingJournal(next, { refused = false } = {}) {
  const sent = [];
  return {
    sent,
    busyRunKey: '',
    async chooseAward(_run, request) {
      sent.push(request);
      if (refused) return { success: false, reason: 'operation-failed' };
      await harness.setProps({ run: next });
      return { success: true };
    },
  };
}

const tile = (target, id) => target.querySelector(`[data-award-alternative="${id}"] button`);
const confirmButton = (target) => target.querySelector('[data-award-confirm]');

async function settleTurns() {
  for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
  await new Promise((settle) => setTimeout(settle, 0));
}

describe('RunDetail award face (issue 1773)', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  it('V&A 13: a disabled tile cannot be picked, and an unclaimable one states why', async () => {
    const alternatives = [
      { ...ALTERNATIVES[0], unclaimable: null },
      { ...ALTERNATIVES[1], unclaimable: 'unitMissing' },
    ];
    const choices = [owedChoice({ alternatives })];
    const target = await harness.mount({
      run: owedRun({ choices }),
      journal: settlingJournal(null),
    });
    const gold = tile(target, 'coin');
    assert.equal(gold.disabled, true);
    gold.click();
    await settleTurns();
    assert.equal(gold.getAttribute('aria-pressed'), 'false', 'a click adds no pick');
    assert.equal(confirmButton(target).disabled, true, 'nothing is picked yet');
    const reason = target.querySelector('[data-requirement-reason="coin"]');
    assert.match(reason.textContent, /Unclaimable\.unitMissing/);
    assert.ok(gold.getAttribute('aria-describedby').includes(reason.id), 'the tile names why');
  });

  it('scenario "A player reaches the reward ceiling": unpicked tiles are disabled and a sentence says why', async () => {
    const target = await harness.mount({ run: owedRun(), journal: settlingJournal(null) });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, true, 'a third pick is refused');
    const status = target.querySelector('[data-award-status]');
    assert.equal(status.getAttribute('role'), 'status');
    assert.match(status.textContent, /AwardChoice\.Ceiling/);
    for (const id of ['gem', 'coin', 'ore']) {
      assert.ok(tile(target, id).getAttribute('aria-describedby').includes(status.id), id);
    }
    tile(target, 'gem').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, false, 'unpicking one reopens the rest');
  });

  it('V&A 13: under any one of another press moves the pick and no tile is disabled', async () => {
    const choices = [owedChoice({ awardStrategy: 'anyOne', ceiling: 1 })];
    const target = await harness.mount({
      run: owedRun({ choices }),
      journal: settlingJournal(null),
    });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'gem').getAttribute('aria-pressed'), 'false', 'the pick moved');
    assert.equal(tile(target, 'coin').getAttribute('aria-pressed'), 'true');
    assert.ok(['gem', 'coin', 'ore'].every((id) => !tile(target, id).disabled));
  });

  it('V&A 13: confirm sends one settle and moves focus to the claimed heading, never the document', async () => {
    const journal = settlingJournal(owedRun({ choices: [] }));
    const target = await harness.mount({ run: owedRun(), journal });
    tile(target, 'coin').click();
    await settleTurns();
    const confirm = confirmButton(target);
    assert.ok(confirm.classList.contains('is-primary'), "confirm is the stage's primary");
    confirm.focus();
    confirm.click();
    await settleTurns();
    await settleTurns();
    assert.deepEqual(journal.sent, [{ choiceId: 'pick', picks: ['coin'] }]);
    const claimed = target.querySelector('[data-award-claimed]');
    assert.ok(Boolean(claimed), 'the claimed notice renders');
    assert.ok(document.activeElement === claimed, 'focus is on the claimed notice');
    const notice = claimed.querySelector('[data-award-outcome="claimed"]');
    assert.equal(notice.dataset.noticeTone, 'success', 'a state that just happened is a Notice');
    assert.match(notice.textContent, /AwardChoice\.Claimed/);
    assert.match(notice.textContent, /Gold 3 gp/, 'it names what was claimed');
  });

  it('a choice closed with nothing claimable reads as closed without a reward, never claimed', async () => {
    const alternatives = ALTERNATIVES.map((entry) => ({ ...entry, unclaimable: 'unitMissing' }));
    const journal = settlingJournal(owedRun({ choices: [] }));
    const target = await harness.mount({
      run: owedRun({ choices: [owedChoice({ alternatives })] }),
      journal,
    });
    assert.match(confirmButton(target).textContent, /AwardChoice\.Forfeit/);
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    assert.deepEqual(journal.sent, [{ choiceId: 'pick', picks: [] }]);
    const notice = target.querySelector(
      ':scope [data-award-claimed] [data-award-outcome="forfeited"]'
    );
    assert.match(notice.textContent, /AwardChoice\.ClosedEmpty/);
    assert.doesNotMatch(notice.textContent, /AwardChoice\.Claimed/);
  });

  it('a held pick that becomes unclaimable stops counting, so the face never dead-ends', async () => {
    const target = await harness.mount({ run: owedRun(), journal: settlingJournal(null) });
    tile(target, 'gem').click();
    await settleTurns();
    tile(target, 'coin').click();
    await settleTurns();
    assert.equal(tile(target, 'ore').disabled, true, 'two picks hold the ceiling');
    const coinGone = ALTERNATIVES.map((entry) => ({
      ...entry,
      unclaimable: entry.id === 'coin' ? 'unitMissing' : null,
    }));
    await harness.setProps({ run: owedRun({ choices: [owedChoice({ alternatives: coinGone })] }) });
    await settleTurns();
    assert.equal(tile(target, 'coin').getAttribute('aria-pressed'), 'false', 'the pick is dropped');
    assert.equal(tile(target, 'ore').disabled, false, 'and no longer holds the ceiling');
    const noneLeft = ALTERNATIVES.map((entry) => ({ ...entry, unclaimable: 'unitMissing' }));
    await harness.setProps({ run: owedRun({ choices: [owedChoice({ alternatives: noneLeft })] }) });
    await settleTurns();
    assert.equal(confirmButton(target).disabled, false, 'closing without a reward stays open');
  });

  it("a refused confirm drops the choice's picks", async () => {
    const journal = settlingJournal(null, { refused: true });
    const target = await harness.mount({ run: owedRun(), journal });
    tile(target, 'gem').click();
    await settleTurns();
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    assert.equal(journal.sent.length, 1);
    assert.equal(tile(target, 'gem').getAttribute('aria-pressed'), 'false');
    assert.equal(confirmButton(target).disabled, true, 'nothing is picked to send again');
  });

  it('a run awaiting recovery draws no tiles, whatever choices it still lists', async () => {
    const target = await harness.mount({
      run: { ...owedRun(), recoveryEvidence: { required: true, effects: [] } },
      journal: settlingJournal(null),
    });
    assert.ok(!target.querySelector('[data-award-face]'), 'no face over an uncertain settle');
  });

  it('after a settle with another choice owed, focus moves to that choice', async () => {
    const second = owedChoice({ choiceId: 'second', stepIndex: 1 });
    const journal = settlingJournal(owedRun({ choices: [second] }));
    const target = await harness.mount({
      run: owedRun({ choices: [owedChoice(), second] }),
      journal,
    });
    const [, nextConfirm] = target.querySelectorAll('[data-award-confirm]');
    assert.ok(!nextConfirm.classList.contains('is-primary'), 'one primary for the stage');
    tile(target, 'gem').click();
    await settleTurns();
    confirmButton(target).click();
    await settleTurns();
    await settleTurns();
    const focused = document.activeElement;
    assert.ok(Boolean(focused?.closest?.('[data-award-choice-id="second"]')), 'focus moved on');
  });

  it('a viewer who is neither owner nor GM reads the tiles and has no confirm', async () => {
    const target = await harness.mount({
      run: owedRun({ blocker: 'notOwner' }),
      journal: settlingJournal(null),
    });
    assert.ok(Boolean(target.querySelector(':scope [data-award-alternative="gem"] [role="img"]')));
    assert.ok(!tile(target, 'gem'), 'no pressable tile');
    assert.ok(!confirmButton(target), 'no confirm');
    assert.match(target.querySelector('[data-award-blocker]').textContent, /AwardChoice\.ReadOnly/);
  });

  it('with no GM connected the face states active-gm-missing and keeps the choice', async () => {
    const target = await harness.mount({
      run: owedRun({ blocker: 'active-gm-missing' }),
      journal: settlingJournal(null),
    });
    tile(target, 'gem').click();
    await settleTurns();
    assert.equal(confirmButton(target).disabled, true);
    const blocker = target.querySelector('[data-award-blocker="active-gm-missing"]');
    assert.match(blocker.textContent, /Actions\.AuthorityUnavailable/);
  });
});

describe('RunDetail Native Reconciliation', () => {
  before(() => harness.setup());
  afterEach(() => harness.remount());
  after(() => harness.teardown());

  const GM = { id: 'gm-1', isGM: true };
  const PLAYER = { id: 'player-1', isGM: false };
  const CLAIM = {
    claimId: 'claim-3',
    requestKind: 'command',
    failureReason: null,
    failureMessage: null,
    claimedAt: 1,
  };
  const receipt = (name) => ({
    actorUuid: 'Actor.native',
    itemUuid: `Actor.native.Item.${name}`,
    quantity: 1,
    name,
    img: null,
  });

  function nativeRun({ activeGM = true, viewer = GM, claim = null, closed = null } = {}) {
    const record = {
      id: 'salvage-native',
      craftingSystemId: 'sys-1',
      componentId: 'ore',
      status: closed ? 'cancelled' : 'waitingTime',
      startedAt: 100,
      ...(closed && { finishedAt: 190, gmReconciliation: closed }),
      timeGate: { requiredSeconds: 60, initiatedAt: 100, availableAt: 160 },
      consumedComponents: [receipt('Hide')],
      createdResults: [receipt('Scrap')],
      historySettlement: { consumption: 'complete', awards: 'uncertain' },
    };
    const listing = new RunJournalBuilder({
      salvageRunManager: {
        getActiveRuns: () => (closed ? [] : [record]),
        getRunHistory: () => (closed ? [record] : []),
      },
      isActiveGM: () => activeGM,
      getJournalActionAvailability: () => ({ available: true, ...(claim && { retained: claim }) }),
      nowWorldTime: () => 200,
    }).buildListing({ actor: { id: 'native', uuid: 'Actor.native', isOwner: true }, viewer });
    return closed ? listing.history[0] : listing.activeRuns[0];
  }

  function gmServices(answer = { success: true }) {
    const calls = [];
    const bag = {
      ...services(),
      notify: (message) => {
        calls.push(['notify', message]);
      },
      reconcileUncertainJournalRun: (options) => {
        calls.push(['reconcile', options]);
        return Promise.resolve(answer);
      },
    };
    bag.journal.load = (quiet) => {
      calls.push(['load', quiet]);
    };
    return { bag, calls };
  }

  async function recordOutcome(target) {
    const control = target.querySelector('[data-journal-native-outcome]');
    assert.ok(Boolean(control), 'the active GM is offered Record outcome…');
    control.click();
    await new Promise((settle) => setTimeout(settle, 0));
    await new Promise((settle) => setTimeout(settle, 0));
  }

  it('records the chosen disposition once, then notifies and re-reads the Journal', async () => {
    const { bag, calls } = gmServices();
    await withDialog(press('reconciled'), async (dialogs) => {
      const target = await harness.mount({
        run: nativeRun(),
        now: 200,
        services: bag,
        journal: bag.journal,
      });
      const control = target.querySelector(
        ':scope [data-journal-recovery-evidence] [data-journal-native-outcome]'
      );
      assert.match(control.textContent, /NativeRecovery\.Action/);
      await recordOutcome(target);
      assert.equal(dialogs.length, 1);
      assert.deepEqual(
        dialogs[0].buttons.map((button) => button.action),
        ['reconciled', 'abandoned', 'cancel']
      );
      assert.equal(dialogs[0].buttons.find((button) => button.default)?.action, 'cancel');
      assert.match(dialogs[0].content, /NativeRecovery\.Effect/);
      assert.deepEqual(calls, [
        [
          'reconcile',
          {
            actorUuid: 'Actor.native',
            runType: 'salvage',
            runId: 'salvage-native',
            disposition: 'reconciled',
          },
        ],
        [
          'notify',
          'FABRICATE.App.Journal.NativeRecovery.Closed:{"disposition":"FABRICATE.App.Journal.Recovery.Disposition.reconciled"}',
        ],
        ['load', true],
      ]);
    });
  });

  it('notifies a refusal by its localized reason and re-reads the Journal', async () => {
    const { bag, calls } = gmServices({ success: false, reason: 'run-not-uncertain' });
    await withDialog(press('abandoned'), async () => {
      const target = await harness.mount({
        run: nativeRun(),
        now: 200,
        services: bag,
        journal: bag.journal,
      });
      await recordOutcome(target);
      assert.equal(calls[0][1].disposition, 'abandoned');
      assert.deepEqual(calls.slice(1), [
        ['notify', 'FABRICATE.App.Journal.Reason.RunNotUncertain'],
        ['load', true],
      ]);
    });
  });

  for (const [label, respond] of [
    [
      'Enter, which presses the default',
      (options) => options.buttons.find((button) => button.default)?.callback?.(),
    ],
    ['Cancel', press('cancel')],
    ['closing the window', (options) => options.close?.()],
  ]) {
    it(`records nothing on ${label}`, async () => {
      const { bag, calls } = gmServices();
      await withDialog(respond, async (dialogs) => {
        const target = await harness.mount({
          run: nativeRun(),
          now: 200,
          services: bag,
          journal: bag.journal,
        });
        await recordOutcome(target);
        assert.equal(dialogs.length, 1);
        assert.deepEqual(calls, []);
        assert.ok(!target.querySelector('[data-journal-native-outcome]').hasAttribute('aria-busy'));
      });
    });
  }

  it('opens one dialog for a double click and shows the control busy while recording', async () => {
    let answer = null;
    let release = null;
    const { bag, calls } = gmServices();
    bag.reconcileUncertainJournalRun = (options) => {
      calls.push(['reconcile', options]);
      return new Promise((settle) => (release = () => settle({ success: true })));
    };
    await withDialog(
      (options) => (answer = options),
      async (dialogs) => {
        const target = await harness.mount({
          run: nativeRun(),
          now: 200,
          services: bag,
          journal: bag.journal,
        });
        const control = target.querySelector('[data-journal-native-outcome]');
        control.click();
        control.click();
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(dialogs.length, 1, 'the second click opens no second dialog');
        press('reconciled')(answer);
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(control.getAttribute('aria-busy'), 'true');
        assert.match(control.textContent, /Actions\.Working/);
        control.click();
        release();
        await new Promise((settle) => setTimeout(settle, 0));
        await new Promise((settle) => setTimeout(settle, 0));
        assert.equal(dialogs.length, 1);
        assert.equal(calls.filter(([kind]) => kind === 'reconcile').length, 1);
        assert.ok(!control.hasAttribute('aria-busy'));
      }
    );
  });

  it('offers no control to a player or to a GM who is not the active GM', async () => {
    for (const run of [
      nativeRun({ activeGM: false, viewer: PLAYER }),
      nativeRun({ activeGM: false }),
    ]) {
      const target = await harness.mount({ run, now: 200, services: services() });
      assert.ok(
        Boolean(target.querySelector('[data-journal-recovery-evidence]')),
        'the receipts still show'
      );
      assert.ok(!target.querySelector('[data-journal-native-outcome]'), 'but no control');
      harness.remount();
    }
  });

  it('keeps Release claim… in the notice and Record outcome… at the receipts foot', async () => {
    const target = await harness.mount({
      run: nativeRun({ claim: CLAIM }),
      now: 200,
      services: services(),
    });
    const notice = target.querySelector(':scope [data-journal-recovery] [data-notice-action]');
    assert.match(notice?.textContent ?? '', /Recovery\.Action/);
    const evidence = target.querySelector('[data-journal-recovery-evidence]');
    assert.ok(Boolean(evidence.querySelector('[data-journal-native-outcome]')));
    assert.ok(!evidence.querySelector('[data-notice-action]'));
  });

  it('renders a closed history entry with its uncertain receipts, who closed it and the note', async () => {
    const closed = {
      disposition: 'abandoned',
      userId: 'gm-1',
      userName: 'Morgan',
      note: 'Counted the scrap',
    };
    const run = nativeRun({ closed });
    assert.equal(run.recoveryEvidence.status, 'gmClosed');
    const target = await harness.mount({ run, now: 200, services: services() });
    const history = target.querySelector('[data-journal-history-detail]');
    const evidence = history.querySelector('[data-journal-recovery-evidence]');
    assert.ok(Boolean(evidence), 'the receipts render on the history face');
    const awards = evidence.querySelector('[data-effect-phase="applying"]');
    assert.match(awards.textContent, /Scrap/, 'the uncertain award keeps its receipt');
    assert.match(awards.textContent, /Notice\.Effect/);
    assert.ok(
      !history.querySelector('[data-history-items="produced"]'),
      'never listed as recovered'
    );
    assert.ok(!target.querySelector('[data-journal-recovery]'), 'and no recovery notice');
    assert.ok(!target.querySelector('[data-journal-native-outcome]'));
    assert.match(evidence.textContent, /NativeRecovery\.ClosedBy/);
    assert.match(
      evidence.textContent,
      /Morgan · FABRICATE\.App\.Journal\.Recovery\.Disposition\.abandoned/
    );
    assert.match(evidence.textContent, /NativeRecovery\.GmNote[\s\S]*Counted the scrap/);
    assert.match(
      target.querySelector('[data-journal-guidance]').textContent,
      /History\.ClosedGmReconciled/
    );
  });

  it('names an unknown closer as a GM and omits an absent note', async () => {
    const run = nativeRun({
      closed: { disposition: 'reconciled', userId: 'gm-1', userName: null },
    });
    const target = await harness.mount({ run, now: 200, services: services() });
    const evidence = target.querySelector('[data-journal-recovery-evidence]');
    assert.match(
      evidence.textContent,
      /NativeRecovery\.ClosedByUnknown · FABRICATE\.App\.Journal\.Recovery\.Disposition\.reconciled/
    );
    assert.doesNotMatch(evidence.textContent, /NativeRecovery\.GmNote/);
  });
});
