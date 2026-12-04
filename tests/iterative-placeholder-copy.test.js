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

import { forgeLibrary, forgeRecipe } from './helpers/iterativeCommandWorld.js';
import { shippedString } from './helpers/manager/managerLocalization.js';
import { pf2eCharacter, TRAINED } from './helpers/pf2eRollData.js';

const NEEDS = 'FABRICATE.App.Journal.Iterative.Card.Needs';
const UNAVAILABLE = 'FABRICATE.App.Journal.Iterative.Refusal.ActionUnavailable';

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
