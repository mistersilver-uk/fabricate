import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  buildInteractiveRollOptions,
  buildSinglePromptData,
  normalizeSituationalBonus,
  promptBulkCheckRoll,
  promptCheckRoll,
  translatePromptAnswer,
} from '../src/ui/svelte/apps/crafting/rollPrompt.js';
import { resolveCheckDecision } from '../src/systems/checkRollDecision.js';
import { rollPromptTarget } from '../src/ui/svelte/apps/crafting/rollPromptTarget.js';
import { normalizeCheckEvaluation } from '../src/systems/normalize/checkEvaluation.js';
import { installKeyedI18n, mentions, rendered } from './helpers/localizedCopy.js';
import { stubI18n, stubPromptSurface } from './helpers/rollPromptDialogStub.js';

const RP = 'FABRICATE.App.RollPrompt.';
const INSET = 'FABRICATE.Admin.Manager.Checks.Count.';
const rp = (name, data = null) => rendered(`${RP}${name}`, data);
const poolLine = (pool, comparison, threshold, die = 10) =>
  rendered('FABRICATE.Check.CountRoll.Pool', { pool, die, comparison, threshold });
const rule = (comparison, threshold) => rp('CountRule', { comparison, threshold });
const moved = (comparison, threshold, by, value = undefined) => {
  const base =
    value === undefined ? rule(comparison, threshold) : characterRule(comparison, threshold, value);
  return rp('CountRuleMoved', { rule: base, moved: by });
};
const characterRule = (comparison, threshold, value) =>
  rp('CountRuleCharacter', { comparison, threshold, value });
const clause = (name, faces) => rendered(`${INSET}${name}`, { faces });
const orAbove = (face) => `${face} ${rendered(`${INSET}OrAbove`)}`;
const orUnder = (face) => `${face} ${rendered(`${INSET}OrUnder`)}`;
const targetChip = (target, comparison, pending = '') => {
  const base = rp('TargetValue', { target });
  const named = pending ? rp('TargetPending', { target: base, formula: pending }) : base;
  return `${named} · ${rp(comparison)}`;
};
const source = (...parts) => parts.join(' · ');
const MODIFIERS = (value) => rp('TargetModifiers', { value });
const SMITH = '@skills.smith.level';
const smithBasis = (...extra) =>
  source(rp('TargetValueOf', { actor: '', source: SMITH, value: 12 }), ...extra);

let restoreI18n;
before(() => {
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => restoreI18n());

const choice = {
  modifiers: [{ id: 'a', label: 'A', display: '+1' }, { id: 'b', label: 'B', display: '+1d4' }],
  maxPicks: 2,
  defaultSelectedIds: ['a', 'b'],
};

async function open(args, answer) {
  const surface = stubPromptSurface(() => answer);
  try {
    return { view: null, result: await promptCheckRoll(args), ...surface, surface };
  } finally {
    surface.restore();
  }
}

describe('roll prompt adapter', () => {
  it('builds the automated-caller bag with a strict interactive flag and no stray keys', () => {
    for (const interactive of [false, undefined, 'true']) {
      assert.equal(buildInteractiveRollOptions({ interactive }).interactive, false);
    }
    const options = buildInteractiveRollOptions({
      interactive: true, actor: { name: 'Brenna' }, activity: 'Crafting', name: 'Iron', dc: 12, img: 'icons/iron.webp',
    });
    assert.equal(options.interactive, true);
    assert.equal(options.img, 'icons/iron.webp');
    assert.deepEqual(Object.keys(options).sort(), [
      'activity', 'dc', 'flavor', 'img', 'interactive', 'name', 'prompt', 'rollMode', 'speaker',
    ]);
  });

  it('names only a summed roll-over fixed DC in the options flavor; a Target waits for its benefits', () => {
    const flavor = (evaluation, dc = 14) => buildInteractiveRollOptions(
      { interactive: true, actor: null, name: 'Rope', activity: 'Crafting', dc, evaluation },
      () => null
    ).flavor;
    const skill = { product: 'sum', direction: 'over', target: { source: 'attribute', expression: '@skill' } };
    const names = (text) => [text.startsWith('Rope'), /\b14\b/.test(text)];
    assert.deepEqual(names(flavor(undefined)), [true, true], 'roll-over names its DC');
    for (const evaluation of [
      { product: 'sum', direction: 'under', target: { source: 'fixed' } },
      skill,
      { ...skill, direction: 'under' },
      { product: 'count', direction: 'under' },
    ]) {
      assert.deepEqual(names(flavor(evaluation)), [true, false], JSON.stringify(evaluation));
    }
    assert.ok(/^Rope\D*$/.test(flavor(undefined, null)), 'an unresolved DC names no number');
  });

  it('builds localized activity and actor-subject labels without inventing a missing subject', () => {
    const named = buildSinglePromptData({ activity: 'Crafting', actorName: 'Brenna', name: 'Iron', dc: 12, thresholdMode: 'exceed' });
    assert.equal(named.title, rp('CheckTitle', { activity: 'Crafting' }));
    assert.equal(named.subtitle, rp('ActorSubject', { actor: 'Brenna', subject: 'Iron' }));
    assert.equal(named.comparison, 'exceed');
    assert.equal(buildSinglePromptData({ activity: 'Salvage', actorName: 'Brenna' }).subtitle, 'Brenna');
    assert.equal(buildSinglePromptData({ thresholdMode: 'exceed', comparison: null }).comparison, null);
    assert.equal(buildSinglePromptData({ thresholdMode: 'exceed', comparison: 'meet' }).comparison, 'meet');
  });

  it('inserts user-authored names literally, never as replacement patterns', () => {
    const data = buildSinglePromptData({ activity: "$'Forge", actorName: 'A$&B', name: '$1 Blade' });
    assert.equal(data.title, rp('CheckTitle', { activity: "$'Forge" }));
    assert.equal(data.subtitle, rp('ActorSubject', { actor: 'A$&B', subject: '$1 Blade' }));
  });

  it('binds the actor name while preserving the runner prompt payload', async () => {
    let captured;
    const options = buildInteractiveRollOptions({ actor: { name: 'Brenna' }, activity: 'Crafting' }, async (payload) => {
      captured = payload;
      return { confirmed: true };
    });
    assert.deepEqual(await options.prompt({ resolvedFormula: '1d20 + 2', thresholdMode: 'exceed' }), { confirmed: true });
    assert.deepEqual(captured, { resolvedFormula: '1d20 + 2', thresholdMode: 'exceed', actorName: 'Brenna' });
  });

  it('offers Advantage only for a strictly true allowAdvantage', async () => {
    for (const allowAdvantage of [undefined, null, 'true', 1]) {
      const { view } = await open({ activity: 'Crafting', allowAdvantage }, null);
      assert.equal(view.allowAdvantage, false, `${String(allowAdvantage)} is not true`);
    }
    const { view } = await open({ activity: 'Crafting', allowAdvantage: true }, null);
    assert.equal(view.allowAdvantage, true);
  });

  it('offers exactly the four legacy roll-mode tokens under Fabricate labels', async () => {
    const previousConfig = globalThis.CONFIG;
    globalThis.CONFIG = { get Dice() { throw new Error('CONFIG.Dice must not be read'); } };
    try {
      const { view } = await open({ activity: 'Crafting' }, null);
      assert.deepEqual(view.rollModes.map((mode) => mode.value), ['publicroll', 'gmroll', 'blindroll', 'selfroll']);
      assert.deepEqual(
        view.rollModes.map((mode) => mode.label),
        [rp('RollModePublic'), rp('RollModePrivate'), rp('RollModeBlind'), rp('RollModeSelf')]
      );
    } finally {
      globalThis.CONFIG = previousConfig;
    }
  });

  it('carries the client default roll mode into the view and the automated bag', async () => {
    for (const [setting, expected] of [[undefined, 'publicroll'], ['unknown', 'publicroll'], ['blindroll', 'blindroll']]) {
      const restore = stubI18n({}, { rollMode: setting });
      try {
        assert.equal(buildInteractiveRollOptions({ activity: 'Crafting' }).rollMode, expected);
        const { view, result } = await open({ activity: 'Crafting' }, { confirmed: true, rollMode: 'unknown' });
        assert.equal(view.defaultRollMode, expected);
        assert.equal(result.rollMode, expected, 'an unsupported submitted mode falls back to the default');
      } finally {
        restore();
      }
    }
  });

  it('normalizes the situational bonus', () => {
    for (const [raw, expected] of [['', null], [null, null], ['   ', null], ['2', '2'], ['  +2  ', '2'], ['-1', '-1'], ['1d4 + 1', '1d4 + 1'], ['++2', '+2']]) {
      assert.equal(normalizeSituationalBonus(raw), expected, JSON.stringify(raw));
    }
  });

  it('re-imposes the pick cap on an over-large submitted selection', async () => {
    const { result } = await open({ modifierChoice: choice }, { confirmed: true, chosenModifierIds: ['b', 'a', 'x'] });
    assert.deepEqual(result.chosenModifierIds, ['b', 'a']);
    assert.equal(result.chosenModifierId, 'b');
  });

  it('preserves an explicit empty selection and the headless defaults', async () => {
    const { result } = await open({ modifierChoice: choice }, { confirmed: true, chosenModifierIds: [] });
    assert.deepEqual(result.chosenModifierIds, []);
    assert.ok(!Object.hasOwn(result, 'chosenModifierId'));
    const defaulted = await open({ modifierChoice: choice }, { confirmed: true });
    assert.deepEqual(defaulted.result.chosenModifierIds, ['a', 'b']);
    const headless = await promptCheckRoll({ modifierChoice: choice });
    assert.deepEqual(headless, { confirmed: true, chosenModifierIds: ['a', 'b'], chosenModifierId: 'a' });
    assert.deepEqual(await promptCheckRoll(), { confirmed: true });
  });

  it('maps every non-confirmation and a failed open to the unchanged false shape', async () => {
    for (const answer of [undefined, null, false, {}, { confirmed: 'yes' }]) {
      assert.deepEqual((await open({}, answer)).result, { confirmed: false }, JSON.stringify(answer));
    }
    const previousError = console.error;
    console.error = () => {};
    const surface = stubPromptSurface(() => {
      throw new Error('host refused');
    });
    try {
      assert.deepEqual(await promptCheckRoll({ activity: 'Crafting' }), { confirmed: false });
    } finally {
      surface.restore();
      console.error = previousError;
    }
  });

  it('hands the prompt the pre-modifier target and a summed check direction', async () => {
    const received = async (evaluation, dc = 15) => {
      let input;
      await resolveCheckDecision({
        authoredFormula: '1d20', actor: null, deferred: false, Roll: null,
        evaluation: normalizeCheckEvaluation(evaluation),
        resolvedCheck: { formula: '1d20', selected: [] },
        displayFormula: (formula) => ({ display: formula }),
        options: { interactive: true, dc, prompt: async (payload) => { input = payload; return null; } },
      });
      return { target: input.target, direction: input.direction, dc: input.dc };
    };
    assert.deepEqual(await received({ direction: 'under' }), { target: 15, direction: 'under', dc: 15 });
    assert.deepEqual(await received({}), { target: 15, direction: 'over', dc: 15 });
    assert.deepEqual(await received({ product: 'count', direction: 'under' }, null), {
      target: null, direction: 'under', dc: null,
    }, 'a count prompt names its per-die direction and no target');
  });

  it('hands a count prompt its pre-modifier pool, threshold and required count', async () => {
    const received = async (evaluation, { required = 3, countPolicy, thresholdMode } = {}) => {
      let input;
      await resolveCheckDecision({
        authoredFormula: '', actor: null, deferred: false, Roll: null,
        evaluation: normalizeCheckEvaluation({ product: 'count', ...evaluation }),
        resolvedCheck: { formula: '', selected: [] },
        displayFormula: () => null,
        countPolicy,
        options: {
          interactive: true, dc: null, required, thresholdMode,
          prompt: async (payload) => { input = payload; return null; },
        },
      });
      return input;
    };
    const policy = {
      dice: 4, die: 6, threshold: 5, comparison: 'exceed', direction: 'under', resolved: { base: 4.9, threshold: 5 },
    };
    const input = await received(
      { direction: 'under', pool: { modifierDestination: 'threshold' } },
      { countPolicy: policy, thresholdMode: 'exceed' }
    );
    const { product, direction, comparison, pool, threshold, die, required, modifierDestination } = input;
    assert.deepEqual(
      { product, direction, comparison, pool, threshold, die, required, modifierDestination },
      {
        product: 'count', direction: 'under', comparison: 'exceed', pool: 4.9, threshold: 5, die: 6,
        required: 3, modifierDestination: 'threshold',
      },
      'the resolved base unfloored, so the prompt floors it once after every benefit'
    );
    // The count rule offers by default, whatever the retained formula.
    assert.deepEqual([input.dc, input.target, input.formula, input.allowAdvantage], [null, null, '', true]);
    assert.equal(input.thresholdMode, 'exceed');
    const bare = await received({}, { required: null });
    assert.deepEqual(
      [bare.direction, bare.pool, bare.threshold, bare.die, bare.required, bare.modifierDestination],
      ['over', null, null, null, null, 'pool'],
      'no policy and a progressive check name no pool or required count'
    );
    const summed = await received({ product: 'sum' });
    assert.ok(!Object.hasOwn(summed, 'product') && !Object.hasOwn(summed, 'pool'), 'sum adds no count field');
  });

  it('shows a count prompt its pool line and successes chip, never a formula or DC', async () => {
    const count = (fields) => open({
      product: 'count', pool: 6, die: 10, threshold: 8, required: 2, comparison: 'meet',
      modifierDestination: 'pool', dc: 12, target: 12, formula: '1d20', displayFormula: '1d20', ...fields,
    }, null);
    const { view } = await count({ direction: 'over' });
    assert.equal(view.formula, poolLine(6, '≥', 8));
    const needed = rp('CountNeeded', { count: 2 });
    assert.deepEqual(
      [view.dc, view.dcText, view.neededText, view.chipText],
      [null, '', needed, needed]
    );
    assert.deepEqual(view.count, {
      pool: 6, die: 10, threshold: 8, thresholdAnchor: null, thresholdSource: null, explode: null, cancel: null,
      zeroPoolFails: true, required: 2, destination: 'pool',
    });
    assert.equal(view.labels.formulaNote, rule('≥', 8));
    assert.equal(view.labels.eachAdds, rp('EachAddsDice'));
    assert.equal(view.labels.bonusHelp, rp('BonusHelpDice'));
    const signs = [];
    for (const direction of ['over', 'under']) {
      for (const comparison of ['meet', 'exceed']) {
        signs.push((await count({ direction, comparison, threshold: 7.456 })).view.formula);
      }
    }
    assert.deepEqual(
      signs,
      ['≥', '>', '≤', '<'].map((comparison) => poolLine(6, comparison, 7.46))
    );
    const under = (await count({ direction: 'under', modifierDestination: 'threshold', required: 1 })).view;
    assert.equal(under.direction, 'under');
    assert.equal(under.neededText, rp('CountNeededOne'));
    assert.equal(under.labels.eachAdds, rp('EachMovesThreshold'));
    assert.equal(under.labels.bonusHelp, rp('BonusHelpThreshold'));
    assert.equal((await count({ required: 0 })).view.neededText, rp('CountNeeded', { count: 0 }));
    const progressive = (await count({ required: null })).view;
    assert.deepEqual([progressive.count.required, progressive.neededText], [null, '']);
    assert.equal((await count({ comparison: undefined, thresholdMode: 'exceed' })).view.comparison, 'exceed');
  });

  it('states a count prompt\'s qualifying rule with its actual faces', async () => {
    const note = async (fields) => (await open({
      product: 'count', pool: 6, die: 10, threshold: 8, thresholdAnchor: 8, thresholdSource: 'fixed', required: 2,
      comparison: 'meet', direction: 'over', formula: '1d20 + 4', displayFormula: '1d20 + 4', dc: 15, ...fields,
    }, null)).view.labels.formulaNote;
    const best = { kind: 'best', face: 10, once: false };
    const worst = { kind: 'worst', face: 1 };
    assert.equal(
      await note({ explode: best, cancel: worst }),
      `${rule('≥', 8)} · ${clause('InsetExplodes', '10')} · ${clause('InsetCancels', '1')}`,
      'naming the faces rather than best and worst'
    );
    assert.equal(
      await note({
        pool: 2, die: 20, threshold: 14, thresholdAnchor: 14, direction: 'under', thresholdSource: 'character',
      }),
      characterRule('≤', 14, 14),
      'the threshold and the character value it was read from, never the expression'
    );
    assert.equal(
      await note({ comparison: 'exceed', explode: { ...best, once: true } }),
      `${rule('>', 8)} · ${clause('InsetExplodesOnce', '10')}`
    );
    assert.equal(
      await note({ explode: { kind: 'from', face: 9 }, cancel: { kind: 'from', face: 2 } }),
      [
        rule('≥', 8),
        clause('InsetExplodes', orAbove(9)),
        clause('InsetCancels', orUnder(2)),
      ].join(' · '),
      'an authored from-face, never the default best or worst face'
    );
    assert.equal(
      await note({
        die: 20, direction: 'under', explode: { kind: 'from', face: 2, once: true }, cancel: { kind: 'from', face: 19 },
      }),
      [
        rule('≤', 8),
        clause('InsetExplodesOnce', orUnder(2)),
        clause('InsetCancels', orAbove(19)),
      ].join(' · ')
    );
    assert.equal(
      await note({ threshold: 6.5, thresholdAnchor: 8 }),
      moved('≥', 6.5, '+1.5'),
      'a Tool benefit settled before the prompt moved the fixed threshold'
    );
    assert.equal(await note({ pool: null, threshold: null, die: null, explode: best }), undefined,
      'a hidden or redacted pool states no rule');
    const { view } = await open({
      product: 'count', pool: 6, die: 10, threshold: 8, thresholdAnchor: 8, thresholdSource: 'character',
      required: 2, direction: 'over', explode: best, cancel: worst, formula: '1d20 + 4', displayFormula: '1d20 + 4',
      dc: 15,
    }, null);
    const shown = JSON.stringify([view.formula, view.labels.formulaNote, view.neededText, view.dcText]);
    const leaks = ['1d20', '15', '@'].some((text) => shown.includes(text));
    assert.ok(!leaks && !mentions(shown, `${RP}DcValue`),
      'never the retained roll formula, a DC, an expression or a path');
  });

  it('hands the prompt the threshold source, anchor and actual faces, never an expression', async () => {
    const received = async (pool, countPolicy, toolContributions) => {
      let input;
      await resolveCheckDecision({
        authoredFormula: '', actor: null, deferred: false, Roll: null,
        evaluation: normalizeCheckEvaluation({ product: 'count', pool }),
        resolvedCheck: { formula: '', selected: [] },
        displayFormula: () => null,
        countPolicy,
        options: {
          interactive: true, dc: null, required: 2, toolContributions,
          prompt: async (payload) => { input = payload; return null; },
        },
      });
      return input;
    };
    const policy = {
      dice: 6, die: 10, threshold: 14, comparison: 'meet', direction: 'over', resolved: { base: 6, threshold: 14 },
      explode: { kind: 'best', value: null, once: false }, cancel: { kind: 'from', value: 2 },
    };
    const fields = (input) => [
      input.thresholdSource, input.thresholdAnchor, input.explode, input.cancel, input.zeroPoolFails,
    ];
    const character = await received({ threshold: ' @abilities.int.mod + 11 ', zeroPoolFails: false }, policy);
    assert.deepEqual(fields(character), [
      'character', 14, { kind: 'best', face: 10, once: false }, { kind: 'from', face: 2 }, false,
    ]);
    assert.ok(!JSON.stringify(character).includes('@'), 'no expression or path reaches the prompt');
    const fixed = await received({ threshold: '8' }, { ...policy, explode: null, cancel: null });
    assert.deepEqual(fields(fixed), ['fixed', 14, null, null, true], 'a plain number is a fixed threshold');
    const under = await received(
      { threshold: '8' },
      { ...policy, direction: 'under', explode: { kind: 'best', value: null, once: true }, cancel: { kind: 'worst', value: null } }
    );
    assert.deepEqual([under.explode, under.cancel], [{ kind: 'best', face: 1, once: true }, { kind: 'worst', face: 10 }],
      'the faces a roll-under pool explodes and cancels on');
    assert.deepEqual(fields(await received({ threshold: '@abilities.int.mod' }, null)), [null, null, null, null, null],
      'no resolved pool, no source, anchor or rules');
  });

  it('settles the Tool benefits rolled before the prompt onto its pool or threshold', async () => {
    let input;
    const received = async (modifierDestination, direction = 'over') => {
      await resolveCheckDecision({
        authoredFormula: '', actor: null, deferred: false, Roll: null,
        evaluation: normalizeCheckEvaluation({ product: 'count', direction, pool: { modifierDestination } }),
        resolvedCheck: { formula: '', selected: [] },
        displayFormula: () => null,
        countPolicy: { dice: 2, die: 6, threshold: 5, comparison: 'meet', direction, resolved: { base: 2.5, threshold: 5 } },
        options: {
          interactive: true, dc: null, required: 1,
          toolContributions: [
            { source: 'tool', label: 'Hammer', form: 'scalar', value: 1.5, preRoll: { expression: '1d2', total: 1.5 } },
            { source: 'tool', label: 'Rasp', form: 'expression', expression: '1d4' },
          ],
          prompt: async (payload) => { input = payload; return null; },
        },
      });
      return [input.pool, input.threshold, input.thresholdAnchor];
    };
    assert.deepEqual(await received('pool'), [4, 5, 5], 'the pool grows by the settled Tool benefit');
    assert.deepEqual(await received('threshold'), [2.5, 3.5, 5], 'an over threshold falls by it');
    assert.deepEqual(await received('threshold', 'under'), [2.5, 6.5, 5], 'an under threshold rises by it');
  });

  it('settles a count prompt\'s picks and typed bonus onto its line without rolling', async () => {
    const picks = {
      modifiers: [
        { id: 'a', label: 'Steady', value: 1, display: '+1' },
        { id: 'b', label: 'Luck', value: null, display: '+1d4' },
        { id: 'c', label: 'Half', value: 0.5, display: '+0.5' },
      ],
      maxPicks: 3,
      defaultSelectedIds: ['a'],
    };
    const promptFor = async (fields) => (await open({
      product: 'count', pool: 6, die: 10, threshold: 8, thresholdAnchor: 8, thresholdSource: 'fixed', required: 2,
      comparison: 'meet', direction: 'over', modifierDestination: 'pool', modifierChoice: picks, ...fields,
    }, null)).view;
    const line = (view, ids, bonus) => {
      const settled = rollPromptTarget(view, ids, bonus);
      return [settled.formula, settled.note, settled.zeroPool];
    };
    const pool = await promptFor({});
    assert.equal(pool.formula, poolLine(7, '≥', 8), 'it opens settled on the default pick');
    const pending = (dice, formula) =>
      rp('CountPendingDice', { pool: dice, die: 10, formula, comparison: '≥', threshold: 8 });
    assert.deepEqual(line(pool, ['a'], '2'), [poolLine(9, '≥', 8), rule('≥', 8), '']);
    assert.deepEqual(line(pool, ['a', 'b'], ''), [pending(7, '1d4'), rule('≥', 8), ''],
      'a rolled pick is named as pending dice, never averaged in');
    assert.deepEqual(line(pool, [], '1d6'), [pending(6, '1d6'), rule('≥', 8), '']);
    const fractional = { ...pool, count: { ...pool.count, pool: 2.5 } };
    assert.equal(line(fractional, ['c'], '')[0], poolLine(3, '≥', 8),
      'the pool floors once, after every benefit');

    const threshold = await promptFor({ modifierDestination: 'threshold' });
    assert.equal(threshold.labels.formulaNote, moved('≥', 7, '+1'),
      'a +1 benefit reads moved +1, signed by the benefit, never by the arithmetic');
    assert.deepEqual(line(threshold, ['a'], '+2'), [
      poolLine(6, '≥', 5),
      moved('≥', 5, '+3'),
      '',
    ]);
    const pendingThreshold = rp('CountPendingThreshold', {
      pool: 6, die: 10, formula: '1d4', comparison: '≥', threshold: 8,
    });
    assert.deepEqual(line(threshold, [], '1d4'), [pendingThreshold, rule('≥', 8), '']);
    const under = await promptFor({
      direction: 'under', modifierDestination: 'threshold', thresholdSource: 'character', thresholdAnchor: 8,
    });
    assert.deepEqual(line(under, ['a'], '-3'), [
      poolLine(6, '≤', 6), moved('≤', 6, '−2', 8), '',
    ]);
    assert.equal(line(under, ['a'], '')[1], moved('≤', 9, '+1', 8),
      'a +1 benefit reads moved +1 under too');

    const zero = await promptFor({ pool: 1, die: 6, modifierChoice: null });
    const notice = rp('CountZeroPool');
    assert.deepEqual(line(zero, [], '-1'), [poolLine(0, '≥', 8, 6), rule('≥', 8), notice]);
    assert.deepEqual(line(zero, [], '-1.5'), [poolLine(0, '≥', 8, 6), rule('≥', 8), notice]);
    assert.equal(line(zero, [], '')[2], '', 'no notice while the pool holds a die');
    const sturdy = { ...zero, count: { ...zero.count, zeroPoolFails: false } };
    assert.equal(line(sturdy, [], '-3')[0], poolLine(1, '≥', 8, 6),
      'a pool that does not fail at zero still rolls one die');
    assert.equal(line({ ...zero, count: { ...zero.count, pool: 0 } }, [], '1d4')[2], '',
      'pending dice may lift a pool above zero, so no automatic failure is claimed');
    assert.equal(line({ ...zero, count: { ...zero.count, pool: 0, destination: 'threshold' } }, [], '1d4')[2], notice,
      'a rolled bonus that moves the threshold cannot add dice, so the zero pool still fails');
  });

  it('names a summed roll-under target to stay under, and leaves roll-over copy unchanged', async () => {
    const under = (thresholdMode) => open({ dc: 15, target: 15, direction: 'under', thresholdMode }, null);
    const meet = (await under('meet')).view;
    assert.equal(meet.direction, 'under');
    assert.equal(`${meet.dcText} · ${meet.labels.meet}`, targetChip(15, 'StayAtOrUnder'));
    assert.equal(
      `${meet.dcText} · ${(await under('exceed')).view.labels.exceed}`,
      targetChip(15, 'StayUnder')
    );
    const overChip = (await open({ dc: 12, thresholdMode: 'exceed' }, null)).view.chipText;
    assert.deepEqual(
      [meet.chipText, (await under('exceed')).view.chipText, overChip],
      [
        targetChip(15, 'StayAtOrUnder'),
        targetChip(15, 'StayUnder'),
        `${rp('DcValue', { dc: 12 })} · ${rp('Beat')}`,
      ],
      'the one target chip reads the number and its comparison'
    );
    assert.equal((await open({ name: 'Vein' }, null)).view.chipText, '', 'no number, no chip');
    assert.equal(meet.labels.eachAdds, rp('EachRaises'));
    assert.equal(meet.labels.formulaNote, rp('ComparedAsRolled'));
    assert.equal(meet.labels.bonusHelp, rp('BonusHelpUnder'));
    for (const args of [{ dc: 12 }, { dc: 12, target: 12, direction: 'over' }]) {
      const { view } = await open(args, null);
      assert.equal(view.direction, 'over');
      assert.deepEqual(
        [view.dcText, view.labels.meet, view.labels.exceed, view.labels.eachAdds, view.labels.bonusHelp],
        [rp('DcValue', { dc: 12 }), rp('MeetOrBeat'), rp('Beat'), rp('EachAdds'), rp('BonusHelp')],
        'a roll-over prompt keeps its DC copy byte for byte'
      );
      assert.equal(view.labels.formulaNote, undefined, 'a roll-over formula carries no note');
    }
  });

  it('names a count row\'s required successes in a bulk batch', async () => {
    const surface = stubPromptSurface(() => null);
    try {
      await promptBulkCheckRoll({ subjects: [
        { name: 'Ore', need: { kind: 'successes', count: 3 } },
        { name: 'Scrap', need: { kind: 'dc', dc: 12 } },
      ] });
      assert.deepEqual(surface.view.subjects.map((row) => row.needText), [
        rp('CountNeed', { count: 3 }),
        rp('DcValue', { dc: 12 }),
      ]);
    } finally {
      surface.restore();
    }
  });

  it('gives an all-count batch with one destination that count\'s help, and a mix the summed help', async () => {
    const help = async (subjects) => {
      const surface = stubPromptSurface(() => null);
      try {
        await promptBulkCheckRoll({ subjects });
        return surface.view.labels.bonusHelp;
      } finally {
        surface.restore();
      }
    };
    const row = (destination, kind = 'successes') => ({ name: 'Ore', need: { kind, count: 2, destination } });
    assert.equal(await help([row('pool'), row('pool')]), rp('BonusHelpDice'));
    assert.equal(await help([row('threshold'), row('threshold')]), rp('BonusHelpThreshold'));
    const summed = rp('BonusHelp');
    assert.equal(await help([row('pool'), row('threshold')]), summed, 'two destinations have no one answer');
    assert.equal(await help([row('pool'), { name: 'Scrap', need: { kind: 'dc', dc: 12 } }]), summed);
    assert.equal(await help([row(undefined)]), summed, 'a row naming no destination keeps the summed help');
    assert.equal(await help([row('pool'), row('pool', 'dc')]), summed, 'only count rows answer by destination');
  });

  it('reads the target before the legacy dc, and names no direction without a number', () => {
    assert.equal(buildSinglePromptData({ dc: 12, target: 9, direction: 'under' }).dc, 9);
    assert.equal(buildSinglePromptData({ dc: 12 }).dc, 12);
    const blank = buildSinglePromptData({ dc: null, direction: 'under' });
    assert.deepEqual([blank.dc, blank.direction], [null, 'over']);
  });

  it('hands a roll-under prompt its target basis and the Tool bonus, and nothing to any other', async () => {
    const basis = { expression: '@skills.smith.level', value: 12, adjustment: null };
    const received = async (evaluation) => {
      let input;
      await resolveCheckDecision({
        authoredFormula: '1d20', actor: null, deferred: false, Roll: null,
        evaluation: normalizeCheckEvaluation(evaluation),
        resolvedCheck: { formula: '1d20', selected: [] },
        displayFormula: (formula) => ({ display: formula }),
        options: {
          interactive: true, dc: 12, targetBasis: basis,
          toolContributions: [{ value: 2 }, { value: -1 }, null, { value: Number.NaN }],
          prompt: async (payload) => { input = payload; return null; },
        },
      });
      return [input.targetBasis, input.toolBonus];
    };
    assert.deepEqual(await received({ direction: 'under' }), [basis, 1]);
    for (const evaluation of [{}, { product: 'count', direction: 'under' }]) {
      assert.deepEqual(await received(evaluation), [undefined, undefined], JSON.stringify(evaluation));
    }
    const options = buildInteractiveRollOptions({ interactive: true, dc: 10, targetBasis: basis }, () => null);
    assert.equal(options.targetBasis, basis);
    assert.equal(Object.hasOwn(buildInteractiveRollOptions({ interactive: true, dc: 10 }), 'targetBasis'), false);
  });

  it('names a roll-under target after its flat modifiers and Tool bonus, and explains it', async () => {
    const target = async (args, selectedIds = []) => {
      const { view } = await open({ dc: 10, target: 10, direction: 'under', ...args }, null);
      return rollPromptTarget(view, selectedIds);
    };
    const hardWork = { expression: '@skills.smith.level', value: 12, adjustment: { kind: 'add', value: -2, label: 'Hard Work' } };
    const hardWorkPart = rp('TargetAdjustment', { label: 'Hard Work', value: '−2' });
    assert.deepEqual(await target({ targetBasis: hardWork, selectedModifiers: [{ label: 'Steady hands', value: 1 }] }), {
      chipText: targetChip(11, 'StayAtOrUnder'),
      source: smithBasis(hardWorkPart, MODIFIERS('+1')),
    }, 'with the true minus sign');
    assert.deepEqual(await target({ targetBasis: hardWork, thresholdMode: 'exceed' }), {
      chipText: targetChip(10, 'StayUnder'),
      source: smithBasis(hardWorkPart),
    }, 'a character-value target explains itself with no modifier applied');
    const halved = { ...hardWork, adjustment: { kind: 'multiply', value: 0.5, label: '' } };
    assert.equal(
      (await target({ targetBasis: halved, dc: 6, target: 6 })).source,
      smithBasis(rp('TargetDifficulty', { value: '×½' }))
    );
    const floored = { expression: '@skills.lore.level', value: 9, adjustment: { kind: 'multiply', value: 0.5, label: '' } };
    assert.deepEqual(await target({ targetBasis: floored, dc: 4, target: 4 }), {
      chipText: targetChip(4, 'StayAtOrUnder'),
      source: source(
        rp('TargetValueOf', { actor: '', source: '@skills.lore.level', value: 9 }),
        rp('TargetDifficulty', { value: '×½' })
      ),
    }, 'the line names the value and multiplier before the floor; the chip names the floored target');
    const bare = { expression: '@skills.smith.level', value: 12, adjustment: null };
    assert.deepEqual(await target({ targetBasis: bare, dc: 12, target: 12 }), {
      chipText: targetChip(12, 'StayAtOrUnder'), source: smithBasis(),
    }, 'an unadjusted character value still names itself, with no difficulty part');
    assert.deepEqual(await target({ dc: 15, target: 15, toolBonus: 2, selectedModifiers: [{ value: 1 }, { value: -4 }] }), {
      chipText: targetChip(14, 'StayAtOrUnder'),
      source: source(
        rp('TargetBase', { value: 15 }),
        rp('TargetTools', { value: '+2' }),
        MODIFIERS('−3')
      ),
    }, 'a fixed target names its base once something raised it');
    assert.deepEqual(await target({ dc: 15, target: 15, selectedModifiers: [{ label: 'Die', display: '+1d4', value: null }] }), {
      chipText: targetChip(15, 'StayAtOrUnder', '1d4'), source: '',
    }, 'a rolled modifier is named as pending, never averaged in, and shows no line');
    const typed = await open(
      { dc: 15, target: 15, direction: 'under', selectedModifiers: [{ value: 1 }] },
      null
    );
    assert.deepEqual(rollPromptTarget(typed.view, [], '+3'), {
      chipText: targetChip(19, 'StayAtOrUnder'),
      source: source(
        rp('TargetBase', { value: 15 }),
        MODIFIERS('+1'),
        rp('TargetSituational', { value: '+3' })
      ),
    }, 'a typed bonus is named situational, apart from the flat modifiers');
    const choicePlan = { options: [{ id: 'a', value: 1 }, { id: 'b', value: null }, { id: 'c', value: 3 }] };
    const { view } = await open({ dc: 10, target: 10, direction: 'under', targetBasis: hardWork }, null);
    const live = (ids) => rollPromptTarget({ ...view, choicePlan }, ids).chipText;
    assert.deepEqual([live(['a']), live(['c']), live(['b']), live(['a', 'c'])], [
      ...[11, 13, 10, 14].map((target) => targetChip(target, 'StayAtOrUnder')),
    ], 'the picked choices, not the offered ones, raise the target');
  });

  it('names only a typed bonus the dice engine accepts as pending', async () => {
    const { view } = await open({ dc: 12, target: 12, direction: 'under' }, null);
    const original = globalThis.Roll;
    globalThis.Roll = { validate: (formula) => /^\d*d\d+$/.test(formula) };
    try {
      assert.equal(rollPromptTarget(view, [], 'abc').chipText, targetChip(12, 'StayAtOrUnder'));
      assert.equal(
        rollPromptTarget(view, [], '1d4').chipText,
        targetChip(12, 'StayAtOrUnder', '1d4')
      );
    } finally {
      if (original === undefined) delete globalThis.Roll;
      else globalThis.Roll = original;
    }
  });

  it('keeps the roll-over chip text and gives it no explanation', async () => {
    const { view } = await open({ dc: 12, target: 12, direction: 'over', toolBonus: 2, selectedModifiers: [{ value: 1 }] }, null);
    assert.deepEqual(rollPromptTarget(view, []), {
      chipText: `${rp('DcValue', { dc: 12 })} · ${rp('MeetOrBeat')}`,
      source: '',
    });
    assert.equal(Object.hasOwn(view, 'targetBasis'), false);
  });

  it('formats the pick cap and the DC before the component sees them', async () => {
    const { view } = await open({ modifierChoice: choice, dc: 12 }, null);
    assert.equal(view.labels.pickUpTo, rp('PickUpTo', { count: 2 }));
    assert.equal(view.dcText, rp('DcValue', { dc: 12 }));
    assert.equal((await open({}, null)).view.dcText, '', 'no DC, no DC copy');
  });

  it('opens the modal whenever the page has a body, rather than confirming headlessly', async () => {
    const previousDocument = globalThis.document;
    const previousError = console.error;
    const errors = [];
    console.error = (...args) => errors.push(...args.filter((arg) => arg instanceof Error));
    globalThis.document = { body: {} };
    try {
      // Node cannot load the `.svelte` module, so the attempted open fails and reads as a dismissal.
      assert.deepEqual(await promptCheckRoll({ activity: 'Crafting' }), { confirmed: false });
      assert.deepEqual(errors.map(({ code }) => code), ['ERR_UNKNOWN_FILE_EXTENSION'], 'the open tried the component');
    } finally {
      globalThis.document = previousDocument;
      console.error = previousError;
    }
  });

  it('translates a confirmed answer into the unchanged caller keys', () => {
    const plan = { options: [], maxPicks: 1, defaultSelectedIds: [] };
    assert.deepEqual(
      translatePromptAnswer({ confirmed: true, bonus: ' +1d4 ', rollMode: 'gmroll', advantage: 'advantage' }, { defaultRollMode: 'publicroll', choicePlan: plan }),
      { confirmed: true, bonus: '1d4', rollMode: 'gmroll', advantage: 'advantage' }
    );
    assert.equal(
      translatePromptAnswer({ confirmed: true, advantage: 'sideways' }, { defaultRollMode: 'publicroll', choicePlan: plan }).advantage,
      'normal'
    );
  });
});
