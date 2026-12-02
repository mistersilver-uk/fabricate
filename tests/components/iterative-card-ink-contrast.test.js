/**
 * Issue 3013: the iterative action card's quiet text and the attempt ledger's keys ink
 * `--fab-text-secondary`, the first of muted and secondary that clears 4.5:1 on every ground they
 * are drawn on (design-system spec, small text): the card's hover fill, and a Notice's tone fill.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { declaredToken, shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

const CARD = 'src/ui/svelte/apps/journal/iterative/ActionCard.svelte';
const LEDGER = 'src/ui/svelte/apps/journal/iterative/AttemptLedger.svelte';
const FACT_ROW = 'src/ui/svelte/apps/journal/JournalFactRow.svelte';
const corpus = collectStyleCorpus();
const themes = themePalettes(rulesIn(corpus['styles/fabricate.css']));
const GROUNDS = ['--fab-bg-0', '--fab-bg-1', '--fab-surface', '--fab-bg-2'];
const FILLS = [
  '--fab-surface-raised',
  '--fab-success-soft',
  '--fab-info-soft',
  '--fab-warning-soft',
];

test('the card’s muted note and its "No cost" ink secondary, which clears 4.5:1 on its grounds', () => {
  const rules = rulesIn(corpus[CARD]);
  for (const selector of ['.workpiece-action-note.is-muted', '.workpiece-action-free']) {
    assert.equal(declaredToken(rules, selector, 'color', CARD), '--fab-text-secondary', selector);
  }
  const short = FILLS.flatMap((fill) =>
    GROUNDS.flatMap((ground) => shortfalls(themes, '--fab-text-secondary', [fill, ground]))
  );
  assert.deepEqual(short, []);
});

test('the ledger’s keys ink secondary through the fact row’s key ink, muted elsewhere', () => {
  const ledger = rulesIn(corpus[LEDGER]).find((rule) => rule.selector === '.workpiece-ledger');
  assert.match(ledger.body, /--journal-fact-key-ink:\s*var\(--fab-text-secondary\)/);
  const label = rulesIn(corpus[FACT_ROW]).find((rule) => rule.selector === '.journal-fact-label');
  assert.match(label.body, /color:\s*var\(--journal-fact-key-ink,\s*var\(--fab-text-muted\)\)/);
});

test('the card’s warning ink clears 4.5:1 on its grounds and fills (issue 3081)', () => {
  const rules = rulesIn(corpus[CARD]);
  assert.equal(
    declaredToken(rules, '.workpiece-action-note.is-warning', 'color', CARD),
    '--fab-warning-text'
  );
  const short = FILLS.flatMap((fill) =>
    GROUNDS.flatMap((ground) => shortfalls(themes, '--fab-warning-text', [fill, ground]))
  );
  assert.deepEqual(short, []);
});
