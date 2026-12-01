/**
 * A crafting system's Starting Counter Rules name a component (`import-export` Copy-mode
 * rebinding, `destructive-changes-and-migrations` Delete Component): copy mode remaps the id, the
 * import report names an absent one, and deleting the component removes its rules in the same
 * write, which invalidates resolution configuration.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryStubs } from './helpers/worldScopeCorpus.js';

installFoundryStubs();
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { REFERENCE_KINDS, resolveImportReferences } =
  await import('../src/systems/importReferenceResolver.js');
const { pruneComponentRules, reportIterativeComponentRuleReferences } =
  await import('../src/systems/iterativeComponentRuleReferences.js');
const { keyedRemapper, rewriteSystemReferences } =
  await import('../src/systems/worldScopeReferenceRewrite.js');
const { deleteComponentSet } = await import('../src/systems/manager/deleteCascades.js');
const { ESSENCE_FACTS } = await import('../src/systems/manager/collaborators.js');
const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

const rule = (id) => ({ id, counterId: 'ore', op: 'add', amount: '1', per: 'unit' });

/** A system whose counter and rule ids read `ore`, with rules for `ore` and `coal`. */
function system({ version = ITERATIVE_LIBRARY_VERSION, componentIds = ['ore', 'coal'] } = {}) {
  return {
    id: 'sys',
    name: 'Forge',
    resolutionMode: 'iterative',
    components: componentIds.map((id) => ({ id, name: `Name ${id}` })),
    essenceDefinitions: [],
    iterative: {
      version,
      counters: [{ id: 'ore', label: 'Ore', limit: 'none' }],
      actions: [],
      componentRules: [
        { componentId: 'ore', rules: [rule('ore')] },
        { componentId: 'coal', rules: [rule('coal')] },
      ],
    },
  };
}
const ruledIds = (sys) => (sys.iterative.componentRules ?? []).map((entry) => entry.componentId);

describe('the copy-mode remap', () => {
  it('moves each componentId and no counter or rule id that reads the same', () => {
    const sys = system();
    rewriteSystemReferences(sys, { remapComponent: keyedRemapper({ ore: 'ingot' }) });
    assert.deepEqual(ruledIds(sys), ['ingot', 'coal']);
    assert.equal(sys.iterative.componentRules[0].rules[0].id, 'ore', 'a rule id is not remapped');
    assert.equal(sys.iterative.counters[0].id, 'ore', 'a counter id is not remapped');
  });

  it('leaves a library newer than this build verbatim', () => {
    const sys = system({ version: ITERATIVE_LIBRARY_VERSION + 1 });
    const before = structuredClone(sys.iterative);
    rewriteSystemReferences(sys, { remapComponent: keyedRemapper({ ore: 'ingot' }) });
    assert.deepEqual(sys.iterative, before);
  });

  it('copy mode moves the rules to their component’s new id', () => {
    const copy = prepareForImport(
      { schemaVersion: 6, system: system(), recipes: [] },
      'copy',
      emptyCopyOptions()
    );
    const idOf = (name) => copy.system.components.find((entry) => entry.name === name).id;
    assert.ok(!['ore', 'coal'].includes(idOf('Name ore')), 'the premise: copy mode re-keyed it');
    assert.deepEqual(ruledIds(copy.system), [idOf('Name ore'), idOf('Name coal')]);
  });
});

describe('the import report', () => {
  it('reports the rules of a component the payload lacks as a component link', async () => {
    const { unresolvedReferences } = await resolveImportReferences({
      system: system({ componentIds: ['ore'] }),
      recipes: [],
    });
    const reported = unresolvedReferences.filter((entry) => entry.referenceValue === 'coal');
    assert.deepEqual(reported, [
      {
        kind: REFERENCE_KINDS.COMPONENT_LINK,
        ownerType: 'component',
        ownerId: 'coal',
        ownerName: '',
        referenceValue: 'coal',
        disposition: 'reported',
      },
    ]);
  });

  it('reports nothing for a held component or a newer library', () => {
    const pushed = [];
    const push = (...args) => {
      pushed.push(args);
    };
    reportIterativeComponentRuleReferences(system(), new Set(['ore', 'coal']), push);
    const newer = system({ version: ITERATIVE_LIBRARY_VERSION + 1 });
    reportIterativeComponentRuleReferences(newer, new Set(), push);
    assert.deepEqual(pushed, []);
  });
});

describe('deleting a component', () => {
  /** The cascade's collaborators, recording each `saveSystems` change. */
  function cascade(sys) {
    const saves = [];
    const io = {
      getSystem: () => sys,
      stripComponentsFromRecipes: async () => ({ recipesUpdated: 0, recipesDisabled: 0 }),
      cleanupSalvageRunsForComponent: async () => {},
      saveSystems: async (change) => {
        saves.push({ ...change, put: structuredClone(change.put) });
      },
      persistedSystems: () => null,
    };
    return { io, saves };
  }

  it('removes its rules in the one write, which invalidates resolution-config', async () => {
    const sys = system();
    const { io, saves } = cascade(sys);
    const outcome = await deleteComponentSet(io, 'sys', ['ore']);
    assert.equal(outcome.deleted, 1);
    assert.equal(saves.length, 1, 'one craftingSystems write');
    assert.deepEqual(ruledIds(saves[0].put), ['coal']);
    assert.ok(saves[0].domains.includes('resolution-config'), saves[0].domains.join(', '));
    assert.equal(saves[0].domains, ESSENCE_FACTS);
  });

  it('drops the list once its last component goes, and leaves a newer library alone', async () => {
    const sys = system();
    await deleteComponentSet(cascade(sys).io, 'sys', ['ore', 'coal']);
    assert.ok(!Object.hasOwn(sys.iterative, 'componentRules'));
    const newer = system({ version: ITERATIVE_LIBRARY_VERSION + 1 });
    pruneComponentRules(newer, new Set(['ore']));
    assert.deepEqual(ruledIds(newer), ['ore', 'coal']);
  });
});
