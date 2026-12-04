/**
 * The iterative smoke's result-macro probe (issue 3020), pure parts: the fixture recipe ends the
 * step on one stoke at Heat 10, the judges fail on each wrong read, and the forged rewrite links
 * the foreign macro on the first result alone.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ITERATIVE_MACRO_SMOKE_RECIPE,
  ITERATIVE_SMOKE_FORGE_LIBRARY,
} from '../scripts/foundry-smoke/fixtures/iterativeLibrary.mjs';
import {
  FOREIGN_MACRO_COMMAND,
  LINKED_MACRO_COMMAND,
  MACRO_FLAGS,
  archivedHeat,
  judgeLinkedCraft,
  judgeNoFlags,
  judgeSkipWarning,
  proveResultMacros,
  withLinkedResult,
} from '../scripts/foundry-smoke/scenarios/phase-e-iterative-macros.mjs';
import { buildAttemptLibrary } from '../src/systems/iterative/attemptLibrary.js';
import { createIterativeStepState } from '../src/systems/iterative/iterativeStepState.js';
import { resolveAttempt } from '../src/systems/iterative/resolveAttempt.js';
import { normalizeIterativeLibrary } from '../src/systems/normalize/iterativeLibrary.js';

import { createSmokeWorld, createStubPage } from './helpers/smokeForgeWorld.js';

const good = () => ({
  found: true,
  archivedHeat: 10,
  flags: { [MACRO_FLAGS.heat]: 10, [MACRO_FLAGS.end]: 'success', [MACRO_FLAGS.gm]: true },
});

test('the recipe starts Heat at 9 and one stoke meets the goal at 10', () => {
  const library = normalizeIterativeLibrary(structuredClone(ITERATIVE_SMOKE_FORGE_LIBRARY));
  const built = buildAttemptLibrary(library, { iterative: ITERATIVE_MACRO_SMOKE_RECIPE });
  const state = createIterativeStepState({
    counters: ITERATIVE_MACRO_SMOKE_RECIPE.counters.map((entry) => ({
      counterId: entry.counterId,
      value: entry.start,
    })),
    startedWith: [],
  });
  const action = built.actions.find((entry) => entry.id === 'stoke');
  const resolved = resolveAttempt({ state, action, library: built, rollData: {}, check: null });
  assert.equal(resolved.ok, true, JSON.stringify(resolved));
  const heat = resolved.next.counters.find((entry) => entry.counterId === 'heat');
  assert.equal(heat.value, 10);
  const [rule] = ITERATIVE_MACRO_SMOKE_RECIPE.step.success;
  assert.deepEqual([rule.counterId, rule.op, rule.value], ['heat', '>=', 10]);
});

test('the linked macro writes the three flags and the foreign one only its own', () => {
  for (const key of [MACRO_FLAGS.heat, MACRO_FLAGS.end, MACRO_FLAGS.gm]) {
    assert.ok(LINKED_MACRO_COMMAND.includes(`flags.world.${key}`), key);
  }
  assert.ok(FOREIGN_MACRO_COMMAND.includes(`flags.world.${MACRO_FLAGS.forged}`));
  assert.ok(!FOREIGN_MACRO_COMMAND.includes(MACRO_FLAGS.heat));
});

test('the linked judge accepts the archived Heat and fails each wrong read', () => {
  judgeLinkedCraft(good());
  const flagged = (flags, extra = {}) => ({
    ...good(),
    ...extra,
    flags: { ...good().flags, ...flags },
  });
  assert.throws(() => judgeLinkedCraft(flagged({ [MACRO_FLAGS.heat]: 999 })));
  assert.throws(() =>
    judgeLinkedCraft(flagged({ [MACRO_FLAGS.heat]: 999 }, { archivedHeat: 999 }))
  );
  assert.throws(() => judgeLinkedCraft(flagged({ [MACRO_FLAGS.heat]: 9 })));
  assert.throws(() => judgeLinkedCraft(flagged({ [MACRO_FLAGS.heat]: 9 }, { archivedHeat: 9 })));
  assert.throws(() => judgeLinkedCraft(flagged({ [MACRO_FLAGS.end]: 'failure' })));
  assert.throws(() => judgeLinkedCraft(flagged({ [MACRO_FLAGS.gm]: false })));
  assert.throws(() => judgeLinkedCraft({ ...good(), found: false }));
  assert.throws(() => judgeLinkedCraft({ ...good(), archivedHeat: null }));
});

test('the absence judge fails on any macro flag and on a missing Item', () => {
  judgeNoFlags('off', { found: true, flags: {} });
  for (const key of Object.values(MACRO_FLAGS)) {
    assert.throws(() => judgeNoFlags('off', { found: true, flags: { [key]: 1 } }), /off read/);
  }
  assert.throws(() => judgeNoFlags('off', { found: false, flags: {} }));
});

test('the warning judge wants a warning-level skipped-macro line', () => {
  const line =
    '[warning] Fabricate | Recipe "x": the macro on result "y" is not linked by the live world data, so it was skipped (Macro.z)';
  judgeSkipWarning(['[log] noise', line]);
  const checkSkip =
    '[warning] Fabricate | Recipe "x": the macro on the crafting check is not linked by the live world data, so it was skipped (Macro.z)';
  assert.throws(() => judgeSkipWarning([checkSkip]), 'the crafting check’s skip is not enough');
  assert.throws(() => judgeSkipWarning(['[log] noise']));
  assert.throws(() => judgeSkipWarning([line.replace('[warning]', '[log]')]));
});

test('the archived Heat reads the first step’s counters', () => {
  const run = { steps: [{ iterative: { counters: [{ counterId: 'heat', value: 10 }] } }] };
  assert.equal(archivedHeat(run), 10);
  assert.equal(archivedHeat({ steps: [] }), null);
});

test('the forged rewrite links the first result only and leaves the original whole', () => {
  const groups = [{ results: [{ componentId: 'a' }, { componentId: 'b' }] }, { results: [] }];
  const forged = withLinkedResult(groups, 'Macro.foreign');
  assert.equal(forged[0].results[0].propertyMacroUuid, 'Macro.foreign');
  assert.equal(forged[0].results[1].propertyMacroUuid, undefined);
  assert.equal(groups[0].results[0].propertyMacroUuid, undefined);
});

/** The probe on a fake world whose second Macro create throws, so the body fails early. */
async function macroProbeFailing({ deleteThrows = false } = {}) {
  const world = createSmokeWorld();
  const csm = world.globals.game.fabricate.getCraftingSystemManager();
  const { id: systemId } = await csm.createSystem({ name: 'Smoke Iterative Forge' });
  const before = structuredClone(world.systems.get(systemId));
  assert.equal(before.features.propertyMacros, false);
  world.failAt('Macro.create', 2);
  if (deleteThrows) world.failAt('Macro.deleteDocuments', 1);
  const cleanup = { crafterId: 'crafter' };
  const ctx = { page: createStubPage(world), shared: { cleanup }, consoleLog: [] };
  const failure = await proveResultMacros(ctx, { clientPage: ctx.page }, { systemId }, () => {
    throw new Error('no take is reached');
  }).catch((error) => error);
  return { world, systemId, before, cleanup, failure };
}

test('a failing macro body deletes its macros before the feature is restored', async () => {
  const { world, systemId, before, cleanup, failure } = await macroProbeFailing();
  assert.equal(failure.message, 'Macro.create #2 failed');
  assert.deepEqual(world.systems.get(systemId).features, before.features);
  assert.equal(world.macros.size, 0);
  const ops = world.worldOps().map((entry) => entry.op);
  assert.ok(ops.lastIndexOf('Macro.deleteDocuments') < ops.lastIndexOf('csm.updateSystem'));
  assert.equal(ops.at(-1), 'csm.updateSystem');
  assert.equal(cleanup.recipeIds.length, 1, 'the seed registered its recipe');
});

test('a macro delete that throws still restores the feature, beside the body failure', async () => {
  const { world, systemId, before, failure } = await macroProbeFailing({ deleteThrows: true });
  assert.ok(failure instanceof AggregateError);
  assert.deepEqual(
    failure.errors.map((error) => error.message),
    ['Macro.create #2 failed', 'Macro.deleteDocuments #1 failed']
  );
  assert.deepEqual(world.systems.get(systemId).features, before.features);
});
