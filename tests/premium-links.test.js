import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  PREMIUM_DOWNTIME_URL,
  PREMIUM_RELIC_URL,
} from '../src/ui/svelte/apps/manager/premiumLinks.js';

const MANAGER_DIR = 'src/ui/svelte/apps/manager';

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

describe('the Manager Premium links', () => {
  it('open two sections of one published page', () => {
    const relic = new URL(PREMIUM_RELIC_URL);
    const downtime = new URL(PREMIUM_DOWNTIME_URL);
    assert.equal(relic.origin + relic.pathname, downtime.origin + downtime.pathname);
    assert.equal(relic.hash, '#relic');
    assert.equal(downtime.hash, '#downtime');
    assert.equal(relic.protocol, 'https:');
  });

  it('are not the Patreon join page, and no Manager source names it', () => {
    for (const file of sourceFiles(MANAGER_DIR)) {
      assert.equal(readFileSync(file, 'utf8').includes('patreon.com'), false, file);
    }
  });
});
