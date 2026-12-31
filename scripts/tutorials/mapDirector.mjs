/**
 * The director for lessons that need Foundry's own map, which the View Lab has none of. It drives a
 * GM and a player window joined to one throwaway Foundry world, and records them like the lab.
 */
import {
  authenticateIfRequired,
  getPathname,
  joinWorldSession,
  launchWorld,
} from '../lib/foundryBrowserBoot.js';
import { collectPageFailures } from '../lib/primitiveLabBrowser.js';

import { Director, SHOT_SCALE, WINDOW } from './director.mjs';
import { seedMapWorld } from './mapWorlds.mjs';

const ADMIN_KEY = 'fabricate-test-admin';
const WORLD_ID = 'fabricate-smoke-ci';
const GM = 'Gamemaster';
const PLAYER = 'Wren’s player';
/** What a paused world, a tour or a join notice would lay over the map. */
const TIDY = '#notifications, .tour, #pause { display: none !important; }';

/** The parts of the player's and the GM's window that map lessons zoom to. */
export const REGIONS_ON_MAP = Object.freeze({
  /** The interaction prompt, low in the window, with the token above it. */
  prompt: [220, 170, 1160],
  /** The app's own window, then its open recipe. */
  app: [150, 34, 1300],
  recipe: [560, 110, 900],
  config: [300, 90, 1160],
  /** The manager's page, right of its navigation. */
  page: [240, 100, 1330],
});

const isReady = () => {
  const { canvas, game } = globalThis;
  return game?.ready === true && Boolean(game.fabricate) && canvas?.ready === true;
};

export class MapDirector extends Director {
  windows = {};

  /** Seed the lesson's world, then join it as the GM and as Wren's player. */
  async boot(world, maps) {
    const gm = await this.join(GM);
    await gm.page.evaluate(async () => {
      const { game } = globalThis;
      if (!game.modules.get('fabricate').active) {
        await game.settings.set('core', 'moduleConfiguration', { fabricate: true });
      }
    });
    await this.reload(gm.page);
    await seedMapWorld(gm.page, world, maps);
    await this.reload(gm.page);
    await gm.page.evaluate(() => {
      const { game } = globalThis;
      if (game.paused) game.togglePause(false, { broadcast: true });
    });
    gm.problems.length = 0;
    this.windows = { gm, player: await this.join(PLAYER) };
    for (const { page } of Object.values(this.windows)) {
      await page.waitForFunction(isReady, null, { timeout: 60_000 });
      await page.addStyleTag({ content: TIDY });
      // Each client draws the other's pointer on the map. Stills need no more than a few frames.
      await page.evaluate(() => {
        globalThis.canvas.controls.cursors.visible = false;
        globalThis.canvas.app.ticker.maxFPS = 15;
      });
    }
  }

  /** Load the world again, between Fabricate's start-up writes: cutting one off blocks crafting. */
  async reload(page) {
    await page.waitForTimeout(2500);
    await page.reload();
    await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 60_000 });
  }

  async join(userLabel) {
    const context = await this.browser.newContext({
      viewport: WINDOW,
      deviceScaleFactor: SHOT_SCALE,
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    context.setDefaultTimeout(20_000);
    const page = await context.newPage();
    const problems = collectPageFailures(page);
    await page.goto(`${this.baseUrl}/join`, { waitUntil: 'networkidle' });
    await authenticateIfRequired(page, { adminKey: ADMIN_KEY });
    if (!['/join', '/game'].includes(getPathname(page.url()))) {
      await launchWorld(page, { worldId: WORLD_ID, foundryUrl: this.baseUrl });
    }
    await joinWorldSession(page, { userLabel });
    await page.waitForFunction(() => globalThis.game?.ready === true, null, { timeout: 60_000 });
    return { page, problems };
  }

  /** Turn to one window, which keeps whatever is open in it. */
  async open({ as }) {
    const { page, problems } = this.windows[as];
    this.page = page;
    this.problems = problems;
    await this.page.bringToFront();
    this.origin = { x: 0, y: 0 };
    this.cursor = [1180, 780];
    this.rect = null;
    await this.page.mouse.move(...this.cursor);
    await this.shoot();
    this.timeline.push({ type: 'scene', shot: this.shot, cursor: this.cursor });
  }

  /** As the lab settles, but never for long: Foundry holds images it only loads when they show. */
  async settle() {
    const drawn = this.page.evaluate(async () => {
      const { document, requestAnimationFrame } = globalThis;
      const shown = [...document.images].filter((img) => img.offsetParent);
      await Promise.all(shown.map((img) => img.decode().catch(() => {})));
      await new Promise((done) => {
        requestAnimationFrame(() => requestAnimationFrame(done));
      });
    });
    await Promise.race([drawn, this.page.waitForTimeout(1500)]);
  }

  async photograph(options) {
    await this.page.screenshot(options);
  }

  /** Where a map point shows in the window. */
  async onMap(x, y) {
    return this.page.evaluate(
      (at) => {
        const spot = globalThis.canvas.stage.worldTransform.apply(at);
        return [spot.x, spot.y];
      },
      { x, y }
    );
  }

  /** Hold the map still on one view, so shots of it line up. */
  async look(x, y, scale) {
    await this.page.evaluate((view) => globalThis.canvas.pan(view), { x, y, scale });
    await this.reshoot(400);
  }

  /** Click a point of the map, such as a token on it. */
  async clickMap(x, y, { ms = 500 } = {}) {
    this.cursor = await this.onMap(x, y);
    this.timeline.push({ type: 'move', to: this.cursor }, { type: 'click' });
    await this.page.mouse.move(...this.cursor);
    await this.page.mouse.click(...this.cursor);
    await this.page.waitForTimeout(300);
    await this.reshoot();
    this.hold(ms);
  }

  /**
   * Walk the player's token through map points, a grid square at a time. Each stride is drawn on
   * this window alone, and the arrival is the real move that Foundry's regions answer.
   */
  async walk(name, stops, { frames = 5 } = {}) {
    const step = (at, real) =>
      this.page.evaluate(
        async ({ name, at, real }) => {
          const token = globalThis.canvas.tokens.placeables.find((entry) => entry.name === name);
          if (real) {
            await token.document.update(at, { animate: false });
            return;
          }
          token.mesh.position.set(at.x + token.w / 2, at.y + token.h / 2);
          token.position.set(at.x, at.y);
        },
        { name, at, real }
      );
    let from = await this.page.evaluate((label) => {
      const { document } = globalThis.canvas.tokens.placeables.find(({ name }) => name === label);
      return { x: document.x, y: document.y };
    }, name);
    for (const to of stops) {
      for (let frame = 1; frame < frames; frame += 1) {
        const t = frame / frames;
        await step({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, false);
        await this.reshoot(0);
        this.hold(34);
      }
      await step(to, true);
      await this.page.waitForTimeout(250);
      await this.reshoot(0);
      this.hold(34);
      from = to;
    }
  }

  /** Drag a listed entry out of its window and drop it on the map. */
  async dragToMap(selector, [x, y], { icon, label }, { ms = 900 } = {}) {
    await this.move(selector);
    const to = await this.onMap(x, y);
    await this.page.mouse.move(...this.cursor);
    await this.page.mouse.down();
    await this.page.mouse.move(this.cursor[0] + 12, this.cursor[1] + 12, { steps: 4 });
    await this.page.mouse.move(...to, { steps: 12 });
    await this.page.mouse.up();
    this.cursor = to;
    this.timeline.push({ type: 'drag', to, icon, label, here: true });
    await this.page.waitForTimeout(1200);
    await this.reshoot(200);
    this.hold(ms);
  }

  /** Film something without showing it yet; `add` puts it in the video later. */
  async apart(film) {
    const shown = this.timeline;
    this.timeline = [];
    await film();
    const filmed = this.timeline;
    this.timeline = shown;
    return filmed;
  }

  add(filmed) {
    this.timeline.push(...filmed);
  }

  /** Open a window where the lesson needs it, clear of what the map has to show. */
  async place(id, position) {
    await this.page.waitForFunction(
      (key) => globalThis.foundry.applications.instances.get(key)?.rendered === true,
      id
    );
    await this.page.evaluate(
      ([key, where]) => globalThis.foundry.applications.instances.get(key).setPosition(where),
      [id, position]
    );
    await this.page.waitForTimeout(500);
  }

  /** Wait for something another client or the server has to answer. */
  async appears(selector) {
    await this.page.locator(selector).first().waitFor({ state: 'visible' });
    await this.page.waitForTimeout(300);
    await this.reshoot(200);
  }

  /** Press one of Fabricate's buttons in Foundry's Items sidebar, opening the sidebar if it is shut. */
  async fromSidebar(action, options) {
    const button = `#sidebar button[data-fabricate-action="${action}"]`;
    const shut = !(await this.page.evaluate(() => globalThis.ui.sidebar.expanded));
    if (shut) await this.click('#sidebar-tabs [data-tab="items"]', { ms: 500 });
    await this.click(button, options);
  }

  /** Shut the sidebar, which otherwise covers the right of the map. */
  async shutSidebar() {
    await this.page.evaluate(() => globalThis.ui.sidebar.collapse());
    await this.page.waitForTimeout(400);
  }

  /** Open the player's app on one tab. */
  async openPlayer(tab) {
    await this.fromSidebar(tab === 'crafting' ? 'craft' : tab, {
      ms: 500,
      after: async () => {
        await this.shutSidebar();
        await this.place('fabricate-app', { left: 60, top: 40, width: 1280, height: 820 });
      },
    });
  }

  /** Open the manager on one crafting system, as wide as the window allows. */
  async openManager(systemName) {
    await this.fromSidebar('manage', {
      ms: 900,
      after: async () => {
        await this.shutSidebar();
        await this.place('fabricate-crafting-system-manager', {
          left: 20,
          top: 15,
          width: 1560,
          height: 870,
        });
      },
    });
    await this.click(`.manager-system-row:has-text("${systemName}")`, { ms: 500 });
  }

  /** Roll, when what was started asks for it, and wait for the answer. */
  async finishRoll() {
    const roll = '[data-roll-prompt] button[type="submit"]';
    await this.page
      .locator(roll)
      .waitFor({ state: 'visible', timeout: 4000 })
      .catch(() => {});
    if (await this.has(roll)) await this.click(roll, { ms: 300 });
    await this.page.waitForTimeout(1500);
    await this.reshoot(200);
    this.hold(1200);
  }
}
