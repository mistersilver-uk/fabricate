/**
 * The `1.41.0` gathering rules on import: a bundle made before that release, in the current schema
 * or an older one, and a raw pack, settle their one system's rules as the world pass does, lose
 * their places' and tasks' own rules, and report each place and task that now follows different
 * rules; a later bundle is kept as it was made.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { migrateExportPayload } from '../src/migration/migrateExportPayload.js';
import { migrateGatheringSystemRules } from '../src/migration/migrateGatheringSystemRules.js';
import { FABRICATE_EXPORT_SCHEMA_VERSION } from '../src/systems/authoringExport.js';
import { electPackGatheringMode, prepareForImport } from '../src/systems/CraftingSystemExporter.js';
import { buildImportReportContent } from '../src/ui/presenters/importReportContent.js';

import { localized } from './helpers/localizedCopy.js';

const REPORT = 'FABRICATE.Admin.ImportReport';
const RULES = 'FABRICATE.Admin.Manager.Environment.Rules';
const place = (id, eventPolicy) => ({
  id,
  name: `Place ${id}`,
  craftingSystemId: 'sys',
  eventPolicy,
});

/** A bundle of one d100 system made by `fabricateVersion` (none for null): two places at
 * `failureWithEvent` and one at the default, and two tasks of three awarding every hit. */
function bundle(fabricateVersion, schemaVersion = FABRICATE_EXPORT_SCHEMA_VERSION) {
  const task = (id, itemSelectionMode) => ({
    id,
    name: `Task ${id}`,
    resolutionMode: 'd100',
    itemSelectionMode,
    dropRows: [{ id: `${id}-row`, componentId: 'ore', quantity: 1, dropRate: 50 }],
  });
  return {
    schemaVersion,
    ...(fabricateVersion && { fabricateVersion }),
    system: { id: 'sys', name: 'Quarry', components: [{ id: 'ore', name: 'Ore' }] },
    recipes: [],
    gatheringEnvironments: [
      place('glade', 'successWithEvent'),
      place('fen', 'failureWithEvent'),
      place('moor', 'failureWithEvent'),
    ],
    gatheringConfig: {
      system: {
        resolutionMode: 'd100',
        tasks: [task('dig', 'highestRankedDrop'), task('pry', 'allDrops'), task('cut', 'allDrops')],
      },
      shared: {},
    },
  };
}
const SETTLED = { eventPolicy: 'failureWithEvent', rewardSelectionMode: 'allDrops' };
const settledRules = ({ gatheringConfig }) => {
  const { eventPolicy, rewardSelectionMode } = gatheringConfig.system.rules ?? {};
  return { eventPolicy, rewardSelectionMode };
};
const ownKeys = ({ gatheringEnvironments, gatheringConfig }) => [
  ...gatheringEnvironments.filter((environment) => Object.hasOwn(environment, 'eventPolicy')),
  ...gatheringConfig.system.tasks.filter((task) => Object.hasOwn(task, 'itemSelectionMode')),
];

for (const [label, schema] of [
  ['the current schema', FABRICATE_EXPORT_SCHEMA_VERSION],
  ['an older schema', 5],
]) {
  test(`${label}: a bundle made before 1.41.0 settles its rules as the world pass does`, () => {
    const raw = bundle('1.40.0', schema);
    const migrated = migrateExportPayload(raw);
    assert.deepEqual(settledRules(migrated), SETTLED);
    assert.deepEqual(ownKeys(migrated), []);
    const world = migrateGatheringSystemRules({
      systems: [raw.system],
      gatheringConfig: { systems: { sys: raw.gatheringConfig.system } },
      environments: raw.gatheringEnvironments,
    });
    assert.deepEqual(
      migrated.gatheringConfig.system.rules,
      world.gatheringConfig.systems.sys.rules
    );
    assert.deepEqual(
      migrated._gatheringSystemRulesReport.places,
      world._gatheringSystemRulesReport.places
    );
    const again = migrateExportPayload(migrated);
    assert.deepEqual(again.gatheringConfig, migrated.gatheringConfig, 'a second upcast is a no-op');
  });
}

test('a bundle made by 1.41.0 or later is kept as it was made, and one recording none is not', () => {
  for (const version of ['1.41.0', '1.42.3', '99.99.99']) {
    const migrated = migrateExportPayload(bundle(version));
    assert.equal(migrated.gatheringConfig.system.rules, undefined, version);
    assert.equal(ownKeys(migrated).length, 6, version);
  }
  assert.deepEqual(settledRules(migrateExportPayload(bundle(null))), SETTLED);
});

test('a raw pack settles as a file does; a prepared one was settled then', () => {
  const pack = electPackGatheringMode(bundle('1.40.0'));
  assert.deepEqual(settledRules(pack), SETTLED);
  assert.deepEqual(ownKeys(pack), []);
  assert.equal(Object.hasOwn(pack, '_gatheringSystemRulesReport'), false);
  assert.deepEqual(
    pack.worldScopeReferences.map(({ kind, ownerType, ownerId }) => [kind, ownerType, ownerId]),
    [
      ['gatheringRuleSettled', 'environment', 'glade'],
      ['gatheringRuleSettled', 'task', 'dig'],
    ]
  );
  const prepared = electPackGatheringMode({ ...bundle('1.40.0'), worldScopeRefusals: [] });
  assert.equal(prepared.gatheringConfig.system.rules, undefined);
});

test('the import report names each place and task that now follows its system’s rules', () => {
  const prepared = prepareForImport(bundle('1.40.0'), 'keep');
  assert.equal(Object.hasOwn(prepared, '_gatheringSystemRulesReport'), false);
  const rows = prepared.worldScopeReferences.filter(({ kind }) => kind === 'gatheringRuleSettled');
  assert.deepEqual(
    rows.map(({ ownerType, ownerId, ownerName, settledRule, disposition }) => [
      ownerType,
      ownerId,
      ownerName,
      settledRule,
      disposition,
    ]),
    [
      [
        'environment',
        'glade',
        'Place glade',
        { rule: 'eventPolicy', from: 'successWithEvent', to: 'failureWithEvent' },
        'changed',
      ],
      [
        'task',
        'dig',
        'Task dig',
        { rule: 'rewardSelectionMode', from: 'highestRankedDrop', to: 'allDrops' },
        'changed',
      ],
    ]
  );
  const content = buildImportReportContent({ unresolvedReferences: rows }, localized);
  assert.deepEqual([content.hasReported, content.groups], [false, []], 'nothing needs attention');
  assert.deepEqual(
    content.changedGroups.map(({ kindLabel, issueLabel }) => [kindLabel, issueLabel]),
    [
      [
        localized(`${REPORT}.Kind.gatheringRuleSettled`),
        localized(`${REPORT}.Issue.gatheringRuleSettled`),
      ],
    ]
  );
  assert.deepEqual(
    content.changedGroups.flatMap((group) => group.rows.map((row) => row.referenceValue)),
    [
      localized(`${REPORT}.Gathering.RuleSettled`, {
        rule: localized(`${RULES}.EventOutcome`),
        from: localized(`${RULES}.GatheringSucceeds`),
        to: localized(`${RULES}.GatheringFails`),
      }),
      localized(`${REPORT}.Gathering.RuleSettled`, {
        rule: localized(`${RULES}.Rewards`),
        from: localized(`${RULES}.HighestRankedDrop`),
        to: localized(`${RULES}.AllDrops`),
      }),
    ]
  );
});

test('a bundle whose system stored rules imports with no row, its own defaults and values dropped', () => {
  const raw = bundle('1.40.0');
  raw.gatheringConfig.system.rules = { eventPolicy: 'successWithEvent' };
  raw.gatheringEnvironments = [
    place('glade', 'successWithEvent'),
    place('fen', 'failureWithEvent'),
  ];
  for (const imported of [prepareForImport(raw, 'keep'), electPackGatheringMode(raw)]) {
    assert.deepEqual(imported.gatheringConfig.system.rules, { eventPolicy: 'successWithEvent' });
    assert.deepEqual(ownKeys(imported), []);
    assert.deepEqual(
      (imported.worldScopeReferences ?? []).filter(({ kind }) => kind === 'gatheringRuleSettled'),
      []
    );
  }
});

test('a bundle whose only change is a task still carries its row', () => {
  const raw = { ...bundle('1.40.0'), gatheringEnvironments: [] };
  const migrated = migrateExportPayload(raw);
  assert.deepEqual(migrated._gatheringSystemRulesReport.places, []);
  assert.deepEqual(
    migrated._gatheringSystemRulesReport.tasks.map(({ taskId }) => taskId),
    ['dig']
  );
  const rows = prepareForImport(raw, 'keep').worldScopeReferences.filter(
    ({ kind }) => kind === 'gatheringRuleSettled'
  );
  assert.deepEqual(
    rows.map(({ ownerType, ownerId }) => [ownerType, ownerId]),
    [['task', 'dig']]
  );
});
