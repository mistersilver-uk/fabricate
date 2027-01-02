/**
 * Tutorial 15: the shopping list, players only. A feast is queued on a half-empty pantry, the list
 * says what is missing, and it shortens as Wren makes some of it.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const ROW = (name) => `.crafting-recipe-row:has-text("${name}")`;
const QUEUE = (name) => `${ROW(name)} >> .crafting-recipe-row-add`;
const ONE_MORE = (name) => `.crafting-shopping-recipe:has-text("${name}") [data-stepper-increment]`;
/** The shopping list page, top to bottom, with the details pane closed. */
const LIST = [337, 110, 1258];
const PAGE = (id) => `[data-crafting-page-link="${id}"]`;
const CLOSE_PANE = '[data-crafting-detail-close]';
const WHOLE = [80, 95, 1515];

const say = (kicker, text) => ({ kicker, text });

export default {
  id: 'plan-your-shopping',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 15',
      text: 'Plan your shopping',
      sub: 'Queue recipes, and see what you still need.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Craft from a shopping list',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    feast: say('Plan', 'Wren has promised the party a feast.'),
    cart: say('Plan', 'The cart button puts a recipe on the shopping list.'),
    cake: say('Plan', 'And a honey cake, for afters.'),
    twice: say('Plan', 'On the list itself, the plus makes it two pies.'),
    missing: say('Shop', 'The list adds it all up and shows what’s missing.'),
    dough: say('Shop', 'Two pie doughs and some honey…'),
    oven: say('Shop', '…and the cake needs an oven to bake in.'),
    make: say('Cook', 'Dough is something Wren can make right now.'),
    rolled: say('Cook', 'One batch makes two, and now the dough is in hand.'),
    left: say('Shop', 'Honey and an oven. That’s the trip to town.'),
    pies: say('Cook', 'The pies don’t have to wait, though.'),
    done: say('Cook', 'Take a finished dish off the list with the cross.'),
    clear: say('Cook', 'Now it’s just the cake to shop for.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'feast', tab: 'crafting' });
    take.say('feast');
    await take.click(ROW('Boar Pie'), { ms: 2200 });
    take.say('cart');
    take.frame(WHOLE);
    await take.click(QUEUE('Boar Pie'), { ms: 2400 });
    take.say('cake');
    await take.click(QUEUE('Honey Cake'), { ms: 2000 });
    take.say('twice');
    await take.click(CLOSE_PANE, { ms: 600 });
    await take.click(PAGE('workshop'), { ms: 400 });
    await take.click(PAGE('shopping'), { ms: 900 });
    take.frame(LIST);
    await take.click(ONE_MORE('Boar Pie'), { ms: 1800 });
    take.say('missing');
    take.hold(3200);
    take.say('dough');
    await take.move('[data-shopping-acquire-components]');
    take.hold(2600);
    take.say('oven');
    await take.move('[data-shopping-acquire-tools]');
    take.hold(2700);
    take.say('make');
    take.frame();
    await take.click(PAGE('library'), { ms: 700 });
    await take.click(ROW('Pie Dough'), { ms: 900 });
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 1300 });
    take.say('rolled');
    await take.click('[data-crafting-run-dismiss]', { ms: 500 });
    take.frame();
    await take.click(CLOSE_PANE, { ms: 600 });
    await take.click(PAGE('workshop'), { ms: 400 });
    await take.click(PAGE('shopping'), { ms: 900 });
    take.frame(LIST);
    take.hold(2900);
    take.say('left');
    await take.move('[data-shopping-acquire-components]');
    take.hold(3000);
    take.say('pies');
    take.frame();
    await take.click(PAGE('library'), { ms: 700 });
    await take.click(ROW('Boar Pie'), { ms: 700 });
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 1200 });
    await take.click(CRAFT, { ms: 1400 });
    take.say('done');
    await take.click('[data-crafting-run-dismiss]', { ms: 600 });
    take.frame();
    await take.click(CLOSE_PANE, { ms: 600 });
    await take.click(PAGE('workshop'), { ms: 400 });
    await take.click(PAGE('shopping'), { ms: 900 });
    take.frame(LIST);
    await take.click('.crafting-shopping-remove', { ms: 1200 });
    take.say('clear');
    take.hold(3000);
    take.card('end', 8000);
  },
};
