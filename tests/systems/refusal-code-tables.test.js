/**
 * The stable codes the crafting-system managers, the exporter, the crafting check and the deletion
 * cascade put on their refusals and notices keep their values, so a caller matching on a code is
 * never silently broken by a rename.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHECK_REFUSAL_CODES,
  misconfiguredCheckRefusal,
} from '../../src/systems/checkFormulaRefusal.js';
import { EXPORT_REFUSAL_CODES } from '../../src/systems/CraftingSystemExporter.js';
import { CASCADE_NOTICE_CODES } from '../../src/systems/manager/cascadeNotices.js';
import { PERMISSION_CODES } from '../../src/systems/manager/gmGate.js';

test('each refusal and notice code table keeps its stable values', () => {
  assert.deepEqual({ ...PERMISSION_CODES }, { GM_REQUIRED: 'GM_PERMISSIONS_REQUIRED' });
  assert.deepEqual({ ...EXPORT_REFUSAL_CODES }, { SYSTEM_MISSING: 'EXPORT_SYSTEM_MISSING' });
  assert.deepEqual(
    { ...CHECK_REFUSAL_CODES },
    { FORMULA_REQUIRED: 'CRAFTING_CHECK_FORMULA_REQUIRED' }
  );
  assert.deepEqual(
    { ...CASCADE_NOTICE_CODES },
    { SIGNATURE_CONFLICTS_DISABLED: 'CASCADE_SIGNATURE_CONFLICTS_DISABLED' }
  );
});

test('a misconfigured check refusal is a failed, unrolled result carrying the given message', () => {
  const message = Symbol('message');
  assert.deepEqual(misconfiguredCheckRefusal(message), {
    success: false,
    misconfigured: true,
    code: 'CRAFTING_CHECK_FORMULA_REQUIRED',
    outcome: null,
    value: null,
    data: {},
    message,
  });
});
