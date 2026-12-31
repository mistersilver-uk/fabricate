/**
 * Tutorial 4: one forging recipe whose roll picks the result, first as a player crafts it, then as
 * the GM routes a premade check's outcomes to result sets, then twice more with worse and better luck.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const PANEL = '[role="tabpanel"]';
const CRAFT = '[data-crafting-craft]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const TIERS = '[data-recipe-section="outcome-tiers"]';
const ADD_INGREDIENT = '[data-recipe-add="ingredient"]';
const ADD_RESULT = '[data-recipe-add="result-item"]';
const ASSIGN = '[data-route-sources-assign]';
/** The lower half of the player's open recipe, where its outcomes are. */
const OUTCOMES = [505, 482, 665];
/** The second result set, below the first. */
const SECOND_SET = [225, 393, 900];
/** The roll streams: solid work first, and a botch followed by a masterwork. */
const SOLID_SEED = 1;
const LUCKY_SEED = 9;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 6`, text });
const player = (text) => ({ kicker: 'What players see', text });

/** Pick one option in the newest row or open list, by typing part of its name. */
async function pick(take, typed, option, ms) {
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 350 });
  await take.click(`[role="option"]:has(:text-is("${option}"))`, { ms });
}

export default {
  id: 'let-the-roll-decide',
  notices: [/notification: Your crafting check failed/],
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 4',
      text: 'Let the roll decide',
      sub: 'One recipe, three ways it can go.',
    },
    gm: { kicker: 'GM setup', text: 'Now set it up yourself', sub: 'Six short steps.' },
    roll: {
      kicker: 'Back to the players',
      text: 'Roll to find out',
      sub: 'Risk, variance and a little suspense.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'How lucky do they feel?',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    needs: player('This sword takes steel, leather and 1 gold for the forge.'),
    outcomes: player('What comes out of the fire depends on the roll.'),
    roll: player('So roll!'),
    solid: player('Solid work: one good longsword.'),
    mode: gm(1, 'In Crafting settings, switch to Routed by check.'),
    premade: gm(2, 'This system’s check is ready made: roll a d20.'),
    bands: gm(2, 'Each part of the range is an outcome.'),
    draft: gm(3, 'Create a recipe and name it.'),
    kinds: gm(4, 'Ask for components, tags, essences or currency.'),
    ingredients: gm(4, 'Add the materials.'),
    fee: gm(4, 'Then the coin: 1 gold for the forge.'),
    set: gm(5, 'Add a result set for each outcome that makes something.'),
    assign: gm(5, 'Assign it to the outcome that earns it.'),
    awards: gm(5, 'Give components or currency.'),
    better: gm(5, 'A better roll earns a better sword.'),
    tip: gm(5, 'And why not a tip from a happy patron?'),
    enable: gm(6, 'Save it, then switch it on.'),
    finish: { kicker: 'All set', text: 'Now every sword is a gamble.' },
    again: player('Same recipe, same materials. Feeling lucky?'),
    botched: player('Botched! Steel, leather and gold, all gone.'),
    retry: player('There’s enough for another try.'),
    master: player('A masterwork, and 5 gold from a happy patron.'),
    reward: player('You never know until you roll.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'forge', tab: 'crafting', demoSeed: SOLID_SEED });
    take.say('needs');
    take.hold(700);
    await take.click('.crafting-recipe-row', { ms: 700 });
    take.frame(REGIONS.recipe);
    take.hold(3300);
    take.say('outcomes');
    take.frame(OUTCOMES);
    await take.move(TIERS);
    take.hold(3800);
    take.say('roll');
    take.frame(REGIONS.recipe);
    await take.click(CRAFT, { ms: 200 });
    take.frame(REGIONS.prompt);
    take.hold(900);
    await take.move(ROLL);
    take.hold(700);
    take.frame(REGIONS.recipeAndRun);
    await take.click(ROLL, { ms: 300 });
    await take.expect(':text("Craft complete")', 'the first roll was not solid work');
    take.say('solid');
    take.hold(3300);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'unforged' });
    take.say('mode');
    take.hold(700);
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('#manager-crafting-nav-settings', { ms: 600 });
    take.frame(REGIONS.pageLeft);
    await take.click('[data-crafting-resolution-mode-option="routedByCheck"]', { ms: 900 });
    take.frame(REGIONS.widePage);
    await take.click('button:has-text("Switch to Routed by check")', { ms: 1300 });
    take.say('premade');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 500 });
    take.frame(REGIONS.page);
    take.hold(2200);
    take.say('bands');
    await take.click('[data-checks-section-button="outcomes"]', { ms: 400 });
    take.frame([225, 293, 1080]);
    take.hold(3600);

    take.say('draft');
    take.frame();
    await take.click('#manager-crafting-nav-recipes', { ms: 600 });
    await take.click('button:has-text("New recipe")', { ms: 700 });
    take.frame(REGIONS.pageLeft);
    await take.type('#manager-recipe-edit-name', 'Forge Longsword', { clear: true, ms: 800 });
    take.say('kinds');
    await take.click('#recipe-tab-ingredients', { ms: 600 });
    await take.click(ADD_INGREDIENT, { ms: 2900 });
    take.say('ingredients');
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await pick(take, 'Steel', 'Steel Ingot', 500);
    take.frame(REGIONS.widePage);
    await take.click(`${PANEL} [data-stepper-increment]`, { ms: 700 });
    await take.click(ADD_INGREDIENT, { ms: 300 });
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await pick(take, 'Leather', 'Leather Scraps', 900);
    take.say('fee');
    await take.click(ADD_INGREDIENT, { ms: 500 });
    await take.click('[data-menu-item="ingredient-currency"]', { ms: 300 });
    await pick(take, 'Gold', 'Gold', 1900);

    take.say('set');
    take.frame(REGIONS.pageLeft);
    await take.click('#recipe-tab-results', { ms: 600 });
    await take.click('[data-recipe-add="result-set"]', { ms: 1500 });
    take.say('assign');
    await take.click(ASSIGN, { ms: 900 });
    await take.click('[role="option"]:has-text("Solid work")', { ms: 900 });
    await take.press('Escape', { ms: 900 });
    take.say('awards');
    await take.click(ADD_RESULT, { ms: 2700 });
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await pick(take, 'Long', 'Longsword', 1300);
    take.say('better');
    take.frame(SECOND_SET);
    await take.click('[data-recipe-add="result-set"]', { ms: 500 });
    await take.reveal(`${ADD_RESULT} >> nth=1`, { margin: 200 });
    await take.click(`${ASSIGN} >> nth=1`, { ms: 500 });
    await take.click('[role="option"]:has-text("Masterwork")', { ms: 500 });
    await take.press('Escape', { ms: 300 });
    await take.click(`${ADD_RESULT} >> nth=1`, { ms: 400 });
    await take.click('[data-menu-item="result-component"]', { ms: 300 });
    await pick(take, 'Master', 'Masterwork Longsword', 900);
    take.say('tip');
    await take.click(`${ADD_RESULT} >> nth=1`, { ms: 500 });
    await take.click('[data-menu-item="result-currency"]', { ms: 300 });
    await pick(take, 'Gold', 'Gold', 500);
    take.frame(REGIONS.widePage);
    await take.type('[data-stepper-input] >> nth=2', '5', { clear: true, ms: 1700 });
    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(700);
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1700 });
    take.say('finish');
    take.frame();
    take.hold(2600);

    take.card('roll', 2800);
    await take.open({ app: PLAYER, state: 'forge', tab: 'crafting', demoSeed: LUCKY_SEED });
    take.say('again');
    await take.click('.crafting-recipe-row', { ms: 400 });
    take.frame(REGIONS.recipe);
    take.hold(1500);
    await take.click(CRAFT, { ms: 200 });
    take.frame(REGIONS.prompt);
    take.hold(700);
    await take.move(ROLL);
    take.hold(900);
    take.frame(REGIONS.recipeAndRun);
    await take.click(ROLL, { ms: 300 });
    await take.expect(':text("Craft failed")', 'the second roll was not a botch');
    take.say('botched');
    take.hold(3500);
    take.say('retry');
    await take.click(CRAFT, { ms: 200 });
    take.frame(REGIONS.prompt);
    take.hold(700);
    await take.move(ROLL);
    take.hold(1100);
    take.frame(REGIONS.recipeAndRun);
    await take.click(ROLL, { ms: 300 });
    await take.expect(':text("Craft complete")', 'the third roll was not a success');
    take.say('master');
    take.hold(900);
    take.frame(OUTCOMES);
    take.hold(3600);
    take.say('reward');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 700 });
    await take.click('.inventory-card:has-text("Masterwork") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3000);
    take.card('end', 8000);
  },
};
