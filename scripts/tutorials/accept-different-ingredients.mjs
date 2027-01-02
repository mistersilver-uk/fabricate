/**
 * Tutorial 19: Choices in the ingredients. A torch that burns oil, or pitch and rag together: one
 * of each made as a player, then the same requirement built by the GM with "or…" and "and".
 */
import { CHOICE_NOTES } from '../../tests/view-lab/demo/tutorialChoices.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, pickOption, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const DONE = ':text("Craft complete")';
/** The two fuels, before the first craft and under the warning after it. */
const FUELS = [920, 180, 675];
const FUELS_AFTER = [920, 455, 675];
const OPTION = (index) => `[data-choice-band-frame] >> nth=${index}`;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'accept-different-ingredients',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 19',
      text: 'Accept different ingredients',
      sub: 'Let players use what they’ve got. Here, to make a torch.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now write it your way',
      sub: 'One recipe, with a choice of what goes in.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Flexible recipes with choices',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    dark: player('The crypt is dark, and something in there is breathing.'),
    fuel: player('A torch takes a branch, and one of two fuels.'),
    oil: player('A flask of oil will do it…'),
    pitch: player('…or a pot of pitch and a rag, used together.'),
    mummy: player('Oil’s better thrown at a mummy, so Wren picks the pitch.'),
    lit: player('One torch, and the oil’s been saved.'),
    gone: player('The pitch is all used up now, and the recipe says so.'),
    spare: player('For a second torch, it’ll have to be the oil.'),
    both: player('Two torches, made two different ways.'),
    draft: gm(1, 'Start a recipe for the torch.'),
    branch: gm(1, 'Every torch needs a branch.'),
    first: gm(2, 'Then add the first fuel, a flask of oil.'),
    or: gm(2, 'To accept something else instead, press “or…”.'),
    second: gm(2, 'Pick the pot of pitch.'),
    either: gm(2, 'Any one of these is enough now.'),
    and: gm(3, 'Pitch needs a rag to soak into, so press “and”.'),
    together: gm(3, 'Those two now count as one option.'),
    result: gm(4, 'Either way, it makes a torch.'),
    enable: gm(4, 'Save the recipe and switch it on.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'torches', tab: 'crafting' });
    take.say('dark');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(2000);
    take.say('fuel');
    take.frame(FUELS);
    take.hold(2600);
    take.say('oil');
    await take.move(OPTION(0));
    take.hold(2100);
    take.say('pitch');
    await take.move(OPTION(1));
    take.hold(2700);
    take.say('mummy');
    await take.click(OPTION(1), { ms: 2700 });
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(DONE, 'the first torch was not made');
    take.say('lit');
    take.hold(2600);
    take.say('gone');
    take.frame(FUELS_AFTER);
    await take.move(OPTION(1));
    take.hold(2900);
    take.say('spare');
    await take.click(OPTION(0), { ms: 2300 });
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 300 });
    await take.expect(DONE, 'the second torch was not made');
    take.hold(900);
    take.say('both');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Torch") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(2800);

    take.card('gm', 2700);
    await take.open({ app: MANAGER, state: 'unprepared' });
    take.say('draft');
    await take.click('#manager-nav-crafting', { ms: 400 });
    await draftRecipe(take, 'Make a Torch', CHOICE_NOTES.TORCH);
    take.say('branch');
    await take.click('#recipe-tab-ingredients', { ms: 700 });
    await addComponent(take, 'ingredient', ['Branch', 'Branch'], { ms: 1200 });
    take.say('first');
    await addComponent(take, 'ingredient', ['Oil', 'Flask of Oil'], { ms: 1500 });
    take.say('or');
    await take.click('[data-recipe-group] >> nth=1 >> button:has-text("or…")', { ms: 1900 });
    take.say('second');
    await take.click('[data-menu-item="alternative-component"]', { ms: 400 });
    await pickOption(take, 'Pitch', 'Pot of Pitch', 1200);
    take.say('either');
    await take.move('[data-recipe-any-one-of]');
    take.hold(2500);
    take.say('and');
    await take.click('.fabricate-picker-row:has-text("Pot of Pitch") >> button:has-text("and")', {
      ms: 1700,
    });
    await take.click('[data-menu-item="alternative-component"]', { ms: 400 });
    await pickOption(take, 'Rag', 'Rag', 900);
    take.say('together');
    await take.move('[data-recipe-all-of-pill]');
    take.hold(2900);
    take.say('result');
    await take.click('#recipe-tab-results', { ms: 600 });
    if (!(await take.has('[data-recipe-add="result-item"]'))) {
      await take.click('[data-recipe-add="result-set"]', { ms: 500 });
    }
    await addComponent(take, 'result', ['Torch', 'Torch'], { ms: 1500 });
    take.say('enable');
    await saveAndEnable(take, { ms: 2800 });
    take.card('end', 8000);
  },
};
