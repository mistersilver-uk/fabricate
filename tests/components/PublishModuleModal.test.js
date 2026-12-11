/** The Publish modal, mounted over the real publish controller and the two-system fixture. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { createPublishController } from '../../src/publishing/publishController.js';
import { FOUNDRY_BRIDGE_RAW_MODULES } from '../helpers/foundryBridgeModules.js';
import { installKeyedI18n, localized, localizedIn } from '../helpers/localizedCopy.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';
import { ITEMS, MODULE, payloadA, payloadB } from '../publishing/publicationFixture.js';
import { createSeams } from '../publishing/publicationSeams.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const KEY = 'FABRICATE.Admin.Manager.PublishModule';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-publish-module-',
  rawModules: [
    ...FOUNDRY_BRIDGE_RAW_MODULES,
    'src/ui/svelte/util/appLocalizer.js',
    'src/ui/svelte/util/listReorderAnnouncement.js',
    'src/ui/svelte/actions/dismissOnOutsideClick.js',
    'src/ui/svelte/actions/portal.js',
    'src/ui/svelte/util/modalFocus.js',
    'src/ui/svelte/actions/scrim.js',
    'src/ui/svelte/util/overlayHost.js',
    'src/ui/model/publishModuleModel.js',
    'src/publishing/sha256.js',
    'src/utils/scalars.js',
    'src/utils/localizeWithFallback.js',
    'src/utils/html.js',
    'src/utils/fillPlaceholders.js',
    'src/utils/canonicalJson.js',
    'src/publishing/registerScript.js',
    'src/utils/exportVersion.js',
    'src/ui/svelte/util/localizeOr.js',
    'src/publishing/stableIds.js',
    'src/publishing/moduleManifest.js',
  ],
  compiledModules: [
    'src/ui/svelte/components/Kicker.svelte',
    'src/ui/svelte/components/SegmentedControl.svelte',
    'src/ui/svelte/components/Pagination.svelte',
    'src/ui/svelte/components/Well.svelte',
    'src/ui/svelte/components/Chip.svelte',
    'src/ui/svelte/components/EmptyState.svelte',
    'src/ui/svelte/components/Modal.svelte',
    'src/ui/svelte/components/Button.svelte',
    'src/ui/svelte/components/IconButton.svelte',
    'src/ui/svelte/components/Callout.svelte',
    'src/ui/svelte/components/DataTable.svelte',
    'src/ui/svelte/components/Field.svelte',
    'src/ui/svelte/components/InfoStrip.svelte',
    'src/ui/svelte/components/Notice.svelte',
    'src/ui/svelte/components/SelectionCheckbox.svelte',
    'src/ui/svelte/apps/manager/ReferenceRows.svelte',
    'src/ui/svelte/apps/manager/PublishModuleSummary.svelte',
    'src/ui/svelte/apps/manager/PublishModuleModal.svelte',
  ],
  componentPath: 'src/ui/svelte/apps/manager/PublishModuleModal.svelte',
});

const ENVIRONMENT = {
  gameSystem: { id: 'dnd5e', title: 'Fifth Edition' },
  worldTitle: 'Harbour Town',
  installedPackageIds: ['addon'],
};
const SYSTEMS = [
  { id: 'sys-a', name: 'Alpha' },
  { id: 'sys-b', name: 'Beta' },
];
const RECORD = {
  module: { ...MODULE, authors: ['Ann'], version: '1.0.0' },
  systemIds: ['sys-a'],
  publishedAt: '2026-01-01T00:00:00.000Z',
};
const OTHER_RECORD = {
  module: {
    id: 'other-mod',
    title: 'Other',
    description: '',
    authors: [],
    version: '2.3.4',
    url: '',
  },
  systemIds: ['sys-b'],
  publishedAt: '2025-01-01T00:00:00.000Z',
};

/** The real controller over the fixture world, journalling every plan and publish. */
function world({ items = ITEMS, publish = null } = {}) {
  const calls = { plan: [], publish: [], closed: 0, notified: [], confirm: [] };
  const { classifierSeams, loadItemSource } = createSeams({ items });
  const payloads = { 'sys-a': payloadA(), 'sys-b': payloadB() };
  const controller = createPublishController({
    exportSystem: (systemId) => structuredClone(payloads[systemId] ?? null),
    foundry: () => ({ ...classifierSeams, loadItemSource, environment: () => ENVIRONMENT }),
    getSetting: () => ({}),
    setSetting: async () => {},
    updateSystem: async () => {},
    downloadBytes: async () => {},
    now: () => '2026-02-01T00:00:00.000Z',
  });
  return {
    calls,
    props: {
      environment: ENVIRONMENT,
      systems: SYSTEMS,
      records: { [MODULE.id]: RECORD, 'other-mod': OTHER_RECORD },
      planDelay: 0,
      onPlan: (request) => {
        calls.plan.push(request);
        return controller.plan(request);
      },
      onPublish: async (request) => {
        calls.publish.push(request);
        return publish ? publish(request) : controller.publish(request);
      },
      onClose: () => (calls.closed += 1),
      confirmDiscard: async () => {
        calls.confirm.push(true);
        return false;
      },
      notify: (message) => {
        calls.notified.push(message);
      },
    },
  };
}

const dialog = () => document.querySelector('[data-publish-module]');
const download = () => document.querySelector('[data-publish-download]');
const field = (name) => document.querySelector(`[data-publish-field="${name}"]`);

async function settle() {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((done) => setTimeout(done, 5));
  }
}

function type(input, value) {
  input.value = value;
  input.dispatchEvent(new globalThis.Event('input', { bubbles: true }));
}

async function open(options = {}) {
  const setup = world(options);
  await harness.mount(setup.props);
  await settle();
  return setup;
}

let restoreI18n = null;
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n();
});
after(() => {
  restoreI18n?.();
  harness.teardown();
});
afterEach(() => harness.remount());

describe('PublishModuleModal (mounted)', () => {
  it('names the game system before Download, in a trapped, non-dismissing modal', async () => {
    await open();
    const root = dialog();
    assert.equal(root.getAttribute('aria-modal'), 'true');
    const strip = root.querySelector('[data-publish-game-system]');
    assert.ok(strip.textContent.includes(ENVIRONMENT.gameSystem.id));
    assert.ok(
      strip.compareDocumentPosition(download()) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('prefills from the latest record entry and plans its systems at the suggested version', async () => {
    const { calls } = await open();
    assert.equal(field('id').value, MODULE.id);
    assert.equal(field('version').value, '1.0.1', 'a patch bump of the recorded module version');
    assert.deepEqual(
      calls.plan[0].selections,
      [{ systemId: 'sys-a', exportVersion: null }],
      'the latest entry selects its systems; an untouched version asks for the suggestion'
    );
    assert.equal(document.querySelector('[data-publish-version="sys-a"]').value, '1.0.0');
    assert.ok(document.querySelector('[data-publish-suggested="new"]'));
    assert.ok(
      document.activeElement.matches('[data-publish-select="sys-a"]'),
      'focus starts on the first system'
    );
  });

  it('checking a row plans that system too', async () => {
    const { calls } = await open();
    document.querySelector('[data-publish-select="sys-b"]').click();
    await settle();
    assert.deepEqual(
      calls.plan.at(-1).selections.map(({ systemId }) => systemId),
      ['sys-a', 'sys-b']
    );
    assert.ok(
      document.querySelector('[data-publish-class="external"]'),
      'Beta reaches an external pack'
    );
  });

  it('an invalid version blocks Download, which does nothing when pressed', async () => {
    const { calls } = await open();
    const version = document.querySelector('[data-publish-version="sys-a"]');
    type(version, '1.0');
    await settle();
    assert.equal(version.getAttribute('aria-invalid'), 'true');
    assert.ok(
      document.querySelector('[data-publish-blocked]'),
      'one blocking notice counts the problems'
    );
    assert.ok(
      document.querySelector('[data-publish-system="sys-a"]').classList.contains('is-tone-danger')
    );
    const button = download();
    assert.equal(button.getAttribute('aria-disabled'), 'true');
    assert.ok(
      button.textContent.includes(localized(`${KEY}.DownloadReason.ProblemsOne`, { count: 1 }))
    );
    button.focus();
    button.click();
    await settle();
    assert.equal(calls.publish.length, 0);
    assert.ok(document.activeElement === button, 'focus stays on Download');
  });

  it('a field error shows a line the control is described by, and blocks Download', async () => {
    await open();
    const id = field('id');
    type(id, 'bad id!');
    await settle();
    assert.equal(id.getAttribute('aria-invalid'), 'true');
    const line = document.querySelector(`#${id.getAttribute('aria-describedby')}`);
    assert.equal(line.textContent.trim(), localized(`${KEY}.FieldError.invalidId`));
    assert.ok(download().textContent.includes(localized(`${KEY}.DownloadReason.FixFields`)));
  });

  it('editing the id to another entry re-prefills from it; an unknown id keeps the typing', async () => {
    await open();
    type(field('id'), 'other-mod');
    await settle();
    assert.equal(field('title').value, OTHER_RECORD.module.title);
    assert.equal(field('version').value, '2.3.5');
    type(field('title'), 'Typed title');
    type(field('id'), 'brand-new');
    await settle();
    assert.equal(field('title').value, 'Typed title');
  });

  it('a successful download notifies and closes', async () => {
    const { calls } = await open();
    download().click();
    await settle();
    assert.equal(calls.publish.length, 1);
    assert.deepEqual(calls.publish[0].selections, [{ systemId: 'sys-a', exportVersion: '1.0.0' }]);
    assert.equal(calls.closed, 1);
    assert.deepEqual(
      localizedIn(calls.notified[0]).map(({ key }) => key),
      [`${KEY}.Published`]
    );
  });

  it('a build failure shows a dismissable notice and keeps the edits', async () => {
    const { calls } = await open({
      publish: () => {
        throw new Error('boom');
      },
    });
    type(field('title'), 'Kept title');
    await settle();
    download().click();
    await settle();
    assert.equal(calls.closed, 0);
    assert.ok(document.querySelector('[data-publish-failed]'));
    assert.equal(field('title').value, 'Kept title');
  });

  it('a plan that throws states why Download is unavailable instead of checking forever', async () => {
    const setup = world();
    setup.props.onPlan = async () => {
      throw new Error('resolver exploded');
    };
    await harness.mount(setup.props);
    await settle();
    assert.ok(download().textContent.includes(localized(`${KEY}.DownloadReason.PlanFailed`)));
    assert.ok(document.querySelector('[data-publish-failed]'));
  });

  it('a dismiss with edits asks first, through Escape as through Cancel', async () => {
    const { calls } = await open();
    document.querySelector('[data-publish-cancel]').click();
    await settle();
    assert.equal(calls.closed, 1, 'no edits: Cancel closes at once');
    await harness.remount();
    const edited = await open();
    type(field('title'), 'Edited');
    document.activeElement.dispatchEvent(
      new globalThis.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    );
    await settle();
    assert.equal(edited.calls.confirm.length, 1);
    assert.equal(edited.calls.closed, 0, 'declining the confirmation keeps the modal');
  });

  it('opens on the module id field when the record holds no entry', async () => {
    const setup = world();
    await harness.mount({ ...setup.props, records: {} });
    await settle();
    assert.ok(document.activeElement === field('id'));
    assert.equal(field('id').value, 'harbour-town', 'derived from the world title');
  });

  it('draws no hard-coded English', async () => {
    await open();
    const data = [
      ...SYSTEMS.flatMap(({ id, name }) => [id, name]),
      ENVIRONMENT.gameSystem.id,
      ENVIRONMENT.gameSystem.title,
    ];
    let text = dialog().textContent.replaceAll(/⟦[^⟦⟧]*⟧/g, ' ');
    for (const value of data) text = text.replaceAll(value, ' ');
    assert.deepEqual(text.match(/[A-Za-z]{2,}/g) ?? [], []);
  });
});
