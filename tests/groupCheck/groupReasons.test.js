/** Every refusal the group check rules and commands answer has a player-facing reason. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { GROUP_COMMAND_REFUSALS } from '../../src/systems/groupCheck/groupCommandGuard.js';
import { GROUP_RULE_REFUSALS } from '../../src/systems/groupCheck/openCheckRules.js';
import { JOURNAL_RUN_REASON_KEYS } from '../../src/ui/presenters/journalRunReasons.js';

const LANG = JSON.parse(readFileSync(new URL('../../lang/en.json', import.meta.url), 'utf8'));
const leaf = (key) => key.split('.').reduce((node, part) => node?.[part], LANG);

test('each group refusal code maps to a reason with a string in lang/en.json', () => {
  const codes = [...GROUP_RULE_REFUSALS, ...Object.values(GROUP_COMMAND_REFUSALS)];
  assert.ok(codes.length >= 30, 'the code lists were read');
  const unworded = codes.filter(
    (code) => typeof leaf(JOURNAL_RUN_REASON_KEYS[code] ?? '') !== 'string'
  );
  assert.deepEqual(unworded, []);
});
