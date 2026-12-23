/** Checks › Crafting for an iterative system reads its tier usage, landing, section ids, copy, callout and per-session readout. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { afterEach, beforeEach } from 'node:test';

import { iterativeLandingUnknown } from '../src/systems/iterative/checkLanding.js';
import { evaluateIterativeReadiness } from '../src/systems/iterative/iterativeReadiness.js';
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
import { ITERATIVE_ISSUE_KEYS } from '../src/ui/svelte/apps/manager/iterative/iterativeFaultCopy.js';

import { createKeyedI18n, installKeyedI18n, rendered } from './helpers/localizedCopy.js';

const IT = 'FABRICATE.Admin.Manager.Checks.Iterative';
const KEYED_TEXT = createKeyedI18n({ fillSlots: true });
/** The Studio's `text` over the slot-filling keyed stand-in. */
const keyedText = (key) => KEYED_TEXT.localize(key);

let restoreCopy;
beforeEach(() => {
  restoreCopy = installKeyedI18n({ fillSlots: true });
});
afterEach(() => restoreCopy());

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
  assert.equal(tierUsageText(unused), rendered(`${IT}.NotUsed`));
});

/** The language's own "a, b and c" as `formatList` asks for it: one list token. */
const andList = (items) =>
  KEYED_TEXT.getListFormatter({ style: 'long', type: 'conjunction' }).format(items);
const usedBy = (...items) => rendered(`${IT}.UsedBy`, { list: andList(items) });
const overrides = (count) =>
  rendered(`${IT}.${count === 1 ? 'UsageOverrideOne' : 'UsageOverrideOther'}`, { count });
const tiers = (count) =>
  rendered(`${IT}.${count === 1 ? 'UsageCheckTierOne' : 'UsageCheckTierOther'}`, { count });

test('the usage sentence reads each of one and many, in every pairing, as one list', () => {
  const text = (actions, overrideCount, checkTiers) =>
    tierUsageText({ actions, overrides: overrideCount, checkTiers });
  assert.equal(text(['A'], 0, 0), usedBy('A'));
  assert.equal(text(['A', 'B'], 0, 0), usedBy('A', 'B'));
  assert.equal(text([], 1, 0), usedBy(overrides(1)));
  assert.equal(text([], 0, 2), usedBy(tiers(2)));
  assert.equal(text(['A'], 2, 0), usedBy('A', overrides(2)));
  assert.equal(text([], 1, 3), usedBy(overrides(1), tiers(3)));
  assert.equal(text(['A', 'B'], 0, 1), usedBy('A', 'B', tiers(1)));
  assert.equal(text(['A', 'B'], 1, 2), usedBy('A', 'B', overrides(1), tiers(2)));
});

test('every override fragment is a noun phrase, so each composition reads as a list item', () => {
  const text = (actions, overrideCount, checkTiers) =>
    tierUsageText({ actions, overrides: overrideCount, checkTiers });
  assert.equal(text([], 2, 0), usedBy(overrides(2)));
  assert.equal(text(['Stoke the forge'], 1, 0), usedBy('Stoke the forge', overrides(1)));
  assert.equal(text(['A', 'B'], 2, 1), usedBy('A', 'B', overrides(2), tiers(1)));
  assert.equal(text([], 1, 2), usedBy(overrides(1), tiers(2)));
  assert.equal(text(['A'], 0, 1), usedBy('A', tiers(1)));
});

test('the usage list is the language’s own, never a hand join', () => {
  const asked = [];
  // A world language: this test supplies the list formatter the module reads.
  Object.assign(globalThis.game.i18n, {
    getListFormatter: (options) => {
      asked.push(options);
      return { format: (items) => items.join(' ~AND~ ') };
    },
  });
  assert.equal(
    tierUsageText({ actions: ['A', 'B'], overrides: 1, checkTiers: 0 }),
    rendered(`${IT}.UsedBy`, { list: ['A', 'B', overrides(1)].join(' ~AND~ ') })
  );
  assert.deepEqual(asked, [{ style: 'long', type: 'conjunction' }]);
});

test('an action with no label is named by its id', () => {
  const usage = difficultyTierUsage('rough', {
    actions: [{ id: 'anneal', difficulty: { tierId: 'rough' } }],
  });
  assert.deepEqual(usage.actions, ['anneal']);
});

test('the tiers lead names a target, not a DC, on a roll-under check', () => {
  const lead = (routed) => difficultyTierCopy({ routed: { ...ROUTED, ...routed } }).tiers.lead;
  assert.equal(lead({}), rendered(`${IT}.TiersLead`));
  const under = { evaluation: { product: 'sum', direction: 'under', target: { source: 'fixed' } } };
  assert.equal(lead(under), rendered(`${IT}.TiersLeadTarget`));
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
  assert.equal(landing.error, rendered(ITERATIVE_ISSUE_KEYS.iterativeCheckLandingUnknown));
  assert.deepEqual(blocker, {
    title: landing.error,
    detail: rendered(`${IT}.LandingBlockerDetail`, { label: rendered(`${IT}.LandingLabel`) }),
    'data-iterative-check-landing-unknown': '',
  });
});

test('the readout, the roll and the Formula card read per session', () => {
  const { readout, rollLead, tierCopy } = activation({ enabled: true, landingOutcomeId: null });
  assert.deepEqual(readout, {
    iterative: true,
    waitingHint: rendered(`${IT}.WaitingHint`),
  });
  assert.equal(rollLead, rendered(`${IT}.RollLead`));
  assert.equal(tierCopy.formulaLead, rendered(`${IT}.FormulaLead`));
});

test('an iterative readout counts its tier, with no result set, ingredients or failure policy', () => {
  const text = keyedText;
  const plan = {
    kind: 'routed',
    formula: '1d20',
    evaluation: { product: 'sum', direction: 'over', target: { source: 'fixed' } },
    args: { ...ROUTED, triggers: [] },
  };
  const result = (success, outcome) => ({ success, outcome, data: { total: 9 } });
  const read = (input) => buildReadoutModel({ plan, recordNoun: 'action', ...input }, text);
  for (const [success, outcome, detail] of [
    [true, 'Success', rendered(`${IT}.CountsSuccess`)],
    [false, 'Failure', rendered(`${IT}.CountsFailure`)],
    // A result no outcome tier caught is no success, whatever the roll said.
    [true, undefined, rendered(`${IT}.CountsFailure`)],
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
  const simulator = 'FABRICATE.Admin.Manager.Checks.Simulator';
  assert.equal(
    buildReadoutModel({ plan }, text).waitingHint,
    rendered(`${simulator}.WaitingHint`, { record: rendered(`${simulator}.RecordNoun`) })
  );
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
  assert.equal(on.hint, rendered(`${IT}.SwitchOnHint`));
  assert.equal(off.hint, rendered(`${IT}.SwitchOffHint`));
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
  const text = keyedText;
  const noun = rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Action');
  for (const activity of ['crafting', 'salvage', 'gathering']) {
    assert.equal(recordNounFor(activity, text, { iterative: true }), noun);
    assert.equal(
      recordNounPluralFor(activity, text, { iterative: true }),
      rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.ActionPlural')
    );
    assert.notEqual(recordNounFor(activity, text, { iterative: false }), noun);
    assert.notEqual(recordNounFor(activity, text), noun);
  }
  const iterativeOff = offCopyFor({ iterative: true }, text);
  assert.equal(iterativeOff.title, rendered(`${IT}.OffPaneTitle`));
  assert.equal(iterativeOff.hint, rendered(`${IT}.OffPaneHint`));
  const sharedTitle = rendered('FABRICATE.Admin.Manager.Checks.Off.Title');
  assert.equal(offCopyFor({}, text).title, sharedTitle);
  assert.equal(offCopyFor({ iterative: false }, text).title, sharedTitle);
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
