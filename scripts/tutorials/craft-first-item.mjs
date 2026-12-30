/** Tutorial 1: a player crafts a Healing Potion, then the GM builds that recipe from nothing. */
const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const ICONS = '.foundry-chrome/*/icons';
const PANEL = '[role="tabpanel"]';

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 7`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'craft-first-item',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 1',
      text: 'Craft your first item',
      sub: 'Two moonpetals in, one healing potion out.',
    },
    gm: { kicker: 'GM setup', text: 'Now build it yourself', sub: 'Seven short steps.' },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Now make it yours',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    recipe: player('Pick a recipe to see what it takes.'),
    needs: player('It needs 2 Moonpetal Herbs. Wren has 5.'),
    craft: player('One click crafts it.'),
    done: player('Two herbs used, one Healing Potion made.'),
    pack: player('The potion is in Wren’s inventory.'),
    system: gm(1, 'Create a crafting system.'),
    name: gm(1, 'Give it a name and save.'),
    items: gm(2, 'Drag in an ingredient and a result from your Items sidebar.'),
    draft: gm(3, 'Create a recipe and name it.'),
    ingredient: gm(4, 'Add the ingredient, and how many it takes.'),
    result: gm(5, 'Add what the recipe makes.'),
    enable: gm(6, 'Save it, then switch it on.'),
    visible: gm(7, 'Let every player see it: choose Global.'),
    finish: { kicker: 'All set', text: 'Your players can craft it now.' },
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'crafted', tab: 'crafting' });
    take.say('recipe');
    take.hold(1500);
    await take.click('.crafting-recipe-row', { ms: 1300 });
    take.say('needs');
    take.frame([330, 60, 800]);
    await take.move('[data-details-key^="ingredient:"]');
    take.hold(3300);
    take.say('craft');
    await take.expect('[data-crafting-craft-disabled="false"]', 'the potion is not craftable');
    await take.move('[data-crafting-craft]');
    take.hold(900);
    await take.click('[data-crafting-craft]', { ms: 600 });
    take.say('done');
    take.frame([410, 100, 870]);
    take.hold(3600);
    take.say('pack');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 900 });
    await take.click('.inventory-card:has-text("Healing Potion") .inventory-card-button', {
      ms: 300,
    });
    take.frame([72, 90, 820]);
    take.hold(3000);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'fresh' });
    take.say('system');
    take.hold(1700);
    await take.click('button:has-text("Create system")', { ms: 900 });
    take.say('name');
    take.frame([210, 180, 800]);
    await take.type('#manager-system-name', 'Herbalism', { clear: true });
    take.frame();
    await take.click('[data-system-details-save]', { ms: 1300 });

    take.say('items');
    await take.click('#manager-nav-component-rules', { ms: 1100 });
    take.frame([210, 175, 800]);
    take.hold(700);
    await take.drop('[data-drop-target]', {
      uuid: 'Item.tut-moonpetal',
      icon: `${ICONS}/commodities/flowers/cornflower-blue.webp`,
      label: 'Moonpetal Herb',
    });
    await take.drop(
      '[data-drop-target]',
      {
        uuid: 'Item.tut-healing',
        icon: `${ICONS}/consumables/potions/potion-bottle-corked-labeled-red.webp`,
        label: 'Healing Potion',
      },
      { ms: 1800 }
    );

    take.say('draft');
    take.frame();
    await take.click('#manager-nav-crafting', { ms: 900 });
    await take.click('button:has-text("New recipe")', { ms: 900 });
    take.frame([210, 170, 800]);
    await take.type('#manager-recipe-edit-name', 'Brew Healing Potion', { clear: true, ms: 900 });

    take.say('ingredient');
    await take.click('#recipe-tab-ingredients', { ms: 700 });
    await take.click('[data-recipe-add="ingredient"]', { ms: 500 });
    await take.click('[data-menu-item="ingredient-component"]', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Moon', { ms: 500 });
    take.frame([225, 185, 1050]);
    await take.click('[role="option"]:has-text("Moonpetal")', { ms: 800 });
    await take.click(`${PANEL} [data-stepper-increment]`, { ms: 1700 });

    take.say('result');
    take.frame([210, 170, 800]);
    await take.click('#recipe-tab-results', { ms: 700 });
    await take.click('[data-recipe-add="result-item"]', { ms: 500 });
    await take.click('[role="menuitem"]:has-text("Component")', { ms: 300 });
    await take.type(`${PANEL} [data-recipe-option-search]`, 'Heal', { ms: 500 });
    await take.click('[role="option"]:has-text("Healing")', { ms: 1700 });

    take.say('enable');
    take.frame();
    await take.click('button:has-text("Save recipe")', { ms: 700 });
    take.frame([225, 330, 770]);
    take.hold(900);
    await take.click('.manager-recipe-status .fabricate-toggle', { ms: 1900 });

    take.say('visible');
    take.frame();
    await take.click('#manager-crafting-nav-settings', { ms: 900 });
    await take.reveal('[data-crafting-visibility-section]');
    take.frame([225, 170, 1050]);
    await take.click('[data-crafting-visibility-mode-option="global"]', { ms: 2300 });
    take.say('finish');
    take.frame();
    take.hold(2600);
    take.card('end', 8000);
  },
};
