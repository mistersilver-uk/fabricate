import assert from 'node:assert/strict';
import test from 'node:test';

const {
  GATHERING_DROP_ISSUE_CODES: CODES,
  gatheringDropReferenceIssues,
  gatheringDropReferenceIssuesSync,
  renderGatheringDropIssue,
  assertGatheringConfigDropReferences,
  validateGatheringDropReferences,
  validateGatheringDropReferencesSync,
} = await import('../src/systems/GatheringDropReferenceValidator.js');

const system = { components: [{ id: 'iron' }] };
const row = (extra) => ({ id: 'r1', name: 'Reward', quantity: 1, dropRate: 50, ...extra });
const task = (dropRows) => ({ id: 't1', name: 'Mine', dropRows });
const resolveNothing = () => null;
const resolveItem = () => ({ documentName: 'Item' });
const resolveActor = () => ({ documentName: 'Actor' });
const where = { systemId: 'sys', task: 'Mine', row: 'Reward' };
const codesOf = (issues) => issues.map((issue) => issue.code);
const ironRow = (extra) => row({ componentId: 'iron', ...extra });

const cases = [
  {
    name: 'no enabled row',
    tasks: [task([row({ componentId: 'iron', enabled: false })])],
    options: { validateDisabledRows: false },
    expected: [{ code: CODES.TASK_NO_ENABLED_ROW, systemId: 'sys', task: 'Mine' }],
  },
  {
    name: 'quantity',
    tasks: [task([row({ componentId: 'iron', quantity: 0 })])],
    expected: [{ code: CODES.QUANTITY_NOT_POSITIVE, ...where }],
  },
  {
    name: 'drop rate',
    tasks: [task([row({ componentId: 'iron', dropRate: 101 })])],
    expected: [{ code: CODES.DROP_RATE_OUT_OF_RANGE, ...where }],
  },
  {
    name: 'unknown component',
    tasks: [task([row({ componentId: 'nope' })])],
    expected: [{ code: CODES.UNKNOWN_COMPONENT, ...where, componentId: 'nope' }],
  },
  {
    name: 'missing target',
    tasks: [task([row({})])],
    expected: [{ code: CODES.TARGET_MISSING, ...where }],
  },
  {
    name: 'unresolved uuid',
    tasks: [task([row({ itemUuid: 'Item.x' })])],
    resolveUuid: resolveNothing,
    expected: [{ code: CODES.ITEM_UUID_NOT_AN_ITEM, ...where, itemUuid: 'Item.x' }],
  },
  {
    name: 'non-Item uuid',
    tasks: [task([row({ itemUuid: 'Actor.x' })])],
    resolveUuid: resolveActor,
    expected: [{ code: CODES.ITEM_UUID_NOT_AN_ITEM, ...where, itemUuid: 'Actor.x' }],
  },
  {
    name: 'valid rows',
    tasks: [task([row({ componentId: 'iron' }), row({ itemUuid: 'Item.x' })])],
    resolveUuid: resolveItem,
    expected: [],
  },
];

for (const c of cases) {
  const options = {
    tasks: c.tasks,
    system,
    systemId: 'sys',
    resolveUuid: c.resolveUuid,
    ...c.options,
  };
  test(`issue records: ${c.name}`, async () => {
    assert.deepEqual(await gatheringDropReferenceIssues(options), c.expected);
    assert.deepEqual(gatheringDropReferenceIssuesSync(options), c.expected);
  });

  test(`string wrappers equal rendered records: ${c.name}`, async () => {
    const rendered = c.expected.map(renderGatheringDropIssue);
    assert.deepEqual(await validateGatheringDropReferences(options), rendered);
    assert.deepEqual(validateGatheringDropReferencesSync(options), rendered);
  });
}

test('codes table is frozen with distinct values', () => {
  assert.ok(Object.isFrozen(CODES));
  assert.equal(new Set(Object.values(CODES)).size, Object.keys(CODES).length);
});

test('sync variant skips uuid rows when no resolver is available', () => {
  const issues = gatheringDropReferenceIssuesSync({
    tasks: [task([row({ itemUuid: 'Item.x' })])],
    system,
    resolveUuid: () => undefined,
  });
  assert.deepEqual(issues, []);
});

test('records omit the system id when none is given', () => {
  const [issue] = gatheringDropReferenceIssuesSync({ tasks: [task([row({})])], system });
  assert.equal(issue.systemId, '');
});

async function asyncAndSyncCodes(options) {
  const asyncCodes = codesOf(await gatheringDropReferenceIssues(options));
  assert.deepEqual(codesOf(gatheringDropReferenceIssuesSync(options)), asyncCodes);
  return asyncCodes;
}

const dropRateCases = [
  { dropRate: 0, codes: [] },
  { dropRate: 100, codes: [] },
  { dropRate: -1, codes: [CODES.DROP_RATE_OUT_OF_RANGE] },
  { dropRate: 101, codes: [CODES.DROP_RATE_OUT_OF_RANGE] },
  { dropRate: 50.5, codes: [CODES.DROP_RATE_OUT_OF_RANGE] },
];

for (const { dropRate, codes } of dropRateCases) {
  test(`drop rate ${dropRate} yields codes ${JSON.stringify(codes)}`, async () => {
    const options = { tasks: [task([ironRow({ dropRate })])], system };
    assert.deepEqual(await asyncAndSyncCodes(options), codes);
  });
}

for (const quantity of [0, 0.5]) {
  const expected = quantity > 0 ? [] : [CODES.QUANTITY_NOT_POSITIVE];
  test(`quantity ${quantity} yields codes ${JSON.stringify(expected)}`, async () => {
    const options = { tasks: [task([ironRow({ quantity })])], system };
    assert.deepEqual(await asyncAndSyncCodes(options), expected);
  });
}

const disabledTask = task([
  row({ componentId: 'iron' }),
  row({ id: 'r2', name: 'Disabled', componentId: 'nope', quantity: 0, enabled: false }),
]);
const disabledIssues = [
  { code: CODES.QUANTITY_NOT_POSITIVE, systemId: 'sys', task: 'Mine', row: 'Disabled' },
  {
    code: CODES.UNKNOWN_COMPONENT,
    systemId: 'sys',
    task: 'Mine',
    row: 'Disabled',
    componentId: 'nope',
  },
];

for (const [label, extra, expected] of [
  ['default', {}, disabledIssues],
  ['true', { validateDisabledRows: true }, disabledIssues],
  ['false', { validateDisabledRows: false }, []],
]) {
  test(`disabled row with bad data, validateDisabledRows ${label}`, async () => {
    const options = { tasks: [disabledTask], system, systemId: 'sys', ...extra };
    assert.deepEqual(await gatheringDropReferenceIssues(options), expected);
    assert.deepEqual(gatheringDropReferenceIssuesSync(options), expected);
  });
}

test('sync default resolver without fromUuidSync leaves item uuid rows unflagged', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'fromUuidSync');
  delete globalThis.fromUuidSync;
  try {
    const options = { tasks: [task([row({ itemUuid: 'Item.x' })])], system };
    assert.deepEqual(gatheringDropReferenceIssuesSync(options), []);
  } finally {
    if (previous) Object.defineProperty(globalThis, 'fromUuidSync', previous);
  }
});

test('a throwing async resolver rejects with its own error', async () => {
  const failure = new Error('resolver failed');
  const options = {
    tasks: [task([row({ itemUuid: 'Item.x' })])],
    resolveUuid: async () => {
      throw failure;
    },
  };
  await assert.rejects(gatheringDropReferenceIssues(options), (error) => error === failure);
});

test('a throwing sync resolver throws its own error', () => {
  const failure = new Error('resolver failed');
  const options = {
    tasks: [task([row({ itemUuid: 'Item.x' })])],
    resolveUuid: () => {
      throw failure;
    },
  };
  assert.throws(
    () => gatheringDropReferenceIssuesSync(options),
    (error) => error === failure
  );
});

test('assertGatheringConfigDropReferences keeps issues from each system in order', async () => {
  const gatheringConfig = {
    systems: {
      alpha: { tasks: [task([row({ componentId: 'nope-a' })])] },
      beta: { tasks: [task([row({ componentId: 'nope-b', quantity: 0 })])] },
    },
  };
  const expected = [
    {
      code: CODES.UNKNOWN_COMPONENT,
      systemId: 'alpha',
      task: 'Mine',
      row: 'Reward',
      componentId: 'nope-a',
    },
    { code: CODES.QUANTITY_NOT_POSITIVE, systemId: 'beta', task: 'Mine', row: 'Reward' },
    {
      code: CODES.UNKNOWN_COMPONENT,
      systemId: 'beta',
      task: 'Mine',
      row: 'Reward',
      componentId: 'nope-b',
    },
  ];
  await assert.rejects(
    assertGatheringConfigDropReferences({
      gatheringConfig,
      components: system.components,
      code: 'TEST_CODE',
    }),
    (error) => {
      assert.equal(error.code, 'TEST_CODE');
      assert.deepEqual(error.issues, expected);
      return true;
    }
  );
});
