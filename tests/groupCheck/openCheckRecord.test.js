/**
 * The Open Group Check record: every field rebuilt from an allowlist, a record that cannot be
 * rebuilt read as damaged without throwing, and the derived status
 * (`data-models/spec.md` § Open Group Check Record).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const {
  ANY_CHARACTER,
  contributionKey,
  findHeldGroupCheck,
  isDamagedGroupCheck,
  normalizeOpenGroupCheck,
  openGroupCheckStatus,
} = await import('../../src/systems/groupCheck/openCheck.js');
const rules = await import('../../src/systems/groupCheck/openCheckRules.js');
const { combineGroupResult } = await import('../../src/systems/groupCheck/openCheckRulesHelp.js');
const {
  ANA,
  BEN,
  CAL,
  STARTER,
  closedAs,
  contribution,
  groupSettings,
  openCheck,
  stagedSettings,
  storedCheck,
} = await import('./openCheckFixtures.js');

const normalize = (raw) => normalizeOpenGroupCheck(raw, { starterUuid: STARTER });
const reasonOf = (overrides) => normalize(storedCheck(overrides)).reason;

describe('a whole record', () => {
  it('keeps every field of a valid record', () => {
    const stored = storedCheck({
      expiresAt: 900,
      contributions: [contribution('help', ANA, { passed: true, adds: 2 })],
    });
    const check = normalize(stored);
    assert.equal(isDamagedGroupCheck(check), false);
    assert.deepEqual(check, { ...stored, settings: groupSettings() });
  });

  it('reads an absent nullable field as null', () => {
    const stored = storedCheck();
    for (const field of ['expiresAt', 'closedAt', 'closeReason']) delete stored[field];
    const check = normalize(stored);
    assert.equal(check.expiresAt, null);
    assert.equal(check.closedAt, null);
    assert.equal(check.closeReason, null);
  });

  it('drops a key outside the allowlist', () => {
    const check = normalize({ ...storedCheck(), formula: '1d20 + 5', outcomeId: 'o1' });
    assert.equal(Object.hasOwn(check, 'formula'), false);
    assert.equal(Object.hasOwn(check, 'outcomeId'), false);
  });
});

describe('each field', () => {
  const invalid = {
    version: [2, '1', undefined],
    id: ['', '  ', 7, null],
    kind: ['gathering', null],
    status: ['closed', 'damaged', null],
    openedAt: [NaN, '100', null],
    openedByUserId: ['', null],
    expiresAt: [Infinity, '900'],
    starterOnly: ['true', undefined],
    materialsTaken: [1, undefined],
    closedAt: ['0'],
    closeReason: ['done'],
  };
  for (const [field, values] of Object.entries(invalid)) {
    it(`damages the record when ${field} is invalid`, () => {
      for (const value of values) {
        const reason = reasonOf({ [field]: value });
        assert.equal(reason, field, `${field}: ${String(value)}`);
      }
    });
  }

  it('damages the record when its settings do not normalize, or are off', () => {
    for (const settings of [null, {}, { level: 'on' }, { level: 'off' }]) {
      assert.equal(reasonOf({ settings }), 'settings', JSON.stringify(settings));
    }
  });

  it('keeps the settings as the effective settings at open', () => {
    const settings = groupSettings({ rollShape: 'stages', stages: [{ id: 'only' }] });
    assert.equal(normalize(storedCheck({ settings })).settings.rollShape, 'oneRoll');
  });

  it('de-duplicates asked and declined, and drops the starter from asked quietly', () => {
    const check = normalize(storedCheck({ asked: [ANA, ANA, STARTER, BEN], declined: [BEN, BEN] }));
    assert.equal(isDamagedGroupCheck(check), false);
    assert.deepEqual(check.asked, [ANA, BEN]);
    assert.deepEqual(check.declined, [BEN]);
  });

  it('damages the record when asked, declined or assignments is absent or of the wrong type', () => {
    const wrong = {
      asked: [undefined, null, ANA, {}],
      declined: [undefined, null, BEN],
      assignments: [undefined, null, [], 'any'],
    };
    for (const [field, values] of Object.entries(wrong)) {
      for (const value of values) {
        const stored = storedCheck({ settings: stagedSettings(), asked: [], [field]: value });
        if (value === undefined) delete stored[field];
        assert.equal(normalize(stored).reason, field, `${field}: ${JSON.stringify(value)}`);
      }
    }
  });

  it('damages the record when an entry of asked, declined or assignments is invalid', () => {
    assert.equal(reasonOf({ asked: [ANA, 4] }), 'asked');
    assert.equal(reasonOf({ declined: [ANA, ''] }), 'declined');
    const assignments = { a: ANA, b: '' };
    const staged = storedCheck({ settings: stagedSettings(), asked: [], assignments });
    assert.equal(normalize(staged).reason, 'assignments');
  });

  it('keeps declined a subset of asked on a one-roll check, but not on a staged one', () => {
    assert.deepEqual(normalize(storedCheck({ asked: [ANA], declined: [BEN] })).declined, []);
    const staged = storedCheck({ settings: stagedSettings(), asked: [], declined: [BEN] });
    assert.deepEqual(normalize(staged).declined, [BEN]);
  });

  it('assigns every stage, dropping unknown stage ids and reading missing ones as any', () => {
    const stored = storedCheck({
      settings: stagedSettings(['a', 'b', 'c']),
      assignments: { a: ANA, zzz: BEN },
    });
    assert.deepEqual(normalize(stored).assignments, {
      a: ANA,
      b: ANY_CHARACTER,
      c: ANY_CHARACTER,
    });
  });

  it('reads a stage whose id is an object key as any', () => {
    const settings = stagedSettings(['constructor', 'toString']);
    const stored = storedCheck({ settings, assignments: {} });
    assert.deepEqual(normalize(stored).assignments, {
      constructor: ANY_CHARACTER,
      toString: ANY_CHARACTER,
    });
  });

  it('keeps no assignments on a one-roll check', () => {
    assert.deepEqual(normalize(storedCheck({ assignments: { a: ANA } })).assignments, {});
  });
});

describe('contributions', () => {
  const withOne = (entry, overrides = {}) =>
    normalize(storedCheck({ contributions: [entry], ...overrides }));

  it('derives each role key from its role, stage and character', () => {
    assert.equal(contributionKey('final'), 'final');
    assert.equal(contributionKey('stage', { stageId: 'a' }), 'stage:a');
    assert.equal(contributionKey('help', { actorUuid: ANA }), `help:${ANA}`);
  });

  it('damages the record when a key does not match its role', () => {
    const entry = { ...contribution('help', ANA), key: `help:${BEN}` };
    assert.equal(withOne(entry).reason, 'contribution.key');
  });

  it('damages the record when a role does not fit the roll shape', () => {
    assert.equal(withOne(contribution('stage', ANA, { stageId: 'a' })).reason, 'contribution.role');
    const staged = { settings: stagedSettings() };
    assert.equal(withOne(contribution('help', ANA), staged).reason, 'contribution.role');
    assert.equal(withOne(contribution('final', STARTER), staged).reason, 'contribution.role');
  });

  it('damages the record when a stage contribution names an unknown stage', () => {
    const entry = contribution('stage', ANA, { stageId: 'zzz' });
    assert.equal(withOne(entry, { settings: stagedSettings() }).reason, 'contribution.stageId');
  });

  it('damages the record when a help or final contribution names a stage', () => {
    for (const entry of [contribution('help', ANA), contribution('final', STARTER)]) {
      assert.equal(withOne({ ...entry, stageId: 'a' }).reason, 'contribution.stageId', entry.role);
    }
  });

  it('damages the record when a required contribution field is invalid', () => {
    const invalid = {
      actorUuid: '',
      userId: null,
      total: NaN,
      private: 'no',
      disadvantage: undefined,
      recordedAt: '100',
    };
    for (const [field, value] of Object.entries(invalid)) {
      const entry = { ...contribution('final', STARTER), [field]: value };
      if (field === 'actorUuid') entry.key = 'final';
      assert.equal(withOne(entry).reason, `contribution.${field}`, field);
    }
  });

  it('damages the record when an optional field is present and invalid', () => {
    const invalid = {
      passed: [1],
      adds: [-1],
      target: ['x'],
      zeroPool: ['yes'],
      diceGroups: [{}, [null], [{ faces: 20 }, 3], [[]]],
    };
    for (const [field, values] of Object.entries(invalid)) {
      for (const value of values) {
        const entry = { ...contribution('final', STARTER), [field]: value };
        assert.equal(withOne(entry).reason, `contribution.${field}`, JSON.stringify(value));
      }
    }
  });

  it('keeps the first of two contributions with one key', () => {
    const first = contribution('help', ANA, { total: 4 });
    const check = normalize(storedCheck({ contributions: [first, { ...first, total: 19 }] }));
    assert.deepEqual(
      check.contributions.map((entry) => entry.total),
      [4]
    );
  });

  it('never keeps passed, adds or diceGroups on a private contribution, but keeps its target and zeroPool', () => {
    const entry = contribution('final', STARTER, {
      private: true,
      passed: true,
      adds: 2,
      target: 12,
      zeroPool: true,
      diceGroups: [{ faces: 20 }],
    });
    const [kept] = withOne(entry).contributions;
    assert.equal(kept.target, 12);
    assert.equal(kept.zeroPool, true);
    for (const field of ['passed', 'adds', 'diceGroups']) {
      assert.equal(Object.hasOwn(kept, field), false, field);
    }
  });

  it('keeps diceGroups only on a public final contribution', () => {
    const diceGroups = [{ faces: 20, results: [12] }];
    const [final] = withOne(contribution('final', STARTER, { diceGroups })).contributions;
    assert.deepEqual(final.diceGroups, diceGroups);
    const help = withOne(contribution('help', ANA, { diceGroups })).contributions[0];
    assert.equal(Object.hasOwn(help, 'diceGroups'), false);
  });

  it('damages a record whose contributions are not a list', () => {
    assert.equal(reasonOf({ contributions: null }), 'contributions');
  });
});

describe('a damaged record', () => {
  const broken = storedCheck({ version: 9 });

  it('never throws, and answers as damaged for any stored value', () => {
    for (const raw of [undefined, null, 'gc', 7, [], {}, broken]) {
      const check = normalize(raw);
      assert.equal(check.damaged, true);
      assert.equal(isDamagedGroupCheck(check), true);
      assert.equal(typeof check.reason, 'string');
    }
  });

  it('keeps its stored source untouched, with its id and kind when they can be read', () => {
    const before = structuredClone(broken);
    const check = normalize(broken);
    assert.equal(check.source, broken);
    assert.deepEqual(broken, before);
    assert.equal(check.id, 'gc-1');
    assert.equal(check.kind, 'crafting');
  });

  it('takes no rolls, declines or combine', () => {
    const check = normalize(broken);
    const context = { check, actorUuid: ANA, starterUuid: STARTER, eligible: [ANA], now: 0 };
    assert.equal(rules.helpRefusal(context), 'check-damaged');
    assert.equal(rules.finalRollRefusal({ ...context, actorUuid: STARTER }), 'check-damaged');
    assert.equal(rules.stageRollRefusal(context, 'a'), 'check-damaged');
    assert.equal(rules.declineRefusal(context), 'check-damaged');
    assert.deepEqual(combineGroupResult(check, { family: 'over', anchor: 10 }), {
      refusal: 'check-damaged',
    });
    assert.equal(rules.isCheckComplete(check), false);
  });

  it('reads damaged, and holds its subject until a GM closes it', () => {
    const check = normalize(broken);
    assert.equal(openGroupCheckStatus(check), 'damaged');
    const entry = { systemId: 's1', subjectId: 'r1', runActive: true, check };
    const held = findHeldGroupCheck([entry], { kind: 'crafting', systemId: 's1', subjectId: 'r1' });
    assert.equal(held, entry);
  });
});

describe('the close fields', () => {
  it('damage an open check that has a close time or a close reason', () => {
    assert.equal(reasonOf({ closedAt: 200 }), 'closeReason');
    assert.equal(reasonOf({ closeReason: 'finished' }), 'closeReason');
  });

  it('damage a closed check whose close reason is not its status', () => {
    assert.equal(
      reasonOf({ status: 'cancelled', closedAt: 200, closeReason: 'expired' }),
      'closeReason'
    );
    assert.equal(reasonOf({ status: 'finished', closedAt: 200 }), 'closeReason');
    for (const status of ['finished', 'cancelled', 'expired']) {
      assert.equal(isDamagedGroupCheck(openCheck(closedAs(status))), false, status);
    }
  });
});

describe('the derived status', () => {
  it('reads the stored status while the run is active', () => {
    for (const status of ['open', 'finished', 'cancelled', 'expired']) {
      assert.equal(openGroupCheckStatus(openCheck(closedAs(status)), { runActive: true }), status);
    }
  });

  it('reads finished once the run is no longer active, unless cancelled or expired', () => {
    const read = (status) =>
      openGroupCheckStatus(openCheck(closedAs(status)), { runActive: false });
    assert.equal(read('open'), 'finished');
    assert.equal(read('finished'), 'finished');
    assert.equal(read('cancelled'), 'cancelled');
    assert.equal(read('expired'), 'expired');
  });
});

describe('one open check per kind, system and subject', () => {
  const at = { kind: 'crafting', systemId: 's1', subjectId: 'r1' };
  const entry = (overrides = {}, check = openCheck()) => ({
    systemId: 's1',
    subjectId: 'r1',
    runActive: true,
    check,
    ...overrides,
  });

  it('finds the open check the starter already holds', () => {
    const held = entry();
    assert.equal(findHeldGroupCheck([entry({ subjectId: 'r2' }), held], at), held);
  });

  it('ignores another kind, another system, a closed check and a finished run', () => {
    const entries = [
      entry({}, openCheck({ kind: 'salvage' })),
      entry({ systemId: 's2' }),
      entry({}, openCheck(closedAs('cancelled'))),
      entry({ runActive: false }),
    ];
    assert.equal(findHeldGroupCheck(entries, at), null);
    assert.equal(findHeldGroupCheck(undefined, at), null);
  });

  it('skips a run that carries no check, and finds the check beside it', () => {
    const held = entry();
    const ordinary = [entry({ check: undefined }), entry({ check: null })];
    for (const plain of ordinary) assert.equal(findHeldGroupCheck([plain], at), null);
    assert.equal(findHeldGroupCheck([...ordinary, held], at), held);
    assert.equal(findHeldGroupCheck([ordinary[0]], { ...at, kind: 'salvage' }), null);
  });

  it('holds nothing for a damaged check on a run that is no longer active', () => {
    const damaged = normalize(storedCheck({ version: 9 }));
    assert.equal(findHeldGroupCheck([entry({ runActive: false }, damaged)], at), null);
    const unknownKind = normalize({ version: 9 });
    const active = entry({}, unknownKind);
    assert.equal(findHeldGroupCheck([active], { ...at, kind: 'salvage' }), active);
    assert.equal(findHeldGroupCheck([entry({ runActive: false }, unknownKind)], at), null);
  });

  it('counts the check a roll left complete as still held', () => {
    const complete = openCheck({ asked: [CAL], contributions: [contribution('final', STARTER)] });
    const held = entry({}, complete);
    assert.equal(findHeldGroupCheck([held], at), held);
  });
});
