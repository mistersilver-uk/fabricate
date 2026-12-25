/**
 * The gathering mode election for a system whose slice stores no mode in a world already at
 * `1.38.0`: one a released build made or imported after a downgrade, since such a build keeps the
 * version where it is. It runs at every active-GM startup after the migrations, in one gathering
 * config queue turn, and reads and writes nothing more when every slice stores a mode.
 */
import { SETTING_KEYS } from '../config/settings.js';
import { queueGatheringConfigWrite } from '../systems/gatheringConfigWriteQueue.js';
import { awaitsGatheringModeUpgrade } from '../systems/gatheringResolutionMode.js';

import { migrateGatheringSystemModes } from './migrateGatheringSystemModes.js';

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
    const elected = migrateGatheringSystemModes({
      systems: await craftingSystemCorpus.loadAll(),
      gatheringConfig: getSetting(SETTING_KEYS.GATHERING_CONFIG),
      environments: getSetting(SETTING_KEYS.GATHERING_ENVIRONMENTS),
    });
    if (!elected.systems) return null;
    await craftingSystemCorpus.createOrUpdateAll(elected.systems);
    await setSetting(SETTING_KEYS.GATHERING_CONFIG, elected.gatheringConfig);
    return elected._gatheringModeReport;
  });
}
