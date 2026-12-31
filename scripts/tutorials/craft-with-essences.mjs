/**
 * Tutorial 8: a recipe that asks for Fire rather than one ingredient, as a player pays it with
 * whatever burns, then as the GM creates the essence, gives it to components and requires it.
 */
import { FIREBOMB_NOTE } from '../../tests/view-lab/demo/tutorialDepth.js';

import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const PANEL = '[role="tabpanel"]';
const CRAFT = '[data-crafting-craft]';
const step = (direction, name) => `[aria-label="Spend one ${direction} ${name}"]`;
const editRules = (name) =>
  `.manager-component-row:has-text("${name}") button:has-text("Edit rules")`;
const ADD_INGREDIENT = '[data-recipe-add="ingredient"]';
const RULES = '#manager-nav-component-rules';
/** The essence pool in the player's recipe. */
const POOL = [505, 200, 780];
/** A component's essence amounts, in its rules. */
const AMOUNTS = [225, 260, 900];

const gm = (number, text) => ({ kicker: `GM setup · step ${number} of 5`, text });
const player = (text) => ({ kicker: 'What players see', text });

/** Add one ingredient of a kind to the open recipe, by typing part of its name. */
async function ask(take, kind, typed, name, ms) {
  await take.click(ADD_INGREDIENT, { ms: 500 });
  await take.click(`[data-menu-item="ingredient-${kind}"]`, { ms: 300 });
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 300 });
  await take.click(`[role="option"]:has-text("${name}")`, { ms });
}

/** Give one component its Fire, a click per unit. */
async function kindle(take, name, amount, ms) {
  await take.click(editRules(name), { ms: 400 });
  take.frame(AMOUNTS);
  for (let unit = 1; unit <= amount; unit += 1) {
    await take.click('[aria-label="Increase Fire"]', { ms: unit === amount ? ms : 250 });
  }
  take.frame();
  await take.click('[data-component-edit-save]', { ms: 500 });
  await take.click(RULES, { ms: 300 });
}

export default {
  id: 'craft-with-essences',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 8',
      text: 'Craft with essences',
      sub: 'When a recipe wants fire, and any fire will do.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now bottle some fire',
      sub: 'Name it, then say what it’s found in.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Look at what your loot is made of',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    needs: player('A Firebomb takes a glass flask and 3 Fire.'),
    fire: player('Fire is an essence: a quality that items can carry.'),
    sources: player('Coal and ember root hold 1 Fire each. Brimstone holds 2.'),
    swap: player('Wren would rather save the brimstone.'),
    refill: player('Two lumps of coal and an ember root will do instead.'),
    craft: player('That’s 3 Fire again, and it counts just the same.'),
    made: player('One Firebomb. Please don’t shake it.'),
    create: gm(1, 'In the Essence Catalogue, create an essence.'),
    name: gm(1, 'Call it Fire, and give it an icon and a colour.'),
    save: gm(1, 'Save it.'),
    add: gm(2, 'Then add it to your crafting system.'),
    rules: gm(3, 'In Component Rules, open something that burns.'),
    amount: gm(3, 'Brimstone burns well, so it gets 2 Fire.'),
    coal: gm(3, 'Coal gets 1.'),
    draft: gm(4, 'Create a recipe. This one starts with a flask.'),
    ask: gm(4, 'Then, instead of an item, ask for an essence.'),
    three: gm(4, 'It needs 3 Fire, from anywhere.'),
    result: gm(5, 'Add the Firebomb it makes.'),
    enable: gm(5, 'Save it, then switch it on.'),
    finish: { kicker: 'All set', text: 'Anything hot is now an ingredient.' },
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'kindled', tab: 'crafting' });
    take.say('needs');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(3000);
    take.say('fire');
    take.frame(POOL);
    take.hold(3400);
    take.say('sources');
    take.hold(3800);
    take.say('swap');
    await take.click(step('less', 'Brimstone'), { ms: 2200 });
    take.say('refill');
    await take.click(step('more', 'Lump of Coal'), { ms: 400 });
    await take.click(step('more', 'Lump of Coal'), { ms: 700 });
    await take.click(step('more', 'Ember Root'), { ms: 1500 });
    take.say('craft');
    take.hold(2400);
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(':text("Craft complete")', 'the Firebomb was not made');
    take.say('made');
    take.hold(3400);

    take.card('gm', 2800);
    await take.open({ app: MANAGER, state: 'unlit' });
    take.say('create');
    await take.click('#manager-world-nav-essence-catalogue', { ms: 900 });
    await take.click('button:has-text("New essence")', { ms: 700 });
    take.say('name');
    take.frame(REGIONS.pageLeft);
    await take.type('[data-scoped-entry-name]', 'Fire', { clear: true, ms: 400 });
    await take.click('[aria-label^="Change icon"]', { ms: 300 });
    await take.type('[aria-label="Search essence icons"]', 'fire', { ms: 400 });
    await take.click('[role="option"]:text-is("Fire"), [role="option"]:has-text("Fire")', {
      ms: 500,
    });
    await take.click('[data-manager-color-token="peach"]', { ms: 1200 });
    take.say('save');
    take.frame();
    await take.click('[data-world-essence-save]', { ms: 1200 });
    take.say('add');
    await take.reveal('[data-scoped-membership-add]', { margin: 300 });
    take.frame([225, 394, 900]);
    await take.click('[data-scoped-membership-add]', { ms: 2000 });
    take.say('rules');
    take.frame();
    await take.click(RULES, { ms: 1000 });
    take.say('amount');
    await kindle(take, 'Brimstone', 2, 1500);
    take.say('coal');
    await kindle(take, 'Lump of Coal', 1, 1100);

    await take.open({ app: MANAGER, state: 'fuelled' });
    take.say('draft');
    await take.click('#manager-nav-crafting', { ms: 300 });
    await take.click('#manager-crafting-nav-recipes', { ms: 400 });
    await take.click('button:has-text("New recipe")', { ms: 500 });
    take.frame(REGIONS.pageLeft);
    await take.type('#manager-recipe-edit-name', 'Mix Firebomb', {
      clear: true,
      keyMs: 45,
      ms: 250,
    });
    await take.type('#manager-recipe-edit-description', FIREBOMB_NOTE, { keyMs: 35, ms: 700 });
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await ask(take, 'component', 'Flask', 'Glass Flask', 900);
    take.say('ask');
    await ask(take, 'essence', 'Fire', 'Fire', 900);
    take.say('three');
    take.frame(REGIONS.widePage);
    const more = `${PANEL} [data-stepper-increment] >> nth=1`;
    await take.click(more, { ms: 300 });
    await take.click(more, { ms: 1900 });
    take.say('result');
    take.frame(REGIONS.pageLeft);
    await take.click('#recipe-tab-results', { ms: 500 });
    await take.click('[data-recipe-add="result-item"]', { ms: 700 });
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Bomb', { ms: 300 });
    await take.click('[role="option"]:has-text("Firebomb")', { ms: 1200 });
    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(500);
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1600 });
    take.say('finish');
    take.frame();
    take.hold(2600);
    take.card('end', 8000);
  },
};
