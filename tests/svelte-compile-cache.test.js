/**
 * The mounted harness's Svelte compile cache: a warm call reuses the stored output, anything the
 * output depends on misses, a hit still writes the modules a component implies, and an unreadable
 * entry is compiled again. Each test owns an isolated cache directory and counts real compiles.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { compile, compileModule } from 'svelte/compiler';

import { createSvelteCompiler } from './helpers/svelte-component-harness.js';
import { createSvelteCompileCache, svelteCacheKey } from './helpers/svelteCompileCache.js';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const COMPONENT = '<script>\n  let { label } = $props();\n</script>\n\n<p>{label}</p>\n';
const RUNE_MODULE = 'export function counter() {\n  let count = $state(0);\n  return count;\n}\n';
const BOTH_KINDS = 'const answer = 42;\n';
const OPTIONS = { filename: 'Probe.svelte', generate: 'client', dev: true, css: 'injected' };

let roots = [];
beforeEach(() => {
  roots = [];
});
afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

function tempDir() {
  const root = mkdtempSync(join(tmpdir(), 'fabricate-svelte-cache-test-'));
  roots.push(root);
  return root;
}

/** A cache over a fresh directory whose real compiles are counted. */
function countingCache(dir = tempDir()) {
  const counts = { compile: 0, compileModule: 0 };
  const compilers = {
    compile: (...args) => {
      counts.compile += 1;
      return compile(...args);
    },
    compileModule: (...args) => {
      counts.compileModule += 1;
      return compileModule(...args);
    },
  };
  return { dir, counts, cache: createSvelteCompileCache({ dir, compilers }) };
}

const total = (counts) => counts.compile + counts.compileModule;

describe('the Svelte compile cache', () => {
  it('serves a warm call without compiling, in process and from disk', () => {
    const { dir, counts, cache } = countingCache();
    const cold = cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
    assert.equal(counts.compile, 1);
    assert.deepEqual(cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS), cold);
    assert.equal(counts.compile, 1, 'a second call in the same cache must not compile');

    const fresh = countingCache(dir);
    assert.deepEqual(fresh.cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS), cold);
    assert.equal(total(fresh.counts), 0, 'another process must read the entry from disk');
    assert.ok(cold.js.length > 0, 'the stored output must be the compiled code');
  });

  it('misses on a changed source, another path, the other kind and changed options', () => {
    const { counts, cache } = countingCache();
    cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
    cache.compile('compile', 'Probe.svelte', `${COMPONENT}<p>more</p>\n`, OPTIONS);
    cache.compile('compile', 'Other.svelte', COMPONENT, { ...OPTIONS, filename: 'Other.svelte' });
    cache.compile('compile', 'Probe.svelte', COMPONENT, { ...OPTIONS, dev: false });
    assert.equal(counts.compile, 4, 'each variation must compile');

    const runes = { filename: 'probe.svelte.js', generate: 'client', dev: true };
    cache.compile('compileModule', 'probe.svelte.js', RUNE_MODULE, runes);
    // Text both kinds accept: JavaScript to the module compiler, a text node to the component one.
    cache.compile('compileModule', 'probe.svelte.js', BOTH_KINDS, runes);
    cache.compile('compile', 'probe.svelte.js', BOTH_KINDS, runes);
    assert.equal(counts.compileModule, 2);
    assert.equal(counts.compile, 5, 'the same input under the other kind must compile again');
  });

  it('keys each entry to the Svelte version that compiled it', () => {
    const key = (version) => svelteCacheKey('compile', 'Probe.svelte', COMPONENT, OPTIONS, version);
    assert.equal(key('5.0.0'), key('5.0.0'));
    assert.notEqual(key('5.0.0'), key('5.0.1'));
  });

  it('keys the path apart from the options that carry it', () => {
    const { counts, cache } = countingCache();
    cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
    cache.compile('compile', 'Elsewhere.svelte', COMPONENT, OPTIONS);
    assert.equal(counts.compile, 2);
  });

  it('compiles again over a corrupt or unreadable entry, and repairs it', () => {
    const { dir, cache } = countingCache();
    const expected = cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
    const entry = readdirSync(dir).find((name) => name.endsWith('.json'));
    assert.ok(entry, 'the cold compile must store an entry');

    for (const corrupt of ['{"schema":', '{"schema":"elsewhere","js":"x"}', '']) {
      writeFileSync(join(dir, entry), corrupt);
      const fresh = countingCache(dir);
      assert.deepEqual(
        fresh.cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS),
        expected
      );
      assert.equal(fresh.counts.compile, 1, 'an unreadable entry must be compiled');
      const repaired = countingCache(dir);
      repaired.cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
      assert.equal(total(repaired.counts), 0, 'the recompile must replace the entry');
    }
  });

  it('leaves no temporary file beside the entries', () => {
    const { dir, cache } = countingCache();
    cache.compile('compile', 'Probe.svelte', COMPONENT, OPTIONS);
    assert.deepEqual(
      readdirSync(dir).filter((name) => !name.endsWith('.json')),
      []
    );
  });

  it('still writes the modules a component implies on a hit', () => {
    const { dir } = countingCache();
    const chip = 'src/ui/svelte/components/Chip.svelte';
    const frame = 'src/ui/svelte/components/ChipFrame.svelte.js';
    const write = () => {
      const tempRoot = tempDir();
      const { counts, cache } = countingCache(dir);
      createSvelteCompiler(repoRoot, () => tempRoot, { cache }).writeCompiledSvelte(chip);
      return { tempRoot, counts };
    };
    const cold = write();
    assert.ok(total(cold.counts) > 0, 'the cold tree must compile through the injected cache');
    const warm = write();
    assert.equal(total(warm.counts), 0, 'the second tree must be served from the cache');
    assert.ok(existsSync(join(warm.tempRoot, `${chip}.js`)), 'the component must be written');
    assert.ok(existsSync(join(warm.tempRoot, frame)), 'the implied frame must be written');
  });
});
