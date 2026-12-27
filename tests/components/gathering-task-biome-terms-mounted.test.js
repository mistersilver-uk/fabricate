/**
 * The Biomes card's biome check terms (#3874), mounted in the task editor's Overview: each mode
 * draws the inputs its check reads, a typed Roll and DC shift write the task's `biomeCheckTerms`
 * and read back, removing a biome removes its term, several biomes name the rule they combine
 * under, and a stored value the mode does not read is counted as kept.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { typeFormatted } from '../helpers/checkUnderAuthoring.js';
import { createGatheringTaskEditorHarness } from '../helpers/gatheringTaskEditorHarness.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

const TASKS = 'FABRICATE.Admin.Manager.Environment.Tasks';
const RULES = 'FABRICATE.Admin.Manager.Environment.Rules';
const BIOMES = [
  { id: 'forest', label: 'Forest', icon: 'fas fa-tree' },
  { id: 'marsh', label: 'Marsh', icon: 'fas fa-water' },
];
const ROUTED = {
  rollFormula: '1d20',
  dc: 15,
  type: 'relative',
  thresholdMode: 'meet',
  relativeOutcomes: [{ id: 't-yield', name: 'Yield', success: true, dc: 0 }],
};
const CHECKS = {
  simple: { enabled: true, simple: { rollFormula: '1d20', dc: 12 }, routed: ROUTED },
  simpleOff: { enabled: false, simple: { rollFormula: '1d20', dc: 12 }, routed: ROUTED },
  routed: { enabled: true, routed: ROUTED },
  routedFixed: { enabled: true, routed: { ...ROUTED, type: 'fixed' } },
  progressive: { enabled: true, routed: ROUTED, progressive: { rollFormula: '1d20' } },
  d100: { enabled: true, routed: ROUTED },
};
const MODES = {
  simple: 'simple',
  simpleOff: 'simple',
  routed: 'routed',
  routedFixed: 'routed',
  progressive: 'progressive',
  d100: 'd100',
};

const harness = createGatheringTaskEditorHarness('fabricate-gathering-task-biome-terms-');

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

/** Mount one task's Overview under `check`, writing each patch back as the route model does. */
async function mountCard(task, check = 'routed', props = {}) {
  const updates = [];
  let current = { id: 'task-1', name: 'Forage', dropRows: [], biomes: ['forest'], ...task };
  const root = await harness.mount({
    task: current,
    activeTab: 'overview',
    biomeOptions: BIOMES,
    resolutionMode: MODES[check],
    gatheringCheck: CHECKS[check],
    ...props,
    onUpdateTask: (patch) => {
      updates.push(patch);
      current = { ...current, ...patch };
      void harness.setProps({ task: current });
    },
  });
  const card = () => root.querySelector('[data-gathering-task-biomes]');
  const one = (selector) => card().querySelector(selector);
  return {
    updates,
    card,
    current: () => current,
    roll: (id = 'forest') => one(`[data-gathering-task-biome-roll="${id}"]`),
    shift: (id = 'forest') => one(`[data-gathering-task-biome-shift="${id}"]`),
    reached: (id = 'forest') =>
      one(`[data-gathering-task-biome="${id}"] [data-gathering-task-biome-dc]`),
    kept: () => [...card().querySelectorAll('[data-gathering-task-biomes-kept]')],
    settle: () => harness.setProps({}),
  };
}

describe('the Biomes card’s check terms', () => {
  it('draws a Roll wherever a check rolls, and a DC shift only for Routed relative', async () => {
    const expected = {
      simple: [true, false],
      simpleOff: [false, false],
      routed: [true, true],
      routedFixed: [true, false],
      progressive: [true, false],
      d100: [false, false],
    };
    for (const [check, [roll, shift]] of Object.entries(expected)) {
      const view = await mountCard({}, check);
      assert.equal(Boolean(view.roll()), roll, `${check} Roll`);
      assert.equal(Boolean(view.shift()), shift, `${check} DC shift`);
      const title = view.card().textContent;
      assert.equal(title.includes(localized(`${TASKS}.BiomesTermsTitle`)), roll, `${check} title`);
      await harness.remount();
    }
  });

  it('writes a typed Roll and DC shift, which read back after a reload', async () => {
    const view = await mountCard({ biomes: ['forest', 'marsh'] });
    const roll = view.roll('marsh');
    roll.value = '1d4 + @abilities.wis.mod';
    roll.dispatchEvent(new Event('input', { bubbles: true }));
    await view.settle();
    typeFormatted(view.shift('marsh'), '-2');
    await view.settle();
    assert.deepEqual(view.current().biomeCheckTerms, [
      { biomeId: 'marsh', formula: '1d4 + @abilities.wis.mod', dcShift: -2 },
    ]);
    assert.equal(view.reached('marsh').dataset.gatheringTaskBiomeDc, '13', 'DC 15 moved by −2');
    const saved = view.current();
    await harness.remount();
    const reloaded = await mountCard(saved);
    assert.equal(reloaded.roll('marsh').value, '1d4 + @abilities.wis.mod');
    assert.equal(reloaded.roll('forest').value, '', 'a biome with no term reads empty');
    assert.equal(reloaded.reached('marsh').dataset.gatheringTaskBiomeDc, '13');
  });

  it('removes a biome’s term with the biome', async () => {
    const terms = [
      { biomeId: 'forest', formula: '1d4', dcShift: null },
      { biomeId: 'marsh', formula: null, dcShift: 3 },
    ];
    const view = await mountCard({ biomes: ['forest', 'marsh'], biomeCheckTerms: terms });
    view.card().querySelector('[data-gathering-task-biome-remove="forest"]').click();
    await view.settle();
    assert.deepEqual(view.updates.at(-1), { biomes: ['marsh'], biomeCheckTerms: [terms[1]] });
  });

  it('names the rule several biomes combine under', async () => {
    const view = await mountCard({ biomes: ['forest', 'marsh'] }, 'routed', {
      rewardRules: { biomeModifierAggregation: 'dominant' },
    });
    const caption = view.card().querySelector('[data-gathering-task-biomes-combine]');
    assert.equal(caption?.dataset.gatheringTaskBiomesCombine, 'dominant');
    assert.ok(caption.textContent.includes(localized(`${RULES}.BiomeAggregationDominant`)));
    await harness.remount();
    const single = await mountCard({ biomes: ['forest'] });
    assert.ok(
      single.card().querySelector('[data-gathering-task-biomes-combine]') === null,
      'one biome needs no rule'
    );
  });

  it('counts what the mode keeps but does not read', async () => {
    const terms = [{ biomeId: 'forest', formula: '1d4', dcShift: 2 }];
    const off = await mountCard({ biomeCheckTerms: terms }, 'simpleOff');
    assert.deepEqual(
      off.kept().map((line) => line.textContent.trim()),
      [localized(`${TASKS}.BiomesKeptTermsOne`)],
      'one biome keeps its Roll and DC shift while the check is off'
    );
    await harness.remount();
    const fixed = await mountCard({ biomeCheckTerms: terms }, 'routedFixed');
    assert.deepEqual(
      fixed.kept().map((line) => line.textContent.trim()),
      [localized(`${TASKS}.BiomesKeptShiftsFixed`)]
    );
    await harness.remount();
    const simple = await mountCard({ biomeCheckTerms: terms }, 'simple');
    assert.deepEqual(
      simple.kept().map((line) => line.textContent.trim()),
      [localized(`${TASKS}.BiomesKeptShiftsMode`)],
      'Simple reads the Roll and keeps the shift, for its mode'
    );
    await harness.remount();
    const read = await mountCard({ biomeCheckTerms: terms }, 'routed');
    assert.equal(read.kept().length, 0, 'a check that reads both keeps nothing unread');
  });
});
