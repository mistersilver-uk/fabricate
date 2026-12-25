/** Valid v1 companion effect evidence for record fixtures, keyed by the effect phase it derives. */

export const TARGET = Object.freeze({ actorUuid: 'Actor.hero', itemUuid: null });
export const INTENT = Object.freeze({ mode: 'create', targetItemUuid: null, stackBefore: 0 });
export const RECEIPT = Object.freeze({ itemUuid: 'Actor.hero.Item.iron', placed: 1, stacked: false });
export const FAILURE = Object.freeze({ detail: 'create returned no document' });
export const THREW = Object.freeze({ reason: 'macroThrew', detail: 'macro failed' });

const SUBWRITE_FIELDS = {
  pending: { intent: null, receipt: null, failure: null },
  applying: { intent: INTENT, receipt: null, failure: null },
  applied: { intent: INTENT, receipt: RECEIPT, failure: null },
  knownFailure: { intent: INTENT, receipt: null, failure: FAILURE },
  uncertain: { intent: INTENT, receipt: null, failure: FAILURE },
};

/** One subwrite in `phase`, with every key present. */
export function subwrite(phase, subwriteId = 'r0.a0', overrides = {}) {
  return structuredClone({
    subwriteId,
    target: TARGET,
    phase,
    ...SUBWRITE_FIELDS[phase],
    replays: [],
    ...overrides,
  });
}

/** Evidence over the given subwrite phases, as `{ evidenceVersion: 1, ... }`. */
export function evidenceOf(phases, replayClass = 'structuredMarker') {
  return {
    evidenceVersion: 1,
    replayClass,
    failure: null,
    subwrites: phases.map((phase, index) => subwrite(phase, `r0.a${index}`)),
  };
}

const PHASE_SUBWRITES = {
  applying: ['applying'],
  applied: ['applied'],
  knownFailure: ['knownFailure'],
  reviewRequired: ['uncertain'],
};

/** The smallest valid evidence for an effect `phase`, or `null` where the phase carries none. */
export function effectEvidence(phase) {
  const phases = PHASE_SUBWRITES[phase];
  return phases ? evidenceOf(phases) : null;
}

/** Macro credit evidence whose first subwrite threw and is due a replay; the rest take `phases`. */
export function replayDueEvidence(phases = []) {
  const evidence = evidenceOf(['uncertain', ...phases], 'opaqueMacro');
  evidence.subwrites[0].failure = structuredClone(THREW);
  return evidence;
}

/** The audit entry of one waive of `effectIds`, written at `revision`. */
export function waiveEntry(effectIds, revision, commandId = 'Waive00000000001') {
  return {
    commandId,
    requestId: `waive-${revision}`,
    command: 'waive',
    userId: 'gm-1',
    at: 1,
    revision,
    effectIds,
    subwriteId: null,
    attested: null,
    reason: null,
    discarded: null,
  };
}
