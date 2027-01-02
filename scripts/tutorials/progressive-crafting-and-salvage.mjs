/**
 * Tutorial 11: Progressive mode, for crafting and for salvage. One roll is spent on jewellery parts
 * in order, and the parts go into a necklace; then a wyvern is harvested the same way. The GM
 * builds each in turn.
 */
import { WORKSHOP_NOTES } from '../../tests/view-lab/demo/tutorialWorkshop.js';

import { REGIONS } from './director.mjs';
import { addComponent, draftRecipe, openCraftingSettings, saveAndEnable } from './recipeEditor.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const CRAFT = '[data-crafting-craft][data-crafting-craft-disabled="false"]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const COST = '[data-validation-target="component-progressive-dc"]';
const SALVAGE = '[data-salvage-section]';
const RECIPE = (name) => `.crafting-recipe-row:has-text("${name}")`;
const award = (mode) => `[data-award-mode-option="${mode}"]`;
const stage = (name) => `[data-progressive-stage]:has-text("${name}")`;
const UP = 'button[aria-label^="Move"][aria-label$="up"]';
/** The player's list of parts, under the recipe's name. */
const STAGES = [920, 205, 675];
/** The same stages once a craft's summary stands above the recipe. */
const STAGES_AFTER = [920, 415, 675];
/** The recipe list beside the open recipe. */
const RECIPES = [80, 95, 1515];
/** What salvage offers, or gave, in the open item's panel. */
const HARVEST = [870, 245, 730];
/** A 14 on the first attempt, then enough for the sapphire and the chain. */
const CRAFT_SEED = 5;
/** High enough for everything on the wyvern. */
const SALVAGE_SEED = 4;

const make = (step, text) => ({ kicker: `Set up crafting · step ${step} of 5`, text });
const cut = (step, text) => ({ kicker: `Set up salvage · step ${step} of 4`, text });
const crafting = (text) => ({ kicker: 'Progressive crafting', text });
const salvage = (text) => ({ kicker: 'Progressive salvage', text });

export default {
  id: 'progressive-crafting-and-salvage',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 11',
      text: 'Progressive crafting and salvage',
      sub: 'The higher you roll, the more you get.',
    },
    wyvern: {
      kicker: 'Progressive salvage',
      text: 'Now for something messier',
      sub: 'The same idea works when you take things apart.',
    },
    make: {
      kicker: 'GM setup',
      text: 'Set up progressive crafting',
      sub: 'Say what each part costs, then put them in order.',
    },
    cut: {
      kicker: 'GM setup',
      text: 'Set up progressive salvage',
      sub: 'Decide what’s worth saving, and how hard it is.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Better rolls, more rewards',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    parts: crafting('A chain, a band, a cut sapphire. One roll for all three.'),
    spend: crafting('Each part costs some of the roll, from the top down.'),
    reach: crafting('11 gets the chain and the band. The sapphire needs a 19.'),
    fourteen: crafting('A 14. Chain and band, but the sapphire cracked.'),
    first: crafting('Wren wants that sapphire, so it goes to the top.'),
    cheap: crafting('Now it only takes an 8.'),
    second: crafting('More gold, another stone, another roll.'),
    gem: crafting('One cut sapphire, and a second chain.'),
    combine: crafting('Those parts go into other recipes, like this necklace.'),
    necklace: crafting('A chain and a sapphire, now a duchess’s necklace.'),
    ring: crafting('The band’s waiting for the next sapphire, for a ring.'),
    corpse: salvage('Two dead wyverns. Hide, stinger and venom, if you’re careful.'),
    deeper: salvage('The venom’s worth the most, and it’s the hardest to reach.'),
    everything: salvage('That roll reached the lot. Nothing wasted.'),
    mode: make(1, 'In Crafting settings, pick Progressive.'),
    check: make(2, 'Progressive always rolls. This check is a d20.'),
    equal: make(2, 'With Equal, the roll has to cover a part’s cost.'),
    exceed: make(2, 'With Exceed, it has to beat it.'),
    partial: make(2, 'With Partial, leftovers still win the next part.'),
    keep: make(2, 'Equal it is, for this one.'),
    price: make(3, 'In Component Rules, open a part and set its DC.'),
    chain: make(3, 'A chain is easy enough, so it costs 5.'),
    band: make(3, 'A good band takes more care: 6.'),
    sapphire: make(3, 'And 8 to cut a sapphire without breaking it.'),
    piece: make(3, 'Putting a necklace together is the easy bit: 2.'),
    draft: make(4, 'Create the recipe. It takes gold and a rough sapphire.'),
    stages: make(4, 'Add each part as a stage, cheapest first.'),
    reorder: make(4, 'With this on, players can choose their own order.'),
    enable: make(4, 'Save it and switch it on.'),
    finish: make(5, 'A second recipe turns the parts into a necklace.'),
    enable2: make(5, 'Do the same with the band for a ring.'),
    salvageMode: cut(1, 'Salvage has its own mode. Set that to Progressive too.'),
    salvageCheck: cut(2, 'It has its own check as well, under Checks.'),
    hide: cut(3, 'Price the parts the same way. The hide is a 4.'),
    stinger: cut(3, 'The stinger’s a 5. Mind the pointy end.'),
    venom: cut(3, 'And the venom is a 7.'),
    open: cut(4, 'Then open the wyvern and list what’s inside.'),
    order: cut(4, 'The roll works down this list.'),
    ready: cut(4, 'Turn salvage on, save, and hand out the knives.'),
  },

  async run(take) {
    const roll = async (into, ms, after = null) => {
      take.frame(REGIONS.prompt);
      await take.move(ROLL);
      take.hold(500);
      await take.click(ROLL, { ms, into, after });
    };

    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'goldsmith', tab: 'crafting', demoSeed: CRAFT_SEED });
    take.say('parts');
    await take.click(RECIPE('Make Jewellery Parts'), { ms: 500 });
    take.frame(REGIONS.recipe);
    take.hold(2600);
    take.say('spend');
    take.frame(STAGES);
    await take.move(stage('Gold Chain'));
    take.hold(2900);
    take.say('reach');
    await take.move(stage('Cut Sapphire'));
    take.hold(3000);
    take.frame(REGIONS.recipe);
    await take.click(CRAFT, { ms: 600, into: REGIONS.prompt });
    await roll(REGIONS.recipeAndRun, 300);
    await take.expect(':text("Gold Band") >> nth=1', 'the first roll missed the band');
    take.say('fourteen');
    take.hold(3300);
    take.say('first');
    take.frame(STAGES_AFTER);
    await take.click(`${stage('Cut Sapphire')} >> ${UP}`, { ms: 700 });
    await take.click(`${stage('Cut Sapphire')} >> ${UP}`, { ms: 1500 });
    take.say('cheap');
    await take.move(stage('Cut Sapphire'));
    take.hold(2300);
    take.say('second');
    take.frame(REGIONS.recipe);
    await take.click(CRAFT, { ms: 600, into: REGIONS.prompt });
    await roll(REGIONS.recipeAndRun, 300);
    await take.expect(':text("Cut Sapphire") >> nth=1', 'the second roll missed the sapphire');
    take.say('gem');
    take.hold(3000);
    take.say('combine');
    take.frame(RECIPES);
    await take.click(RECIPE('Sapphire Necklace'), { ms: 2800 });
    take.frame(REGIONS.recipe);
    await take.click(CRAFT, { ms: 600, into: REGIONS.prompt });
    await roll(REGIONS.recipeAndRun, 300);
    await take.expect(':text("Craft complete")', 'the necklace failed');
    take.say('necklace');
    take.hold(3000);
    take.say('ring');
    take.frame(RECIPES);
    await take.click(RECIPE('Sapphire Ring'), { ms: 3000 });

    take.card('wyvern', 2800);
    await take.open({ app: PLAYER, state: 'wyvern', tab: 'inventory', demoSeed: SALVAGE_SEED });
    take.say('corpse');
    await take.click('.inventory-card:has-text("Wyvern") .inventory-card-button', { ms: 500 });
    await take.click('[data-inventory-detail-tab="salvage"]', { ms: 400 });
    take.frame(REGIONS.packDetail);
    take.hold(2600);
    take.say('deeper');
    take.frame(HARVEST);
    await take.move(':text("Wyvern Venom")');
    take.hold(3000);
    take.frame(REGIONS.packDetail);
    await take.click('[data-inventory-salvage-action]', { ms: 600, into: REGIONS.prompt });
    const venom = take.page.locator('.inventory-card:has-text("Wyvern Venom")');
    await roll(REGIONS.packDetail, 300, () => venom.waitFor());
    take.say('everything');
    take.hold(3200);
    take.frame(REGIONS.pack);
    take.hold(2600);

    take.card('make', 2800);
    await take.open({ app: MANAGER, state: 'unpriced' });
    take.say('mode');
    await openCraftingSettings(take);
    take.frame(REGIONS.widePage);
    await take.click('[data-crafting-resolution-mode-option="progressive"]', { ms: 1700 });
    take.say('check');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 500 });
    take.frame(REGIONS.page);
    take.hold(2200);
    take.say('equal');
    await take.click('[data-checks-section-button="outcomes"]', { ms: 500 });
    await take.move(award('equal'));
    take.hold(2600);
    take.say('exceed');
    await take.click(award('exceed'), { ms: 2200 });
    take.say('partial');
    await take.click(award('partial'), { ms: 2600 });
    take.say('keep');
    await take.click(award('equal'), { ms: 1800 });
    take.frame();
    take.say('price');
    await price(take, 'Gold Chain', '5', 'chain', 1100);
    await price(take, 'Gold Band', '6', 'band');
    await price(take, 'Cut Sapphire', '8', 'sapphire');
    await price(take, 'Sapphire Necklace', '2', 'piece');
    take.say('draft');
    await openRecipes(take);
    await draftRecipe(take, 'Make Jewellery Parts', WORKSHOP_NOTES.PARTS);
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await addComponent(take, 'ingredient', ['Gold I', 'Gold Ingot'], { ms: 400 });
    await addComponent(take, 'ingredient', ['Rough', 'Rough Sapphire'], { ms: 900 });
    take.say('stages');
    await take.click('#recipe-tab-results', { ms: 600 });
    await addComponent(take, 'result', ['Chain', 'Gold Chain'], { ms: 400 });
    await addComponent(take, 'result', ['Band', 'Gold Band'], { ms: 400 });
    await addComponent(take, 'result', ['Cut', 'Cut Sapphire'], { ms: 1300 });
    take.say('reorder');
    await take.move('[data-recipe-section="allow-player-result-reorder"]');
    take.hold(2700);
    take.say('enable');
    await saveAndEnable(take, { ms: 1700 });
    take.say('finish');
    take.frame();
    await draftRecipe(take, 'Sapphire Necklace', 'Hang the stone on the chain. Breathe out.');
    await take.click('#recipe-tab-ingredients', { ms: 400 });
    await addComponent(take, 'ingredient', ['Chain', 'Gold Chain'], { ms: 400 });
    await addComponent(take, 'ingredient', ['Cut', 'Cut Sapphire'], { ms: 700 });
    await take.click('#recipe-tab-results', { ms: 400 });
    await addComponent(take, 'result', ['Neck', 'Sapphire Necklace'], { ms: 900 });
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame(REGIONS.page);
    take.say('enable2');
    await take.click(
      '.manager-recipe-row:has-text("Sapphire Necklace") .manager-recipe-status .fabricate-toggle',
      { ms: 2600 }
    );

    take.card('cut', 2800);
    await take.open({ app: MANAGER, state: 'unharvested' });
    take.say('salvageMode');
    await openCraftingSettings(take);
    await take.reveal('[data-crafting-salvage-section]', { margin: 60 });
    take.frame(REGIONS.widePage);
    await take.click('[data-crafting-salvage-resolution-mode-option="progressive"]', { ms: 2200 });
    take.say('salvageCheck');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 400 });
    await take.reveal('#manager-nav-checks', { margin: 180, steps: 6 });
    await take.click('#manager-checks-submenu button:has-text("Salvage")', { ms: 500 });
    take.frame(REGIONS.page);
    take.hold(2500);
    take.frame();
    await price(take, 'Wyvern Hide', '4', 'hide', 900);
    await price(take, 'Wyvern Stinger', '5', 'stinger');
    await price(take, 'Wyvern Venom', '7', 'venom');
    take.say('open');
    await openRules(take, 'Dead Wyvern');
    await take.reveal(SALVAGE, { margin: 20 });
    take.frame(REGIONS.page);
    for (const [index, part] of ['Hide', 'Stinger', 'Venom'].entries()) {
      const row = `[data-salvage-stage="${index + 1}"]`;
      await take.click('[data-add-salvage-result]', { ms: 350 });
      // A new row starts on the first component in the list.
      await take.click(`${row} >> [data-recipe-option-clear]`, { ms: 250 });
      await take.type(`${row} >> [data-recipe-option-search]`, part, { ms: 250 });
      await take.click(`[role="option"]:has-text("Wyvern ${part}")`, { ms: 500 });
    }
    take.say('order');
    await take.move('[data-salvage-stage="1"]');
    take.hold(2400);
    take.say('ready');
    await take.reveal(SALVAGE, { margin: 20 });
    await take.click('[data-recipe-field="salvageEnabled"]', { ms: 1500 });
    take.frame();
    await take.click('button:has-text("Save rules")', { ms: 2500 });
    take.card('end', 8000);
  },
};

async function openRecipes(take) {
  await take.click('#manager-nav-crafting', { ms: 300 });
  await take.click('#manager-crafting-nav-recipes', { ms: 300 });
}

/** Open one component's rules from the list. */
async function openRules(take, name, ms = 300) {
  await take.click('#manager-nav-component-rules', { ms });
  await take.click(`[data-component-id]:has-text("${name}") >> button:has-text("Edit")`, {
    ms: 400,
  });
}

/** Set what one part costs from the roll. */
async function price(take, name, cost, caption, ms = 300) {
  await openRules(take, name, ms);
  take.say(caption);
  await take.reveal(COST, { margin: 300 });
  take.frame(REGIONS.page);
  await take.type(COST, cost, { clear: true, ms: 1100 });
  take.frame();
  await take.click('button:has-text("Save rules")', { ms: 600 });
}
