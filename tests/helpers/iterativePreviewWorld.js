/**
 * The forge world the Preview model tests read: one dry run per recipe draft, with each of the
 * goal, start and results models (and the facade) called over `previewReads`, in the real
 * `lang/en.json`.
 */
import {
  withDryRunGate,
  createDryRun,
  dryRunTerms,
  startDryRunStep,
  takeDryRunAction,
} from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { iterativePreviewModel } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativePreviewModel.js';
import { previewCheckPlan } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';
import { createPreviewRollDie } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewDice.js';
import { previewGoalModel } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewGoalModel.js';
import { previewReads } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewReads.js';
import { previewResultsModel } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewResultsModel.js';
import { previewStartModel } from '../../src/ui/svelte/apps/manager/recipe/iterative/preview/previewStartModel.js';

import { atLeast, craftingAction } from './iterativeAttemptFixtures.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './iterativeCommandWorld.js';
import { createLangBackedI18n } from './langBackedI18n.js';
import { repoRoot } from './sourceScan.js';

const LANG = createLangBackedI18n(repoRoot);
export const localize = (key, data) => (data ? LANG.format(key, data) : LANG.localize(key));

const ASK_GM = 'FABRICATE.App.Journal.Iterative.Refusal.AskGm';
const GM_FIX = 'FABRICATE.App.Journal.Iterative.Refusal.GmFix';
export const ASK_MARK = '⟪ask-marker⟫';
export const FIX_MARK = '⟪fix-marker⟫';

/**
 * `base` with the two GM-voice sentences as distinctive markers, and every other line ending in
 * the ask marker, so a refusal read in the GM's voice swaps the ask marker for the fix marker.
 */
export const gmVoiceWords = (base) => (key, data) => {
  if (key === ASK_GM) return ASK_MARK;
  if (key === GM_FIX) return FIX_MARK;
  return `${base(key, data)} ${ASK_MARK}`;
};

export const FUEL_OUT = Object.freeze({ source: 'counter', counterId: 'fuel', op: '<=', value: 0 });
export const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 10 });
export const IDRIN = Object.freeze({ id: 'idrin', name: 'Idrin', getRollData: () => ({}) });

export const effect = (id, counterId, amount, when = { combine: 'all' }, op = 'add') => ({
  id,
  when,
  target: { kind: 'counter', counterId },
  op,
  amount,
});

export const action = (id, extra = {}) =>
  craftingAction(id, id[0].toUpperCase() + id.slice(1), extra);

/** Forge's library and an `edge` counter, with the actions each card line reads. */
export function library() {
  const lib = forgeLibrary();
  lib.counters.push({ id: 'edge', label: 'Edge', limit: 'none' });
  lib.actions.push(
    action('grind', { effects: [effect('shape', 'heat', '1d4')] }),
    action('warp', { effects: [effect('bend', 'heat', '1 / 0')] }),
    action('temper', { availability: { combine: 'all', rules: [atLeast('heat', 2)] } }),
    action('quench', {
      effects: [
        effect('hiss', 'heat', '1', {
          combine: 'any',
          rules: [atLeast('heat', 0), atLeast('heat', 99)],
        }),
      ],
    }),
    action('chase', {
      check: 'roll',
      effects: [
        effect('ring', 'heat', '1', { combine: 'all', success: true }),
        effect('chip', 'fuel', '1', { combine: 'all', success: false }, 'subtract'),
      ],
    }),
    action('polish', { check: 'roll', effects: [effect('shine', 'heat', '2')] }),
    action('flare', {
      check: 'roll',
      effects: [
        effect('kindle', 'heat', '1d4', { combine: 'all', success: true }),
        effect('ember', 'heat', '1', { combine: 'all', success: false }),
      ],
    })
  );
  return lib;
}

export const COMPONENTS = [
  { id: 'blade', name: 'Blade' },
  { id: 'slag', name: 'Slag' },
  { id: 'nail', name: 'Nail' },
  { id: 'axe', name: 'Axe' },
];

/**
 * Forge as an iterative system, with fresh defaults; a passed object is used by reference and an
 * explicit `null` routed check is kept. `check` merges into `craftingCheck`; `name`, `components`,
 * `modifiers` and `features` add a key only when passed.
 */
export function forgeSystem({
  library = forgeLibrary(),
  routed = structuredClone(ROUTED_CHECK),
  check,
  ...optional
} = {}) {
  return {
    id: 'forge',
    resolutionMode: 'iterative',
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
    craftingCheck: { routed, consumption: {}, ...check },
    iterative: library,
  };
}

export function system(lib = library(), routed = structuredClone(ROUTED_CHECK)) {
  return forgeSystem({ library: lib, routed, name: 'Forge', components: COMPONENTS });
}

export const twoSteps = (edit = () => {}) => {
  const json = forgeRecipe({ steps: 2 }).toJSON();
  edit(json);
  return json;
};
export const oneStep = (edit = () => {}, options = {}) => {
  const json = forgeRecipe({ steps: 1, ...options }).toJSON();
  edit(json);
  return json;
};

/** A dry run of `draft` and the model of each state it is moved to, localized by `localize`. */
export function preview(
  draft,
  {
    sys = system(),
    actor = IDRIN,
    prerequisites = [],
    unusable = [],
    localize: localizeWith = localize,
  } = {}
) {
  const terms = dryRunTerms(draft, sys);
  const plan = previewCheckPlan({ terms, system: sys, actor });
  const planFor = (pressed) => {
    const own = previewCheckPlan({
      terms,
      system: sys,
      actor,
      action: terms.iterative.actions.find((entry) => entry.id === pressed?.id),
    });
    return unusable.includes(pressed?.id) ? { ...own, kind: null } : own;
  };
  const gate = { system: sys, recipe: draft, prerequisites };
  const world = {
    system: sys,
    currencyUnits: () => [{ id: 'gp', name: 'Gold' }],
    taughtName: (id) => (id === 'r-lore' ? 'Forge Lore' : null),
    localize: localizeWith,
  };
  const actorName = actor?.name ?? '';
  const model = (dryRun) =>
    iterativePreviewModel({
      ...world,
      dryRun: withDryRunGate(dryRun, gate),
      plan,
      planFor,
      actorName,
    });
  const readsOf = (dryRun) => {
    const gated = withDryRunGate(dryRun, gate);
    return { gated, reads: previewReads({ ...world, dryRun: gated }) };
  };
  const goalModel = (dryRun, withTerms = (terms) => terms) => {
    const { gated, reads } = readsOf(dryRun);
    const { stepTerms, step, stepCount, multi, finalStep, state, facts, labels, reader, names } =
      reads;
    return previewGoalModel({
      dryRun: gated,
      stepTerms: withTerms(stepTerms),
      step,
      stepCount,
      multi,
      finalStep,
      state,
      facts,
      labels,
      reader,
      names,
      localize: localizeWith,
    });
  };
  const startModel = (dryRun) => {
    const { gated, reads } = readsOf(dryRun);
    const { stepTerms, multi, labels, counterLabels, names } = reads;
    return previewStartModel({
      dryRun: gated,
      stepTerms,
      multi,
      labels,
      counterLabels,
      names,
      plan,
      planFor,
      actorName,
      localize: localizeWith,
    });
  };
  const resultsModel = (dryRun) => {
    const { gated, reads } = readsOf(dryRun);
    const { stepTerms, step, multi, finalStep, state, labels, counterLabels, reader, names } =
      reads;
    return previewResultsModel({
      dryRun: gated,
      system: sys,
      stepTerms,
      step,
      multi,
      finalStep,
      state,
      labels,
      counterLabels,
      reader,
      names,
      localize: localizeWith,
    });
  };
  return {
    dryRun: createDryRun({ terms, actor, seed: 7, Twister: null }),
    model,
    goalModel,
    startModel,
    resultsModel,
    gate,
  };
}

export const press = (dryRun, ...ids) =>
  ids.reduce((dry, id) => takeDryRunAction(dry, id, id === 'hammer' ? HIT : null), dryRun);
export const pressUntil = (dryRun, id) => {
  let dry = dryRun;
  for (let n = 0; dry.phase === 'running' && n < 20; n += 1) dry = press(dry, id);
  return dry;
};
/** A draft edit adding an `edge` Counter Instance started by `startFormula`. */
export const addEdge = (startFormula) => (json) => {
  json.iterative.counters.push({ counterId: 'edge', startFormula, visible: true });
};
export const card = (model, id) => model.cards.find((entry) => entry.actionId === id);

const option = (id, componentId, quantity) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const COIN = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
/** `stoke` uses Coal ×1 or Charcoal ×2, and Charcoal ×1; `idle` Charcoal ×1 and 5 gp; none held. */
export function materialSystem() {
  const lib = library();
  const byId = (id) => lib.actions.find((entry) => entry.id === id);
  byId('stoke').materials = [
    { id: 'fuel', options: [option('coal', 'coal', 1), option('charcoal', 'charcoal', 2)] },
    { id: 'ash', options: [option('cinder', 'charcoal', 1)] },
  ];
  byId('idle').materials = [
    { id: 'bed', options: [option('charcoal', 'charcoal', 1)] },
    { id: 'purse', options: [COIN] },
  ];
  const components = [
    ...COMPONENTS,
    { id: 'coal', name: 'Coal' },
    { id: 'charcoal', name: 'Charcoal' },
  ];
  return { ...system(lib), components };
}
export const materialPreview = (draft = oneStep(), options = {}) =>
  preview(draft, { ...options, sys: materialSystem() });

export const REWARDS = [
  { kind: 'currency', unit: 'gp', quantity: 10 },
  { kind: 'knowledge', recipeId: 'r-lore' },
  { componentId: 'nail', quantity: 1, quantityFormula: '1d4' },
  {
    chooser: 'playerChooses',
    awardStrategy: 'anyOne',
    alternatives: [
      { componentId: 'blade', quantity: 1 },
      { componentId: 'axe', quantity: 1 },
    ],
  },
  {
    chooser: 'rolled',
    awardStrategy: 'upTo',
    awardCount: 2,
    alternatives: [{ componentId: 'nail', quantity: 3 }],
  },
];

const entry = (id, label, range, extra = {}) => ({
  id,
  label,
  tint: null,
  range,
  next: null,
  checkBonus: 0,
  ...extra,
});
/** Normal 1–60 and Good 61–100 at +2, starting Normal; Poor at −2 only ever picked. */
export function circumstanceLibrary(enabled = true) {
  const lib = library();
  lib.circumstances = {
    enabled,
    startId: 'normal',
    roll: '1d100',
    list: [
      entry('normal', 'Normal', { min: 1, max: 60 }, { description: 'The forge burns steady.' }),
      entry('good', 'Good', { min: 61, max: 100 }, { checkBonus: 2 }),
      entry('poor', 'Poor', null, { checkBonus: -2, description: 'The coal is wet.' }),
    ],
  };
  return lib;
}
/** A twister answering 0.5, so the d100 reads 50 and every advance picks Normal. */
class Half {
  random() {
    return 0.5;
  }
}
export const circumstanceRun = (sys, options = {}) => {
  const { dryRun, ...models } = preview(oneStep(), { ...options, sys });
  return {
    ...models,
    dryRun: startDryRunStep({ ...dryRun, rollDie: createPreviewRollDie(7, Half) }),
  };
};

export const STEADY_HAND = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});

export const requiring = (json) => {
  json.iterative.prerequisiteIds = ['steady'];
  for (const step of json.steps ?? []) step.iterative.success = [atLeast('heat', 2)];
};
