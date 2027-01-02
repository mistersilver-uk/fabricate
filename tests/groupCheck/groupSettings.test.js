/**
 * Group check settings: the stored shape, the effective settings, eligibility, and the
 * required-group refusal (`data-models/spec.md` § Group Check Settings).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';
import { installKeyedI18n, localized } from '../helpers/localizedCopy.js';

installFoundryEnv();

const {
  effectiveGroupSettings,
  groupEligibility,
  groupRequirementRefusal,
  groupSettingsField,
  isGroupSubject,
  normalizeGroupSettings,
} = await import('../../src/systems/groupCheck/groupSettings.js');
const { createTrustedGroupContext } =
  await import('../../src/systems/groupCheck/trustedGroupContext.js');
const { CraftingSystemManager } = await import('../../src/systems/CraftingSystemManager.js');
const { durationToSeconds } = await import('../../src/utils/timeRequirementSeconds.js');

/** The stored defaults, mirroring the field table in `data-models/spec.md` § Group Check Settings. */
const DEFAULTS = Object.freeze({
  who: 'party',
  rollShape: 'oneRoll',
  help: { min: 0, max: 3, method: 'roll', adds: 'fixed', amount: 2, cap: 5 },
  stages: [],
  stageModifiers: 'shared',
  combine: 'average',
  sameCharacter: 'allowed',
  openUntil: 'finished',
  duration: { minutes: 0, hours: 8, days: 0, months: 0, years: 0 },
  setAside: true,
  subjectsOff: [],
});

const SUM_OVER = { product: 'sum', direction: 'over' };
const stage = (id, modifierIds = null) => ({ id, name: `Stage ${id}`, modifierIds });

test('a missing, non-object or unknown-level group is dropped', () => {
  const unknown = [{ level: 'on' }, { level: 'OFF' }, { level: ' off' }, { level: 0 }];
  for (const raw of [undefined, null, 'required', [], {}, ...unknown]) {
    assert.equal(normalizeGroupSettings(raw), undefined, JSON.stringify(raw));
    assert.deepEqual(groupSettingsField(raw), {});
  }
});

test('every field takes its default when only a level is stored', () => {
  for (const level of ['off', 'optional', 'required']) {
    assert.deepEqual(normalizeGroupSettings({ level }), { level, ...DEFAULTS });
  }
});

test('enum fields keep an allowed value and take the default otherwise', () => {
  const enums = {
    who: ['party', 'anyCharacter'],
    rollShape: ['oneRoll', 'stages'],
    stageModifiers: ['shared', 'perStage'],
    combine: ['average', 'sum'],
    sameCharacter: ['allowed', 'disadvantage', 'refused'],
    openUntil: ['finished', 'duration'],
  };
  for (const [field, values] of Object.entries(enums)) {
    for (const value of values) {
      assert.equal(normalizeGroupSettings({ level: 'optional', [field]: value })[field], value);
    }
    for (const bad of ['bogus', 1, null]) {
      const stored = normalizeGroupSettings({ level: 'optional', [field]: bad });
      assert.equal(stored[field], DEFAULTS[field], `${field}=${bad}`);
    }
  }
  const help = (raw) => normalizeGroupSettings({ level: 'optional', help: raw }).help;
  assert.equal(help({ method: 'modifier' }).method, 'modifier');
  assert.equal(help({ method: 'x' }).method, 'roll');
  assert.equal(help({ adds: 'margin' }).adds, 'margin');
  assert.equal(help({ adds: 'x' }).adds, 'fixed');
});

test('help numbers keep in-range integers, truncate, and take the default out of range', () => {
  const help = (raw) => normalizeGroupSettings({ level: 'optional', help: raw }).help;
  const cases = [
    ['max', 1, 1],
    ['max', 10, 10],
    ['max', 0, 3],
    ['max', 11, 3],
    ['max', '7', 7],
    ['max', 4.9, 4],
    ['max', true, 3],
    ['max', NaN, 3],
    ['max', Infinity, 3],
    ['max', ' '.repeat(2), 3],
    ['amount', 1, 1],
    ['amount', 20, 20],
    ['amount', 21, 2],
    ['amount', 0, 2],
    ['cap', 1, 1],
    ['cap', 40, 40],
    ['cap', 41, 5],
    ['cap', 0, 5],
    ['cap', 'x', 5],
    ['cap', undefined, 5],
    ['cap', null, null],
    ['min', 2, 2],
    ['min', -1, 0],
    ['min', 11, 0],
  ];
  for (const [field, value, expected] of cases) {
    assert.equal(help({ [field]: value })[field], expected, `${field}=${value}`);
  }
  assert.equal(help({ min: 9, max: 4 }).min, 4, 'min is clamped to at most max');
  assert.equal(help('nope').max, 3, 'a non-object help takes every default');
});

test('duration keeps non-negative integers of the five units and drops the rest', () => {
  const duration = (raw) => normalizeGroupSettings({ level: 'optional', duration: raw }).duration;
  assert.deepEqual(duration({ minutes: 30, hours: '2', days: -1, months: 'x', weeks: 2 }), {
    minutes: 30,
    hours: 2,
    days: 0,
    months: 0,
    years: 0,
  });
  assert.deepEqual(duration('8h'), DEFAULTS.duration);
  assert.deepEqual(duration({ years: 9999, days: 10_000 }), {
    ...DEFAULTS.duration,
    hours: 0,
    years: 9999,
  });
});

test('effective durationSeconds is the time-requirement total, and always a safe integer', () => {
  const units = { minutes: 1, hours: 1, days: 1, months: 1, years: 1 };
  const seconds = (duration) =>
    effectiveGroupSettings(normalizeGroupSettings({ level: 'optional', duration }), {})
      .durationSeconds;
  assert.equal(seconds(units), 60 + 3600 + 86_400 + 30 * 86_400 + 365 * 86_400);
  assert.equal(seconds(units), durationToSeconds(units));
  const largest = { minutes: 9999, hours: 9999, days: 9999, months: 9999, years: 9999 };
  assert.ok(Number.isSafeInteger(seconds(largest)));
  assert.equal(seconds({ years: Number.MAX_SAFE_INTEGER }), 0);
});

test('stages keep trimmed unique ids, a bounded name and a filtered modifier list', () => {
  const stored = normalizeGroupSettings(
    {
      level: 'optional',
      stages: [
        {
          id: ' a ',
          name: `${' '.repeat(2)}${'n'.repeat(90)}${' '.repeat(2)}`,
          modifierIds: ['med', 7, 'med', 'ghost'],
        },
        { id: 'a', name: 'duplicate' },
        { id: ' '.repeat(3), name: 'blank' },
        'not an object',
        [{ id: 'array' }],
        { id: 5, name: 'numeric id' },
        { id: { toString: () => 'object' } },
        { id: 'b', name: 7, modifierIds: 'med' },
        ...['c', 'd', 'e', 'f', 'g'].map((id) => ({ id })),
      ],
    },
    new Set(['med'])
  );
  assert.deepEqual(
    stored.stages.map((entry) => entry.id),
    ['a', 'b', 'c', 'd', 'e', 'f']
  );
  assert.equal(stored.stages[0].name.length, 80);
  assert.deepEqual(stored.stages[0].modifierIds, ['med']);
  assert.equal(stored.stages[1].modifierIds, null);
  assert.equal(stored.stages[1].name, '');
});

test('a null modifier basis prunes no stage modifier, and a Set prunes unknown ones', () => {
  const raw = { level: 'optional', stages: [stage('a', ['med', 'ghost', 'med', 3])] };
  assert.deepEqual(normalizeGroupSettings(raw, null).stages[0].modifierIds, ['med', 'ghost']);
  assert.deepEqual(normalizeGroupSettings(raw, ['med']).stages[0].modifierIds, ['med', 'ghost']);
  assert.deepEqual(normalizeGroupSettings(raw, new Set(['med'])).stages[0].modifierIds, ['med']);
  assert.deepEqual(normalizeGroupSettings(raw, new Set()).stages[0].modifierIds, []);
  const empty = { level: 'optional', stages: [stage('a', [])] };
  assert.deepEqual(normalizeGroupSettings(empty, null).stages[0].modifierIds, []);
});

test('setAside is off only when stored false, and subjectsOff is de-duplicated strings', () => {
  const stored = (raw) => normalizeGroupSettings({ level: 'optional', ...raw });
  assert.equal(stored({ setAside: false }).setAside, false);
  assert.equal(stored({ setAside: 0 }).setAside, true);
  assert.deepEqual(stored({ subjectsOff: [' r1 ', 'r1', '', 4, 'r2'] }).subjectsOff, ['r1', 'r2']);
  assert.deepEqual(stored({ subjectsOff: 'r1' }).subjectsOff, []);
  assert.equal(Object.hasOwn(stored({ extra: 1 }), 'extra'), false, 'unknown keys are dropped');
});

test('a stored field is never rewritten because of another', () => {
  const raw = {
    level: 'required',
    rollShape: 'stages',
    stages: [stage('only', ['med'])],
    stageModifiers: 'perStage',
    help: { min: 0, method: 'modifier' },
    combine: 'sum',
    openUntil: 'duration',
    duration: { minutes: 0, hours: 0, days: 0, months: 0, years: 0 },
  };
  const stored = normalizeGroupSettings(raw);
  assert.equal(stored.rollShape, 'stages');
  assert.equal(stored.help.min, 0);
  assert.equal(stored.help.method, 'modifier');
  assert.equal(stored.stageModifiers, 'perStage');
  assert.equal(stored.combine, 'sum');
  assert.equal(stored.stages.length, 1);
  assert.deepEqual(stored.stages[0].modifierIds, ['med']);
  assert.equal(stored.openUntil, 'duration');
  assert.deepEqual(normalizeGroupSettings(stored), stored, 'normalization is idempotent');
});

test('the effective settings apply each derivation rule', () => {
  const base = normalizeGroupSettings({
    level: 'optional',
    rollShape: 'stages',
    stages: [stage('a', ['med']), stage('b', ['ath'])],
    stageModifiers: 'perStage',
    combine: 'sum',
    openUntil: 'duration',
    duration: { hours: 1 },
  });
  const use = (group, context = {}) =>
    effectiveGroupSettings(group, { slot: 'simple', evaluation: SUM_OVER, ...context });

  const plain = use(base, { modifierPolicy: 'addAll' });
  assert.equal(plain.rollShape, 'stages');
  assert.equal(plain.help.method, 'roll');
  assert.equal(plain.combine, 'sum');
  assert.equal(plain.stageModifiers, 'perStage');
  assert.deepEqual(plain.stages[0].modifierIds, ['med']);
  assert.equal(plain.durationSeconds, 3600);
  assert.equal(plain.openUntil, 'duration');

  assert.equal(use(base, { slot: 'progressive' }).help.method, 'modifier');
  const under = { product: 'sum', direction: 'under' };
  assert.equal(use(base, { evaluation: under }).combine, 'average');
  const countUnder = { product: 'count', direction: 'under' };
  assert.equal(use(base, { evaluation: countUnder }).combine, 'sum');

  const bySubject = use(base, { modifierPolicy: 'bySubject' });
  assert.equal(bySubject.stageModifiers, 'shared');
  assert.deepEqual(
    bySubject.stages.map((entry) => entry.modifierIds),
    [null, null]
  );

  assert.equal(use({ ...base, stages: [stage('a')] }).rollShape, 'oneRoll');
  assert.equal(
    use({ ...base, duration: { ...DEFAULTS.duration, hours: 0 } }).openUntil,
    'finished'
  );
  assert.equal(use({ ...base, level: 'required' }).help.min, 1);
  assert.equal(use({ ...base, level: 'required', help: { ...base.help, min: 2 } }).help.min, 2);
  assert.equal(use(base).help.min, 0);

  assert.equal(effectiveGroupSettings(undefined), null);
  assert.equal(use({ ...base, level: 'off' }), null);
  assert.equal(base.stages[0].modifierIds.length, 1, 'the stored settings are not mutated');
});

test('flipping the modifier policy to bySubject and back keeps the stage lists', () => {
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  const group = {
    level: 'optional',
    rollShape: 'stages',
    stageModifiers: 'perStage',
    stages: [stage('a', ['med']), stage('b', ['ath'])],
  };
  const basis = new Set(['med', 'ath']);
  const flipped = manager._normalizeCraftingCheck(
    { defaultModifierPolicy: 'bySubject', group },
    basis
  );
  assert.deepEqual(flipped.group.stages, group.stages);
  const back = manager._normalizeCraftingCheck(
    { ...flipped, defaultModifierPolicy: 'addAll' },
    basis
  );
  const effective = effectiveGroupSettings(back.group, {
    slot: 'simple',
    evaluation: SUM_OVER,
    modifierPolicy: back.defaultModifierPolicy,
  });
  assert.deepEqual(
    effective.stages.map((entry) => entry.modifierIds),
    [['med'], ['ath']]
  );
});

test('crafting and salvage emit group, and gathering drops it', () => {
  const manager = new CraftingSystemManager({ getRecipes: () => [] });
  const check = { group: { level: 'optional' } };
  assert.deepEqual(manager._normalizeCraftingCheck(check).group, {
    level: 'optional',
    ...DEFAULTS,
  });
  assert.deepEqual(manager._normalizeSalvageCraftingCheck(check).group, {
    level: 'optional',
    ...DEFAULTS,
  });
  assert.equal(Object.hasOwn(manager._normalizeGatheringCraftingCheck(check), 'group'), false);
  assert.equal(Object.hasOwn(manager._normalizeCraftingCheck({}), 'group'), false);
});

/** A system whose crafting mode and salvage mode are given, each with a rollable check. */
function groupSystem({
  mode = 'simple',
  salvageMode = 'simple',
  level = 'optional',
  ...rest
} = {}) {
  const slots = {
    simple: { rollFormula: '1d20', dc: 12 },
    routed: { rollFormula: '1d20', dc: 12 },
    progressive: { rollFormula: '2d6' },
  };
  return {
    resolutionMode: mode,
    salvageResolutionMode: salvageMode,
    features: { salvage: true },
    craftingCheck: { enabled: true, ...structuredClone(slots), group: { ...DEFAULTS, level } },
    salvageCraftingCheck: { ...structuredClone(slots), group: { ...DEFAULTS, level } },
    ...rest,
  };
}

const recipe = (id = 'r1', steps = []) => ({ id, steps });
const component = (id = 'c1', enabled = true) => ({ id, salvage: { enabled } });

test('crafting eligibility follows the mode, the step count and a usable check', () => {
  const eligible = (system, subject = recipe()) =>
    groupEligibility({ kind: 'crafting', system, subject });
  const slots = {
    simple: 'simple',
    routedByIngredients: 'simple',
    routedByCheck: 'routed',
    progressive: 'progressive',
  };
  for (const [mode, slot] of Object.entries(slots)) {
    const answer = eligible(groupSystem({ mode }));
    assert.equal(answer.eligible, true, mode);
    assert.equal(answer.slot, slot, mode);
    assert.equal(answer.evaluation.product, 'sum', mode);
  }
  for (const mode of ['alchemy', 'iterative']) {
    assert.equal(eligible(groupSystem({ mode })).reason, 'ineligible-mode', mode);
  }
  assert.equal(eligible(groupSystem(), recipe('r1', [{ id: 's1' }])).eligible, true);
  assert.equal(
    eligible(groupSystem(), recipe('r1', [{ id: 's1' }, { id: 's2' }])).reason,
    'multi-step'
  );
  assert.equal(eligible(groupSystem(), { id: 'r1', steps: 'x' }).eligible, true);
  assert.equal(eligible(groupSystem(), { id: 'r1' }).eligible, true);
  assert.equal(
    groupEligibility({ kind: 'gathering', system: groupSystem() }).reason,
    'ineligible-mode'
  );
  const blank = groupSystem();
  blank.craftingCheck.simple.rollFormula = ' '.repeat(3);
  assert.equal(eligible(blank).reason, 'no-check');
  const counted = groupSystem();
  counted.craftingCheck.simple = { rollFormula: '', evaluation: { product: 'count' } };
  assert.equal(eligible(counted).eligible, true, 'a count evaluation needs no formula');
});

test('only simple mode reads the crafting switch, as enabled or features.craftingChecks', () => {
  const eligible = (mode, enabled, craftingChecks) => {
    const system = groupSystem({ mode });
    system.craftingCheck.enabled = enabled;
    system.features.craftingChecks = craftingChecks;
    return groupEligibility({ kind: 'crafting', system, subject: recipe() });
  };
  assert.equal(eligible('simple', false, false).reason, 'no-check');
  assert.equal(eligible('simple', true, false).eligible, true);
  assert.equal(eligible('simple', false, true).eligible, true);
  for (const mode of ['routedByIngredients', 'routedByCheck', 'progressive']) {
    assert.equal(eligible(mode, false, false).eligible, true, mode);
  }
});

test('salvage eligibility needs salvage enabled, an eligible mode and a usable check', () => {
  const eligible = (system, subject = component()) =>
    groupEligibility({ kind: 'salvage', system, subject });
  for (const salvageMode of ['simple', 'routed', 'progressive']) {
    const answer = eligible(groupSystem({ salvageMode }));
    assert.equal(answer.eligible, true, salvageMode);
    assert.equal(answer.slot, salvageMode);
  }
  assert.equal(eligible(groupSystem(), component('c1', false)).reason, 'salvage-disabled');
  for (const features of [{}, { salvage: false }, undefined]) {
    assert.equal(eligible(groupSystem({ features })).reason, 'salvage-disabled');
  }
  assert.equal(eligible(groupSystem({ salvageMode: 'mapped' })).reason, 'ineligible-mode');
  const blank = groupSystem();
  blank.salvageCraftingCheck.simple.rollFormula = '';
  assert.equal(eligible(blank).reason, 'no-check');
});

test('a group subject needs a level other than off, eligibility, and its switch on', () => {
  const system = groupSystem();
  assert.equal(isGroupSubject({ kind: 'crafting', system, subject: recipe() }).slot, 'simple');
  assert.equal(
    isGroupSubject({ kind: 'crafting', system: groupSystem({ level: 'off' }), subject: recipe() }),
    null
  );
  assert.equal(
    isGroupSubject({
      kind: 'crafting',
      system: groupSystem({ mode: 'alchemy' }),
      subject: recipe(),
    }),
    null
  );
  const switchedOff = groupSystem();
  switchedOff.craftingCheck.group.subjectsOff = ['r1'];
  assert.equal(
    isGroupSubject({ kind: 'crafting', system: switchedOff, subject: recipe('r1') }),
    null
  );
  assert.ok(isGroupSubject({ kind: 'crafting', system: switchedOff, subject: recipe('r2') }));
  switchedOff.craftingCheck.group.subjectsOff = ['1'];
  assert.equal(isGroupSubject({ kind: 'crafting', system: switchedOff, subject: recipe(1) }), null);
  assert.ok(isGroupSubject({ kind: 'crafting', system: switchedOff, subject: {} }));
  const noGroup = groupSystem();
  delete noGroup.salvageCraftingCheck.group;
  assert.equal(isGroupSubject({ kind: 'salvage', system: noGroup, subject: component() }), null);
});

test('one system gives roll help to simple crafting and modifier help to progressive salvage', () => {
  const system = groupSystem({ mode: 'simple', salvageMode: 'progressive' });
  const crafting = isGroupSubject({ kind: 'crafting', system, subject: recipe() });
  const salvage = isGroupSubject({ kind: 'salvage', system, subject: component() });
  assert.equal(crafting.effective.help.method, 'roll');
  assert.equal(salvage.effective.help.method, 'modifier');
});

test('a required group subject is refused outside a trusted group context', () => {
  const restore = installKeyedI18n();
  try {
    const system = groupSystem({ level: 'required' });
    const refusal = groupRequirementRefusal({ kind: 'crafting', system, subject: recipe() });
    assert.deepEqual(refusal, {
      success: false,
      refused: true,
      reason: 'group-check-required',
      message: localized('FABRICATE.Group.Refusal.Required'),
    });
    const trusted = createTrustedGroupContext({ checkId: 'c', hostRunId: 'h', kind: 'crafting' });
    const forgeries = [
      Object.freeze({ checkId: 'c', hostRunId: 'h', kind: 'crafting' }),
      structuredClone(trusted),
      { ...trusted },
      Object.create(trusted),
      null,
      'trusted',
    ];
    for (const forged of forgeries) {
      const answer = groupRequirementRefusal({
        kind: 'crafting',
        system,
        subject: recipe(),
        trusted: forged,
      });
      assert.equal(answer?.reason, 'group-check-required', String(forged));
    }
    assert.equal(
      groupRequirementRefusal({ kind: 'crafting', system, subject: recipe(), trusted }),
      null
    );
    const optional = groupSystem({ level: 'optional' });
    assert.equal(
      groupRequirementRefusal({ kind: 'crafting', system: optional, subject: recipe() }),
      null
    );
    const ineligible = groupSystem({ level: 'required', mode: 'alchemy' });
    assert.equal(
      groupRequirementRefusal({ kind: 'crafting', system: ineligible, subject: recipe() }),
      null
    );
  } finally {
    restore();
  }
});
