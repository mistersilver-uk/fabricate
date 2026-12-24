/** Gathering settings' Readiness findings model: which issues it lists, their order, counts,
 * where each lives and what opens it. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gatheringReadinessFindings } from '../src/ui/svelte/apps/manager/gathering-settings/gatheringReadinessFindings.js';
import { gatheringSystemSnapshot } from '../src/ui/svelte/apps/manager/gathering-settings/gatheringSystemSnapshot.js';

/** A keyed stand-in: each word is its key and its data, so a swapped key or slot shows. */
const text = (key, _fallback, data) => (data ? `${key}${JSON.stringify(data)}` : key);
const K = 'FABRICATE.Admin.Manager.GatheringSettings.Findings';

const ENV_SCENE = {
  kind: 'environment',
  code: 'noScene',
  severity: 'warning',
  entityId: 'env-1',
  environmentId: 'env-1',
  entityName: 'Shadow Thicket',
};
const TASK_IN_ENV = {
  kind: 'task',
  code: 'taskNoDescription',
  severity: 'info',
  entityId: 'task-1',
  environmentId: 'env-2',
  entityName: 'Forage',
};
const SWITCHED_OFF = {
  kind: 'task',
  entityKind: 'gatheringTask',
  code: 'taskSwitchedOff',
  severity: 'warning',
  entityId: 'task-9',
  entityName: 'Cut Icecap Fronds',
};
const CHECK_OFF = {
  kind: 'system',
  entityKind: 'gatheringCheck',
  code: 'gatheringCheckOff',
  severity: 'critical',
  entityId: null,
  entityName: 'Herbalism',
};
const RECIPE = { kind: 'recipe', code: 'noName', severity: 'critical', entityId: 'r1' };

describe('gatheringReadinessFindings', () => {
  it('lists only gathering issues, critical first, then warning, then info', () => {
    const issues = [TASK_IN_ENV, ENV_SCENE, RECIPE, CHECK_OFF, SWITCHED_OFF];
    const { findings, counts } = gatheringReadinessFindings({ issues }, text);
    assert.deepEqual(
      findings.map((row) => [row.code, row.severity, row.tone]),
      [
        [CHECK_OFF.code, 'critical', 'danger'],
        [ENV_SCENE.code, 'warning', 'warning'],
        [SWITCHED_OFF.code, 'warning', 'warning'],
        [TASK_IN_ENV.code, 'info', 'info'],
      ]
    );
    assert.deepEqual(counts, { critical: 1, warning: 2, info: 1 });
  });

  it('counts the same issues the snapshot headline does', () => {
    const issues = [TASK_IN_ENV, ENV_SCENE, RECIPE];
    const { findings } = gatheringReadinessFindings({ issues }, text);
    const snapshot = gatheringSystemSnapshot({
      validation: { issues },
      resolution: { mode: 'd100', source: 'system' },
      slice: { tasks: [{ id: 't', enabled: true }] },
      environments: [{ id: 'e', enabled: true }],
      environmentTaskCounts: { e: { availableTaskCount: 1 } },
      text,
    });
    const worth = 'FABRICATE.Admin.Manager.GatheringSnapshot.WorthOther';
    assert.ok(snapshot.headline.text.includes(`${worth}{"count":${findings.length}}`));
  });

  it('opens an environment issue, and a task inside one, through its environment, named', () => {
    const places = [{ id: 'env-2', name: 'Frostmark' }];
    const { findings } = gatheringReadinessFindings(
      { issues: [ENV_SCENE, TASK_IN_ENV] },
      text,
      places
    );
    const named = (name) =>
      `${K}.OpenNamed${JSON.stringify({ action: `${K}.OpenEnvironment`, name })}`;
    assert.deepEqual(
      findings.map((row) => row.open),
      [
        { kind: 'environment', label: `${K}.OpenEnvironment`, ariaLabel: named('Shadow Thicket') },
        { kind: 'environment', label: `${K}.OpenEnvironment`, ariaLabel: named('Frostmark') },
      ]
    );
  });

  it('opens a gathering task, the gathering check and the Tasks library by their own links', () => {
    const LIBRARY = {
      ...CHECK_OFF,
      entityKind: 'gatheringLibrary',
      code: 'noEnabledGatheringTask',
    };
    const { findings } = gatheringReadinessFindings(
      { issues: [SWITCHED_OFF, CHECK_OFF, LIBRARY] },
      text
    );
    const byCode = Object.fromEntries(findings.map((row) => [row.code, row.open]));
    assert.equal(byCode[SWITCHED_OFF.code].kind, 'task');
    assert.deepEqual(byCode[CHECK_OFF.code], {
      kind: 'check',
      label: `${K}.OpenCheck`,
      ariaLabel: `${K}.OpenCheck`,
    });
    assert.deepEqual(byCode[LIBRARY.code], {
      kind: 'tasks',
      label: `${K}.OpenTasks`,
      ariaLabel: `${K}.OpenTasks`,
    });
  });

  it('opens nothing where the link has no record: a task issue with no environment', () => {
    const orphan = { ...TASK_IN_ENV, environmentId: null };
    const { findings } = gatheringReadinessFindings({ issues: [orphan] }, text);
    assert.equal(findings[0].open, null);
  });

  it('names only the kind of place each finding lives in, and none for an unknown link key', () => {
    const UNKNOWN = { kind: 'system', entityKind: 'gatheringOther', code: 'odd', severity: 'info' };
    const { findings } = gatheringReadinessFindings(
      { issues: [ENV_SCENE, SWITCHED_OFF, CHECK_OFF, UNKNOWN] },
      text
    );
    assert.deepEqual(
      findings.map((row) => row.where),
      [
        { icon: 'fas fa-dice-d20', text: `${K}.WhereCheck` },
        { icon: 'fas fa-tree', text: `${K}.WhereEnvironment` },
        { icon: 'fas fa-person-hiking', text: `${K}.WhereTask` },
        null,
      ]
    );
  });

  it("titles a record's finding with its name over the Validation sentence, else the sentence", () => {
    const { findings } = gatheringReadinessFindings({ issues: [ENV_SCENE, CHECK_OFF] }, text);
    const sentence = 'FABRICATE.Admin.Manager.SystemOverview.IssueNoScene';
    const byCode = Object.fromEntries(findings.map((row) => [row.code, row]));
    assert.deepEqual([byCode.noScene.title, byCode.noScene.text], ['Shadow Thicket', sentence]);
    assert.equal(byCode.gatheringCheckOff.text, '');
    assert.notEqual(byCode.gatheringCheckOff.title, 'Herbalism', 'the check is no record');
  });

  it('opens an event issue through its environment, titled and placed as an event', () => {
    const EVENT = {
      kind: 'event',
      code: 'eventNoOutcome',
      severity: 'warning',
      entityId: 'event-1',
      environmentId: 'env-2',
      entityName: 'Wolf Pack',
    };
    const places = [{ id: 'env-2', name: 'Frostmark' }];
    const [row] = gatheringReadinessFindings({ issues: [EVENT] }, text, places).findings;
    assert.equal(row.title, 'Wolf Pack');
    assert.notEqual(row.text, '', 'the Validation sentence is the body');
    assert.deepEqual(row.where?.text, `${K}.WhereEvent`);
    assert.deepEqual(row.open, {
      kind: 'environment',
      label: `${K}.OpenEnvironment`,
      ariaLabel: `${K}.OpenNamed${JSON.stringify({ action: `${K}.OpenEnvironment`, name: 'Frostmark' })}`,
    });
  });

  it('titles the Tasks library finding with its sentence and places it in the Tasks library', () => {
    const LIBRARY = {
      ...CHECK_OFF,
      entityKind: 'gatheringLibrary',
      code: 'noEnabledGatheringTask',
    };
    const [row] = gatheringReadinessFindings({ issues: [LIBRARY] }, text).findings;
    assert.notEqual(row.title, 'Herbalism', 'the library is no record');
    assert.equal(row.text, '');
    assert.equal(row.where?.text, `${K}.WhereTasks`);
    assert.equal(row.open?.kind, 'tasks');
  });

  it('reads an unknown or a missing severity as info, toned, counted and ordered as info', () => {
    const odd = { ...ENV_SCENE, code: 'oddSeverity', severity: 'urgent' };
    const bare = { ...SWITCHED_OFF, code: 'noSeverity' };
    delete bare.severity;
    const { findings, counts } = gatheringReadinessFindings(
      { issues: [odd, bare, CHECK_OFF] },
      text
    );
    assert.deepEqual(
      findings.map((row) => [row.code, row.severity, row.tone]),
      [
        [CHECK_OFF.code, 'critical', 'danger'],
        ['oddSeverity', 'info', 'info'],
        ['noSeverity', 'info', 'info'],
      ]
    );
    assert.deepEqual(counts, { critical: 1, warning: 0, info: 2 });
  });

  it('reads no report, or one with no issues, as nothing to list', () => {
    for (const validation of [null, {}, { issues: 'x' }, { issues: [] }]) {
      assert.deepEqual(gatheringReadinessFindings(validation, text), {
        counts: { critical: 0, warning: 0, info: 0 },
        findings: [],
      });
    }
  });
});
