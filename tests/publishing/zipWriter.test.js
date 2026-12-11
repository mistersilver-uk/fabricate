import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { crc32 as zlibCrc32 } from 'node:zlib';

import { listEntries, readEntries } from '../../scripts/lib/zipRead.js';
import { crc32, writeStoreZip } from '../../src/publishing/zipWriter.js';

function withZipFile(t, bytes) {
  const directory = mkdtempSync(path.join(tmpdir(), 'fab-zip-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'out.zip');
  writeFileSync(file, bytes);
  return file;
}

const MEMBERS = [
  { path: 'my-module/module.json', text: '{"id":"my-module"}\n' },
  { path: 'my-module/packs/caf\u{E9}-items.db', text: '{"name":"Th\u{E9} \u{1F9EA}"}\n' },
  { path: 'my-module/scripts/empty.js', text: '' },
  { path: 'my-module/raw.bin', bytes: Uint8Array.from([0, 255, 10, 13]) },
];

test('crc32 matches node zlib', () => {
  for (const sample of ['', 'a', 'The quick brown fox', '\u{1F9EA} caf\u{E9}']) {
    const bytes = new TextEncoder().encode(sample);
    assert.equal(crc32(bytes), zlibCrc32(bytes), JSON.stringify(sample));
  }
});

test('the archive reads back member by member with STORE, matching CRCs and UTF-8 names', (t) => {
  const file = withZipFile(t, writeStoreZip(MEMBERS));
  const entries = listEntries(file);
  assert.deepEqual(
    entries.map(({ name }) => name),
    MEMBERS.map((member) => member.path)
  );
  for (const entry of entries) assert.equal(entry.method, 0);
  const read = readEntries(file, () => true);
  for (const member of MEMBERS) {
    const expected = member.bytes ?? new TextEncoder().encode(member.text);
    const actual = read.get(member.path);
    assert.deepEqual(new Uint8Array(actual), expected, member.path);
    assert.equal(crc32(expected), zlibCrc32(actual), member.path);
  }
});

test('each record carries the UTF-8 flag, the fixed DOS stamp and the CRC zlib computes', () => {
  const bytes = writeStoreZip(MEMBERS);
  const view = new DataView(bytes.buffer);
  let offset = 0;
  for (const member of MEMBERS) {
    const data = member.bytes ?? new TextEncoder().encode(member.text);
    assert.equal(view.getUint32(offset, true), 0x04_03_4b_50);
    assert.equal(view.getUint16(offset + 6, true) & 0x08_00, 0x08_00);
    assert.equal(view.getUint16(offset + 10, true), 0);
    assert.equal(view.getUint16(offset + 12, true), (1 << 5) | 1);
    assert.equal(view.getUint32(offset + 14, true), zlibCrc32(data));
    offset += 30 + view.getUint16(offset + 26, true) + data.length;
  }
});

test('the same members give the same bytes', () => {
  assert.deepEqual(writeStoreZip(MEMBERS), writeStoreZip(structuredClone(MEMBERS)));
});

test('an unsafe or repeated member path is refused', () => {
  for (const bad of ['/abs', 'a/../b', String.raw`a\b`, 'dir/', '', 'a//b', './a']) {
    assert.throws(() => writeStoreZip([{ path: bad, text: '' }]), Error, bad);
  }
  assert.throws(() =>
    writeStoreZip([
      { path: 'a', text: '' },
      { path: 'a', text: 'x' },
    ])
  );
  assert.throws(() => writeStoreZip([{ path: 'a' }]), TypeError);
});

test('an empty archive is a bare end record', () => {
  const bytes = writeStoreZip([]);
  assert.equal(bytes.length, 22);
  assert.equal(new DataView(bytes.buffer).getUint32(0, true), 0x06_05_4b_50);
});

test('the central directory and end record describe every member exactly', () => {
  const bytes = writeStoreZip(MEMBERS);
  const view = new DataView(bytes.buffer);
  const end = bytes.length - 22;
  assert.equal(view.getUint32(end, true), 0x06_05_4b_50);
  assert.equal(view.getUint16(end + 8, true), MEMBERS.length);
  assert.equal(view.getUint16(end + 10, true), MEMBERS.length);
  const directorySize = view.getUint32(end + 12, true);
  const directoryOffset = view.getUint32(end + 16, true);
  assert.equal(directoryOffset + directorySize, end);
  let cursor = directoryOffset;
  for (const member of MEMBERS) {
    const data = member.bytes ?? new TextEncoder().encode(member.text);
    assert.equal(view.getUint32(cursor, true), 0x02_01_4b_50);
    assert.equal(view.getUint16(cursor + 8, true) & 0x08_00, 0x08_00);
    assert.equal(view.getUint16(cursor + 10, true), 0);
    assert.equal(view.getUint16(cursor + 12, true), 0);
    assert.equal(view.getUint16(cursor + 14, true), (1 << 5) | 1);
    assert.equal(view.getUint32(cursor + 16, true), zlibCrc32(data));
    assert.equal(view.getUint32(cursor + 20, true), data.length);
    assert.equal(view.getUint32(cursor + 24, true), data.length);
    const nameLength = view.getUint16(cursor + 28, true);
    const localOffset = view.getUint32(cursor + 42, true);
    assert.equal(view.getUint32(localOffset, true), 0x04_03_4b_50);
    const name = new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    assert.equal(name, member.path);
    cursor += 46 + nameLength;
  }
  assert.equal(cursor, end);
});
