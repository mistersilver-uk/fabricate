/**
 * Gap tests for E7b P1 (#3087), Checks › Crafting for an iterative system: the tier usage text,
 * the activation's landing and error predicate, the section ids, the off-pane and record-noun copy,
 * the callout's labels and icons, readiness agreeing with the screen on an unknown landing, and
 * the per-session readout.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

import { iterativeLandingUnknown } from '../src/systems/iterative/checkLanding.js';
import {
  ITERATIVE_READINESS_MESSAGES,
  evaluateIterativeReadiness,
} from '../src/systems/iterative/iterativeReadiness.js';
import { ITERATIVE_LIBRARY_VERSION } from '../src/systems/normalize/iterativeLibrary.js';
import { describeCheckMode } from '../src/ui/svelte/apps/manager/checks/checkModeCallout.js';
import { buildReadoutModel } from '../src/ui/svelte/apps/manager/checks/checkReadoutModel.js';
import {
  offCopyFor,
  recordNounFor,
  recordNounPluralFor,
} from '../src/ui/svelte/apps/manager/checks/checksActivityCopy.js';
import { ACTIVITY_ICONS } from '../src/ui/svelte/apps/manager/checks/checksNav.js';
import {
  difficultyTierCopy,
  difficultyTierUsage,
  tierUsageText,
} from '../src/ui/svelte/apps/manager/checks/iterative/difficultyTierUsage.js';
import {
  checkSectionIds,
  iterativeActivation,
} from '../src/ui/svelte/apps/manager/checks/iterative/iterativeCheckSections.js';

const LANG = JSON.parse(readFileSync(resolve(import.meta.dirname, '../lang/en.json'), 'utf8'));
const lookup = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);

const tierRecipe = (checkTierId, ...overridden) => ({
  checkTierId,
  iterative: {
    actionDifficulty: overridden.map(([actionId, tierId]) => ({
      actionId,
      difficulty: { tierId },
    })),
  },
});

test('a recipe counts once however many of its overrides name the tier, and an action only by a tier pick', () => {
  const usage = difficultyTierUsage('rough', {
    actions: [
      { id: 'a', label: 'Anneal', difficulty: { tierId: 'rough' } },
      { id: 'b', difficulty: { tierId: 'rough' } },
      { id: 'c', label: 'Custom', difficulty: { dc: 9 } },
      { id: 'd', label: 'Bare' },
      { id: 'e', label: 'Other', difficulty: { tierId: 'delicate' } },
    ],
    recipes: [
      tierRecipe(null, ['x', 'rough'], ['y', 'rough']),
      tierRecipe('rough'),
      tierRecipe('rough', ['z', 'rough']),
      tierRecipe('delicate', ['q', 'delicate']),
    ],
  });
  assert.deepEqual(usage, { actions: ['Anneal', 'b'], overrides: 2, checkTiers: 2 });
});

test('a tier nothing names reads as unused over absent, empty and null sources', () => {
  const unused = { actions: [], overrides: 0, checkTiers: 0 };
  assert.deepEqual(difficultyTierUsage('rough'), unused);
  assert.deepEqual(difficultyTierUsage('rough', { actions: null, recipes: null }), unused);
  assert.equal(tierUsageText(unused), 'Not used yet');
});

/** The language's own "a, b and c", as `formatList` reads it with no world language. */
const andList = (items) =>
  new Intl.ListFormat(undefined, { style: 'long', type: 'conjunction' }).format(items);

test('the usage sentence reads each of one and many, in every pairing, as one list', () => {
  const text = (actions, overrides, checkTiers) =>
    tierUsageText({ actions, overrides, checkTiers });
  const used = (...items) => `Used by ${andList(items)}`;
  assert.equal(text(['A'], 0, 0), used('A'));
  assert.equal(text(['A', 'B'], 0, 0), used('A', 'B'));
  assert.equal(text([], 1, 0), used('1 recipe override'));
  assert.equal(text([], 0, 2), used('2 recipe Check tiers'));
  assert.equal(text(['A'], 2, 0), used('A', '2 recipe overrides'));
  assert.equal(text([], 1, 3), used('1 recipe override', '3 recipe Check tiers'));
  assert.equal(text(['A', 'B'], 0, 1), used('A', 'B', '1 recipe Check tier'));
  assert.equal(text(['A', 'B'], 1, 2), used('A', 'B', '1 recipe override', '2 recipe Check tiers'));
});

test('every override fragment is a noun phrase, so each composition reads as English', () => {
  const text = (actions, overrides, checkTiers) =>
    tierUsageText({ actions, overrides, checkTiers });
  assert.equal(text([], 2, 0), 'Used by 2 recipe overrides');
  assert.equal(text([], 1, 0), 'Used by 1 recipe override');
  assert.equal(
    text(['Stoke the forge'], 1, 0),
    `Used by ${andList(['Stoke the forge', '1 recipe override'])}`
  );
  assert.equal(
    text(['A', 'B'], 2, 1),
    `Used by ${andList(['A', 'B', '2 recipe overrides', '1 recipe Check tier'])}`
  );
  assert.equal(text([], 1, 2), `Used by ${andList(['1 recipe override', '2 recipe Check tiers'])}`);
  assert.equal(text([], 0, 2), 'Used by 2 recipe Check tiers');
  assert.equal(text(['A'], 0, 1), `Used by ${andList(['A', '1 recipe Check tier'])}`);
});

test('the usage list is the language’s own, never a hand join', () => {
  const asked = [];
  // A world language, through `Reflect.set`: this test supplies the global the module reads.
  Reflect.set(globalThis, 'game', {
    i18n: {
      localize: (key) => key,
      getListFormatter: (options) => {
        asked.push(options);
        return { format: (items) => items.join(' ~AND~ ') };
      },
    },
  });
  try {
    assert.equal(
      tierUsageText({ actions: ['A', 'B'], overrides: 1, checkTiers: 0 }),
      'Used by A ~AND~ B ~AND~ 1 recipe override'
    );
    assert.deepEqual(asked, [{ style: 'long', type: 'conjunction' }]);
  } finally {
    delete globalThis.game;
  }
});

test('an action with no label is named by its id', () => {
  const usage = difficultyTierUsage('rough', {
    actions: [{ id: 'anneal', difficulty: { tierId: 'rough' } }],
  });
  assert.deepEqual(usage.actions, ['anneal']);
});

test('the tiers lead names a target, not a DC, on a roll-under check', () => {
  const lead = (routed) => difficultyTierCopy({ routed: { ...ROUTED, ...routed } }).tiers.lead;
  assert.match(lead({}), /its DC replaces the base above/);
  const under = { evaluation: { product: 'sum', direction: 'under', target: { source: 'fixed' } } };
  assert.match(lead(under), /its target replaces the base above/);
});

const OUTCOME = (id, name, success, dc) => ({ id, name, dc, success, breakTools: false });
const ROUTED = Object.freeze({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  tiers: [],
  relativeOutcomes: [
    OUTCOME('failure', 'Failure', false, -99),
    OUTCOME('success', 'Success', true, 0),
    OUTCOME('great', 'Great Success', true, 10),
  ],
  fixedOutcomes: [],
});
const FAILURE_ONLY = Object.freeze({
  ...ROUTED,
  relativeOutcomes: [OUTCOME('failure', 'Failure', false, -99)],
});
const ROLLING = Object.freeze([{ id: 'strike', label: 'Strike', check: 'roll' }]);
const NOT_ROLLING = Object.freeze([{ id: 'quench', label: 'Quench', check: 'none' }]);
const activation = (check, { routed = ROUTED, actions = ROLLING } = {}) =>
  iterativeActivation({ check, routed, actions });

const LANDING_ROWS = Object.freeze([
  // [enabled, actions, landingOutcomeId, error]
  [true, ROLLING, 'ghost', false],
  [true, ROLLING, null, false],
  [false, NOT_ROLLING, 'ghost', false],
  [false, [], 'ghost', false],
  [false, ROLLING, 'ghost', true],
  [false, ROLLING, 'failure', true],
  [false, ROLLING, 'success', false],
  [false, ROLLING, 'great', false],
  [false, ROLLING, null, false],
]);

test('the landing error holds exactly while off, with a rolling action and no resolvable landing', () => {
  for (const [enabled, actions, landingOutcomeId, error] of LANDING_ROWS) {
    const { landing } = activation({ enabled, landingOutcomeId }, { actions });
    assert.equal(
      landing.error !== '',
      error,
      `enabled ${enabled}, ${actions.length} action(s), landing ${landingOutcomeId}`
    );
  }
});

test('the Checks screen and readiness name an unknown landing on exactly the same rows', () => {
  for (const [enabled, actions, landingOutcomeId, error] of LANDING_ROWS) {
    const check = { enabled, landingOutcomeId };
    const row = `enabled ${enabled}, ${actions.length} action(s), landing ${landingOutcomeId}`;
    const system = {
      id: 'ironworks',
      name: 'Ironworks',
      resolutionMode: 'iterative',
      craftingCheck: { enabled: true, routed: ROUTED },
      iterative: { version: ITERATIVE_LIBRARY_VERSION, counters: [], actions, check },
    };
    const readiness = evaluateIterativeReadiness(system, []).some(
      (issue) => issue.code === 'iterativeCheckLandingUnknown'
    );
    const ui = activation(check, { actions });
    assert.equal(readiness, error, `readiness: ${row}`);
    assert.equal(ui.landing.error !== '', readiness, `the field agrees with readiness: ${row}`);
    assert.equal(ui.blocker !== null, readiness, `the blocker agrees with readiness: ${row}`);
    assert.equal(iterativeLandingUnknown({ check, actions, routed: ROUTED }), readiness, row);
  }
});

test('the landing blocker is readiness’s own sentence, and says where to fix it', () => {
  const { landing, blocker } = activation({ enabled: false, landingOutcomeId: 'ghost' });
  assert.equal(landing.error, ITERATIVE_READINESS_MESSAGES.iterativeCheckLandingUnknown);
  assert.deepEqual(blocker, {
    title: landing.error,
    detail: 'Choose a success tier under “When off, every session lands on”.',
    'data-iterative-check-landing-unknown': '',
  });
});

test('the readout, the roll and the Formula card read per session', () => {
  const { readout, rollLead, tierCopy } = activation({ enabled: true, landingOutcomeId: null });
  assert.deepEqual(readout, {
    iterative: true,
    waitingHint: 'Roll a test check to see which outcome an action lands on at this difficulty.',
  });
  assert.match(rollLead, /^How this system turns a session into a result — /);
  assert.equal(tierCopy.formulaLead, 'Rolled once per session by any action that rolls the check.');
});

test('an iterative readout counts its tier, with no result set, ingredients or failure policy', () => {
  const text = (_key, fallback) => fallback;
  const plan = {
    kind: 'routed',
    formula: '1d20',
    evaluation: { product: 'sum', direction: 'over', target: { source: 'fixed' } },
    args: { ...ROUTED, triggers: [] },
  };
  const result = (success, outcome) => ({ success, outcome, data: { total: 9 } });
  const read = (input) => buildReadoutModel({ plan, recordNoun: 'action', ...input }, text);
  for (const [success, outcome, detail] of [
    [true, 'Success', 'Counts as success'],
    [false, 'Failure', 'Counts as failure'],
    // A result no outcome tier caught is no success, whatever the roll said.
    [true, undefined, 'Counts as failure'],
  ]) {
    const model = read({ result: result(success, outcome), iterative: true });
    assert.equal(model.card.detail, detail, String(outcome));
    assert.deepEqual(model.rows, [], 'no result set, ingredients or failure policy');
  }
  const routedRows = read({ result: result(false, 'Failure') }).rows.map((row) => row.id);
  assert.deepEqual(
    routedRows,
    ['failure-result', 'ingredients', 'tools'],
    'which a routed check lists'
  );
  const waiting = read({ iterative: true, waitingHint: 'Per session.' }).waitingHint;
  assert.equal(waiting, 'Per session.');
  assert.match(buildReadoutModel({ plan }, text).waitingHint, /outcome a recipe lands on/);
});

test('the landing offers the success tiers in order, and none at all when the check has none', () => {
  const { landing } = activation({ enabled: false, landingOutcomeId: 'great' });
  assert.deepEqual(landing.options, [
    { value: 'success', label: 'Success' },
    { value: 'great', label: 'Great Success' },
  ]);
  assert.equal(landing.value, 'great');
  const none = activation({ enabled: false, landingOutcomeId: null }, { routed: FAILURE_ONLY });
  assert.deepEqual(none.landing.options, []);
  assert.equal(none.landing.value, null);
  assert.notEqual(none.landing.error, '', 'a rolling action with nowhere to land is named');
});

test('the switch hint reads its own sentence on and off, and the activation is always optional', () => {
  const on = activation({ enabled: true, landingOutcomeId: null });
  const off = activation({ enabled: false, landingOutcomeId: null });
  assert.match(on.hint, /roll it once per session, against their own difficulty/);
  assert.match(off.hint, /succeeds at the outcome below, with no roll/);
  assert.deepEqual(
    [on.mode, on.optional, on.enabled, off.enabled],
    ['iterative', true, true, false]
  );
  assert.equal(activation(null).enabled, true, 'an absent check is on');
});

test('the section ids drop On failure only while iterative, and keep the others in order', () => {
  assert.deepEqual(checkSectionIds({ iterative: true }), [
    'roll',
    'outcomes',
    'triggers',
    'modifiers',
  ]);
  assert.deepEqual(checkSectionIds({ iterative: false }), [
    'roll',
    'outcomes',
    'triggers',
    'modifiers',
    'on-failure',
  ]);
  assert.deepEqual(checkSectionIds(), checkSectionIds({ iterative: false }));
});

test('an action noun and the off pane copy are iterative only when asked', () => {
  const text = (_key, fallback) => fallback;
  for (const activity of ['crafting', 'salvage', 'gathering']) {
    assert.equal(recordNounFor(activity, text, { iterative: true }), 'action');
    assert.equal(recordNounPluralFor(activity, text, { iterative: true }), 'Actions');
    assert.notEqual(recordNounFor(activity, text, { iterative: false }), 'action');
    assert.notEqual(recordNounFor(activity, text), 'action');
  }
  assert.equal(offCopyFor({ iterative: true }, text).title, 'The crafting check is off');
  assert.match(
    offCopyFor({ iterative: true }, text).hint,
    /^The check is off, so every session succeeds\./
  );
  assert.equal(offCopyFor({}, text).title, 'This activity needs no check');
  assert.equal(offCopyFor({ iterative: false }, text).title, 'This activity needs no check');
});

test('every callout fact label resolves to its own lang value, and the iterative callout keeps its icons', () => {
  const modes = [
    ['crafting', 'simple', ''],
    ['crafting', 'routedByIngredients', ''],
    ['crafting', 'routedByCheck', ''],
    ['crafting', 'progressive', ''],
    ['crafting', 'iterative', ''],
    ['crafting', 'alchemy', 'simple'],
    ['crafting', 'alchemy', 'tiered'],
    ['salvage', 'simple', ''],
    ['salvage', 'progressive', ''],
    ['salvage', 'routed', ''],
    ['gathering', 'd100', ''],
    ['gathering', 'progressive', ''],
    ['gathering', 'routed', ''],
  ];
  for (const [activity, mode, alchemyCheckMode] of modes) {
    const described = describeCheckMode({ activity, mode, alchemyCheckMode });
    for (const fact of described.facts) {
      assert.equal(
        lookup(fact.label.key),
        fact.label.fallback,
        `${described.key} ${fact.id} names a label key that reads another word`
      );
    }
  }
  const iterative = describeCheckMode({ activity: 'crafting', mode: 'iterative' });
  assert.equal(iterative.icon, 'fas fa-arrows-rotate');
  assert.deepEqual(
    iterative.facts.map((fact) => [fact.id, fact.icon]),
    [
      ['check', 'fas fa-dice-d20'],
      ['outcomes', 'fas fa-code-branch'],
      ['difficulty', 'fas fa-gauge-high'],
    ]
  );
});

test('the activity glyphs the rail and the Validation groups share', () => {
  assert.deepEqual(
    { ...ACTIVITY_ICONS },
    { crafting: 'fas fa-hammer', salvage: 'fas fa-recycle', gathering: 'fas fa-seedling' }
  );
});
