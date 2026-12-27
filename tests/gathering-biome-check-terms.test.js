/**
 * Biome check terms (#3874): a gathering task's per-biome roll expression and DC shift, stored as
 * `biomeCheckTerms`, placed per place at projection, rolled once at the authority's roll into one
 * mandatory benefit the check's own router places, at all four check sites.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planModifierPlacement, SUM_OVER_EVALUATION } from '../src/systems/checkModifierRouter.js';
import { evaluatePreparedRunCheck } from '../src/systems/checkRoll.js';
import {
  rollBiomeBenefit,
  withBiomeBenefit,
  withBiomeTerm,
} from '../src/systems/gatheringBiomeCheckRoll.js';
import {
  biomeCheckTermsEntry,
  biomeRollPlan,
  biomeTermErrors,
  biomeTermLines,
  placedBiomeCheck,
} from '../src/systems/gatheringBiomeCheckTerm.js';
import { gatheringBaseDc, gatheringBiomeLines } from '../src/systems/gatheringCheckTarget.js';
import { GatheringEngine } from '../src/systems/GatheringEngine.js';
import { BLIND_WAITING_TASK_PREFIX } from '../src/systems/gatheringEngineInternals.js';
import { GatheringRichStateService } from '../src/systems/GatheringRichStateService.js';
import { resolveRunSnapshotContext, takeRunSnapshot } from '../src/systems/gatheringRunSnapshot.js';
import { rollSimpleCheck } from '../src/systems/gatheringSimpleCheck.js';
import {
  normalizeLibraryTask,
  normalizeStoreTask,
} from '../src/systems/gatheringTaskNormalizer.js';
import {
  misconfiguredCheckDescription,
  validateTaskConfiguration,
} from '../src/systems/gatheringTaskValidation.js';
import { routedOutcomeBand } from '../src/systems/runJournalOutcomeBands.js';
import {
  projectClearTask,
  projectOpaqueTask,
} from '../src/ui/presenters/gatheringTaskProjection.js';

import { makeRichState } from './helpers/gathering.js';
import { installKeyedI18n } from './helpers/localizedCopy.js';
import { gatheringFixture } from './helpers/real-gathering-attempt.js';

const STORE_HELPERS = {
  img: 'icons/svg/item-bag.svg',
  tagList: (value) => (Array.isArray(value) ? value.map(String) : []),
  conditionIdList: () => [],
  dropRow: (row) => row,
  modifierReferences: () => [],
  clonePlain: (value) => structuredClone(value),
  text: (value, fallback) => (typeof value === 'string' && value.trim()) || fallback,
  itemDrop: (row) => row,
  modifierProvider: () => null,
  plainObjectOrNull: () => null,
  arrayOrEmpty: (value) => (Array.isArray(value) ? value : []),
};

/**
 * A dice engine whose total for a check formula is `main` plus every appended `± N[label]` term,
 * and whose total for a biome expression is `terms[formula]`; `built` lists every formula it was
 * asked to roll, in order. A formula holding `((` cannot be read.
 */
function installBiomeRoll({ main = 10, terms = {} } = {}) {
  const built = [];
  const saved = globalThis.Roll;
  class FakeRoll {
    constructor(formula) {
      this.formula = String(formula);
      if (this.formula.includes('((')) throw new Error('unreadable');
      built.push(this.formula);
      const appended = [...this.formula.matchAll(/([+-])\s*(\d+)\[/g)].reduce(
        (sum, [, sign, value]) => sum + (sign === '-' ? -1 : 1) * Number(value),
        0
      );
      this.total = Object.hasOwn(terms, this.formula) ? terms[this.formula] : main + appended;
      const die = { result: this.total, active: true };
      this.dice = [{ number: 1, faces: 20, total: this.total, results: [die] }];
    }
    async evaluate() {
      return this;
    }
    evaluateSync() {
      return this;
    }
    async toMessage() {
      return { id: 'message' };
    }
    static validate() {
      return true;
    }
    static replaceFormulaData(formula, data) {
      return String(formula).replaceAll(/@([\w.]+)/g, (_match, key) =>
        String(key.split('.').reduce((node, part) => node?.[part], data) ?? 0)
      );
    }
  }
  Object.assign(globalThis, { Roll: FakeRoll });
  return { built, restore: () => Object.assign(globalThis, { Roll: saved }) };
}

const actor = {
  uuid: 'Actor.g',
  name: 'Scavenger',
  system: {},
  getRollData: () => ({ skills: { survival: 4 } }),
};

/** A runtime task placed in a place whose biomes and aggregation are given. */
function placedTask(task, { biomes = ['forest'], aggregation = 'strongestOfEach' } = {}) {
  const normalized = {
    biomeCheckTerms: biomeCheckTermsEntry(task.terms, task.biomes).biomeCheckTerms,
  };
  const place = { environment: { biomes }, rules: { biomeModifierAggregation: aggregation } };
  return { ...task.runtime, ...placedBiomeCheck(normalized, place) };
}

test('the store keeps one trimmed, clamped row per listed biome and nothing else', () => {
  const raw = {
    id: 'task-a',
    name: 'Forage',
    biomes: ['forest', 'swamp'],
    biomeCheckTerms: [
      { biomeId: 'forest', formula: '  1d4 ', dcShift: 2.9 },
      { biomeId: 'forest', formula: '1d8', dcShift: null },
      { biomeId: 'swamp', formula: '', dcShift: -45 },
      { biomeId: 'desert', formula: '1d6', dcShift: 1 },
      { biomeId: 'swamp', formula: null, dcShift: 0 },
    ],
  };
  const expected = [
    { biomeId: 'forest', formula: '1d4', dcShift: 2 },
    { biomeId: 'swamp', formula: null, dcShift: -30 },
  ];
  assert.deepEqual(normalizeLibraryTask(raw, STORE_HELPERS).biomeCheckTerms, expected);
  const stored = normalizeStoreTask(raw, () => 'id', STORE_HELPERS);
  assert.deepEqual(stored.biomeCheckTerms, expected);
  assert.deepEqual(
    normalizeLibraryTask(normalizeLibraryTask(raw, STORE_HELPERS), STORE_HELPERS).biomeCheckTerms,
    expected
  );
  const without = normalizeLibraryTask(
    { ...raw, biomeCheckTerms: [{ biomeId: 'swamp' }] },
    STORE_HELPERS
  );
  assert.equal(Object.hasOwn(without, 'biomeCheckTerms'), false, 'no row stores no key');
  assert.equal(
    Object.hasOwn(normalizeLibraryTask({ id: 'b' }, STORE_HELPERS), 'biomeCheckTerms'),
    false
  );
});

test('projection places only the place’s biomes, under its system’s rule, never under d100', () => {
  const library = {
    id: 'task-a',
    name: 'Forage',
    enabled: true,
    biomes: ['forest', 'swamp'],
    biomeCheckTerms: [
      { biomeId: 'forest', formula: '1d4', dcShift: 2 },
      { biomeId: 'swamp', formula: '-2', dcShift: -3 },
    ],
  };
  const composed = (biomes, resolutionMode = 'routed') => {
    const slice = {
      resolutionMode,
      rules: { biomeModifierAggregation: 'cumulative' },
      tasks: [library],
    };
    const { service } = makeRichState({ config: { systems: { 'system-a': slice } } });
    const environment = { id: 'env', craftingSystemId: 'system-a', biomes, tasks: [] };
    const system = { id: 'system-a', gatheringCraftingCheck: { enabled: true } };
    return service.composeEnvironment(environment, system).tasks[0];
  };
  const runtime = composed(['swamp']);
  assert.deepEqual(runtime.biomeCheck, {
    aggregation: 'cumulative',
    terms: [{ biomeId: 'swamp', formula: '-2', dcShift: -3 }],
    dcShift: -3,
  });
  assert.equal(Object.hasOwn(runtime, 'biomeCheckTerms'), false, 'the library rows stay behind');
  assert.equal(composed(['forest', 'swamp']).biomeCheck.dcShift, -1, 'the system’s rule sums');
  library.biomeCheckTerms = library.biomeCheckTerms.slice(1);
  assert.equal(Object.hasOwn(composed(['forest']), 'biomeCheck'), false, 'listed, no term here');
  assert.equal(Object.hasOwn(composed(['swamp'], 'd100'), 'biomeCheck'), false);
  const rich = Object.create(GatheringRichStateService.prototype);
  const unruled = rich._libraryTaskToRuntimeTask(
    library,
    { biomes: ['swamp'] },
    {
      resolutionMode: 'routed',
      checkEnabled: true,
    }
  );
  assert.equal(Object.hasOwn(unruled, 'biomeCheck'), false, 'a snapshotless run places none');
});

test('each aggregation combines the totals, each expression rolled once', async (t) => {
  const roll = installBiomeRoll({ terms: { '1d4': 3, '1d6': 5, '-1d4': -2 } });
  t.after(roll.restore);
  const plan = (aggregation) => ({ aggregation, formulas: ['1d4', '1d6', '-1d4'] });
  assert.equal(await rollBiomeBenefit(plan('cumulative'), actor), 6);
  assert.equal(await rollBiomeBenefit(plan('strongestOfEach'), actor), 3);
  assert.equal(await rollBiomeBenefit(plan('dominant'), actor), 5);
  assert.deepEqual(roll.built, ['1d4', '1d6', '-1d4', '1d4', '1d6', '-1d4', '1d4', '1d6', '-1d4']);
  const shifts = placedTask(
    {
      biomes: ['forest', 'swamp'],
      terms: [
        { biomeId: 'forest', dcShift: 4 },
        { biomeId: 'swamp', dcShift: -1 },
      ],
    },
    { biomes: ['forest', 'swamp'], aggregation: 'strongestOfEach' }
  );
  assert.equal(shifts.biomeCheck.dcShift, 3, 'DC shifts combine under the same rule');
});

test('the router places the benefit: appended over, a moved target under', () => {
  const over = withBiomeBenefit({ formula: '1d20', evaluation: SUM_OVER_EVALUATION }, 3, 'Biome');
  assert.equal(over.formula, '1d20 + 3[Biome]');
  assert.deepEqual(over.contributions, [
    { source: 'biome', label: 'Biome', form: 'scalar', value: 3 },
  ]);
  const under = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
  const moved = withBiomeBenefit({ formula: '1d20', evaluation: under }, 3, 'Biome');
  assert.equal(moved.formula, '1d20', 'roll-under leaves the formula and moves the target');
  assert.equal(moved.contributions.length, 1);
});

test('a roll-under prepared check meets a target the benefit raised', async (t) => {
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const under = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
  const preparation = (biomeCheck) => ({
    mode: 'simple',
    rollFormula: '1d20',
    checkConfig: {
      rollFormula: '1d20',
      evaluation: under,
      ...(biomeCheck && { biomeCheck }),
    },
    decisionPolicy: { dc: 10, target: 10, targetSource: 'fixed', thresholdMode: 'meet' },
  });
  const evaluate = withBiomeTerm(evaluatePreparedRunCheck);
  const without = await evaluate(preparation(null), actor, {}, { label: 'Gathering' });
  const plan = { aggregation: 'cumulative', formulas: ['1d4'] };
  const withTerm = await evaluate(preparation(plan), actor, {}, { label: 'Gathering' });
  assert.equal(without.success, false, '12 misses a roll-under 10');
  assert.equal(withTerm.success, true, 'the benefit raises the target to 13');
});

/** The routed system check over DC 15, relative tiers, with `dcScope`. */
function routedCheck(overrides = {}) {
  return {
    rollFormula: '1d20',
    dc: 15,
    type: 'relative',
    thresholdMode: 'meet',
    relativeOutcomes: [
      { id: 't-yield', name: 'Yield', success: true, dc: 0 },
      { id: 't-ruin', name: 'Ruined', success: false, dc: -10 },
    ],
    fixedOutcomes: [],
    ...overrides,
  };
}

const biomeRuntime = (mode, terms = [{ biomeId: 'forest', formula: '1d4', dcShift: null }]) =>
  placedTask({
    biomes: ['forest'],
    terms,
    runtime: { id: 'task-a', name: 'Forage', resolutionMode: mode, checkEnabled: true },
  });

test('Simple, Routed and Progressive each roll the term once into their check', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const engine = new GatheringEngine({ localize: (key) => key });

  const simple = await rollSimpleCheck({
    check: { rollFormula: '1d20', dc: 15 },
    rollFormula: '1d20',
    actor,
    task: biomeRuntime('simple'),
    interactive: false,
  });
  assert.equal(simple.success, true, '12 + 3 meets DC 15');

  const routed = await engine._rollRoutedFormula({
    routed: routedCheck(),
    rollFormula: '1d20',
    actor,
    task: biomeRuntime('routed'),
    interactive: false,
  });
  assert.equal(routed.success, true, '12 + 3 meets the Yield tier at DC 15');

  const { system } = gatheringFixture({ mode: 'progressive' });
  system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', thresholds: [] };
  const progressive = await engine._evaluateGatheringCheck({
    actor,
    system,
    task: biomeRuntime('progressive'),
  });
  assert.equal(progressive.value ?? progressive.total, 15);
  assert.deepEqual(
    roll.built.filter((formula) => formula === '1d4'),
    ['1d4', '1d4', '1d4'],
    'one biome roll per check'
  );
  assert.ok(roll.built.includes('1d20 + 3[Biome]'));
});

test('the prepared check keeps the plan private and rolls it once at the authority', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const engine = new GatheringEngine({ localize: (key) => key });
  const { system, environment } = gatheringFixture({ mode: 'routed' });
  system.gatheringCraftingCheck.routed = routedCheck({
    defaultModifierPolicy: 'playerPicks',
  });
  const task = biomeRuntime('routed');
  const described = engine._versionedCheckDescriptor({
    actor,
    run: { taskId: task.id },
    system,
    environment,
    task,
  });
  assert.deepEqual(described.privateEvaluation.checkConfig.biomeCheck, {
    aggregation: 'strongestOfEach',
    formulas: ['1d4'],
  });
  assert.deepEqual(described.publicPrompt.biomeTerms, [
    { biomeId: 'forest', name: 'forest', effect: 'helps' },
  ]);
  assert.doesNotMatch(JSON.stringify(described.publicPrompt), /1d4/, 'no expression to a player');
  assert.deepEqual(roll.built, [], 'nothing rolls at the prompt');

  let received = null;
  engine.versionedRunAuthority = {
    evaluatePreparedRunCheck: async (preparation) => {
      received = preparation;
      return { success: true };
    },
  };
  const unpicked = { modifierIds: [] };
  await engine.evaluatePreparedVersionedCheck({
    actor,
    privateEvaluation: described.privateEvaluation,
    decision: unpicked,
  });
  assert.equal(received.rollFormula, '1d20 + 3[Biome]', 'no pick removes it');
  assert.equal(Object.hasOwn(received.checkConfig, 'biomeCheck'), false);
  assert.deepEqual(roll.built, ['1d4']);
});

test('a secret check prompts no biome line and labels no term', async (t) => {
  t.after(installKeyedI18n({ fillSlots: true }));
  const roll = installBiomeRoll({ main: 12, terms: { '1d4': 3 } });
  t.after(roll.restore);
  const engine = new GatheringEngine({ localize: (key) => key });
  const { system, environment } = gatheringFixture({ mode: 'routed' });
  system.gatheringCraftingCheck.routed = routedCheck();
  const task = biomeRuntime('routed');
  const described = engine._versionedCheckDescriptor({
    actor,
    run: { taskId: `${BLIND_WAITING_TASK_PREFIX}${task.id}` },
    system,
    environment,
    task,
  });
  assert.equal(Object.hasOwn(described.publicPrompt, 'biomeTerms'), false);
  let received = null;
  engine.versionedRunAuthority = {
    evaluatePreparedRunCheck: async (preparation) => {
      received = preparation;
      return { success: true };
    },
  };
  await engine.evaluatePreparedVersionedCheck({
    actor,
    privateEvaluation: { ...described.privateEvaluation, secret: true },
  });
  assert.equal(received.rollFormula, '1d20 + 3');
  assert.doesNotMatch(JSON.stringify(received.checkConfig.toolContributions), /Biome/);
});

test('only a relative Routed check over a DC reads the shift, and only under task scope', () => {
  const task = biomeRuntime('routed', [{ biomeId: 'forest', formula: null, dcShift: 4 }]);
  assert.equal(gatheringBaseDc(routedCheck(), task), 19);
  assert.equal(gatheringBaseDc(routedCheck({ type: 'fixed' }), task), 15);
  assert.equal(gatheringBaseDc(routedCheck({ dcScope: 'system' }), task), 15);
  const under = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
  assert.equal(gatheringBaseDc(routedCheck({ evaluation: under }), task), 15);
  const simple = biomeRuntime('simple', [{ biomeId: 'forest', formula: null, dcShift: 4 }]);
  assert.equal(gatheringBaseDc(routedCheck(), simple), 15, 'Simple never reads it');
});

test('a player reads helps, hinders or varies, the shift as the check reads it', () => {
  const task = biomeRuntime('routed', [{ biomeId: 'forest', formula: null, dcShift: 4 }]);
  const system = { gatheringCraftingCheck: { routed: routedCheck() } };
  assert.deepEqual(gatheringBiomeLines(system, task), [
    { biomeId: 'forest', name: 'forest', effect: 'hinders' },
  ]);
  const unread = { gatheringCraftingCheck: { routed: routedCheck({ dcScope: 'system' }) } };
  assert.deepEqual(gatheringBiomeLines(unread, task), [], 'a shift no check reads moves nothing');
  const lines = (formula, readExpression = null) =>
    biomeTermLines(biomeRuntime('simple', [{ biomeId: 'forest', formula, dcShift: null }]), {
      readExpression,
      names: () => [{ id: 'forest', label: 'Old Forest' }],
    });
  assert.equal(lines('1d4')[0].effect, 'helps');
  assert.equal(lines('-1d4')[0].effect, 'hinders');
  assert.equal(lines('1d4 - 3')[0].effect, 'varies');
  assert.equal(lines('1dF')[0].effect, 'varies');
  assert.equal(lines('@skills.survival')[0].effect, 'varies', 'unread without a character');
  assert.equal(lines('@skills.survival', () => '4')[0].effect, 'helps');
  assert.equal(lines('1d4')[0].name, 'Old Forest');
  const d100 = { ...biomeRuntime('d100'), resolutionMode: 'd100' };
  assert.deepEqual(gatheringBiomeLines(system, d100), []);
});

test('a clear row draws the lines, an opaque row none', () => {
  const task = biomeRuntime('simple');
  const facts = {
    task,
    environment: { selectionMode: 'targeted' },
    view: {},
    visibility: {},
    blockedReasons: [],
    tools: {},
    rich: {},
    time: null,
  };
  const card = {
    system: { gatheringCraftingCheck: {} },
    actor,
    localize: (key) => key,
    resolve: () => null,
    biomeTags: () => [{ id: 'forest', label: 'Old Forest' }],
  };
  const clear = projectClearTask({ ...facts, successChance: null, card });
  assert.deepEqual(clear.biomeTerms, [{ biomeId: 'forest', name: 'Old Forest', effect: 'helps' }]);
  assert.doesNotMatch(JSON.stringify(clear), /1d4/);
  const opaque = projectOpaqueTask({
    label: 'Hidden',
    environment: facts.environment,
    rich: {},
    attemptable: true,
    blockedReasons: [],
    generic: 'hidden',
  });
  assert.doesNotMatch(JSON.stringify(opaque), /biome/i);
  const without = projectClearTask({
    ...facts,
    task: { ...task, biomeCheck: undefined },
    successChance: null,
    card,
  });
  assert.equal(Object.hasOwn(without, 'biomeTerms'), false);
});

test('an unreadable placed expression refuses the start before anything is spent', (t) => {
  const roll = installBiomeRoll();
  t.after(roll.restore);
  const task = biomeRuntime('simple', [{ biomeId: 'forest', formula: '((1d4', dcShift: null }]);
  assert.equal(biomeTermErrors(task, 'simple', globalThis.Roll).length, 1);
  assert.deepEqual(biomeTermErrors(task, 'd100', globalThis.Roll), []);
  const system = { gatheringCraftingCheck: { simple: { rollFormula: '1d20', dc: 10 } } };
  const [refusal] = biomeTermErrors(task, 'simple', globalThis.Roll);
  assert.ok(validateTaskConfiguration(task, system, globalThis.Roll).includes(refusal));
  const routed = biomeRuntime('routed', [{ biomeId: 'forest', formula: '((1d4', dcShift: null }]);
  const routedSystem = { gatheringCraftingCheck: { routed: routedCheck() } };
  const described = misconfiguredCheckDescription({ task: routed, system: routedSystem }, false);
  assert.equal(described.detail?.code, 'TASK_MISCONFIGURED');
  const readable = { ...routed, biomeCheck: biomeRuntime('routed').biomeCheck };
  const ready = misconfiguredCheckDescription({ task: readable, system: routedSystem }, false);
  assert.equal(ready.detail?.code, undefined, 'a readable term describes no refusal');
  assert.equal(biomeRollPlan(biomeRuntime('simple', [{ biomeId: 'forest', dcShift: 2 }])), null);
});

test('a count check reads the benefit on its pool or its threshold', () => {
  const benefit = { source: 'biome', label: 'Biome', form: 'scalar', value: 2 };
  const count = (modifierDestination) => ({
    product: 'count',
    direction: 'over',
    pool: { modifierDestination },
  });
  const pool = planModifierPlacement({ evaluation: count('pool'), contributions: [benefit] });
  assert.deepEqual([pool.appendTerms.length, pool.poolDelta, pool.thresholdDelta], [0, 2, 0]);
  const threshold = planModifierPlacement({
    evaluation: count('threshold'),
    contributions: [benefit],
  });
  assert.equal(threshold.poolDelta, 0);
  assert.notEqual(threshold.thresholdDelta, 0);
});

test('the bands a relative Routed check lists include the shift', () => {
  const shifted = biomeRuntime('routed', [{ biomeId: 'forest', formula: null, dcShift: 4 }]);
  const plain = { ...shifted, biomeCheck: undefined };
  const [yieldTier] = routedCheck().relativeOutcomes;
  assert.notEqual(
    routedOutcomeBand(yieldTier, routedCheck(), shifted),
    routedOutcomeBand(yieldTier, routedCheck(), plain)
  );
  assert.match(routedOutcomeBand(yieldTier, routedCheck(), shifted), /19/);
});

test('a stored run keeps its start terms, and a run from before them rolls none', () => {
  const started = biomeRuntime('routed');
  const system = { gatheringCraftingCheck: { routed: routedCheck() } };
  const environment = { id: 'env', rules: {}, events: [], conditions: {} };
  const snapshot = takeRunSnapshot({ system, environment, task: started });
  const run = { economyEvidence: { runtimeSnapshot: snapshot } };
  const edited = { ...started, biomeCheck: { aggregation: 'cumulative', terms: [], dcShift: 9 } };
  const context = resolveRunSnapshotContext({ run, system, environment, liveTask: edited });
  assert.deepEqual(context.task.biomeCheck, started.biomeCheck);
  const { biomeCheck: _unused, ...older } = started;
  const before = { economyEvidence: { runtimeSnapshot: { ...snapshot, task: older } } };
  const resumed = resolveRunSnapshotContext({ run: before, system, environment, liveTask: edited });
  assert.equal(biomeRollPlan(resumed.task), null);
});

test('a prepared check with no placed term reaches the authority untouched', async () => {
  const preparation = { mode: 'simple', rollFormula: '1d20', checkConfig: { rollFormula: '1d20' } };
  let received = null;
  const evaluate = withBiomeTerm(async (given) => {
    received = given;
    return { success: true };
  });
  await evaluate(preparation, actor, {});
  assert.equal(received, preparation, 'the very preparation, not a copy');
  assert.equal(withBiomeTerm(undefined), undefined, 'a missing authority stays missing');
});
