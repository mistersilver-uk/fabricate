/**
 * A counting pool's additional-dice group, driven through its real controls in the
 * simple, routed and progressive editors. Every write is asserted on that editor's own persisted
 * evaluation, with every other key of the record and of the pool kept.
 */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import { tick } from 'svelte';

import { normalizeCheckEvaluation } from '../../src/systems/normalize/checkEvaluation.js';
import { previewCharacter } from '../../src/ui/svelte/apps/manager/checks/checkPreview.js';
import {
  CHECK_EDITOR_COMPILED_MODULES,
  CHECK_EDITOR_RAW_MODULES,
} from '../helpers/checksHarnessModules.js';
import { installKeyedI18n, localized, rendered } from '../helpers/localizedCopy.js';
import { installMacroHooks } from '../helpers/macroHooksFake.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const DICE = 'FABRICATE.Admin.Manager.Checks.AdditionalDice';
const EVAL = 'FABRICATE.Admin.Manager.Checks.Evaluation';

const PATH = 'system.resources.momentum.value';

/** A stored record off every default, so a control that drops or rewrites a key shows. */
const STORED = Object.freeze({
  enabled: false,
  source: 'path',
  path: PATH,
  readMacroUuid: 'Macro.read',
  spendMacroUuid: 'Macro.spend',
  max: 3,
  label: 'Momentum',
});

const counting = (additionalDice = STORED) =>
  normalizeCheckEvaluation({
    product: 'count',
    direction: 'under',
    pool: { die: 20, base: '2', threshold: '10', additionalDice },
  });

const base = (additionalDice) => ({
  rollFormula: '',
  checkBreakage: { triggers: [] },
  offerSituationalBonus: true,
  evaluation: counting(additionalDice),
});

const editorHarness = (name, file) =>
  createMountedComponentHarness({
    repoRoot,
    tmpPrefix: `fabricate-check-additional-dice-${name}-`,
    rawModules: CHECK_EDITOR_RAW_MODULES,
    compiledModules: CHECK_EDITOR_COMPILED_MODULES,
    componentPath: `src/ui/svelte/apps/manager/checks/${file}.svelte`,
  });

const EDITORS = [
  {
    name: 'simple',
    harness: editorHarness('simple', 'SimpleCraftingCheckEditor'),
    value: (record) => ({
      ...base(record),
      dc: 12,
      thresholdMode: 'meet',
      dcMode: 'static',
      tiers: [],
      macroUuid: null,
    }),
  },
  {
    name: 'routed',
    harness: editorHarness('routed', 'CraftingCheckEditor'),
    value: (record) => ({
      ...base(record),
      type: 'relative',
      dc: 12,
      thresholdMode: 'meet',
      dcMode: 'static',
      macroUuid: null,
      tiers: [],
      relativeOutcomes: [
        { id: 'hit', name: 'Hit', success: true, breakTools: false, dc: 0, adjustment: 1 },
        { id: 'miss', name: 'Miss', success: false, breakTools: false, dc: -4, adjustment: null },
      ],
      fixedOutcomes: [],
    }),
  },
  {
    name: 'progressive',
    harness: editorHarness('progressive', 'ProgressiveCraftingCheckEditor'),
    value: (record) => ({ ...base(record), awardMode: 'equal' }),
  },
];

// Core's `foundry.utils` walks: the whole key first, then one segment at a time.
function walk(object, key) {
  if (!key || !object) return { found: false };
  if (key in object) return { found: true, value: object[key] };
  let target = object;
  for (const segment of key.split('.')) {
    if (!target || typeof target !== 'object' || !(segment in target)) return { found: false };
    target = target[segment];
  }
  return { found: true, value: target };
}

/** A Preview-as actor whose prepared data disagrees with its stored source. */
const actor = (stored, overrides = {}) => ({
  name: 'Brenna',
  _source: { system: { resources: { momentum: { value: stored } } } },
  system: { resources: { momentum: { value: 9 } } },
  overrides,
  getRollData: () => ({ resources: { momentum: { value: 9 } } }),
});

const MACROS = {
  'Macro.read': { name: 'Read Momentum', type: 'script' },
  'Macro.spend': { name: 'Spend Momentum', type: 'script' },
  'Macro.other': { name: 'Spend Focus', type: 'script' },
  'Macro.chat': { name: 'Announce', type: 'chat' },
};

const saved = {};
let restoreI18n;
const notices = { warn: [], info: [], error: [] };
const copied = [];

const record = (list) => (entry) => {
  list.push(entry);
};

function installFoundryUtils() {
  saved.foundry = globalThis.foundry;
  Object.assign(globalThis, {
    foundry: {
      utils: {
        getProperty: (object, key) => walk(object, key).value,
        hasProperty: (object, key) => walk(object, key).found,
      },
    },
  });
}

function installGlobals() {
  installFoundryUtils();
  saved.fromUuid = globalThis.fromUuid;
  saved.ui = globalThis.ui;
  Object.assign(globalThis, {
    fromUuid: async (uuid) => MACROS[uuid] ?? null,
    ui: {
      notifications: Object.fromEntries(
        Object.entries(notices).map(([level, list]) => [level, record(list)])
      ),
    },
  });
  Object.defineProperty(globalThis.navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async (text) => record(copied)(text) },
  });
  restoreI18n = installKeyedI18n({ fillSlots: true });
}

function restoreGlobals() {
  restoreI18n();
  Object.assign(globalThis, saved);
}

/** The macro lookups and clipboard writes resolve in microtasks; `tick` flushes what they set. */
const settle = () => tick();

/** A controlled mount: every emission is fed back as the next `value`, as the route model does. */
async function mountControlled(harness, value, props = {}) {
  const state = { value };
  const root = await harness.mount({
    value,
    section: 'roll',
    ...props,
    onChange: (next) => {
      state.value = next;
    },
  });
  await settle();
  await harness.setProps({ value: state.value });
  state.root = root;
  state.act = async (fn) => {
    await fn(root);
    await settle();
    await harness.setProps({ value: state.value });
  };
  state.query = (selector) => root.querySelector(selector);
  state.text = (selector) => root.querySelector(selector)?.textContent.trim() ?? '';
  state.record = () => state.value.evaluation.pool.additionalDice;
  return state;
}

function choose(root, attr, value) {
  const radio = root.querySelector(`[${attr}="${value}"] input[type="radio"]`);
  assert.ok(Boolean(radio), `a radio exists for ${attr}="${value}"`);
  radio.checked = true;
  radio.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
}

function type(input, text) {
  assert.ok(Boolean(input), 'the input exists');
  input.value = text;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
}

function fireDrop(node, data) {
  const event = new globalThis.Event('drop', { bubbles: true, cancelable: true });
  event.dataTransfer = { getData: () => JSON.stringify(data) };
  node.dispatchEvent(event);
}

const adjunct = (state, which) =>
  state
    .query('[data-check-additional-dice-max]')
    .closest('.fab-stepper')
    .querySelector(`[data-stepper-${which}]`);

const withoutRecord = (pool) => ({ ...pool, additionalDice: null });

for (const editor of EDITORS) {
  describe(`the ${editor.name} editor authors additional dice on its own record`, () => {
    before(async () => {
      await editor.harness.setup();
      installGlobals();
    });
    after(() => {
      restoreGlobals();
      editor.harness.teardown();
    });
    afterEach(() => editor.harness.remount());

    it('turns the group on and off and switches its source, keeping every key', async () => {
      const state = await mountControlled(editor.harness, editor.value());
      const pool = state.value.evaluation.pool;
      const toggle = () => state.query('[data-check-additional-dice]');
      assert.equal(toggle().getAttribute('aria-pressed'), 'false');
      assert.ok(!toggle().hasAttribute('aria-controls'), 'nothing to control while off');
      assert.ok(!state.query('[data-check-additional-dice-fields]'), 'no nested region while off');
      assert.ok(
        Boolean(
          state.query('[data-check-additional-dice-group] > .fab-well [data-check-additional-dice]')
        ),
        'the group draws its frame through the shared well, toggle at its head'
      );

      await state.act(() => toggle().click());
      assert.deepEqual(state.record(), { ...STORED, enabled: true });
      assert.deepEqual(withoutRecord(state.value.evaluation.pool), withoutRecord(pool));
      const region = state.query('[data-check-additional-dice-fields]');
      assert.ok(Boolean(region), 'the nested region renders once on');
      assert.equal(toggle().getAttribute('aria-controls'), region.id);

      await state.act((root) => choose(root, 'data-check-additional-dice-source-option', 'macro'));
      assert.deepEqual(state.record(), { ...STORED, enabled: true, source: 'macro' });
      assert.ok(
        !state.query('[data-check-additional-dice-path]'),
        'the path leaves with its source'
      );
      assert.ok(Boolean(state.query('[data-check-additional-dice-read-macro]')));
      assert.ok(Boolean(state.query('[data-check-additional-dice-spend-macro]')));

      await state.act((root) => choose(root, 'data-check-additional-dice-source-option', 'path'));
      assert.equal(state.query('[data-check-additional-dice-path]').value, PATH);

      await state.act(() => toggle().click());
      assert.deepEqual(state.record(), STORED, 'toggling off clears nothing');
      assert.ok(!state.query('[data-check-additional-dice-fields]'));
    });
  });
}

describe('the additional-dice group reads, writes and links what pays for the dice', () => {
  const [simple] = EDITORS;
  const enabled = (overrides = {}) => simple.value({ ...STORED, enabled: true, ...overrides });
  const line = (state) => state.query('[data-check-additional-dice-path-line]');

  before(async () => {
    await simple.harness.setup();
    installGlobals();
  });
  after(() => {
    restoreGlobals();
    simple.harness.teardown();
  });
  afterEach(() => {
    simple.harness.remount();
    for (const list of [...Object.values(notices), copied]) list.length = 0;
  });

  it('reads the stored path for the Preview-as character, never its prepared data', async () => {
    const who = { actor: actor(2).name, path: PATH };
    const NO_NUMBER = rendered(`${DICE}.PathUnresolved`, who);
    const OVERRIDDEN = rendered(`${DICE}.PathOverridden`, who);
    const UNRESOLVED = ['unresolved', localized(`${EVAL}.ReadingUnresolved`)];
    const cases = [
      [null, null, ['muted', localized(`${EVAL}.ValueNoActor`)]],
      // The stored 2, never the prepared 9: the reading alone, and no line beside it.
      [actor(2), ['resolved', '= 2'], null],
      [actor(undefined), UNRESOLVED, ['warning', NO_NUMBER]],
      [actor('3'), UNRESOLVED, ['warning', NO_NUMBER]],
      [
        actor(2, { system: { resources: { momentum: { value: 2 } } } }),
        UNRESOLVED,
        ['warning', OVERRIDDEN],
      ],
    ];
    for (const [document, reading, sentence] of cases) {
      simple.harness.remount();
      const state = await mountControlled(simple.harness, enabled(), {
        previewCharacter: previewCharacter(document),
      });
      const input = state.query('[data-check-additional-dice-path]');
      const chip = state
        .query('[data-check-additional-dice-path-field]')
        .querySelector('[data-expr-input-reading]');
      const drawn = line(state);
      assert.deepEqual(chip ? [chip.dataset.exprInputReading, chip.textContent] : null, reading);
      assert.deepEqual(
        drawn
          ? [drawn.getAttribute('data-check-additional-dice-path-line'), drawn.textContent.trim()]
          : null,
        sentence
      );
      assert.equal(
        input.getAttribute('aria-describedby'),
        [chip, drawn].flatMap((node) => (node ? [node.id] : [])).join(' '),
        'the reading describes the field, then the line'
      );
      assert.equal(
        input.getAttribute('aria-invalid'),
        sentence?.[0] === 'warning' ? 'true' : 'false'
      );
      assert.equal(input.getAttribute('aria-label'), localized(`${DICE}.PathTitle`));
      assert.equal(
        input.getAttribute('data-validation-target'),
        'checks-additional-dice-path',
        'the Validation route lands on this input'
      );
    }
  });

  it('writes the path, and an empty one is the danger line', async () => {
    const state = await mountControlled(simple.harness, enabled(), {
      previewCharacter: previewCharacter(actor(2)),
    });
    await state.act((root) => type(root.querySelector('[data-check-additional-dice-path]'), ''));
    assert.deepEqual(state.record(), { ...STORED, enabled: true, path: '' });
    assert.equal(line(state).getAttribute('data-check-additional-dice-path-line'), 'danger');
    assert.equal(line(state).textContent.trim(), localized(`${DICE}.PathEmpty`));
    assert.equal(
      state.query('[data-check-additional-dice-path]').getAttribute('aria-invalid'),
      'true'
    );

    await state.act((root) =>
      type(root.querySelector('[data-check-additional-dice-path]'), 'system.attributes.ap')
    );
    assert.deepEqual(state.record(), { ...STORED, enabled: true, path: 'system.attributes.ap' });
  });

  it('writes the Resource name and the most dice per roll, one key at a time', async () => {
    const state = await mountControlled(simple.harness, enabled());
    const name = state.query('[data-check-additional-dice-label]');
    assert.equal(name.value, STORED.label);
    assert.equal(
      state.query(`[id="${name.getAttribute('aria-describedby')}"]`).textContent.trim(),
      localized(`${DICE}.LabelHint`)
    );
    await state.act(() => type(name, 'Action points'));
    assert.deepEqual(state.record(), { ...STORED, enabled: true, label: 'Action points' });

    const max = state.query('[data-check-additional-dice-max]');
    assert.equal(max.value, '3');
    assert.equal(max.getAttribute('aria-label'), localized(`${DICE}.MaxTitle`));
    assert.equal(
      adjunct(state, 'increment').getAttribute('aria-label'),
      localized(`${DICE}.MaxIncrease`)
    );
    assert.equal(
      adjunct(state, 'decrement').getAttribute('aria-label'),
      localized(`${DICE}.MaxDecrease`)
    );
    await state.act(() => adjunct(state, 'increment').click());
    assert.deepEqual(state.record(), { ...STORED, enabled: true, label: 'Action points', max: 4 });
  });

  it('links, refuses, unlinks and copies the read and spend macros', async () => {
    const state = await mountControlled(
      simple.harness,
      enabled({ source: 'macro', spendMacroUuid: 'Macro.gone' })
    );
    const zone = (slot) => state.query(`[data-check-additional-dice-${slot}-macro]`);
    assert.equal(
      zone('read').querySelector('strong').textContent.trim(),
      MACROS[STORED.readMacroUuid].name
    );
    assert.equal(
      zone('read').querySelector('[data-item-drop-zone-uuid]').textContent,
      'Macro.read'
    );
    assert.equal(zone('spend').getAttribute('data-item-drop-state'), 'missing');
    assert.equal(
      zone('read').closest('[data-validation-target]').getAttribute('data-validation-target'),
      'checks-additional-dice-read-macro'
    );

    await state.act(() => fireDrop(zone('spend'), { type: 'Macro', uuid: 'Macro.chat' }));
    assert.equal(state.record().spendMacroUuid, 'Macro.gone', 'a chat macro is refused');
    assert.deepEqual(notices.warn, [localized(`${DICE}.MacroNotScript`)]);

    await state.act(() => fireDrop(zone('spend'), { type: 'Macro', uuid: 'Macro.nowhere' }));
    assert.equal(state.record().spendMacroUuid, 'Macro.gone', 'an unknown macro is refused');
    assert.equal(notices.warn.at(-1), localized(`${DICE}.MacroUnresolved`));

    await state.act(() => fireDrop(zone('spend'), { type: 'Macro', uuid: 'Macro.other' }));
    assert.deepEqual(state.record(), {
      ...STORED,
      enabled: true,
      source: 'macro',
      spendMacroUuid: 'Macro.other',
    });

    const named = (slot, key) =>
      zone(slot).querySelector(`[aria-label="${localized(`${DICE}.${key}`)}"]`);
    assert.ok(!named('spend', 'CopyReadMacro'), 'each well names its own slot');
    await state.act(() => named('spend', 'CopySpendMacro').click());
    assert.deepEqual(copied, ['Macro.other']);
    assert.deepEqual(notices.info, [localized(`${DICE}.MacroCopied`)]);

    const clipboard = globalThis.navigator.clipboard;
    const writeText = clipboard.writeText;
    clipboard.writeText = async () => {
      throw new Error('denied');
    };
    try {
      await state.act(() => named('spend', 'CopySpendMacro').click());
    } finally {
      clipboard.writeText = writeText;
    }
    assert.deepEqual(notices.error, [localized(`${DICE}.MacroCopyFailed`)]);

    await state.act(() => named('read', 'UnlinkReadMacro').click());
    assert.equal(state.record().readMacroUuid, '');
    assert.equal(
      zone('read').querySelector('strong').textContent.trim(),
      localized(`${DICE}.MacroEmpty`)
    );
    assert.equal(
      zone('read').querySelector('small').textContent.trim(),
      localized(`${DICE}.ReadMacroHint`)
    );
  });
});

describe('the additional-dice wells follow a renamed macro', () => {
  const [simple] = EDITORS;
  const SLOTS = [
    { slot: 'read', uuid: 'Macro.read', name: 'Read Momentum' },
    { slot: 'spend', uuid: 'Macro.spend', name: 'Spend Momentum' },
  ];
  let hooks;
  let before3147;
  const enabled = (overrides = {}) =>
    simple.value({ ...STORED, enabled: true, source: 'macro', ...overrides });
  const well = (state, slot) => state.query(`[data-check-additional-dice-${slot}-macro]`);
  const fire = async (name, doc, changes = null) => {
    globalThis.Hooks.callAll(name, doc, changes);
    await settle();
  };
  const renameTo = (uuid, name) => {
    MACROS[uuid] = { ...MACROS[uuid], uuid, name };
    return MACROS[uuid];
  };

  before(async () => {
    await simple.harness.setup();
    installGlobals();
  });
  after(() => {
    restoreGlobals();
    simple.harness.teardown();
  });
  beforeEach(() => {
    hooks = installMacroHooks();
    before3147 = structuredClone(MACROS);
  });
  afterEach(() => {
    hooks.restore();
    simple.harness.remount();
    for (const key of Object.keys(MACROS)) delete MACROS[key];
    Object.assign(MACROS, before3147);
  });

  for (const { slot, uuid, name } of SLOTS) {
    const other = SLOTS.find((entry) => entry.slot !== slot);

    it(`${slot}: shows the renamed macro, writes nothing, and the other well keeps its name`, async () => {
      const state = await mountControlled(simple.harness, enabled());
      const before = state.value;
      assert.equal(hooks.live(), 4);
      await fire('updateMacro', renameTo(uuid, `${name} 2`), { name: `${name} 2` });
      assert.equal(well(state, slot).querySelector('strong').textContent.trim(), `${name} 2`);
      assert.equal(well(state, other.slot).querySelector('strong').textContent.trim(), other.name);
      assert.equal(state.value, before, 'no onChange');
    });

    it(`${slot}: reads a deleted macro as missing, ignoring a late rename`, async () => {
      const state = await mountControlled(simple.harness, enabled());
      const gone = MACROS[uuid];
      delete MACROS[uuid];
      await fire('deleteMacro', { ...gone, uuid });
      assert.equal(well(state, slot).getAttribute('data-item-drop-state'), 'missing');
      const late = 'Late';
      await fire('updateMacro', { uuid, name: late }, { name: late });
      assert.equal(well(state, slot).getAttribute('data-item-drop-state'), 'missing');
      assert.ok(!well(state, slot).textContent.includes(name));
      assert.ok(!well(state, slot).textContent.includes(late));
    });

    it(`${slot}: drops its subscriptions on unmount`, async () => {
      const state = await mountControlled(simple.harness, enabled());
      const before = state.value;
      assert.equal(hooks.live(), 4);
      simple.harness.remount();
      assert.equal(hooks.live(), 0);
      await fire('updateMacro', renameTo(uuid, 'Gone'), { name: 'Gone' });
      assert.equal(state.value, before);
    });
  }

  it('both wells on one uuid rename together, go missing together, and release all four hooks', async () => {
    const state = await mountControlled(
      simple.harness,
      enabled({ readMacroUuid: 'Macro.read', spendMacroUuid: 'Macro.read' })
    );
    assert.equal(hooks.live(), 4);
    await fire('updateMacro', renameTo('Macro.read', 'Shared 2'), { name: 'Shared 2' });
    for (const { slot } of SLOTS) {
      assert.equal(well(state, slot).querySelector('strong').textContent.trim(), 'Shared 2');
    }
    const gone = MACROS['Macro.read'];
    delete MACROS['Macro.read'];
    await fire('deleteMacro', gone);
    for (const { slot } of SLOTS) {
      assert.equal(well(state, slot).getAttribute('data-item-drop-state'), 'missing');
    }
    simple.harness.remount();
    assert.equal(hooks.live(), 0);
  });

  it('shows the raw uuid in both wells with no fromUuid, and still subscribes', async () => {
    const resolver = globalThis.fromUuid;
    delete globalThis.fromUuid;
    try {
      const state = await mountControlled(simple.harness, enabled());
      for (const { slot, uuid } of SLOTS) {
        assert.equal(
          well(state, slot).querySelector('[data-item-drop-zone-uuid]').textContent,
          uuid
        );
      }
      assert.equal(hooks.live(), 4);
    } finally {
      Object.assign(globalThis, { fromUuid: resolver });
    }
  });
});

describe('previewCharacter', () => {
  before(installFoundryUtils);
  after(() => Object.assign(globalThis, { foundry: saved.foundry }));

  it('answers null for no actor and reads a stored path from the source document', () => {
    assert.equal(previewCharacter(null), null);
    const character = previewCharacter(
      actor(2, { system: { resources: { momentum: { value: 5 } } } })
    );
    assert.equal(character.name, 'Brenna');
    assert.deepEqual(character.rollData, { resources: { momentum: { value: 9 } } });
    assert.deepEqual(character.readStored(PATH), { value: 2, overridden: true });
    assert.deepEqual(previewCharacter(actor(2)).readStored(PATH), { value: 2, overridden: false });
  });
});
