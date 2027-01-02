/**
 * System Validation's group check findings, through `evaluateSystemValidation`: one
 * `groupCheckUnavailable` per activity when the whole system cannot make a required check as a
 * group, a `groupCheckIneligibleSubject` for each subject that cannot for a reason of its own, and
 * one `groupDisadvantageUnavailable` per activity for staged disadvantage its check cannot take
 * (`data-models/spec.md` § Group Check Settings, `resolution-modes/spec.md` § Forced Group
 * Disadvantage). Every finding is a non-blocking warning.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const { evaluateSystemValidation } = await import('../../src/systems/systemValidation.js');
const { collectGroupCheckIssues } = await import('../../src/systems/groupCheck/groupValidation.js');
const { issueMessage } = await import('../../src/ui/svelte/apps/manager/systemValidationGroups.js');
const { installSumDice } = await import('./groupRollFixtures.js');

const UNAVAILABLE = 'groupCheckUnavailable';
const INELIGIBLE = 'groupCheckIneligibleSubject';
const NO_DISADVANTAGE = 'groupDisadvantageUnavailable';
const CODES = new Set([UNAVAILABLE, INELIGIBLE, NO_DISADVANTAGE]);
const KEEPABLE = '1d20 + 3';
const UNKEPT = '10 - 1d20';
const TWO_STEPS = [{ id: 's1' }, { id: 's2' }];

/** One check slot set, with its own formula, advantage and group settings. */
function checkOf({ formula = KEEPABLE, advantage = { mode: 'keep' }, group = {} } = {}) {
  const slot = () => ({ rollFormula: formula, dc: 12, advantage });
  return { simple: slot(), routed: slot(), group: { level: 'required', ...group } };
}

/** A system whose crafting and salvage checks take `crafting` and `salvage` over `shared`. */
function system({
  mode = 'simple',
  salvageMode = 'simple',
  crafting = {},
  salvage = {},
  ...shared
} = {}) {
  return {
    id: 'sys',
    name: 'Forge',
    resolutionMode: mode,
    salvageResolutionMode: salvageMode,
    features: { salvage: true, craftingChecks: true },
    craftingCheck: { enabled: true, ...checkOf({ ...shared, ...crafting }) },
    salvageCraftingCheck: checkOf({ ...shared, ...salvage }),
  };
}

const recipe = (id, steps = []) => ({ id, name: `Recipe ${id}`, steps });
const component = (id, enabled = true) => ({ id, name: `Part ${id}`, salvage: { enabled } });
const SUBJECTS = { recipes: [recipe('r1')], components: [component('c1')] };

const report = (sys, { recipes = [], components = [] } = {}) =>
  evaluateSystemValidation(sys, { recipes, components, environments: [] });
const findings = (sys, subjects) =>
  report(sys, subjects).issues.filter((issue) => CODES.has(issue.code));
const summary = (sys, subjects) =>
  findings(sys, subjects).map((issue) => [issue.code, issue.activity, issue.entityId]);

describe('a system that cannot make its required group check as a group', () => {
  it('raises one system warning per activity, and none per subject', () => {
    const recipes = [recipe('r1'), recipe('r2', TWO_STEPS)];
    const result = report(system({ mode: 'alchemy' }), { recipes });
    const issues = result.issues.filter((issue) => CODES.has(issue.code));
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.kind, issue.activity, issue.reason, issue.severity]),
      [[UNAVAILABLE, 'system', 'crafting', 'ineligible-mode', 'warning']]
    );
    assert.equal(issues[0].blocks, undefined);
    assert.equal(result.blocksSystem, false);
  });

  it('reads no-check when the simple crafting check is switched off', () => {
    const sys = system();
    sys.craftingCheck.enabled = false;
    sys.features.craftingChecks = false;
    const [issue] = findings(sys, { recipes: [recipe('r1')] });
    assert.deepEqual([issue.code, issue.reason], [UNAVAILABLE, 'no-check']);
  });

  it('is cleared by every mode its text names, with a formula or a count of successes', () => {
    const counted = { product: 'count', pool: { dice: '5', die: 10, threshold: 8 } };
    const clears = (sys, slot, field) => {
      const check = { ...sys[field], [slot]: { rollFormula: KEEPABLE, dc: 12 } };
      assert.deepEqual(summary({ ...sys, [field]: check }, SUBJECTS), [], slot);
      check[slot] = { rollFormula: '', evaluation: counted };
      assert.deepEqual(summary({ ...sys, [field]: check }, SUBJECTS), [], `${slot} count`);
    };
    for (const [mode, slot] of [
      ['simple', 'simple'],
      ['routedByIngredients', 'simple'],
      ['routedByCheck', 'routed'],
      ['progressive', 'progressive'],
    ]) {
      clears(system({ mode }), slot, 'craftingCheck');
    }
    for (const mode of ['simple', 'routed', 'progressive']) {
      clears(system({ salvageMode: mode }), mode, 'salvageCraftingCheck');
    }
  });

  it('is raised while any subject is still switched on', () => {
    const sys = system({ mode: 'alchemy', group: { subjectsOff: ['r1'] } });
    const recipes = [recipe('r1'), recipe('r2')];
    assert.deepEqual(summary(sys, { recipes }), [[UNAVAILABLE, 'crafting', null]]);
  });

  it('raises the salvage warning for an unsupported salvage mode', () => {
    const issues = summary(system({ salvageMode: 'alchemy' }), {
      components: [component('c1'), component('c2', false)],
    });
    assert.deepEqual(issues, [[UNAVAILABLE, 'salvage', null]]);
  });

  it('keeps each activity to its own check', () => {
    const both = { mode: 'alchemy', salvageMode: 'alchemy' };
    const optional = { group: { level: 'optional' } };
    assert.deepEqual(summary(system({ ...both, salvage: optional }), SUBJECTS), [
      [UNAVAILABLE, 'crafting', null],
    ]);
    assert.deepEqual(summary(system({ ...both, crafting: optional }), SUBJECTS), [
      [UNAVAILABLE, 'salvage', null],
    ]);
  });

  it('raises nothing when every subject is switched off, or there is none', () => {
    const sys = system({ mode: 'alchemy', group: { subjectsOff: ['r1'] } });
    assert.deepEqual(summary(sys, { recipes: [recipe('r1')] }), []);
    assert.deepEqual(summary(system({ mode: 'alchemy' }), {}), []);
  });

  it('raises no salvage warning while salvage is off for the system', () => {
    const sys = system({ salvageMode: 'alchemy' });
    sys.features.salvage = false;
    assert.deepEqual(summary(sys, { components: [component('c1')] }), []);
  });
});

describe('a subject that cannot be made as a group for a reason of its own', () => {
  it('raises a warning on that recipe alone', () => {
    const recipes = [recipe('r1'), recipe('r2', TWO_STEPS)];
    const [issue, ...rest] = findings(system(), { recipes });
    assert.equal(rest.length, 0);
    assert.deepEqual(
      [issue.code, issue.kind, issue.entityId, issue.activity, issue.reason, issue.severity],
      [INELIGIBLE, 'recipe', 'r2', 'crafting', 'multi-step', 'warning']
    );
    assert.equal(issue.blocks, undefined);
  });

  it('is not raised under optional, or for a subject switched off', () => {
    const recipes = [recipe('r2', TWO_STEPS)];
    assert.deepEqual(summary(system({ group: { level: 'optional' } }), { recipes }), []);
    assert.deepEqual(summary(system({ group: { subjectsOff: ['r2'] } }), { recipes }), []);
  });

  it('is not raised for an eligible subject', () => {
    assert.deepEqual(summary(system(), SUBJECTS), []);
  });
});

describe('staged disadvantage a check cannot take', () => {
  let dice;
  before(() => {
    dice = installSumDice();
  });
  after(() => dice.restore());

  const staged = (sameCharacter = 'disadvantage') => ({
    level: 'optional',
    rollShape: 'stages',
    stages: [{ id: 'a' }, { id: 'b' }],
    sameCharacter,
  });

  it('is raised once per activity whose first dice group cannot be kept', () => {
    const recipes = [recipe('r1'), recipe('r2')];
    const issues = findings(system({ formula: UNKEPT, group: staged() }), {
      recipes,
      components: [component('c1')],
    });
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.kind, issue.activity, issue.severity, issue.blocks]),
      [
        [NO_DISADVANTAGE, 'system', 'crafting', 'warning', undefined],
        [NO_DISADVANTAGE, 'system', 'salvage', 'warning', undefined],
      ]
    );
  });

  it('is raised only for the activity whose check cannot take it', () => {
    const sys = system({
      group: staged(),
      crafting: { formula: KEEPABLE },
      salvage: { formula: UNKEPT },
    });
    assert.deepEqual(summary(sys, SUBJECTS), [[NO_DISADVANTAGE, 'salvage', null]]);
  });

  it('is cleared by either fix its text names: a plain first die, or Bonus die', () => {
    const warned = (formula, advantage) =>
      summary(system({ formula, advantage, group: staged() }), SUBJECTS).length;
    assert.equal(warned(KEEPABLE, { mode: 'off' }), 0);
    assert.equal(warned(KEEPABLE, { mode: 'keep' }), 0);
    assert.equal(warned(UNKEPT, { mode: 'bonus', bonusExpression: '1d6' }), 0);
    assert.equal(warned(UNKEPT, { mode: 'bonus', bonusExpression: 'not dice' }), 2);
  });

  it('is not raised when stages do not force disadvantage, or there are no stages', () => {
    const sys = (group) => system({ formula: UNKEPT, group });
    assert.deepEqual(summary(sys(staged('allowed')), SUBJECTS), []);
    assert.deepEqual(summary(sys({ ...staged(), stages: [{ id: 'a' }] }), SUBJECTS), []);
    assert.deepEqual(summary(sys({ ...staged(), level: 'off' }), SUBJECTS), []);
  });

  it('is not raised when no subject is a group subject', () => {
    assert.deepEqual(summary(system({ formula: UNKEPT, group: staged() }), {}), []);
    const off = system({ formula: UNKEPT, group: { ...staged(), subjectsOff: ['r1', 'c1'] } });
    assert.deepEqual(summary(off, SUBJECTS), []);
  });
});

describe('a system without group settings', () => {
  it('reads no subject at all', () => {
    const sys = system();
    delete sys.craftingCheck.group;
    delete sys.salvageCraftingCheck.group;
    let read = 0;
    const counted = { toJSON: () => (read += 1) && recipe('r1', TWO_STEPS) };
    assert.deepEqual(collectGroupCheckIssues(sys, { recipes: [counted] }), []);
    assert.equal(read, 0, 'no subject was projected');
    sys.craftingCheck.group = { level: 'required' };
    assert.equal(collectGroupCheckIssues(sys, { recipes: [counted] }).length, 1);
    assert.equal(read, 1, 'a group check projects each subject once');
  });
});

describe('the findings on the Validation page', () => {
  const PREFIX = 'FABRICATE.Admin.Manager.SystemOverview.';
  const shipped = JSON.parse(readFileSync(new URL('../../lang/en.json', import.meta.url), 'utf8'))
    .FABRICATE.Admin.Manager.SystemOverview;

  it('each read a shipped sentence of its own, by activity where it names its check', () => {
    const cases = [
      [{ code: UNAVAILABLE, activity: 'crafting' }, 'IssueGroupCheckUnavailableCrafting'],
      [{ code: UNAVAILABLE, activity: 'salvage' }, 'IssueGroupCheckUnavailableSalvage'],
      [{ code: INELIGIBLE, activity: 'crafting' }, 'IssueGroupCheckIneligibleSubject'],
      [
        { code: NO_DISADVANTAGE, activity: 'crafting' },
        'IssueGroupDisadvantageUnavailableCrafting',
      ],
      [{ code: NO_DISADVANTAGE, activity: 'salvage' }, 'IssueGroupDisadvantageUnavailableSalvage'],
    ];
    for (const [issue, key] of cases) {
      assert.equal(
        issueMessage(issue, (id) => id),
        `${PREFIX}${key}`
      );
      assert.equal(typeof shipped[key], 'string', key);
    }
  });
});
