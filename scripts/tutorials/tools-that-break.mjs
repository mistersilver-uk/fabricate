/**
 * Tutorial 10: a borrowed hammer with two jobs left in it, as a player wears it out, then as the GM
 * makes the Tool, says how it breaks and requires it in a recipe.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ICONS = '.foundry-chrome/*/icons';
const CRAFT = '[data-crafting-craft]';
const DONE = ':text("Craft complete")';
const card = (name) => `.inventory-card:has-text("${name}") .inventory-card-button`;
const choice = (value) => `label:has(input[value="${value}"])`;
const BREAKAGE = '[data-world-tool-entry-tab="breakage"]';

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'tools-that-break',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 10',
      text: 'Tools that wear out',
      sub: 'The hammer was borrowed. That was the first mistake.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now make your own hammer',
      sub: 'And decide how long it lasts.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Somebody owes the smith a hammer',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    needs: player('Horseshoes take a steel ingot and a hammer.'),
    tool: player('The steel gets used up. The hammer doesn’t.'),
    first: player('One set of horseshoes, and the hammer’s still in one piece.'),
    worn: player('It’s an old hammer, though. It has one job left.'),
    second: player('Wren makes another set, and the hammer gives up.'),
    blocked: player('No hammer, no more horseshoes.'),
    broken: player('All that’s left is a broken hammer to give back.'),
    drag: gm(1, 'In the Tools Catalogue, drag in the item to use as a tool.'),
    uses: gm(2, 'Under Breakage, choose Limited uses.'),
    two: gm(2, 'Two uses, because it’s seen better days.'),
    replace: gm(2, 'When it breaks, swap it for something else.'),
    pieces: gm(2, 'Here, that’s a Broken Hammer.'),
    save: gm(2, 'Save the tool.'),
    rules: gm(3, 'In Tool Rules, add it to this crafting system.'),
    recipe: gm(4, 'On the recipe, open Tools and add the hammer.'),
    saved: gm(4, 'Save, and the recipe needs a hammer to craft.'),
    others: { kicker: 'All set', text: 'Tools can also break by chance, or on a dice roll.' },
  },

  async run(take) {
    take.card('title', 3400);
    await take.open({ app: PLAYER, state: 'borrowed', tab: 'crafting' });
    take.say('needs');
    await take.click('.crafting-recipe-row', { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(3000);
    take.say('tool');
    await take.move(':text("Old Hammer")');
    take.hold(3000);
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 400 });
    await take.expect(DONE, 'the first horseshoes were not made');
    take.say('first');
    take.hold(3000);
    take.say('worn');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 400 });
    await take.click(card('Old Hammer'), { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3000);
    take.say('second');
    take.frame();
    await take.click('[data-player-nav-tab="crafting"]', { ms: 500 });
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 2600 });
    take.say('blocked');
    await take.expect(':text("Unavailable")', 'the hammer did not break');
    await take.move(':text("Old Hammer")');
    take.hold(2600);
    take.say('broken');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 400 });
    await take.click(card('Broken Hammer'), { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3300);

    take.card('gm', 2800);
    await take.open({ app: MANAGER, state: 'toolless' });
    take.say('drag');
    await take.click('#manager-world-nav-tool-catalogue', { ms: 1100 });
    await take.drop(
      '[data-item-drop-zone="tool-create"]',
      {
        uuid: 'Item.tut-hammer',
        icon: `${ICONS}/tools/hand/hammer-simple-wood.webp`,
        label: 'Old Hammer',
      },
      { ms: 1300 }
    );
    take.say('uses');
    await take.click(BREAKAGE, { ms: 700 });
    take.frame(REGIONS.page);
    await take.click(choice('limitedUses'), { ms: 1300 });
    take.say('two');
    await take.click('[aria-label="Increase Maximum uses"]', { ms: 1700 });
    take.say('replace');
    await take.reveal(choice('replaceWith'), { margin: 120 });
    await take.click(choice('replaceWith'), { ms: 1500 });
    take.say('pieces');
    await take.reveal('[aria-label="Choose component"]', { margin: 420 });
    await take.click('[aria-label="Choose component"]', { ms: 600 });
    await take.click('[role="option"]:has-text("Broken Hammer")', { ms: 1500 });
    take.say('save');
    take.frame();
    await take.click('[data-world-tool-save]', { ms: 1300 });
    take.say('rules');
    await take.click('#manager-nav-tool-rules', { ms: 700 });
    await take.click('[data-tool-empty-browse-world]', { ms: 700 });
    take.frame(REGIONS.page);
    await take.click('button:has-text("Add to")', { ms: 1700 });
    take.say('recipe');
    take.frame();
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('[data-recipe-edit]', { ms: 400 });
    await take.click('#recipe-tab-tools', { ms: 500 });
    take.frame(REGIONS.pageLeft);
    await take.click('[data-recipe-add="tool"]', { ms: 500 });
    await take.type('[role="tabpanel"] [data-recipe-option-search]', 'Ham', { ms: 300 });
    await take.click('[role="option"]:has-text("Old Hammer")', { ms: 1500 });
    take.say('saved');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 2300 });
    take.say('others');
    take.hold(3000);
    take.card('end', 8000);
  },
};
