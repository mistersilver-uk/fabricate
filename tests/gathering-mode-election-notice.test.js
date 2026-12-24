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

import { createLangBackedI18n } from './helpers/langBackedI18n.js';
import { localized } from './helpers/localizedCopy.js';

const PREFIX = 'FABRICATE.Migration.GatheringSystemModes';
const MODE = 'FABRICATE.Admin.Manager.GatheringMode';
const noLocalizer = () => undefined;
const owner = { systemId: 's', systemName: 'Quarry & <Co>' };
const system = { ...owner, mode: 'd100', checkEnabled: true, tie: true, counts: { d100: 2 } };
const empty = { systemId: 'z', systemName: 'Empty', mode: 'd100', tie: false, counts: { d100: 0 } };
const converted = (index, leftoverRows = 0, wasEnabled = true) => ({
  ...owner,
  taskId: `c${index}`,
  taskName: `<i>Dig ${index}</i>`,
  wasEnabled,
  leftoverRows,
});
const switchedOff = (reason, mode = 'routed') => ({
  ...owner,
  taskId: reason,
  taskName: `Task ${reason}`,
  wasEnabled: true,
  mode,
  reason,
});
const report = (fields = {}) => ({
  systems: [system, empty],
  converted: [],
  switchedOff: [],
  ...fields,
});
const inactive = (entry) => ({ ...entry, wasEnabled: false });

test('the notice is silent when no active task changed, and total on junk', () => {
  const offOnly = report({
    converted: [converted(1, 0, false)],
    switchedOff: [inactive(switchedOff('x'))],
  });
  for (const input of [report(), offOnly, null, {}, { converted: 'junk', switchedOff: 7 }]) {
    const notice = buildGatheringModeElectionNotice(input, noLocalizer);
    assert.deepEqual([notice.message, notice.detail], ['', ''], JSON.stringify(input));
  }
});

test('a switched-off task warns; conversions alone inform', () => {
  const cases = [
    [report({ converted: [converted(1)] }), 'info'],
    [report({ switchedOff: [switchedOff('otherMode')] }), 'warn'],
    [report({ converted: [converted(1)], switchedOff: [inactive(switchedOff('x'))] }), 'info'],
    [report({ converted: [converted(1)], switchedOff: [switchedOff('emptyResults')] }), 'warn'],
  ];
  for (const [input, severity] of cases) {
    const notice = buildGatheringModeElectionNotice(input, localized);
    assert.equal(notice.severity, severity);
    assert.ok(notice.message.startsWith(localized(`${PREFIX}.Lead`)));
    const systems = localized(`${PREFIX}.SystemsDetail`, {
      names: localized(`${PREFIX}.SystemEntryTie`, {
        system: owner.systemName,
        mode: localized(`${MODE}.D100.Label`),
      }),
    });
    assert.equal(
      notice.detail.split('\n', 1)[0],
      systems,
      "the detail opens with each system's mode"
    );
  }
});

test('the toast counts in true singular and plural forms and names nobody', () => {
  const one = buildGatheringModeElectionNotice(
    report({ converted: [converted(1)], switchedOff: [switchedOff('emptyResults')] }),
    localized
  );
  assert.ok(one.message.includes(localized(`${PREFIX}.SwitchedOffOne`, { count: 1 })));
  assert.ok(one.detail.includes(`${PREFIX}.SwitchedOffOneDetail`));
  assert.ok(one.detail.includes(`${PREFIX}.ConvertedOneDetail`));
  assert.ok(!one.message.includes(owner.systemName) && !one.message.includes('Task emptyResults'));
  const told = buildGatheringModeElectionNotice(report({ converted: [converted(1)] }), localized);
  assert.ok(told.message.includes(localized(`${PREFIX}.ConvertedOne`, { count: 1 })));
});

test('with a task switched off the toast is the lead, the switch-off and the pointer alone', () => {
  const notice = buildGatheringModeElectionNotice(
    report({ converted: [converted(1), converted(2)], switchedOff: [switchedOff('emptyResults')] }),
    localized
  );
  const toast = [
    localized(`${PREFIX}.Lead`),
    localized(`${PREFIX}.SwitchedOffOne`, { count: 1 }),
    localized('FABRICATE.Migration.ConsoleDetails'),
  ].join(' ');
  assert.deepEqual([notice.message, notice.severity], [toast, 'warn']);
  assert.ok(notice.detail.includes(`${PREFIX}.ConvertedManyDetail`), 'the detail still tells it');
  const asleep = buildGatheringModeElectionNotice(
    report({ converted: [converted(1)], switchedOff: [inactive(switchedOff('x'))] }),
    localized
  );
  assert.ok(asleep.message.includes(localized(`${PREFIX}.ConvertedOne`, { count: 1 })));
  assert.equal(asleep.severity, 'info', 'an already-inactive switch-off leaves an info toast');
});

test('the lead and the switch-off sentence fit the toast ceiling together, and the detail never asks for a rebuild', () => {
  const { format, lookup } = createLangBackedI18n(fileURLToPath(new URL('..', import.meta.url)));
  for (const form of ['SwitchedOffOne', 'SwitchedOffMany']) {
    const sentence = `${lookup(`${PREFIX}.Lead`)} ${format(`${PREFIX}.${form}`, { count: 999 })}`;
    assert.ok(sentence.length <= 160, `${form}: ${sentence.length}`);
  }
  const english = (key, data) => (typeof lookup(key) === 'string' ? format(key, data) : undefined);
  const notice = buildGatheringModeElectionNotice(
    report({ switchedOff: [switchedOff('limitedRewards')], converted: [converted(1, 1)] }),
    english
  );
  assert.doesNotMatch(notice.detail, /\b(rebuild|delete)\b/i);
});

test("the detail names each task plainly with the callout's reason and mode names", () => {
  const input = report({
    converted: [converted(1, 2), converted(2), converted(3, 0, false)],
    switchedOff: [switchedOff('limitedRewards'), switchedOff('otherMode', 'progressive')],
  });
  const notice = buildGatheringModeElectionNotice(input, localized);
  const system = owner.systemName;
  const task = (entry) => localized(`${PREFIX}.TaskEntry`, { task: entry.taskName, system });
  const off = (entry, reason) =>
    localized(`${PREFIX}.SwitchedOffEntry`, { task: entry.taskName, system, reason });
  const reason = (key, mode) =>
    localized(`${MODE}.SwitchedOff.Reason.${key}`, { old: localized(`${MODE}.${mode}.Label`) });
  assert.ok(notice.message.includes(localized(`${PREFIX}.SwitchedOffMany`, { count: 2 })));
  assert.ok(!notice.message.includes(`${PREFIX}.ConvertedMany`), 'no action, so not in the toast');
  const off3 = input.converted[2];
  const asleep = localized(`${PREFIX}.TaskEntryInactive`, { task: off3.taskName, system });
  const [one, two] = input.converted;
  const [limited, other] = input.switchedOff;
  const lines = [
    localized(`${PREFIX}.SystemsDetail`, {
      names: localized(`${PREFIX}.SystemEntryTie`, {
        system,
        mode: localized(`${MODE}.D100.Label`),
      }),
    }),
    localized(`${PREFIX}.SwitchedOffManyDetail`, {
      count: 2,
      names: [
        off(limited, reason('limitedRewards', 'Routed')),
        off(other, reason('otherMode', 'Progressive')),
      ].join(' '),
    }),
    localized(`${PREFIX}.ConvertedManyDetail`, {
      count: 3,
      names: [task(one), task(two), asleep].join(', '),
    }),
    localized(`${PREFIX}.LeftoverRowsOneDetail`, { count: 1, names: task(one) }),
  ];
  assert.deepEqual(notice.detail.split('\n'), lines);
  assert.ok(notice.detail.includes(owner.systemName), 'names are not HTML-escaped');
  assert.ok(notice.detail.includes(one.taskName));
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
  const { names } = calls.get(`${PREFIX}.ConvertedManyDetail`);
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
      inactive(switchedOff('notAReason', 'notAMode')),
    ],
    converted: [...migrated.converted, converted(9, 0, false)],
  };
  const shipped = buildGatheringModeElectionNotice(input, recording);
  assert.deepEqual(shipped, buildGatheringModeElectionNotice(input, noLocalizer));
  for (const key of requested) assert.equal(typeof lookup(key), 'string', key);
  assert.ok(!requested.has(`${MODE}.SwitchedOff.Reason.notAReason`));
  for (const reason of GATHERING_MODE_SWITCH_OFF_REASONS)
    assert.ok(requested.has(`${MODE}.SwitchedOff.Reason.${reason}`), reason);
  assert.ok(migrated.converted.length === 1 && migrated.switchedOff.length === 3);
});
