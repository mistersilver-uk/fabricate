/**
 * The recipe editor Preview and the iterative runtime agree on a start refusal, how a step ends
 * and a default material pick: the Preview calls the runtime's rules instead of restating them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAttemptLibrary } from '../src/systems/iterative/attemptLibrary.js';
import { chooseMaterialOptions } from '../src/systems/iterative/attemptMaterials.js';
import {
  iterativeStartBlocker,
  iterativeStartRefusal,
} from '../src/systems/iterative/iterativeCraftGate.js';
import { stepOf } from '../src/systems/iterative/preflightAttempt.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { materialJudge } from '../src/ui/presenters/iterative/iterativeMaterialStock.js';
import {
  createDryRun,
  dryRunReadyState,
  dryRunRequirements,
  dryRunStartBlocker,
  dryRunStartRefusal,
  dryRunTerms,
  firstOptionPicks,
  nextDryRunStep,
  startDryRunStep,
  takeDryRunAction,
  treatDryRunRequirement,
  withDryRunGate,
} from '../src/ui/svelte/apps/manager/recipe/iterative/preview/iterativeDryRun.js';

import { atLeast } from './helpers/iterativeAttemptFixtures.js';
import { forgeLibrary, forgeRecipe, ROUTED_CHECK } from './helpers/iterativeCommandWorld.js';

const GUILD = Object.freeze({
  id: 'guild',
  name: 'Guild crafter',
  path: 'actor.rank',
  op: 'gte',
  value: 1,
});
const STEADY = Object.freeze({
  id: 'steady',
  name: 'Steady hand',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 4,
});
const EASY = Object.freeze({
  id: 'easy',
  name: 'Easy going',
  path: 'abilities.str.mod',
  op: 'gte',
  value: 1,
});
const UNION = Object.freeze([GUILD, STEADY]);
const UNION3 = Object.freeze([GUILD, EASY, STEADY]);
const IDRIN = Object.freeze({
  id: 'idrin',
  name: 'Idrin',
  getRollData: () => ({ abilities: { str: { mod: 3 } } }),
});

const forgeSystem = (library = forgeLibrary()) => ({
  id: 'forge',
  resolutionMode: 'iterative',
  features: { multiStepRecipes: true },
  craftingCheck: { routed: structuredClone(ROUTED_CHECK), consumption: {} },
  iterative: library,
});

/** A one-step forge draft, edited by `edit` before it is read. */
function draftOf(edit = () => {}) {
  const json = forgeRecipe({ steps: 1 }).toJSON();
  edit(json);
  return json;
}

function dryRunOf(draft, { system = forgeSystem(), actor = IDRIN, gate = null } = {}) {
  const terms = dryRunTerms(draft, system);
  return createDryRun({ terms, actor, seed: 7, Twister: null, gate });
}

const requiring = (ids) => draftOf((json) => (json.iterative.prerequisiteIds = ids));
const unready = () => draftOf((json) => (json.iterative.step.success = []));

/** What the runtime refuses for `draft`, with the union the Preview carries as its own. */
const runtimeRefusal = (system, draft, actor, prerequisites) =>
  iterativeStartRefusal(system, draft, actor, {
    prerequisites,
    references: { characterPrerequisites: prerequisites },
  });

describe('the start refusal', () => {
  const system = forgeSystem();

  it('deep-equals the runtime refusal for a readiness blocker', () => {
    const draft = unready();
    const dry = dryRunOf(draft, { gate: { system, recipe: draft, prerequisites: UNION } });
    const refusal = dryRunStartRefusal(dry);
    assert.equal(refusal.reason, 'iterative-not-ready');
    assert.deepEqual(refusal, runtimeRefusal(system, draft, IDRIN, UNION));
  });

  it('deep-equals the runtime refusal for an unmet prerequisite, until each id is treated', () => {
    const draft = requiring(['guild', 'steady']);
    const dry = dryRunOf(draft, { gate: { system, recipe: draft, prerequisites: UNION } });
    const refusal = dryRunStartRefusal(dry);
    assert.equal(refusal.reason, 'recipe-prerequisite-unmet');
    assert.deepEqual(refusal, runtimeRefusal(system, draft, IDRIN, UNION));
    const partly = treatDryRunRequirement(dry, 'guild', true);
    assert.deepEqual(dryRunStartRefusal(partly).detail.prerequisiteIds, ['steady']);
    const treated = treatDryRunRequirement(partly, 'steady', true);
    assert.equal(dryRunStartRefusal(treated), null);
  });

  it('reads an id only the passed union holds as a blocker without it, none with it', () => {
    const draft = requiring(['guild']);
    const unknown = iterativeStartBlocker(system, draft, { characterPrerequisites: [STEADY] });
    assert.equal(unknown.code, 'iterativeUnknownPrerequisite');
    assert.equal(iterativeStartBlocker(system, draft, { characterPrerequisites: UNION }), null);
    const dry = dryRunOf(draft);
    const refusal = dryRunStartRefusal(
      withDryRunGate(dry, { system, recipe: draft, prerequisites: UNION })
    );
    assert.equal(refusal.reason, 'recipe-prerequisite-unmet', 'the union is read, not the system');
    const lacking = dryRunStartRefusal(
      withDryRunGate(dry, { system, recipe: draft, prerequisites: [STEADY] })
    );
    assert.equal(lacking.reason, 'iterative-not-ready');
  });

  it('refuses at startDryRunStep as the gate does, before the step starts (D1)', () => {
    const draft = unready();
    const dry = dryRunOf(draft, { gate: { system, recipe: draft, prerequisites: UNION } });
    const refused = startDryRunStep(dry);
    assert.equal(refused.phase, 'ready');
    assert.deepEqual(refused.last.refusal, runtimeRefusal(system, draft, IDRIN, UNION));
    assert.deepEqual(Object.keys(refused.last.refusal.detail), ['code', 'message']);
  });

  it('judges no prerequisite without a union, but still judges readiness under a system (D4)', () => {
    const unmet = requiring(['guild']);
    const dry = dryRunOf(unmet);
    assert.equal(dryRunStartRefusal(withDryRunGate(dry, { system, recipe: unmet })), null);
    assert.equal(dryRunStartRefusal(withDryRunGate(dry, {})), null, 'no system judges nothing');
    assert.equal(dryRunStartRefusal(dry), null, 'no gate judges nothing');
    const draft = unready();
    const refusal = dryRunStartRefusal(withDryRunGate(dryRunOf(draft), { system, recipe: draft }));
    assert.equal(refusal.reason, 'iterative-not-ready');
    const bare = dryRunStartRefusal(
      withDryRunGate(dryRunOf(draft), { system, recipe: draft, prerequisites: null })
    );
    assert.deepEqual(bare, refusal);
  });

  it('judges prerequisites on step 1 only, and readiness on every step (D5)', () => {
    const draft = requiring(['guild']);
    const later = {
      ...dryRunOf(draft, { gate: { system, recipe: draft, prerequisites: UNION } }),
      stepIndex: 1,
    };
    assert.equal(dryRunStartRefusal(later), null);
    const blocked = unready();
    const refused = dryRunStartRefusal({
      ...dryRunOf(blocked, { gate: { system, recipe: blocked, prerequisites: UNION } }),
      stepIndex: 1,
    });
    assert.equal(refused.reason, 'iterative-not-ready');
  });

  it('gives the full readiness issue behind a not-ready refusal, and null behind a prerequisite one', () => {
    const blocked = unready();
    const gate = (recipe) => ({ system, recipe, prerequisites: UNION });
    const issue = dryRunStartBlocker(dryRunOf(blocked, { gate: gate(blocked) }));
    assert.deepEqual(
      issue,
      iterativeStartBlocker(system, blocked, { characterPrerequisites: UNION })
    );
    assert.equal(issue.severity, 'critical');
    assert.equal(issue.code, 'iterativeNoSuccessRule');
    const requiringGuild = requiring(['guild']);
    const behind = dryRunOf(requiringGuild, { gate: gate(requiringGuild) });
    assert.equal(dryRunStartBlocker(behind), null);
  });

  it('throws for a prerequisite union with no system, never passing silently', () => {
    const dry = dryRunOf(requiring(['guild']));
    const gated = withDryRunGate(dry, { prerequisites: UNION });
    assert.doesNotThrow(() => withDryRunGate(dry, { prerequisites: UNION }));
    assert.throws(() => dryRunStartRefusal(gated), TypeError);
    assert.throws(() => dryRunStartBlocker(gated), TypeError);
    assert.throws(() => startDryRunStep(gated), TypeError);
  });

  it('falls back to the terms’ recipe when the gate holds none, for all three readers', () => {
    const draft = unready();
    const held = dryRunOf(draft, { gate: { system, recipe: null, prerequisites: UNION } });
    assert.equal(dryRunStartRefusal(held).reason, 'iterative-not-ready');
    assert.equal(dryRunStartBlocker(held).code, 'iterativeNoSuccessRule');
    assert.equal(startDryRunStep(held).last.refusal.reason, 'iterative-not-ready');
  });
});

describe('the Setup card and the start gate (a)', () => {
  const system = forgeSystem();
  const draft = requiring(['guild', 'easy', 'steady']);
  const gated = dryRunOf(draft, { gate: { system, recipe: draft, prerequisites: UNION3 } });
  const unmetRows = (dry) =>
    dryRunRequirements(dry)
      .filter((row) => !row.met && !row.treated)
      .map((row) => row.id);

  it('lists the unmet ids the refusal names, in the same order, on step 1', () => {
    const ids = dryRunStartRefusal(gated).detail.prerequisiteIds;
    assert.deepEqual(ids, ['guild', 'steady']);
    assert.deepEqual(unmetRows(gated), ids);
    assert.equal(dryRunRequirements(gated).length, 3, 'the met row shows too');
  });

  it('keeps every row after a treat or on step 2 while the refusal drops them', () => {
    const treated = treatDryRunRequirement(gated, 'guild', true);
    assert.deepEqual(unmetRows(treated), dryRunStartRefusal(treated).detail.prerequisiteIds);
    assert.equal(dryRunRequirements(treated).length, 3);
    const later = { ...gated, stepIndex: 1 };
    assert.equal(dryRunStartRefusal(later), null);
    assert.deepEqual(
      dryRunRequirements(later).map((row) => row.id),
      ['guild', 'easy', 'steady']
    );
  });
});

describe('the ready state', () => {
  const termsOf = () => {
    const json = forgeRecipe({ steps: 2 }).toJSON();
    json.iterative.counters = [
      { counterId: 'heat', start: 0, visible: true },
      { counterId: 'fuel', startFormula: '1d4', visible: true },
    ];
    return dryRunTerms(json, forgeSystem());
  };
  const readOf = (dry) => dryRunReadyState(dry).counters.map((row) => [row.counterId, row.value]);

  it('reads only the plain starts on step 1', () => {
    const dry = createDryRun({ terms: termsOf(), actor: IDRIN, seed: 7, Twister: null });
    assert.deepEqual(readOf(dry), [['heat', 0]]);
    assert.equal(dryRunReadyState(dry).sessionCount, 0);
    assert.deepEqual(dryRunReadyState(dry).log, []);
  });

  it('carries the counters of the step before on step 2', () => {
    const dry = createDryRun({ terms: termsOf(), actor: IDRIN, seed: 7, Twister: null });
    const counters = [
      { counterId: 'heat', value: 3 },
      { counterId: 'fuel', value: 7 },
    ];
    const later = { ...dry, stepIndex: 1, steps: [{ iterative: { counters } }] };
    assert.deepEqual(readOf(later), [
      ['heat', 3],
      ['fuel', 7],
    ]);
  });
});

describe('the step end', () => {
  /** Presses `ids` in order, keeping each outcome the resolver gave. */
  function pressed(draft, ids, system = forgeSystem()) {
    const outcomes = [];
    const resolve = (input) => {
      const outcome = resolveAttempt(input);
      outcomes.push(outcome);
      return outcome;
    };
    let dry = startDryRunStep(dryRunOf(draft, { system }));
    for (const id of ids) {
      if (dry.phase === 'running') dry = takeDryRunAction(dry, id, null, { resolve });
    }
    return { dry, outcomes };
  }

  const stepOfDry = (dry) =>
    stepOf(buildAttemptLibrary(dry.terms.iterative, dry.terms.recipe, dry.stepIndex));
  const FUEL_OUT = { source: 'counter', counterId: 'fuel', op: '<=', value: 0 };
  const EXHAUSTED = ['heave', 'stoke'];

  it('ends in the runtime’s kind with its rules, for a failure', () => {
    const { dry, outcomes } = pressed(draftOf(), EXHAUSTED);
    assert.equal(dry.ended.kind, 'failure');
    assert.equal(dry.ended.kind, outcomes.at(-1).terminal.kind);
    assert.deepEqual(dry.ended.rules, outcomes.at(-1).terminal.rules);
    assert.deepEqual(dry.ended.rules, [FUEL_OUT]);
  });

  it('ends in the runtime’s kind with every success rule, for a success', () => {
    const { dry, outcomes } = pressed(draftOf(), ['stoke', 'stoke', 'stoke', 'stoke']);
    assert.equal(dry.ended.kind, 'success');
    assert.equal(dry.ended.kind, outcomes.at(-1).terminal.kind);
    const step = stepOfDry(dry);
    assert.deepEqual(dry.ended.rules, outcomes.at(-1).terminal.rules);
    assert.deepEqual(dry.ended.rules, step.success);
  });

  it('takes success when success and failure both hold', () => {
    const draft = draftOf((json) => {
      json.iterative.step.failure = [atLeast('heat', 4)];
    });
    const { dry, outcomes } = pressed(draft, ['stoke', 'stoke', 'stoke', 'stoke']);
    assert.equal(outcomes.at(-1).terminal.kind, 'success');
    assert.equal(dry.ended.kind, 'success');
  });

  it('names only the first of several failure rules that hold', () => {
    const draft = draftOf((json) => {
      json.iterative.step.failure = [atLeast('heat', 1), FUEL_OUT];
    });
    const { dry, outcomes } = pressed(draft, EXHAUSTED);
    assert.equal(outcomes.at(-1).terminal.kind, 'failure');
    assert.deepEqual(dry.ended.rules, [atLeast('heat', 1)]);
    assert.deepEqual(dry.ended.rules, outcomes.at(-1).terminal.rules);
  });

  it('copies the rules: not the terms’ own, and a mutation leaves the terms intact', () => {
    const { dry } = pressed(draftOf(), EXHAUSTED);
    const [rule] = dry.ended.rules;
    const own = stepOfDry(dry).failure[0];
    assert.notEqual(rule, own);
    const before = structuredClone(own);
    rule.value = 99;
    assert.deepEqual(stepOfDry(dry).failure[0], before);
  });

  const MOLTEN_RULE = { source: 'status', op: 'in', statusIds: ['molten'] };

  /** Presses `stoke` with molten at `remaining: 1`, so the countdown removes it after the end. */
  function stokedMolten(failure, success = [atLeast('heat', 99)], extra = () => {}) {
    const library = forgeLibrary();
    library.statuses = [{ id: 'molten', label: 'Molten', maxStacks: 1 }];
    extra(library);
    const draft = draftOf((json) => {
      json.iterative.step.success = success;
      json.iterative.step.failure = failure;
    });
    const started = startDryRunStep(dryRunOf(draft, { system: forgeSystem(library) }));
    const statuses = [{ statusId: 'molten', remaining: 1, stacks: 1 }];
    const held = { ...started, state: { ...started.state, statuses } };
    let outcome = null;
    const resolve = (input) => (outcome = resolveAttempt(input));
    const dry = takeDryRunAction(held, 'stoke', null, { resolve });
    return { dry, outcome };
  }

  it('names the rule the runtime judged when its status runs out in the same session', () => {
    const { dry, outcome } = stokedMolten([MOLTEN_RULE]);
    assert.equal(outcome.terminal.kind, 'failure', 'the runtime ends it before the countdown');
    assert.deepEqual(outcome.terminal.rules, [MOLTEN_RULE]);
    assert.equal(dry.ended.kind, 'failure');
    assert.deepEqual(dry.ended.rules, [MOLTEN_RULE]);
    assert.equal(Object.hasOwn(outcome.next.terminal, 'rules'), false);
    assert.equal(Object.hasOwn(dry.state.terminal, 'rules'), false);
  });

  it('names the earlier rule the runtime judged, not a later one that holds after', () => {
    const { dry, outcome } = stokedMolten([MOLTEN_RULE, atLeast('heat', 1)]);
    const heat = outcome.next.counters.find((row) => row.counterId === 'heat').value;
    assert.ok(heat >= 1, 'the premise: the later rule holds on the next state');
    assert.deepEqual(outcome.terminal.rules, [MOLTEN_RULE]);
    assert.deepEqual(dry.ended.rules, [MOLTEN_RULE]);
  });

  it('names the rule an every-session effect and the reclamp bring about', () => {
    const surge = atLeast('heat', 10);
    const library = forgeLibrary();
    library.everySession = [
      {
        id: 'surge',
        when: { combine: 'all' },
        target: { kind: 'counter', counterId: 'heat' },
        op: 'add',
        amount: '10',
      },
    ];
    const draft = draftOf((json) => {
      json.iterative.step.success = [atLeast('heat', 99)];
      json.iterative.step.failure = [surge];
    });
    const { dry, outcomes } = pressed(draft, ['stoke'], forgeSystem(library));
    assert.equal(dry.ended.kind, 'failure');
    assert.deepEqual(outcomes.at(-1).terminal.rules, [surge]);
    assert.deepEqual(dry.ended.rules, outcomes.at(-1).terminal.rules);
  });

  it('names every success rule when several hold', () => {
    const success = [atLeast('heat', 2), atLeast('fuel', 0)];
    const draft = draftOf((json) => (json.iterative.step.success = success));
    const { dry, outcomes } = pressed(draft, ['stoke', 'stoke']);
    assert.equal(outcomes.at(-1).terminal.kind, 'success');
    assert.deepEqual(outcomes.at(-1).terminal.rules, success);
    assert.deepEqual(dry.ended.rules, success);
  });

  it('names the rules of step 2 once step 1 has succeeded', () => {
    const lit = atLeast('fuel', 0);
    const json = forgeRecipe({ steps: 2 }).toJSON();
    json.steps[1].iterative.success = [atLeast('heat', 99)];
    json.steps[1].iterative.failure = [lit];
    let dry = startDryRunStep(dryRunOf(json));
    for (let press = 0; press < 8 && dry.phase === 'running'; press += 1) {
      dry = takeDryRunAction(dry, 'stoke');
    }
    assert.equal(dry.ended.kind, 'success');
    dry = startDryRunStep(nextDryRunStep(dry));
    assert.equal(dry.stepIndex, 1);
    dry = takeDryRunAction(dry, 'stoke');
    assert.equal(dry.ended.kind, 'failure');
    assert.deepEqual(dry.ended.rules, [lit]);
  });

  it('ends nothing while no rule holds', () => {
    const { dry } = pressed(draftOf(), ['stoke']);
    assert.equal(dry.ended, null);
    assert.equal(dry.phase, 'running');
  });
});

describe('the default material pick', () => {
  const component = (id, componentId, quantity = 1) => ({
    id,
    quantity,
    match: { type: 'component', componentId },
  });
  const coin = { id: 'coin', quantity: 1, match: { type: 'currency', unit: 'gp', amount: 5 } };
  const BASIS = {
    componentIds: new Set(['coal', 'charcoal']),
    unitIds: new Set(['gp']),
    currencyEnabled: true,
  };
  const STOCKED = { held: () => 1000, affords: () => true };
  const judge = () => materialJudge(STOCKED, BASIS);
  const idsOf = (picks) =>
    picks.map(({ material, option, index }) => [material.id, option.id, index]);
  const GONE = [component('a', 'iw-gone'), component('b', 'iw-lost')];

  /** The Preview's picks beside the runtime's, for an action every material of which is supplied. */
  function assertAgree(action) {
    const chosen = chooseMaterialOptions(action, [], judge());
    assert.equal(chosen.ok, true, 'the premise: the runtime picks');
    assert.deepEqual(idsOf(firstOptionPicks(action, BASIS)), idsOf(chosen.picks));
    return chosen.picks;
  }

  it('picks the second option when the first is unavailable', () => {
    const action = { materials: [{ id: 'fuel', options: [component('a', 'iw-gone'), coin] }] };
    const [only] = assertAgree({
      materials: [{ id: 'fuel', options: [component('a', 'iw-gone'), component('b', 'coal')] }],
    });
    assert.deepEqual([only.option.id, only.index], ['b', 1]);
    assert.equal(chooseMaterialOptions(action, [], judge()).ok, true);
  });

  it('agrees for two materials drawing the same component, and with no basis', () => {
    const action = {
      materials: [
        { id: 'fuel', options: [component('a', 'coal', 1)] },
        { id: 'more', options: [component('b', 'coal', 2), component('c', 'charcoal')] },
      ],
    };
    assertAgree(action);
    assert.deepEqual(
      idsOf(firstOptionPicks(action)),
      idsOf(
        chooseMaterialOptions(action, [], { available: () => true, cover: judge().cover }).picks
      )
    );
  });

  it('gives an all-unavailable material its first option beside a normal one', () => {
    const action = {
      materials: [
        { id: 'gone', options: GONE },
        { id: 'fuel', options: [component('a', 'iw-gone'), component('c', 'coal')] },
      ],
    };
    assert.equal(chooseMaterialOptions(action, [], judge()).ok, false, 'the runtime refuses');
    assert.deepEqual(idsOf(firstOptionPicks(action, BASIS)), [
      ['gone', 'a', 0],
      ['fuel', 'c', 1],
    ]);
    assert.deepEqual(
      idsOf(firstOptionPicks({ materials: [action.materials[1]] }, BASIS)),
      idsOf(chooseMaterialOptions({ materials: [action.materials[1]] }, [], judge()).picks)
    );
  });

  it('skips a material with no options and keeps the others', () => {
    const action = {
      materials: [
        { id: 'empty', options: [] },
        { id: 'fuel', options: [component('c', 'coal')] },
      ],
    };
    assert.deepEqual(idsOf(firstOptionPicks(action, BASIS)), [['fuel', 'c', 0]]);
    assert.deepEqual(firstOptionPicks({}), []);
  });
});
