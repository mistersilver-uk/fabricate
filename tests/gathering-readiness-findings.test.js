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

  it('opens an environment issue, and a task inside one, through its environment', () => {
    const { findings } = gatheringReadinessFindings({ issues: [ENV_SCENE, TASK_IN_ENV] }, text);
    assert.deepEqual(
      findings.map((row) => row.open),
      [
        { kind: 'environment', id: 'env-1', label: `${K}.OpenEnvironment` },
        { kind: 'environment', id: 'env-2', label: `${K}.OpenEnvironment` },
      ]
    );
  });

  it("opens a gathering task's own issue in the task editor, and a check issue not at all", () => {
    const { findings } = gatheringReadinessFindings({ issues: [SWITCHED_OFF, CHECK_OFF] }, text);
    const byCode = Object.fromEntries(findings.map((row) => [row.code, row.open]));
    assert.deepEqual(byCode[SWITCHED_OFF.code], {
      kind: 'task',
      id: 'task-9',
      label: `${K}.OpenTask`,
    });
    assert.equal(byCode[CHECK_OFF.code], null);
  });

  it('says where each finding lives, by the record it opens, with its name', () => {
    const { findings } = gatheringReadinessFindings(
      { issues: [ENV_SCENE, SWITCHED_OFF, CHECK_OFF] },
      text
    );
    assert.deepEqual(
      findings.map((row) => row.where),
      [
        { icon: 'fas fa-dice-d20', text: `${K}.WhereCheck{"name":"Herbalism"}` },
        { icon: 'fas fa-tree', text: `${K}.WhereEnvironment{"name":"Shadow Thicket"}` },
        { icon: 'fas fa-person-hiking', text: `${K}.WhereTask{"name":"Cut Icecap Fronds"}` },
      ]
    );
  });

  it('titles a finding with the Validation sentence for its code', () => {
    const { findings } = gatheringReadinessFindings({ issues: [ENV_SCENE] }, text);
    assert.equal(findings[0].title, 'FABRICATE.Admin.Manager.SystemOverview.IssueNoScene');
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
