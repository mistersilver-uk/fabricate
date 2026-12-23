/** `routedCheckStripModel`: each fact of the routed check's strip and its one line. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { routedCheckStripModel } from '../src/ui/svelte/apps/manager/iterative/routedCheckStripModel.js';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const A = 'FABRICATE.Admin.Manager';
const i18n = createKeyedI18n({ fillSlots: true });
const text = (key) => i18n.localize(key);
const copy = (key) => rendered(`${A}.${key}`);
const tiers = (...names) => names.map((name, index) => ({ id: `t${index}`, name, dc: index }));
const RELATIVE = Object.freeze({
  type: 'relative',
  rollFormula: '1d20',
  relativeOutcomes: tiers('Failure', 'Success', 'Great Success'),
});
const COUNT_POOL = { die: 10, base: '4', threshold: '6', required: 2 };

const fact = (routed, key) =>
  routedCheckStripModel(routed, text).find((entry) => entry.key === key);
const keys = (routed) => routedCheckStripModel(routed, text).map((entry) => entry.key);

describe('routedCheckStripModel', () => {
  it('reads the roll as its formula with no line, and a dash with none', () => {
    assert.equal(fact(RELATIVE, 'formula').value, '1d20');
    assert.equal(fact(RELATIVE, 'formula').detail, '');
    assert.equal(fact({ ...RELATIVE, rollFormula: '' }, 'formula').value, '—');
  });

  for (const direction of ['over', 'under']) {
    for (const source of ['fixed', 'attribute']) {
      it(`reads a summed relative check, ${direction}, measured against ${source}`, () => {
        const routed = {
          ...RELATIVE,
          evaluation: { direction, target: { source, expression: '@abilities.str.value' } },
        };
        assert.equal(fact(routed, 'product').value, copy('Checks.Count.ProductSum'));
        assert.equal(fact(routed, 'product').detail, copy('Iterative.CheckFactSumDetail'));
        assert.equal(
          fact(routed, 'direction').value,
          copy(`Checks.Evaluation.Direction${direction === 'under' ? 'Under' : 'Over'}`)
        );
        assert.equal(
          fact(routed, 'direction').detail,
          copy(`Iterative.CheckFactDirection${direction === 'under' ? 'Under' : 'Over'}`)
        );
        const against = fact(routed, 'against');
        assert.equal(against.label, copy('Iterative.CheckFactAgainst'));
        assert.equal(
          against.value,
          copy(
            source === 'fixed'
              ? 'Checks.Evaluation.SourceFixed'
              : 'Checks.Evaluation.SourceAttribute'
          )
        );
        assert.equal(
          against.detail,
          copy(
            source === 'fixed'
              ? 'Iterative.CheckFactAgainstFixedDetail'
              : 'Iterative.CheckFactAgainstAttributeDetail'
          )
        );
      });
    }
  }

  for (const direction of ['over', 'under']) {
    it(`reads a counting relative check, ${direction}, with the threshold and die`, () => {
      const routed = {
        ...RELATIVE,
        evaluation: { product: 'count', direction, pool: COUNT_POOL },
      };
      assert.equal(fact(routed, 'product').value, copy('Checks.Count.ProductCount'));
      assert.equal(
        fact(routed, 'product').detail,
        rendered(`${A}.Iterative.CheckFactCountDetail${direction === 'under' ? 'Under' : 'Over'}`, {
          threshold: '6',
          die: '10',
        })
      );
      assert.equal(fact(routed, 'direction').detail, copy('Iterative.CheckFactDirectionCount'));
      assert.equal(fact(routed, 'against').value, copy('Iterative.CheckFactAgainstCount'));
      assert.equal(fact(routed, 'against').detail, copy('Iterative.CheckFactAgainstCountDetail'));
    });
  }

  it('states no Measured against for a `fixed`-type check, whatever it counts or sums', () => {
    const fixed = (evaluation) => ({
      type: 'fixed',
      rollFormula: '1d20',
      evaluation,
      fixedOutcomes: [{ id: 'hit', name: 'Hit', success: true, start: 10 }],
    });
    assert.deepEqual(keys(fixed({})), ['formula', 'product', 'direction', 'outcomes']);
    assert.deepEqual(keys(fixed({ product: 'count', pool: COUNT_POOL })), [
      'formula',
      'product',
      'direction',
      'outcomes',
    ]);
    assert.deepEqual(keys(RELATIVE), ['formula', 'product', 'direction', 'against', 'outcomes']);
  });

  it('reads a count of outcomes, one, or Pass or fail for two', () => {
    const outcomes = (...names) =>
      fact({ ...RELATIVE, relativeOutcomes: tiers(...names) }, 'outcomes');
    assert.equal(outcomes('Only').value, copy('Iterative.CheckFactTiersOne'));
    assert.equal(outcomes('Fail', 'Pass').value, copy('Checks.Mode.OutcomesPassFail'));
    assert.equal(outcomes('Fail', 'Pass').passFail, true);
    assert.equal(
      outcomes('A', 'B', 'C', 'D').value,
      rendered(`${A}.Iterative.CheckFactTiers`, { count: 4 })
    );
    assert.equal(outcomes('A', 'B', 'C').passFail, false);
  });

  it('lists the tier names in order, joined by a comma, with no trailing period', () => {
    assert.equal(fact(RELATIVE, 'outcomes').detail, 'Failure, Success, Great Success');
    const routed = {
      ...RELATIVE,
      relativeOutcomes: tiers(
        'Botched.',
        'A very long tier name that keeps going and going, truly'
      ),
    };
    assert.equal(
      fact(routed, 'outcomes').detail,
      'Botched., A very long tier name that keeps going and going, truly'
    );
  });

  it('leaves a blank tier name out of the outcomes line, so no empty entry joins it', () => {
    const routed = { ...RELATIVE, relativeOutcomes: tiers('A', '  ', 'B') };
    assert.equal(fact(routed, 'outcomes').detail, 'A, B');
  });

  it('draws no outcome line when the check has no tiers', () => {
    const outcomes = fact({ ...RELATIVE, relativeOutcomes: [] }, 'outcomes');
    assert.equal(outcomes.value, rendered(`${A}.Iterative.CheckFactTiers`, { count: 0 }));
    assert.equal(outcomes.detail, '');
  });

  it('localizes every sentence through the supplied text, falling back to none of its own', () => {
    const rendered = routedCheckStripModel(RELATIVE, (key) => `«${key}»`);
    const lines = rendered.filter((item) => item.detail && item.key !== 'outcomes');
    assert.equal(lines.length, 3, 'product, direction and against');
    assert.ok(lines.every((entry) => entry.detail.startsWith('«FABRICATE.')));
    assert.match(rendered.find((entry) => entry.key === 'against').label, /CheckFactAgainst/u);
  });
});
