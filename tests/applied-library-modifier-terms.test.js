/**
 * The Applied Modifier's term locator on the `Roll.terms` real Foundry 13.351 and 14.365 build
 * for the formulas the library append writes (`tests/fixtures/recorded-roll-terms`). Construction
 * is recorded, evaluation is not, so each test sets the totals an evaluated Roll would carry and
 * asks the locator to find them by index after the prefix. Anything not exactly where the append
 * put it, and a prefix an author flavoured `[Modifiers]`, answers null.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  appliedLibraryModifier,
  libraryRollTermTotals,
} from '../src/systems/appliedLibraryModifier.js';
import { appendPlannedLibraryTerms } from '../src/systems/checkModifierResolver.js';

import { RECORDED_ROLL_TERMS } from './helpers/recordedRollParse.js';
import { termFromRecording } from './helpers/termBearingRoll.js';

const SUM_OVER = Object.freeze({ product: 'sum', direction: 'over' });
const scalar = (value) => ({ source: 'library', form: 'scalar', value });
const rolled = (expression) => ({ source: 'library', form: 'expression', expression });

/** The recorded terms of `formula`, each evaluated term given the next of `totals`. */
function evaluated(version, formula, totals = []) {
  const entry = RECORDED_ROLL_TERMS[version].entries[formula];
  assert.ok(entry && !entry.threw, `Foundry ${version} recorded "${formula}"`);
  const queue = [...totals];
  return entry.terms.map((recorded) => {
    const term = termFromRecording(recorded);
    if (recorded.class !== 'OperatorTerm') term.total = queue.shift() ?? NaN;
    return term;
  });
}
const prefixOf = (version, formula) => evaluated(version, formula);

for (const version of Object.keys(RECORDED_ROLL_TERMS)) {
  describe(`the library term locator on Foundry ${version}`, () => {
    it('finds a flat term and checks its magnitude, reading no rolled total', () => {
      const terms = evaluated(version, '1d20 + 3[Modifiers]', [14, 3]);
      const prefixTerms = prefixOf(version, '1d20');
      assert.deepEqual(libraryRollTermTotals({ terms, prefixTerms, appendTerms: [scalar(3)] }), []);
      assert.equal(
        libraryRollTermTotals({ terms, prefixTerms, appendTerms: [scalar(4)] }),
        null,
        'a flat term that is not the selection’s sum is not ours'
      );
    });

    it('reads a parenthesised rolled term and a clamped fragment after a Tools prefix', () => {
      const parenthesised = evaluated(version, '1d20 + (1d20)[Modifiers]', [11, 7]);
      assert.deepEqual(
        libraryRollTermTotals({
          terms: parenthesised,
          prefixTerms: prefixOf(version, '1d20'),
          appendTerms: [rolled('1d20')],
        }),
        [7]
      );
      // `1d20 + 3` parses to as many top-level terms as the Tools-flavoured prefix it stands for.
      const clamped = evaluated(
        version,
        '1d20 + 3[Tools] + min(max((1d8), -1), 6)[Modifiers]',
        [11, 3, 6]
      );
      const toolPrefix = prefixOf(version, '1d20 + 3');
      assert.equal(toolPrefix.length, 3);
      assert.deepEqual(
        libraryRollTermTotals({
          terms: clamped,
          prefixTerms: toolPrefix,
          appendTerms: [rolled('min(max((1d8), -1), 6)')],
        }),
        [6]
      );
      const flatAfterTools = evaluated(version, '1d20 + 3[Tools] + 2[Modifiers]', [11, 3, 2]);
      assert.deepEqual(
        libraryRollTermTotals({
          terms: flatAfterTools,
          prefixTerms: toolPrefix,
          appendTerms: [scalar(2)],
        }),
        []
      );
    });

    it('locates past a keep transform, which changes the die and no index', () => {
      const terms = evaluated(version, '2d20kh1 + (1d20)[Modifiers]', [17, 5]);
      assert.deepEqual(
        libraryRollTermTotals({
          terms,
          prefixTerms: prefixOf(version, '1d20'),
          appendTerms: [rolled('1d20')],
        }),
        [5]
      );
    });

    it('fails closed on a prefix an author flavoured `[Modifiers]`', () => {
      // The author's own `+ 3[Modifiers]` with nothing appended: every index would line up.
      const terms = evaluated(version, '1d20 + 3[Modifiers]', [11, 3]);
      const prefixTerms = prefixOf(version, '1d20 + 3[Modifiers]');
      assert.equal(libraryRollTermTotals({ terms, prefixTerms, appendTerms: [] }), null);
    });

    it('fails closed on a missing term, a foreign flavour or a non-finite total', () => {
      const prefixTerms = prefixOf(version, '1d20');
      const appendTerms = [rolled('1d20')];
      const missing = evaluated(version, '1d20', [11]);
      assert.equal(libraryRollTermTotals({ terms: missing, prefixTerms, appendTerms }), null);
      const tools = evaluated(version, '1d20 + 3[Tools] + 2[Modifiers]', [11, 3, 2]);
      assert.equal(libraryRollTermTotals({ terms: tools, prefixTerms, appendTerms }), null);
      const unrolled = evaluated(version, '1d20 + (1d20)[Modifiers]', [11]);
      assert.equal(libraryRollTermTotals({ terms: unrolled, prefixTerms, appendTerms }), null);
    });

    it('locates exactly what the library append writes, in the trees Foundry builds for it', () => {
      const cases = [
        ['1d20', [], '1d20', [11], []],
        ['1d20', [scalar(-2)], '1d20 - 2[Modifiers]', [11, 2], []],
        ['1d20', [scalar(3)], '1d20 + 3[Modifiers]', [11, 3], []],
        [
          '1d20',
          [scalar(2), rolled('(1d4)')],
          '1d20 + 2[Modifiers] + (1d4)[Modifiers]',
          [11, 2, 4],
          [4],
        ],
        [
          '1d20 + 3[Tools]',
          [rolled('min(max((1d8), -1), 6)')],
          '1d20 + 3[Tools] + min(max((1d8), -1), 6)[Modifiers]',
          [11, 3, 6],
          [6],
        ],
      ];
      for (const [prefix, appendTerms, formula, totals, located] of cases) {
        assert.equal(appendPlannedLibraryTerms(prefix, { appendTerms }), formula);
        const terms = evaluated(version, formula, totals);
        const prefixTerms = prefixOf(version, prefix);
        assert.deepEqual(libraryRollTermTotals({ terms, prefixTerms, appendTerms }), located);
      }
    });

    it('answers null for a flat value too small for the append to write', () => {
      const appendTerms = [scalar(1e-7)];
      assert.equal(appendPlannedLibraryTerms('1d20', { appendTerms }), '1d20');
      const terms = evaluated(version, '1d20', [11]);
      const prefixTerms = prefixOf(version, '1d20');
      assert.equal(libraryRollTermTotals({ terms, prefixTerms, appendTerms }), null);
    });

    it('expects a negative flat term after a minus, as the append writes it', () => {
      const terms = evaluated(version, '1d20 + 2[Modifiers]', [11, 2]);
      const prefixTerms = prefixOf(version, '1d20');
      assert.equal(
        libraryRollTermTotals({ terms, prefixTerms, appendTerms: [scalar(-2)] }),
        null,
        'a plus before a -2 is not the append’s term'
      );
    });
  });
}

describe('the Applied Modifier', () => {
  const selected = [{ value: 2 }, { value: -5, formula: null }, { formula: '(1d4)', value: null }];

  it('sums the selection’s flat values with the located rolled totals, sum/over', () => {
    const applied = appliedLibraryModifier({
      selected,
      rollTermTotals: [3],
      evaluation: SUM_OVER,
    });
    assert.equal(applied, 0, '2 - 5 flat, 3 rolled');
  });

  it('reads a roll-under rolled part off its settled library pre-roll, and no other', () => {
    const placement = {
      preRolls: [
        { source: 'library', total: 3 },
        { source: 'tool', total: 9 },
        { source: 'library', total: 2, negate: true },
      ],
    };
    const under = { product: 'sum', direction: 'under' };
    assert.equal(
      appliedLibraryModifier({ selected, placement, evaluation: under }),
      -2,
      '2 - 5 + 3 - 2'
    );
  });

  it('is absent when a rolled part cannot be read, and for a count check', () => {
    assert.equal(
      appliedLibraryModifier({ selected, rollTermTotals: null, evaluation: SUM_OVER }),
      null
    );
    const unsettled = { preRolls: [{ source: 'library' }] };
    const under = { product: 'sum', direction: 'under' };
    assert.equal(
      appliedLibraryModifier({ selected, placement: unsettled, evaluation: under }),
      null
    );
    assert.equal(appliedLibraryModifier({ selected, evaluation: { product: 'count' } }), null);
  });
});
