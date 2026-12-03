/** Every lab Macro uuid is a defined key that `registerLabMacros` loads (issue 3020). */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { LAB_MACRO_UUIDS, registerLabMacros } from './view-lab/world/labMacros.js';

describe('the lab Macro registry', () => {
  it('loads a Macro document for every LAB_MACRO_UUIDS entry', () => {
    const documents = new Map();
    registerLabMacros(documents);
    const uuids = Object.values(LAB_MACRO_UUIDS);
    assert.equal(uuids.length, 4, 'four lab macros');
    for (const uuid of uuids) {
      assert.equal(typeof uuid, 'string', 'each key names a uuid');
      assert.ok(documents.has(uuid), `${uuid} is registered`);
      assert.ok(documents.get(uuid).name, `${uuid} carries a name`);
    }
  });

  it('names only defined keys wherever the lab reads LAB_MACRO_UUIDS', () => {
    const dir = new URL('view-lab/world/', import.meta.url);
    const read = readdirSync(dir).filter((file) => file.endsWith('.js'));
    const used = read.flatMap((file) =>
      [...readFileSync(new URL(file, dir), 'utf8').matchAll(/LAB_MACRO_UUIDS\.(\w+)/g)].map(
        ([, key]) => `${file}: ${key}`
      )
    );
    assert.ok(used.length > 0, 'the lab reads LAB_MACRO_UUIDS');
    const missing = used.filter((entry) => !(entry.split(': ', 2)[1] in LAB_MACRO_UUIDS));
    assert.deepEqual(missing, []);
  });
});
