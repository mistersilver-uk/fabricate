/**
 * A start whose check cannot be worked out for the acting character is refused before anything is
 * spent, in Simple with its check on, Routed and Progressive, read through the same formula and
 * target reader as the player's card. A check that works out always starts.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveCheckFormulaDisplay } from '../src/systems/checkRoll.js';
import { startConfigurationRefusal } from '../src/systems/gatheringStartRefusal.js';
import { checkUnavailableReasons } from '../src/ui/presenters/gatheringTaskCheckCard.js';

import { countEvaluation } from './helpers/countFixtures.js';
import { upgradedSettings } from './helpers/gathering.js';
import {
  GatheringDocumentActor,
  gatheringFixture,
  resolvedCheck,
  runRealGatheringAttempt,
} from './helpers/real-gathering-attempt.js';

const SCRAP = { id: 'scrap', name: 'Scrap', difficulty: 1 };
const SECRET_FORMULA = '1d20 + @skills.secret.value';

const readPath = (data, path) => path.split('.').reduce((at, key) => at?.[key], data);
const substitute = (formula, data, missing) =>
  String(formula).replaceAll(/@([\w.]+)/g, (whole, path) => {
    const value = readPath(data, path);
    return value === undefined ? (missing ?? whole) : String(value);
  });

/** Foundry's `Roll` as far as a check reads it: roll data substituted, a missing value left as an
 *  unresolved term that throws when rolled, and a display that names a missing one as NaN. */
class ReadingRoll {
  dice = [];

  constructor(formula, data = {}) {
    this.formula = substitute(formula, data, null);
    this.total = null;
  }

  static replaceFormulaData(formula, data, { missing } = {}) {
    return substitute(formula, data, missing);
  }

  static validate(formula) {
    return !/NaN/.test(formula);
  }

  evaluateSync() {
    if (/@/.test(this.formula)) throw new Error('Unresolved StringTerm');
    this.total = 20;
    return this;
  }

  async evaluate() {
    if (/@|NaN/.test(this.formula)) throw new Error('Unresolved StringTerm');
    this.total = 18;
    this.dice = [{ number: 1, faces: 20, total: 18, results: [{ result: 18, active: true }] }];
    return this;
  }
}

const DC = 7919;
const SLOTS = {
  simple: (rollFormula, fixture, evaluation) => ({
    simple: { rollFormula, dc: DC, thresholdMode: 'meet', ...(evaluation && { evaluation }) },
  }),
  routed: (rollFormula, fixture, evaluation) => ({
    routed: {
      ...fixture.system.gatheringCraftingCheck.routed,
      rollFormula,
      dc: DC,
      ...(evaluation && { evaluation }),
    },
  }),
  progressive: (rollFormula) => ({ progressive: { rollFormula, awardMode: 'equal' } }),
};
const ROLLED = Object.keys(SLOTS);
const NAME = 'Sentinel Forage';

/** One attempt in `mode` with the stamina and node economies on, rolled by `ReadingRoll`. */
async function economyAttempt({
  mode,
  rollFormula = '1d20',
  evaluation = null,
  rollData = { skills: { craft: { value: 4 } } },
  timed = false,
  versioned = false,
  selectionMode = 'targeted',
  checkEnabled = true,
  task = {},
  system = {},
  check = {},
  attempt = {},
  Roll = ReadingRoll,
}) {
  const fixture = gatheringFixture({
    mode,
    components: [SCRAP],
    selectionMode,
    taskName: NAME,
    resultGroups: [
      { id: 'win', name: 'Yield', results: [{ id: 'r1', componentId: 'scrap', quantity: 1 }] },
    ],
    dropRows: [{ id: 'row', componentId: 'scrap', quantity: 1, dropRate: 100 }],
    timeRequirement: timed ? { minutes: 5 } : null,
  });
  fixture.task.checkEnabled = mode === 'simple' ? checkEnabled : undefined;
  if (SLOTS[mode]) {
    Object.assign(
      fixture.system.gatheringCraftingCheck,
      SLOTS[mode](rollFormula, fixture, evaluation)
    );
  }
  Object.assign(fixture.system, system);
  Object.assign(fixture.system.gatheringCraftingCheck, check);
  Object.assign(fixture.task, {
    staminaCost: 2,
    nodes: { enabled: true, max: 2, current: 2, depletionTiming: 'onStart' },
    ...task,
  });
  const config = {
    systems: {
      [fixture.system.id]: { economy: { stamina: { enabled: true }, nodes: { enabled: true } } },
    },
  };
  const actor = new GatheringDocumentActor('Gatherer', { ownerIds: ['user-gathering'] });
  actor._flags = {
    fabricate: { gatheringState: { stamina: { [fixture.system.id]: { current: 8, max: 8 } } } },
  };
  Object.defineProperty(actor, 'getRollData', { value: () => rollData, configurable: true });
  const writes = [];
  const result = await runRealGatheringAttempt({
    ...fixture,
    actor,
    versioned,
    resolvedCheckResult: versioned ? resolvedCheck(true, 'Yield') : null,
    rolls: [99],
    richStateOptions: {
      getSetting: upgradedSettings(() => config),
      hooks: { callAll: () => {} },
      evaluateExpression: async () => 1,
    },
    richStateMethods: ['evaluateStart'],
    ...(typeof attempt === 'function' ? attempt(fixture) : attempt),
    beforeStart: ({ engine }) => {
      engine.environmentStore.update = async (id, patch) => {
        writes.push(structuredClone(patch));
        Object.assign(fixture.environment, patch);
        return fixture.environment;
      };
      Object.assign(globalThis, { Roll });
    },
  });
  const stamina = result.actor.getFlag('fabricate', 'gatheringState').stamina;
  return { result, stamina: stamina[fixture.system.id].current, writes, fixture };
}

const codesOf = (reasons) => reasons.map((reason) => reason.code);
const codes = ({ result }) => (result.response?.blockedReasons ?? []).map((reason) => reason.code);

/** That the attempt was refused as `code` with nothing spent and no run made. */
function assertRefused(attempt, code, label) {
  assert.equal(attempt.result.error, null, `${label}: ${JSON.stringify(attempt.result.error)}`);
  assert.equal(attempt.result.response.started, false, label);
  assert.deepEqual(codes(attempt), [code], label);
  assert.equal(attempt.stamina, 8, `${label}: no stamina spent`);
  assert.deepEqual(attempt.writes, [], `${label}: the node pool is not drawn on`);
  assert.equal(attempt.result.history.length, 0, `${label}: no run is recorded`);
  assert.equal(attempt.result.runManagerCalls.createTerminalRun.length, 0, label);
}

/** That the attempt started and spent. */
function assertStarted(attempt, label) {
  assert.equal(attempt.result.error, null, `${label}: ${JSON.stringify(attempt.result.error)}`);
  assert.equal(attempt.result.response.started, true, `${label}: ${codes(attempt)}`);
  assert.equal(attempt.stamina, 6, `${label}: the start spends`);
}

// The helper runs a versioned waiting run at once, so its control matures it first.
const STARTS = [
  ['an immediate start', {}, {}],
  ['a versioned start', { versioned: true }, {}],
  ['a timed start', { timed: true }, {}],
  ['a timed versioned start', { timed: true, versioned: true }, { matureWorldTime: 1e4 }],
];

describe('a start whose check cannot be worked out for the character', () => {
  it('is refused before anything is spent, in every rolled mode and every start', async () => {
    for (const mode of ROLLED) {
      for (const [label, start, control] of STARTS) {
        const refused = await economyAttempt({ mode, rollFormula: SECRET_FORMULA, ...start });
        assertRefused(refused, 'CHECK_UNAVAILABLE', `${mode}, ${label}`);
        const rollFormula = '1d20 + @skills.craft.value';
        const read = await economyAttempt({ mode, rollFormula, ...start, attempt: control });
        assertStarted(read, `${mode}, ${label}: the control`);
      }
    }
  });

  it('is refused when a character-value target cannot be read', async () => {
    const target = { source: 'attribute', expression: '@skills.secret.value' };
    for (const mode of ['simple', 'routed']) {
      const refused = await economyAttempt({ mode, evaluation: { target } });
      assertRefused(refused, 'CHECK_UNAVAILABLE', mode);
      const readable = { target: { ...target, expression: '@skills.craft.value' } };
      assertStarted(await economyAttempt({ mode, evaluation: readable }), `${mode}: the control`);
    }
  });

  it('tells an undiscovered blind place only what a misconfigured task tells it', async () => {
    const viewer = { id: 'user-gathering', isGM: false };
    for (const mode of ROLLED) {
      const refused = await economyAttempt({
        mode,
        rollFormula: SECRET_FORMULA,
        selectionMode: 'blind',
        attempt: { taskId: null, viewer },
      });
      assertRefused(refused, 'TASK_MISCONFIGURED', `${mode}, blind`);
      const read = await economyAttempt({
        mode,
        rollFormula: '1d20 + @skills.craft.value',
        selectionMode: 'blind',
        attempt: { taskId: null, viewer },
      });
      assertStarted(read, `${mode}, blind: the control`);
      const [reason] = refused.result.response.blockedReasons;
      assert.equal(reason.data, null, mode);
      assert.equal(refused.result.response.taskId, null, mode);
      const text = JSON.stringify(refused.result.response);
      for (const secret of ['@skills', 'secret', String(DC), NAME, 'CHECK_UNAVAILABLE']) {
        assert.equal(text.includes(secret), false, `${mode}, blind: ${secret}`);
      }
    }
  });
});

describe('a start whose placed biome expression reads a value the character lacks', () => {
  const placed = (formula) => ({
    biomeCheck: {
      aggregation: 'cumulative',
      terms: [{ biomeId: 'forest', formula, dcShift: null }],
      dcShift: null,
    },
  });

  it('is refused before anything is spent, immediate and timed alike', async () => {
    for (const mode of ROLLED) {
      for (const [label, start, control] of STARTS) {
        const task = placed('1d4 + @skills.secret.value');
        const refused = await economyAttempt({ mode, task, ...start });
        assertRefused(refused, 'CHECK_UNAVAILABLE', `${mode}, ${label}`);
        const read = placed('1d4 + @skills.craft.value');
        const started = await economyAttempt({ mode, task: read, ...start, attempt: control });
        assertStarted(started, `${mode}, ${label}: the control`);
      }
    }
  });

  it('blocks the row in the listing, and tells a blind place nothing', async () => {
    const { system, task } = gatheringFixture({ mode: 'routed', components: [SCRAP] });
    Object.assign(task, placed('1d4 + @skills.secret.value'));
    const saved = globalThis.Roll;
    Object.assign(globalThis, { Roll: ReadingRoll });
    try {
      const read = { task, system, localize: String, resolve: resolveCheckFormulaDisplay };
      const actor = { getRollData: () => ({ skills: { craft: { value: 4 } } }) };
      assert.deepEqual(codesOf(checkUnavailableReasons({ ...read, actor })), ['CHECK_UNAVAILABLE']);
      const readable = { ...task, ...placed('1d4 + @skills.craft.value') };
      assert.deepEqual(checkUnavailableReasons({ ...read, task: readable, actor }), []);
    } finally {
      Object.assign(globalThis, { Roll: saved });
    }
    const viewer = { id: 'user-gathering', isGM: false };
    const blind = await economyAttempt({
      mode: 'routed',
      task: placed('1d4 + @skills.secret.value'),
      selectionMode: 'blind',
      attempt: { taskId: null, viewer },
    });
    assertRefused(blind, 'TASK_MISCONFIGURED', 'blind');
    assert.equal(blind.result.response.blockedReasons[0].data, null);
    const text = JSON.stringify(blind.result.response);
    for (const secret of ['@skills', 'secret', 'forest', 'CHECK_UNAVAILABLE']) {
      assert.equal(text.includes(secret), false, `blind: ${secret}`);
    }
  });
});

describe('a start whose check works out, or that rolls none', () => {
  it('starts for dice alone, an attribute, a skill and a value of 0', async () => {
    for (const mode of ROLLED) {
      for (const [rollFormula, rollData] of [
        ['1d20', {}],
        ['1d20 + @abilities.wis.mod', { abilities: { wis: { mod: 3 } } }],
        ['1d20 + @skills.craft.value', { skills: { craft: { value: 4 } } }],
        ['1d20 + @skills.craft.value', { skills: { craft: { value: 0 } } }],
      ]) {
        const attempt = await economyAttempt({ mode, rollFormula, rollData });
        assertStarted(attempt, `${mode}: ${rollFormula} ${JSON.stringify(rollData)}`);
      }
    }
  });

  it('starts with the check modifiers the system adds, read as the roll reads them', async () => {
    for (const expression of ['2', '@skills.craft.value', '@skills.secret.value']) {
      const attempt = await economyAttempt({
        mode: 'simple',
        system: { modifiers: [{ id: 'keen', label: 'Keen', expression }] },
        check: { defaultModifierPolicy: 'addAll', defaultModifierIds: ['keen'] },
      });
      assertStarted(attempt, `a modifier of ${expression}`);
    }
  });

  it('starts d100 and Simple with its check off, whatever the formula says', async () => {
    const everySlot = Object.fromEntries(
      [...ROLLED, 'd100', 'straight'].map((slot) => [slot, { rollFormula: SECRET_FORMULA }])
    );
    assertStarted(await economyAttempt({ mode: 'd100', check: everySlot }), 'd100');
    const off = await economyAttempt({
      mode: 'simple',
      check: everySlot,
      checkEnabled: false,
    });
    assertStarted(off, 'Simple with its check off');
  });

  it('starts Progressive whatever its target source says, since its roll reads none', async () => {
    const evaluation = {
      product: 'sum',
      target: { source: 'attribute', expression: '@skills.secret.value' },
    };
    const refused = await economyAttempt({ mode: 'routed', evaluation });
    assertRefused(refused, 'CHECK_UNAVAILABLE', 'the same target in Routed');
    const started = await economyAttempt({
      mode: 'progressive',
      check: { progressive: { rollFormula: '1d20', awardMode: 'equal', evaluation } },
    });
    assertStarted(started, 'Progressive');
  });

  it('keeps a timed run that becomes unreadable after its start as it was', async () => {
    const attempt = await economyAttempt({
      mode: 'simple',
      rollFormula: '1d20 + @skills.craft.value',
      timed: true,
      attempt: ({ system }) => ({
        matureWorldTime: 10_000,
        beforeMature: () => {
          system.gatheringCraftingCheck.simple.rollFormula = SECRET_FORMULA;
        },
      }),
    });
    assert.equal(attempt.result.error, null);
    assert.equal(attempt.stamina, 6, 'its start spent once');
    assert.equal(attempt.result.record?.status, 'failed', 'its roll fails as it did');
  });
});

describe('a Progressive check its roll would refuse', () => {
  const progressive = (evaluation) => ({
    check: { progressive: { rollFormula: '1d20', awardMode: 'equal', evaluation } },
  });
  const unbounded = { enabled: true, faces: { kind: 'from', value: 1 }, once: false };

  it('is refused as a misconfigured task before a versioned start spends', async () => {
    for (const [label, evaluation, control] of [
      ['summed roll-under', { product: 'sum', direction: 'under' }, { product: 'sum' }],
      ['an unbounded explode', countEvaluation({ explode: unbounded }), countEvaluation()],
    ]) {
      for (const versioned of [true, false]) {
        const at = `${label}, ${versioned ? 'versioned' : 'immediate'}`;
        const refused = await economyAttempt({
          mode: 'progressive',
          versioned,
          ...progressive(evaluation),
        });
        assertRefused(refused, 'TASK_MISCONFIGURED', at);
        assert.equal(refused.result.response.blockedReasons[0].data.errors.length, 1, at);
        const read = await economyAttempt({
          mode: 'progressive',
          versioned,
          ...progressive(control),
        });
        assertStarted(read, `${at}: the control`);
      }
    }
  });
});

describe('a check that is not read', () => {
  it('starts when reading its formula throws, as it did before', async () => {
    class ThrowingRoll extends ReadingRoll {
      static replaceFormulaData() {
        throw new Error('unreadable roll data');
      }
    }
    const attempt = await economyAttempt({ mode: 'simple', Roll: ThrowingRoll });
    assertStarted(attempt, 'a reader that throws');
  });

  it('lets no throw from a Progressive check out of the start', () => {
    const { system, environment, task } = gatheringFixture({
      mode: 'progressive',
      components: [SCRAP],
    });
    const evaluation = countEvaluation();
    system.gatheringCraftingCheck.progressive = { rollFormula: '1d20', evaluation };
    const engine = {
      localize: String,
      _validateStartTask: () => ({ valid: true, errors: [] }),
      _blockedReason: (code) => ({ code }),
      _blockedStart: ({ reason }) => ({ started: false, blockedReasons: [reason] }),
    };
    let reads = 0;
    const actor = {
      getRollData() {
        reads += 1;
        throw new Error('unreadable roll data');
      },
    };
    const start = { viewer: null, actor, system, environment, task };
    assert.equal(startConfigurationRefusal(engine, start), null);
    assert.ok(reads > 0, 'the check was read');
  });

  it('refuses nothing with no acting character, in the listing or at the start', async () => {
    const { system, environment, task } = gatheringFixture({ mode: 'simple', components: [SCRAP] });
    const target = { source: 'attribute', expression: '@skills.secret.value' };
    system.gatheringCraftingCheck.simple = { rollFormula: SECRET_FORMULA, evaluation: { target } };
    task.checkEnabled = true;
    const saved = globalThis.Roll;
    Object.assign(globalThis, { Roll: ReadingRoll });
    try {
      const read = { task, system, localize: String, resolve: resolveCheckFormulaDisplay };
      const actor = { getRollData: () => ({}) };
      assert.deepEqual(codesOf(checkUnavailableReasons({ ...read, actor })), ['CHECK_UNAVAILABLE']);
      assert.deepEqual(checkUnavailableReasons({ ...read, actor: null }), []);
      const engine = {
        localize: String,
        _validateStartTask: () => ({ valid: true, errors: [] }),
        _blockedReason: (code) => ({ code }),
        _blockedStart: ({ reason }) => ({ started: false, blockedReasons: [reason] }),
      };
      const start = { viewer: null, system, environment, task };
      const refused = startConfigurationRefusal(engine, { ...start, actor });
      assert.deepEqual(codesOf(refused.blockedReasons), ['CHECK_UNAVAILABLE']);
      assert.equal(startConfigurationRefusal(engine, { ...start, actor: null }), null);
    } finally {
      Object.assign(globalThis, { Roll: saved });
    }
  });
});
