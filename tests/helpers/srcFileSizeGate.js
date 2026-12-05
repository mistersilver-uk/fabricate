/**
 * The `src/` file-size gate: every file and function under `src/`, measured and paired across
 * base and head: the options `compareToBase` takes, shared so a sibling gate can prove `src/` is
 * still held.
 */
import { extname } from 'node:path';

import { byCodePoint } from './codePointOrder.js';
import {
  FUNCTION_THRESHOLD,
  markerOnlyLines,
  measureComponentFunctions,
  measureModuleFunctions,
  physicalLines,
  thresholdOf,
} from './unitSizes.js';

const FAMILY = 'file-size';
export const CORPUS_ROOT = 'src';
export const SCANNED_EXTENSIONS = Object.freeze(['.js', '.mjs', '.svelte']);
export const FILE_ID = 'file';

const inCorpus = (file) =>
  file.startsWith(`${CORPUS_ROOT}/`) && SCANNED_EXTENSIONS.includes(extname(file));

function functionsOf(file, text) {
  try {
    return extname(file) === '.svelte'
      ? measureComponentFunctions(text)
      : measureModuleFunctions(text);
  } catch (error) {
    // Neither parser knows the real path, so attribute it here rather than leave it to bisection.
    throw new Error(`${file} failed to parse: ${error.message}`, { cause: error });
  }
}

/** Every file and function one side lists, oversized or not, since matching sees them all. */
export function measureUnits(textOf, listFiles) {
  return listFiles().flatMap((file) => {
    const text = textOf(file);
    if (text === undefined) return [];
    const markers = markerOnlyLines(text);
    const within = (first, count) =>
      markers.filter((line) => line >= first && line < first + count).length;
    const whole = {
      file,
      id: FILE_ID,
      amount: physicalLines(text) - markers.length,
      lines: [1],
      limit: thresholdOf(file),
    };
    const functions = functionsOf(file, text).map((unit) => ({
      file,
      id: `function ${unit.symbol}`,
      symbol: unit.symbol,
      amount: unit.lines - within(unit.line, unit.lines),
      lines: [unit.line],
      limit: FUNCTION_THRESHOLD,
    }));
    return [whole, ...functions];
  });
}

export const oversized = (unit) => unit.amount > unit.limit;
const largestFirst = (left, right) =>
  right.amount - left.amount || byCodePoint(left.symbol, right.symbol);

/** Largest with largest: if any pairing keeps every unit from growing, this one does. */
function pairBySize(baseUnits, headUnits) {
  const base = [...baseUnits].sort(largestFirst);
  const head = [...headUnits].sort(largestFirst);
  return {
    pairs: head.slice(0, base.length).map((unit, index) => [base[index], unit]),
    baseLeft: base.slice(head.length),
    headLeft: head.slice(base.length),
  };
}

/**
 * One file's functions, matched by qualified symbol across all of them. A `#N` ordinal is
 * positional, so same-named siblings match by size; what is left pairs by size as renames.
 */
function matchFunctions(baseUnits, headUnits) {
  const byName = (units) => Map.groupBy(units, (unit) => unit.symbol.replace(/#\d+$/u, ''));
  const [baseGroups, headGroups] = [byName(baseUnits), byName(headUnits)];
  const pairs = [];
  const baseLeft = [];
  const headLeft = [];
  for (const [name, heads] of headGroups) {
    const matched = pairBySize(baseGroups.get(name) ?? [], heads);
    pairs.push(...matched.pairs);
    baseLeft.push(...matched.baseLeft);
    headLeft.push(...matched.headLeft);
  }
  for (const [name, bases] of baseGroups) if (!headGroups.has(name)) baseLeft.push(...bases);
  const renamed = pairBySize(baseLeft.filter(oversized), headLeft);
  return {
    pairs: [...pairs, ...renamed.pairs],
    added: renamed.headLeft,
    removed: renamed.baseLeft,
  };
}

/**
 * Leftover units across files: one removed from a file and added in another, matched by symbol
 * and then size, is a move, so it compares with where it came from rather than reading as new.
 */
function matchMoves(removed, added) {
  const byName = (units) => Map.groupBy(units, (unit) => unit.symbol.replace(/#\d+$/u, ''));
  const removedGroups = byName(removed);
  const result = { pairs: [], baseLeft: [], headLeft: [] };
  for (const [name, heads] of byName(added)) {
    const sources = (removedGroups.get(name) ?? []).filter((unit) =>
      heads.some((head) => head.file !== unit.file)
    );
    const matched = pairBySize(sources, heads);
    result.pairs.push(...matched.pairs);
    result.baseLeft.push(...matched.baseLeft);
    result.headLeft.push(...matched.headLeft);
    removedGroups.delete(name);
  }
  for (const units of removedGroups.values()) result.baseLeft.push(...units);
  return result;
}

/** A new oversized unit in a file whose oversized functions lost lines was split out of them. */
function addedId(unit, shrunk) {
  const sources = shrunk.filter((was) => was.file === unit.file).map((was) => was.symbol);
  return sources.length === 0
    ? unit.id
    : `${unit.id} (split from ${sources.join(', ')}: split further)`;
}

/** Keep the oversized units of both sides, a function keyed by its match on the other side. */
function pairUnits(baseEntries, headEntries) {
  const isFile = (entry) => entry.id === FILE_ID;
  const base = baseEntries.filter((entry) => isFile(entry) && oversized(entry));
  const head = headEntries.filter((entry) => isFile(entry) && oversized(entry));
  const files = new Set([...baseEntries, ...headEntries].map((entry) => entry.file));
  const functionsIn = (entries, file) =>
    entries.filter((entry) => entry.file === file && !isFile(entry));
  const matches = [...files].map((file) =>
    matchFunctions(functionsIn(baseEntries, file), functionsIn(headEntries, file))
  );
  const shrunk = matches.flatMap(({ pairs, removed }) => [
    ...pairs.filter(([was, now]) => oversized(was) && now.amount < was.amount).map(([was]) => was),
    ...removed,
  ]);
  const moved = matchMoves(
    matches.flatMap(({ removed }) => removed),
    matches.flatMap(({ added }) => added.filter(oversized))
  );
  for (const { pairs } of matches) {
    for (const [was, now] of pairs) {
      if (!oversized(now)) {
        if (oversized(was)) base.push(was);
        continue;
      }
      const id = was.symbol === now.symbol ? now.id : `function ${now.symbol} (was ${was.symbol})`;
      head.push({ ...now, id });
      if (oversized(was)) base.push({ ...was, id });
    }
  }
  for (const [was, now] of moved.pairs) {
    head.push(now);
    base.push({ ...was, file: now.file, id: now.id });
  }
  base.push(...moved.baseLeft);
  for (const unit of moved.headLeft) head.push({ ...unit, id: addedId(unit, shrunk) });
  return { base, head };
}

/** The `compareToBase` options of the `src/` gate, less the caller's `cwd`, `env` or `base`. */
export const SRC_FILE_SIZE_GATE = Object.freeze({
  family: FAMILY,
  corpusRoot: CORPUS_ROOT,
  include: inCorpus,
  measure: measureUnits,
  pair: pairUnits,
});
