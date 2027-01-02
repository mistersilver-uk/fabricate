/**
 * Tutorial 14: Iterative crafting. One blade worked over several sessions, a choice of action each
 * time, and a Shape that decides how good it is. Then the GM builds the counters, the actions, the
 * session supply, the finish line and a result for each Shape.
 */
import { WORKSHOP_NOTES } from '../../tests/view-lab/demo/tutorialWorkshop.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, openCraftingSettings, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const STOKE = 'button[aria-label="Stoke the forge"]';
const SHAPE = '[data-iterative-counter="shape"]';
const BLOWS = '[data-iterative-counter="blows"]';
const HAMMER = 'button[aria-label="Hammer the blade"]';
/** The whole piece of work: its last result, its counters and its actions. */
const WORK = [415, 98, 1175];
/** A miss on the first swing, then three that land. */
const SEED = 35;
const ICON = '[data-iterative-editor] .essence-icon-picker-trigger';
const END = '[data-iterative-step-end]';
const EFFECT = '[data-iterative-effect]';
const OUTCOME = (index) => `[data-outcome-name] >> nth=${index}`;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 7`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'craft-over-many-sessions',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 14',
      text: 'Craft over many sessions',
      sub: 'Your choices decide how it turns out. Here, an Ebonblade.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now light your own forge',
      sub: 'Counters to track, actions to choose, and three ways it can end.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Craft across many sessions',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    sword: player('A lich needs slaying, and that takes an Ebonblade.'),
    work: player('Shape decides what comes out: a masterwork, a sword, or scrap.'),
    goal: player('The iron can only take four blows.'),
    stoke: player('It has to be hot first, so stoke the forge.'),
    hot: player('That’s 3 Heat, for one session’s work.'),
    swing: player('Each blow costs 1 Heat, and needs a good roll.'),
    miss: player('A glancing blow. One gone, and no Shape to show for it.'),
    again: player('Swing again, while it’s hot.'),
    hit: player('That one landed. Shape goes up.'),
    tired: player('Wren had three sessions saved up, and they’re all used.'),
    days: player('Three days later, Wren’s back at the anvil.'),
    third: player('Shape 2. It’s a sword now, with one blow left.'),
    cold: player('But the forge is cold, so stoke it again.'),
    last: player('One blow decides if it’s a masterwork.'),
    done: player('Shape 3. A masterwork Ebonblade.'),
    mode: gm(1, 'In Crafting settings, pick Iterative.'),
    counters: gm(1, 'Add a counter for everything the work keeps track of.'),
    check: gm(2, 'In Checks, name what a bad and a good roll mean.'),
    action: gm(3, 'Now the actions. The first one heats the forge.'),
    warm: gm(3, 'Its effect adds 3 Heat.'),
    second: gm(4, 'The second one swings the hammer.'),
    cost: gm(4, 'It costs 1 Heat and one of the blows…'),
    rolls: gm(4, '…it rolls the crafting check…'),
    shape: gm(4, '…and a success adds 1 Shape.'),
    supply: gm(5, 'In Sessions, decide how often players can work.'),
    daily: gm(5, 'Here it’s one a day, and up to three saved.'),
    recipe: gm(6, 'Create the recipe. It starts with three ingots.'),
    track: gm(6, 'Add the counters. Four blows to start with.'),
    finish: gm(6, 'It’s finished when the blows run out and Shape is at least 2.'),
    fails: gm(6, 'If the blows run out before that, it fails.'),
    result: gm(7, 'Now the results. Shape 3 or more makes the masterwork.'),
    plain: gm(7, 'Shape 2 makes the ordinary Ebonblade.'),
    scrap: gm(7, 'And a failure leaves a shattered blade.'),
    enable: gm(7, 'Save it, switch it on, and find a lich.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'legend', tab: 'crafting', demoSeed: SEED });
    take.say('sword');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(1300);
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', { ms: 1100 });
    take.frame();
    await take.click('[data-player-nav-tab="journal"]', { ms: 500 });
    take.say('work');
    take.frame(WORK);
    await take.move(':text("Shape ≥ 3")');
    take.hold(3300);
    take.say('goal');
    await take.move(BLOWS);
    take.hold(2400);
    take.say('stoke');
    await take.reveal(STOKE, { margin: 470 });
    await take.click(STOKE, { ms: 1500 });
    take.say('hot');
    await take.reveal(STOKE, { margin: 470 });
    await take.move('[data-iterative-counter="heat"]');
    take.hold(2100);
    take.say('swing');
    await take.move(HAMMER);
    take.hold(1900);
    const swing = async (ms) => {
      await take.click(HAMMER, { ms: 600, into: REGIONS.prompt });
      await take.click(ROLL, { ms, into: WORK });
      await take.reveal(HAMMER, { margin: 470, steps: 6 });
    };
    await swing(400);
    await take.expect(':text("Glancing blow")', 'the first swing did not miss');
    take.say('miss');
    await take.move(BLOWS);
    take.hold(2900);
    take.say('again');
    await swing(400);
    await take.expect(':text("Good strike")', 'the second swing did not land');
    take.say('hit');
    await take.move(SHAPE);
    take.hold(2500);
    take.say('tired');
    take.frame();
    take.hold(2100);
    take.say('days');
    await take.passDays(3);
    take.hold(2100);
    take.frame(WORK);
    await swing(400);
    take.say('third');
    await take.move(SHAPE);
    take.hold(2900);
    take.say('cold');
    await take.click(STOKE, { ms: 1300 });
    await take.reveal(HAMMER, { margin: 470, steps: 6 });
    take.say('last');
    await take.move(HAMMER);
    take.hold(1700);
    await take.click(HAMMER, { ms: 700, into: REGIONS.prompt });
    await take.click(ROLL, { ms: 1500, into: WORK });
    take.say('done');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Ebonblade") .inventory-card-button', { ms: 300 });
    await take.expect(':text("Masterwork Ebonblade")', 'the blade was not a masterwork');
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
    await take.type('[data-iterative-counter-name]:visible', 'Shape', { clear: true, ms: 500 });
    await take.click('[data-iterative-add-counter]', { ms: 300 });
    await take.type('[data-iterative-counter-name]:visible', 'Blows left', {
      clear: true,
      ms: 1100,
    });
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
    await take.type('[data-iterative-amount="cost"]', '1', { clear: true, ms: 600 });
    await take.click('[data-iterative-add-cost]', { ms: 400 });
    await take.click('[data-iterative-cost-counter] >> nth=1', { ms: 300 });
    await take.click('[role="option"]:has-text("Blows left")', { ms: 300 });
    await take.type('[data-iterative-amount="cost"] >> nth=1', '1', { clear: true, ms: 1300 });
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
    await draftRecipe(take, 'Craft an Ebonblade', WORKSHOP_NOTES.LEGEND);
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await addComponent(take, 'ingredient', ['Iron', 'Black Iron Ingot'], { amount: 3, ms: 900 });
    take.say('track');
    await take.click('#recipe-tab-overview', { ms: 400 });
    await take.reveal('[data-iterative-counters-add-all]', { margin: 220 });
    await take.click('[data-iterative-counters-add-all]', { ms: 600 });
    await take.type('[data-iterative-counter-start] >> nth=2', '4', { clear: true, ms: 1300 });
    take.say('finish');
    await take.reveal(END, { margin: 160 });
    take.hold(500);
    await endRule(take, 'success', 0, 'Blows left', 'at most', '0');
    await endRule(take, 'success', 1, 'Shape', 'at least', '2');
    take.hold(1200);
    take.say('fails');
    await take.reveal('[data-iterative-step-end="failure"]', { margin: 420 });
    await endRule(take, 'failure', 0, 'Blows left', 'at most', '0');
    take.hold(1200);
    take.say('result');
    await take.reveal('#recipe-tab-results', { margin: 60 });
    await take.click('#recipe-tab-results', { ms: 400 });
    await resultSet(take, 0, 'Masterwork', 'Masterwork Ebonblade', { shape: '3' });
    take.say('plain');
    await resultSet(take, 1, 'Ebonblade', 'Ebonblade', { shape: '2' });
    take.say('scrap');
    await resultSet(take, 2, 'Shattered', 'Shattered Blade', { end: 'failure' });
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

/** Add the `nth` rule to one of the step's two endings: a counter, a comparison and an amount. */
async function endRule(take, end, nth, counter, op, value) {
  const list = `[data-iterative-step-end="${end}"]`;
  await take.click(`${list} [data-rule-row-preset]`, { ms: 400 });
  await take.click(`${list} [data-counter-rule-source] >> nth=${nth}`, { ms: 300 });
  await take.click(`[role="option"]:has-text("${counter}")`, { ms: 300 });
  await compare(take, `${list} [data-counter-rule-op] >> nth=${nth}`, op);
  await take.type(`${list} [data-counter-rule-value] >> nth=${nth}`, value, {
    clear: true,
    ms: 500,
  });
}

/** Pick a comparison; "at least" is the one a new rule starts with. */
async function compare(take, trigger, op) {
  if (op === 'at least') return;
  await take.click(trigger, { ms: 300 });
  await take.click(`[role="option"]:has-text("${op}")`, { ms: 400 });
}

/** Add a result set, say when it is produced, and put its item in it. */
async function resultSet(take, nth, name, item, { end = 'success', shape = null }) {
  const set = `[data-iterative-result-set] >> nth=${nth}`;
  await take.click('[data-recipe-add="result-set"]', { ms: 400 });
  await take.reveal(set, { margin: 60 });
  await take.type(`[data-iterative-result-set-name] >> nth=${nth}`, name, {
    clear: true,
    keyMs: 40,
    ms: 300,
  });
  await take.click(`${set} >> [data-produced-when-add]`, { ms: 400 });
  if (end === 'failure') await take.click(`${set} >> [data-produced-when-end="failure"]`);
  if (shape) {
    await take.click(`${set} >> [data-produced-when-counter]`, { ms: 300 });
    await take.click('[role="option"]:has-text("Shape")', { ms: 300 });
    await take.type(`${set} >> [data-produced-when-value]`, shape, { clear: true, ms: 700 });
  }
  await addComponent(take, 'result', [item, item], { nth, ms: 1100 });
}
