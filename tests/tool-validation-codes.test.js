import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Tool, TOOL_VALIDATION_CODES } from '../src/models/Tool.js';
import {
  toolEditorValidation,
  toolIssueAddress,
  toolValidationPresentation,
} from '../src/ui/svelte/apps/manager/tools/toolStudio.js';

const CODES = TOOL_VALIDATION_CODES;

describe('Tool validation codes', () => {
  it('pins the code table literally', () => {
    assert.deepEqual(
      { ...CODES },
      {
        SOURCE_REQUIRED: 'SOURCE_REQUIRED',
        REQUIREMENT_FORMULA_REQUIRED: 'REQUIREMENT_FORMULA_REQUIRED',
        BREAKAGE_MAX_USES_INVALID: 'BREAKAGE_MAX_USES_INVALID',
        BREAKAGE_CHANCE_INVALID: 'BREAKAGE_CHANCE_INVALID',
        BREAKAGE_FORMULA_REQUIRED: 'BREAKAGE_FORMULA_REQUIRED',
        BREAKAGE_THRESHOLD_INVALID: 'BREAKAGE_THRESHOLD_INVALID',
        BREAKAGE_MODE_INVALID: 'BREAKAGE_MODE_INVALID',
        ON_BREAK_MODE_INVALID: 'ON_BREAK_MODE_INVALID',
        ON_BREAK_REPLACEMENT_REQUIRED: 'ON_BREAK_REPLACEMENT_REQUIRED',
        ON_BREAK_REPLACEMENT_SAME: 'ON_BREAK_REPLACEMENT_SAME',
        PREREQUISITES_REQUIRED: 'PREREQUISITES_REQUIRED',
        BONUS_EXPRESSION_REQUIRED: 'BONUS_EXPRESSION_REQUIRED',
        REPAIR_GROUP_INVALID: 'REPAIR_GROUP_INVALID',
        REPAIR_GROUP_ALL_OF: 'REPAIR_GROUP_ALL_OF',
      }
    );
    assert.ok(Object.isFrozen(CODES));
  });

  it('records one coded issue per rendered error', () => {
    const result = new Tool({
      componentId: '',
      requirement: { formula: '' },
      breakage: { mode: 'breakageChance', breakageChance: 500 },
      onBreak: { mode: 'replaceWith' },
      prerequisites: { enabled: true, ids: [] },
      bonus: { enabled: true, expression: '' },
    }).validate();
    assert.deepEqual(
      result.issues.map((issue) => issue.code),
      [
        CODES.SOURCE_REQUIRED,
        CODES.REQUIREMENT_FORMULA_REQUIRED,
        CODES.BREAKAGE_CHANCE_INVALID,
        CODES.ON_BREAK_REPLACEMENT_REQUIRED,
        CODES.PREREQUISITES_REQUIRED,
        CODES.BONUS_EXPRESSION_REQUIRED,
      ]
    );
    assert.deepEqual(
      result.errors,
      result.issues.map((issue) => issue.message)
    );
  });
});

describe('Tool studio validation projection', () => {
  const PROJECTED = [
    [CODES.SOURCE_REQUIRED, 'ValidationErrorSource'],
    [CODES.REQUIREMENT_FORMULA_REQUIRED, 'ValidationErrorRequirement'],
    [CODES.BREAKAGE_MAX_USES_INVALID, 'ValidationErrorMaxUses'],
    [CODES.BREAKAGE_CHANCE_INVALID, 'ValidationErrorChance'],
    [CODES.BREAKAGE_FORMULA_REQUIRED, 'ValidationErrorFormula'],
    [CODES.BREAKAGE_THRESHOLD_INVALID, 'ValidationErrorThreshold'],
    [CODES.BREAKAGE_MODE_INVALID, 'ValidationErrorBreakageMode'],
    [CODES.ON_BREAK_MODE_INVALID, 'ValidationErrorOnBreakMode'],
    [CODES.ON_BREAK_REPLACEMENT_REQUIRED, 'ValidationErrorReplacement'],
    [CODES.ON_BREAK_REPLACEMENT_SAME, 'ValidationErrorReplacementSame'],
    [CODES.PREREQUISITES_REQUIRED, 'ValidationErrorPrerequisites'],
    [CODES.BONUS_EXPRESSION_REQUIRED, 'ValidationErrorBonus'],
  ];

  it('projects every code to its notice key whatever the message says', () => {
    for (const [code, key] of PROJECTED) {
      assert.equal(toolValidationPresentation({ code, params: {}, message: 'reworded' }).key, key);
    }
    assert.deepEqual(
      toolValidationPresentation({
        code: CODES.REPAIR_GROUP_INVALID,
        params: { index: 2 },
        message: 'reworded',
      }),
      { key: 'ValidationErrorRepair', data: { group: 3 } }
    );
  });

  it('projects a repair group offering an All-of option to its own notice, on the repair row', () => {
    const issue = { code: CODES.REPAIR_GROUP_ALL_OF, params: { index: 1 }, message: 'reworded' };
    assert.deepEqual(toolValidationPresentation(issue), {
      key: 'ValidationErrorRepairAllOf',
      data: { group: 2 },
    });

    const { checks, unknownErrors } = toolEditorValidation({}, 'toolSpecific', [issue]);
    const repair = checks.find((entry) => entry.id === 'repair');
    assert.equal(unknownErrors.length, 0);
    assert.equal(repair.valid, false);
    assert.equal(toolIssueAddress(repair).focusTarget, 'tool-on-break');
  });

  it('collapses a codeless or unknown failure to the generic key', () => {
    for (const entry of [
      'breakage.formula is required',
      { message: 'x' },
      { code: 'NOPE' },
      null,
    ]) {
      assert.equal(toolValidationPresentation(entry).key, 'ValidationErrorGeneric');
    }
  });

  it('routes the identity notice and the focus target from the code alone', () => {
    const reworded = (code) => ({ code, params: {}, message: 'something else entirely' });
    const identity = toolEditorValidation({}, 'toolSpecific', [reworded(CODES.SOURCE_REQUIRED)]);
    assert.equal(identity.identityErrors.length, 1);
    assert.equal(identity.unknownErrors.length, 0);

    const chance = toolEditorValidation({}, 'toolSpecific', [
      reworded(CODES.BREAKAGE_CHANCE_INVALID),
    ]);
    const check = chance.checks.find((entry) => entry.id === 'breakage');
    assert.equal(check.valid, false);
    assert.deepEqual(toolIssueAddress(check), {
      target: 'breakage',
      focusTarget: 'tool-breakage-chance',
    });
  });
});
