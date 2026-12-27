/**
 * A gathering run's Journal yield, pure and host-free: a finished run's recorded yield, or a live
 * run's preview, one small builder per mode. The caller passes the readers that map results and
 * check models; a blind result yields nothing.
 */
import { d100Rule } from '../../systems/gatheringD100Rule.js';
import { plainObjectOrNull, stringOrNull } from '../../systems/gatheringEngineInternals.js';
import { gatheringHistoryEvidence } from '../../systems/gatheringHistoryEvidence.js';
import { runResolutionMode, runStartTask } from '../../systems/gatheringRunSnapshot.js';
import { isGatheringRunMode, resolvesWithoutRoll } from '../../systems/gatheringTaskModes.js';

import { activeModeLabelKey, taskCountNeed } from './journalCheckText.js';
import { d100PreviewEntries } from './runJournalD100Preview.js';

const isBlindResult = (run) => run?.checkResult?.blind === true;

/** The mode a finished run reads in: a d100 provider, then its recorded mode, then a recorded
 * `outcome` key (routed), then its snapshot's mode; `null` for no gathering mode. */
export function recordedGatheringMode(run) {
  const result = plainObjectOrNull(run?.checkResult);
  const snapshot = plainObjectOrNull(run?.economyEvidence?.runtimeSnapshot);
  const recorded = stringOrNull(run?.resolutionSnapshot?.mode);
  let mode = recorded || runResolutionMode(snapshot);
  if (result?.provider === 'd100') mode = 'd100';
  else if (!recorded && Object.hasOwn(result ?? {}, 'outcome')) mode = 'routed';
  return isGatheringRunMode(mode) ? mode : null;
}

const recordedCheck = ({ result, system, task, readers }, slot = 'routed') => ({
  check: readers.checkModel(result, taskCountNeed(system?.gatheringCraftingCheck?.[slot], task)),
});

/** A rolled Simple run's fields: its label by crafting's rule, "Standard (DC)" for a DC check,
 * read from `config`: the check the run recorded, else its start snapshot's slot. */
const rolledSimple = (system, config = system?.gatheringCraftingCheck?.simple) => ({
  rolled: true,
  labelKey: activeModeLabelKey({ mode: 'simple', config }),
});

/** How a finished check was graded, from its recorded evidence, which outlives a later edit of
 * the live check; null for a record that states none. */
function recordedGrading(data) {
  if (!data?.product && !data?.direction) return null;
  const target = { source: data.targetSource ?? 'fixed' };
  return { evaluation: { product: data.product, direction: data.direction, target } };
}

const RECORDED_MODE_FIELDS = new Map([
  [
    'd100',
    ({ run, result, evidence, readers }) => ({
      entries: readers.dropEntries(evidence.entries, run.craftingSystemId),
      ...(plainObjectOrNull(result?.failedBy) && { failedBy: result.failedBy }),
    }),
  ],
  ['routed', recordedCheck],
  ['progressive', recordedCheck],
  [
    'simple',
    (context) =>
      context.run?.resolutionSnapshot?.kind === 'check'
        ? {
            ...rolledSimple(
              context.system,
              recordedGrading(context.result?.data) ??
                context.system?.gatheringCraftingCheck?.simple
            ),
            ...recordedCheck(context, 'simple'),
          }
        : {},
  ],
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
    ({ run, system, task, systemId, readers }) => ({
      entries: d100PreviewEntries({
        task,
        run,
        failingFaces: d100Rule.failingFaces(system),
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

/** A Simple or legacy straight run lists its success set, certain unless a stamp of true rolls
 * its check: a rolled set can be lost, so its entries claim no chance. */
const setFields = ({ mode, system, task, systemId, readers }) => {
  const rolled = mode === 'simple' && task.checkEnabled === true;
  return {
    entries: readers.setEntries(task, systemId, rolled ? null : 100),
    ...(rolled && rolledSimple(system)),
  };
};

/** A live run's yield preview in the mode its snapshot or task names (`d100` when neither does);
 * `null` for a mode with no preview. A Routed snapshot task stored before tier ids lists them by
 * name, as the engine reads it. */
export function gatheringLiveYield({ run, system: startSystem, context, readers }) {
  if (isBlindResult(run) || !context?.task) return null;
  const start = runStartTask(context.snapshot, startSystem);
  const { system } = start;
  const task = start.task ?? context.task;
  const mode = runResolutionMode(context.snapshot, task) || 'd100';
  const fields = resolvesWithoutRoll(mode) ? setFields : LIVE_MODE_FIELDS.get(mode);
  if (!fields) return null;
  const systemId = stringOrNull(run.craftingSystemId);
  return {
    mode,
    entries: [],
    roll: readers.actualRoll(run),
    tiers: [],
    ...fields({ mode, run, system, task, systemId, readers }),
  };
}
