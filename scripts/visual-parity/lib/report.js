/** The `--json` report both passes write: what they print, as data, with its counts. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Each list keyed by name, with a `counts` entry per list so a reader can check none was dropped. */
export function buildReport(pass, lists) {
  const entries = Object.fromEntries(
    Object.entries(lists).map(([name, list]) => [name, [...list]])
  );
  const counts = Object.fromEntries(
    Object.entries(entries).map(([name, list]) => [name, list.length])
  );
  return { pass, counts, ...entries };
}

/** Write `report` to the `--json` path when one was given. */
export function writeReport(path, report) {
  if (path) writeFileSync(resolve(process.cwd(), path), `${JSON.stringify(report, null, 2)}\n`);
}
