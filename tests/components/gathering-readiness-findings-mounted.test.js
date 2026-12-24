/** Gathering settings' Readiness findings, mounted in the tab view: the count chips, each finding's
 * title, body and place, and the Open buttons that follow System Overview's deep links. */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  ECONOMY_SERVICES as services,
  gatheringSettingsHarness,
  settled,
  snapshotOf,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-readiness-findings-');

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
const ENV = {
  kind: 'environment',
  code: 'noScene',
  severity: 'warning',
  entityId: 'env-1',
  environmentId: 'env-1',
  entityName: 'Thicket',
};
const IN_ENV = {
  kind: 'task',
  code: 'taskNoDescription',
  severity: 'info',
  entityId: 'task-1',
  environmentId: 'env-2',
  entityName: 'Forage',
};
const TASK = {
  kind: 'task',
  entityKind: 'gatheringTask',
  code: 'taskSwitchedOff',
  severity: 'warning',
  entityId: 'task-9',
  entityName: 'Fronds',
};
const CHECK = {
  kind: 'system',
  entityKind: 'gatheringCheck',
  code: 'gatheringCheckOff',
  severity: 'critical',
  entityName: 'Wilds',
};
const LIBRARY = {
  kind: 'system',
  entityKind: 'gatheringLibrary',
  code: 'noEnabledGatheringTask',
  severity: 'warning',
  entityName: 'Wilds',
};
const UNKNOWN = { kind: 'system', entityKind: 'gatheringWhatever', code: 'odd', severity: 'info' };
const RECIPE = { kind: 'recipe', code: 'noName', severity: 'critical', entityId: 'r1' };

const findings = (root) => [...root.querySelectorAll('[data-gathering-readiness-finding]')];
const byCode = (root, code) => root.querySelector(`[data-gathering-readiness-finding="${code}"]`);
const chip = (root, severity) =>
  root.querySelector(`[data-gathering-readiness-count="${severity}"]`);
const part = (node, name) => node?.querySelector(`.manager-callout-${name}`)?.textContent.trim();
const openOf = (node) => node?.querySelector('[data-gathering-readiness-open]');

/** A snapshot whose environments name `env-2` Frostmark. */
const snapshotWith = (issues) => ({
  ...snapshotOf(issues),
  environments: [
    { id: 'env-1', name: 'Thicket' },
    { id: 'env-2', name: 'Frostmark' },
  ],
});

describe('Readiness findings count chips', () => {
  it('counts and orders the gathering findings, the critical one beside the Blocked headline', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([ENV, RECIPE, TASK, CHECK]),
    });
    assert.deepEqual(
      findings(root).map((node) => node.dataset.gatheringReadinessSeverity),
      ['critical', 'warning', 'warning']
    );
    assert.equal(
      chip(root, 'critical').textContent.trim(),
      rendered(`${K}.CriticalOne`, { count: 1 })
    );
    const headline = root.querySelector('[data-gathering-snapshot-headline]');
    assert.equal(headline.dataset.gatheringSnapshotHeadline, 'danger');
    const blocked = rendered('FABRICATE.Admin.Manager.GatheringSnapshot.BlockedBelowOne', {
      count: 1,
    });
    assert.equal(part(headline, 'text'), blocked, 'the headline counts the same one finding');
  });

  it('tones a chip above zero only, keeping its glyph and label at zero, singular included', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([ENV]),
    });
    const tones = ['critical', 'warning', 'info'].map((severity) => [
      severity,
      ['danger', 'warning', 'info', 'neutral'].find((tone) =>
        chip(root, severity).classList.contains(`is-${tone}`)
      ),
      Boolean(chip(root, severity).querySelector('i')),
    ]);
    assert.deepEqual(tones, [
      ['critical', 'neutral', true],
      ['warning', 'warning', true],
      ['info', 'neutral', true],
    ]);
    assert.equal(
      chip(root, 'warning').textContent.trim(),
      rendered(`${K}.WarningOne`, { count: 1 })
    );
    assert.equal(
      chip(root, 'info').textContent.trim(),
      rendered(`${K}.OptionalOther`, { count: 0 })
    );
  });
});

describe('Readiness finding cards', () => {
  it("titles a record's finding with its name over the Validation sentence, and names only its kind of place", async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([ENV, CHECK, UNKNOWN]),
    });
    const env = byCode(root, ENV.code);
    assert.equal(part(env, 'title'), 'Thicket');
    assert.equal(
      part(env, 'text'),
      rendered('FABRICATE.Admin.Manager.SystemOverview.IssueNoScene')
    );
    assert.equal(part(env, 'item-text'), rendered(`${K}.WhereEnvironment`));
    const check = byCode(root, CHECK.code);
    assert.ok(!part(check, 'text'), 'a finding about no record has no body');
    assert.ok(part(check, 'title'), 'its sentence is the title');
    const odd = byCode(root, UNKNOWN.code);
    assert.ok(!odd.querySelector('.manager-callout-items'), 'an unknown link key names no place');
  });

  it('opens every finding through its deep link, the check and the Tasks library included', async () => {
    const opened = [];
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([CHECK, ENV, TASK, LIBRARY, IN_ENV, UNKNOWN]),
      onOpenIssue: (issue) => {
        opened.push(issue.code);
      },
    });
    const kinds = findings(root).map((node) => [
      node.dataset.gatheringReadinessFinding,
      openOf(node)?.dataset.gatheringReadinessOpen ?? null,
    ]);
    assert.deepEqual(kinds, [
      [CHECK.code, 'check'],
      [ENV.code, 'environment'],
      [TASK.code, 'task'],
      [LIBRARY.code, 'tasks'],
      [IN_ENV.code, 'environment'],
      [UNKNOWN.code, null],
    ]);
    for (const node of findings(root)) {
      const button = openOf(node);
      if (button) await settled(() => button.click());
    }
    assert.deepEqual(opened, [CHECK.code, ENV.code, TASK.code, LIBRARY.code, IN_ENV.code]);
  });

  it('names an Open button by its record, containing its visible text', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([ENV, IN_ENV, TASK, CHECK]),
      onOpenIssue: () => {},
    });
    const named = (code) => {
      const button = openOf(byCode(root, code));
      const visible = button.textContent.trim();
      const name = button.getAttribute('aria-label') ?? visible;
      assert.ok(name.includes(visible), `${code}: the name contains the visible text`);
      return name;
    };
    const openNamed = (action, name) =>
      rendered(`${K}.OpenNamed`, { action: rendered(`${K}.${action}`), name });
    assert.equal(named(ENV.code), openNamed('OpenEnvironment', 'Thicket'));
    assert.equal(named(IN_ENV.code), openNamed('OpenEnvironment', 'Frostmark'), 'its environment');
    assert.equal(named(TASK.code), openNamed('OpenTask', 'Fronds'));
    assert.equal(named(CHECK.code), rendered(`${K}.OpenCheck`));
  });

  it('draws no Open button while the host gives no opener', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotWith([ENV, CHECK]),
      onOpenIssue: undefined,
    });
    assert.equal(findings(root).length, 2);
    assert.ok(!root.querySelector('[data-gathering-readiness-open]'));
  });
});
