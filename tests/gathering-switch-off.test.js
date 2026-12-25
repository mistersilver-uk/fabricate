/**
 * Tasks a mode conversion switched off: the one marker reading, the copy for every reason, the
 * system validation finding and where it links, and the editor's validation row.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { collectGatheringModeIssues } from '../src/systems/gatheringModeValidation.js';
import { switchOffMarkerOf } from '../src/systems/gatheringSwitchOffMarker.js';
import { gatheringModeChangeInput } from '../src/systems/manager/gatheringModeChange.js';
import * as copy from '../src/ui/svelte/apps/manager/gathering-task/gatheringSwitchOffCopy.js';
import { gatheringTaskValidation } from '../src/ui/svelte/apps/manager/gathering-task/gatheringTaskReadiness.js';
import { createOverviewDeepLinks } from '../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';
import { systemValidationGroups } from '../src/ui/svelte/apps/manager/systemValidationGroups.js';

import { installKeyedI18n, localized, rendered } from './helpers/localizedCopy.js';

const NS = 'FABRICATE.Admin.Manager.GatheringMode.SwitchedOff.';
const label = (mode) => localized(`FABRICATE.Admin.Manager.GatheringMode.${mode}.Label`);
const STRAIGHT = localized('FABRICATE.Admin.Manager.Environment.Tasks.Resolution.Straight');
let restore;
before(() => (restore = installKeyedI18n({ fillSlots: true })));
after(() => restore());

const callout = (marker, mode, ready = false) =>
  copy.switchOffCallout({ taskName: 'Cut', systemName: 'Herbs', mode, marker, ready });
const data = (mode) => ({ task: 'Cut', system: 'Herbs', mode });
const head = (mode) => [rendered(`${NS}Lead`, data(mode)), rendered(`${NS}Now`, data(mode))];

describe('switchOffMarkerOf', () => {
  it('reads a marker only with a nonempty mode and reason', () => {
    assert.deepEqual(switchOffMarkerOf({ modeSwitchOff: { mode: 'routed', reason: 'x' } }), {
      mode: 'routed',
      reason: 'x',
    });
    for (const raw of [null, 'x', {}, { mode: 'routed' }, { mode: ' ', reason: 'x' }]) {
      assert.equal(switchOffMarkerOf({ modeSwitchOff: raw }), null, JSON.stringify(raw));
    }
  });
});

describe('the mode change confirmation', () => {
  it('reads switch-off markers through the one marker check', () => {
    const results = [{ id: 'g', name: 'Success', results: [{ componentId: 'c1', quantity: 1 }] }];
    const task = (id, modeSwitchOff) => ({ id, name: id, resultGroups: results, modeSwitchOff });
    const input = gatheringModeChangeInput({
      tasks: [task('marked', { mode: 'routed', reason: 'otherMode' }), task('malformed', 'x')],
      fromMode: 'routed',
      toMode: 'simple',
      system: { gatheringCraftingCheck: { enabled: true } },
    });
    assert.deepEqual(input.switchedOff, ['marked']);
    assert.deepEqual(input.ready, ['malformed'], 'a malformed marker leaves the task live');
  });
});

describe('switch-off callout', () => {
  it('gives each d100 conversion reason its own sentence and its own next step', () => {
    const reasons = copy.SWITCH_OFF_REASONS.filter((reason) => reason !== 'otherMode');
    assert.equal(reasons.length, 6);
    const D100 = label('D100');
    for (const reason of reasons) {
      assert.equal(
        callout({ mode: 'straight', reason }, 'd100'),
        [
          ...head(D100),
          rendered(`${NS}Reason.${reason}`, { old: STRAIGHT }),
          rendered(`${NS}Next.${reason}`, data(D100)),
        ].join(' '),
        reason
      );
    }
  });

  it('calls results kept and unused only where the mode pair keeps them apart', () => {
    const routed = { mode: 'routed', reason: 'otherMode' };
    const D100 = label('D100');
    const SIMPLE = label('Simple');
    assert.equal(
      callout(routed, 'd100'),
      [
        ...head(D100),
        rendered(`${NS}Reason.otherMode`, { old: label('Routed') }),
        localized(`${NS}Unused`),
        rendered(`${NS}Next.addResults`, data(D100)),
      ].join(' ')
    );
    assert.equal(
      callout(routed, 'simple'),
      [
        ...head(SIMPLE),
        rendered(`${NS}Reason.otherMode`, { old: label('Routed') }),
        rendered(`${NS}Next.fitResults`, data(SIMPLE)),
      ].join(' ')
    );
  });

  it('gives a d100 reason the mode-neutral step once the system uses another mode', () => {
    const SIMPLE = label('Simple');
    assert.ok(
      callout({ mode: 'straight', reason: 'emptyResults' }, 'simple').endsWith(
        rendered(`${NS}Next.fitResults`, data(SIMPLE))
      )
    );
  });

  it('once ready, names no reason and no step', () => {
    const SIMPLE = label('Simple');
    assert.equal(
      callout({ mode: 'routed', reason: 'otherMode' }, 'simple', true),
      [...head(SIMPLE), rendered(`${NS}Ready`, data(SIMPLE))].join(' ')
    );
  });

  it('drops a reason it does not name', () => {
    assert.equal(copy.switchOffReason({ mode: 'routed', reason: 'environmentDropRate' }), '');
    assert.equal(copy.switchOffReason(null), '');
  });
});

describe('switch-off notice and hints', () => {
  it('reads in its one and many forms, and only for a count', () => {
    assert.equal(copy.switchedOffNotice(0), null);
    for (const missing of [undefined, null, NaN, -1]) {
      assert.equal(copy.switchedOffNotice(missing), null, String(missing));
    }
    assert.deepEqual(copy.switchedOffNotice(1), {
      title: localized(`${NS}NoticeOne`),
      detail: localized(`${NS}NoticeDetailOne`),
      actionLabel: localized(`${NS}ShowIt`),
    });
    assert.deepEqual(copy.switchedOffNotice(3), {
      title: rendered(`${NS}NoticeMany`, { count: 3 }),
      detail: localized(`${NS}NoticeDetailMany`),
      actionLabel: localized(`${NS}ShowThem`),
    });
    assert.equal(copy.switchOffSwitchHint(true), localized(`${NS}ReadyHint`));
    assert.equal(copy.switchOffSwitchHint(false), localized(`${NS}WaitingHint`));
  });
});

const stored = (tasks, mode = 'routed') => ({
  slice: { resolutionMode: mode, tasks },
  tasks,
  world: null,
});
const system = { id: 's1', name: 'Herbs', features: { gathering: true } };
const marked = { id: 't1', name: 'Cut', modeSwitchOff: { mode: 'routed', reason: 'otherMode' } };

describe('collectGatheringModeIssues', () => {
  it('raises one warning per well-formed marker, linked to its editor', () => {
    const malformed = { id: 't3', modeSwitchOff: { reason: 'otherMode' } };
    const issues = collectGatheringModeIssues(system, stored([marked, { id: 't2' }, malformed]));
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.severity, issue.entityKind, issue.entityId]),
      [['taskSwitchedOff', 'warning', 'gatheringTask', 't1']]
    );
  });

  it('warns, with gathering on and its mode stored, when no task is enabled', () => {
    const codes = (tasks) => collectGatheringModeIssues(system, stored(tasks)).map((i) => i.code);
    const off = { ...marked, enabled: false };
    assert.deepEqual(codes([off, { id: 't2', enabled: false }]), [
      'taskSwitchedOff',
      'noEnabledGatheringTask',
    ]);
    assert.deepEqual(codes([]), ['noEnabledGatheringTask']);
    assert.deepEqual(codes([off, { id: 't2' }]), ['taskSwitchedOff']);
    const [issue] = collectGatheringModeIssues(system, stored([]));
    assert.deepEqual(
      [issue.kind, issue.severity, issue.entityKind],
      ['system', 'warning', 'gatheringLibrary']
    );
  });

  it('raises nothing for a system with no stored mode, whatever its tasks carry', () => {
    const legacy = { slice: { tasks: [marked] }, tasks: [marked], world: null };
    assert.deepEqual(collectGatheringModeIssues(system, legacy), []);
    assert.deepEqual(collectGatheringModeIssues(system, null), []);
    const off = { ...system, features: { gathering: false } };
    assert.deepEqual(collectGatheringModeIssues(off, stored([marked])), []);
  });
});

describe('switch-off navigation', () => {
  it('lists the finding in its group with a link that opens the task editor', () => {
    const opened = [];
    const { selectIssue } = createOverviewDeepLinks({
      editGatheringTask: (id) => {
        opened.push(id);
      },
    });
    const [issue] = collectGatheringModeIssues(system, stored([marked]));
    selectIssue(issue);
    assert.deepEqual(opened, ['t1']);
    const text = (key) => key;
    const { groups } = systemValidationGroups({ issues: [issue] }, { system, text });
    const rows = groups.flatMap((group) => group.rows);
    const row = rows.find((entry) => entry.dataAttrs['data-overview-issue'] === 'taskSwitchedOff');
    assert.ok(row, 'the finding has a row');
    assert.equal(row.viewLabel, 'FABRICATE.Admin.Manager.SystemOverview.LinkTask');
    assert.equal(row.detail, 'FABRICATE.Admin.Manager.SystemOverview.IssueTaskSwitchedOff');
  });

  it('links the no-enabled-task finding to the Tasks library', () => {
    const opened = [];
    const { selectIssue } = createOverviewDeepLinks({
      openGatheringSection: (tab) => {
        opened.push(tab);
      },
    });
    const [issue] = collectGatheringModeIssues(system, stored([]));
    selectIssue(issue);
    assert.deepEqual(opened, ['tasks']);
    const text = (key) => key;
    const { groups } = systemValidationGroups({ issues: [issue] }, { system, text });
    const row = groups
      .flatMap((group) => group.rows)
      .find((entry) => entry.dataAttrs['data-overview-issue'] === 'noEnabledGatheringTask');
    assert.equal(row.viewLabel, 'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringTasks');
  });

  it('adds a warning row in the editor that points at the Active switch', () => {
    const text = (key, fallback) => fallback ?? key;
    const context = { task: marked, mode: 'simple', switchedOff: true };
    const { groups, counts } = gatheringTaskValidation(context, text);
    const row = groups.flatMap((group) => group.rows).find((entry) => entry.id === 'switchedOff');
    assert.deepEqual(
      [row.group, row.status, row.target, row.focusTarget],
      ['overview', 'warn', 'overview', 'gathering-task-enabled']
    );
    assert.equal(counts.warnings, 1);
    const legacy = gatheringTaskValidation({ task: marked, mode: 'simple' }, text);
    assert.equal(legacy.counts.warnings, 0, 'no stored mode, no row');
  });
});
