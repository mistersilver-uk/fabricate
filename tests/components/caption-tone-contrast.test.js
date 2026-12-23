/**
 * `Caption`'s `danger` and `warning` tones ink the caption `--fab-danger-text` and
 * `--fab-warning-text`, read off its scoped style, and each ink clears 4.5:1 for its 10.5px text on the four grounds the contrast suites measure a
 * control's small text on, `--fab-bg-0`, `--fab-bg-1`, `--fab-surface` and `--fab-bg-2`, in all
 * seven themes; the plain `--fab-danger` does not, so its tone never takes it.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { declaredToken, shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

const CAPTION = 'src/ui/svelte/components/Caption.svelte';
const GROUNDS = Object.freeze(['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2']);

const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const rules = rulesIn(corpus[CAPTION]);

const TONES = Object.freeze({
  danger: ['.fabricate-caption.is-danger', '--fab-danger-text'],
  warning: ['.fabricate-caption.is-warning', '--fab-warning-text'],
});

test('the untoned caption is inked in the muted text token', () => {
  assert.equal(declaredToken(rules, '.fabricate-caption', 'color', CAPTION), '--fab-text-muted');
});

for (const [tone, [selector, token]] of Object.entries(TONES)) {
  test(`the ${tone} tone inks the caption in the ${tone} text token`, () => {
    assert.equal(declaredToken(rules, selector, 'color', CAPTION), token);
  });

  for (const ground of GROUNDS) {
    test(`the ${tone} caption clears 4.5:1 over ${ground} in every theme`, () => {
      const ink = declaredToken(rules, selector, 'color', CAPTION);
      assert.deepEqual(shortfalls(themes, ink, [ground]), []);
    });
  }
}

test('the plain danger ink falls short on one of those grounds, so the tone never takes it', () => {
  assert.notDeepEqual(
    GROUNDS.flatMap((ground) => shortfalls(themes, '--fab-danger', [ground])),
    []
  );
});
