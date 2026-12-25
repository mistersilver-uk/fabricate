/**
 * The recipe editor's choice-group hints and pill clear 4.5:1 in all seven themes: the Any one of
 * hint, the first of muted and secondary that does on the box's accent-soft fill over each pane
 * ground; the box's dashed adder at rest, in the same ink where the role's own muted falls short; the All-of "needed together" hint on its Well; and the accent chip's label on its own
 * accent-soft ground over the box's.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import {
  PANE_GROUNDS,
  shortfalls,
  themePalettes,
  tokenReader,
} from '../helpers/themePaletteContrast.js';

/** The module sheet, its partials read as one. */
const SHEET = 'styles/fabricate.css';
const CHIP = 'src/ui/svelte/components/ChipFrame.svelte';
const WELL = 'src/ui/svelte/components/Well.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const token = tokenReader(corpus);

/** The pane grounds a recipe editor's box is drawn over, the page's own included. */
const GROUNDS = Object.freeze(['--fab-bg-0', ...PANE_GROUNDS]);
const BOX = '.fabricate-choice-group.manager-recipe-ingredient-requirement.has-alternatives';
const boxFill = () => token(SHEET, BOX, 'background');
const shortOn = (ink, layers) =>
  GROUNDS.flatMap((ground) => shortfalls(themes, ink, [...layers, ground]));

test('the Any one of hint inks the first of muted and secondary that clears its box on every pane', () => {
  const ink = token(SHEET, '.fabricate-choice-group .manager-recipe-any-one-of-hint', 'color');
  const fill = boxFill();
  assert.equal(fill, '--fab-accent-soft');
  const clears = ['--fab-text-muted', '--fab-text-secondary'].find(
    (candidate) => shortOn(candidate, [fill]).length === 0
  );
  assert.ok(clears, `neither ink clears: ${shortOn('--fab-text-secondary', [fill]).join('; ')}`);
  assert.equal(ink, clears);
});

test('the box’s dashed adder rests in the secondary ink, because the role’s muted ink falls short on the box', () => {
  const role = token(
    SHEET,
    '.fabricate-button.fabricate-button.fabricate-button.is-dashed:not(:disabled, .is-unavailable)',
    'color'
  );
  const adder = token(
    SHEET,
    '.fabricate-button.fabricate-button.fabricate-button.is-dashed.manager-recipe-kind-adder-on-tint:not( :disabled, .is-unavailable, :hover )',
    'color'
  );
  assert.equal(role, '--fab-text-muted');
  assert.notDeepEqual(shortOn(role, [boxFill()]), []);
  assert.equal(adder, '--fab-text-secondary');
  assert.deepEqual(shortOn(adder, [boxFill()]), []);
});

test('the subtle ink would fall short on the Any one of box, which is why it is not the hint', () => {
  assert.notDeepEqual(shortOn('--fab-text-subtle', [boxFill()]), []);
});

test('the All-of hint inks muted and clears 4.5:1 on its Well', () => {
  const ink = token(SHEET, '.fabricate-manager .manager-muted', 'color');
  const well = token(WELL, '.fab-well', 'background');
  assert.equal(ink, '--fab-text-muted');
  assert.equal(well, '--fab-bg-1');
  assert.deepEqual(shortfalls(themes, ink, [well]), []);
});

test('the accent chip label clears 4.5:1 on its ground over the box on every pane', () => {
  const ink = token(CHIP, '.manager-chip.is-accent', 'color');
  const ground = token(CHIP, '.manager-chip.is-accent', 'background');
  assert.deepEqual(shortOn(ink, [ground, boxFill()]), []);
});
