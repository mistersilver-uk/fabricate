// Fixtures shared by the RunDetail mounted suite: run listings built through the real journal
// builder, and the DialogV2 stand-in the release prompts open.
import { IngredientSet } from '../../src/models/IngredientSet.js';
import { CraftingRunManager } from '../../src/systems/CraftingRunManager.js';
import { GatheringRunManager } from '../../src/systems/GatheringRunManager.js';
import { RunJournalBuilder } from '../../src/ui/presenters/RunJournalBuilder.js';

import { makeSucceededRun } from './journal-fixtures.js';

export async function projectGatheringRecord(
  payload,
  status = 'succeeded',
  executionJournal = null
) {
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
export async function withDialog(respond, body) {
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

export const press = (action) => (options) =>
  options.buttons.find((button) => button.action === action)?.callback?.();

// An unbegun stage has no clock.
export const stageWaitingOn = (componentId, held) => {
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

// The award face, mounted through RunDetail on a closed run that owes a pick.
export const ALTERNATIVES = Object.freeze([
  { id: 'gem', kind: 'component', name: 'Gem', quantity: 2, quantityFormula: null },
  { id: 'coin', kind: 'currency', name: 'Gold', quantity: 3, amountText: '3 gp' },
  { id: 'ore', kind: 'component', name: 'Ore', quantity: 1, quantityFormula: '1d4' },
]);

export function owedChoice(extra = {}) {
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

export function owedRun({ choices = [owedChoice()], blocker = null } = {}) {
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

const GM = { id: 'gm-1', isGM: true };
export const PLAYER = { id: 'player-1', isGM: false };
export const CLAIM = {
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

export function nativeRun({ activeGM = true, viewer = GM, claim = null, closed = null } = {}) {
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

/** A closed crafting run whose one recorded award has quantity 0, in the given terminal `status`. */
export async function zeroAwardRun(status) {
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
  Reflect.set(globalThis, 'foundry', { utils: { randomID: () => 'zero-run' } });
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
    Reflect.set(globalThis, 'foundry', savedFoundry);
  }
  return run;
}

/** A failed one-step crafting run in history whose step recorded `lastCheckResult`. */
export function failedCheckRun(lastCheckResult, failureText = null) {
  return makeSucceededRun({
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
        detail: { requiredSeconds: null, tools: [], checkLabel: null, failureText },
        lastCheckResult,
        requirements: [],
        consumedIngredients: [],
      },
    ],
  });
}

export const text = (node) => node.textContent.trim();
export const factValue = (scope, label) => {
  const row = [...scope.querySelectorAll('[data-journal-fact]')].find(
    (fact) => text(fact.querySelector('.journal-fact-label')) === label
  );
  return row ? text(row.querySelector('.journal-fact-value')) : undefined;
};

/** The dialog body's paragraphs, read back through DOM parsing. */
export const dialogParagraphs = (options) => {
  const holder = document.createElement('div');
  holder.innerHTML = options.content;
  return [...holder.querySelectorAll('p')].map(text);
};
