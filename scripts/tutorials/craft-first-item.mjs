/**
 * Tutorial 1: a player crafts a Healing Potion, the GM builds that recipe from nothing, then the GM
 * switches on a premade check whose failure still gives the vial back.
 */
import { TUTORIAL_NOTES } from '../../tests/view-lab/demo/tutorialNames.js';

import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ICONS = '.foundry-chrome/*/icons';
const PANEL = '[role="tabpanel"]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const FAILURE = '[data-recipe-field^="failureResult"]';
const ADD_FAILURE_RESULT = '[data-recipe-add="result-item"] >> nth=1';
/** The roll stream whose first d20 is a 13. */
const SEED = 1;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 7`, text });
const check = (step, text) => ({ kicker: `Add a roll · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'craft-first-item',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 1',
      text: 'Craft your first item',
      sub: 'Two herbs and a vial in, one healing potion out.',
    },
    gm: { kicker: 'GM setup', text: 'Now build it yourself', sub: 'Starting from an empty world.' },
    check: {
      kicker: 'Optional',
      text: 'Add a dice roll',
      sub: 'A little risk makes the potion worth more.',
    },
    roll: {
      kicker: 'Back to the players',
      text: 'Back to the cauldron',
      sub: 'This time the dice get a say.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Try it with your own ingredients',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    recipe: player('Pick a recipe to see what it takes.'),
    needs: player('It needs 2 Moonpetal Herbs and a Glass Vial.'),
    craft: player('One click crafts it.'),
    done: player('The herbs and vial are used up, and Wren has a potion.'),
    pack: player('The potion is in Wren’s inventory.'),
    system: gm(1, 'Create a crafting system.'),
    name: gm(1, 'Give it a name and save.'),
    items: gm(2, 'Drag in the ingredients and the result from your Items sidebar.'),
    draft: gm(3, 'Create a recipe and name it.'),
    kinds: gm(4, 'Herbs are components.'),
    ingredient: gm(4, 'Add two herbs and a vial.'),
    awards: gm(5, 'A Healing Potion is a component too.'),
    result: gm(5, 'Add it as the result.'),
    enable: gm(6, 'Save it, then switch it on.'),
    visible: gm(7, 'Let every player see it: choose Global.'),
    finish: { kicker: 'All set', text: 'Your players can craft it now.' },
    premade: check(1, 'Open Checks and switch this one on.'),
    formula: check(1, 'Roll a d20: 12 or more brews the potion.'),
    failure: check(2, 'On the recipe, turn on results for a failed check.'),
    vial: check(3, 'Give back the Glass Vial, so a bad roll only costs herbs.'),
    saved: check(3, 'Save. From now on, every brew takes a roll.'),
    odds: player('Brewing now takes a roll of 12 or more.'),
    stakes: player('On a failure Wren loses the herbs but keeps the vial.'),
    suspense: player('Fingers crossed.'),
    brewed: player('A 13. Close, but it counts.'),
    reward: player('One Healing Potion, and it didn’t explode.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'crafted', tab: 'crafting' });
    take.say('recipe');
    take.hold(1500);
    await take.click('.crafting-recipe-row', { ms: 1300 });
    take.say('needs');
    take.frame(REGIONS.recipe);
    await take.move('[data-details-key^="ingredient:"]');
    take.hold(3300);
    take.say('craft');
    await take.expect('[data-crafting-craft-disabled="false"]', 'the potion is not craftable');
    await take.move('[data-crafting-craft][data-crafting-craft-disabled="false"]');
    take.hold(900);
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', { ms: 600 });
    take.say('done');
    take.frame(REGIONS.recipeAndRun);
    take.hold(3600);
    take.say('pack');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 900 });
    await take.click('.inventory-card:has-text("Healing Potion") .inventory-card-button', {
      ms: 300,
    });
    take.frame(REGIONS.pack);
    take.hold(3000);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'fresh' });
    take.say('system');
    take.hold(1700);
    await take.click('button:has-text("Create system")', { ms: 900 });
    take.say('name');
    take.frame(REGIONS.widePage);
    await take.type('#manager-system-name', 'Herbalism', { clear: true });
    take.frame();
    await take.click('[data-system-details-save]', { ms: 1300 });

    // The same system, with the options its add menus tease already on.
    await take.open({ app: MANAGER, state: 'named' });
    take.say('items');
    await take.click('#manager-nav-component-rules', { ms: 1100 });
    take.frame(REGIONS.page);
    take.hold(700);
    await take.drop('[data-drop-target]', {
      uuid: 'Item.tut-moonpetal',
      icon: `${ICONS}/commodities/flowers/cornflower-blue.webp`,
      label: 'Moonpetal Herb',
    });
    await take.drop('[data-drop-target]', {
      uuid: 'Item.tut-vial',
      icon: `${ICONS}/consumables/potions/vial-cork-empty.webp`,
      label: 'Glass Vial',
    });
    await take.drop(
      '[data-drop-target]',
      {
        uuid: 'Item.tut-healing',
        icon: `${ICONS}/consumables/potions/potion-bottle-corked-labeled-red.webp`,
        label: 'Healing Potion',
      },
      { ms: 1800 }
    );

    take.say('draft');
    take.frame();
    await take.click('#manager-nav-crafting', { ms: 900 });
    await take.click('button:has-text("New recipe")', { ms: 900 });
    take.frame(REGIONS.widePage);
    await take.type('#manager-recipe-edit-name', 'Brew Healing Potion', { clear: true, ms: 300 });
    await take.type('#manager-recipe-edit-description', TUTORIAL_NOTES.POTION, {
      keyMs: 35,
      ms: 900,
    });

    take.say('kinds');
    await take.click('#recipe-tab-ingredients', { ms: 700 });
    await take.click('[data-recipe-add="ingredient"]', { ms: 2900 });
    take.say('ingredient');
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Moon', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.click('[role="option"]:has-text("Moonpetal")', { ms: 800 });
    take.frame(REGIONS.widePage);
    await take.click(`${PANEL} [data-stepper-increment]`, { ms: 900 });
    await take.click('[data-recipe-add="ingredient"]', { ms: 400 });
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Vial', { ms: 400 });
    await take.click('[role="option"]:has-text("Glass Vial")', { ms: 1500 });

    take.say('awards');
    take.frame(REGIONS.widePage);
    await take.click('#recipe-tab-results', { ms: 700 });
    await take.click('[data-recipe-add="result-item"]', { ms: 2900 });
    take.say('result');
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Heal', { ms: 500 });
    await take.click('[role="option"]:has-text("Healing")', { ms: 1700 });

    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(900);
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1900 });

    take.say('visible');
    take.frame();
    await take.click('#manager-crafting-nav-settings', { ms: 900 });
    await take.reveal('[data-crafting-visibility-section]');
    take.frame([225, 250, 900]);
    await take.click('[data-crafting-visibility-mode-option="global"]', { ms: 2300 });
    take.say('finish');
    take.frame();
    take.hold(2600);

    take.card('check', 3200);
    await take.open({ app: MANAGER, state: 'uncheckedBrew' });
    take.say('premade');
    take.hold(700);
    await take.click('#manager-nav-checks', { ms: 1300 });
    await take.click('button:has-text("Turn this check on")', { ms: 900 });
    take.say('formula');
    take.frame(REGIONS.page);
    take.hold(1900);
    // The odds, in the inspector.
    take.frame([960, 530, 640]);
    take.hold(2400);
    take.frame();
    await take.click('button:has-text("Save checks")', { ms: 900 });
    take.say('failure');
    await take.click('#manager-nav-crafting', { ms: 500 });
    await take.click('[data-recipe-edit]', { ms: 400 });
    await take.click('#recipe-tab-results', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.click(FAILURE, { ms: 1300 });
    take.say('vial');
    await take.reveal(ADD_FAILURE_RESULT, { margin: 230 });
    await take.click(ADD_FAILURE_RESULT, { ms: 1100 });
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Vial', { ms: 400 });
    await take.click('[role="option"]:has-text("Glass Vial")', { ms: 2400 });
    take.say('saved');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 900 });
    // The saved recipe lists what success and failure each give.
    take.frame([860, 315, 740]);
    take.hold(2600);

    take.card('roll', 2600);
    await take.open({ app: PLAYER, state: 'rolledBrew', tab: 'crafting', demoSeed: SEED });
    take.say('odds');
    take.hold(500);
    await take.click('.crafting-recipe-row', { ms: 400 });
    take.frame(REGIONS.recipe);
    take.hold(2600);
    take.say('stakes');
    take.frame(REGIONS.recipeAndRun);
    await take.move('[data-details-key^="ingredient:"]');
    take.hold(3000);
    take.say('suspense');
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', {
      ms: 200,
      into: REGIONS.prompt,
    });
    take.hold(1300);
    await take.move(ROLL);
    take.hold(1000);
    await take.click(ROLL, { ms: 300, into: REGIONS.run });
    await take.expect(':text("Craft complete")', 'the brew was not a success');
    take.say('brewed');
    take.hold(3300);
    take.say('reward');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 700 });
    await take.click('.inventory-card:has-text("Healing Potion") .inventory-card-button', {
      ms: 300,
    });
    take.frame(REGIONS.pack);
    take.hold(2800);
    take.card('end', 8000);
  },
};
