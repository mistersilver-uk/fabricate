/** The refusals a documentation screenshot run makes, exercised. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DOCS_SCREENSHOT_RUN_CODES,
  consumableFrames,
  missingImageToolReason,
  publicationPlan,
  staleManifestReason,
} from '../scripts/lib/docsScreenshotRun.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Where the renderer's output goes, as the messages name it. */
const OUTPUT = 'ui-screenshot-artifact/apps';

/** A manifest shaped the way the renderer writes one. */
function manifest(head, frames, failures = []) {
  return { head, frames: frames.map((id) => ({ id, head })), failures };
}

/** A locator that finds every frame it is asked for. */
const everyFrameOnDisk = (caseId) => `/rendered/${caseId}.png`;

test('a manifest this run did not write is refused', () => {
  assert.equal(
    staleManifestReason(OUTPUT, 1000, 2000),
    null,
    'a manifest written after the renderer started is this run’s own and must be usable'
  );
  assert.equal(
    staleManifestReason(OUTPUT, undefined, 2000),
    null,
    'the first run on a clean checkout has no earlier manifest to be newer than'
  );

  // The renderer writes its manifest LAST, so a throw before its render loop — a squatted lab port,
  // no browser installed, a viewport assertion — leaves the previous run's manifest in place.
  const unmoved = staleManifestReason(OUTPUT, 2000, 2000);
  assert.ok(
    unmoved,
    'a manifest with the same modification time as before the render was accepted as this run’s' +
      ' own. A `check` would then verify forty-six committed frames against an earlier run’s' +
      ' manifest and report that they all match a fresh render, having rendered nothing.'
  );
  assert.ok(unmoved.includes(OUTPUT), 'the refusal names the output directory it distrusts');
  assert.ok(
    staleManifestReason(OUTPUT, 5000, 4000),
    'a manifest older than the one this run started with was accepted'
  );

  const absent = staleManifestReason(OUTPUT, 1000, undefined);
  assert.ok(absent, 'a missing manifest was accepted');
  assert.ok(absent.includes(OUTPUT));
  assert.notEqual(absent, unmoved, 'a missing manifest and an unmoved one are different refusals');
});

test('a frame this run did not produce is refused, four ways', () => {
  const head = 'aaaaaaa';
  const declared = ['kept', 'failed', 'unrendered', 'leftover', 'missing'];
  const rendered = {
    head,
    frames: [
      { id: 'kept', head },
      { id: 'failed', head },
      { id: 'leftover', head: 'bbbbbbb' },
      { id: 'missing', head },
    ],
    failures: [{ id: 'failed', error: 'timed out' }],
  };
  const { usable, refused } = consumableFrames(rendered, declared, (caseId) =>
    caseId === 'missing' ? null : `/rendered/${caseId}.png`
  );

  assert.deepEqual([...usable.keys()], ['kept']);
  assert.equal(usable.get('kept'), '/rendered/kept.png');
  const idOf = (line) => line.slice(0, line.indexOf(':'));
  const sayingOf = (line) => line.slice(line.indexOf(': ') + 2);
  assert.deepEqual(refused.map(idOf), ['failed', 'unrendered', 'leftover', 'missing']);
  assert.ok(refused[2].includes('bbbbbbb'), 'a leftover frame names the commit it was rendered at');
  assert.equal(new Set(refused.map(sayingOf)).size, 4, 'each refusal says a different thing');
});

test('a manifest that cannot say what it was rendered at is refused whole', () => {
  assert.throws(
    () => consumableFrames({ frames: [{ id: 'one' }] }, ['one'], everyFrameOnDisk),
    { code: DOCS_SCREENSHOT_RUN_CODES.MANIFEST_HEAD_MISSING },
    'without a head, a leftover frame and a fresh one are indistinguishable, so nothing in the' +
      ' manifest may be published'
  );
});

test('an absent libwebp tool is named rather than worked around', () => {
  assert.equal(
    missingImageToolReason([
      ['cwebp', '/usr/bin/cwebp'],
      ['dwebp', '/usr/bin/dwebp'],
    ]),
    null
  );
  const decoderOnly = missingImageToolReason([
    ['cwebp', '/usr/bin/cwebp'],
    ['dwebp', null],
  ]);
  assert.ok(
    decoderOnly.includes('dwebp') && !decoderOnly.includes('cwebp'),
    'the decoder is required even by a run that encodes nothing: without it the only available' +
      ' comparison is byte equality, which this renderer’s own jitter fails'
  );
  const both = missingImageToolReason([
    ['cwebp', null],
    ['dwebp', null],
  ]);
  assert.ok(both.includes('cwebp') && both.includes('dwebp'));
});

test('a partial run does not stamp its toolchain over the frames it never rendered', () => {
  const verdicts = [
    { entry: { case: 'one' }, state: 'changed' },
    { entry: { case: 'two' }, state: 'unchanged' },
    { entry: { case: 'three' }, state: 'absent' },
  ];

  const whole = publicationPlan(verdicts, []);
  assert.deepEqual(
    whole.rewrite.map((verdict) => verdict.entry.case),
    ['one', 'three'],
    'an unchanged frame must not be rewritten, and a frame with no committed image must be'
  );
  assert.equal(whole.untouched, 1);
  assert.equal(whole.stampProvenance, true);
  assert.equal(whole.provenanceNote, null);
  assert.equal(whole.exitCode, 0);

  const partial = publicationPlan(verdicts, ['four: the renderer reported a failure for it']);
  assert.equal(
    partial.stampProvenance,
    false,
    'a run that refused a case still stamped the provenance header, certifying every frame beside' +
      ' it — including the ones it never rendered — as the work of this toolchain. The drift' +
      ' report that exists to catch exactly that would then go quiet about them forever.'
  );
  assert.ok(partial.provenanceNote.includes('1'), 'the note counts the refused cases');
  assert.equal(partial.exitCode, 1);
  assert.deepEqual(
    partial.rewrite.map((verdict) => verdict.entry.case),
    ['one', 'three'],
    'the frames this run DID produce are still published; refusing them too would make one failed' +
      ' case block every other frame, which is churn rather than safety'
  );
});

test('the command shell still asks every one of these', () => {
  const shell = readFileSync(join(root, 'scripts/docs-screenshots.mjs'), 'utf8');
  for (const judgement of [
    'staleManifestReason',
    'consumableFrames',
    'missingImageToolReason',
    'publicationPlan',
  ]) {
    assert.ok(
      shell.includes(`${judgement}(`),
      `scripts/docs-screenshots.mjs no longer calls ${judgement}. The tests above would keep` +
        ' passing while the run itself stopped refusing anything, which is the arrangement this' +
        ' extraction was meant to end.'
    );
  }
});
