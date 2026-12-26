/**
 * The gathering task check override card, mounted in the task editor: the one Stepper follows the
 * routed check's evaluation, names a kept override, reads the Player sees line, and says when the
 * check ignores the override under one DC for every attempt or fixed roll bands.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import {
  CHECKS,
  GATHERING,
  MEET,
  NO_ACTOR_NOTE,
  PLACEHOLDER,
  fixedOver,
  fixedUnder,
  keptAdjustment,
  keptDc,
  noCharacter,
  sourceValue,
  successesLine,
  underAt,
  unresolved,
} from '../helpers/gatheringTaskOverrideCopy.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-override-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

function clear(input) {
  input.value = '';
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
}

describe('the task check override follows the routed check evaluation', () => {
  const SUBJECT = 'Riverbed Ore';
  const EXPRESSION = '@skills.smith.level';
  const evaluation = ({ direction = 'under', source = 'attribute', kind = 'add' } = {}) => ({
    product: 'sum',
    direction,
    target: { source, expression: EXPRESSION, adjustmentKind: kind },
  });

  const CHARACTERS = {
    'actor-sera': { name: 'Sera Vane', rollData: { skills: { smith: { level: 12 } } } },
    'actor-idrin': { name: 'Idrin Ashfall', rollData: {} },
  };
  const SERA = CHARACTERS['actor-sera'].name;
  const IDRIN = CHARACTERS['actor-idrin'].name;
  const ROSTER = [
    { id: 'actor-sera', name: SERA, img: '' },
    { id: 'actor-idrin', name: IDRIN, img: '' },
  ];
  const seraValue = sourceValue(SERA, EXPRESSION, 12);

  async function mountOverride(task, config, roster = ROSTER) {
    const updates = [];
    let current = { id: 'task-1', name: SUBJECT, dropRows: [], ...task };
    const root = await harness.mount({
      task: current,
      activeTab: 'overview',
      resolutionMode: 'routed',
      checkConfig: { thresholdMode: 'meet', ...config },
      previewActors: roster,
      resolvePreviewCharacter: (id) => CHARACTERS[id] ?? null,
      onUpdateTask: (patch) => {
        updates.push(patch);
        current = { ...current, ...patch };
      },
    });
    const card = () => root.querySelector('[data-gathering-task-dc]');
    return {
      root,
      updates,
      card,
      sync: () => harness.setProps({ task: current }),
      heading: () => card().querySelector('h3').textContent.trim(),
      hint: () => card().querySelector('.fab-card-note').textContent.trim(),
      label: () => card().querySelector(':scope .manager-task-dc-field > span').textContent.trim(),
      input: () =>
        card().querySelector(
          '[data-gathering-task-dc-override], [data-gathering-task-adjustment-override]'
        ),
      kept: () =>
        root.querySelector('[data-gathering-task-override-kept]')?.textContent.trim() ?? '',
      sees: () =>
        card().querySelector('[data-override-player-sees-line]')?.textContent.trim() ?? '',
      note: () =>
        card().querySelector('[data-override-player-sees-note]')?.textContent.trim() ?? '',
      ignored: () => card().dataset.gatheringTaskOverrideIgnored ?? null,
      describedBy: () =>
        card()
          .querySelector(
            '[data-gathering-task-dc-override], [data-gathering-task-adjustment-override]'
          )
          .getAttribute('aria-describedby'),
      noteId: () => card().querySelector('[data-gathering-task-override-ignored-note]')?.id,
      ignoredNote: () =>
        card().querySelector('[data-gathering-task-override-ignored-note]')?.textContent.trim(),
      previewAs: async (actorId) => {
        card().querySelector('[data-override-preview-actor]').click();
        await harness.setProps({});
        root.querySelector(`[data-popover-option="${actorId}"]`).click();
        await harness.setProps({});
      },
    };
  }

  function commit(input, raw) {
    input.value = raw;
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    input.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    );
  }

  it('a roll-under fixed target labels the one field Target, with no preset Select', async () => {
    const view = await mountOverride(
      { dcOverride: null, adjustmentOverride: 2 },
      { evaluation: evaluation({ source: 'fixed' }) }
    );
    assert.equal(view.card().dataset.gatheringTaskOverrideField, 'dcOverride');
    assert.equal(view.heading(), localized(`${GATHERING}.TaskOverrideTarget`));
    assert.equal(view.hint(), rendered(`${GATHERING}.TaskOverrideTargetHint`, { cmp: MEET }));
    assert.equal(view.label(), localized(`${GATHERING}.TaskOverrideTargetLabel`));
    assert.equal(view.input().placeholder, PLACEHOLDER);
    assert.ok(!view.card().querySelector('.fabricate-select-trigger'), 'no preset Select');
    assert.equal(view.kept(), keptAdjustment('+2'));
    assert.ok(
      view.root
        .querySelector('[data-gathering-task-override-kept]')
        .classList.contains('manager-callout'),
      'the kept value is a standing Callout'
    );

    view.input().value = '12';
    view.input().dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    assert.deepEqual(view.updates.at(-1), { dcOverride: 12 }, 'it writes only the DC override');
    assert.equal(view.sees(), fixedUnder(SUBJECT, 15), 'the line read the system target');
    await view.sync();
    assert.equal(view.sees(), fixedUnder(SUBJECT, 12), 'and follows the override');
    assert.ok(
      !view.card().querySelector('[data-override-preview-actor]'),
      'a fixed target reads no one'
    );
    clear(view.input());
    assert.deepEqual(view.updates.at(-1), { dcOverride: null }, 'clearing restores the default');
  });

  it('a character value edits the adjustment override, keeping the dormant DC', async () => {
    const view = await mountOverride({ dcOverride: 15 }, { evaluation: evaluation() });
    assert.equal(view.card().dataset.gatheringTaskOverrideField, 'adjustmentOverride');
    assert.equal(view.heading(), localized(`${GATHERING}.TaskOverrideAdjustment`));
    assert.equal(view.hint(), localized(`${GATHERING}.TaskOverrideAddHint`));
    assert.equal(view.label(), localized(`${GATHERING}.TaskOverrideAdjustmentLabel`));
    assert.equal(view.input().value, '', 'unset reads the placeholder');
    assert.equal(view.input().placeholder, PLACEHOLDER);
    assert.equal(view.kept(), keptDc(15));

    assert.equal(view.sees(), noCharacter(SUBJECT, EXPRESSION));
    assert.equal(view.note(), NO_ACTOR_NOTE);
    await view.previewAs('actor-sera');
    assert.equal(view.sees(), underAt(SUBJECT, seraValue, 12));
    assert.equal(view.note(), '');

    commit(view.input(), '−2');
    assert.deepEqual(view.updates.at(-1), { adjustmentOverride: -2 });
    await view.sync();
    assert.equal(
      view.sees(),
      underAt(SUBJECT, `${seraValue}, −2`, 10),
      'the chosen character survives the edit'
    );
    assert.equal(view.input().value, '−2', 'the saved value reopens formatted');
    assert.ok(
      view.updates.every((patch) => !('dcOverride' in patch)),
      'the DC override is never written'
    );

    clear(view.input());
    view.input().dispatchEvent(new globalThis.Event('blur'));
    assert.deepEqual(view.updates.at(-1), { adjustmentOverride: null }, 'System default is null');
  });

  it('a multiplier is typed and kept exactly, never truncated', async () => {
    const view = await mountOverride(
      { adjustmentOverride: 0.7 },
      { evaluation: evaluation({ kind: 'multiply' }) }
    );
    assert.equal(view.hint(), localized(`${GATHERING}.TaskOverrideMultiplyHint`));
    assert.equal(view.input().value, '×0.7');
    commit(view.input(), '×½');
    assert.deepEqual(view.updates.at(-1), { adjustmentOverride: 0.5 });
    commit(view.input(), '0.65');
    assert.deepEqual(view.updates.at(-1), { adjustmentOverride: 0.65 });
  });

  it('a roll-high fixed DC names a kept adjustment', async () => {
    const view = await mountOverride(
      { dcOverride: 14, adjustmentOverride: -2 },
      { evaluation: evaluation({ direction: 'over', source: 'fixed' }) }
    );
    assert.equal(view.heading(), localized(`${GATHERING}.TaskDcOverrideTitle`));
    assert.equal(view.hint(), localized(`${GATHERING}.TaskDcRelativeHint`));
    assert.equal(view.label(), localized(`${GATHERING}.TaskDcOverride`));
    assert.equal(view.input().value, '14');
    assert.equal(view.kept(), keptAdjustment('−2'));
    assert.equal(view.sees(), fixedOver(SUBJECT, 14), 'every check shows the line');
    assert.equal(view.ignored(), null, 'the check reads the task’s own difficulty');
    assert.equal(view.describedBy(), null, 'nothing describes a read override');
  });

  it('one DC for every attempt keeps the override editable and says the check ignores it', async () => {
    const view = await mountOverride(
      { dcOverride: 14 },
      { dcScope: 'system', evaluation: evaluation({ direction: 'over', source: 'fixed' }) }
    );
    assert.equal(view.ignored(), 'system');
    assert.equal(view.ignoredNote(), localized(`${GATHERING}.TaskOverrideIgnoredSystem`));
    assert.equal(view.hint(), localized(`${GATHERING}.TaskOverrideIgnoredHint`));
    assert.ok(view.noteId(), 'the notice carries an id');
    assert.equal(view.describedBy(), view.noteId(), 'the stepper is described by the notice');
    assert.equal(view.input().value, '14', 'the kept override is still shown');
    assert.equal(view.sees(), fixedOver(SUBJECT, 15), 'the player sees the system’s DC');
    commit(view.input(), '9');
    assert.deepEqual(view.updates.at(-1), { dcOverride: 9 }, 'and it is still stored');
  });

  it('a fixed-range routed check is graded by its ranges, so it shows no Player sees line', async () => {
    const view = await mountOverride(
      { dcOverride: 14 },
      { type: 'fixed', evaluation: evaluation({ direction: 'over', source: 'fixed' }) }
    );
    assert.ok(Boolean(view.input()), 'the override itself still renders');
    assert.ok(!view.card().querySelector('[data-override-player-sees]'), 'no line, no picker');
    assert.equal(view.ignored(), 'fixed');
    assert.equal(view.ignoredNote(), localized(`${GATHERING}.TaskOverrideIgnoredFixed`));
    assert.equal(view.hint(), localized(`${GATHERING}.TaskOverrideIgnoredHint`));
    assert.ok(view.noteId(), 'the notice carries an id');
    assert.equal(view.describedBy(), view.noteId(), 'the stepper is described by the notice');
  });

  it('with no characters in the world the line names the formula and the picker offers only No actor', async () => {
    const view = await mountOverride({ adjustmentOverride: -2 }, { evaluation: evaluation() }, []);
    assert.equal(view.sees(), noCharacter(SUBJECT, `${EXPRESSION}, −2`));
    assert.equal(view.note(), NO_ACTOR_NOTE);
    view.card().querySelector('[data-override-preview-actor]').click();
    await harness.setProps({});
    const options = [...view.root.querySelectorAll('[data-popover-option]')].map(
      (option) => option.dataset.popoverOption
    );
    assert.deepEqual(options, ['no-actor']);
  });

  it('a character without the value is named rather than read as zero', async () => {
    const view = await mountOverride({ adjustmentOverride: -2 }, { evaluation: evaluation() });
    await view.previewAs('actor-idrin');
    assert.equal(view.sees(), unresolved(IDRIN, EXPRESSION));
    assert.equal(view.note(), '', 'a chosen character needs no note');
  });

  it('a kept override invalidated by a kind switch is marked invalid at the field', async () => {
    const view = await mountOverride(
      { adjustmentOverride: -2 },
      { evaluation: evaluation({ kind: 'multiply' }) }
    );
    assert.equal(view.input().getAttribute('aria-invalid'), 'true');
    const message = view.card().querySelector('[data-gathering-task-override-invalid]');
    assert.ok(Boolean(message), 'the field names the invalid override');
    assert.equal(message.textContent.trim(), localized(`${GATHERING}.TaskOverrideInvalidForKind`));
    assert.equal(view.input().getAttribute('aria-describedby'), message.id);
  });

  it('clears the invalid-field warning once the kept override suits its kind again', async () => {
    const view = await mountOverride(
      { adjustmentOverride: -2 },
      { evaluation: evaluation({ kind: 'multiply' }) }
    );
    assert.ok(Boolean(view.card().querySelector('[data-gathering-task-override-invalid]')));
    await harness.setProps({
      checkConfig: { thresholdMode: 'meet', evaluation: evaluation({ kind: 'add' }) },
    });
    assert.ok(
      !view.card().querySelector('[data-gathering-task-override-invalid]'),
      'an added adjustment of -2 is valid, so the warning clears'
    );
    assert.ok(!view.input().hasAttribute('aria-invalid'));
  });

  // A count check reads `successesOverride`; the retained target's overrides lie dormant.
  const countConfig = (required = 2) => ({
    evaluation: {
      ...evaluation(),
      product: 'count',
      direction: 'over',
      pool: { die: 6, base: '3', threshold: '5', required },
    },
  });
  const successesInput = (view) =>
    view.card().querySelector('[data-gathering-task-successes-override]');

  it('a count check edits the successes override in the one Stepper, with no presets', async () => {
    const view = await mountOverride({ dcOverride: 14, adjustmentOverride: -2 }, countConfig());
    assert.equal(view.card().dataset.gatheringTaskOverrideField, 'successesOverride');
    const OVERRIDES = `${CHECKS}.Count.Overrides`;
    assert.equal(view.heading(), localized(`${GATHERING}.TaskOverrideSuccessesTitle`));
    assert.equal(view.hint(), localized(`${OVERRIDES}.HintTask`));
    assert.equal(view.label(), localized(`${OVERRIDES}.Label`));
    assert.ok(!view.input(), 'neither dormant override is offered for editing');
    assert.equal(successesInput(view).placeholder, PLACEHOLDER);
    assert.equal(successesInput(view).getAttribute('aria-label'), localized(`${OVERRIDES}.Label`));
    assert.ok(!view.card().querySelector('.fabricate-select-trigger'), 'no preset Select');
    assert.equal(
      view.card().querySelectorAll('button').length,
      2,
      "the Stepper's own − and + are the card's only buttons, so no preset buttons"
    );
    assert.deepEqual(
      [...view.root.querySelectorAll('[data-gathering-task-override-kept]')].map((node) =>
        node.textContent.trim()
      ),
      [keptDc(14), keptAdjustment('−2')]
    );
    assert.equal(view.sees(), successesLine(SUBJECT, 2));

    commit(successesInput(view), '3');
    assert.deepEqual(view.updates.at(-1), { successesOverride: 3 }, 'it writes only the successes');
    await view.sync();
    assert.equal(view.sees(), successesLine(SUBJECT, 3), 'the line follows the override');
    view.card().querySelector(':scope .fab-stepper button:first-of-type').click();
    assert.deepEqual(view.updates.at(-1), { successesOverride: 2 }, 'the − button steps it down');
    await view.sync();
    clear(successesInput(view));
    assert.deepEqual(
      view.updates.at(-1),
      { successesOverride: null },
      'clearing restores the default'
    );
    assert.ok(
      view.updates.every((patch) => !('dcOverride' in patch) && !('adjustmentOverride' in patch)),
      'no dormant override is ever written or cleared'
    );
  });

  it('a count check names one success needed in the singular', async () => {
    const view = await mountOverride({}, countConfig(3));
    assert.equal(view.sees(), successesLine(SUBJECT, 3), "the check's own count by default");
    commit(successesInput(view), '1');
    await view.sync();
    assert.equal(view.sees(), successesLine(SUBJECT, 1));
  });
});

describe('the Difficulty source switch over the tier and the task’s own value', () => {
  const HARD = { id: 'tier-hard', name: 'Hard', dc: 19, adjustment: 3, successes: null };
  const FIXED_OVER = { product: 'sum', direction: 'over', target: { source: 'fixed' } };
  const TIERED = { dc: 15, thresholdMode: 'meet', tiers: [HARD], evaluation: FIXED_OVER };

  async function mountSource(task, { mode = 'routed', checkConfig = TIERED } = {}) {
    const updates = [];
    let current = { id: 'task-1', name: 'Fell a Tree', dropRows: [], ...task };
    const root = await harness.mount({
      task: current,
      activeTab: 'overview',
      resolutionMode: mode,
      checkConfig,
      gatheringCheck: { enabled: true, simple: checkConfig, routed: checkConfig },
      onUpdateTask: (patch) => {
        updates.push(patch);
        current = { ...current, ...patch };
      },
    });
    const radio = (value) => root.querySelector(`[data-gathering-task-dc-source="${value}"] input`);
    return {
      root,
      updates,
      radio,
      card: () => root.querySelector('[data-gathering-task-dc]'),
      choose: async (value) => {
        radio(value).checked = true;
        radio(value).dispatchEvent(new globalThis.Event('change', { bubbles: true }));
        await harness.setProps({});
      },
      sync: () => harness.setProps({ task: current }),
    };
  }

  // Re-choosing relies on `SegmentedControl` reporting only a change of value: the card adds no
  // guard of its own, so this pins that the primitive's guard still reaches it.
  it('writes nothing on mount, or when the source already chosen is chosen again', async () => {
    const tier = await mountSource({ checkTierId: HARD.id });
    assert.ok(tier.radio('tier').checked, 'a task with no value of its own reads its tier');
    await tier.choose('tier');
    harness.remount();
    const own = await mountSource({ checkTierId: HARD.id, dcOverride: 12 });
    assert.ok(own.radio('override').checked, 'a stored value reads as Override');
    await own.choose('override');
    assert.deepEqual([...tier.updates, ...own.updates], []);
    const stepper = own.root.querySelector('[data-gathering-task-dc-override]');
    assert.equal(Number(stepper.value), 12, 'the stored value is not reseeded from the tier');
  });

  it('seeds Override with the tier’s DC, else the system’s, and never touches the tier', async () => {
    const tier = await mountSource({ checkTierId: HARD.id });
    await tier.choose('override');
    assert.deepEqual(tier.updates, [{ dcOverride: HARD.dc }]);
    harness.remount();
    const none = await mountSource({});
    await none.choose('override');
    assert.deepEqual(none.updates, [{ dcOverride: TIERED.dc }]);
  });

  it('clears the value for the tier, and brings the same number back on Override', async () => {
    const view = await mountSource({ checkTierId: HARD.id, dcOverride: 12 });
    await view.choose('tier');
    assert.deepEqual(view.updates, [{ dcOverride: null }]);
    await view.sync();
    assert.ok(!view.root.querySelector('[data-gathering-task-dc-override]'), 'the stepper goes');
    await view.choose('override');
    assert.deepEqual(view.updates.at(-1), { dcOverride: 12 });
  });

  it('writes the field the check’s evaluation reads', async () => {
    const evaluation = {
      product: 'sum',
      direction: 'under',
      target: { source: 'attribute', expression: '@abilities.int.mod', adjustmentKind: 'add' },
    };
    const view = await mountSource(
      { checkTierId: HARD.id },
      { checkConfig: { ...TIERED, evaluation } }
    );
    await view.choose('override');
    assert.deepEqual(view.updates, [{ adjustmentOverride: HARD.adjustment }]);
  });

  it('seeds a count with the tier’s successes, and an adjustment with no tier at its identity', async () => {
    const adjust = (adjustmentKind) => ({
      product: 'sum',
      direction: 'under',
      target: { source: 'attribute', expression: '@abilities.int.mod', adjustmentKind },
    });
    const count = {
      product: 'count',
      direction: 'over',
      target: { source: 'fixed' },
      pool: { die: 6, base: '3', threshold: '5', required: 2 },
    };
    const cases = [
      [{ checkTierId: 'tier-three' }, count, [{ ...HARD, id: 'tier-three', successes: 3 }], 3],
      [{}, adjust('multiply'), [HARD], 1],
      [{}, adjust('add'), [HARD], 0],
    ];
    for (const [task, evaluation, tiers, seeded] of cases) {
      const view = await mountSource(task, { checkConfig: { ...TIERED, tiers, evaluation } });
      await view.choose('override');
      const [patch] = view.updates;
      assert.deepEqual(Object.values(patch), [seeded], `${evaluation.product}: ${seeded}`);
      harness.remount();
    }
  });

  it('draws the ignored notice above the switch, and keeps both editable', async () => {
    const view = await mountSource(
      { checkTierId: HARD.id },
      { checkConfig: { ...TIERED, dcScope: 'system' } }
    );
    const note = view.card().querySelector('[data-gathering-task-override-ignored-note]');
    const controls = view.card().querySelector('[data-gathering-task-dc-controls]');
    const order = note.compareDocumentPosition(controls);
    assert.ok(order & globalThis.Node.DOCUMENT_POSITION_FOLLOWING, 'the notice comes first');
    assert.ok(!view.radio('override').disabled, 'the switch stays editable');
    await view.choose('override');
    assert.deepEqual(view.updates, [{ dcOverride: TIERED.dc }], 'the system’s DC, read alone');
  });

  it('keeps the card, and the focus in it, when the last value the check ignores is cleared', async () => {
    const view = await mountSource(
      { dcOverride: 12 },
      { checkConfig: { ...TIERED, tiers: [], dcScope: 'system' } }
    );
    const input = view.card().querySelector('[data-gathering-task-dc-override]');
    input.focus();
    clear(input);
    await view.sync();
    assert.deepEqual(view.updates.at(-1), { dcOverride: null });
    assert.ok(view.card(), 'the card stays drawn while the GM is on Overview');
    assert.ok(document.activeElement === input, 'focus stays on the cleared stepper');
  });

  it('hides the card where the check reads no task difficulty, unless the task stores one', async () => {
    const ignoring = [
      ['routed', { ...TIERED, type: 'fixed', tiers: [] }],
      ['routed', { ...TIERED, dcScope: 'system' }],
      ['simple', { ...TIERED, dcScope: 'system' }],
    ];
    for (const [mode, checkConfig] of ignoring) {
      const empty = await mountSource({}, { mode, checkConfig });
      assert.ok(!empty.card(), `${mode} ${checkConfig.type ?? checkConfig.dcScope}: no card`);
      harness.remount();
      const stored = await mountSource({ dcOverride: 12 }, { mode, checkConfig });
      const note = stored.card()?.querySelector('[data-gathering-task-override-ignored-note]');
      assert.ok(note, `${mode} ${checkConfig.type ?? checkConfig.dcScope}: card and notice`);
      harness.remount();
    }
  });
});
