/**
 * The words a refused Iterative Attempt reads (issue 3011, D-14): a literal table of every C4
 * reason against its detail, the interpolated lines and their fallbacks, and the rules that rank
 * the reply's own message, an additional-dice refusal and a secret reply.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  ITERATIVE_ATTEMPT_REFUSALS,
  ITERATIVE_MATERIAL_REFUSALS,
} from '../../src/systems/iterative/iterativeRefusals.js';
import { iterativeRefusalCopy } from '../../src/ui/presenters/iterative/iterativeRefusalCopy.js';
import { JOURNAL_RUN_REASON_KEYS } from '../../src/ui/presenters/journalRunReasons.js';
import {
  installWorkpieceEnv,
  workpieceLocalize as localize,
  workpieceModel,
} from '../helpers/iterativeJournalListing.js';

const GENERIC = 'Crafting failed.';
const UNSPENT = 'Nothing was spent and the session wasn’t counted.';
const COUNTERS = { heat: 'Heat', fuel: 'Fuel' };
const CARD = {
  availability: 'Heat 4 or more',
  prerequisites: 'Steady hand',
  actorName: 'Akra',
  costEntries: { burn: 'fuel', hidden: 'qzxHidden' },
  effectIds: ['warm'],
};

const mapped = (reason) => localize(JOURNAL_RUN_REASON_KEYS[reason]);
const copy = (result, extra = {}) =>
  iterativeRefusalCopy(result, {
    card: CARD,
    counters: COUNTERS,
    localize,
    generic: GENERIC,
    ...extra,
  });

describe('the interpolated lines', () => {
  const table = [
    [
      'unknown-counter',
      { counterId: 'fuel' },
      `This action uses Fuel, which isn’t tracked here. Ask your GM to review it. ${UNSPENT}`,
    ],
    [
      'expression-invalid',
      { entryId: 'burn' },
      `The Fuel cost doesn’t work out. Ask your GM to review it. ${UNSPENT}`,
    ],
    [
      'cost-unaffordable',
      { entryId: 'burn', counterId: 'fuel', amount: 5, value: 3 },
      `Needs 5 Fuel; the piece has 3. ${UNSPENT}`,
    ],
    [
      'cost-unaffordable',
      { entryId: 'burn', counterId: 'fuel', amount: 2, value: 0 },
      `Needs 2 Fuel; the piece has 0. ${UNSPENT}`,
    ],
    ['action-unavailable', { actionId: 'temper' }, `Needs Heat 4 or more. ${UNSPENT}`],
    // Issue 3088: the prerequisite the pressed card names, never the ids the detail carries.
    [
      'prerequisite-unmet',
      { actionId: 'temper', prerequisiteIds: ['steady'] },
      `Akra doesn’t meet Steady hand. ${UNSPENT}`,
    ],
    [
      'roll-unavailable',
      { entryId: 'warm' },
      `The dice for one of this action’s effects couldn’t be rolled. Choose the action again. ${UNSPENT}`,
    ],
    // Issue 3081: a take refused for want of a session, each with the shipped unspent clause.
    ['session-supply-empty', {}, `No sessions left to spend. ${UNSPENT}`],
    ['session-supply-unavailable', {}, `Sessions can’t be counted for this system. ${UNSPENT}`],
  ];
  for (const [reason, detail, expected] of table) {
    test(`${reason} ${JSON.stringify(detail)}`, () => {
      assert.equal(copy({ success: false, reason, detail }), expected);
    });
  }
});

describe('every C4 reason reads a sentence and never a raw code', () => {
  const reasons = [
    ...Object.values(ITERATIVE_ATTEMPT_REFUSALS),
    ...Object.values(ITERATIVE_MATERIAL_REFUSALS),
    'stale-run',
    'command-timeout',
    'queue-timeout',
    'operation-failed',
    'action-not-found',
    'step-not-started',
    'step-time-pending',
    'tools-unavailable',
    'iterative-not-ready',
  ];
  for (const reason of reasons) {
    test(reason, () => {
      const result = copy({ success: false, reason, detail: {} }, { card: null });
      assert.notEqual(result, '');
      assert.ok(!result.includes('{'), `${reason} left a placeholder: ${result}`);
      assert.ok(!result.includes(reason), `${reason} printed its own code: ${result}`);
      if (JOURNAL_RUN_REASON_KEYS[reason]) assert.equal(result, mapped(reason));
    });
  }

  test('an unmapped code falls back to the generic line, never its slug', () => {
    assert.equal(copy({ success: false, reason: 'made-up-code' }), GENERIC);
    assert.equal(copy({ success: false }), GENERIC);
    assert.equal(copy(null), GENERIC);
  });
});

describe('what hides, is missing or is empty falls back to the mapped sentence', () => {
  const cases = [
    [
      'a hidden counter on a cost',
      'cost-unaffordable',
      { counterId: 'qzxHidden', amount: 5, value: 3 },
    ],
    ['a missing value', 'cost-unaffordable', { counterId: 'fuel', amount: 5 }],
    ['an unknown counter id', 'unknown-counter', { counterId: 'nope' }],
    ['a cost entry on a hidden counter', 'expression-invalid', { entryId: 'hidden' }],
    ['an entry the action does not cost', 'expression-invalid', { entryId: 'missing' }],
    ['an entry that is an effect', 'expression-invalid', { entryId: 'warm' }],
    ['an empty entry id on dice', 'roll-unavailable', { entryId: '' }],
  ];
  for (const [name, reason, detail] of cases) {
    test(name, () => {
      const result = copy({ success: false, reason, detail });
      assert.equal(result, JOURNAL_RUN_REASON_KEYS[reason] ? mapped(reason) : GENERIC);
      assert.ok(!result.includes('Qzx') && !result.includes('qzx'));
    });
  }

  test('an action with no known requirements reads the mapped sentence', () => {
    const result = copy(
      { success: false, reason: 'action-unavailable', detail: {} },
      { card: { availability: '' } }
    );
    assert.equal(result, mapped('action-unavailable'));
  });

  test('a prerequisite refusal with no actor named reads "Needs"', () => {
    const detail = { actionId: 'temper', prerequisiteIds: ['steady'] };
    const result = copy(
      { success: false, reason: 'prerequisite-unmet', detail },
      { card: { prerequisites: 'Steady hand', actorName: '' } }
    );
    assert.equal(result, `Needs Steady hand. ${UNSPENT}`);
  });

  test('a prerequisite the card cannot name reads the mapped sentence', () => {
    const detail = { actionId: 'temper', prerequisiteIds: ['gone'] };
    const result = copy(
      { success: false, reason: 'prerequisite-unmet', detail },
      { card: { prerequisites: '' } }
    );
    assert.equal(result, mapped('prerequisite-unmet'));
    assert.ok(!result.includes('gone'), 'never the raw id');
  });

  test('a recipe requirement refusal reads the start sentence, with no session clause', () => {
    const detail = { prerequisiteIds: ['steady'] };
    const result = copy({ success: false, reason: 'recipe-prerequisite-unmet', detail });
    assert.equal(result, mapped('recipe-prerequisite-unmet'));
    assert.ok(!result.includes(UNSPENT), 'a refused start counts no session');
    assert.ok(!result.includes('steady'), 'never the raw id');
  });

  test('an absent card and empty counters still read the mapped sentence', () => {
    const result = iterativeRefusalCopy(
      {
        success: false,
        reason: 'cost-unaffordable',
        detail: { counterId: 'fuel', amount: 1, value: 0 },
      },
      { localize, generic: GENERIC }
    );
    assert.equal(result, mapped('cost-unaffordable'));
  });

  test('a value of 0 counts as a value', () => {
    const detail = { counterId: 'fuel', amount: 1, value: 0 };
    assert.match(
      copy({ success: false, reason: 'cost-unaffordable', detail }),
      /the piece has 0\./
    );
  });
});

describe('ranking', () => {
  test('the reply’s own message wins over every line', () => {
    const detail = { counterId: 'fuel', amount: 5, value: 3 };
    const result = copy({
      success: false,
      reason: 'cost-unaffordable',
      detail,
      message: ' The GM says no. ',
    });
    assert.equal(result, 'The GM says no.');
  });

  test('a secret refusal reads the shipped operation-failed line, whatever else it carries', () => {
    const result = copy({
      success: false,
      secret: true,
      reason: 'cost-unaffordable',
      message: 'leak',
      detail: { counterId: 'fuel', amount: 5, value: 3 },
    });
    assert.equal(result, mapped('operation-failed'));
  });

  test('an additional-dice refusal uses the additional-dice wording', () => {
    const result = copy({
      success: false,
      reason: 'additional-dice-refused',
      additionalDiceRefusal: 'sourceMissing',
      additionalDiceNotice: {},
    });
    assert.ok(result.length > 0 && result !== mapped('additional-dice-refused'));
  });

  test('bought dice drop the unspent clause and state the spend instead', () => {
    const detail = { counterId: 'fuel', amount: 5, value: 3 };
    const result = copy({
      success: false,
      reason: 'cost-unaffordable',
      detail,
      boughtDice: 2,
      additionalDiceNotice: { label: 'Fate' },
    });
    assert.ok(result.startsWith('Needs 5 Fuel; the piece has 3.'));
    assert.ok(!result.includes('Nothing was spent'), result);
    assert.match(result, /2 Fate spent; the roll could not be completed\./);
  });

  test('bought dice also strip the clause from a mapped sentence', () => {
    const result = copy({ success: false, reason: 'step-ended', boughtDice: 1 });
    assert.ok(!result.includes('Nothing was spent'), result);
    assert.match(result, /spent; the roll could not be completed\./);
  });

  test('a mapped sentence that already ends "nothing was spent" is never extended', () => {
    const result = copy({ success: false, reason: 'step-ended' });
    assert.equal(result, mapped('step-ended'));
    assert.equal(result.split('Nothing was spent').length, 2);
  });

  test('a hidden counter falls back for a cost refusal and for every other interpolated reason alike', () => {
    for (const [reason, detail] of [
      ['cost-unaffordable', { counterId: 'qzxHidden', amount: 1, value: 0 }],
      ['unknown-counter', { counterId: 'qzxHidden' }],
    ]) {
      assert.equal(copy({ success: false, reason, detail }), mapped(reason), reason);
    }
  });
});

describe('the audience', () => {
  const FIX = 'Fix it in the recipe or the system.';
  const gm = (result, extra = {}) => copy(result, { audience: 'gm', ...extra });

  test('a GM reads the fix instead of being asked to review it', () => {
    const detail = { counterId: 'fuel' };
    const result = { success: false, reason: 'unknown-counter', detail };
    assert.equal(
      copy(result),
      `This action uses Fuel, which isn’t tracked here. Ask your GM to review it. ${UNSPENT}`
    );
    assert.equal(gm(result), `This action uses Fuel, which isn’t tracked here. ${FIX} ${UNSPENT}`);
    assert.equal(copy(result, { audience: 'player' }), copy(result), 'player is the default');
  });

  test('no reason a GM reads asks the GM, and the rest read as a player reads them', () => {
    const reasons = [
      ...Object.values(ITERATIVE_ATTEMPT_REFUSALS),
      ...Object.values(ITERATIVE_MATERIAL_REFUSALS),
      'action-not-found',
      'step-not-started',
      'iterative-not-ready',
    ];
    for (const reason of reasons) {
      const result = { success: false, reason, detail: {} };
      const player = copy(result, { card: null });
      const voiced = gm(result, { card: null });
      assert.ok(!voiced.includes('Ask your GM'), `${reason}: ${voiced}`);
      assert.equal(voiced, player.split('Ask your GM to review it.').join(FIX), reason);
    }
  });

  describe('the start refusal codes, read by their code alone', () => {
    const table = [
      [
        'version-unsupported',
        'This run was created by an unsupported Fabricate version and remains available as a record.',
        'This run was created by an unsupported Fabricate version and remains available as a record.',
      ],
      [
        'invalid-entry',
        `This action’s setup can’t be read. Ask your GM to review it. ${UNSPENT}`,
        `This action’s setup can’t be read. ${FIX} ${UNSPENT}`,
      ],
      [
        'expression-invalid',
        `One of this action’s amounts doesn’t work out. Ask your GM to review it. ${UNSPENT}`,
        `One of this action’s amounts doesn’t work out. ${FIX} ${UNSPENT}`,
      ],
      [
        'roll-unavailable',
        'The roll could not be resolved. Start the run change again.',
        'The roll could not be resolved. Start the run change again.',
      ],
      [
        'iterative-not-ready',
        'This recipe’s iterative setup isn’t finished, so the workpiece can’t be started. Ask your GM to review it. Nothing was spent.',
        `This recipe’s iterative setup isn’t finished, so the workpiece can’t be started. ${FIX} Nothing was spent.`,
      ],
    ];
    for (const [reason, player, voiced] of table) {
      test(reason, () => {
        const result = { success: false, reason };
        assert.equal(copy(result, { card: null }), player);
        assert.equal(gm(result, { card: null }), voiced);
      });
    }
  });
});

describe('the material lines', () => {
  const option = (id, label, name, currency = false) => ({
    id,
    label,
    name,
    match: currency ? { type: 'currency', unit: 'gp', amount: 5 } : { type: 'component' },
  });
  const MATERIAL_CARD = {
    ...CARD,
    actorName: 'Akra',
    materials: [
      {
        id: 'fuel',
        options: [option('coal', 'Coal ×1', 'Coal'), option('coin', '5 Gold', 'Gold', true)],
      },
    ],
  };
  const short = (held) => ({
    success: false,
    reason: 'material-short',
    detail: { materialId: 'fuel', held },
  });
  const material = (result) => copy(result, { card: MATERIAL_CARD });

  test('material-short reads the card’s needs from what the sources hold', () => {
    const held = [
      { optionId: 'coal', held: 0 },
      { optionId: 'coin', held: 0 },
    ];
    assert.equal(
      material(short(held)),
      `Needs Coal ×1 or 5 Gold; Akra carries 0 Coal and not enough Gold. ${UNSPENT}`
    );
  });

  test('a currency option never reads its held amount, so a jointly short one reads alike', () => {
    const held = [
      { optionId: 'coal', held: 0 },
      { optionId: 'coin', held: 5 },
    ];
    assert.match(material(short(held)), /carries 0 Coal and not enough Gold\./);
  });

  test('a short material the card does not draw, or no held list, reads the mapped line', () => {
    assert.equal(copy(short([]), { card: CARD }), mapped('material-short'));
    assert.equal(
      material({ success: false, reason: 'material-short', detail: { materialId: 'fuel' } }),
      mapped('material-short')
    );
    const unknown = { ...short([{ optionId: 'coin', held: 0 }]) };
    assert.equal(material(unknown), mapped('material-short'), 'a component with no count');
  });

  test('a pick of the card’s own option that went short reads "isn’t held any more"', () => {
    const result = {
      success: false,
      reason: 'material-choice-invalid',
      detail: { materialId: 'fuel', optionId: 'coal' },
    };
    assert.equal(material(result), `The material you picked isn’t held any more. ${UNSPENT}`);
    const stray = { ...result, detail: { materialId: 'flux', optionId: 'coal' } };
    assert.equal(material(stray), mapped('material-choice-invalid'));
    const unknown = { ...result, detail: { materialId: 'fuel', optionId: 'peat' } };
    assert.equal(material(unknown), mapped('material-choice-invalid'), 'an option the card lacks');
  });

  test('material-unavailable is the setup line, the GM’s fix in the GM’s voice', () => {
    const result = { success: false, reason: 'material-unavailable', detail: {} };
    assert.equal(material(result), mapped('material-unavailable'));
    assert.equal(
      copy(result, { card: MATERIAL_CARD, audience: 'gm' }),
      mapped('material-unavailable').replace(
        'Ask your GM to review it.',
        'Fix it in the recipe or the system.'
      )
    );
  });
});

describe('a refusal of an action needing a circumstance', () => {
  test('names the sessions it needs, from the pressed card', () => {
    installWorkpieceEnv();
    const run = workpieceModel('iterative-circumstance-needs');
    const card = run.iterative.cards.find((entry) => entry.actionId === 'planish');
    const result = {
      success: false,
      reason: 'action-unavailable',
      detail: { actionId: 'planish' },
    };
    assert.equal(
      iterativeRefusalCopy(result, { card, counters: {}, localize, generic: GENERIC }),
      `Needs a session that is Good or Excellent. ${UNSPENT}`
    );
  });
});

describe('a refusal of an action needing statuses not active', () => {
  test('words the status rule mid-sentence, from the pressed card', () => {
    installWorkpieceEnv();
    const run = workpieceModel('iterative-statuses-not-in', { iterative: 'statuses' });
    const card = run.iterative.cards.find((entry) => entry.actionId === 'hammer');
    const result = { success: false, reason: 'action-unavailable', detail: { actionId: 'hammer' } };
    assert.equal(
      iterativeRefusalCopy(result, { card, counters: {}, localize, generic: GENERIC }),
      `Needs neither Roaring nor Sealed active. ${UNSPENT}`
    );
  });
});
