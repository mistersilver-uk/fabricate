/**
 * Tutorial 16: moving a crafting system. Export it as a file and import it into another world,
 * then publish it as a module that carries its items along for other GMs.
 */
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MANAGER = 'fabricate-crafting-system-manager';
const EXPORT = '[data-manager-export]';
const FILE = join(tmpdir(), 'fabricate-brewing.json');
const ZIP = join(tmpdir(), 'brewing-basics-1.0.0.zip');
const FIELD = (name) => `[data-publish-field="${name}"]`;
/** The header's buttons and the list under them. */
const TOP = [500, 60, 1100];
/** The import dialog, its report, and the taller publish dialog. */
const IMPORT = [370, 205, 860];
const REPORT = [350, 212, 900];
const MODULE = [210, 137, 1180];

const say = (kicker, text) => ({ kicker, text });

export default {
  id: 'share-your-system',
  notices: [/notification: /],
  cards: {
    title: {
      kicker: 'Fabricate tutorials · 16',
      text: 'Share your crafting systems',
      sub: 'For your next campaign, or somebody else’s.',
    },
    import: {
      kicker: 'In another world',
      text: 'Bring it back in',
      sub: 'Same recipes, brand new campaign.',
    },
    module: {
      kicker: 'For other GMs',
      text: 'Publish it as a module',
      sub: 'This way, the items go too.',
    },
    end: {
      kicker: 'Fabricate for Foundry VTT',
      text: 'Move a system between worlds',
      sub: 'Full guide: mistersilver-uk.github.io/fabricate',
    },
  },
  captions: {
    brewing: say('Export', 'This brewing system has earned a second campaign.'),
    menu: say('Export', 'Select it, and open the Export menu.'),
    json: say('Export', 'Export JSON saves the whole system to one file.'),
    empty: say('Import', 'This world has no crafting yet.'),
    open: say('Import', 'Press Import and pick the file.'),
    clash: say('Import', 'If the system’s already here, you can skip, replace or copy it.'),
    report: say('Import', 'The file carries the rules, not the items. These are the ones to add.'),
    arrived: say('Import', 'And there’s the brewery, recipe and all.'),
    publish: say('Publish', 'To share with other GMs, choose Publish as module.'),
    tick: say('Publish', 'Tick the systems to include.'),
    name: say('Publish', 'Give the module an id, a title and an author.'),
    about: say('Publish', 'Tell people what’s inside.'),
    download: say('Publish', 'Download it, and you’ve got a module to hand out.'),
    install: say('Publish', 'They unzip it into Foundry’s modules folder and switch it on.'),
  },

  async run(take) {
    take.card('title', 3200);
    await take.open({ app: MANAGER, state: 'brewery' });
    take.say('brewing');
    await take.click('button:has-text("All crafting systems")', { ms: 2100 });
    take.say('menu');
    take.frame(TOP);
    await take.click(EXPORT, { ms: 1700 });
    take.say('json');
    await take.save('[data-menu-item="export-json"]', FILE, { ms: 2900 });

    take.card('import', 2700);
    await take.open({ app: MANAGER, state: 'fresh' });
    take.say('empty');
    take.hold(2000);
    take.say('open');
    await take.click('[data-manager-import-system]', { ms: 700, into: IMPORT });
    await take.choose('input[name="importFile"]', FILE, { ms: 1500 });
    take.say('clash');
    await take.move('input[name="conflictMode"][value="skip"]');
    take.hold(3000);
    await take.click('dialog button:has-text("Import"), .dialog button:has-text("Import")', {
      ms: 600,
      into: REPORT,
    });
    take.say('report');
    take.hold(3000);
    await take.click('[data-import-report-close]', { ms: 500 });
    take.say('arrived');
    take.frame();
    await take.click('#manager-nav-crafting', { ms: 400 });
    await take.click('#manager-crafting-nav-recipes', { ms: 2600 });

    take.card('module', 2700);
    await take.open({ app: MANAGER, state: 'brewery' });
    await useFoundryIcons(take);
    await take.click('button:has-text("All crafting systems")', { ms: 300 });
    take.say('publish');
    take.frame(TOP);
    await take.click(EXPORT, { ms: 900 });
    await take.click('[data-menu-item="publish-module"]', { ms: 900, into: MODULE });
    take.say('tick');
    await take.move('[data-publish-systems] input[type="checkbox"]');
    take.hold(2300);
    take.say('name');
    await take.type(FIELD('id'), 'brewing-basics', { clear: true, keyMs: 45, ms: 300 });
    await take.type(FIELD('title'), 'Brewing Basics', { clear: true, keyMs: 45, ms: 300 });
    await take.type(FIELD('authors'), 'Wren’s GM', { keyMs: 45, ms: 900 });
    take.say('about');
    await take.reveal(FIELD('description'), { margin: 120 });
    await take.type(FIELD('description'), 'Ale, from grain to glass.', { keyMs: 40, ms: 1200 });
    take.say('download');
    await take.save('[data-publish-download]', ZIP, { ms: 2600 });
    take.say('install');
    take.frame();
    take.hold(3400);
    take.card('end', 8000);
  },
};

/** Name the items' icons as a real world does: the lab serves Foundry's own from another path. */
function useFoundryIcons(take) {
  return take.page.evaluate(() => {
    for (const item of globalThis.game.items) {
      item.img = item.img.replace('/@foundry-chrome/icons/', 'icons/');
    }
  });
}
