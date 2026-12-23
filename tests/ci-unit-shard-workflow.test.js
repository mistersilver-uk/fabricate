/**
 * The unit-test shard job's own machinery: the Svelte compile cache it restores and the reporters
 * its run carries beside TAP.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { DEFAULT_SVELTE_CACHE_DIR } from './helpers/svelteCompileCache.js';
import { parseJobs } from './helpers/workflow-source.js';

test('the unit shards restore the Svelte compile cache after the install, keyed per run', () => {
  for (const [workflow, job] of [
    ['ci.yml', 'unit-test-shards'],
    ['beta.yml', 'unit-tests'],
  ]) {
    const { steps } = parseJobs(readFileSync(`.github/workflows/${workflow}`, 'utf8'))[job];
    const install = steps.findIndex(
      (step) => /\bnpm ci\b/.test(step.run) || step.uses === './.github/actions/release-setup'
    );
    const cache = steps.findIndex(
      (step) => /^actions\/cache@/.test(step.uses) && /svelte/.test(step.with.path)
    );
    const run = steps.findIndex((step) => /\bnpm run test:shard\b/.test(step.run));
    // `npm ci` empties node_modules, so a restore before it is discarded.
    assert.ok(
      install !== -1 && install < cache && cache < run,
      `${workflow}: install, restore, test`
    );
    assert.equal(path.resolve(steps[cache].with.path), path.resolve(DEFAULT_SVELTE_CACHE_DIR));
    // A cache key is immutable: each run saves its own and restores the newest by the prefix, and
    // the two workflows share the shape so a pull request restores what `main` saved.
    const prefix =
      "svelte-compile-${{ runner.os }}-${{ hashFiles('package-lock.json') }}-${{ matrix.shard }}-";
    assert.equal(steps[cache].with.key, `${prefix}\${{ github.run_id }}`, workflow);
    assert.equal(steps[cache].with['restore-keys'], prefix, workflow);
  }
});

test('the shard run keeps TAP on stdout beside the per-file timing reporter, before the glob', () => {
  const script = JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:shard'];
  const argv = script.split(' ');
  const glob = argv.findIndex((arg) => arg.includes('tests/**'));
  const reporters = argv.flatMap((arg, index) =>
    arg.startsWith('--test-reporter=') ? [[arg.slice(16), argv[index + 1]]] : []
  );
  // The failing-test re-print greps the tee'd stdout for TAP's `not ok` lines.
  assert.deepEqual(reporters[0], ['tap', '--test-reporter-destination=stdout']);
  assert.equal(reporters[1]?.[0], './scripts/lib/testFileTimings.mjs');
  assert.match(reporters[1]?.[1] ?? '', /^--test-reporter-destination=/);
  assert.notEqual(reporters[1][1], '--test-reporter-destination=stdout', 'TAP owns stdout');
  const last = argv.findLastIndex((arg) => arg.startsWith('--test-reporter'));
  assert.ok(glob !== -1 && last < glob, 'node reads reporter flags only before the glob');
});
