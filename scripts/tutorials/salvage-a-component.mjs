/** Tutorial 2: a player breaks a sword down, then the GM sets up what that sword yields. */
const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const SALVAGE = '[data-salvage-section]';

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });
const option = (name) => `[role="option"]:has-text("${name}")`;

export default {
  id: 'salvage-a-component',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 2',
      text: 'Salvage a component',
      sub: 'Break old gear back into materials.',
    },
    gm: { kicker: 'GM setup', text: 'Now set it up yourself', sub: 'Four short steps.' },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Let nothing go to waste',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    pack: player('Wren has two longswords, and needs only one.'),
    tab: player('The Salvage tab shows what a sword breaks into.'),
    salvage: player('One click breaks it down.'),
    done: player('One sword gone. Steel and leather gained.'),
    materials: player('The materials are ready to craft with.'),
    open: gm(1, 'In Component Rules, edit the item’s rules.'),
    set: gm(2, 'Under Salvage, add a result set.'),
    results: gm(2, 'Add everything the item breaks into.'),
    amount: gm(2, 'Set how much of each comes back.'),
    enable: gm(3, 'Switch salvage on for this item.'),
    save: gm(4, 'Save, and it is ready to break down.'),
    checks: { kicker: 'Optional', text: 'Want some risk? Add a roll in Checks › Salvage.' },
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'salvageable', tab: 'inventory' });
    take.say('pack');
    take.hold(1500);
    await take.click('.inventory-card:has-text("Longsword") .inventory-card-button', { ms: 2200 });
    take.say('tab');
    await take.click('[data-inventory-detail-tab="salvage"]', { ms: 500 });
    take.frame([560, 95, 720]);
    take.hold(3300);
    take.say('salvage');
    await take.move('[data-inventory-salvage-action]');
    take.hold(900);
    await take.click('[data-inventory-salvage-action]', { ms: 700 });
    await take.expect('[data-inventory-salvage-summary="success"]', 'the salvage did not complete');
    take.say('done');
    take.hold(3500);
    take.say('materials');
    take.frame([72, 90, 820]);
    await take.move('.inventory-card:has-text("Steel Ingot") .inventory-card-button');
    take.hold(3200);

    take.card('gm', 2600);
    await take.open({ app: MANAGER, state: 'unsalvaged' });
    take.say('open');
    take.hold(1200);
    await take.click('.manager-nav-button:has-text("Component Rules")', { ms: 700 });
    take.frame([210, 175, 800]);
    take.hold(700);
    await take.click('.manager-component-row:has-text("Longsword") button:has-text("Edit rules")', {
      ms: 1300,
    });
    take.say('set');
    await take.reveal(SALVAGE, { margin: 20 });
    take.frame([210, 240, 800]);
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
    await take.click(`${SALVAGE} [data-stepper-increment] >> nth=1`, { ms: 2300 });
    take.say('enable');
    await take.click('[data-recipe-field="salvageEnabled"]', { ms: 2400 });
    take.say('save');
    take.frame();
    await take.click('button:has-text("Save rules")', { ms: 900 });
    take.frame([210, 175, 800]);
    take.hold(2600);
    take.say('checks');
    take.frame();
    await take.click('#manager-nav-checks', { ms: 700 });
    await take.click('#manager-checks-submenu button:has-text("Salvage")', { ms: 500 });
    take.frame([210, 175, 800]);
    await take.move('button:has-text("Turn this check on")');
    take.hold(3000);
    take.card('end', 6000);
  },
};
