/**
 * Progressive's events switch from Readiness: a Progressive system whose rules keep events off
 * raises one optional finding, which names Gathering settings › Rules, opens that tab and focuses
 * the Events switch, writing nothing; System Overview's Validation row opens the same tab.
 */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import { collectGatheringModeIssues } from '../../src/systems/gatheringModeValidation.js';
import { createOverviewDeepLinks } from '../../src/ui/svelte/apps/manager/systemOverviewDeepLinks.js';
import { systemValidationGroups } from '../../src/ui/svelte/apps/manager/systemValidationGroups.js';
import {
  ECONOMY_SERVICES as services,
  fakeStore,
  gatheringSettingsHarness,
  settled,
  snapshotOf,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-progressive-events-readiness-');

let restoreI18n;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

const K = 'FABRICATE.Admin.Manager.GatheringSettings.Findings';
const EVENTS = 'manager-gathering-rule-progressive-events';
const system = { id: 'sys-1', name: 'Wilds', features: { gathering: true } };
const issuesFor = (mode, rules) => {
  const tasks = [{ id: 't1' }];
  const slice = { resolutionMode: mode, tasks, rules };
  return collectGatheringModeIssues(
    { ...system, gatheringCraftingCheck: { enabled: true } },
    { slice, tasks, world: null }
  );
};
const codes = (issues) =>
  issues.map((issue) => issue.code).filter((code) => code === 'progressiveEventsOff');

describe('the events-off finding', () => {
  it('is raised, optional, only for a Progressive system whose rules store false', () => {
    const [issue] = issuesFor('progressive', { progressiveEvents: false });
    assert.equal(issue?.code, 'progressiveEventsOff');
    assert.equal(issue.severity, 'info');
    for (const [mode, rules] of [
      ['progressive', {}],
      ['progressive', undefined],
      ['progressive', { progressiveEvents: 0 }],
      ['d100', { progressiveEvents: false }],
      ['routed', { progressiveEvents: false }],
      ['simple', { progressiveEvents: false }],
    ]) {
      assert.deepEqual(codes(issuesFor(mode, rules)), [], `${mode} ${JSON.stringify(rules)}`);
    }
  });

  it('opens Gathering settings › Rules from System Overview › Validation', () => {
    const opened = [];
    const { selectIssue } = createOverviewDeepLinks({
      openGatheringSection: (...args) => {
        opened.push(args);
      },
    });
    const issues = issuesFor('progressive', { progressiveEvents: false });
    selectIssue(issues[0]);
    assert.deepEqual(opened, [['settings', 'rules']]);
    const text = (key) => key;
    const { groups } = systemValidationGroups({ issues }, { system, text });
    const row = groups
      .flatMap((group) => group.rows)
      .find((entry) => entry.dataAttrs['data-overview-issue'] === 'progressiveEventsOff');
    assert.equal(row.viewLabel, 'FABRICATE.Admin.Manager.SystemOverview.LinkGatheringRules');
  });

  it('opens Rules and focuses the Events switch from Readiness, writing nothing', async () => {
    const { store } = fakeStore({ resolutionMode: 'progressive' });
    const writes = [];
    store.updateGatheringRules = (...args) => {
      writes.push(args);
      return true;
    };
    const opened = [];
    const issues = issuesFor('progressive', { progressiveEvents: false });
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store,
      snapshot: { ...snapshotOf(issues), rules: { progressiveEvents: false } },
      onOpenIssue: (issue) => {
        opened.push(issue.code);
      },
    });
    const finding = root.querySelector('[data-gathering-readiness-finding="progressiveEventsOff"]');
    assert.equal(finding?.dataset.gatheringReadinessSeverity, 'info');
    const where = finding.querySelector('.manager-callout-item-text')?.textContent.trim();
    assert.equal(where, rendered(`${K}.WhereRules`));
    const button = finding.querySelector('[data-gathering-readiness-open="rules"]');
    assert.equal(button?.textContent.trim(), rendered(`${K}.OpenEventsSwitch`));
    await settled(() => button.click());
    await settled(() => {});
    assert.ok(root.querySelector('[data-gathering-settings-panel="rules"]'), 'Rules is open');
    assert.equal(document.activeElement?.id, EVENTS, 'the Events switch has focus');
    assert.equal(document.activeElement.getAttribute('aria-checked'), 'false');
    assert.deepEqual(opened, [], 'the page handles it, so the host opens nothing');
    assert.deepEqual(writes, [], 'and nothing is written');
  });
});
