// ratchet-exempt(file-size): the no-workpiece state reuses the made Spear record built here, and the adjusted state applies Kindled so its Bellows has a status that owns it; the start-inputs and run-card states build their runs from the longsword builders here, and the run-card reply wraps the take this controller answers
/**
 * The iterative workbench's lab world: the Ironworks `workpiece` library, its three
 * recipes, the runs each `iterative-*` Journal state persists, and the controller that answers the
 * Journal's commands against them. Everything here is seeded only for a frame that names
 * `iterative: 'workpiece'` or a material state over it, so no existing frame changes.
 */
import {
  chooseMaterialOptions,
  materialUse,
} from '../../../src/systems/iterative/attemptMaterials.js';
import {
  iterativeCheckOff,
  landedCheckSummary,
} from '../../../src/systems/iterative/checkLanding.js';
import { circumstanceCheckContributions } from '../../../src/systems/iterative/circumstanceCheckBonus.js';
import { prepareIterativeStepStart } from '../../../src/systems/iterative/iterativeStepStart.js';
import {
  appendAttemptEntry,
  archiveRunTerms,
  createIterativeStepState,
  readIterativeStepState,
  recordAttemptOnRun,
} from '../../../src/systems/iterative/iterativeStepState.js';
import { iterativeTermsEntry } from '../../../src/systems/iterative/iterativeTerms.js';
import { resolveAttempt } from '../../../src/systems/iterative/resolveAttempt.js';
import { actorSpendPatch, readSupplyPolicy } from '../../../src/systems/iterative/sessionSupply.js';
import { buildStepTerms } from '../../../src/systems/iterative/stepTerms.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../../src/systems/normalize/iterativeLibrary.js';
import { normalizeRevision } from '../../../src/systems/runLifecycleState.js';
import { materialJudge } from '../../../src/ui/presenters/iterative/iterativeMaterialStock.js';
import { durationToSeconds } from '../../../src/ui/presenters/runJournalActions.js';
import { cloneJson } from '../../../src/utils/scalars.js';
import { scriptedRollDie } from '../../helpers/scriptedRollDie.js';

import { stockComponent } from './labActors.js';
import { component, LAB_SYSTEM_IDS, recipe, simpleSet } from './labContent.js';
import { seedFabricateFlag } from './labFlags.js';
import { LONG_GOOD, ROLLED_FOLLOWER, workpieceCircumstances } from './labIterativeCircumstances.js';
import { isWorkpieceState, LAB_MATERIAL_STATES } from './labIterativeMaterials.js';
import { LAB_PREREQUISITE_IDS } from './labIterativeRequirements.js';
import { endingWithRunCard, RUN_CARD_STATE, withStageRecords } from './labIterativeRunCard.js';
import { GLASSWORKS, GLASSWORKS_POLICY, seedSupplyEntries } from './labIterativeSupply.js';

const NOW = 1_209_600;
const HOUR = 3600;
const IRONWORKS = LAB_SYSTEM_IDS.IRONWORKS;
const INGOT = 'commodities/metal/ingot-worn-iron.webp';
const SWORD = 'weapons/swords/sword-guard-worn.webp';

const counter = (id, label, extra = {}) => ({ id, label, limit: 'global', ...extra });
const costOf = (id, counterId, amount, needsEnough = true) => ({
  id,
  counterId,
  amount,
  needsEnough,
});
const counterRule = (counterId, op, value) => ({ source: 'counter', counterId, op, value });
const gain = (id, counterId, amount, when = { combine: 'all' }, op = 'add') => ({
  id,
  when,
  target: { kind: 'counter', counterId },
  op,
  amount,
});
const onSuccess = { combine: 'all', success: true };
const action = (id, label, icon, extra) => ({
  id,
  label,
  icon,
  categories: [],
  usesSession: true,
  availability: { combine: 'all', rules: [] },
  costs: [],
  check: 'none',
  effects: [],
  ...extra,
});

/** The sentinel a viewer who may not see it must never receive: its label and its value. */
export const HIDDEN_COUNTER = Object.freeze({
  id: 'qzxHidden',
  label: 'Qzx-Hidden-Fit',
  value: 7731,
});

export const WORKPIECE_LIBRARY = Object.freeze({
  version: ITERATIVE_LIBRARY_VERSION,
  counters: [
    counter('shape', 'Shape', {
      description: 'How close the blade is to its form.',
      min: 0,
      max: 100,
    }),
    counter('finish', 'Finish', { min: 0, max: 100 }),
    counter('integrity', 'Integrity', {
      description: 'How much the metal can take.',
      min: 0,
      max: 12,
    }),
    counter('heat', 'Heat', { description: 'How hot the iron is.', min: 0, max: 100 }),
    counter(HIDDEN_COUNTER.id, HIDDEN_COUNTER.label, { limit: 'none' }),
  ],
  actions: [
    action('hammer', 'Hammer', 'fas fa-hammer', {
      description: 'Draw the metal out.',
      check: 'roll',
      availability: { combine: 'all', rules: [counterRule('integrity', '>=', 2)] },
      costs: [costOf('wear', 'integrity', '2'), costOf('cool', 'heat', '10', false)],
      effects: [gain('draw', 'shape', '10', onSuccess)],
    }),
    action('planish', 'Planish', 'fas fa-gavel', {
      description: 'Even the surface with light blows.',
      check: 'roll',
      costs: [costOf('rest', 'heat', '50')],
      effects: [gain('smooth', 'shape', '6', onSuccess)],
    }),
    action('stoke', 'Stoke the forge', 'fas fa-fire', {
      description: 'Feed the fire.',
      effects: [
        gain('warm', 'heat', '25'),
        gain(
          'scorch',
          'integrity',
          '1',
          {
            combine: 'all',
            rules: [counterRule('heat', '>=', 30)],
          },
          'subtract'
        ),
      ],
    }),
    action('normalise', 'Normalise', 'fas fa-temperature-low', {
      description: 'Relax the stress in the steel.',
      availability: { combine: 'all', rules: [counterRule('shape', '>=', 40)] },
      costs: [costOf('soak', 'heat', '30')],
      effects: [gain('relax', 'integrity', '3')],
    }),
    action('fitHilt', 'Fit the hilt', 'fas fa-shield-halved', {
      description: 'Seat the hilt on the tang.',
      usesSession: false,
      effects: [gain('seat', 'finish', '15')],
    }),
  ],
});

/** Failure, Success and Great Success, each a whole range of a d20, as the Checks Studio writes them. */
export const WORKPIECE_CHECK = Object.freeze({
  type: 'fixed',
  rollFormula: '1d20',
  fixedOutcomes: [
    { id: 'failure', name: 'Failure', success: false, start: 1, end: 9 },
    { id: 'success', name: 'Success', success: true, start: 10, end: 19 },
    { id: 'greatSuccess', name: 'Great Success', success: true, start: 20, end: 20 },
  ],
});

const WORKPIECE_COMPONENTS = [
  component('iw-iron-bar', 'Iron bar', INGOT, { categories: ['Stock'] }),
  component('iw-longsword', 'Longsword', SWORD, { categories: ['Stock'] }),
  component('iw-blade-blank', 'Blade blank', INGOT, { categories: ['Stock'] }),
  component('iw-spearhead', 'Spearhead', SWORD, { categories: ['Stock'] }),
  component('iw-slag', 'Slag', INGOT, { categories: ['Stock'] }),
];

/** Every step takes one iron bar, which a world that seeds the workpiece hands each actor. */
const barSet = () => simpleSet('s1', { 'iw-iron-bar': 1 });
const instance = (counterId, start, extra = {}) => ({ counterId, start, visible: true, ...extra });
const stepConfig = (success, extra = {}) => ({
  actions: { mode: 'all', actionIds: [] },
  hiddenCounterIds: [],
  lockedCounterIds: [],
  success,
  failure: [counterRule('integrity', '<=', 0)],
  ...extra,
});
const group = (id, name, componentId, producedWhen, extra = {}) => ({
  id,
  name,
  results: [{ componentId, quantity: 1 }],
  producedWhen,
  ...extra,
});
const onEnd = (end) => [{ end, rules: [] }];
const hidden = () => instance(HIDDEN_COUNTER.id, HIDDEN_COUNTER.value, { visible: false });
const forge = (id, name, config) =>
  recipe(id, name, IRONWORKS, INGOT, { categories: ['Forging'], ...config });

export const WORKPIECE_RECIPES = Object.freeze([
  // Step 1 has no routes; step 2 has a banded group, an empty-rules group and a failure group.
  forge('iw-r-longsword', 'Forge a Longsword', {
    iterative: {
      counters: [
        instance('shape', 0, { target: 100 }),
        instance('integrity', 12),
        instance('heat', 60),
        hidden(),
      ],
    },
    steps: [
      {
        id: 'iw-longsword-rough',
        name: 'Rough out the blade',
        ingredientSets: [barSet()],
        resultGroups: [],
        toolIds: [],
        iterative: stepConfig([counterRule('shape', '>=', 60)]),
      },
      {
        id: 'iw-longsword-edge',
        name: 'Draw out the edge',
        ingredientSets: [barSet()],
        toolIds: [],
        resultGroups: [
          group('iw-edge-fine', 'Fine edge', 'iw-longsword', [
            { end: 'success', rules: [counterRule('integrity', '>=', 8)] },
          ]),
          group('iw-edge-plain', 'Plain edge', 'iw-blade-blank', onEnd('success')),
          group('iw-edge-slag', 'Slag', 'iw-slag', onEnd('failure'), { role: 'failure' }),
        ],
        iterative: stepConfig([counterRule('shape', '>=', 100)]),
      },
    ],
  }),
  forge('iw-r-spear', 'Forge a Spear', {
    ingredientSets: [barSet()],
    resultGroups: [
      group('iw-spear-fine', 'Spearhead', 'iw-spearhead', onEnd('success')),
      group('iw-spear-slag', 'Slag', 'iw-slag', onEnd('failure'), { role: 'failure' }),
    ],
    iterative: {
      counters: [
        instance('shape', 0),
        instance('finish', 0),
        instance('integrity', 12),
        instance('heat', 60),
      ],
      step: stepConfig([counterRule('finish', '>=', 100)]),
    },
  }),
  forge('iw-r-veiled', 'Qzx-Secret-Recipe', {
    iterative: {
      counters: [instance('shape', 0), instance('integrity', 12), instance('heat', 60), hidden()],
    },
    steps: [
      {
        id: 'iw-veiled-step',
        name: 'Qzx-Secret-Step',
        ingredientSets: [barSet()],
        resultGroups: [],
        toolIds: [],
        iterative: stepConfig([counterRule('shape', '>=', 60)]),
      },
    ],
  }),
]);

/**
 * Step 1 ends in a rest, "Tempering", and step 2 rests "Cooling" after its own goal. Only the rest
 * states seed it, so the other workpiece frames keep their recipe lists.
 */
const TEMPER_RECIPE = forge('iw-r-temper', 'Forge and temper', {
  iterative: {
    counters: [instance('shape', 0), instance('integrity', 12), instance('heat', 60)],
  },
  steps: [
    {
      id: 'iw-temper-forge',
      name: 'Forge and temper',
      ingredientSets: [barSet()],
      toolIds: [],
      resultGroups: [group('iw-temper-fine', 'Tempered blank', 'iw-blade-blank', onEnd('success'))],
      iterative: stepConfig([counterRule('shape', '>=', 60)], {
        rest: {
          time: { days: 1 },
          label: 'Tempering',
          description: 'Quenched, then left to temper.',
        },
      }),
    },
    {
      id: 'iw-temper-quench',
      name: 'Quench the blade',
      ingredientSets: [barSet()],
      toolIds: [],
      resultGroups: [group('iw-temper-cooled', 'Quenched blade', 'iw-longsword', onEnd('success'))],
      iterative: stepConfig([counterRule('shape', '>=', 100)], {
        rest: { time: { hours: 2 }, label: 'Cooling' },
      }),
    },
  ],
});

/** Adds the workpiece components, recipes and vocabulary to a freshly seeded Ironworks. */
export function installWorkpieceWorld(content, system, { rest = false } = {}) {
  const components = structuredClone(WORKPIECE_COMPONENTS);
  system.components = components;
  system.componentCategories = ['Stock'];
  system.features = { ...system.features, multiStepRecipes: true };
  content.components.push(...structuredClone(components));
  content.recipes.push(
    ...structuredClone(rest ? [...WORKPIECE_RECIPES, TEMPER_RECIPE] : WORKPIECE_RECIPES)
  );
}

/** Glassworks: Ironworks' twin with its own policy and one recipe, so a second chip has a run. */
export function installGlassworks(content, ironworks) {
  const library = {
    ...structuredClone(ironworks.iterative),
    sessionSupply: { ...GLASSWORKS_POLICY },
  };
  content.systems.push({
    ...structuredClone(ironworks),
    id: GLASSWORKS,
    name: 'Glassworks',
    description: 'Glass work in sessions.',
    iterative: library,
  });
  const spear = WORKPIECE_RECIPES.find((entry) => entry.id === 'iw-r-spear');
  content.recipes.push({
    ...structuredClone(spear),
    id: 'gw-r-vase',
    name: 'Blow a Vase',
    craftingSystemId: GLASSWORKS,
  });
}

const WORKPIECE_RECIPE_BY_ID = new Map(
  [...WORKPIECE_RECIPES, TEMPER_RECIPE].map((entry) => [entry.id, entry])
);
const WORKPIECE_SYSTEM = Object.freeze({
  resolutionMode: 'iterative',
  iterative: WORKPIECE_LIBRARY,
});
const PROBE_RECIPE_ID = 'iw-r-spear';

/**
 * What the crafter carries of each held component, exactly: another system's stack of the same
 * name (Smithing's Coal) would resolve to it by the name fallback, so it is set aside first.
 */
function stockHoldings(content, actors, holdings) {
  const ids = Object.keys(holdings);
  const names = new Set(
    content.components.filter((entry) => ids.includes(entry.id)).map((entry) => entry.name)
  );
  for (const actor of ids.length > 0 ? actors : []) {
    actor.items = actor.items.filter((item) => !names.has(item?.name));
  }
  for (const [componentId, quantity] of Object.entries(holdings)) {
    if (quantity > 0) stockComponent(content, actors, componentId, quantity);
  }
}

/** The world's per-state edits that need more than the library: who knows what, and cancel refunds. */
export function seedWorkpieceJourney(content, actors, iterative, journalCaseState) {
  if (!isWorkpieceState(iterative)) return;
  seedSupplyEntries(actors, iterative);
  stockComponent(content, actors, 'iw-iron-bar', 6);
  stockHoldings(content, actors, LAB_MATERIAL_STATES[iterative]?.holdings ?? {});
  const system = content.systems.find((entry) => entry.id === IRONWORKS);
  if (journalCaseState === 'iterative-redacted') {
    // The veiled recipe stays unlearned, so the player is shown a protected run of it.
    system.visibilityMode = 'knowledge';
    for (const actor of actors) {
      seedFabricateFlag(actor, ['fabricate', 'learnedRecipes'], {
        ...actor.flags?.fabricate?.fabricate?.learnedRecipes,
        ...Object.fromEntries(
          ['iw-r-longsword', PROBE_RECIPE_ID].map((id) => [
            id,
            { sourceItemUuid: null, learnedAt: NOW - 100 * HOUR },
          ])
        ),
      });
    }
  }
  if (journalCaseState?.startsWith('iterative-check-off')) {
    system.iterative = { ...system.iterative, check: { ...OFF_CHECK } };
  }
  if (journalCaseState === RUN_CARD_STATE) {
    system.features = { ...system.features, chatOutput: true };
  }
  if (journalCaseState === 'iterative-cancel') {
    system.features = { ...system.features, refundOnPlayerCancel: false };
  }
  if (journalCaseState === 'iterative-requirements-unmet') requireGuildCrafter(content, system);
}

// ── runs ────────────────────────────────────────────────────────────────────

const BAR_SNAPSHOT = Object.freeze({
  id: 's1',
  ingredientGroups: [
    {
      id: 's1-g1',
      options: [{ match: { type: 'component', componentId: 'iw-iron-bar' }, quantity: 1 }],
    },
  ],
});

const CONSUMED = Object.freeze({
  selectedIngredientSetId: null,
  currencySpends: [],
  resolvedEssences: {},
  essenceEnabled: {},
  consumedSummary: [],
});

const startRow = ({ counterId, value }) => ({
  counterId,
  value,
  formulaValue: null,
  rolls: [],
  clamped: false,
});

const rowsOf = (values) =>
  Object.entries(values).map(([counterId, value]) => ({ counterId, value }));
const SESSIONLESS = new Set(['fitHilt']);

/**
 * One persisted step state: `values` are the final counters, `log` the entries as
 * `[actionId, check | null, paid, changed]`, `compacted` the folded entries, and `statuses` the
 * active Workpiece Statuses.
 */
function stepState({ start, values, log = [], compacted = null, statuses = [] }, runId) {
  const base = createIterativeStepState({
    counters: rowsOf(start ?? values),
    startedWith: rowsOf(start ?? values).map(startRow),
  });
  const folded = (compacted?.attempts ?? 0) + log.length;
  const sessionsSpent = (rows) => rows.filter(([actionId]) => !SESSIONLESS.has(actionId)).length;
  let state = {
    ...base,
    counters: rowsOf(values),
    statuses,
    attemptCount: folded,
    sessionCount: (compacted?.sessions ?? 0) + sessionsSpent(log),
    compacted,
  };
  let session = compacted?.sessions ?? 0;
  for (const [index, [actionId, check, paid, changed]] of log.entries()) {
    const sessionNumber = SESSIONLESS.has(actionId) ? null : (session += 1);
    const entry = {
      attempt: (compacted?.attempts ?? 0) + index + 1,
      sessionNumber,
      actionId,
      check,
      rolls: [],
      paid,
      changed,
    };
    state = appendAttemptEntry(state, entry, `iw-fixed-${runId}-${entry.attempt}`);
  }
  return state;
}

const HIT = { success: true, outcomeId: 'success', value: 14 };
const MISS = { success: false, outcomeId: 'failure', value: 7 };
const HAMMERED = (check, shape) => [
  'hammer',
  check,
  [
    { counterId: 'integrity', delta: -2 },
    { counterId: 'heat', delta: -10 },
  ],
  check.success ? [{ counterId: 'shape', delta: shape }] : [],
];
const STOKED = [
  'stoke',
  null,
  [],
  [
    { counterId: 'heat', delta: 25 },
    { counterId: 'integrity', delta: -1 },
  ],
];

const stepRecord = (recipeJson, index, status, extra = {}) => {
  const authored = recipeJson.steps?.[index];
  return {
    index,
    status,
    stepId: authored?.id ?? 'implicit-step',
    stepName: authored?.name ?? 'Step 1',
    ...(status !== 'pending' && {
      startedAt: NOW - (4 - index) * HOUR,
      updatedAt: NOW - HOUR,
    }),
    consumedIngredients: [],
    usedTools: [],
    createdResults: [],
    selectedIngredientSetId: BAR_SNAPSHOT.id,
    selectedRequirementSnapshot: cloneJson(BAR_SNAPSHOT),
    selectionPlan: { selectedIngredientSetId: BAR_SNAPSHOT.id, ingredientOptionOverrides: {} },
    ...extra,
  };
};

/** What the start commit spent: the one bar the step's set names. */
const consumed = (stepId) => ({
  ...cloneJson(CONSUMED),
  selectedIngredientSetId: BAR_SNAPSHOT.id,
  consumedSummary: [
    {
      itemUuid: `Item.lab-consumed-${stepId}-0`,
      actorUuid: null,
      quantity: 1,
      name: 'Iron bar',
      img: null,
      componentId: 'iw-iron-bar',
    },
  ],
});

const startedRecord = (recipeJson, index, state, extra = {}) =>
  stepRecord(recipeJson, index, 'inProgress', {
    preparedConsumption: consumed(recipeJson.steps?.[index]?.id ?? 'implicit-step'),
    iterative: state,
    ...extra,
  });

const doneRecord = (recipeJson, index, state) =>
  stepRecord(recipeJson, index, 'succeeded', {
    completedAt: NOW - 2 * HOUR,
    preparedConsumption: consumed(recipeJson.steps?.[index]?.id ?? 'implicit-step'),
    iterative: {
      ...state,
      terminal: { kind: 'success', attempt: state.attemptCount, resultGroupId: null },
    },
  });

/** The seeded Ironworks, whose library a begun workpiece's terms take, else the workpiece one. */
const seededSystem = (context) =>
  context.systems?.find((entry) => entry?.id === IRONWORKS) ?? WORKPIECE_SYSTEM;

function workpieceRun(context, id, recipeId, steps, extra = {}) {
  const recipeJson = WORKPIECE_RECIPE_BY_ID.get(recipeId);
  return {
    id,
    actorUuid: context.actorUuid,
    userId: context.userId,
    craftingSystemId: IRONWORKS,
    recipeId,
    status: 'inProgress',
    startedAt: NOW - 4 * HOUR,
    updatedAt: NOW - HOUR,
    currentStepIndex: 0,
    steps,
    componentSourceActorUuids: [context.actorUuid],
    lifecycleVersion: 1,
    runRevision: 3,
    completionMode: 'manual',
    pausedDurationSeconds: 0,
    termsSnapshot: {
      recipe: cloneJson(recipeJson),
      craftingCheck: { enabled: true, routed: cloneJson(WORKPIECE_CHECK) },
      ...iterativeTermsEntry(recipeJson, seededSystem(context)),
    },
    ...extra,
  };
}

const LONGSWORD = WORKPIECE_RECIPE_BY_ID.get('iw-r-longsword');
const SPEAR = WORKPIECE_RECIPE_BY_ID.get('iw-r-spear');
const VEILED = WORKPIECE_RECIPE_BY_ID.get('iw-r-veiled');
const VISIBLE = { qzxHidden: HIDDEN_COUNTER.value };

/** A longsword in step 1, started, with the counters and log the state asks for. */
function longsword(context, id, { values, log = [], compacted = null, statuses, ...extra } = {}) {
  const start = { shape: 0, integrity: 12, heat: 60, ...VISIBLE };
  const state = stepState({ start, values: { ...start, ...values }, log, compacted, statuses }, id);
  return workpieceRun(
    context,
    id,
    'iw-r-longsword',
    [startedRecord(LONGSWORD, 0, state), stepRecord(LONGSWORD, 1, 'pending')],
    extra
  );
}

/** The longsword once step 1 has succeeded: at its boundary, or started in step 2. */
function longswordStepTwo(context, id, { started = true, values, log = [], ...extra } = {}) {
  const carried = { shape: 60, integrity: 9, heat: 35, ...VISIBLE };
  const begun = { shape: 0, integrity: 12, heat: 60, ...VISIBLE };
  const first = stepState({ start: begun, values: carried, log: [HAMMERED(HIT, 10)] }, `${id}-1`);
  const steps = [doneRecord(LONGSWORD, 0, first)];
  if (started) {
    const state = stepState({ start: carried, values: { ...carried, ...values }, log }, id);
    steps.push(startedRecord(LONGSWORD, 1, state));
  } else steps.push(stepRecord(LONGSWORD, 1, 'inProgress'));
  return workpieceRun(context, id, 'iw-r-longsword', steps, { currentStepIndex: 1, ...extra });
}

function spear(context, id, { values, log = [], ...extra } = {}) {
  const start = { shape: 0, finish: 0, integrity: 12, heat: 60 };
  const state = stepState({ start, values: { ...start, ...values }, log }, id);
  return workpieceRun(context, id, 'iw-r-spear', [startedRecord(SPEAR, 0, state)], extra);
}

function veiled(context, id) {
  const start = { shape: 0, integrity: 12, heat: 60, ...VISIBLE };
  const state = stepState({ start, values: { ...start, shape: 10 }, log: [HAMMERED(HIT, 10)] }, id);
  return workpieceRun(context, id, 'iw-r-veiled', [startedRecord(VEILED, 0, state)]);
}

const TEMPER = WORKPIECE_RECIPE_BY_ID.get('iw-r-temper');
const TEMPERED = { shape: 60, integrity: 10, heat: 50 };

/** Step 1 of the tempering piece ended in success, with the rest it began ready `readyIn` away. */
function temperEnded(id, readyIn) {
  const start = { shape: 0, integrity: 12, heat: 60 };
  const state = stepState({ start, values: TEMPERED, log: [HAMMERED(HIT, 60)] }, id);
  return {
    ...state,
    terminal: { kind: 'success', attempt: state.attemptCount, resultGroupId: 'iw-temper-fine' },
    rest: { readyAt: NOW + readyIn },
  };
}

/** The tempering piece resting, ready `readyIn` seconds from now (negative once due). */
function resting(context, id, readyIn) {
  const steps = [
    startedRecord(TEMPER, 0, temperEnded(id, readyIn)),
    stepRecord(TEMPER, 1, 'pending'),
  ];
  return workpieceRun(context, id, 'iw-r-temper', steps);
}

/** The tempering piece after its rest settled: step 1 succeeded, step 2 not yet begun. */
function rested(context, id) {
  const steps = [
    stepRecord(TEMPER, 0, 'succeeded', {
      completedAt: NOW - HOUR,
      preparedConsumption: consumed('iw-temper-forge'),
      iterative: temperEnded(id, -2 * HOUR),
    }),
    stepRecord(TEMPER, 1, 'inProgress'),
  ];
  return workpieceRun(context, id, 'iw-r-temper', steps, { currentStepIndex: 1 });
}

/** The tempering piece worked, its goal not yet met, so its config's rest is still ahead. */
function restAhead(context, id) {
  const start = { shape: 0, integrity: 12, heat: 60 };
  const values = { shape: 30, integrity: 10, heat: 50 };
  const state = stepState({ start, values, log: [HAMMERED(HIT, 30)] }, id);
  const steps = [startedRecord(TEMPER, 0, state), stepRecord(TEMPER, 1, 'pending')];
  return workpieceRun(context, id, 'iw-r-temper', steps);
}
/** The check switched off, landing on Success, in both the live system and a run's accepted terms. */
const OFF_CHECK = Object.freeze({ enabled: false, landingOutcomeId: 'success' });
const LANDED = Object.freeze({ success: true, outcomeId: 'success', value: null, landed: true });

const flags = (active = [], history = []) => ({
  craftingRuns: {
    active: Object.fromEntries(active.map((run) => [run.id, run])),
    history,
  },
  salvageRuns: { active: {}, history: [] },
  gatheringRuns: { active: {}, history: [] },
});

const READY = {
  values: { shape: 20, integrity: 8, heat: 45 },
  log: [HAMMERED(HIT, 10), STOKED, HAMMERED(MISS, 0)],
};

/** A run driven to its step end by the same resolver the controller uses, then archived. */
function archived(context, build, id, press) {
  const container = flags([build(context, id)]);
  const run = container.craftingRuns.active[id];
  applyAttempt({ container: container.craftingRuns, run, now: NOW - 2 * HOUR, ...press });
  return container.craftingRuns.history[0];
}

function libraryRuns(context) {
  const ready = longsword(context, 'iw-run-longsword', READY);
  const boundary = longswordStepTwo(context, 'iw-run-boundary', { started: false });
  const rest = spear(context, 'iw-run-spear', { values: { shape: 30 }, log: [HAMMERED(HIT, 10)] });
  const failed = archived(
    context,
    (ctx, id) =>
      longsword(ctx, id, { values: { shape: 20, integrity: 2 }, log: [HAMMERED(HIT, 10)] }),
    'iw-run-failed',
    { actionId: 'hammer', attemptId: 'iw-fixed-failed', check: HIT }
  );
  return flags([ready, boundary, rest], [failed, madeSpear(context)]);
}

const madeSpear = (context) =>
  archived(
    context,
    (ctx, id) => spear(ctx, id, { values: { finish: 90 }, log: [STOKED] }),
    'iw-run-made',
    { actionId: 'fitHilt', attemptId: 'iw-fixed-made', check: null }
  );

const only = (run) => flags([run]);

/** `run` with the seeded world's recipe as its terms' recipe, else the workpiece one it holds. */
function underWorldRecipe(context, run) {
  const world = context.recipes?.find((entry) => entry?.id === run.recipeId);
  if (world) run.termsSnapshot.recipe = cloneJson(world);
  return run;
}

/** Roaring with 2 sessions left, Veneration twice with 3 left, and Sealed until removed. */
const ACTIVE_STATUSES = Object.freeze([
  { statusId: 'roaring', remaining: 2, stacks: 1 },
  { statusId: 'veneration', remaining: 3, stacks: 2 },
  { statusId: 'sealed', remaining: null, stacks: 1 },
]);

/** Hammer needs neither Roaring nor Sealed active, and Planish none of the three. */
function needsStatusesInactive(run) {
  const notIn = (statusIds) => ({
    combine: 'all',
    rules: [{ source: 'status', op: 'notIn', statusIds }],
  });
  const needs = { hammer: ['roaring', 'sealed'], planish: ['roaring', 'veneration', 'sealed'] };
  for (const action of run.termsSnapshot.iterative.actions) {
    if (needs[action.id]) action.availability = notIn(needs[action.id]);
  }
  return run;
}

/** A fresh longsword after one Stoke, resolved by `applyAttempt` over the seeded library's terms. */
function stokedOnce(context, id) {
  const container = flags([longsword(context, id)]);
  const run = container.craftingRuns.active[id];
  const press = { actionId: 'stoke', attemptId: `iw-fixed-${id}-1`, check: null };
  applyAttempt({ container: container.craftingRuns, run, now: NOW - HOUR, ...press });
  return container;
}

/**
 * `run` with the Circumstances `block` in its terms, every begun step worked in `circumstanceId`,
 * and each logged entry worked in the circumstance `logged` names, by attempt.
 */
function inCircumstance(
  run,
  circumstanceId,
  { block = workpieceCircumstances(), logged = {} } = {}
) {
  run.termsSnapshot.iterative.circumstances = block;
  for (const step of run.steps) {
    if (!step.iterative) continue;
    step.iterative.circumstanceId = circumstanceId;
    for (const entry of step.iterative.log) entry.circumstance = logged[entry.attempt] ?? null;
  }
  return run;
}

/** A logged session worked in `id`, its check `checkBonus` from it, after which `nextId` came. */
const workedIn = (id, nextId, checkBonus = 0) => ({ id, checkBonus, rolls: [], nextId });

/** Planish needs a Good or Excellent session. */
function needsGoodSession(run) {
  const planish = run.termsSnapshot.iterative.actions.find((entry) => entry.id === 'planish');
  planish.availability.rules.push({
    source: 'circumstance',
    op: 'in',
    circumstanceIds: ['good', 'excellent'],
  });
  return run;
}

/** A longsword one Hammer in, worked in `circumstanceId` after a Normal session rolled it. */
const pressable = (c, circumstanceId) =>
  inCircumstance(
    longsword(c, 'iw-run-longsword', {
      values: { shape: 20, integrity: 12 },
      log: [HAMMERED(HIT, 10)],
    }),
    circumstanceId,
    { logged: { 1: workedIn('normal', circumstanceId) } }
  );

const longswordState = (build) => ({ runId: 'iw-run-longsword', build: (c) => only(build(c)) });
/** The player's circumstance states, each over the `workpiece` or a rest world. */
const CIRCUMSTANCE_SCENARIOS = {
  'iterative-circumstance-working': {
    runId: 'iw-run-longsword',
    build: (c) => only(inCircumstance(longsword(c, 'iw-run-longsword', READY), 'good')),
  },
  'iterative-circumstance-follow': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        inCircumstance(longsword(c, 'iw-run-longsword', READY), 'good', {
          block: workpieceCircumstances(ROLLED_FOLLOWER),
        })
      ),
  },
  'iterative-circumstance-rolled': longswordState((c) =>
    inCircumstance(longsword(c, 'iw-run-longsword', READY), 'normal')
  ),
  'iterative-circumstance-narrow': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        inCircumstance(longsword(c, 'iw-run-longsword', READY), 'good', {
          block: workpieceCircumstances(LONG_GOOD),
        })
      ),
  },
  'iterative-circumstance-ended': {
    runId: 'iw-run-boundary',
    build: (c) =>
      only(inCircumstance(longswordStepTwo(c, 'iw-run-boundary', { started: false }), 'normal')),
  },
  'iterative-circumstance-resting': {
    runId: 'iw-run-temper',
    build: (c) => only(inCircumstance(resting(c, 'iw-run-temper', 18 * HOUR), 'good')),
  },
  'iterative-circumstance-due': {
    runId: 'iw-run-temper',
    build: (c) => only(inCircumstance(resting(c, 'iw-run-temper', -HOUR), 'good')),
  },
  'iterative-circumstance-ledger': longswordState((c) => pressable(c, 'good')),
  'iterative-circumstance-penalty': longswordState((c) => pressable(c, 'poor')),
  'iterative-circumstance-stale': longswordState((c) => pressable(c, 'good')),
  'iterative-circumstance-needs': longswordState((c) =>
    needsGoodSession(inCircumstance(longsword(c, 'iw-run-longsword', READY), 'poor'))
  ),
};

/** Guild crafter, a pf2e-shaped rank the lab's dnd5e crafter lacks. */
const GUILD_CRAFTER = Object.freeze({
  id: LAB_PREREQUISITE_IDS.guildCrafter,
  name: 'Guild crafter',
  path: 'actor.system.skills.crafting.rank',
  op: 'gte',
  value: 1,
});

/** `run` with Planish gated on Guild crafter, whose definition its terms hold. */
function prerequisiteUnmet(run) {
  const { iterative } = run.termsSnapshot;
  iterative.prerequisites = [{ ...GUILD_CRAFTER }];
  const planish = iterative.actions.find((entry) => entry.id === 'planish');
  planish.prerequisiteIds = [GUILD_CRAFTER.id];
  return run;
}

/** The Spear requiring Guild crafter, which only the system's legacy list defines. */
function requireGuildCrafter(content, system) {
  system.characterPrerequisites = [{ ...GUILD_CRAFTER }];
  const spear = content.recipes.find((entry) => entry.id === PROBE_RECIPE_ID);
  spear.iterative = { ...spear.iterative, prerequisiteIds: [GUILD_CRAFTER.id] };
}

/** Each Iron bar a step start consumes adds 4 heat. */
const BAR_HEAT = Object.freeze({
  componentId: 'iw-iron-bar',
  rules: [{ id: 'barHeat', counterId: 'heat', op: 'add', amount: '4', per: 'unit' }],
});

/** `run` whose begun step's Iron bar added 4 heat, and whose terms hold that rule for the next start. */
function startRules(run) {
  run.termsSnapshot.iterative.componentRules = [cloneJson(BAR_HEAT)];
  const contribution = { componentId: 'iw-iron-bar', ruleId: 'barHeat', source: 'component' };
  for (const step of run.steps) {
    const heat = step.iterative?.startedWith?.find((row) => row.counterId === 'heat');
    if (!heat) continue;
    heat.value += 4;
    heat.contributions = [{ ...contribution, units: 1, delta: 4, rolls: [] }];
  }
  return run;
}

/** `run` with Bellows, a Modifier adding 1 to Stoke's heat gain while Kindled is active. */
function adjusted(run) {
  const bellows = {
    id: 'bellows',
    name: 'Bellows',
    op: 'add',
    target: 'increase',
    counterId: 'heat',
    from: { kind: 'action', actionId: 'stoke' },
    amount: '1',
    when: { combine: 'all', rules: [{ source: 'status', op: 'in', statusIds: ['kindled'] }] },
  };
  const terms = run.termsSnapshot.iterative;
  terms.actionAdjustments = [bellows];
  const statuses = (terms.statuses ?? []).filter((status) => status.id !== 'kindled');
  terms.statuses = [...statuses, { id: 'kindled', label: 'Kindled', maxStacks: 1 }];
  return run;
}

/** The player's prerequisite, contribution and Modifier states. */
const REQUIREMENT_SCENARIOS = {
  'iterative-prerequisite-card': {
    runId: 'iw-run-longsword',
    build: (c) => only(prerequisiteUnmet(longsword(c, 'iw-run-longsword', READY))),
  },
  'iterative-refusal-prerequisite-unmet': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-start-rules': {
    runId: 'iw-run-longsword',
    build: (c) => only(startRules(longsword(c, 'iw-run-longsword', READY))),
  },
  'iterative-step-started-rules': {
    runId: 'iw-run-boundary',
    build: (c) => only(startRules(longswordStepTwo(c, 'iw-run-boundary', { started: false }))),
  },
  // The Crafting tab's not-started Spear, whose requirement the crafter fails.
  'iterative-requirements-unmet': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-adjusted': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        adjusted(
          longsword(c, 'iw-run-longsword', {
            ...READY,
            statuses: [{ statusId: 'kindled', remaining: null, stacks: 1 }],
          })
        )
      ),
  },
};

/** Each `iterative-*` Journal state: the run its frame selects, and the persisted world around it. */
export const ITERATIVE_SCENARIOS = Object.freeze({
  'iterative-list': { runId: 'iw-run-longsword', build: libraryRuns },
  'iterative-history': { runId: 'iw-run-failed', build: libraryRuns },
  'iterative-record': { runId: 'iw-run-made', build: libraryRuns },
  // The Journal with no workpiece begun: only the made Spear's record.
  'iterative-no-workpiece': { runId: 'iw-run-made', build: (c) => flags([], [madeSpear(c)]) },
  'iterative-resume': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-idle': {
    runId: 'iw-run-longsword',
    build: (c) => flags([longsword(c, 'iw-run-longsword', READY), spear(c, 'iw-run-spear')]),
  },
  'iterative-fresh': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword')),
  },
  'iterative-cards': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', { values: { heat: 40 }, log: [STOKED] })),
  },
  'iterative-no-action': {
    runId: 'iw-run-longsword',
    build: (c) => {
      const run = longsword(c, 'iw-run-longsword', READY);
      // Only actions this piece can never take: one unmet, one that names a counter it lacks.
      run.termsSnapshot.recipe.steps[0].iterative.actions = {
        mode: 'only',
        actionIds: ['normalise', 'fitHilt'],
      };
      return only(run);
    },
  },
  ...Object.fromEntries(
    [
      'result',
      'result-nocheck',
      'busy',
      'unanswered',
      'throw',
      'stale',
      'error',
      'refusal-cost-unaffordable',
      'refusal-action-unavailable',
      'refusal-unknown-counter',
      'refusal-material-short',
      'refusal-session-supply-empty',
      'refusal-session-supply-unavailable',
      'step-done',
    ].map((suffix) => [
      `iterative-${suffix}`,
      {
        runId: 'iw-run-longsword',
        build: (c) =>
          only(
            longsword(c, 'iw-run-longsword', {
              values:
                suffix === 'step-done' ? { shape: 55, integrity: 8 } : { shape: 20, integrity: 12 },
              log: [HAMMERED(HIT, 10)],
            })
          ),
      },
    ])
  ),
  'iterative-starting': {
    runId: 'iw-run-boundary',
    build: (c) => only(longswordStepTwo(c, 'iw-run-boundary', { started: false })),
  },
  // The same boundary under the world's own longsword, whose start-input state edits its step 2.
  'iterative-start-inputs': {
    runId: 'iw-run-boundary',
    build: (c) =>
      only(underWorldRecipe(c, longswordStepTwo(c, 'iw-run-boundary', { started: false }))),
  },
  // One Hammer success from the longsword's goal, each step's consumption and Tools recorded.
  [RUN_CARD_STATE]: {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        withStageRecords(
          longswordStepTwo(c, 'iw-run-longsword', {
            values: { shape: 90, integrity: 7, heat: 25 },
            log: [HAMMERED(HIT, 30)],
          })
        )
      ),
  },
  'iterative-begin-stale': {
    runId: 'iw-run-boundary',
    build: (c) => only(longswordStepTwo(c, 'iw-run-boundary', { started: false })),
  },
  'iterative-step-started': {
    runId: 'iw-run-boundary',
    build: (c) => only(longswordStepTwo(c, 'iw-run-boundary', { started: false })),
  },
  'iterative-routes': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        longswordStepTwo(c, 'iw-run-longsword', {
          values: { shape: 80, integrity: 9 },
          log: [HAMMERED(HIT, 10)],
        })
      ),
  },
  'iterative-finished': {
    runId: 'iw-run-spear',
    build: (c) =>
      only(
        spear(c, 'iw-run-spear', { values: { finish: 90, shape: 40 }, log: [HAMMERED(HIT, 10)] })
      ),
  },
  'iterative-failed': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        longswordStepTwo(c, 'iw-run-longsword', {
          values: { shape: 40, integrity: 2 },
          log: [HAMMERED(HIT, 10)],
        })
      ),
  },
  'iterative-failed-nothing': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        longsword(c, 'iw-run-longsword', {
          values: { shape: 10, integrity: 2 },
          log: [HAMMERED(HIT, 10)],
        })
      ),
  },
  'iterative-cancel': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-cancel-single-refund': {
    runId: 'iw-run-spear',
    build: (c) =>
      only(spear(c, 'iw-run-spear', { values: { shape: 30 }, log: [HAMMERED(HIT, 10)] })),
  },
  'iterative-single': {
    runId: 'iw-run-spear',
    build: (c) =>
      only(spear(c, 'iw-run-spear', { values: { shape: 30 }, log: [HAMMERED(HIT, 10)] })),
  },
  'iterative-past-step': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        longswordStepTwo(c, 'iw-run-longsword', { values: { shape: 70 }, log: [HAMMERED(HIT, 10)] })
      ),
  },
  'iterative-future-step': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-waiting': {
    runId: 'iw-run-longsword',
    build: (c) => {
      const run = longsword(c, 'iw-run-longsword', READY);
      run.status = 'waitingTime';
      run.steps[0].status = 'waitingTime';
      run.steps[0].timeGate = {
        requiredSeconds: 4 * HOUR,
        initiatedAt: NOW - HOUR,
        availableAt: NOW + 3 * HOUR,
      };
      return only(run);
    },
  },
  'iterative-authority': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-unsupported': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', { ...READY, lifecycleVersion: 2 })),
  },
  'iterative-gm': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-redacted': { runId: 'iw-run-veiled', build: (c) => only(veiled(c, 'iw-run-veiled')) },
  'iterative-sessions': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        longsword(c, 'iw-run-longsword', {
          values: { shape: 30, integrity: 6, heat: 30 },
          log: Array.from({ length: 8 }, (_, index) =>
            index % 3 === 2 ? STOKED : HAMMERED(index % 2 === 0 ? HIT : MISS, 10)
          ),
          compacted: { attempts: 2, sessions: 2, paid: [], changed: [] },
        })
      ),
  },
  'iterative-narrow': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-resting': {
    runId: 'iw-run-temper',
    build: (c) => only(resting(c, 'iw-run-temper', 18 * HOUR)),
  },
  'iterative-rest-due': {
    runId: 'iw-run-temper',
    build: (c) => only(resting(c, 'iw-run-temper', -HOUR)),
  },
  'iterative-rested': { runId: 'iw-run-temper', build: (c) => only(rested(c, 'iw-run-temper')) },
  'iterative-rest-ahead': {
    runId: 'iw-run-temper',
    build: (c) => only(restAhead(c, 'iw-run-temper')),
  },
  // The Workpiece's statuses, over the lab's `statuses` library.
  'iterative-statuses': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(longsword(c, 'iw-run-longsword', { ...READY, statuses: cloneJson(ACTIVE_STATUSES) })),
  },
  // Blocked cards whose needs-notes read the two- and three-status `notIn` forms.
  'iterative-statuses-not-in': {
    runId: 'iw-run-longsword',
    build: (c) =>
      only(
        needsStatusesInactive(
          longsword(c, 'iw-run-longsword', { ...READY, statuses: cloneJson(ACTIVE_STATUSES) })
        )
      ),
  },
  'iterative-statuses-none': {
    runId: 'iw-run-longsword',
    build: (c) => only(longsword(c, 'iw-run-longsword', READY)),
  },
  'iterative-statuses-then': {
    runId: 'iw-run-longsword',
    build: (c) => stokedOnce(c, 'iw-run-longsword'),
  },
  // A longsword begun with the check off, untouched or with one landed Hammer logged.
  ...Object.fromEntries(
    [
      ['iterative-check-off', HIT],
      ['iterative-check-off-landed', LANDED],
    ].map(([state, check]) => [
      state,
      {
        runId: 'iw-run-longsword',
        build: (c) => {
          const run = longsword(c, 'iw-run-longsword', {
            values: { shape: 20, integrity: 12 },
            log: [HAMMERED(check, 10)],
          });
          run.termsSnapshot.iterative.check = { ...OFF_CHECK };
          return only(run);
        },
      },
    ])
  ),
  ...CIRCUMSTANCE_SCENARIOS,
  ...REQUIREMENT_SCENARIOS,
});

export const isIterativeState = (state) => Object.hasOwn(ITERATIVE_SCENARIOS, state);

/** The run-state factories `labRunStates.js` spreads in: each throws unless the world is `workpiece`. */
export function seedIterativeWorkpieces(context, state) {
  if (context.recipes.every((entry) => entry?.id !== PROBE_RECIPE_ID)) {
    throw new Error(
      `labIterativeRuns: "${state}" needs the lab world seeded with iterative: 'workpiece'`
    );
  }
  const containers = ITERATIVE_SCENARIOS[state].build(context);
  const glass = context.systems?.find((entry) => entry?.id === GLASSWORKS);
  if (glass) addGlassRun(context, containers.craftingRuns, glass);
  return containers;
}

/** Glassworks' own begun run, which the second pool chip is drawn for. */
function addGlassRun(context, container, glass) {
  const run = spear(context, 'iw-run-glass', { values: { shape: 20 }, log: [HAMMERED(HIT, 10)] });
  const vase = { ...cloneJson(SPEAR), id: 'gw-r-vase', craftingSystemId: GLASSWORKS };
  Object.assign(run, { craftingSystemId: GLASSWORKS, recipeId: vase.id });
  run.termsSnapshot = {
    recipe: vase,
    craftingCheck: { enabled: true, routed: cloneJson(WORKPIECE_CHECK) },
    ...iterativeTermsEntry(vase, glass),
  };
  container.active[run.id] = run;
}

// ── controller ──────────────────────────────────────────────────────────────

const refusal = (reason, detail = {}) => ({ success: false, reason, detail });
const bump = (run) => (run.runRevision = normalizeRevision(run.runRevision) + 1);

/**
 * The scripted check a state answers a roll with, one outcome per state, carrying the bonus the
 * run's circumstance prepares as the engine's describe does: Good's +2, Poor's −2, else 0.
 */
function scriptedCheck(state, run) {
  const stepIndex = Number(run.currentStepIndex) || 0;
  const { iterative, recipe } = run.termsSnapshot;
  const stepTerms = buildStepTerms(iterative, recipe, stepIndex);
  const [prepared] = circumstanceCheckContributions(stepTerms, run.steps[stepIndex]?.iterative);
  return {
    ...(state === 'iterative-result' ? MISS : HIT),
    circumstanceBonus: prepared?.value ?? 0,
  };
}

function groupResults(run, stepIndex, groupId) {
  const authored = run.termsSnapshot.recipe.steps?.[stepIndex] ?? run.termsSnapshot.recipe;
  const found = (authored.resultGroups ?? []).find((entry) => entry.id === groupId);
  const names = new Map(WORKPIECE_COMPONENTS.map((entry) => [entry.id, entry]));
  return (found?.results ?? []).map(({ componentId, quantity }) => ({
    actorUuid: run.actorUuid,
    componentId,
    quantity,
    name: names.get(componentId)?.name,
    img: names.get(componentId)?.img,
  }));
}

function finishRun({ container, run, status, now }) {
  delete container.active[run.id];
  Object.assign(run, { status, currentStepIndex: null, updatedAt: now, finishedAt: now });
  bump(run);
  archiveRunTerms(run);
  container.history.unshift(run);
}

/** Settles a step end the way the engine does: the next step, unstarted, or the run's archive. */
function settleTerminal({ container, run, stepIndex, terminal, now }) {
  const step = run.steps[stepIndex];
  const succeeded = terminal.kind === 'success';
  step.status = succeeded ? 'succeeded' : 'failed';
  step.completedAt = now;
  step.createdResults = groupResults(run, stepIndex, terminal.resultGroupId);
  if (!succeeded) step.failureReason = 'iterativeFailure';
  if (succeeded && run.steps[stepIndex + 1]) {
    run.currentStepIndex = stepIndex + 1;
    run.steps[stepIndex + 1].status = 'inProgress';
    run.steps[stepIndex + 1].startedAt ??= now;
    bump(run);
    return;
  }
  finishRun({ container, run, status: succeeded ? 'succeeded' : 'failed', now });
}

/** What the crafter carries toward each component: its stacks `stockComponent` seeded. */
const LAB_BASIS = Object.freeze({ componentIds: null, unitIds: null, currencyEnabled: false });
const stockOf = (actor) => ({
  held: (componentId) =>
    (actor?.items ?? [])
      .filter((item) => String(item?.id).startsWith(`item-${componentId}-`))
      .reduce((total, item) => total + (Number(item.system?.quantity) || 0), 0),
  affords: () => false,
});

/** The check an attempt carries: the Landing Outcome while the terms' check is off, else the scripted one. */
function attemptCheck(action, { stepTerms, terms, scripted }) {
  if (action.check !== 'roll') return null;
  if (!iterativeCheckOff(stepTerms.check)) return scripted;
  return landedCheckSummary(stepTerms.check, terms.craftingCheck?.routed);
}

/**
 * Spends the session a Crafting Session owes from `actor`'s own entry, under the system's policy, or
 * answers the refusal with nothing written; a free action, an unlimited system or no actor spends none.
 */
function spendSession({ actor, run, action: chosen, now }) {
  if (!actor || chosen.usesSession === false) return null;
  const policy = readSupplyPolicy(run.termsSnapshot?.iterative, durationToSeconds);
  const systemId = run.craftingSystemId;
  const patch = actorSpendPatch(actor, policy, { now, systemId });
  if (patch === null) return null;
  if (!patch.ok) return refusal(patch.reason, patch.detail);
  const held = actor.getFlag?.('fabricate', 'sessionSupply') ?? {};
  seedFabricateFlag(actor, ['fabricate', 'sessionSupply'], { ...held, [systemId]: patch.entry });
  return null;
}

/**
 * One Iterative Attempt: `resolveAttempt` plus `appendAttemptEntry` on the current step, with a
 * scripted die and check, exactly as the authority persists it. Its materials are the
 * `materialChoices`, else the first option the `actor` covers; nothing leaves the actor.
 */
export function applyAttempt({ container, run, actionId, attemptId, check, now, ...material }) {
  const stepIndex = Number(run.currentStepIndex) || 0;
  const read = readIterativeStepState(run.steps[stepIndex]?.iterative);
  if (!read?.supported) return refusal('version-unsupported');
  const terms = run.termsSnapshot;
  const stepTerms = buildStepTerms(terms.iterative, terms.recipe, stepIndex);
  const chosen = stepTerms.actions.find((entry) => entry.id === actionId);
  if (!chosen) return refusal('action-not-found', { actionId });
  const resolved = resolveAttempt({
    state: read.state,
    action: chosen,
    stepTerms,
    rollData: {},
    check: attemptCheck(chosen, { stepTerms, terms, scripted: check }),
    rollDie: scriptedRollDie([], { fill: 1 }).rollDie,
  });
  if (!resolved.ok) return refusal(resolved.reason, resolved.detail);
  const judge = materialJudge(stockOf(material.actor), LAB_BASIS);
  const picked = chooseMaterialOptions(chosen, material.materialChoices, judge);
  if (!picked.ok) return refusal(picked.reason, picked.detail);
  const unspent = spendSession({ actor: material.actor, run, action: chosen, now });
  if (unspent) return unspent;
  const entry = { ...resolved.entry, used: materialUse(picked.picks) };
  const next = appendAttemptEntry(resolved.next, entry, attemptId);
  // A goal met with the step's rest is held, not settled, as the engine's `restingAtGoal` holds it.
  const rest = next.terminal?.kind === 'success' && stepTerms.step?.rest;
  if (rest) next.rest = { readyAt: now + durationToSeconds(rest.time) };
  recordAttemptOnRun(run, stepIndex, next, {
    checked: resolved.entry.check !== null && resolved.entry.check.landed !== true,
  });
  if (next.terminal && !next.rest) {
    settleTerminal({ container, run, stepIndex, terminal: next.terminal, now });
  } else bump(run);
  return {
    success: true,
    runRevision: run.runRevision,
    iterative: {
      attempt: next.log.at(-1),
      stepEnd: next.terminal ? { ...next.terminal } : null,
      rest: next.rest ? { readyAt: next.rest.readyAt } : null,
      replayed: false,
    },
  };
}

function takeAction({ state, command, container, run, now, actor, persist }) {
  if (command.expectedRevision !== normalizeRevision(run.runRevision)) return refusal('stale-run');
  const result = applyAttempt({
    container,
    run,
    now,
    actionId: command.payload?.actionId,
    attemptId: command.payload?.attemptId,
    check: scriptedCheck(state, run),
    materialChoices: command.payload?.materialChoices,
    actor,
  });
  if (result.success) persist();
  return result;
}

/** An iterative `beginStep`: the step state the engine writes at a start, and a bumped revision. */
function beginStep({ run, actor, persist }) {
  const stepIndex = Number(run.currentStepIndex) || 0;
  // The one bar `consumed` records, which contributes only where the terms hold a rule for it.
  const prepared = prepareIterativeStepStart({
    run,
    stepIndex,
    actor,
    rollDie: scriptedRollDie([], { fill: 1 }).rollDie,
    consumed: [{ componentId: 'iw-iron-bar', units: 1, override: null }],
  });
  if (prepared?.refusal) return prepared.refusal;
  const step = run.steps[stepIndex];
  step.iterative = prepared.state;
  step.preparedConsumption = consumed(step.stepId);
  step.status = 'inProgress';
  step.startedAt = NOW;
  bump(run);
  persist();
  return { success: true };
}

const NEVER = () => new Promise(() => {});

/** The canned answers of the controller states, keyed by state; each is a `takeAction` reply. */
const TAKE_ACTION_REPLIES = Object.freeze({
  'iterative-unanswered': () => refusal('command-timeout'),
  'iterative-error': () => ({ success: false, reason: 'roll-unavailable' }),
  'iterative-refusal-cost-unaffordable': () =>
    refusal('cost-unaffordable', { entryId: 'rest', counterId: 'heat', amount: 50, value: 40 }),
  'iterative-refusal-action-unavailable': () =>
    refusal('action-unavailable', { actionId: 'hammer' }),
  'iterative-refusal-unknown-counter': () => refusal('unknown-counter', { counterId: 'finish' }),
  // Refused by the authority: the character does not meet Hammer's prerequisite.
  'iterative-refusal-prerequisite-unmet': () =>
    refusal('prerequisite-unmet', {
      actionId: 'hammer',
      prerequisiteIds: [LAB_PREREQUISITE_IDS.guildCrafter],
    }),
  // Refused by the authority: the character's supply holds none, or cannot be counted.
  'iterative-refusal-session-supply-empty': () => refusal('session-supply-empty'),
  'iterative-refusal-session-supply-unavailable': () => refusal('session-supply-unavailable'),
  // Refused under the claim: another window used the fuel the card counted.
  'iterative-refusal-material-short': () =>
    refusal('material-short', {
      materialId: 'fuel',
      held: [
        { optionId: 'coal', held: 0 },
        { optionId: 'charcoal', held: 1 },
      ],
    }),
});

/** The one other-window attempt `iterative-stale` leaves behind: a Stoke the pressed card never saw. */
function interleavedStoke({ run, now, persist }) {
  const stepIndex = Number(run.currentStepIndex) || 0;
  const read = readIterativeStepState(run.steps[stepIndex].iterative);
  const { circumstanceId } = run.steps[stepIndex].iterative;
  const entry = {
    attempt: read.state.attemptCount + 1,
    sessionNumber: read.state.sessionCount + 1,
    actionId: 'stoke',
    check: null,
    circumstance: circumstanceId ? workedIn(circumstanceId, circumstanceId) : null,
    rolls: [],
    paid: [],
    changed: [{ counterId: 'heat', delta: 25 }],
  };
  const counters = read.state.counters.map((row) =>
    row.counterId === 'heat' ? { ...row, value: Math.min(100, row.value + 25) } : row
  );
  const next = appendAttemptEntry(
    {
      ...read.state,
      counters,
      attemptCount: entry.attempt,
      sessionCount: entry.sessionNumber,
    },
    entry,
    `iw-fixed-other-window-${entry.attempt}`
  );
  recordAttemptOnRun(run, stepIndex, next);
  run.updatedAt = now;
  bump(run);
  persist();
}

/**
 * The reply an `iterative-*` state gives a Journal command, or `undefined` for a command it leaves
 * to the shared fixture (cancel). `persist` writes the containers back onto the actor.
 */
export function iterativeFixtureCommand({ state, command, container, run, now, actor, persist }) {
  if (!isIterativeState(state)) return undefined;
  if (command.action === 'takeAction') {
    if (state === 'iterative-busy') return NEVER();
    if (state === 'iterative-throw') throw new Error('Journal fixture command threw');
    if (state === 'iterative-stale' || state === 'iterative-circumstance-stale') {
      interleavedStoke({ run, now, persist });
      return refusal('stale-run');
    }
    const canned = TAKE_ACTION_REPLIES[state];
    if (canned) return canned();
    const act = () => takeAction({ state, command, container, run, now, actor, persist });
    return state === RUN_CARD_STATE ? endingWithRunCard({ run, actor, act }) : act();
  }
  if (command.action === 'beginStep') {
    if (state === 'iterative-starting') return NEVER();
    if (state === 'iterative-begin-stale') {
      bump(run);
      persist();
      return refusal('stale-run');
    }
    return beginStep({ run, actor, persist });
  }
  return undefined;
}
