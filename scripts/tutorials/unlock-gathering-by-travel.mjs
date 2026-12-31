/**
 * Tutorial 18: gathering that depends on where the party is, on Foundry's own map. A party token
 * crosses a region and different places open up, then the GM is seen setting it up. The GM's half
 * is filmed first, so the player travels between realms the GM really linked, and is shown second.
 */
import { REGIONS_ON_MAP as MAP } from './mapDirector.mjs';

const MANAGER = 'fabricate-crafting-system-manager';
const PLACE = (name) => `.gathering-env-card:has-text("${name}")`;
const OPTION = (name) => `[role="option"]:has-text("${name}")`;

/** The player's list of places, those places beside the open one, and the whole app. */
const PLACES = [60, 90, 800];
const OPEN_PLACE = [60, 90, 1000];
const APP = [50, 34, 1310];
/** The realm list, and the map's regions beside their realms. */
const REALMS = [240, 280, 1040];
const LINKS = [240, 100, 1060];

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 5`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'unlock-gathering-by-travel',
  world: 'region',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 18',
      text: 'Unlock gathering by travel',
      sub: 'Where the party is decides what they can find.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Set up your own lands',
      sub: 'Name the realms, link the map, and put the party on it.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Gathering that follows the party',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    river: player('The party’s by the river, with woods west and peaks east.'),
    closed: player('Neither place is open from here. They’ll have to travel.'),
    west: player('So into the woods they go.'),
    open: player('Now the woods are open, and the peaks are still locked.'),
    east: player('Then back over the river, and up into the mountains.'),
    peaks: player('New realm, new place to gather.'),
    chip: player('And that’s where the crystals are.'),
    haul: player('Two crystals, worth the walk.'),
    switch: gm(1, 'In the system’s settings, turn on Travel & Realms.'),
    realms: gm(2, 'Under World, create a realm for each land.'),
    peakRealm: gm(2, 'One for the peaks as well.'),
    places: gm(3, 'Open a realm and add the places inside it.'),
    second: gm(3, 'The peaks go in the other one.'),
    links: gm(4, 'These are the regions drawn on this scene.'),
    pair: gm(4, 'Pair each one with its realm.'),
    party: gm(5, 'Create a party and add its members.'),
    actor: gm(5, 'The travel actor is the token that stands for everyone.'),
    ready: gm(5, 'Switch the party on, and the map does the rest.'),
  },

  async run(take) {
    const setup = await take.apart(async () => {
      take.card('gm', 2800);
      await take.open({ as: 'gm' });
      await take.openManager('Wild Lands');
      take.say('switch');
      await take.click('#manager-nav-system-overview', { ms: 500 });
      await take.click('[role="tab"]:has-text("Settings")', { ms: 500 });
      await take.reveal('[data-feature-key="gatheringRealms"]', { margin: 260 });
      take.frame(MAP.page);
      await take.click('[data-gathering-realm-toggle]', { ms: 1800 });
      take.say('realms');
      take.frame();
      await take.reveal('#manager-world-nav-travel', { margin: 320, steps: 6 });
      await take.click('#manager-world-nav-travel', { ms: 500 });
      await take.click('#manager-travel-nav-realms', { ms: 500 });
      take.frame(MAP.page);
      await realm(take, 'Whispering Vale', 900);
      take.say('peakRealm');
      await realm(take, 'The Frostbacks', 1300);
      take.say('places');
      take.frame(REALMS);
      await include(take, 'Whispering Vale', 'Whispering Woods', 1600);
      take.say('second');
      await include(take, 'The Frostbacks', 'Frostback Peaks', 1600);
      take.say('links');
      take.frame();
      await take.click('#manager-travel-nav-map', { ms: 500 });
      take.frame(LINKS);
      take.hold(2300);
      take.say('pair');
      await pair(take, 'Western forest', 'Whispering Vale', 900);
      await pair(take, 'Eastern peaks', 'The Frostbacks', 1700);
      take.say('party');
      take.frame();
      await take.click('#manager-world-nav-parties', { ms: 500 });
      take.frame(MAP.page);
      await take.click('button:has-text("New party")', { ms: 900 });
      await take.click('[data-manager-party-add-open]', { ms: 700 });
      await take.click('.manager-party-body >> text="Wren"', { ms: 1300 });
      take.say('actor');
      await take.click('[data-manager-party-actor-trigger]', { ms: 600 });
      await take.click(OPTION('Wren'), { ms: 2300 });
      take.say('ready');
      await take.click('[data-manager-party-enable]', { ms: 2800 });
      take.frame();
      await take.click(`#${MANAGER} [data-action="close"]`, { ms: 1500 });
    });

    take.card('title', 3200);
    await take.open({ as: 'player' });
    take.say('river');
    await take.clickMap(950, 650, { ms: 2600 });
    take.say('closed');
    await take.openPlayer('gathering');
    take.frame(PLACES);
    take.hold(3400);
    take.frame();
    await take.click('#fabricate-app [data-action="close"]', { ms: 400 });
    take.say('west');
    await take.walk('Wren', line([900, 600], [500, 600]));
    take.hold(500);
    take.say('open');
    await take.openPlayer('gathering');
    take.frame(OPEN_PLACE);
    await take.click(PLACE('Whispering Woods'), { ms: 3200 });
    take.frame();
    await take.click('#fabricate-app [data-action="close"]', { ms: 400 });
    take.say('east');
    await take.walk('Wren', line([500, 600], [1500, 600]), { frames: 3 });
    take.hold(500);
    take.say('peaks');
    await take.openPlayer('gathering');
    take.frame(APP);
    await take.click(PLACE('Frostback Peaks'), { ms: 2300 });
    take.say('chip');
    await take.click('[data-gathering-attempt]', { ms: 700 });
    await take.finishRoll();
    take.say('haul');
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.appears('.inventory-card:has-text("Crystal")');
    take.hold(3000);

    take.add(setup);
    take.card('end', 8000);
  },
};

/** Every grid square along a straight walk, after the one it starts on. */
function line([x, y], [toX, toY]) {
  const steps = Math.max(Math.abs(toX - x), Math.abs(toY - y)) / 100;
  return Array.from({ length: steps }, (_, index) => ({
    x: x + ((toX - x) * (index + 1)) / steps,
    y: y + ((toY - y) * (index + 1)) / steps,
  }));
}

async function realm(take, name, ms) {
  await take.click('button:has-text("Create realm")', { ms: 500 });
  await take.type('.manager-travel-inspector input, [data-travel-inspector] input', name, {
    clear: true,
    keyMs: 45,
    ms: 200,
  });
  await take.press('Enter', { ms });
}

async function include(take, realmName, place, ms) {
  const row = `[data-manager-travel-realm-id]:has-text("${realmName}")`;
  await take.click(`${row} >> button`, { ms: 600 });
  await take.click(
    `[data-realm-env-column="available"] li:has-text("${place}") >> .manager-realm-env-add`,
    { ms }
  );
}

async function pair(take, regionName, realmName, ms) {
  await take.click(
    `[data-manager-map-region-uuid]:has-text("${regionName}") >> .manager-map-link-picker-cell button`,
    { ms: 600 }
  );
  await take.click(OPTION(realmName), { ms });
}
