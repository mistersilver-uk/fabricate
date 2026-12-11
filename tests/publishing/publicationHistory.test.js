import assert from 'node:assert/strict';
import { test } from 'node:test';

import { planPublication, suggestExportVersion } from '../../src/publishing/publicationBuilder.js';
import { SHARED_PACK_NAME } from '../../src/publishing/stableIds.js';

import {
  input,
  link,
  member,
  payloadA,
  payloadB,
  publishedPayload,
  systemOf,
  uuidOf,
} from './publicationFixture.js';

test('earlier UUIDs from the prior record become aliases after the rewrite pass', async () => {
  const current = uuidOf('sys-a-items', 'component', 'comp-herb');
  const earlier = uuidOf(SHARED_PACK_NAME, 'component', 'comp-herb');
  const base = await planPublication(input());
  const priorRecord = {
    emittedItemUuids: { 'component:comp-herb': [current, earlier, earlier] },
    systems: {},
  };
  const result = await planPublication(input({ priorRecord }));
  const system = publishedPayload(result, 'sys-a').system;
  assert.deepEqual(system.components[1].aliasItemUuids, [earlier]);
  assert.deepEqual(system.tools[0].aliasItemUuids, [earlier]);
  assert.deepEqual(system.components[0].aliasItemUuids, []);
  assert.equal(systemOf(result, 'sys-a').contentHash, systemOf(base, 'sys-a').contentHash);
  assert.deepEqual(result.publicationRecord.emittedItemUuids['component:comp-herb'], [
    current,
    earlier,
  ]);
});

test('a component that becomes shared ships with its earlier pack UUID as an alias', async () => {
  const earlier = uuidOf('sys-a-items', 'component', 'comp-herb');
  const b = payloadB();
  b.system.components.push({ id: 'comp-herb', ...link('Item.herb') });
  b.componentScope.membership.push(member('comp-herb', 'sys-b'));
  const result = await planPublication(
    input({
      systems: [input().systems[0], { payload: b, exportVersion: '2.0.0' }],
      priorRecord: { emittedItemUuids: { 'component:comp-herb': [earlier] } },
    })
  );
  const shared = uuidOf(SHARED_PACK_NAME, 'component', 'comp-herb');
  const herbOfB = publishedPayload(result, 'sys-b').system.components[2];
  assert.equal(herbOfB.originItemUuid, shared);
  assert.deepEqual(herbOfB.aliasItemUuids, [earlier]);
  assert.deepEqual(result.publicationRecord.emittedItemUuids['component:comp-herb'], [
    earlier,
    shared,
  ]);
});

test('the publication record lists the systems, packs and emitted UUIDs', async () => {
  const result = await planPublication(input());
  const record = result.publicationRecord;
  assert.deepEqual(record.module.authors, ['Ann']);
  assert.deepEqual(record.systemIds, ['sys-a', 'sys-b']);
  assert.deepEqual(Object.keys(record.packs), [SHARED_PACK_NAME, 'sys-a-items', 'sys-b-items']);
  assert.deepEqual(record.packs['sys-a-items'], { label: 'Alpha', systemIds: ['sys-a'] });
  assert.equal(record.systems['sys-a'].exportVersion, '1.0.0');
  assert.equal(record.systems['sys-a'].contentHash, systemOf(result, 'sys-a').contentHash);
  assert.deepEqual(record.emittedItemUuids['recipeItem:rb-1'], [
    uuidOf(SHARED_PACK_NAME, 'recipeItem', 'rb-1'),
  ]);
  assert.equal(record.publishedAt, input().publishedAt);
});

test('changed content at an unraised version warns and suggests a patch bump', async () => {
  const priorRecord = {
    emittedItemUuids: {},
    systems: { 'sys-a': { exportVersion: '1.0.0', contentHash: 'stale' } },
  };
  const result = await planPublication(input({ priorRecord }));
  const alpha = systemOf(result, 'sys-a');
  assert.deepEqual(
    alpha.warnings
      .filter(({ code }) => code === 'exportVersionNotRaised')
      .map((w) => w.recordedVersion),
    ['1.0.0']
  );
  assert.equal(alpha.suggestedExportVersion, '1.0.1');
  assert.equal(alpha.suggestionReason, 'changed');
  assert.equal(systemOf(result, 'sys-b').suggestionReason, 'new');
  assert.equal(result.ok, true);
});

test('suggested export versions follow the record', () => {
  assert.deepEqual(suggestExportVersion(undefined, null, 'h'), { version: '1.0.0', reason: 'new' });
  assert.deepEqual(suggestExportVersion('2.0.0', null, 'h'), { version: '2.0.0', reason: 'new' });
  const recorded = { exportVersion: '1.9.0', contentHash: 'h' };
  assert.deepEqual(suggestExportVersion('1.10.0', recorded, 'x'), {
    version: '1.10.1',
    reason: 'changed',
  });
  assert.deepEqual(suggestExportVersion('1.0.0', recorded, 'x'), {
    version: '1.9.1',
    reason: 'changed',
  });
  assert.deepEqual(suggestExportVersion('1.9.0', recorded, 'h'), {
    version: '1.9.0',
    reason: 'unchanged',
  });
  assert.deepEqual(suggestExportVersion('1.0.0', recorded, 'h'), {
    version: '1.0.0',
    reason: 'unchanged',
  });
});

const withSystems = (systems, extra = {}) => input({ systems, ...extra });
const alphaAt = (exportVersion, payload = payloadA()) => ({ payload, exportVersion });
const betaAt = (exportVersion) => ({ payload: payloadB(), exportVersion });

test('the shipped payload carries the export version it is published at', async () => {
  const result = await planPublication(withSystems([alphaAt('1.0.1'), betaAt('2.0.0')]));
  assert.equal(publishedPayload(result, 'sys-a').system.exportVersion, '1.0.1');
  assert.equal(result.publication.systems[0].exportVersion, '1.0.1');
  assert.equal(result.publicationRecord.systems['sys-a'].exportVersion, '1.0.1');
});

test('publishing then reopening suggests the current version, unchanged and without warning', async () => {
  const first = await planPublication(withSystems([alphaAt('1.0.1'), betaAt('2.0.0')]));
  const persisted = payloadA();
  persisted.system.exportVersion = '1.0.1';
  const reopened = await planPublication(
    withSystems([alphaAt('1.0.1', persisted), betaAt('2.0.0')], {
      priorRecord: first.publicationRecord,
    })
  );
  const alpha = systemOf(reopened, 'sys-a');
  assert.equal(alpha.suggestionReason, 'unchanged');
  assert.equal(alpha.suggestedExportVersion, '1.0.1');
  assert.ok(alpha.warnings.every(({ code }) => !(code === 'exportVersionNotRaised')));
});

test('a system left out of one publication keeps its record entry for the next', async () => {
  const v1 = await planPublication(withSystems([alphaAt('1.0.0'), betaAt('2.0.0')]));
  const v2 = await planPublication(
    withSystems([betaAt('2.0.0')], { priorRecord: v1.publicationRecord })
  );
  assert.deepEqual(v2.publicationRecord.systems['sys-a'], v1.publicationRecord.systems['sys-a']);
  assert.deepEqual(v2.publicationRecord.systemIds, ['sys-b']);
  assert.ok(!Object.keys(v2.publicationRecord.packs).includes('sys-a-items'));
  const changed = payloadA();
  changed.recipes[0].name = 'Stronger Tonic';
  const v3 = await planPublication(
    withSystems([alphaAt('1.0.0', changed), betaAt('2.0.0')], {
      priorRecord: v2.publicationRecord,
    })
  );
  const alpha = systemOf(v3, 'sys-a');
  assert.equal(alpha.suggestionReason, 'changed');
  assert.ok(alpha.warnings.some(({ code }) => code === 'exportVersionNotRaised'));
});

test('earlier UUIDs filed under the item kind alias a document whose kind changed', async () => {
  const earlier = uuidOf('sys-a-items', 'item', 'Item.root');
  const a = payloadA();
  a.system.components.push({ id: 'comp-root', name: 'Root', ...link('Item.root') });
  a.componentScope.membership.push(member('comp-root', 'sys-a'));
  const result = await planPublication(
    withSystems([alphaAt('1.0.0', a), betaAt('2.0.0')], {
      priorRecord: { emittedItemUuids: { 'item:Item.root': [earlier] } },
    })
  );
  const root = publishedPayload(result, 'sys-a').system.components[2];
  assert.equal(root.originItemUuid, uuidOf('sys-a-items', 'component', 'comp-root'));
  assert.deepEqual(root.aliasItemUuids, [earlier]);
});

test('an existing alias that rewrites to the record own link is dropped', async () => {
  const a = payloadA();
  a.system.components[1].aliasItemUuids = ['Item.herb', 'Item.gem', 'Item.gem'];
  const result = await planPublication(withSystems([alphaAt('1.0.0', a), betaAt('2.0.0')]));
  const herb = publishedPayload(result, 'sys-a').system.components[1];
  assert.ok(!herb.aliasItemUuids.includes(herb.originItemUuid));
  assert.deepEqual(herb.aliasItemUuids, [uuidOf('sys-a-items', 'item', 'Item.gem')]);
});
