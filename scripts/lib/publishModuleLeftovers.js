import { existsSync, readFileSync, rmSync } from 'node:fs';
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

/**
 * The setup script's wipe: read the fixture at `fixturePath` and wipe its leftovers, never
 * throwing. A failure is reported through `warn` and the wipe answers no paths, so setup goes on
 * for every profile.
 */
export function wipePublishModuleLeftoversOrWarn(
  dataDir,
  fixturePath,
  warn = (message) => process.stderr.write(`${message}\n`)
) {
  try {
    const fixture = JSON.parse(readFileSync(fixturePath, 'utf8'));
    return wipePublishModuleLeftovers(dataDir, fixture);
  } catch (error) {
    warn(`Publish-module smoke leftovers were not wiped: ${error.message}`);
    return [];
  }
}
