// ratchet-exempt(file-size): the new tests act on the removable category tokens of the editor this file already mounts
/**
 * The Crafting Action editor, mounted over the real route model and library section:
 * its five cards, staged edits and Save, the field marks against the readiness evaluation, Check,
 * Costs, Effects, categories, and the delete confirmation.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, unmount } from 'svelte';

import {
  evaluateIterativeReadiness,
  ITERATIVE_READINESS_CODES,
} from '../../src/systems/iterative/iterativeReadiness.js';
import { ITERATIVE_LIBRARY_VERSION } from '../../src/systems/normalize/iterativeLibrary.js';
import { esc } from '../../src/ui/presenters/htmlEscape.js';
import {
  CODES,
  circumstanceCodes,
  difficultyCodes,
  libraryRowCodes,
  recipeOrSystem,
  routedCheckCodes,
  statusRowCodes,
  HIT,
  LIBRARY,
  MATERIAL_CODES,
  RECIPES,
  effect,
} from '../helpers/iterativeActionEditorFixtures.js';
import {
  createActionEditorHarness,
  settle as settleEditor,
} from '../helpers/iterativeActionEditorHarness.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { chooseSelectOption, openSelectPanel } from '../helpers/select-control.js';
import { LAB_CIRCUMSTANCE_STATES } from '../view-lab/world/labIterativeCircumstances.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const keyedText = (key) => game.i18n.localize(key);
const editor = createActionEditorHarness(
  { library: LIBRARY, routed: HIT, recipes: RECIPES },
  { text: keyedText }
);
const I = 'FABRICATE.Admin.Manager.Iterative';
const copyOf = (key, data = null) => rendered(`${I}.${key}`, data);
const [HEAT, TEMPER] = LIBRARY.counters.map((held) => held.label);
const [STRIKE, QUENCH, CHAIN] = LIBRARY.actions.map((held) => held.label);
const SYSTEM = 'Ironworks';
let restoreI18n;
const { $, $$, type, press } = editor;
const openEditor = (id, options = {}) => editor.open(id, options);
const makeRoute = (options = {}) => editor.route(options);
const settle = settleEditor;
const marks = () => $$('[data-issue-code]').map((mark) => mark.dataset.issueCode);

/** The readiness the editor must agree with: the system with `route.actionDraft` standing for its action. */
function expectedIssues() {
  const { route, live } = editor.ctx;
  const system = live.get('system');
  const draft = $state_snapshot(route.actionDraft);
  const actions = system.iterative.actions.map((held) => (held.id === draft.id ? draft : held));
  return evaluateIterativeReadiness(
    { ...system, iterative: { ...system.iterative, actions } },
    RECIPES
  ).filter((issue) => issue.entityKind === 'action' && issue.entityId === draft.id);
}
const summaryOf = (id) =>
  $(`[data-iterative-effect="${id}"] .manager-iterative-effect-summary`).textContent.trim();
const $state_snapshot = (value) => JSON.parse(JSON.stringify(value));

describe('the Crafting Action editor', () => {
  before(async () => {
    await editor.load();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });

  afterEach(() => editor.close());

  after(() => {
    restoreI18n();
    return disposeManagerSuite();
  });

  it('draws the five cards in the prototype order with the action as saved', async () => {
    await openEditor('strike');
    assert.deepEqual(
      $$('[data-iterative-section]').map((card) => card.dataset.iterativeSection),
      ['identity', 'taken', 'costs', 'check', 'effects']
    );
    assert.equal($('[data-iterative-action-label]').value, 'Strike');
    assert.equal($('[data-iterative-uses-session]').getAttribute('aria-pressed'), 'true');
    assert.equal($('[data-iterative-session-note]').dataset.iterativeSessionNote, 'on');
    assert.equal($$('[data-iterative-cost]').length, 1);
    assert.equal($('[data-iterative-effect="shape"] [data-iterative-effect-name]').value, 'Shape');
    assert.ok(!$('[data-iterative-blocking-notice]'), 'a ready action draws no alert');
    assert.ok(!$('[data-iterative-unsupported-notice]'));
  });

  it('edits a staged copy: nothing is written until Save, and Save writes the normalized action', async () => {
    const { route, calls } = await openEditor('strike');
    await type('[data-iterative-action-label]', ' Strike hard ');
    await type('[data-iterative-action-description]', 'Hit it.');
    assert.equal(route.isActionDirty, true);
    assert.equal(calls.updates.length, 0, 'editing writes nothing');
    assert.equal(await route.saveAction(), true);
    assert.equal(calls.updates.length, 1);
    const saved = calls.updates[0][1].iterative.actions.find((held) => held.id === 'strike');
    assert.equal(saved.label, 'Strike hard');
    assert.equal(saved.description, 'Hit it.');
    assert.equal(route.isActionDirty, false);
  });

  it('drops an emptied description and keeps the key set the normalizer writes', async () => {
    const { route } = await openEditor('strike');
    await type('[data-iterative-action-description]', 'Hit it.');
    await type('[data-iterative-action-description]', ' '.repeat(3));
    assert.ok(!('description' in route.actionDraft));
    assert.equal(route.isActionDirty, false, 'an emptied optional key matches the baseline');
  });

  it('draws no reading beside an amount, whether a die or a constant', async () => {
    await openEditor('strike');
    const reading = () => $('[data-iterative-effect="shape"] [data-expr-input-reading]');
    await type('[data-iterative-effect="shape"] [data-iterative-amount="effect"]', '1d6');
    assert.equal(reading(), null, 'no "Resolves each attempt"');
    await type('[data-iterative-effect="shape"] [data-iterative-amount="effect"]', '2 + 3');
    assert.equal(reading(), null, 'and no "=5"');
  });

  for (const [code, change] of Object.entries(CODES)) {
    it(`agrees with the readiness evaluation on ${code}`, async () => {
      const { route, calls } = await openEditor('strike');
      route.editAction(change);
      await settle();
      const expected = expectedIssues();
      assert.deepEqual(
        expected.map((issue) => issue.code),
        [code],
        'the draft raises exactly the code under test'
      );
      const blocking = expected.filter((issue) => issue.severity === 'critical');
      assert.equal(route.actionHeading.issueCount, blocking.length, 'the pill counts the critical');
      const notice = $('[data-iterative-blocking-notice]');
      if (blocking.length === 0) assert.ok(!notice, 'a warning draws no blocking Notice');
      else assert.equal(notice.dataset.issueCount, String(blocking.length));
      assert.deepEqual([...new Set(marks())], [code], 'every mark carries the one code');
      const warning = expected[0].severity === 'warning';
      assert.equal($(`[data-issue-code="${code}"]`).classList.contains('is-warning'), warning);
      assert.equal(calls.updates.length, 0, 'editing without saving writes nothing');
    });
  }

  for (const [code, change] of Object.entries(MATERIAL_CODES)) {
    it(`counts ${code} as the readiness evaluation does`, async () => {
      const { route, live } = await openEditor('strike');
      live.set('system', { ...live.get('system'), components: [] });
      route.editAction(change);
      await settle();
      const expected = expectedIssues();
      assert.deepEqual(
        expected.map((issue) => [issue.code, issue.severity]),
        [[code, 'critical']]
      );
      assert.equal(route.actionHeading.issueCount, 1, 'the pill counts it');
      assert.equal($('[data-iterative-blocking-notice]')?.dataset.issueCount, '1');
    });
  }

  it('covers every action-scoped readiness code, so a new one fails here', () => {
    assert.deepEqual(
      new Set([
        ...Object.keys(CODES),
        ...Object.keys(MATERIAL_CODES),
        ...recipeOrSystem,
        ...routedCheckCodes,
        ...difficultyCodes,
        ...libraryRowCodes,
        ...statusRowCodes,
        ...circumstanceCodes,
      ]),
      new Set(ITERATIVE_READINESS_CODES)
    );
  });

  it('reads Ready, with no blocking Notice, for a no-check action whose effect reads the check', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[1].effects = [effect('glow', { amount: '@check.value' })];
    const { route } = await openEditor('quench', { library });
    assert.equal(route.actionHeading.issueCount, 0, 'Ready');
    assert.ok(!$('[data-iterative-blocking-notice]'));
    await press('[data-iterative-effect="glow"] [data-sortable-disclosure]');
    const mark = $(
      '[data-iterative-effect="glow"] [data-issue-code="iterativeCheckFactWithoutCheck"]'
    );
    assert.ok(mark.classList.contains('is-warning'), 'the mark is a warning');
  });

  it('hides a collapsed effect’s fault line once its chevron opens the effect', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[1].effects = [effect('glow', { amount: '@check.value' })];
    await openEditor('quench', { library });
    const line = () =>
      $('[data-iterative-effect="glow"] .manager-iterative-effect-row .manager-iterative-fault');
    assert.ok(line(), 'the collapsed row draws its fault line');
    await press('[data-iterative-effect="glow"] [data-sortable-disclosure]');
    assert.equal(line(), null, 'the open effect draws its faults in its body alone');
  });

  it('counts an issue once however many fields carry its mark, so the pill is not the mark count', async () => {
    const { route } = await openEditor('strike');
    route.editAction((d) => {
      d.costs[0].counterId = 'ore';
      d.effects[0].target.counterId = 'ore';
    });
    await settle();
    assert.equal(route.actionHeading.issueCount, 1);
    assert.equal(marks().filter((code) => code === 'iterativeUnknownCounter').length, 2);
  });

  it('still saves an action with blocking issues', async () => {
    const { route, calls } = await openEditor('strike');
    route.editAction((d) => {
      d.costs[0].counterId = 'ore';
    });
    await settle();
    assert.equal(await route.saveAction(), true);
    assert.equal(calls.updates.length, 1);
    assert.equal(calls.updates[0][1].iterative.actions[0].costs[0].counterId, 'ore');
    assert.equal(
      route.actionHeading.issueCount,
      evaluateIterativeReadiness(editor.ctx.live.get('system'), RECIPES).filter(
        (issue) => issue.entityKind === 'action' && issue.entityId === 'strike'
      ).length,
      'after Save the pill equals what Validation reports'
    );
  });

  it('reads the reason a malformed amount fails for, and offers a cost no token buttons', async () => {
    await openEditor('strike');
    await type('[data-iterative-amount="cost"]', '1d6');
    const mark = $('[data-iterative-cost] [data-issue-code="iterativeInvalidExpression"]');
    assert.ok(mentions(mark.textContent, `${I}.ReasonDice`));
    assert.equal(
      $('[data-iterative-cost] [data-expr-input-reading]'),
      null,
      'an amount that does not parse draws no reading'
    );
    const tokens = $$(
      '[data-iterative-cost] .fab-expr-token, [data-iterative-cost] [role="group"] button'
    ).map((token) => token.textContent.trim());
    assert.deepEqual(tokens, [], 'the callout names what a cost can read instead');
    assert.ok(Boolean($('[data-iterative-formula-callout]')), 'a callout explains the formulas');
    const docs = $('[data-iterative-formula-docs]');
    assert.match(
      docs.getAttribute('href'),
      /\/crafting\/recipes\/iterative#formulas-and-counter-properties$/
    );
    assert.equal(docs.getAttribute('target'), '_blank');
  });

  it('adds a cost under a minted id, toggles Needs enough and removes it', async () => {
    const { route } = await openEditor('quench');
    await press('[data-iterative-add-cost]');
    assert.deepEqual(
      route.actionDraft.costs.map((cost) => cost.id),
      ['cost']
    );
    await press('[data-iterative-add-cost]');
    assert.equal(route.actionDraft.costs[1].id, 'cost2');
    assert.ok(
      document.activeElement === $('[data-iterative-cost="cost2"] [data-iterative-amount="cost"]'),
      'adding focuses the new amount'
    );
    await press('[data-iterative-cost="cost"] [data-iterative-cost-needs-enough]');
    assert.equal(route.actionDraft.costs[0].needsEnough, false);
    chooseSelectOption(
      editor.target,
      '[data-iterative-cost="cost2"] [data-iterative-cost-counter]',
      'temper'
    );
    await settle();
    assert.equal(route.actionDraft.costs[1].counterId, 'temper');
    assert.equal(
      $('[data-iterative-cost-remove="cost2"]').getAttribute('aria-label'),
      copyOf('RemoveCost', { counter: TEMPER }),
      'each remove names its counter'
    );
    await press('[data-iterative-cost-remove="cost"]');
    assert.deepEqual(
      route.actionDraft.costs.map((cost) => cost.id),
      ['cost2']
    );
    assert.ok(
      document.activeElement === $('[data-iterative-add-cost]'),
      'removing hands focus to the adder'
    );
  });

  it('names each switch in full and ties the session note to its toggle', async () => {
    await openEditor('strike');
    const session = $('[data-iterative-uses-session]');
    assert.equal(session.getAttribute('aria-label'), copyOf('UsesSession'));
    const note = $('[data-iterative-session-note]');
    assert.equal(
      note.previousElementSibling.textContent.trim(),
      copyOf('UsesSession'),
      'the name sits over its note'
    );
    assert.equal(session.getAttribute('aria-describedby'), note.id);
    assert.ok(note.id.length > 0);
    const needs = $('[data-iterative-cost-needs-enough]');
    assert.ok(needs.classList.contains('has-name'));
    assert.equal(needs.textContent.trim(), copyOf('NeedsEnough'));
  });

  it('describes a marked control by its mark, and names an effect by its place', async () => {
    const { route } = await openEditor('strike');
    route.editAction((d) => {
      d.costs[0].counterId = 'ore';
      d.effects[0].target.counterId = 'ore';
      d.availability.rules = [{ source: 'counter', counterId: 'ore', op: '>=', value: 1 }];
    });
    await settle();
    const describedMark = (selector) => {
      const id = $(selector).getAttribute('aria-describedby') ?? '';
      return editor.target.querySelector(`[id="${id.split(' ', 1)[0]}"]`)?.dataset.issueCode;
    };
    assert.equal(
      describedMark('[data-iterative-cost] [data-iterative-cost-counter]'),
      'iterativeUnknownCounter'
    );
    assert.equal(
      describedMark('[data-iterative-availability] [data-counter-rule-source]'),
      'iterativeUnknownCounter'
    );
    await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
    const effectCounter = $('[data-iterative-effect="shape"] [data-iterative-effect-counter]');
    assert.equal(effectCounter.getAttribute('aria-invalid'), 'true');
    assert.equal(
      describedMark('[data-iterative-effect="shape"] [data-iterative-effect-counter]'),
      'iterativeUnknownCounter'
    );
    assert.equal(
      $('[data-iterative-effect-name="shape"]').getAttribute('aria-label'),
      copyOf('EffectNameLabel', { number: 1 })
    );
  });

  it('removes an availability rule and hands focus to the adder, naming each remove by its source', async () => {
    await openEditor('strike');
    await press('[data-iterative-availability] [data-rule-row-preset="rule"]');
    const remove = $(
      '[data-iterative-availability] [data-counter-rule="0"] [data-rule-row-remove]'
    );
    assert.equal(remove.getAttribute('aria-label'), copyOf('RemoveRule', { source: HEAT }));
    await press('[data-iterative-availability] [data-counter-rule="0"] [data-rule-row-remove]');
    assert.ok(
      document.activeElement ===
        $('[data-iterative-availability] [data-counter-rules-add] [data-rule-row-preset]'),
      'focus lands on the adder'
    );
  });

  it('takes the action as a free action through a pressed toggle that says so', async () => {
    const { route } = await openEditor('strike');
    await press('[data-iterative-uses-session]');
    assert.equal(route.actionDraft.usesSession, false);
    assert.equal($('[data-iterative-uses-session]').getAttribute('aria-pressed'), 'false');
    assert.equal($('[data-iterative-session-note]').textContent.trim(), copyOf('UsesSessionOff'));
    assert.equal($('[data-iterative-session-note]').dataset.iterativeSessionNote, 'off');
  });

  it('edits availability through counter rules and shows All/Any once two rules exist', async () => {
    const { route } = await openEditor('strike');
    assert.ok(!$('[data-iterative-availability] [data-counter-rules-combine]'));
    await press('[data-iterative-availability] [data-rule-row-preset="rule"]');
    await press('[data-iterative-availability] [data-rule-row-preset="rule"]');
    assert.deepEqual(
      route.actionDraft.availability.rules.map((rule) => [rule.source, rule.counterId, rule.op]),
      [
        ['counter', 'heat', '>='],
        ['counter', 'heat', '>='],
      ]
    );
    const any = $('[data-iterative-availability] [data-counter-rules-combine="any"]');
    assert.ok(Boolean(any), 'two rules offer the combine control');
    any.click();
    await settle();
    assert.equal(route.actionDraft.availability.combine, 'any');
    chooseSelectOption(
      editor.target,
      '[data-iterative-availability] [data-counter-rule="1"] [data-counter-rule-source]',
      'sessionCount'
    );
    await settle();
    assert.deepEqual(route.actionDraft.availability.rules[1], {
      source: 'sessionCount',
      op: '>=',
      value: 0,
    });
    await press('[data-iterative-availability] [data-counter-rule="0"] [data-rule-row-remove]');
    assert.equal(route.actionDraft.availability.rules.length, 1);
  });

  it('shows the routed check read-only with its facts, and Open Checks goes to Checks', async () => {
    const { calls } = await openEditor('strike');
    const facts = $('[data-iterative-check-facts]');
    assert.equal(facts.dataset.iterativeCheckProduct, 'sum');
    assert.equal(facts.dataset.iterativeCheckDirection, 'over');
    const named = facts.ownerDocument.querySelector(
      `[id="${facts.getAttribute('aria-labelledby')}"]`
    );
    assert.equal(
      named?.textContent.trim(),
      copyOf('CheckStripLabel'),
      'its own kicker names the strip'
    );
    assert.ok(facts.contains(named), 'the kicker is drawn inside the strip');
    assert.equal(
      facts.querySelector('[data-iterative-check-fact="formula"]').textContent.includes('1d20'),
      true
    );
    const fact = (name) => facts.querySelector(`[data-iterative-check-fact="${name}"]`);
    const lines = (name) => fact(name).querySelector('.fabricate-info-strip-detail')?.textContent;
    assert.equal(mentions(fact('outcomes').textContent, `${I}.CheckFactTiersOne`), true);
    assert.equal(lines('product'), copyOf('CheckFactSumDetail'));
    assert.equal(lines('direction'), copyOf('CheckFactDirectionOver'));
    assert.equal(lines('outcomes'), HIT.fixedOutcomes[0].name, 'the tier names, in order');
    assert.ok(!fact('against'), 'a `fixed`-type check is measured against nothing');
    await press('[data-iterative-open-checks]');
    assert.deepEqual(calls.views, ['iterative-action-edit', 'checks']);
  });

  it('reads the Check Name in the Check card’s note, as text, and today’s note without one', async () => {
    const note = () => $('[data-iterative-check-note] .manager-callout-text').textContent;
    await openEditor('strike');
    const checkName = rendered('FABRICATE.App.Journal.Iterative.Card.CheckName');
    assert.equal(note(), copyOf('CheckRollsNote', { check: checkName }));
    await editor.close();
    const name = '<b>Smithing</b> check';
    await openEditor('strike', { routed: { ...HIT, name } });
    assert.equal(note(), copyOf('CheckRollsNote', { check: name }));
    assert.ok(!$('[data-iterative-check-note] b'), 'the name renders as text');
  });

  it('reads a relative check measured against a fixed difficulty, with Pass or fail', async () => {
    const relativeOutcomes = [
      { id: 'failure', name: 'Failure', dc: -10, success: false },
      { id: 'success', name: 'Success', dc: 0, success: true },
    ];
    await openEditor('strike', {
      routed: {
        type: 'relative',
        rollFormula: '1d20',
        dc: 12,
        relativeOutcomes,
        fixedOutcomes: [],
      },
    });
    const facts = $('[data-iterative-check-facts]');
    const against = facts.querySelector('[data-iterative-check-fact="against"]');
    assert.equal(mentions(against.textContent, `${I}.CheckFactAgainst`), true);
    assert.equal(
      mentions(against.textContent, 'FABRICATE.Admin.Manager.Checks.Evaluation.SourceFixed'),
      true
    );
    assert.equal(mentions(against.textContent, `${I}.CheckFactAgainstFixedDetail`), true);
    const outcomes = facts.querySelector('[data-iterative-check-fact="outcomes"]');
    assert.ok(outcomes.hasAttribute('data-iterative-check-pass-fail'));
    assert.equal(
      mentions(outcomes.textContent, 'FABRICATE.Admin.Manager.Checks.Mode.OutcomesPassFail'),
      true
    );
    assert.equal(
      outcomes.textContent.includes(relativeOutcomes.map((tier) => tier.name).join(', ')),
      true
    );
  });

  it('reads a relative count check as measured against the successes needed', async () => {
    await openEditor('strike', {
      routed: {
        type: 'relative',
        rollFormula: '4d10',
        evaluation: { product: 'count', pool: { die: 10, base: '4', threshold: '6', required: 2 } },
        relativeOutcomes: [{ id: 'hit', name: 'Hit', dc: 0, success: true }],
        fixedOutcomes: [],
      },
    });
    const against = $('[data-iterative-check-fact="against"]');
    assert.equal(mentions(against.textContent, `${I}.CheckFactAgainstCount`), true);
    assert.equal(mentions(against.textContent, `${I}.CheckFactAgainstCountDetail`), true);
  });

  it('reads a count check that wins under its target', async () => {
    await openEditor('strike', {
      routed: {
        ...HIT,
        rollFormula: '4d10',
        evaluation: {
          product: 'count',
          direction: 'under',
          pool: { die: 10, base: '4', threshold: '3', required: 1 },
        },
      },
    });
    const facts = $('[data-iterative-check-facts]');
    assert.equal(facts.dataset.iterativeCheckProduct, 'count');
    assert.equal(facts.dataset.iterativeCheckDirection, 'under');
  });

  it('warns, with the same way to Checks, when the routed check has no usable roll', async () => {
    const { calls } = await openEditor('strike', { routed: { ...HIT, rollFormula: '' } });
    assert.ok(!$('[data-iterative-check-facts]'), 'the facts give way to the warning');
    assert.ok(!$('[data-iterative-check-note]'), 'the note gives way too');
    assert.equal(
      $$('[data-iterative-open-checks], [data-notice-action]').length,
      1,
      'one Open Checks'
    );
    const warning = $('[data-iterative-check-missing]');
    assert.equal(warning.dataset.noticeTone, 'warning');
    assert.ok(warning.textContent.includes(copyOf('CheckMissing', { system: SYSTEM })));
    warning.querySelector('[data-notice-action]').click();
    await settle();
    assert.equal(calls.views.at(-1), 'checks');
  });

  it('counts the missing roll against the action itself, so its header reads one blocking', async () => {
    const { route } = await openEditor('strike', { routed: { ...HIT, rollFormula: '' } });
    assert.deepEqual(
      expectedIssues().map((issue) => [issue.code, issue.severity]),
      [['iterativeActionCheckUnavailable', 'critical']]
    );
    assert.equal(route.actionHeading.issueCount, 1);
    assert.equal($('[data-iterative-blocking-notice]').dataset.issueCount, '1');
  });

  it('names the default difficulty of a relative check, and the live switch when it is off', async () => {
    const RELATIVE = {
      type: 'relative',
      rollFormula: '1d20',
      dc: 12,
      tiers: [{ id: 'delicate', name: 'Delicate', dc: 16 }],
      relativeOutcomes: [{ id: 'success', name: 'Success', dc: 0, success: true }],
    };
    await editor.open('strike', { routed: RELATIVE });
    assert.equal($('[data-iterative-difficulty]').dataset.iterativeDifficulty, 'system');
    assert.ok(
      mentions($('[data-iterative-check-note]').textContent, `${I}.CheckRollsNoteRelative`)
    );
    await editor.close();
    await editor.open('strike', {
      routed: RELATIVE,
      library: { ...LIBRARY, check: { enabled: false, landingOutcomeId: 'success' } },
    });
    const note = $('[data-iterative-section="check"] [data-iterative-check-off-note]');
    assert.ok(note.textContent.includes(copyOf('Difficulty.CheckOffNote', { system: SYSTEM })));
    assert.ok(note.querySelector('[data-iterative-open-checks]'), 'with the way to Checks');
    assert.ok(!$('[data-iterative-difficulty-pick]'), 'no difficulty is drawn while off');
  });

  it('hides tier, success and compare under No check and keeps the workpiece rules', async () => {
    await openEditor('strike');
    await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
    assert.ok(
      Boolean($('[data-iterative-effect-outcome="hit"]')),
      'a rolling action offers its tiers'
    );
    await press('[data-iterative-check-option="none"]');
    assert.ok(!$('[data-iterative-effect-outcome="hit"]'));
    assert.ok(!$('[data-iterative-effect-success]'));
    assert.ok(!$('[data-iterative-effect-compare-add]'));
    assert.ok(Boolean($('[data-iterative-effect-rules]')), 'workpiece rules stay');
    assert.ok(Boolean($('[data-iterative-no-check]')));
  });

  it('clears the check conditions when the action switches to No check, and Discard restores them', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[0].effects[0].when = {
      combine: 'all',
      checkOutcomeIds: ['hit'],
      success: true,
      value: { op: '>=', value: 4 },
      rules: [{ source: 'sessionCount', op: '>=', value: 1 }],
    };
    const { route, calls } = await openEditor('strike', { library });
    await press('[data-iterative-check-option="none"]');
    assert.deepEqual(route.actionDraft.effects[0].when, {
      combine: 'all',
      rules: [{ source: 'sessionCount', op: '>=', value: 1 }],
    });
    assert.ok(!$('[data-issue-code="iterativeCheckFactWithoutCheck"]'), 'nothing hidden is left');
    const sessions = rendered('FABRICATE.App.Journal.Iterative.Rule.Sessions', {
      threshold: rendered('FABRICATE.App.Journal.Iterative.Threshold.AtLeast', { value: 1 }),
    });
    assert.ok(summaryOf('shape').endsWith(` · ${copyOf('WhenNamed', { conditions: sessions })}`));
    assert.equal(calls.updates.length, 0, 'the switch is staged');
    assert.equal(await route.exitGuards['iterative-action-edit'].finish('discard'), true);
    route.openAction('strike');
    await settle();
    assert.equal(route.actionDraft.effects[0].when.success, true, 'Discard restores them');
  });

  it('summarises an imported No check effect that still reads the check by its conditions', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[1].effects = [effect('glow', { when: { combine: 'all', success: true } })];
    await openEditor('quench', { library });
    const row = $('[data-iterative-effect="glow"]');
    const when = summaryOf('glow');
    assert.ok(when.endsWith(` · ${copyOf('WhenNamed', { conditions: copyOf('WhenSucceeded') })}`));
    assert.ok(!mentions(when, `${I}.WhenEvery`), 'never "every session"');
    assert.ok(row.querySelector('[data-issue-code="iterativeCheckFactWithoutCheck"].is-warning'));
  });

  it('names the outcome a collapsed effect applies on', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[0].effects[0].when = { combine: 'all', checkOutcomeIds: ['hit'] };
    await openEditor('strike', { library });
    assert.ok(
      summaryOf('shape').endsWith(
        ` · ${copyOf('WhenNamed', { conditions: HIT.fixedOutcomes[0].name })}`
      )
    );
    assert.ok(!summaryOf('shape').includes('undefined'));
  });

  it('applies tiers, success and a value compare, and follows All or Any with its sentence', async () => {
    const { route } = await openEditor('strike');
    await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
    assert.ok(mentions($('[data-iterative-effect-footnote]').textContent, `${I}.WhenFootAll`));
    assert.ok(
      Boolean(
        $('[data-iterative-effect-footnote]').compareDocumentPosition(
          $('[data-iterative-effect-rules]')
        ) & Node.DOCUMENT_POSITION_FOLLOWING
      ),
      'the footnote sits above the workpiece rules'
    );
    $('[data-iterative-effect-outcome="hit"]').click();
    await settle();
    assert.deepEqual(route.actionDraft.effects[0].when.checkOutcomeIds, ['hit']);
    await press('[data-iterative-effect="shape"] [data-iterative-effect-success="no"]');
    assert.equal(route.actionDraft.effects[0].when.success, false);
    await press('[data-iterative-effect-compare-add]');
    assert.deepEqual(route.actionDraft.effects[0].when.value, { op: '>=', value: 0 });
    await press('[data-iterative-effect-combine="any"]');
    assert.equal(route.actionDraft.effects[0].when.combine, 'any');
    assert.ok(mentions($('[data-iterative-effect-footnote]').textContent, `${I}.WhenFootAny`));
    await press('[data-iterative-effect-compare-clear]');
    await press('[data-iterative-effect-success="any"]');
    $('[data-iterative-effect-outcome="hit"]').click();
    await settle();
    assert.deepEqual(
      route.actionDraft.effects[0].when,
      { combine: 'any' },
      'emptied keys are dropped'
    );
  });

  it('edits the effect line and its workpiece rules', async () => {
    const { route } = await openEditor('strike');
    await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
    await press('[data-iterative-effect-op="set"]');
    assert.equal(route.actionDraft.effects[0].op, 'set');
    chooseSelectOption(
      editor.target,
      '[data-iterative-effect="shape"] [data-iterative-effect-counter]',
      'counter:heat'
    );
    await settle();
    assert.equal(route.actionDraft.effects[0].target.counterId, 'heat');
    await type(
      '[data-iterative-effect="shape"] [data-iterative-amount="effect"]',
      '@counter.heat + 1'
    );
    assert.equal(route.actionDraft.effects[0].amount, '@counter.heat + 1');
    await press('[data-iterative-effect-rules] [data-rule-row-preset="rule"]');
    assert.equal(route.actionDraft.effects[0].when.rules.length, 1);
    assert.ok(
      !$('[data-iterative-effect-rules] [data-counter-rules-combine]'),
      'the effect owns the combine'
    );
  });

  it('adds, reorders and removes effects, minting ids and handing focus to the adder', async () => {
    const { route } = await openEditor('strike');
    await press('[data-iterative-add-effect]');
    await press('[data-iterative-add-effect]');
    assert.deepEqual(
      route.actionDraft.effects.map((held) => held.id),
      ['shape', 'effect', 'effect2']
    );
    assert.equal(
      $('[data-iterative-effect="effect2"] .fabricate-sortable-list-body').hidden,
      false,
      'the new effect opens'
    );
    await press('[data-iterative-effect="effect"] [data-sortable-move="up"]');
    assert.deepEqual(
      route.actionDraft.effects.map((held) => held.id),
      ['effect', 'shape', 'effect2']
    );
    await press('[data-iterative-effect-remove="shape"]');
    assert.deepEqual(
      route.actionDraft.effects.map((held) => held.id),
      ['effect', 'effect2']
    );
    assert.ok(
      document.activeElement === $('[data-iterative-add-effect]'),
      'removing hands focus to the adder'
    );
  });

  it('says there are no effects, and offers to add one', async () => {
    await openEditor('quench');
    assert.ok(mentions($('[data-iterative-effects-empty]').textContent, `${I}.EffectsEmpty`));
    assert.ok(Boolean($('[data-iterative-add-effect]')));
  });

  it('names a collapsed effect with a fault under its row, and each mark once', async () => {
    const { route } = await openEditor('strike');
    route.editAction((d) => {
      d.effects[0].target.counterId = 'ore';
    });
    await settle();
    const row = $('[data-iterative-effect="shape"]');
    assert.equal(row.querySelectorAll('[data-issue-code="iterativeUnknownCounter"]').length, 1);
    await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
    assert.equal(
      row.querySelectorAll('[data-issue-code="iterativeUnknownCounter"]').length,
      1,
      'opening moves the mark into the body'
    );
  });

  it('creates a category, joins it to the draft and blocks an exact repeat', async () => {
    const { route } = await openEditor('strike');
    await type('#iterative-action-new-category', 'forging');
    assert.ok(
      $('.manager-vocabulary-hint.is-danger').textContent.includes(
        copyOf('CategoryExists', { name: LIBRARY.actions[0].categories[0] })
      )
    );
    assert.equal($('[data-vocabulary-add]').disabled, true);
    await type('#iterative-action-new-category', 'Forgin');
    assert.ok(
      $('.manager-vocabulary-hint.is-warning').textContent.includes(
        copyOf('CategoryDidYouMean', { name: LIBRARY.actions[0].categories[0] })
      )
    );
    await type('#iterative-action-new-category', 'Tempering');
    $('[data-vocabulary-add]').click();
    await settle();
    assert.deepEqual(route.actionDraft.categories, ['Forging', 'Tempering']);
    await type('#iterative-action-new-category', 'tempering');
    assert.equal(
      $('[data-vocabulary-add]').disabled,
      true,
      'the created category is now a candidate'
    );
  });

  describe('the every-category note', () => {
    const note = '[data-iterative-categories-all]';
    const noCategories = () => {
      const library = structuredClone(LIBRARY);
      for (const held of library.actions) delete held.categories;
      return library;
    };

    it('reads the draft label once every category the system uses is on the action', async () => {
      const { route } = await openEditor('strike');
      assert.ok(!$(note), 'Forging of Forging and Fire is chosen: partly chosen shows no note');
      route.editAction((d) => {
        d.categories = ['Forging', 'Fire'];
      });
      await settle();
      assert.equal($(note).textContent.trim(), copyOf('CategoriesAll', { label: STRIKE }));
      await type('[data-iterative-action-label]', 'Hammer');
      assert.equal($(note).textContent.trim(), copyOf('CategoriesAll', { label: 'Hammer' }));
    });

    it('leaves the Add enabled, below the picker, and drops the note when a category is removed', async () => {
      const { route } = await openEditor('strike');
      route.editAction((d) => {
        d.categories = ['Forging', 'Fire'];
      });
      await settle();
      const add = $('[data-iterative-category-add]');
      assert.equal(add.disabled, false);
      assert.ok(add.compareDocumentPosition($(note)) & Node.DOCUMENT_POSITION_FOLLOWING);
      route.editAction((d) => {
        d.categories = ['Forging'];
      });
      await settle();
      assert.ok(!$(note));
    });

    it('reaches the note through the picker, each category option carrying its hook', async () => {
      await openEditor('strike');
      await press('[data-iterative-category-add]');
      const fire = document.querySelector(
        '.fabricate-set-picker-popover [data-popover-option="Fire"]'
      );
      assert.ok(
        fire,
        'the Fire option carries data-popover-option, which the View Lab case drives'
      );
      fire.click();
      await settle();
      document.querySelector('.fabricate-set-picker-popover [data-set-picker-apply]').click();
      await settle();
      assert.equal($(note).textContent.trim(), copyOf('CategoriesAll', { label: STRIKE }));
    });

    it('removes a category at once from its token’s cross', async () => {
      const { route } = await openEditor('strike');
      route.editAction((d) => {
        d.categories = ['Forging', 'Fire'];
      });
      await settle();
      await press(
        '[data-iterative-action-categories] [data-set-picker-token="Fire"] [data-chip-remove]'
      );
      assert.deepEqual(route.actionDraft.categories, ['Forging']);
      assert.ok(!$(note));
    });

    it('is hidden when the system has no category at all, which still reads None.', async () => {
      await openEditor('quench', { library: noCategories() });
      assert.ok(!$(note));
      assert.ok(Boolean($('[data-iterative-categories-none]')));
    });
  });

  it('opens the icon picker and writes the chosen glyph', async () => {
    const { route } = await openEditor('strike');
    await press('[data-iterative-action-icon] .essence-icon-picker-trigger');
    const option = document.querySelector('.essence-icon-picker-option');
    assert.ok(Boolean(option), 'the picker opens its list');
    option.click();
    await settle();
    assert.ok(
      typeof route.actionDraft.icon === 'string' && route.actionDraft.icon.startsWith('fa')
    );
  });

  it('confirms a delete by listing the steps and rules that name the action, escaped', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[1].availability = {
      combine: 'all',
      rules: [{ source: 'previousAction', actionIds: ['strike'] }],
    };
    const { route, calls } = await openEditor('strike', { library });
    assert.equal(await route.deleteAction(), true);
    const [dialog] = calls.dialogs;
    assert.equal(dialog.title, copyOf('DeleteActionTitle', { name: STRIKE }));
    assert.ok(dialog.content.includes('data-iterative-delete-uses="action"'));
    const step = copyOf('UseStep', { recipe: RECIPES[0].name, step: RECIPES[0].steps[0].name });
    const lines = [
      copyOf('UseRule', { name: QUENCH }),
      copyOf('UseRule', { name: CHAIN }),
      step,
    ].map((line) => `<li>${esc(line)}</li>`);
    assert.deepEqual(
      [...dialog.content.matchAll(/<li>.*?<\/li>/g)].map((match) => match[0]),
      lines,
      'each use is a line, in order'
    );
    assert.ok(dialog.content.includes(lines.join('')), 'lines are adjacent, no separator');
    assert.ok(
      dialog.content.startsWith(
        `<p>${esc(copyOf('DeleteActionUsed', { name: STRIKE, count: lines.length }))}</p>`
      )
    );
    const escapedName = CHAIN.replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    assert.ok(dialog.content.includes(escapedName), 'its name is escaped');
    assert.ok(!dialog.content.includes('<i>'), 'its name is escaped');
    assert.ok(dialog.content.includes(esc(copyOf('DeleteActionConsequence'))));
    assert.deepEqual(
      [dialog.yes.label, dialog.no.label],
      [copyOf('DeleteActionConfirm'), rendered('FABRICATE.Admin.Manager.Cancel')]
    );
    assert.deepEqual(
      calls.updates.at(-1)[1].iterative.actions.map((held) => held.id),
      ['quench', 'chain']
    );
    assert.equal(route.hasEditableAction, false, 'a deleted action leaves the editor');
  });

  it('confirms an unused delete with no list, and keeps the action when the GM cancels', async () => {
    const { route, calls } = await openEditor('quench', { answer: false });
    assert.equal(await route.deleteAction(), false);
    const { content } = calls.dialogs[0];
    assert.ok(!content.includes('<ul'));
    assert.equal(content, `<p>${esc(copyOf('DeleteActionUnused', { name: QUENCH }))}</p>`);
    assert.ok(!mentions(content, `${I}.DeleteActionConsequence`));
    assert.equal(calls.updates.length, 0);
  });

  it('leads a single use with the singular sentence', async () => {
    const library = structuredClone(LIBRARY);
    library.actions[2].availability = { combine: 'all', rules: [] };
    const { route, calls } = await openEditor('strike', { library });
    await route.deleteAction();
    const { content } = calls.dialogs[0];
    assert.ok(content.startsWith(`<p>${esc(copyOf('DeleteActionUsedOne', { name: STRIKE }))}</p>`));
    assert.equal(content.match(/<li>/g).length, 1);
  });

  it('does not duplicate a dirty draft, and duplicates a clean one under a new id', async () => {
    const { route } = await openEditor('strike');
    await type('[data-iterative-action-label]', 'Strike twice');
    assert.equal(await route.duplicateAction(), false);
    await route.saveAction();
    assert.equal(await route.duplicateAction(), true);
    assert.ok(
      editor.ctx.live.get('system').iterative.actions.some((held) => held.id === 'strikeTwiceCopy')
    );
  });

  it('opens no editor for an action id the library does not hold', () => {
    const { route, calls } = makeRoute();
    route.openAction('ghost');
    assert.deepEqual(calls.views, [], 'no route is entered');
    assert.equal(route.actionDraft, null);
  });

  it('mints an id from the label when a new draft is first saved', async () => {
    const { route, calls } = await openEditor(null);
    assert.equal(route.isNewAction, true);
    await type('[data-iterative-action-label]', 'Draw out');
    assert.equal(await route.saveAction(), true);
    assert.equal(calls.updates[0][1].iterative.actions.at(-1).id, 'drawOut');
    assert.equal(route.isNewAction, false);
  });

  it('is read-only, drawing only its Notice, when the library is newer than this build', async () => {
    const { calls } = await openEditor(null, {
      library: { ...LIBRARY, version: ITERATIVE_LIBRARY_VERSION + 1 },
    });
    assert.ok(Boolean($('[data-iterative-unsupported-notice]')));
    assert.equal($$('[data-iterative-section]').length, 0);
    assert.equal(calls.updates.length, 0);
  });

  describe('status effects and the Active status rule', () => {
    const STATUSES = [
      { id: 'roaring', label: 'Roaring', maxStacks: 1 },
      { id: 'veneration', label: 'Veneration', maxStacks: 2 },
    ];
    const withStatuses = (effects = []) => {
      const library = structuredClone(LIBRARY);
      library.statuses = STATUSES;
      library.actions[1].effects = effects;
      return library;
    };
    const STATUS_EFFECT = (extra = {}) =>
      effect('kindle', {
        target: { kind: 'status', statusId: 'roaring' },
        op: 'apply',
        amount: '2',
        ...extra,
      });
    const [ROARING, VENERATION] = STATUSES.map((held) => held.label);
    const applyUntil = copyOf('EffectSummaryApplyUntil', { status: ROARING });
    const ROW = '[data-iterative-effect="kindle"]';
    const openKindle = async (effects = [STATUS_EFFECT()], library = withStatuses(effects)) => {
      const ctx = await openEditor('quench', { library });
      await press(`${ROW} [data-sortable-disclosure]`);
      return ctx;
    };
    const panelOptions = () => [
      ...document.querySelectorAll('.fabricate-select-popover [data-popover-option]'),
    ];

    it('lists counters then statuses as counter:<id> and status:<id>, with their hints', async () => {
      await openKindle([effect('kindle')]);
      openSelectPanel(editor.target, `${ROW} [data-iterative-effect-counter]`);
      assert.deepEqual(
        panelOptions().map((option) => option.getAttribute('data-popover-option')),
        ['counter:heat', 'counter:temper', 'status:roaring', 'status:veneration']
      );
      const hints = panelOptions().map(
        (option) => option.querySelector('.fabricate-select-hint')?.textContent
      );
      const [counterHint, statusHint] = [copyOf('TargetCounterHint'), copyOf('TargetStatusHint')];
      assert.deepEqual(hints, [counterHint, counterHint, statusHint, statusHint]);
    });

    it('offers counters only, and no Active status source, while the system has no statuses', async () => {
      const library = withStatuses([effect('kindle')]);
      library.statuses = [];
      await openKindle([effect('kindle')], library);
      openSelectPanel(editor.target, `${ROW} [data-iterative-effect-counter]`);
      assert.deepEqual(
        panelOptions().map((option) => option.getAttribute('data-popover-option')),
        ['counter:heat', 'counter:temper']
      );
      await press(`${ROW} [data-iterative-effect-counter]`);
      await press(`${ROW} [data-iterative-effect-rules] [data-rule-row-preset="rule"]`);
      openSelectPanel(
        editor.target,
        `${ROW} [data-iterative-effect-rules] [data-counter-rule-source]`
      );
      const sources = panelOptions().map((option) => option.getAttribute('data-popover-option'));
      assert.ok(sources.includes('previousAction'), 'the other sources are still offered');
      assert.ok(!sources.includes('status'));
    });

    it('offers the Active status source once the system has statuses', async () => {
      await openKindle([effect('kindle')]);
      await press(`${ROW} [data-iterative-effect-rules] [data-rule-row-preset="rule"]`);
      openSelectPanel(
        editor.target,
        `${ROW} [data-iterative-effect-rules] [data-counter-rule-source]`
      );
      assert.ok(
        panelOptions()
          .map((option) => option.getAttribute('data-popover-option'))
          .includes('status')
      );
    });

    it('treats a blank or whitespace-only duration as until removed', async () => {
      const { route } = await openKindle();
      await type(`${ROW} [data-iterative-amount="effect"]`, ' '.repeat(3));
      assert.equal(route.actionDraft.effects[0].amount, '');
      assert.ok($(ROW).textContent.includes(applyUntil));
      await type(`${ROW} [data-iterative-amount="effect"]`, '2 ');
      assert.equal(route.actionDraft.effects[0].amount, '2 ', 'a real value is kept as typed');
    });

    it('draws no option for a status effect with an empty status id', async () => {
      await openKindle([STATUS_EFFECT({ target: { kind: 'status', statusId: '' } })]);
      openSelectPanel(editor.target, `${ROW} [data-iterative-effect-status]`);
      assert.ok(
        panelOptions().every((option) => option.getAttribute('data-popover-option') !== 'status:')
      );
    });

    it('switches a counter effect to a status, applying it for 3 sessions, and back', async () => {
      const { route } = await openKindle([effect('kindle')]);
      chooseSelectOption(
        editor.target,
        `${ROW} [data-iterative-effect-counter]`,
        'status:veneration'
      );
      await settle();
      assert.deepEqual($state_snapshot(route.actionDraft.effects[0]).target, {
        kind: 'status',
        statusId: 'veneration',
      });
      assert.equal(route.actionDraft.effects[0].op, 'apply');
      assert.equal(route.actionDraft.effects[0].amount, '3');
      assert.ok($(`${ROW} [data-iterative-effect-status-op="apply"].is-active`));
      assert.ok(!$(`${ROW} [data-iterative-effect-op]`), 'no counter operation beside a status');
      assert.equal(
        $(`${ROW} [data-iterative-amount="effect"]`).getAttribute('aria-label'),
        copyOf('EffectDurationLabel', { status: VENERATION })
      );
      assert.ok(
        mentions($(`${ROW} [data-iterative-effect-line]`).textContent, `${I}.EffectLasting`)
      );
      assert.ok(
        $(ROW).textContent.includes(
          copyOf('EffectSummaryApplyFor', { status: VENERATION, amount: 3 })
        )
      );
      chooseSelectOption(editor.target, `${ROW} [data-iterative-effect-status]`, 'counter:heat');
      await settle();
      const back = route.actionDraft.effects[0];
      assert.deepEqual($state_snapshot(back).target, { kind: 'counter', counterId: 'heat' });
      assert.deepEqual([back.op, back.amount], ['add', '1']);
    });

    it('clears and hides the amount on Remove, and leaves a blank duration as until removed', async () => {
      const { route } = await openKindle();
      assert.ok($(`${ROW} [data-iterative-amount="effect"]`));
      await press(`${ROW} [data-iterative-effect-status-op="remove"]`);
      assert.equal(route.actionDraft.effects[0].op, 'remove');
      assert.equal(route.actionDraft.effects[0].amount, '');
      assert.ok(!$(`${ROW} [data-iterative-amount]`), 'Remove draws no duration');
      assert.ok($(ROW).textContent.includes(copyOf('EffectSummaryRemove', { status: ROARING })));
      await press(`${ROW} [data-iterative-effect-status-op="apply"]`);
      assert.equal(route.actionDraft.effects[0].amount, '');
      assert.ok($(ROW).textContent.includes(applyUntil));
      await type(`${ROW} [data-iterative-amount="effect"]`, '1');
      assert.ok($(ROW).textContent.includes(copyOf('EffectSummaryApplyOne', { status: ROARING })));
      assert.ok(
        !$(ROW).textContent.includes(
          copyOf('EffectSummaryApplyFor', { status: ROARING, amount: 1 })
        )
      );
    });

    it('writes a status target as statusId and never a counterId', async () => {
      const { route } = await openKindle();
      chooseSelectOption(
        editor.target,
        `${ROW} [data-iterative-effect-status]`,
        'status:veneration'
      );
      await settle();
      const target = $state_snapshot(route.actionDraft.effects[0].target);
      assert.deepEqual(target, { kind: 'status', statusId: 'veneration' });
      assert.ok(!('counterId' in target));
    });

    it('marks a status the library lacks on the Select, with the sentence', async () => {
      await openKindle([STATUS_EFFECT({ target: { kind: 'status', statusId: 'ghost' } })]);
      assert.equal($(`${ROW} [data-iterative-effect-status]`).getAttribute('aria-invalid'), 'true');
      assert.ok(
        mentions(
          $(`${ROW} [data-issue-code="iterativeUnknownStatus"]`).textContent,
          `${I}.FaultUnknownStatus`
        )
      );
    });

    it('offers Active status in an effect rule and an availability rule, writing notIn', async () => {
      const library = withStatuses([STATUS_EFFECT()]);
      const { route } = await openKindle([STATUS_EFFECT()], library);
      await press(`${ROW} [data-iterative-effect-rules] [data-rule-row-preset="rule"]`);
      assert.ok(route.actionDraft.effects[0].when.rules.length === 1);
      const rules = route.actionDraft.effects[0].when.rules;
      assert.equal(rules[0].source, 'counter');
      route.editAction((draft) => {
        draft.effects[0].when.rules = [{ source: 'status', op: 'in', statusIds: ['roaring'] }];
        draft.availability.rules = [{ source: 'status', op: 'in', statusIds: ['roaring'] }];
      });
      await settle();
      const picked = (selector) => $(selector).closest('[data-counter-rule]').textContent;
      assert.ok(
        picked(`${ROW} [data-iterative-effect-rules] [data-counter-rule-statuses]`).includes(
          'Roaring'
        )
      );
      assert.ok(
        picked('[data-iterative-availability] [data-counter-rule-statuses]').includes('Roaring')
      );
      const polarity = '[data-iterative-availability] [data-counter-rule-polarity]';
      assert.ok($(polarity));
      chooseSelectOption(editor.target, polarity, 'notIn');
      await settle();
      assert.equal(route.actionDraft.availability.rules[0].op, 'notIn');
      assert.ok(
        !$('[data-iterative-availability] [data-issue-code]'),
        'a known status carries no mark'
      );
    });
  });

  describe('the Circumstance rule source and tokens', () => {
    const withCircumstances = (state = 'circumstancesOn', rules = []) => {
      const library = LAB_CIRCUMSTANCE_STATES[state](structuredClone(LIBRARY));
      library.actions[1].availability.rules = rules;
      return library;
    };
    const AVAILABILITY = '[data-iterative-availability]';
    const RULE = `${AVAILABILITY} [data-counter-rule="0"]`;
    const panelOptions = () => [
      ...document.querySelectorAll('.fabricate-select-popover [data-popover-option]'),
    ];
    const offered = (selector) => {
      openSelectPanel(editor.target, selector);
      return panelOptions().map((option) => option.getAttribute('data-popover-option'));
    };
    const GOOD = { source: 'circumstance', op: 'in', circumstanceIds: ['good'] };

    it('offers Circumstance while on, writing an is rule, then is not, through its picker', async () => {
      const { route } = await openEditor('quench', { library: withCircumstances() });
      await press(`${AVAILABILITY} [data-rule-row-preset="rule"]`);
      assert.ok(offered(`${RULE} [data-counter-rule-source]`).includes('circumstance'));
      const option = panelOptions().find(
        (entry) => entry.getAttribute('data-popover-option') === 'circumstance'
      );
      assert.equal(
        option.querySelector('.fabricate-select-hint')?.textContent,
        copyOf('SourceCircumstanceHint')
      );
      chooseSelectOption(editor.target, `${RULE} [data-counter-rule-source]`, 'circumstance');
      await settle();
      assert.deepEqual($state_snapshot(route.actionDraft.availability.rules[0]), {
        source: 'circumstance',
        op: 'in',
        circumstanceIds: [],
      });
      assert.ok($(`${RULE} [data-counter-rule-circumstances]`), 'the picker is drawn');
      assert.deepEqual(offered(`${RULE} [data-counter-rule-polarity]`), ['in', 'notIn']);
      assert.deepEqual(
        panelOptions().map((entry) => entry.textContent.trim()),
        [copyOf('RuleCircumstanceIn'), copyOf('RuleCircumstanceNotIn')]
      );
      chooseSelectOption(editor.target, `${RULE} [data-counter-rule-polarity]`, 'notIn');
      await settle();
      assert.equal(route.actionDraft.availability.rules[0].op, 'notIn');
    });

    it('names a chosen circumstance in the rule, with no mark, as readiness agrees', async () => {
      await openEditor('quench', { library: withCircumstances('circumstancesOn', [GOOD]) });
      assert.ok($(RULE).textContent.includes('Good'));
      assert.ok(!$(`${AVAILABILITY} [data-issue-code]`), 'a known circumstance carries no mark');
      assert.deepEqual(expectedIssues(), []);
    });

    it('marks a circumstance the list lacks, as readiness does', async () => {
      const ghost = { ...GOOD, circumstanceIds: ['ghost'] };
      await openEditor('quench', { library: withCircumstances('circumstancesOn', [ghost]) });
      assert.ok(
        mentions(
          $(`${AVAILABILITY} [data-issue-code="iterativeUnknownCircumstance"]`).textContent,
          `${I}.FaultUnknownCircumstance`
        )
      );
      assert.deepEqual(
        expectedIssues().map((issue) => issue.code),
        ['iterativeUnknownCircumstance']
      );
    });

    it('offers no Circumstance source while off', async () => {
      await openEditor('quench', { library: withCircumstances('circumstancesOff') });
      await press(`${AVAILABILITY} [data-rule-row-preset="rule"]`);
      assert.ok(!offered(`${RULE} [data-counter-rule-source]`).includes('circumstance'));
    });

    it('keeps a rule that reads the source while off named, with a warning', async () => {
      await openEditor('quench', { library: withCircumstances('circumstancesOff', [GOOD]) });
      const source = $(`${RULE} [data-counter-rule-source]`);
      assert.equal(source.textContent.trim(), copyOf('SourceCircumstance'));
      assert.notEqual(source.getAttribute('aria-invalid'), 'true', 'a warning, not an error');
      const mark = $(`${AVAILABILITY} [data-issue-code="iterativeCircumstanceRuleWhileOff"]`);
      assert.ok(mark.classList.contains('is-warning'));
      assert.ok(offered(`${RULE} [data-counter-rule-source]`).includes('circumstance'));
    });

    const tokensOf = (scope) =>
      $$(`${scope} .fab-expr-token, ${scope} [role="group"] button`).map((token) =>
        token.textContent.trim()
      );

    it('offers no token buttons under a cost or an effect amount, circumstances on or off', async () => {
      await openEditor('strike', { library: withCircumstances() });
      assert.deepEqual(tokensOf('[data-iterative-cost]'), []);
      await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
      assert.ok(Boolean($('[data-iterative-effect="shape"] [data-iterative-amount="effect"]')));
      assert.deepEqual(tokensOf('[data-iterative-effect="shape"]'), []);
      await openEditor('strike', { library: withCircumstances('circumstancesOff') });
      await press('[data-iterative-effect="shape"] [data-sortable-disclosure]');
      assert.deepEqual(tokensOf('[data-iterative-effect="shape"]'), []);
    });

    const AMOUNT_MARK = (code) =>
      `[data-iterative-cost] .manager-iterative-amount [data-issue-code="${code}"]`;

    it('marks a cost amount reading a missing circumstance under the amount, as readiness does', async () => {
      const { route } = await openEditor('strike', { library: withCircumstances() });
      await type('[data-iterative-amount="cost"]', '@circumstance.ghost');
      assert.ok(
        mentions(
          $(AMOUNT_MARK('iterativeUnknownCircumstance')).textContent,
          `${I}.FaultUnknownCircumstance`
        )
      );
      assert.ok(
        expectedIssues().some((issue) => issue.code === 'iterativeUnknownCircumstance'),
        'readiness raises it'
      );
      assert.equal(route.actionHeading.issueCount, 1, 'the notice it is marked below counts it');
      assert.ok($('[data-iterative-blocking-notice]'));
    });

    it('warns under a cost amount that reads a circumstance while they are off', async () => {
      await openEditor('strike', { library: withCircumstances('circumstancesOff') });
      await type('[data-iterative-amount="cost"]', '@circumstance.good');
      const mark = $(AMOUNT_MARK('iterativeCircumstanceRuleWhileOff'));
      assert.ok(mark.classList.contains('is-warning'), 'a warning');
      assert.ok(!$(AMOUNT_MARK('iterativeUnknownCircumstance')), 'a known id is not unknown');
    });
  });

  describe('the in-progress note', () => {
    const run = (actionIds, craftingSystemId = 'ironworks') => ({
      recipeId: 'r-blade',
      craftingSystemId,
      actionIds,
    });
    const note = () => $('[data-iterative-in-progress]');

    it('heads the editor with the workpieces that can use the action, singular for one', async () => {
      await openEditor('strike', {
        runs: [
          run(['strike']),
          run(['strike', 'quench']),
          run(['quench']),
          run(['strike'], 'other'),
        ],
      });
      assert.ok(note() === $('[data-iterative-editor]').firstElementChild, 'the first child');
      assert.equal(note().dataset.iterativeInProgress, '2');
      assert.equal(
        note().textContent.trim(),
        copyOf('ActionInProgress', { count: 2, name: STRIKE })
      );
      await editor.close();

      await openEditor('quench', { runs: [run(['quench'])] });
      assert.equal(note().textContent.trim(), copyOf('ActionInProgressOne', { name: QUENCH }));
    });

    it('is absent at zero, and on a new draft', async () => {
      await openEditor('chain', { runs: [run(['strike'])] });
      assert.ok(!note(), 'no run can use Chain');
      await editor.close();

      // A run naming the new draft's empty id, so only the new-draft rule keeps the note away.
      await openEditor(null, { runs: [run([''])] });
      assert.equal(editor.ctx.route.actionDraft.id, '');
      assert.ok(!note(), 'a new draft has no workpieces');
    });
  });

  describe('Character prerequisites', () => {
    const TRAINED = {
      id: 'trained',
      name: 'Trained crafter',
      path: 'skills.crafting.rank',
      op: 'gte',
      value: 1,
    };
    const RANKED = { id: 'ranked', name: 'Ranked smith', path: 'rank', op: 'gte', value: 2 };
    let held;
    let world = [TRAINED, RANKED];
    before(() => {
      held = globalThis.game.fabricate;
      globalThis.game.fabricate = {
        getCharacterLibrariesStore: () => ({
          isSeeded: () => true,
          listCharacterPrerequisites: () => world,
        }),
      };
    });
    afterEach(() => {
      world = [TRAINED, RANKED];
    });
    after(() => {
      globalThis.game.fabricate = held;
    });

    const gated = (prerequisiteIds) => ({
      library: {
        ...LIBRARY,
        actions: LIBRARY.actions.map((held) =>
          held.id === 'strike' ? { ...held, prerequisiteIds } : held
        ),
      },
    });
    const card = '[data-iterative-action-prerequisites]';
    const popover = (selector) =>
      document.querySelector(`.fabricate-set-picker-popover ${selector}`);
    async function pick(id) {
      await press(`${card} [data-iterative-prerequisites-add]`);
      popover(`[data-popover-option="${id}"]`).click();
      await settle();
      popover('[data-set-picker-apply]').click();
      await settle();
    }

    it('offers the world library through a SetPicker, never a Typeahead, staged until Save', async () => {
      const { route, calls } = await openEditor('strike');
      assert.ok(Boolean($(`${card} .fabricate-set-picker`)), 'the picker is a SetPicker');
      assert.ok(!$(`${card} [class*="fabricate-typeahead"]`), 'no Typeahead draws it');
      assert.equal(
        $(`${card} [data-iterative-prerequisites-empty]`).textContent.trim(),
        copyOf('PrerequisitesEmpty')
      );
      await pick('trained');
      assert.deepEqual($state_snapshot(route.actionDraft).prerequisiteIds, ['trained']);
      assert.ok(Boolean($(`${card} [data-set-picker-token="trained"]`)));
      assert.ok(!$(`${card} [data-iterative-prerequisites-empty]`));
      assert.equal(calls.updates.length, 0, 'the choice is staged');
      assert.equal(await route.saveAction(), true);
      const saved = calls.updates[0][1].iterative.actions.find((entry) => entry.id === 'strike');
      assert.deepEqual(saved.prerequisiteIds, ['trained']);
    });

    it('keeps the Add enabled when every prerequisite is chosen, since its panel also removes', async () => {
      const { route } = await openEditor('strike', gated(['trained', 'ranked']));
      const add = $(`${card} [data-iterative-prerequisites-add]`);
      assert.equal(add.disabled, false);
      assert.ok(!add.hasAttribute('aria-disabled'));
      await press(`${card} [data-iterative-prerequisites-add]`);
      popover('[data-popover-option="ranked"]').click();
      await settle();
      popover('[data-set-picker-apply]').click();
      await settle();
      assert.deepEqual($state_snapshot(route.actionDraft).prerequisiteIds, ['trained']);
      await press(`${card} [data-set-picker-token="trained"] [data-chip-remove]`);
      assert.ok(
        !('prerequisiteIds' in $state_snapshot(route.actionDraft)),
        'an emptied list drops the key'
      );
    });

    it('draws an unknown id as a danger notice with Remove, never a token, and blocks on it', async () => {
      const { route } = await openEditor('strike', gated(['trained', 'gone']));
      assert.ok(!$('[data-set-picker-token="gone"]'), 'no raw token');
      assert.ok(Boolean($(`${card} [data-set-picker-token="trained"]`)));
      const notice = $(
        `${card} [data-iterative-prerequisite-missing="gone"] .fab-notice.is-danger`
      );
      assert.ok(Boolean(notice), 'the danger notice');
      const [title, gone] = [
        copyOf('PrerequisiteGoneTitle', { id: 'gone' }),
        copyOf('PrerequisiteGone'),
      ];
      assert.ok(notice.textContent.includes(title) && notice.textContent.includes(gone));
      assert.ok(notice.textContent.indexOf(title) < notice.textContent.indexOf(gone), 'id first');
      assert.equal($('[data-iterative-blocking-notice]').dataset.issueCount, '1');
      assert.ok(
        route.actionBlockingIssues.some((issue) => issue.code === 'iterativeUnknownPrerequisite')
      );

      await pick('ranked');
      assert.deepEqual(
        $state_snapshot(route.actionDraft).prerequisiteIds,
        ['trained', 'ranked', 'gone'],
        'a picker change keeps the unknown id'
      );
      await press(`[data-iterative-prerequisite-missing="gone"] .fab-notice-button`);
      assert.deepEqual($state_snapshot(route.actionDraft).prerequisiteIds, ['trained', 'ranked']);
      assert.ok(!$('[data-iterative-prerequisite-missing]'));
      assert.ok(!$('[data-iterative-blocking-notice]'));
    });

    it('offers Manage prerequisites, opening the world library, when the world defines none', async () => {
      world = [];
      const { calls } = await openEditor('strike');
      assert.ok(!$(`${card} .fabricate-set-picker`));
      assert.ok(Boolean($(`${card} [data-iterative-prerequisites-none]`)));
      await press(`${card} [data-iterative-prerequisites-manage]`);
      assert.equal(calls.views.at(-1), 'world-prerequisites');
      assert.equal(
        $(`${card} [data-iterative-prerequisites-none]`).textContent.trim(),
        rendered('FABRICATE.Admin.Manager.Tools.Editor.NoPrerequisites')
      );
    });

    it('judges a legacy-only id against the raw union the authority reads, so it never blocks', async () => {
      world = [];
      const legacy = { id: 'legacy', name: 'Old guild mark', path: 'rank', op: 'gte', value: 2 };
      const { route } = await openEditor('strike', {
        ...gated(['legacy']),
        prerequisiteLibrary: [legacy],
      });
      assert.ok(Boolean($(`${card} [data-set-picker-token="legacy"]`)), 'the picker knows it');
      assert.ok(!$('[data-iterative-prerequisite-missing]'));
      assert.ok(
        route.actionIssues.every((issue) => issue.code !== 'iterativeUnknownPrerequisite'),
        'the staged issues accept it'
      );
      assert.ok(!$('[data-iterative-blocking-notice]'), 'and the blocking alert counts nothing');
      assert.ok(!(route.actionBlocking.get('strike') > 0), 'nor does the Actions browser chip');
    });

    it('says anyone can take it only while no prerequisite, known or gone, is named', async () => {
      await openEditor('strike', gated(['gone']));
      assert.ok(Boolean($(`${card} [data-iterative-prerequisite-missing="gone"]`)));
      assert.ok(!$(`${card} [data-iterative-prerequisites-empty]`), 'a gone id still gates it');
    });

    it('puts the Counters rules before the Character Prerequisites', async () => {
      await openEditor('strike');
      const rules = $('[data-iterative-availability]');
      const prerequisites = $(card);
      assert.ok(rules.compareDocumentPosition(prerequisites) & Node.DOCUMENT_POSITION_FOLLOWING);
    });

    it('labels the Add by its key and describes each Remove by its id', async () => {
      await openEditor('strike', gated(['gone']));
      assert.equal(
        $(`${card} [data-iterative-prerequisites-add]`).textContent.trim(),
        copyOf('PrerequisitesAdd')
      );
      const remove = $('[data-iterative-prerequisite-missing="gone"] .fab-notice-button');
      const described = document.querySelector(`#${remove.getAttribute('aria-describedby')}`);
      assert.equal(
        described.textContent.trim(),
        copyOf('PrerequisiteGoneRemoveDescription', { id: 'gone' })
      );
    });

    it('moves focus to the next gone notice after Remove, then to the Add', async () => {
      await openEditor('strike', gated(['gone', 'lost']));
      await press('[data-iterative-prerequisite-missing="gone"] .fab-notice-button');
      assert.ok(
        document.activeElement ===
          $('[data-iterative-prerequisite-missing="lost"] .fab-notice-button'),
        'focus is on the next notice'
      );
      await press('[data-iterative-prerequisite-missing="lost"] .fab-notice-button');
      assert.ok(
        document.activeElement === $(`${card} [data-iterative-prerequisites-add]`),
        'focus falls back to the Add'
      );
    });
  });

  describe('CounterRuleList, as recipe authoring will mount it', () => {
    let List;
    let host;
    let listMounted;

    const RULES = [
      { source: 'counter', counterId: 'heat', op: '>=', value: 1 },
      { source: 'sessionCount', op: '<', value: 4 },
    ];

    before(async () => {
      List = await managerComponent('src/ui/svelte/apps/manager/iterative/CounterRuleList.svelte');
    });

    afterEach(() => {
      if (listMounted) unmount(listMounted);
      listMounted = null;
      host?.remove();
    });

    function mountList(props) {
      host = document.createElement('div');
      host.className = 'fabricate-manager';
      document.body.appendChild(host);
      listMounted = mount(List, {
        target: host,
        props: {
          rules: RULES,
          counterSources: [{ id: 'heat', label: 'Heat' }],
          text: keyedText,
          ...props,
        },
      });
      flushSync();
      return host;
    }
    const joiners = () =>
      [...host.querySelectorAll('[data-counter-rules-joiner]')].map((word) =>
        word.textContent.trim()
      );
    const adder = () => host.querySelector('[data-rule-row-preset="rule"]').textContent.trim();

    it('draws every rule title as a connective', () => {
      mountList({});
      const titles = [...host.querySelectorAll(':scope [data-counter-rule] [data-rule-row-title]')];
      assert.equal(titles.length, RULES.length);
      assert.ok(titles.every((title) => title.classList.contains('is-connective')));
    });

    it('draws a joiner word before every rule after the first when its caller owns the combine', () => {
      mountList({ combineControl: false, joiner: 'and' });
      assert.deepEqual(joiners(), [copyOf('JoinerAnd')]);
      unmount(listMounted);
      host.remove();
      mountList({ combineControl: false, joiner: 'or' });
      assert.deepEqual(joiners(), [copyOf('JoinerOr')]);
    });

    it('draws no joiner by default, and none beside its own combine control', () => {
      mountList({ combineControl: false });
      assert.deepEqual(joiners(), []);
      unmount(listMounted);
      host.remove();
      mountList({ joiner: 'and' });
      assert.deepEqual(joiners(), [], 'the All/Any control already says how they combine');
      assert.ok(Boolean(host.querySelector('[data-counter-rules-combine]')));
    });

    it('relabels the adder, and keeps "Rule" by default', () => {
      const adderLabel = 'Condition';
      mountList({ adderLabel });
      assert.equal(adder(), adderLabel);
      unmount(listMounted);
      host.remove();
      mountList({});
      assert.equal(adder(), copyOf('AddRule'));
    });

    it('keeps a rule on a counter it no longer tracks, worded for the step, with its remove control', () => {
      mountList({ counterSources: [{ id: 'temper', label: 'Temper' }], sourceScope: 'step' });
      assert.equal(host.querySelectorAll('[data-counter-rule]').length, 2, 'no rule is dropped');
      const line = host.querySelector('[data-issue-code="iterativeUnknownCounter"]');
      assert.equal(
        line.textContent.trim(),
        copyOf('RuleCounterUntracked', { counter: RULES[0].counterId })
      );
      assert.ok(
        Boolean(host.querySelector(':scope [data-counter-rule="0"] [data-rule-row-remove]'))
      );
      assert.ok(
        host
          .querySelector(':scope [data-counter-rule="0"] [data-counter-rule-source]')
          .textContent.includes('heat'),
        'the stored id is drawn as the source'
      );
    });

    it('writes a rule that is not an object back as it was when another rule is edited', () => {
      const changes = [];
      mountList({
        rules: ['junk', RULES[1]],
        onChange: (next) => {
          changes.push(next);
        },
      });
      chooseSelectOption(host, '[data-counter-rule="1"] [data-counter-rule-op]', '>=');
      flushSync();
      assert.equal(changes.length, 1);
      assert.equal(changes[0].rules[0], 'junk', 'the authored rule is untouched');
      assert.equal(changes[0].rules[1].op, '>=');
    });

    it('takes its counters from its caller, so a narrowed list marks a counter it no longer offers', () => {
      mountList({ counterSources: [{ id: 'temper', label: 'Temper' }] });
      assert.ok(host.querySelector('[data-issue-code="iterativeUnknownCounter"]'));
    });
  });
});
