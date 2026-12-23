/** ChoiceBand: a choice group's options as frames, one chosen, chosen by press or keyboard. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { CHOICE_BAND_MODULES } from '../helpers/choiceBandModules.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-choice-band-',
  compiledModules: [...CHOICE_BAND_MODULES],
  componentPath: 'src/ui/svelte/components/ChoiceBand.svelte',
  rootClass: 'fabricate-app',
});

const tile = (key, pip, short = false) => ({ key, name: key, icon: 'fas fa-cube', pip, short });
const FRAMES = [
  { id: 'a', label: 'frame a', foot: 'foot a', short: false, tiles: [tile('oak', '3/1')] },
  {
    id: 'b',
    label: 'frame b',
    foot: 'foot b',
    footDetail: 'detail b',
    short: true,
    tiles: [tile('ash', '2/1'), tile('sinew', '1/3', true)],
  },
  { id: 'c', label: 'frame c', foot: 'foot c', short: false, tiles: [tile('silver', '112/40')] },
];

const framesIn = (target) => [...target.querySelectorAll('[data-choice-band-frame]')];
const frame = (target, id) => target.querySelector(`[data-choice-band-frame="${id}"]`);

function mountBand(props = {}) {
  const chosen = [];
  const mounted = harness.mount({
    frames: FRAMES,
    chosenId: 'a',
    label: 'band',
    hint: 'hint',
    orLabel: 'or',
    onChange: (id) => {
      chosen.push(id);
    },
    ...props,
  });
  return Promise.resolve(mounted).then((target) => ({ target, chosen }));
}

function press(node, key, extra = {}) {
  node.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })
  );
}

describe('ChoiceBand', () => {
  before(() => harness.setup());
  after(() => harness.teardown());
  afterEach(harness.remount);

  it('draws one radio per frame in a radiogroup, the chosen one checked', async () => {
    const { target } = await mountBand();
    const band = target.querySelector('[data-choice-band]');

    assert.equal(band.getAttribute('role'), 'radiogroup');
    assert.deepEqual(
      framesIn(target).map((node) => [
        node.getAttribute('role'),
        node.getAttribute('aria-checked'),
      ]),
      [
        ['radio', 'true'],
        ['radio', 'false'],
        ['radio', 'false'],
      ]
    );
    assert.equal(frame(target, 'a').getAttribute('aria-label'), FRAMES[0].label);
  });

  it('heads the band through KickerHeading: its kicker and its hint on one row', async () => {
    const { target } = await mountBand();
    const heading = target.querySelector(':scope [data-choice-band] > .fab-region-heading');
    assert.deepEqual(
      [
        heading.querySelector('.fab-kicker').textContent,
        heading.querySelector('.fab-region-heading-hint').textContent,
      ],
      ['band', 'hint']
    );
  });

  it('joins the tiles of a frame with one joiner between each, hidden from the reading', async () => {
    const { target } = await mountBand();
    const tiles = frame(target, 'b').querySelector('.fab-choice-band-tiles');

    assert.equal(tiles.getAttribute('aria-hidden'), 'true');
    assert.equal(tiles.querySelectorAll('.fab-slot-tile').length, 2);
    assert.equal(tiles.querySelectorAll('.fab-choice-band-join').length, 1);
    assert.equal(
      tiles.querySelectorAll('[data-slot-state="short"]').length,
      1,
      'only the short part paints the short face'
    );
    assert.equal(target.querySelectorAll('.fab-choice-band-or[aria-hidden="true"]').length, 2);
  });

  it('keeps a short frame pressable, undisabled and described by its foot detail alone', async () => {
    const { target, chosen } = await mountBand();
    const short = frame(target, 'b');
    const detail = document.querySelector(`[id="${short.getAttribute('aria-describedby')}"]`);

    assert.ok(!short.hasAttribute('aria-disabled'), 'a short frame is never aria-disabled');
    assert.equal(short.disabled, false);
    assert.equal(short.getAttribute('data-frame-state'), 'short');
    assert.equal(
      detail.textContent.trim(),
      FRAMES[1].footDetail,
      'the label already reads the foot'
    );
    assert.ok(!frame(target, 'a').hasAttribute('aria-describedby'));

    short.click();
    assert.deepEqual(chosen, ['b']);
  });

  it('checks a chosen short frame without disabling it', async () => {
    const { target } = await mountBand({ chosenId: 'b' });
    const short = frame(target, 'b');

    assert.equal(short.getAttribute('aria-checked'), 'true');
    assert.ok(short.classList.contains('is-chosen') && short.classList.contains('is-short'));
    assert.ok(!short.hasAttribute('aria-disabled'));
  });

  it('puts the one tab stop on the chosen frame', async () => {
    const { target } = await mountBand({ chosenId: 'c' });
    assert.deepEqual(
      framesIn(target).map((node) => node.tabIndex),
      [-1, -1, 0]
    );
    const unchosen = await mountBand({ chosenId: 'missing' });
    assert.equal(
      framesIn(unchosen.target)[0].tabIndex,
      0,
      'no chosen frame falls back to the first'
    );
  });

  it('moves focus with arrows, Home and End and chooses nothing until Space or Enter', async () => {
    const { target, chosen } = await mountBand();
    const [a, b, c] = framesIn(target);
    a.focus();

    press(a, 'ArrowRight');
    assert.ok(document.activeElement === b, 'focus moves to the frame');
    press(b, 'End');
    assert.ok(document.activeElement === c, 'focus moves to the frame');
    press(c, 'ArrowRight');
    assert.ok(document.activeElement === a, 'the arrows wrap');
    press(a, 'Home');
    press(a, 'ArrowLeft');
    assert.ok(document.activeElement === c, 'focus moves to the frame');
    assert.deepEqual(chosen, []);

    press(c, 'Enter');
    press(c, 'Enter', { repeat: true });
    assert.deepEqual(chosen, ['c'], 'a held Enter chooses once');
  });

  it('stays a radiogroup while busy, marked busy, and ignores presses', async () => {
    const { target, chosen } = await mountBand({ busy: true });
    const band = target.querySelector('[data-choice-band]');

    assert.equal(band.getAttribute('role'), 'radiogroup');
    assert.equal(band.getAttribute('aria-busy'), 'true');
    frame(target, 'b').click();
    press(frame(target, 'c'), 'Enter');
    assert.deepEqual(chosen, []);
    const idle = await mountBand();
    assert.ok(!idle.target.querySelector('[data-choice-band]').hasAttribute('aria-busy'));
  });

  it('draws a locked band as labelled images, dimming all but the chosen frame', async () => {
    const { target } = await mountBand({ locked: true });
    const band = target.querySelector('[data-choice-band]');

    assert.equal(band.getAttribute('role'), 'group');
    assert.equal(target.querySelectorAll('button').length, 0, 'nothing in a locked band focuses');
    assert.deepEqual(
      framesIn(target).map((node) => [node.getAttribute('role'), node.dataset.frameState]),
      [
        ['img', 'chosen'],
        ['img', 'unused'],
        ['img', 'unused'],
      ]
    );
  });
});
