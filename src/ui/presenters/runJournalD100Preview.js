import { d100Rule } from '../../systems/gatheringD100Settle.js';
import {
  iterableToArray,
  laxNumberOrNull,
  stringOrNull,
} from '../../systems/gatheringEngineInternals.js';
import { dropThreshold } from '../../systems/gatheringRichStateInternals.js';

/**
 * An active d100 run's preview rows: each enabled drop with its chance (the recorded final rate
 * where the run has one, capped by the `failingFaces` the failure rule fails) and the effective
 * roll the row's own rule drops it on. `entryFor(row, index, chance)` builds the presented row.
 */
export function d100PreviewEntries({ task, run, entryFor, failingFaces = 0 }) {
  const evaluatedRows = Array.isArray(run?.checkResult?.itemRows)
    ? run.checkResult.itemRows
    : iterableToArray(run?.checkResult?.items);
  const actualById = new Map(
    evaluatedRows
      .filter((item) => stringOrNull(item?.id))
      .map((item) => [stringOrNull(item.id), item])
  );
  return iterableToArray(task?.dropRows ?? task?.itemDrops)
    .filter((row) => row?.enabled !== false)
    .map((row, index) => {
      const actual = actualById.get(stringOrNull(row?.id));
      const rate = laxNumberOrNull(actual?.finalDropRate) ?? laxNumberOrNull(row?.dropRate) ?? 0;
      const chance = Math.min(100, Math.max(0, rate));
      const listed = d100Rule.listedRate(chance, failingFaces);
      return { ...entryFor(row, index, listed), threshold: dropThreshold(chance) };
    });
}
