/**
 * Character Prerequisites on iterative Crafting Actions (#3018 D-2, action half): an action is
 * refused `prerequisite-unmet` with nothing spent, judged against the character's live roll data
 * (a pf2e-shaped `actor.`-rooted path resolves only there) and the definitions in the run's terms,
 * an id they lack failing closed; the cards and the Preview agree, and nothing warns.
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import { buildAttemptLibrary } from '../src/systems/iterative/attemptLibrary.js';
import {
  ITERATIVE_STEP_STATE_VERSION,
  preflightAttempt,
} from '../src/systems/iterative/preflightAttempt.js';
import { cardViews } from '../src/ui/presenters/iterative/iterativeCards.js';
import { cloneRollData } from '../src/ui/svelte/apps/manager/checks/checkPreview.js';
import {
  createDryRun,
  dryRunTerms,
  startDryRunStep,
  takeDryRunAction,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import { previewCards } from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCardModel.js';

import { deepFreeze } from './helpers/iterativeAttemptFixtures.js';
import { forgeLibrary, forgeRecipe } from './helpers/iterativeCommandWorld.js';
import { pf2eCharacter, TRAINED } from './helpers/pf2eRollData.js';

/** The forge with `stoke` needing `ids`, and the system's legacy prerequisite copy `definitions`. */
function forgeTerms({ ids = ['trained'], definitions = [TRAINED] } = {}) {
  const library = forgeLibrary();
  library.actions[0].prerequisiteIds = ids;
  const system = {
    id: 'forge',
    resolutionMode: 'iterative',
    characterPrerequisites: structuredClone(definitions),
    iterative: library,
  };
  return deepFreeze(dryRunTerms(forgeRecipe({ steps: 1 }).toJSON(), system));
}

const started = (actor, options = {}) =>
  startDryRunStep(createDryRun({ terms: forgeTerms(options), actor, seed: 1, Twister: null }));

function stokeAs(actor, options = {}) {
  const dryRun = started(actor, options);
  return { dryRun, after: takeDryRunAction(dryRun, 'stoke') };
}

const LABELS = Object.freeze({ counter: (id) => id, action: (id) => id });
const localize = (key, data) => `${key}${data ? JSON.stringify(data) : ''}`;

describe('the terms snapshot', () => {
  it('holds the definitions of the prerequisites its actions name', () => {
    assert.deepEqual(forgeTerms().iterative.prerequisites, [TRAINED]);
  });
});

describe('judged against live roll data', () => {
  it('passes a pf2e actor.-rooted path against live getRollData, which a clone fails', () => {
    const terms = forgeTerms();
    const library = buildAttemptLibrary(terms.iterative, terms.recipe);
    const { state } = started(pf2eCharacter(2));
    const action = library.actions[0];
    const actor = pf2eCharacter(2);
    const rollData = cloneRollData(actor);
    const live = preflightAttempt({
      state,
      action,
      library,
      rollData,
      prerequisiteRollData: actor.getRollData(),
    });
    assert.equal(live.ok, true, JSON.stringify(live));
    const clone = preflightAttempt({ state, action, library, rollData });
    assert.equal(clone.reason, 'prerequisite-unmet', 'positive control: the clone loses the path');
  });

  it('lets the Preview take a met gated action, judging the live data, not its copy', () => {
    const { after } = stokeAs(pf2eCharacter(2));
    assert.equal(after.last.refusal, undefined, JSON.stringify(after.last));
    assert.equal(after.state.attemptCount, 1);
  });

  it('refuses an unmet one with nothing spent, naming the action and the failing id', () => {
    const { dryRun, after } = stokeAs(pf2eCharacter(0));
    assert.deepEqual(after.last.refusal, {
      success: false,
      reason: 'prerequisite-unmet',
      detail: { actionId: 'stoke', prerequisiteIds: ['trained'] },
    });
    assert.deepEqual(after.state, dryRun.state);
  });

  it('fails closed on an id the terms do not resolve, met ones aside', () => {
    const { after } = stokeAs(pf2eCharacter(2), { ids: ['trained', 'gone'] });
    assert.deepEqual(after.last.refusal.detail, { actionId: 'stoke', prerequisiteIds: ['gone'] });
  });

  it('fails closed when the terms hold no prerequisites at all', () => {
    const { after } = stokeAs(pf2eCharacter(2), { definitions: [] });
    assert.equal(after.last.refusal.reason, 'prerequisite-unmet');
  });
});

describe('the cards', () => {
  const cardsFor = (actor, { rollData, prerequisiteRollData, ...options } = {}) => {
    const { state, terms } = started(actor, options);
    return cardViews({
      state,
      library: buildAttemptLibrary(terms.iterative, terms.recipe),
      rollData,
      prerequisiteRollData,
      labels: LABELS,
      localize,
      takeAction: true,
    });
  };

  it('disables an unmet gated card for prerequisite-unmet, keeping its cost chips', () => {
    const actor = pf2eCharacter(0);
    const stoke = cardsFor(actor, { rollData: actor.getRollData() }).find(
      (card) => card.actionId === 'stoke'
    );
    assert.equal(stoke.enabled, false);
    assert.equal(stoke.reason, 'prerequisite-unmet');
    assert.deepEqual(
      stoke.costs.map((chip) => [chip.costId, chip.counterId]),
      [['burn', 'fuel']]
    );
    assert.equal(stoke.noCost, false);
  });

  it('enables a met gated card from a roll-data copy given the live data too', () => {
    const actor = pf2eCharacter(2);
    const cards = cardsFor(actor, {
      rollData: cloneRollData(actor),
      prerequisiteRollData: actor.getRollData(),
    });
    assert.equal(cards.find((card) => card.actionId === 'stoke').enabled, true);
  });

  it('enables the met gated card in the Preview, which reads its actor live', () => {
    const actor = pf2eCharacter(2);
    const { state, terms } = started(actor);
    const { cards } = previewCards({
      state,
      library: buildAttemptLibrary(terms.iterative, terms.recipe),
      actor,
      labels: LABELS,
      counterLabels: new Map(),
      plan: null,
      planFor: () => null,
      names: new Map(),
      localize,
    });
    const stoke = cards.find((card) => card.actionId === 'stoke');
    assert.equal(stoke.card.enabled, true, stoke.note);
  });

  it('gives a version-unsupported setup card its setupDetail, with the note setup', () => {
    const { state, terms } = started(pf2eCharacter(2));
    const stale = { ...state, version: ITERATIVE_STEP_STATE_VERSION + 1 };
    const cards = cardViews(
      {
        state: stale,
        library: buildAttemptLibrary(terms.iterative, terms.recipe),
        labels: LABELS,
        localize,
        takeAction: true,
      },
      { setupDetail: true }
    );
    const stoke = cards.find((card) => card.actionId === 'stoke');
    assert.equal(stoke.note, 'setup');
    assert.equal(stoke.reason, 'version-unsupported');
    assert.ok('setupDetail' in stoke, 'the Preview reads the setup detail of a setup card');
  });

  it('warns nothing while rendering a card whose prerequisite path does not resolve', () => {
    const warn = mock.method(console, 'warn', () => {});
    try {
      const missing = { ...TRAINED, path: 'actor.system.nothing.here' };
      const actor = pf2eCharacter(2);
      const cards = cardsFor(actor, { rollData: actor.getRollData(), definitions: [missing] });
      assert.equal(cards.find((card) => card.actionId === 'stoke').reason, 'prerequisite-unmet');
      assert.equal(warn.mock.callCount(), 0);
    } finally {
      warn.mock.restore();
    }
  });
});
