/** The Publish modal's paged tables, project URL, footer status and copy action, over a stubbed plan. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, afterEach, before, describe, it } from 'node:test';

import { MODULE_INSTALL_DOCS_URL } from '../../src/publishing/moduleInstallDocs.js';
import { installKeyedI18n, localized, localizedIn } from '../helpers/localizedCopy.js';
import {
  PUBLISH_MODULE_COMPILED_MODULES,
  PUBLISH_MODULE_RAW_MODULES,
} from '../helpers/publishModuleHarness.js';
import { deferred, settle, type } from '../helpers/publishModuleMount.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const repoRoot = resolve(import.meta.dirname, '../..');
const KEY = 'FABRICATE.Admin.Manager.PublishModule';

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-publish-layout-',
  rawModules: [...PUBLISH_MODULE_RAW_MODULES],
  compiledModules: [...PUBLISH_MODULE_COMPILED_MODULES],
  componentPath: 'src/ui/svelte/apps/manager/PublishModuleModal.svelte',
});

const ENVIRONMENT = {
  gameSystem: { id: 'dnd5e', title: 'Fifth Edition' },
  worldTitle: 'Harbour Town',
  installedPackageIds: [],
};
const SYSTEMS = Array.from({ length: 10 }, (_, index) => ({
  id: `sys-${index}`,
  name: `System ${index}`,
}));
const PROJECT_URL = 'https://gitlab.com/ann/pack';

function entry(
  id,
  { systemIds = ['sys-9'], url = '', publishedAt = '2026-01-01T00:00:00.000Z' } = {}
) {
  return {
    module: { id, title: `T ${id}`, description: '', authors: ['Ann'], version: '1.0.0', url },
    systemIds,
    publishedAt,
  };
}

const finding = (code, documentName, uuid) => ({ code, uuid, source: 'document', documentName });

/** The plan of `selections`: each system suggested at 1.0.0, with `findings(systemId)` per system. */
function planOf(request, findings) {
  const systems = request.selections.map(({ systemId, exportVersion }) => ({
    systemId,
    name: SYSTEMS.find(({ id }) => id === systemId).name,
    exportVersion,
    suggestedExportVersion: '1.0.0',
    suggestionReason: 'new',
    recorded: null,
    counts: { recipes: 1, components: 2, packItems: 3 },
    classes: {},
    blockers: [],
    warnings: [],
    ...findings(systemId),
  }));
  const problemCount = systems.reduce((total, system) => total + system.blockers.length, 0);
  return {
    summary: {
      ok: problemCount === 0,
      problemCount,
      systems,
      blockers: [],
      packs: [],
      requires: [],
    },
    versions: Object.fromEntries(systems.map(({ systemId }) => [systemId, '1.0.0'])),
  };
}

function setup({
  records = { 'lab-pack': entry('lab-pack') },
  findings = () => ({}),
  publish,
} = {}) {
  const calls = { plan: [], publish: [], copied: [] };
  const props = {
    environment: ENVIRONMENT,
    systems: SYSTEMS,
    records,
    planDelay: 0,
    onPlan: async (request) => {
      calls.plan.push(request);
      return planOf(request, findings);
    },
    onPublish: async (request) => {
      calls.publish.push(request);
      return publish ? publish(request) : { ok: true, summary: null, filename: 'x.zip' };
    },
    onClose: () => {},
    confirmDiscard: async () => false,
    copy: (text) => {
      calls.copied.push(text);
    },
  };
  return { calls, props };
}

async function open(options = {}) {
  const { calls, props } = setup(options);
  await harness.mount(props);
  await settle();
  return calls;
}

const q = (selector) => document.querySelector(selector);
const systemsTable = () => q('[data-publish-systems]');
const shownSystems = () =>
  [...systemsTable().querySelectorAll('[data-publish-system]')].map((row) =>
    row.getAttribute('data-publish-system')
  );
const status = () => q('[data-publish-footer-status]');
const urlField = () => q('[data-publish-field="url"]');
const urlToggle = () => q('[data-publish-url-toggle]');
const keys = (text) => localizedIn(text).map(({ key }) => key);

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

describe('the Publish systems table (mounted)', () => {
  it('opens on the page that holds the first selected system, focused', async () => {
    await open();
    assert.deepEqual(shownSystems(), ['sys-8', 'sys-9']);
    assert.ok(document.activeElement.matches('[data-publish-select="sys-9"]'));
    const count = systemsTable().querySelector('.fabricate-data-table-count');
    assert.equal(
      count.textContent.trim(),
      localized(`${KEY}.Systems.SelectedCount`, { selected: 1, total: SYSTEMS.length })
    );
    const pager = systemsTable().querySelector('.fabricate-pagination');
    assert.equal(pager.getAttribute('aria-label'), localized(`${KEY}.Systems.Pagination`));
  });

  it('holds the selection across pages and returns to the first page on a size change', async () => {
    const calls = await open();
    systemsTable().querySelector('[data-pagination-prev]').click();
    await settle();
    assert.deepEqual(
      shownSystems(),
      SYSTEMS.slice(0, 8).map(({ id }) => id)
    );
    q('[data-publish-select="sys-0"]').click();
    await settle();
    systemsTable().querySelector('[data-pagination-next]').click();
    await settle();
    assert.ok(q('[data-publish-select="sys-9"]').checked, 'the other page kept its selection');
    assert.deepEqual(
      calls.plan.at(-1).selections.map(({ systemId }) => systemId),
      ['sys-0', 'sys-9']
    );
    systemsTable().querySelector('[data-pagination-size-option="16"]').click();
    await settle();
    assert.equal(shownSystems().length, SYSTEMS.length, 'one page of 16 holds every system');
    assert.ok(!systemsTable().querySelector('[data-pagination-next]:not([disabled])'));
  });

  it('shows no counts and no editable version on a row unticked after a plan counted it', async () => {
    await open();
    const row = () => q('[data-publish-system="sys-8"]');
    const counts = () => [...row().querySelectorAll('td')].slice(1).map((cell) => cell.textContent);
    q('[data-publish-select="sys-8"]').click();
    await settle();
    assert.deepEqual(
      counts().map((text) => text.trim()),
      ['1', '2', '3'],
      'the plan counted it'
    );
    assert.equal(q('[data-publish-version="sys-8"]').disabled, false);
    q('[data-publish-select="sys-8"]').click();
    await settle();
    for (const text of counts()) assert.equal(text.trim(), localized(`${KEY}.Systems.NotPlanned`));
    const version = q('[data-publish-version="sys-8"]');
    assert.ok(version.disabled && version.readOnly, 'no tab stop and no typing');
  });

  it('Show problems pages the systems table to the first blocked row', async () => {
    await open({ findings: manyFindings });
    systemsTable().querySelector('[data-pagination-prev]').click();
    await settle();
    assert.ok(!shownSystems().includes('sys-9'));
    q('[data-publish-blocked] [data-notice-action]').click();
    await settle();
    assert.deepEqual(shownSystems(), ['sys-8', 'sys-9']);
  });
});

describe('the Publish project URL (mounted)', () => {
  it('is disabled until ticked, then required, and refused unless an http or https address', async () => {
    await open();
    assert.equal(urlField().disabled, true);
    assert.ok(!q('[data-publish-field-error="url"]'), 'an unticked URL draws no error');
    assert.equal(urlToggle().getAttribute('aria-controls'), urlField().id);
    const hint = urlField().getAttribute('aria-describedby');
    assert.ok(q(`#${hint}`), 'the field is described by the hint');
    assert.equal(urlToggle().getAttribute('aria-describedby'), hint, 'and so is its box');
    urlToggle().click();
    await settle();
    assert.equal(urlField().disabled, false);
    assert.equal(
      q('[data-publish-field-error="url"]').textContent.trim(),
      localized(`${KEY}.FieldError.urlRequired`)
    );
    type(urlField(), 'ftp://example.com/pack');
    await settle();
    assert.equal(
      q('[data-publish-field-error="url"]').textContent.trim(),
      localized(`${KEY}.FieldError.invalidUrl`)
    );
    for (const refused of ['https:gitlab.com', 'https://gitlab.com/a b']) {
      type(urlField(), refused);
      await settle();
      assert.ok(q('[data-publish-field-error="url"]'), refused);
    }
    type(urlField(), 'https://gitlab.com/ann/pack');
    await settle();
    assert.ok(!q('[data-publish-field-error="url"]'));
  });

  it('publishes no URL while unticked, and re-ticking restores the typed one', async () => {
    const calls = await open();
    urlToggle().click();
    await settle();
    type(urlField(), PROJECT_URL);
    urlToggle().click();
    await settle();
    assert.equal(urlField().value, PROJECT_URL, 'the typed value is kept');
    q('[data-publish-download]').click();
    await settle();
    assert.equal(calls.publish[0].module.url, '');
    assert.ok(!('urlEnabled' in calls.publish[0].module), 'the toggle never rides the request');
    await harness.remount();
    const again = await open();
    urlToggle().click();
    type(urlField(), PROJECT_URL);
    await settle();
    q('[data-publish-download]').click();
    await settle();
    assert.equal(again.publish[0].module.url, PROJECT_URL);
  });

  it('opens ticked and clear on a recorded URL of any host', async () => {
    await open({ records: { 'lab-pack': entry('lab-pack', { url: 'https://example.com/pack' }) } });
    assert.ok(urlToggle().checked);
    assert.equal(urlField().value, 'https://example.com/pack');
    assert.ok(!q('[data-publish-field-error="url"]'));
  });

  it('follows the URL of another entry the id is committed to', async () => {
    await open({
      records: {
        'lab-pack': entry('lab-pack'),
        'old-pack': entry('old-pack', {
          url: PROJECT_URL,
          publishedAt: '2025-01-01T00:00:00.000Z',
        }),
      },
    });
    assert.ok(!urlToggle().checked);
    const id = q('[data-publish-field="id"]');
    type(id, 'old-pack');
    id.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await settle();
    assert.ok(urlToggle().checked);
    assert.equal(urlField().value, PROJECT_URL);
    type(id, 'lab-pack');
    id.dispatchEvent(new globalThis.Event('change', { bubbles: true }));
    await settle();
    assert.ok(!urlToggle().checked, 'an entry with no URL unticks it');
    assert.equal(urlField().disabled, true);
  });
});

/** Nine merged-away duplicates and ten rows in all: five blockers on sys-9, five warnings. */
function manyFindings(systemId) {
  if (systemId !== 'sys-9') return {};
  const blockers = Array.from({ length: 5 }, (_, index) =>
    finding('unresolvedItem', `Owner ${index}`, `Item.b${index}`)
  );
  blockers.push(
    finding('unresolvedItem', 'Second owner', 'Item.b0'),
    finding('packageUninstalled', 'Other code', 'Item.b0')
  );
  const warnings = Array.from({ length: 4 }, (_, index) =>
    finding('worldDocument', `Owner ${index}`, `Macro.w${index}`)
  );
  return { blockers, warnings };
}

describe('the Publish References table (mounted)', () => {
  const findings = () => q('[data-publish-findings]');
  const references = () =>
    [...findings().querySelectorAll('[data-reference-ref]')].map((node) => node.textContent.trim());

  it('lists blockers first, merging one reference of one code, and pages at eight', async () => {
    await open({ findings: manyFindings });
    const rows = [...findings().querySelectorAll('[data-reference-row]')];
    assert.equal(rows.length, 8);
    assert.equal(
      findings().querySelector('.fabricate-data-table-count').textContent.trim(),
      localized(`${KEY}.References.Count`, {
        problems: localized(`${KEY}.References.ProblemsOther`, { count: 7 }),
        warnings: localized(`${KEY}.References.WarningsOther`, { count: 4 }),
      }),
      "the caption counts the plan's seven problems, not its six blocker rows"
    );
    const heading = findings().querySelector('.fabricate-data-table-heading');
    assert.equal(findings().getAttribute('aria-labelledby'), heading.id);
    assert.ok(!findings().hasAttribute('aria-label'));
    assert.deepEqual(references().slice(0, 2), ['Item.b0', 'Item.b1']);
    assert.ok(rows[0].classList.contains('is-tone-danger'));
    assert.equal(rows[0].getAttribute('data-publish-finding-system'), 'sys-9');
    assert.ok(rows[0].textContent.includes('Second owner'), 'the owners of one reference merge');
    assert.equal(
      references().filter((value) => value === 'Item.b0').length,
      2,
      'another code is its own row'
    );
    assert.equal(
      findings().querySelector('.fabricate-pagination').getAttribute('aria-label'),
      localized('FABRICATE.Admin.Manager.Reference.Pagination')
    );
    findings().querySelector('[data-pagination-next]').click();
    await settle();
    assert.ok(
      references().every((value) => value.startsWith('Macro.')),
      'warnings follow blockers'
    );
  });

  it('Show problems returns the table to its first page and focuses it', async () => {
    await open({ findings: manyFindings });
    findings().querySelector('[data-pagination-next]').click();
    await settle();
    assert.equal(status().textContent.trim(), '', 'the blocked notice speaks for Download');
    assert.ok(
      q('[data-publish-download]').textContent.includes(
        localized(`${KEY}.Blocked.TitleOther`, { count: 7 })
      )
    );
    q('[data-publish-blocked] [data-notice-action]').click();
    await settle();
    assert.equal(references()[0], 'Item.b0');
    assert.ok(document.activeElement === findings(), 'focus lands on the table');
    assert.equal(findings().getAttribute('tabindex'), '-1');
  });

  it('returns to the first page when the page size changes', async () => {
    const twenty = (systemId) =>
      systemId === 'sys-9'
        ? {
            warnings: Array.from({ length: 20 }, (_, index) =>
              finding('worldDocument', `Owner ${index}`, `Macro.w${String(index).padStart(2, '0')}`)
            ),
          }
        : {};
    await open({ findings: twenty });
    findings().querySelector('[data-pagination-next]').click();
    await settle();
    assert.equal(references()[0], 'Macro.w08');
    findings().querySelector('[data-pagination-size-option="16"]').click();
    await settle();
    assert.equal(references()[0], 'Macro.w00');
    assert.equal(references().length, 16);
  });

  it('copies a reference through the copy action', async () => {
    const calls = await open({ findings: manyFindings });
    const button = findings().querySelector('[data-reference-copy]');
    assert.equal(
      button.getAttribute('aria-label'),
      localized('FABRICATE.Admin.Manager.Reference.Copy', { reference: 'Item.b0' })
    );
    button.click();
    assert.deepEqual(calls.copied, ['Item.b0']);
  });

  it('counts the warnings of a ready plan in its headline', async () => {
    await open({
      findings: (id) => (id === 'sys-9' ? { warnings: manyFindings(id).warnings } : {}),
    });
    assert.deepEqual(keys(q('[data-publish-headline]').textContent), [
      `${KEY}.Summary.ReadyOne`,
      `${KEY}.Summary.ReadyWarningsOther`,
    ]);
  });
});

describe('the Publish footer status (mounted)', () => {
  it('names the file it saves, then the file it builds, and announces the build', async () => {
    const build = deferred();
    await open({ publish: () => build.promise });
    assert.deepEqual(keys(status().textContent), [`${KEY}.Footer.Saves`]);
    assert.ok(status().textContent.includes('lab-pack-1.0.1.zip'));
    q('[data-publish-download]').click();
    await settle();
    assert.deepEqual(keys(status().textContent), [`${KEY}.Footer.Building`]);
    assert.ok(
      q('[data-publish-headline]').textContent.includes(
        localized(`${KEY}.Footer.Building`, { filename: 'lab-pack-1.0.1.zip' })
      ),
      'the build is announced through the live headline'
    );
    build.resolve({ ok: true, summary: null, filename: 'lab-pack-1.0.1.zip' });
    await settle();
  });

  it("states Download's reason, in the muted ink unless the plan failed", async () => {
    await open();
    type(q('[data-publish-field="title"]'), ' ');
    await settle();
    assert.equal(status().textContent.trim(), localized(`${KEY}.DownloadReason.FixFields`));
    assert.equal(status().getAttribute('data-tone'), null);
  });
});

describe('the Publish install callout (mounted)', () => {
  it('pairs the install note with the rights note and links the manual-install guide', async () => {
    await open();
    const rights = q('[data-publish-rights]');
    const install = q('[data-publish-install]');
    assert.equal(rights.nextElementSibling, install, 'the two callouts read as a pair');
    assert.deepEqual(keys(install.textContent), [
      `${KEY}.Install.Title`,
      `${KEY}.Install.Text`,
      `${KEY}.Install.Docs`,
      `${KEY}.Install.NewTab`,
    ]);
    const link = install.querySelector('[data-publish-install-docs]');
    assert.equal(link.tagName, 'A');
    assert.equal(link.getAttribute('href'), MODULE_INSTALL_DOCS_URL);
    assert.equal(link.getAttribute('target'), '_blank');
    assert.deepEqual(
      link
        .getAttribute('rel')
        .split(' ')
        .toSorted((a, b) => a.localeCompare(b)),
      ['noopener', 'noreferrer']
    );
  });
});
