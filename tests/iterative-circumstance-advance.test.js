/** The circumstance advance and step-start circumstance (`resolution-modes` § Iterative Circumstances, issue 3017). */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from './helpers/foundryEnv.js';
import { scriptedRollDie } from './helpers/scriptedRollDie.js';

installFoundryEnv();

const { action, atLeast, cost, deepFreeze, effect, library, state, step } =
  await import('./helpers/iterativeAttemptFixtures.js');
const { resolveAttempt } = await import('../src/systems/iterative/resolveAttempt.js');
const { CIRCUMSTANCE_REROLL_LIMIT } =
  await import('../src/systems/iterative/circumstanceAdvance.js');
const { prepareIterativeStepStart } =
  await import('../src/systems/iterative/iterativeStepStart.js');
const { previewCards } =
  await import('../src/ui/svelte/apps/manager/recipe/iterative/preview/previewCardModel.js');

/** Normal 1–60 always followed by Good, Good 61–90 with a rolled follower, Poor 91 and up. */
const table = () => ({
  enabled: true,
  startId: 'normal',
  roll: '1d100',
  list: [
    {
      id: 'normal',
      label: 'Normal',
      tint: null,
      range: { min: 1, max: 60 },
      next: null,
      checkBonus: 0,
    },
    {
      id: 'good',
      label: 'Good',
      tint: null,
      range: { min: 61, max: 90 },
      next: { circumstanceId: 'poor', always: false, roll: '1d6', range: { min: 1, max: 2 } },
      checkBonus: 2,
    },
    {
      id: 'poor',
      label: 'Poor',
      tint: null,
      range: { min: 91, max: null },
      next: null,
      checkBonus: -1,
    },
  ],
});

const OPEN = step({ success: [atLeast('heat', 99)] });

/** Resolves one attempt in `circumstanceId` on deep-frozen inputs with a scripted die. */
function attempt({
  circumstanceId = 'normal',
  edit,
  stepConfig = OPEN,
  stepIndex = 1,
  script = [],
  ...rest
} = {}) {
  const circumstances = table();
  const inputs = {
    state: state({ circumstanceId }),
    action: action(rest.action),
    stepTerms: library({ stepIndex, step: stepConfig, circumstances }),
    rollData: {},
    check: rest.check ?? null,
  };
  edit?.(inputs);
  deepFreeze(inputs);
  const die = scriptedRollDie(script);
  const result = resolveAttempt({ ...inputs, rollDie: die.rollDie, advance: rest.advance });
  return { result, die };
}

const advanced = (options) => {
  const { result, die } = attempt(options);
  assert.equal(result.ok, true, `refused as ${result.reason}`);
  die.assertDrained();
  return { ...result.entry.circumstance, nextState: result.next.circumstanceId };
};

const followAlways = ({ stepTerms: lib }) => {
  lib.circumstances.list[0].next = {
    circumstanceId: 'good',
    always: true,
    roll: '1d100',
    range: { min: 1, max: 100 },
  };
};

describe('the advance after an unended Crafting Session', () => {
  it('takes an always-follower without a roll', () => {
    const record = advanced({ edit: followAlways });
    assert.deepEqual(record, {
      id: 'normal',
      checkBonus: 0,
      rolls: [],
      nextId: 'good',
      nextState: 'good',
    });
  });

  it('takes a rolled follower on a hit, and rolls the table on a miss', () => {
    const hit = advanced({ circumstanceId: 'good', script: [2] });
    assert.deepEqual(hit.rolls, [{ kind: 'follow', total: 2 }]);
    assert.equal(hit.nextId, 'poor');
    const miss = advanced({ circumstanceId: 'good', script: [5, 30] });
    assert.deepEqual(miss.rolls, [
      { kind: 'follow', total: 5 },
      { kind: 'roll', total: 30 },
    ]);
    assert.equal(miss.nextId, 'normal');
  });

  it('skips a follower the step does not allow, and re-rolls a hit on an unticked circumstance', () => {
    const narrowed = step({
      ...OPEN,
      circumstances: { mode: 'only', circumstanceIds: ['normal', 'good'] },
    });
    const record = advanced({ circumstanceId: 'good', stepConfig: narrowed, script: [95, 70] });
    assert.deepEqual(record.rolls, [
      { kind: 'roll', total: 95 },
      { kind: 'roll', total: 70 },
    ]);
    assert.equal(record.nextId, 'good');
  });

  it('keeps the current circumstance for a total in no range, recording nextId equal to id', () => {
    const record = advanced({
      circumstanceId: 'poor',
      edit: ({ stepTerms: lib }) => {
        lib.circumstances.list[2].range = { min: 91, max: 99 };
      },
      script: [100],
    });
    assert.deepEqual(record, {
      id: 'poor',
      checkBonus: 0,
      rolls: [{ kind: 'roll', total: 100 }],
      nextId: 'poor',
      nextState: 'poor',
    });
  });

  it('keeps the current circumstance after the reroll limit', () => {
    const narrowed = step({
      ...OPEN,
      circumstances: { mode: 'only', circumstanceIds: ['normal'] },
    });
    const script = Array.from({ length: CIRCUMSTANCE_REROLL_LIMIT }, () => 95);
    const record = advanced({ stepConfig: narrowed, script });
    assert.equal(CIRCUMSTANCE_REROLL_LIMIT, 20);
    assert.equal(record.rolls.length, 20);
    assert.equal(record.nextId, 'normal');
  });

  it('keeps the current circumstance after the reroll limit, not the first allowed one', () => {
    const narrowed = step({
      ...OPEN,
      circumstances: { mode: 'only', circumstanceIds: ['normal', 'good'] },
    });
    const script = Array.from({ length: CIRCUMSTANCE_REROLL_LIMIT }, () => 95);
    const record = advanced({ circumstanceId: 'good', stepConfig: narrowed, script });
    assert.equal(record.rolls.length, 20);
    assert.ok(record.rolls.every((roll) => roll.kind === 'roll' && roll.total === 95));
    assert.equal(record.nextId, 'good');
  });

  it('reads the counter after its clamp, not the raw sum the effect reached', () => {
    const edit = (inputs) => {
      inputs.stepTerms.circumstances.roll = '@counter.heat * 5 + @sessionCount';
    };
    const record = advanced({ edit, action: { effects: [effect('warm', 'heat', 'add', '30')] } });
    assert.deepEqual(record.rolls, [{ kind: 'roll', total: 91 }], 'heat clamps to 18');
    assert.equal(record.nextId, 'poor');
  });

  it('reads the post-clamp draft: the counter after the effect, the session after this one', () => {
    const edit = (inputs) => {
      inputs.stepTerms.circumstances.roll = '@counter.heat * 10 + @sessionCount';
    };
    const record = advanced({ edit, action: { effects: [effect('warm', 'heat', 'add', '5')] } });
    assert.deepEqual(record.rolls, [{ kind: 'roll', total: 71 }]);
    assert.equal(record.nextId, 'good');
  });

  it('draws every total after the effect dice, in draw order', () => {
    const { result, die } = attempt({
      circumstanceId: 'good',
      action: { effects: [effect('warm', 'ember', 'add', '1d4')] },
      script: [3, 6, 95],
    });
    assert.deepEqual(die.requested, [4, 6, 100]);
    assert.deepEqual(result.entry.rolls, [{ effectId: 'warm', total: 3 }]);
    assert.deepEqual(result.entry.circumstance.rolls, [
      { kind: 'follow', total: 6 },
      { kind: 'roll', total: 95 },
    ]);
  });

  it('refuses the whole attempt with nothing spent when a die cannot answer', () => {
    const { result } = attempt({ circumstanceId: 'good', script: [] });
    assert.deepEqual(result, {
      ok: false,
      reason: 'roll-unavailable',
      detail: { entryId: 'good' },
    });
    const broken = attempt({
      edit: (inputs) => {
        inputs.stepTerms.circumstances.roll = '@counter.ghost';
      },
    });
    assert.deepEqual(broken.result, {
      ok: false,
      reason: 'expression-invalid',
      detail: { entryId: 'circumstanceRoll', expressionReason: 'unresolved-path' },
    });
  });
});

describe('what keeps the circumstance', () => {
  const kept = (options) => {
    const { result, die } = attempt(options);
    assert.equal(result.ok, true);
    assert.deepEqual(die.requested, [], 'no circumstance die is drawn');
    return result;
  };

  it('a free action keeps it and draws nothing', () => {
    const result = kept({ edit: followAlways, action: { usesSession: false } });
    assert.deepEqual(result.entry.circumstance, {
      id: 'normal',
      checkBonus: 0,
      rolls: [],
      nextId: null,
    });
    assert.equal(result.next.circumstanceId, 'normal');
  });

  it('an attempt that ends the step keeps it', () => {
    const result = kept({
      edit: followAlways,
      stepConfig: step({ success: [atLeast('heat', 0)] }),
    });
    assert.equal(result.terminal.kind, 'success');
    assert.equal(result.entry.circumstance.nextId, null);
    assert.equal(result.next.circumstanceId, 'normal');
  });

  it('a resting step refuses before anything is advanced', () => {
    const { result } = attempt({
      edit: (inputs) => {
        followAlways(inputs);
        inputs.state.terminal = { kind: 'success', attempt: 1, resultGroupId: null };
        inputs.state.rest = { readyAt: 10 };
      },
    });
    assert.equal(result.reason, 'step-ended');
  });

  it('advance: false records no rolls and nextId null', () => {
    const result = kept({ advance: false });
    assert.deepEqual(result.entry.circumstance, {
      id: 'normal',
      checkBonus: 0,
      rolls: [],
      nextId: null,
    });
  });

  it('writes a null record while off', () => {
    const result = kept({
      edit: (inputs) => {
        inputs.stepTerms.circumstances.enabled = false;
      },
    });
    assert.equal(result.entry.circumstance, null);
    assert.equal(result.next.circumstanceId, 'normal');
  });
});

describe('the recorded check bonus', () => {
  const HIT = { success: true, outcomeId: 'hit', value: 14 };

  it('is the check summary’s applied bonus, never the library’s', () => {
    const checked = { action: { check: 'roll' }, advance: false };
    const applied = attempt({
      ...checked,
      circumstanceId: 'good',
      check: { ...HIT, circumstanceBonus: 5 },
    });
    assert.equal(applied.result.entry.circumstance.checkBonus, 5);
    const none = attempt({ ...checked, circumstanceId: 'good', check: HIT });
    assert.equal(none.result.entry.circumstance.checkBonus, 0);
  });

  it('is 0 when the action has no check', () => {
    const { result } = attempt({ circumstanceId: 'good', advance: false });
    assert.equal(result.entry.circumstance.checkBonus, 0);
  });
});

describe('the circumstance a step starts in', () => {
  const listed = (list) => step(list ? { circumstances: list } : {});
  const recipe = (secondList, firstList) => ({
    iterative: { counters: [{ counterId: 'heat', start: 1 }] },
    steps: [
      { iterative: listed(firstList), resultGroups: [] },
      { iterative: listed(secondList), resultGroups: [] },
    ],
  });
  const run = ({ previousId = 'poor', secondList, firstList, enabled = true } = {}) => ({
    termsSnapshot: {
      recipe: recipe(secondList, firstList),
      iterative: {
        version: library().version,
        counters: [{ id: 'heat', label: 'Heat', limit: 'none' }],
        actions: [],
        circumstances: { ...table(), enabled },
      },
    },
    steps: [{ iterative: state({ values: { heat: 4 }, circumstanceId: previousId }) }, {}],
  });
  const noDie = () => {
    throw new Error('a step start draws no circumstance die');
  };
  const started = (stepIndex, options = {}) =>
    prepareIterativeStepStart({ run: run(options), stepIndex, actor: null, rollDie: noDie }).state
      .circumstanceId;

  it('starts step 1 in the start circumstance, drawing nothing', () => {
    assert.equal(started(0), 'normal');
  });

  it('starts step 1 in the start circumstance whatever its list leaves out', () => {
    assert.equal(started(0, { firstList: { mode: 'only', circumstanceIds: [] } }), 'normal');
    assert.equal(started(0, { firstList: { mode: 'only', circumstanceIds: ['good'] } }), 'normal');
  });

  it('lets step 1’s advance land on the start circumstance its list leaves out', () => {
    const goodOnly = step({ ...OPEN, circumstances: { mode: 'only', circumstanceIds: ['good'] } });
    const record = advanced({
      circumstanceId: 'good',
      stepIndex: 0,
      stepConfig: goodOnly,
      script: [30],
    });
    assert.deepEqual(record.rolls, [{ kind: 'roll', total: 30 }]);
    assert.equal(record.nextId, 'normal');
  });

  it('carries the previous step’s circumstance to a step that allows it', () => {
    assert.equal(started(1), 'poor');
    assert.equal(
      started(1, { secondList: { mode: 'only', circumstanceIds: ['poor', 'normal'] } }),
      'poor'
    );
  });

  it('falls back to the first allowed circumstance in list order', () => {
    const secondList = { mode: 'only', circumstanceIds: ['poor', 'good'] };
    assert.equal(started(1, { previousId: 'normal', secondList }), 'good');
    assert.equal(started(1, { secondList: { mode: 'only', circumstanceIds: [] } }), null);
  });

  it('is null while off', () => {
    assert.equal(started(0, { enabled: false }), null);
    assert.equal(started(1, { enabled: false }), null);
  });
});

describe('the Preview cards on a 1d100 circumstance table', () => {
  const cardsFor = (circumstances) => {
    const lib = library({
      stepIndex: 0,
      step: OPEN,
      actions: [action({ effects: [effect('warm', 'heat', 'add', '2')] })],
      ...(circumstances && { circumstances }),
    });
    return previewCards({
      state: state({ circumstanceId: circumstances ? 'normal' : null }),
      stepTerms: lib,
      actor: null,
      labels: { counter: (id) => id, action: (id) => id },
      counterLabels: new Map(),
      plan: null,
      names: new Map(),
      localize: (key, data) => `${key}${data ? JSON.stringify(data) : ''}`,
    }).cards.map((card) => card.effect);
  };

  it('read the counter deltas, as an off system’s cards do', () => {
    const on = cardsFor(table());
    assert.deepEqual(on, cardsFor(null));
    assert.match(on[0].line, /Chip\.Add/u);
  });
});

describe('circumstance rules in the resolver', () => {
  const GOOD = { source: 'circumstance', op: 'in', circumstanceIds: ['good'] };
  const NOT_GOOD = { ...GOOD, op: 'notIn' };

  it('gate availability on the circumstance the state is in', () => {
    const gated = { action: { availability: { combine: 'all', rules: [GOOD] } }, advance: false };
    assert.equal(
      attempt({ ...gated, circumstanceId: 'normal' }).result.reason,
      'action-unavailable'
    );
    assert.equal(attempt({ ...gated, circumstanceId: 'good' }).result.ok, true);
  });

  it('end the step and route on the circumstance the session was worked in', () => {
    const stepConfig = step({ success: [GOOD], failure: [] });
    const ended = attempt({ circumstanceId: 'good', stepConfig, advance: false }).result;
    assert.equal(ended.terminal.kind, 'success');
    const open = attempt({
      circumstanceId: 'normal',
      stepConfig: step({ success: [NOT_GOOD, atLeast('heat', 99)] }),
      advance: false,
    });
    assert.equal(open.result.terminal, null);
  });

  it('read @circumstance as 1 in it and 0 out of it in an effect amount', () => {
    const warm = { effects: [effect('warm', 'heat', 'add', '@circumstance.good * 3')] };
    const changed = (circumstanceId) =>
      attempt({ circumstanceId, action: warm, advance: false }).result.entry.changed;
    assert.deepEqual(changed('good'), [{ counterId: 'heat', delta: 3 }]);
    assert.deepEqual(changed('normal'), []);
  });

  it('read @circumstance in a cost amount when pricing it', () => {
    const fuelled = { costs: [cost('burn', 'ember', '@circumstance.good')] };
    const paid = (circumstanceId) =>
      attempt({ circumstanceId, action: fuelled, advance: false }).result.entry.paid;
    assert.deepEqual(paid('good'), [{ counterId: 'ember', delta: -1 }]);
    assert.deepEqual(paid('normal'), []);
  });
});
