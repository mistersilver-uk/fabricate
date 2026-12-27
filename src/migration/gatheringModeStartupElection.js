/**
 * The gathering mode election for a system whose slice stores no mode in a world already at
 * `1.38.0`: one a released build made or imported after a downgrade, since such a build keeps the
 * version where it is. It runs at every active-GM startup after the migrations, in one gathering
 * config queue turn, and reads and writes nothing more when every slice stores a mode.
 */
import { SETTING_KEYS } from '../config/settings.js';
import { queueGatheringConfigWrite } from '../systems/gatheringConfigWriteQueue.js';
import { awaitsGatheringModeUpgrade } from '../systems/gatheringResolutionMode.js';

import { markSlices } from './migrateGatheringProgressiveEvents.js';
import { migrateGatheringSystemModes } from './migrateGatheringSystemModes.js';

/** The ids of the slices `next` stores a mode for that `previous` stored none for. */
function electedIds(previous, next) {
  const stored = (config, id) => Boolean(config?.systems?.[id]?.resolutionMode);
  return Object.keys(next?.systems ?? {}).filter(
    (id) => stored(next, id) && !stored(previous, id)
  );
}

/** The election report when a system was elected and written, else null. Systems go first, so
 * a failed config write leaves the slice unelected for the next startup. The systems are read and
 * written through the migration runner's `craftingSystemCorpus`, never by their setting key. */
export async function electUnelectedGatheringSystems({
  getSetting,
  setSetting,
  craftingSystemCorpus,
}) {
  if (awaitsGatheringModeUpgrade(getSetting(SETTING_KEYS.MIGRATION_VERSION))) return null;
  return queueGatheringConfigWrite(async () => {
    const gatheringConfig = getSetting(SETTING_KEYS.GATHERING_CONFIG);
    const elected = migrateGatheringSystemModes({
      systems: await craftingSystemCorpus.loadAll(),
      gatheringConfig,
      environments: getSetting(SETTING_KEYS.GATHERING_ENVIRONMENTS),
    });
    if (!elected.systems) return null;
    // A release that rolled no Progressive events made these systems: they keep events off.
    const ids = electedIds(gatheringConfig, elected.gatheringConfig);
    const marked = markSlices(elected.gatheringConfig, ids).gatheringConfig;
    await craftingSystemCorpus.createOrUpdateAll(elected.systems);
    await setSetting(SETTING_KEYS.GATHERING_CONFIG, marked);
    return elected._gatheringModeReport;
  });
}
