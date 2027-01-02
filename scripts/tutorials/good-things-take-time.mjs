/**
 * Tutorial 13: recipes with steps, one of them timed. Wren boils, waits three days and bottles,
 * working from the Journal; then the GM builds the same three steps and sets the wait.
 */
import { WORKSHOP_NOTES } from '../../tests/view-lab/demo/tutorialWorkshop.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, openCraftingSettings, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
/** The Journal's open run, from its name down to its clock. */
const RUN = [425, 95, 1175];
const RUN_BUTTON = (label) => `[data-journal-actions] button:has-text("${label}")`;
const STEP = (index) => `[data-recipe-step-id] >> nth=${index}`;
const DAY = '[data-recipe-duration-unit="days"] [data-stepper-increment]:visible';
const MULTI = '[data-crafting-feature-multi-step-recipes]';

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'good-things-take-time',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 13',
      text: 'Good things take time',
      sub: 'Recipes with several steps, and days between them.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now brew your own',
      sub: 'Split the work into steps, and make one of them wait.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Recipes with steps and time',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    three: player('Wren’s ale is made in three steps.'),
    boil: player('First, boil the barley and hops.'),
    wort: player('That’s one barrel of wort, and the rest is in the Journal.'),
    begin: player('Pour it in and start the ferment.'),
    wait: player('Three days to go. Nobody rushes yeast.'),
    pass: player('Three days pass in the game world…'),
    ready: player('…and there’s a barrel of ale.'),
    bottle: player('Last step: bottle it.'),
    done: player('Six bottles, ready for the weekend.'),
    feature: gm(1, 'In Crafting settings, turn on Multi-step recipes.'),
    draft: gm(2, 'Start a new recipe for the ale.'),
    multi: gm(2, 'Switch it to Multi-step.'),
    steps: gm(3, 'Add a step for each stage of the work.'),
    name: gm(3, 'Give each one a name.'),
    days: gm(3, 'The ferment takes three days.'),
    needs: gm(4, 'Every step has its own ingredients.'),
    chain: gm(4, 'What one step makes, the next can use.'),
    makes: gm(5, 'And every step makes something.'),
    enable: gm(5, 'Save it, switch it on, and be patient.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'brewery', tab: 'crafting' });
    take.say('three');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(1600);
    await take.reveal(':text("Bottle it")');
    take.hold(1200);
    take.say('boil');
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 1900 });
    take.say('wort');
    take.frame();
    await take.move('[data-crafting-run-continue]');
    take.hold(1700);
    await take.click('[data-crafting-run-continue]', { ms: 600 });
    take.say('begin');
    take.frame(RUN);
    take.hold(900);
    await take.click(RUN_BUTTON('Begin step'), { ms: 1500 });
    take.say('wait');
    take.hold(2700);
    take.say('pass');
    take.frame();
    take.hold(900);
    await take.passDays(3);
    take.hold(1500);
    take.say('ready');
    take.frame(RUN);
    await take.click(RUN_BUTTON('Complete'), { ms: 2300 });
    take.say('bottle');
    await take.click(RUN_BUTTON('Complete'), { ms: 1600 });
    take.say('done');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Bottled Ale") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3000);

    take.card('gm', 2900);
    await take.open({ app: MANAGER, state: 'unbrewed' });
    take.say('feature');
    await openCraftingSettings(take);
    await take.reveal(MULTI);
    take.frame(REGIONS.widePage);
    await take.click(MULTI, { ms: 1900 });
    take.say('draft');
    take.frame();
    await take.click('#manager-crafting-nav-recipes', { ms: 400 });
    await draftRecipe(take, 'Brew Ale', WORKSHOP_NOTES.ALE);
    take.say('multi');
    await take.reveal('[data-recipe-step-mode-option="multi"]');
    await take.click('[data-recipe-step-mode-option="multi"]', { ms: 1700 });
    take.say('steps');
    await take.reveal('[data-recipe-step-add]');
    await take.click('[data-recipe-step-add]', { ms: 500 });
    await take.reveal('[data-recipe-step-add]');
    await take.click('[data-recipe-step-add]', { ms: 900 });
    take.say('name');
    for (const [index, name] of ['Boil the wort', 'Let it ferment', 'Bottle it'].entries()) {
      await take.reveal(STEP(index));
      await take.click(`${STEP(index)} >> [aria-expanded]`, { ms: 250 });
      const field = `${STEP(index)} >> [data-recipe-step-field="name"]`;
      await take.reveal(field);
      await take.type(field, name, { clear: true, keyMs: 45, ms: 400 });
      if (index === 2) await take.click(`${STEP(index)} >> [aria-expanded]`, { ms: 200 });
    }
    take.say('days');
    await take.reveal(`${STEP(1)} >> [data-recipe-duration-trigger]`);
    await take.click(`${STEP(1)} >> [data-recipe-duration-trigger]`, { ms: 600 });
    for (const ms of [250, 250, 800]) await take.click(DAY, { ms });
    await take.press('Escape', { ms: 1200 });
    take.say('needs');
    await take.reveal('#recipe-tab-ingredients');
    await take.click('#recipe-tab-ingredients', { ms: 900 });
    await addComponent(take, 'ingredient', ['Malt', 'Malted Barley'], { amount: 2 });
    await addComponent(take, 'ingredient', ['Hops', 'Hops'], { ms: 700 });
    take.say('chain');
    await addComponent(take, 'ingredient', ['Wort', 'Barrel of Wort'], { nth: 1, ms: 900 });
    await addComponent(take, 'ingredient', ['Barrel', 'Barrel of Ale'], { nth: 2 });
    await addComponent(take, 'ingredient', ['Empty', 'Empty Bottles'], { nth: 2, amount: 6 });
    take.say('makes');
    await take.reveal('#recipe-tab-results');
    await take.click('#recipe-tab-results', { ms: 700 });
    await addComponent(take, 'result', ['Wort', 'Barrel of Wort']);
    await addComponent(take, 'result', ['Barrel', 'Barrel of Ale'], { nth: 1 });
    await addComponent(take, 'result', ['Bottled', 'Bottled Ale'], { nth: 2, amount: 6, ms: 900 });
    take.say('enable');
    await saveAndEnable(take, { ms: 2600 });
    take.card('end', 8000);
  },
};
