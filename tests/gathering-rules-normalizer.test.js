/**
 * The one gathering rules normalizer equals, on every recorded input, the manager store's former
 * copy, and the runtime's former copy wherever no legacy `hazard*` key or value is involved. The
 * golden was recorded from both copies before they were deleted.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  complicationsEnabled,
  DEFAULT_GATHERING_RULES,
  normalizeGatheringRules,
} from '../src/systems/gatheringRules.js';
import { createAdminStore } from '../src/ui/svelte/stores/adminStore.js';

import { RULES_INPUTS } from './fixtures/gatheringRulesInputs.js';
import { createServices, makeSystem } from './helpers/adminStoreServices.js';

// `store` and `rich` index each input, in RULES_INPUTS order, into the distinct `outputs` each copy
// gave, so the inputs file can never be reordered or edited.
const GOLDEN = JSON.parse(
  readFileSync(new URL('fixtures/gatheringRulesNormalizer.golden.json', import.meta.url), 'utf8')
);
const recorded = (copy) =>
  Object.fromEntries(RULES_INPUTS.map(([label], i) => [label, GOLDEN.outputs[GOLDEN[copy][i]]]));
const STORE = recorded('store');
const RICH = recorded('rich');
const LEGACY = /hazard/iu;

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const entry of Object.values(value)) deepFreeze(entry);
    Object.freeze(value);
  }
  return value;
}

test('the golden records one output of each copy for every input, and no other', () => {
  assert.equal(new Set(RULES_INPUTS.map(([label]) => label)).size, RULES_INPUTS.length);
  for (const copy of ['store', 'rich']) {
    assert.equal(GOLDEN[copy].length, RULES_INPUTS.length, copy);
    assert.ok(
      GOLDEN[copy].every((index) => typeof GOLDEN.outputs[index] === 'string'),
      copy
    );
  }
});

test('every input normalizes as the manager store did, key order included', () => {
  for (const [label, input] of RULES_INPUTS) {
    assert.equal(JSON.stringify(normalizeGatheringRules(input)), STORE[label], label);
  }
});

test('every input without a legacy hazard key or value normalizes as the runtime did', () => {
  for (const [label, input] of RULES_INPUTS) {
    if (LEGACY.test(label)) continue;
    assert.equal(JSON.stringify(normalizeGatheringRules(input)), RICH[label], label);
  }
});

test('the runtime now reads the legacy hazard keys, and that is the only difference', () => {
  const differing = Object.keys(STORE).filter((label) => RICH[label] !== STORE[label]);
  assert.ok(differing.length > 0, 'the golden records no legacy hazard input');
  assert.deepEqual(
    differing,
    differing.filter((label) => LEGACY.test(label))
  );
});

test('a frozen input is read, never written', () => {
  for (const [label, input] of RULES_INPUTS) {
    const before = structuredClone(input);
    assert.doesNotThrow(() => normalizeGatheringRules(deepFreeze(input)), label);
    assert.deepStrictEqual(input, before, label);
  }
});

test('both rarest modes are kept for rewards and events, and keep the stored limits', () => {
  for (const mode of ['rarestDrop', 'limitedRarestDrops']) {
    const rules = { rewardSelectionMode: mode, eventSelectionMode: mode, rewardLimit: 3 };
    const normalized = normalizeGatheringRules({ ...rules, eventLimit: 2 });
    assert.equal(normalized.rewardSelectionMode, mode);
    assert.equal(normalized.eventSelectionMode, mode);
    assert.equal(normalized.rewardLimit, 3);
    assert.equal(normalized.eventLimit, 2);
  }
});

test('only a literal false switches progressive complications off, and only false is stored', () => {
  const progressive = { resolutionMode: 'progressive' };
  for (const value of [true, 'false', 0, null, 'off', undefined, '', {}]) {
    const normalized = normalizeGatheringRules({ progressiveComplications: value });
    assert.deepEqual(normalized, { ...DEFAULT_GATHERING_RULES }, String(value));
    assert.equal(
      complicationsEnabled(progressive, { rules: { progressiveComplications: value } }),
      true
    );
  }
  const off = normalizeGatheringRules({ progressiveComplications: false });
  assert.equal(off.progressiveComplications, false);
  assert.equal(complicationsEnabled(progressive, { rules: off }), false);
});

test('complications are progressive only, and on when no rules are stored', () => {
  for (const resolutionMode of ['d100', 'routed', 'straight', undefined]) {
    assert.equal(complicationsEnabled({ resolutionMode }, { rules: {} }), false, resolutionMode);
  }
  const progressive = { resolutionMode: 'progressive' };
  assert.equal(complicationsEnabled(progressive, undefined), true);
  assert.equal(complicationsEnabled(progressive, { rules: {} }), true);
  assert.equal(complicationsEnabled(progressive, {}), true);
});

test('the manager store keeps the switch through later rule edits, and clears it on', async () => {
  const settings = {
    lastManagedCraftingSystem: 'sys1',
    gatheringConfig: { systems: { sys1: { rules: { rewardSelectionMode: 'limitedDrops' } } } },
  };
  const system = makeSystem({ features: { gathering: true } });
  const store = createAdminStore(createServices(system, [], [], { settings }));
  const stored = () => settings.gatheringConfig.systems.sys1.rules;

  await store.updateGatheringRules('sys1', { progressiveComplications: false });
  assert.equal(stored().progressiveComplications, false);
  await store.updateGatheringRules('sys1', { rewardSelectionMode: 'limitedRarestDrops' });
  assert.equal(stored().progressiveComplications, false);
  assert.equal(stored().rewardSelectionMode, 'limitedRarestDrops');
  await store.updateGatheringRules('sys1', { progressiveComplications: true });
  assert.equal(Object.hasOwn(stored(), 'progressiveComplications'), false);
});
