/**
 * The published `Caption` in Chromium, on the markup the seam draws, under the module sheet and
 * the component's scoped style: the `.k-hint` face, in the body font, at 10.5px on a 1.5 line in `--fab-text-muted`
 * with no margin, which a host paragraph rule does not move, and a button whose `aria-describedby`
 * names it is described by the caption's text in Chromium's own accessibility tree.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { publishedAxPage } from '../helpers/publishedAxPage.js';

const TEXT = 'A set is offered to players once its activity is published.';

let page;

before(async () => {
  page = await publishedAxPage({
    tmpPrefix: 'fabricate-caption-rendered-',
    cases: [['caption', 'Caption', { text: TEXT, id: 'acme-caption' }]],
    before: '<button type="button" aria-describedby="acme-caption">Add a reward set</button>',
    // A host rule that spaces and resizes every paragraph, which the caption must not take.
    css: '.fabricate-app p{margin:12px 0;font-size:14px;font-family:monospace}',
    components: ['Caption'],
  });
});

after(async () => {
  await page?.close();
});

describe('the published Caption in Chromium', () => {
  it('draws the hint face in the muted ink, with no margin, whatever a host paragraph rule says', async () => {
    const face = await page.tab.evaluate(() => {
      const caption = document.querySelector('[data-case="caption"] p');
      const probe = document.createElement('span');
      probe.style.color = 'var(--fab-text-muted)';
      probe.style.fontFamily = 'var(--font-body, var(--font-primary, sans-serif))';
      caption.after(probe);
      const style = getComputedStyle(caption);
      const { color: muted, fontFamily: body } = getComputedStyle(probe);
      probe.remove();
      return {
        fontSize: style.fontSize,
        lineHeight: style.lineHeight,
        fontWeight: style.fontWeight,
        marginTop: style.marginTop,
        marginBottom: style.marginBottom,
        inkIsMuted: style.color === muted,
        faceIsBody: style.fontFamily === body && body !== 'monospace',
        height: caption.getBoundingClientRect().height,
      };
    });
    assert.deepEqual(face, {
      fontSize: '10.5px',
      lineHeight: '15.75px',
      fontWeight: '400',
      marginTop: '0px',
      marginBottom: '0px',
      inkIsMuted: true,
      faceIsBody: true,
      height: 15.75,
    });
  });

  it('describes the button that names it by its text', async () => {
    assert.deepEqual(await page.axOf('button'), {
      role: 'button',
      name: 'Add a reward set',
      description: TEXT,
    });
  });
});
