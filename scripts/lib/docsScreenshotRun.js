/** The decisions a documentation screenshot run makes, apart from the run that carries them out. */

/** Stable identities for the refusals a run makes, so a caller need not match message text. */
export const DOCS_SCREENSHOT_RUN_CODES = Object.freeze({
  MANIFEST_HEAD_MISSING: 'MANIFEST_HEAD_MISSING',
  MANIFEST_ABSENT: 'MANIFEST_ABSENT',
  MANIFEST_UNMOVED: 'MANIFEST_UNMOVED',
  FRAME_FAILED: 'FRAME_FAILED',
  FRAME_UNRENDERED: 'FRAME_UNRENDERED',
  FRAME_LEFTOVER: 'FRAME_LEFTOVER',
  FRAME_MISSING_FROM_DISK: 'FRAME_MISSING_FROM_DISK',
  IMAGE_TOOL_NOT_ON_PATH: 'IMAGE_TOOL_NOT_ON_PATH',
});

/** Whether this run's manifest can be trusted, as a code; null when it can. */
export function staleManifestVerdict(before, after) {
  if (after === undefined) return { code: DOCS_SCREENSHOT_RUN_CODES.MANIFEST_ABSENT };
  if (before !== undefined && after <= before) {
    return { code: DOCS_SCREENSHOT_RUN_CODES.MANIFEST_UNMOVED };
  }
  return null;
}

/** Why this run's manifest cannot be trusted to describe this run, if it cannot. */
export function staleManifestReason(outputDirectory, before, after) {
  const verdict = staleManifestVerdict(before, after);
  if (verdict === null) return null;
  if (verdict.code === DOCS_SCREENSHOT_RUN_CODES.MANIFEST_ABSENT) {
    return (
      `the renderer wrote no manifest to ${outputDirectory}, so nothing this run produced can be` +
      ' identified. Nothing was written.'
    );
  }
  return (
    `the manifest in ${outputDirectory} was not rewritten by this run, so the renderer failed` +
    ' before it produced anything and what is on disk belongs to an earlier run. Publishing that' +
    " would ship an earlier run's pictures as this commit's documentation. Scroll up for what" +
    ' the renderer reported. Nothing was written.'
  );
}

/** The sentence a refusal is printed as. */
function renderRefusal({ id, code, head }) {
  const saying = {
    [DOCS_SCREENSHOT_RUN_CODES.FRAME_FAILED]: 'the renderer reported a failure for it',
    [DOCS_SCREENSHOT_RUN_CODES.FRAME_UNRENDERED]: 'this run rendered no frame for it',
    [DOCS_SCREENSHOT_RUN_CODES.FRAME_LEFTOVER]: `its frame is left over from ${head}, not this run`,
    [DOCS_SCREENSHOT_RUN_CODES.FRAME_MISSING_FROM_DISK]:
      'the manifest lists it but its frame is not on disk',
  }[code];
  return `${id}: ${saying}`;
}

/** Split the mapped cases into the frames this run produced and the ones it did not. */
export function consumableFrames(manifest, caseIds, locateRenderedFrame) {
  if (!manifest.head) {
    throw Object.assign(
      new Error(
        'the renderer could not record the commit each frame was rendered at, so a frame left over' +
          ' from an earlier run cannot be told from one this run produced. Nothing was written.'
      ),
      { code: DOCS_SCREENSHOT_RUN_CODES.MANIFEST_HEAD_MISSING }
    );
  }

  const rendered = new Map((manifest.frames ?? []).map((frame) => [frame.id, frame]));
  const failed = new Set((manifest.failures ?? []).map((failure) => failure.id));
  const usable = new Map();
  const detailed = [];

  for (const caseId of caseIds) {
    const frame = rendered.get(caseId);
    if (failed.has(caseId)) {
      detailed.push({ id: caseId, code: DOCS_SCREENSHOT_RUN_CODES.FRAME_FAILED });
      continue;
    }
    if (!frame) {
      detailed.push({ id: caseId, code: DOCS_SCREENSHOT_RUN_CODES.FRAME_UNRENDERED });
      continue;
    }
    if (frame.head !== manifest.head) {
      detailed.push({
        id: caseId,
        code: DOCS_SCREENSHOT_RUN_CODES.FRAME_LEFTOVER,
        head: frame.head,
      });
      continue;
    }
    const source = locateRenderedFrame(caseId);
    if (source) usable.set(caseId, source);
    else detailed.push({ id: caseId, code: DOCS_SCREENSHOT_RUN_CODES.FRAME_MISSING_FROM_DISK });
  }

  return {
    usable,
    refusals: detailed.map(({ id, code }) => ({ id, code })),
    refused: detailed.map(renderRefusal),
  };
}

/** Which tools are absent from PATH, as a code and their names; null when none is. */
export function missingImageToolVerdict(tools) {
  const missing = tools.filter(([, path]) => !path).map(([name]) => name);
  if (missing.length === 0) return null;
  return { code: DOCS_SCREENSHOT_RUN_CODES.IMAGE_TOOL_NOT_ON_PATH, tools: missing };
}

/** Why the run cannot compare a frame at all, if it cannot. */
export function missingImageToolReason(tools) {
  const verdict = missingImageToolVerdict(tools);
  if (verdict === null) return null;
  const missing = verdict.tools;
  return (
    `${missing.join(' and ')} ${missing.length === 1 ? 'is' : 'are'} not on PATH, so a` +
    ' documentation frame can neither be encoded nor compared against the committed one.' +
    ' Install libwebp (winget install Google.Libwebp, brew install webp, or apt install webp)' +
    ' and try again. Nothing was written.'
  );
}

/** What a `generate` run may write, given what it managed to produce. */
export function publicationPlan(verdicts, refused) {
  const complete = refused.length === 0;
  return {
    rewrite: verdicts.filter((verdict) => verdict.state !== 'unchanged'),
    untouched: verdicts.filter((verdict) => verdict.state === 'unchanged').length,
    stampProvenance: complete,
    refusedCount: refused.length,
    provenanceNote: complete
      ? null
      : `the recorded provenance is left alone: ${refused.length} case(s) were not produced by` +
        ' this run, so this toolchain has not rendered the whole set and cannot be recorded as' +
        ' having produced it',
    exitCode: complete ? 0 : 1,
  };
}
