/**
 * Tutorial 12: Routed by ingredients. One ring recipe whose gem picks the ring, crafted both ways
 * as a player, then built by the GM as two ingredient sets that each lead to a result set.
 */
import { WORKSHOP_NOTES } from '../../tests/view-lab/demo/tutorialWorkshop.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, openCraftingSettings, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const DONE = ':text("Craft complete")';
const RUBY = '[aria-labelledby$="-0-title"]';
const SAPPHIRE = '[aria-labelledby$="-1-title"]';
const SET_NAME = '[data-recipe-set-field="name"]';
const ASSIGN = '[data-route-sources-assign]';
const BAND = ['Band', 'Gold Band'];

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'ingredients-decide',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 12',
      text: 'Let ingredients decide the result',
      sub: 'One magic ring, for dragons or for frost giants.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now cut your own gems',
      sub: 'Two ways in, and two rings out.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'One recipe, many results',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    choice: player('A gold band, and a choice of gem.'),
    ruby: player('Set with a ruby, the ring guards against fire.'),
    sapphire: player('Swap in the sapphire, and it guards against cold.'),
    cold: player('Wren is heading for the mountains, so cold it is.'),
    spare: player('There’s still a band and a ruby in the pack.'),
    fire: player('That one’s for the dragon on the way home.'),
    mode: gm(1, 'In Crafting settings, choose Routed by ingredients.'),
    draft: gm(2, 'Start a new recipe for the ring.'),
    set: gm(3, 'An ingredient set is one way to make it.'),
    first: gm(3, 'The first way: a gold band and a ruby.'),
    second: gm(3, 'Add another set, with a sapphire this time.'),
    names: gm(3, 'Name them, so players know what they’re choosing.'),
    result: gm(4, 'Give the fire ring its own result set.'),
    leads: gm(4, 'Assign it to the ruby.'),
    other: gm(4, 'The cold ring gets a set too, assigned to the sapphire.'),
    enable: gm(5, 'Save the ring and switch it on.'),
    more: { kicker: 'All set', text: 'Got an emerald? Add a third way.' },
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'gems', tab: 'crafting' });
    take.say('choice');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(2600);
    take.say('ruby');
    await take.move(RUBY);
    take.hold(2900);
    take.say('sapphire');
    await take.click(SAPPHIRE, { ms: 3000 });
    take.say('cold');
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(DONE, 'the cold ring was not made');
    take.hold(3000);
    take.say('spare');
    await take.click(RUBY, { ms: 1700 });
    await take.click(CRAFT, { ms: 900 });
    take.say('fire');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Fire") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(2900);

    take.card('gm', 2700);
    await take.open({ app: MANAGER, state: 'unset' });
    take.say('mode');
    await openCraftingSettings(take);
    take.frame(REGIONS.widePage);
    await take.click('[data-crafting-resolution-mode-option="routedByIngredients"]', { ms: 1900 });
    take.say('draft');
    take.frame();
    await take.click('#manager-crafting-nav-recipes', { ms: 400 });
    await draftRecipe(take, 'Set a Magic Ring', WORKSHOP_NOTES.RING);
    take.say('set');
    await take.click('#recipe-tab-ingredients', { ms: 2300 });
    take.say('first');
    await addComponent(take, 'ingredient', BAND);
    await addComponent(take, 'ingredient', ['Ruby', 'Ruby'], { ms: 1200 });
    take.say('second');
    await take.click('[data-recipe-add="ingredient-set"]', { ms: 500 });
    await addComponent(take, 'ingredient', BAND, { nth: 1 });
    await addComponent(take, 'ingredient', ['Sapph', 'Sapphire'], { nth: 1, ms: 900 });
    take.say('names');
    await take.type(SET_NAME, 'Ruby', { clear: true, ms: 300 });
    await take.type(`${SET_NAME} >> nth=1`, 'Sapphire', { clear: true, ms: 1100 });
    take.say('result');
    await take.click('#recipe-tab-results', { ms: 700 });
    await take.click('[data-recipe-add="result-set"]', { ms: 600 });
    await addComponent(take, 'result', ['Fire', 'Ring of Fire Resistance'], { ms: 1100 });
    take.say('leads');
    await take.click(ASSIGN, { ms: 700 });
    await take.click('[role="option"]:has-text("Ruby")', { ms: 800 });
    await take.press('Escape', { ms: 1100 });
    take.say('other');
    await take.click('[data-recipe-add="result-set"]', { ms: 500 });
    await addComponent(take, 'result', ['Cold', 'Ring of Cold Resistance'], { nth: 1, ms: 600 });
    await take.click(`${ASSIGN} >> nth=1`, { ms: 600 });
    await take.click('[role="option"]:has-text("Sapphire")', { ms: 700 });
    await take.press('Escape', { ms: 1500 });
    take.say('enable');
    await saveAndEnable(take);
    take.say('more');
    take.frame();
    take.hold(2900);
    take.card('end', 8000);
  },
};
