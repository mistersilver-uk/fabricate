/**
 * Tutorial 9: who gets which recipe. The GM hands one out by name, then ties recipes to a book that
 * has to be held, then to one that can be learned from, and corrects a character on the Knowledge page.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const BOOK = '.inventory-card:has-text("Overdue Cookbook") .inventory-card-button';
const SKEWER = '.crafting-recipe-row:has-text("Campfire Skewer")';
const DELETE = '[data-arm-token^="delete"]';
const ERASE = '[data-arm-token^="erase"]';
const RESET = '[data-knowledge-reset="system"]';
const character = (name) => `[data-knowledge-actor="tutorial-actor-${name}"]`;
const mode = (id) => `[data-crafting-visibility-mode-option="${id}"]`;
/** The four visibility modes, which fill the page's width. */
const VISIBILITY = [225, 200, 1360];
/** The player's recipe list, with the open recipe beside it. */
const RECIPES = [80, 95, 1100];
/** The characters, with the open character's copies and recipes beside them. */
const ROSTER = [225, 180, 1375];

const gm = (text) => ({ kicker: 'GM setup', text });
const undo = (step, text) => ({ kicker: `Fix a mistake · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });

/** Open the recipe visibility card in the open system's crafting settings. */
async function showModes(take) {
  await take.click('#manager-nav-crafting', { ms: 300 });
  await take.click('#manager-crafting-nav-settings', { ms: 500 });
  await take.reveal('[data-crafting-visibility-section]');
  take.frame(VISIBILITY);
}

export default {
  id: 'manage-what-they-know',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 9',
      text: 'Control who knows each recipe',
      sub: 'Who gets which recipe, and whether they keep it.',
    },
    books: {
      kicker: 'Item and Knowledge',
      text: 'Or write it in a book',
      sub: 'One cookbook, used two different ways.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Check who knows what',
      sub: 'And fix it when somebody picks the soup.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Choose who knows which recipe',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    modes: gm('Recipe visibility decides who can see a recipe.'),
    restricted: gm('Restricted: you hand out each recipe by name.'),
    access: gm('Open Access and pick a recipe.'),
    grant: gm('Wren can have the Dragon Chilli. Bram can’t, after last time.'),
    granted: player('That’s the only recipe Wren can see.'),
    item: gm('Item: a recipe works for as long as they hold its book.'),
    holding: player('With the cookbook in their pack, Wren can cook all three.'),
    handedBack: player('Without it, they can’t cook any of them.'),
    knowledge: gm('Knowledge: they can learn a recipe from the book.'),
    learn: player('Same cookbook. This time Wren learns the soup.'),
    kept: player('The book goes back, but Wren still knows the soup.'),
    page: gm('Under Crafting, open Knowledge.'),
    bram: gm('Pick a character. Bram has a scroll with two uses left.'),
    expend: gm('Used one at the table? Spend it here.'),
    remove: gm('Did a goblin steal the scroll? Delete it.'),
    confirm: gm('Click again to confirm.'),
    wren: undo(1, 'Wren wishes they’d learned the stew. Pick Wren.'),
    learned: undo(2, 'Open Learned recipes. There’s the soup.'),
    erase: undo(3, 'Erase it, and the cookbook can teach Wren again.'),
    reset: undo(3, 'To start over completely, use Reset this system.'),
    free: player('The soup is forgotten, so Wren can choose again.'),
    stew: player('The stew, this time.'),
    happy: player('Learned. No more changing your mind, Wren.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: MANAGER, state: 'unshared' });
    take.say('modes');
    await showModes(take);
    take.hold(2200);
    take.say('restricted');
    await take.click(mode('restricted'), { ms: 2600 });
    take.say('access');
    take.frame();
    await take.click('#manager-crafting-nav-access', { ms: 700 });
    take.frame(REGIONS.widePage);
    await take.click('[data-access-row="tutorial-r-chilli"]', { ms: 1200 });
    take.say('grant');
    await take.click('[data-access-character-row]:has-text("Wren") .fabricate-toggle', {
      ms: 3000,
    });
    await take.open({ app: PLAYER, state: 'granted', tab: 'crafting' });
    take.say('granted');
    take.frame(RECIPES);
    take.hold(3200);

    take.card('books', 3000);
    await take.open({ app: MANAGER, state: 'unshared' });
    take.say('item');
    await showModes(take);
    await take.click(mode('item'), { ms: 3000 });
    await take.open({ app: PLAYER, state: 'holding', tab: 'inventory' });
    take.say('holding');
    await take.click(BOOK, { ms: 1300 });
    await take.click('[data-player-nav-tab="crafting"]', { ms: 500 });
    take.frame(RECIPES);
    await take.move(SKEWER);
    take.hold(2200);
    await take.open({ app: PLAYER, state: 'handedBack', tab: 'crafting' });
    take.say('handedBack');
    take.hold(2900);
    await take.open({ app: MANAGER, state: 'holding' });
    take.say('knowledge');
    await showModes(take);
    await take.click(mode('knowledge'), { ms: 2800 });
    await take.open({ app: PLAYER, state: 'cookbook', tab: 'inventory' });
    take.say('learn');
    await take.click(BOOK, { ms: 500 });
    take.frame(REGIONS.packDetail);
    take.hold(1100);
    await take.click('[data-inventory-learn="tutorial-r-soup"]', { ms: 500 });
    await take.expect('[data-inventory-learned="tutorial-r-soup"]', 'the soup was not learned');
    take.hold(1500);
    await take.open({ app: PLAYER, state: 'souped', tab: 'crafting' });
    take.say('kept');
    take.frame(RECIPES);
    take.hold(3200);

    take.card('gm', 3000);
    await take.open({ app: MANAGER, state: 'regret' });
    take.say('page');
    await take.click('#manager-nav-crafting', { ms: 600 });
    await take.click('#manager-crafting-nav-knowledge', { ms: 1300 });
    take.say('bram');
    take.frame(ROSTER);
    await take.click(character('bram'), { ms: 3000 });
    take.say('expend');
    await take.click('[data-knowledge-expend]', { ms: 2600 });
    take.say('remove');
    await take.move(DELETE);
    take.hold(2000);
    await take.click(DELETE, { ms: 400 });
    take.say('confirm');
    take.hold(1300);
    await take.click(DELETE, { ms: 1700 });
    take.say('wren');
    await take.click(character('wren'), { ms: 2300 });
    take.say('learned');
    await take.click('[data-knowledge-tab="learnedRecipes"]', { ms: 2200 });
    take.say('erase');
    await take.click(ERASE, { ms: 1300 });
    await take.click(ERASE, { ms: 2600 });
    take.say('reset');
    await take.move(RESET);
    take.hold(3000);

    await take.open({ app: PLAYER, state: 'forgiven', tab: 'inventory' });
    take.say('free');
    await take.click(BOOK, { ms: 500 });
    take.frame(REGIONS.packDetail);
    take.hold(2700);
    take.say('stew');
    await take.click('[data-inventory-learn="tutorial-r-stew"]', { ms: 500 });
    await take.expect('[data-inventory-learned="tutorial-r-stew"]', 'the stew was not learned');
    take.hold(900);
    take.say('happy');
    take.hold(3000);
    take.card('end', 8000);
  },
};
