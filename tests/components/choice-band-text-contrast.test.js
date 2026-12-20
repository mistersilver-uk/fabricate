/**
 * The small text of `KickerHeading` and the Choose one band inks the first of muted and secondary
 * that clears 4.5:1 on every ground it is drawn on, in all seven palettes: the hint on each pane
 * ground, and a frame's foot line and detail on the frame's fill, and on the chosen and hover fills
 * over it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { shortfalls, themePalettes, tokenReader } from '../helpers/themePaletteContrast.js';

const HEADING = 'src/ui/svelte/components/KickerHeading.svelte';
const BAND = 'src/ui/svelte/components/ChoiceBand.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const token = tokenReader(corpus);

const INKS = ['--fab-text-muted', '--fab-text-secondary'];
const HINT_GROUNDS = [['--fab-bg-0'], ['--fab-bg-1'], ['--fab-surface'], ['--fab-bg-2']];

/** The first ink that clears every stack, or the shortfalls of the last one tried. */
function firstClearing(stacks) {
  const misses = (ink) => stacks.flatMap((stack) => shortfalls(themes, ink, stack));
  return INKS.find((ink) => misses(ink).length === 0) ?? misses(INKS.at(-1));
}

test('the KickerHeading hint inks the first ink that clears every pane ground', () => {
  assert.equal(token(HEADING, '.fab-region-heading-hint', 'color'), firstClearing(HINT_GROUNDS));
});

for (const [label, selector] of [
  ['foot line', '.fab-choice-band-foot-line'],
  ['foot detail', '.fab-choice-band-foot-detail'],
]) {
  test(`the band frame's ${label} inks the first ink that clears its frame, chosen and hover fills`, () => {
    const frame = token(BAND, '.fab-choice-band-frame', 'background');
    const chosen = token(BAND, '.fab-choice-band-frame.is-chosen', 'background');
    const hover = token(BAND, 'button.fab-choice-band-frame:not(.is-chosen):hover', 'background');
    assert.equal(hover, '--fab-surface-raised', 'the hover fill is read');
    assert.equal(
      token(BAND, selector, 'color'),
      firstClearing([[frame], [chosen, frame], [hover, frame]])
    );
  });
}

test('the subtle ink falls short on those grounds, which is why it is not used', () => {
  for (const stack of HINT_GROUNDS) {
    assert.notDeepEqual(shortfalls(themes, '--fab-text-subtle', stack), [], stack.join(' over '));
  }
});
