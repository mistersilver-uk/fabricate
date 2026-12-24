/**
 * The published `Disclosure`'s `title` and `note`, measured in Chromium on the markup the seam
 * draws, under core's button rules and the module sheet: the heading and button Chromium's
 * accessibility tree names by the title, the note and a head slot's text in that order, the title
 * in the type a published `InspectorCard` draws its title in, the note's ink against the head's
 * fill and hover fill over the seven palettes, and a long title wrapping inside a 200px card.
 * Limit: the markup is static, so it calls no `onToggle`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { chromiumAxDescribed } from '../helpers/chromiumAxNode.js';
import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';
import { contrast, flatten } from '../helpers/themePaletteContrast.js';

const { ui, freshTarget } = publishedEntrySeam('fab-disclosure-title-rendered-');
const BUTTON_SHEET = readFileSync(
  resolve(import.meta.dirname, '../fixtures/foundry-core-button-min.css'),
  'utf8'
);
const THEMES = Object.freeze([
  'fabricate',
  'mythwright',
  'ironblood-forge',
  'hearth-herb',
  'starglass-arcana',
  'foundry-native',
  'sovereign',
]);
const TITLE = 'Ironwrights’ Guild';
const NOTE = 'Forge, assay office and the east quay';
const CHIP = 'Honoured';
const UNSPACED = 'Ironwrights’GuildOfTheNorthernCoastAndTheEastQuays';

/** Each case's Disclosure props beside `onToggle`, by `data-case`, and its card's width. */
const CASES = Object.freeze({
  titled: [{ title: TITLE, note: NOTE }, 360],
  untold: [{ title: TITLE }, 360],
  chipped: [{ title: TITLE, note: NOTE, head: true }, 360],
  long: [{ title: UNSPACED, note: NOTE }, 200],
});

/** The seam's markup for each case, and an `InspectorCard` titled alike as the type's baseline. */
async function drawnCases() {
  const cells = [];
  for (const [id, [props, width]] of Object.entries(CASES)) {
    const target = freshTarget();
    const handle = ui().mount('Disclosure', { target, props: { ...props, onToggle() {} } });
    if (props.head) handle.slot('head').innerHTML = `<span data-chip>${CHIP}</span>`;
    await settle();
    cells.push(`<div data-case="${id}" style="width:${width}px">${target.innerHTML}</div>`);
  }
  const card = freshTarget();
  ui().mount('InspectorCard', { target: card, props: { title: TITLE } });
  await settle();
  cells.push(`<div data-case="card" style="width:360px">${card.innerHTML}</div>`);
  return cells.join('');
}

let browser;
let tab;

describe('the published Disclosure’s title and note in Chromium', () => {
  before(async () => {
    const cells = await drawnCases();
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 600, height: 800 } });
    await tab.setContent(
      renderedPageHead([]).replace(
        '<meta charset="utf-8">',
        () => `<meta charset="utf-8"><style>${BUTTON_SHEET}</style>`
      ) +
        '<body class="game"><div class="fabricate fabricate-app" data-fabricate-theme="fabricate" style="padding:8px;display:grid;gap:8px;font-size:13px">' +
        `${cells}<i data-token="--fab-surface-raised" style="background:var(--fab-surface-raised)"></i></div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  const tree = async (id) => String(await tab.locator(`[data-case="${id}"]`).ariaSnapshot());
  const computed = (selector, properties) =>
    tab.$eval(
      selector,
      (node, names) => names.map((name) => getComputedStyle(node)[name]),
      properties
    );

  it('names the heading and its button by the title, then the head slot, the note left out', async () => {
    assert.equal(await tree('titled'), `- heading "${TITLE}" [level=3]:\n  - button "${TITLE}"`);
    const chipped = [TITLE, CHIP].join(' ');
    assert.equal(
      await tree('chipped'),
      `- heading "${chipped}" [level=3]:\n  - button "${chipped}"`
    );
  });

  it('describes the button by its note, and a card with no note by nothing', async () => {
    const head = (id) => `[data-case="${id}"] .fabricate-disclosure-head`;
    assert.deepEqual(await chromiumAxDescribed(tab, head('titled')), {
      role: 'button',
      name: TITLE,
      description: NOTE,
    });
    assert.deepEqual(await chromiumAxDescribed(tab, head('chipped')), {
      role: 'button',
      name: [TITLE, CHIP].join(' '),
      description: NOTE,
    });
    assert.deepEqual(await chromiumAxDescribed(tab, head('untold')), {
      role: 'button',
      name: TITLE,
      description: '',
    });
  });

  it('draws the title in the type a published InspectorCard draws its title in', async () => {
    const TYPE = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'color'];
    assert.deepEqual(
      await computed('[data-case="titled"] .fabricate-disclosure-title', TYPE),
      await computed('[data-case="card"] .fab-card-title', TYPE)
    );
  });

  it('draws the note under the title, and the head slot after them on the title’s line', async () => {
    const box = (part) => tab.locator(`[data-case="chipped"] ${part}`).boundingBox();
    const [title, note, chip] = await Promise.all([
      box('.fabricate-disclosure-title'),
      box('.fabricate-disclosure-note'),
      box('[data-chip]'),
    ]);
    assert.ok(note.y >= title.y + title.height, 'the note is under the title');
    assert.ok(chip.x >= title.x + title.width, 'the slot follows the title block');
  });

  it('clears 4.5:1 for the note on the card’s fill and its hover fill in every palette', async () => {
    const paletteForm = (value) => {
      const [r, g, b, a = '1'] = value.match(/[\d.]+/gu);
      return `rgb(${r} ${g} ${b} / ${Number(a) * 100}%)`;
    };
    const shortfalls = [];
    for (const theme of THEMES) {
      const { card, raised, note } = await tab.evaluate((id) => {
        document.querySelector('.fabricate').dataset.fabricateTheme = id;
        const read = (selector, property) =>
          getComputedStyle(document.querySelector(selector))[property];
        return {
          card: read('[data-case="titled"] .fabricate-disclosure', 'backgroundColor'),
          raised: read('[data-token]', 'backgroundColor'),
          note: read('[data-case="titled"] .fabricate-disclosure-note', 'color'),
        };
      }, theme);
      const fill = paletteForm(card);
      for (const [ground, base] of [
        ['fill', fill],
        ['hover', flatten(paletteForm(raised), fill)],
      ]) {
        const ratio = contrast(paletteForm(note), base);
        if (ratio < 4.5) shortfalls.push(`${theme}: note on ${ground} ${ratio.toFixed(2)}`);
      }
    }
    assert.deepEqual(shortfalls, []);
  });

  it('wraps an unspaced title inside a 200px card, never under the chevron', async () => {
    const fit = await tab.$eval('[data-case="long"]', (cell) => {
      const title = cell.querySelector('.fabricate-disclosure-title').getBoundingClientRect();
      const chevron = cell.querySelector('.fabricate-disclosure-chevron').getBoundingClientRect();
      const lineHeight = Number.parseFloat(
        getComputedStyle(cell.querySelector('.fabricate-disclosure-title')).lineHeight
      );
      return {
        lines: Math.round(title.height / lineHeight),
        clear: title.right <= chevron.left,
        inside: title.right <= cell.getBoundingClientRect().right,
      };
    });
    assert.ok(fit.lines >= 2, `the title wraps (${fit.lines} lines)`);
    assert.ok(fit.clear && fit.inside, 'inside the head, before the chevron');
  });
});
