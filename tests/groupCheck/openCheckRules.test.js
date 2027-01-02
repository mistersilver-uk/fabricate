/**
 * Who may take part in an Open Group Check: the eligible characters, what may open, who may
 * help, decline, roll a stage or roll last, each refusal by its own code, when the check is
 * complete, and when disadvantage is forced (`data-models/spec.md` § Group Check Participation).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { installFoundryEnv } from '../helpers/foundryEnv.js';

installFoundryEnv();

const rules = await import('../../src/systems/groupCheck/openCheckRules.js');
const { ANY_CHARACTER } = await import('../../src/systems/groupCheck/openCheck.js');
const { ANA, BEN, CAL, STARTER, closedAs, contribution, groupSettings, openCheck, stagedSettings } =
  await import('./openCheckFixtures.js');

const {
  GROUP_RULE_REFUSALS,
  declineRefusal,
  eligibleCharacters,
  finalRollRefusal,
  forcesGroupDisadvantage,
  helpRefusal,
  isCheckComplete,
  openRefusal,
  stageAssignment,
  stageRollRefusal,
} = rules;

const ELIGIBLE = [ANA, BEN, CAL];
const at = (check, actorUuid, overrides = {}) => ({
  check,
  actorUuid,
  starterUuid: STARTER,
  eligible: ELIGIBLE,
  now: 500,
  ...overrides,
});
const staged = (ids, overrides = {}, settings = {}) =>
  openCheck({ settings: stagedSettings(ids, settings), asked: [], ...overrides });
const stageRoll = (actorUuid, stageId) => contribution('stage', actorUuid, { stageId });

describe('eligible characters', () => {
  const actor = (uuid, hasPlayerOwner = true, extra = {}) => ({ uuid, hasPlayerOwner, ...extra });
  const actors = [actor(STARTER), actor(ANA), actor(BEN, false), actor(CAL)];
  const party = (members, enabled = true) => ({ enabled, memberActorUuids: members });

  it('under party, are the other members of every enabled party holding the starter', () => {
    const parties = [
      party([STARTER, ANA]),
      party([BEN, STARTER]),
      party([STARTER, CAL], false),
      party([CAL]),
    ];
    const eligible = eligibleCharacters({
      settings: groupSettings(),
      starterUuid: STARTER,
      actors,
      parties,
    });
    assert.deepEqual(eligible, [ANA, BEN]);
  });

  it('leaves out a party member who no longer exists', () => {
    const parties = [party([STARTER, 'Actor.gone', ANA])];
    const eligible = eligibleCharacters({
      settings: groupSettings(),
      starterUuid: STARTER,
      actors,
      parties,
    });
    assert.deepEqual(eligible, [ANA]);
  });

  it('under anyCharacter, are every other world actor with a non-GM owner', () => {
    const settings = groupSettings({ who: 'anyCharacter' });
    const eligible = eligibleCharacters({ settings, starterUuid: STARTER, actors, parties: [] });
    assert.deepEqual(eligible, [ANA, CAL]);
  });

  it('never holds a synthetic token actor', () => {
    const settings = groupSettings({ who: 'anyCharacter' });
    const withToken = [...actors, actor('Scene.s.Token.t.Actor.ana', true, { isToken: true })];
    const eligible = eligibleCharacters({ settings, starterUuid: STARTER, actors: withToken });
    assert.deepEqual(eligible, [ANA, CAL]);
  });

  it('is recomputed on every call, so leaving the party ends eligibility', () => {
    const parties = [party([STARTER, ANA])];
    const input = { settings: groupSettings(), starterUuid: STARTER, actors, parties };
    assert.deepEqual(eligibleCharacters(input), [ANA]);
    parties[0].memberActorUuids = [STARTER];
    assert.deepEqual(eligibleCharacters(input), []);
  });
});

describe('opening a one-roll check', () => {
  const open = (asked, settings = {}, rest = {}) =>
    openRefusal({
      settings: groupSettings({ help: { min: 1, max: 2 }, ...settings }),
      starterUuid: STARTER,
      eligible: ELIGIBLE,
      asked,
      ...rest,
    });

  it('asks between max(1, help.min) and help.max eligible characters', () => {
    assert.equal(open([]), 'too-few-asked');
    assert.equal(open([ANA]), null);
    assert.equal(open([ANA, BEN]), null);
    assert.equal(open([ANA, BEN, CAL]), 'too-many-asked');
    assert.equal(open([ANA, ANA, ANA]), null, 'one character counts once');
  });

  it('asks at least one character when help.min is 0', () => {
    assert.equal(open([], { help: { min: 0, max: 2 } }), 'too-few-asked');
  });

  it('refuses asking the starter or a character who is not eligible', () => {
    assert.equal(open([STARTER]), 'not-eligible');
    assert.equal(open(['Actor.stranger']), 'not-eligible');
  });

  it('refuses starterOnly', () => {
    assert.equal(open([ANA], {}, { starterOnly: true }), 'starter-only-one-roll');
  });
});

describe('opening a staged check', () => {
  const open = (assignments, settings = {}, rest = {}) =>
    openRefusal({
      settings: stagedSettings(['a', 'b', 'c'], settings),
      starterUuid: STARTER,
      eligible: [ANA, BEN],
      assignments,
      ...rest,
    });

  it('allows a mix of named characters and any', () => {
    assert.equal(open({ a: ANA, b: STARTER }), null);
    assert.equal(open({}), null);
  });

  it('refuses an assignment naming one character for every stage', () => {
    assert.equal(open({ a: ANA, b: ANA, c: ANA }), 'one-character-every-stage');
    assert.equal(open({ a: STARTER, b: STARTER, c: STARTER }), 'one-character-every-stage');
  });

  it('reads a stage whose id is an object key as any, not as an inherited value', () => {
    const settings = stagedSettings(['constructor', 'toString']);
    assert.equal(
      openRefusal({ settings, starterUuid: STARTER, eligible: [ANA], assignments: {} }),
      null
    );
  });

  it('refuses an assignment naming a character who is not eligible', () => {
    assert.equal(open({ a: 'Actor.stranger' }), 'not-eligible');
  });

  it('under sameCharacter refused, refuses one character named twice, and starterOnly', () => {
    const refused = { sameCharacter: 'refused' };
    assert.equal(open({ a: ANA, b: ANA }, refused), 'same-character-refused');
    assert.equal(open({ a: ANA, b: BEN, c: STARTER }, refused), null);
    assert.equal(open({}, refused, { starterOnly: true }), 'same-character-refused');
  });

  it('under sameCharacter refused, needs as many characters as stages', () => {
    const refused = { sameCharacter: 'refused' };
    assert.equal(open({}, refused, { eligible: [ANA] }), 'too-few-characters');
    assert.equal(open({}, refused, { eligible: [ANA, BEN] }), null);
  });

  it('needs one eligible character besides the starter at every level, unless starterOnly', () => {
    for (const level of ['optional', 'required']) {
      for (const sameCharacter of ['allowed', 'disadvantage']) {
        const settings = { level, sameCharacter };
        assert.equal(open({}, settings, { eligible: [] }), 'too-few-characters', level);
        assert.equal(open({}, settings, { eligible: [ANA] }), null, level);
      }
    }
    assert.equal(open({}, {}, { eligible: [], starterOnly: true }), null);
  });

  it('refuses starterOnly under required, and allows it otherwise', () => {
    assert.equal(open({}, { level: 'required' }, { starterOnly: true }), 'starter-only-required');
    assert.equal(open({}, {}, { starterOnly: true }), null);
  });
});

describe('helping', () => {
  const check = (overrides = {}) =>
    openCheck({ settings: groupSettings({ help: { min: 1, max: 2 } }), ...overrides });

  it('lets an asked, eligible character help once', () => {
    assert.equal(helpRefusal(at(check(), ANA)), null);
    const helped = check({ contributions: [contribution('help', ANA)] });
    assert.equal(helpRefusal(at(helped, ANA)), 'already-contributed');
  });

  it('refuses a character who was not asked, declined or is no longer eligible', () => {
    assert.equal(helpRefusal(at(check(), CAL)), 'not-asked');
    assert.equal(helpRefusal(at(check({ declined: [ANA] }), ANA)), 'helper-declined');
    assert.equal(helpRefusal(at(check(), ANA, { eligible: [BEN] })), 'not-eligible');
  });

  it('refuses the starter', () => {
    const asked = check({ asked: [ANA] });
    assert.equal(helpRefusal(at(asked, STARTER)), 'starter-cannot-help');
  });

  it('refuses once help.max characters have helped', () => {
    const full = check({
      asked: [ANA, BEN, CAL],
      contributions: [contribution('help', ANA), contribution('help', BEN)],
    });
    assert.equal(helpRefusal(at(full, CAL)), 'help-full');
  });

  it('closes to helpers once the final roll is recorded', () => {
    const done = check({ contributions: [contribution('final', STARTER)] });
    assert.equal(helpRefusal(at(done, ANA)), 'check-complete');
  });

  it('is refused on a staged check', () => {
    assert.equal(helpRefusal(at(staged(['a', 'b'], { asked: [ANA] }), ANA)), 'staged-no-help');
  });
});

describe('the final roll', () => {
  const check = (contributions = [], min = 2) =>
    openCheck({ settings: groupSettings({ help: { min, max: 3 } }), contributions });

  it('waits for help.min helpers, counting a help that failed', () => {
    assert.equal(finalRollRefusal(at(check(), STARTER)), 'helpers-needed');
    const one = [contribution('help', ANA, { passed: false, adds: 0 })];
    assert.equal(finalRollRefusal(at(check(one), STARTER)), 'helpers-needed');
    const two = [...one, contribution('help', BEN, { passed: false, adds: 0 })];
    assert.equal(finalRollRefusal(at(check(two), STARTER)), null);
    assert.equal(rules.helperCount(check(two)), 2);
  });

  it('is the starter own roll, once', () => {
    assert.equal(finalRollRefusal(at(check([], 0), ANA)), 'not-starter');
    const rolled = check([contribution('final', STARTER)], 0);
    assert.equal(finalRollRefusal(at(rolled, STARTER)), 'already-contributed');
    assert.equal(finalRollRefusal(at(rolled, ANA)), 'slot-taken');
  });

  it('needs no helper when help.min is 0', () => {
    assert.equal(finalRollRefusal(at(check([], 0), STARTER)), null);
  });

  it('is refused on a staged check', () => {
    assert.equal(finalRollRefusal(at(staged(['a', 'b']), STARTER)), 'staged-no-final');
  });
});

describe('the state every roll is guarded by', () => {
  it('refuses a closed check and a finished run', () => {
    const cancelled = openCheck(closedAs('cancelled'));
    assert.equal(helpRefusal(at(cancelled, ANA)), 'check-closed');
    assert.equal(helpRefusal(at(openCheck(), ANA, { runActive: false })), 'check-closed');
  });

  it('refuses every kind of roll once world time reaches expiresAt', () => {
    const oneRoll = openCheck({
      expiresAt: 500,
      settings: groupSettings({ help: { min: 0, max: 2 } }),
    });
    const stages = staged(['a', 'b'], { expiresAt: 500 });
    const rolls = [
      (now) => helpRefusal(at(oneRoll, ANA, { now })),
      (now) => finalRollRefusal(at(oneRoll, STARTER, { now })),
      (now) => stageRollRefusal(at(stages, ANA, { now }), 'a'),
      (now) => declineRefusal(at(oneRoll, ANA, { now })),
    ];
    for (const roll of rolls) {
      assert.equal(roll(499), null);
      assert.equal(roll(500), 'check-expired');
    }
  });

  it('reads a check with an expiry as expired when world time is not known', () => {
    const expiring = openCheck({ expiresAt: 500 });
    for (const now of [undefined, null, NaN, '499']) {
      assert.equal(helpRefusal(at(expiring, ANA, { now })), 'check-expired', String(now));
    }
    assert.equal(helpRefusal(at(openCheck(), ANA, { now: undefined })), null);
  });

  it('answers a filled key before the check closes to others', () => {
    const rolled = openCheck({ settings: groupSettings({ help: { min: 0, max: 3 } }) });
    const done = { ...rolled, contributions: [contribution('final', STARTER)] };
    assert.equal(finalRollRefusal(at(done, STARTER, { now: 10_000 })), 'already-contributed');
  });
});

describe('the refusal list', () => {
  const oneRoll = (overrides = {}, help = { min: 1, max: 1 }) =>
    openCheck({ settings: groupSettings({ help }), ...overrides });
  const refused = { sameCharacter: 'refused' };
  const openStaged = (settings, rest = {}) =>
    openRefusal({
      settings: stagedSettings(['a', 'b', 'c'], settings),
      starterUuid: STARTER,
      eligible: [ANA, BEN],
      ...rest,
    });
  const openOne = (asked, rest = {}) =>
    openRefusal({
      settings: groupSettings({ help: { min: 1, max: 1 } }),
      starterUuid: STARTER,
      eligible: ELIGIBLE,
      asked,
      ...rest,
    });
  const twoByAna = [stageRoll(ANA, 'a'), stageRoll(ANA, 'b')];
  /** One case per code a rule can answer, each the rule's own answer. */
  const CASES = [
    ['check-damaged', () => helpRefusal(at(openCheck({ version: 2 }), ANA))],
    ['check-closed', () => helpRefusal(at(oneRoll(closedAs('expired')), ANA))],
    [
      'check-complete',
      () => helpRefusal(at(oneRoll({ contributions: [contribution('final', STARTER)] }), BEN)),
    ],
    ['check-expired', () => helpRefusal(at(oneRoll({ expiresAt: 1 }), ANA))],
    [
      'already-contributed',
      () => helpRefusal(at(oneRoll({ contributions: [contribution('help', ANA)] }), ANA)),
    ],
    [
      'slot-taken',
      () => finalRollRefusal(at(oneRoll({ contributions: [contribution('final', STARTER)] }), ANA)),
    ],
    ['not-eligible', () => helpRefusal(at(oneRoll(), ANA, { eligible: [] }))],
    ['not-asked', () => helpRefusal(at(oneRoll(), CAL))],
    ['helper-declined', () => helpRefusal(at(oneRoll({ declined: [ANA] }), ANA))],
    ['already-declined', () => declineRefusal(at(oneRoll({ declined: [ANA] }), ANA))],
    [
      'help-full',
      () => helpRefusal(at(oneRoll({ contributions: [contribution('help', ANA)] }), BEN)),
    ],
    ['helpers-needed', () => finalRollRefusal(at(oneRoll(), STARTER))],
    ['staged-no-help', () => helpRefusal(at(staged(['a', 'b']), ANA))],
    ['staged-no-final', () => finalRollRefusal(at(staged(['a', 'b']), STARTER))],
    ['one-roll-no-stages', () => stageRollRefusal(at(oneRoll(), ANA), 'a')],
    ['stage-unknown', () => stageRollRefusal(at(staged(['a', 'b']), ANA), 'z')],
    [
      'stage-assigned',
      () => stageRollRefusal(at(staged(['a', 'b'], { assignments: { a: ANA } }), BEN), 'a'),
    ],
    ['not-starter', () => finalRollRefusal(at(oneRoll({}, { min: 0, max: 1 }), ANA))],
    ['starter-cannot-help', () => helpRefusal(at(oneRoll(), STARTER))],
    ['starter-cannot-decline', () => declineRefusal(at(oneRoll(), STARTER))],
    [
      'starter-only',
      () => stageRollRefusal(at(staged(['a', 'b'], { starterOnly: true }), ANA), 'a'),
    ],
    ['starter-only-one-roll', () => openOne([ANA], { starterOnly: true })],
    ['starter-only-required', () => openStaged({ level: 'required' }, { starterOnly: true })],
    ['same-character-refused', () => openStaged(refused, { assignments: { a: ANA, b: ANA } })],
    [
      'last-stage-same-character',
      () =>
        stageRollRefusal(
          at(staged(['a', 'b', 'c'], { contributions: twoByAna }, { level: 'required' }), ANA),
          'c'
        ),
    ],
    [
      'one-character-every-stage',
      () => openStaged({}, { assignments: { a: ANA, b: ANA, c: ANA } }),
    ],
    ['too-few-asked', () => openOne([])],
    ['too-many-asked', () => openOne([ANA, BEN])],
    ['too-few-characters', () => openStaged({}, { eligible: [] })],
  ];

  it('holds every code a rule can answer, and no other', () => {
    for (const [code, answer] of CASES) assert.equal(answer(), code, code);
    assert.equal(GROUP_RULE_REFUSALS.length, CASES.length);
    assert.deepEqual(new Set(GROUP_RULE_REFUSALS), new Set(CASES.map(([code]) => code)));
  });
});

describe('rolling a stage', () => {
  it('lets any eligible character or the starter roll a stage assigned to any', () => {
    const check = staged(['a', 'b']);
    assert.equal(stageRollRefusal(at(check, ANA), 'a'), null);
    assert.equal(stageRollRefusal(at(check, STARTER), 'a'), null);
    assert.equal(stageRollRefusal(at(check, 'Actor.stranger'), 'a'), 'not-eligible');
  });

  it('lets only the assigned character roll a named stage', () => {
    const check = staged(['a', 'b'], { assignments: { a: ANA } });
    assert.equal(stageRollRefusal(at(check, BEN), 'a'), 'stage-assigned');
    assert.equal(stageRollRefusal(at(check, ANA), 'a'), null);
  });

  it('reads an assignment naming a character no longer eligible as any', () => {
    const check = staged(['a', 'b'], { assignments: { a: ANA, b: STARTER } });
    const input = { check, starterUuid: STARTER, eligible: [BEN] };
    assert.equal(stageAssignment({ ...input, stageId: 'a' }), ANY_CHARACTER);
    assert.equal(stageAssignment({ ...input, stageId: 'b' }), STARTER);
    assert.equal(stageRollRefusal(at(check, BEN, { eligible: [BEN] }), 'a'), null);
  });

  it('answers a stage filled by the roller, by another, and an unknown stage', () => {
    const check = staged(['a', 'b'], { contributions: [stageRoll(ANA, 'a')] });
    assert.equal(stageRollRefusal(at(check, ANA), 'a'), 'already-contributed');
    assert.equal(stageRollRefusal(at(check, BEN), 'a'), 'slot-taken');
    assert.equal(stageRollRefusal(at(check, BEN), 'zzz'), 'stage-unknown');
  });

  it('refuses the starter a stage assigned to someone else', () => {
    const check = staged(['a', 'b'], { assignments: { a: ANA } });
    assert.equal(stageRollRefusal(at(check, STARTER), 'a'), 'stage-assigned');
  });

  it('keeps a starterOnly check to the starter', () => {
    const check = staged(['a', 'b'], { starterOnly: true });
    assert.equal(stageRollRefusal(at(check, ANA), 'a'), 'starter-only');
    assert.equal(stageRollRefusal(at(check, STARTER), 'a'), null);
  });

  it('under sameCharacter refused, refuses a second stage by one character', () => {
    const check = staged(
      ['a', 'b', 'c'],
      { contributions: [stageRoll(ANA, 'a')] },
      {
        sameCharacter: 'refused',
      }
    );
    assert.equal(stageRollRefusal(at(check, ANA), 'b'), 'same-character-refused');
    assert.equal(stageRollRefusal(at(check, BEN), 'b'), null);
  });

  it('under required, refuses the last stage to a character who rolled every other', () => {
    const rolled = [stageRoll(ANA, 'a'), stageRoll(ANA, 'b')];
    const check = staged(['a', 'b', 'c'], { contributions: rolled }, { level: 'required' });
    assert.equal(stageRollRefusal(at(check, ANA), 'c'), 'last-stage-same-character');
    assert.equal(stageRollRefusal(at(check, BEN), 'c'), null);
    const optional = staged(['a', 'b', 'c'], { contributions: rolled });
    assert.equal(stageRollRefusal(at(optional, ANA), 'c'), null);
  });

  it('is refused on a one-roll check', () => {
    assert.equal(stageRollRefusal(at(openCheck(), ANA), 'a'), 'one-roll-no-stages');
  });
});

describe('declining', () => {
  it('lets an asked character decline once, before taking part', () => {
    assert.equal(declineRefusal(at(openCheck(), ANA)), null);
    assert.equal(declineRefusal(at(openCheck({ declined: [ANA] }), ANA)), 'already-declined');
    const helped = openCheck({ contributions: [contribution('help', ANA)] });
    assert.equal(declineRefusal(at(helped, ANA)), 'already-contributed');
  });

  it('on a one-roll check, only an asked character declines', () => {
    assert.equal(declineRefusal(at(openCheck(), CAL)), 'not-asked');
    assert.equal(declineRefusal(at(staged(['a', 'b']), CAL)), null);
  });

  it('is never refused for leaving too few helpers; the check then waits for the starter to cancel', () => {
    const check = openCheck({
      settings: groupSettings({ help: { min: 2, max: 2 } }),
      declined: [ANA],
    });
    assert.equal(declineRefusal(at(check, BEN)), null);
    const bothDeclined = openCheck({ ...check, declined: [ANA, BEN] });
    assert.equal(finalRollRefusal(at(bothDeclined, STARTER)), 'helpers-needed');
    assert.equal(helpRefusal(at(bothDeclined, ANA)), 'helper-declined');
    assert.equal(isCheckComplete(bothDeclined), false);
  });

  it('refuses the starter and a character no longer eligible', () => {
    assert.equal(declineRefusal(at(openCheck(), STARTER)), 'starter-cannot-decline');
    assert.equal(declineRefusal(at(openCheck(), ANA, { eligible: [BEN] })), 'not-eligible');
  });
});

describe('completion', () => {
  it('a one-roll check is complete once its final roll is recorded', () => {
    assert.equal(isCheckComplete(openCheck({ contributions: [contribution('help', ANA)] })), false);
    assert.equal(
      isCheckComplete(openCheck({ contributions: [contribution('final', STARTER)] })),
      true
    );
  });

  it('a staged check is complete once every stage is recorded', () => {
    const one = staged(['a', 'b'], { contributions: [stageRoll(ANA, 'a')] });
    assert.equal(isCheckComplete(one), false);
    const both = staged(['a', 'b'], { contributions: [stageRoll(ANA, 'a'), stageRoll(BEN, 'b')] });
    assert.equal(isCheckComplete(both), true);
    assert.equal(stageRollRefusal(at(both, CAL), 'a'), 'slot-taken');
  });
});

describe('a party that shrinks after a staged check opens', () => {
  it('leaves the check waiting for the starter to cancel, as a decline does', () => {
    const check = staged(
      ['a', 'b'],
      { contributions: [stageRoll(STARTER, 'a')] },
      { level: 'required' }
    );
    assert.equal(
      stageRollRefusal(at(check, STARTER, { eligible: [] }), 'b'),
      'last-stage-same-character'
    );
    assert.equal(stageRollRefusal(at(check, ANA, { eligible: [] }), 'b'), 'not-eligible');
    assert.equal(isCheckComplete(check), false);
  });
});

describe('forced disadvantage', () => {
  const disadvantage = { sameCharacter: 'disadvantage' };

  it('applies to a character who has already rolled in the check', () => {
    const check = staged(['a', 'b'], { contributions: [stageRoll(ANA, 'a')] }, disadvantage);
    assert.equal(forcesGroupDisadvantage(check, ANA), true);
    assert.equal(forcesGroupDisadvantage(check, BEN), false);
  });

  it('applies to every stage of a starterOnly check', () => {
    const check = staged(['a', 'b'], { starterOnly: true }, disadvantage);
    assert.equal(forcesGroupDisadvantage(check, STARTER), true);
  });

  it('never applies under allowed or refused, or on a one-roll check', () => {
    const rolled = { contributions: [stageRoll(ANA, 'a')], starterOnly: true };
    for (const sameCharacter of ['allowed', 'refused']) {
      assert.equal(
        forcesGroupDisadvantage(staged(['a', 'b'], rolled, { sameCharacter }), ANA),
        false
      );
    }
    const oneRoll = openCheck({ settings: groupSettings(disadvantage) });
    assert.equal(forcesGroupDisadvantage(oneRoll, STARTER), false);
  });
});
