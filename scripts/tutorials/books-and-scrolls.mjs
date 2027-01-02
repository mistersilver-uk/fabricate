/**
 * Tutorial 5: a cook learns one recipe from a borrowed book and keeps it once the book is gone, the
 * GM registers that book and its limit, then a one-use scroll is set up, cooked from and used up.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ICONS = '.foundry-chrome/*/icons';
const BOOKS = '#manager-crafting-nav-books-scrolls';
const DROP_ZONE = '[data-books-scrolls-drop-zone]';
const EDIT_RECIPES = '[data-recipe-item-tab="contents"] button:has-text("Edit recipes")';
const CONTENTS = '[data-recipe-item-tab-button="contents"]';
const LIMITS = '[data-recipe-item-tab-button="limits"]';
/** The four visibility modes, which fill the page's width. */
const VISIBILITY = [225, 200, 1360];
const recipeOption = (name) => `[data-recipe-item-link-recipe-option]:has-text("${name}")`;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const scroll = (step, text) => ({ kicker: `One-use scroll · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'books-and-scrolls',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 5',
      text: 'Recipes in books and scrolls',
      sub: 'Things your players can find, learn from and lose.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now write the book',
      sub: 'It starts with any item you like.',
    },
    scroll: {
      kicker: 'Optional',
      text: 'Make a scroll that burns up',
      sub: 'One recipe, good for one use.',
    },
    burn: {
      kicker: 'Back to the players',
      text: 'Into the pot',
      sub: 'The scroll is good for exactly one dinner.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Teach recipes with books and scrolls',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    clueless: player('Wren has ingredients, but no idea how to cook.'),
    found: player('Then Wren borrows a cookbook.'),
    choice: player('Three recipes inside, but it teaches only one.'),
    learn: player('Choose well. The stew it is.'),
    learned: player('Learned. This copy has nothing more to teach Wren.'),
    returned: player('The book goes back to the library. Wren keeps the stew.'),
    cook: player('Wren can cook it from memory now.'),
    hide: gm(1, 'In Crafting settings, set recipe visibility to Knowledge.'),
    drop: gm(2, 'Open Books & Scrolls and drag in the item to use.'),
    contents: gm(3, 'Choose the recipes it holds.'),
    limit: gm(4, 'Limit how many recipes each copy teaches.'),
    save: gm(5, 'Save it, then hide the book somewhere good.'),
    item: scroll(1, 'Choose Item visibility: no scroll in hand, no recipe.'),
    register: scroll(1, 'Drag in the scroll.'),
    write: scroll(2, 'Give it one recipe.'),
    uses: scroll(3, 'Limit it to one use, then it is destroyed.'),
    saved: scroll(3, 'Save, and it is ready to loot.'),
    held: player('A scorched scroll, good for one use.'),
    open: player('Craft opens its recipe.'),
    burned: player('The scroll burns up, and takes its recipe with it.'),
    served: player('Worth it, for one Dragon Chilli.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'unread', tab: 'crafting' });
    take.say('clueless');
    take.hold(3000);
    await take.open({ app: PLAYER, state: 'cookbook', tab: 'inventory' });
    take.say('found');
    take.hold(900);
    await take.click('.inventory-card:has-text("Overdue Cookbook") .inventory-card-button', {
      ms: 1200,
    });
    take.say('choice');
    take.frame(REGIONS.packDetail);
    take.hold(3400);
    take.say('learn');
    await take.click('[data-inventory-learn="tutorial-r-stew"]', { ms: 400 });
    await take.expect('[data-inventory-learned="tutorial-r-stew"]', 'the stew was not learned');
    take.hold(900);
    take.say('learned');
    take.hold(3000);
    await take.open({ app: PLAYER, state: 'returned', tab: 'crafting' });
    take.say('returned');
    take.hold(2600);
    await take.click('.crafting-recipe-row', { ms: 700 });
    take.say('cook');
    take.frame(REGIONS.recipeAndRun);
    take.hold(900);
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', { ms: 500 });
    await take.expect(':text("Craft complete")', 'the stew was not cooked');
    take.hold(2600);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'unbound' });
    take.say('hide');
    await take.click('#manager-nav-crafting', { ms: 700 });
    await take.click('#manager-crafting-nav-settings', { ms: 700 });
    await take.reveal('[data-crafting-visibility-section]');
    take.frame(VISIBILITY);
    await take.click('[data-crafting-visibility-mode-option="knowledge"]', { ms: 2600 });
    take.say('drop');
    take.frame();
    await take.click(BOOKS, { ms: 1200 });
    await take.drop(
      DROP_ZONE,
      {
        uuid: 'Item.tut-cookbook',
        icon: `${ICONS}/sundries/books/book-embossed-bound-brown.webp`,
        label: 'Overdue Cookbook',
      },
      { ms: 1500 }
    );
    take.say('contents');
    await take.click(CONTENTS, { ms: 900 });
    take.frame(REGIONS.widePage);
    await take.click(EDIT_RECIPES, { ms: 900 });
    for (const name of ['Hearty Stew', 'Campfire Skewer', 'Mushroom Soup']) {
      await take.click(recipeOption(name), { ms: 450 });
    }
    await take.click('button:has-text("Apply")', { ms: 1700 });
    take.say('limit');
    await take.click(LIMITS, { ms: 900 });
    take.frame(REGIONS.page);
    await take.click('[data-recipe-item-limit-learning]', { ms: 3000 });
    take.say('save');
    take.frame();
    await take.click('[data-recipe-item-save]', { ms: 3000 });

    take.card('scroll', 3200);
    await take.open({ app: MANAGER, state: 'unscrolled' });
    take.say('item');
    await take.click('#manager-nav-crafting', { ms: 500 });
    await take.click('#manager-crafting-nav-settings', { ms: 500 });
    await take.reveal('[data-crafting-visibility-section]');
    take.frame(VISIBILITY);
    await take.click('[data-crafting-visibility-mode-option="item"]', { ms: 2600 });
    take.say('register');
    take.frame();
    await take.click(BOOKS, { ms: 700 });
    await take.drop(
      DROP_ZONE,
      {
        uuid: 'Item.tut-chilli-scroll',
        icon: `${ICONS}/sundries/scrolls/scroll-bound-sealed-red.webp`,
        label: 'Scorched Scroll',
      },
      { ms: 1200 }
    );
    take.say('write');
    await take.click(CONTENTS, { ms: 700 });
    take.frame(REGIONS.widePage);
    await take.click(EDIT_RECIPES, { ms: 600 });
    await take.click(recipeOption('Dragon Chilli'), { ms: 600 });
    await take.click('button:has-text("Apply")', { ms: 1200 });
    take.say('uses');
    take.frame();
    await take.click(LIMITS, { ms: 700 });
    take.frame(REGIONS.page);
    await take.click('[data-recipe-item-limit-uses]', { ms: 1800 });
    await take.move('[data-recipe-item-when-spent-option="destroyed"]');
    take.hold(2000);
    take.say('saved');
    take.frame();
    await take.click('[data-recipe-item-save]', { ms: 2600 });

    take.card('burn', 2600);
    await take.open({ app: PLAYER, state: 'scroll', tab: 'inventory' });
    take.say('held');
    take.hold(500);
    await take.click('.inventory-card:has-text("Scorched Scroll") .inventory-card-button', {
      ms: 500,
    });
    take.frame(REGIONS.packDetail);
    take.hold(2600);
    take.say('open');
    await take.click('[data-inventory-craft]', { ms: 500 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(2200);
    take.frame();
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', { ms: 300 });
    // The spent scroll takes its recipe out of the list, and the run's own card stays.
    await take.expect(':text("Craft complete")', 'the chilli was not cooked');
    if (await take.has('.crafting-recipe-row')) throw new Error('the scroll was not used up');
    take.say('burned');
    take.hold(3200);
    take.say('served');
    await take.click('[data-player-nav-tab="inventory"]', { ms: 600 });
    await take.click('.inventory-card:has-text("Dragon Chilli") .inventory-card-button', {
      ms: 300,
    });
    take.frame(REGIONS.pack);
    take.hold(3000);
    take.card('end', 8000);
  },
};
