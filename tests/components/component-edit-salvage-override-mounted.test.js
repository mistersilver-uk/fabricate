/** The salvage check override follows the salvage check's evaluation. */
import { describe, it, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import {
  COMPONENT_EDIT_VIEW_COMPILED_MODULES,
  COMPONENT_EDIT_VIEW_RAW_MODULES,
  COMPONENT_EDIT_VIEW_RUNE_MODULES,
} from '../helpers/componentEditViewModules.js';
import { installKeyedI18n, localized, mentions, rendered } from '../helpers/localizedCopy.js';
import {
  chooseSelectOption,
  closeSelectPanel,
  selectOptionLabels,
  selectTriggerText,
} from '../helpers/select-control.js';

const PRESET = '[data-salvage-dc-preset]';
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-component-salvage-override-',
  rawModules: COMPONENT_EDIT_VIEW_RAW_MODULES,
  runeModules: COMPONENT_EDIT_VIEW_RUNE_MODULES,
  compiledModules: [...COMPONENT_EDIT_VIEW_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/manager/ComponentEditView.svelte',
});

const RESULT_GROUPS = [
  { id: 'grp-1', name: 'Scraps', results: [{ id: 'res-1', componentId: 'cmp-scrap', quantity: 1 }] },
];
const TIERS = [
  { id: 'e', name: 'Easy', dc: 10, adjustment: 2 },
  { id: 's', name: 'Standard', dc: 15, adjustment: 0 },
  { id: 'h', name: 'Hard', dc: 20, adjustment: -2 },
];
const SERA = { name: 'Sera Vane', rollData: { skills: { smith: { level: 12 } } } };
const IDRIN = { name: 'Idrin Ashfall', rollData: {} };
const ROSTER = [
  { id: 'actor-sera', name: 'Sera Vane', img: '' },
  { id: 'actor-idrin', name: 'Idrin Ashfall', img: '' },
];
const CHARACTERS = { 'actor-sera': SERA, 'actor-idrin': IDRIN };

const evaluation = ({ direction = 'under', source = 'attribute', kind = 'add' } = {}) => ({
  product: 'sum',
  direction,
  target: { source, expression: EXPRESSION, adjustmentKind: kind },
});

function mountOverride({ salvage = {}, config = {}, ...rest } = {}) {
  const drafts = [];
  const dirty = [];
  const props = {
    component: {
      id: 'comp-1',
      name: 'Iron Longsword',
      img: 'icons/svg/item-bag.svg',
      salvage: { enabled: true, resultGroups: RESULT_GROUPS, ...salvage },
    },
    componentOptions: [{ id: 'cmp-scrap', name: 'Scrap Metal', img: 'icons/svg/item-bag.svg' }],
    showSalvage: true,
    salvageResolutionMode: 'simple',
    salvageCheckEnabled: true,
    salvageCheckTiers: TIERS,
    salvageCheckDc: 15,
    salvageCheckConfig: { dc: 15, thresholdMode: 'meet', evaluation: evaluation(), ...config },
    previewActors: ROSTER,
    resolvePreviewCharacter: (id) => CHARACTERS[id] ?? null,
    onDraftChange: (summary) => drafts.push(summary),
    onDirtyChange: (value) => dirty.push(value),
    ...rest,
  };
  return harness.mount(props).then((target) => ({ target, drafts, dirty }));
}

let restoreI18n;
const SE = 'FABRICATE.Admin.Manager.Component.SalvageEditor';
const PS = 'FABRICATE.Admin.Manager.Checks.PlayerSees';
const EV = 'FABRICATE.Admin.Manager.Checks.Evaluation';
const CNT = 'FABRICATE.Admin.Manager.Checks.Count.Overrides';
const EXPRESSION = '@skills.smith.level';
const subject = () => localized(`${PS}.SalvageSubject`);
const meet = () => localized(`${EV}.CmpMeet`);
const exceed = () => localized(`${EV}.CmpExceed`);
const fixedUnder = (cmp, dc) => rendered(`${PS}.FixedUnder`, { cmp, dc, subject: subject() });
const fixedOver = (dc) => rendered(`${PS}.FixedOver`, { dc, subject: subject() });
/** The character's resolved value, as the line writes it, plus any adjustment after a comma. */
const resolved = (actor, adjustment = '') => {
  const value = rendered(`${EV}.ScaleSourceValue`, {
    actor: actor.name,
    expression: EXPRESSION,
    value: actor.rollData.skills.smith.level,
  });
  return adjustment === '' ? value : `${value}, ${adjustment}`;
};
const adjustmentTier = (tier, adjustment) =>
  rendered(`${SE}.AdjustmentTier`, { name: tier.name, adjustment });
const keptDc = (dc) => rendered(`${SE}.OverrideKeptDc`, { dc });
const keptAdjustment = (adjustment) => rendered(`${SE}.OverrideKeptAdjustment`, { adjustment });
const flush = () => new Promise((done) => setTimeout(done, 0));
const card = (target) => target.querySelector('[data-salvage-dc-override]');
const title = (target) => card(target).querySelector('.manager-salvage-dc-title').textContent.trim();
const hint = (target) => target.querySelector('[data-salvage-override-hint]').textContent.trim();
const playerSees = (target) =>
  target.querySelector('[data-override-player-sees-line]')?.textContent.trim() ?? '';
const note = (target) =>
  target.querySelector('[data-override-player-sees-note]')?.textContent.trim() ?? '';
const kept = (target) =>
  target.querySelector('[data-salvage-override-kept]')?.textContent.trim() ?? '';
const lastSalvage = (drafts) => drafts.at(-1).updates.salvage;

function presetLabels(target) {
  const labels = selectOptionLabels(target, PRESET);
  closeSelectPanel(target, PRESET);
  return labels;
}

async function choose(target, value) {
  chooseSelectOption(target, PRESET, value);
  await flush();
}

/** Choose whose value the Player sees line previews, through the Preview-as picker itself. */
async function previewAs(target, actorId) {
  const trigger = target.querySelector('[data-salvage-dc-override] [data-override-preview-actor]');
  assert.ok(Boolean(trigger), 'the override offers its Preview-as picker');
  trigger.click();
  await flush();
  const option = target.querySelector(`[data-popover-option="${actorId}"]`);
  assert.ok(Boolean(option), `the picker offers ${actorId}`);
  option.click();
  await flush();
}

function key(element, name) {
  element.dispatchEvent(
    new globalThis.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  );
}

async function typeCommit(input, raw) {
  input.value = raw;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  key(input, 'Enter');
  await flush();
}

async function clearInput(input) {
  input.value = '';
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  await flush();
}

describe('ComponentEditView — the salvage override follows the evaluation', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  it('a roll-under fixed target edits the DC override as a Target, and names what players see', async () => {
    const { target, drafts } = await mountOverride({
      salvage: { dcOverride: null, adjustmentOverride: -2 },
      config: { evaluation: evaluation({ source: 'fixed' }) },
    });
    assert.equal(card(target).dataset.salvageOverrideField, 'dcOverride');
    assert.equal(title(target), localized(`${SE}.OverrideTarget`));
    assert.equal(hint(target), rendered(`${SE}.OverrideTargetHint`, { cmp: meet() }));
    assert.deepEqual(presetLabels(target), [
      rendered(`${SE}.DcSystemDefaultTarget`, { dc: 15 }),
      ...TIERS.map((tier) => rendered(`${SE}.DcTierTarget`, { name: tier.name, dc: tier.dc })),
      localized(`${SE}.DcCustom`),
    ]);
    assert.equal(playerSees(target), fixedUnder(meet(), 15));
    assert.equal(kept(target), keptAdjustment('−2'));

    await choose(target, 'dc:10');
    assert.equal(lastSalvage(drafts).dcOverride, 10, 'the preset writes the DC');
    assert.equal(lastSalvage(drafts).adjustmentOverride, -2, 'and never the dormant adjustment');
    assert.equal(playerSees(target), fixedUnder(meet(), 10));
  });

  it('a strict comparison reads `under` in the hint and the Player sees line', async () => {
    const { target } = await mountOverride({
      salvage: { dcOverride: 12 },
      config: { thresholdMode: 'exceed', evaluation: evaluation({ source: 'fixed' }) },
    });
    assert.equal(hint(target), rendered(`${SE}.OverrideTargetHint`, { cmp: exceed() }));
    assert.equal(playerSees(target), fixedUnder(exceed(), 12));
  });

  it('a character value edits the adjustment override with the tiers as adjustment presets', async () => {
    const { target, drafts, dirty } = await mountOverride({
      salvage: { dcOverride: 15, adjustmentOverride: null },
    });
    assert.equal(card(target).dataset.salvageOverrideField, 'adjustmentOverride');
    assert.equal(title(target), localized(`${SE}.OverrideAdjustment`));
    assert.equal(hint(target), localized(`${SE}.OverrideAddHint`));
    assert.deepEqual(presetLabels(target), [
      localized(`${SE}.AdjustmentSystemDefault`),
      adjustmentTier(TIERS[0], '+2'),
      adjustmentTier(TIERS[1], '0'),
      adjustmentTier(TIERS[2], '−2'),
      localized(`${SE}.DcCustom`),
    ]);
    assert.equal(selectTriggerText(target, PRESET), localized(`${SE}.AdjustmentSystemDefault`));
    assert.equal(kept(target), keptDc(15));
    assert.equal(
      playerSees(target),
      rendered(`${PS}.UnderNoCharacter`, { cmp: meet(), source: EXPRESSION, subject: subject() }),
      'with no character chosen the line names the formula'
    );
    assert.equal(note(target), localized(`${EV}.ValueNoActor`));
    await previewAs(target, 'actor-sera');
    assert.equal(
      playerSees(target),
      rendered(`${PS}.Under`, { cmp: meet(), target: 12, source: resolved(SERA), subject: subject() })
    );
    assert.equal(note(target), '', 'a chosen character needs no note');
    assert.ok(!dirty.includes(true), 'rendering a dormant override, or previewing it, is not an edit');

    await choose(target, 'adj:-2');
    assert.equal(lastSalvage(drafts).adjustmentOverride, -2);
    assert.equal(lastSalvage(drafts).dcOverride, 15, 'the dormant DC survives the preset');
    assert.equal(
      playerSees(target),
      rendered(`${PS}.Under`, {
        cmp: meet(),
        target: 10,
        source: resolved(SERA, '−2'),
        subject: subject(),
      })
    );
  });

  it('System default clears only the active field', async () => {
    const { target, drafts } = await mountOverride({
      salvage: { dcOverride: 15, adjustmentOverride: -2 },
    });
    assert.equal(selectTriggerText(target, PRESET), adjustmentTier(TIERS[2], '−2'));
    await choose(target, 'system');
    assert.equal(lastSalvage(drafts).adjustmentOverride, null, 'the adjustment is cleared');
    assert.equal(lastSalvage(drafts).dcOverride, 15, 'and the DC override is kept');
  });

  it('an exact off-list multiplier shows under Custom… and a typed label commits exactly', async () => {
    const { target, drafts } = await mountOverride({
      salvage: { dcOverride: null, adjustmentOverride: 0.7 },
      config: { evaluation: evaluation({ kind: 'multiply' }) },
    });
    assert.equal(hint(target), localized(`${SE}.OverrideMultiplyHint`));
    assert.equal(selectTriggerText(target, PRESET), localized(`${SE}.DcCustom`));
    const input = target.querySelector('[data-salvage-adjustment-custom]');
    assert.equal(input.value, '×0.7', 'never snapped or truncated');
    await previewAs(target, 'actor-sera');
    assert.equal(
      playerSees(target),
      rendered(`${PS}.Under`, {
        cmp: meet(),
        target: 8,
        source: resolved(SERA, '×0.7'),
        subject: subject(),
      })
    );

    await typeCommit(input, '×½');
    assert.equal(lastSalvage(drafts).adjustmentOverride, 0.5);
    await typeCommit(target.querySelector('[data-salvage-adjustment-custom]'), '0.65');
    assert.equal(lastSalvage(drafts).adjustmentOverride, 0.65, 'a multiplier is kept exact');
  });

  it('Custom… from the system default reveals an empty formatted field, then types an adjustment', async () => {
    const { target, drafts } = await mountOverride({ salvage: { dcOverride: 15 } });
    await choose(target, 'custom');
    const input = target.querySelector('[data-salvage-adjustment-custom]');
    assert.ok(input, 'Custom… reveals the adjustment field');
    assert.equal(input.value, '', 'and invents no adjustment');
    await typeCommit(input, '-3');
    assert.equal(lastSalvage(drafts).adjustmentOverride, -3);
    assert.equal(lastSalvage(drafts).dcOverride, 15);
    assert.equal(
      selectTriggerText(target, PRESET),
      localized(`${SE}.DcCustom`),
      'the control stays on Custom…'
    );
  });

  it('a roll-high character value reads `reach` in the Player sees line', async () => {
    const { target } = await mountOverride({
      salvage: { adjustmentOverride: 2 },
      config: { evaluation: evaluation({ direction: 'over' }) },
    });
    assert.equal(title(target), localized(`${SE}.OverrideAdjustment`));
    await previewAs(target, 'actor-sera');
    assert.equal(
      playerSees(target),
      rendered(`${PS}.Over`, { target: 14, source: resolved(SERA, '+2'), subject: subject() })
    );
  });

  it('without a character the Player sees line names the formula and says none is chosen', async () => {
    const { target } = await mountOverride({ salvage: { adjustmentOverride: -2 } });
    assert.equal(
      target.querySelector('[data-override-preview-actor]').textContent.trim(),
      localized('FABRICATE.Admin.Manager.Checks.PreviewAs.NoActor'),
      'the picker starts on No actor'
    );
    assert.equal(
      playerSees(target),
      rendered(`${PS}.UnderNoCharacter`, {
        cmp: meet(),
        source: `${EXPRESSION}, −2`,
        subject: subject(),
      })
    );
    assert.equal(note(target), localized(`${EV}.ValueNoActor`));
    await previewAs(target, 'actor-sera');
    await previewAs(target, 'no-actor');
    assert.ok(
      mentions(playerSees(target), `${PS}.UnderNoCharacter`),
      'choosing No actor returns to the formula'
    );
  });

  it('a character missing the value is named rather than read as zero', async () => {
    const { target } = await mountOverride();
    await previewAs(target, 'actor-idrin');
    assert.equal(
      playerSees(target),
      rendered(`${EV}.ValueUnresolved`, { actor: IDRIN.name, path: EXPRESSION })
    );
  });

  it('a switch between sources rewrites neither override', async () => {
    const { target, drafts } = await mountOverride({
      salvage: { dcOverride: 12, adjustmentOverride: -2 },
    });
    await harness.setProps({
      salvageCheckConfig: { dc: 15, evaluation: evaluation({ source: 'fixed' }) },
    });
    assert.equal(card(target).dataset.salvageOverrideField, 'dcOverride');
    assert.equal(selectTriggerText(target, PRESET), localized(`${SE}.DcCustom`));
    assert.equal(target.querySelector('[data-salvage-dc-custom]').value, '12');
    assert.ok(drafts.length > 0, 'the editor reported its draft');
    assert.ok(
      drafts.every((draft) => draft.updates.salvage.adjustmentOverride === -2),
      'the dormant adjustment is never rewritten'
    );
  });

  it('saves both overrides and reopens on the saved preset', async () => {
    const first = await mountOverride({ salvage: { dcOverride: 15 } });
    await choose(first.target, 'adj:2');
    const saved = lastSalvage(first.drafts);
    assert.deepEqual(
      { dcOverride: saved.dcOverride, adjustmentOverride: saved.adjustmentOverride },
      { dcOverride: 15, adjustmentOverride: 2 }
    );
    harness.remount();
    const reopened = await mountOverride({ salvage: saved });
    assert.equal(selectTriggerText(reopened.target, PRESET), adjustmentTier(TIERS[0], '+2'));
    assert.ok(!reopened.dirty.includes(true), 'reopening the saved record is clean');
  });

  it('stacks a kicker, the controls, the hint, then a standing callout', async () => {
    const { target } = await mountOverride({ salvage: { dcOverride: 15, adjustmentOverride: -2 } });
    const root = card(target);
    const order = ['.manager-salvage-dc-title', PRESET, '[data-salvage-override-hint]'].map((selector) =>
      root.querySelector(selector)
    );
    assert.ok(root.querySelector('.manager-salvage-dc-title .fab-kicker'), 'the title is the Kicker');
    for (let i = 1; i < order.length; i += 1) {
      const follows = order[i - 1].compareDocumentPosition(order[i]);
      assert.ok(follows & globalThis.Node.DOCUMENT_POSITION_FOLLOWING, `part ${i} follows part ${i - 1}`);
    }
    const keptCallout = root.querySelector('[data-salvage-override-kept]');
    assert.ok(keptCallout.classList.contains('manager-callout'), 'the kept value is a Callout, not a Notice');
    assert.equal(keptCallout.dataset.calloutTone, 'neutral');
    assert.equal(
      root.querySelector(':scope [data-override-player-sees] .fab-kicker').textContent.trim(),
      localized(`${PS}.Title`)
    );
    assert.equal(
      root.querySelector(':scope [data-salvage-manage-presets]').textContent.trim(),
      localized(`${SE}.ManagePresets`)
    );
    assert.ok(root.querySelector(':scope [data-override-player-sees] .fab-kicker'), 'Player sees is the Kicker');
  });

  it('a roll-high fixed DC names a kept adjustment and shows what the player sees', async () => {
    const { target, drafts } = await mountOverride({
      salvage: { dcOverride: null, adjustmentOverride: -2 },
      config: { evaluation: evaluation({ direction: 'over', source: 'fixed' }) },
    });
    assert.equal(title(target), localized(`${SE}.DcOverride`));
    assert.equal(hint(target), localized(`${SE}.DcOverrideHint`));
    assert.equal(playerSees(target), fixedOver(15), 'every check shows it');
    assert.ok(
      !target.querySelector('[data-override-preview-actor]'),
      'a fixed DC reads no character, so it offers no Preview-as picker'
    );
    assert.equal(
      kept(target),
      keptAdjustment('−2'),
      'the kept adjustment is named here as the task editor names it'
    );
    await choose(target, 'custom');
    await typeCommit(target.querySelector('[data-salvage-dc-custom]'), '12');
    assert.equal(lastSalvage(drafts).dcOverride, 12);
    assert.equal(playerSees(target), fixedOver(12), 'the line follows the override');
  });

  it('labels each DC tier plainly when the check reads a fixed DC rather than a target', async () => {
    const { target } = await mountOverride({
      config: { evaluation: evaluation({ direction: 'over', source: 'fixed' }) },
    });
    assert.deepEqual(presetLabels(target), [
      rendered(`${SE}.DcSystemDefault`, { dc: 15 }),
      ...TIERS.map((tier) => rendered(`${SE}.DcTier`, { name: tier.name, dc: tier.dc })),
      localized(`${SE}.DcCustom`),
    ]);
  });

  it('names the static system DC in the preset and the line, since salvage never runs the DC macro', async () => {
    const { target } = await mountOverride({
      config: { evaluation: evaluation({ direction: 'over', source: 'fixed' }) },
    });
    assert.equal(presetLabels(target)[0], rendered(`${SE}.DcSystemDefault`, { dc: 15 }));
    assert.equal(playerSees(target), fixedOver(15));
  });

  it('the system default and the line both read the DC of the sub-object salvage rolls', async () => {
    const { target } = await mountOverride({
      salvageResolutionMode: 'routed',
      salvageCheckDc: 15,
      config: { dc: 18, type: 'relative', evaluation: evaluation({ direction: 'over', source: 'fixed' }) },
    });
    assert.equal(presetLabels(target)[0], rendered(`${SE}.DcSystemDefault`, { dc: 18 }));
    assert.equal(playerSees(target), fixedOver(18));
  });

  it('an invalid adjustment is named as invalid, not as a missing value', async () => {
    const { target } = await mountOverride({
      salvage: { adjustmentOverride: -2 },
      config: { evaluation: evaluation({ kind: 'multiply' }) },
    });
    await previewAs(target, 'actor-sera');
    assert.equal(
      playerSees(target),
      rendered(`${PS}.AdjustmentInvalid`, { adjustment: '×−2', subject: subject() })
    );
    assert.equal(
      card(target).querySelector('[data-override-player-sees]').dataset.overridePlayerSees,
      'adjustment-invalid'
    );
  });

  it('a kept override invalidated by a kind switch is marked invalid at the field', async () => {
    const { target } = await mountOverride({
      salvage: { adjustmentOverride: -2 },
      config: { evaluation: evaluation({ kind: 'multiply' }) },
    });
    const input = target.querySelector('[data-salvage-adjustment-custom]');
    assert.equal(input.getAttribute('aria-invalid'), 'true');
    const message = target.querySelector('[data-salvage-override-invalid]');
    assert.ok(Boolean(message), 'the field names the invalid override');
    assert.equal(
      message.textContent.trim(),
      localized(`${SE}.OverrideInvalidForKind`)
    );
    assert.equal(input.getAttribute('aria-describedby'), message.id);
  });

  it('clears the invalid-field warning once the kept override suits its kind again', async () => {
    // -7 matches no authored tier under either kind, so Custom… stays chosen across the switch
    // and the same Stepper input is checked before and after.
    const { target } = await mountOverride({
      salvage: { adjustmentOverride: -7 },
      config: { evaluation: evaluation({ kind: 'multiply' }) },
    });
    assert.ok(
      Boolean(target.querySelector('[data-salvage-override-invalid]')),
      'starts invalid under multiply'
    );
    assert.equal(
      target.querySelector('[data-salvage-adjustment-custom]').getAttribute('aria-invalid'),
      'true'
    );

    await harness.setProps({
      salvageCheckConfig: { dc: 15, evaluation: evaluation({ kind: 'add' }) },
    });
    assert.ok(
      !target.querySelector('[data-salvage-override-invalid]'),
      'an added adjustment of -7 is valid, so the warning clears'
    );
    const input = target.querySelector('[data-salvage-adjustment-custom]');
    assert.ok(Boolean(input), 'Custom… is still chosen');
    assert.ok(!input.hasAttribute('aria-invalid'));
  });

  it('a fixed-range routed check is graded by its ranges, so it shows no Player sees line', async () => {
    const { target } = await mountOverride({
      salvageResolutionMode: 'routed',
      config: { type: 'fixed', evaluation: evaluation({ direction: 'over', source: 'fixed' }) },
    });
    assert.ok(Boolean(card(target)), 'the override itself still renders');
    assert.ok(!target.querySelector('[data-override-player-sees]'), 'no line, no picker');
  });

});

describe('ComponentEditView — the successes needed override of a count check', () => {
  before(async () => {
    await harness.setup();
    restoreI18n = installKeyedI18n({ fillSlots: true });
  });
  after(() => {
    restoreI18n();
    harness.teardown();
  });
  afterEach(() => harness.remount());

  const COUNT_TIERS = [
    { id: 'o', name: 'One', dc: 10, adjustment: 2, successes: 1 },
    { id: 't', name: 'Two', dc: 15, adjustment: 0, successes: 2 },
    { id: 'n', name: 'Unset', dc: 20, adjustment: -2, successes: null },
  ];
  // The retained character-value target is dormant under a count: only `successesOverride` is read.
  const countConfig = (pool = {}, rest = {}) => ({
    ...rest,
    evaluation: {
      ...evaluation(),
      product: 'count',
      direction: 'over',
      pool: { die: 10, base: '4', threshold: '8', required: 3, ...pool },
    },
  });
  const mountCount = ({ salvage = {}, pool, config } = {}) =>
    mountOverride({
      salvage,
      salvageCheckTiers: COUNT_TIERS,
      config: config ?? countConfig(pool),
    });
  const keptNotices = (target) =>
    [...target.querySelectorAll('[data-salvage-override-kept]')].map((node) => node.textContent.trim());
  const pool = (count) =>
    rendered(`${CNT}.PlayerSeesPool`, { count, die: 10, symbol: '≥', threshold: '8', subject: subject() });
  const customInput = (target) => target.querySelector('[data-salvage-successes-custom]');

  it('edits the successes override from the tiers\' successes, naming both dormant overrides', async () => {
    const { target, drafts, dirty } = await mountCount({
      salvage: { dcOverride: 15, adjustmentOverride: -2 },
    });
    assert.equal(card(target).dataset.salvageOverrideField, 'successesOverride');
    assert.equal(title(target), localized(`${CNT}.Title`));
    assert.equal(hint(target), localized(`${CNT}.HintComponent`));
    const systemDefault = rendered(`${CNT}.SystemDefault`, { count: 3 });
    assert.deepEqual(presetLabels(target), [
      systemDefault,
      rendered(`${CNT}.PresetOne`, { name: COUNT_TIERS[0].name }),
      rendered(`${CNT}.Preset`, { name: COUNT_TIERS[1].name, count: COUNT_TIERS[1].successes }),
      localized(`${SE}.DcCustom`),
    ]);
    assert.equal(selectTriggerText(target, PRESET), systemDefault);
    assert.deepEqual(keptNotices(target), [keptDc(15), keptAdjustment('−2')]);
    assert.equal(playerSees(target), pool(3));
    assert.ok(!target.querySelector('[data-override-preview-actor]'), 'the line reads no character');
    assert.ok(!dirty.includes(true), 'rendering the dormant overrides is not an edit');

    await choose(target, 'req:2');
    assert.equal(lastSalvage(drafts).successesOverride, 2, 'the preset writes the successes needed');
    assert.equal(playerSees(target), pool(2));
    assert.equal(dirty.at(-1), true, 'a successes override is an edit');

    await choose(target, 'system');
    assert.equal(lastSalvage(drafts).successesOverride, null, 'System default clears it');
    assert.equal(dirty.at(-1), false, 'and the draft is clean again against its baseline');
    assert.ok(
      drafts.every(
        ({ updates }) => updates.salvage.dcOverride === 15 && updates.salvage.adjustmentOverride === -2
      ),
      'neither dormant override is ever written or cleared'
    );
  });

  it('words a required count of one in the singular, in the preset and the line', async () => {
    const { target } = await mountCount({ pool: { required: 1 } });
    assert.equal(selectTriggerText(target, PRESET), localized(`${CNT}.SystemDefaultOne`));
    assert.equal(
      playerSees(target),
      rendered(`${CNT}.PlayerSeesPoolOne`, { die: 10, symbol: '≥', threshold: '8', subject: subject() })
    );
  });

  it('types a custom count, and an off-list override shows under Custom… verbatim', async () => {
    const { target, drafts } = await mountCount({ salvage: { successesOverride: 7 } });
    assert.equal(selectTriggerText(target, PRESET), localized(`${SE}.DcCustom`));
    assert.equal(customInput(target).value, '7', 'never snapped to a tier');
    assert.equal(customInput(target).getAttribute('aria-label'), localized(`${CNT}.CustomLabel`));
    await typeCommit(customInput(target), '4');
    assert.equal(lastSalvage(drafts).successesOverride, 4);
    assert.equal(playerSees(target), pool(4));
    await typeCommit(customInput(target), '25');
    assert.equal(lastSalvage(drafts).successesOverride, 20, 'editing stops at 20');
    await clearInput(customInput(target));
    assert.equal(lastSalvage(drafts).successesOverride, null, 'a cleared field is the default');
  });

  it('names one success, a strict test and a threshold read from the character as authored', async () => {
    const { target } = await mountCount({
      salvage: { successesOverride: 1 },
      config: {
        thresholdMode: 'exceed',
        evaluation: {
          product: 'count',
          direction: 'under',
          pool: { die: 20, base: '2', threshold: '@skills.smith.level', required: 3 },
        },
      },
    });
    assert.equal(
      playerSees(target),
      rendered(`${CNT}.PlayerSeesPoolOne`, {
        die: 20,
        symbol: '<',
        threshold: EXPRESSION,
        subject: subject(),
      })
    );
  });

  it('saves the successes override and reopens clean on its preset', async () => {
    const first = await mountCount();
    await choose(first.target, 'req:1');
    const saved = lastSalvage(first.drafts);
    assert.equal(saved.successesOverride, 1);
    harness.remount();
    const reopened = await mountCount({ salvage: saved });
    assert.equal(
      selectTriggerText(reopened.target, PRESET),
      rendered(`${CNT}.PresetOne`, { name: COUNT_TIERS[0].name })
    );
    assert.ok(!reopened.dirty.includes(true), 'reopening the saved record is clean');
  });

  it('a fixed-range routed count is graded by its ranges, so it shows no line', async () => {
    const { target } = await mountOverride({
      salvageResolutionMode: 'routed',
      salvageCheckTiers: COUNT_TIERS,
      config: countConfig({}, { type: 'fixed' }),
    });
    assert.ok(Boolean(card(target)), 'the override itself still renders');
    assert.ok(!target.querySelector('[data-override-player-sees]'), 'no line');
  });
});
