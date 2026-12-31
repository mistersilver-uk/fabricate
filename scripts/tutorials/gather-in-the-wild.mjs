/**
 * Tutorial 7: a character forages in a wood, the GM builds that wood from a task, an event and an
 * environment that share a biome, then a luckier roll finds the rare drop.
 */
import { FORAGE_NOTE, WASPS_NOTE, WOODS_NOTE } from '../../tests/view-lab/demo/tutorialDepth.js';

import { REGIONS } from './director.mjs';

const PLAYER = 'fabricate-app';
const MANAGER = 'fabricate-crafting-system-manager';
const PANEL = '[role="tabpanel"]';
const ATTEMPT = '[data-gathering-attempt]';
const ROLL = 'button[data-action="roll"]';
const CHANCE = '[aria-label="Drop chance percent"]';
/** The open task, with what it might turn up. */
const PLACE = [505, 95, 1095];
/** Where the roll landed, in the Journal's open run. */
const LANDED = [425, 95, 1175];
/** The roll streams: a fair haul first, then one that turns up everything. */
const FAIR_SEED = 1;
const LUCKY_SEED = 4;

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const player = (text) => ({ kicker: 'What players see', text });
const biome = (name) => `[data-popover-option="${name}"]`;

/** Add one drop rule to the open task: the component, then its chance. */
async function addDrop(take, index, typed, name, chance, ms) {
  await take.click('[data-gathering-add-drop]', { ms: 300 });
  await take.type(`${PANEL} [data-recipe-option-search]`, typed, { ms: 250 });
  await take.click(`[role="option"]:has-text("${name}")`, { ms: 300 });
  await take.type(`${CHANCE} >> nth=${index}`, chance, { clear: true, ms });
}

export default {
  id: 'gather-in-the-wild',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 7',
      text: 'Gather materials in the wild',
      sub: 'Somewhere to go, and something to find there.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Now plant the mushrooms',
      sub: 'You need a task, a danger and a place.',
    },
    again: {
      kicker: 'Back to the players',
      text: 'Another walk in the woods',
      sub: 'Mooncaps turn up one time in ten.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Gathering tasks, places and events',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    place: player('Wren is out of mushrooms, so it’s off to the woods.'),
    chances: player('Each find has its own chance. Mooncaps are rare.'),
    wasps: player('Not everything in the woods is a mushroom.'),
    attempt: player('One roll settles what turns up.'),
    landed: player('The Journal shows the roll, and what it found.'),
    pack: player('Mushrooms for dinner, and one that nobody should eat.'),
    feature: gm(1, 'In System Overview, switch Gathering on.'),
    task: gm(2, 'Create a task: something to do out there.'),
    name: gm(2, 'Name it, and tell players what to expect.'),
    biome: gm(2, 'Give it a biome, the kind of land it happens in.'),
    drops: gm(3, 'Under Drops, add what players can find.'),
    odds: gm(3, 'Set the chance of each one.'),
    taskSaved: gm(3, 'Save the task.'),
    event: gm(4, 'Create an event if you want some trouble.'),
    eventName: gm(4, 'This one turns up a quarter of the time.'),
    environment: gm(5, 'Last, create an environment: the place itself.'),
    danger: gm(5, 'Its danger level sets how bad events can get.'),
    match: gm(5, 'Pick Forest, and forest tasks appear here.'),
    open: gm(5, 'Switch it on and save.'),
    finish: { kicker: 'All set', text: 'The woods are open.' },
    retry: player('Same woods, one more try.'),
    rare: player('A Mooncap! The alchemist will be thrilled.'),
    haul: player('All three in one trip, and no wasps.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: PLAYER, state: 'woods', tab: 'gathering', demoSeed: FAIR_SEED });
    take.say('place');
    take.hold(3000);
    take.say('chances');
    take.frame(PLACE);
    take.hold(3600);
    take.say('wasps');
    await take.click('[data-gathering-detail-tab="events"]', { ms: 2800 });
    take.say('attempt');
    await take.click('[data-gathering-detail-tab="tasks"]', { ms: 500 });
    await take.click(ATTEMPT, { ms: 200, into: REGIONS.prompt });
    take.hold(900);
    await take.move(ROLL);
    take.hold(500);
    await take.click(ROLL, { ms: 700, into: null });
    take.say('landed');
    await take.click('[data-player-nav-tab="journal"]', { ms: 300 });
    await take.expect(':text("Missed the roll")', 'the first walk found everything');
    take.frame(LANDED);
    take.hold(3800);
    take.say('pack');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    take.frame(REGIONS.pack);
    take.hold(2800);

    take.card('gm', 2800);
    await take.open({ app: MANAGER, state: 'unforaged' });
    take.say('feature');
    await take.click('#manager-nav-system-overview', { ms: 500 });
    take.frame(REGIONS.page);
    await take.click('[data-feature-key="gathering"] button', { ms: 1900 });
    take.say('task');
    take.frame();
    await take.click('#manager-nav-gathering', { ms: 400 });
    await take.click('#manager-gathering-nav-tasks', { ms: 500 });
    await take.click('[data-gathering-task-create]', { ms: 600 });
    await take.click('[data-gathering-task-action="edit"]', { ms: 500 });
    take.say('name');
    take.frame(REGIONS.page);
    await take.type('[data-gathering-task-field="name"]', 'Forage for Mushrooms', {
      clear: true,
      keyMs: 40,
      ms: 250,
    });
    await take.type('[data-gathering-task-field="description"]', FORAGE_NOTE, {
      keyMs: 35,
      ms: 900,
    });
    take.say('biome');
    await take.click('[data-gathering-task-biome-add]', { ms: 500 });
    await take.click('[data-gathering-task-biome-option="forest"]', { ms: 300 });
    await take.press('Escape', { ms: 1500 });
    take.say('drops');
    await take.click('[data-gathering-task-tab="results"]', { ms: 700 });
    take.frame(REGIONS.pageLow);
    await addDrop(take, 0, 'Brown', 'Brown Mushroom', '80', 600);
    take.say('odds');
    await addDrop(take, 1, 'Spot', 'Spotted Toadstool', '45', 500);
    await take.reveal('[data-gathering-add-drop]', { margin: 330 });
    await addDrop(take, 2, 'Moon', 'Mooncap', '10', 1500);
    take.say('taskSaved');
    take.frame();
    await take.click('button:has-text("Save task")', { ms: 1500 });

    take.say('event');
    await take.click('#manager-gathering-nav-encounters', { ms: 500 });
    await take.click('button:has-text("Create gathering event")', { ms: 700 });
    await take.click('[aria-label="Edit Reusable event"]', { ms: 500 });
    take.frame(REGIONS.page);
    await take.type('[data-gathering-event-field="name"]', 'Angry Wasps', {
      clear: true,
      keyMs: 45,
      ms: 250,
    });
    await take.type('[data-gathering-event-field="description"]', WASPS_NOTE, {
      keyMs: 35,
      ms: 600,
    });
    take.say('eventName');
    await take.reveal('[data-gathering-event-field="dropRate"]', { margin: 300 });
    await take.move('[data-gathering-event-field="dropRate"]');
    take.hold(2200);
    take.frame();
    await take.click('button:has-text("Save event")', { ms: 900 });

    take.say('environment');
    await take.click('#manager-gathering-nav-environments', { ms: 500 });
    await take.click('button:has-text("Create environment")', { ms: 700 });
    take.frame(REGIONS.page);
    await take.type('[data-environment-field="name"]', 'Whispering Woods', {
      clear: true,
      keyMs: 40,
      ms: 250,
    });
    await take.type('[data-environment-field="description"]', WOODS_NOTE, { keyMs: 35, ms: 900 });
    take.say('danger');
    take.frame(REGIONS.pageLow);
    await take.click('[data-environment-field="dangerLevel"]', { ms: 700 });
    await take.click(biome('hazardous'), { ms: 1600 });
    take.say('match');
    await take.click('[aria-label="Add biome"]', { ms: 500 });
    await take.click(biome('forest'), { ms: 700 });
    take.frame();
    await take.click('[data-environment-tab-button="tasks"]', { ms: 2300 });
    take.say('open');
    await take.click('[data-environment-tab-button="overview"]', { ms: 400 });
    await take.click('button[data-environment-field="enabled"]', { ms: 700 });
    await take.click('role=button[name="Save"]', { ms: 1500 });
    take.say('finish');
    take.hold(2300);

    take.card('again', 2800);
    await take.open({ app: PLAYER, state: 'woods', tab: 'gathering', demoSeed: LUCKY_SEED });
    take.say('retry');
    take.hold(900);
    await take.click(ATTEMPT, { ms: 200, into: REGIONS.prompt });
    take.hold(900);
    await take.move(ROLL);
    take.hold(500);
    await take.click(ROLL, { ms: 500, into: null });
    await take.click('[data-player-nav-tab="journal"]', { ms: 300 });
    await take.expect(':text("Mooncap")', 'the second walk found no Mooncap');
    take.say('rare');
    take.frame(LANDED);
    take.hold(3300);
    take.say('haul');
    take.frame();
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Mooncap") .inventory-card-button', { ms: 300 });
    take.frame(REGIONS.pack);
    take.hold(3000);
    take.card('end', 8000);
  },
};
