/**
 * System Validation's group check findings, through `evaluateSystemValidation`: a non-blocking
 * `groupCheckIneligibleSubject` for each ineligible subject of a required check, and a
 * non-blocking `groupDisadvantageUnavailable` for staged disadvantage a check cannot take
 * (`data-models/spec.md` § Group Check Settings, `resolution-modes/spec.md` § Forced Group
 * Disadvantage).
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const { evaluateSystemValidation } = await import('../../src/systems/systemValidation.js');
const { issueMessage } = await import('../../src/ui/svelte/apps/manager/systemValidationGroups.js');
const { installSumDice } = await import('./groupRollFixtures.js');

const INELIGIBLE = 'groupCheckIneligibleSubject';
const UNAVAILABLE = 'groupDisadvantageUnavailable';
const KEEPABLE = '1d20 + 3';
const UNKEPT = '10 - 1d20';

/** A system whose crafting and salvage checks roll `formula` under the given group settings. */
function system({
  mode = 'simple',
  formula = KEEPABLE,
  group = {},
  advantage = { mode: 'keep' },
} = {}) {
  const slot = () => ({ rollFormula: formula, dc: 12, advantage });
  const settings = { level: 'required', ...group };
  return {
    id: 'sys',
    name: 'Forge',
    resolutionMode: mode,
    salvageResolutionMode: 'simple',
    features: { salvage: true, craftingChecks: true },
    craftingCheck: { enabled: true, simple: slot(), routed: slot(), group: settings },
    salvageCraftingCheck: { simple: slot(), group: structuredClone(settings) },
  };
}

const recipe = (id, steps = []) => ({ id, name: `Recipe ${id}`, steps });
const component = (id, enabled = true) => ({ id, name: `Part ${id}`, salvage: { enabled } });

const findings = (sys, { recipes = [], components = [] } = {}) =>
  evaluateSystemValidation(sys, { recipes, components, environments: [] }).issues.filter(
    (issue) => issue.code === INELIGIBLE || issue.code === UNAVAILABLE
  );

describe('an ineligible subject of a required group check', () => {
  it('is reported once, as a warning that blocks nothing', () => {
    const recipes = [recipe('r1'), recipe('r2', [{ id: 's1' }, { id: 's2' }])];
    const report = evaluateSystemValidation(system(), { recipes, components: [] });
    const [issue, ...rest] = report.issues.filter((entry) => entry.code === INELIGIBLE);
    assert.equal(rest.length, 0);
    assert.equal(issue.kind, 'recipe');
    assert.equal(issue.entityId, 'r2');
    assert.equal(issue.severity, 'warning');
    assert.equal(issue.blocks, undefined);
    assert.equal(issue.reason, 'multi-step');
    assert.equal(report.blocksSystem, false);
  });

  it('is reported for every recipe of a mode that cannot be grouped', () => {
    const issues = findings(system({ mode: 'alchemy' }), { recipes: [recipe('r1'), recipe('r2')] });
    assert.deepEqual(
      issues.map((issue) => [issue.entityId, issue.reason]),
      [
        ['r1', 'ineligible-mode'],
        ['r2', 'ineligible-mode'],
      ]
    );
  });

  it('is reported for a salvageable component, and not for one without salvage', () => {
    const sys = system();
    sys.salvageResolutionMode = 'alchemy';
    const issues = findings(sys, { components: [component('c1'), component('c2', false)] });
    assert.deepEqual(
      issues.map((issue) => [issue.kind, issue.entityId]),
      [['salvage', 'c1']]
    );
  });

  it('is not reported under optional, or for a subject switched off', () => {
    const recipes = [recipe('r2', [{ id: 's1' }, { id: 's2' }])];
    assert.deepEqual(findings(system({ group: { level: 'optional' } }), { recipes }), []);
    assert.deepEqual(findings(system({ group: { subjectsOff: ['r2'] } }), { recipes }), []);
  });

  it('is not reported for an eligible subject', () => {
    assert.deepEqual(
      findings(system(), { recipes: [recipe('r1')], components: [component('c1')] }),
      []
    );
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
  const subjects = { recipes: [recipe('r1')], components: [component('c1')] };

  it('is reported for each check whose first dice group cannot be kept', () => {
    const issues = findings(system({ formula: UNKEPT, group: staged() }), subjects);
    assert.deepEqual(
      issues.map((issue) => [issue.code, issue.activity, issue.severity, issue.blocks]),
      [
        [UNAVAILABLE, 'crafting', 'warning', undefined],
        [UNAVAILABLE, 'salvage', 'warning', undefined],
      ]
    );
  });

  it('is not reported when the check can take disadvantage', () => {
    assert.deepEqual(findings(system({ group: staged() }), subjects), []);
    const bonus = { mode: 'bonus', bonusExpression: '1d4' };
    assert.deepEqual(
      findings(system({ formula: UNKEPT, advantage: bonus, group: staged() }), subjects),
      []
    );
  });

  it('is not reported when stages do not force disadvantage, or there are no stages', () => {
    const sys = (group) => system({ formula: UNKEPT, group });
    assert.deepEqual(findings(sys(staged('allowed')), subjects), []);
    assert.deepEqual(findings(sys({ ...staged(), stages: [{ id: 'a' }] }), subjects), []);
    assert.deepEqual(findings(sys({ ...staged(), level: 'off' }), subjects), []);
  });

  it('is not reported when no subject is a group subject', () => {
    assert.deepEqual(findings(system({ formula: UNKEPT, group: staged() })), []);
  });
});

describe('the findings on the Validation page', () => {
  it('each read a localized sentence of its own', () => {
    const text = (key) => key;
    const keys = [INELIGIBLE, UNAVAILABLE].map((code) => issueMessage({ code }, text));
    assert.deepEqual(keys, [
      'FABRICATE.Admin.Manager.SystemOverview.IssueGroupCheckIneligibleSubject',
      'FABRICATE.Admin.Manager.SystemOverview.IssueGroupDisadvantageUnavailable',
    ]);
  });
});
