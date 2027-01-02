/**
 * Every benefit source a result names is carried by each list that places or displays it: the
 * router, the count display terms, the target-term allowlist and a Target row benefit group.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CHECK_MODIFIER_ERROR_CODES,
  planModifierPlacement,
} from '../../src/systems/checkModifierRouter.js';
import { BENEFIT_SOURCES } from '../../src/systems/checkRollDecision.js';
import { countPlacementTerms } from '../../src/systems/countDisplayEvidence.js';
import { executedCheckDisplay, sanitizeTargetTerms } from '../../src/ui/presenters/checkDisplay.js';
import { checkEvidenceRows } from '../../src/ui/presenters/checkEvidenceRows.js';
import { countSummaryText } from '../../src/ui/presenters/countEvidenceRows.js';
import { countEvaluation } from '../helpers/countFixtures.js';
import { createKeyedI18n } from '../helpers/localizedCopy.js';

const COUNT = countEvaluation();
const scalar = (source) => ({ source, label: source, form: 'scalar', value: 1 });

/** The Target row text of a roll-under result with one point from `source`, or none when null. */
function targetRowText(source) {
  const display = executedCheckDisplay({
    data: {
      product: 'sum',
      direction: 'under',
      comparison: 'meet',
      total: 11,
      target: 11,
      margin: 0,
      targetTerms: [
        { kind: 'anchor', value: 10 },
        ...(source ? [{ kind: 'benefit', value: 1, source }] : []),
      ],
    },
  });
  const rows = checkEvidenceRows(display, createKeyedI18n({ fillSlots: true }).localize);
  return rows.find(({ id }) => id === 'target')?.text ?? '';
}

/** The zero-pool sentence of a count result whose pool `source` emptied. */
function zeroPoolText(source) {
  const display = {
    evaluation: { product: 'count', direction: 'over' },
    count: {
      die: 10,
      zeroPool: true,
      pool: { base: 6, rolled: 0, terms: [{ source, value: 6 }] },
    },
  };
  return countSummaryText(display, (key) => {
    if (key?.endsWith('.SummaryZero')) return '{source}';
    return key?.startsWith('FABRICATE.') ? key : 'NO WORD';
  });
}

describe('the benefit source lists', () => {
  it('name the group source', () => {
    assert.ok(BENEFIT_SOURCES.includes('group'));
  });

  for (const source of BENEFIT_SOURCES) {
    it(`carry ${source} in every placing and displaying list`, () => {
      let code = null;
      try {
        planModifierPlacement({ evaluation: COUNT, contributions: [scalar(source)] });
      } catch (error) {
        code = error.code;
      }
      assert.notEqual(code, CHECK_MODIFIER_ERROR_CODES.UNKNOWN_SOURCE, 'the router places it');
      const { pool } = countPlacementTerms(COUNT, [scalar(source)]);
      assert.deepEqual(
        pool.map((term) => term.source),
        [source],
        'the count terms list it'
      );
      const [term] = sanitizeTargetTerms([{ kind: 'benefit', value: 1, source }]);
      assert.equal(term.source, source, 'the target-term allowlist keeps it');
      assert.notEqual(
        targetRowText(source),
        targetRowText(null),
        `no Target row benefit group names ${source}, so its point is left off the row`
      );
    });

    it(`give ${source} its own word in a zero-pool sentence`, () => {
      assert.match(zeroPoolText(source), /^FABRICATE\.Check\.CountEvidence\.Source\w+$/);
    });
  }
});
