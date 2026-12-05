/**
 * The recipe editor Preview's dry run and its dice (issue 3013, D-1 and D-2). The C4 oracle script
 * presses no Tool-breaking action, because a dry run holds no Tool.
 */
import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import { Recipe } from '../src/models/Recipe.js';
import {
  evaluateIterativeExpression,
  refusingRollDie,
} from '../src/systems/iterative/expression.js';
import { prepareIterativeStepStart } from '../src/systems/iterative/iterativeStepStart.js';
import { appendAttemptEntry } from '../src/systems/iterative/iterativeStepState.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { buildStepTerms } from '../src/systems/iterative/stepTerms.js';
import { worldMaterialBasisOf } from '../src/systems/iterative/worldMaterialBasis.js';
import { snapshotRunTerms } from '../src/systems/runTerms.js';
import {
  createDryRun,
  dryRunConsumed,
  dryRunStartBlocker,
  dryRunTerms,
  firstOptionPicks,
  dryRunCircumstances,
  nextDryRunStep,
  setDryRunCircumstance,
  dryRunRequirements,
  refuseDryRun,
  startDryRunStep,
  takeDryRunAction,
  treatDryRunRequirement,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';
import {
  createPreviewRollDie,
  newPreviewSeed,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/previewDice.js';

import { atLeast, deepFreeze } from './helpers/iterativeAttemptFixtures.js';
import {
  forgeLibrary,
  forgeRecipe,
  iterativeCommandWorld,
  ROUTED_CHECK,
} from './helpers/iterativeCommandWorld.js';

const HIT = Object.freeze({ success: true, outcomeId: 'hit', value: 15 });
/** Each ore a step start consumes adds `1d6` edge, rolled once and multiplied by the units. */
const ORE_EDGE = Object.freeze({
  id: 'oreEdge',
  counterId: 'edge',
  op: 'add',
  amount: '1d6',
  per: 'unit',
});

/**
 * Forge's library with an `edge` counter and `grind`, a free-check session adding `1d4` heat and
 * applying `keen` for `1d3` sessions, and an every-session effect adding `1d2` edge.
 */
function daggerLibrary() {
  const library = forgeLibrary();
  library.counters.push({ id: 'edge', label: 'Edge', limit: 'none' });
  library.statuses = [{ id: 'keen', label: 'Keen', maxStacks: 2 }];
  library.everySession = [
    {
      id: 'hone',
      when: { combine: 'all' },
      target: { kind: 'counter', counterId: 'edge' },
      op: 'add',
      amount: '1d2',
    },
  ];
  library.actions.push({
    id: 'grind',
    label: 'Grind',
    categories: [],
    usesSession: true,
    availability: { combine: 'all', rules: [] },
    costs: [],
    check: 'none',
    effects: [
      {
        id: 'shape',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '1d4',
      },
      {
        id: 'sharpen',
        when: { combine: 'all' },
        target: { kind: 'status', statusId: 'keen' },
        op: 'apply',
        amount: '1d3',
      },
    ],
  });
  return library;
}

/** Two forge steps ending at 10 heat, with an `edge` counter starting at `5 + 1d6`. */
function daggerJson({ edge = '5 + 1d6' } = {}) {
  const json = forgeRecipe({ steps: 2 }).toJSON();
  json.iterative.counters.push({ counterId: 'edge', startFormula: edge, visible: true });
  for (const step of json.steps) step.iterative.success = [atLeast('heat', 10)];
  return json;
}

const system = (library = daggerLibrary()) => ({
  id: 'forge',
  resolutionMode: 'iterative',
  craftingCheck: { routed: structuredClone(ROUTED_CHECK), consumption: {} },
  iterative: library,
});

/** A Twister answering a fixed stream per seed, counting instances and draws. */
function scriptedTwister() {
  const made = [];
  class Twister {
    constructor(seed) {
      this.seedValue = seed;
      this.draws = 0;
      made.push(this);
    }

    random() {
      this.draws += 1;
      return ((this.seedValue * 331 + this.draws * 104_729) % 1000) / 1000;
    }
  }
  return { Twister, made };
}

const IDRIN = deepFreeze({
  id: 'idrin',
  name: 'Idrin',
  rollData: { abilities: { str: { mod: 3 } } },
  getRollData() {
    return this.rollData;
  },
});

function dagger({
  seed = 7,
  actor = IDRIN,
  json = daggerJson(),
  sys = system(),
  Twister = scriptedTwister().Twister,
} = {}) {
  const terms = deepFreeze(dryRunTerms(json, sys));
  return createDryRun({ terms, actor, seed, Twister });
}

const SCRIPT = ['stoke', 'grind', 'hammer'];
const checkOf = (actionId) => (actionId === 'hammer' ? HIT : null);

/** Every dry run the script passes through: Start, the cycle to the step's end, Next, again. */
function runScript(dryRun) {
  const trail = [dryRun];
  let current = dryRun;
  const push = (next) => {
    current = next;
    trail.push(next);
  };
  for (let step = 0; step < 2; step += 1) {
    push(startDryRunStep(current));
    for (let press = 0; current.phase === 'running' && press < 30; press += 1) {
      const actionId = SCRIPT[press % SCRIPT.length];
      push(takeDryRunAction(current, actionId, checkOf(actionId)));
    }
    push(nextDryRunStep(current));
  }
  return trail;
}

const withoutDie = ({ rollDie: _rollDie, ...rest }) => rest;
const counters = (state) => Object.fromEntries(state.counters.map((r) => [r.counterId, r.value]));

describe('createPreviewRollDie', () => {
  const dieOver = (values) => {
    const stream = [...values];
    class Twister {
      random() {
        return stream.shift();
      }
    }
    return createPreviewRollDie(7, Twister);
  };

  it('maps u as the runtime die does', () => {
    const rollDie = dieOver([0, 0.5, 0.999999]);
    assert.deepEqual([rollDie(6), rollDie(6), rollDie(6)], [6, 3, 1]);
  });

  it('throws for u = 1, NaN and no Twister, so a dice amount refuses as roll-unavailable', () => {
    assert.throws(() => dieOver([1])(6), RangeError);
    assert.throws(() => dieOver([NaN])(6), RangeError);
    const missing = createPreviewRollDie(7, undefined);
    assert.throws(() => missing(6), TypeError);
    const started = startDryRunStep(dagger({ Twister: null }));
    assert.equal(started.phase, 'ready');
    assert.equal(started.last.refusal.reason, 'roll-unavailable');
  });

  it('starts a recipe with no dice without a Twister', () => {
    const plain = createDryRun({
      terms: dryRunTerms(daggerJson({ edge: '5' }), system()),
      seed: 7,
      Twister: undefined,
    });
    assert.equal(startDryRunStep(plain).phase, 'running');
  });

  it('builds its Twister on the first draw, from the seed', () => {
    const { Twister, made } = scriptedTwister();
    const rollDie = createPreviewRollDie(9, Twister);
    assert.equal(made.length, 0, 'creation draws and builds nothing');
    rollDie(6);
    rollDie(6);
    assert.deepEqual([made.length, made[0].seedValue, made[0].draws], [1, 9, 2]);
  });

  it('defaults to the Foundry Mersenne Twister, and mints a 32-bit seed from the clock', () => {
    const { Twister, made } = scriptedTwister();
    const previous = { foundry: globalThis.foundry };
    Object.assign(globalThis, { foundry: { dice: { MersenneTwister: Twister } } });
    try {
      createPreviewRollDie(9)(6);
    } finally {
      Object.assign(globalThis, previous);
    }
    assert.equal(made[0].seedValue, 9);
    mock.method(Date, 'now', () => 2 ** 32 + 7);
    try {
      assert.equal(newPreviewSeed(), 7);
    } finally {
      mock.restoreAll();
    }
  });

  it('refusingRollDie draws nothing', () => {
    assert.throws(() => refusingRollDie(6));
  });

  // The shared die's message differs from every copy it replaced; `drawFace` swallows any throw.
  it('refusingRollDie makes a roll term roll-unavailable and leaves a die-free amount whole', () => {
    const evaluate = (expression) =>
      evaluateIterativeExpression(expression, {
        profile: 'start',
        roots: {},
        rollDie: refusingRollDie,
      });
    assert.deepEqual(evaluate('1d6'), { ok: false, reason: 'roll-unavailable' });
    assert.deepEqual(evaluate('2'), { ok: true, value: 2, dice: [] });
  });
});

describe('the dry run', () => {
  it('holds the terms a workpiece of the draft would start with', () => {
    const json = deepFreeze(daggerJson());
    const sys = deepFreeze(system());
    assert.deepEqual(dryRunTerms(json, sys), snapshotRunTerms(Recipe.fromJSON(json), sys));
  });

  it('replays the same seed to the same states, and another seed starts differently', () => {
    const first = runScript(dagger()).map(withoutDie);
    const second = runScript(dagger()).map(withoutDie);
    assert.deepEqual(second, first);
    const rolls = (trail) => trail[1].state.startedWith.find((r) => r.counterId === 'edge').rolls;
    assert.notDeepEqual(rolls(runScript(dagger({ seed: 8 })).map(withoutDie)), rolls(first));
    assert.equal(first.at(-1).phase, 'ended', 'the script reaches the last step end');
    assert.equal(first.at(-1).stepIndex, 1);
  });

  it('draws one stream from one twister: start dice, then effect and every-session dice', () => {
    const { Twister, made } = scriptedTwister();
    const faces = [];
    const base = dagger({ Twister });
    const recorded = {
      ...base,
      rollDie: (n) => {
        const face = base.rollDie(n);
        faces.push([n, face]);
        return face;
      },
    };
    const trail = runScript(recorded);
    assert.equal(made.length, 1, 'one twister across every press and Next');
    const entries = [...new Set(trail.slice(1).map((dry) => dry.last?.entry))].filter(Boolean);
    const perEntry = entries.flatMap((entry) => [
      ...(entry.actionId === 'grind' ? [4, 3] : []),
      ...entry.everySession.map(() => 2),
    ]);
    assert.ok(perEntry.includes(3) && perEntry.includes(2), 'the premise: both kinds drew');
    assert.deepEqual(
      faces.map(([n]) => n),
      [6, ...perEntry],
      'the d6 start, then each grind d4 and d3, then each session d2'
    );
    assert.equal(made[0].draws, faces.length);
    const { Twister: Reference } = scriptedTwister();
    const stream = new Reference(7);
    const expected = faces.map(([n]) => Math.ceil((1 - stream.random()) * n));
    assert.deepEqual(
      faces.map(([, face]) => face),
      expected
    );
  });

  it('never reads CONFIG.Dice.randomUniform', () => {
    const previous = globalThis.CONFIG;
    let reads = 0;
    const randomUniform = () => {
      reads += 1;
      return 0.5;
    };
    Object.assign(globalThis, { CONFIG: { Dice: { randomUniform } } });
    try {
      runScript(dagger());
      assert.equal(globalThis.CONFIG.Dice.randomUniform, randomUniform, 'never replaced');
    } finally {
      Object.assign(globalThis, { CONFIG: previous });
    }
    assert.equal(reads, 0);
  });

  it('passes the resolver exactly the attempt inputs, and records what it resolves', () => {
    const calls = [];
    const spy = (input) => {
      calls.push(input);
      return resolveAttempt(input);
    };
    let dry = startDryRunStep(dagger());
    for (const actionId of SCRIPT) {
      const before = dry;
      dry = takeDryRunAction(before, actionId, checkOf(actionId), { resolve: spy });
      const input = calls.at(-1);
      assert.deepEqual(
        new Set(Object.keys(input)),
        new Set([
          'state',
          'action',
          'stepTerms',
          'rollData',
          'prerequisiteRollData',
          'check',
          'rollDie',
        ])
      );
      assert.equal(input.state, before.state);
      assert.equal(input.action.id, actionId);
      assert.equal(input.check, checkOf(actionId));
      assert.equal(input.rollDie, before.rollDie);
      assert.deepEqual(input.rollData, IDRIN.rollData);
      assert.notEqual(input.rollData, IDRIN.rollData, 'a copy, never the live roll data');
      assert.equal(input.prerequisiteRollData, IDRIN.rollData, 'prerequisites read it live');
    }
    assert.equal(calls.length, SCRIPT.length);
  });

  it('equals the shipped step start, resolver and log append, press by press', () => {
    const { Twister } = scriptedTwister();
    let dry = startDryRunStep(dagger({ Twister }));
    const rollDie = createPreviewRollDie(7, Twister);
    const run = { termsSnapshot: dry.terms, steps: [] };
    let state = prepareIterativeStepStart({ run, stepIndex: 0, actor: IDRIN, rollDie }).state;
    assert.deepEqual(dry.state, state);
    const stepTerms = buildStepTerms(dry.terms.iterative, dry.terms.recipe, 0);
    for (const [n, actionId] of [...SCRIPT, ...SCRIPT].entries()) {
      dry = takeDryRunAction(dry, actionId, checkOf(actionId));
      const action = stepTerms.actions.find((entry) => entry.id === actionId);
      const check = checkOf(actionId);
      const outcome = resolveAttempt({
        state,
        action,
        stepTerms,
        rollData: IDRIN.rollData,
        check,
        rollDie,
      });
      state = appendAttemptEntry(outcome.next, outcome.entry, `preview-${n + 1}`);
      assert.deepEqual(dry.state, state, `press ${n + 1}`);
      assert.deepEqual(dry.steps, [{ iterative: state }]);
      assert.deepEqual(dry.last, { entry: { ...outcome.entry, used: [] }, checkResult: null });
      if (dry.phase === 'ended') break;
    }
  });
});

const component = (id, componentId, quantity) => ({
  id,
  quantity,
  match: { type: 'component', componentId },
});
const coin = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };

/** Dagger with `stoke` using up `fuel` (Coal ×1 or Charcoal ×2) and `purse` (5 gp or Charcoal ×1). */
function materialDagger({ frozen = false } = {}) {
  const library = daggerLibrary();
  library.actions.find((entry) => entry.id === 'stoke').materials = [
    { id: 'fuel', options: [component('coal', 'coal', 1), component('charcoal', 'charcoal', 2)] },
    { id: 'purse', options: [coin, component('char', 'charcoal', 1)] },
  ];
  const sys = system(library);
  return startDryRunStep(dagger({ sys: frozen ? deepFreeze(sys) : sys }));
}
const basis = (currencyEnabled) => ({
  componentIds: new Set(['coal', 'charcoal']),
  unitIds: new Set(['gp']),
  currencyEnabled,
});
const usedOf = (dry) => dry.state.log.at(-1).used.map((row) => [row.optionId, row.quantity]);

describe('Action Materials', () => {
  it('records each material’s first option on the entry, as the authority’s default with all held', () => {
    const dry = takeDryRunAction(materialDagger(), 'stoke');
    assert.deepEqual(dry.state.log.at(-1).used, [
      {
        materialId: 'fuel',
        optionId: 'coal',
        match: { type: 'component', componentId: 'coal' },
        quantity: 1,
      },
      {
        materialId: 'purse',
        optionId: 'coin',
        match: { type: 'currency', unit: 'gp' },
        quantity: 5,
      },
    ]);
    assert.deepEqual(
      dry.last.entry.used,
      dry.state.log.at(-1).used,
      'the latest press says the same'
    );
    assert.deepEqual(usedOf(takeDryRunAction(dry, 'grind')), [], 'an action with no material');
  });

  it('skips an option the system cannot supply, as currency switched off', () => {
    const off = takeDryRunAction(materialDagger(), 'stoke', null, { materialBasis: basis(false) });
    assert.deepEqual(usedOf(off), [
      ['coal', 1],
      ['char', 1],
    ]);
    const on = takeDryRunAction(materialDagger(), 'stoke', null, { materialBasis: basis(true) });
    assert.deepEqual(usedOf(on), [
      ['coal', 1],
      ['coin', 5],
    ]);
  });

  it('falls back to the first option when none is supplied, and skips a material with none', () => {
    const action = {
      materials: [
        { id: 'gone', options: [component('a', 'iw-gone', 1)] },
        { id: 'empty', options: [] },
      ],
    };
    const picks = firstOptionPicks(action, basis(true));
    assert.deepEqual(
      picks.map(({ material, option, index }) => [material.id, option.id, index]),
      [['gone', 'a', 0]]
    );
    assert.deepEqual(firstOptionPicks({}), []);
  });

  it('records nothing for a refused press', () => {
    const refused = takeDryRunAction(materialDagger(), 'missing');
    assert.equal(refused.state.log.length, 0);
  });

  it('takes the first option the basis holds, past one that is unknown, and says where it sits', () => {
    const options = [component('a', 'iw-gone', 1), component('b', 'coal', 1), coin];
    const picks = firstOptionPicks({ materials: [{ id: 'fuel', options }] }, basis(true));
    assert.deepEqual(
      picks.map(({ option, index }) => [option.id, index]),
      [['b', 1]]
    );
  });

  it('falls back to the first of several options when the basis holds none of them', () => {
    const options = [component('a', 'iw-gone', 1), component('b', 'iw-lost', 1), coin];
    const off = basis(false);
    const picks = firstOptionPicks({ materials: [{ id: 'fuel', options }] }, off);
    assert.deepEqual(
      picks.map(({ option, index }) => [option.id, index]),
      [['a', 0]]
    );
  });

  it('takes the same first option a press with no basis does, whatever it is', () => {
    const options = [component('a', 'iw-gone', 1), component('b', 'coal', 1)];
    const picks = firstOptionPicks({ materials: [{ id: 'fuel', options }] });
    assert.deepEqual(
      picks.map(({ option }) => option.id),
      ['a']
    );
  });

  it('reads, never writes, the system it presses: a deeply frozen one answers the same', () => {
    const thawed = takeDryRunAction(materialDagger(), 'stoke', null, {
      materialBasis: basis(true),
    });
    const frozen = takeDryRunAction(materialDagger({ frozen: true }), 'stoke', null, {
      materialBasis: basis(true),
    });
    assert.deepEqual(usedOf(frozen), usedOf(thawed));
    assert.equal(frozen.state.log.length, 1);
  });
});

const withoutLast = ({ last: _last, rollDie: _rollDie, ...rest }) => rest;

/** Presses `actionId` until the step ends, at most `limit` times. */
function pressUntilEnded(dryRun, actionId, limit = 20) {
  let current = dryRun;
  for (let n = 0; current.phase === 'running' && n < limit; n += 1) {
    current = takeDryRunAction(current, actionId, checkOf(actionId));
  }
  return current;
}

describe('a step end', () => {
  it('records the rules met and the selected group once, then Next readies the carried step', () => {
    const trail = runScript(dagger());
    const ended = trail.findLast((dry) => dry.phase === 'ended' && dry.stepIndex === 0);
    assert.deepEqual(ended.ended, {
      kind: 'success',
      resultGroupId: 's0-fine',
      rules: [atLeast('heat', 10)],
    });
    assert.deepEqual(ended.steps[0], { iterative: ended.state });
    assert.deepEqual(
      ended.produced.map(({ stepIndex, group }) => [stepIndex, group.id]),
      [[0, 's0-fine']]
    );
    assert.deepEqual(
      ended.produced[0].group,
      ended.terms.recipe.steps[0].resultGroups[0],
      'the group as authored, with its name and results'
    );
    const next = nextDryRunStep(ended);
    assert.deepEqual(
      [next.stepIndex, next.phase, next.state, next.ended, next.last],
      [1, 'ready', null, null, null]
    );
    const started = startDryRunStep(next);
    const carried = prepareIterativeStepStart({
      run: { termsSnapshot: ended.terms, steps: ended.steps },
      stepIndex: 1,
      actor: IDRIN,
      rollDie: refusingRollDie,
    }).state;
    assert.deepEqual(started.state, carried);
    assert.deepEqual(counters(started.state), counters(ended.state));
    assert.deepEqual([started.state.attemptCount, started.state.sessionCount], [0, 0]);
    const finished = trail.at(-1);
    assert.equal(finished.state.log[0].requestId, `preview-${ended.requestCount + 1}`);
    assert.deepEqual(
      finished.produced.map(({ stepIndex, group }) => [stepIndex, group.id]),
      [
        [0, 's0-fine'],
        [1, 's1-fine'],
      ]
    );
    assert.equal(nextDryRunStep(finished), finished, 'no Next after the final step');
  });

  it('names the failure rule that holds, and a step with no matching group produces nothing', () => {
    const failed = pressUntilEnded(startDryRunStep(dagger()), 'stoke');
    assert.deepEqual(failed.ended, {
      kind: 'failure',
      resultGroupId: null,
      rules: [{ source: 'counter', counterId: 'fuel', op: '<=', value: 0 }],
    });
    assert.deepEqual(failed.produced, []);
    assert.equal(nextDryRunStep(failed), failed, 'no Next after a failure');
  });

  it('names only the first failure rule that holds', () => {
    const json = daggerJson();
    const fuelOut = { source: 'counter', counterId: 'fuel', op: '<=', value: 0 };
    json.steps[0].iterative.failure = [atLeast('heat', 99), fuelOut];
    const failed = pressUntilEnded(startDryRunStep(dagger({ json })), 'stoke');
    assert.deepEqual(failed.ended.rules, [fuelOut]);
  });

  it('offers Next only from an ended success', () => {
    const ready = dagger();
    const running = startDryRunStep(ready);
    assert.equal(nextDryRunStep(ready), ready);
    assert.equal(nextDryRunStep(running), running);
    assert.equal(startDryRunStep(running), running, 'Start runs only from the ready face');
  });
});

describe('a step start', () => {
  it('records the started state as the step, and clears a refused start', () => {
    const started = startDryRunStep(dagger());
    assert.deepEqual(started.steps, [{ iterative: started.state }]);
    const json = daggerJson({ edge: '@abilities.str.mod' });
    const refused = startDryRunStep(dagger({ json, actor: null }));
    assert.equal(refused.last.refusal.reason, 'expression-invalid');
    assert.equal(startDryRunStep({ ...refused, actor: IDRIN }).last, null);
  });
});

describe('a refused press', () => {
  const onlyStoke = () => {
    const json = daggerJson();
    json.steps[0].iterative.actions = { mode: 'only', actionIds: ['stoke'] };
    return json;
  };
  const twoStokes = () => pressUntilEnded(startDryRunStep(dagger()), 'stoke', 2);
  const CASES = [
    ['step-not-started', () => dagger(), 'stoke', null],
    ['action-not-found', () => startDryRunStep(dagger()), 'nope', null],
    ['action-not-allowed', () => startDryRunStep(dagger({ json: onlyStoke() })), 'idle', null],
    ['step-ended', () => pressUntilEnded(startDryRunStep(dagger()), 'stoke'), 'idle', null],
    ['check-mismatch', () => startDryRunStep(dagger()), 'stoke', HIT],
    ['cost-unaffordable', twoStokes, 'heave', null],
  ];
  const DETAILS = {
    'action-not-found': { actionId: 'nope' },
    'check-mismatch': { actionId: 'stoke' },
  };
  for (const [reason, build, actionId, check] of CASES) {
    it(`${reason} changes nothing but the latest outcome, and is not logged`, () => {
      const before = build();
      const after = takeDryRunAction(before, actionId, check);
      assert.equal(after.last.refusal.reason, reason);
      assert.equal(after.last.refusal.success, false);
      if (DETAILS[reason]) assert.deepEqual(after.last.refusal.detail, DETAILS[reason]);
      assert.deepEqual(withoutLast(after), withoutLast(before));
      assert.equal(after.rollDie, before.rollDie);
    });
  }
});

describe('No actor', () => {
  const tempered = () => {
    const library = daggerLibrary();
    library.actions.push({
      id: 'temper',
      label: 'Temper',
      categories: [],
      usesSession: true,
      availability: { combine: 'all', rules: [] },
      costs: [],
      check: 'none',
      effects: [
        {
          id: 'strength',
          when: { combine: 'all' },
          target: { kind: 'counter', counterId: 'edge' },
          op: 'add',
          amount: '@abilities.str.mod',
        },
      ],
    });
    return system(library);
  };

  it('refuses an effect that reads a character value, changing nothing', () => {
    const sys = tempered();
    const withActor = takeDryRunAction(startDryRunStep(dagger({ sys })), 'temper');
    assert.equal(withActor.last.entry.changed[0].delta, 3);
    const before = startDryRunStep(dagger({ sys, actor: null }));
    const after = takeDryRunAction(before, 'temper');
    assert.equal(after.last.refusal.reason, 'expression-invalid');
    assert.deepEqual(withoutLast(after), withoutLast(before));
  });

  it('refuses a start formula that reads a character value', () => {
    const json = daggerJson({ edge: '@abilities.str.mod' });
    assert.equal(startDryRunStep(dagger({ json })).phase, 'running');
    const refused = startDryRunStep(dagger({ json, actor: null }));
    assert.equal(refused.phase, 'ready');
    assert.equal(refused.state, null);
    assert.equal(refused.last.refusal.reason, 'expression-invalid');
  });

  it('refuses a start with no iterative library in the terms', () => {
    const refused = startDryRunStep(dagger({ sys: { ...system(), resolutionMode: 'simple' } }));
    assert.equal(refused.last.refusal.reason, 'iterative-not-ready');
    assert.equal(refused.phase, 'ready');
  });
});

describe('isolation', () => {
  it('mutates no dry run, terms, draft or actor it is given', () => {
    const json = deepFreeze(daggerJson());
    const sys = deepFreeze(system());
    let current = createDryRun({
      terms: dryRunTerms(json, sys),
      actor: IDRIN,
      seed: 7,
      Twister: scriptedTwister().Twister,
    });
    for (let step = 0; step < 2; step += 1) {
      current = startDryRunStep(deepFreeze(current));
      for (let press = 0; current.phase === 'running' && press < 30; press += 1) {
        const actionId = SCRIPT[press % SCRIPT.length];
        current = takeDryRunAction(deepFreeze(current), actionId, checkOf(actionId));
      }
      current = nextDryRunStep(deepFreeze(current));
    }
    assert.equal(current.phase, 'ended');
  });
});

describe('the C4 oracle', () => {
  const finalState = (world) => world.manager.getRunHistory(world.actor)[0].steps[1].iterative;
  /** daggerLibrary with stoke also applying keen until removed, so keen crosses the step end. */
  function crossingLibrary() {
    const library = daggerLibrary();
    const stoke = library.actions.find((entry) => entry.id === 'stoke');
    stoke.effects.push({
      id: 'temper',
      when: { combine: 'all' },
      target: { kind: 'status', statusId: 'keen' },
      op: 'apply',
      amount: '',
    });
    return library;
  }

  /** Each step's final state as the dry run and the command world reach them, on one die script. */
  async function bothEnds(library, json) {
    const faces = [];
    const base = dagger({ sys: system(library), json });
    const recorded = {
      ...base,
      rollDie: (n) => {
        const face = base.rollDie(n);
        faces.push(face);
        return face;
      },
    };
    const trail = runScript(recorded);
    const ends = [0, 1].map((index) =>
      trail.findLast((dry) => dry.phase === 'ended' && dry.stepIndex === index)
    );
    const world = iterativeCommandWorld({ library, recipe: new Recipe(json), rolls: faces });
    assert.equal((await world.start()).success, true);
    const workpiece = [];
    let carried = null;
    for (let step = 0; step < 2; step += 1) {
      if (step > 0) {
        assert.equal((await world.begin()).success, true);
        carried = structuredClone(world.stepState(1).statuses);
      }
      for (let press = 0; press < ends[step].state.log.length; press += 1) {
        const reply = await world.take(SCRIPT[press % SCRIPT.length]);
        assert.equal(reply.success, true, JSON.stringify(reply));
      }
      workpiece.push(step === 0 ? world.stepState(0) : finalState(world));
    }
    world.die.assertDrained();
    return { workpiece, ends: ends.map((dry) => dry.state), carried };
  }

  const comparable = ({ counters: rows, startedWith, statuses, sessionCount, terminal, log }) => ({
    counters: rows,
    startedWith,
    statuses,
    sessionCount,
    terminal,
    log: log.map(({ requestId: _requestId, ...entry }) => entry),
  });

  it('ends each step with the counters, sessions, terminal and log a workpiece reaches', async () => {
    const { workpiece, ends, carried } = await bothEnds(crossingLibrary(), daggerJson());
    const rows = (key) => workpiece.flatMap((state) => state.log.flatMap((entry) => entry[key]));
    assert.ok(rows('statusChanges').length > 0, 'the premise: a status changed');
    assert.ok(rows('everySession').length > 0, 'the premise: an every-session effect ran');
    assert.ok(workpiece[0].statuses.length > 0, 'the premise: a status crosses the step boundary');
    assert.deepEqual(
      carried,
      workpiece[0].statuses,
      'step 1 begins with the statuses step 0 ended'
    );
    assert.deepEqual(workpiece.map(comparable), ends.map(comparable));
  });

  it('agrees on a start formula, a cost-halving Modifier, a step’s recipe value and an ore rule', async () => {
    const library = crossingLibrary();
    library.actionAdjustments = [
      {
        id: 'thrift',
        name: 'Thrift',
        op: 'multiply',
        target: 'cost',
        counterId: 'fuel',
        from: { kind: 'action', actionId: 'stoke' },
        amount: '0.5',
        when: { combine: 'all', rules: [] },
      },
    ];
    library.recipeValues = [{ id: 'bite', label: 'Bite', defaultValue: 1 }];
    library.actions
      .find((entry) => entry.id === 'grind')
      .effects.push({
        id: 'bite',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'edge' },
        op: 'add',
        amount: '@recipe.bite',
      });
    library.componentRules = [{ componentId: 'ore', rules: [ORE_EDGE] }];
    const json = daggerJson();
    json.iterative.counters[0].startFormula = '1d4';
    json.steps[0].iterative.values = [{ recipeValueId: 'bite', value: 2 }];
    json.steps[0].ingredientSets[0].ingredientGroups[0].options[0].quantity = 2;
    const { workpiece, ends } = await bothEnds(library, json);
    const entries = workpiece.flatMap((state) => state.log);
    assert.ok(workpiece[0].startedWith[0].rolls.length > 0, 'the premise: the formula rolled');
    const edge = workpiece[0].startedWith.find((row) => row.counterId === 'edge');
    assert.deepEqual(
      edge.contributions.map(({ componentId, units, rolls }) => [componentId, units, rolls.length]),
      [['ore', 2, 1]],
      'the premise: two ore contributed one 1d6, times two'
    );
    assert.ok(
      entries.some((entry) => entry.adjustments?.length > 0),
      'the premise: the Modifier applied'
    );
    const bites = workpiece[0].log.flatMap((entry) =>
      entry.actionId === 'grind' ? entry.changed.filter((row) => row.counterId === 'edge') : []
    );
    assert.ok(bites.length > 0, 'the premise: grind moved edge');
    assert.ok(
      bites.every((row) => row.delta === 2),
      'the step’s value, not the default'
    );
    assert.deepEqual(workpiece.map(comparable), ends.map(comparable));
  });
});

/** Steady 1–50 and Hot 51–100 at +3, which Steady always follows, and Damp only ever picked. */
function circumstanceLibrary({ enabled = true } = {}) {
  const entry = (id, label, range, extra = {}) => ({
    id,
    label,
    tint: null,
    range,
    next: null,
    checkBonus: 0,
    ...extra,
  });
  return {
    ...daggerLibrary(),
    circumstances: {
      enabled,
      startId: 'steady',
      roll: '1d100',
      list: [
        entry('steady', 'Steady', { min: 1, max: 50 }),
        entry('hot', 'Hot', { min: 51, max: 100 }, { checkBonus: 3 }),
        entry('damp', 'Damp', null, { checkBonus: -2 }),
      ],
    },
  };
}

const circumstanceDagger = (options = {}) =>
  dagger({ sys: system(circumstanceLibrary(options)), ...options });
/** The circumstance each logged session was worked in, oldest first. */
const workedIn = (dry) => dry.state.log.map((entry) => entry.circumstance?.id ?? null);

describe('circumstances', () => {
  it('lists the running step’s circumstances, none before a start or while off', () => {
    const ready = circumstanceDagger();
    assert.deepEqual(dryRunCircumstances(ready), []);
    const ids = (dry) => dryRunCircumstances(dry).map((entry) => entry.id);
    assert.deepEqual(ids(startDryRunStep(ready)), ['steady', 'hot', 'damp']);
    assert.deepEqual(ids(startDryRunStep(circumstanceDagger({ enabled: false }))), []);
  });

  it('sets the next session’s circumstance in the dry run only, never an unlisted one', () => {
    const running = deepFreeze(startDryRunStep(circumstanceDagger()));
    assert.equal(running.state.circumstanceId, 'steady');
    const damp = setDryRunCircumstance(running, 'damp');
    assert.equal(damp.state.circumstanceId, 'damp');
    assert.equal(damp.steps[0].iterative.circumstanceId, 'damp');
    assert.deepEqual(damp.state.counters, running.state.counters);
    assert.equal(damp.actor, IDRIN, 'the actor is the frozen one it was given');
    assert.ok(setDryRunCircumstance(running, 'gale') === running, 'an unlisted id');
    const ready = circumstanceDagger();
    assert.ok(setDryRunCircumstance(ready, 'damp') === ready, 'before a start');
  });

  it('works the session in the pick, then advances inside the shared resolveAttempt', () => {
    const calls = [];
    const spy = (input) => {
      calls.push(input);
      return resolveAttempt(input);
    };
    const damp = setDryRunCircumstance(startDryRunStep(circumstanceDagger()), 'damp');
    const after = takeDryRunAction(damp, 'stoke', null, { resolve: spy });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].state.circumstanceId, 'damp');
    assert.notEqual(calls[0].advance, false, 'a press advances');
    assert.deepEqual(workedIn(after), ['damp']);
    const rolls = after.last.entry.circumstance.rolls;
    assert.equal(rolls.length, 1, 'Damp has no follower, so the roll is drawn once');
    assert.equal(after.state.circumstanceId, rolls[0].total <= 50 ? 'steady' : 'hot');
  });

  it('advances nothing itself: a resolver that does not advance keeps the circumstance', () => {
    const still = (input) => resolveAttempt({ ...input, advance: false });
    const hot = setDryRunCircumstance(startDryRunStep(circumstanceDagger()), 'hot');
    const after = takeDryRunAction(hot, 'stoke', null, { resolve: still });
    assert.equal(after.state.circumstanceId, 'hot');
    assert.deepEqual(after.last.entry.circumstance.rolls, []);
  });

  it('records a chosen tier’s bonus of 0, and a rolled one’s', () => {
    const hot = setDryRunCircumstance(startDryRunStep(circumstanceDagger()), 'hot');
    const chosen = takeDryRunAction(hot, 'hammer', { ...HIT, circumstanceBonus: 0 });
    assert.equal(chosen.last.entry.circumstance.checkBonus, 0);
    const rolled = takeDryRunAction(hot, 'hammer', { ...HIT, circumstanceBonus: 3 });
    assert.equal(rolled.last.entry.circumstance.checkBonus, 3);
  });

  it('gives one seed one circumstance sequence, twice', () => {
    const sequence = (seed) => {
      let dry = startDryRunStep(circumstanceDagger({ seed }));
      for (let press = 0; press < 4 && dry.phase === 'running'; press += 1) {
        dry = takeDryRunAction(dry, 'stoke');
      }
      return workedIn(dry);
    };
    assert.deepEqual(sequence(7), sequence(7));
    assert.equal(sequence(7)[0], 'steady');
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => sequence(seed).join(','));
    assert.ok(new Set(seeds).size > 1, 'another seed may pick another sequence');
  });
});

const tagOption = (quantity) => ({ quantity, match: { type: 'tags', tags: ['metal'] } });
const oreOption = (quantity, extra = {}) => ({
  quantity,
  match: { type: 'component', componentId: 'ore' },
  ...extra,
});
/** `daggerJson` with step `index`'s one ingredient offering `options`, in order. */
function withOptions(json, index, options) {
  json.steps[index].ingredientSets[0].ingredientGroups[0].options = options;
  return json;
}
const contributionsOf = (dry, counterId = 'edge') =>
  dry.state.startedWith.find((row) => row.counterId === counterId).contributions ?? [];

describe('starting-counter contributions', () => {
  const oreLibrary = () => ({
    ...daggerLibrary(),
    componentRules: [{ componentId: 'ore', rules: [ORE_EDGE] }],
  });

  it('consumes each ingredient’s first component option at its quantity, never a tag option', () => {
    const json = withOptions(daggerJson(), 0, [tagOption(3), oreOption(2)]);
    assert.deepEqual(dryRunConsumed(json, 0), [{ componentId: 'ore', units: 2, override: null }]);
    const tagOnly = withOptions(daggerJson(), 0, [tagOption(3)]);
    assert.deepEqual(dryRunConsumed(tagOnly, 0), []);
    const terms = dryRunTerms(json, system(oreLibrary()));
    const started = startDryRunStep(
      createDryRun({ terms, actor: IDRIN, seed: 7, Twister: scriptedTwister().Twister })
    );
    assert.deepEqual(
      contributionsOf(started).map(({ componentId, units }) => [componentId, units]),
      [['ore', 2]],
      'the component’s quantity, not the tag’s'
    );
  });

  it('reads a single-step recipe’s own set, and an option’s override as the recipe’s rules', () => {
    const json = forgeRecipe({ steps: 1 }).toJSON();
    const override = [{ ...ORE_EDGE, id: 'own', amount: '3', per: 'once' }];
    json.ingredientSets[0].ingredientGroups[0].options[0].startingCounterRules = override;
    const rows = dryRunConsumed(dryRunTerms(json, system()).recipe, 0);
    assert.deepEqual(rows, [{ componentId: 'ore', units: 1, override }]);
  });

  it('applies a step start’s contributions from that step’s consumption only', () => {
    const json = withOptions(daggerJson(), 1, [oreOption(1)]);
    withOptions(json, 0, [oreOption(2)]);
    const terms = deepFreeze(dryRunTerms(json, system(oreLibrary())));
    let dry = startDryRunStep(
      createDryRun({ terms, actor: IDRIN, seed: 7, Twister: scriptedTwister().Twister })
    );
    assert.deepEqual(
      contributionsOf(dry).map(({ units }) => units),
      [2]
    );
    for (let press = 0; dry.phase === 'running' && press < 30; press += 1) {
      const actionId = SCRIPT[press % SCRIPT.length];
      dry = takeDryRunAction(dry, actionId, checkOf(actionId));
    }
    assert.equal(dry.ended?.kind, 'success', 'the premise: step 1 succeeded');
    const carried = dry.state.counters.find((row) => row.counterId === 'edge').value;
    dry = startDryRunStep(nextDryRunStep(dry));
    const [only, ...rest] = contributionsOf(dry);
    assert.deepEqual([only.units, rest.length], [1, 0], 'step 2 applies its own one ore, once');
    const edge = dry.state.counters.find((row) => row.counterId === 'edge').value;
    assert.equal(edge, carried + only.delta, 'step 1’s contribution persists only as the carry');
  });

  it('rolls a contribution’s dice on the dry run’s seeded twister, never the global one', () => {
    const previous = globalThis.CONFIG;
    let reads = 0;
    const randomUniform = () => {
      reads += 1;
      return 0.5;
    };
    const { Twister, made } = scriptedTwister();
    const json = withOptions(daggerJson({ edge: '5' }), 0, [oreOption(2)]);
    const terms = dryRunTerms(json, system(oreLibrary()));
    Object.assign(globalThis, { CONFIG: { Dice: { randomUniform } } });
    let started;
    try {
      started = startDryRunStep(createDryRun({ terms, actor: IDRIN, seed: 7, Twister }));
    } finally {
      Object.assign(globalThis, { CONFIG: previous });
    }
    assert.equal(reads, 0, 'the global twister is never read');
    assert.deepEqual([made.length, made[0].seedValue, made[0].draws], [1, 7, 1]);
    const [row] = contributionsOf(started);
    const face = Math.ceil((1 - new (scriptedTwister().Twister)(7).random()) * 6);
    assert.deepEqual([row.rolls, row.delta], [[face], face * 2]);
  });
});

describe('the dry run’s gate', () => {
  const GUILD = { id: 'guild', name: 'Guild crafter', path: 'actor.rank', op: 'gte', value: 1 };
  const gateOf = () => ({ system: system(), recipe: daggerJson(), prerequisites: [GUILD] });

  it('is null without one, and reads no requirement', () => {
    const dry = dagger();
    assert.equal(dry.gate, null);
    assert.deepEqual(dryRunRequirements(dry), []);
  });

  it('is held as given by createDryRun', () => {
    const gate = gateOf();
    const terms = dryRunTerms(daggerJson(), system());
    assert.equal(createDryRun({ terms, seed: 7, Twister: null, gate }).gate, gate);
  });

  it('is set by withDryRunGate, which keeps the dry run for an equal gate', () => {
    const gate = gateOf();
    const dry = withDryRunGate(dagger(), gate);
    assert.equal(dry.gate, gate);
    assert.ok(withDryRunGate(dry, { ...gate }) === dry, 'the same references keep the dry run');
    const ungated = dagger();
    assert.equal(withDryRunGate(ungated, null), ungated, 'a null gate keeps an ungated dry run');
  });

  it('gives a new dry run when any one field differs, or from a null gate', () => {
    const gate = gateOf();
    const dry = withDryRunGate(dagger(), gate);
    const changed = [
      { ...gate, system: { ...gate.system } },
      { ...gate, recipe: { ...gate.recipe } },
      { ...gate, prerequisites: [...gate.prerequisites] },
    ];
    for (const next of changed) {
      const regated = withDryRunGate(dry, next);
      assert.ok(regated !== dry);
      assert.equal(regated.gate, next);
    }
    const fresh = dagger();
    assert.ok(withDryRunGate(fresh, gate) !== fresh, 'a null gate takes the first one');
  });

  it('compares its materials by their components and units, never the wrapper', () => {
    const materials = { components: [{ id: 'coal' }], currencyUnits: [{ id: 'gp' }] };
    const gate = { ...gateOf(), materials };
    const dry = withDryRunGate(dagger(), gate);
    const same = { ...gate, materials: { ...materials } };
    assert.ok(withDryRunGate(dry, same) === dry, 'the same components and units keep the dry run');
    for (const changed of [
      { ...materials, currencyUnits: [{ id: 'gp' }] },
      { ...materials, components: [{ id: 'coal' }] },
    ]) {
      const regated = withDryRunGate(dry, { ...gate, materials: changed });
      assert.ok(regated !== dry);
      assert.equal(regated.gate.materials, changed);
    }
  });

  it('judges the start on the staged units, as the press does, not the world store', (t) => {
    const library = daggerLibrary();
    library.actions.find((entry) => entry.id === 'stoke').materials = [
      { id: 'purse', options: [coin] },
    ];
    const sys = {
      ...system(library),
      features: { multiStepRecipes: true },
      requirements: { currency: { enabled: true } },
    };
    const json = daggerJson();
    t.mock.property(globalThis, 'game', {
      fabricate: { getCurrencyConfigStore: () => ({ get: () => ({ units: [{ id: 'sp' }] }) }) },
    });
    const components = [{ id: 'coal' }, { id: 'charcoal' }];
    for (const [units, starts] of [
      [[{ id: 'gp' }], true],
      [[{ id: 'sp' }], false],
    ]) {
      const materials = { components, currencyUnits: units };
      const gated = withDryRunGate(dagger({ json, sys }), {
        system: sys,
        recipe: json,
        prerequisites: null,
        materials,
      });
      const started = startDryRunStep(gated);
      const pressBasis = worldMaterialBasisOf(sys, materials);
      const coinHeld = pressBasis.unitIds.has('gp');
      assert.equal(started.phase === 'running', starts, JSON.stringify(units));
      assert.equal(dryRunStartBlocker(gated) === null, coinHeld, 'the gate and the press agree');
      if (starts) {
        const pressed = takeDryRunAction(started, 'stoke', null, { materialBasis: pressBasis });
        assert.deepEqual(usedOf(pressed), [['coin', 5]]);
      }
    }
  });

  it('survives every function that derives a dry run', () => {
    const gate = { system: null, recipe: null, prerequisites: null };
    const dry = withDryRunGate(dagger(), gate);
    const running = startDryRunStep(dry);
    assert.equal(running.phase, 'running');
    assert.equal(running.gate, gate, 'startDryRunStep');
    assert.equal(takeDryRunAction(running, 'stoke').gate, gate, 'takeDryRunAction');
    assert.equal(refuseDryRun(dry, { reason: 'x' }).gate, gate, 'refuseDryRun');
    const ended = runScript(dry).find((entry) => entry.phase === 'ended');
    assert.equal(nextDryRunStep(ended).stepIndex, 1, 'the premise: it advanced');
    assert.equal(nextDryRunStep(ended).gate, gate, 'nextDryRunStep');
    const circumstance = withDryRunGate(circumstanceDagger(), gate);
    const picked = setDryRunCircumstance(startDryRunStep(circumstance), 'hot');
    assert.equal(picked.state.circumstanceId, 'hot', 'the premise: the pick applied');
    assert.equal(picked.gate, gate, 'setDryRunCircumstance');
    const json = daggerJson();
    json.iterative.prerequisiteIds = ['guild'];
    const union = { ...gate, prerequisites: [GUILD] };
    const treated = treatDryRunRequirement(withDryRunGate(dagger({ json }), union), 'guild', true);
    assert.deepEqual(treated.treatedAsMet, ['guild']);
    assert.equal(treated.gate, union, 'treatDryRunRequirement');
  });
});
