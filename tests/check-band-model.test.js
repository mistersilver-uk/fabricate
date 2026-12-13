/** The read-only band pictures, drawn from the runtime's own grading. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  BAND_CHIP_TONES,
  BAND_TONES,
  bandToneFor,
  bandsAreEditable,
  buildCountBands,
  countBandScale,
  countPoolSettlesToZero,
  describeBandScale,
  describeCountBandRange,
  describeBandsUnavailable,
  buildPassFailBands,
  buildRoutedBands,
  describeBandRange,
  oddsRowTone,
  previewBandTarget,
  resolvePreviewTarget,
} from '../src/ui/svelte/apps/manager/checks/checkBandModel.js';
import { planModifierPlacement } from '../src/systems/checkModifierRouter.js';
import { classifyCheckTotal } from '../src/systems/checkRouting.js';
import { normalizeCheckEvaluation } from '../src/systems/normalize/checkEvaluation.js';
import {
  missingTargetPaths,
  resolveCharacterValue,
  targetValueStatus,
} from '../src/ui/svelte/apps/manager/checks/checkTargetStatus.js';

import { CHIP_TONES } from './helpers/chipTone.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const i18n = createKeyedI18n({ fillSlots: true });
const keyed = (key) => i18n.localize(key);
const EVALUATION = 'FABRICATE.Admin.Manager.Checks.Evaluation.';
const BANDS = 'FABRICATE.Admin.Manager.Checks.Count.Bands.';
const evaluationCopy = (name, data = null) => rendered(`${EVALUATION}${name}`, data);
const bandCopy = (name, data) => rendered(`${BANDS}${name}`, data);
const under = (value) => evaluationCopy('RangeOrUnder', { value });
const over = (value) => evaluationCopy('RangeOrOver', { value });
const between = (from, to) => evaluationCopy('RangeBetween', { from, to });
const below = (value) => bandCopy('RangeBelow', { value });
const atLeast = (value) => bandCopy('RangeOrMore', { value });
const idrinValue = (value = '55') =>
  evaluationCopy('ScaleSourceValue', { actor: 'Idrin', expression: '@skills.craft.value', value });
const modifiersPart = (total) => evaluationCopy('ScaleSourceModifiers', { total });
const rows = (...pairs) => pairs.map(([name, range]) => `${name}: ${range}`).join('; ');
const refusalCopy = (name) =>
  rendered(`FABRICATE.Check.TargetRefusal.${name}`, { label: evaluationCopy('RefusalSubject') });
const NAMES = { success: 'Success', failure: 'Failure' };
const UNDER_FIXED = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
const attribute = (direction, adjustmentKind = 'add', baseAdjustment = null) => ({
  product: 'sum',
  direction,
  target: {
    source: 'attribute',
    expression: '@skills.craft.value',
    adjustmentKind,
    baseAdjustment,
  },
});
const LADDER = [
  { id: 'extreme', name: 'Extreme', success: true, dc: 0, adjustment: 0.2 },
  { id: 'hard', name: 'Hard', success: true, dc: 0, adjustment: 0.5 },
  { id: 'regular', name: 'Regular', success: true, dc: 0, adjustment: 1 },
  { id: 'otherwise', name: 'Otherwise', success: false, dc: 0, adjustment: null },
];

const summary = (bands) =>
  bands.map((band) => `${band.name}: ${describeBandRange(band, keyed)}`).join('; ');

describe('BAND_CHIP_TONES', () => {
  it('maps every band tone to a tone Chip paints, so a ramp rename cannot fall back silently', () => {
    assert.deepEqual(new Set(Object.keys(BAND_CHIP_TONES)), new Set(BAND_TONES));
    for (const tone of BAND_TONES) assert.ok(CHIP_TONES.has(BAND_CHIP_TONES[tone]), tone);
  });
});

describe('bandsAreEditable', () => {
  it('keeps handles only for summed roll-over against a fixed DC', () => {
    assert.equal(bandsAreEditable(undefined), true);
    assert.equal(bandsAreEditable({ product: 'sum', direction: 'over' }), true);
    assert.equal(bandsAreEditable(UNDER_FIXED), false);
    assert.equal(bandsAreEditable(attribute('over')), false);
  });

  it('keeps a count record read-only, since the runtime grades it as count', () => {
    assert.equal(bandsAreEditable({ ...attribute('under'), product: 'count' }), false);
  });
});

describe('buildPassFailBands', () => {
  it('ends an inclusive under success at the target and a strict one a step below', () => {
    const meet = buildPassFailBands({
      evaluation: UNDER_FIXED,
      comparison: 'meet',
      target: 12,
      names: NAMES,
    });
    assert.equal(summary(meet), rows(['Success', under(12)], ['Failure', over(13)]));
    const exceed = buildPassFailBands({
      evaluation: UNDER_FIXED,
      comparison: 'exceed',
      target: 12,
      names: NAMES,
    });
    assert.equal(summary(exceed), rows(['Success', under(11)], ['Failure', over(12)]));
  });

  it('puts an over success at the high end', () => {
    const bands = buildPassFailBands({
      evaluation: attribute('over'),
      comparison: 'meet',
      target: 14,
      names: NAMES,
    });
    assert.equal(summary(bands), rows(['Failure', under(13)], ['Success', over(14)]));
    assert.ok(bands[0].from < bands[1].from, 'value order');
  });

  it('widens a supplied reachable range to show the target', () => {
    const bands = buildPassFailBands({
      evaluation: UNDER_FIXED,
      comparison: 'meet',
      target: 12,
      min: 3,
      max: 18,
      names: NAMES,
    });
    assert.deepEqual([bands[0].from, bands.at(-1).to], [3, 18]);
  });
});

describe('buildRoutedBands', () => {
  it('draws the percentile ladder with Otherwise taking the remainder', () => {
    const bands = buildRoutedBands({
      evaluation: attribute('under', 'multiply'),
      comparison: 'meet',
      anchor: 55,
      type: 'relative',
      outcomes: LADDER,
    });
    assert.equal(
      summary(bands),
      rows(
        ['Extreme', under(11)],
        ['Hard', between(12, 27)],
        ['Regular', between(28, 55)],
        ['Otherwise', over(56)]
      )
    );
    assert.deepEqual(
      bands.map((band) => band.index),
      [0, 1, 2, 3],
      'each band names its authored row'
    );
  });

  it('moves every edge a step toward the better end when strict', () => {
    const bands = buildRoutedBands({
      evaluation: attribute('under', 'multiply'),
      comparison: 'exceed',
      anchor: 55,
      type: 'relative',
      outcomes: LADDER,
    });
    assert.equal(
      summary(bands),
      rows(
        ['Extreme', under(10)],
        ['Hard', between(11, 26)],
        ['Regular', between(27, 54)],
        ['Otherwise', over(55)]
      )
    );
  });

  it('floors a multiplied threshold', () => {
    const bands = buildRoutedBands({
      evaluation: attribute('under', 'multiply'),
      comparison: 'meet',
      anchor: 9,
      type: 'relative',
      outcomes: [LADDER[1], LADDER[3]],
    });
    assert.equal(summary(bands), rows(['Hard', under(4)], ['Otherwise', over(5)]));
  });

  it('subtracts a benefit-signed offset under and clamps into the least demanding tier', () => {
    const bands = buildRoutedBands({
      evaluation: UNDER_FIXED,
      comparison: 'meet',
      anchor: 12,
      type: 'relative',
      outcomes: [
        { id: 'superb', name: 'Superb', success: true, dc: 5 },
        { id: 'fine', name: 'Fine', success: true, dc: 0 },
        { id: 'poor', name: 'Poor', success: false, dc: -20 },
      ],
    });
    assert.equal(
      summary(bands),
      rows(['Superb', under(7)], ['Fine', between(8, 12)], ['Poor', over(13)])
    );
  });

  it('draws a fixed-range check as authored', () => {
    const bands = buildRoutedBands({
      evaluation: UNDER_FIXED,
      comparison: 'meet',
      anchor: 0,
      type: 'fixed',
      outcomes: [
        { id: 'b', name: 'B', start: 6, end: 10 },
        { id: 'a', name: 'A', start: 1, end: 5 },
      ],
    });
    assert.equal(summary(bands), rows(['A', under(5)], ['B', over(6)]));
    assert.deepEqual(
      bands.map((band) => band.index),
      [1, 0]
    );
  });

  it('adds a roll-under modifier total after the multiply, as the runtime routes it', () => {
    const idrin = { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } };
    const evaluation = attribute('under', 'multiply');
    const previewed = previewBandTarget(
      {
        evaluation,
        anchor: 0,
        tier: { name: 'Standard', adjustment: 1 },
        character: idrin,
        modifiers: 6,
      },
      keyed
    );
    assert.deepEqual([previewed.anchor, previewed.delta, previewed.target], [55, 6, 61]);
    const bands = buildRoutedBands({
      evaluation,
      comparison: 'meet',
      anchor: previewed.anchor,
      targetDelta: previewed.delta,
      type: 'relative',
      outcomes: LADDER,
    });
    assert.equal(
      summary(bands),
      rows(
        ['Extreme', under(17)],
        ['Hard', between(18, 33)],
        ['Regular', between(34, 61)],
        ['Otherwise', over(62)]
      )
    );
    for (let total = bands[0].from; total <= bands.at(-1).to; total += 1) {
      const { matched } = classifyCheckTotal({
        type: 'relative',
        total,
        dc: 55,
        targetDelta: 6,
        comparison: 'meet',
        relativeOutcomes: LADDER,
        fixedOutcomes: [],
        triggers: [],
        clampToNearest: true,
        evaluation,
      });
      const band = bands.find((entry) => total >= entry.from && total <= entry.to);
      assert.equal(band.id, matched.id, `total ${total}`);
    }
  });

  it('draws nothing with no tiers', () => {
    assert.deepEqual(
      buildRoutedBands({ evaluation: UNDER_FIXED, anchor: 10, type: 'relative', outcomes: [] }),
      []
    );
  });
});

describe('resolvePreviewTarget', () => {
  const character = { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } };

  it('keeps a fixed anchor and needs no character', () => {
    assert.deepEqual(resolvePreviewTarget({ evaluation: UNDER_FIXED, anchor: 12 }), {
      state: 'ok',
      target: 12,
      value: null,
    });
  });

  it('asks for a character before reading a path, and names a missing one', () => {
    assert.deepEqual(resolvePreviewTarget({ evaluation: attribute('under'), anchor: 0 }), {
      state: 'needs-actor',
    });
    assert.deepEqual(
      resolvePreviewTarget({
        evaluation: attribute('under'),
        anchor: 0,
        character: { name: 'Vosk', rollData: {} },
      }),
      { state: 'unresolved', reason: 'unresolved-path' }
    );
  });

  it('applies the record adjustment, else the base, and floors', () => {
    const evaluation = attribute('under', 'multiply', 0.5);
    assert.deepEqual(resolvePreviewTarget({ evaluation, anchor: 0, character }), {
      state: 'ok',
      target: 27,
      value: 55,
    });
    assert.equal(
      resolvePreviewTarget({ evaluation, anchor: 0, adjustment: 0.2, character }).target,
      11
    );
  });

  it('resolves an actor-free literal without a character', () => {
    const evaluation = {
      ...attribute('under', 'add', -2),
      target: { source: 'attribute', expression: '14', baseAdjustment: -2 },
    };
    assert.equal(resolvePreviewTarget({ evaluation, anchor: 0 }).target, 12);
  });
});

describe('the read-only strip copy', () => {
  it('states the target and where success sits, in the plain comparison word', () => {
    assert.equal(
      describeBandScale(
        { direction: 'under', comparison: 'exceed', target: 12, cmp: 'under' },
        keyed
      ),
      evaluationCopy('ScaleUnder', { target: 12, cmp: 'under' })
    );
    assert.equal(
      describeBandScale(
        {
          direction: 'under',
          comparison: 'meet',
          target: 27,
          source: 'Idrin 55, Hard ×½',
          cmp: 'at or under',
        },
        keyed
      ),
      evaluationCopy('ScaleUnderSourced', {
        target: 27,
        source: 'Idrin 55, Hard ×½',
        cmp: 'at or under',
      })
    );
    assert.equal(
      describeBandScale(
        { direction: 'over', comparison: 'meet', target: 14, source: 'Idrin 14' },
        keyed
      ),
      evaluationCopy('ScaleOverMeetSourced', { target: 14, source: 'Idrin 14' })
    );
    assert.equal(
      describeBandScale({ direction: 'over', comparison: 'exceed', target: 14 }, keyed),
      evaluationCopy('ScaleOverExceed', { target: 14 })
    );
  });

  it('names the missing actor or value instead of charting a zero', () => {
    assert.equal(
      describeBandsUnavailable({ state: 'needs-actor' }, {}, keyed),
      evaluationCopy('BandsNeedActor')
    );
    assert.equal(
      describeBandsUnavailable(
        { state: 'unresolved', reason: 'unresolved-path' },
        { character: { name: 'Vosk' }, expression: '@skills.craft.value' },
        keyed
      ),
      evaluationCopy('BandsUnresolved', { actor: 'Vosk', path: '@skills.craft.value' })
    );
  });

  it('names only the paths the character is missing', () => {
    assert.equal(
      describeBandsUnavailable(
        { state: 'unresolved', reason: 'unresolved-path' },
        {
          character: { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } },
          expression: '@skills.craft.value + @skills.nope.mod + @skills.nope.mod',
        },
        keyed
      ),
      evaluationCopy('BandsUnresolved', { actor: 'Idrin', path: '@skills.nope.mod' })
    );
  });

  it('gives every other refusal its own sentence, with or without a character', () => {
    const vosk = { name: 'Vosk', rollData: {} };
    const cases = [
      ['expression-missing', null, refusalCopy('ExpressionMissing')],
      ['expression-missing', vosk, refusalCopy('ExpressionMissing')],
      ['dice', null, refusalCopy('Dice')],
      ['adjustment-invalid', vosk, refusalCopy('AdjustmentInvalid')],
    ];
    for (const [reason, character, sentence] of cases) {
      assert.equal(
        describeBandsUnavailable(
          { state: 'unresolved', reason },
          { character, expression: '' },
          keyed
        ),
        sentence,
        reason
      );
    }
  });

  it('reports a real refusal from the preview target, never a missing value', () => {
    const idrin = { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } };
    const blank = { ...attribute('under'), target: { source: 'attribute', expression: '' } };
    const dice = { ...attribute('under'), target: { source: 'attribute', expression: '1d4 + 10' } };
    for (const [evaluation, character, expected] of [
      [blank, null, refusalCopy('ExpressionMissing')],
      [blank, idrin, refusalCopy('ExpressionMissing')],
      [dice, null, refusalCopy('Dice')],
    ]) {
      const state = resolvePreviewTarget({ evaluation, anchor: 12, character });
      assert.equal(describeBandsUnavailable(state, { character, expression: '' }, keyed), expected);
    }
  });
});

describe('previewBandTarget', () => {
  const idrin = { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } };

  it('names the base adjustment when the previewed tier sets none', () => {
    const evaluation = attribute('over', 'add', -5);
    assert.equal(
      previewBandTarget({ evaluation, anchor: 0, character: idrin }, keyed).source,
      `${idrinValue()}, ${evaluationCopy('ScaleSourceBase', { adjustment: '−5' })}`
    );
    assert.equal(
      previewBandTarget(
        { evaluation, anchor: 0, tier: { name: 'Hard', adjustment: -2 }, character: idrin },
        keyed
      ).source,
      `${idrinValue()}, Hard −2`
    );
  });

  it('raises a roll-under target by the modifiers and names them, and leaves roll-over alone', () => {
    const under = previewBandTarget(
      { evaluation: attribute('under'), anchor: 0, character: idrin, modifiers: 1 },
      keyed
    );
    assert.equal(under.target, 56);
    assert.equal(under.source, `${idrinValue()}, ${modifiersPart('+1')}`);
    const fixedUnder = previewBandTarget(
      {
        evaluation: { product: 'sum', direction: 'under' },
        anchor: 10,
        character: idrin,
        modifiers: 1,
      },
      keyed
    );
    assert.deepEqual(
      [fixedUnder.target, fixedUnder.source],
      [11, evaluationCopy('ScaleSourceIncludes', { part: modifiersPart('+1') })]
    );
    const over = previewBandTarget(
      { evaluation: attribute('over'), anchor: 0, character: idrin, modifiers: 1 },
      keyed
    );
    assert.deepEqual([over.target, over.source], [55, idrinValue()]);
  });

  it('leaves an actor-free literal unsourced', () => {
    const evaluation = { ...attribute('under'), target: { source: 'attribute', expression: '14' } };
    assert.deepEqual(previewBandTarget({ evaluation, anchor: 0 }, keyed), {
      state: 'ok',
      anchor: 14,
      delta: 0,
      target: 14,
      value: 14,
      source: '',
    });
  });
});

describe('targetValueStatus', () => {
  const idrin = { name: 'Idrin', rollData: { skills: { craft: { value: 55 } } } };

  it('says nothing until an expression is written', () => {
    assert.equal(targetValueStatus('  ', idrin, keyed), null);
  });

  it('asks for a character before reading a path, and says nothing where the actor resolves it', () => {
    assert.equal(targetValueStatus('@skills.craft.value', null, keyed).tone, 'muted');
    assert.equal(targetValueStatus('@skills.craft.value - 2', idrin, keyed), null);
    assert.equal(targetValueStatus('14', idrin, keyed), null);
    assert.equal(targetValueStatus('14', null, keyed).tone, 'muted', 'no actor still asks for one');
  });

  it('names only the missing paths, and states any other refusal as the runtime does', () => {
    assert.equal(
      targetValueStatus('@skills.nope.mod + 40', idrin, keyed).text,
      evaluationCopy('ValueUnresolved', { actor: 'Idrin', path: '@skills.nope.mod' })
    );
    assert.deepEqual(targetValueStatus('1d4 + 10', null, keyed), {
      tone: 'unresolved',
      text: refusalCopy('Dice'),
    });
    assert.deepEqual(missingTargetPaths('@a + @{b.c} + @a', { a: 1 }), ['@{b.c}']);
  });
});

describe('resolveCharacterValue', () => {
  const rollData = { skills: { craft: { value: 55 } } };

  it('reduces arithmetic over roll data to its number', () => {
    assert.equal(resolveCharacterValue('@skills.craft.value - 2', rollData), 53);
    assert.equal(resolveCharacterValue('@{skills.craft.value} / 2', rollData), 27.5);
    assert.equal(resolveCharacterValue('14'), 14, 'a literal needs no roll data');
  });

  it('answers null for everything the status line has a sentence for', () => {
    for (const expression of ['@skills.nope.mod + 40', '1d4 + 10', '2 +', '1 / 0', '', '  ']) {
      assert.equal(resolveCharacterValue(expression, rollData), null, JSON.stringify(expression));
    }
    assert.equal(resolveCharacterValue('@skills.craft.value', undefined), null, 'no roll data');
  });
});

describe('count bands', () => {
  const COUNT_NAMES = { ...NAMES, botch: 'Botch' };
  const counting = ({ cancel = true, direction = 'over', ...pool } = {}) => ({
    product: 'count',
    direction,
    pool: { die: 10, base: '4', threshold: '8', cancel: { enabled: cancel }, ...pool },
  });
  // Authored best first: the ladder is ranked by threshold, never by list order.
  const FORGE = [
    { id: 'masterwork', name: 'Masterwork', success: true, dc: 3 },
    { id: 'fine', name: 'Fine', success: true, dc: 1 },
    { id: 'success', name: 'Success', success: true, dc: 0 },
    { id: 'ruined', name: 'Ruined', success: false, dc: -2 },
  ];
  const FORGE_ROWS = [
    ['Ruined', between(0, 1)],
    ['Success', '2'],
    ['Fine', between(3, 4)],
    ['Masterwork', atLeast(5)],
  ];
  const countSummary = (bands) =>
    bands.map((band) => `${band.name}: ${describeCountBandRange(band, keyed)}`).join('; ');

  it('states the ladder in net successes at required + dc, a Botch first while cancelling', () => {
    const bands = buildCountBands({
      evaluation: counting(),
      required: 2,
      outcomes: FORGE,
      names: COUNT_NAMES,
    });
    assert.equal(countSummary(bands), rows(['Botch', below(0)], ...FORGE_ROWS));
    assert.deepEqual(
      bands.map((band) => band.tone),
      ['danger', 'danger', 'warning', 'info', 'accent'],
      'the botch is the worst hue and the tiers walk the ramp by net'
    );
  });

  it('drops the Botch band only when cancelling is off', () => {
    const bands = buildCountBands({
      evaluation: counting({ cancel: false }),
      required: 2,
      outcomes: FORGE,
      names: COUNT_NAMES,
    });
    assert.equal(countSummary(bands), rows(...FORGE_ROWS));
  });

  it('agrees with the routed grading the runner uses at every net it draws', () => {
    const bands = buildCountBands({
      evaluation: counting({ cancel: false }),
      required: 2,
      outcomes: FORGE,
      names: COUNT_NAMES,
    });
    for (let net = 0; net <= 8; net += 1) {
      const { matched } = classifyCheckTotal({
        type: 'relative',
        total: net,
        dc: 2,
        comparison: 'meet',
        relativeOutcomes: FORGE,
        fixedOutcomes: [],
        triggers: [],
        clampToNearest: true,
      });
      const band = bands.findLast((entry) => entry.from <= net);
      assert.equal(band.id, matched.id, `net ${net}`);
    }
  });

  it('never reverses the ladder for a per-die test under the threshold', () => {
    const under = buildCountBands({
      evaluation: counting({ direction: 'under' }),
      required: 2,
      outcomes: FORGE,
      names: COUNT_NAMES,
    });
    assert.equal(countSummary(under), rows(['Botch', below(0)], ...FORGE_ROWS));
  });

  it('draws a simple check as Failure and Success at its successes needed', () => {
    const bands = buildCountBands({ evaluation: counting(), required: 3, names: COUNT_NAMES });
    assert.equal(
      countSummary(bands),
      rows(['Botch', below(0)], ['Failure', between(0, 2)], ['Success', atLeast(3)])
    );
  });

  it('draws fixed ranges as authored, with a Botch only where the lowest range starts at 0', () => {
    const ranges = [
      { id: 'bad', name: 'Bad', success: false, start: 0, end: 1 },
      { id: 'good', name: 'Good', success: true, start: 2, end: 6 },
    ];
    const names = COUNT_NAMES;
    const fixed = buildCountBands({
      evaluation: counting(),
      type: 'fixed',
      outcomes: ranges,
      names,
    });
    assert.equal(
      countSummary(fixed),
      rows(['Botch', below(0)], ['Bad', between(0, 1)], ['Good', between(2, 6)])
    );
    const shifted = ranges.map((range) => ({
      ...range,
      start: range.start + 1,
      end: range.end + 1,
    }));
    const noBotch = buildCountBands({
      evaluation: counting(),
      type: 'fixed',
      outcomes: shifted,
      names,
    });
    assert.equal(countSummary(noBotch), rows(['Bad', between(1, 2)], ['Good', between(3, 7)]));
  });

  it('draws nothing for a routed check with no tiers', () => {
    const bands = buildCountBands({
      evaluation: counting(),
      required: 2,
      outcomes: [],
      names: COUNT_NAMES,
    });
    assert.deepEqual(bands, []);
  });

  it('states the scale in successes, with the zero-pool and botch clauses', () => {
    assert.equal(
      countBandScale({ required: 2 }, keyed),
      rendered(`${BANDS}Scale`, { required: 2 })
    );
    assert.equal(
      countBandScale({ required: 2, zeroPool: true, cancels: true }, keyed),
      `${rendered(`${BANDS}ScaleZero`, { required: 2 })} ${rendered(`${BANDS}ScaleBotch`)}`
    );
  });

  it("reads a zero pool from the actor's settled pool, never a refusal", () => {
    const zero = (pool, extra = {}) =>
      countPoolSettlesToZero({ evaluation: counting(pool), thresholdMode: 'meet', ...extra });
    assert.equal(zero({ base: '0', zeroPoolFails: true }), true);
    assert.equal(zero({ base: '0', zeroPoolFails: false }), false);
    assert.equal(zero({ base: '@a.b', zeroPoolFails: true }), false, 'no actor is not zero');
    const actor = { name: 'Idrin', rollData: { a: { b: 1 } } };
    assert.equal(zero({ base: '@a.b', zeroPoolFails: true }, { character: actor }), false);
    const penalty = { poolDelta: -1, thresholdDelta: 0, preRolls: [] };
    assert.equal(
      zero({ base: '@a.b', zeroPoolFails: true }, { character: actor, placement: penalty }),
      true
    );
  });

  it('claims no automatic failure while a rolled bonus could still add dice', () => {
    const luck = [{ source: 'library', form: 'expression', expression: '1d4', label: 'Luck' }];
    const at = (modifierDestination) =>
      normalizeCheckEvaluation({
        product: 'count',
        direction: 'over',
        pool: {
          die: 6,
          base: '0',
          threshold: '5',
          required: 1,
          modifierDestination,
          zeroPoolFails: true,
        },
      });
    const pool = at('pool');
    assert.equal(
      countPoolSettlesToZero({
        evaluation: pool,
        thresholdMode: 'meet',
        placement: planModifierPlacement({ evaluation: pool, contributions: luck }),
      }),
      false
    );
    const threshold = at('threshold');
    assert.equal(
      countPoolSettlesToZero({
        evaluation: threshold,
        thresholdMode: 'meet',
        placement: planModifierPlacement({ evaluation: threshold, contributions: luck }),
      }),
      true
    );
  });
});

describe('oddsRowTone', () => {
  const failing = (id = 'tier') => ({ id, success: false });
  const succeeding = (id = 'tier') => ({ id, success: true });
  const chart = (rows, options = {}) =>
    rows.map((row, index) => oddsRowTone(row, index, rows.length, options));

  it('draws a botch row and the unrouted bucket in danger wherever they sit', () => {
    assert.equal(oddsRowTone(failing('botch'), 0, 1), 'danger');
    assert.equal(oddsRowTone(failing('botch'), 2, 3), 'danger');
    assert.equal(oddsRowTone(succeeding('unrouted'), 2, 3), 'danger');
  });

  it('tones a lone row by its outcome, not the ramp’s middle', () => {
    assert.equal(oddsRowTone(succeeding(), 0, 1), 'success');
    assert.equal(oddsRowTone(failing(), 0, 1), 'danger');
  });

  it('keeps the plain ramp for a row whose outcome is not a boolean', () => {
    assert.equal(oddsRowTone({ id: 'tier' }, 1, 3), bandToneFor(1, 3));
    assert.equal(oddsRowTone({ id: 'tier', success: 'yes' }, 0, 1), bandToneFor(0, 1));
  });

  it('caps a failing row at warning, and leaves one below the cap where the ramp put it', () => {
    assert.deepEqual(chart([failing(), failing(), succeeding()]), ['danger', 'warning', 'accent']);
    assert.deepEqual(chart([failing(), failing(), failing()]), ['danger', 'warning', 'warning']);
    assert.equal(oddsRowTone(failing(), 1, 5), 'warning', 'already at the cap');
  });

  it('floors a succeeding row at success, except on a progressive award-count chart', () => {
    const awards = [failing('award-0'), succeeding('award-1'), succeeding('award-2')];
    const fourAwards = [...awards, succeeding('award-3')];
    assert.deepEqual(chart(fourAwards), ['danger', 'success', 'info', 'accent']);
    assert.deepEqual(chart(fourAwards, { progressive: true }), [
      'danger',
      'warning',
      'info',
      'accent',
    ]);
    // The cap still holds on a progressive chart.
    const failedTwice = [failing('botch'), failing('award-0'), succeeding('award-1')];
    assert.deepEqual(chart(failedTwice, { progressive: true }), ['danger', 'warning', 'accent']);
  });

  it('leaves the ramp-ordered pass/fail and fail/success/critical charts as they were', () => {
    for (const rows of [
      [failing(), succeeding()],
      [failing(), succeeding(), succeeding()],
      [failing(), failing(), succeeding(), succeeding()],
    ]) {
      assert.deepEqual(
        chart(rows),
        rows.map((_, index) => bandToneFor(index, rows.length))
      );
    }
  });
});
