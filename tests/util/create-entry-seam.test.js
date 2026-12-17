/** `withRefusalNotice`: a refused create is said once and thrown on; no handler draws no footer. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { withRefusalNotice } from '../../src/ui/svelte/apps/manager/recipe/createEntrySeam.js';

describe('withRefusalNotice', () => {
  it('answers null without a handler, so no create footer is drawn', () => {
    assert.equal(
      withRefusalNotice(null, () => {}),
      null
    );
    assert.equal(
      withRefusalNotice(undefined, () => {}),
      null
    );
  });

  it('hands the kind and name on and answers what the write answers, saying nothing', async () => {
    const written = [];
    const noticed = [];
    const create = withRefusalNotice(
      async (kind, name) => {
        written.push([kind, name]);
        return 'done';
      },
      (...args) => {
        noticed.push(args);
      }
    );
    assert.equal(await create('tags', 'brine'), 'done');
    assert.deepEqual(written, [['tags', 'brine']]);
    assert.deepEqual(noticed, []);
  });

  it('says a refusal once, with the kind and name, and rethrows the same error', async () => {
    const refusal = new Error('refused');
    const noticed = [];
    const create = withRefusalNotice(
      () => {
        throw refusal;
      },
      (...args) => {
        noticed.push(args);
      }
    );
    await assert.rejects(create('tags', 'brine'), (error) => error === refusal);
    assert.deepEqual(noticed, [['tags', 'brine']]);
  });
});
