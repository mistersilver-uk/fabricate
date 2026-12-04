/** The crafting recipe body's workpiece kicker and the Sessions row's check kind, branch by branch. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { workpieceKicker } from '../../src/ui/presenters/iterative/iterativeWorkpieceKicker.js';
import { sessionCheckKind } from '../../src/ui/presenters/iterative/sessionCheckKind.js';

const P = 'FABRICATE.App.Crafting.Iterative.';
const localize = (key, data) => (data === undefined ? key : `${key}${JSON.stringify(data)}`);
const kicker = (workpiece) => workpieceKicker(workpiece, localize);

describe('workpieceKicker', () => {
  it('is empty without a workpiece', () => {
    assert.equal(kicker(null), '');
    assert.equal(kicker(undefined), '');
  });

  it('says "In progress" alone for an unnamed single step', () => {
    assert.equal(kicker({ stepIndex: 0, stepCount: 1, stepName: '' }), `${P}InProgressBare`);
  });

  it('numbers an unnamed step of a multi-step recipe', () => {
    assert.equal(
      kicker({ stepIndex: 1, stepCount: 3, stepName: '' }),
      String.raw`${P}InProgress{"step":"${P}StepNumbered{\"index\":2}"}`
    );
  });

  it('numbers and names a named step of a multi-step recipe', () => {
    assert.equal(
      kicker({ stepIndex: 1, stepCount: 3, stepName: 'Draw out' }),
      String.raw`${P}InProgress{"step":"${P}StepNamed{\"index\":2,\"name\":\"Draw out\"}"}`
    );
  });

  it('gives a named single step its own name', () => {
    assert.equal(
      kicker({ stepIndex: 0, stepCount: 1, stepName: 'Quench' }),
      `${P}InProgress{"step":"Quench"}`
    );
  });
});

describe('sessionCheckKind', () => {
  it('reads private, none and checked', () => {
    assert.equal(sessionCheckKind({ private: true, outcome: 'success' }), 'private');
    assert.equal(sessionCheckKind({ private: false, outcome: null }), 'none');
    assert.equal(sessionCheckKind(undefined), 'none');
    assert.equal(sessionCheckKind({ outcome: 'failure' }), 'checked');
  });
});
