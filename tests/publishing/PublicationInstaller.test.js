/**
 * The publication installer over seams: manifest outcomes, classification, the prompt and its
 * decline, the `pending`-then-result writes, the success rule, the active-GM re-checks and the
 * in-flight guard.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { importSucceeded } from '../../src/publishing/PublicationInstaller.js';
import { localized } from '../helpers/localizedCopy.js';

import {
  createInstallerHarness,
  manifestOf,
  packDocument,
  shippedSystem,
  successReport,
} from './publicationInstallerHarness.js';

const installedRecord = (systems, extra = {}) => ({
  moda: {
    moduleVersion: '1.0.0',
    entities: { components: ['c-old'], essences: [], tools: [] },
    systems,
    ...extra,
  },
});

const oneModule = (systems = [shippedSystem('sys-a')], extra = {}) => ({
  moda: { manifest: manifestOf('moda', systems), version: '1.1.0', title: 'Module A', ...extra },
});

const statusesOf = (summary, moduleId = 'moda') =>
  Object.fromEntries(
    Object.entries(summary.modules[moduleId].systems).map(([id, entry]) => [id, entry.status])
  );

test('a new system is installed: pending, import, installed, with the module recorded', async () => {
  const inserted = { components: ['c-new'], essences: ['e-new'], tools: [] };
  const harness = createInstallerHarness({
    modules: oneModule(),
    importPack: async () => successReport(inserted),
  });
  const summary = await harness.installer.run();

  assert.deepEqual(statusesOf(summary), { 'sys-a': 'install' });
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'installed');
  assert.equal(summary.modules.moda.outcome, 'completed');
  assert.equal(harness.prompts.length, 1);

  const [{ options }] = harness.imports;
  assert.deepEqual(options.targetPackIds, ['moda.moda-items'], 'collection ids, not pack names');
  assert.equal(options.overwriteExisting, false);
  assert.equal(options.publication.moduleId, 'moda');
  assert.equal(options.reportProgress, harness.seams.reportProgress);

  const statuses = harness.writes.map((write) => write.value.moda?.systems?.['sys-a']?.status);
  assert.deepEqual(statuses, ['pending', 'installed', 'installed']);
  const record = harness.record().moda;
  assert.equal(record.moduleVersion, '1.1.0');
  assert.deepEqual(record.entities.components, ['c-new']);
  assert.deepEqual(record.entities.essences, ['e-new']);
  assert.equal(record.systems['sys-a'].installedAt, 1_700_000_000_000);
  assert.equal(summary.recordWrites, 3);
});

const FAILURE_REPORTS = {
  throws: async () => {
    throw new Error('import failed');
  },
  skipped: async () => ({ ...successReport(), system: { skipped: true } }),
  'recipe errors': async () => ({ ...successReport(), recipes: { errors: [{ id: 'r1' }] } }),
  'unresolved module component': async () => ({
    ...successReport(),
    components: { unresolved: [{ originItemUuid: 'Compendium.moda.moda-items.Item.x' }] },
  }),
};

for (const [shape, importPack] of Object.entries(FAILURE_REPORTS)) {
  test(`an import that ${shape} is recorded failed, never installed`, async () => {
    const harness = createInstallerHarness({ modules: oneModule(), importPack });
    const summary = await harness.installer.run();
    assert.equal(summary.modules.moda.systems['sys-a'].result, 'failed');
    const statuses = harness.writes.map((write) => write.value.moda?.systems?.['sys-a']?.status);
    assert.ok(!statuses.includes('installed'), `${shape}: ${statuses}`);
    assert.equal(harness.record().moda.systems['sys-a'].status, 'failed');
    assert.equal(harness.notices.at(-1).level, 'warn');
  });
}

test('an unresolved component outside the module does not fail the install', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    importPack: async () => ({
      ...successReport(),
      components: { unresolved: [{ originItemUuid: 'Compendium.other.pack.Item.x' }] },
    }),
  });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'installed');
});

const unreadable = {
  404: () => ({ ok: false, status: 404, json: async () => ({}) }),
  'invalid JSON': () => ({
    ok: true,
    json: async () => {
      throw new SyntaxError('bad json');
    },
  }),
};

for (const [shape, response] of Object.entries(unreadable)) {
  test(`a ${shape} manifest is reported unreadable and skipped without a prompt`, async () => {
    const harness = createInstallerHarness({ modules: oneModule(undefined, { response }) });
    const summary = await harness.installer.run();
    assert.equal(summary.modules.moda.outcome, 'unreadable');
    assert.equal(harness.prompts.length, 0);
    assert.equal(harness.writes.length, 0);
    assert.equal(
      harness.notices[0].message,
      localized('FABRICATE.Publications.Summary.Refused', {
        module: 'Module A',
        reason: localized('FABRICATE.Publications.Outcome.Unreadable'),
      })
    );
  });
}

test('a reported reference under the module prefix fails the install, others do not', () => {
  const withReference = (referenceValue, disposition = 'reported') => ({
    ...successReport(),
    unresolvedReferences: [{ kind: 'recipeItem', referenceValue, disposition }],
  });
  const moduleLink = 'Compendium.moda.moda-items.Item.zzzzzzzzzzzzzzzz';
  assert.equal(importSucceeded(withReference(moduleLink), 'moda'), false);
  assert.equal(importSucceeded(withReference(moduleLink, 'retained'), 'moda'), true);
  assert.equal(importSucceeded(withReference('Compendium.dnd5e.items.Item.x'), 'moda'), true);
  assert.equal(importSucceeded(withReference('Compendium.modab.items.Item.x'), 'moda'), true);
  assert.equal(importSucceeded(successReport(), 'moda'), true);
});

test('the manifest is fetched from the module route without the cache', async () => {
  let init = null;
  const modules = oneModule();
  modules.moda.response = (requestInit) => {
    init = requestInit;
    return { ok: true, json: async () => manifestOf('moda', [shippedSystem('sys-a')]) };
  };
  const harness = createInstallerHarness({ modules });
  await harness.installer.run();
  assert.ok(harness.log.includes('fetch:/modules/moda/publication.json'));
  assert.equal(init.cache, 'no-cache');
  assert.ok(init.signal instanceof AbortSignal);
});

const refusals = {
  unsupportedFormat: (manifest) => ({ ...manifest, formatVersion: 2 }),
  invalidManifest: (manifest) => ({ ...manifest, moduleId: 'other' }),
};

for (const [outcome, mutate] of Object.entries(refusals)) {
  test(`a manifest refused as ${outcome} is skipped without a prompt or a write`, async () => {
    const modules = oneModule();
    modules.moda.manifest = mutate(modules.moda.manifest);
    const harness = createInstallerHarness({ modules });
    const summary = await harness.installer.run();
    assert.equal(summary.modules.moda.outcome, outcome);
    assert.equal(harness.prompts.length, 0);
    assert.equal(harness.imports.length, 0);
    assert.equal(harness.writes.length, 0);
  });
}

test('a module whose packs are absent from the world is refused as wrongGameSystem', async () => {
  const harness = createInstallerHarness({ modules: oneModule(undefined, { inPacks: false }) });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'wrongGameSystem');
  assert.equal(harness.prompts.length, 0);
  assert.ok(!harness.log.includes('listSystems'));
});

test('a module with one declared pack absent from the world is refused as wrongGameSystem', async () => {
  const modules = oneModule();
  const present = modules.moda.manifest.items['moda-items'];
  modules.moda.manifest.items['moda-extra'] = [packDocument('modaExtraxxxxxxx')];
  modules.moda.packDocuments = { 'moda-items': present };
  const harness = createInstallerHarness({ modules });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'wrongGameSystem');
  assert.equal(harness.prompts.length, 0);
});

test('a payload the importer finds invalid fails without an import and is recorded failed', async () => {
  const harness = createInstallerHarness({ modules: oneModule() });
  harness.seams.importer.validate = () => ({ valid: false, errors: ['broken'] });
  const summary = await harness.installer.run();
  assert.equal(harness.imports.length, 0);
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'failed');
  assert.equal(harness.record().moda.systems['sys-a'].status, 'failed');
});

test('a module version that is not MAJOR.MINOR.PATCH is refused, never prompted', async () => {
  const harness = createInstallerHarness({ modules: oneModule(undefined, { version: '1.0' }) });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'invalidModuleVersion');
  assert.equal(harness.prompts.length, 0);
  assert.equal(harness.writes.length, 0);
});

test('two modules shipping one systemId import it once, from the first module', async () => {
  const harness = createInstallerHarness({
    modules: {
      moda: { manifest: manifestOf('moda', [shippedSystem('sys-a')]) },
      modb: { manifest: manifestOf('modb', [shippedSystem('sys-a')]) },
    },
  });
  const summary = await harness.installer.run();
  assert.deepEqual(statusesOf(summary, 'moda'), { 'sys-a': 'install' });
  assert.deepEqual(statusesOf(summary, 'modb'), { 'sys-a': 'alreadyPresent' });
  assert.equal(harness.imports.length, 1);
  assert.equal(harness.prompts.length, 1, 'one prompt for every module');
});

test('closing the prompt records the decline alone, and suppresses it at that version', async () => {
  const harness = createInstallerHarness({ modules: oneModule(), prompt: async () => null });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'declined');
  assert.equal(harness.imports.length, 0);
  assert.equal(harness.writes.length, 1);
  assert.deepEqual(harness.record().moda.systems, {});
  assert.equal(harness.record().moda.declined, '1.1.0');

  const reload = createInstallerHarness({ modules: oneModule(), records: harness.record() });
  const quiet = await reload.installer.run();
  assert.equal(quiet.modules.moda.outcome, 'suppressed');
  assert.equal(reload.prompts.length, 0);
  assert.equal(reload.writes.length, 0);

  const nextVersion = createInstallerHarness({
    modules: oneModule(undefined, { version: '1.2.0' }),
    records: harness.record(),
  });
  await nextVersion.installer.run();
  assert.equal(nextVersion.prompts.length, 1, 'a new module version prompts again');
});

test('a client that is not the active GM reads, reconciles and writes nothing', async () => {
  const harness = createInstallerHarness({ modules: oneModule(), isActiveGM: () => false });
  const summary = await harness.installer.run();
  assert.deepEqual(summary, { modules: {}, packWrites: 0, recordWrites: 0 });
  assert.deepEqual(harness.log, []);
});

test('the authoring world skips its own module, reconciliation included', async () => {
  const modules = oneModule(undefined, { packDocuments: { 'moda-items': [] } });
  const harness = createInstallerHarness({
    modules,
    authored: { moda: { module: {}, systemIds: ['sys-a'] } },
  });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'authoringWorld');
  assert.equal(summary.packWrites, 0);
  assert.equal(harness.packs.get('moda.moda-items').documents.size, 0);
  assert.ok(harness.log.every((entry) => !entry.startsWith('fetch:')));
});

test('packs are reconciled before any system is classified', async () => {
  const modules = oneModule(undefined, { packDocuments: { 'moda-items': [] } });
  const harness = createInstallerHarness({ modules });
  const summary = await harness.installer.run();
  const created = harness.log.findIndex((entry) => entry.startsWith('create:moda.moda-items'));
  assert.ok(created !== -1, 'the missing document is created');
  assert.ok(created < harness.log.indexOf('listSystems'), harness.log.join(' > '));
  assert.equal(summary.packWrites, 1);
});

test('an installed system is updated only when the shipped version is numerically greater', async () => {
  const systems = [{ id: 'sys-a', name: 'sys-a name' }];
  const records = installedRecord({
    'sys-a': { status: 'installed', exportVersion: '1.9.0', installedAt: 5 },
  });
  const update = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-a', '1.10.0')]),
    records,
    systems,
  });
  const summary = await update.installer.run();
  assert.deepEqual(statusesOf(summary), { 'sys-a': 'update' });
  assert.equal(update.imports[0].options.overwriteExisting, true);
  assert.deepEqual(update.imports[0].options.publication.installedEntityIds.components, ['c-old']);

  const current = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-a', '1.9.0')]),
    records: { moda: { ...records.moda, moduleVersion: '1.1.0' } },
    systems,
  });
  const quiet = await current.installer.run();
  assert.deepEqual(statusesOf(quiet), { 'sys-a': 'current' });
  assert.equal(current.prompts.length, 0);
  assert.deepEqual([quiet.packWrites, quiet.recordWrites], [0, 0]);
  assert.equal(current.notices.length, 0);
});

test('a pending or failed system is offered again as update', async () => {
  for (const status of ['pending', 'failed']) {
    const harness = createInstallerHarness({
      modules: oneModule(),
      records: installedRecord({ 'sys-a': { status, exportVersion: '1.0.0', installedAt: null } }),
    });
    const summary = await harness.installer.run();
    assert.deepEqual(statusesOf(summary), { 'sys-a': 'update' }, status);
  }
});

test('an installed system deleted locally is offered as missing and reinstalled', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    records: installedRecord({
      'sys-a': { status: 'installed', exportVersion: '1.0.0', installedAt: 5 },
    }),
  });
  const summary = await harness.installer.run();
  assert.deepEqual(statusesOf(summary), { 'sys-a': 'missing' });
  assert.equal(harness.imports[0].options.overwriteExisting, false);
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'installed');
});

test('a same-name system with another id is a nameCollision before pending, failed or missing', async () => {
  const systems = [{ id: 'gm-own', name: '  SYS-A NAME ' }];
  for (const status of [undefined, 'pending', 'failed', 'installed']) {
    const records = status
      ? installedRecord({ 'sys-a': { status, exportVersion: '1.0.0', installedAt: null } })
      : undefined;
    const harness = createInstallerHarness({ modules: oneModule(), records, systems });
    const summary = await harness.installer.run();
    assert.deepEqual(statusesOf(summary), { 'sys-a': 'nameCollision' }, String(status));
    assert.equal(harness.imports.length, 0, 'the GM system is never overwritten');
    assert.equal(harness.writes.length, 0, 'nothing is recorded');
  }
});

test('a name collision alone is reported once without a prompt', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    systems: [{ id: 'gm-own', name: 'sys-a name' }],
  });
  await harness.installer.run();
  assert.equal(harness.prompts.length, 0);
  assert.deepEqual(harness.notices, [
    {
      level: 'warn',
      message: localized('FABRICATE.Publications.Summary.Module', {
        module: 'Module A',
        installed: 0,
        failed: 0,
        collisions: 1,
      }),
    },
  ]);
});

test('a system with the same id and no record is alreadyPresent and left alone', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    systems: [{ id: 'sys-a', name: 'Renamed locally' }],
  });
  const summary = await harness.installer.run();
  assert.deepEqual(statusesOf(summary), { 'sys-a': 'alreadyPresent' });
  assert.equal(harness.prompts.length, 0);
});

test('losing the active GM before the prompt stops the run with no prompt and no write', async () => {
  let checks = 0;
  const harness = createInstallerHarness({
    modules: oneModule(),
    isActiveGM: () => {
      checks += 1;
      return checks === 1;
    },
  });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'aborted');
  assert.equal(harness.prompts.length, 0);
  assert.equal(harness.writes.length, 0);
});

test('the active GM is re-checked before each system is written', async () => {
  let checks = 0;
  const harness = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-a'), shippedSystem('sys-b')]),
    isActiveGM: () => {
      // The run, its one pack's reconciliation, the prompt and the first system.
      checks += 1;
      return checks <= 4;
    },
  });
  const summary = await harness.installer.run();
  assert.equal(harness.imports.length, 1);
  assert.equal(summary.modules.moda.outcome, 'aborted');
  assert.equal(summary.modules.moda.systems['sys-b'].result, null);
});

test('a second run during a run answers the first run', async () => {
  const harness = createInstallerHarness({ modules: oneModule() });
  const [first, second] = [harness.installer.run(), harness.installer.run()];
  assert.equal(first, second);
  await first;
  assert.equal(harness.log.filter((entry) => entry.startsWith('fetch:')).length, 1);
});

test('the in-flight guard clears once a run ends, so a later run reads again', async () => {
  const harness = createInstallerHarness({ modules: oneModule() });
  const first = await harness.installer.run();
  const second = await harness.installer.run({ repair: true });
  assert.notEqual(second, first);
  assert.equal(harness.log.filter((entry) => entry.startsWith('fetch:')).length, 2);
  assert.equal(harness.prompts.length, 2);
});

test('every interpolated string in the prompt is escaped', async () => {
  const harness = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-a', '1.0.0', '<img src=x onerror=alert(1)>')], {
      title: '"><script>alert(1)</script>',
    }),
  });
  await harness.installer.run();
  const [content] = harness.prompts;
  assert.ok(!content.includes('<script>'), 'the module title is escaped');
  assert.ok(!content.includes('<img'), 'the system name is escaped');
  assert.ok(content.includes('data-fabricate-publication-prompt'));
  assert.ok(content.includes('data-fabricate-publication-system="sys-a"'));
});

test('a hostile system id is escaped in its data attribute', async () => {
  const hostile = '"><b onclick=x>sys</b>';
  const harness = createInstallerHarness({ modules: oneModule([shippedSystem(hostile)]) });
  await harness.installer.run();
  const [content] = harness.prompts;
  const escaped = '&quot;&gt;&lt;b onclick=x&gt;sys&lt;/b&gt;';
  assert.ok(!content.includes('<b'), 'the system id never opens an element');
  assert.ok(content.includes(`data-fabricate-publication-system="${escaped}"`), 'the attribute');
});

test('a named system row shows its name and status, and its id only in the console', async () => {
  const logged = [];
  const harness = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-hidden-id', '1.0.0', 'Alchemy')]),
  });
  harness.seams.log = (message, details) => {
    logged.push(details);
  };
  await harness.installer.run();
  const [content] = harness.prompts;
  const row = content.match(/<li [^>]*>(.*?)<\/li>/)[1];
  assert.ok(row.includes('Alchemy'), 'the row names the system');
  assert.ok(row.includes(localized('FABRICATE.Publications.Status.Install')), 'the row status');
  assert.ok(!row.includes('sys-hidden-id'), 'the row label carries no system id');
  assert.deepEqual(logged, [
    [
      {
        moduleId: 'moda',
        title: 'Module A',
        systems: [{ systemId: 'sys-hidden-id', name: 'Alchemy', status: 'install' }],
      },
    ],
  ]);
});

test('a refused settings write is a reported failure and the run still resolves', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    setSetting: async () => {
      throw new Error('SETTINGS_MODIFY revoked');
    },
  });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'failed');
  assert.equal(harness.imports.length, 0, 'no import runs without its pending write');
  assert.equal(summary.recordWrites, 0);
  const [notice] = harness.notices;
  assert.equal(notice.level, 'warn');
  assert.ok(notice.message.includes(localized('FABRICATE.Publications.Summary.WriteFailed')));
});

test('a refused final write fails an imported system and warns', async () => {
  let calls = 0;
  const harness = createInstallerHarness({
    modules: oneModule(),
    setSetting: async () => {
      calls += 1;
      if (calls === 2) throw new Error('SETTINGS_MODIFY revoked');
    },
  });
  const summary = await harness.installer.run();
  assert.equal(harness.imports.length, 1);
  assert.equal(summary.modules.moda.systems['sys-a'].result, 'failed');
  const [notice] = harness.notices;
  assert.equal(notice.level, 'warn');
  assert.ok(notice.message.includes(localized('FABRICATE.Publications.Summary.WriteFailed')));
});

test('a failed import keeps the prior installedAt', async () => {
  const harness = createInstallerHarness({
    modules: oneModule(),
    records: installedRecord({
      'sys-a': { status: 'failed', exportVersion: '1.0.0', installedAt: 123 },
    }),
    systems: [{ id: 'sys-a', name: 'sys-a name' }],
    importPack: async () => ({ ...successReport(), recipes: { errors: ['broken'] } }),
  });
  await harness.installer.run();
  assert.deepEqual(harness.record().moda.systems['sys-a'], {
    status: 'failed',
    exportVersion: '1.0.0',
    installedAt: 123,
  });
});

test('entities a failed import inserted are recorded, and the retried update replaces them', async () => {
  let attempt = 0;
  const harness = createInstallerHarness({
    modules: oneModule(),
    importPack: async () => {
      attempt += 1;
      const report = successReport({ components: ['c-leak'], essences: [], tools: [] });
      return attempt === 1 ? { ...report, recipes: { errors: ['broken'] } } : report;
    },
  });
  const failed = await harness.installer.run();
  assert.equal(failed.modules.moda.systems['sys-a'].result, 'failed');
  assert.equal(harness.record().moda.systems['sys-a'].status, 'failed');
  assert.deepEqual(harness.record().moda.entities.components, ['c-leak']);

  const retried = await harness.installer.run();
  assert.equal(retried.modules.moda.systems['sys-a'].status, 'update');
  const { options } = harness.imports.at(-1);
  assert.equal(options.overwriteExisting, true);
  assert.deepEqual(options.publication.installedEntityIds.components, ['c-leak']);
  assert.equal(harness.record().moda.systems['sys-a'].status, 'installed');
});

test('one summary notification counts each module result', async () => {
  const harness = createInstallerHarness({
    modules: oneModule([shippedSystem('sys-a'), shippedSystem('sys-b')]),
  });
  await harness.installer.run();
  assert.deepEqual(harness.notices, [
    {
      level: 'info',
      message: localized('FABRICATE.Publications.Summary.Module', {
        module: 'Module A',
        installed: 2,
        failed: 0,
        collisions: 0,
      }),
    },
  ]);
});

test('a registration after the run read the registry waits for the next load', async () => {
  const harness = createInstallerHarness({ modules: oneModule() });
  await harness.installer.run();
  assert.deepEqual(harness.registry.register({ moduleId: 'late', publication: 'p.json' }), {
    ok: true,
  });
  assert.deepEqual(
    harness.registry.close().map((entry) => entry.moduleId),
    ['moda']
  );
});

test('a pack document id outside the NeDB shape makes the manifest invalid', async () => {
  const modules = oneModule();
  modules.moda.manifest.items['moda-items'].push(packDocument('short'));
  const harness = createInstallerHarness({ modules });
  const summary = await harness.installer.run();
  assert.equal(summary.modules.moda.outcome, 'invalidManifest');
});
