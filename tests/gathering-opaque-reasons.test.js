/**
 * Every gathering blocked-reason code a producer can emit, read from the producers' ASTs, against
 * what an opaque row keeps: a code this table does not keep collapses, so a new one does too.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  OPAQUE_KEPT_REASON_CODES,
  opaqueReasons,
  opaqueRunEvidence,
  projectOpaqueTask,
} from '../src/ui/presenters/gatheringTaskProjection.js';

import { byCodePoint } from './helpers/codePointOrder.js';
import { calledName, literalStrings, walkNodes } from './helpers/moduleAst.js';
import { moduleAstOf, sourceAstEntriesUnder } from './helpers/parsedSource.js';

const CODE = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/;
const GENERIC = Object.freeze({ code: 'BLIND_NO_CANDIDATE', data: null });

const KEPT = [
  'GAME_PAUSED',
  'SCENE_TOKEN_BLOCKED',
  'LOCATION_BLOCKED',
  'NO_CURRENT_REALM',
  'ENVIRONMENT_DISABLED',
  'SYSTEM_DISABLED',
  'GATHERING_NOT_UPGRADED',
  'GATHERING_CHECK_OFF',
  'DUPLICATE_ACTIVE_RUN',
  'NO_SELECTABLE_ACTORS',
  'ACTOR_NOT_SELECTABLE',
  'INVALID_REMEMBERED_ACTOR',
  'NO_VISIBLE_TARGETED_TASKS',
  'BLIND_SOLE_TASK_HIDDEN',
  'BLIND_NO_CANDIDATE',
];
const OWN_NODE = ['NODE_DEPLETED', 'NODE_EXHAUSTED'];

/** The code literals of every `_blockedReason(` call, of each `BLOCKED_REASON_KEYS` map, and of
 *  the location and resolution-mode modules, which return bare codes. */
function producedCodes() {
  const codes = new Set();
  for (const [, ast] of sourceAstEntriesUnder('src')) {
    for (const node of walkNodes(ast)) {
      if (calledName(node) === '_blockedReason' && node.arguments[0]) {
        for (const text of literalStrings(node.arguments[0])) codes.add(text);
      }
      if (node.type === 'VariableDeclarator' && node.id?.name === 'BLOCKED_REASON_KEYS') {
        for (const property of walkNodes(node.init)) {
          if (property.type === 'Property') codes.add(property.key.name ?? property.key.value);
        }
      }
    }
  }
  for (const path of [
    'src/systems/gatheringLocation.js',
    'src/systems/gatheringResolutionMode.js',
  ]) {
    for (const text of literalStrings(moduleAstOf(path).ast)) codes.add(text);
  }
  return [...codes].filter((code) => CODE.test(code)).sort(byCodePoint);
}

test('the table reads every producer, and the projection keeps exactly its kept codes', () => {
  const codes = producedCodes();
  for (const code of [
    ...KEPT,
    ...OWN_NODE,
    'TOOL_BLOCKED',
    'STAMINA_BLOCKED',
    'CONDITIONS_BLOCKED',
  ]) {
    assert.ok(codes.includes(code), `a producer emits ${code}`);
  }
  assert.deepEqual([...OPAQUE_KEPT_REASON_CODES].sort(byCodePoint), [...KEPT].sort(byCodePoint));
});

test('each produced code is kept on an opaque row or collapses to the generic answer', () => {
  for (const code of producedCodes()) {
    const reason = { code, data: null };
    const kept = KEPT.includes(code);
    const plain = opaqueReasons([reason], { generic: GENERIC });
    assert.deepEqual(plain, kept ? [reason] : [GENERIC], code);
    const ownNode = opaqueReasons([reason], { ownNode: true, generic: GENERIC });
    assert.deepEqual(ownNode, kept || OWN_NODE.includes(code) ? [reason] : [GENERIC], code);
  }
});

test('kept codes keep their order, once each, with no generic answer beside them', () => {
  const order = ['TOOL_BLOCKED', 'SCENE_TOKEN_BLOCKED', 'STAMINA_BLOCKED', 'GAME_PAUSED'];
  const reasons = [...order, 'SCENE_TOKEN_BLOCKED'].map((code) => ({ code, data: null }));
  const kept = opaqueReasons(reasons, { generic: GENERIC }).map((reason) => reason.code);
  assert.deepEqual(kept, ['SCENE_TOKEN_BLOCKED', 'GAME_PAUSED']);
  assert.deepEqual(opaqueReasons([], { generic: GENERIC }), []);
});

test("a code no producer emits collapses, whether or not the pool is the place's own node", () => {
  const reason = { code: 'SYNTHETIC_FUTURE_CODE', data: { secret: true } };
  assert.ok(!producedCodes().includes(reason.code), 'no producer emits it');
  for (const ownNode of [false, true]) {
    assert.deepEqual(
      opaqueReasons([reason], { ownNode, generic: GENERIC }),
      [GENERIC],
      String(ownNode)
    );
  }
});

test("the place's own node reaches an opaque row as a depleted flag, never its counts", () => {
  const row = projectOpaqueTask({
    label: 'Gather',
    environment: { risk: 'unsafe' },
    rich: { nodes: { enabled: true, depleted: true, current: 5, max: 9, nonRegenerating: true } },
    attemptable: false,
    blockedReasons: [{ code: 'NODE_DEPLETED', data: null }],
    generic: GENERIC,
  });
  assert.deepEqual(row.rich.nodes, { depleted: true, current: null, max: null });
  assert.deepEqual(
    row.blockedReasons.map((entry) => entry.code),
    ['NODE_DEPLETED']
  );
});

test("an opaque run's evidence keeps a node only as the place's own depletion", () => {
  const evidence = {
    nodes: { enabled: true, depleted: false, current: 4, max: 9, nonRegenerating: true },
    node: { available: true },
    risk: 'extreme',
    stamina: { cost: 3 },
    events: [{ matched: true }],
    characterModifierSnapshot: { rows: [{ rowId: null, contributions: [] }], events: [] },
  };
  const place = { environment: { risk: 'unsafe' } };
  assert.deepEqual(opaqueRunEvidence(evidence, { ...place, ownNode: true }), {
    nodes: { depleted: false },
    risk: 'unsafe',
    stamina: { cost: 3 },
    events: [],
  });
  assert.deepEqual(opaqueRunEvidence(evidence, place), {
    risk: 'unsafe',
    stamina: { cost: 3 },
    events: [],
  });
});
