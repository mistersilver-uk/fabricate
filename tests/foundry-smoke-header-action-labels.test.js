/** The smoke's header-action labels mirror `lang/en.json` by hand, so a reworded label fails here. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  MANAGER_CREATE_ACTION,
  MANAGER_CREATE_LABEL,
  MANAGER_IMPORT_ACTION,
  MANAGER_IMPORT_LABEL,
} from '../scripts/foundry-smoke/pageOps/pageLifecycle.mjs';

const lang = JSON.parse(readFileSync(new URL('../lang/en.json', import.meta.url), 'utf8'));
const shipped = (path) => path.split('.').reduce((node, key) => node?.[key], lang);

test('the create guard matches the systems and recipes header labels the module ships', () => {
  for (const key of ['FABRICATE.Admin.Manager.Create', 'FABRICATE.Admin.Manager.Recipe.Create']) {
    const label = shipped(key);
    assert.equal(typeof label, 'string', `lang/en.json defines ${key}`);
    assert.match(label, MANAGER_CREATE_LABEL, `${key} ("${label}") is matched exactly`);
  }
  assert.ok(MANAGER_CREATE_ACTION.includes(MANAGER_CREATE_LABEL.source), 'the selector uses it');
});

test('the import guard matches the systems header label the module ships', () => {
  assert.equal(shipped('FABRICATE.Admin.Manager.Import'), MANAGER_IMPORT_LABEL);
  assert.ok(MANAGER_IMPORT_ACTION.includes(`"${MANAGER_IMPORT_LABEL}"`), 'the selector uses it');
});
