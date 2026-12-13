/**
 * The Recipe Preview card's effect words: a refused card states its effects in the
 * card's own delta form when they are plain, and a card that applies a status states it.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { statusChangeLine } from '../src/ui/svelte/apps/manager/iterative/iterativeEffectCopy.js';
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

const SLOTTED = createKeyedI18n({ fillSlots: true });
const slotted = (key, data) => (data ? SLOTTED.format(key, data) : SLOTTED.localize(key));

const EFFECT = 'FABRICATE.Admin.Manager.Iterative';
const CHIP = 'FABRICATE.App.Journal.Iterative.Chip';
const chip = (op, amount) => rendered(`${CHIP}.${op}`, { counter: 'Heat', amount });
const status = (key, data = {}) =>
  rendered(`${EFFECT}.${key}`, { status: 'Roaring forge', ...data });
const applyFor = status('EffectSummaryApplyFor', { amount: '2' });
const applyUntil = status('EffectSummaryApplyUntil');
const comma = (first, next) =>
  rendered('FABRICATE.App.Journal.Iterative.List.Comma', { first, next });
const every = rendered(`${EFFECT}.WhenEvery`);

const statusEffect = (id, op, amount) => ({
  id,
  when: { combine: 'all', rules: [] },
  target: { kind: 'status', statusId: 'roaring' },
  op,
  amount,
});

/** The card of `gated`, an action `refused` while heat is below 99, or open when not. */
function cardOf(effects, { refused, check = 'none' }) {
  const lib = forgeLibrary();
  lib.statuses = [{ id: 'roaring', label: 'Roaring forge', maxStacks: 1 }];
  const gated = action('gated', {
    check,
    availability: refused
      ? { combine: 'all', rules: [atLeast('heat', 99)] }
      : { combine: 'all', rules: [] },
    effects,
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
  const { state } = startDryRunStep(createDryRun({ terms, actor: IDRIN, seed: 1, Twister: null }));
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
  return preview.cards.find((entry) => entry.actionId === 'gated');
}

describe('the Recipe Preview card’s effect words', () => {
  test('a refused card states plain numeric effects as deltas', () => {
    const card = cardOf(
      [effect('up', 'heat', '8'), effect('down', 'heat', '3', { combine: 'all' }, 'subtract')],
      { refused: true }
    );
    assert.equal(card.effect.detail, comma(chip('Add', '8'), chip('Subtract', '3')));
  });

  test('a refused card keeps the full summary for a formula or a condition', () => {
    const card = cardOf(
      [
        effect('roll', 'heat', '1d4'),
        effect('when', 'heat', '2', { combine: 'all', success: true }),
      ],
      { refused: true }
    );
    const add = (amount) => rendered(`${EFFECT}.EffectSummaryAdd`, { counter: 'Heat', amount });
    const when = rendered(`${EFFECT}.WhenOne`);
    assert.equal(card.effect.detail, comma(`${add('1d4')} · ${every}`, `${add('2')} · ${when}`));
  });

  test('an open card states the status it applies, beside the counter deltas', () => {
    const card = cardOf([effect('up', 'heat', '2'), statusEffect('burn', 'apply', '2')], {
      refused: false,
    });
    assert.equal(card.effect.detail, comma(chip('Add', '2'), applyFor));
  });

  test('an open card states an indefinite status as until removed', () => {
    const card = cardOf([statusEffect('burn', 'apply', '')], { refused: false });
    assert.equal(card.effect.detail, applyUntil);
  });

  test('a refused card states a numeric set effect in the set wording', () => {
    const card = cardOf([effect('fix', 'heat', '5', { combine: 'all' }, 'set')], {
      refused: true,
    });
    assert.equal(card.effect.detail, chip('Set', '5'));
  });

  test('a refused card summarises a status effect and reads no status change', () => {
    const card = cardOf([statusEffect('burn', 'apply', '2')], { refused: true });
    assert.equal(card.effect.detail, `${applyFor} · ${every}`);
  });

  test('an open card states a removed status', () => {
    const card = cardOf([statusEffect('burn', 'apply', ''), statusEffect('douse', 'remove', '')], {
      refused: false,
    });
    assert.equal(card.effect.detail, comma(applyUntil, status('EffectSummaryRemove')));
  });

  test('keeps a status beside a varying counter instead of collapsing to the key', () => {
    const hit = { combine: 'all', success: true };
    const card = cardOf([effect('up', 'heat', '5', hit), statusEffect('burn', 'apply', '2')], {
      refused: false,
      check: 'roll',
    });
    const outcome = (name, changes) =>
      rendered('FABRICATE.Admin.Manager.Recipe.Iterative.Preview.EffectOutcome', {
        outcome: name,
        changes,
      });
    assert.equal(
      card.effect.line,
      `${outcome('Miss', applyFor)} · ${outcome('Hit', comma(chip('Add', '5'), applyFor))}`
    );
  });
});

describe('a status change row in words', () => {
  const text = (_key, fallback) => fallback;
  test('reads a removal and skips a row that only ended', () => {
    assert.equal(
      statusChangeLine({ change: 'removed', statusId: 'roaring' }, 'Roaring forge', text),
      'Remove Roaring forge'
    );
    assert.equal(
      statusChangeLine({ change: 'ended', statusId: 'roaring' }, 'Roaring forge', text),
      ''
    );
  });
});
