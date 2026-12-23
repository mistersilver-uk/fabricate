/**
 * The published `Caption`'s `icon`: Font Awesome classes drawn before the text as a decorative
 * glyph, aria-hidden and never named, the text kept in its own element so a wrapped line aligns
 * under it, any non-string or blank value drawing none, an update that adds or drops it, and a
 * caption without it drawing exactly its one text node as before.
 * Limit: happy-dom lays out nothing, so the glyph's size and the wrapped line's alignment are
 * the rendered suite's and the View Lab's.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import {
  PUBLISHED_ADAPTER,
  PUBLISHED_COMPILED_MODULES,
  PUBLISHED_RAW_MODULES,
  PUBLISHED_RUNE_MODULES,
  PUBLISHED_SEAM,
  fabricateTarget,
  settle,
  shippedSeam,
} from '../helpers/publishedComponentModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-published-caption-icon-',
  rawModules: PUBLISHED_RAW_MODULES,
  runeModules: PUBLISHED_RUNE_MODULES,
  compiledModules: PUBLISHED_COMPILED_MODULES,
  componentPath: 'src/ui/svelte/published/PublishedComponentHost.svelte',
});

let seamParts;
let reports;
let targets;

const ui = () =>
  shippedSeam({
    ...seamParts,
    report: (...args) => {
      reports.push(args);
    },
  });

before(async () => {
  await harness.setup();
  const { publishedComponentRuntime: runtime, COMPONENTS: components } =
    await harness.loadRuneModule(PUBLISHED_ADAPTER);
  const { createPublishedComponents } = await harness.loadRawModule(PUBLISHED_SEAM);
  seamParts = { createPublishedComponents, runtime, components };
});
after(() => harness.teardown());
beforeEach(() => {
  reports = [];
  targets = [];
});
afterEach(() => {
  for (const shell of targets) shell.remove();
  assert.deepEqual(reports, [], 'no render fault was reported');
});

const TEXT = 'Already doing this.';

function mountCaption(props) {
  const target = fabricateTarget(targets);
  const handle = ui().mount('Caption', { target, props });
  return { target, handle, caption: () => target.querySelector('p') };
}

describe('the published Caption icon', () => {
  it('draws the glyph before the text, decorative, with the text in its own element', () => {
    const { caption } = mountCaption({
      text: TEXT,
      tone: 'warning',
      icon: 'fas fa-triangle-exclamation',
    });
    const [glyph, words] = [...caption().children];
    assert.equal(glyph.localName, 'i');
    assert.ok(
      glyph.classList.contains('fas') && glyph.classList.contains('fa-triangle-exclamation')
    );
    assert.equal(glyph.getAttribute('aria-hidden'), 'true');
    assert.ok(words.textContent === TEXT && words.localName === 'span');
    assert.equal(caption().textContent, TEXT, 'the glyph adds no words');
    assert.ok(caption().classList.contains('is-warning'), 'the tone still inks it');
    assert.ok(caption().querySelector('[role], [aria-label], img') === null, 'no name of its own');
  });

  it('draws as before without it, and for a blank or non-string icon', () => {
    for (const icon of [undefined, '', ' '.repeat(3), 7, true, {}, ['fas']]) {
      const props = { text: TEXT };
      if (icon !== undefined) props.icon = icon;
      const { caption } = mountCaption(props);
      assert.equal(caption().children.length, 0, String(icon));
      assert.equal(caption().textContent.trim(), TEXT);
    }
  });

  it('adds and drops the glyph in an update on the same element', async () => {
    const { handle, caption } = mountCaption({ text: TEXT });
    const drawn = caption();
    assert.equal(handle.update({ text: TEXT, icon: 'fas fa-circle-info' }), true);
    await settle();
    assert.ok(caption() === drawn);
    assert.ok(drawn.querySelector('i').classList.contains('fa-circle-info'));
    assert.equal(handle.update({ text: TEXT }), true);
    await settle();
    assert.ok(drawn.querySelector('i') === null);
    assert.equal(drawn.textContent.trim(), TEXT);
  });
});
