/**
 * Every setting a Checks slot can save has a name and a section (#3847), so a setting held back
 * because it was changed elsewhere is never named by its stored key.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CHECK_SETTING_TABS,
  checkSettingField,
} from '../src/ui/svelte/apps/manager/checks/checkSettingFields.js';
import { CHECK_SLOTS } from '../src/ui/svelte/apps/manager/checks/checkSlotTable.js';
import { WHOLE_VALUE } from '../src/utils/stagedChanges.js';

import { localized } from './helpers/localizedCopy.js';

const TRIGGERS = { triggers: [{ id: 'a', outcome: 'success' }] };
const CHECK = {
  enabled: true,
  name: 'Forge roll',
  rollFormula: '1d20',
  dc: 12,
  tiers: [{ id: 't' }],
  macroUuid: 'Macro.dc',
  checkBreakage: TRIGGERS,
  preview: { difficulties: [10, 15] },
};
/** A system holding every optional setting a slot can save. */
const FULL_SYSTEM = {
  id: 'full',
  resolutionMode: 'iterative',
  alchemy: { checkMode: 'simple' },
  iterative: { check: { enabled: true, landingOutcomeId: 'ok' } },
  craftingCheck: { enabled: true, simple: CHECK, routed: CHECK, progressive: CHECK },
  salvageCraftingCheck: { enabled: true, simple: CHECK, routed: CHECK, progressive: CHECK },
  gatheringCraftingCheck: {
    enabled: true,
    simple: CHECK,
    routed: CHECK,
    progressive: CHECK,
    d100: { failureRule: 'threshold', failureBelow: 5, checkBreakage: TRIGGERS },
    failureStamina: 'half',
    failureDepletesNode: false,
  },
};
const INPUTS = { gatheringConfig: () => ({ rules: { dropModifierMode: 'multiplicative' } }) };

/** Every key `slot` can save: the top-level keys of its value, or the whole value. */
function savedKeys(slot) {
  const value = slot.clone(slot.read(FULL_SYSTEM, INPUTS));
  const isRecord = value !== null && typeof value === 'object' && !Array.isArray(value);
  return isRecord ? Object.keys(value) : [WHOLE_VALUE];
}

/** Whether en.json holds `key`: `localized` throws for one it lacks. */
function isPresent(key) {
  try {
    return Boolean(localized(key));
  } catch {
    return false;
  }
}

test('every key a Checks slot can save has a name and a section', () => {
  // Break: drop any entry from the field table, and its key is named here.
  const missing = [];
  for (const slot of CHECK_SLOTS) {
    for (const key of savedKeys(slot)) {
      const named = checkSettingField(slot.key, key);
      const ok =
        named &&
        isPresent(named.labelKey) &&
        named.fallback &&
        isPresent(CHECK_SETTING_TABS[named.tab]?.[0]) &&
        Object.hasOwn(CHECK_SETTING_TABS, named.tab);
      if (!ok) missing.push(`${slot.key}.${key || '(whole value)'}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the sample reaches every optional setting a slot holds', () => {
  const keys = (key) => savedKeys(CHECK_SLOTS.find((slot) => slot.key === key));
  assert.ok(keys('checkRouted').includes('name'));
  assert.ok(keys('checkProgressive').includes('preview'));
  assert.ok(keys('gatheringD100').includes('checkBreakage'));
  assert.ok(keys('gatheringSimple').includes('dcScope'));
  assert.ok(keys('gatheringProgressive').includes('awardStages'));
});
