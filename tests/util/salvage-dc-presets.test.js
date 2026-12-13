/**
 * The salvage DC control's option model, and its edge cases.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  SALVAGE_DC_CUSTOM,
  SALVAGE_DC_SYSTEM_DEFAULT,
  buildSalvageDcOptions,
  resolveSalvageDcSelection,
  salvageDcOverrideForSelection,
  salvageOverrideField,
  salvagePresetTiers,
  usableSalvageAdjustmentTiers,
  usableSalvageDcTiers,
  usableSalvageSuccessesTiers,
} from '../../src/ui/svelte/apps/manager/component/salvageDcPresets.js';
import { buildSalvageDcSelectOptions } from '../../src/ui/svelte/apps/manager/component/componentEditSelectOptions.js';
import { createKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';

const TIERS = [
  { id: 't1', name: 'Standard', dc: 12 },
  { id: 't2', name: 'Hard', dc: 17 },
];

const values = (options) => options.map((option) => option.value);
const labels = (options) => options.map((option) => option.label);

const SALVAGE = 'FABRICATE.Admin.Manager.Component.SalvageEditor';
const OVERRIDES = 'FABRICATE.Admin.Manager.Checks.Count.Overrides';
const i18n = createKeyedI18n({ fillSlots: true });
const text = (key) => i18n.localize(key);
const CUSTOM = localized(`${SALVAGE}.DcCustom`);
const BASE_ADJUSTMENT = localized(`${SALVAGE}.AdjustmentSystemDefault`);
const dcDefault = (dc) => rendered(`${SALVAGE}.DcSystemDefault`, { dc: String(dc) });
const dcTier = ({ name, dc }) => rendered(`${SALVAGE}.DcTier`, { name, dc: String(dc) });
const targetDefault = (dc) => rendered(`${SALVAGE}.DcSystemDefaultTarget`, { dc: String(dc) });
const targetTier = ({ name, dc }) =>
  rendered(`${SALVAGE}.DcTierTarget`, { name, dc: String(dc) });
const adjustmentTier = (name, adjustment) => rendered(`${SALVAGE}.AdjustmentTier`, { name, adjustment });
const needed = (name, successes) =>
  successes === 1
    ? rendered(`${OVERRIDES}.PresetOne`, { name })
    : rendered(`${OVERRIDES}.Preset`, { name, count: String(successes) });
const neededDefault = (required) =>
  required === 1
    ? localized(`${OVERRIDES}.SystemDefaultOne`)
    : rendered(`${OVERRIDES}.SystemDefault`, { count: String(required) });

describe('salvage DC presets', () => {
  it('offers the SYSTEM\'S OWN authored tiers, not a hard-coded DC list', () => {
    // A hard-coded `Standard 12 / Difficult 15 / Hard 17 / Very Hard 19` list was rejected
    // precisely because it misreports the world's real DCs.
    const options = buildSalvageDcOptions({ tiers: TIERS, systemDc: 15 });
    assert.deepEqual(values(options), ['system', 'dc:12', 'dc:17', 'custom']);
    assert.deepEqual(labels(buildSalvageDcSelectOptions(TIERS, 15, text, null)), [
      dcDefault(15),
      dcTier(TIERS[0]),
      dcTier(TIERS[1]),
      CUSTOM,
    ]);
  });

  it('names the static system DC even when the crafting check is macro-driven', () => {
    // Salvage never runs a DC macro: it grades the override, else the slot's DC, else 15.
    // Value-only: the option list never branches on the crafting check's DC mode.
    const options = buildSalvageDcOptions({ tiers: TIERS, systemDc: 15 });
    assert.deepEqual(values(options), ['system', 'dc:12', 'dc:17', 'custom']);
    const bound = buildSalvageDcSelectOptions(TIERS, 15, text, null);
    assert.equal(bound[0].label, dcDefault(15));
  });

  it('zero authored tiers — the COMMON case — degrades to System default + Custom…', () => {
    // `tiers` defaults to []. A preset control with no presets.
    assert.deepEqual(values(buildSalvageDcOptions({ tiers: [], systemDc: 15 })), ['system', 'custom']);
    assert.deepEqual(values(buildSalvageDcOptions({})), ['system', 'custom']);
  });

  it('blank-name and non-positive-DC tiers are NOT authored presets', () => {
    // `_normalizeSimpleTier` permits `name: ''` and coerces a non-finite dc to 0, which
    // would otherwise render an unlabelled "— DC 0" option.
    const messy = [
      { id: 'a', name: '', dc: 14 },
      { id: 'b', name: '   ', dc: 14 },
      { id: 'c', name: 'Zero', dc: 0 },
      { id: 'd', name: 'Negative', dc: -3 },
      { id: 'e', name: 'Real', dc: 13 },
    ];
    assert.deepEqual(usableSalvageDcTiers(messy).map((tier) => tier.id), ['e']);
    assert.deepEqual(values(buildSalvageDcOptions({ tiers: messy })), ['system', 'dc:13', 'custom']);
  });

  it('duplicate-DC tiers match the FIRST tier, and the ambiguity is immaterial', () => {
    // The stored value is the DC, not the tier id — so which of two same-DC tiers
    // "wins" cannot change what is persisted.
    const duplicates = [
      { id: 't1', name: 'Standard', dc: 12 },
      { id: 't2', name: 'Also Standard', dc: 12 },
    ];
    assert.equal(resolveSalvageDcSelection(12, duplicates), 'dc:12');
    assert.equal(salvageDcOverrideForSelection('dc:12', null), 12);
  });

  it('lists one option per DC or adjustment, keeping the first tier, so ids stay unique', () => {
    const duplicates = [
      { id: 't1', name: 'Standard', dc: 12, adjustment: -2 },
      { id: 't2', name: 'Also Standard', dc: 12, adjustment: -2 },
      { id: 't3', name: 'Hard', dc: 16, adjustment: -4 },
    ];
    const fixed = buildSalvageDcSelectOptions(duplicates, 15, text, null);
    assert.deepEqual(values(fixed), ['system', 'dc:12', 'dc:16', 'custom']);
    assert.equal(fixed[1].label, dcTier(duplicates[0]), 'the first tier names the option');
    const adjusted = buildSalvageDcSelectOptions(duplicates, 15, text, attribute());
    assert.deepEqual(values(adjusted), ['system', 'adj:-2', 'adj:-4', 'custom']);
    assert.equal(adjusted[1].label, adjustmentTier(duplicates[0].name, '−2'));
  });

  it('an override matching no tier selects Custom… and is never snapped to a tier', () => {
    assert.equal(resolveSalvageDcSelection(14, TIERS), SALVAGE_DC_CUSTOM);
    assert.equal(resolveSalvageDcSelection(99, TIERS), SALVAGE_DC_CUSTOM);
    // ...and a blank/absent override is the system default, not a spurious 0.
    assert.equal(resolveSalvageDcSelection(null, TIERS), SALVAGE_DC_SYSTEM_DEFAULT);
    assert.equal(resolveSalvageDcSelection(undefined, TIERS), SALVAGE_DC_SYSTEM_DEFAULT);
    assert.equal(resolveSalvageDcSelection('', TIERS), SALVAGE_DC_SYSTEM_DEFAULT);
  });

  it('a tier-matching override selects that tier', () => {
    assert.equal(resolveSalvageDcSelection(12, TIERS), 'dc:12');
    assert.equal(resolveSalvageDcSelection(17, TIERS), 'dc:17');
  });

  it('storage is unchanged: system default persists null, a tier persists its DC', () => {
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_SYSTEM_DEFAULT, 14), null);
    assert.equal(salvageDcOverrideForSelection('dc:17', null), 17);
  });

  it('switching TO Custom… keeps the current value rather than rewriting it', () => {
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_CUSTOM, 14), 14);
    // From the system default there is no current value to keep.
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_CUSTOM, null), null);
  });

  it('tolerates junk tier input without throwing', () => {
    assert.deepEqual(usableSalvageDcTiers(null), []);
    assert.deepEqual(usableSalvageDcTiers('tiers'), []);
    assert.deepEqual(usableSalvageDcTiers([null, undefined, 42]), []);
  });
});

// ── The preset source follows the salvage check's target ──────────────────────────────
const attribute = (adjustmentKind = 'add', direction = 'under') => ({
  product: 'sum',
  direction,
  target: { source: 'attribute', expression: '@skills.smith.level', adjustmentKind },
});
const FIXED_UNDER = { product: 'sum', direction: 'under', target: { source: 'fixed' } };
const ADJUSTED_TIERS = [
  { id: 'e', name: 'Easy', dc: 10, adjustment: 2 },
  { id: 's', name: 'Standard', dc: 15, adjustment: 0 },
  { id: 'h', name: 'Hard', dc: 20, adjustment: -2 },
  { id: 'x', name: 'Unset', dc: 25, adjustment: null },
  { id: 'b', name: '', dc: 30, adjustment: 3 },
];

describe('salvage override presets under a character value', () => {
  it('reads simple.tiers in every mode and never the routed tiers', () => {
    const check = {
      simple: { tiers: [{ id: 's1', name: 'Simple', dc: 12 }] },
      routed: { tiers: [{ id: 'r1', name: 'Routed', dc: 99 }] },
    };
    assert.deepEqual(salvagePresetTiers(check).map((tier) => tier.id), ['s1']);
    assert.deepEqual(salvagePresetTiers({ routed: check.routed }), []);
    assert.deepEqual(salvagePresetTiers(null), []);
  });

  it('edits the adjustment override under a character value and the DC override otherwise', () => {
    assert.equal(salvageOverrideField(attribute()), 'adjustmentOverride');
    assert.equal(salvageOverrideField(FIXED_UNDER), 'dcOverride');
    assert.equal(salvageOverrideField(null), 'dcOverride');
  });

  it('lists only named tiers whose adjustment is valid for the kind, never by their DC', () => {
    assert.deepEqual(usableSalvageAdjustmentTiers(ADJUSTED_TIERS, 'add').map((t) => t.id), [
      'e',
      's',
      'h',
    ]);
    assert.deepEqual(
      usableSalvageAdjustmentTiers(ADJUSTED_TIERS, 'multiply').map((t) => t.id),
      ['e'],
      'a multiplier must be above zero'
    );
    const options = buildSalvageDcOptions({ tiers: ADJUSTED_TIERS, evaluation: attribute() });
    assert.deepEqual(values(options), ['system', 'adj:2', 'adj:0', 'adj:-2', 'custom']);
  });

  it('labels adjustment presets with the true minus and the base adjustment default', () => {
    const [easy, standard, hard] = ADJUSTED_TIERS;
    const options = buildSalvageDcSelectOptions(ADJUSTED_TIERS, 15, text, attribute());
    assert.deepEqual(labels(options), [
      BASE_ADJUSTMENT,
      adjustmentTier(easy.name, '+2'),
      adjustmentTier(standard.name, '0'),
      adjustmentTier(hard.name, '−2'),
      CUSTOM,
    ]);
    const demanding = { id: 'd', name: 'Demanding', adjustment: 0.5 };
    const multiply = buildSalvageDcSelectOptions([demanding], 15, text, attribute('multiply'));
    assert.deepEqual(labels(multiply), [
      BASE_ADJUSTMENT,
      adjustmentTier(demanding.name, '×½'),
      CUSTOM,
    ]);
  });

  it('names a roll-under fixed preset as a Target, and leaves a roll-high one on DC', () => {
    const under = buildSalvageDcSelectOptions(TIERS, 15, text, FIXED_UNDER);
    assert.deepEqual(labels(under), [
      targetDefault(15),
      targetTier(TIERS[0]),
      targetTier(TIERS[1]),
      CUSTOM,
    ]);
    const over = buildSalvageDcSelectOptions(TIERS, 15, text, null);
    assert.deepEqual(labels(over), [
      dcDefault(15),
      dcTier(TIERS[0]),
      dcTier(TIERS[1]),
      CUSTOM,
    ]);
  });

  it('matches an adjustment override by value, and an off-list multiplier selects Custom…', () => {
    assert.equal(resolveSalvageDcSelection(-2, ADJUSTED_TIERS, attribute()), 'adj:-2');
    assert.equal(resolveSalvageDcSelection(0, ADJUSTED_TIERS, attribute()), 'adj:0');
    assert.equal(resolveSalvageDcSelection(15, ADJUSTED_TIERS, attribute()), SALVAGE_DC_CUSTOM);
    assert.equal(resolveSalvageDcSelection(0.7, ADJUSTED_TIERS, attribute('multiply')), 'custom');
    assert.equal(resolveSalvageDcSelection(null, ADJUSTED_TIERS, attribute()), 'system');
  });

  it('persists an adjustment exactly, never truncated, and System default as null', () => {
    const multiply = attribute('multiply');
    assert.equal(salvageDcOverrideForSelection('adj:0.5', null, multiply), 0.5);
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_CUSTOM, 0.7, multiply), 0.7);
    assert.equal(salvageDcOverrideForSelection('adj:-2', null, attribute()), -2);
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_SYSTEM_DEFAULT, 0.7, multiply), null);
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_CUSTOM, 14.6, FIXED_UNDER), 14, 'a DC is whole');
  });
});

describe('salvage successes-needed presets under a count check', () => {
  // A count check that still carries a character-value target: the retained target is dormant.
  const COUNT = {
    product: 'count',
    direction: 'over',
    target: { source: 'attribute', expression: '@a', adjustmentKind: 'add' },
    pool: { die: 10, required: 3 },
  };
  const COUNT_TIERS = [
    { id: 'o', name: 'One', dc: 10, adjustment: 2, successes: 1 },
    { id: 't', name: 'Two', dc: 15, adjustment: 0, successes: 2 },
    { id: 'n', name: 'Unset', dc: 20, adjustment: -2, successes: null },
    { id: 'z', name: 'Zero', dc: 5, successes: 0 },
    { id: 'b', name: '  ', dc: 12, successes: 4 },
    { id: 'd', name: 'Twice', dc: 25, successes: 2 },
  ];

  it('edits the successes override, never the retained target\'s adjustment or the DC', () => {
    assert.equal(salvageOverrideField(COUNT), 'successesOverride');
  });

  it('lists named tiers whose successes needed is set, 0 included, first per count', () => {
    assert.deepEqual(usableSalvageSuccessesTiers(COUNT_TIERS).map((tier) => tier.id), [
      'o',
      't',
      'z',
      'd',
    ]);
    const options = buildSalvageDcOptions({ tiers: COUNT_TIERS, evaluation: COUNT });
    assert.deepEqual(values(options), ['system', 'req:1', 'req:2', 'req:0', 'custom']);
  });

  it('labels each preset with its successes needed and the default with the pool\'s', () => {
    const [one, two, , zero] = COUNT_TIERS;
    const options = buildSalvageDcSelectOptions(COUNT_TIERS, 15, text, COUNT);
    assert.deepEqual(labels(options), [
      neededDefault(COUNT.pool.required),
      needed(one.name, one.successes),
      needed(two.name, two.successes),
      needed(zero.name, zero.successes),
      CUSTOM,
    ]);
    const single = buildSalvageDcSelectOptions([], 15, text, {
      ...COUNT,
      pool: { die: 10, required: 1 },
    });
    assert.deepEqual(labels(single), [neededDefault(1), CUSTOM]);
  });

  it('matches a successes override by count, and an off-list count selects Custom…', () => {
    assert.equal(resolveSalvageDcSelection(2, COUNT_TIERS, COUNT), 'req:2');
    assert.equal(resolveSalvageDcSelection(0, COUNT_TIERS, COUNT), 'req:0');
    assert.equal(resolveSalvageDcSelection(7, COUNT_TIERS, COUNT), SALVAGE_DC_CUSTOM);
    assert.equal(resolveSalvageDcSelection(null, COUNT_TIERS, COUNT), SALVAGE_DC_SYSTEM_DEFAULT);
  });

  it('persists a whole count, and System default as null', () => {
    assert.equal(salvageDcOverrideForSelection('req:2', null, COUNT), 2);
    assert.equal(salvageDcOverrideForSelection('req:0', 5, COUNT), 0);
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_CUSTOM, 4, COUNT), 4);
    assert.equal(salvageDcOverrideForSelection(SALVAGE_DC_SYSTEM_DEFAULT, 4, COUNT), null);
  });
});
