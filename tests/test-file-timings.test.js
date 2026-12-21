/**
 * The per-file timing reporter over synthetic `node:test` events: it times each file from the
 * runner's file-level completion, ignores the tests inside, ranks the slowest and writes the job
 * summary only when it is given one.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import {
  createFileTimingsReporter,
  fileCompletion,
  slowestFilesTable,
} from '../scripts/lib/testFileTimings.mjs';

const ROOT = '/repo';
const WINDOWS_NAME = String.raw`tests\a.test.js`;
const WINDOWS_FILE = String.raw`C:\repo\tests\a.test.js`;
const complete = (name, ms, { file = `${ROOT}/${name}`, nesting = 0 } = {}) => ({
  type: 'test:complete',
  data: { name, file, nesting, details: { duration_ms: ms } },
});

/** One file's events as the runner emits them: its tests, then the file's own completion. */
const fileEvents = (name, ms) => [
  { type: 'test:start', data: { name: 'a test', file: `${ROOT}/${name}`, nesting: 0 } },
  complete('a test', ms / 10, { file: `${ROOT}/${name}` }),
  complete('a subtest', ms / 20, { file: `${ROOT}/${name}`, nesting: 1 }),
  { type: 'test:pass', data: { name, file: `${ROOT}/${name}`, nesting: 0 } },
  complete(name, ms),
];

async function* streamOf(events) {
  yield* events;
}

async function drain(reporter, events) {
  const out = [];
  for await (const chunk of reporter(streamOf(events))) out.push(chunk);
  return out.join('');
}

/** The table's data rows as `[file, seconds]`. */
const rowsOf = (table) =>
  table
    .split('\n')
    .map((line) => line.match(/^\| `([^`]+)` \| ([\d.]+) \|$/))
    .filter(Boolean)
    .map(([, file, seconds]) => [file, Number(seconds)]);

const dirs = [];
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

describe('the per-file timing reporter', () => {
  it('reads only the event that closes a whole file', () => {
    assert.deepEqual(fileCompletion(complete('tests/a.test.js', 1200)), {
      file: 'tests/a.test.js',
      ms: 1200,
    });
    assert.deepEqual(fileCompletion(complete(WINDOWS_NAME, 5, { file: WINDOWS_FILE })), {
      file: 'tests/a.test.js',
      ms: 5,
    });
    for (const other of [
      complete('a test', 3, { file: `${ROOT}/tests/a.test.js` }),
      complete('tests/a.test.js', 3, { nesting: 1 }),
      { type: 'test:pass', data: complete('tests/a.test.js', 3).data },
      { type: 'test:complete', data: { name: 'tests/a.test.js', nesting: 0 } },
    ]) {
      assert.equal(fileCompletion(other), null);
    }
  });

  it('ranks files slowest first and keeps only the limit', async () => {
    const events = [
      ...fileEvents('tests/quick.test.js', 400),
      ...fileEvents('tests/slow.test.js', 9000),
      ...fileEvents('tests/middle.test.js', 2500),
    ];
    const table = await drain(createFileTimingsReporter({ limit: 2 }), events);
    assert.deepEqual(rowsOf(table), [
      ['tests/slow.test.js', 9],
      ['tests/middle.test.js', 2.5],
    ]);
  });

  it('appends the table to the job summary it is given, and only then', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fabricate-file-timings-'));
    dirs.push(dir);
    const summaryPath = join(dir, 'summary.md');
    const events = fileEvents('tests/one.test.js', 1500);
    const yielded = await drain(createFileTimingsReporter({ summaryPath }), events);
    const written = readFileSync(summaryPath, 'utf8');
    assert.deepEqual(rowsOf(written), [['tests/one.test.js', 1.5]]);
    assert.deepEqual(rowsOf(yielded), rowsOf(written));

    await drain(createFileTimingsReporter(), events);
    assert.equal(readFileSync(summaryPath, 'utf8'), written, 'no path, no summary write');
  });

  it('reports nothing when no file completed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'fabricate-file-timings-'));
    dirs.push(dir);
    const summaryPath = join(dir, 'summary.md');
    const output = await drain(createFileTimingsReporter({ summaryPath }), [
      complete('a test', 4, { file: `${ROOT}/tests/a.test.js` }),
    ]);
    assert.equal(output, '');
    assert.equal(slowestFilesTable(new Map()), '');
    assert.throws(() => readFileSync(summaryPath), { code: 'ENOENT' });
  });
});
