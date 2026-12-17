/**
 * The words a refused Iterative Attempt reads, asserted by key and slots under a keyed `game.i18n`
 * that fills each key's slots: every interpolated line against its detail and card, the fallbacks to
 * the mapped reason, and the rules that rank the reply's own message, an additional-dice refusal, a
 * secret reply, bought dice and the audience.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  ITERATIVE_ATTEMPT_REFUSALS,
  ITERATIVE_MATERIAL_REFUSALS,
} from '../../src/systems/iterative/iterativeRefusals.js';
import {
  busyNotice,
  refusalNotice,
  resultNotice,
} from '../../src/ui/presenters/iterative/iterativeNotice.js';
import { iterativeRefusalCopy } from '../../src/ui/presenters/iterative/iterativeRefusalCopy.js';
import {
  iterativeRestVerdict,
  iterativeVerdict,
} from '../../src/ui/presenters/iterative/iterativeVerdict.js';
import { JOURNAL_RUN_REASON_KEYS } from '../../src/ui/presenters/journalRunReasons.js';
import { installWorkpieceEnv, workpieceModel } from '../helpers/iterativeJournalListing.js';
import { createKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';

const KEYED = createKeyedI18n({ fillSlots: true });
const localize = (key, data) => (data ? KEYED.format(key, data) : KEYED.localize(key));
const REFUSAL = 'FABRICATE.App.Journal.Iterative.Refusal';
const ITERATIVE = 'FABRICATE.App.Journal.Iterative';
const R = (key, data = null) => rendered(`${REFUSAL}.${key}`, data);
const L = (key, data = null) => rendered(`${ITERATIVE}.${key}`, data);
const REASON = (name) => rendered(`FABRICATE.App.Journal.Reason.${name}`);
const SPENT_KEY = 'FABRICATE.App.RollPrompt.AdditionalDice.Spent';
const GENERIC = 'Crafting failed.';
const UNSPENT = R('Unspent');
const then = (line) => `${line} ${UNSPENT}`;
const COUNTERS = { heat: 'Heat', fuel: 'Fuel' };
const CARD = {
  availability: 'Heat 4 or more',
  prerequisites: 'Steady hand',
  actorName: 'Akra',
  costEntries: { burn: 'fuel', hidden: 'qzxHidden' },
  effectIds: ['warm'],
};

const mapped = (reason) => rendered(JOURNAL_RUN_REASON_KEYS[reason]);
const copyWith =
  (words) =>
  (result, extra = {}) =>
    iterativeRefusalCopy(result, {
      card: CARD,
      counters: COUNTERS,
      localize: words,
      generic: GENERIC,
      ...extra,
    });
const copy = copyWith(localize);

describe('the interpolated lines', () => {
  const table = [
    ['unknown-counter', { counterId: 'fuel' }, R('UnknownCounter', { counter: COUNTERS.fuel })],
    ['expression-invalid', { entryId: 'burn' }, R('ExpressionInvalid', { counter: COUNTERS.fuel })],
    [
      'cost-unaffordable',
      { entryId: 'burn', counterId: 'fuel', amount: 5, value: 3 },
      R('CostUnaffordable', { amount: 5, counter: COUNTERS.fuel, value: 3 }),
    ],
    [
      'cost-unaffordable',
      { entryId: 'burn', counterId: 'fuel', amount: 2, value: 0 },
      R('CostUnaffordable', { amount: 2, counter: COUNTERS.fuel, value: 0 }),
    ],
    [
      'action-unavailable',
      { actionId: 'temper' },
      R('ActionUnavailable', { needs: CARD.availability }),
    ],
    // The prerequisite the pressed card names, never the ids the detail carries.
    [
      'prerequisite-unmet',
      { actionId: 'temper', prerequisiteIds: ['steady'] },
      R('PrerequisiteUnmet', { actor: CARD.actorName, names: CARD.prerequisites }),
    ],
    ['roll-unavailable', { entryId: 'warm' }, R('EffectDice')],
    // A take refused for want of a session, each with the shipped unspent clause.
    ['session-supply-empty', {}, R('SessionSupplyEmpty')],
    ['session-supply-unavailable', {}, R('SessionSupplyUnavailable')],
  ];
  for (const [reason, detail, line] of table) {
    test(`${reason} ${JSON.stringify(detail)}`, () => {
      assert.equal(copy({ success: false, reason, detail }), then(line));
    });
  }
});

describe('every reason reads a sentence and never a raw code', () => {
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
      assert.equal(result, JOURNAL_RUN_REASON_KEYS[reason] ? mapped(reason) : GENERIC);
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
      assert.equal(result, mapped(reason));
      assert.ok(!result.includes('Qzx') && !result.includes('qzx'));
    });
  }

  test('an effect id is never read as a cost, even when the card also costs it', () => {
    const detail = { entryId: 'warm' };
    const result = { success: false, reason: 'expression-invalid', detail };
    const costed = { ...CARD, costEntries: { ...CARD.costEntries, warm: 'fuel' } };
    assert.equal(copy(result, { card: costed }), mapped('expression-invalid'));
    const plain = { ...costed, effectIds: [] };
    assert.equal(
      copy(result, { card: plain }),
      then(R('ExpressionInvalid', { counter: COUNTERS.fuel })),
      'positive control: with no effect of that id the cost is read'
    );
  });

  test('an action with no known requirements reads the mapped sentence', () => {
    const result = copy(
      { success: false, reason: 'action-unavailable', detail: {} },
      { card: { availability: '' } }
    );
    assert.equal(result, mapped('action-unavailable'));
  });

  test('a prerequisite refusal with no actor named reads the nameless line', () => {
    const detail = { actionId: 'temper', prerequisiteIds: ['steady'] };
    const result = copy(
      { success: false, reason: 'prerequisite-unmet', detail },
      { card: { prerequisites: CARD.prerequisites, actorName: '' } }
    );
    assert.equal(result, then(R('PrerequisiteUnmetNoActor', { names: CARD.prerequisites })));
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
    assert.ok(!mentions(result, `${REFUSAL}.Unspent`), 'a refused start counts no session');
    assert.ok(!result.includes('steady'), 'never the raw id');
    const spendable = copy({ success: false, reason: 'session-supply-empty' });
    assert.ok(mentions(spendable, `${REFUSAL}.Unspent`), 'positive control: a take names it');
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
    assert.equal(
      copy({ success: false, reason: 'cost-unaffordable', detail }),
      then(R('CostUnaffordable', { amount: 1, counter: COUNTERS.fuel, value: 0 }))
    );
  });
});

describe('ranking', () => {
  const SAID = 'The GM says no.';
  const costRefusal = {
    success: false,
    reason: 'cost-unaffordable',
    detail: { counterId: 'fuel', amount: 5, value: 3 },
  };
  const costLine = R('CostUnaffordable', { amount: 5, counter: COUNTERS.fuel, value: 3 });

  test('the reply’s own message wins over every line, trimmed and with no clause', () => {
    assert.equal(copy({ ...costRefusal, message: ` ${SAID} ` }), SAID);
  });

  test('a message of only blanks is no message, so the line reads', () => {
    assert.equal(copy({ ...costRefusal, message: ' '.repeat(3) }), then(costLine));
    assert.equal(copy({ ...costRefusal, message: 7 }), then(costLine));
  });

  test('a message beats the mapped sentence, and an additional-dice refusal beats the message', () => {
    const bare = { success: false, reason: 'step-ended', message: SAID };
    assert.equal(copy(bare), SAID);
    const dice = {
      success: false,
      reason: 'additional-dice-refused',
      additionalDiceRefusal: 'sourceMissing',
      additionalDiceNotice: {},
    };
    assert.equal(copy({ ...dice, message: SAID }), copy(dice));
    assert.notEqual(copy(dice), SAID);
  });

  test('a secret refusal reads the shipped operation-failed line, whatever else it carries', () => {
    const result = copy({ ...costRefusal, secret: true, message: 'leak' });
    assert.equal(result, REASON('OperationFailed'));
  });

  test('an additional-dice refusal uses the additional-dice wording', () => {
    const result = copy({
      success: false,
      reason: 'additional-dice-refused',
      additionalDiceRefusal: 'sourceMissing',
      additionalDiceNotice: {},
    });
    assert.equal(result, rendered('FABRICATE.Check.AdditionalDiceRefusal.SourceMissing'));
    assert.notEqual(result, mapped('additional-dice-refused'));
  });

  test('bought dice drop the unspent clause and state the spend instead', () => {
    const result = copy({
      ...costRefusal,
      boughtDice: 2,
      additionalDiceNotice: { label: 'Fate' },
    });
    assert.equal(result, `${costLine} ${rendered(SPENT_KEY, { n: 2, resource: 'Fate' })}`);
    assert.ok(!mentions(result, `${REFUSAL}.Unspent`));
  });

  test('bought dice with no resource named read the unlabelled spend', () => {
    const result = copy({ ...costRefusal, boughtDice: 3 });
    assert.equal(
      result,
      `${costLine} ${rendered('FABRICATE.App.RollPrompt.AdditionalDice.SpentUnlabelled', { n: 3 })}`
    );
  });

  // The shipped wording ends this sentence with the unspent clause, which a keyed token cannot
  // carry, so the stand-in appends the clause's own token the way the shipped text does.
  const ending = (key, data) =>
    key === 'FABRICATE.App.Journal.Reason.IterativeStepEnded'
      ? `${localize(key, data)} ${UNSPENT}`
      : localize(key, data);

  test('bought dice also strip the clause from a mapped sentence', () => {
    const result = copyWith(ending)({ success: false, reason: 'step-ended', boughtDice: 1 });
    assert.equal(
      result,
      `${REASON('IterativeStepEnded')} ${rendered(
        'FABRICATE.App.RollPrompt.AdditionalDice.SpentUnlabelled',
        { n: 1 }
      )}`
    );
    assert.ok(!mentions(result, `${REFUSAL}.Unspent`));
  });

  test('a mapped sentence that already ends with the clause is never extended', () => {
    const result = copyWith(ending)({ success: false, reason: 'step-ended' });
    assert.equal(result, `${REASON('IterativeStepEnded')} ${UNSPENT}`);
    assert.equal(result.split(UNSPENT).length, 2);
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
  const ASK = R('AskGm');
  const FIX = R('GmFix');
  const gm = (result, extra = {}) => copy(result, { audience: 'gm', ...extra });
  // The shipped wording of these keys ends in the "ask your GM" sentence, which a keyed token
  // cannot carry, so a stand-in appends the sentence's own token to each key it names.
  const asking = (keys) => (key, data) =>
    keys.has(key) ? `${localize(key, data)} ${ASK}` : localize(key, data);
  const askingFor = (...keys) => copyWith(asking(new Set(keys)));

  test('a GM reads the fix instead of being asked to review it', () => {
    const key = `${REFUSAL}.UnknownCounter`;
    const result = { success: false, reason: 'unknown-counter', detail: { counterId: 'fuel' } };
    const line = R('UnknownCounter', { counter: COUNTERS.fuel });
    const words = askingFor(key);
    assert.equal(words(result), `${line} ${ASK} ${UNSPENT}`);
    assert.equal(words(result, { audience: 'gm' }), `${line} ${FIX} ${UNSPENT}`);
    assert.equal(words(result, { audience: 'player' }), words(result), 'player is the default');
  });

  test('without the sentence a GM reads the player’s line unchanged', () => {
    const result = { success: false, reason: 'unknown-counter', detail: { counterId: 'fuel' } };
    assert.equal(gm(result), copy(result));
    assert.ok(!mentions(gm(result), `${REFUSAL}.GmFix`));
  });

  test('no reason a GM reads asks the GM, and each ask reads as the fix', () => {
    const reasons = [
      ...Object.values(ITERATIVE_ATTEMPT_REFUSALS),
      ...Object.values(ITERATIVE_MATERIAL_REFUSALS),
      'action-not-found',
      'step-not-started',
      'iterative-not-ready',
    ];
    const kept = new Set([`${REFUSAL}.AskGm`, `${REFUSAL}.GmFix`, `${REFUSAL}.Unspent`]);
    const words = copyWith((key, data) =>
      kept.has(key) ? localize(key, data) : `${localize(key, data)} ${ASK}`
    );
    for (const reason of reasons) {
      const result = { success: false, reason, detail: {} };
      const player = words(result, { card: null });
      const voiced = words(result, { card: null, audience: 'gm' });
      assert.ok(mentions(player, `${REFUSAL}.AskGm`), `${reason}: positive control`);
      assert.ok(!mentions(voiced, `${REFUSAL}.AskGm`), `${reason}: ${voiced}`);
      assert.equal(voiced.split(FIX).join(ASK), player, reason);
    }
  });

  describe('the start refusal codes, read by their code alone', () => {
    const table = [
      ['version-unsupported', 'FABRICATE.App.Journal.Actions.UnsupportedLifecycle', false],
      ['invalid-entry', 'FABRICATE.App.Journal.Reason.IterativeInvalidEntry', true],
      ['expression-invalid', 'FABRICATE.App.Journal.Reason.IterativeExpressionInvalid', true],
      ['roll-unavailable', 'FABRICATE.App.Journal.Reason.RollUnavailable', false],
      ['iterative-not-ready', 'FABRICATE.App.Journal.Reason.IterativeNotReady', true],
    ];
    for (const [reason, key, asks] of table) {
      test(reason, () => {
        const result = { success: false, reason };
        const words = askingFor(...(asks ? [key] : []));
        const line = rendered(key);
        assert.equal(words(result, { card: null }), asks ? `${line} ${ASK}` : line);
        assert.equal(words(result, { card: null, audience: 'gm' }), asks ? `${line} ${FIX}` : line);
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
  const COAL = option('coal', 'Coal ×1', 'Coal');
  const GOLD = option('coin', '5 Gold', 'Gold', true);
  const MATERIAL_CARD = { ...CARD, materials: [{ id: 'fuel', options: [COAL, GOLD] }] };
  const short = (held) => ({
    success: false,
    reason: 'material-short',
    detail: { materialId: 'fuel', held },
  });
  const material = (result, extra = {}) => copy(result, { card: MATERIAL_CARD, ...extra });
  const SHORT = R('MaterialShort', {
    alternatives: L('List.Or', { first: COAL.label, last: GOLD.label }),
    actor: CARD.actorName,
    holdings: L('List.And', {
      first: L('Material.Holding', { count: 0, component: COAL.name }),
      last: L('Material.HoldingCurrency', { unit: GOLD.name }),
    }),
  });

  test('material-short reads the card’s needs from what the sources hold', () => {
    const held = [
      { optionId: COAL.id, held: 0 },
      { optionId: GOLD.id, held: 0 },
    ];
    assert.equal(material(short(held)), then(SHORT));
  });

  test('a currency option never reads its held amount, so a jointly short one reads alike', () => {
    const held = [
      { optionId: COAL.id, held: 0 },
      { optionId: GOLD.id, held: 5 },
    ];
    assert.equal(material(short(held)), then(SHORT));
  });

  test('a short material the card does not draw, or no held list, reads the mapped line', () => {
    assert.equal(copy(short([]), { card: CARD }), mapped('material-short'));
    assert.equal(
      material({ success: false, reason: 'material-short', detail: { materialId: 'fuel' } }),
      mapped('material-short')
    );
    const unknown = { ...short([{ optionId: GOLD.id, held: 0 }]) };
    assert.equal(material(unknown), mapped('material-short'), 'a component with no count');
  });

  test('a pick of the card’s own option that went short reads "isn’t held any more"', () => {
    const result = {
      success: false,
      reason: 'material-choice-invalid',
      detail: { materialId: 'fuel', optionId: COAL.id },
    };
    assert.equal(material(result), then(R('MaterialChoiceInvalid')));
    const stray = { ...result, detail: { materialId: 'flux', optionId: COAL.id } };
    assert.equal(material(stray), mapped('material-choice-invalid'));
    const unknown = { ...result, detail: { materialId: 'fuel', optionId: 'peat' } };
    assert.equal(material(unknown), mapped('material-choice-invalid'), 'an option the card lacks');
  });

  test('material-unavailable is the setup line, the GM’s fix in the GM’s voice', () => {
    const result = { success: false, reason: 'material-unavailable', detail: {} };
    const key = 'FABRICATE.App.Journal.Reason.IterativeMaterialUnavailable';
    const asking = (name, data) =>
      name === key ? `${localize(name, data)} ${R('AskGm')}` : localize(name, data);
    assert.equal(material(result), mapped('material-unavailable'));
    assert.equal(
      material(result, { audience: 'gm', localize: asking }),
      `${mapped('material-unavailable')} ${R('GmFix')}`
    );
  });
});

describe('a refusal of an action needing a circumstance', () => {
  test('names the sessions it needs, from the pressed card', () => {
    installWorkpieceEnv();
    const run = workpieceModel('iterative-circumstance-needs', { localize });
    const card = run.iterative.cards.find((entry) => entry.actionId === 'planish');
    const result = {
      success: false,
      reason: 'action-unavailable',
      detail: { actionId: 'planish' },
    };
    const circumstances = L('List.Or', { first: 'Good', last: 'Excellent' });
    assert.equal(card.availability, L('Rule.CircumstanceIn', { circumstances }));
    assert.equal(
      iterativeRefusalCopy(result, { card, counters: {}, localize, generic: GENERIC }),
      then(R('ActionUnavailable', { needs: card.availability }))
    );
  });
});

describe('a refusal of an action needing statuses not active', () => {
  test('words the status rule mid-sentence, from the pressed card', () => {
    installWorkpieceEnv();
    const run = workpieceModel('iterative-statuses-not-in', { iterative: 'statuses', localize });
    const card = run.iterative.cards.find((entry) => entry.actionId === 'hammer');
    const result = { success: false, reason: 'action-unavailable', detail: { actionId: 'hammer' } };
    assert.equal(
      card.availability,
      L('Rule.StatusNeitherInline', { first: 'Roaring', second: 'Sealed' })
    );
    assert.equal(
      iterativeRefusalCopy(result, { card, counters: {}, localize, generic: GENERIC }),
      then(R('ActionUnavailable', { needs: card.availability }))
    );
  });
});

describe('the notice a refusal, a press and a result carry', () => {
  const N = (key, data = null) => L(`Notice.${key}`, data);

  test('a press that saves names its session and action, or the action alone when free', () => {
    const pressed = { free: false, sessionNumber: 3, name: 'Hammer' };
    const busy = busyNotice(pressed, localize);
    assert.equal(
      busy.title,
      N('BusyTitle', { session: pressed.sessionNumber, action: pressed.name })
    );
    assert.equal(busy.detail, N('BusyDetail'));
    const free = busyNotice({ ...pressed, free: true }, localize);
    assert.equal(free.title, N('BusyTitleFree', { action: pressed.name }));
    assert.equal(free.detail, N('BusyDetail'));
  });

  test('a refusal titles itself and reads the refusal copy, under the reason it names', () => {
    const context = { card: CARD, counters: COUNTERS, localize, generic: GENERIC };
    const result = { success: false, reason: 'session-supply-empty' };
    const named = refusalNotice(result, context);
    assert.deepEqual([named.reason, named.title], ['session-supply-empty', N('RefusalTitle')]);
    assert.equal(named.detail, then(R('SessionSupplyEmpty')));
  });

  test('a refusal naming no reason is refused, and reads the caller’s generic line', () => {
    const context = { card: CARD, counters: COUNTERS, localize, generic: GENERIC };
    const bare = refusalNotice({ success: false }, context);
    assert.deepEqual([bare.reason, bare.detail], ['refused', GENERIC]);
    assert.equal(refusalNotice({ success: false, reason: '' }, context).reason, 'refused');
  });

  test('a result that advanced the circumstance ends by naming the next one', () => {
    const next = { id: 'storm', label: 'Storm' };
    const row = { action: 'Stoke', sessionNumber: 2, nextCircumstance: next };
    const shown = resultNotice({
      reason: 'no-check',
      row,
      fallback: { action: row.action, session: 1 },
      localize,
    });
    assert.equal(shown.title, N('ResultTitlePlain', { session: 2, action: row.action }));
    assert.equal(
      shown.detail,
      `${N('ResultSaved')} ${L('Circumstance.Next', { label: next.label })}`
    );
    assert.deepEqual(shown.hooks, { 'data-iterative-next-circumstance': next.id });
  });
});

describe('the verdict a step’s end reads', () => {
  const V = (key, data = null) => L(`Verdict.${key}`, data);
  const HEAT = { counterId: 'heat', label: 'Heat', value: 65 };
  const SET = { name: 'Fine edge', rule: { counterId: 'heat', op: '>=', value: 60 } };
  const reaches = V('Reaches', {
    counter: HEAT.label,
    value: HEAT.value,
    set: SET.name,
    threshold: L('Threshold.AtLeast', { value: SET.rule.value }),
  });
  const verdict = (extra = {}) =>
    iterativeVerdict({
      end: 'success',
      step: 'Step',
      set: SET,
      counters: [HEAT],
      localize,
      ...extra,
    });

  test('states the value that chose the set, then the step that is next by its number plus one', () => {
    const next = { index: 1, name: 'Cooling' };
    const slots = { index: next.index + 1, name: next.name };
    assert.equal(verdict({ next, carried: [] }).detail, `${reaches} ${V('Next', slots)}`);
    const carries = L('Counter.Named', { counter: HEAT.label, value: HEAT.value });
    assert.equal(
      verdict({ next }).detail,
      `${reaches} ${V('NextCarries', { ...slots, counters: carries })}`
    );
  });

  test('a final step states the value that chose the set, then that the workpiece is finished', () => {
    assert.equal(verdict().detail, `${reaches} ${V('Finished')}`);
    assert.equal(verdict({ set: null }).detail, V('Finished'));
  });

  test('a redacted run reads only that it is finished or that the next step is next', () => {
    assert.equal(verdict({ redacted: true }).detail, V('Finished'));
    assert.equal(
      verdict({ redacted: true, next: { index: 1, name: 'Cooling' } }).detail,
      V('RedactedNext')
    );
  });

  test('a rest with no moment to name reads the game time it has left', () => {
    const rest = { label: 'Tempering', description: '', set: '' };
    const left = '2 hours';
    const shown = iterativeRestVerdict({
      rest,
      goal: null,
      step: 'Step 1',
      due: false,
      when: '',
      left,
      localize,
    });
    assert.equal(shown.title, V('RestingBare', { step: 'Step 1', label: rest.label }));
    assert.equal(shown.detail, `${V('RestReadyIn', { left })} ${V('RestNoSpeed')}`);
    const dated = iterativeRestVerdict({
      rest,
      goal: null,
      step: 'Step 1',
      due: false,
      when: 'Day 4',
      left,
      localize,
    });
    assert.equal(dated.detail, `${V('RestReady', { when: 'Day 4', left })} ${V('RestNoSpeed')}`);
  });
});
