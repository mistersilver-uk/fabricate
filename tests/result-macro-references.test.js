/** MR (issue 3020 D-6): `Result.propertyMacroUuid` is collected, reported and remapped on import. */

import assert from 'node:assert/strict';
import test from 'node:test';

Object.assign(globalThis, {
  foundry: globalThis.foundry ?? { utils: { randomID: () => 'rid' } },
  game: globalThis.game ?? { user: { isGM: false } },
});

const { Recipe } = await import('../src/models/Recipe.js');
const { collectResultMacroDescriptors } = await import('../src/systems/resultMacroReferences.js');
const { resolveImportReferences, REFERENCE_KINDS } =
  await import('../src/systems/importReferenceResolver.js');

const uuid = (name) => `Macro.${name}`;
const result = (name, extra = {}) => ({ id: `r-${name}`, propertyMacroUuid: uuid(name), ...extra });

function buildPayload() {
  return {
    system: {
      components: [
        { id: 'c1', name: 'Ore', salvage: { resultGroups: [{ results: [result('salvage')] }] } },
      ],
    },
    recipes: [
      {
        id: 'rec1',
        name: 'Blade',
        resultGroups: [
          {
            results: [
              result('top'),
              // Intentionally non-authorable (a choice parent has no uuid of its own); tolerated.
              { id: 'choice', alternatives: [result('top-alt-a'), result('top-alt-b')] },
            ],
          },
        ],
        steps: [
          { resultGroups: [{ results: [result('step', { alternatives: [result('step-alt')] })] }] },
        ],
      },
      { id: 'rec2', name: 'Legacy', results: [result('flat')] },
    ],
  };
}

function collect(payload) {
  const descriptors = [];
  collectResultMacroDescriptors(payload, descriptors);
  return descriptors;
}

test('collects group, alternative, step, flat-alias and salvage macros with the right owner', () => {
  const byValue = new Map(collect(buildPayload()).map((d) => [d.referenceValue, d]));
  assert.deepEqual(
    [...byValue.keys()].sort((a, b) => a.localeCompare(b)),
    ['top', 'top-alt-a', 'top-alt-b', 'step', 'step-alt', 'flat', 'salvage']
      .map(uuid)
      .sort((a, b) => a.localeCompare(b))
  );
  for (const [name, ownerType, ownerId, ownerName] of [
    ['top', 'recipe', 'rec1', 'Blade'],
    ['top-alt-a', 'recipe', 'rec1', 'Blade'],
    ['top-alt-b', 'recipe', 'rec1', 'Blade'],
    ['step', 'recipe', 'rec1', 'Blade'],
    ['step-alt', 'recipe', 'rec1', 'Blade'],
    ['flat', 'recipe', 'rec2', 'Legacy'],
    ['salvage', 'component', 'c1', 'Ore'],
  ]) {
    const d = byValue.get(uuid(name));
    assert.equal(d.kind, REFERENCE_KINDS.MACRO, name);
    assert.deepEqual([d.ownerType, d.ownerId, d.ownerName], [ownerType, ownerId, ownerName], name);
  }
});

test('each descriptor set(v) remaps its own result', () => {
  const payload = buildPayload();
  for (const d of collect(payload)) d.set(`${d.referenceValue}.v2`);
  const after = collect(payload).map((d) => d.referenceValue);
  assert.equal(after.length, 7);
  assert.ok(after.every((v) => v.endsWith('.v2')));
});

test('a payload with no result macros adds nothing', () => {
  const payload = {
    system: { components: [{ id: 'c', salvage: { resultGroups: [{ results: [{ id: 'x' }] }] } }] },
    recipes: [{ id: 'r', resultGroups: [{ results: [{ id: 'y', propertyMacroUuid: null }] }] }],
  };
  assert.deepEqual(collect(payload), []);
  assert.deepEqual(collect({}), []);
});

test('resolver reports an absent result macro and remaps a relocated one', async () => {
  const absent = await resolveImportReferences(buildPayload(), { resolveUuid: async () => null });
  const reported = absent.unresolvedReferences.filter(
    (r) => r.kind === REFERENCE_KINDS.MACRO && r.disposition === 'reported'
  );
  assert.equal(reported.length, 7);
  assert.equal(reported.find((r) => r.referenceValue === uuid('salvage')).ownerType, 'component');

  const payload = buildPayload();
  const { resolved, unresolvedReferences } = await resolveImportReferences(payload, {
    resolveUuid: async (u) => ({ uuid: u === uuid('step-alt') ? 'Macro.moved' : u }),
  });
  const remapped = unresolvedReferences.filter((r) => r.disposition === 'remapped');
  assert.equal(remapped.length, 1);
  assert.equal(remapped[0].referenceValue, uuid('step-alt'));
  assert.equal(
    resolved.recipes[0].steps[0].resultGroups[0].results[0].alternatives[0].propertyMacroUuid,
    'Macro.moved'
  );
  assert.equal(
    payload.recipes[0].steps[0].resultGroups[0].results[0].alternatives[0].propertyMacroUuid,
    uuid('step-alt')
  );
});

test('a recipe-level macroUuid beside result macros, and a component with salvage macros, report once each', async () => {
  const payload = {
    system: {
      components: [
        { id: 'c1', name: 'Ore', salvage: { resultGroups: [{ results: [result('salvage')] }] } },
      ],
    },
    recipes: [
      {
        id: 'r1',
        name: 'Blade',
        macroUuid: uuid('recipe'),
        resultGroups: [{ results: [result('res')] }],
      },
    ],
  };
  const { unresolvedReferences } = await resolveImportReferences(payload, {
    resolveUuid: async () => null,
  });
  const values = unresolvedReferences
    .filter((r) => r.kind === REFERENCE_KINDS.MACRO)
    .map((r) => r.referenceValue)
    .sort((a, b) => a.localeCompare(b));
  assert.deepEqual(values, [uuid('recipe'), uuid('res'), uuid('salvage')]);
});

test('malformed shapes are skipped without throwing', () => {
  const payload = {
    system: {
      components: [null, { id: 'nosalvage' }, { id: 's', salvage: { resultGroups: 'x' } }],
    },
    recipes: [
      null,
      'str',
      {
        id: 'a',
        resultGroups: 'nope',
        steps: [null, { resultGroups: [null, { results: [null] }] }],
      },
      { id: 'b', resultGroups: [{ results: [{ alternatives: 'x' }, { alternatives: [null] }] }] },
    ],
  };
  assert.deepEqual(collect(payload), []);
});

test('an empty or whitespace uuid is skipped and a padded one is collected trimmed', () => {
  const payload = {
    recipes: [
      {
        id: 'r',
        resultGroups: [
          {
            results: [
              { propertyMacroUuid: '' },
              { propertyMacroUuid: ' ' },
              { propertyMacroUuid: '  Macro.p  ' },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual(
    collect(payload).map((d) => d.referenceValue),
    ['Macro.p']
  );
});

test('the flat results alias is walked only when its owner has no resultGroups', () => {
  const both = {
    recipes: [
      {
        id: 'r',
        resultGroups: [{ results: [result('same')] }],
        results: [result('same')],
        steps: [{ resultGroups: [{ results: [result('s')] }], results: [result('s')] }],
      },
    ],
  };
  assert.equal(collect(both).length, 2);
});

test('a legacy step results alias is collected under the recipe', () => {
  const [d, ...rest] = collect({
    recipes: [{ id: 'r', name: 'Blade', steps: [{ results: [result('legacy-step')] }] }],
  });
  assert.equal(rest.length, 0);
  assert.equal(d.referenceValue, uuid('legacy-step'));
  assert.deepEqual([d.ownerType, d.ownerId], ['recipe', 'r']);
});

test('3175 F1: an old export with a padded uuid imports trimmed, then collects and remaps trimmed', async () => {
  const oldExport = {
    recipes: [
      {
        id: 'rec',
        name: 'Blade',
        craftingSystemId: 'sys',
        steps: [
          {
            id: 's',
            name: 'Forge',
            resultGroups: [
              {
                id: 'g',
                name: 'Out',
                results: [result('x', { propertyMacroUuid: '  Macro.x  ' })],
              },
            ],
          },
        ],
      },
    ],
  };
  const imported = await resolveImportReferences(oldExport, {
    resolveUuid: async (u) => (u === uuid('x') ? { uuid: u } : null),
  });
  assert.deepEqual(
    imported.unresolvedReferences.map((r) => [r.disposition, r.referenceValue]),
    [['retained', uuid('x')]]
  );
  const stored = Recipe.fromJSON(imported.resolved.recipes[0]).toJSON();
  const resultOf = (recipe) => recipe.steps[0].resultGroups[0].results[0];
  assert.equal(resultOf(stored).propertyMacroUuid, uuid('x'));

  const reexport = { recipes: [stored] };
  assert.deepEqual(
    collect(reexport).map((d) => d.referenceValue),
    [uuid('x')]
  );
  const { resolved, unresolvedReferences } = await resolveImportReferences(reexport, {
    resolveUuid: async (u) => ({ uuid: u === uuid('x') ? 'Macro.moved' : u }),
  });
  assert.deepEqual(
    unresolvedReferences.map((r) => [r.disposition, r.referenceValue]),
    [['remapped', uuid('x')]]
  );
  assert.equal(resultOf(resolved.recipes[0]).propertyMacroUuid, 'Macro.moved');
});
