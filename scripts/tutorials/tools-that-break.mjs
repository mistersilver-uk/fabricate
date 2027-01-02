/**
 * Tutorial 10: an old hammer with two jobs left in it, worn out and mended by a player. The GM then
 * makes the Tool, picks how it breaks, writes the recipe that mends it, and lets a bad roll break it.
 */
import { MEND_NOTE } from '../../tests/view-lab/demo/tutorialDepth.js';

import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const PANEL = '[role="tabpanel"]';
const HAMMER = {
  uuid: 'Item.tut-hammer',
  icon: '.foundry-chrome/*/icons/tools/hand/hammer-simple-wood.webp',
  label: 'Old Hammer',
};
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const DONE = ':text("Craft complete")';
const HORSESHOES = '.crafting-recipe-row:has-text("Forge Horseshoes")';
const MEND = '.crafting-recipe-row:has-text("Mend the Hammer")';
const card = (name) => `.inventory-card:has-text("${name}") .inventory-card-button`;
const choice = (value) => `label:has(input[value="${value}"])`;
const checkTab = (name) => `[role="tab"]:has-text("${name}")`;
/** The roll stream whose first d20 is a 1. */
const UNLUCKY_SEED = 7;
/** The recipe list, the open recipe and the crafting run. */
const FORGE = [80, 95, 1515];
/** The open recipe's tools and what it makes. */
const TOOLS = [875, 290, 720];

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const mend = (step, text) => ({ kicker: `Mending · step ${step} of 3`, text });
const roll = (step, text) => ({ kicker: `Breaking on a roll · step ${step} of 3`, text });
const player = (text) => ({ kicker: 'What players see', text });

/** Add a component to the open recipe through one of its add buttons. */
async function add(take, button, kind, typed, name, ms) {
  await take.click(`[data-recipe-add="${button}"]`, { ms: 400 });
  await take.click(`[data-menu-item="${kind}"]`, { ms: 300 });
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 250 });
  await take.click(`[role="option"]:has-text("${name}")`, { ms });
}

export default {
  id: 'tools-that-break',
  notices: [/notification: Your crafting check failed/],
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 10',
      text: 'Tool wear, breakage and repair',
      sub: 'Tools don’t always last forever.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now make your own hammer',
      sub: 'And decide what finishes it off.',
    },
    mend: {
      kicker: 'Optional',
      text: 'Make it mendable',
      sub: 'A mended tool is just another recipe.',
    },
    roll: {
      kicker: 'Optional',
      text: 'Let a bad roll break it',
      sub: 'For smiths who like to live dangerously.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Tools that break and get mended',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    needs: player('Horseshoes take a steel ingot and a hammer.'),
    tool: player('The steel gets used up. The hammer doesn’t.'),
    worn: player('It’s an old hammer, though. After one job, it has one left.'),
    second: player('Wren makes another set, and the hammer gives up.'),
    broken: player('It leaves a broken hammer behind.'),
    fix: player('A steel ingot and some patience will mend it.'),
    fixed: player('It’s back in one piece, and ready for more horseshoes.'),
    drag: gm(1, 'In the Tools Catalogue, drag in the item to use as a tool.'),
    ways: gm(2, 'Under Breakage, pick what wears it out.'),
    chance: gm(2, 'Breakage chance: it might snap on any use.'),
    dice: gm(2, 'Dice expression: it rolls to survive each use.'),
    uses: gm(2, 'Limited uses: this one has two jobs in it.'),
    replace: gm(2, 'When it breaks, swap it for something else.'),
    pieces: gm(2, 'Here, that’s a Broken Hammer.'),
    save: gm(2, 'Save the tool.'),
    rules: gm(3, 'In Tool Rules, add it to this crafting system.'),
    recipe: gm(4, 'On the recipe, open Tools and add the hammer.'),
    saved: gm(4, 'Save, and the recipe needs a hammer to craft.'),
    part: mend(1, 'Recipes make components, so add the hammer as one.'),
    draft: mend(2, 'Create a recipe for the repair.'),
    from: mend(2, 'It takes the broken hammer and a steel ingot.'),
    makes: mend(3, 'It makes a working hammer.'),
    enable: mend(3, 'Save the recipe and switch it on.'),
    source: roll(1, 'In Tool Rules, set the breakage mode to Check-driven.'),
    trigger: roll(2, 'In the crafting check, add a trigger for a natural 1.'),
    snap: roll(2, 'It fails the craft and breaks the hammer.'),
    allow: roll(3, 'Under On failure, let failed checks break tools.'),
    kept: roll(3, 'Save the check.'),
    risk: player('Now every set of horseshoes is a roll of the dice.'),
    one: player('A natural 1. No horseshoes, and no hammer.'),
  },

  async run(take) {
    take.card('title', 3400);
    await take.open({ app: PLAYER, state: 'mendable', tab: 'crafting' });
    take.say('needs');
    await take.click(HORSESHOES, { ms: 500 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(2700);
    take.say('tool');
    take.frame(TOOLS);
    await take.move(':text("Old Hammer")');
    take.hold(2700);
    take.frame(REGIONS.recipeAndRun);
    await take.click(CRAFT, { ms: 1200 });
    await take.expect(DONE, 'the first horseshoes were not made');
    take.say('worn');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 400 });
    await take.click(card('Old Hammer'), { ms: 300 });
    take.hold(2900);
    take.say('second');
    await take.click('[data-player-nav-tab="crafting"]', { ms: 500 });
    take.frame(FORGE);
    await take.click(CRAFT, { ms: 2600 });
    await take.expect(':text("Unavailable")', 'the hammer did not break');
    take.say('broken');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 400 });
    await take.click(card('Broken Hammer'), { ms: 2500 });
    take.say('fix');
    await take.click('[data-player-nav-tab="crafting"]', { ms: 400 });
    take.frame(FORGE);
    await take.click(MEND, { ms: 2200 });
    await take.click(CRAFT, { ms: 1300 });
    take.say('fixed');
    await take.click(HORSESHOES, { ms: 600 });
    await take.expect(':text("Available")', 'the mended hammer is not a hammer');
    await take.move(':text("Available")');
    take.hold(2600);

    take.card('gm', 2800);
    await take.open({ app: MANAGER, state: 'toolless' });
    take.say('drag');
    await take.click('#manager-world-nav-tool-catalogue', { ms: 1100 });
    await take.drop('[data-item-drop-zone="tool-create"]', HAMMER, { ms: 1300 });
    take.say('ways');
    await take.click('[data-world-tool-entry-tab="breakage"]', { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(1500);
    take.say('chance');
    await take.click(choice('breakageChance'), { ms: 500 });
    await take.type('[data-world-tool-entry-breakage-chance]', '25', { clear: true, ms: 1700 });
    take.say('dice');
    await take.click(choice('diceExpression'), { ms: 500 });
    await take.type('[data-world-tool-entry-formula]', '1d20', { ms: 200 });
    await take.type('[data-world-tool-entry-threshold]', '5', { clear: true, ms: 1800 });
    take.say('uses');
    await take.click(choice('limitedUses'), { ms: 700 });
    await take.click('[aria-label="Increase Maximum uses"]', { ms: 1900 });
    take.say('replace');
    take.frame(REGIONS.pageLow);
    await take.click(choice('replaceWith'), { ms: 900 });
    await take.reveal('[aria-label="Choose component"]', { margin: 420 });
    take.hold(700);
    take.say('pieces');
    await take.click('[aria-label="Choose component"]', { ms: 600 });
    await take.click('[role="option"]:has-text("Broken Hammer")', { ms: 1500 });
    take.say('save');
    take.frame();
    await take.click('[data-world-tool-save]', { ms: 1300 });
    take.say('rules');
    await take.click('#manager-nav-tool-rules', { ms: 700 });
    await take.click('[data-tool-empty-browse-world]', { ms: 700 });
    await take.click('button:has-text("Add to")', { ms: 1700 });
    take.say('recipe');
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('[data-recipe-edit]', { ms: 400 });
    await take.click('#recipe-tab-tools', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.click('[data-recipe-add="tool"]', { ms: 500 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Ham', { ms: 300 });
    await take.click('[role="option"]:has-text("Old Hammer")', { ms: 1500 });
    take.say('saved');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 2300 });

    take.card('mend', 2800);
    await take.open({ app: MANAGER, state: 'unmended' });
    take.say('part');
    await take.click('#manager-nav-component-rules', { ms: 600 });
    await take.drop('[data-drop-target]', HAMMER, { ms: 1800 });
    take.say('draft');
    await take.click('#manager-nav-crafting', { ms: 300 });
    await take.click('#manager-crafting-nav-recipes', { ms: 400 });
    await take.click('button:has-text("New recipe")', { ms: 500 });
    take.frame(REGIONS.widePage);
    await take.type('#manager-recipe-edit-name', 'Mend the Hammer', {
      clear: true,
      keyMs: 40,
      ms: 200,
    });
    await take.type('#manager-recipe-edit-description', MEND_NOTE, { keyMs: 30, ms: 600 });
    take.say('from');
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await add(take, 'ingredient', 'ingredient-component', 'Broken', 'Broken Hammer', 500);
    await add(take, 'ingredient', 'ingredient-component', 'Steel', 'Steel Ingot', 1200);
    take.say('makes');
    await take.click('#recipe-tab-results', { ms: 400 });
    await add(take, 'result-item', 'result-component', 'Old', 'Old Hammer', 1500);
    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 900 });
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1900 });

    take.card('roll', 2800);
    await take.open({ app: MANAGER, state: 'unrisked' });
    take.say('source');
    await take.click('#manager-nav-tool-rules', { ms: 600 });
    await take.click('[data-tool-authority-segment="checkDriven"]', { ms: 2200 });
    take.say('trigger');
    await take.click('#manager-nav-checks', { ms: 500 });
    await take.click(checkTab('Triggers'), { ms: 500 });
    take.frame(REGIONS.pageLow);
    await take.click('[data-check-trigger-presets] button:has-text("Natural 1 ")', { ms: 1300 });
    take.say('snap');
    await take.move('[data-trigger-break]');
    take.hold(2900);
    take.say('allow');
    take.frame();
    await take.click(checkTab('On failure'), { ms: 600 });
    take.frame(REGIONS.pageLow);
    await take.click('[data-recipe-field="breakToolsOnFail"]', { ms: 2000 });
    take.say('kept');
    take.frame();
    await take.click('button:has-text("Save checks")', { ms: 1500 });

    await take.open({ app: PLAYER, state: 'risky', tab: 'crafting', demoSeed: UNLUCKY_SEED });
    take.say('risk');
    await take.click(HORSESHOES, { ms: 500 });
    take.frame(REGIONS.recipeAndRun);
    take.hold(1700);
    await take.click(CRAFT, { ms: 900, into: REGIONS.prompt });
    await take.move(ROLL);
    take.hold(500);
    await take.click(ROLL, { ms: 300, into: REGIONS.recipeAndRun });
    await take.expect(':text("Unavailable")', 'the natural 1 spared the hammer');
    take.say('one');
    take.hold(3600);
    take.card('end', 8000);
  },
};
