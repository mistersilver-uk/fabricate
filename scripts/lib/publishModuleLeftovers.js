import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Remove what the publish-module smoke leaves in a Foundry `Data` folder: the module it unzips into
 * `modules/` and the world it installs into, so a run never starts from the previous run's packs
 * or world data. Answers the paths it removed.
 */
export function wipePublishModuleLeftovers(dataDir, fixture) {
  const removed = [];
  for (const leftover of [
    join(dataDir, 'modules', fixture.module.id),
    join(dataDir, 'worlds', fixture.installWorld.id),
  ]) {
    if (!existsSync(leftover)) continue;
    rmSync(leftover, { recursive: true, force: true });
    removed.push(leftover);
  }
  return removed;
}
