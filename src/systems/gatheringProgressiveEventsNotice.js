/** The GM notice for the Progressive events pass: one line per system whose Progressive tasks keep
 * events off, in the toast. Silent when no system was marked; informational otherwise. Pure. */
import { finishMigrationNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { arrayOrEmpty } from '../utils/scalars.js';

const KEY = 'FABRICATE.Migration.GatheringProgressiveEvents.SystemKept';

/** The notice key's English copy, verbatim from `lang/en.json`. */
const COPY =
  'Events stay off for Progressive tasks in {system}. Turn them on in Gathering settings › Rules.';

/** `{ message, detail, severity }`; `message` is empty when no system was marked. */
export function buildGatheringProgressiveEventsNotice(report, localize) {
  const lines = arrayOrEmpty(report?.systems).map((entry) =>
    localizeNoticeClause(
      localize,
      KEY,
      { system: String(entry?.systemName || entry?.systemId || '') },
      COPY
    )
  );
  return { ...finishMigrationNotice(lines, [], localize), severity: 'info' };
}

/** The notice copy, exposed read-only for the fallback-agreement test. */
export function gatheringProgressiveEventsNoticeCopy() {
  return { [KEY]: COPY };
}
