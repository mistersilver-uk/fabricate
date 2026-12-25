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
      ['readiness', 'rules', 'economy', 'conditions']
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

const CHECK = {
  kind: 'system',
  entityKind: 'gatheringCheck',
  code: 'gatheringCheckOff',
  severity: 'critical',
  entityName: 'Wilds',
};
const ENV = {
  kind: 'environment',
  code: 'noScene',
  severity: 'warning',
  entityId: 'env-1',
  environmentId: 'env-1',
  entityName: 'Thicket',
};
const S = 'FABRICATE.Admin.Manager.GatheringSnapshot';
const PAGE = '[data-gathering-snapshot-headline-placement="page"]';
const pageHeadline = (root) => root.querySelector(`${PAGE} [data-gathering-snapshot-headline]`);
const headlineText = (root) =>
  pageHeadline(root)?.querySelector('.manager-callout-text')?.textContent.trim();
const showFindings = (root) =>
  root.querySelector(`${PAGE} [data-gathering-snapshot-show-findings]`);

describe('Gathering settings headline above the tabs', () => {
  it('leads every tab, pointing below on Readiness and to the Readiness tab elsewhere', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotOf([CHECK]),
    });
    assert.equal(pageHeadline(root)?.dataset.gatheringSnapshotHeadline, 'danger');
    assert.equal(headlineText(root), rendered(`${S}.BlockedBelowOne`, { count: 1 }));
    for (const id of ['economy', 'conditions']) {
      await settled(() => tab(root, id).click());
      assert.ok(shown(root).querySelector(PAGE), `${id} leads with the headline`);
      assert.equal(headlineText(root), rendered(`${S}.BlockedOne`, { count: 1 }));
    }
  });

  it('points a ready headline below on Readiness, and offers no Show findings', async () => {
    const root = await harness.mount({
      services,
      systemId: 'sys-1',
      store: null,
      snapshot: snapshotOf([ENV]),
    });
    assert.equal(pageHeadline(root)?.dataset.gatheringSnapshotHeadline, 'success');
    assert.ok(headlineText(root).endsWith(rendered(`${S}.WorthBelowOne`, { count: 1 })));
    assert.ok(!showFindings(root), 'Ready offers no Show findings');
    await settled(() => tab(root, 'economy').click());
    assert.ok(headlineText(root).endsWith(rendered(`${S}.WorthOne`, { count: 1 })));
  });

  it('opens Readiness from Show findings and focuses the first finding, scrolled to', async () => {
    const scrolled = [];
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function () {
      scrolled.push(this.dataset.gatheringReadinessItem !== undefined);
    };
    try {
      const root = await harness.mount({
        services,
        systemId: 'sys-1',
        store: null,
        snapshot: snapshotOf([ENV, CHECK]),
      });
      await settled(() => tab(root, 'economy').click());
      await settled(() => showFindings(root).click());
      await settled(() => {});
      assert.equal(selected(root), 'readiness');
      const first = root.querySelector('[data-gathering-readiness-item]');
      assert.ok(first.querySelector(`[data-gathering-readiness-finding="${CHECK.code}"]`));
      assert.ok(document.activeElement === first, 'focus is on the first finding');
      assert.deepEqual(scrolled, [true]);
    } finally {
      Element.prototype.scrollIntoView = scrollIntoView;
    }
  });

  it('offers Show findings on a Needs attention headline', async () => {
    const snapshot = { ...snapshotOf([]), slice: { tasks: [] } };
    const root = await harness.mount({ services, systemId: 'sys-1', store: null, snapshot });
    assert.equal(pageHeadline(root)?.dataset.gatheringSnapshotHeadline, 'warning');
    await settled(() => showFindings(root).click());
    await settled(() => {});
    assert.ok(document.activeElement?.matches('[data-gathering-readiness-findings]'));
  });
});

describe('Gathering settings staged mode marker', () => {
  const dot = (root) => root.querySelector('[data-gathering-settings-tab-dot="readiness"]');

  it('marks Readiness, by name, while a staged mode waits on another tab', async () => {
    const { store } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    const root = await harness.mount({ services, systemId: 'sys-1', store });
    await settled(() => card(root, 'routed').click());
    assert.ok(!dot(root), 'no mark on Readiness itself');
    await settled(() => tab(root, 'economy').click());
    assert.equal(dot(root)?.getAttribute('role'), 'img');
    assert.equal(
      dot(root).getAttribute('aria-label'),
      rendered('FABRICATE.Admin.Manager.GatheringSettings.Tabs.StagedMode')
    );
    assert.ok(tab(root, 'readiness').contains(dot(root)), 'on the Readiness tab');
    await settled(() => tab(root, 'readiness').click());
    await settled(() => panel(root).querySelector('[data-mode-change-keep]').click());
    await settled(() => tab(root, 'conditions').click());
    assert.ok(!dot(root), 'Keep clears it');
  });
});
