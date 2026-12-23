/**
 * A Journal stage's Choose one band from the builder's own availability: an All-of option's parts,
 * a coin part judged on its own affordability or read off the balance against the coin above it,
 * and an override naming a removed option.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
});

const { IngredientSet } = await import('../../src/models/IngredientSet.js');
const { RunJournalBuilder } = await import('../../src/ui/presenters/RunJournalBuilder.js');
const { stageBands } = await import('../../src/ui/svelte/apps/journal/stageRequirements.js');
const { choiceBandFrames } = await import('../../src/ui/presenters/choiceBandFrames.js');
const { VERDICT_CASES } = await import('../helpers/choiceBandFixtures.js');

const BAND = 'FABRICATE.App.Crafting.Band';
const RECIPE = { id: 'r', craftingSystemId: 's' };
const component = (componentId, quantity = 1) => ({
  quantity,
  match: { type: 'component', componentId },
});
const coins = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'sp', amount } });
const tagged = (tag) => ({ quantity: 1, match: { type: 'tags', tags: [tag] } });
const held = (componentId, quantity, tags = []) => ({
  uuid: `Item.${componentId}`,
  name: componentId,
  componentId,
  tags,
  system: { quantity },
});
const matches = (option, item) =>
  option?.match?.type === 'tags'
    ? option.match.tags.every((tag) => item.tags.includes(tag))
    : option?.match?.componentId === item.componentId;

/** The stage's band choices as the builder derives them, for `overrides` over `items`, under
 * the `above` groups authored before the band. */
function stage(options, { items, overrides = {}, purse = 0, above = [] }) {
  const ingredientSet = IngredientSet.fromJSON({
    id: 'set',
    ingredientGroups: [...above, { id: 'g', name: 'Grip', options }],
  });
  const builder = new RunJournalBuilder({
    recipeManager: { ingredientMatchesItem: (_recipe, option, item) => matches(option, item) },
    getComponent: (_system, id) => ({ name: id, img: null }),
    affordCurrency: ({ match }) => purse >= Number(match.amount),
  });
  const args = { recipe: RECIPE, actor: null, items, optionOverrides: overrides, system: null };
  const selection = builder._resolveIngredientSelection({
    ...args,
    ingredientSet,
    editFeasibility: true,
  });
  const group = ingredientSet.ingredientGroups.find(({ id }) => id === 'g');
  const choice = builder._choiceAvailability({ ...args, group, ingredientSet, selection });
  const requirement = builder._requirementPresentation({ ...args, group, selection, choice });
  const [band] = stageBands({ choices: [choice], requirements: [requirement] });
  return { choice, band, frames: choiceBandFrames(band) };
}

describe('a Journal stage band read from the builder', () => {
  let restoreI18n;
  before(() => {
    restoreI18n = installKeyedI18n();
  });
  after(() => restoreI18n?.());

  it('reports each All-of part off its own held stock', () => {
    const { choice, frames } = stage(
      [{ allOf: [component('oak', 2), component('sinew')] }, component('bone')],
      { items: [held('oak', 1), held('sinew', 3), held('bone', 1)] }
    );
    assert.deepEqual(
      choice.report[0].map(({ have, need }) => [have, need]),
      [
        [1, 2],
        [3, 1],
      ]
    );
    assert.deepEqual(
      frames.frames[0].tiles.map((tile) => [tile.pip, tile.short]),
      [
        ['1/2', true],
        ['3/1', false],
      ]
    );
    assert.equal(frames.frames[0].foot, localized(`${BAND}.NeedMore`, { count: 1, name: 'oak' }));
  });

  it('judges a coin part on its own affordability, never on its short sibling', () => {
    const options = [{ allOf: [coins(5), component('oak', 2)] }, component('bone')];
    const items = [held('oak', 1), held('bone', 1)];
    const affordable = stage(options, { items, purse: 10 });
    assert.deepEqual(
      affordable.frames.frames[0].tiles.map((tile) => tile.short),
      [false, true]
    );
    assert.equal(
      affordable.frames.frames[0].foot,
      localized(`${BAND}.NeedMore`, { count: 1, name: 'oak' })
    );
    const broke = stage(options, { items, purse: 0 });
    assert.deepEqual(
      broke.frames.frames[0].tiles.map((tile) => tile.short),
      [true, true]
    );
  });

  it('reads an unchosen available option met where the chosen plan spends its stack above', () => {
    const { choice, frames } = stage([component('steel'), component('bone')], {
      items: [held('bone', 1, ['bone']), held('antler', 1, ['bone']), held('steel', 1)],
      above: [{ id: 'fixed', name: 'Bone', options: [tagged('bone')] }],
    });
    assert.equal(frames.chosenId, '0');
    assert.equal(choice.options[1].available, true, 'the solver funds the tag from the antler');
    assert.deepEqual(
      frames.frames[1].tiles.map((tile) => [tile.pip, tile.short]),
      [['1/1', false]]
    );
    assert.equal(frames.frames[1].short, false);
  });

  it('keeps an override naming a removed option chosen on its fallback, short and stale', () => {
    const { band, frames } = stage([component('oak'), component('bone')], {
      items: [held('oak', 1), held('bone', 1)],
      overrides: { g: { optionIndex: 7 } },
    });
    assert.equal(band.stale, true);
    assert.equal(frames.chosenId, '0');
    assert.equal(frames.frames[0].short, true);
    assert.equal(frames.frames[0].foot, localized(`${BAND}.Stale`));
    assert.equal(frames.frames[1].short, false);
  });
});

/** Group `g` of a coin fixture as the Journal reads it, with the fixture's purse seams. */
function coinStage(name, { balance = VERDICT_CASES[name].balance } = {}) {
  const { groups, overrides = {}, affordCurrency, affordSpendsTogether } = VERDICT_CASES[name];
  const ingredientSet = IngredientSet.fromJSON({ id: 'set', ingredientGroups: groups });
  const builder = new RunJournalBuilder({
    recipeManager: {
      ingredientMatchesItem: () => false,
      // An id that is not the unit's display name, so a raw id read would show.
      _resolveNormalizedCurrencyUnits: () => [{ id: 'sp', abbreviation: 'sv', label: 'Silver' }],
    },
    affordCurrency: ({ match }) => affordCurrency(match),
    currencySpendsProbe: () => affordSpendsTogether,
    currencyBalance: () => balance,
  });
  const args = { recipe: RECIPE, actor: null, items: [], optionOverrides: overrides, system: null };
  const selection = builder._resolveIngredientSelection({ ...args, ingredientSet });
  const group = ingredientSet.ingredientGroups.find(({ id }) => id === 'g');
  const choice = builder._choiceAvailability({ ...args, group, ingredientSet, selection });
  const requirement = builder._requirementPresentation({ ...args, group, selection, choice });
  const [band] = stageBands({ choices: [choice], requirements: [requirement] });
  return { selection, choice, band, frames: choiceBandFrames(band) };
}

const stockOf = ({ have, need, claimedAbove }) => ({ have, need, claimedAbove });

describe('a Journal coin part read off the balance against the coin above it', () => {
  let restoreI18n;
  before(() => {
    restoreI18n = installKeyedI18n();
  });
  after(() => restoreI18n?.());

  it('reads the example as the crafting window does: have 10, used above 6, need 6', () => {
    const { selection, choice, band, frames } = coinStage('coinsExhausted');
    assert.equal(selection.success, false);
    assert.deepEqual(choice.report[1].map(stockOf), [{ have: 10, need: 6, claimedAbove: 6 }]);
    assert.deepEqual(
      band.options[1].parts.map(({ isCurrency, unitLabel, name }) => [isCurrency, unitLabel, name]),
      [[true, 'sv', '6 sv']]
    );
    const frame = frames.frames[1];
    assert.equal(frames.chosenId, '1');
    assert.equal(frame.short, true);
    assert.deepEqual(
      frame.tiles.map((tile) => tile.pip),
      ['4/6']
    );
    assert.equal(
      frame.foot,
      localized(`${BAND}.NeedMoreCurrency`, {
        count: 2,
        unit: 'sv',
        name: '6 sv',
      })
    );
    assert.equal(
      frame.footDetail,
      localized(`${BAND}.UsedAboveCurrency`, { count: 6, unit: 'sv' })
    );
  });

  it('counts a coin part as its whole need, used above, when no balance is readable', () => {
    const unreadable = { balanceIn: () => null, worth: () => 1 };
    const { choice, frames } = coinStage('coinsExhausted', { balance: unreadable });
    assert.deepEqual(choice.report[1].map(stockOf), [{ have: 6, need: 6, claimedAbove: 6 }]);
    assert.equal(frames.frames[1].short, true);
    assert.equal(
      frames.frames[1].footDetail,
      localized(`${BAND}.UsedAboveCurrency`, { count: 6, unit: 'sv' })
    );
  });

  it('reads a coin part the purse pays exactly beside the coin above it met', () => {
    const { selection, choice, frames } = coinStage('coinsAbove');
    assert.equal(selection.success, true);
    assert.deepEqual(choice.report[1].map(stockOf), [{ have: 35, need: 15, claimedAbove: 20 }]);
    assert.equal(frames.frames[1].short, false);
  });
});

const gp = (amount) => ({ quantity: 1, match: { type: 'currency', unit: 'gp', amount } });
const coinRecipe = () => ({
  id: 'coin-recipe',
  name: 'Seal a Writ',
  craftingSystemId: 's',
  steps: [{ id: 's0' }],
  getExecutionSteps: () => [
    {
      id: 's0',
      toolIds: [],
      timeRequirement: { hours: 1 },
      ingredientSets: [
        IngredientSet.fromJSON({
          id: 'coin',
          ingredientGroups: [
            { id: 'fee', name: 'Fee', options: [gp(6)] },
            { id: 'grip', name: 'Grip', options: [component('oak'), gp(6)] },
          ],
        }),
      ],
    },
  ],
});

/** The Journal's projection of a one-stage run over `coinRecipe`, 10 gp held, the band on 6 gp. */
function projectCoinStage(stepOverrides = {}) {
  const recipe = coinRecipe();
  const raw = {
    id: 'run-1',
    craftingSystemId: 's',
    recipeId: recipe.id,
    status: 'inProgress',
    startedAt: 100,
    updatedAt: 150,
    currentStepIndex: 0,
    lifecycleVersion: 1,
    runRevision: 0,
    completionMode: 'manual',
    pausedDurationSeconds: 0,
    componentSourceActorUuids: ['Actor.a'],
    steps: [
      {
        stepId: 's0',
        stepName: 'Seal',
        index: 0,
        status: 'inProgress',
        selectionPlan: {
          selectedIngredientSetId: 'coin',
          ingredientOptionOverrides: { grip: { optionIndex: 1 } },
        },
        ...stepOverrides,
      },
    ],
  };
  const builder = new RunJournalBuilder({
    craftingRunManager: { getActiveRuns: () => [raw], getRunHistory: () => [] },
    recipeManager: { getRecipe: () => recipe, ingredientMatchesItem: () => false },
    recipeVisibility: { evaluateRecipeAccess: () => ({ visible: true }) },
    resolutionModeService: { getMode: () => 'simple' },
    getSystem: () => ({ id: 's', name: 'Scribing', resolutionMode: 'simple', features: {} }),
    nowWorldTime: () => 200,
    // 10 gp held: the fixed 6 gp and the chosen 6 gp each fit alone, never together.
    affordCurrency: ({ match }) => Number(match.amount) <= 10,
    currencySpendsProbe: () => (spends) =>
      spends.reduce((sum, spend) => sum + Number(spend.amount), 0) <= 10,
    currencyBalance: () => ({ balanceIn: () => 10, worth: () => 1 }),
  });
  const actor = { id: 'a', uuid: 'Actor.a', name: 'Akra', isOwner: true, items: [] };
  return builder.buildListing({ actor, viewer: { id: 'u', isGM: false } }).activeRuns[0];
}

describe('a Journal stage the purse cannot pay beside the coin above it', () => {
  it('reports currency required with the chosen frame short, before the stage starts', () => {
    const run = projectCoinStage();
    assert.equal(run.currentStep.selectionAvailability.success, false);
    assert.equal(run.actions.execute, false);
    assert.equal(run.actions.disabledReason, 'currencyRequired');
    const [band] = stageBands(run.currentStep.selectionAvailability);
    assert.equal(band.groupId, 'grip');
    assert.equal(band.selectedOptionIndex, 1);
    assert.equal(band.options[1].satisfied, false, 'the chosen frame reads short');
    assert.deepEqual(
      band.options[1].parts.map(({ have, need, claimedAbove, isCurrency }) => ({
        have,
        need,
        claimedAbove,
        isCurrency,
      })),
      [{ have: 10, need: 6, claimedAbove: 6, isCurrency: true }]
    );
  });

  it('never judges the purse again once the stage has started', () => {
    const started = projectCoinStage({
      status: 'waitingTime',
      preparedConsumption: { consumedSummary: [] },
      timeGate: { requiredSeconds: 3600, initiatedAt: 150, availableAt: 3750 },
    });
    assert.equal(started.currentStep.selectionAvailability.locked, true);
    assert.deepEqual(stageBands(started.currentStep.selectionAvailability), []);
    assert.notEqual(started.actions.disabledReason, 'currencyRequired');
  });
});
