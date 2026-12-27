/** The `1.39.0` routed tier ids on import: a bundle made before that release lists each Routed
 * set's outcomes by name, as the world pass does, and reports what it could not map; a later
 * bundle is kept as it was made; and tier ids travel with their check, a copy included. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateExportPayload } from '../src/migration/migrateExportPayload.js';
import { migrateGatheringRoutedTierIds } from '../src/migration/migrateGatheringRoutedTierIds.js';
import { FABRICATE_EXPORT_SCHEMA_VERSION } from '../src/systems/authoringExport.js';
import { electPackGatheringMode, prepareForImport } from '../src/systems/CraftingSystemExporter.js';
import { buildImportReportContent } from '../src/ui/presenters/importReportContent.js';

import { localized } from './helpers/localizedCopy.js';

const REPORT = 'FABRICATE.Admin.ImportReport';
const set = (id, name) => ({
  id,
  name,
  results: [{ id: `${id}-r`, componentId: 'ore', quantity: 1 }],
});
const ROUTED = {
  type: 'relative',
  rollFormula: '1d20',
  relativeOutcomes: [
    { id: 'rich', name: 'Rich', success: true, dc: 0 },
    { id: 'poor', name: 'Poor', success: false, dc: -10 },
  ],
  fixedOutcomes: [],
};

/** A bundle of one Routed system made by `fabricateVersion`, or recording none for null. */
function bundle(fabricateVersion, schemaVersion = FABRICATE_EXPORT_SCHEMA_VERSION) {
  return {
    schemaVersion,
    ...(fabricateVersion && { fabricateVersion }),
    system: {
      id: 'sys',
      name: 'Quarry',
      components: [{ id: 'ore', name: 'Ore' }],
      gatheringCraftingCheck: { enabled: true, routed: structuredClone(ROUTED) },
    },
    recipes: [],
    gatheringEnvironments: [],
    gatheringConfig: {
      system: {
        resolutionMode: 'routed',
        tasks: [
          {
            id: 'dig',
            name: 'Dig',
            resultGroups: [set('a', 'Rich'), set('b', 'rich'), set('c', 'Poor')],
          },
          { id: 'pry', name: 'Pry', resultGroups: [set('d', 'Rich'), set('e', 'Bountiful')] },
        ],
      },
      shared: {},
    },
  };
}

const listed = (data) =>
  data.gatheringConfig.system.tasks.map((task) =>
    task.resultGroups.map((group) => group.checkOutcomeIds ?? [])
  );
const MAPPED = [
  [['rich'], ['rich'], ['poor']],
  [['rich'], []],
];
const UNMAPPED = [
  [[], [], []],
  [[], []],
];

for (const [label, schema] of [
  ['an older schema', 5],
  ['the current schema', FABRICATE_EXPORT_SCHEMA_VERSION],
]) {
  test(`${label}: a bundle made before 1.39.0 lists each set's outcomes as the world pass does`, () => {
    const raw = bundle('1.38.2', schema);
    const migrated = migrateExportPayload(raw);
    assert.deepEqual(listed(migrated), MAPPED);
    const world = migrateGatheringRoutedTierIds({
      systems: [raw.system],
      gatheringConfig: { systems: { sys: raw.gatheringConfig.system } },
    });
    assert.deepEqual(
      migrated.gatheringConfig.system.tasks,
      world.gatheringConfig.systems.sys.tasks,
      'the world pass and the upcast write the same sets'
    );
    assert.deepEqual(
      migrated._gatheringRoutedTierReport.unmatchedSets,
      world._gatheringRoutedTierReport.unmatchedSets
    );
    assert.deepEqual(listed(migrateExportPayload(migrated)), MAPPED, 'a second upcast is a no-op');
  });
}

test('a bundle made by 1.39.0 or later is kept as it was made', () => {
  for (const version of ['1.39.0', '1.40.2', '99.99.99']) {
    const migrated = migrateExportPayload(bundle(version));
    assert.deepEqual(listed(migrated), UNMAPPED, version);
    assert.equal(migrated._gatheringRoutedTierReport, undefined, version);
  }
});

test('a bundle recording no release is taken as made before 1.39.0', () => {
  assert.deepEqual(listed(migrateExportPayload(bundle(null))), MAPPED);
});

test('the import report names each set no outcome lists and each outcome on two sets', () => {
  const prepared = prepareForImport(bundle('1.38.0'), 'keep');
  assert.equal(Object.hasOwn(prepared, '_gatheringRoutedTierReport'), false);
  const rows = prepared.worldScopeReferences
    .filter((reference) => reference.kind.startsWith('gatheringRouted'))
    .map(({ kind, ownerId, ownerName, referenceValue, disposition }) => [
      kind,
      ownerId,
      ownerName,
      referenceValue,
      disposition,
    ]);
  assert.deepEqual(rows, [
    ['gatheringRoutedSetUnmatched', 'pry', 'Pry', 'Bountiful', 'reported'],
    ['gatheringRoutedTierShared', 'dig', 'Dig', 'Rich', 'reported'],
  ]);
  const content = buildImportReportContent(
    { unresolvedReferences: prepared.worldScopeReferences },
    localized
  );
  const routedRows = content.groups.flatMap((entry) =>
    entry.kind.startsWith('gatheringRouted') ? entry.rows : []
  );
  assert.deepEqual(
    routedRows.map((row) => row.referenceValue),
    [
      localized(`${REPORT}.Gathering.RoutedSetUnmatched`, { set: 'Bountiful' }),
      localized(`${REPORT}.Gathering.RoutedTierShared`, { tier: 'Rich', sets: 'Rich, rich' }),
    ]
  );
});

test('tier ids travel with their check on a copy: nothing is remapped', () => {
  const index = { components: [], essences: [], tools: [] };
  const raw = bundle('1.39.0');
  raw.gatheringConfig.system.tasks[0].resultGroups[0].checkOutcomeIds = ['rich'];
  const prepared = prepareForImport(raw, 'copy', { worldEntityIndex: index });
  const tiers = prepared.system.gatheringCraftingCheck.routed.relativeOutcomes;
  assert.deepEqual(
    tiers.map((tier) => tier.id),
    ['rich', 'poor']
  );
  assert.notEqual(prepared.system.id, 'sys', 'the copy is a new system');
  const [first] = prepared.gatheringConfig.system.tasks[0].resultGroups;
  assert.deepEqual(first.checkOutcomeIds, ['rich']);
});

test('a raw pack is listed as a file is; a prepared one is not again', () => {
  const raw = electPackGatheringMode(bundle('1.38.0'));
  assert.deepEqual(listed(raw), MAPPED);
  assert.deepEqual(
    raw.worldScopeReferences.map((reference) => reference.kind),
    ['gatheringRoutedSetUnmatched', 'gatheringRoutedTierShared']
  );
  assert.deepEqual(listed(electPackGatheringMode(bundle(null))), MAPPED, 'no release recorded');
  assert.deepEqual(listed(electPackGatheringMode(bundle('1.39.0'))), UNMAPPED);
  const prepared = prepareForImport(bundle('1.39.0'), 'keep');
  assert.equal(electPackGatheringMode(prepared), prepared, 'a prepared pack records no release');
});
