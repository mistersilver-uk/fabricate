/**
 * A `node:test` reporter that times each test file: its process's whole run, from the file-level
 * `test:complete` event the runner emits for it. At the end it yields the slowest files as a markdown
 * table and, when `GITHUB_STEP_SUMMARY` names a file, appends the table to the job summary.
 */
import { appendFileSync } from 'node:fs';

export const SLOWEST_FILES = 25;

const posix = (file) => file.replaceAll('\\', '/');

/** The file and milliseconds of an event closing a whole test file, or null for any other event. */
export function fileCompletion(event) {
  if (event?.type !== 'test:complete') return null;
  const { name, file, nesting, details } = event.data ?? {};
  if (nesting !== 0 || typeof name !== 'string' || typeof file !== 'string') return null;
  if (!posix(file).endsWith(posix(name))) return null;
  const ms = details?.duration_ms;
  return Number.isFinite(ms) ? { file: posix(name), ms } : null;
}

/** The `limit` slowest files of `timings` (a file-to-milliseconds map) as a markdown table. */
export function slowestFilesTable(timings, limit = SLOWEST_FILES) {
  const rows = [...timings]
    .sort(([fileA, a], [fileB, b]) => b - a || (fileA < fileB ? -1 : 1))
    .slice(0, limit)
    .map(([file, ms]) => `| \`${file}\` | ${(ms / 1000).toFixed(1)} |`);
  if (rows.length === 0) return '';
  const total = [...timings.values()].reduce((sum, ms) => sum + ms, 0);
  return [
    `### Slowest ${rows.length} of ${timings.size} test files`,
    '',
    `All files together took ${(total / 1000).toFixed(1)} s of process time.`,
    '',
    '| File | Seconds |',
    '| --- | ---: |',
    ...rows,
    '',
  ].join('\n');
}

/** The reporter, appending its table to `summaryPath` when one is given. */
export function createFileTimingsReporter({ summaryPath, limit = SLOWEST_FILES } = {}) {
  return async function* fileTimingsReporter(source) {
    const timings = new Map();
    for await (const event of source) {
      const done = fileCompletion(event);
      if (done) timings.set(done.file, (timings.get(done.file) ?? 0) + done.ms);
    }
    const table = slowestFilesTable(timings, limit);
    if (!table) return;
    if (summaryPath) appendFileSync(summaryPath, `${table}\n`);
    yield table;
  };
}

// An async generator itself: the runner composes a reporter by its function kind.
export default async function* fileTimingsReporter(source) {
  yield* createFileTimingsReporter({ summaryPath: process.env.GITHUB_STEP_SUMMARY })(source);
}
