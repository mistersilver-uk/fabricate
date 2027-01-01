/**
 * The `Shelf` hint inks the first of muted and secondary that clears 4.5:1 on every pane ground a
 * shelf sits on, in all seven palettes.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { shortfalls, themePalettes, tokenReader } from '../helpers/themePaletteContrast.js';

const SHELF = 'src/ui/svelte/components/Shelf.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const token = tokenReader(corpus);

const INKS = ['--fab-text-muted', '--fab-text-secondary'];
const GROUNDS = [['--fab-bg-0'], ['--fab-bg-1'], ['--fab-surface'], ['--fab-bg-2']];

test('the Shelf hint inks the first ink that clears every ground it sits on', () => {
  const misses = (ink) => GROUNDS.flatMap((stack) => shortfalls(themes, ink, stack));
  const clearing = INKS.find((ink) => misses(ink).length === 0);
  assert.ok(clearing, 'neither ink clears the grounds');
  assert.equal(token(SHELF, '.fab-shelf-hint', 'color'), clearing);
});
