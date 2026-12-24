/** Gathering settings' tab shell, mounted: Readiness first, each tab's panel, a staged mode that
 * survives a tab switch and writes nothing until it is saved, and the Readiness findings. */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  ECONOMY_SERVICES as services,
  fakeStore,
  gatheringSettingsHarness,
  realStore,
  settled,
  snapshotOf,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n, rendered } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-settings-tabs-');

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

const tab = (root, id) => root.querySelector(`#manager-gathering-settings-tab-${id}`);
const shown = (root) => root.querySelector('[data-gathering-settings-panel]');
const panel = (root) => root.querySelector('[data-gathering-mode-change]');
const card = (root, mode) => root.querySelector(`[data-gathering-mode-option="${mode}"]`);
const selected = (root) =>
  root.querySelector('[data-gathering-settings-tab][aria-selected="true"]')?.dataset
    .gatheringSettingsTab;

describe('Gathering settings tabs', () => {
  it('opens on Readiness, with its tab and panel tied together', async () => {
    const root = await harness.mount({ services, systemId: 'sys-1', store: null });
    assert.deepEqual(
      [...root.querySelectorAll('[data-gathering-settings-tab]')].map(
        (node) => node.dataset.gatheringSettingsTab
      ),
      ['readiness', 'economy', 'conditions']
    );
    assert.equal(selected(root), 'readiness');
    assert.equal(shown(root).id, 'manager-gathering-settings-panel-readiness');
    assert.equal(shown(root).getAttribute('aria-labelledby'), tab(root, 'readiness').id);
    assert.equal(root.querySelectorAll('[data-gathering-settings-panel]').length, 1);
  });

  it('shows the economy on Economy and the condition panels on Conditions', async () => {
    const root = await harness.mount({ services, systemId: 'sys-1', store: null });
    await settled(() => tab(root, 'economy').click());
    assert.equal(shown(root).dataset.gatheringSettingsPanel, 'economy');
    assert.ok(shown(root).querySelector('[data-gathering-economy-view]'), 'the economy');
    assert.ok(!root.querySelector('[data-gathering-mode-section]'), 'no mode cards there');
    await settled(() => tab(root, 'conditions').click());
    assert.equal(shown(root).dataset.gatheringSettingsPanel, 'conditions');
    const note = shown(root).querySelector('[data-gathering-conditions-note]');
    assert.equal(note?.dataset.calloutTone, 'neutral', 'a neutral note');
    assert.ok(shown(root).querySelector('.manager-gathering-settings'), 'the panels grid');
    assert.ok(!root.querySelector('[data-gathering-economy-view]'), 'one panel at a time');
  });

  it('goes back to Readiness when the system changes', async () => {
    const root = await harness.mount({ services, systemId: 'sys-1', store: null });
    await settled(() => tab(root, 'conditions').click());
    await settled(() => harness.setProps({ systemId: 'sys-2' }));
    assert.equal(selected(root), 'readiness');
    await settled(() => harness.setProps({ systemId: 'sys-1' }));
    assert.equal(selected(root), 'readiness', 'the old system does not bring its tab back');
  });
});

describe('Gathering settings staged mode across tabs', () => {
  it('keeps a staged mode through a tab switch, writing nothing', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    const root = await harness.mount({ services, systemId: 'sys-1', store });
    await settled(() => card(root, 'routed').click());
    await settled(() => tab(root, 'economy').click());
    assert.ok(!panel(root), 'the staged panel is not on Economy');
    await settled(() => tab(root, 'readiness').click());
    assert.ok(panel(root), 'the staged panel is back on Readiness');
    assert.ok(card(root, 'routed').classList.contains('is-active'), 'with its card chosen');
    assert.deepEqual(calls.save, [], 'nothing was written');
  });

  it('writes nothing on Keep, a tab switch, a system switch or unmount', async () => {
    const { settings, systemWrites, store } = await realStore();
    const before = structuredClone(settings.gatheringConfig);
    const root = await harness.mount({ services, systemId: 'sys-1', store });
    await settled(() => card(root, 'progressive').click());
    await settled(() => panel(root).querySelector('[data-mode-change-keep]').click());
    assert.ok(!panel(root), 'Keep discards the staged mode');
    await settled(() => card(root, 'simple').click());
    await settled(() => tab(root, 'conditions').click());
    await settled(() => harness.setProps({ systemId: 'sys-2' }));
    await settled(() => harness.setProps({ systemId: 'sys-1' }));
    assert.ok(!panel(root), 'a system switch discards it');
    await settled(() => card(root, 'routed').click());
    harness.remount();
    await settled(() => {});
    assert.deepEqual(settings.gatheringConfig, before, 'the gathering config is untouched');
    assert.deepEqual(systemWrites, [], 'and so is the system');
  });

  it('writes the mode exactly once on Save, after a tab switch', async () => {
    const { settings, store } = await realStore();
    const root = await harness.mount({ services, systemId: 'sys-1', store });
    let writes = 0;
    const setSetting = store.setGatheringSystemMode;
    store.setGatheringSystemMode = (request) => ((writes += 1), setSetting(request));
    await settled(() => card(root, 'routed').click());
    await settled(() => tab(root, 'economy').click());
    await settled(() => tab(root, 'readiness').click());
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    await settled(() => {});
    assert.equal(writes, 1);
    assert.equal(settings.gatheringConfig.systems['sys-1'].resolutionMode, 'routed');
    assert.equal(settings.gatheringConfig.systems['sys-2'].resolutionMode, 'simple');
  });
});

describe('Gathering settings Readiness findings', () => {
  const ENV = {
    kind: 'environment',
    code: 'noScene',
    severity: 'warning',
    entityId: 'env-1',
    environmentId: 'env-1',
    entityName: 'Thicket',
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
  const RECIPE = { kind: 'recipe', code: 'noName', severity: 'critical', entityId: 'r1' };
  const findings = (root) => [...root.querySelectorAll('[data-gathering-readiness-finding]')];
  const count = (root, severity) =>
    root.querySelector(`[data-gathering-readiness-count="${severity}"]`)?.textContent.trim();

  it('counts and orders the gathering findings, leaving others out', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotOf([ENV, RECIPE, TASK, CHECK]),
    });
    assert.deepEqual(
      findings(root).map((node) => [
        node.dataset.gatheringReadinessFinding,
        node.dataset.gatheringReadinessSeverity,
      ]),
      [
        [CHECK.code, 'critical'],
        [ENV.code, 'warning'],
        [TASK.code, 'warning'],
      ]
    );
    const K = 'FABRICATE.Admin.Manager.GatheringSettings.Findings';
    assert.equal(count(root, 'critical'), rendered(`${K}.CriticalOne`, { count: 1 }));
    assert.equal(count(root, 'warning'), rendered(`${K}.WarningOther`, { count: 2 }));
    assert.equal(count(root, 'info'), rendered(`${K}.OptionalOther`, { count: 0 }));
    assert.ok(!root.querySelector('[data-gathering-readiness-none]'));
  });

  it('opens a finding through the host, and draws no open button the host cannot serve', async () => {
    const opened = [];
    const opener = (kind) => (id) => {
      opened.push([kind, id]);
    };
    const openers = { environment: opener('environment'), task: opener('task') };
    const snapshot = snapshotOf([ENV, TASK, CHECK]);
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot,
      openers,
    });
    const open = (node) => node.querySelector('[data-gathering-readiness-open]');
    const [check, env, task] = findings(root);
    assert.ok(!open(check), 'a check finding opens nothing');
    await settled(() => open(env).click());
    await settled(() => open(task).click());
    assert.deepEqual(opened, [
      ['environment', 'env-1'],
      ['task', 'task-9'],
    ]);
    await settled(() =>
      harness.setProps({ openers: { environment: openers.environment }, snapshot })
    );
    assert.ok(open(findings(root)[1]), 'environments still open');
    assert.ok(!open(findings(root)[2]), 'a task does not, with no task opener');
  });

  it('says there is nothing to look at when the system has no gathering findings', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotOf([RECIPE]),
    });
    assert.deepEqual(findings(root), []);
    const none = root.querySelector('[data-gathering-readiness-none]');
    assert.equal(none?.dataset.calloutTone, 'success');
  });

  it('shows the page copy of the headline on Readiness only', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotOf([CHECK]),
    });
    const page = '[data-gathering-snapshot-headline-placement="page"]';
    const headline = shown(root).querySelector(`${page} [data-gathering-snapshot-headline]`);
    assert.equal(headline?.dataset.gatheringSnapshotHeadline, 'danger', 'Readiness holds it');
    await settled(() => tab(root, 'economy').click());
    assert.ok(!root.querySelector(page), 'Economy does not');
  });
});
