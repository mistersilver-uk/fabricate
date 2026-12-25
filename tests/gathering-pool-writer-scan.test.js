/**
 * Every `gatheringState` write goes through its queue. Any source file, `.svelte` script blocks
 * included, that names the flag key (as its constant, as an identifier or property key such as
 * `{ gatheringState }`, or inside a string or template) and also makes a write-capable call must
 * be on the pinned allowlist below, with a reason, so a new writer fails here named by file
 * whatever form its write takes. A key name assembled at run time is out of scope.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { byCodePoint } from './helpers/codePointOrder.js';
import { calledName, identifierNames, literalStrings, walkNodes } from './helpers/moduleAst.js';
import { sourceAstEntriesUnder } from './helpers/parsedSource.js';

const SOURCES = sourceAstEntriesUnder('src');
const STATE_WRITER = 'src/systems/gatheringPoolQueue.js';
const WRITE_CALLS = new Set([
  'set',
  'setSetting',
  '_setSetting',
  '_writeSetting',
  'setFlag',
  'unsetFlag',
  'update',
  'save',
]);

/** The files allowed to name the flag key beside a write-capable call, and why. */
const FLAG_KEY_WRITERS = Object.freeze({
  [STATE_WRITER]: 'the queued writer; its other write call is the queue map',
});

function callsIn(ast) {
  return [...walkNodes(ast)].filter((node) => node.type === 'CallExpression');
}

/** Files naming one of `identifiers`, or a string holding `text`, beside a write-capable call. */
function writersNaming(identifiers, text) {
  return SOURCES.filter(
    ([, ast]) =>
      (identifiers.some((name) => identifierNames(ast).has(name)) ||
        literalStrings(ast).some((literal) => literal.includes(text))) &&
      callsIn(ast).some((call) => WRITE_CALLS.has(calledName(call)))
  ).map(([file]) => file);
}

test('the corpus is the whole source tree, components included', () => {
  assert.ok(SOURCES.some(([file]) => file === STATE_WRITER));
  assert.ok(SOURCES.some(([file]) => file.endsWith('.svelte')));
});

test('only the allowlisted files name the gatheringState key beside a write', () => {
  assert.deepEqual(
    writersNaming(['STATE_FLAG_KEY', 'gatheringState'], 'gatheringState'),
    Object.keys(FLAG_KEY_WRITERS).toSorted(byCodePoint)
  );
});

test('the queued writer sends the turn patch, never a built-up state', () => {
  const [, ast] = SOURCES.find(([file]) => file === STATE_WRITER);
  const writes = callsIn(ast).filter((call) => calledName(call) === 'setFlag');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].arguments[2]?.property?.name, 'patch');
});
