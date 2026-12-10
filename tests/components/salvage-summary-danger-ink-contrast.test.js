import assert from 'node:assert/strict';
import test from 'node:test';

import { collectStyleCorpus, rulesIn } from '../helpers/styleBlockScan.js';
import { shortfalls, themePalettes } from '../helpers/themePaletteContrast.js';

const themes = themePalettes(rulesIn(collectStyleCorpus()['styles/fabricate.css']));

test('the failed salvage outcome reads in danger ink on the card ground in every palette', () => {
  assert.deepEqual(shortfalls(themes, '--fab-danger-text', ['--fab-bg-2']), []);
});
