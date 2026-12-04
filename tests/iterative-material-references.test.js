/** A Crafting Action material's component references across remaps and the import report. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryStubs, normalizeCorpus, scenarioSpecs } from './helpers/worldScopeCorpus.js';

installFoundryStubs();
const { migrateWorldScopeEntities } = await import('../src/migration/migrateWorldScopeEntities.js');
const { prepareForImport } = await import('../src/systems/CraftingSystemExporter.js');
const { CraftingSystemManager } = await import('../src/systems/CraftingSystemManager.js');
const { REFERENCE_KINDS, resolveImportReferences } =
  await import('../src/systems/importReferenceResolver.js');
const { reportIterativeMaterialReferences, rewriteIterativeMaterialReferences } =
  await import('../src/systems/iterativeMaterialReferences.js');
const { keyedRemapper, rewriteSystemReferences } =
  await import('../src/systems/worldScopeReferenceRewrite.js');
const { ITERATIVE_LIBRARY_VERSION } = await import('../src/systems/normalize/iterativeLibrary.js');
const { emptyCopyOptions } = await import('./helpers/worldEntityIndex.js');

const part = (componentId, id = 'part') => ({
  id,
  quantity: 1,
  match: { type: 'component', componentId },
});
const coin = (unit) => ({ id: 'coin', quantity: 1, match: { type: 'currency', unit, amount: 3 } });

/** A system whose counter, action, material and option ids, and a unit, all read `ore`. */
function system({ version = ITERATIVE_LIBRARY_VERSION, componentIds = ['ore'] } = {}) {
  return {
    id: 'sys',
    name: 'Forge',
    resolutionMode: 'iterative',
    components: componentIds.map((id) => ({ id, name: `Name ${id}` })),
    iterative: {
      version,
      counters: [{ id: 'ore', label: 'Ore', limit: 'none' }],
      actions: [
        {
          id: 'ore',
          label: 'Smelt',
          materials: [{ id: 'ore', options: [part('ore', 'ore'), coin('ore')] }],
        },
      ],
    },
  };
}
const optionsOf = (sys) => sys.iterative.actions[0].materials[0].options;

describe('rewriteIterativeMaterialReferences', () => {
  it('moves each component option and nothing else that reads the same id', () => {
    const sys = system();
    rewriteIterativeMaterialReferences(sys, keyedRemapper({ ore: 'ingot' }));
    assert.deepEqual(optionsOf(sys), [part('ingot', 'ore'), coin('ore')]);
    assert.equal(sys.iterative.counters[0].id, 'ore', 'a counter id is not remapped');
    assert.equal(sys.iterative.actions[0].id, 'ore', 'an action id is not remapped');
    assert.equal(sys.iterative.actions[0].materials[0].id, 'ore', 'a material id is not remapped');
  });

  it('runs as part of rewriteSystemReferences', () => {
    const sys = system();
    rewriteSystemReferences(sys, { remapComponent: keyedRemapper({ ore: 'ingot' }) });
    assert.deepEqual(optionsOf(sys), [part('ingot', 'ore'), coin('ore')]);
  });

  it('reaches every option of every material of every action', () => {
    const sys = system();
    sys.iterative.actions.push({
      id: 'quench',
      label: 'Quench',
      materials: [
        { id: 'water', options: [part('ore', 'well')] },
        { id: 'brine', options: [coin('ore'), part('ore', 'salt'), part('ore', 'sea')] },
      ],
    });
    rewriteIterativeMaterialReferences(sys, keyedRemapper({ ore: 'ingot' }));
    const moved = sys.iterative.actions.flatMap((action) =>
      action.materials.flatMap((material) =>
        material.options.filter((option) => option.match.type === 'component')
      )
    );
    assert.deepEqual(
      moved.map((option) => option.match.componentId),
      ['ingot', 'ingot', 'ingot', 'ingot']
    );
  });

  it('leaves a library newer than this build verbatim', () => {
    const sys = system({ version: ITERATIVE_LIBRARY_VERSION + 1 });
    const before = structuredClone(sys.iterative);
    rewriteSystemReferences(sys, { remapComponent: keyedRemapper({ ore: 'ingot' }) });
    assert.deepEqual(sys.iterative, before);
  });
});

describe('the import report', () => {
  it('reports a dangling component option as a component link owned by its action', async () => {
    const sys = system({ componentIds: ['ingot'] });
    const { unresolvedReferences } = await resolveImportReferences({ system: sys, recipes: [] });
    const material = unresolvedReferences.filter((entry) => entry.ownerType === 'action');
    assert.deepEqual(material, [
      {
        kind: REFERENCE_KINDS.COMPONENT_LINK,
        ownerType: 'action',
        ownerId: 'ore',
        ownerName: 'Smelt',
        referenceValue: 'ore',
        disposition: 'reported',
      },
    ]);
  });

  it('reports each dangling option of each material of each action, and never an empty id', () => {
    const sys = system({ componentIds: ['ingot'] });
    sys.iterative.actions.push({
      id: 'quench',
      label: 'Quench',
      materials: [
        { id: 'water', options: [part('well', 'well'), part('', 'blank')] },
        { id: 'brine', options: [part('ingot', 'salt'), part('sea', 'sea')] },
      ],
    });
    const pushed = [];
    reportIterativeMaterialReferences(sys, new Set(['ingot']), (...args) => {
      pushed.push(args);
    });
    assert.deepEqual(pushed, [
      ['componentLink', 'action', { id: 'ore', name: 'Smelt' }, 'ore'],
      ['componentLink', 'action', { id: 'quench', name: 'Quench' }, 'well'],
      ['componentLink', 'action', { id: 'quench', name: 'Quench' }, 'sea'],
    ]);
  });

  it('reports nothing for a held component, a currency option or a newer library', () => {
    const pushed = [];
    const push = (...args) => {
      pushed.push(args);
    };
    reportIterativeMaterialReferences(system(), new Set(['ore']), push);
    reportIterativeMaterialReferences(
      system({ version: ITERATIVE_LIBRARY_VERSION + 1 }),
      new Set(),
      push
    );
    assert.deepEqual(pushed, []);
  });
});

describe('import modes', () => {
  /** A schema-6 export of `system()` with its material naming the one component. */
  const exported = () => ({
    schemaVersion: 6,
    system: system(),
    recipes: [],
  });

  it('copy mode remaps a material to its component’s new id', () => {
    const copy = prepareForImport(exported(), 'copy', emptyCopyOptions());
    const [component] = copy.system.components;
    assert.notEqual(component.id, 'ore', 'the premise: copy mode re-keyed the component');
    assert.deepEqual(optionsOf(copy.system), [part(component.id, 'ore'), coin('ore')]);
    assert.equal(copy.system.iterative.counters[0].id, 'ore');
  });

  it('keep mode is the identity', () => {
    const kept = prepareForImport(exported(), 'keep');
    assert.deepEqual(kept.system.iterative, system().iterative);
  });
});

describe('a world-scope rekey', () => {
  it('moves every material option with the component it names', () => {
    const before = normalizeCorpus(CraftingSystemManager, scenarioSpecs()[0].raw);
    const result = migrateWorldScopeEntities({
      recipes: before.recipes,
      systems: before.systems,
      gatheringConfig: before.gatheringConfig,
      componentScope: {},
      essenceScope: {},
      toolScope: {},
      worldScopeRekeyMap: {},
    });
    let moved = 0;
    for (const [index, after] of result.systems.entries()) {
      const remap = keyedRemapper(result.worldScopeRekeyMap[after.id]?.components ?? {});
      const authored = optionsOf(before.systems[index]).filter((o) => o.match.type === 'component');
      const migrated = optionsOf(after).filter((o) => o.match.type === 'component');
      assert.deepEqual(
        migrated.map((option) => option.match.componentId),
        authored.map((option) => remap(option.match.componentId)),
        after.id
      );
      moved += authored.filter((o) => remap(o.match.componentId) !== o.match.componentId).length;
    }
    assert.ok(moved > 0, 'the premise: the rekey moved at least one material option');
  });
});

describe('malformed material shapes', () => {
  const shapes = {
    actions: (sys) => (sys.iterative.actions = 'x'),
    materials: (sys) => (sys.iterative.actions[0].materials = {}),
    options: (sys) => (sys.iterative.actions[0].materials[0].options = null),
    mixed: (sys) =>
      (sys.iterative.actions = [
        { id: 'a', materials: {} },
        { id: 'b', materials: [null, { id: 'c', options: null }, { id: 'd', options: 'x' }] },
        null,
      ]),
  };

  for (const [name, malform] of Object.entries(shapes)) {
    it(`neither throws nor changes anything for a malformed ${name}`, () => {
      const sys = system();
      malform(sys);
      const before = structuredClone(sys);
      const reported = [];
      rewriteIterativeMaterialReferences(sys, keyedRemapper({ ore: 'ingot' }));
      reportIterativeMaterialReferences(sys, new Set(), (...args) => {
        reported.push(args);
      });
      assert.deepEqual(sys, before);
      assert.deepEqual(reported, []);
    });
  }
});
