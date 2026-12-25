/** The Checks Studio's success-counting preview: records, abstention, odds and readout. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPreviewCheckArgs,
  buildPreviewRecords,
  runCheckPreview,
} from '../src/ui/svelte/apps/manager/checks/checkPreview.js';
import { ODDS_REASONS } from '../src/ui/svelte/apps/manager/checks/checkOdds.js';
import {
  PREVIEW_ABSTENTIONS,
  buildOddsModel,
  buildReadoutModel,
  labelPreviewRecords,
  previewAbstention,
  previewEnumeration,
  previewSignature,
} from '../src/ui/svelte/apps/manager/checks/checkPreviewModel.js';
import { countDigestFormula } from '../src/ui/svelte/apps/manager/checks/countPreviewModel.js';
import { tileLabel } from '../src/ui/presenters/countDiceTiles.js';
import { normalizeCheckEvaluation } from '../src/systems/normalize/checkEvaluation.js';
import { installCountDice } from './helpers/countEngineDice.js';
import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';
import { recordedRollDouble } from './helpers/recordedRollParse.js';
import { createLabRoll } from './view-lab/foundry/labRoll.js';

const i18n = createKeyedI18n({ fillSlots: true });
const keyed = (key) => i18n.localize(key);
const SIM = 'FABRICATE.Admin.Manager.Checks.Simulator.';
const sim = (name, data = null) => rendered(`${SIM}${name}`, data);
const countFormula = (pool, die, comparison, threshold) =>
  rendered('FABRICATE.Admin.Manager.Checks.Digest.CountFormula', {
    pool,
    die,
    comparison,
    threshold,
  });
const oddsCopy = (name, expected) =>
  rendered(`FABRICATE.Admin.Manager.Checks.Odds.${name}`, { expected });
const netLine = (qualified, cancelled, net) => sim('CountNet', { qualified, cancelled, net });
const needs = (required, margin) => sim('Needs', { required, margin });
const SUCCESS = rendered('FABRICATE.Admin.Manager.Checks.Crafting.OutcomeSuccess');
const FAILURE = rendered('FABRICATE.Admin.Manager.Checks.Crafting.OutcomeFailure');
const BOTCH = rendered('FABRICATE.Admin.Manager.Checks.Odds.Botch');
const PRODUCED = sim('Produced', { record: sim('RecordNoun') });
const REAL = recordedRollDouble();
const LAB_ROLL = createLabRoll({
  random: () => 0.5,
  replaceFormulaData: REAL.replaceFormulaData,
  validate: REAL.validate,
});

const IDRIN = { name: 'Idrin', getRollData: () => ({ skills: { smith: { rank: 4 } } }) };
const VOSK = { name: 'Vosk', getRollData: () => ({ skills: {} }) };
const character = (actor) => (actor ? { name: actor.name, rollData: actor.getRollData() } : null);

const BEST = { enabled: true, faces: { kind: 'best' } };
const WORST = { enabled: true, faces: { kind: 'worst' } };
const count = (pool, direction = 'over') => ({ product: 'count', direction, pool: { ...pool } });

/** The lab's crafting pool: Idrin's six d10s at 8 or better, tens exploding and ones cancelling. */
const SMITHING = {
  rollFormula: '1d20',
  dc: 14,
  thresholdMode: 'meet',
  evaluation: count({
    die: 10,
    base: '@skills.smith.rank + 2',
    threshold: '8',
    required: 2,
    explode: BEST,
    cancel: WORST,
  }),
  checkBreakage: { triggers: [] },
  tiers: [
    { id: 'simple', name: 'Simple Work', successes: 1 },
    { id: 'fine', name: 'Fine Craft', successes: 2 },
    { id: 'master', name: 'Masterwork', successes: 4 },
    { id: 'unset', name: 'Unset Work', successes: null },
  ],
};

/** The lab's routed gathering pool: six literal d10s, Ruined to Masterwork. */
const FORAGING = {
  thresholdMode: 'meet',
  type: 'relative',
  evaluation: count({ die: 10, base: '6', threshold: '8', required: 2, explode: BEST, cancel: WORST }),
  relativeOutcomes: [
    { id: 'ruined', name: 'Ruined', dc: -1, success: false },
    { id: 'success', name: 'Success', dc: 0, success: true },
    { id: 'fine', name: 'Fine', dc: 1, success: true },
    { id: 'master', name: 'Masterwork', dc: 3, success: true },
  ],
  fixedOutcomes: [],
  checkBreakage: { triggers: [] },
};

function plan({ draft, activity = 'crafting', mode = 'simple', actor = IDRIN, record = null, system = null }) {
  return buildPreviewCheckArgs({ activity, mode, draft, system, actor, record });
}

function oddsFor(previewPlan, actor = previewPlan.actor, sandbox = {}) {
  const abstention = previewAbstention(previewPlan, character(actor));
  const enumeration = previewEnumeration(previewPlan, abstention, { Roll: LAB_ROLL });
  return buildOddsModel({ plan: previewPlan, enumeration, abstention, sandbox }, keyed);
}

const rowsOf = (odds) => odds.rows.map((row) => [row.id, row.percent]);

/** Roll the preview over scripted faces and build its readout. */
async function rolled(previewPlan, faces) {
  const dice = installCountDice({ faces, chat: false });
  try {
    const result = await runCheckPreview(previewPlan);
    const readout = buildReadoutModel(
      { plan: previewPlan, result, rolling: false, resolved: true },
      keyed
    );
    return { result, readout, formulas: dice.formulas(), constructed: dice.constructed };
  } finally {
    dice.restore();
  }
}

describe('a count preview plan', () => {
  it('rolls the pool, leaving the retained formula inert', () => {
    const previewPlan = plan({ draft: SMITHING });
    assert.equal(previewPlan.evaluation.product, 'count');
    assert.equal(previewPlan.formula, '', 'the retained 1d20 is not the preview formula');
    assert.equal(previewPlan.dc, 2, 'the default record reads the pool’s required count');
    assert.equal(previewPlan.args.dc, 2);
    assert.equal(previewPlan.target.ok, true);
    assert.equal(previewPlan.target.policy.resolved.base, 6, 'Idrin’s rank 4 plus 2');
  });

  it('reads a recipe tier’s successes, and a null one inherits the pool’s', () => {
    const records = buildPreviewRecords({ check: SMITHING });
    const required = (id) =>
      plan({ draft: SMITHING, record: records.find((record) => record.id === id) }).dc;
    assert.equal(required('master'), 4);
    assert.equal(required('simple'), 1);
    assert.equal(required('unset'), 2);
  });

  it('labels each record by its successes needed, and a progressive record by name alone', () => {
    const evaluation = normalizeCheckEvaluation(SMITHING.evaluation);
    const records = buildPreviewRecords({ check: SMITHING, defaultLabel: 'Default' });
    const PREVIEW_AS = 'FABRICATE.Admin.Manager.Checks.PreviewAs.';
    const successes = (count) => rendered(`${PREVIEW_AS}RecordSuccesses`, { count });
    const oneSuccess = rendered(`${PREVIEW_AS}RecordSuccessOne`);
    assert.deepEqual(
      labelPreviewRecords(records, { evaluation }, keyed).map((record) => record.label),
      [
        `Default · ${successes(2)}`,
        `Simple Work · ${oneSuccess}`,
        `Fine Craft · ${successes(2)}`,
        `Masterwork · ${successes(4)}`,
        `Unset Work · ${successes(2)}`,
      ]
    );
    assert.deepEqual(
      labelPreviewRecords(records, { evaluation, progressive: true }, keyed).map((r) => r.label),
      ['Default', 'Simple Work', 'Fine Craft', 'Masterwork', 'Unset Work']
    );
  });

  it('names the digest roll row with the authored expressions', () => {
    const evaluation = normalizeCheckEvaluation(SMITHING.evaluation);
    assert.equal(
      countDigestFormula(SMITHING, evaluation, keyed),
      countFormula('(@skills.smith.rank + 2)', 10, '≥', 8),
      'a base that reads the character is bracketed, so it is not read as a sum with the dice'
    );
    const strictUnder = normalizeCheckEvaluation(count({ die: 20, base: '2', threshold: '13' }, 'under'));
    assert.equal(
      countDigestFormula({ thresholdMode: 'exceed' }, strictUnder, keyed),
      countFormula('2', 20, '<', 13)
    );
    assert.equal(countDigestFormula({}, normalizeCheckEvaluation({}), keyed), null);
  });

  it('drops a rolled result when the pool changes underneath it', () => {
    const signature = (draft) =>
      previewSignature({ activity: 'crafting', mode: 'simple', plan: plan({ draft }), actorId: 'idrin' });
    const moved = {
      ...SMITHING,
      evaluation: { ...SMITHING.evaluation, pool: { ...SMITHING.evaluation.pool, threshold: '9' } },
    };
    assert.notEqual(signature(SMITHING), signature(moved));
  });
});

describe('count abstention', () => {
  it('needs a character when the pool reads one, and charts a literal pool without one', () => {
    const noActor = plan({ draft: SMITHING, actor: null });
    assert.deepEqual(previewAbstention(noActor, null), {
      reason: PREVIEW_ABSTENTIONS.needsPreviewActor,
    });
    assert.equal(previewAbstention(plan({ draft: FORAGING, actor: null }), null), null);
  });

  it('names the actor and the path a character lacks', () => {
    const abstention = previewAbstention(plan({ draft: SMITHING, actor: VOSK }), character(VOSK));
    assert.deepEqual(abstention, {
      reason: ODDS_REASONS.countPathUnresolved,
      data: { actor: 'Vosk', path: '@skills.smith.rank' },
    });
  });

  it('names the actor whose value is not a number', () => {
    const odd = { name: 'Odd', getRollData: () => ({ skills: { smith: { rank: 'high' } } }) };
    const abstention = previewAbstention(plan({ draft: SMITHING, actor: odd }), character(odd));
    assert.deepEqual(abstention, {
      reason: ODDS_REASONS.countValueNotNumeric,
      data: { actor: 'Odd' },
    });
  });

  it('refuses a pool whose own threshold rolls dice, naming the input in the hint', () => {
    const draft = {
      ...FORAGING,
      evaluation: count({ die: 10, base: '2', threshold: '1d4 + 6', required: 1 }),
    };
    const previewPlan = plan({ draft, activity: 'salvage', actor: null });
    const abstention = previewAbstention(previewPlan, null);
    assert.equal(abstention.reason, PREVIEW_ABSTENTIONS.targetInvalid);
    assert.equal(abstention.refusal.refusedInput, 'threshold');
    const readout = buildReadoutModel({ plan: previewPlan, result: null, abstention }, keyed);
    assert.match(readout.abstain.hint, /threshold/i);
  });
});

describe('count odds', () => {
  it('charts the lab smithing pool as outcomes with a Botch split and the expected net', () => {
    const odds = oddsFor(plan({ draft: SMITHING }));
    assert.equal(odds.product, 'count');
    assert.deepEqual(rowsOf(odds), [
      ['botch', 12.2],
      ['failure', 43.5],
      ['success', 44.4],
    ]);
    assert.equal(odds.expected, '1.33');
    assert.equal(odds.domain, oddsCopy('CountNearlyExact', '1.33'), 'recursion leaves a residual');
  });

  it('charts routed tiers worst to best, the Botch first', () => {
    const odds = oddsFor(plan({ draft: FORAGING, activity: 'gathering', mode: 'routed', actor: null }));
    assert.deepEqual(rowsOf(odds), [
      ['botch', 12.2],
      ['ruined', 43.5],
      ['success', 21.7],
      ['fine', 19.6],
      ['master', 3],
    ]);
  });

  it('labels a routed pool with no tier to land in as unrouted', () => {
    const evaluation = count({ die: 10, base: '6', threshold: '8' });
    const draft = { ...FORAGING, evaluation, relativeOutcomes: [] };
    const odds = oddsFor(plan({ draft, activity: 'gathering', mode: 'routed', actor: null }));
    assert.deepEqual(
      odds.rows.map((row) => [row.id, row.label]),
      [['unrouted', rendered('FABRICATE.Admin.Manager.Checks.Odds.Unrouted')]]
    );
  });

  it('charts a literal roll-under pool with no actor, exactly', () => {
    const draft = {
      thresholdMode: 'meet',
      evaluation: count(
        { die: 20, base: '2', threshold: '13', required: 2, modifierDestination: 'threshold' },
        'under'
      ),
      checkBreakage: { triggers: [] },
    };
    const odds = oddsFor(plan({ draft, activity: 'salvage', actor: null }));
    assert.deepEqual(rowsOf(odds), [
      ['failure', 57.7],
      ['success', 42.3],
    ]);
    assert.equal(odds.domain, oddsCopy('CountExact', '1.30'));
    assert.deepEqual(
      odds.rows.map((row) => [row.id, row.label]),
      [
        ['failure', FAILURE],
        ['success', SUCCESS],
      ]
    );
  });

  it('splits no Botch without cancelling, nor when a net below zero can still succeed', () => {
    const plain = { ...FORAGING, evaluation: count({ die: 10, base: '6', threshold: '8', required: 2 }) };
    const noCancel = oddsFor(plan({ draft: plain, activity: 'gathering', mode: 'routed', actor: null }));
    assert.ok(!noCancel.rows.some((row) => row.id === 'botch'));

    const rescued = {
      ...SMITHING,
      checkBreakage: {
        triggers: [
          { id: 'r', condition: { type: 'rollTotal', operator: '<', value: 0 }, outcome: 'success' },
        ],
      },
    };
    const odds = oddsFor(plan({ draft: rescued }));
    assert.ok(!odds.rows.some((row) => row.id === 'botch'), 'a botch that succeeds is no botch');
    assert.equal(odds.rows.find((row) => row.id === 'success').percent, 56.5);
  });

  it('splits a progressive Botch out of the rows that award nothing', () => {
    const draft = { ...FORAGING, evaluation: SMITHING.evaluation, awardMode: 'equal' };
    const odds = oddsFor(plan({ draft, mode: 'progressive' }), IDRIN, {
      difficulties: [1, 1, 2],
      awardMode: 'equal',
    });
    assert.deepEqual(odds.rows.map((row) => row.id), ['botch', 'award-0', 'award-1', 'award-2', 'award-3']);
    assert.equal(odds.rows[0].percent, 12.2);
  });

  it("buckets a progressive count by the steps granted under gathering's highest step only", () => {
    const draft = { ...FORAGING, evaluation: SMITHING.evaluation, awardMode: 'equal' };
    const odds = oddsFor(plan({ draft, mode: 'progressive' }), IDRIN, {
      difficulties: [1, 1, 2],
      awardMode: 'equal',
      awardStages: 'highest',
    });
    assert.deepEqual(odds.rows.map((row) => row.id), ['botch', 'award-0', 'award-1']);
  });

  it('enumerates an any-die face trigger jointly with the net', () => {
    // 2d6 at 5 or better, both needed: 4 of 36 pass; a six on either die forces a success, so
    // 11 of 36 show a six and (5, 5) passes without one, 12 of 36 in all.
    const pool = count({ die: 6, base: '2', threshold: '5', required: 2 });
    const trigger = {
      id: 'six',
      condition: { type: 'diceGroup', groupId: 0, aggregate: 'anyDie', operator: '==', value: 6 },
      outcome: 'success',
    };
    const draft = { thresholdMode: 'meet', evaluation: pool, checkBreakage: { triggers: [trigger] } };
    const odds = oddsFor(plan({ draft, actor: null }));
    assert.equal(odds.rows.find((row) => row.id === 'success').percent, 33.3);
    const without = oddsFor(plan({ draft: { ...draft, checkBreakage: { triggers: [] } }, actor: null }));
    assert.equal(without.rows.find((row) => row.id === 'success').percent, 11.1);
  });

  it('abstains from a face trigger a net distribution cannot follow', () => {
    const trigger = {
      id: 'high',
      condition: { type: 'diceGroup', groupId: 0, aggregate: 'highestDie', operator: '==', value: 10 },
      outcome: 'success',
    };
    const draft = { ...SMITHING, checkBreakage: { triggers: [trigger] } };
    const odds = oddsFor(plan({ draft }));
    assert.equal(odds.enumerable, false);
    assert.equal(odds.reason, ODDS_REASONS.countFaceTriggerNotEnumerable);
    assert.equal(odds.product, 'count');
  });

  it('charts past a face trigger that cannot change an outcome', () => {
    const inert = (id, effect) => ({
      id,
      condition: { type: 'diceGroup', groupId: 0, aggregate: 'highestDie', operator: '==', value: 10 },
      outcome: 'none',
      breakTools: false,
      tierStep: { mode: 'none' },
      ...effect,
    });
    const without = oddsFor(plan({ draft: SMITHING }));
    for (const trigger of [inert('tools', { breakTools: true }), inert('step', { tierStep: { mode: 'sideways' } })]) {
      const draft = { ...SMITHING, checkBreakage: { triggers: [trigger] } };
      const odds = oddsFor(plan({ draft }));
      assert.equal(odds.enumerable, true, `${trigger.id} moves no outcome, so the chart stands`);
      assert.deepEqual(rowsOf(odds), rowsOf(without));
    }
  });

  it('abstains when explosions leave too much mass unexpanded', () => {
    const draft = {
      ...SMITHING,
      evaluation: count({
        die: 10,
        base: '6',
        threshold: '8',
        required: 2,
        explode: { enabled: true, faces: { kind: 'from', value: 2 } },
      }),
    };
    const odds = oddsFor(plan({ draft, actor: null }));
    assert.equal(odds.reason, ODDS_REASONS.countResidualTooLarge);
  });

  it('refuses a pool above the dice Foundry rolls at once, as the runtime does', () => {
    const draft = { thresholdMode: 'meet', evaluation: count({ die: 6, base: '1000', threshold: '5', required: 2 }), checkBreakage: { triggers: [] } };
    const odds = oddsFor(plan({ draft, actor: null }));
    assert.equal(odds.enumerable, false);
    assert.equal(odds.reason, ODDS_REASONS.countPoolTooLarge);
  });

  it('mixes a separately rolled pool bonus in exactly, and refuses one it cannot enumerate', () => {
    const system = (expression) => ({
      modifiers: [{ id: 'knack', label: 'Knack', expression }],
      craftingCheck: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['knack'] },
    });
    const draft = {
      thresholdMode: 'meet',
      evaluation: count({ die: 6, base: '1', threshold: '5', required: 2 }),
      checkBreakage: { triggers: [] },
    };
    // 1 + 1d2 dice: two dice half the time (4 of 36 pass) and three the other half (7 of 27).
    const joint = oddsFor(plan({ draft, actor: null, system: system('1d2') }));
    assert.equal(joint.rows.find((row) => row.id === 'success').percent, 18.5);
    const refused = oddsFor(plan({ draft, actor: null, system: system('1d2x') }));
    assert.equal(refused.reason, ODDS_REASONS.preRollNotEnumerable);
  });

  it('keeps a free-text success-counting sum formula out of the count odds', () => {
    const draft = { rollFormula: '2d20cs<=10', dc: 1, thresholdMode: 'meet', checkBreakage: { triggers: [] } };
    const odds = oddsFor(plan({ draft, actor: null }));
    assert.equal(odds.reason, ODDS_REASONS.dieModifiers);
    assert.equal(odds.product, undefined, 'a sum check is never charted as a count');
  });
});

describe('the count readout', () => {
  it('marks every face the runner rolled, explosions included, and agrees with its net', async () => {
    // 8 10 1 3 9 2, the 10 explodes into a 10, which explodes into a 1: each explosion's die is
    // drawn straight after the die that rolled it.
    const { result, readout } = await rolled(plan({ draft: SMITHING }), [8, 10, 1, 3, 9, 2, 10, 1]);
    assert.equal(result.data.total, 2);
    assert.deepEqual(
      readout.count.dice.tiles.map((tile) => [tile.face, tile.marks.join(' '), tile.generated]),
      [
        [8, 'qualified', false],
        [10, 'qualified exploded', false],
        [10, 'qualified exploded', true],
        [1, 'cancelled', true],
        [1, 'cancelled', false],
        [3, '', false],
        [9, 'qualified', false],
        [2, '', false],
      ]
    );
    assert.equal(readout.count.dice.tiles.length, result.data.diceGroups[0].results.length);
    assert.equal(readout.count.dice.more, 0);
    assert.equal(tileLabel(readout.count.dice.tiles[1], (key) => key), '10, qualified and exploded');
    assert.deepEqual([readout.total, readout.totalValue], ['2', 2]);
    assert.deepEqual(readout.medallion, { value: '2', caption: sim('CaptionNet') });
    assert.equal(readout.breakdown, netLine(4, 2, 2));
    assert.equal(readout.targetLine, needs(2, '+0'), 'a zero margin is signed');
    assert.equal(readout.card.title, SUCCESS);
    assert.equal(readout.card.detail, PRODUCED);
    assert.equal(readout.hasFormula, true);
  });

  it('marks each face against the threshold the runner executed, a benefit having moved it', async () => {
    const draft = {
      thresholdMode: 'meet',
      evaluation: count(
        { die: 20, base: '2', threshold: '13', required: 1, modifierDestination: 'threshold' },
        'under'
      ),
      checkBreakage: { triggers: [] },
    };
    const system = {
      modifiers: [{ id: 'steady', label: 'Steady hands', expression: '1' }],
      craftingCheck: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['steady'] },
    };
    const { result, readout } = await rolled(plan({ draft, actor: IDRIN, system }), [14, 15]);
    assert.equal(result.data.target, 14, 'the +1 raises the roll-under threshold');
    assert.deepEqual(
      readout.count.dice.tiles.map((tile) => tile.marks.join(' ')),
      ['qualified', ''],
      'a 14 qualifies at or under the executed 14, not the authored 13'
    );
  });

  it('marks a face that both qualifies and cancels with both, contributing nothing', async () => {
    const draft = {
      thresholdMode: 'meet',
      evaluation: count({ die: 6, base: '2', threshold: '1', required: 1, cancel: WORST }),
      checkBreakage: { triggers: [] },
    };
    const { readout } = await rolled(plan({ draft, actor: null }), [1, 4]);
    assert.equal(tileLabel(readout.count.dice.tiles[0], (key) => key), '1, qualified and cancelled');
    assert.equal(readout.breakdown, netLine(2, 1, 1));
  });

  it('reports a botch with the true minus and says so on the band', async () => {
    const draft = {
      ...FORAGING,
      evaluation: count({
        die: 6,
        base: '3',
        threshold: '7',
        required: 1,
        cancel: { enabled: true, faces: { kind: 'from', value: 6 } },
      }),
      relativeOutcomes: [
        { id: 'failure', name: 'Failure', dc: -1, success: false },
        { id: 'success', name: 'Success', dc: 0, success: true },
      ],
    };
    const { readout } = await rolled(
      plan({ draft, activity: 'gathering', mode: 'routed', actor: null }),
      [2, 4, 6]
    );
    assert.deepEqual([readout.total, readout.totalValue], ['−3', -3]);
    assert.equal(readout.medallion.value, '−3', 'the true minus');
    assert.equal(readout.count.botch, true);
    assert.deepEqual(
      readout.count.dice.tiles.map((tile) => tile.marks.join(' ')),
      ['cancelled', 'cancelled', 'cancelled']
    );
    assert.equal(readout.card.detail, sim('NetBelowZero'));
    assert.equal(readout.card.title, BOTCH, 'named as the odds panel names it, not as its band');
    assert.equal(
      readout.targetLine,
      sim('NeedsBotch', { required: 1 }),
      "the record's count, not the Failure tier's 0 the net graded into"
    );
    assert.equal(readout.marginKind, 'botch');
  });

  it('keeps a rescued botch’s success copy, the net-below-zero fact still marked', async () => {
    const rescue = { id: 'r', condition: { type: 'rollTotal', operator: '<', value: 0 }, outcome: 'success' };
    const draft = { ...SMITHING, checkBreakage: { triggers: [rescue] } };
    const { readout } = await rolled(plan({ draft }), [1, 1, 1, 1, 1, 1]);
    assert.equal(readout.count.botch, true, 'the net is below zero');
    assert.equal(readout.card.tone, 'success');
    assert.equal(readout.card.title, SUCCESS);
    assert.equal(readout.card.detail, PRODUCED);
    assert.equal(readout.targetLine, needs(2, '−8'), 'the normal line, naming no botch');
    assert.equal(readout.marginKind, 'margin');
  });

  it('fails a zero pool with no tiles, no total and no Roll', async () => {
    const draft = {
      thresholdMode: 'meet',
      evaluation: count({ die: 10, base: '0', threshold: '8', required: 1, zeroPoolFails: true }),
      checkBreakage: { triggers: [] },
    };
    const { readout, constructed } = await rolled(plan({ draft, activity: 'salvage', actor: null }), []);
    assert.equal(constructed.length, 0, 'nothing was rolled');
    assert.equal(readout.count.zeroPool, true);
    assert.deepEqual(readout.count.dice, { tiles: [], more: 0 });
    assert.deepEqual(readout.medallion, { value: '0', caption: sim('CaptionNet') });
    assert.equal(readout.breakdown, sim('PoolZero'));
    assert.equal(readout.targetLine, needs(1, '−1'));
    assert.deepEqual(readout.note, {
      kind: 'zero-pool',
      text: sim('NoteZeroPool'),
    });
    assert.deepEqual([readout.card.tone, readout.card.title], ['danger', FAILURE]);
  });

  it('shows a progressive pool’s raw net and awards what is left above zero', async () => {
    const draft = { evaluation: count({ die: 6, base: '2', threshold: '7', required: 1, cancel: WORST }), checkBreakage: { triggers: [] } };
    const { readout } = await rolled(plan({ draft, mode: 'progressive', actor: null }), [1, 3]);
    assert.equal(readout.totalValue, -1);
    assert.equal(readout.card.title, sim('AwardValue', { value: 0 }), 'with no typed list');
    assert.equal(readout.targetLine, sim('ValueSpent'), 'a progressive check grades no count');
    assert.equal(
      readout.card.detail,
      sim('AwardDetail'),
      'a progressive net below zero keeps its award detail'
    );
  });

  it('tests each die of a counting progressive check by its comparison', async () => {
    const evaluation = count({ die: 6, base: '3', threshold: '5', required: 1 });
    const draft = (thresholdMode) => ({ evaluation, thresholdMode, checkBreakage: { triggers: [] } });
    const value = async (thresholdMode) =>
      (await rolled(plan({ draft: draft(thresholdMode), mode: 'progressive', actor: null }), [5, 5, 6]))
        .result.value;
    assert.deepEqual([await value('meet'), await value('exceed')], [3, 1]);
    const summed = plan({ draft: { rollFormula: '1d20', thresholdMode: 'exceed' }, mode: 'progressive' });
    assert.ok(!Object.hasOwn(summed.args, 'thresholdMode'), 'a summed progressive check has no comparison');
  });

  it('states that a dynamic required count was not previewed by running its macro', () => {
    const readout = buildReadoutModel(
      { plan: plan({ draft: { ...SMITHING, dcMode: 'dynamic' } }), result: null },
      keyed
    );
    assert.equal(readout.dynamicNote, 'dynamic-required');
  });
});
