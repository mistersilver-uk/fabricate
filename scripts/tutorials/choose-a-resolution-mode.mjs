/**
 * Tutorial 6: the six recipe resolution modes, each crafted once as a player, between the GM page
 * that offers them and the choice of one.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const ROW = '.crafting-recipe-row';
const DONE = ':text("Craft complete")';
const SILVER = '[aria-labelledby$="-1-title"]';
const TIERS = '[data-recipe-section="outcome-tiers"]';
const reagent = (id) => `[data-alchemy-inventory-row="${id}"]`;
const mode = (id) => `[data-crafting-resolution-mode-option="${id}"]`;
/** The six modes, which fill the page's width. */
const MODES = [225, 195, 1360];
/** What each roll makes, low in the player's recipe. */
const ROLLED = [905, 470, 690];
/** The Journal's open run, right of its list. */
const RUN = [425, 95, 1175];
/** The roll stream that gets two parts of the owlbear, and solid work at the forge. */
const SEED = 1;

const gm = (text) => ({ kicker: 'GM setup', text });
const player = (number, name, text) => ({ kicker: `${number} of 6 · ${name}`, text });

export default {
  id: 'choose-a-resolution-mode',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 6',
      text: 'Choose a resolution mode',
      sub: 'Six ways to get from ingredients to results.',
    },
    pick: {
      kicker: 'GM setup',
      text: 'Now pick one',
      sub: 'Choose it before you write your recipes.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Pick the mode that suits your game',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    where: gm('A resolution mode decides how recipes turn into results.'),
    tour: gm('There are six. Here’s how each one plays.'),
    simple: player(1, 'Simple', 'These ingredients always make this item.'),
    simpleUse: player(1, 'Simple', 'Good for potions, meals and everyday crafts.'),
    metal: player(2, 'Routed by ingredients', 'What goes in decides what comes out.'),
    silver: player(
      2,
      'Routed by ingredients',
      'Steel makes a dagger. Silver makes a silvered one.'
    ),
    silverUse: player(2, 'Routed by ingredients', 'Good for one recipe with several versions.'),
    check: player(3, 'Routed by check', 'The roll decides what comes out.'),
    checkUse: player(3, 'Routed by check', 'Good when better work should earn a better item.'),
    carcass: player(4, 'Progressive', 'The higher the roll, the more you get.'),
    parts: player(4, 'Progressive', 'This roll got the feathers and claws, but not the heart.'),
    alchemy: player(5, 'Alchemy', 'Nobody sees the recipes. They mix things to find them.'),
    alchemyUse: player(5, 'Alchemy', 'Good for secrets worth discovering.'),
    long: player(6, 'Iterative', 'One long job, worked on a bit at a time.'),
    heat: player(6, 'Iterative', 'Hammering shapes the blade but cools it.'),
    stoke: player(6, 'Iterative', 'So stoke the forge and keep going.'),
    folly: player(6, 'Iterative', 'Good for legendary items that take real effort.'),
    whole: gm('The mode covers every recipe in this crafting system.'),
    start: gm('Not sure? Simple is a good first choice.'),
    more: gm('Want another mode too? Give it its own crafting system.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: MANAGER, state: 'undecided' });
    take.say('where');
    await take.click('#manager-nav-crafting', { ms: 500 });
    await take.click('#manager-crafting-nav-settings', { ms: 700 });
    take.frame(MODES);
    take.hold(2800);
    take.say('tour');
    take.hold(3000);

    await take.open({ app: PLAYER, state: 'crafted', tab: 'crafting' });
    take.say('simple');
    await take.click(ROW, { ms: 400 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(2600);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(DONE, 'the potion was not crafted');
    take.say('simpleUse');
    take.hold(3200);

    await take.open({ app: PLAYER, state: 'metals', tab: 'crafting' });
    take.say('metal');
    await take.click(ROW, { ms: 400 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(2400);
    take.say('silver');
    await take.click(SILVER, { ms: 2700 });
    await take.click(CRAFT, { ms: 300 });
    await take.expect(DONE, 'the dagger was not crafted');
    take.say('silverUse');
    take.hold(3200);

    await take.open({ app: PLAYER, state: 'forge', tab: 'crafting', demoSeed: SEED });
    take.say('check');
    await take.click(ROW, { ms: 400 });
    take.frame(ROLLED);
    await take.move(TIERS);
    take.hold(2800);
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 200, into: REGIONS.prompt });
    take.hold(700);
    await take.move(ROLL);
    take.hold(400);
    await take.click(ROLL, { ms: 300, into: REGIONS.recipeAndRun });
    await take.expect(DONE, 'the forge roll was botched');
    take.say('checkUse');
    take.hold(3300);

    await take.open({ app: PLAYER, state: 'owlbear', tab: 'crafting', demoSeed: SEED });
    take.say('carcass');
    await take.click(ROW, { ms: 400 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(3000);
    await take.click(CRAFT, { ms: 200, into: REGIONS.prompt });
    take.hold(700);
    await take.move(ROLL);
    take.hold(400);
    await take.click(ROLL, { ms: 300, into: REGIONS.recipeAndRun });
    await take.expect(':text("Owlbear Claws") >> nth=1', 'the roll did not reach the claws');
    take.say('parts');
    take.hold(3800);

    await take.open({ app: PLAYER, state: 'secrets', tab: 'alchemy' });
    take.say('alchemy');
    take.frame(REGIONS.bench);
    take.hold(1200);
    await take.click(reagent('tut-ember-root'), { ms: 700 });
    await take.click(reagent('tut-spirits'), { ms: 1300 });
    await take.click('[data-alchemy-brew]', { ms: 200, into: REGIONS.benchAndKnown });
    await take.expect('[data-alchemy-recipe]', 'the mix discovered nothing');
    take.say('alchemyUse');
    take.hold(3300);

    await take.open({ app: PLAYER, state: 'namedSword', tab: 'crafting' });
    take.say('long');
    await take.click(ROW, { ms: 900 });
    await take.click(CRAFT, { ms: 500 });
    take.frame(RUN);
    take.hold(1800);
    await take.reveal('button[aria-label="Stoke the forge"]');
    take.say('heat');
    await take.click('button[aria-label="Hammer"]', { ms: 2400 });
    take.say('stoke');
    for (const action of ['Stoke the forge', 'Hammer', 'Hammer', 'Stoke the forge', 'Hammer']) {
      await take.click(`button[aria-label="${action}"]`, { ms: 550 });
    }
    await take.expect(':text("Succeeded")', 'the sword was not finished');
    take.say('folly');
    take.hold(3300);

    take.card('pick', 2800);
    await take.open({ app: MANAGER, state: 'undecided' });
    take.say('whole');
    await take.click('#manager-nav-crafting', { ms: 300 });
    await take.click('#manager-crafting-nav-settings', { ms: 500 });
    take.frame(MODES);
    await take.click(mode('progressive'), { ms: 2300 });
    take.say('start');
    await take.click(mode('simple'), { ms: 2700 });
    take.say('more');
    take.frame();
    take.hold(3300);
    take.card('end', 8000);
  },
};
