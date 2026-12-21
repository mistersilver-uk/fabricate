/**
 * A content-addressed cache of raw Svelte compiler output for the mounted-component harness, held in
 * memory and on disk so parallel test processes share it. The key covers everything the output
 * depends on; an entry is written by temp file and rename, so no reader sees a partial one, and an
 * unreadable entry is recompiled. The cache never fails a compile: a failed write only skips storing.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compile, compileModule, VERSION } from 'svelte/compiler';

/** Bumped when the stored entry's shape changes, so an older entry is never read as current. */
const SCHEMA = 'fabricate-svelte-compile-v1';

export const DEFAULT_SVELTE_CACHE_DIR = fileURLToPath(
  new URL('../../node_modules/.cache/fabricate-svelte-tests/', import.meta.url)
);

const KINDS = new Set(['compile', 'compileModule']);

/** The entry's key: a digest of the schema, compile kind, filename, source, options and version. */
export function svelteCacheKey(kind, filename, source, options, version = VERSION) {
  const hash = createHash('sha256');
  for (const part of [SCHEMA, kind, filename, source, JSON.stringify(options), version]) {
    hash.update(part);
    hash.update('\0');
  }
  return hash.digest('hex');
}

function readEntry(file) {
  try {
    const entry = JSON.parse(readFileSync(file, 'utf8'));
    return entry?.schema === SCHEMA && typeof entry.js === 'string' ? entry : null;
  } catch {
    return null;
  }
}

/** A rename onto a target another process already wrote (Windows' `EPERM`/`EEXIST`) still stored it. */
function writeEntry(dir, file, entry) {
  const temp = join(dir, `.${randomUUID()}.tmp`);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(temp, JSON.stringify(entry));
    renameSync(temp, file);
  } catch {
    rmSync(temp, { force: true });
  }
}

/**
 * The cache over `dir`. `compilers` replaces Svelte's `compile`/`compileModule`, so a test can count
 * real compiles. `compile(kind, filename, source, options)` returns `{ js, css }`, the raw code.
 */
export function createSvelteCompileCache({
  dir = DEFAULT_SVELTE_CACHE_DIR,
  compilers = { compile, compileModule },
} = {}) {
  const memory = new Map();
  return {
    compile(kind, filename, source, options) {
      if (!KINDS.has(kind)) throw new Error(`unknown Svelte compile kind: ${kind}`);
      const key = svelteCacheKey(kind, filename, source, options);
      const remembered = memory.get(key);
      if (remembered) return remembered;
      const file = join(dir, `${key}.json`);
      let entry = readEntry(file);
      if (!entry) {
        const output = compilers[kind](source, options);
        entry = { schema: SCHEMA, js: output.js.code, css: output.css?.code ?? null };
        writeEntry(dir, file, entry);
      }
      const result = { js: entry.js, css: entry.css };
      memory.set(key, result);
      return result;
    },
  };
}

let shared = null;

/** The process-wide cache over the default directory, made on first use. */
export function sharedSvelteCompileCache() {
  shared ??= createSvelteCompileCache();
  return shared;
}
