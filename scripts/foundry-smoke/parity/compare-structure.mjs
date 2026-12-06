/**
 * Compare two parity captures' structure: `node compare-structure.mjs <dirA> <dirB>`, each a capture
 * directory holding `manifest.json`. Prints every row reached on one side only and every row whose
 * structure digest differs, with its first diverging outline line; exits non-zero on any difference.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { structureDifferences } from './structure.mjs';

/** `{ [rowId]: digest }` over the capture's reached rows; throws unless every one has a digest. */
async function reachedDigests(dir) {
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  if (manifest.structureVersion !== 1) throw new Error(`${dir} has no structureVersion 1 manifest`);
  const reached = (manifest.entries ?? []).filter((entry) => entry.status === 'reached');
  const missing = reached.find((entry) => typeof entry.structure?.digest !== 'string');
  if (missing) throw new Error(`${dir}: the reached row ${missing.id} has no structure digest`);
  return Object.fromEntries(reached.map((entry) => [entry.id, entry.structure.digest]));
}

/** The structure file's lines for `id`, or none when it is missing. */
async function outlineOf(dir, id) {
  const text = await readFile(join(dir, `${id}.structure.txt`), 'utf8').catch(() => '');
  return text.split('\n');
}

/** The first line at which the two outlines of `id` part, as printable text. */
async function firstDivergence(left, right, id) {
  const [a, b] = await Promise.all([outlineOf(left, id), outlineOf(right, id)]);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    if (a[index] !== b[index]) {
      return `line ${index + 1}:\n    < ${a[index] ?? '(end)'}\n    > ${b[index] ?? '(end)'}`;
    }
  }
  return 'the outlines are equal; the digests differ';
}

const [left, right] = process.argv.slice(2);
if (!left || !right) {
  process.stderr.write('usage: node compare-structure.mjs <dirA> <dirB>\n');
  process.exit(2);
}
const differences = structureDifferences(await reachedDigests(left), await reachedDigests(right));
for (const { id, side } of differences) {
  const only = side === 'left' ? left : right;
  const detail =
    side === 'both'
      ? `structure differs at ${await firstDivergence(left, right, id)}`
      : `reached only in ${only}`;
  process.stdout.write(`${id}: ${detail}\n`);
}
process.stdout.write(`${differences.length} structure difference(s)\n`);
process.exit(differences.length > 0 ? 1 : 0);
