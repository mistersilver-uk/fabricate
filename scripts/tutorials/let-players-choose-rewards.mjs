/**
 * Tutorial 20: Choices in the results. A dragon's chest whose treasure the player picks in the
 * Journal, then the same chest left to a roll, then both built by the GM from one result.
 */
import { CHOICE_NOTES } from '../../tests/view-lab/demo/tutorialChoices.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, pickOption, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
/** The player's open recipe down to what it makes. */
const PREVIEW = [920, 325, 675];
/** The waiting run: its heading and the reward tiles. */
const REWARD = [415, 98, 1175];
const REWARD_CLOSE = [425, 170, 860];
const TILE = (name) => `[data-award-choice-id] button[aria-label*="${name}"]`;
/** A roll that finds the shield. */
const SEED = 1;
const ROW = (name) => `.fabricate-picker-row:has-text("${name}")`;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });
const dice = (text) => ({ kicker: 'Rolled rewards', text });

export default {
  id: 'let-players-choose-rewards',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 20',
      text: 'Let players choose their reward',
      sub: 'Or leave it to the dice. Here, with a dragon’s chest.',
    },
    dice: {
      kicker: 'Rolled rewards',
      text: 'Or let the dice decide',
      sub: 'The same chest, with no say in what comes out.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now fill your own chest',
      sub: 'One result, several rewards, and who gets to choose.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Rewards worth choosing',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    chest: player('A dragon’s chest, and the key she was sleeping on.'),
    offer: player('There’s plenty inside, but Wren only gets one.'),
    open: player('Unlock it, and the reward waits in the Journal.'),
    pick: player('A sword, a shield, or a ruby with 50 gold.'),
    take: player('The rent’s due, so Wren takes the ruby and the gold.'),
    claim: player('Nothing’s handed over until it’s claimed.'),
    pack: player('One very large ruby. The gold goes in the purse.'),
    byRoll: dice('This time, a roll picks one of the three.'),
    lucky: dice('Turn the key, and hope.'),
    found: dice('The shield. The next dragon won’t like that.'),
    draft: gm(1, 'Start a recipe that takes the chest and its key.'),
    first: gm(2, 'Add the sword as a result.'),
    or: gm(2, 'To offer something else instead, press “or…”.'),
    second: gm(2, 'That’s the shield. Now add a third, the ruby.'),
    and: gm(3, 'Press “and” to put some gold with the ruby.'),
    together: gm(3, 'Pick the ruby, and you get both.'),
    who: gm(3, 'Players choose, and they get any one of these.'),
    more: gm(3, '“Up to” would let them take more than one.'),
    enable: gm(3, 'Save it and switch it on. The chest’s ready.'),
    rolled: gm(4, 'For a surprise, switch the group to Rolled.'),
    formula: gm(4, 'Choose the dice. A d6 will do.'),
    ranges: gm(4, 'Then give each reward its numbers.'),
    rare: gm(4, 'Fewer numbers make a rarer prize.'),
    save: gm(4, 'Save again, and the dice take over.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'hoard', tab: 'crafting' });
    take.say('chest');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(2700);
    take.say('offer');
    take.frame(PREVIEW);
    await take.move(':text("You choose one of")');
    take.hold(3000);
    take.say('open');
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 1500 });
    take.frame();
    await take.click('button:has-text("Open in Journal")', { ms: 600 });
    take.say('pick');
    take.frame(REWARD_CLOSE);
    for (const name of ['Dragonbane', 'Shield', 'Ruby']) {
      await take.move(TILE(name));
      take.hold(1000);
    }
    take.say('take');
    await take.click(TILE('Ruby'), { ms: 2300 });
    take.say('claim');
    take.frame(REWARD);
    await take.click('[data-award-confirm]', { ms: 500 });
    await take.expect('[data-award-outcome="claimed"]', 'the reward was not claimed');
    take.hold(2500);
    take.say('pack');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Ruby") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(2900);

    take.card('dice', 2800);
    await take.open({ app: PLAYER, state: 'rolledHoard', tab: 'crafting', demoSeed: SEED });
    take.say('byRoll');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(PREVIEW);
    await take.move(':text("One of these, by roll")');
    take.hold(2700);
    take.say('lucky');
    take.frame(REGIONS.recipeAndRun);
    await take.move(CRAFT);
    take.hold(1200);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(':text("Craft complete")', 'the chest did not open');
    await take.expect(':text("Scaleguard Shield") >> nth=1', 'the roll missed the shield');
    take.say('found');
    take.hold(3000);

    take.card('gm', 2700);
    await take.open({ app: MANAGER, state: 'unguarded' });
    take.say('draft');
    await take.click('#manager-nav-crafting', { ms: 400 });
    await draftRecipe(take, 'Unlock the Dragon’s Chest', CHOICE_NOTES.CHEST);
    await take.click('#recipe-tab-ingredients', { ms: 500 });
    await addComponent(take, 'ingredient', ['Chest', 'Dragon’s Chest'], { ms: 600 });
    await addComponent(take, 'ingredient', ['Key', 'Dragon’s Key'], { ms: 1000 });
    take.say('first');
    await take.click('#recipe-tab-results', { ms: 600 });
    await addComponent(take, 'result', ['bane', 'Dragonbane'], { ms: 1300 });
    take.say('or');
    await take.click(`${ROW('Dragonbane')} >> button:has-text("or…")`, { ms: 1800 });
    await take.click('[data-menu-item="alternative-component"]', { ms: 400 });
    take.say('second');
    await pickOption(take, 'Shield', 'Scaleguard Shield', 700);
    await take.click('[data-recipe-add="alternative"]', { ms: 500 });
    await take.click('[data-menu-item="alternative-component"]', { ms: 400 });
    await pickOption(take, 'Ruby', 'Dragon’s Ruby', 1000);
    take.say('and');
    await take.click(`${ROW('Dragon’s Ruby')} >> button:has-text("and")`, { ms: 1300 });
    await take.click('[data-menu-item="alternative-currency"]', { ms: 400 });
    await pickOption(take, 'gold', 'Gold', 500);
    await take.type('[data-recipe-all-of] [data-stepper-input] >> nth=1', '50', {
      clear: true,
      ms: 700,
    });
    take.say('together');
    await take.move('[data-recipe-all-of-pill]');
    take.hold(2300);
    take.say('who');
    await take.move('[data-recipe-group-chooser="playerChooses"]');
    take.hold(2700);
    take.say('more');
    await take.click('[data-recipe-group-strategy]', { ms: 2400 });
    await take.press('Escape', { ms: 400 });
    take.say('enable');
    await saveAndEnable(take, { ms: 2400 });
    take.say('rolled');
    take.frame();
    await take.click('.manager-recipe-row :text("Unlock the Dragon’s Chest")', { ms: 400 });
    await take.click('button:has-text("Edit recipe")', { ms: 500 });
    await take.click('#recipe-tab-results', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.click('[data-recipe-group-chooser="rolled"]', { ms: 1700 });
    take.say('formula');
    await take.type('[data-recipe-group-selection]', '1d6', { clear: true, ms: 1300 });
    take.say('ranges');
    await range(take, 0, 6, 6);
    await range(take, 1, 4, 5);
    await range(take, 2, 1, 3);
    take.say('rare');
    await take.move('[data-recipe-range="from"] >> nth=0');
    take.hold(2700);
    take.say('save');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 2600 });
    take.card('end', 8000);
  },
};

/** Give the `nth` reward the rolls that win it. */
async function range(take, nth, from, to) {
  await take.type(`[data-recipe-range="from"] >> nth=${nth}`, String(from), {
    clear: true,
    ms: 250,
  });
  await take.type(`[data-recipe-range="to"] >> nth=${nth}`, String(to), { clear: true, ms: 500 });
}
