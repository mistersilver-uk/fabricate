/**
 * A gathering run's Journal yield, pure and host-free: a finished run's recorded yield, or a live
 * run's preview, one small builder per mode. The caller passes the readers that map results and
 * check models; a blind result yields nothing.
 */
import { plainObjectOrNull, stringOrNull } from '../../systems/gatheringEngineInternals.js';
import { gatheringHistoryEvidence } from '../../systems/gatheringHistoryEvidence.js';
import { runResolutionMode } from '../../systems/gatheringRunSnapshot.js';
import { isGatheringRunMode, resolvesWithoutRoll } from '../../systems/gatheringTaskModes.js';

import { taskCountNeed } from './journalCheckText.js';
import { d100PreviewEntries } from './runJournalD100Preview.js';

const isBlindResult = (run) => run?.checkResult?.blind === true;

/** The mode a finished run reads in: a d100 provider, then a recorded `outcome` key (routed), then
 * the recorded or snapshot mode; `null` for no gathering mode. */
export function recordedGatheringMode(run) {
  const result = plainObjectOrNull(run?.checkResult);
  const snapshot = plainObjectOrNull(run?.economyEvidence?.runtimeSnapshot);
  let mode = stringOrNull(run?.resolutionSnapshot?.mode) || runResolutionMode(snapshot);
  if (result?.provider === 'd100') mode = 'd100';
  else if (Object.hasOwn(result ?? {}, 'outcome')) mode = 'routed';
  return isGatheringRunMode(mode) ? mode : null;
}

const recordedCheck = ({ result, system, task, readers }) => ({
  check: readers.checkModel(result, taskCountNeed(system?.gatheringCraftingCheck?.routed, task)),
});

const RECORDED_MODE_FIELDS = new Map([
  [
    'd100',
    ({ run, evidence, readers }) => ({
      entries: readers.dropEntries(evidence.entries, run.craftingSystemId),
    }),
  ],
  ['routed', recordedCheck],
  ['progressive', recordedCheck],
]);

/**
 * Historical yield uses recorded fields and uniquely attributed receipts, never live odds. Only
 * explicit root evidence is shared; independent row rolls cannot create a global cut.
 */
export function gatheringHistoryYield({ run, system, readers }) {
  if (isBlindResult(run)) return null;
  const mode = recordedGatheringMode(run);
  if (!mode) return null;
  const result = plainObjectOrNull(run?.checkResult);
  const task = plainObjectOrNull(run?.economyEvidence?.runtimeSnapshot?.task);
  const evidence = gatheringHistoryEvidence({
    result: result ?? {},
    awards: run.createdResults,
    systemId: stringOrNull(run.craftingSystemId),
    components: readers.components(system),
  });
  return {
    source: 'recorded',
    mode,
    entries: [],
    roll: evidence.roll,
    rollModel: evidence.rollModel,
    unattributedAwardIndexes: evidence.unattributedAwardIndexes,
    check: null,
    tiers: [],
    ...RECORDED_MODE_FIELDS.get(mode)?.({ run, result, system, task, evidence, readers }),
  };
}

const LIVE_MODE_FIELDS = new Map([
  [
    'd100',
    ({ run, task, systemId, readers }) => ({
      entries: d100PreviewEntries({
        task,
        run,
        entryFor: (row, index, chance) => readers.rowEntry(row, systemId, index, chance),
      }),
    }),
  ],
  [
    'routed',
    ({ system, task, systemId, readers }) => ({
      tiers: readers.routedTiers(task, system, systemId),
      // A roll-under or character-value ladder states its own selection rule.
      ...readers.ladderRule(system?.gatheringCraftingCheck?.routed),
    }),
  ],
]);

const noRollFields = ({ task, systemId, readers }) => ({
  entries: readers.setEntries(task, systemId),
});

/** A live run's yield preview in the mode its snapshot or task names (`d100` when neither does);
 * `null` for a mode with no preview. */
export function gatheringLiveYield({ run, system, context, readers }) {
  if (isBlindResult(run) || !context?.task) return null;
  const mode = runResolutionMode(context.snapshot, context.task) || 'd100';
  const fields = resolvesWithoutRoll(mode) ? noRollFields : LIVE_MODE_FIELDS.get(mode);
  if (!fields) return null;
  const systemId = stringOrNull(run.craftingSystemId);
  return {
    mode,
    entries: [],
    roll: readers.actualRoll(run),
    tiers: [],
    ...fields({ run, system, task: context.task, systemId, readers }),
  };
}
