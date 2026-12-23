/**
 * The published `RadioCardGroup` under `multiple` on Fabricate's real runtime in Chromium, mounted
 * through the page-session seam by `tests/fixtures/radio-card-multiple/mount.js` under a Vite dev
 * server: a card the cap disables refuses the pointer at the point it is drawn, a chosen card at
 * the cap takes it and lifts the cap, Tab stops only on enabled boxes, the box's keyboard ring
 * is the radio's, 2px of accent 2px clear, and an empty note stays in the tree, hidden from view.
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { createViteFixtureServer } from '../helpers/vite-fixture-server.js';

const fixtureServer = createViteFixtureServer({
  styleMountPrefix: '/@radio-card-multiple-styles/',
});
let page;

before(async () => {
  await fixtureServer.start();
  page = await fixtureServer.newPage({ viewport: { width: 600, height: 900 } });
  await page.goto(fixtureServer.url('/tests/fixtures/radio-card-multiple/index.html'), {
    waitUntil: 'load',
  });
  await page.waitForFunction(() => globalThis.__multipleCards && globalThis.__multipleCardsReady);
});

after(async () => {
  await fixtureServer.stop();
});

beforeEach(async () => {
  await page.evaluate(() => globalThis.__multipleCards.reset());
});

const card = (value) => `[data-radio-card-option="${value}"]`;
const box = (value) => `input[type="checkbox"][value="${value}"]`;
const calls = () => page.evaluate(() => globalThis.__multipleCards.calls.map((next) => [...next]));
const checked = () =>
  page.$$eval('input[type="checkbox"]:checked', (nodes) => nodes.map((node) => node.value));

/** What `elementFromPoint` reaches at the centre of the card for `value`, and its own label. */
async function hitAt(value) {
  const bounds = await page.locator(card(value)).boundingBox();
  assert.ok(bounds, `the ${value} card is drawn`);
  const point = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const inCard = await page.evaluate(
    ({ x, y, selector }) => Boolean(document.elementFromPoint(x, y)?.closest(selector)),
    { ...point, selector: card(value) }
  );
  return { point, inCard };
}

describe('a multiple RadioCardGroup at its cap, in Chromium', () => {
  it('refuses the pointer on a card the cap disables: the press lands on the card and changes nothing', async () => {
    const { point, inCard } = await hitAt('mine');
    assert.ok(inCard, 'no overlay takes the point above the capped card');
    assert.ok(await page.locator(box('mine')).isDisabled(), 'the capped box is disabled');
    await page.mouse.click(point.x, point.y);
    assert.deepEqual(await calls(), []);
    assert.deepEqual(await checked(), ['forage', 'hunt']);
  });

  it('takes the pointer on a chosen card at the cap, which clears it and lifts the cap', async () => {
    const chosen = await hitAt('hunt');
    assert.ok(chosen.inCard);
    await page.mouse.click(chosen.point.x, chosen.point.y);
    assert.deepEqual(await calls(), [['forage']]);
    const freed = await hitAt('mine');
    await page.mouse.click(freed.point.x, freed.point.y);
    assert.deepEqual(await calls(), [['forage'], ['forage', 'mine']]);
    assert.deepEqual(await checked(), ['forage', 'mine']);
  });

  it('stops Tab on each enabled box alone, past the capped and the disabled ones', async () => {
    await page.focus('[data-before]');
    const reached = [];
    for (let step = 0; step < 3; step += 1) {
      await page.keyboard.press('Tab');
      reached.push(
        await page.evaluate(() => {
          const element = document.activeElement;
          return element.value || Object.keys(element.dataset)[0];
        })
      );
    }
    assert.deepEqual(reached, ['forage', 'hunt', 'after']);
  });

  it('rings the focused box 2px wide and 2px clear in the accent, around the box', async () => {
    await page.focus('[data-before]');
    await page.keyboard.press('Tab');
    const ring = await page.$eval(box('forage'), (input) => {
      const style = getComputedStyle(input.parentElement);
      const accent = document.createElement('span');
      accent.style.color = 'var(--fab-accent)';
      input.parentElement.append(accent);
      const expected = getComputedStyle(accent).color;
      accent.remove();
      return {
        style: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
        accent: style.outlineColor === expected,
      };
    });
    assert.deepEqual(ring, { style: 'solid', width: '2px', offset: '2px', accent: true });
  });

  it('keeps an empty cap note in the tree, hidden from view, and draws the reason once the cap bites', async () => {
    const NOTE = '[data-reason-only] > [data-radio-card-count]';
    const read = () =>
      page.$eval(NOTE, (note) => {
        const style = getComputedStyle(note);
        const fieldset = note.closest('fieldset');
        return {
          text: note.textContent.trim(),
          display: style.display,
          position: style.position,
          describes: fieldset.getAttribute('aria-describedby').split(' ').includes(note.id),
        };
      });
    const before = await read();
    assert.equal(before.text, '');
    assert.notEqual(before.display, 'none');
    assert.equal(before.position, 'absolute');
    assert.ok(before.describes, 'the fieldset is described by the empty note');
    await page.click('[data-reason-only] input[type="checkbox"][value="north"]');
    const capped = await read();
    assert.equal(capped.text, 'One road at a time');
    assert.equal(capped.position, 'static');
  });
});
