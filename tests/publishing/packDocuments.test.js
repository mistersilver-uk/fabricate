import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  assetPathWarnings,
  buildPackDocument,
  canonicalJson,
  packDocumentHash,
} from '../../src/publishing/packDocuments.js';
import {
  ITEM_HTML_PATHS,
  PROVENANCE_PATHS,
  createReferenceRewriter,
} from '../../src/publishing/referenceRewriter.js';
import { sha256Hex } from '../../src/publishing/sha256.js';

import { createSeams, sourceItem } from './publicationSeams.js';

const ID = 'PackDoc000000001';
const HERB_TARGET = 'Compendium.my-module.a-items.Item.HerbHerbHerbHerb';
const seams = createSeams({
  items: {
    'Item.self': sourceItem('self', 'Self'),
    'Item.herb': sourceItem('herb', 'Herb'),
    'Compendium.dnd5e.items.Item.sword': sourceItem('sword', 'Sword'),
  },
});
const TARGETS = {
  'Item.herb': HERB_TARGET,
  'Item.self': 'Compendium.my-module.a-items.Item.' + ID,
};

function rewriter() {
  return createReferenceRewriter({
    classify: seams.classify,
    packagedTarget: (canonical) => TARGETS[canonical] ?? null,
    selfUuids: ['Item.self'],
    provenancePaths: PROVENANCE_PATHS,
    htmlPaths: ITEM_HTML_PATHS,
  });
}

function build(source, selectedSystemIds = ['sys-a']) {
  return buildPackDocument(source, {
    id: ID,
    selectedSystemIds,
    rewrite: rewriter(),
    selfUuids: ['Item.self'],
  });
}

function richSource() {
  return sourceItem('self', 'Self', {
    system: {
      description: {
        value: '<p>@UUID[Item.herb]{Herb} and @UUID[Compendium.dnd5e.items.Item.sword]</p>',
        chat: '@UUID[.relative]',
      },
      unidentified: { description: '@UUID[Item.herb]' },
    },
    effects: [
      {
        _id: 'EffectEffect0001',
        origin: 'Item.self',
        description: '@UUID[Item.herb]',
        _stats: { systemId: 'dnd5e', systemVersion: '5.1.0', createdTime: 5 },
      },
    ],
    flags: {
      core: { sourceId: 'Item.herb' },
      fabricate: {
        roles: { 'sys-a': { componentId: 'c1' }, 'sys-x': { componentId: 'c2' } },
        publication: { hash: 'stale' },
        originItemUuid: 'Item.herb',
      },
    },
  });
}

test('the document carries no source-world state', () => {
  const { document } = build(richSource());
  assert.equal(document._id, ID);
  assert.deepEqual(document._stats, { systemId: 'dnd5e', systemVersion: '5.1.0' });
  assert.deepEqual(document.effects[0]._stats, { systemId: 'dnd5e', systemVersion: '5.1.0' });
  assert.deepEqual(document.ownership, { default: 0 });
  assert.equal(document.folder, null);
  assert.equal(document.sort, richSource().sort);
  assert.deepEqual(Object.keys(document.flags.fabricate.roles), ['sys-a']);
  assert.equal(document.effects[0]._id, 'EffectEffect0001');
});

test('the whole source is walked: HTML, provenance and fabricate flags', () => {
  const { document } = build(richSource());
  assert.ok(document.system.description.value.includes(`@UUID[${HERB_TARGET}]`));
  assert.ok(document.system.description.value.includes('Compendium.dnd5e.items.Item.sword'));
  assert.equal(document.system.description.chat, '@UUID[.relative]');
  assert.ok(document.system.unidentified.description.includes(HERB_TARGET));
  assert.ok(document.effects[0].description.includes(HERB_TARGET));
  assert.equal(document.effects[0].origin, TARGETS['Item.self']);
  assert.equal(document.flags.core.sourceId, HERB_TARGET);
  assert.equal(document.flags.fabricate.originItemUuid, HERB_TARGET);
});

test('provenance into a world Item outside the publication is dropped with a warning', () => {
  const source = sourceItem('self', 'Self', {
    _stats: { systemId: 'dnd5e', systemVersion: '1', compendiumSource: 'Item.missing' },
    flags: { core: { sourceId: 'Item.missing' } },
  });
  const { document, rewrite } = build(source);
  assert.equal(document.flags.core.sourceId, undefined);
  assert.equal(rewrite.blockers.length, 0);
  assert.ok(rewrite.warnings.some((warning) => warning.cls === 'provenance'));
});

test('the hash flag is the canonical-JSON SHA-256 of the document before the flag is added', () => {
  const { document } = build(richSource());
  const { hash } = document.flags.fabricate.publication;
  const withoutFlag = structuredClone(document);
  delete withoutFlag.flags.fabricate.publication;
  delete withoutFlag._stats;
  for (const effect of withoutFlag.effects) delete effect._stats;
  assert.equal(hash, sha256Hex(canonicalJson(withoutFlag)));
  assert.match(hash, /^[0-9a-f]{64}$/);
});

test('a _stats-only change leaves the hash unchanged, any other change moves it', () => {
  const base = build(richSource()).document.flags.fabricate.publication.hash;
  const statsOnly = richSource();
  statsOnly._stats.systemVersion = '9.9.9';
  statsOnly.effects[0]._stats.systemVersion = '9.9.9';
  assert.equal(build(statsOnly).document.flags.fabricate.publication.hash, base);
  const renamed = richSource();
  renamed.name = 'Renamed';
  assert.notEqual(build(renamed).document.flags.fabricate.publication.hash, base);
});

test('the hash ignores key order', () => {
  const document = { b: 1, a: { d: [1, { f: 1, e: 2 }], c: null } };
  const reordered = { a: { c: null, d: [1, { e: 2, f: 1 }] }, b: 1 };
  assert.equal(packDocumentHash(document), packDocumentHash(reordered));
});

test('an invalid embedded id gets a stable valid one and is reported', () => {
  const source = sourceItem('self', 'Self', { effects: [{ _id: 'bad', name: 'E' }] });
  const first = build(source);
  const second = build(source);
  assert.match(first.document.effects[0]._id, /^[A-Za-z0-9]{16}$/);
  assert.equal(first.document.effects[0]._id, second.document.effects[0]._id);
  assert.equal(first.replacedEmbeddedIds.length, 1);
  assert.equal(first.replacedEmbeddedIds[0].from, 'bad');
});

test('a replaced embedded id is in place before the rewrite and the hash', () => {
  const source = sourceItem('self', 'Self', {
    effects: [{ _id: 'bad', name: 'E' }],
    system: { description: { value: '@UUID[Item.self.ActiveEffect.bad] label' } },
  });
  const { document } = build(source);
  const newId = document.effects[0]._id;
  assert.equal(
    document.system.description.value,
    `@UUID[${TARGETS['Item.self']}.ActiveEffect.${newId}] label`
  );
  const shipped = structuredClone(document);
  delete shipped.flags.fabricate;
  assert.equal(document.flags.fabricate.publication.hash, packDocumentHash(shipped));
});

test('the source object is not mutated', () => {
  const source = richSource();
  const before = structuredClone(source);
  build(source);
  assert.deepEqual(source, before);
});

test('asset paths outside the allowed folders warn', () => {
  const document = {
    img: 'worlds/mine/hero.webp',
    effects: [{ img: 'icons/svg/aura.svg' }],
    system: {
      a: { img: 'systems/dnd5e/icons/x.webp' },
      b: { img: 'modules/addon/art.webp' },
      c: { img: 'modules/other/art.webp' },
      d: { src: '' },
      e: { img: 'data:image/png;base64,AAAA' },
      f: { img: 'systems/pf2e/x.webp' },
      g: { img: 'https://example.test/art.webp' },
      // ratchet-exempt(lint): a plain-http address is the accepted input under test
      h: { img: 'http://example.test/art.webp' },
      i: { img: '//cdn.example.test/art.webp' },
      j: { img: 'ftp://example.test/art.webp' },
    },
  };
  const warnings = assetPathWarnings(document, {
    gameSystemId: 'dnd5e',
    requiredModuleIds: ['addon'],
  });
  assert.deepEqual(
    warnings.map(({ path }) => path),
    ['img', 'system.c.img', 'system.f.img', 'system.i.img', 'system.j.img']
  );
  for (const warning of warnings) assert.equal(warning.code, 'assetPath');
});
