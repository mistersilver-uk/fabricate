/**
 * Tutorial 17: canvas interactables, on Foundry's own map. A player walks up to a forge and a herb
 * patch and uses both, then the GM is seen placing them. The GM's half is filmed first, so the
 * player uses what the GM really placed, and is shown second.
 */
import { REGIONS_ON_MAP as MAP } from './mapDirector.mjs';

const PROMPT = '.fabricate-interaction-prompt';
const INTERACT = `${PROMPT}__action`;
const BROWSER = 'fabricate-interactable-browser';
const CONFIG = 'fabricate-interactable-config';
const MANAGER = '.fabricate-interactables-manager';
const HIDDEN = `#${CONFIG} .fabricate-toggle`;
const ATTEMPT = '[data-gathering-attempt]';
const ENTRY = '.fab-ib-row:visible';

const gm = (step, text) => ({ kicker: `GM setup · step ${step} of 4`, text });
const player = (text) => ({ kicker: 'What players see', text });

export default {
  id: 'craft-and-gather-on-the-map',
  world: 'village',
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 17',
      text: 'Craft and gather on the map',
      sub: 'A forge to walk up to, and herbs to pick.',
    },
    gm: {
      kicker: 'GM setup',
      text: 'Put them on your own map',
      sub: 'Drag a tool or a gathering task onto the scene.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Craft and gather in the scene',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    village: player('Wren has steel, but no forge. The village has one.'),
    walk: player('Walk up to it, and a prompt appears.'),
    interact: player('Press Interact, and crafting opens at the forge.'),
    tool: player('The recipe needs a forge, and Wren’s standing at one.'),
    forge: player('One set of horseshoes, still warm.'),
    herbs: player('There are herbs growing down by the trees.'),
    pick: player('Same again: walk over and press Interact.'),
    gather: player('This time it opens gathering, on that very patch.'),
    petals: player('Two moonpetals, freshly picked.'),
    tools: gm(1, 'In the Fabricate controls, choose Place interactables.'),
    list: gm(1, 'Pick the crafting system, and its tools are listed.'),
    drop: gm(1, 'Drag the forge to where players will use it.'),
    tasks: gm(2, 'Gathering tasks have a tab of their own.'),
    patch: gm(2, 'Drop this one on the herb patch.'),
    manage: gm(3, 'Manage interactables lists everything on the scene.'),
    words: gm(3, 'Open the forge and write what its prompt says.'),
    lock: gm(4, 'Lock it when the smith’s asleep. It’s seen, but not used.'),
    hide: gm(4, 'Or hide it, until the party finds it.'),
    ready: gm(4, 'Leave both off, and it’s open for business.'),
  },

  async run(take) {
    const setup = await take.apart(async () => {
      take.card('gm', 2800);
      await take.open({ as: 'gm' });
      take.say('tools');
      await take.click('[data-control="fabricate"]', { ms: 700 });
      await take.click('[data-tool="fabricate-interactables"]', {
        ms: 1600,
        after: () => take.place(BROWSER, { left: 1100, top: 80, width: 420, height: 600 }),
      });
      take.say('list');
      await take.move('[data-interactable-browser-system]');
      take.hold(2300);
      take.say('drop');
      await take.dragToMap(ENTRY, [850, 350], {
        icon: '.foundry-chrome/*/icons/tools/smithing/furnace-fire-metal-orange.webp',
        label: 'Village Forge',
      });
      take.hold(1500);
      take.say('tasks');
      await take.click('#fab-ib-tab-tasks', { ms: 1700 });
      take.say('patch');
      await take.dragToMap(ENTRY, [1550, 950], {
        icon: '.foundry-chrome/*/icons/commodities/flowers/cornflower-blue.webp',
        label: 'Pick Moonpetals',
      });
      take.hold(1700);
      await take.click(`#${BROWSER} [data-action="close"]`, { ms: 400 });
      take.say('manage');
      await take.click('[data-tool="fabricate-manage-interactables"]', {
        ms: 2400,
        after: () => take.place('fabricate-interactables-manager', { left: 980, top: 80 }),
      });
      take.say('words');
      await take.click(`${MANAGER} [data-interactable-manager-open-config]`, {
        ms: 700,
        after: () => take.place(CONFIG, { left: 560, top: 60, width: 520, height: 680 }),
      });
      take.frame(MAP.config);
      await take.type(`#${CONFIG} input[aria-label="Prompt text"]`, 'The coals are still hot.', {
        ms: 900,
      });
      await take.press('Tab', { ms: 900 });
      take.say('lock');
      await take.click('[data-interactable-state-toggle="locked"]', { ms: 2600 });
      await take.click('[data-interactable-state-toggle="locked"]', { ms: 400 });
      take.say('hide');
      await take.click(HIDDEN, { ms: 2400 });
      await take.click(HIDDEN, { ms: 400 });
      take.say('ready');
      take.hold(1500);
      take.frame();
      await take.click(`#${CONFIG} [data-action="close"]`, { ms: 400 });
      await take.click(`#fabricate-interactables-manager [data-action="close"]`, { ms: 2200 });
    });

    take.card('title', 3200);
    await take.open({ as: 'player' });
    take.say('village');
    await take.clickMap(850, 650, { ms: 2200 });
    take.say('walk');
    await take.walk('Wren', [
      { x: 800, y: 500 },
      { x: 800, y: 400 },
      { x: 800, y: 300 },
    ]);
    await take.appears(PROMPT);
    take.frame(MAP.prompt);
    take.hold(2400);
    take.say('interact');
    await take.click(INTERACT, {
      ms: 2200,
      into: null,
      after: () => take.appears('[data-crafting-craft][data-crafting-craft-disabled="false"]'),
    });
    take.say('tool');
    take.frame(MAP.recipe);
    take.hold(3000);
    await take.click('[data-crafting-craft][data-crafting-craft-disabled="false"]', {
      ms: 300,
      into: MAP.app,
      after: () => take.appears(':text("Craft complete")'),
    });
    take.say('forge');
    take.hold(2800);
    take.frame();
    await take.click('#fabricate-app [data-action="close"]', { ms: 500 });
    take.say('herbs');
    take.hold(700);
    await take.walk('Wren', [
      { x: 800, y: 400 },
      { x: 900, y: 500 },
      { x: 1000, y: 600 },
      { x: 1100, y: 600 },
      { x: 1200, y: 600 },
      { x: 1300, y: 600 },
      { x: 1400, y: 700 },
      { x: 1500, y: 800 },
      { x: 1500, y: 900 },
    ]);
    take.say('pick');
    await take.appears(PROMPT);
    take.frame(MAP.prompt);
    take.hold(1900);
    await take.click(INTERACT, { ms: 700, into: null, after: () => take.appears(ATTEMPT) });
    take.say('gather');
    take.hold(2700);
    await take.click(ATTEMPT, { ms: 700 });
    await take.finishRoll();
    take.say('petals');
    await take.click('[data-player-nav-tab="inventory"]', { ms: 500 });
    await take.click('.inventory-card:has-text("Moonpetal")', { ms: 3000 });

    take.add(setup);
    take.card('end', 8000);
  },
};
