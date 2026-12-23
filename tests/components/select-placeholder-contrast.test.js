/**
 * A `Select`'s placeholder is small text that says what to choose, so its ink clears 4.5:1 on each
 * size's fill, over every ground the control sits on, in all seven themes.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import {
  PANE_GROUNDS,
  declaredToken,
  shortfalls,
  themePalettes,
} from '../helpers/themePaletteContrast.js';

const SHEET = 'styles/fabricate-select.css';
const GROUNDS = Object.freeze(['--fab-bg-0', ...PANE_GROUNDS]);

const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const sheet = readFileSync(new URL(`../../${SHEET}`, import.meta.url), 'utf8');
const rules = rulesIn(sheet.replaceAll(/\/\*.*?\*\//gsu, ''));
const ink = declaredToken(rules, '.fabricate-select-value-placeholder', 'color', SHEET);

for (const size of ['form', 'inline', 'toolbar']) {
  test(`the placeholder clears 4.5:1 on the ${size} trigger's fill`, () => {
    const trigger = `.fabricate-select .fabricate-select-trigger-${size}`;
    const fill = declaredToken(rules, trigger, 'background', SHEET);
    assert.deepEqual(
      GROUNDS.flatMap((ground) => shortfalls(themes, ink, [fill, ground])),
      []
    );
  });
}

test('a disabled or invalid select inks its placeholder as its trigger, whose ink is readable on the invalid fill', () => {
  const states = [':disabled', "[aria-invalid='true']"].map(
    (state) => `.fabricate-select-trigger${state} .fabricate-select-value-placeholder`
  );
  const rule = rules.find(({ selector }) => selector === states.join(', '));
  assert.match(rule?.body ?? '', /color:\s*inherit/u);
  const invalid = ".fabricate-select-trigger[aria-invalid='true']";
  const fill = declaredToken(rules, invalid, 'background', SHEET);
  assert.deepEqual(
    GROUNDS.flatMap((ground) => shortfalls(themes, '--fab-text', [fill, ground])),
    []
  );
});

test('the quieter subtle ink falls short on one of those fills, so the placeholder never takes it', () => {
  const fills = ['--fab-surface-soft', '--fab-bg-2', '--fab-bg-1'];
  assert.notDeepEqual(
    fills.flatMap((fill) => shortfalls(themes, '--fab-text-subtle', [fill, '--fab-bg-1'])),
    []
  );
});
