import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runStageAnchor } from '../../src/ui/presenters/runStageAnchor.js';

const steps = (...statuses) => statuses.map((status) => ({ status }));

describe('runStageAnchor', () => {
  it('prefers a numeric stepIndex over step statuses', () => {
    assert.equal(runStageAnchor({ stepIndex: 0, steps: steps('succeeded', 'pending') }), 0);
    assert.equal(runStageAnchor({ stepIndex: '1', steps: steps('failed', 'pending') }), 1);
    assert.equal(runStageAnchor({ stepIndex: -1, steps: steps('failed', 'failed') }), 0);
  });

  it('anchors a cleared index on the last executed step', () => {
    assert.equal(runStageAnchor({ stepIndex: null, steps: steps('failed', 'pending') }), 0);
    assert.equal(runStageAnchor({ stepIndex: null, steps: steps('succeeded', 'succeeded') }), 1);
    assert.equal(
      runStageAnchor({ stepIndex: null, steps: steps('succeeded', 'failed', 'pending') }),
      1
    );
  });

  it('counts done as executed', () => {
    assert.equal(runStageAnchor({ steps: steps('done', 'pending') }), 0);
  });

  it('treats an absent and a null stepIndex alike', () => {
    const run = { steps: steps('succeeded', 'failed', 'pending') };
    assert.equal(runStageAnchor(run), runStageAnchor({ ...run, stepIndex: null }));
  });

  it('falls through for a non-integer or non-numeric stepIndex', () => {
    assert.equal(runStageAnchor({ stepIndex: 1.5, steps: steps('failed', 'pending') }), 0);
    assert.equal(runStageAnchor({ stepIndex: 'abc', steps: steps('succeeded', 'failed') }), 1);
  });

  it('treats a blank or boolean stepIndex as absent', () => {
    const run = { steps: steps('succeeded', 'failed', 'pending') };
    for (const stepIndex of ['', '  ', true, false])
      assert.equal(runStageAnchor({ ...run, stepIndex }), 1);
  });

  it('is 0 when steps is not an array', () => {
    assert.equal(runStageAnchor({ stepIndex: null, steps: 'nope' }), 0);
  });

  it('falls back to the last stage when nothing executed', () => {
    assert.equal(runStageAnchor({ stepIndex: null, steps: steps('pending', 'pending') }), 1);
  });

  it('is 0 for empty or missing steps', () => {
    assert.equal(runStageAnchor({ stepIndex: null, steps: [] }), 0);
    assert.equal(runStageAnchor({ stepIndex: null }), 0);
  });
});
