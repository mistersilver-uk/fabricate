/**
 * Checks › Gathering › Triggers, mounted: each world control writes the trigger the gathering
 * normalizer keeps, d100's outcome step writes a shift or a failure, the presets follow the
 * breakage authority, an inert effect says so, and a held sandbox attempt marks the row it fired
 * without taking the outcome chip's place.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { flushSync } from '../../node_modules/svelte/src/index-client.js';
import { normalizeUnifiedTrigger } from '../../src/systems/normalize/craftingCheck.js';
import {
  normalizeGatheringTrigger,
  withD100Triggers,
} from '../../src/systems/normalize/gatheringTriggers.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { expandTrigger } from '../helpers/checkTriggersFixtures.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { openSelectPanel } from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const GATHERING = 'src/ui/svelte/apps/manager/checks/gathering';
const harness = createMountedComponentHarness({
  repoRoot: resolve(import.meta.dirname, '../..'),
  tmpPrefix: 'fabricate-gathering-triggers-',
  // The shared check editors' closure carries the routing and trigger evaluator this list reads.
  rawModules: [...CHECK_EDITOR_RAW_MODULES, `${GATHERING}/gatheringTriggerPresets.js`],
  compiledModules: [
    ...CHECK_EDITOR_COMPILED_MODULES,
    `${GATHERING}/GatheringTriggerEffects.svelte`,
    `${GATHERING}/GatheringD100TriggerOutcome.svelte`,
    `${GATHERING}/GatheringCheckTriggers.svelte`,
  ],
  componentPath: `${GATHERING}/GatheringCheckTriggers.svelte`,
});

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  harness.teardown();
});
afterEach(() => harness.remount());

const EVENTS = [
  { id: 'wolves', name: 'Wolf Pack' },
  { id: 'storm', name: 'Sudden Squall' },
];
const trigger = (id, condition, effects = {}) => ({
  id,
  condition,
  outcome: 'none',
  breakTools: false,
  tierStep: { mode: 'none', steps: 1, tierId: null },
  ...effects,
});
const total = (id, value = 1) => trigger(id, { type: 'rollTotal', operator: '>=', value });

/** Mounts `mode` over `triggers`, recording every emitted draft. */
async function mountMode(mode, triggers, props = {}) {
  const emitted = [];
  const value = {
    ...(mode === 'd100' ? { failureRule: 'none' } : { rollFormula: '1d20' }),
    checkBreakage: { triggers },
  };
  const root = await harness.mount({
    mode,
    value,
    events: EVENTS,
    limits: { stamina: true, nodes: true },
    onChange: (next) => {
      emitted.push(next);
    },
    ...props,
  });
  const last = () => emitted.at(-1)?.checkBreakage.triggers;
  return { root, emitted, last };
}

/** What the store keeps of a written trigger, through the slot's own normalizer. */
const kept = (mode, written) =>
  mode === 'd100'
    ? withD100Triggers({}, { checkBreakage: { triggers: [written] } }, normalizeUnifiedTrigger)
        .checkBreakage?.triggers[0]
    : normalizeGatheringTrigger(written, mode, normalizeUnifiedTrigger);

// `Select` hooks an empty-string value, "No forced event", as its unchanged row.
const NO_EVENT = '__unchanged__';

/** Opens the searchable event picker and clicks the row for `id`. */
function chooseEvent(root, id) {
  root.querySelector('[data-gathering-trigger-event]').click();
  flushSync();
  const row = root.querySelector(`.fabricate-select-popover [data-popover-option="${id}"]`);
  assert.ok(row, `the event picker offers ${id}`);
  row.click();
  flushSync();
}

function chooseSegment(root, attr, value) {
  const radio = root.querySelector(`[${attr}="${value}"] input[type="radio"]`);
  assert.ok(radio, `a ${attr}="${value}" segment`);
  radio.checked = true;
  radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
  flushSync();
}

describe('Gathering triggers (mounted): the break-tools card', () => {
  it('says the tools break on a pass or a failure, as gathering has no failure policy', async () => {
    const { root } = await mountMode('simple', [total('t1')], { breakageAuthority: 'checkDriven' });
    expandTrigger(root, 't1');
    const card = root.querySelector('[data-recipe-section="trigger-break-tools"]');
    assert.ok(
      card.textContent.includes(
        localized('FABRICATE.Admin.Manager.Checks.Gathering.Triggers.BreakTools')
      )
    );
  });
});

describe('Gathering triggers (mounted): the world step', () => {
  for (const mode of ['simple', 'routed', 'progressive', 'd100']) {
    it(`${mode}: the event, stamina and node controls write what the store keeps`, async () => {
      const condition =
        mode === 'd100'
          ? { type: 'd100Face', operator: '==', value: 100 }
          : { type: 'rollTotal', operator: '>=', value: 1 };
      const { root, last } = await mountMode(mode, [trigger('w', condition)]);
      expandTrigger(root, 'w');

      chooseEvent(root, 'storm');
      assert.equal(kept(mode, last()[0]).forceEventId, 'storm');

      chooseSegment(root, 'data-gathering-trigger-stamina', 'refundAll');
      assert.deepEqual(kept(mode, last()[0]).stamina, { mode: 'refundAll' });

      root.querySelector('[data-gathering-trigger-node]').click();
      flushSync();
      assert.equal(kept(mode, last()[0]).depletesNode, true);
    });
  }

  it('names a Progressive natural success by what the draft’s award card grants', async () => {
    const labels = async (awardStages) => {
      const value = { rollFormula: '1d20', awardMode: 'equal', awardStages };
      const { root } = await mountMode('progressive', [], { value });
      const text = root.textContent;
      harness.remount();
      return text;
    };
    const key = 'FABRICATE.Admin.Manager.Checks.Gathering.Presets';
    const [covers, awards] = ['NaturalCoversAll', 'NaturalAwardsAll'].map((name) =>
      rendered(`${key}.${name}`, { face: 20 })
    );
    const [highest, all] = [await labels('highest'), await labels('all')];
    assert.deepEqual([highest.includes(covers), highest.includes(awards)], [true, false]);
    assert.deepEqual([all.includes(covers), all.includes(awards)], [false, true]);
  });

  it('writes a signed stamina change, a negative one included', async () => {
    const { root, last } = await mountMode('simple', [total('w')]);
    expandTrigger(root, 'w');
    chooseSegment(root, 'data-gathering-trigger-stamina', 'change');
    assert.deepEqual(last()[0].stamina, { mode: 'change', amount: 1 });
    const input = root.querySelector('[data-gathering-trigger-stamina-amount]');
    assert.ok(input, 'the amount stepper renders once the cost is modified');
    // A signed stepper keeps a typed draft and commits it when the field is left.
    input.focus();
    input.value = '-3';
    input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
    input.dispatchEvent(new globalThis.FocusEvent('blur'));
    flushSync();
    assert.deepEqual(kept('simple', last()[0]).stamina, { mode: 'change', amount: -3 });
  });

  it('removes the event when No forced event is chosen', async () => {
    const { root, last } = await mountMode(
      'simple',
      [total('w', 1)].map((t) => ({ ...t, forceEventId: 'wolves' }))
    );
    expandTrigger(root, 'w');
    chooseEvent(root, NO_EVENT);
    assert.equal('forceEventId' in last()[0], false);
  });

  it('turns the event picker off with no events, and says where events are added', async () => {
    const { root } = await mountMode('simple', [total('w')], { events: [] });
    expandTrigger(root, 'w');
    assert.equal(root.querySelector('[data-gathering-trigger-event]').disabled, true);
    assert.match(
      root.querySelector('[data-gathering-trigger-events-note]').textContent,
      /Triggers\.NoEvents/
    );
    harness.remount();
    const stocked = await mountMode('simple', [total('w')]);
    expandTrigger(stocked.root, 'w');
    assert.equal(stocked.root.querySelector('[data-gathering-trigger-event]').disabled, false);
    assert.ok(stocked.root.querySelector('[data-gathering-trigger-events-note]') === null);
  });

  it('shows a stored event the library no longer has as missing', async () => {
    const gone = { ...total('w'), forceEventId: 'gone' };
    const { root } = await mountMode('simple', [gone], { events: [] });
    expandTrigger(root, 'w');
    const picker = root.querySelector('[data-gathering-trigger-event]');
    assert.match(picker.textContent, /MissingEvent/);
    assert.equal(picker.disabled, false, 'so the GM can clear it');
  });

  it('says an effect does nothing while its economy limitation is off', async () => {
    const effects = { stamina: { mode: 'refundAll' }, depletesNode: true };
    const off = await mountMode('simple', [{ ...total('w'), ...effects }], {
      limits: { stamina: false, nodes: false },
    });
    expandTrigger(off.root, 'w');
    const note = off.root.querySelector('[data-gathering-trigger-stamina-note]').textContent;
    assert.match(note, /StaminaOff/);
    assert.match(off.root.querySelector('[data-trigger="w"]').textContent, /NodesOff/);
    harness.remount();
    const on = await mountMode('simple', [{ ...total('w'), ...effects }]);
    expandTrigger(on.root, 'w');
    assert.match(
      on.root.querySelector('[data-gathering-trigger-stamina-note]').textContent,
      /StaminaFreeTask/
    );
    assert.doesNotMatch(on.root.querySelector('[data-trigger="w"]').textContent, /NodesOff/);
  });
});

describe('Gathering triggers (mounted): d100', () => {
  it('shifts the drop chances or forces a failure, never both', async () => {
    const { root, last } = await mountMode('d100', [
      trigger('d', { type: 'd100Face', operator: '==', value: 100 }),
    ]);
    expandTrigger(root, 'd');
    assert.ok(
      root.querySelector('[data-trigger-outcome="success"]') === null,
      'd100 forces no success'
    );
    chooseSegment(root, 'data-trigger-outcome', 'shift');
    assert.equal(kept('d100', last()[0]).dropChanceShift, 10);
    chooseSegment(root, 'data-trigger-outcome', 'failure');
    // The written trigger itself drops the shift, not only what the store keeps of it.
    assert.equal(last()[0].outcome, 'failure');
    assert.equal('dropChanceShift' in last()[0], false);
  });

  it('stages a typed face as a whole 1 to 100, which save keeps with its effects', async () => {
    const shift = { dropChanceShift: 10 };
    const { root, emitted, last } = await mountMode('d100', [
      trigger('d', { type: 'd100Face', operator: '==', value: 40 }, shift),
    ]);
    expandTrigger(root, 'd');
    const input = root.querySelector('[data-trigger-value]');
    const type = (raw, event = 'input') => {
      input.value = raw;
      input.dispatchEvent(new globalThis.Event(event, { bubbles: true }));
      flushSync();
    };
    for (const [raw, face] of [
      ['0', 1],
      ['101', 100],
      ['2.5', 3],
    ]) {
      type(raw);
      assert.equal(input.value, String(face), `${raw} reads ${face}`);
      assert.equal(kept('d100', last()[0]).condition.value, face, `${raw} saves as ${face}`);
      assert.equal(kept('d100', last()[0]).dropChanceShift, 10, `${raw} keeps its shift`);
    }
    const before = emitted.length;
    type('');
    type('', 'change');
    assert.equal(emitted.length, before, 'a cleared face stages nothing');
    assert.equal(input.value, '3', 'and shows the face it still holds once left');
  });

  it('offers only the d100 face as a condition', async () => {
    const { root } = await mountMode('d100', [
      trigger('d', { type: 'd100Face', operator: '==', value: 1 }),
    ]);
    expandTrigger(root, 'd');
    assert.ok(root.querySelector('[data-gathering-d100-outcome]'));
    assert.ok(root.querySelector('[data-trigger-group]') === null, 'd100 has no dice group');
  });
});

const presetLabels = (root) =>
  [...root.querySelectorAll(':scope [data-check-trigger-presets] button')].map(
    (button) => button.textContent
  );

/** Types `raw` into a committing stepper and leaves it. */
function typeStep(input, raw) {
  input.focus();
  input.value = raw;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
  input.dispatchEvent(new globalThis.FocusEvent('blur'));
  flushSync();
}

const radioNames = (root, attr) =>
  [...root.querySelectorAll(`[${attr}] input[type="radio"]`)].map((radio) => radio.name);

describe('Gathering triggers (mounted): what the controls show and clear', () => {
  const stored = {
    ...total('w'),
    forceEventId: 'wolves',
    depletesNode: true,
    stamina: { mode: 'change', amount: -2 },
  };

  it('shows a stored trigger in its controls, and turns the node off by removing it', async () => {
    const { root, last } = await mountMode('simple', [stored]);
    expandTrigger(root, 'w');
    assert.match(root.querySelector('[data-gathering-trigger-event]').textContent, /Wolf Pack/);
    const node = root.querySelector('[data-gathering-trigger-node]');
    assert.equal(node.getAttribute('aria-pressed'), 'true');
    assert.equal(root.querySelector('[data-gathering-trigger-stamina-amount]').value, '\u{2212}2');
    const checked = root.querySelector(':scope [data-gathering-trigger-stamina="change"] input');
    assert.equal(checked.checked, true);
    node.click();
    flushSync();
    assert.equal('depletesNode' in last()[0], false);
  });

  it('gives each open trigger its own stamina group, and offers no event without an id', async () => {
    const { root, last } = await mountMode('simple', [total('a'), total('b')], {
      events: [{ name: 'Nameless' }, ...EVENTS],
    });
    expandTrigger(root, 'a');
    const first = radioNames(root, 'data-gathering-trigger-stamina');
    expandTrigger(root, 'b');
    const second = radioNames(root, 'data-gathering-trigger-stamina');
    assert.notEqual(first[0], second[0]);
    chooseSegment(root, 'data-gathering-trigger-stamina', 'refundAll');
    assert.deepEqual(last()[0], total('a'), 'the other trigger is untouched');
    root.querySelector('[data-gathering-trigger-event]').click();
    flushSync();
    const rows = [
      ...root.querySelectorAll(':scope .fabricate-select-popover [data-popover-option]'),
    ];
    assert.ok(rows.every((row) => !/Nameless/.test(row.textContent)));
  });

  it('clears the stamina on None or 0, keeps whole amounts, and explains a change', async () => {
    const { root, last } = await mountMode('simple', [stored]);
    expandTrigger(root, 'w');
    const note = () => root.querySelector('[data-gathering-trigger-stamina-note]').textContent;
    assert.match(note(), /StaminaHelp/);
    typeStep(root.querySelector('[data-gathering-trigger-stamina-amount]'), '2.7');
    assert.deepEqual(last()[0].stamina, { mode: 'change', amount: 2 });
    typeStep(root.querySelector('[data-gathering-trigger-stamina-amount]'), '0');
    assert.equal('stamina' in last()[0], false);
    harness.remount();
    const again = await mountMode('simple', [stored]);
    expandTrigger(again.root, 'w');
    chooseSegment(again.root, 'data-gathering-trigger-stamina', 'refundAll');
    assert.doesNotMatch(
      again.root.querySelector('[data-gathering-trigger-stamina-note]').textContent,
      /StaminaHelp/
    );
    chooseSegment(again.root, 'data-gathering-trigger-stamina', 'none');
    assert.equal('stamina' in again.last()[0], false);
  });

  it("clamps d100's shift to 100 either way, and No change or 0 clears it", async () => {
    const face = (id) => trigger(id, { type: 'd100Face', operator: '==', value: 50 });
    const shifted = { ...face('d'), dropChanceShift: 20 };
    const { root, last, emitted } = await mountMode('d100', [shifted, face('e')]);
    expandTrigger(root, 'd');
    const shift = () => root.querySelector('[data-gathering-trigger-shift]');
    typeStep(shift(), '150');
    assert.equal(last()[0].dropChanceShift, 100);
    typeStep(shift(), '-150');
    assert.equal(last()[0].dropChanceShift, -100);
    const names = radioNames(root, 'data-trigger-outcome');
    chooseSegment(root, 'data-trigger-outcome', 'none');
    assert.equal('dropChanceShift' in last()[0], false, 'No change clears the shift');
    chooseSegment(root, 'data-trigger-outcome', 'shift');
    await harness.setProps({ value: emitted.at(-1) });
    typeStep(shift(), '0');
    assert.equal('dropChanceShift' in last()[0], false, 'and so does 0');
    assert.equal(last()[0].outcome, 'none');
    expandTrigger(root, 'e');
    assert.notEqual(radioNames(root, 'data-trigger-outcome')[0], names[0]);
  });

  it('hides Natural 1 fails from d100 under a failure rule that already fails a 1', async () => {
    const { root } = await mountMode('d100', [], {
      value: { failureRule: 'threshold', failureBelow: 5, checkBreakage: { triggers: [] } },
    });
    assert.ok(presetLabels(root).every((label) => !/D100NaturalOne/.test(label)));
    harness.remount();
    const none = await mountMode('d100', []);
    assert.ok(presetLabels(none.root).some((label) => /D100NaturalOne/.test(label)));
  });
});

describe('Gathering triggers (mounted): the slot around the list', () => {
  // What a trigger edit must never drop from the slot it writes into.
  const KEEP = {
    simple: { rollFormula: '1d20 + 2', evaluation: { product: 'sum', direction: 'under' } },
    routed: { rollFormula: '2d10', type: 'relative', evaluation: { product: 'sum' } },
    progressive: { rollFormula: '1d12', evaluation: { product: 'sum' } },
    d100: { failureRule: 'threshold', failureBelow: 7 },
  };
  const FACE = { type: 'd100Face', operator: '==', value: 50 };

  for (const [mode, kept] of Object.entries(KEEP)) {
    it(`${mode}: every edit keeps the slot's own fields`, async () => {
      const condition = mode === 'd100' ? FACE : { type: 'rollTotal', operator: '>=', value: 1 };
      const { root, emitted } = await mountMode(mode, [], {
        value: { ...kept, checkBreakage: { triggers: [trigger('w', condition)] } },
      });
      expandTrigger(root, 'w');
      chooseEvent(root, 'storm');
      chooseSegment(root, 'data-gathering-trigger-stamina', 'refundAll');
      root.querySelector('[data-gathering-trigger-node]').click();
      root.querySelector(':scope [data-check-trigger-presets] button').click();
      flushSync();
      assert.equal(emitted.length, 4);
      for (const [index, next] of emitted.entries()) {
        for (const [key, value] of Object.entries(kept)) {
          assert.deepEqual(next[key], value, `${mode} edit ${index} keeps ${key}`);
        }
      }
    });
  }

  for (const [mode, kept] of Object.entries(KEEP)) {
    it(`${mode}: stages the effects in the order a save keeps, whatever order they are set in`, async () => {
      const condition = mode === 'd100' ? FACE : { type: 'rollTotal', operator: '>=', value: 1 };
      const slot = { ...kept, checkBreakage: { triggers: [trigger('w', condition)] } };
      const { root, emitted } = await mountMode(mode, [], { value: slot });
      expandTrigger(root, 'w');
      const settle = () => harness.setProps({ value: emitted.at(-1) });
      chooseEvent(root, 'storm');
      await settle();
      root.querySelector('[data-gathering-trigger-node]').click();
      await settle();
      chooseSegment(root, 'data-gathering-trigger-stamina', 'refundAll');
      const [written] = emitted.at(-1).checkBreakage.triggers;
      const effects = ['stamina', 'depletesNode', 'forceEventId'];
      assert.deepEqual(
        Object.keys(written).filter((key) => effects.includes(key)),
        effects
      );
    });
  }

  it('drops the block of a d100 rule whose last trigger is removed', async () => {
    const { root, emitted } = await mountMode('d100', [trigger('w', FACE)]);
    root.querySelector(':scope [data-trigger="w"] [data-rule-row-remove]').click();
    flushSync();
    assert.equal('checkBreakage' in emitted.at(-1), false);
  });

  it('moves focus to the head of a trigger just added, by the button or a preset', async () => {
    const { root, emitted } = await mountMode('simple', [total('w')]);
    const added = async (button) => {
      button.click();
      await harness.setProps({ value: emitted.at(-1) });
      await Promise.resolve();
      flushSync();
      const id = emitted.at(-1).checkBreakage.triggers.at(-1).id;
      const head = root.querySelector(`:scope [data-trigger="${id}"] [data-rule-row-disclosure]`);
      return root.ownerDocument.activeElement === head;
    };
    assert.ok(await added(root.querySelector('[data-add-trigger]')), 'Add trigger');
    const preset = root.querySelector(':scope [data-check-trigger-presets] button');
    assert.ok(await added(preset), 'a preset');
  });

  it('draws the break-tools card only under check-driven breakage, else says why', async () => {
    const plain = await mountMode('simple', [total('w')]);
    expandTrigger(plain.root, 'w');
    assert.ok(plain.root.querySelector('[data-trigger-break]') === null);
    assert.match(
      plain.root.querySelector('[data-trigger-break-unavailable]').textContent,
      /Gathering\.Triggers\.BreakUnavailable/,
      "gathering's own note says where the setting is"
    );
    harness.remount();
    const driven = await mountMode('simple', [total('w')], { breakageAuthority: 'checkDriven' });
    expandTrigger(driven.root, 'w');
    assert.ok(driven.root.querySelector('[data-trigger-break]'));
  });

  it('gates the margin and the applied modifier on a counting check', async () => {
    const count = { product: 'count', pool: { formula: '4d6' } };
    const { root } = await mountMode('simple', [], {
      value: { evaluation: count, checkBreakage: { triggers: [total('w')] } },
    });
    expandTrigger(root, 'w');
    const panel = openSelectPanel(root, '[data-trigger-condition-type]');
    for (const kind of ['margin', 'appliedModifier']) {
      const row = panel.querySelector(`[data-popover-option="${kind}"]`);
      assert.equal(row?.getAttribute('aria-disabled'), 'true', kind);
    }
  });

  it('offers the margin on relative bands and gates it on fixed ones', async () => {
    const offered = async (type) => {
      const { root } = await mountMode('routed', [], {
        value: { rollFormula: '1d20', type, checkBreakage: { triggers: [total('w')] } },
      });
      expandTrigger(root, 'w');
      const panel = openSelectPanel(root, '[data-trigger-condition-type]');
      const row = panel.querySelector('[data-popover-option="margin"]');
      harness.remount();
      return row?.getAttribute('aria-disabled') ?? 'live';
    };
    assert.equal(await offered('relative'), 'live');
    assert.equal(await offered('fixed'), 'true');
  });
});

describe('Gathering triggers (mounted): presets and the fired state', () => {
  it('offers the tools preset only under check-driven breakage', async () => {
    const plain = await mountMode('simple', []);
    assert.ok(presetLabels(plain.root).every((label) => !/BadTools/.test(label)));
    harness.remount();
    const driven = await mountMode('simple', [], { breakageAuthority: 'checkDriven' });
    assert.ok(presetLabels(driven.root).some((label) => /BadTools/.test(label)));
  });

  it('forces the first enabled event, and offers no event preset when none is enabled', async () => {
    const off = (event) => ({ ...event, enabled: false });
    const { root, last } = await mountMode('simple', [], { events: [off(EVENTS[0]), EVENTS[1]] });
    const button = [...root.querySelectorAll(':scope [data-check-trigger-presets] button')].find(
      (candidate) => /BadEvent/.test(candidate.textContent)
    );
    button.click();
    flushSync();
    assert.equal(last()[0].forceEventId, 'storm');
    harness.remount();
    const none = await mountMode('simple', [], { events: EVENTS.map(off) });
    assert.ok(presetLabels(none.root).every((label) => !/BadEvent/.test(label)));
  });

  it('marks the rows the held attempt fired beside their outcome chip, and no other', async () => {
    const triggers = [{ ...total('hit', 15), stamina: { mode: 'refundAll' } }, total('miss', 19)];
    const { root } = await mountMode('simple', triggers, { firedIds: ['hit'] });
    const hit = root.querySelector('[data-trigger="hit"]');
    assert.ok(hit.querySelector('[data-rule-row-chip]'), 'the outcome chip stays');
    assert.ok(hit.querySelector('[data-rule-row-status]'), 'the fired chip is added');
    assert.ok(
      root.querySelector(':scope [data-trigger="miss"] [data-rule-row-status]') === null,
      'a trigger the roll missed is not marked'
    );
  });

  it('marks a d100 row the held attempt fired', async () => {
    const face = { id: 'face', condition: { type: 'd100Face', operator: '==', value: 40 } };
    const { root } = await mountMode('d100', [face], { firedIds: ['face'] });
    assert.ok(root.querySelector(':scope [data-trigger="face"] [data-rule-row-status]'));
  });

  it('draws no fired chip without a held roll', async () => {
    const { root } = await mountMode('simple', [total('hit', 1)]);
    assert.ok(root.querySelector('[data-rule-row-status]') === null, 'nothing is marked');
  });
});
