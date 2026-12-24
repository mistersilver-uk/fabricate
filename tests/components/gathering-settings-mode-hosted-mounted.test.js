/** Gathering settings' Readiness tab hosts the mode cards for a system that stores a mode, else the
 * callout that says the world has not finished its upgrade. */
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';

import {
  ECONOMY_SERVICES as services,
  fakeStore,
  gatheringSettingsHarness,
  realStore,
  settled,
} from '../helpers/gatheringSettingsHarness.js';
import { installKeyedI18n } from '../helpers/localizedCopy.js';

const harness = gatheringSettingsHarness('fabricate-gathering-mode-hosted-');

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

const mountHost = (store) => harness.mount({ services, systemId: 'sys-1', store });
const readiness = (root) => root.querySelector('[data-gathering-settings-panel="readiness"]');
const section = (root) => root.querySelector('[data-gathering-mode-section]');
const panel = (root) => root.querySelector('[data-gathering-mode-change]');
const card = (root, mode) => root.querySelector(`[data-gathering-mode-option="${mode}"]`);

describe('Gathering settings resolution mode section (hosted)', () => {
  it('leads the Readiness tab, above its findings, with the stored mode chosen', async () => {
    const root = await mountHost(fakeStore({ resolutionMode: 'routed', tasks: [] }).store);
    assert.ok(readiness(root)?.contains(section(root)), 'the section is on Readiness');
    assert.ok(
      section(root).nextElementSibling?.matches('[data-gathering-readiness-findings]'),
      'the findings follow it'
    );
    assert.ok(card(root, 'routed').classList.contains('is-active'), 'the stored mode is chosen');
  });

  it('marks each of the four modes Current when it is the stored one', async () => {
    for (const mode of ['simple', 'd100', 'routed', 'progressive']) {
      const root = await mountHost(fakeStore({ resolutionMode: mode, tasks: [] }).store);
      const active = [...root.querySelectorAll('[data-gathering-mode-option].is-active')];
      assert.deepEqual(
        active.map((node) => node.dataset.gatheringModeOption),
        [mode]
      );
      assert.ok(card(root, mode).querySelector('[data-radio-card-badge]'), `${mode} is badged`);
      harness.remount();
    }
  });

  it('draws the not-upgraded callout, and no cards, for a system with no valid stored mode', async () => {
    for (const slice of [{ tasks: [] }, { resolutionMode: 'straight', tasks: [] }]) {
      const root = await mountHost(fakeStore(slice).store);
      const callout = section(root)?.querySelector('[data-gathering-not-upgraded]');
      assert.equal(callout?.dataset.calloutTone, 'neutral', 'the section says the world awaits it');
      assert.equal(
        callout.textContent.trim(),
        '⟦FABRICATE.Admin.Manager.GatheringMode.NotUpgraded⟧',
        'the shared key'
      );
      assert.ok(!card(root, 'd100'), 'no mode cards');
      harness.remount();
    }
  });

  it('is absent with no store, and the findings lead the tab', async () => {
    const root = await mountHost(null);
    assert.ok(!section(root), 'no section');
    assert.ok(readiness(root).firstElementChild.matches('[data-gathering-readiness-findings]'));
  });

  it('stages without writing, previews the change and saves it to the store', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    const root = await mountHost(store);
    await settled(() => card(root, 'routed').click());
    assert.deepEqual(calls.save, [], 'staging writes nothing');
    assert.deepEqual(calls.preview.at(-1), { systemId: 'sys-1', mode: 'routed' });
    assert.ok(panel(root).querySelector('[data-mode-change-row="needs"]'), 'the preview is drawn');
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    assert.deepEqual(calls.save, [{ systemId: 'sys-1', mode: 'routed' }]);
    assert.ok(!panel(root), 'a landed save clears the selection');
  });

  it("discards a staged mode on a system switch, never showing it on another's cards", async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] });
    const root = await mountHost(store);
    await settled(() => card(root, 'routed').click());
    await settled(() => harness.setProps({ systemId: 'sys-2' }));
    assert.ok(!panel(root), 'the other system stages nothing');
    await settled(() => harness.setProps({ systemId: 'sys-1' }));
    assert.ok(!panel(root), 'and the staged mode does not come back with its system');
    assert.ok(card(root, 'd100').classList.contains('is-active'), 'the stored mode is chosen');
    assert.deepEqual(calls.save, [], 'nothing was written');
  });

  it('keeps the confirmation open when the store refuses', async () => {
    const { store, calls } = fakeStore({ resolutionMode: 'd100', tasks: [] }, { refused: 'x' });
    const root = await mountHost(store);
    await settled(() => card(root, 'simple').click());
    await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
    assert.equal(calls.save.length, 1);
    assert.ok(panel(root), 'the staged mode stays');
  });
});

describe('Gathering settings resolution mode, saved through the real admin store', () => {
  const badged = (root) => root.querySelector('.is-active[data-gathering-mode-option]');

  it('moves the badge and closes the panel on a landed save, keeping focus on the card', async () => {
    const scrolled = [];
    const scrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (options) {
      scrolled.push([this.matches('[data-gathering-mode-change]'), options.block]);
    };
    try {
      const { settings, store } = await realStore();
      const root = await mountHost(store);
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'd100');
      const routed = card(root, 'routed').querySelector('input');
      routed.focus();
      await settled(() => routed.click());
      assert.deepEqual(scrolled, [[true, 'nearest']], 'the panel is scrolled into view');
      const announcement = panel(root).querySelector('[data-mode-change-announcement]');
      assert.ok(announcement.textContent.trim(), 'and its title is announced');
      const status = announcement.closest('[role="status"]');
      assert.equal(status.getAttribute('aria-atomic'), 'false', 'the title alone, not every row');
      assert.ok(document.activeElement === routed, 'focus stays on the pressed card');
      await settled(() => panel(root).querySelector('[data-mode-change-apply]').click());
      await settled(() => {});
      assert.equal(settings.gatheringConfig.systems['sys-1'].resolutionMode, 'routed');
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'routed', 'the badge moved');
      assert.ok(!panel(root), 'the panel closed');
    } finally {
      Element.prototype.scrollIntoView = scrollIntoView;
    }
  });

  it("re-reads the mode when another client's change raises the mode hook", async () => {
    const listeners = new Map();
    // ratchet-exempt(lint): the route subscribes through the Foundry Hooks global; restored below.
    globalThis.Hooks = {
      on: (name, fn) => (listeners.set(name, fn), 1),
      off: (name) => listeners.delete(name),
    };
    try {
      const { settings, store } = await realStore();
      const root = await mountHost(store);
      settings.gatheringConfig = { systems: { 'sys-1': { resolutionMode: 'simple', tasks: [] } } };
      await settled(() =>
        listeners.get('fabricate.gatheringModeChanged')?.({ systemIds: ['sys-1'] })
      );
      assert.equal(badged(root)?.dataset.gatheringModeOption, 'simple');
      harness.remount();
      assert.ok(!listeners.has('fabricate.gatheringModeChanged'), 'unmount lets the hook go');
    } finally {
      delete globalThis.Hooks;
    }
  });
});
