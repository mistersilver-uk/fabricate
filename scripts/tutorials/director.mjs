/**
 * Drives one tutorial scene in the View Lab and records it as a timeline: numbered full-window
 * shots, and between them the cursor moves, clicks, drags, camera framings and captions that
 * `compose.py` animates. Shots are stills, so motion is drawn once, smoothly, in the compositor.
 */
import { join } from 'node:path';

import { collectPageFailures } from '../lib/primitiveLabBrowser.js';
import { TOLERATED_WARNINGS } from '../lib/viewLabCases.js';

const MOUNT_PATH = '/tests/view-lab/index.html';
const TIMEOUT_MS = 120_000;
/**
 * Every episode's window, in CSS pixels: 16:9 like the video, and wider than the UI's condensed
 * layouts, which wrap picker rows. Zoom with `frame`, never with a smaller window. The scale keeps
 * a 2x camera push sharp at 1080p.
 */
export const WINDOW = Object.freeze({ width: 1600, height: 900 });
export const SHOT_SCALE = 2;
/** The parts of the window episodes zoom to, as `frame` rectangles. */
export const REGIONS = Object.freeze({
  /** The player's inventory cards, and the open item's or the bulk selection's panel beside them. */
  pack: [80, 95, 800],
  packDetail: [870, 95, 730],
  /** The player's details pane: the open recipe, and the crafting run at the top of the same pane. */
  recipe: [505, 95, 665],
  recipeAndRun: [505, 95, 665],
  run: [505, 95, 665],
  /** The alchemy bench beside the character's components, and beside their known recipes. */
  bench: [380, 200, 1210],
  benchAndKnown: [80, 158, 1210],
  /** The roll prompt, which opens in the middle of the window. */
  prompt: [445, 230, 710],
  /** The GM's page right of the navigation: beside an inspector, its lower part, and full width. */
  page: [225, 180, 1080],
  pageLow: [225, 292, 1080],
  widePage: [225, 135, 1360],
});
/** What a click can open over the page, which has to be in frame as well. */
const OPENED = '[role="listbox"], [role="menu"], [data-roll-prompt]';
const FRAME = '[data-view-lab-frame]';
/** Out of the window, so the first shot of a scene has nothing hovered. */
const CURSOR_REST = Object.freeze([1480, 870]);

export class Director {
  timeline = [];
  shots = 0;
  shot = null;
  page = null;
  problems = [];
  origin = null;
  cursor = [...CURSOR_REST];
  rect = null;

  /** `notices` are the Fabricate notifications the episode means to raise; any other fails it. */
  constructor({ browser, baseUrl, output, captions, notices = [] }) {
    this.browser = browser;
    this.baseUrl = baseUrl;
    this.output = output;
    this.captions = captions;
    this.tolerated = [...TOLERATED_WARNINGS, ...notices];
  }

  async open(query) {
    await this.page?.context().close();
    const context = await this.browser.newContext({
      viewport: { width: WINDOW.width + 120, height: WINDOW.height + 80 },
      deviceScaleFactor: SHOT_SCALE,
      colorScheme: 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
      reducedMotion: 'reduce',
    });
    context.setDefaultTimeout(10_000);
    this.page = await context.newPage();
    this.problems = collectPageFailures(this.page);
    const search = new URLSearchParams({
      world: 'tutorial',
      dialog: 'open',
      ...query,
      w: String(WINDOW.width),
      h: String(WINDOW.height),
    });
    await this.page.goto(`${this.baseUrl}${MOUNT_PATH}?${search}`, { timeout: TIMEOUT_MS });
    await this.page.waitForFunction(
      () => {
        const { viewLabReady, viewLabError } = globalThis.document.body.dataset;
        return viewLabReady !== undefined || viewLabError !== undefined;
      },
      null,
      { timeout: TIMEOUT_MS }
    );
    const failure = await this.page.evaluate(() => globalThis.document.body.dataset.viewLabError);
    if (failure) throw new Error(failure);
    await this.refuseCondensedLayout();
    this.origin = await this.page.locator(FRAME).boundingBox();
    this.cursor = [...CURSOR_REST];
    this.rect = null;
    await this.shoot();
    this.timeline.push({ type: 'scene', shot: this.shot, cursor: this.cursor });
  }

  /** Fail when the window is narrow enough for one of the manager's condensed layouts. */
  async refuseCondensedLayout() {
    const widest = await this.page.evaluate(() => {
      const widths = [0];
      const read = (rules) => {
        for (const rule of rules) {
          const condensed = /^fabricate-manager \(max-width: (\d+)px\)$/.exec(rule.conditionText);
          if (condensed) widths.push(Number(condensed[1]));
          if (rule.cssRules) read(rule.cssRules);
        }
      };
      for (const sheet of globalThis.document.styleSheets) read(sheet.cssRules);
      return Math.max(...widths);
    });
    if (WINDOW.width <= widest) {
      throw new Error(`the window is ${WINDOW.width} wide, condensed at ${widest} or less`);
    }
  }

  /** A full-screen card between scenes, by its key in the episode's `cards`. */
  card(key, ms) {
    this.timeline.push({ type: 'card', card: key, ms });
  }

  /** Show a caption from here on. */
  say(key) {
    if (!this.captions[key]) throw new Error(`no caption "${key}"`);
    this.timeline.push({ type: 'caption', caption: key });
  }

  /** Frame a window rectangle `[x, y, width]` at 16:9, or the whole window for none. */
  frame(rect = null) {
    this.rect = rect;
    this.timeline.push({ type: 'camera', rect });
  }

  /** The part of the window viewers see, as `compose.py` clamps it. */
  view() {
    const [x, y, width] = this.rect ?? [0, 0, WINDOW.width];
    const height = (width * 9) / 16;
    return {
      left: Math.min(x, WINDOW.width - width),
      top: Math.min(y, WINDOW.height - height),
      width,
      height,
    };
  }

  /** Fail when any of an element is out of frame, since viewers would miss what happens to it. */
  refuseOffscreen(box, what) {
    const view = this.view();
    const left = box.x - this.origin.x;
    const top = box.y - this.origin.y;
    const over = {
      left: view.left - left,
      top: view.top - top,
      right: left + box.width - view.left - view.width,
      bottom: top + box.height - view.top - view.height,
    };
    const cut = Object.entries(over).filter(([, by]) => by > 1);
    if (cut.length === 0) return;
    const sides = cut.map(([side, by]) => `${side} by ${Math.ceil(by)}`).join(', ');
    throw new Error(`${what} is out of frame (${sides}); frame or reveal it first`);
  }

  hold(ms) {
    this.timeline.push({ type: 'hold', ms });
  }

  async shoot() {
    await this.settle();
    const problems = this.problems.filter((problem) =>
      this.tolerated.every((pattern) => !pattern.test(problem))
    );
    if (problems.length > 0) throw new Error(`console errors:\n  ${problems.join('\n  ')}`);
    this.shots += 1;
    this.shot = `${String(this.shots).padStart(4, '0')}.png`;
    await this.photograph({
      path: join(this.output, this.shot),
      animations: 'disabled',
      caret: 'hide',
    });
  }

  /** Wait until the window has finished drawing. */
  async settle() {
    await this.page.evaluate(() => globalThis.__FABRICATE_VIEW__.settle());
    // A cold image cache would otherwise photograph a blank tile.
    await this.page
      .locator(FRAME)
      .evaluate((root) =>
        Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => {})))
      );
  }

  async photograph(options) {
    await this.page.locator(FRAME).screenshot(options);
  }

  /** Photograph the window again and cut or fade to it. */
  async reshoot(fadeMs = 120) {
    await this.shoot();
    this.timeline.push({ type: 'shot', shot: this.shot, fadeMs });
  }

  target(selector) {
    return this.page.locator(selector).first();
  }

  /**
   * Scroll a target into view over several shots, so the page glides instead of jumping. A page that
   * fits the window has nothing to scroll; a target still hidden fails when it is clicked.
   */
  async reveal(selector, { margin = 90, steps = 12 } = {}) {
    const span = await this.target(selector).evaluate((element, room) => {
      let box = element.parentElement;
      while (
        box &&
        !(
          box.scrollHeight > box.clientHeight + 1 &&
          /auto|scroll/.test(globalThis.getComputedStyle(box).overflowY)
        )
      ) {
        box = box.parentElement;
      }
      if (!box) return null;
      box.dataset.tutorialGlide = '';
      const offset = element.getBoundingClientRect().top - box.getBoundingClientRect().top - room;
      return {
        start: box.scrollTop,
        end: Math.min(box.scrollTop + offset, box.scrollHeight - box.clientHeight),
      };
    }, margin);
    if (!span) return;
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const eased = t * t * (3 - 2 * t);
      await this.page.evaluate(
        (top) => {
          globalThis.document.querySelector('[data-tutorial-glide]').scrollTop = top;
        },
        span.start + (span.end - span.start) * eased
      );
      await this.reshoot(0);
      this.hold(50);
    }
    await this.page.evaluate(() => {
      delete globalThis.document.querySelector('[data-tutorial-glide]').dataset.tutorialGlide;
    });
  }

  async point(selector) {
    const box = await this.target(selector).boundingBox();
    if (!box) throw new Error(`the scene cannot reach "${selector}"`);
    const at = [
      box.x - this.origin.x + Math.min(box.width / 2, 120),
      box.y - this.origin.y + box.height / 2,
    ];
    if (at[0] < 0 || at[1] < 0 || at[0] > WINDOW.width || at[1] > WINDOW.height) {
      throw new Error(`"${selector}" is outside the window; reveal it first`);
    }
    const reachable = await this.target(selector).evaluate(
      (element, [x, y]) => {
        const hit = globalThis.document.elementFromPoint(x, y);
        return element.contains(hit) || hit?.contains(element) === true;
      },
      [this.origin.x + at[0], this.origin.y + at[1]]
    );
    if (!reachable) throw new Error(`"${selector}" is covered or scrolled away; reveal it first`);
    this.refuseOffscreen(box, `"${selector}"`);
    return at;
  }

  async move(selector) {
    this.cursor = await this.point(selector);
    this.timeline.push({ type: 'move', to: this.cursor });
  }

  /**
   * Move to a target and click it, holding `modifier` if given, then photograph what it did. `into`
   * frames where the effect lands as it happens; `null` is the whole window. `after` runs before the
   * photograph, for an effect that takes its time.
   */
  async click(selector, { ms = 500, modifier = null, into, after = null } = {}) {
    await this.move(selector);
    this.timeline.push({ type: 'click' });
    if (modifier) await this.page.keyboard.down(modifier);
    await this.page.mouse.click(this.origin.x + this.cursor[0], this.origin.y + this.cursor[1]);
    if (modifier) await this.page.keyboard.up(modifier);
    // Some saves and imports settle after the lab's own wait.
    await this.page.waitForTimeout(150);
    await after?.();
    if (into !== undefined) this.frame(into);
    await this.reshoot();
    for (const menu of await this.page.locator(OPENED).all()) {
      const box = (await menu.isVisible()) ? await menu.boundingBox() : null;
      if (box) this.refuseOffscreen(box, `what "${selector}" opened`);
    }
    this.hold(ms);
  }

  /** Move the world clock on by some days, as Foundry would tell every open window. */
  async passDays(days) {
    await this.page.evaluate((seconds) => {
      const { Hooks, game } = globalThis;
      game.time.worldTime += seconds;
      for (const { event, handler } of Hooks.registrations.values()) {
        if (event === 'updateWorldTime') handler(game.time.worldTime, seconds);
      }
    }, days * 86_400);
    await this.page.waitForTimeout(400);
    await this.reshoot(500);
  }

  /** Click a button that downloads a file, and keep the file so a later scene can open it. */
  async save(selector, file, options) {
    const [download] = await Promise.all([
      this.page.waitForEvent('download'),
      this.click(selector, options),
    ]);
    await download.saveAs(file);
  }

  /** Choose a file in the file field a dialog shows, as the system's own picker would. */
  async choose(selector, file, { ms = 700 } = {}) {
    await this.move(selector);
    this.timeline.push({ type: 'click' });
    await this.target(selector).setInputFiles(file);
    await this.reshoot();
    this.hold(ms);
  }

  /** Press one key, such as Escape to close a list that stays open for more choices. */
  async press(key, { ms = 500 } = {}) {
    await this.page.keyboard.press(key);
    await this.reshoot();
    this.hold(ms);
  }

  /** Click a field and type over it, a shot per keystroke. */
  async type(selector, text, { clear = false, ms = 500, keyMs = 65 } = {}) {
    await this.click(selector, { ms: 120 });
    if (clear) await this.page.keyboard.press('Control+A');
    for (const key of text) {
      await this.page.keyboard.type(key);
      await this.reshoot(0);
      this.hold(keyMs);
    }
    this.hold(ms);
  }

  /** Drop a world Item, drawn as arriving from Foundry's sidebar beyond the window's right edge. */
  async drop(selector, { uuid, icon, label }, { ms = 700 } = {}) {
    const to = await this.point(selector);
    this.cursor = to;
    this.timeline.push({ type: 'drag', to, icon, label });
    await this.target(selector).evaluate((element, id) => {
      const dataTransfer = new globalThis.DataTransfer();
      dataTransfer.setData('text/plain', JSON.stringify({ type: 'Item', uuid: id }));
      const fire = (name) =>
        element.dispatchEvent(
          new globalThis.DragEvent(name, { bubbles: true, cancelable: true, dataTransfer })
        );
      fire('dragover');
      fire('drop');
    }, uuid);
    await this.page.waitForTimeout(400);
    await this.reshoot();
    this.hold(ms);
  }

  async has(selector) {
    return (await this.page.locator(selector).count()) > 0;
  }

  async expect(selector, why) {
    if (!(await this.has(selector))) throw new Error(why);
  }
}
