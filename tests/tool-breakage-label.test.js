/** The one breakage badge copy the Tool rows and the behaviour facts both read. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { createKeyedI18n, rendered } from './helpers/localizedCopy.js';

const { projectToolBehaviorFacts, toolBreakageLabel, toolBreakageSummary } =
  await import('../src/ui/svelte/apps/manager/tools/toolStudio.js');

const keyed = createKeyedI18n({ fillSlots: true });
const text = (key) => keyed.localize(key);

const CASES = [
  ['immune', 'checkDriven', { checkBreakable: false }, 'SummaryImmune'],
  ['breakable', 'checkDriven', { checkBreakable: true }, 'SummaryCheckDriven'],
  [
    'breakageChance',
    'toolSpecific',
    { breakage: { mode: 'breakageChance', breakageChance: 8 } },
    'SummaryChanceValue',
    { count: '8' },
  ],
  [
    'diceExpression',
    'toolSpecific',
    { breakage: { mode: 'diceExpression', formula: '1d6' } },
    'SummaryDiceValue',
    { formula: '1d6' },
  ],
  [
    'dice with no formula',
    'toolSpecific',
    { breakage: { mode: 'diceExpression' } },
    'SummaryDiceValue',
    { formula: '—' },
  ],
  [
    'one use',
    'toolSpecific',
    { breakage: { mode: 'limitedUses', maxUses: 1 } },
    'SummaryUseCountOne',
    { count: '1' },
  ],
  [
    'N uses',
    'toolSpecific',
    { breakage: { mode: 'limitedUses', maxUses: 3 } },
    'SummaryUseCount',
    { count: '3' },
  ],
  [
    'unlimited',
    'toolSpecific',
    { breakage: { mode: 'limitedUses', maxUses: null } },
    'SummaryUnlimitedUses',
  ],
];

for (const [name, authority, tool, key, data] of CASES) {
  test(`toolBreakageLabel reads ${key} for ${name}`, () => {
    const kind = toolBreakageSummary(tool, authority);
    assert.equal(
      toolBreakageLabel(tool, kind, text),
      rendered(`FABRICATE.Admin.Manager.Tools.${key}`, data)
    );
  });

  test(`the behaviour facts title agrees with the row badge for ${name}`, () => {
    const kind = toolBreakageSummary(tool, authority);
    const fact = projectToolBehaviorFacts(tool, authority, text).find(
      (entry) => entry.id === 'breakage'
    );
    assert.ok(fact, 'the facts carry a breakage entry');
    assert.equal(fact.title, toolBreakageLabel(tool, kind, text));
  });
}
