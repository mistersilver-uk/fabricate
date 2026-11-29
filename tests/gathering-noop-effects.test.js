/**
 * No-op gathering effects (issue 3072): an effect whose seam provably writes nothing declares
 * `noop()`, answering exactly the receipt its seam would return, or `undefined` when the seam must
 * run. Each predicate is driven both ways, and the receipt is compared with the real seam's, plain
 * and opaque-blind.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

const { GatheringEngine } = await import('../src/systems/GatheringEngine.js');

const TOOL = { id: 'hammer', name: 'Hammer', enabled: true };

function contextFor({ opaqueBlind = false, task = {}, checkResult = {}, library = [] } = {}) {
  const environment = {
    id: 'env',
    __libraryTools: new Map(library.map((tool) => [tool.id, tool])),
  };
  return {
    viewer: { id: 'u1' },
    actor: { id: 'a1', uuid: 'Actor.a1' },
    system: { id: 'sys' },
    environment,
    task: { id: 'task', resolutionMode: 'routed', toolIds: [], ...task },
    outcome: { status: 'succeeded', resultGroups: [] },
    checkResult,
    plan: { createdResults: [], usedTools: [] },
    activeRun: { id: 'run-1' },
    phase: 'terminal',
    opaqueBlind,
    state: { run: null, richEvidence: null, complications: [], response: null },
  };
}

function engineWith({ toolBreakage = null, reserved = false, eventSceneTrigger = null } = {}) {
  const engine = new GatheringEngine({});
  engine.toolBreakage = toolBreakage;
  engine.eventSceneTrigger = eventSceneTrigger;
  engine.blindRunStore = {
    get: () => reserved,
    release: async () => ({ released: true }),
  };
  return engine;
}

const bothModes = [false, true];

for (const opaqueBlind of bothModes) {
  const mode = opaqueBlind ? 'opaque-blind' : 'plain';

  test(`tools: no resolved Tool is a no-op whose receipt equals the seam's (${mode})`, async () => {
    const engine = engineWith({ toolBreakage: { apply: async () => [{ id: 'x' }] } });
    const effect = engine._versionedToolsEffect(contextFor({ opaqueBlind }));

    const expected = opaqueBlind ? { count: 0 } : [];
    assert.deepEqual(effect.noop(), expected);
    assert.deepEqual(await effect.apply(), expected);
  });

  test(`tools: an unbound toolBreakage is a no-op even with a resolved Tool (${mode})`, async () => {
    const engine = engineWith({ toolBreakage: null });
    const context = contextFor({ opaqueBlind, task: { toolIds: ['hammer'] }, library: [TOOL] });
    const effect = engine._versionedToolsEffect(context);

    assert.deepEqual(effect.noop(), opaqueBlind ? { count: 0 } : []);
    assert.deepEqual(await effect.apply(), opaqueBlind ? { count: 0 } : []);
  });

  test(`tools: a resolved Tool with breakage bound must run, whatever planned holds (${mode})`, async () => {
    const engine = engineWith({ toolBreakage: { apply: async () => [{ id: 'hammer' }] } });
    const context = contextFor({ opaqueBlind, task: { toolIds: ['hammer'] }, library: [TOOL] });
    const effect = engine._versionedToolsEffect(context);

    assert.equal(effect.noop(), undefined);
    assert.deepEqual(await effect.apply(), opaqueBlind ? { count: 1 } : [{ id: 'hammer' }]);
  });

  test(`tools: on an opaque-blind run planned is empty yet a resolved Tool still runs (${mode})`, () => {
    const engine = engineWith({ toolBreakage: { apply: async () => [] } });
    const context = contextFor({ opaqueBlind, task: { toolIds: ['hammer'] }, library: [TOOL] });
    context.plan.usedTools = opaqueBlind ? [] : [{ id: 'hammer' }];
    const effect = engine._versionedToolsEffect(context);

    assert.deepEqual(effect.planned, opaqueBlind ? [] : [{ id: 'hammer' }]);
    assert.equal(effect.noop(), undefined);
  });

  test(`events: none on the check is a no-op equal to the seam's receipt (${mode})`, async () => {
    const engine = engineWith({ eventSceneTrigger: { apply: () => {} } });
    const effect = engine._versionedEventsEffect(contextFor({ opaqueBlind, checkResult: {} }));

    assert.deepEqual(effect.noop(), { applied: true, eventCount: 0 });
    assert.deepEqual(await effect.apply(), effect.noop());
  });

  test(`events: an event on the check must run (${mode})`, async () => {
    const applied = [];
    const engine = engineWith({
      eventSceneTrigger: {
        apply: (args) => {
          applied.push(args);
        },
      },
    });
    const effect = engine._versionedEventsEffect(
      contextFor({ opaqueBlind, checkResult: { events: [{ id: 'e1' }] } })
    );

    assert.equal(effect.noop(), undefined);
    assert.deepEqual(await effect.apply(), { applied: true, eventCount: 1 });
    assert.equal(applied.length, 1);
  });

  test(`complications: a non-progressive task is a no-op equal to the seam's (${mode})`, async () => {
    const engine = engineWith();
    const context = contextFor({ opaqueBlind });
    const effect = engine._versionedComplicationsEffect(context);

    assert.deepEqual(effect.noop(), opaqueBlind ? { count: 0 } : []);
    assert.deepEqual(await effect.apply(), effect.noop());
    assert.deepEqual(context.state.complications, []);
  });

  test(`complications: a progressive task must run (${mode})`, () => {
    const engine = engineWith();
    const effect = engine._versionedComplicationsEffect(
      contextFor({ opaqueBlind, task: { resolutionMode: 'progressive' } })
    );
    assert.equal(effect.noop(), undefined);
  });

  test(`reservation: no stored record is a no-op equal to the seam's receipt (${mode})`, async () => {
    const engine = engineWith({ reserved: false });
    const context = contextFor({ opaqueBlind });
    const effect = engine
      ._versionedGatheringEffects(context)
      .find((e) => e.effectId === 'reservation');

    assert.deepEqual(effect.noop(), { released: false });
    assert.deepEqual(await effect.apply(), { released: false });
  });

  test(`reservation: a stored record must run and releases it (${mode})`, async () => {
    const engine = engineWith({ reserved: true });
    const effect = engine
      ._versionedGatheringEffects(contextFor({ opaqueBlind }))
      .find((e) => e.effectId === 'reservation');

    assert.equal(effect.noop(), undefined);
    assert.deepEqual(await effect.apply(), { released: true });
  });
}

test('the economy effect declares no no-op: its receipt feeds the response', () => {
  const engine = engineWith();
  const effects = engine._versionedGatheringEffects(contextFor());
  assert.equal(effects.find((effect) => effect.effectId === 'economy').noop, undefined);
  assert.equal(effects.find((effect) => effect.effectId === 'presentation').noop, undefined);
});
