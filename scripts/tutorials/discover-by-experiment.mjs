/**
 * Tutorial 3: a player finds a secret alchemy recipe by mixing things, the GM sets one up, then a
 * premade check makes a match a roll whose failure still teaches the recipe.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const PANEL = '[role="tabpanel"]';
const BREW = '[data-alchemy-brew]';
const KNOWN = '[data-alchemy-recipe]';
const LEARN = '[data-alchemy-behaviour] button[aria-pressed]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
/** The count of recipes the character has yet to find. */
const SECRET_COUNT = [80, 520, 660];
/** The roll stream that fails the first brew and passes the second. */
const SEED = 9;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const check = (step, text) => ({ kicker: `Add a roll · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });
const reagent = (id) => `[data-alchemy-inventory-row="${id}"]`;
const ROOT = reagent('tut-ember-root');
const HONEY = reagent('tut-honey');
const TOADSTOOL = reagent('tut-toadstool');
const BANNER = '[data-alchemy-banner]';

/** Add one component to the open recipe's ingredients or results, by typing part of its name. */
async function pick(take, typed, name, ms) {
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 400 });
  await take.click(`[role="option"]:has-text("${name}")`, { ms });
}

export default {
  id: 'discover-by-experiment',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 3',
      text: 'Discover recipes by experiment',
      sub: 'Mix things together. See what happens.',
    },
    gm: { kicker: 'GM setup', text: 'Now hide your own', sub: 'Five short steps.' },
    check: {
      kicker: 'Optional',
      text: 'Let the dice decide',
      sub: 'Add risk, variance and a little suspense.',
    },
    roll: {
      kicker: 'Back to the players',
      text: 'Roll to find out',
      sub: 'Same secrets, new stakes.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'What will they find?',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    bench: player('In Alchemy, nobody hands you the recipes.'),
    secrets: player('You only know how many are left to find.'),
    mix: player('Pick some ingredients and experiment.'),
    fizzle: player('It fizzles, and the ingredients are gone.'),
    again: player('Try something else: ember root and wild honey.'),
    found: player('Discovered! That makes a Fire Breath Potion.'),
    known: player('Now it’s a known recipe. Click it to fill the bench.'),
    left: player('One secret still to find.'),
    mode: gm(1, 'In Crafting settings, switch the system to Alchemy.'),
    global: gm(1, 'Keep visibility on Global: players learn by brewing.'),
    draft: gm(2, 'Create a recipe and name it.'),
    kinds: gm(3, 'Ask for components, tags, essences or currency.'),
    ingredients: gm(3, 'Add the secret ingredients.'),
    awards: gm(4, 'Give components, currency or recipe knowledge.'),
    result: gm(4, 'Add what they make.'),
    enable: gm(5, 'Save it, then switch it on.'),
    finish: { kicker: 'All set', text: 'Your players can start experimenting.' },
    premade: check(1, 'This system’s check is ready made. Switch it on.'),
    odds: check(1, 'A matching brew now needs 12 or more on a d20.'),
    learn: check(2, 'Keep this on, and even a failed brew teaches the recipe.'),
    saved: check(3, 'Save, and every match is a roll.'),
    remix: player('The same mix, but now it takes a roll.'),
    clue: player('Only a real recipe asks for one. That’s a clue!'),
    failed: player('Failed! But now they know the recipe.'),
    retry: player('Fill the bench and roll again.'),
    brewed: player('Brewed! You never know until you roll.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'secrets', tab: 'alchemy' });
    take.say('bench');
    take.hold(2600);
    take.say('secrets');
    take.frame(SECRET_COUNT);
    take.hold(3000);
    take.say('mix');
    take.frame(REGIONS.bench);
    take.hold(500);
    await take.click(TOADSTOOL, { ms: 700 });
    await take.click(ROOT, { ms: 1100 });
    await take.click(BREW, { ms: 200 });
    await take.expect(BANNER, 'the first mix reported nothing');
    await take.expect('[data-alchemy-zero-known]', 'the first mix discovered something');
    take.say('fizzle');
    take.hold(3000);
    take.say('again');
    await take.click(ROOT, { ms: 700 });
    await take.click(HONEY, { ms: 1300 });
    await take.click(BREW, { ms: 200 });
    await take.expect(KNOWN, 'the second mix discovered nothing');
    take.say('found');
    take.frame(REGIONS.benchAndKnown);
    take.hold(3400);
    take.say('known');
    await take.click(KNOWN, { ms: 3000 });
    take.say('left');
    take.frame(SECRET_COUNT);
    take.hold(2600);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'unwritten' });
    take.say('mode');
    take.hold(900);
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('#manager-crafting-nav-settings', { ms: 700 });
    take.frame(REGIONS.pageLeft);
    await take.click('[data-crafting-resolution-mode-option="alchemy"]', { ms: 900 });
    take.frame(REGIONS.widePage);
    await take.click('button:has-text("Switch to Alchemy")', { ms: 1200 });
    take.say('global');
    take.frame([225, 390, 900]);
    await take.move('[data-crafting-visibility-mode-option="global"]');
    take.hold(3000);

    take.say('draft');
    take.frame();
    await take.click('#manager-crafting-nav-recipes', { ms: 600 });
    await take.click('button:has-text("New recipe")', { ms: 700 });
    take.frame(REGIONS.pageLeft);
    await take.type('#manager-recipe-edit-name', 'Fire Breath Potion', { clear: true, ms: 800 });
    take.say('kinds');
    await take.click('#recipe-tab-ingredients', { ms: 600 });
    await take.click('[data-recipe-add="ingredient"]', { ms: 2900 });
    take.say('ingredients');
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await pick(take, 'Ember', 'Ember Root', 700);
    await take.click('[data-recipe-add="ingredient"]', { ms: 400 });
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await pick(take, 'Honey', 'Wild Honey', 1500);
    take.say('awards');
    await take.click('#recipe-tab-results', { ms: 600 });
    await take.click('[data-recipe-add="result-item"]', { ms: 2900 });
    take.say('result');
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await pick(take, 'Fire', 'Fire Breath', 1600);
    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(700);
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1900 });
    take.say('finish');
    take.frame();
    take.hold(2400);

    take.card('check', 3200);
    await take.open({ app: MANAGER, state: 'uncheckedSecrets' });
    take.say('premade');
    take.hold(700);
    await take.click('#manager-nav-checks', { ms: 1300 });
    await take.click('button:has-text("Turn this check on")', { ms: 1100 });
    take.say('odds');
    // The odds, in the inspector.
    take.frame([960, 530, 640]);
    take.hold(3200);
    take.say('learn');
    take.frame();
    await take.click('[data-checks-section-button="on-failure"]', { ms: 400 });
    await take.reveal('[data-alchemy-behaviour]', { margin: 20 });
    take.frame(REGIONS.page);
    await take.move(LEARN);
    take.hold(3400);
    take.say('saved');
    take.frame();
    await take.click('button:has-text("Save checks")', { ms: 2000 });

    take.card('roll', 2600);
    await take.open({ app: PLAYER, state: 'rolledSecrets', tab: 'alchemy', demoSeed: SEED });
    take.say('remix');
    take.hold(700);
    take.frame(REGIONS.bench);
    await take.click(ROOT, { ms: 600 });
    await take.click(HONEY, { ms: 900 });
    await take.click(BREW, { ms: 200 });
    take.say('clue');
    take.frame(REGIONS.prompt);
    take.hold(2600);
    await take.move(ROLL);
    take.hold(500);
    take.frame(REGIONS.benchAndKnown);
    await take.click(ROLL, { ms: 300 });
    await take.expect('[data-alchemy-banner-status="check-failed"]', 'the first roll passed');
    await take.expect(KNOWN, 'the failed brew taught nothing');
    take.say('failed');
    take.hold(3600);
    take.say('retry');
    await take.click(KNOWN, { ms: 900 });
    take.frame();
    await take.click(BREW, { ms: 200 });
    take.frame(REGIONS.prompt);
    take.hold(700);
    await take.move(ROLL);
    take.hold(700);
    take.frame(REGIONS.benchAndKnown);
    await take.click(ROLL, { ms: 300 });
    await take.expect(reagent('tut-fire-breath'), 'the second brew made nothing');
    take.say('brewed');
    take.frame(REGIONS.bench);
    take.hold(3600);
    take.card('end', 8000);
  },
};
