import { after, afterEach, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import {
  COUNT_POOL_COMPILED_MODULES,
  COUNT_POOL_RAW_MODULES,
} from '../helpers/countPoolHarnessModules.js';
import { planModifierPlacement } from '../../src/systems/checkModifierRouter.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const CHECKS = 'FABRICATE.Admin.Manager.Checks';
let restoreI18n;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-check-formula-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/config/modifierExpressionSuggestions.js',
    'src/config/gatheringCharacterModifierPresets.js',
    'src/utils/rollExpressionAverage.js',
    'src/utils/rollFormulaRollability.js',
    // The direction axis and the roll-prompt group.
    'src/systems/normalize/checkEvaluation.js',
    'src/ui/svelte/apps/manager/checks/checksCopy.js',
    // The advantage rule the roll-prompt group authors.
    'src/systems/normalize/checkAdvantage.js',
    'src/ui/svelte/apps/manager/checks/checkAdvantageCopy.js',
    'src/systems/checkAdvantage.js',
    'src/utils/craftingCheckExpression.js',
    // The counting pool, its inset and its character-value fields.
    ...COUNT_POOL_RAW_MODULES,
  ],
  compiledModules: [
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/StatusToggle.svelte',
    'src/ui/svelte/components/ToggleCard.svelte',
    'src/ui/svelte/apps/manager/checks/CheckPromptOptions.svelte',
    ...COUNT_POOL_COMPILED_MODULES,
    'src/ui/svelte/components/Medallion.svelte',
    'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/checks/CheckFormulaFields.svelte',
});

before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const TARGET_CHIP = 'Target 12';
const MODIFIERS = [
  { id: 'm-dex', name: 'Dexterity', icon: 'fas fa-feather' },
  { id: 'm-int', name: 'Intelligence', icon: 'fas fa-brain' },
];

describe('the formula card states what a roll actually resolves to', () => {
  it('draws every applied modifier as a chip beside the authored formula', async () => {
    const target = await harness.mount({
      rollFormula: '1d20 + @abilities.int.mod',
      appliedModifiers: MODIFIERS,
      modifierPolicy: 'addAll',
    });

    const resolved = target.querySelector('[data-check-formula-resolved]');
    assert.ok(resolved, 'the WHAT ACTUALLY GETS ROLLED inset renders');
    assert.equal(
      resolved.querySelector('.manager-checks-formula-base').textContent.trim(),
      '1d20 + @abilities.int.mod',
      'the inset restates the AUTHORED formula, not a normalised one'
    );
    assert.deepEqual(
      [...resolved.querySelectorAll('[data-check-formula-modifier]')].map((chip) =>
        chip.textContent.trim()
      ),
      MODIFIERS.map((modifier) => modifier.name),
      'every applied modifier is a chip, in the order the resolver returned them'
    );
    assert.deepEqual(
      [...resolved.querySelector('[data-check-formula-modifier="m-dex"] i').classList].filter(
        (token) => token.startsWith('fa')
      ),
      ['fas', 'fa-feather'],
      "a chip carries its modifier's own glyph"
    );
  });

  it('names the combination rule in force rather than assuming one', async () => {
    for (const [policy, expected] of [
      ['addAll', 'FABRICATE.Admin.Manager.Checks.Crafting.ResolvedAddAll'],
      ['highest', 'FABRICATE.Admin.Manager.Checks.Crafting.ResolvedHighest'],
      ['playerPicks', 'FABRICATE.Admin.Manager.Checks.Crafting.ResolvedPlayerPicks'],
    ]) {
      harness.remount();
      const target = await harness.mount({
        rollFormula: '1d20',
        appliedModifiers: MODIFIERS,
        modifierPolicy: policy,
      });
      const rule = target.querySelector(`[data-check-formula-rule="${policy}"]`);
      assert.ok(rule, `the rule sentence is stamped with the ${policy} rule`);
      assert.equal(rule.textContent.trim(), localized(expected));
    }
  });

  it("puts the activity's own noun in the per-record rule sentence", async () => {
    const target = await harness.mount({
      rollFormula: '1d20',
      appliedModifiers: MODIFIERS,
      modifierPolicy: 'bySubject',
      recordNoun: 'gathering task',
    });
    const rule = target.querySelector('[data-check-formula-rule="bySubject"]').textContent;
    assert.equal(
      rule.trim(),
      rendered(`${CHECKS}.Crafting.ResolvedBySubject`, { record: 'gathering task' }),
      'the record noun fills every placeholder'
    );
  });

  it('says so when nothing is added, rather than drawing an empty chip row', async () => {
    const target = await harness.mount({ rollFormula: '1d20', appliedModifiers: [] });
    assert.equal(target.querySelectorAll('[data-check-formula-modifier]').length, 0);
    assert.equal(
      target.querySelector('[data-check-formula-rule]').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.ResolvedNoModifiers')
    );
  });

  it('reads the average with every character value taken as zero', async () => {
    const target = await harness.mount({ rollFormula: '1d20 + @abilities.int.mod + 2' });
    // 1d20 averages 10.5, the roll-data term is taken as 0, and the flat +2 is exact.
    const average = target.querySelector('[data-check-formula-average]');
    assert.equal(average.dataset.checkFormulaAverage, '12.5');
    assert.ok(average.id, 'the reading carries an id');
    assert.equal(
      target.querySelector('[data-check-roll-formula]').getAttribute('aria-describedby'),
      average.id,
      'the formula input is described by its average reading'
    );
  });

  it('renders a visible and accessible withheld average for transformed formulas', async () => {
    for (const formula of ['1d20cs>15', '2d6cs>=5', '1d20odd']) {
      harness.remount();
      const target = await harness.mount({ rollFormula: formula });
      const average = target.querySelector('[data-check-formula-average-withheld="die-modifiers"]');
      assert.ok(average, `${formula}: the withheld slot remains visible`);
      assert.ok(
        average.textContent
          .replaceAll(/\s+/g, ' ')
          .trim()
          .startsWith(`${localized(`${CHECKS}.Crafting.Average`)} —`),
        `${formula}: visible avg dash`
      );
      assert.equal(
        average.querySelector('.visually-hidden').textContent.trim(),
        localized('FABRICATE.Admin.Manager.Checks.Crafting.AverageWithheld'),
        `${formula}: the withheld reason is available without hover`
      );
      assert.equal(
        target.querySelector('[data-check-roll-formula]').getAttribute('aria-describedby'),
        average.id,
        `${formula}: the formula input is described by the withheld reading`
      );
      assert.ok(
        !target.querySelector('[data-check-formula-average]'),
        `${formula}: no numeric reading`
      );
    }
  });

  it('withholds the average rather than guessing one it cannot reduce', async () => {
    for (const formula of ['', 'not a formula at all', '1d20cs>']) {
      harness.remount();
      const target = await harness.mount({ rollFormula: formula });
      assert.ok(
        !target.querySelector('[data-check-formula-average]'),
        `"${formula}" must show no average reading`
      );
      assert.ok(
        !target.querySelector('[data-check-formula-average-withheld]'),
        `"${formula}" must show no withheld reading either`
      );
      assert.ok(
        !target.querySelector('[data-check-roll-formula]').hasAttribute('aria-describedby'),
        `"${formula}" describes the input by nothing`
      );
    }
  });

  it('carries no DC and no comparison: those belong to the Difficulty card', async () => {
    const target = await harness.mount({ rollFormula: '1d20' });
    assert.ok(target.querySelector('[data-check-dc]') === null);
    assert.ok(target.querySelector('[data-threshold-mode]') === null);
  });
});

// ── The token row, through the rendered control ───────────────────────────────────────
describe('a formula token inserts its term when clicked', () => {
  const TOKEN = '.fab-expr-input-token';

  it('joins an authored formula with a +', async () => {
    const emitted = [];
    const target = await harness.mount({
      rollFormula: '1d20',
      foundrySystemId: '',
      onChange: (patch) => emitted.push(patch),
    });
    const chip = target.querySelector(TOKEN);
    assert.ok(chip, 'at least one token renders');
    assert.equal(chip.tagName, 'BUTTON', 'it is a real button, not a click-handled span');
    const token = chip.textContent;
    chip.click();
    assert.equal(emitted.length, 1, 'the click reached the handler');
    assert.equal(emitted.at(-1).rollFormula, `1d20 + ${token}`);
  });

  it('yields the term alone when the formula is empty, never a leading +', async () => {
    const emitted = [];
    const target = await harness.mount({
      rollFormula: '',
      onChange: (patch) => emitted.push(patch),
    });
    const chip = target.querySelector(TOKEN);
    chip.click();
    assert.equal(emitted.at(-1).rollFormula, chip.textContent);
  });

  it('completes a formula that already ends in +, rather than writing a second one', async () => {
    const emitted = [];
    const target = await harness.mount({
      rollFormula: '1d20 +',
      onChange: (patch) => {
        emitted.push(patch);
      },
    });
    const chip = target.querySelector(TOKEN);
    chip.click();
    assert.deepEqual(emitted, [{ rollFormula: `1d20 + ${chip.textContent}` }]);
  });

  it('offers the active world’s terms in a row the card names', async () => {
    const target = await harness.mount({ rollFormula: '1d20', foundrySystemId: 'dnd5e' });
    assert.deepEqual(
      [...target.querySelectorAll(TOKEN)].map((chip) => chip.textContent),
      ['@abilities.int.mod', '@abilities.wis.mod', '@skills.sur.total', '2', '1d4']
    );
    assert.equal(
      target.querySelector('.fab-expr-input-tokens').getAttribute('aria-label'),
      localized('FABRICATE.Admin.Manager.Checks.Crafting.FormulaTokensLabel')
    );
  });
});

describe('the formula card stacks the field, its tokens, the average and the inset', () => {
  /** Whether `later` follows `earlier` in document order. */
  const follows = (earlier, later) =>
    Boolean(
      earlier.compareDocumentPosition(later) & globalThis.window.Node.DOCUMENT_POSITION_FOLLOWING
    );

  it('draws the token row under the field, then the average, then the inset', async () => {
    const target = await harness.mount({ rollFormula: '1d20 + 2', foundrySystemId: 'dnd5e' });
    const field = target.querySelector('[data-check-roll-formula]');
    const row = target.querySelector('.fab-expr-input-row');
    const average = target.querySelector('[data-check-formula-average]');
    const inset = target.querySelector('[data-check-formula-resolved]');
    assert.ok(field && row && average && inset, 'the four parts render');
    assert.ok(row.previousElementSibling === field, 'the row is the field’s next sibling');
    assert.ok(follows(row, average), 'the average follows the row');
    assert.ok(follows(average, inset), 'and the inset follows the average');
    assert.ok(!inset.contains(row) && !follows(inset, row), 'no row sits in or beneath the inset');
    assert.equal(target.querySelectorAll('.fab-expr-input-row').length, 1, 'and there is one row');
  });

  it('draws the field in a field shell, with no glyph and no reading inside its box', async () => {
    const target = await harness.mount({ rollFormula: '1d20 + 2' });
    const field = target.querySelector('[data-check-roll-formula]');
    const shell = field.parentElement;
    assert.ok(
      shell.matches('div.fabricate-field'),
      'the shell is a `div` field, named by the card'
    );
    assert.ok(!target.querySelector('.fa-dice'), 'no dice glyph is drawn');
    assert.ok(
      target.querySelector('[data-check-formula-average]').parentElement === shell,
      'the average is the shell’s own line, a sibling of the field'
    );
  });

  it('keeps the Validation route’s address on the input itself', async () => {
    const target = await harness.mount({ rollFormula: '1d20' });
    const addressed = target.querySelector('[data-validation-target="checks-roll-formula"]');
    assert.ok(Boolean(addressed), 'the address resolves');
    assert.equal(addressed.tagName, 'INPUT', 'to a natively focusable control');
    assert.ok(addressed.hasAttribute('data-check-roll-formula'), 'which is the formula field');
    assert.ok(addressed.classList.contains('fab-expr-input'), 'drawn by the expression field');
  });
});

describe('the formula card under a roll-under check', () => {
  const under = (target = {}) => ({
    product: 'sum',
    direction: 'under',
    target: { source: 'fixed', expression: '', adjustmentKind: 'add', ...target },
  });
  const EVALUATIONS = [
    under(),
    under({ source: 'attribute', expression: '@skills.craft.value' }),
    under({ source: 'attribute', expression: '@skills.craft.value', adjustmentKind: 'multiply' }),
  ];

  /** The inset's direct children in reading order, each as its visible text. */
  const insetTerms = (target) =>
    [...target.querySelector('.manager-checks-formula-expression').children].map((node) =>
      node.textContent.trim()
    );

  it('joins the target and the modifier chips with + and joins nothing to the dice', async () => {
    for (const thresholdMode of ['meet', 'exceed']) {
      harness.remount();
      const cmp = localized(
        `${CHECKS}.Evaluation.${thresholdMode === 'meet' ? 'CmpMeet' : 'CmpExceed'}`
      );
      const target = await harness.mount({
        rollFormula: '1d100',
        appliedModifiers: MODIFIERS,
        evaluation: under(),
        thresholdMode,
        targetChip: TARGET_CHIP,
      });
      assert.deepEqual(insetTerms(target), [
        '1d100',
        cmp,
        TARGET_CHIP,
        '+',
        MODIFIERS[0].name,
        '+',
        MODIFIERS[1].name,
      ]);
      assert.equal(
        target.querySelector('[data-check-direction-note]').textContent.trim(),
        rendered(`${CHECKS}.Evaluation.UnderNote`, { cmp })
      );
    }
  });

  it('with no target, lists the modifiers without joining the first to the dice', async () => {
    const target = await harness.mount({
      rollFormula: '1d100',
      appliedModifiers: MODIFIERS,
      evaluation: under(),
    });
    assert.deepEqual(insetTerms(target), ['1d100', MODIFIERS[0].name, '+', MODIFIERS[1].name]);
    assert.ok(!target.querySelector('[data-check-formula-target]'));
  });

  it('states only the raw-dice rule under, with or without modifiers', async () => {
    const raw = localized('FABRICATE.Admin.Manager.Checks.Evaluation.UnderRule');
    for (const [policy, appliedModifiers] of [
      ['addAll', MODIFIERS],
      ['highest', MODIFIERS],
      ['playerPicks', MODIFIERS],
      ['addAll', []],
    ]) {
      harness.remount();
      const target = await harness.mount({
        rollFormula: '1d100',
        appliedModifiers,
        modifierPolicy: policy,
        evaluation: under(),
      });
      const rule = target.querySelector('[data-check-formula-rule]').textContent.trim();
      assert.equal(rule, raw, `${policy} with ${appliedModifiers.length} modifiers`);
    }
  });

  it('names the previewed tier’s adjustment in the raw-dice rule, named or not', async () => {
    for (const [underTier, key] of [
      [{ name: 'Masterwork', adjustment: '+3' }, 'UnderRuleWithTier'],
      [{ name: '', adjustment: '−2' }, 'UnderRuleWithUnnamedTier'],
    ]) {
      harness.remount();
      const target = await harness.mount({ rollFormula: '1d100', evaluation: under(), underTier });
      assert.equal(
        target.querySelector('[data-check-formula-rule]').textContent.trim(),
        rendered(`${CHECKS}.Evaluation.${key}`, {
          tier: underTier.name,
          adjustment: underTier.adjustment,
        })
      );
    }
  });

  it('omits the under note where the runtime refuses a roll-under check', async () => {
    const target = await harness.mount({
      rollFormula: '1d20',
      evaluation: under(),
      underNote: false,
    });
    assert.ok(!target.querySelector('[data-check-direction-note]'));
    assert.ok(
      target.querySelector('[data-check-direction]'),
      'the axis stays so the GM can switch back'
    );
  });

  it('names the roll-prompt options as a group and draws the offer without a glyph', async () => {
    const target = await harness.mount({ rollFormula: '1d20', evaluation: under() });
    const group = target.querySelector('[data-check-prompt-options]');
    assert.equal(group.getAttribute('role'), 'group');
    const title = target.querySelector(`[id="${group.getAttribute('aria-labelledby')}"]`);
    assert.equal(title?.textContent.trim(), localized(`${CHECKS}.Evaluation.PromptTitle`));
    assert.ok(!group.querySelector('.manager-recipe-status-icon'), 'the offer row has no icon');
  });

  it('keeps the withheld average under every direction, source and kind', async () => {
    for (const evaluation of EVALUATIONS) {
      harness.remount();
      const target = await harness.mount({
        rollFormula: '2d6cs>=5',
        evaluation,
        targetChip: evaluation.target.expression || TARGET_CHIP,
      });
      assert.ok(
        target.querySelector('[data-check-formula-average-withheld="die-modifiers"]'),
        `${evaluation.target.source}/${evaluation.target.adjustmentKind}: avg — stays`
      );
    }
  });

  it('writes the direction through its segmented control and leaves the rest of the record', async () => {
    const emitted = [];
    const target = await harness.mount({
      rollFormula: '1d20',
      evaluation: under({ source: 'attribute', expression: '@a.b', adjustmentKind: 'multiply' }),
      onChange: (patch) => emitted.push(patch),
    });
    const radio = target.querySelector('[data-check-direction-option="over"] input[type="radio"]');
    radio.checked = true;
    radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    assert.equal(emitted.at(-1).evaluation.direction, 'over');
    assert.equal(emitted.at(-1).evaluation.target.expression, '@a.b');
    assert.equal(emitted.at(-1).evaluation.target.adjustmentKind, 'multiply');
  });
});

describe('the counting inset composes against the Preview-as actor', () => {
  const countEvaluation = (pool = {}, direction = 'over') => ({
    product: 'count',
    direction,
    pool: { die: 6, base: '2', threshold: '5', required: 1, modifierDestination: 'pool', ...pool },
  });
  const IDRIN = { name: 'Idrin', rollData: { skills: { smith: { rank: 4 } } } };
  /** The runner's own placement of a library benefit, as the preview plans it. */
  const libraryPlacement = (evaluation, value) =>
    planModifierPlacement({
      evaluation,
      contributions: [{ source: 'library', form: 'scalar', value, label: 'Knack' }],
    });
  const actorLine = (root) => root.querySelector('[data-check-count-actor-line]');
  const COUNT = `${CHECKS}.Count`;
  const line = (key, data) => rendered(`${COUNT}.${key}`, { actor: IDRIN.name, ...data });

  it('grows the pool, or moves the threshold, by the placed benefit', async () => {
    const pool = countEvaluation();
    let target = await harness.mount({
      evaluation: pool,
      thresholdMode: 'meet',
      character: IDRIN,
      countPreview: { placement: libraryPlacement(pool, 1), odds: null },
    });
    assert.equal(
      actorLine(target).textContent.trim(),
      line('ActorLineGrown', { dice: '3d6', symbol: '≥', threshold: '5', base: '2', n: '1' })
    );
    harness.remount();
    const threshold = countEvaluation({ modifierDestination: 'threshold' });
    target = await harness.mount({
      evaluation: threshold,
      thresholdMode: 'meet',
      character: IDRIN,
      countPreview: { placement: libraryPlacement(threshold, 1), odds: null },
    });
    assert.equal(
      actorLine(target).textContent.trim(),
      line('ActorLineMoved', { dice: '2d6', symbol: '≥', threshold: '4', base: '5', n: '1' })
    );
  });

  it('floors a fractional pool only after every benefit', async () => {
    const pool = countEvaluation();
    const target = await harness.mount({
      evaluation: pool,
      thresholdMode: 'meet',
      character: IDRIN,
      countPreview: { placement: libraryPlacement(pool, 0.5), odds: null },
    });
    assert.equal(
      actorLine(target).textContent.trim(),
      line('ActorLineGrown', { dice: '2d6', symbol: '≥', threshold: '5', base: '2', n: '0.5' })
    );
  });

  it('shows a rolled benefit as an unsettled term, never an average', async () => {
    const pool = countEvaluation();
    const placement = planModifierPlacement({
      evaluation: pool,
      contributions: [{ source: 'library', form: 'expression', expression: '1d4', label: 'Luck' }],
    });
    const target = await harness.mount({
      evaluation: pool,
      thresholdMode: 'meet',
      character: IDRIN,
      countPreview: { placement, odds: null },
    });
    assert.equal(
      actorLine(target).textContent.trim(),
      line('ActorLine', {
        dice: rendered(`${COUNT}.ActorPendingDice`, { dice: '2d6', formula: '1d4' }),
        symbol: '≥',
        threshold: '5',
      })
    );
  });

  it('abstains on a path the actor lacks, never reading it as zero', async () => {
    const pool = countEvaluation({ base: '@skills.lore.rank' });
    const odds = { product: 'count', enumerable: false, reason: 'count-path-unresolved' };
    let target = await harness.mount({
      evaluation: pool,
      thresholdMode: 'meet',
      character: IDRIN,
      countPreview: { placement: null, odds },
    });
    assert.equal(actorLine(target).dataset.checkCountActorLine, 'unresolved');
    assert.equal(
      actorLine(target).textContent.trim(),
      rendered(`${CHECKS}.Validation.IssueCountPathUnresolvedForPreview`, {
        actor: IDRIN.name,
        path: '@skills.lore.rank',
      }),
      'the refusal names the missing path, never a 0d6 pool'
    );
    assert.ok(
      !target.querySelector('[data-check-count-expected]'),
      'no reading while the odds abstain'
    );
    harness.remount();
    target = await harness.mount({ evaluation: pool, thresholdMode: 'meet', character: null });
    assert.equal(actorLine(target).textContent.trim(), localized(`${COUNT}.NoActor`));
  });

  it("reads the odds panel's own expected net, with its status", async () => {
    const odds = { product: 'count', enumerable: true, expected: '1.33', status: 'bounded' };
    const target = await harness.mount({
      evaluation: countEvaluation(),
      thresholdMode: 'meet',
      countPreview: { placement: null, odds },
    });
    const reading = target.querySelector('[data-check-count-expected]');
    assert.equal(reading.dataset.checkCountExpected, '1.33');
    assert.equal(reading.dataset.checkCountExpectedStatus, 'nearly-exact');
    assert.deepEqual(
      reading.textContent.trim().split(/\s+/),
      [localized(`${COUNT}.Expected`), '1.33', localized(`${COUNT}.ExpectedNearlyExact`)],
      'the label, the value, then the nearly-exact status for a bounded reading'
    );
  });

  it('count renders no free-text input, and a sum check keeps avg —', async () => {
    let target = await harness.mount({
      rollFormula: '2d6cs>=5',
      evaluation: countEvaluation(),
      thresholdMode: 'meet',
    });
    assert.ok(!target.querySelector('[data-check-roll-formula]'), 'no free-text input in count');
    assert.ok(!target.querySelector('[data-check-formula-average-withheld]'));
    harness.remount();
    target = await harness.mount({
      rollFormula: '2d6cs>=5',
      evaluation: { ...countEvaluation(), product: 'sum' },
    });
    assert.ok(target.querySelector('[data-check-formula-average-withheld="die-modifiers"]'));
    assert.ok(!target.querySelector('[data-check-count-fields]'));
  });

  it('writes only the product when the axis is chosen', async () => {
    const emitted = [];
    const evaluation = { ...countEvaluation(), product: 'sum' };
    const target = await harness.mount({ evaluation, onChange: (patch) => emitted.push(patch) });
    const radio = target.querySelector('[data-check-product-option="count"] input[type="radio"]');
    radio.checked = true;
    radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    assert.deepEqual(Object.keys(emitted.at(-1)), ['evaluation']);
    assert.equal(emitted.at(-1).evaluation.product, 'count');
    assert.equal(emitted.at(-1).evaluation.pool.base, '2');
  });
});

describe('the formula card names its record by the localized crafting noun by default', () => {
  it('fills the per-record rule sentence when no noun is passed', async () => {
    const target = await harness.mount({
      rollFormula: '1d20',
      appliedModifiers: MODIFIERS,
      modifierPolicy: 'bySubject',
    });
    const rule = target.querySelector('[data-check-formula-rule="bySubject"]');
    assert.equal(
      rule.textContent.trim(),
      rendered('FABRICATE.Admin.Manager.Checks.Crafting.ResolvedBySubject', {
        record: rendered('FABRICATE.Admin.Manager.Checks.RecordNoun.Crafting'),
      })
    );
  });
});
