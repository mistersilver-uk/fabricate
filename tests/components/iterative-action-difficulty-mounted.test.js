/**
 * The Action Difficulty picker and its two homes: the Action editor's Check card and
 * the recipe Overview's Action difficulty card, each driven through its own controls over the
 * routed check's tiers.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

import {
  BAND_TONES,
  paintBandTone,
} from '../../src/ui/svelte/apps/manager/checks/checkBandModel.js';
import { ironworksWorld } from '../helpers/ironworksWorld.js';
import { createActionEditorHarness, settle } from '../helpers/iterativeActionEditorHarness.js';
import { craftingAction as action } from '../helpers/iterativeAttemptFixtures.js';
import { installKeyedI18n, mentions, rendered } from '../helpers/localizedCopy.js';
import { setInputValue } from '../helpers/manager/managerQueries.js';
import { chooseSelectOption } from '../helpers/select-control.js';

import { disposeManagerSuite, managerComponent } from './manager-mounted-shared.js';

const CARD = 'src/ui/svelte/apps/manager/recipe/iterative/IterativeActionDifficulty.svelte';
const PICK = '[data-iterative-difficulty-select]';
const CUSTOM = 'input[data-iterative-difficulty-custom]';

const LIBRARY = Object.freeze({
  version: 2,
  counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
  actions: [action('strike', 'Strike', { check: 'roll' }), action('quench', 'Quench')],
});
const OUTCOMES = [
  { id: 'failure', name: 'Failure', dc: -10, success: false },
  { id: 'success', name: 'Success', dc: 0, success: true },
];
const RELATIVE = Object.freeze({
  type: 'relative',
  rollFormula: '1d20',
  dc: 12,
  thresholdMode: 'meet',
  tiers: [
    { id: 'delicate', name: 'Delicate', dc: 16, adjustment: 2, successes: 3 },
    { id: 'rough', name: 'Rough', dc: 8, adjustment: -3, successes: 1 },
  ],
  relativeOutcomes: OUTCOMES,
  fixedOutcomes: [],
});
const withEvaluation = (evaluation) => ({ ...RELATIVE, evaluation });
const ADJUST = (adjustmentKind) =>
  withEvaluation({ target: { source: 'attribute', expression: '@str', adjustmentKind } });
const COUNT = withEvaluation({ product: 'count', pool: { die: 10, base: '4', required: 2 } });
const UNDER = withEvaluation({ direction: 'under' });
const FIXED = { type: 'fixed', rollFormula: '1d20', fixedOutcomes: [] };
const OFF = { enabled: false, landingOutcomeId: 'success' };

const D = 'FABRICATE.Admin.Manager.Iterative.Difficulty';
const RD = 'FABRICATE.Admin.Manager.Recipe.Iterative.Difficulty';
const unitCopy = (name) => rendered(`${D}.Unit${name}`);
const valueCopy = (name, value) => rendered(`${D}.Value${name}`, { value });
const dormantCopy = (value) => rendered(`${D}.Dormant`, { value });
const flat = (element) => element.textContent.replaceAll(/\s+/g, ' ').trim();

let restoreI18n;
const useKeyedCopy = () => {
  restoreI18n ??= installKeyedI18n({ fillSlots: true });
};

const editor = createActionEditorHarness(
  { library: LIBRARY, routed: RELATIVE, recipes: [] },
  { text: (key) => game.i18n.localize(key) }
);
const { $, $$, press } = editor;
const open = (routed, { id = 'strike', check, difficulty } = {}) => {
  const library = structuredClone(LIBRARY);
  if (check) library.check = check;
  if (difficulty) library.actions[0].difficulty = difficulty;
  return editor.open(id, { routed, library });
};
const draftDifficulty = (ctx) =>
  JSON.parse(JSON.stringify(ctx.route.actionDraft.difficulty ?? null));
const choose = async (value) => {
  chooseSelectOption(editor.target, PICK, value);
  await settle();
};
const typeCustom = async (value, selector = CUSTOM) => {
  setInputValue($(selector), value);
  $(selector).dispatchEvent(new Event('blur'));
  await settle();
};

describe('Action editor: the difficulty field', () => {
  before(async () => {
    await editor.load();
    useKeyedCopy();
  });
  afterEach(() => editor.close());

  it('moves Default to a tier to Custom to a tier, dropping the custom value', async () => {
    const ctx = await open(RELATIVE);
    assert.equal($('[data-iterative-difficulty]').dataset.iterativeDifficulty, 'system');
    assert.ok($(CUSTOM).disabled, 'the Stepper is enabled only on Custom');
    await choose('delicate');
    assert.deepEqual(draftDifficulty(ctx), { tierId: 'delicate' });
    assert.equal($('[data-iterative-difficulty]').dataset.iterativeDifficultyTier, 'delicate');
    assert.ok($(CUSTOM).disabled);
    await choose('__custom');
    assert.deepEqual(draftDifficulty(ctx), { dc: 16 }, 'Custom starts from the shown tier');
    assert.ok(!$(CUSTOM).disabled, 'Custom enables the Stepper');
    await typeCustom('20');
    assert.deepEqual(draftDifficulty(ctx), { dc: 20 });
    await choose('rough');
    assert.deepEqual(draftDifficulty(ctx), { tierId: 'rough' }, 'the custom value is dropped');
    await choose('__default');
    assert.equal(draftDifficulty(ctx), null, 'Default clears the difficulty');
  });

  it('writes successes between 1 and 20 under a count', async () => {
    const ctx = await open(COUNT);
    assert.ok($('[data-iterative-difficulty][data-iterative-difficulty-field="successes"]'));
    await choose('__custom');
    assert.deepEqual(draftDifficulty(ctx), { successes: 2 });
    await typeCustom('0');
    assert.equal(draftDifficulty(ctx).successes, 1, 'the floor is 1');
    await typeCustom('99');
    assert.equal(draftDifficulty(ctx).successes, 20, 'the ceiling is 20');
    assert.deepEqual(Object.keys(draftDifficulty(ctx)), ['successes']);
  });

  it('writes dc, never another field, for a Target', async () => {
    const ctx = await open(UNDER);
    assert.ok($('[data-iterative-difficulty][data-iterative-difficulty-field="target"]'));
    await choose('__custom');
    assert.deepEqual(draftDifficulty(ctx), { dc: 12 });
  });

  it('keeps a multiplier above zero and shows the adjustment example', async () => {
    const ctx = await open(ADJUST('multiply'));
    assert.ok($('[data-iterative-difficulty][data-iterative-difficulty-field="adjustment"]'));
    assert.ok($('[data-iterative-difficulty-example]'), 'an adjustment check draws its example');
    await choose('__custom');
    assert.equal(draftDifficulty(ctx).adjustment, 1, 'a multiplier starts at ×1');
    await typeCustom('0');
    assert.ok(draftDifficulty(ctx).adjustment > 0, 'a multiplier is above zero');
    assert.deepEqual(Object.keys(draftDifficulty(ctx)), ['adjustment']);
  });

  it('keeps the difficulty when the action switches to No check, and draws no field', async () => {
    const ctx = await open(RELATIVE, { difficulty: { tierId: 'delicate' } });
    await press('[data-iterative-check-option="none"]');
    assert.deepEqual(
      draftDifficulty(ctx),
      { tierId: 'delicate' },
      'the pick is inert, not cleared'
    );
    assert.ok(!$('[data-iterative-difficulty-pick]'));
  });

  it('draws bands and the outcome ladder as the shared primitives, never a table or a listbox', async () => {
    await open(RELATIVE);
    const ladder = $('[data-iterative-difficulty-outcomes]');
    assert.ok(ladder.hasAttribute('data-outcome-ladder'), 'an OutcomeLadder');
    assert.deepEqual(
      $$('[data-iterative-difficulty-outcomes] [data-outcome-tier]').map(
        (tier) => tier.dataset.outcomeTier
      ),
      ['failure', 'success']
    );
    assert.ok(!$('[role="table"], table, select'), 'no bespoke table or native select');
    assert.equal($(PICK).getAttribute('aria-haspopup'), 'listbox', 'the shared Select');
    assert.ok($('[data-outcome-band-strip], [data-iterative-difficulty-bands]'), 'the band strip');
  });

  it('paints its bands only with the shared band ramp', async () => {
    await open(RELATIVE);
    const ramp = BAND_TONES.map((tone) => paintBandTone(tone).color);
    const fills = $$('[data-iterative-difficulty-bands] [style*="--fab-band-strip-fill"]').map(
      (band) => /--fab-band-strip-fill:\s*(.+?);/.exec(band.getAttribute('style'))[1].trim()
    );
    assert.ok(fills.length > 0, 'the strip draws painted bands');
    for (const fill of fills) assert.ok(ramp.includes(fill), `${fill} is not on the shared ramp`);
  });

  it('names a kept custom value in its own format and marks an unknown tier', async () => {
    await open(RELATIVE, { difficulty: { successes: 3 } });
    assert.equal(
      flat($('[data-iterative-difficulty-dormant]')),
      dormantCopy(valueCopy('Successes', 3))
    );
    assert.ok(!$('[data-iterative-difficulty-pick] [data-iterative-difficulty-dormant]'));
    await editor.close();
    await open(COUNT, { difficulty: { dc: 14 } });
    assert.equal(flat($('[data-iterative-difficulty-dormant]')), dormantCopy(valueCopy('Dc', 14)));
    await editor.close();
    await open(ADJUST('multiply'), { difficulty: { dc: 14 } });
    assert.equal(flat($('[data-iterative-difficulty-dormant]')), dormantCopy(valueCopy('Dc', 14)));
    await editor.close();
    await open(RELATIVE, { difficulty: { adjustment: 1.5 } });
    assert.equal(flat($('[data-iterative-difficulty-dormant]')), dormantCopy('+1.5'));
    await editor.close();
    await open(RELATIVE, { difficulty: { tierId: 'gone' } });
    assert.ok(
      $('[data-iterative-section="check"] [data-issue-code="iterativeUnknownDifficultyTier"]')
    );
  });

  it('words a kept success count in the singular at 1 and the plural from 2', async () => {
    const shown = async (successes) => {
      await open(RELATIVE, { difficulty: { successes } });
      const text = flat($('[data-iterative-difficulty-dormant]'));
      await editor.close();
      return text;
    };
    assert.equal(await shown(1), dormantCopy(rendered(`${D}.ValueSuccessOne`)));
    assert.equal(await shown(2), dormantCopy(valueCopy('Successes', 2)));
  });

  it('carries a kept value through every write and clears it only with the difficulty', async () => {
    const ctx = await open(RELATIVE, { difficulty: { successes: 3 } });
    await choose('delicate');
    assert.deepEqual(draftDifficulty(ctx), { tierId: 'delicate', successes: 3 });
    await choose('__custom');
    assert.deepEqual(draftDifficulty(ctx), { successes: 3, dc: 16 });
    await typeCustom('20');
    assert.deepEqual(draftDifficulty(ctx), { successes: 3, dc: 20 });
    await choose('__default');
    assert.deepEqual(
      draftDifficulty(ctx),
      { successes: 3 },
      'Default keeps what the check ignores'
    );
  });

  it('marks a multiplier at zero as invalid for the kind, and keeps the Stepper above zero', async () => {
    const ctx = await open(ADJUST('multiply'), { difficulty: { adjustment: 0 } });
    assert.ok(
      $('[data-iterative-section="check"] [data-issue-code="iterativeDifficultyInvalidForKind"]')
    );
    assert.equal($(PICK).getAttribute('aria-invalid'), 'true');
    // The multiplier Stepper is formatted, so its aria-valuemin comes from the stops, not its floor.
    // Zero never parses as a multiplier; a positive value below the floor is what the Stepper's
    // own minimum clamps, so pin that write.
    await typeCustom('2');
    await typeCustom('0.001');
    assert.equal(draftDifficulty(ctx).adjustment, 0.01, 'the Stepper floors a multiplier at 0.01');
  });

  it('names the Select with its caption and draws the shared Select, not a bespoke listbox', async () => {
    await open(RELATIVE);
    assert.ok($(PICK).classList.contains('fabricate-select-trigger'), 'the Select trigger');
    assert.ok($(PICK).closest('.fabricate-select'), 'inside the Select root');
    const caption = $('[data-iterative-difficulty-section] .manager-iterative-caption label');
    assert.equal(caption.getAttribute('for'), $(PICK).id);
    assert.equal(caption.textContent.trim(), rendered(`${D}.FieldTitle`, { unit: unitCopy('Dc') }));
    assert.ok(!$('p.manager-iterative-difficulty-title'));
  });

  it('stands the caption and its hint, the picker and notes in a Well, then bands and ladder', async () => {
    await open(RELATIVE, { difficulty: { tierId: 'gone', successes: 3 } });
    const section = $('[data-iterative-difficulty-section]');
    const well = section.querySelector(':scope > .fab-well');
    assert.ok(Boolean(well), 'the field opens with a Well');
    for (const hook of [
      '.manager-iterative-caption',
      PICK,
      '[data-iterative-difficulty-dormant]',
    ]) {
      assert.ok(Boolean(well.querySelector(hook)), `${hook} stands in the well`);
    }
    assert.ok(Boolean(well.querySelector('[data-issue-code="iterativeUnknownDifficultyTier"]')));
    const caption = well.querySelector('.manager-iterative-caption');
    const hint = caption.querySelector('[data-iterative-difficulty-hint]');
    assert.ok(Boolean(hint), 'the hint is the caption block’s second line, inside the well');
    assert.equal(caption.lastElementChild, hint);
    assert.ok(
      caption.compareDocumentPosition(well.querySelector(PICK)) & Node.DOCUMENT_POSITION_FOLLOWING,
      'the picker follows the caption and its hint'
    );
    const order = [...section.children].map((child) =>
      ['fab-well', 'iterativeDifficultyBands', 'iterativeDifficultyOutcomes'].find(
        (mark) => child.classList.contains(mark) || mark in child.dataset
      )
    );
    assert.deepEqual(order.filter(Boolean), [
      'fab-well',
      'iterativeDifficultyBands',
      'iterativeDifficultyOutcomes',
    ]);
  });

  it('describes the picker by its fault, when it has one, then by the hint', async () => {
    await open(RELATIVE);
    const hintId = $('[data-iterative-difficulty-hint]').id;
    assert.ok(hintId, 'the hint carries an id');
    assert.equal($(PICK).getAttribute('aria-describedby'), hintId);
    await editor.close();
    await open(RELATIVE, { difficulty: { tierId: 'gone' } });
    const hint = $('[data-iterative-difficulty-hint]').id;
    assert.equal(
      $(PICK).getAttribute('aria-describedby'),
      `${hint.replace(/-hint$/, '-fault')} ${hint}`
    );
    assert.ok(Boolean($(`[id="${hint.replace(/-hint$/, '-fault')}"]`)), 'the fault id resolves');
  });

  it('names what the number is under each unit', async () => {
    const hints = [
      [RELATIVE, 'FieldHintDc'],
      [UNDER, 'FieldHintTarget'],
      [COUNT, 'FieldHintSuccesses'],
      [ADJUST('add'), 'FieldHintAdjustmentAdd'],
      [ADJUST('multiply'), 'FieldHintAdjustmentMultiply'],
    ];
    for (const [routed, hint] of hints) {
      await open(routed);
      assert.equal(
        $('[data-iterative-difficulty-hint]').textContent.trim(),
        rendered(`${D}.${hint}`)
      );
      await editor.close();
    }
  });

  it('says only the difficulty is set per action under a relative check, not a fixed one', async () => {
    await open(RELATIVE);
    const relativeNote = 'FABRICATE.Admin.Manager.Iterative.CheckRollsNoteRelative';
    assert.ok(mentions($('[data-iterative-check-note]').textContent, relativeNote));
    await editor.close();
    await open(FIXED);
    assert.ok(!mentions($('[data-iterative-check-note]').textContent, relativeNote));
  });

  it('draws no control for a fixed or unusable check, and a note while the check is off', async () => {
    await open(FIXED);
    assert.equal($('[data-iterative-section="check"]').dataset.iterativeDifficultyAnchor, 'fixed');
    assert.ok(!$('[data-iterative-difficulty-pick]'));
    await editor.close();
    await open({ ...FIXED, rollFormula: '' });
    assert.equal(
      $('[data-iterative-section="check"]').dataset.iterativeDifficultyAnchor,
      'unusable'
    );
    await editor.close();
    await open(RELATIVE, { check: OFF });
    assert.ok($('[data-iterative-section="check"] [data-iterative-check-off-note]'));
    assert.ok(!$('[data-iterative-difficulty-pick]'), 'no difficulty is drawn while off');
  });
});

const world = (state) => {
  const { content, system } = ironworksWorld({ library: state });
  const recipes = Object.fromEntries(
    content.recipes.map((recipe) => [recipe.id, structuredClone(recipe)])
  );
  return { routed: system.craftingCheck.routed, library: system.iterative, recipes };
};

after(() => {
  restoreI18n?.();
  return disposeManagerSuite();
});

let Card;
let mounted;
let target;
const $c = (selector) => target.querySelector(selector);
const ROW = (id) => `[data-iterative-action-difficulty-row="${id}"]`;

/** Mounts the card on recipe `id` of `state`; `live` holds the draft and the check's switch. */
async function mountCard(state, id, { draft = {}, routed: given } = {}) {
  const { routed: own, library, recipes } = world(state);
  const routed = given ?? own;
  const live = new SvelteMap([
    ['recipe', { ...recipes[id], ...draft }],
    ['check', library.check ?? null],
  ]);
  const patches = [];
  const iterative = {
    actions: library.actions,
    routedCheck: routed,
    get iterativeCheck() {
      return live.get('check');
    },
  };
  target = document.createElement('div');
  target.className = 'fabricate-manager';
  document.body.appendChild(target);
  mounted = mount(Card, {
    target,
    props: {
      get recipe() {
        return live.get('recipe');
      },
      iterative,
      onUpdateRecipe: (patch) => {
        patches.push(structuredClone(patch));
        live.set('recipe', { ...live.get('recipe'), ...patch });
      },
    },
  });
  await settle();
  return { live, patches, library };
}

const actionLabel = (state, id) => world(state).library.actions.find((a) => a.id === id).label;
const tierName = (state, id) => world(state).routed.tiers.find((tier) => tier.id === id).name;
const last = (patches) => patches.at(-1).iterative.actionDifficulty;
const rowOf = (patches, actionId) => last(patches).find((entry) => entry.actionId === actionId);
const pickIn = (id) => `${ROW(id)} ${PICK}`;
async function chooseIn(selector, value) {
  chooseSelectOption(target, selector, value);
  await settle();
}

/** The adder stays focusable, refuses to open, and is described by its visible `reason` key. */
function assertAdderRefuses(state, reason) {
  const adder = $c('[data-iterative-action-difficulty-add]');
  assert.ok(Boolean(adder), 'the adder is still drawn');
  assert.ok(!adder.disabled, 'never natively disabled, so it keeps focus');
  assert.equal(adder.getAttribute('aria-disabled'), 'true');
  const note = $c(`[data-iterative-action-difficulty-add-reason="${state}"]`);
  assert.equal(note.textContent.trim(), rendered(reason));
  assert.equal(adder.getAttribute('aria-describedby'), note.id);
  adder.click();
  flushSync();
  assert.notEqual(adder.getAttribute('aria-expanded'), 'true', 'it refuses to open');
  assert.ok(!document.querySelector('.fabricate-select-popover'), 'and lists nothing');
}

describe('Recipe Overview: the Action difficulty card', () => {
  before(async () => {
    Card = await managerComponent(CARD);
    useKeyedCopy();
  });
  afterEach(() => {
    if (mounted) unmount(mounted);
    mounted = null;
    target?.remove();
  });

  it('says every action uses its own difficulty when there are no overrides', async () => {
    await mountCard('checkNoTiers', 'iw-r-blade');
    assert.ok($c('[data-iterative-action-difficulty] [data-iterative-action-difficulty-empty]'));
  });

  it('moves a row between a tier and Custom through its picker and Stepper', async () => {
    const { patches, library } = await mountCard('checkTiered', 'iw-r-blade');
    const actionsBefore = structuredClone(library.actions);
    assert.ok($c(ROW('strike')));
    await chooseIn(pickIn('strike'), 'delicate');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { tierId: 'delicate' });
    await chooseIn(pickIn('strike'), '__custom');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { dc: 16 });
    setInputValue($c(`${ROW('strike')} ${CUSTOM}`), '21');
    await settle();
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { dc: 21 });
    await chooseIn(pickIn('strike'), 'rough');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { tierId: 'rough' });
    assert.deepEqual(library.actions, actionsBefore, 'an override write never touches an action');
  });

  it('draws an override row in the adjustment unit and writes a difficulty tier or a custom adjustment through it', async () => {
    const { patches } = await mountCard('checkAdjust', 'iw-r-blade');
    const field = `${ROW('strike')} [data-iterative-difficulty-field="adjustment"]`;
    assert.ok(Boolean($c(field)), 'the lab case asserts this selector');
    assert.ok(!$c(`${ROW('strike')} [data-iterative-difficulty-field="dc"]`), 'not a DC');
    await chooseIn(pickIn('strike'), 'delicate');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { tierId: 'delicate' });
    await chooseIn(pickIn('strike'), '__custom');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { adjustment: 2 });
  });

  it('writes a custom adjustment of zero as 0, not as unset, and reads it back as 0', async () => {
    const { patches } = await mountCard('checkAdjust', 'iw-r-blade');
    await chooseIn(pickIn('strike'), '__custom');
    const custom = $c(`${ROW('strike')} ${CUSTOM}`);
    setInputValue(custom, '0');
    custom.dispatchEvent(new Event('blur'));
    await settle();
    const written = rowOf(patches, 'strike').difficulty.adjustment;
    assert.ok(Object.is(written, 0), `the recipe stores 0, not ${written}`);
    assert.equal($c(`${ROW('strike')} ${CUSTOM}`).value, '0');
  });

  it('names each control by unit and action, and ties a fault to its Select', async () => {
    const iterative = {
      actionDifficulty: [{ actionId: 'strike', difficulty: { tierId: 'gone' } }],
    };
    await mountCard('checkTiered', 'iw-r-hinge', { draft: { iterative } });
    const trigger = $c(pickIn('strike'));
    const rowName = rendered(`${RD}.RowLabel`, {
      unit: unitCopy('Dc'),
      action: actionLabel('checkTiered', 'strike'),
    });
    assert.equal(trigger.getAttribute('aria-label'), rowName);
    assert.equal($c(`${ROW('strike')} ${CUSTOM}`).getAttribute('aria-label'), rowName);
    const fault = $c(`${ROW('strike')} [data-issue-code="iterativeUnknownDifficultyTier"]`);
    assert.ok(fault.id);
    assert.equal(trigger.getAttribute('aria-describedby'), fault.id);
    assert.equal(trigger.getAttribute('aria-invalid'), 'true');
  });

  it('names a kept value on the row and carries it through the row’s writes', async () => {
    const iterative = { actionDifficulty: [{ actionId: 'strike', difficulty: { successes: 3 } }] };
    const { patches } = await mountCard('checkTiered', 'iw-r-hinge', { draft: { iterative } });
    assert.equal(
      flat($c(`${ROW('strike')} [data-iterative-difficulty-dormant]`)),
      dormantCopy(valueCopy('Successes', 3))
    );
    await chooseIn(pickIn('strike'), 'delicate');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { tierId: 'delicate', successes: 3 });
    await chooseIn(pickIn('strike'), '__default');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { successes: 3 });
  });

  it('is hidden over a fixed check', async () => {
    const { routed } = world('checkTiered');
    await mountCard('checkTiered', 'iw-r-blade', { routed: { ...routed, type: 'fixed' } });
    assert.ok(!$c('[data-iterative-action-difficulty]'));
  });

  it('stops overriding an action, writing only the recipe', async () => {
    const { patches } = await mountCard('checkTiered', 'iw-r-blade');
    const stop = $c('[data-iterative-action-difficulty-stop="strike"]');
    assert.equal(
      stop.getAttribute('aria-label'),
      rendered(`${RD}.Stop`, { action: actionLabel('checkTiered', 'strike') })
    );
    await pressEl(stop);
    assert.deepEqual(last(patches), []);
    assert.deepEqual(Object.keys(patches.at(-1)), ['iterative']);
  });

  it('offers only rolling, allowed, un-overridden actions, and none once all are overridden', async () => {
    const { patches, library } = await mountCard('checkTiered', 'iw-r-blade');
    const actionsBefore = structuredClone(library.actions);
    assertAdderRefuses('covered', `${RD}.Empty`);
    unmount(mounted);
    mounted = null;
    target.remove();
    const offeredBy = async (actions) => {
      const hinge = world('checkTiered').recipes['iw-r-hinge'];
      const iterative = {
        ...hinge.iterative,
        actionDifficulty: [],
        step: { ...hinge.iterative.step, actions },
      };
      await mountCard('checkTiered', 'iw-r-hinge', { draft: { iterative } });
      chooseSelectOptionPanel('[data-iterative-action-difficulty-add]');
      const offered = [
        ...document.querySelectorAll('.fabricate-select-popover [data-popover-option]'),
      ].map((option) => option.dataset.popoverOption);
      unmount(mounted);
      mounted = null;
      target.remove();
      return offered.slice(1);
    };
    // The adder's own first row is its "+ Override an action" sentinel, never an action.
    assert.deepEqual(await offeredBy({ mode: 'all' }), ['stoke', 'strike'], 'Quench never rolls');
    assert.deepEqual(await offeredBy({ mode: 'only', actionIds: ['stoke'] }), ['stoke']);
    assert.equal(patches.length, 0, 'opening the adder writes nothing');
    assert.deepEqual(library.actions, actionsBefore, 'the library is never touched');
  });

  it('keeps the adder, refusing, when no action the steps allow rolls the check', async () => {
    const { patches } = await mountCard('checkAdderNone', 'iw-r-blade');
    assertAdderRefuses('none-rolls', `${RD}.AddNone`);
    assert.equal(patches.length, 0);
  });

  it('prefills an added override from the resolution without it, under a Check tier and without one', async () => {
    const { patches } = await mountCard('checkTiered', 'iw-r-hinge');
    await chooseIn('[data-iterative-action-difficulty-add]', 'strike');
    assert.deepEqual(rowOf(patches, 'strike').difficulty, { tierId: 'delicate' }, 'the Check tier');
    unmount(mounted);
    mounted = null;
    target.remove();
    const second = await mountCard('checkNoTiers', 'iw-r-blade');
    await chooseIn('[data-iterative-action-difficulty-add]', 'strike');
    assert.deepEqual(rowOf(second.patches, 'strike').difficulty, {}, 'the base');
  });

  it('reads the sub-line from the resolution without the override', async () => {
    await mountCard('checkTiered', 'iw-r-hinge', { draft: { checkTierId: 'rough' } });
    await chooseIn('[data-iterative-action-difficulty-add]', 'stoke');
    const detail = $c(`${ROW('stoke')} .fabricate-list-row-meta`).textContent;
    assert.equal(
      detail,
      rendered(`${RD}.DetailAction`, {
        label: tierName('checkTiered', 'delicate'),
        value: valueCopy('Dc', 16),
      }),
      'its own pick, not the Check tier'
    );
    assert.equal(
      $c(`${ROW('quench')} .fabricate-list-row-meta`).textContent,
      rendered(`${RD}.DetailCheckTier`, {
        tier: tierName('checkTiered', 'rough'),
        value: valueCopy('Dc', 8),
      })
    );
  });

  it('keeps a row for an action that does not roll, with a warning', async () => {
    await mountCard('checkTiered', 'iw-r-hinge');
    const fault = $c(`${ROW('quench')} .manager-iterative-fault`);
    assert.ok(fault.classList.contains('is-warning'));
    assert.equal(
      fault.textContent.trim(),
      rendered(`${RD}.Inert`, { action: actionLabel('checkTiered', 'quench') })
    );
  });

  it('is absent while the check is off, toggled in one mount, and with no usable check', async () => {
    const { live } = await mountCard('checkTiered', 'iw-r-blade');
    assert.ok($c('[data-iterative-action-difficulty]'));
    live.set('check', OFF);
    await settle();
    assert.ok(!$c('[data-iterative-action-difficulty]'), 'hidden while off');
    unmount(mounted);
    mounted = null;
    target.remove();
    await mountCard('noCheck', 'iw-r-blade');
    assert.ok(!$c('[data-iterative-action-difficulty]'), 'hidden with an unusable check');
  });
});

function chooseSelectOptionPanel(selector) {
  const trigger = $c(selector);
  assert.ok(Boolean(trigger), `${selector} is not on the page`);
  trigger.click();
  flushSync();
}

async function pressEl(element) {
  element.click();
  await tick();
  flushSync();
}
