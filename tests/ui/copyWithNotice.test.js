import assert from 'node:assert/strict';
import { test } from 'node:test';

import { copyWithNotice } from '../../src/ui/copyWithNotice.js';

function seams(copy) {
  const notices = [];
  const notify = {
    info: (message) => {
      notices.push(['info', message]);
    },
    error: (message) => {
      notices.push(['error', message]);
    },
  };
  return { notices, deps: { copy, notify, localize: (key) => key } };
}

test('a copy that settles says Copied', async () => {
  const copied = [];
  const { notices, deps } = seams(async (text) => {
    copied.push(text);
  });
  await copyWithNotice('Item.x', deps);
  assert.deepEqual(copied, ['Item.x']);
  assert.deepEqual(notices, [['info', 'FABRICATE.Admin.Manager.Reference.Copied']]);
});

test('a copy that throws says CopyFailed, and nothing else', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { notices, deps } = seams(async () => {
    throw new Error('no clipboard');
  });
  await copyWithNotice('Item.x', deps);
  assert.deepEqual(notices, [['error', 'FABRICATE.Admin.Manager.Reference.CopyFailed']]);
});
