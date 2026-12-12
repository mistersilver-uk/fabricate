/** The complications section's dice-condition comparator: each option is its symbol and a lang key's words. */
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';

import {
  COMPLICATIONS_SECTION_COMPILED_MODULES,
  COMPLICATIONS_SECTION_PATH,
  COMPLICATIONS_SECTION_RAW_MODULES,
} from '../helpers/complicationsSectionModules.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';
import {
  closeSelectPanel,
  selectOptionLabels,
  selectOptionValues,
} from '../helpers/select-control.js';
import { createMountedComponentHarness } from '../helpers/svelte-component-harness.js';

const COMPARATOR = '[data-complication-roll-condition-cmp]';
const repoRoot = resolve(import.meta.dirname, '../..');
const sectionPath = COMPLICATIONS_SECTION_PATH;

const harness = createMountedComponentHarness({
  repoRoot,
  tmpPrefix: 'fabricate-complications-comparators-',
  rawModules: [...COMPLICATIONS_SECTION_RAW_MODULES],
  compiledModules: [...COMPLICATIONS_SECTION_COMPILED_MODULES],
  componentPath: sectionPath,
});

const COMPLICATION = {
  id: 'cx-1',
  name: 'Slag inclusion',
  description: '',
  severity: 'major',
  visibility: 'gmOnly',
  activities: { crafting: true, salvage: false, gathering: false },
  match: 'any',
  when: { stageAwarded: false, stagePartial: false, stageMissed: true, checkTrigger: null },
  rollCondition: { enabled: true, expr: '1d20', cmp: 'eq', value: '1' },
  effectRoll: { enabled: false, expr: '1d6', label: '' },
};

let restoreI18n = () => {};
before(async () => {
  await harness.setup();
  restoreI18n = installKeyedI18n({ fillSlots: true });
});
after(() => {
  restoreI18n();
  return harness.teardown();
});

describe('ComponentComplicationsSection comparator labels (mounted)', () => {
  it('offers each numeric operator as its symbol and the words its lang key carries', async () => {
    const target = await harness.mount({
      activityProgressive: { crafting: true, salvage: true, gathering: true },
      onChange: () => {},
      complications: [COMPLICATION],
    });
    target.querySelector('[data-complication-disclosure]').click();
    await new Promise((done) => setTimeout(done, 0));
    const operatorKey = 'FABRICATE.Admin.Manager.CharacterPrerequisites.Operators';
    const expected = [
      ['eq', '=', 'Equals'],
      ['neq', '≠', 'NotEquals'],
      ['gt', '>', 'GreaterThan'],
      ['gte', '≥', 'AtLeast'],
      ['lt', '<', 'LessThan'],
      ['lte', '≤', 'AtMost'],
    ];
    assert.deepEqual(
      selectOptionValues(target, COMPARATOR),
      expected.map(([id]) => id)
    );
    assert.deepEqual(
      selectOptionLabels(target, COMPARATOR),
      expected.map(([, symbol, name]) => `${symbol} · ${localized(`${operatorKey}.${name}`)}`)
    );
    closeSelectPanel(target, COMPARATOR);
  });
});
