/**
 * Tutorial 14: Iterative crafting. One sword worked over several evenings, a choice of action each
 * time, then the GM builds the counters, the actions, the session supply and the finish line.
 */
import { WORKSHOP_NOTES } from '../../tests/view-lab/demo/tutorialWorkshop.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, openCraftingSettings, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const STOKE = 'button[aria-label="Stoke the forge"]';
const HAMMER = 'button[aria-label="Hammer the blade"]';
/** The whole piece of work: its last result, its counters and its actions. */
const WORK = [180, 98, 1420];
/** A miss on the first swing, then three that land. */
const SEED = 35;
const ICON = '[data-iterative-editor] .essence-icon-picker-trigger';
const EFFECT = '[data-iterative-effect]';
const OUTCOME = (index) => `[data-outcome-name] >> nth=${index}`;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 6`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'craft-over-many-sessions',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 14',
      text: 'Craft over many sessions',
      sub: 'Big projects, a little at a time. Here, a sword.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now light your own forge',
      sub: 'Counters to track, actions to choose, and a finish line.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Craft across many sessions',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    sword: player('Three steel ingots, and one very ambitious sword.'),
    work: player('Wren picks what to do each session, and has three saved up.'),
    goal: player('The sword’s finished when Shape reaches 3.'),
    stoke: player('Cold steel won’t move, so stoke the forge.'),
    hot: player('That’s 3 Heat to spend.'),
    swing: player('Each swing costs 1 Heat and takes a roll.'),
    miss: player('A glancing blow. The heat’s spent, and nothing moved.'),
    again: player('Swing again, while it’s hot.'),
    hit: player('That one landed. Shape goes up.'),
    tired: player('Out of sessions. Time for bed.'),
    days: player('Three days later, Wren’s back at the anvil.'),
    third: player('Hammer, stoke, and one last swing.'),
    done: player('Dawnbreaker. It only took a week.'),
    mode: gm(1, 'In Crafting settings, pick Iterative.'),
    counters: gm(1, 'Add a counter for everything the work keeps track of.'),
    check: gm(2, 'In Checks, name what a bad and a good roll mean.'),
    action: gm(3, 'Now the actions. The first one heats the forge.'),
    warm: gm(3, 'Its effect adds 3 Heat.'),
    second: gm(4, 'The second one swings the hammer.'),
    cost: gm(4, 'It costs 1 Heat…'),
    rolls: gm(4, '…it rolls the crafting check…'),
    shape: gm(4, '…and a success adds 1 Shape.'),
    supply: gm(5, 'In Sessions, decide how often players can work.'),
    daily: gm(5, 'Here it’s one a day, and up to three saved.'),
    recipe: gm(6, 'Create the recipe. It starts with three ingots.'),
    result: gm(6, 'It makes one legendary sword.'),
    track: gm(6, 'Add both counters, and give Shape a target of 3.'),
    finish: gm(6, 'It’s finished when Shape is at least 3.'),
    enable: gm(6, 'Save it, switch it on, and clear your evenings.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'legend', tab: 'crafting', demoSeed: SEED });
    take.say('sword');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(1300);
    await take.click('[data-crafting-craft]', { ms: 1100 });
    take.say('work');
    take.frame();
    await take.click('[data-player-nav-tab="journal"]', { ms: 500 });
    take.frame(WORK);
    take.hold(2500);
    take.say('goal');
    await take.move('[data-iterative-counter="shape"]');
    take.hold(2400);
    take.say('stoke');
    await take.click(STOKE, { ms: 1500 });
    take.say('hot');
    await take.move('[data-iterative-counter="heat"]');
    take.hold(1900);
    take.say('swing');
    await take.move(HAMMER);
    take.hold(1700);
    const swing = async (ms) => {
      await take.click(HAMMER, { ms: 600, into: REGIONS.prompt });
      await take.click(ROLL, { ms, into: WORK });
    };
    await swing(400);
    await take.expect(':text("Glancing blow")', 'the first swing did not miss');
    take.say('miss');
    take.hold(2700);
    take.say('again');
    await swing(400);
    await take.expect(':text("Good strike")', 'the second swing did not land');
    take.say('hit');
    take.hold(2500);
    take.say('tired');
    take.hold(2100);
    take.say('days');
    take.frame();
    await take.passDays(3);
    take.hold(2100);
    take.say('third');
    take.frame(WORK);
    await swing(900);
    await take.click(STOKE, { ms: 700 });
    await swing(1100);
    take.say('done');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Dawnbreaker") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3000);

    take.card('gm', 2900);
    await take.open({ app: MANAGER, state: 'unforgedLegend' });
    take.say('mode');
    await openCraftingSettings(take);
    take.frame(REGIONS.widePage);
    await take.click('[data-crafting-resolution-mode-option="iterative"]', { ms: 1500 });
    take.say('counters');
    take.frame();
    await take.click('[data-iterative-new-counter]', { ms: 300 });
    take.frame(REGIONS.widePage);
    await take.type('[data-iterative-counter-name]:visible', 'Heat', { clear: true, ms: 500 });
    await take.click('[data-iterative-add-counter]', { ms: 300 });
    await take.type('[data-iterative-counter-name]:visible', 'Shape', { clear: true, ms: 1100 });
    take.say('check');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 500 });
    take.frame(REGIONS.page);
    await take.click('[data-checks-section-button="outcomes"]', { ms: 500 });
    await take.type(OUTCOME(0), 'Glancing blow', { clear: true, keyMs: 40, ms: 400 });
    await take.type(OUTCOME(1), 'Good strike', { clear: true, keyMs: 40, ms: 900 });
    take.frame();
    await take.click('button:has-text("Save checks")', { ms: 700 });

    take.say('action');
    await take.click('#manager-nav-crafting', { ms: 300 });
    await take.click('#manager-crafting-nav-actions', { ms: 400 });
    await take.click('[data-iterative-new-action]', { ms: 400 });
    take.frame(REGIONS.widePage);
    await pickIcon(take, 'Fire');
    await describe(take, 'Stoke the forge', WORKSHOP_NOTES.STOKE);
    take.say('warm');
    await addEffect(take, 'Heat', '3');
    take.frame();
    await take.click('[data-iterative-action-save]', { ms: 700 });
    take.say('second');
    await take.click('#manager-crafting-nav-actions', { ms: 300 });
    await take.click('[data-iterative-new-action]', { ms: 400 });
    take.frame(REGIONS.widePage);
    await pickIcon(take, 'Hammer');
    await describe(take, 'Hammer the blade', WORKSHOP_NOTES.HAMMER);
    take.say('cost');
    await take.reveal('[data-iterative-add-cost]', { margin: 200 });
    await take.click('[data-iterative-add-cost]', { ms: 400 });
    await take.type('[data-iterative-amount="cost"]', '1', { clear: true, ms: 1300 });
    take.say('rolls');
    await take.click('[data-iterative-check-option="roll"]', { ms: 1500 });
    take.say('shape');
    await addEffect(take, 'Shape', '1', async () => {
      await take.click('[data-iterative-effect-success="yes"]', { ms: 700 });
    });
    take.frame();
    await take.click('[data-iterative-action-save]', { ms: 700 });

    take.say('supply');
    await take.click('#manager-crafting-nav-sessions', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.click('[data-iterative-supply-mode="time"]', { ms: 1400 });
    take.say('daily');
    await take.click('[data-iterative-supply-unit="days"]', { ms: 500 });
    await take.click('[data-iterative-supply-bank="limited"]', { ms: 400 });
    await take.type('[data-iterative-supply-bank-limit]', '3', { clear: true, ms: 300 });
    await take.press('Tab', { ms: 400 });
    for (const ms of [200, 200, 1200]) {
      await take.click('[data-iterative-supply-start] [data-stepper-increment]', { ms });
    }

    take.say('recipe');
    take.frame();
    await take.click('#manager-crafting-nav-recipes', { ms: 400 });
    await draftRecipe(take, 'Forge Dawnbreaker', WORKSHOP_NOTES.LEGEND);
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await addComponent(take, 'ingredient', ['Steel', 'Steel Ingot'], { amount: 3, ms: 900 });
    take.say('result');
    await take.click('#recipe-tab-results', { ms: 400 });
    await take.click('[data-recipe-add="result-set"]', { ms: 400 });
    await addComponent(take, 'result', ['Dawn', 'Dawnbreaker'], { ms: 1100 });
    take.say('track');
    await take.click('#recipe-tab-overview', { ms: 400 });
    await take.reveal('[data-iterative-counters-add-all]', { margin: 220 });
    await take.click('[data-iterative-counters-add-all]', { ms: 600 });
    await take.type('[data-iterative-counter-target] >> nth=1', '3', { clear: true, ms: 1100 });
    take.say('finish');
    await take.reveal('[data-iterative-step-end]', { margin: 160 });
    take.hold(500);
    await finishLine(take);
    take.say('enable');
    await saveAndEnable(take, { ms: 2600 });
    take.card('end', 8000);
  },
};

async function pickIcon(take, name) {
  await take.click(ICON, { ms: 300 });
  await take.type('input:focus', name, { ms: 300 });
  await take.click(`[role="option"]:has(:text-is("${name}"))`, { ms: 300 });
}

async function describe(take, label, note) {
  await take.type('[data-iterative-action-label]', label, { keyMs: 40, ms: 200 });
  await take.type('[data-iterative-action-description]', note, { keyMs: 30, ms: 900 });
}

/** Add an effect that raises one counter, with any condition set in between. */
async function addEffect(take, counter, amount, condition = null) {
  await take.reveal('[data-iterative-add-effect]', { margin: 160 });
  await take.click('[data-iterative-add-effect]', { ms: 400 });
  await take.reveal(EFFECT, { margin: 60 });
  await condition?.();
  await take.click('[data-iterative-effect-counter]', { ms: 300 });
  await take.click(`[role="option"]:has-text("${counter}")`, { ms: 300 });
  await take.type(`${EFFECT} [data-iterative-amount="effect"]`, amount, { clear: true, ms: 1400 });
}

/** Success once Shape reaches its target. */
async function finishLine(take) {
  const END = '[data-iterative-step-end]';
  await take.click(`${END} [data-rule-row-preset]`, { ms: 400 });
  await take.click(`${END} [data-counter-rule-source]`, { ms: 300 });
  await take.click('[role="option"]:has-text("Shape")', { ms: 300 });
  await take.type(`${END} [data-counter-rule-value]`, '3', { clear: true, ms: 1800 });
}
