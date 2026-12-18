import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';

import {
  buildModuleManifest,
  parseAuthors,
  PUBLICATION_PACK_FOLDER,
  validateModuleFields,
} from '../../src/publishing/moduleManifest.js';
import { buildRegisterScript } from '../../src/publishing/registerScript.js';
import {
  bumpExportVersionPatch,
  compareExportVersions,
  isExportVersion,
} from '../../src/utils/exportVersion.js';

const MODULE = {
  id: 'my-module',
  title: '  My Module ',
  description: '<b>Tom & "Jerry"</b>',
  version: '1.2.3',
  authors: 'Ann, Bob',
  url: 'https://github.com/ann/my-module',
};
const CONTEXT = { gameSystemId: 'dnd5e', installedPackageIds: ['addon', 'my-world'] };

function manifestFor(overrides = {}) {
  return buildModuleManifest({
    module: MODULE,
    packs: [
      { name: 'b-items', label: 'B' },
      { name: 'a-items', label: 'A' },
    ],
    gameSystem: { id: 'dnd5e' },
    coreVersion: '14.365',
    fabricateVersion: '1.15.0',
    externalPackages: [
      { id: 'zeta', type: 'module' },
      { id: 'dnd5e', type: 'system' },
      { id: 'my-module', type: 'module' },
      { id: 'addon', type: 'module' },
      { id: 'addon', type: 'module' },
    ],
    ...overrides,
  });
}

test('the manifest declares its packs, compatibility, script and relationships', () => {
  const manifest = manifestFor();
  assert.equal(manifest.id, MODULE.id);
  assert.equal(manifest.title, MODULE.title.trim());
  assert.equal(manifest.version, MODULE.version);
  assert.deepEqual(manifest.authors, [{ name: 'Ann' }, { name: 'Bob' }]);
  assert.equal(manifest.url, MODULE.url);
  assert.deepEqual(manifest.compatibility, { minimum: '14', verified: '14.365' });
  assert.deepEqual(manifest.esmodules, ['scripts/register.js']);
  assert.deepEqual(manifest.packs, [
    { name: 'a-items', label: 'A', path: 'packs/a-items', type: 'Item', system: 'dnd5e' },
    { name: 'b-items', label: 'B', path: 'packs/b-items', type: 'Item', system: 'dnd5e' },
  ]);
  for (const pack of manifest.packs) assert.equal('ownership' in pack, false);
  assert.deepEqual(manifest.packFolders, [
    { name: PUBLICATION_PACK_FOLDER, sorting: 'a', packs: ['a-items', 'b-items'] },
  ]);
  assert.deepEqual(manifest.relationships.systems, [{ id: 'dnd5e', type: 'system' }]);
  assert.deepEqual(manifest.relationships.requires, [
    { id: 'addon', type: 'module' },
    { id: 'fabricate', type: 'module', compatibility: { minimum: '1.15.0' } },
    { id: 'zeta', type: 'module' },
  ]);
});

test('the description is HTML-escaped and an empty url is omitted', () => {
  const manifest = manifestFor({ module: { ...MODULE, url: '' } });
  assert.ok(!manifest.description.includes('<'));
  assert.ok(manifest.description.includes('&lt;b&gt;'));
  assert.ok(manifest.description.includes('&amp;'));
  assert.equal('url' in manifest, false);
});

test('valid module fields raise no error', () => {
  assert.deepEqual(validateModuleFields(MODULE, CONTEXT), []);
  assert.deepEqual(validateModuleFields({ ...MODULE, authors: '', url: '' }, CONTEXT), []);
});

test('each field rule reports its field and code', () => {
  const cases = [
    [{ id: 'bad id' }, 'id', 'invalidId'],
    [{ id: 'con' }, 'id', 'invalidId'],
    [{ id: 'fabricate' }, 'id', 'reservedId'],
    [{ id: 'world' }, 'id', 'reservedId'],
    [{ id: 'Core' }, 'id', 'reservedId'],
    [{ id: 'DND5E' }, 'id', 'reservedId'],
    [{ id: 'Addon' }, 'id', 'reservedId'],
    [{ title: ' '.repeat(3) }, 'title', 'blank'],
    [{ version: '1.0' }, 'version', 'invalidVersion'],
    [{ version: 'v1.0.0' }, 'version', 'invalidVersion'],
    [{ version: '01.0.0' }, 'version', 'invalidVersion'],
    [{ authors: 'Ann, , Bob' }, 'authors', 'blankAuthor'],
    [{ url: 'example.invalid/pack' }, 'url', 'invalidUrl'],
    [{ url: '/modules/pack' }, 'url', 'invalidUrl'],
    [{ url: 'not a url' }, 'url', 'invalidUrl'],
    [{ url: 'ftp://files.example.com/pack.zip' }, 'url', 'invalidUrl'],
    [{ url: 'mailto:ann@example.com' }, 'url', 'invalidUrl'],
    [{ url: 'https:example.com' }, 'url', 'invalidUrl'],
    [{ url: 'https://example.com/a b' }, 'url', 'invalidUrl'],
  ];
  for (const [patch, field, code] of cases) {
    assert.deepEqual(validateModuleFields({ ...MODULE, ...patch }, CONTEXT), [{ field, code }]);
  }
});

test('an http or https address on any host passes, with or without a trailing slash', () => {
  const urls = [
    'https://github.com/ann/repo/',
    'https://gitlab.com/ann/my-module',
    'https://example.com/modules/my-module',
    'https://example.com/modules/my-module/',
    // ratchet-exempt(lint): a plain-http address is the accepted input under test
    'http://example.com/my-module',
  ];
  for (const url of urls) {
    assert.deepEqual(validateModuleFields({ ...MODULE, url }, CONTEXT), [], url);
  }
});

test('an installed id is allowed when it is an earlier publication of this module', () => {
  const context = {
    ...CONTEXT,
    installedPackageIds: ['my-module'],
    publishedModuleIds: ['my-module'],
  };
  assert.deepEqual(validateModuleFields(MODULE, context), []);
  const other = { ...CONTEXT, installedPackageIds: ['my-module'] };
  assert.deepEqual(validateModuleFields(MODULE, other), [{ field: 'id', code: 'reservedId' }]);
});

test('versions compare numerically and bump by patch', () => {
  assert.equal(compareExportVersions('1.10.0', '1.9.0'), 1);
  assert.equal(compareExportVersions('1.0.0', '1.0.0'), 0);
  assert.equal(compareExportVersions('0.9.9', '1.0.0'), -1);
  assert.equal(bumpExportVersionPatch('1.2.9'), '1.2.10');
  assert.equal(isExportVersion('1.0.0-beta'), false);
  assert.equal(isExportVersion(' 1.0.0'), false);
  assert.equal(isExportVersion(100), false);
});

test('authors split on commas', () => {
  assert.deepEqual(parseAuthors(' Ann ,Bob '), ['Ann', 'Bob']);
  assert.deepEqual(parseAuthors(''), []);
  assert.deepEqual(parseAuthors(['Ann']), ['Ann']);
});

test('register.js registers the JSON-encoded module id once the hook fires', () => {
  const moduleId = 'my-"module';
  const script = buildRegisterScript(moduleId);
  assert.ok(script.endsWith(');\n'));
  assert.equal(script.trimEnd().split('\n').length, 1);
  const calls = [];
  const hooks = [];
  const Hooks = {
    once: (name, fn) => {
      hooks.push({ name, fn });
    },
  };
  vm.runInNewContext(script, { Hooks });
  assert.deepEqual(
    hooks.map(({ name }) => name),
    ['fabricate.registerPublications']
  );
  hooks[0].fn({
    publications: {
      register: (request) => {
        calls.push({ ...request });
      },
    },
  });
  assert.deepEqual(calls, [{ moduleId, publication: 'publication.json' }]);
});
