/**
 * The gathering task browser as a list of `ListRow`s: no column strip above the rows, each row
 * drawn by `GatheringTaskBrowserRow`, and drop names still searchable. The row's own hooks and
 * tags are driven by `gathering-tasks-browser-row-mounted.test.js`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../..');
const browserPath = resolve(repoRoot, 'src/ui/svelte/apps/manager/GatheringTasksBrowserView.svelte');

const browserSource = readFileSync(browserPath, 'utf8');

describe('GatheringTasksBrowserView list rows', () => {
  it('draws no column strip: each row says its own facts', () => {
    assert.equal(/manager-table-head|role="columnheader"/.test(browserSource), false);
    assert.ok(/<GatheringTaskBrowserRow\b/.test(browserSource), 'each task is a browser row');
  });

  it('keeps drop component name search by retaining dropReferenceText in the haystack', () => {
    const haystackMatch = browserSource.match(/const\s+haystack\s*=\s*`([^`]*)`/);
    assert.ok(haystackMatch, 'search haystack template literal should still exist');
    assert.ok(haystackMatch[1].includes('${dropReferenceText(task)}'), 'haystack should still include dropReferenceText so drop names are searchable');
    assert.equal(haystackMatch[1].includes('${dropSummary(task)}'), false, 'haystack should not include dropSummary');
  });
});
