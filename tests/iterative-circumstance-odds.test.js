/**
 * The Circumstances card's odds reader: which rolls are counted exactly, which are
 * sampled, and which state no odds at all.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createOddsReader,
  ODDS_SAMPLES,
  rangeOddsText,
  rollReadingText,
} from '../src/ui/svelte/apps/manager/iterative/circumstanceOdds.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const { localize: text } = createKeyedI18n({ fillSlots: true });
const copy = (key, data = {}) =>
  rendered(`FABRICATE.Admin.Manager.Iterative.Circumstances.${key}`, data);

/** A Twister class counting its builds and draws over a fixed uniform. */
function countingTwister() {
  const counts = { built: 0, draws: 0 };
  class Twister {
    constructor() {
      counts.built += 1;
    }
    random() {
      counts.draws += 1;
      return 0.5;
    }
  }
  return { Twister, counts };
}

test('a small exact roll is counted, and draws no die', () => {
  const { Twister, counts } = countingTwister();
  const read = createOddsReader(Twister);
  assert.equal(read('2d6').kind, 'exact');
  assert.equal(
    rangeOddsText(read('2d6'), { min: 7, max: 7 }, text),
    copy('OddsExact', { percent: '17' })
  );
  assert.deepEqual(counts, { built: 0, draws: 0 });
});

test('an exact roll too large to count is sampled through one Twister instead', () => {
  const { Twister, counts } = countingTwister();
  const read = createOddsReader(Twister);
  assert.equal(read('100d100').kind, 'sampled');
  assert.equal(counts.built, 1);
  assert.equal(counts.draws, ODDS_SAMPLES * 100);
  assert.equal(read('1d100').kind, 'exact', 'a 1d100 is still counted');
});

test('a roll reading workpiece state or a circumstance varies, drawing no die', () => {
  const { Twister, counts } = countingTwister();
  const read = createOddsReader(Twister);
  assert.equal(read('1d100 + @counter.heat').kind, 'varies');
  assert.equal(read('1d100 + @circumstance.good').kind, 'varies');
  assert.equal(
    rangeOddsText(read('1d100 + @circumstance.good'), { min: 1, max: 5 }, text),
    copy('Varies')
  );
  assert.deepEqual(counts, { built: 0, draws: 0 });
});

test('with no die to draw, a sampled roll states no odds rather than Varies', () => {
  const read = createOddsReader(null);
  assert.deepEqual(read('1d50 * 2'), { kind: 'none' });
  assert.equal(rangeOddsText(read('1d50 * 2'), { min: 1, max: 5 }, text), '');
});

test('a constant roll reads exactly and a non-exact dice roll is sampled, the constant drawing no die', () => {
  const { Twister, counts } = countingTwister();
  const read = createOddsReader(Twister);
  assert.deepEqual(read('3 + 4'), { kind: 'exact', cells: [{ total: 7, p: 1 }] });
  assert.equal(rollReadingText('3 + 4', text), copy('RollReading', { lo: '7', hi: '7' }));
  assert.deepEqual(counts, { built: 0, draws: 0 });
  assert.equal(read('max(1d6, 2)').kind, 'sampled');
});
