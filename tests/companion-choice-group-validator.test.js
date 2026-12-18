/** `validateChoiceGroup`: the leaf's problem codes and refusals, and the ungated facade member. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';

import {
  CHOICE_GROUP_VALIDATION_MESSAGE_KEYS,
  choiceGroupValidationResult,
  validateChoiceGroup,
} from '../src/systems/companionChoiceGroupContract.js';
import { COMPANION_OUTCOMES } from '../src/systems/companionContract.js';

import {
  assertContractResult,
  assertMessageIsFromTable,
} from './helpers/companionContractOutcomes.js';
import {
  FabricateFacadeUnderTest,
  installFacadeGame,
  makeFacadeActor,
} from './helpers/fabricateFacadeHarness.js';

/** Maximises a formula to its last number; `nope` cannot be rolled. */
class FakeRoll {
  total = null;

  constructor(formula) {
    if (formula === 'nope') throw new Error('unparseable');
    this.formula = formula;
  }
  evaluateSync() {
    this.total = Number(/-?\d+$/.exec(this.formula)?.[0] ?? 4);
    return this;
  }
}

const member = (extra = {}) => ({ kind: 'component', id: 'ore', quantity: 1, ...extra });
const ranged = (from, to, extra = {}) => member({ selectionRange: { from, to }, ...extra });

const validated = (problems) => ({
  success: true,
  problems,
  outcome: 'validated',
  message: CHOICE_GROUP_VALIDATION_MESSAGE_KEYS.validated,
});
const refused = (outcome) => ({
  success: false,
  problems: [],
  outcome,
  message: CHOICE_GROUP_VALIDATION_MESSAGE_KEYS[outcome],
});

/** Each group, with the problems it answers, as `[code, memberIndex]`. */
const CASES = [
  ['a clean any-one group', { members: [member(), member()] }, []],
  ['an unknown chooser', { chooser: 'dealt', members: [member()] }, [['unknownChooser', null]]],
  [
    'an unknown award strategy',
    { awardStrategy: 'all', members: [member()] },
    [['unknownAwardStrategy', null]],
  ],
  [
    'an up-to group with no count',
    { awardStrategy: 'upTo', members: [member()] },
    [['missing', null]],
  ],
  [
    'an up-to group with a count and a formula',
    { awardStrategy: 'upTo', awardCount: 2, awardCountFormula: '1d2', members: [member()] },
    [['both', null]],
  ],
  [
    'an up-to group with a fractional count',
    { awardStrategy: 'upTo', awardCount: 1.5, members: [member()] },
    [['notWhole', null]],
  ],
  [
    'a rolled group with an unranged member',
    { chooser: 'rolled', members: [ranged(1, 3), member()] },
    [['unranged', null]],
  ],
  [
    'a rolled group with a fraction, an inversion and an overlap',
    { chooser: 'rolled', members: [ranged(1.5, 2), ranged(6, 4), ranged(1, 3), ranged(3, 5)] },
    [
      ['fraction', 0],
      ['inverted', 1],
      ['overlap', 2],
      ['overlap', 3],
    ],
  ],
  ['an any-one group ignores ranges', { members: [ranged(6, 4), member()] }, []],
  [
    'rolled amounts that cannot roll or never award',
    {
      members: [
        member({ quantityFormula: 'nope' }),
        member({ quantityFormula: '0' }),
        member({ quantityFormula: '1d4' }),
      ],
    },
    [
      ['unrollable', 0],
      ['neverPositive', 1],
    ],
  ],
];

describe('validateChoiceGroup answers every problem by code', () => {
  for (const [label, group, expected] of CASES) {
    it(label, () => {
      const answer = validateChoiceGroup({ group }, FakeRoll);
      const problems = expected.map(([code, memberIndex]) => ({ code, memberIndex }));
      assertContractResult(answer, validated(problems));
      assert.ok(answer.problems.every(Object.isFrozen), 'each problem is frozen');
    });
  }

  it('checks no amount without a dice engine', () => {
    const group = { members: [member({ quantityFormula: 'nope' })] };
    assert.deepEqual(validateChoiceGroup({ group }, undefined).problems, []);
  });

  it('validates every result list of the base-shapes golden recipe as clean members', () => {
    const golden = JSON.parse(
      readFileSync(new URL('fixtures/choiceGroupBaseShapes.golden.json', import.meta.url), 'utf8')
    );
    const lists = JSON.parse(golden.recipe).steps.flatMap((step) =>
      step.resultGroups.map((group) => group.results)
    );
    assert.ok(lists.length > 0, 'the golden recipe holds result lists');
    for (const members of lists) {
      assertContractResult(validateChoiceGroup({ group: { members } }, FakeRoll), validated([]));
    }
  });
});

describe('a malformed request is refused as invalidGroup, never thrown', () => {
  const throwing = Object.defineProperty({}, 'group', {
    get() {
      throw new Error('hostile');
    },
  });
  const MALFORMED = [
    ['no request', undefined],
    ['a null request', null],
    ['a string request', 'group'],
    ['no group', {}],
    ['an array group', { group: [] }],
    ['a group without members', { group: {} }],
    ['members that are not an array', { group: { members: 'ore' } }],
    ['a member that is not an object', { group: { members: [member(), null] } }],
    ['the ingredient side', { side: 'ingredient', group: { members: [member()] } }],
    ['a group that throws when read', throwing],
  ];
  for (const [label, request] of MALFORMED) {
    it(label, (t) => {
      t.mock.method(console, 'error', () => {});
      assertContractResult(validateChoiceGroup(request, FakeRoll), refused('invalidGroup'));
    });
  }

  it('accepts the result side named outright', () => {
    const answer = validateChoiceGroup({ side: 'result', group: { members: [] } }, FakeRoll);
    assertContractResult(answer, validated([]));
  });

  it('degrades an undeclared outcome to the invalidGroup key', () => {
    const answer = choiceGroupValidationResult('someOutcomeFromALaterVersion');
    assert.equal(answer.success, false);
    assertMessageIsFromTable(answer, CHOICE_GROUP_VALIDATION_MESSAGE_KEYS);
  });
});

/** A real facade over one actor whose reads and writes are recorded. */
function standUp({ user, ready = true }) {
  const actor = makeFacadeActor('actor-1', { ownerUserIds: ['user-player'] });
  const touched = [];
  for (const write of ['update', 'setFlag', 'createEmbeddedDocuments', 'deleteEmbeddedDocuments']) {
    actor[write] = async () => {
      touched.push(write);
    };
  }
  const { game } = installFacadeGame({ user, actors: [actor] });
  const readActor = game.actors.get;
  game.actors.get = (id) => {
    touched.push('actors.get');
    return readActor(id);
  };
  const facade = new FabricateFacadeUnderTest({ ready });
  return { facade, touched };
}

describe('the facade member is ungated, and reads and writes nothing', () => {
  afterEach(() => {
    delete globalThis.Roll;
  });

  it('answers a player validated, never gmOnly, touching no actor or document', async () => {
    Object.defineProperty(globalThis, 'Roll', {
      value: FakeRoll,
      configurable: true,
      writable: true,
    });
    const { facade, touched } = standUp({ user: { id: 'user-player', isGM: false } });
    const group = { chooser: 'rolled', members: [ranged(1, 3), member({ quantityFormula: '0' })] };
    const answer = await facade.validateChoiceGroup({ group });
    assertContractResult(
      answer,
      validated([
        { code: 'unranged', memberIndex: null },
        { code: 'neverPositive', memberIndex: 1 },
      ])
    );
    assert.notEqual(answer.outcome, COMPANION_OUTCOMES.gmOnly);
    assert.deepEqual(touched, [], 'no actor read and no document write');
  });

  it('answers notReady before readiness, as a refusal and never a throw', async () => {
    const { facade } = standUp({ user: { id: 'user-gm', isGM: true }, ready: false });
    const answer = await facade.validateChoiceGroup({ group: { members: [] } });
    assertContractResult(answer, refused('notReady'));
  });

  it('refuses a malformed request through the facade too', async () => {
    const { facade } = standUp({ user: { id: 'user-gm', isGM: true } });
    assertContractResult(await facade.validateChoiceGroup(null), refused('invalidGroup'));
  });
});
