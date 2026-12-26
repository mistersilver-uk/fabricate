/**
 * A gathering trigger's stored world effects: `stamina` (all back, or a non-zero whole change)
 * and `depletesNode`, each kept only when set and valid, in every gathering slot and on every
 * condition kind; crafting and salvage keep neither. `firedTriggerEffects` reads them.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { prepareForImport } from '../src/systems/CraftingSystemExporter.js';
import { CraftingSystemManager } from '../src/systems/CraftingSystemManager.js';
import { firedTriggerEffects } from '../src/systems/gatheringTriggerEffects.js';
import {
  normalizeCraftingCheck,
  normalizeGatheringCraftingCheck,
  normalizeSalvageCraftingCheck,
} from '../src/systems/normalize/craftingCheck.js';
import { GATHERING_TRIGGER_KINDS } from '../src/systems/normalize/gatheringTriggers.js';

import { exportCurrent, makeHarness } from './helpers/authoringExportHarness.js';
import { buildFullAuthoringFixture, FIXTURE_SYSTEM_ID } from './helpers/fullAuthoringFixture.js';

const CONDITIONS = {
  rollTotal: { type: 'rollTotal', operator: '>=', value: 15 },
  margin: { type: 'margin', operator: '>=', value: 0 },
  appliedModifier: { type: 'appliedModifier', operator: '!=', value: 0 },
  progressiveValue: { type: 'progressiveValue', operator: '>', value: 2 },
  outcomeTier: { type: 'outcomeTier', tierIds: ['t1'], outcomeKeys: [] },
  diceGroup: { type: 'diceGroup', groupId: 0, aggregate: 'total', operator: '==', value: 20 },
  d100Face: { type: 'd100Face', operator: '>=', value: 95 },
};

const STORED = [
  [{ mode: 'refundAll', amount: 4 }, true, { stamina: { mode: 'refundAll' }, depletesNode: true }],
  [{ mode: 'change', amount: -2 }, false, { stamina: { mode: 'change', amount: -2 } }],
  [{ mode: 'change', amount: 3 }, 'yes', { stamina: { mode: 'change', amount: 3 } }],
  [{ mode: 'change', amount: 0 }, null, {}],
  [{ mode: 'change', amount: 1.5 }, undefined, {}],
  [{ mode: 'change', amount: '2' }, 1, {}],
  [{ mode: 'drain' }, true, { depletesNode: true }],
  [null, false, { forceEventId: 'event-quake' }, '  event-quake '],
  [null, false, {}, ' '.repeat(3)],
  [null, false, {}, 7],
];

const effectsOf = ({ stamina, depletesNode, forceEventId }) => ({
  ...(stamina !== undefined && { stamina }),
  ...(depletesNode !== undefined && { depletesNode }),
  ...(forceEventId !== undefined && { forceEventId }),
});
// A trigger with an effect and neither `outcome` nor `breakTools` breaks no tool; one left with
// no effect is an old break-only entry and keeps breaking.
const breaksOf = (kept) => Object.keys(kept).length === 0;

let saved;
beforeEach(() => {
  saved = { foundry: globalThis.foundry, game: globalThis.game };
  Object.assign(globalThis, { foundry: { utils: { randomID: () => 'generated' } } });
});
afterEach(() => {
  Object.assign(globalThis, saved);
});

describe('gathering trigger world effects', () => {
  for (const [slot, kinds] of Object.entries(GATHERING_TRIGGER_KINDS)) {
    for (const kind of kinds) {
      it(`${slot} keeps only valid effects on a ${kind} trigger, and a re-read keeps them`, () => {
        const triggers = STORED.map(([stamina, depletesNode, , forceEventId], index) => ({
          id: `t${index}`,
          condition: CONDITIONS[kind],
          stamina,
          depletesNode,
          forceEventId,
        }));
        const check = { [slot]: { rollFormula: '1d20', checkBreakage: { triggers } } };
        const once = normalizeGatheringCraftingCheck(check)[slot].checkBreakage.triggers;
        assert.deepEqual(
          once.map(effectsOf),
          STORED.map((entry) => entry[2])
        );
        assert.deepEqual(
          once.map((trigger) => trigger.breakTools),
          STORED.map((entry) => breaksOf(entry[2]))
        );
        const twice = normalizeGatheringCraftingCheck({
          [slot]: { ...check[slot], checkBreakage: { triggers: once } },
        });
        assert.deepEqual(twice[slot].checkBreakage.triggers, once);
      });
    }
  }

  it('crafting and salvage keep neither effect', () => {
    const trigger = { id: 't', condition: CONDITIONS.rollTotal, ...STORED[0][2] };
    for (const normalize of [normalizeCraftingCheck, normalizeSalvageCraftingCheck]) {
      const slot = normalize({
        simple: { rollFormula: '1d20', checkBreakage: { triggers: [trigger] } },
      }).simple;
      assert.deepEqual(effectsOf(slot.checkBreakage.triggers[0]), {});
    }
  });
});

describe('firedTriggerEffects', () => {
  const view = { engineEvaluated: true, data: { total: 16 } };
  const at = (id, effects, value = 15) => ({
    id,
    condition: { ...CONDITIONS.rollTotal, value },
    ...effects,
  });

  it('sums every fired change, and reads refund and node from any fired trigger', () => {
    const triggers = [
      at('a', { stamina: { mode: 'change', amount: 2 } }),
      at('b', { stamina: { mode: 'change', amount: -5 }, depletesNode: true }),
      at('c', { stamina: { mode: 'refundAll' } }),
      at('missed', { stamina: { mode: 'change', amount: 9 }, depletesNode: true }, 17),
      at('no-effect', { outcome: 'success' }),
    ];
    assert.deepEqual(firedTriggerEffects(triggers, view), {
      firedIds: ['a', 'b', 'c'],
      refundAll: true,
      staminaChange: -3,
      depletesNode: true,
      forceEventIds: [],
    });
  });

  it('fires nothing on a result the engine did not evaluate', () => {
    const triggers = [at('a', { depletesNode: true })];
    const none = firedTriggerEffects(triggers, { ...view, engineEvaluated: false });
    assert.deepEqual([none.firedIds, none.depletesNode], [[], false]);
  });
});

describe('an effect-only trigger breaks no tool through import or the system API', () => {
  const EFFECT_ONLY = {
    id: 'effect-only',
    condition: CONDITIONS.rollTotal,
    stamina: { mode: 'refundAll' },
  };
  const BREAK_ONLY = { id: 'break-only', condition: CONDITIONS.rollTotal };
  const simple = (triggers) => ({ rollFormula: '1d20', checkBreakage: { triggers } });
  const breaks = (manager, id) =>
    manager
      .getSystem(id)
      .gatheringCraftingCheck.simple.checkBreakage.triggers.map((t) => [t.id, t.breakTools]);

  async function importedManager() {
    Object.assign(globalThis, {
      foundry: { utils: { randomID: () => 'rid', deepClone: structuredClone } },
      game: { user: { id: 'gm', isGM: true }, system: { id: 'generic' }, actors: [] },
    });
    const fixture = buildFullAuthoringFixture();
    const payload = exportCurrent(makeHarness(fixture), FIXTURE_SYSTEM_ID);
    payload.system.gatheringCraftingCheck.simple = simple([EFFECT_ONLY, BREAK_ONLY]);
    const manager = new CraftingSystemManager({ getRecipes: () => [], getRecipe: () => null });
    Object.assign(manager, { initialized: true, save: async () => {} });
    const created = await manager.createSystem(prepareForImport(payload, 'keep').system);
    return { manager, id: created.id };
  }

  it('an imported system keeps the old reading only for the entry with no effect', async () => {
    const { manager, id } = await importedManager();
    assert.deepEqual(breaks(manager, id), [
      ['effect-only', false],
      ['break-only', true],
    ]);
  });

  it('a system updated through the API does the same', async () => {
    const { manager, id } = await importedManager();
    const triggers = [
      { ...EFFECT_ONLY, id: 'api-effect' },
      { ...BREAK_ONLY, id: 'api-break' },
    ];
    await manager.updateSystem(id, { gatheringCraftingCheck: { simple: simple(triggers) } });
    assert.deepEqual(breaks(manager, id), [
      ['api-effect', false],
      ['api-break', true],
    ]);
  });
});
