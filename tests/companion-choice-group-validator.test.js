/** `validateChoiceGroup`: the leaf's problem codes and refusals, and the ungated facade member. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, it } from 'node:test';

import {
  CHOICE_GROUP_VALIDATION_MESSAGE_KEYS,
  choiceGroupValidationResult,
  validateChoiceGroup,
} from '../src/systems/companionChoiceGroupContract.js';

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

/** Each group, with the problems it answers, as `[code, memberIndex]`; `memberIndex` is 0-based. */
const CASES = [
  ['a clean any-one group', { members: [member(), member()] }, []],
  [
    'a clean rolled up-to group',
    {
      chooser: 'rolled',
      selectionFormula: '1d6',
      awardStrategy: 'upTo',
      awardCountFormula: '1d2',
      members: [ranged(1, 3), ranged(4, 6)],
    },
    [],
  ],
  ['one member', { members: [member()] }, [['tooFew', null]]],
  ['no members', { members: [] }, [['tooFew', null]]],
  [
    'an unknown chooser',
    { chooser: 'dealt', members: [member(), member()] },
    [['unknownChooser', null]],
  ],
  [
    'an unknown award strategy',
    { awardStrategy: 'all', members: [member(), member()] },
    [['unknownAwardStrategy', null]],
  ],
  [
    'an up-to group with no count',
    { awardStrategy: 'upTo', members: [member(), member()] },
    [['countMissing', null]],
  ],
  [
    'an up-to group with a count and a formula',
    {
      awardStrategy: 'upTo',
      awardCount: 2,
      awardCountFormula: '1d2',
      members: [member(), member()],
    },
    [['countAmbiguous', null]],
  ],
  [
    'an up-to group with a fractional count',
    { awardStrategy: 'upTo', awardCount: 1.5, members: [member(), member()] },
    [['countNotWhole', null]],
  ],
  [
    'an up-to group whose count formula cannot roll',
    { awardStrategy: 'upTo', awardCountFormula: 'nope', members: [member(), member()] },
    [['countFormulaUnrollable', null]],
  ],
  [
    'an up-to group whose count formula never rolls above 0',
    { awardStrategy: 'upTo', awardCountFormula: ' 0 ', members: [member(), member()] },
    [['countFormulaNeverPositive', null]],
  ],
  [
    'a rolled group with no selection formula',
    { chooser: 'rolled', selectionFormula: '  ', members: [ranged(1, 3), ranged(4, 6)] },
    [['selectionMissing', null]],
  ],
  [
    'a rolled group whose selection formula cannot roll',
    { chooser: 'rolled', selectionFormula: 'nope', members: [ranged(1, 3), ranged(4, 6)] },
    [['selectionUnrollable', null]],
  ],
  [
    'a rolled group whose selection formula never rolls above 0',
    { chooser: 'rolled', selectionFormula: '0', members: [ranged(1, 3), ranged(4, 6)] },
    [['selectionNeverPositive', null]],
  ],
  [
    'a rolled group with an unranged member',
    { chooser: 'rolled', selectionFormula: '1d6', members: [ranged(1, 3), member()] },
    [['unranged', null]],
  ],
  [
    'an unranged member beside an overlap, reported in more detail than the save',
    {
      chooser: 'rolled',
      selectionFormula: '1d6',
      members: [ranged(1, 3), ranged(2, 4), member()],
    },
    [
      ['unranged', null],
      ['overlap', 0],
      ['overlap', 1],
    ],
  ],
  [
    'a rolled group with a fraction, an inversion and an overlap',
    {
      chooser: 'rolled',
      selectionFormula: '1d6',
      members: [ranged(1.5, 2), ranged(6, 4), ranged(1, 3), ranged(3, 5)],
    },
    [
      ['fraction', 0],
      ['inverted', 1],
      ['overlap', 2],
      ['overlap', 3],
    ],
  ],
  [
    'a member with a range problem and an amount problem, range first',
    {
      chooser: 'rolled',
      selectionFormula: '1d6',
      members: [ranged(6, 4, { quantityFormula: '0' }), ranged(1, 3)],
    },
    [
      ['inverted', 0],
      ['amountNeverPositive', 0],
    ],
  ],
  [
    'several group codes, in the order the save reads them',
    { chooser: 'rolled', awardStrategy: 'upTo', members: [member()] },
    [
      ['tooFew', null],
      ['countMissing', null],
      ['selectionMissing', null],
      ['unranged', null],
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
        member({ quantityFormula: ' 0 ' }),
      ],
    },
    [
      ['amountUnrollable', 0],
      ['amountNeverPositive', 1],
      ['amountNeverPositive', 3],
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

  it('checks no formula without a dice engine', () => {
    const group = {
      chooser: 'rolled',
      selectionFormula: 'nope',
      awardStrategy: 'upTo',
      awardCountFormula: 'nope',
      members: [ranged(1, 3, { quantityFormula: 'nope' }), ranged(4, 6)],
    };
    assert.deepEqual(validateChoiceGroup({ group }, undefined).problems, []);
  });

  it("a group made of the golden recipe's result rows validates clean", () => {
    const golden = JSON.parse(
      readFileSync(new URL('fixtures/choiceGroupBaseShapes.golden.json', import.meta.url), 'utf8')
    );
    const rows = JSON.parse(golden.recipe).steps.flatMap((step) =>
      step.resultGroups.flatMap((group) => group.results)
    );
    assert.ok(rows.length >= 2, 'the golden recipe holds result rows');
    assertContractResult(
      validateChoiceGroup({ group: { members: rows } }, FakeRoll),
      validated([])
    );
  });
});

/** A request that is a class instance, not a plain object, around a sound group. */
class ClassRequest {
  group = { members: [member(), member()] };
}

describe('a malformed request is refused, never thrown', () => {
  const throwing = Object.defineProperty({}, 'group', {
    get() {
      throw new Error('hostile');
    },
  });
  const MALFORMED = [
    ['no request', undefined],
    ['a null request', null],
    ['a string request', 'group'],
    ['a class instance request', new Date()],
    ['a class instance request carrying a group', new ClassRequest()],
    ['no group', {}],
    ['an array group', { group: [] }],
    ['a map group', { group: new Map() }],
    ['a group without members', { group: {} }],
    ['members that are not an array', { group: { members: 'ore' } }],
    ['a member that is not an object', { group: { members: [member(), null] } }],
    ['a member that is a class instance', { group: { members: [member(), new Date()] } }],
    // eslint-disable-next-line no-sparse-arrays -- the hole is the case under test.
    ['members with a hole', { group: { members: [member(), , member()] } }],
    ['a null side', { side: null, group: { members: [member(), member()] } }],
    ['an unknown side', { side: 'consume', group: { members: [member(), member()] } }],
  ];
  for (const [label, request] of MALFORMED) {
    it(`${label} answers invalidGroup without logging`, (t) => {
      const logged = t.mock.method(console, 'error', () => {});
      assertContractResult(validateChoiceGroup(request, FakeRoll), refused('invalidGroup'));
      assert.equal(logged.mock.callCount(), 0, 'ordinary malformed input never reaches the catch');
    });
  }

  it('a group that throws when read answers invalidGroup and logs once', (t) => {
    const logged = t.mock.method(console, 'error', () => {});
    assertContractResult(validateChoiceGroup(throwing, FakeRoll), refused('invalidGroup'));
    assert.equal(logged.mock.callCount(), 1);
  });

  it('the ingredient side answers sideUnsupported without logging', (t) => {
    const logged = t.mock.method(console, 'error', () => {});
    const request = { side: 'ingredient', group: { members: [member(), member()] } };
    assertContractResult(validateChoiceGroup(request, FakeRoll), refused('sideUnsupported'));
    assert.equal(logged.mock.callCount(), 0);
  });

  it('accepts the result side named outright, and a null-prototype group', () => {
    const group = Object.assign(Object.create(null), { members: [member(), member()] });
    const answer = validateChoiceGroup({ side: 'result', group }, FakeRoll);
    assertContractResult(answer, validated([]));
  });

  it('degrades an undeclared outcome to the invalidGroup key', () => {
    const answer = choiceGroupValidationResult('someOutcomeFromALaterVersion');
    assert.equal(answer.success, false);
    assertMessageIsFromTable(answer, CHOICE_GROUP_VALIDATION_MESSAGE_KEYS);
  });
});

/** `value` with every nested object frozen. */
function deepFreeze(value) {
  for (const inner of Object.values(value)) {
    if (inner && typeof inner === 'object') deepFreeze(inner);
  }
  return Object.freeze(value);
}

const installRoll = () =>
  Object.defineProperty(globalThis, 'Roll', {
    value: FakeRoll,
    configurable: true,
    writable: true,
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
    installRoll();
    const { facade, touched } = standUp({ user: { id: 'user-player', isGM: false } });
    const group = {
      chooser: 'rolled',
      selectionFormula: '1d6',
      members: [ranged(1, 3), member({ quantityFormula: '0' })],
    };
    const answer = await facade.validateChoiceGroup({ group });
    assertContractResult(
      answer,
      validated([
        { code: 'unranged', memberIndex: null },
        { code: 'amountNeverPositive', memberIndex: 1 },
      ])
    );
    assert.deepEqual(touched, [], 'no actor read and no document write');
  });

  it('answers notReady before readiness, as a refusal and never a throw', async () => {
    const { facade } = standUp({ user: { id: 'user-gm', isGM: true }, ready: false });
    const answer = await facade.validateChoiceGroup({ group: { members: [] } });
    assertContractResult(answer, refused('notReady'));
  });

  it('gives a deep-frozen request the same answer, so it mutates nothing', async () => {
    installRoll();
    const { facade } = standUp({ user: { id: 'user-player', isGM: false } });
    const request = () => ({
      group: {
        chooser: 'rolled',
        selectionFormula: '1d6',
        members: [ranged(4, 6), ranged(1, 3, { quantityFormula: '0' }), ranged(2, 2)],
      },
    });
    const frozen = await facade.validateChoiceGroup(deepFreeze(request()));
    assert.deepEqual(frozen, await facade.validateChoiceGroup(request()));
    assert.equal(frozen.success, true);
  });

  it('refuses a malformed request through the facade too', async () => {
    const { facade } = standUp({ user: { id: 'user-gm', isGM: true } });
    assertContractResult(await facade.validateChoiceGroup(null), refused('invalidGroup'));
  });
});
