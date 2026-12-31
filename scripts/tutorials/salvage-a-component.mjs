/**
 * Tutorial 2: a player breaks old gear down, singly and in bulk, the GM sets up what it yields, and
 * then a premade check makes every salvage a roll.
 */
import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const SALVAGE = '[data-salvage-section]';
/** The component's salvage section, and a rolled salvage's result above its outcomes. */
const SALVAGE_FRAME = [225, 312, 1045];
const ROLLED_FRAME = [870, 245, 730];
const ACTION = '[data-inventory-salvage-action]';
const ROLL = '[data-roll-prompt] button[type="submit"]';
const RESULT = (state) => `[data-inventory-salvage-summary="${state}"]`;
// The roll stream that botches the first sword and breaks the second cleanly.
const SEED = 9;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const check = (step, text) => ({ kicker: `Add a roll · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });
const option = (name) => `[role="option"]:has-text("${name}")`;
const card = (name) => `.inventory-card:has-text("${name}") .inventory-card-button`;
const editRules = (name) =>
  `.manager-component-row:has-text("${name}") button:has-text("Edit rules")`;
const COMPONENT_RULES = '.manager-nav-button:has-text("Component Rules")';

export default {
  id: 'salvage-a-component',
  notices: [
    /notification: Fabricate \| Salvage disabled for 1 /,
    /notification: Salvage check failed/,
  ],
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 2',
      text: 'Salvage a component',
      sub: 'Break old gear back into materials.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now set it up yourself',
      sub: 'Decide what a longsword is made of.',
    },
    check: {
      kicker: 'Optional',
      text: 'Add a dice roll',
      sub: 'Some variance, for players who love to roll.',
    },
    roll: {
      kicker: 'Back to the players',
      text: 'Two swords, two rolls',
      sub: 'It could be good steel. It could be bent scrap.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Turn old gear into materials',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    pack: player('Wren is carrying a pile of old gear.'),
    tab: player('The Salvage tab shows what a sword breaks into.'),
    salvage: player('One click breaks it down.'),
    done: player('The sword is gone, and Wren has steel and leather.'),
    pick: player('Shift-click to select more than one.'),
    bulk: player('Then salvage them all in one go.'),
    haul: player('That’s three old things turned into materials.'),
    open: gm(1, 'In Component Rules, edit the item’s rules.'),
    set: gm(2, 'Under Salvage, add a result set.'),
    results: gm(2, 'Add everything the item breaks into.'),
    amount: gm(2, 'Set how much of each comes back.'),
    enable: gm(3, 'Switch salvage on for this item.'),
    save: gm(4, 'Save, and it is ready to break down.'),
    mode: check(1, 'In Crafting settings, set salvage to Routed by check.'),
    premade: check(2, 'Open the Salvage check. This one rolls a d20.'),
    bands: check(2, '12 or more is a clean break. Less is botched.'),
    worse: check(3, 'Give the sword a second result set, for a bad roll.'),
    route: check(4, 'Changing mode switched salvage off. Turn it back on.'),
    match: check(4, 'Then match each result set to an outcome.'),
    saved: check(4, 'Save. Now every salvage takes a roll.'),
    odds: player('A clean break gives good materials. A botch gives scrap.'),
    roll: player('Here goes the first sword.'),
    botched: player('Botched. All that’s left is bent scrap.'),
    again: player('One sword left. Deep breath.'),
    clean: player('An 18, and a clean break: good steel and leather.'),
    haulRolled: player('Good haul, if nobody asks about the bent scrap.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'salvageable', tab: 'inventory' });
    take.say('pack');
    take.hold(1500);
    await take.click(card('Longsword'), { ms: 1600 });
    take.say('tab');
    await take.click('[data-inventory-detail-tab="salvage"]', { ms: 500 });
    take.frame(REGIONS.packDetail);
    take.hold(3000);
    take.say('salvage');
    await take.move(ACTION);
    take.hold(700);
    await take.click(ACTION, { ms: 500 });
    await take.expect(RESULT('success'), 'the salvage did not complete');
    take.say('done');
    take.hold(1600);
    take.frame();
    take.hold(2000);

    take.say('pick');
    take.hold(700);
    await take.click(card('Dagger'), { ms: 600, modifier: 'Shift' });
    await take.click(card('Old Shield'), { ms: 1300, modifier: 'Shift' });
    take.say('bulk');
    take.frame(REGIONS.packDetail);
    take.hold(1900);
    take.frame();
    await take.move('[data-inventory-bulk-salvage]');
    take.hold(700);
    await take.click('[data-inventory-bulk-salvage]', { ms: 500 });
    await take.expect('[data-inventory-bulk-done]', 'the batch did not complete');
    take.say('haul');
    take.frame();
    take.hold(1600);
    take.frame(REGIONS.pack);
    take.hold(2400);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'unsalvaged' });
    take.say('open');
    take.hold(1200);
    await take.click(COMPONENT_RULES, { ms: 700 });
    take.frame(REGIONS.page);
    take.hold(700);
    await take.click('.manager-component-row:has-text("Longsword") button:has-text("Edit rules")', {
      ms: 1300,
    });
    take.say('set');
    await take.reveal(SALVAGE, { margin: 20 });
    take.frame(SALVAGE_FRAME);
    take.hold(900);
    await take.click('[data-add-salvage-group]', { ms: 500 });
    await take.reveal(SALVAGE, { margin: 12 });
    take.hold(500);
    take.say('results');
    await take.click('[data-add-salvage-result]', { ms: 700 });
    await take.click(option('Steel Ingot'), { ms: 500 });
    await take.reveal(SALVAGE, { margin: 12 });
    take.hold(300);
    await take.click('[data-add-salvage-result]', { ms: 500 });
    await take.click(option('Leather Scraps'), { ms: 500 });
    await take.reveal(SALVAGE, { margin: 12 });
    take.hold(900);
    take.say('amount');
    await take.click(`${SALVAGE} [data-stepper-increment]`, { ms: 2300 });
    take.say('enable');
    await take.click('[data-recipe-field="salvageEnabled"]', { ms: 2400 });
    take.say('save');
    take.frame();
    await take.click('button:has-text("Save rules")', { ms: 900 });
    take.frame(REGIONS.page);
    take.hold(2300);

    take.card('check', 3200);
    await take.open({ app: MANAGER, state: 'premade' });
    take.say('mode');
    take.hold(700);
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('#manager-crafting-nav-settings', { ms: 500 });
    await take.reveal('[data-crafting-salvage-section]', { margin: 20 });
    take.frame([225, 310, 900]);
    await take.click('[data-crafting-salvage-resolution-mode-option="routed"]', { ms: 900 });
    await take.click('button:has-text("Change mode")', { ms: 1300 });
    take.say('premade');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 400 });
    await take.reveal('#manager-nav-checks', { margin: 180, steps: 6 });
    await take.click('#manager-checks-submenu button:has-text("Salvage")', { ms: 400 });
    take.frame(REGIONS.page);
    take.hold(2600);
    take.say('bands');
    await take.click('[data-checks-section-button="outcomes"]', { ms: 400 });
    await take.reveal('[data-outcome-bands]', { margin: 20 });
    take.frame([225, 293, 1080]);
    take.hold(3000);
    take.say('worse');
    take.frame();
    await take.reveal(COMPONENT_RULES, { margin: 180, steps: 6 });
    await take.click(COMPONENT_RULES, { ms: 500 });
    await take.click(editRules('Longsword'), { ms: 400 });
    await take.reveal('[data-add-salvage-group]', { margin: 330 });
    take.frame(SALVAGE_FRAME);
    await take.click('[data-add-salvage-group]', { ms: 300 });
    await take.reveal('[data-salvage-group-name] >> nth=1', { margin: 230 });
    await take.type('[data-salvage-group-name] >> nth=1', 'Botched', { ms: 300 });
    await take.click('[data-add-salvage-result] >> nth=1', { ms: 500 });
    await take.click(option('Bent Scrap'), { ms: 1300 });
    take.say('route');
    take.frame(REGIONS.page);
    await take.reveal('[data-recipe-field="salvageEnabled"]', { margin: 60 });
    await take.click('[data-recipe-field="salvageEnabled"]', { ms: 1700 });
    take.say('match');
    take.frame(SALVAGE_FRAME);
    await take.reveal('[data-salvage-routing]', { margin: 250 });
    await take.click('[data-salvage-route="Botched"]', { ms: 400 });
    await take.click(option('Botched'), { ms: 500 });
    await take.click('[data-salvage-route="Clean break"]', { ms: 400 });
    await take.click(option('Clean'), { ms: 1500 });
    take.say('saved');
    take.frame();
    await take.click('button:has-text("Save rules")', { ms: 2200 });

    take.card('roll', 2600);
    await take.open({ app: PLAYER, state: 'rolled', tab: 'inventory', demoSeed: SEED });
    take.say('odds');
    take.hold(500);
    await take.click('[data-inventory-detail-tab="salvage"]', { ms: 400 });
    take.frame(REGIONS.packDetail);
    take.hold(3300);
    take.say('roll');
    await take.click(ACTION, { ms: 200, into: REGIONS.prompt });
    take.hold(1100);
    await take.move(ROLL);
    take.hold(900);
    await take.click(ROLL, { ms: 300, into: ROLLED_FRAME });
    await take.expect(RESULT('failure'), 'the first roll was not botched');
    take.say('botched');
    take.hold(3300);
    take.say('again');
    take.frame(REGIONS.packDetail);
    await take.click(ACTION, { ms: 700, into: REGIONS.prompt });
    await take.move(ROLL);
    take.hold(900);
    await take.click(ROLL, { ms: 300, into: ROLLED_FRAME });
    await take.expect(RESULT('success'), 'the second roll was not clean');
    take.say('clean');
    take.hold(2900);
    take.say('haulRolled');
    take.frame(REGIONS.pack);
    take.hold(3300);
    take.card('end', 6000);
  },
};
