/** The `1.38.0` gathering mode election on import: an export without a stored mode elects as a
 * world does, one with a stored mode is left alone, and each converted or switched-off task
 * reaches the GM's import report. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateExportPayload } from '../src/migration/migrateExportPayload.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { FABRICATE_EXPORT_SCHEMA_VERSION } from '../src/systems/authoringExport.js';
import { prepareForImport } from '../src/systems/CraftingSystemExporter.js';
import { buildImportReportContent } from '../src/ui/presenters/importReportContent.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { localized } from './helpers/localizedCopy.js';

const EN = createLangBackedI18n(process.cwd());
const MODES = 'FABRICATE.Admin.Manager.GatheringMode';
const [ROUTED, OTHER_MODE] = [`${MODES}.Routed.Label`, `${MODES}.SwitchedOff.Reason.otherMode`];
const english = (key, data) => (data ? EN.format(key, data) : EN.localize(key));

const results = [{ id: 'r', componentId: 'ore', quantity: 2 }];
const group = { id: 'g', name: 'Yield', results };
const TASKS = [
  { id: 'a', name: 'Dig', resolutionMode: 'd100', dropRows: [] },
  { id: 'b', name: 'Sift', resolutionMode: 'd100', itemDrops: [] },
  { id: 'c', name: 'Pick', resolutionMode: 'straight', resultGroups: [group] },
  { id: 'd', name: 'Pry', resolutionMode: 'routed', resultGroups: [group] },
];

/** A bundle of one system whose tasks carry their own modes; `schemaVersion` picks the branch. */
function bundle(schemaVersion, slice = {}) {
  return {
    ...(schemaVersion && { schemaVersion }),
    fabricateVersion: '1.37.0',
    system: { id: 'sys', name: 'Quarry', components: [{ id: 'ore', name: 'Ore' }] },
    recipes: [],
    gatheringEnvironments: [
      { id: 'env', craftingSystemId: 'sys', taskDropRateAdjustments: { c: { 'c-drop-r': 5 } } },
    ],
    gatheringConfig: {
      system: {
        rules: { rewardSelectionMode: 'allDrops' },
        tasks: structuredClone(TASKS),
        ...slice,
      },
      shared: {},
    },
  };
}

const BRANCHES = [
  ['an older schema', 5],
  ['the current schema', FABRICATE_EXPORT_SCHEMA_VERSION],
];

for (const [label, schema] of BRANCHES) {
  test(`${label}: an export with no stored mode elects as the world migration does`, () => {
    const raw = bundle(schema);
    const migrated = migrateExportPayload(raw);
    const world = {
      systems: [raw.system],
      gatheringConfig: { systems: { sys: raw.gatheringConfig.system } },
      environments: raw.gatheringEnvironments,
    };
    const { _gatheringModeReport: report, ...inPlace } = migrateGatheringSystemModes(world);
    assert.deepEqual(migrated.gatheringConfig.system, inPlace.gatheringConfig.systems.sys);
    assert.deepEqual(
      migrated.system.gatheringCraftingCheck,
      inPlace.systems[0].gatheringCraftingCheck
    );
    assert.deepEqual(migrated._gatheringModeReport, report);
    assert.equal(migrated.gatheringConfig.system.resolutionMode, 'd100');
    assert.deepEqual(migrateExportPayload(migrated), migrated, 'a second upcast changes nothing');
  });

  test(`${label}: an export that stores a mode is not elected again`, () => {
    const raw = bundle(schema, { resolutionMode: 'routed' });
    const migrated = migrateExportPayload(raw);
    assert.deepEqual(migrated.gatheringConfig.system, raw.gatheringConfig.system);
    assert.equal(migrated.system.gatheringCraftingCheck, undefined);
    assert.equal(migrated._gatheringModeReport, undefined);
  });
}

test('an export with no gathering slice invents none and still stores the check flag', () => {
  const { gatheringConfig: _none, ...raw } = bundle(FABRICATE_EXPORT_SCHEMA_VERSION);
  const migrated = migrateExportPayload(raw);
  assert.equal('gatheringConfig' in migrated, false);
  const sliceless = migrateExportPayload({ ...raw, gatheringConfig: { shared: {} } });
  assert.deepEqual(sliceless.gatheringConfig, { shared: {} });
  assert.deepEqual(sliceless.system, migrated.system);
  assert.deepEqual(migrated.system.gatheringCraftingCheck, {
    failureResultPolicy: 'perRecord',
    enabled: true,
  });
});

test('the import report names each converted and switched-off task', () => {
  for (const mode of ['keep', 'copy']) {
    const index = { components: [], essences: [], tools: [] };
    const prepared = prepareForImport(bundle(5), mode, { worldEntityIndex: index });
    const tasks = prepared.worldScopeReferences
      .filter((reference) => reference.ownerType === 'task')
      .map(({ kind, ownerId, ownerName, referenceValue, disposition }) => [
        kind,
        ownerId,
        ownerName,
        referenceValue,
        disposition,
      ]);
    assert.deepEqual(
      tasks,
      [
        ['gatheringTaskConverted', 'c', 'Pick', 'd100', 'reported'],
        ['gatheringTaskSwitchedOff', 'd', 'Pry', 'otherMode (routed)', 'reported'],
      ],
      mode
    );
    assert.equal(Object.hasOwn(prepared, '_gatheringModeReport'), false, mode);
    const content = buildImportReportContent(
      { unresolvedReferences: prepared.worldScopeReferences },
      localized
    );
    const kinds = content.groups.map((entry) => entry.kindLabel);
    for (const kind of ['gatheringTaskConverted', 'gatheringTaskSwitchedOff']) {
      assert.ok(kinds.includes(localized(`FABRICATE.Admin.ImportReport.Kind.${kind}`)), kind);
    }
    // The GM reads the mode and reason in the words the task editor's callout uses.
    const values = buildImportReportContent(
      { unresolvedReferences: prepared.worldScopeReferences },
      english
    ).groups.flatMap((entry) => entry.rows.map((row) => row.referenceValue));
    assert.deepEqual(
      values,
      [EN.localize(`${MODES}.D100.Label`), english(OTHER_MODE, { old: EN.localize(ROUTED) })],
      mode
    );
  }
});
