/**
 * The parity capture's upgrade seed and probes: the seed stored as a 1.37.0 world holds it and run
 * through the module's own 1.38.0 migration, which the capture reaches only by reloading the GM
 * client; the start snapshot GA31 stores for a released run; and the probes the rows read.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { migrateExportPayload } from '../src/migration/migrateExportPayload.js';
import { migrateGatheringSystemModes } from '../src/migration/migrateGatheringSystemModes.js';
import { buildGatheringModeElectionNotice } from '../src/systems/gatheringModeElectionNotice.js';
import { takeRunSnapshot } from '../src/systems/gatheringRunSnapshot.js';
import { projectRuntimeTask } from '../src/systems/gatheringTaskNormalizer.js';

import { english, langCopy, probes, seed, storedWorld, upgrade } from './helpers/parityUpgrade.js';

describe('the upgrade seed, run through the 1.38.0 migration', () => {
  it('upgrades the d100 world without a notice or a changed task', async () => {
    const { upgradeSeedSpec } = await seed();
    const { changedTasks, storedModeProblems } = await probes();
    const spec = upgradeSeedSpec();
    const before = storedWorld(spec, spec.d100, '1.37.0');
    const { after, report } = upgrade(before);
    assert.deepEqual(storedModeProblems(after), []);
    assert.deepEqual(changedTasks(before, after), []);
    assert.equal(buildGatheringModeElectionNotice(report, english).message, '');
    // The task that named its mode loses only that key.
    const acorn = after.gatheringConfig.systems['sys-copperleaf'].tasks[0];
    assert.equal(Object.hasOwn(acorn, 'resolutionMode'), false);
  });

  it('elects each mixed system the mode the rows expect, converting one task and switching three off', async () => {
    const { convertedRowId, upgradeSeedSpec } = await seed();
    const { missingAuthored, storedModeProblems } = await probes();
    const spec = upgradeSeedSpec();
    const before = storedWorld(spec, spec.mixed, '1.37.0');
    const { after, report } = upgrade(before);
    const slices = after.gatheringConfig.systems;
    for (const [key, entry] of Object.entries(spec.mixed)) {
      assert.equal(slices[`sys-${key}`].resolutionMode, entry.elects, key);
    }
    assert.deepEqual(storedModeProblems(after), []);
    assert.deepEqual(missingAuthored(before, after), []);
    const { ashgrove, brindle, millbrook } = spec.mixed;
    const rowan = slices['sys-ashgrove'].tasks.find((t) => t.id === ashgrove.convertedTaskId);
    assert.equal(rowan.enabled, true);
    assert.deepEqual(
      rowan.dropRows.map((row) => [row.id, row.dropRate]),
      [[convertedRowId(ashgrove.convertedTaskId, ashgrove.convertedResultId), 100]]
    );
    assert.deepEqual(
      report.switchedOff.map((entry) => [entry.taskId, entry.mode, entry.reason]),
      [
        [ashgrove.switchedOffTaskId, 'routed', 'otherMode'],
        [brindle.timedTaskId, 'd100', 'otherMode'],
        [millbrook.switchedOffTaskId, 'd100', 'otherMode'],
      ]
    );
    const { COUNT_MARK, countIn } = await probes();
    const notice = buildGatheringModeElectionNotice(report, english);
    assert.equal(notice.severity, 'warn');
    const copy = langCopy({ mark: COUNT_MARK, markers: report.switchedOff });
    assert.ok(notice.message.includes(copy.lead), 'the toast GA23 leads with');
    assert.equal(countIn(notice.message, copy.switchedOff), 3, 'the toast GA23 counts');
    assert.equal(
      countIn(notice.message, copy.converted),
      null,
      'no conversion beside a switch-off'
    );
    const names = ['Pick Rowan Berries', 'Read the Ash Signs', 'Set Eel Traps', 'Pick Water Mint'];
    for (const name of [...names, ...Object.values(spec.mixed).map((entry) => entry.name)]) {
      assert.ok(notice.detail.includes(name), name);
    }
    for (const reason of copy.reasons) assert.ok(notice.detail.includes(reason), reason);
    // A second pass finds every slice storing a mode and changes nothing.
    assert.deepEqual(Object.keys(migrateGatheringSystemModes(after)), ['_gatheringModeReport']);
  });

  it('builds a 1.37.0 bundle whose import reports both new groups', async () => {
    const { legacyBundle, upgradeSeedSpec } = await seed();
    const spec = upgradeSeedSpec();
    const before = storedWorld(spec, spec.mixed, '1.37.0');
    const migrated = migrateExportPayload(legacyBundle(before, 'sys-ashgrove'));
    assert.equal(migrated.gatheringConfig.system.resolutionMode, 'd100');
    assert.equal(migrated._gatheringModeReport.converted.length, 1);
    assert.equal(migrated._gatheringModeReport.switchedOff.length, 1);
    assert.throws(() => legacyBundle(before, 'sys-none'), /no system sys-none/);
  });
});

/**
 * v1.16.0's `projectRuntimeTask` (src/systems/gatheringTaskNormalizer.js at tag v1.16.0, commit
 * 0fcd2186), the last released projection, kept here so the shape the upgrade rows store for a
 * released run is checked against what that release wrote. With no `stamp`, as it ran for a
 * system with no stored mode, the task keeps its own mode and no `checkEnabled`. Its
 * `authoredFields` (the check-modifier pick and failure feedback, attached only when authored) is
 * unchanged at HEAD; the task below authors neither, so it adds no key.
 */
function releasedProjectRuntimeTask(normalized, mapDropRow, stamp = null) {
  const runtimeTask = {
    id: normalized.id,
    name: normalized.name,
    description: normalized.description,
    img: normalized.img,
    enabled: normalized.enabled,
    resolutionMode: stamp?.resolutionMode ?? normalized.resolutionMode,
    ...(stamp && { checkEnabled: stamp.checkEnabled }),
    itemSelectionMode: normalized.itemSelectionMode,
    dropRows: normalized.dropRows.map(mapDropRow),
    staminaCost: normalized.staminaCost,
    staminaCostModifiers: Array.isArray(normalized.staminaCostModifiers)
      ? structuredClone(normalized.staminaCostModifiers)
      : [],
    gatheringModifier: normalized.gatheringModifier,
    resultGroups: structuredClone(normalized.resultGroups),
    dcOverride: normalized.dcOverride,
    adjustmentOverride: normalized.adjustmentOverride,
    successesOverride: normalized.successesOverride,
    catalysts: [],
    toolIds: Array.isArray(normalized.toolIds) ? [...normalized.toolIds] : [],
  };
  if (normalized.timeRequirement)
    runtimeTask.timeRequirement = structuredClone(normalized.timeRequirement);
  return runtimeTask;
}

const withoutRouting = ({ routing: _routing, ...snapshot }) => snapshot;

describe('the start snapshot GA31 stores for a released run', () => {
  it('is the snapshot v1.16.0 stored for a task of a system with no stored mode', async () => {
    const { RELEASED_SNAPSHOT_KEYS, releasedRunSnapshot } = await seed();
    // A normalized library task, as both releases normalize the eel task: d100, one drop, timed.
    const normalized = {
      id: 'parity-fen-eels',
      name: 'Set Eel Traps',
      description: '',
      img: 'icons/svg/item-bag.svg',
      enabled: true,
      resolutionMode: 'd100',
      itemSelectionMode: 'highestRankedDrop',
      dropRows: [{ id: 'eel', componentId: 'c-eel', quantity: 1, dropRate: 60, enabled: true }],
      staminaCost: 0,
      staminaCostModifiers: [],
      gatheringModifier: null,
      resultGroups: [],
      dcOverride: null,
      adjustmentOverride: null,
      successesOverride: null,
      toolIds: [],
      timeRequirement: { minutes: 0, hours: 1, days: 0, months: 0, years: 0 },
    };
    const system = { gatheringCraftingCheck: { enabled: true, formula: '1d100' } };
    const environment = { events: [], rules: {}, eventPolicy: 'none', conditions: {} };
    const keep = (row) => ({ ...row });
    // 1.38.0 starts it under the slice's own mode for the moment of the start, so it stamps both.
    const current = takeRunSnapshot({
      system,
      environment,
      task: projectRuntimeTask(normalized, keep, { resolutionMode: 'd100', checkEnabled: true }),
    });
    // It wrote no routing marker: its Routed sets routed by name. Beside them it recorded that the
    // task's own reward selection was used, and the place's own event values: the defaults.
    const releasedAs = (task) => {
      const {
        task: _task,
        check,
        events,
        rules,
        conditions,
      } = withoutRouting(takeRunSnapshot({ system, environment, task }));
      return {
        task,
        check,
        events,
        rules,
        useLegacyTaskItemSelectionMode: true,
        eventSelectionMode: 'allDrops',
        eventLimit: 1,
        eventPolicy: 'successWithEvent',
        conditions,
      };
    };
    const stored = releasedRunSnapshot(current, 'd100');
    assert.equal(
      JSON.stringify(stored),
      JSON.stringify(releasedAs(releasedProjectRuntimeTask(normalized, keep))),
      'key for key, in order'
    );
    assert.deepEqual([...RELEASED_SNAPSHOT_KEYS], Object.keys(stored));
    assert.equal('checkEnabled' in stored.task, false);
    // A task authored for another mode keeps that mode, as v1.16.0 stored it.
    const routed = { ...normalized, resolutionMode: 'routed' };
    assert.equal(
      JSON.stringify(
        releasedRunSnapshot(
          takeRunSnapshot({
            system,
            environment,
            task: projectRuntimeTask(routed, keep, {
              resolutionMode: 'routed',
              checkEnabled: true,
            }),
          }),
          'routed'
        )
      ),
      JSON.stringify(releasedAs(releasedProjectRuntimeTask(routed, keep)))
    );
  });
});

describe('the upgrade probes', () => {
  it('name a lost task, result set or drop row, a changed task and a changed world', async () => {
    const { changedTasks, missingAuthored, noticeDetails, sameWorld, storedModeProblems } =
      await probes();
    const before = {
      gatheringConfig: {
        systems: {
          s: { tasks: [{ id: 't', resultGroups: [{ id: 'g' }], itemDrops: [{ id: 'r' }] }] },
        },
      },
    };
    const folded = {
      gatheringConfig: {
        systems: {
          s: { tasks: [{ id: 't', resultGroups: [{ id: 'g' }], dropRows: [{ id: 'r' }] }] },
        },
      },
    };
    assert.deepEqual(missingAuthored(before, folded), [], 'itemDrops folded into dropRows');
    const lost = { gatheringConfig: { systems: { s: { tasks: [{ id: 't', dropRows: [] }] } } } };
    assert.deepEqual(missingAuthored(before, lost), [
      'result set g of t is gone',
      'drop row r of t is gone',
    ]);
    assert.deepEqual(missingAuthored(before, { gatheringConfig: { systems: {} } }), [
      'task t of s is gone',
    ]);
    const on = {
      gatheringConfig: { systems: { s: { tasks: [{ id: 't', resolutionMode: 'd100' }] } } },
    };
    const stripped = { gatheringConfig: { systems: { s: { tasks: [{ id: 't' }] } } } };
    const off = { gatheringConfig: { systems: { s: { tasks: [{ id: 't', enabled: false }] } } } };
    assert.deepEqual(changedTasks(on, stripped), []);
    assert.deepEqual(changedTasks(on, off), ['task t of s changed']);
    assert.deepEqual(sameWorld(on, on), []);
    assert.deepEqual(sameWorld(on, stripped), ['the stored world changed']);
    assert.deepEqual(
      storedModeProblems({
        systems: [
          { id: 'a', name: 'A', gatheringCraftingCheck: { enabled: true } },
          { id: 'b', name: 'B', gatheringCraftingCheck: {} },
        ],
        gatheringConfig: { systems: { a: { resolutionMode: 'simple' }, b: {} } },
      }),
      [
        'A: Simple with its check on',
        'B: stores the mode undefined',
        'B: stores the check switch undefined',
      ]
    );
    assert.deepEqual(
      noticeDetails([
        'Fabricate | migration notice detail: 1.36.0 scoped identity reconciliation\nx',
        'Fabricate | migration notice detail: 1.38.0 gathering system modes\ny',
      ]),
      ['Fabricate | migration notice detail: 1.38.0 gathering system modes\ny']
    );
  });
});
