/** The GM notice built from the gathering mode election report. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  GATHERING_MODE_SWITCH_OFF_REASONS,
  migrateGatheringSystemModes,
} from '../src/migration/migrateGatheringSystemModes.js';
import {
  GATHERING_MODE_NOTICE_NAME_CAP,
  buildGatheringModeElectionNotice,
} from '../src/systems/gatheringModeElectionNotice.js';
import { escapeHtml } from '../src/utils/html.js';

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { localized } from './helpers/localizedCopy.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemModes';
const noLocalizer = () => undefined;
const owner = { systemId: 's', systemName: 'Quarry & <Co>' };
const system = { ...owner, mode: 'd100', checkEnabled: true, tie: true, counts: {} };
const converted = (index, leftoverRows = 0) => ({
  ...owner,
  taskId: `c${index}`,
  taskName: `<i>Dig ${index}</i>`,
  leftoverRows,
});
const switchedOff = (reason, mode = 'routed') => ({
  ...owner,
  taskId: reason,
  taskName: `Task ${reason}`,
  mode,
  reason,
});
const report = (fields = {}) => ({ systems: [system], converted: [], switchedOff: [], ...fields });

test('the notice is silent when no task changed, and total on junk', () => {
  for (const input of [report(), null, {}, { converted: 'junk', switchedOff: 7 }]) {
    const notice = buildGatheringModeElectionNotice(input, noLocalizer);
    assert.deepEqual([notice.message, notice.detail], ['', ''], JSON.stringify(input));
  }
});

test('a switched-off task warns; conversions alone inform', () => {
  const cases = [
    [report({ converted: [converted(1)] }), 'info'],
    [report({ switchedOff: [switchedOff('otherMode')] }), 'warn'],
    [report({ converted: [converted(1)], switchedOff: [switchedOff('emptyResults')] }), 'warn'],
  ];
  for (const [input, severity] of cases) {
    const notice = buildGatheringModeElectionNotice(input, noLocalizer);
    assert.equal(notice.severity, severity);
    assert.ok(notice.message.length > 0);
  }
});

test('the toast counts, and the detail names each task escaped with its plain reason', () => {
  const input = report({
    converted: [converted(1, 2), converted(2)],
    switchedOff: [switchedOff('limitedRewards'), switchedOff('otherMode', 'progressive')],
  });
  const notice = buildGatheringModeElectionNotice(input, localized);
  const system = escapeHtml(owner.systemName);
  const task = (entry) =>
    localized(`${PREFIX}.TaskEntry`, { task: escapeHtml(entry.taskName), system });
  const off = (entry, reason) =>
    localized(`${PREFIX}.SwitchedOffEntry`, { task: escapeHtml(entry.taskName), system, reason });
  assert.ok(notice.message.includes(localized(`${PREFIX}.SwitchedOff`, { count: 2 })));
  assert.ok(notice.message.includes(localized(`${PREFIX}.Converted`, { count: 2 })));
  assert.ok(!notice.message.includes(system));
  const [one, two] = input.converted;
  const [limited, other] = input.switchedOff;
  const lines = [
    localized(`${PREFIX}.SwitchedOffDetail`, {
      count: 2,
      names: [
        off(
          limited,
          localized(`${PREFIX}.Reason.limitedRewards`, { mode: localized(`${PREFIX}.Mode.routed`) })
        ),
        off(
          other,
          localized(`${PREFIX}.Reason.otherMode`, { mode: localized(`${PREFIX}.Mode.progressive`) })
        ),
      ].join(', '),
    }),
    localized(`${PREFIX}.ConvertedDetail`, { count: 2, names: [task(one), task(two)].join(', ') }),
    localized(`${PREFIX}.LeftoverRowsDetail`, { count: 1, names: task(one) }),
    localized(`${PREFIX}.SystemsDetail`, {
      count: 1,
      names: localized(`${PREFIX}.SystemEntryTie`, {
        system,
        mode: localized(`${PREFIX}.Mode.d100`),
      }),
    }),
  ];
  assert.deepEqual(notice.detail.split('\n'), lines);
  assert.ok(!notice.detail.includes(owner.systemName));
});

test('a long list names its first entries and counts the rest', () => {
  const extra = 5;
  const entries = Array.from({ length: GATHERING_MODE_NOTICE_NAME_CAP + extra }, (_, i) =>
    converted(i)
  );
  const calls = new Map();
  const recording = (key, data) => {
    calls.set(key, data);
    return localized(key, data);
  };
  buildGatheringModeElectionNotice(report({ converted: entries }), recording);
  const { names } = calls.get(`${PREFIX}.ConvertedDetail`);
  assert.ok(names.endsWith(localized(`${PREFIX}.Overflow`, { count: extra })));
  const shown = entries.slice(0, GATHERING_MODE_NOTICE_NAME_CAP);
  assert.equal(names.split(`${PREFIX}.TaskEntry`).length - 1, shown.length);
});

test('every key exists in lang/en.json and composes the same notice as the fallbacks', () => {
  const { format, lookup } = createLangBackedI18n(fileURLToPath(new URL('..', import.meta.url)));
  const requested = new Set();
  const recording = (key, data) => {
    requested.add(key);
    return typeof lookup(key) === 'string' ? format(key, data) : undefined;
  };
  const tasks = [
    { id: 'a', resolutionMode: 'd100' },
    { id: 'b', resolutionMode: 'd100' },
    {
      id: 'c',
      resolutionMode: 'straight',
      resultGroups: [{ results: [{ componentId: 'ore' }] }],
      dropRows: [{ id: 'x' }],
    },
    ...['routed', 'progressive', 'straight'].map((mode) => ({ id: mode, resolutionMode: mode })),
  ];
  const { _gatheringModeReport: migrated } = migrateGatheringSystemModes({
    systems: [{ id: 's', name: 'S' }],
    gatheringConfig: { systems: { s: { rules: { rewardSelectionMode: 'allDrops' }, tasks } } },
  });
  const input = {
    ...migrated,
    switchedOff: [
      ...migrated.switchedOff,
      ...GATHERING_MODE_SWITCH_OFF_REASONS.map((reason) => switchedOff(reason)),
    ],
  };
  const shipped = buildGatheringModeElectionNotice(input, recording);
  assert.deepEqual(shipped, buildGatheringModeElectionNotice(input, noLocalizer));
  for (const key of requested) assert.equal(typeof lookup(key), 'string', key);
  for (const reason of GATHERING_MODE_SWITCH_OFF_REASONS)
    assert.ok(requested.has(`${PREFIX}.Reason.${reason}`));
  assert.ok(migrated.converted.length === 1 && migrated.switchedOff.length === 3);
});
