import assert from 'node:assert/strict';
import test from 'node:test';

const {
  GATHERING_DROP_ISSUE_CODES: CODES,
  gatheringDropReferenceIssues,
  gatheringDropReferenceIssuesSync,
  renderGatheringDropIssue,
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
