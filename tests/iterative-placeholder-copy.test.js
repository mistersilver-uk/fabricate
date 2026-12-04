/**
 * The re-parameterised iterative copy (#3161 PR-4): each call site passes exactly the
 * placeholders `lang/en.json` names, and the shipped text reads as it did before the rename.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { cardViews } from '../src/ui/presenters/iterative/iterativeCards.js';
import { iterativeRefusalCopy } from '../src/ui/presenters/iterative/iterativeRefusalCopy.js';
import {
  createDryRun,
  dryRunTerms,
  startDryRunStep,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCards } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCardModel.js';
import { previewCheckPlan } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCheck.js';

import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';
import { action, effect, IDRIN, system } from './helpers/iterativePreviewWorld.js';
import { shippedString } from './helpers/manager/managerLocalization.js';
import { pf2eCharacter, TRAINED } from './helpers/pf2eRollData.js';

const NEEDS = 'FABRICATE.App.Journal.Iterative.Card.Needs';
const UNAVAILABLE = 'FABRICATE.App.Journal.Iterative.Refusal.ActionUnavailable';
const PREVIEW = 'FABRICATE.Admin.Manager.Recipe.Iterative.Preview';
const EFFECT = `${PREVIEW}.EffectOutcome`;
const TAKE_AT = `${PREVIEW}.TakeAt`;
const TAKE_AT_BUSY = `${PREVIEW}.TakeAtBusy`;
const FX_KEY = `${PREVIEW}.FxKey`;

const sorted = (names) => names.toSorted((a, b) => a.localeCompare(b));
const placeholders = (key) =>
  sorted([...shippedString(key).matchAll(/\{(\w+)\}/g)].map(([, name]) => name));
const format = (template, data = {}) =>
  template.replaceAll(/\{(\w+)\}/g, (whole, name) => (name in data ? String(data[name]) : whole));

/** A localizer over `en.json` that records each `(key, data)` it is asked for. */
function recordingLocalize() {
  const calls = [];
  const localize = (key, data) => {
    calls.push([key, data]);
    return format(shippedString(key), data);
  };
  return { calls, localize };
}

/** Each recorded call of `key` passes exactly its `en.json` placeholders. */
function assertPlaceholders(calls, key) {
  const asked = calls.filter(([called]) => called === key);
  assert.ok(asked.length > 0, `${key} is asked for`);
  for (const [, data] of asked)
    assert.deepEqual(sorted(Object.keys(data ?? {})), placeholders(key));
}

/** The forge with `hammer` gated on Heat 3 or more and `stoke` on the Trained prerequisite. */
function forgeCards(localize) {
  const library = forgeLibrary();
  const [stoke, hammer] = library.actions;
  stoke.prerequisiteIds = ['trained'];
  hammer.availability = {
    combine: 'all',
    rules: [{ source: 'counter', counterId: 'heat', op: '>=', value: 3 }],
  };
  const system = {
    id: 'forge',
    resolutionMode: 'iterative',
    characterPrerequisites: [structuredClone(TRAINED)],
    iterative: library,
  };
  const terms = dryRunTerms(forgeRecipe({ steps: 1 }).toJSON(), system);
  const actor = pf2eCharacter(0);
  const { state } = startDryRunStep(createDryRun({ terms, actor, seed: 1, Twister: null }));
  const labels = {
    counter: (id) => ({ heat: 'Heat', fuel: 'Fuel' })[id] ?? null,
    action: (id) => id,
  };
  const cards = cardViews({
    state,
    stepTerms: buildStepTerms(terms.iterative, terms.recipe),
    rollData: actor.getRollData(),
    labels,
    localize,
    takeAction: true,
  });
  return Object.fromEntries(cards.map((card) => [card.actionId, card]));
}

describe('an unavailable card and its refusal (#3161 PR-4)', () => {
  test('Card.Needs takes {needs}, for an unmet availability rule and a prerequisite alike', () => {
    const { calls, localize } = recordingLocalize();
    const cards = forgeCards(localize);
    assertPlaceholders(calls, NEEDS);
    assert.deepEqual(placeholders(NEEDS), ['needs']);
    assert.equal(cards.hammer.availability, 'Heat ≥ 3');
    assert.equal(cards.hammer.noteText, 'Needs Heat ≥ 3');
    assert.equal(cards.stoke.noteText, `Needs ${TRAINED.name}`);
  });

  test('Refusal.ActionUnavailable takes {needs} from the card’s availability', () => {
    const { calls, localize } = recordingLocalize();
    const sentence = iterativeRefusalCopy(
      { success: false, reason: 'action-unavailable', detail: { actionId: 'hammer' } },
      { card: { availability: 'Heat ≥ 3' }, localize, generic: 'generic' }
    );
    assertPlaceholders(calls, UNAVAILABLE);
    assert.deepEqual(placeholders(UNAVAILABLE), ['needs']);
    assert.ok(sentence.startsWith('Needs Heat ≥ 3. '), sentence);
  });
});

/** A count check needing 2 successes: Great at the need, Pass one under and Short two under. */
const COUNTED = () => ({
  ...structuredClone(ROUTED_CHECK),
  type: 'relative',
  dc: 10,
  thresholdMode: 'meet',
  evaluation: { product: 'count', pool: { die: 10, base: '6', threshold: '8', required: 2 } },
  relativeOutcomes: [
    { id: 'great', name: 'Great', success: true, dc: 0 },
    { id: 'pass', name: 'Pass', success: true, dc: -1 },
    { id: 'short', name: 'Short', success: false, dc: -2 },
  ],
  tiers: [],
});

/** The Preview cards of a one-step forge whose rolling actions are `rolling`, under `localize`. */
function previewOf(rolling, localize) {
  const lib = forgeLibrary();
  lib.actions = [...lib.actions.filter((entry) => entry.check !== 'roll'), ...rolling];
  const sys = system(lib, COUNTED());
  const terms = dryRunTerms(forgeRecipe({ steps: 1 }).toJSON(), sys);
  const planOf = (pressed) =>
    previewCheckPlan({
      terms,
      system: sys,
      actor: IDRIN,
      action: terms.iterative.actions.find((entry) => entry.id === pressed?.id),
    });
  const { state } = startDryRunStep(createDryRun({ terms, actor: IDRIN, seed: 1, Twister: null }));
  return previewCards({
    state,
    stepTerms: buildStepTerms(terms.iterative, terms.recipe),
    actor: IDRIN,
    labels: { counter: (id) => ({ heat: 'Heat', fuel: 'Fuel' })[id] ?? null, action: (id) => id },
    counterLabels: new Map(),
    plan: planOf(null),
    planFor: planOf,
    names: new Map(),
    terms,
    localize,
  });
}

const rolling = (id, extra = {}) =>
  action(id, {
    check: 'roll',
    effects: [effect(`${id}fx`, 'heat', '1', { combine: 'all', success: true })],
    ...extra,
  });
const cardOf = (preview, id) => preview.cards.find((entry) => entry.actionId === id);

describe('the Preview’s outcome copy (#3161 PR-4)', () => {
  test('EffectOutcome and FxKey take {outcome} and {outcomes}', () => {
    const { calls, localize } = recordingLocalize();
    const preview = previewOf([rolling('one'), rolling('two')], localize);
    assertPlaceholders(calls, EFFECT);
    assertPlaceholders(calls, FX_KEY);
    assert.deepEqual(placeholders(EFFECT), ['changes', 'outcome']);
    assert.deepEqual(placeholders(FX_KEY), ['outcomes']);
    assert.equal(
      preview.fxKey,
      'Amounts that depend on the roll read Great / Pass / Short. Hover an action for details.'
    );
    assert.equal(
      cardOf(preview, 'one').effect.detail,
      'Great: Heat +1\nPass: Heat +1\nShort: No change'
    );
  });

  test('TakeAt and TakeAtBusy take {action} and {outcome} for a lone choosable outcome', () => {
    const { calls, localize } = recordingLocalize();
    const preview = previewOf([rolling('pin', { difficulty: { successes: 0 } })], localize);
    assertPlaceholders(calls, TAKE_AT);
    assertPlaceholders(calls, TAKE_AT_BUSY);
    assert.deepEqual(placeholders(TAKE_AT), ['action', 'outcome']);
    assert.deepEqual(cardOf(preview, 'pin').ariaLabel.takeAt, {
      ready: 'Take Pin at Great',
      busy: 'Take Pin at Great, working…',
    });
  });
});
