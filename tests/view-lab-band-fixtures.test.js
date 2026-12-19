/**
 * The lab recipes the Choose one band cases walk, derived statically over the stock the player app
 * pools: every character's stacks, as the lab's `lastComponentSources` seeds them. Each recipe must
 * reach the rail its case names, a band or a choice slot, before View Lab ever renders it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { deps } from './helpers/choiceBandFixtures.js';
import { installKeyedI18n } from './helpers/localizedCopy.js';

Object.assign(globalThis, {
  foundry: { utils: { randomID: () => crypto.randomUUID(), getProperty: () => undefined } },
  game: { user: { isGM: true }, fabricate: null },
});

const { buildLabContent } = await import('./view-lab/world/labContent.js');
const { buildLabActors } = await import('./view-lab/world/labActors.js');
const { IngredientSet } = await import('../src/models/IngredientSet.js');
const { buildIngredientChoices, buildIngredientStates } =
  await import('../src/systems/recipeDisplayStates.js');
const { choiceBandFrames } = await import('../src/ui/presenters/choiceBandFrames.js');
const { buildRequirementSlots } = await import('../src/ui/svelte/util/requirementSlots.js');

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n();
});
after(() => restoreI18n?.());

const content = buildLabContent();
const componentIdOf = new Map(
  content.components.map((component) => [component.originItemUuid, component.id])
);
/** Every character's stacks, tagged with the component each one is. */
const POOLED = buildLabActors(content).flatMap((actor) =>
  actor.type === 'character'
    ? actor.items.map((item) => ({ ...item, componentId: componentIdOf.get(item.uuid) ?? null }))
    : []
);

const matches = (option, item) =>
  option?.match?.type === 'component' && option.match.componentId === item.componentId;

/** The rail's slots and choices for a lab recipe's first set, over the pooled stock. */
function rail(recipeId) {
  const recipe = content.recipes.find((entry) => entry.id === recipeId);
  const ingredientSet = IngredientSet.fromJSON(recipe.ingredientSets[0]);
  const resolve = (optionOverrides) =>
    ingredientSet.resolveIngredientSelection(POOLED, matches, { optionOverrides });
  const selection = resolve({});
  const choices = buildIngredientChoices(
    null,
    deps,
    ingredientSet,
    selection,
    POOLED,
    {},
    {
      probe: (groupId, override) => resolve({ [groupId]: override }),
    }
  );
  const states = buildIngredientStates(null, deps, ingredientSet, selection, POOLED).map(
    (state) => ({ ...state, hasChoice: choices.some((choice) => choice.groupId === state.groupId) })
  );
  const craftability = { ingredientStates: states, ingredientChoices: choices };
  const slots = new Map(buildRequirementSlots(craftability).map((slot) => [slot.groupId, slot]));
  const band = (groupId) =>
    choiceBandFrames(choices.find((choice) => choice.groupId === groupId && choice.band));
  return { slots, band };
}

describe('the lab recipes a band case walks', () => {
  it('opens the claimed recipe on a fixed row above two bands, its All-of short through it', () => {
    const { slots, band } = rail('sm-r-allof-claimed');
    const head = slots.get('sm-set-allof-claimed-g1');
    assert.deepEqual([head.kind, head.band, head.state], ['fixed', false, 'met']);
    const grip = band('sm-set-allof-claimed-g2');
    assert.equal(grip.chosenId, '1', 'the solver takes the coal');
    assert.equal(grip.frames[0].short, true, 'the All-of reads short through the claim above');
    assert.equal(band('sm-set-allof-claimed-g3').chosenId, '0');
  });

  it('keeps the Tidebound choice group a choice slot with a chooser, never a band', () => {
    const { slots } = rail('sm-r-tidebound');
    const choice = slots.get('sm-set-tidebound-g2');
    assert.deepEqual([choice.kind, choice.band], ['choice', false]);
    assert.ok(choice.slotId, 'the slot opens a chooser');
  });
});
