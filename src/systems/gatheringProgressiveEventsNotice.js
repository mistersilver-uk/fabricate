/** The GM notice for the Progressive events pass: what changed, then one line per system whose
 * Progressive tasks keep events off, in the toast. Silent when no system was marked; informational otherwise. Pure. */
import { finishMigrationNotice, localizeNoticeClause } from '../migration/migrationNoticeDetail.js';
import { arrayOrEmpty } from '../utils/scalars.js';

const LEAD_KEY = 'FABRICATE.Migration.GatheringProgressiveEvents.Lead';
const KEY = 'FABRICATE.Migration.GatheringProgressiveEvents.SystemKept';

/** The notice keys' English copy, verbatim from `lang/en.json`. */
const LEAD = 'Progressive gathering now rolls environment events, as every other mode does.';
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
  const lead = lines.length > 0 ? [localizeNoticeClause(localize, LEAD_KEY, {}, LEAD)] : [];
  return { ...finishMigrationNotice([...lead, ...lines], [], localize), severity: 'info' };
}

/** The notice copy, exposed read-only for the fallback-agreement test. */
export function gatheringProgressiveEventsNoticeCopy() {
  return { [LEAD_KEY]: LEAD, [KEY]: COPY };
}
