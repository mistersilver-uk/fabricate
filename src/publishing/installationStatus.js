/**
 * The Installation Status of each shipped system, the table in `system-publication/spec.md`.
 * Existing systems resolve by id, then by name, as the importer does, and a same-name system with
 * another id is a `nameCollision` before any record is consulted, so an import never overwrites it.
 */
import { compareExportVersions } from '../utils/exportVersion.js';

/** The six Installation Statuses; derived on each run and never stored. */
export const INSTALLATION_STATUS = Object.freeze({
  INSTALL: 'install',
  UPDATE: 'update',
  CURRENT: 'current',
  MISSING: 'missing',
  ALREADY_PRESENT: 'alreadyPresent',
  NAME_COLLISION: 'nameCollision',
});

const ACTIONABLE = new Set([
  INSTALLATION_STATUS.INSTALL,
  INSTALLATION_STATUS.UPDATE,
  INSTALLATION_STATUS.MISSING,
]);

/** Whether a system of `status` is imported once the GM confirms. */
export function isActionableStatus(status) {
  return ACTIONABLE.has(status);
}

const comparableName = (name) => (typeof name === 'string' ? name.trim().toLowerCase() : '');

/**
 * The status of `shipped` (`{ systemId, exportVersion, payload }`) against its Installation
 * Record entry `recorded` (or `undefined`) and the world's `systems` (`{ id, name }[]`).
 */
export function classifyShippedSystem({ shipped, recorded, systems }) {
  const present = systems.some((system) => system?.id === shipped.systemId);
  const name = comparableName(shipped.payload.system.name);
  if (!present && name && systems.some((system) => comparableName(system?.name) === name)) {
    return INSTALLATION_STATUS.NAME_COLLISION;
  }
  if (!recorded) {
    return present ? INSTALLATION_STATUS.ALREADY_PRESENT : INSTALLATION_STATUS.INSTALL;
  }
  if (recorded.status !== 'installed') return INSTALLATION_STATUS.UPDATE;
  if (!present) return INSTALLATION_STATUS.MISSING;
  return compareExportVersions(shipped.exportVersion, recorded.exportVersion) > 0
    ? INSTALLATION_STATUS.UPDATE
    : INSTALLATION_STATUS.CURRENT;
}

/** The status Repair offers: every recorded system as `update`, a `missing` one as `install`. */
export function repairStatus(status) {
  if (status === INSTALLATION_STATUS.CURRENT) return INSTALLATION_STATUS.UPDATE;
  if (status === INSTALLATION_STATUS.MISSING) return INSTALLATION_STATUS.INSTALL;
  return status;
}
