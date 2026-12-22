/**
 * The published `InspectorCard`'s `fill` and `footer`, measured in Chromium on the markup the seam
 * draws, in a 320px-high flex row beside a list as the editor pane is, at 192, 366, 546 and
 * 1026px: a filled card as tall as its row with the body scrolling and the footer on the bottom
 * edge under a 1px rule; a short body leaving the footer where it was; a card with neither drawn
 * at its content height; a footer alone following its body; and Tab reaching a scrolling body.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { chromium } from 'playwright';

import { settle } from '../helpers/publishedComponentModules.js';
import { publishedEntrySeam } from '../helpers/publishedEntrySeam.js';
import { renderedPageHead } from '../helpers/renderedPageHead.js';

const { mountEntry } = publishedEntrySeam('fab-card-fill-rendered-');
const WIDTHS = Object.freeze([192, 366, 546, 1026]);
const PANE = 320;
const LINES = (count) =>
  Array.from({ length: count }, (_, at) => `<p style="margin:0">Line ${at}</p>`).join('');
const DELETE = '<button type="button" data-control style="width:120px;height:30px">Delete</button>';
const TITLE = { title: 'Guild examination' };

/** Each case's props and body, keyed by `data-case`. */
const CASES = Object.freeze({
  filled: [{ ...TITLE, fill: true, footer: true, children: true }, LINES(40)],
  short: [{ ...TITLE, fill: true, footer: true, children: true }, LINES(2)],
  'filled-plain': [{ ...TITLE, fill: true, children: true }, LINES(40)],
  'footer-only': [{ ...TITLE, footer: true, children: true }, LINES(2)],
  bare: [{ ...TITLE, children: true }, LINES(2)],
  'not-true': [{ ...TITLE, fill: 'true', footer: true, children: true }, LINES(2)],
});

async function drawn(props, body) {
  const { target, handle } = mountEntry('InspectorCard', props);
  await settle();
  if (props.children) handle.slot('children').innerHTML = body;
  if (props.footer) handle.slot('footer').innerHTML = DELETE;
  const markup = target.innerHTML;
  handle.destroy();
  return markup;
}

describe('InspectorCard fill and footer, rendered', () => {
  let browser;
  let tab;

  before(async () => {
    const rows = [];
    for (const width of WIDTHS) {
      for (const [name, [props, body]] of Object.entries(CASES)) {
        rows.push(
          `<div style="display:flex;height:${PANE}px;margin-bottom:8px">` +
            `<div style="width:40px;flex:none"></div>` +
            `<div data-case="${name}-${width}" style="width:${width}px;flex:none">` +
            `${await drawn(props, body)}</div></div>`
        );
      }
    }
    browser = await chromium.launch();
    tab = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await tab.setContent(
      `${renderedPageHead([])}<body class="game"><div class="fabricate fabricate-app" ` +
        `style="font-family:Arial,sans-serif">${rows.join('')}</div></body></html>`,
      { waitUntil: 'load' }
    );
  });

  after(async () => {
    await browser?.close();
  });

  /** The boxes of a case's pane, card, body, footer and button, and what the rule draws. */
  const boxes = (name, width) =>
    tab.evaluate(
      ([key, at]) => {
        const pane = document.querySelector(`[data-case="${key}-${at}"]`);
        const card = pane.firstElementChild;
        const body = card.querySelector(':scope > .fab-card-body');
        const footer = card.querySelector(':scope > .fab-card-footer');
        const box = (node) => {
          if (!node) return null;
          const { left, right, top, bottom, height, width: wide } = node.getBoundingClientRect();
          return { left, right, top, bottom, height, width: wide };
        };
        const rule = footer ? getComputedStyle(footer) : null;
        const probe = document.createElement('i');
        probe.style.borderTop = '1px solid var(--fab-border)';
        card.append(probe);
        const edge = getComputedStyle(probe).borderTopColor;
        probe.remove();
        return {
          pane: box(pane),
          card: box(card),
          body: box(body),
          footer: box(footer),
          button: box(footer?.querySelector('button')),
          padding: parseFloat(getComputedStyle(card).paddingBottom),
          border: parseFloat(getComputedStyle(card).borderBottomWidth),
          rule: rule && {
            width: rule.borderTopWidth,
            style: rule.borderTopStyle,
            colour: rule.borderTopColor,
          },
          edge,
          scrolls: body ? body.scrollHeight - body.clientHeight : 0,
          overflowY: body ? getComputedStyle(body).overflowY : '',
          sideways: card.scrollWidth - card.clientWidth,
        };
      },
      [name, width]
    );

  for (const width of WIDTHS) {
    it(`takes the row's height and holds the footer on the bottom edge under a rule at ${width}px`, async () => {
      for (const name of ['filled', 'short']) {
        const found = await boxes(name, width);
        assert.ok(Math.abs(found.card.height - PANE) < 0.5, `${name}: ${found.card.height}px`);
        const inner = found.card.bottom - found.border - found.padding;
        assert.ok(Math.abs(found.footer.bottom - inner) < 0.5, `${name}: the footer's bottom edge`);
        assert.ok(found.body.bottom <= found.footer.top + 0.5, `${name}: the body ends first`);
        assert.deepEqual(found.rule, {
          width: '1px',
          style: 'solid',
          colour: found.edge,
        });
        assert.ok(
          found.button.top >= found.footer.top + 1 - 0.5,
          `${name}: the button is below the rule`
        );
        assert.ok(found.button.right <= found.footer.right + 0.5, `${name}: inside the card`);
        assert.ok(found.sideways <= 1, `${name}: nothing spills sideways`);
      }
    });

    it(`scrolls a long body between the head and the footer at ${width}px`, async () => {
      const long = await boxes('filled', width);
      assert.equal(long.overflowY, 'auto');
      assert.ok(long.scrolls > 100, `the body scrolls ${long.scrolls}px`);
      assert.ok(long.body.height < PANE - 60, 'the body is shorter than the card');
      const short = await boxes('short', width);
      assert.ok(short.scrolls <= 1, 'a short body does not scroll');
      assert.ok(
        Math.abs(short.footer.bottom - short.pane.top - (long.footer.bottom - long.pane.top)) < 0.5,
        'the footer holds'
      );
    });

    it(`draws a card with neither, or a footer alone, at its content height at ${width}px`, async () => {
      const bare = await boxes('bare', width);
      const footerOnly = await boxes('footer-only', width);
      const notTrue = await boxes('not-true', width);
      for (const found of [bare, footerOnly, notTrue]) {
        assert.ok(found.card.height < PANE - 100, `${found.card.height}px, not the row's`);
        assert.equal(found.overflowY === 'auto', false);
      }
      assert.equal(bare.body, null);
      assert.ok(footerOnly.footer.top >= footerOnly.body.bottom - 0.5, 'the footer follows');
      assert.ok(footerOnly.footer.top - footerOnly.body.bottom < 30, 'directly, not at the edge');
      assert.deepEqual(
        [notTrue.card.width, notTrue.card.height],
        [footerOnly.card.width, footerOnly.card.height],
        '"true" as text is not a fill'
      );
    });
  }

  it('lets Tab reach a body that scrolls and holds nothing to focus, and one that does not scroll not', async () => {
    const tabbed = async (name) => {
      await tab.evaluate(() => document.activeElement?.blur());
      await tab.locator(`[data-case="${name}-366"]`).scrollIntoViewIfNeeded();
      await tab.evaluate((key) => {
        const before = document.createElement('button');
        before.id = 'tab-start';
        document.querySelector(`[data-case="${key}-366"]`).before(before);
        before.focus();
      }, name);
      await tab.keyboard.press('Tab');
      const found = await tab.evaluate(() => {
        const active = document.activeElement;
        return {
          body: active?.classList.contains('fab-card-body') ?? false,
          region: active?.getAttribute('role') ?? '',
          name: active?.getAttribute('aria-labelledby') ?? '',
        };
      });
      await tab.evaluate(() => document.querySelector('#tab-start')?.remove());
      return found;
    };
    const scrolling = await tabbed('filled-plain');
    assert.equal(scrolling.body, true, 'Tab stops on the scrolling body');
    assert.equal(scrolling.region, 'region');
    assert.notEqual(scrolling.name, '');
    const still = await tabbed('bare');
    assert.equal(still.body, false);
  });
});
