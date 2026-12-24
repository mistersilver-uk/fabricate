/**
 * The snapshot headline swaps its rail copy for the page copy at the manager's stacking width, the
 * width `styles/fabricate-manager-responsive.css` stacks the inspector rail beneath the main
 * column at, so the headline is never hidden in both places nor shown in both.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

import { componentAstOf } from './helpers/parsedSource.js';
import { repoRoot } from './helpers/sourceScan.js';

const HEADLINE = 'src/ui/svelte/apps/manager/gathering-settings/GatheringSnapshotHeadline.svelte';
const RESPONSIVE = 'styles/fabricate-manager-responsive.css';

/** The container queries a stylesheet's `@container` rules name, in order. */
const containerQueries = (rules) =>
  rules
    .filter((rule) => rule.type === 'Atrule' && rule.name === 'container')
    .map((rule) => rule.prelude);

/** The prelude of the responsive sheet's container query that stacks the manager body. */
function stackingQuery() {
  const css = readFileSync(resolve(repoRoot, RESPONSIVE), 'utf8');
  const blocks = [...css.matchAll(/@container ([^{]+)\{([\s\S]*?)\n\}/gu)];
  const stacking = blocks.filter((block) => {
    const body = block[2];
    return body.includes('.manager-body') && body.includes('grid-template-columns: 1fr');
  });
  assert.equal(stacking.length, 1, 'one container query stacks the manager body');
  return stacking[0][1].trim();
}

test('the headline swaps placements at the width the manager stacks its rail', () => {
  const queries = containerQueries(componentAstOf(HEADLINE).css.children);
  assert.deepEqual(queries, [stackingQuery()]);
  assert.equal(queries[0], 'fabricate-manager (max-width: 1120px)');
});
