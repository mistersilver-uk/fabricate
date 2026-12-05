/**
 * The Recipe Preview card's effect words (issue 3211): a refused card states its effects in the
 * card's own delta form when they are plain, and a card that applies a status states it.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { interpolate } from '../src/ui/svelte/apps/manager/checks/checksCopy.js';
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
import { shippedString } from './helpers/manager/managerLocalization.js';

const statusEffect = (id, op, amount) => ({
  id,
  when: { combine: 'all', rules: [] },
  target: { kind: 'status', statusId: 'roaring' },
  op,
  amount,
});

/** The card of `gated`, an action `refused` while heat is below 99, or open when not. */
function cardOf(effects, { refused }) {
  const lib = forgeLibrary();
  lib.statuses = [{ id: 'roaring', label: 'Roaring forge', maxStacks: 1 }];
  const gated = action('gated', {
    check: 'none',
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
    localize: (key, data) => interpolate(shippedString(key), data),
  });
  return preview.cards.find((entry) => entry.actionId === 'gated');
}

describe('the Recipe Preview card’s effect words', () => {
  test('a refused card states plain numeric effects as deltas', () => {
    const card = cardOf(
      [effect('up', 'heat', '8'), effect('down', 'heat', '3', { combine: 'all' }, 'subtract')],
      { refused: true }
    );
    assert.equal(card.effect.detail, 'Heat +8, Heat −3');
  });

  test('a refused card keeps the full summary for a formula or a condition', () => {
    const card = cardOf(
      [
        effect('roll', 'heat', '1d4'),
        effect('when', 'heat', '2', { combine: 'all', success: true }),
      ],
      { refused: true }
    );
    assert.match(card.effect.detail, /Increment Heat by 1d4 · every session/);
    assert.match(card.effect.detail, /Increment Heat by 2 · when 1 condition holds/);
  });

  test('an open card states the status it applies, beside the counter deltas', () => {
    const card = cardOf([effect('up', 'heat', '2'), statusEffect('burn', 'apply', '2')], {
      refused: false,
    });
    assert.equal(card.effect.detail, 'Heat +2, Apply Roaring forge for 2 sessions');
  });

  test('an open card states an indefinite status as until removed', () => {
    const card = cardOf([statusEffect('burn', 'apply', '')], { refused: false });
    assert.equal(card.effect.detail, 'Apply Roaring forge until removed');
  });
});
