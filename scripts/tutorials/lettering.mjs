/** Captions, cards and the cursor as transparent PNGs, set in Fabricate's own faces. */
import { join } from 'node:path';

/** The caption band above the app window, and the whole frame a card covers. */
const BAND = Object.freeze({ width: 1920, height: 140 });
const CARD = Object.freeze({ width: 1920, height: 1080 });
const INK = '#fff4e2';
const ACCENT = '#f0c391';
const FACES = ['600 48px Spectral', '500 22px "JetBrains Mono"'];

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');

const styles = (font) => `
  @font-face { font-family: Spectral; font-weight: 600;
    src: url(data:font/woff2;base64,${font('spectral-latin-600-normal.woff2')}); }
  @font-face { font-family: "JetBrains Mono"; font-weight: 500;
    src: url(data:font/woff2;base64,${font('jetbrains-mono-latin-500-normal.woff2')}); }
  * { margin: 0; box-sizing: border-box; }
  body { background: transparent; }
  #stage { display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; white-space: nowrap; }
  .kicker { font: 500 22px/1.2 "JetBrains Mono"; letter-spacing: 0.14em; text-transform: uppercase;
    color: ${ACCENT}; }
  .text { font: 600 48px/1.2 Spectral; color: ${INK}; margin-top: 6px; }
  .card .kicker { font-size: 28px; }
  .card .text { font-size: 104px; margin-top: 18px; }
  .card .sub { font: 600 42px/1.3 Spectral; color: ${ACCENT}; margin-top: 22px; }`;

const CURSOR = `<svg id="stage" xmlns="http://www.w3.org/2000/svg" width="48" height="60"
  viewBox="0 0 24 30"><path d="M3 2v21l5.2-4.6 3.5 8 3.9-1.7-3.5-7.9h7z" fill="#fff"
  stroke="#10161a" stroke-width="1.8" stroke-linejoin="round"/></svg>`;

/** One caption or card's markup. */
function markup({ kicker, text, sub }, size, kind) {
  const lines = [
    `<div class="kicker">${escape(kicker)}</div>`,
    `<div class="text">${escape(text)}</div>`,
    ...(sub ? [`<div class="sub">${escape(sub)}</div>`] : []),
  ];
  const box = `width:${size.width}px;height:${size.height}px`;
  return `<div id="stage" class="${kind}" style="${box}">${lines.join('')}</div>`;
}

/**
 * Write `caption-<key>.png` and `card-<key>.png` for every entry of the episode, and `cursor.png`.
 * Fails when a face falls back or a line is wider than the frame.
 */
export async function renderLettering(browser, { episode, output, font }) {
  const page = await browser.newPage({ viewport: CARD });
  const css = styles(font);
  const jobs = [
    ...Object.entries(episode.captions).map(([key, spec]) => [
      `caption-${key}`,
      markup(spec, BAND, 'caption'),
    ]),
    ...Object.entries(episode.cards).map(([key, spec]) => [
      `card-${key}`,
      markup(spec, CARD, 'card'),
    ]),
    ['cursor', CURSOR],
  ];
  for (const [name, html] of jobs) {
    await page.setContent(`<style>${css}</style>${html}`);
    const fault = await page.evaluate(async (faces) => {
      const { fonts } = globalThis.document;
      await Promise.all(faces.map((face) => fonts.load(face)));
      const missing = faces.filter((face) => !fonts.check(face));
      if (missing.length > 0) return `faces fell back: ${missing.join(', ')}`;
      const wide = [...globalThis.document.querySelectorAll('#stage > div')].some(
        (line) => line.scrollWidth > 1800
      );
      return wide ? 'a line is too wide for the frame' : null;
    }, FACES);
    if (fault) throw new Error(`${name}: ${fault}`);
    await page
      .locator('#stage')
      .screenshot({ path: join(output, `${name}.png`), omitBackground: true });
  }
  await page.close();
}
