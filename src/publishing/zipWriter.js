/**
 * A pure STORE-only ZIP writer: no compression, CRC-32 per member, a fixed DOS timestamp and UTF-8
 * names, so the same members in the same order always give the same bytes.
 */

const LOCAL_SIGNATURE = 0x04_03_4b_50;
const CENTRAL_SIGNATURE = 0x02_01_4b_50;
const END_SIGNATURE = 0x06_05_4b_50;
const VERSION = 20;
const UTF8_NAME_FLAG = 0x08_00;
const METHOD_STORE = 0;
/** 1980-01-01 00:00:00, the earliest DOS date. */
const DOS_TIME = 0;
const DOS_DATE = (1 << 5) | 1;
const MAX_ENTRIES = 0xff_ff;
const MAX_SIZE = 0xff_ff_ff_ff;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xed_b8_83_20 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** The CRC-32 (IEEE 802.3) of a byte array, as an unsigned integer. */
export function crc32(bytes) {
  let crc = 0xff_ff_ff_ff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xff_ff_ff_ff) >>> 0;
}

function memberBytes(entry) {
  if (entry.bytes instanceof Uint8Array) return entry.bytes;
  if (typeof entry.text === 'string') return new TextEncoder().encode(entry.text);
  throw new TypeError(`ZIP member ${entry.path} needs bytes or text`);
}

function assertMemberPath(path, seen) {
  const valid =
    typeof path === 'string' &&
    path !== '' &&
    !path.startsWith('/') &&
    !path.endsWith('/') &&
    !path.includes('\\') &&
    path.split('/').every((segment) => !['', '.', '..'].includes(segment));
  if (!valid) throw new Error(`Invalid ZIP member path: ${String(path)}`);
  if (seen.has(path)) throw new Error(`Duplicate ZIP member path: ${path}`);
  seen.add(path);
}

/** The header fields a local and a central record share, from "version needed" to the name length. */
function writeCommonFields(view, offset, member) {
  view.setUint16(offset, VERSION, true);
  view.setUint16(offset + 2, UTF8_NAME_FLAG, true);
  view.setUint16(offset + 4, METHOD_STORE, true);
  view.setUint16(offset + 6, DOS_TIME, true);
  view.setUint16(offset + 8, DOS_DATE, true);
  view.setUint32(offset + 10, member.crc, true);
  view.setUint32(offset + 14, member.data.length, true);
  view.setUint32(offset + 18, member.data.length, true);
  view.setUint16(offset + 22, member.name.length, true);
  view.setUint16(offset + 24, 0, true);
}

function localRecord(member) {
  const record = new Uint8Array(30 + member.name.length + member.data.length);
  const view = new DataView(record.buffer);
  view.setUint32(0, LOCAL_SIGNATURE, true);
  writeCommonFields(view, 4, member);
  record.set(member.name, 30);
  record.set(member.data, 30 + member.name.length);
  return record;
}

function centralRecord(member) {
  const record = new Uint8Array(46 + member.name.length);
  const view = new DataView(record.buffer);
  view.setUint32(0, CENTRAL_SIGNATURE, true);
  view.setUint16(4, VERSION, true);
  writeCommonFields(view, 6, member);
  view.setUint32(42, member.offset, true);
  record.set(member.name, 46);
  return record;
}

function endRecord(count, directorySize, directoryOffset) {
  const record = new Uint8Array(22);
  const view = new DataView(record.buffer);
  view.setUint32(0, END_SIGNATURE, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, directorySize, true);
  view.setUint32(16, directoryOffset, true);
  return record;
}

function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/**
 * The ZIP archive of `entries`, in the given order. Each entry is `{ path, text }` (encoded as
 * UTF-8) or `{ path, bytes }`; a path is a relative `/`-separated file path and must be unique.
 * Archives past the classic 65535-member or 4 GiB limits throw, as no ZIP64 record is written.
 *
 * @param {ReadonlyArray<{path: string, text?: string, bytes?: Uint8Array}>} entries
 * @returns {Uint8Array}
 */
export function writeStoreZip(entries) {
  if (entries.length > MAX_ENTRIES) throw new Error('Too many ZIP members');
  const seen = new Set();
  const encoder = new TextEncoder();
  const locals = [];
  const members = [];
  let offset = 0;
  for (const entry of entries) {
    assertMemberPath(entry.path, seen);
    const data = memberBytes(entry);
    const member = { name: encoder.encode(entry.path), data, crc: crc32(data), offset };
    const local = localRecord(member);
    offset += local.length;
    if (offset > MAX_SIZE) throw new Error('ZIP archive too large');
    locals.push(local);
    members.push(member);
  }
  const central = members.map(centralRecord);
  const directorySize = central.reduce((total, record) => total + record.length, 0);
  return concat([...locals, ...central, endRecord(members.length, directorySize, offset)]);
}
