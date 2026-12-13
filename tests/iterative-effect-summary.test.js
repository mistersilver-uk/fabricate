/**
 * The Crafting Action editor's effect summary: a collapsed effect names its conditions,
 * joined by "and" under All and "or" under Any, and the Recipe Preview, which gives no outcome
 * lookup, keeps the counted form.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { effectSummary } from '../src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js';
import {
  createDryRun,
  dryRunTerms,
  startDryRunStep,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCards } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCardModel.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { action, effect, IDRIN, system } from './helpers/iterativePreviewWorld.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';
import { shippedString } from './helpers/manager/managerLocalization.js';

const text = (key, fallback) => {
  const shipped = shippedString(key);
  return shipped === key ? fallback : shipped;
};
const SLOTTED = createKeyedI18n({ fillSlots: true });
const slotted = (key, data) => (data ? SLOTTED.format(key, data) : SLOTTED.localize(key));
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const SUMMARY = 'FABRICATE.Admin.Manager.Iterative';
/** The counted summary: the add line, then how many conditions hold. */
const counted = (count, amount = '2') =>
  `${rendered(`${SUMMARY}.EffectSummaryAdd`, { counter: 'Heat', amount })} · ${
    count === 1 ? rendered(`${SUMMARY}.WhenOne`) : rendered(`${SUMMARY}.WhenMany`, { count })
  }`;
const NAMES = { fail: 'Failure', ok: 'Success', great: 'Great Success' };
const names = (extra = {}) => ({
  counterLabel: 'Heat',
  statusLabel: '',
  outcomeName: (id) => NAMES[id],
  ruleLabels: { counter: (id) => ({ heat: 'Heat' })[id] },
  ...extra,
});
const summaryOf = (when, extra = {}) =>
  effectSummary(
    { op: 'add', amount: '2', target: { counterId: 'heat' }, when },
    names(extra),
    text
  );
const HEAT_RULE = { source: 'counter', counterId: 'heat', op: '>=', value: 3 };

describe('an effect summary naming its conditions', () => {
  test('reads "every session" with no condition', () => {
    assert.equal(summaryOf({ combine: 'all' }), 'Increment Heat by 2 · every session');
    assert.equal(summaryOf(undefined), 'Increment Heat by 2 · every session');
  });

  test('names one condition of each kind', () => {
    assert.equal(summaryOf({ checkOutcomeIds: ['fail'] }), 'Increment Heat by 2 · when Failure');
    assert.equal(summaryOf({ success: true }), 'Increment Heat by 2 · when Succeeded');
    assert.equal(summaryOf({ success: false }), 'Increment Heat by 2 · when Failed');
    assert.equal(
      summaryOf({ value: { op: '>=', value: 4 } }),
      'Increment Heat by 2 · when Check total ≥ 4'
    );
    assert.equal(summaryOf({ rules: [HEAT_RULE] }), 'Increment Heat by 2 · when Heat ≥ 3');
  });

  test('joins an outcome condition’s tiers by "or" and different conditions by "and" under All', () => {
    assert.equal(
      summaryOf({
        combine: 'all',
        checkOutcomeIds: ['ok', 'great'],
        success: true,
        rules: [HEAT_RULE],
      }),
      'Increment Heat by 2 · when Success or Great Success and Succeeded and Heat ≥ 3'
    );
  });

  test('joins the conditions by "or" under Any, the tiers still by "or"', () => {
    assert.equal(
      summaryOf({ combine: 'any', checkOutcomeIds: ['fail', 'ok'], success: false }),
      'Increment Heat by 2 · when Failure or Success or Failed'
    );
    assert.equal(
      summaryOf({ combine: 'any', success: true, rules: [HEAT_RULE] }),
      'Increment Heat by 2 · when Succeeded or Heat ≥ 3'
    );
  });

  test('never renders "undefined" for an outcome id the check lacks', () => {
    const summary = summaryOf({ checkOutcomeIds: ['gone'] }, { outcomeName: () => undefined });
    assert.equal(summary, 'Increment Heat by 2 · when gone');
    assert.ok(!summary.includes('undefined'));
  });

  test('keeps the counted form with no outcome lookup', () => {
    const plain = (when) =>
      effectSummary(
        { op: 'add', amount: '2', target: {}, when },
        { counterLabel: 'Heat' },
        slotted
      );
    assert.equal(plain({ success: true }), counted(1));
    assert.equal(plain({ success: true, checkOutcomeIds: ['ok'] }), counted(2));
  });

  test('reads each check-value comparison through its own symbol', () => {
    const glyphs = { '<=': '≤', '>': '>', '<': '<', '=': '=' };
    for (const [op, glyph] of Object.entries(glyphs)) {
      assert.equal(
        summaryOf({ value: { op, value: 4 } }),
        `Increment Heat by 2 · when Check total ${glyph} 4`,
        op
      );
    }
  });

  test('keeps the counted form when a rule names nothing it can read', () => {
    const unknown = { source: 'counter', counterId: 'nope', op: '>=', value: 3 };
    const summary = effectSummary(
      {
        op: 'add',
        amount: '2',
        target: { counterId: 'heat' },
        when: { rules: [unknown], success: true },
      },
      names(),
      slotted
    );
    assert.equal(summary, counted(2));
  });

  test('joins several workpiece rules as sentences under Any', () => {
    const below = { source: 'counter', counterId: 'heat', op: '<', value: 1 };
    assert.equal(
      summaryOf({ combine: 'any', rules: [HEAT_RULE, below] }),
      'Increment Heat by 2 · when Heat ≥ 3 or Heat < 1'
    );
  });
});

describe('the Recipe Preview’s effect line (previewCardModel)', () => {
  test('keeps the counted form for a refused action’s effects', () => {
    const lib = forgeLibrary();
    const gated = action('gated', {
      check: 'roll',
      availability: { combine: 'all', rules: [atLeast('heat', 99)] },
      effects: [
        effect('gatedfx', 'heat', '1', { combine: 'all', success: true, checkOutcomeIds: ['hit'] }),
      ],
    });
    lib.actions = [...lib.actions.filter((entry) => entry.check !== 'roll'), gated];
    const sys = system(lib, structuredClone(ROUTED_CHECK));
    const terms = dryRunTerms(forgeRecipe({ steps: 1 }).toJSON(), sys);
    const planOf = (pressed) =>
      previewCheckPlan({
        terms,
        system: sys,
        actor: IDRIN,
        action: terms.iterative.actions.find((entry) => entry.id === pressed?.id),
      });
    const { state } = startDryRunStep(
      createDryRun({ terms, actor: IDRIN, seed: 1, Twister: null })
    );
    const preview = previewCards({
      state,
      stepTerms: buildStepTerms(terms.iterative, terms.recipe),
      actor: IDRIN,
      labels: { counter: (id) => ({ heat: 'Heat' })[id] ?? null, action: (id) => id },
      counterLabels: new Map(),
      plan: planOf(null),
      planFor: planOf,
      names: new Map(),
      terms,
      localize: slotted,
    });
    const detail = preview.cards.find((entry) => entry.actionId === 'gated').effect.detail;
    const outcome = (name, changes) =>
      rendered(`${PREVIEW}.EffectOutcome`, { outcome: name, changes });
    assert.equal(
      detail,
      `${outcome('Miss', rendered(`${PREVIEW}.NoChange`))}\n${outcome('Hit', counted(2, '1'))}`,
      'the Preview never names the conditions'
    );
  });
});
