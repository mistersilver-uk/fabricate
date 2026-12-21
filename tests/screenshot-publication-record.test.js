import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { FULL_SELECTION_LABEL } from '../scripts/lib/viewLabBudget.js';
import { PUBLICATION_RECORD, parsePublicationRecord } from '../scripts/lib/viewLabCarry.js';
import { publishScreenshotEvidence } from '../scripts/ui-pr-screenshot-evidence.mjs';

const HEAD = 'c'.repeat(40);
const RENDERED = 'd'.repeat(40);
const FROM = 'e'.repeat(40);
const CONFIG = { bucket: 'b', baseUrl: 'https://b.example.test', prefix: 'pr-screenshots' };
const RUN = 'https://github.com/owner/repo/actions/runs/2';
const CARRIED_RUN = 'https://github.com/owner/repo/actions/runs/1';

/** Publish two frames, one of them carried, and return every put and the body written. */
async function publish(options = {}) {
  const root = mkdtempSync(join(tmpdir(), 'publication-record-'));
  try {
    const dir = join(root, 'apps');
    mkdirSync(dir);
    for (const id of ['fabricate-app-shell', 'manager-tools-normal']) {
      writeFileSync(join(dir, `${id}.png`), id);
    }
    const puts = [];
    let body = '';
    const runGh = (args) => {
      if (args[1] === 'edit') body = readFileSync(args[args.indexOf('--body-file') + 1], 'utf8');
      return { status: 0, stdout: args[0] === 'auth' ? 'ok' : 'Body.', stderr: '' };
    };
    await publishScreenshotEvidence({
      prNumber: 31,
      dir: 'apps',
      root,
      runGh,
      config: CONFIG,
      putObject: async (object) => {
        puts.push(object);
      },
      headSha: HEAD,
      runUrl: RUN,
      ...options,
    });
    return { puts, body };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

const carried = {
  from: FROM,
  cases: ['manager-tools-normal'],
  runs: { 'manager-tools-normal': CARRIED_RUN },
};

describe('the publication record a capture leaves for the next one', () => {
  it('is put after every frame, under this head, naming the run behind each frame', async () => {
    const { puts } = await publish({ renderedSha: RENDERED, carried });
    const keys = puts.map((put) => put.key);
    const at = keys.indexOf(`${CONFIG.prefix}/31/${HEAD}/${PUBLICATION_RECORD}`);
    assert.equal(at, keys.length - 1, 'the record must follow every frame');
    assert.ok(keys.slice(0, at).every((key) => key.endsWith('.png')));
    const record = parsePublicationRecord(puts[at].body, HEAD);
    assert.deepEqual(record, {
      head: HEAD,
      rendered: RENDERED,
      cases: ['fabricate-app-shell', 'manager-tools-normal'],
      runs: { 'fabricate-app-shell': RUN, 'manager-tools-normal': CARRIED_RUN },
    });
  });

  it('is written only when the capture passes the commit it rendered from', async () => {
    const { puts } = await publish();
    assert.ok(puts.every((put) => !put.key.endsWith(PUBLICATION_RECORD)));
  });

  it('links the run that rendered the carried frames in the managed block', async () => {
    const { body } = await publish({ renderedSha: RENDERED, carried });
    const block = body.slice(body.indexOf('fabricate:screenshots:start'));
    assert.ok(block.includes(CARRIED_RUN));
    assert.ok(
      block.includes(`${CONFIG.baseUrl}/${CONFIG.prefix}/31/${HEAD}/manager-tools-normal.png`)
    );
    const { body: unCarried } = await publish({ renderedSha: RENDERED });
    assert.ok(!unCarried.includes(CARRIED_RUN));
  });

  it('states in the managed block how a bounded capture can render every selected case', async () => {
    const { body } = await publish({ omitted: 4 });
    const block = body.slice(body.indexOf('fabricate:screenshots:start'));
    assert.ok(block.includes(FULL_SELECTION_LABEL));
    assert.ok(!(await publish()).body.includes(FULL_SELECTION_LABEL));
  });
});
