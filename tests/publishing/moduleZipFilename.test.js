import assert from 'node:assert/strict';
import { test } from 'node:test';

import { moduleZipFilename } from '../../src/publishing/moduleZipFilename.js';

test('the ZIP is named by the module id and version', () => {
  const module = { id: 'my-module', version: '1.2.3' };
  assert.equal(moduleZipFilename(module), `${module.id}-${module.version}.zip`);
});
