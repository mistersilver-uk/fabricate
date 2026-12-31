/**
 * Tutorial 9: a cook who learned the wrong recipe, and the GM's Knowledge page, which spends and
 * removes copies, takes a recipe back and starts a character over, so the cook can choose again.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const BOOK = '.inventory-card:has-text("Overdue Cookbook") .inventory-card-button';
const DELETE = '[data-arm-token^="delete"]';
const ERASE = '[data-arm-token^="erase"]';
const RESET = '[data-knowledge-reset="system"]';
const character = (name) => `[data-knowledge-actor="tutorial-actor-${name}"]`;
/** The characters, and the open character's copies and recipes beside them. */
const ROSTER = [235, 180, 1000];
const RECORD = [455, 170, 1145];

const gm = (text) => ({ kicker: 'GM setup', text });
const undo = (step, text) => ({ kicker: `Fix a mistake · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'manage-what-they-know',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 9',
      text: 'Manage what they know',
      sub: 'For lost scrolls, wrong choices and second chances.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Open the Knowledge page',
      sub: 'It shows who has which scroll, and who knows what.',
    },
    undo: {
      kicker: 'GM setup',
      text: 'Give Wren another go',
      sub: 'It only takes a moment to forget soup.',
    },
    again: {
      kicker: 'Back to the players',
      text: 'Second helpings',
      sub: 'The cookbook has room for one recipe again.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Everyone deserves a second chance',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    regret: player('This cookbook teaches one recipe. Wren picked the soup.'),
    stuck: player('Now Wren wants the stew, but the book is done teaching.'),
    page: gm('Under Crafting, open Knowledge.'),
    bram: gm('Pick a character. Bram has a scroll with two uses left.'),
    expend: gm('Used one at the table? Spend it here.'),
    remove: gm('Did a goblin steal the scroll? Delete it.'),
    confirm: gm('Click again to confirm.'),
    wren: undo(1, 'Pick Wren.'),
    learned: undo(2, 'Open Learned recipes. There’s the soup.'),
    erase: undo(3, 'Erase it, and the cookbook can teach Wren again.'),
    reset: undo(3, 'To start over completely, use Reset this system.'),
    free: player('The soup is forgotten, so Wren can choose again.'),
    stew: player('The stew, this time.'),
    happy: player('Learned. No more changing your mind, Wren.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'regret', tab: 'inventory' });
    take.say('regret');
    await take.click(BOOK, { ms: 700 });
    take.frame(REGIONS.packDetail);
    take.hold(3300);
    take.say('stuck');
    await take.move(':text("Hearty Stew")');
    take.hold(3500);

    take.card('gm', 3000);
    await take.open({ app: MANAGER, state: 'regret' });
    take.say('page');
    await take.click('#manager-nav-crafting', { ms: 600 });
    await take.click('#manager-crafting-nav-knowledge', { ms: 1300 });
    take.say('bram');
    take.frame(ROSTER);
    await take.click(character('bram'), { ms: 3000 });
    take.say('expend');
    take.frame(RECORD);
    await take.click('[data-knowledge-expend]', { ms: 2600 });
    take.say('remove');
    await take.move(DELETE);
    take.hold(2000);
    await take.click(DELETE, { ms: 400 });
    take.say('confirm');
    take.hold(1300);
    await take.click(DELETE, { ms: 1700 });

    take.card('undo', 2800);
    await take.open({ app: MANAGER, state: 'regret' });
    await take.click('#manager-nav-crafting', { ms: 200 });
    await take.click('#manager-crafting-nav-knowledge', { ms: 300 });
    take.say('wren');
    take.frame(ROSTER);
    await take.click(character('wren'), { ms: 1300 });
    take.say('learned');
    take.frame(RECORD);
    await take.click('[data-knowledge-tab="learnedRecipes"]', { ms: 2200 });
    take.say('erase');
    await take.click(ERASE, { ms: 1300 });
    await take.click(ERASE, { ms: 2600 });
    take.say('reset');
    await take.move(RESET);
    take.hold(3300);

    take.card('again', 2800);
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
    take.hold(3300);
    take.card('end', 8000);
  },
};
