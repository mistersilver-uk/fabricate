/**
 * Progressive gathering rolls its ordinary events from `1.40.0`. A system that resolves
 * progressively already, or that holds a switched-off Progressive task it can switch back to,
 * keeps them off: its rules store `progressiveEvents: false`, so its tasks behave as before.
 * Pure and non-mutating; the world pass, the import upcast and the startup election share
 * `markProgressiveEventsOff`.
 */
import { withProgressiveEventsStored } from '../systems/gatheringRules.js';
import { isPlainObject, stringOrNull } from '../utils/scalars.js';

import { FatalMigrationError } from './migrationErrors.js';

/** The release from which Progressive rolls events; a bundle made on it or later is left alone. */
export const GATHERING_PROGRESSIVE_EVENTS_VERSION = '1.40.0';

/** The transient report key the runner captures. */
export const GATHERING_PROGRESSIVE_EVENTS_REPORT_KEY = '_gatheringProgressiveEventsReport';

/** Whether a bundle's recorded `fabricateVersion` predates Progressive events: an older release,
 * or no version a release writes, which is read as an older one. */
export function predatesProgressiveEvents(fabricateVersion) {
  const parts = /^(\d+)\.(\d+)\.(\d+)/u.exec(String(fabricateVersion ?? ''));
  if (!parts) return true;
  const floor = GATHERING_PROGRESSIVE_EVENTS_VERSION.split('.').map(Number);
  for (const [index, part] of parts.slice(1).map(Number).entries()) {
    if (part !== floor[index]) return part < floor[index];
  }
  return false;
}

/** Whether a slice resolves progressively, or stores a mode and holds a task switched off from
 * Progressive, which comes back once the system is switched to Progressive. */
export function holdsProgressive(slice) {
  if (!isPlainObject(slice)) return false;
  const mode = stringOrNull(slice.resolutionMode);
  if (mode === 'progressive') return true;
  const tasks = Array.isArray(slice.tasks) ? slice.tasks : [];
  return Boolean(mode) && tasks.some((task) => task?.modeSwitchOff?.mode === 'progressive');
}

/** `slice` with `progressiveEvents: false` when it holds Progressive and its rules store no
 * value, else `slice` itself. Safe to run again: a stored value is never rewritten. */
export function markProgressiveEventsOff(slice) {
  if (!holdsProgressive(slice)) return slice;
  if (Object.hasOwn(slice.rules ?? {}, 'progressiveEvents')) return slice;
  return { ...slice, rules: withProgressiveEventsStored(slice.rules, false) };
}

/**
 * `gatheringConfig` with each slice in `ids` (every slice when null) marked, and the ids marked,
 * as `{ gatheringConfig, marked }`; the config itself when none was.
 */
export function markSlices(gatheringConfig, ids = null) {
  const config = isPlainObject(gatheringConfig) ? gatheringConfig : {};
  const slices = isPlainObject(config.systems) ? config.systems : {};
  const marked = [];
  const nextSlices = { ...slices };
  for (const [id, slice] of Object.entries(slices)) {
    if (ids && !ids.includes(id)) continue;
    const next = markProgressiveEventsOff(slice);
    if (next === slice) continue;
    marked.push(id);
    Object.defineProperty(nextSlices, id, {
      value: next,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return marked.length > 0
    ? { gatheringConfig: { ...config, systems: nextSlices }, marked }
    : { gatheringConfig, marked };
}

/** The whole-world pass: the gathering config when it changed, plus the transient report naming
 * each system marked. A failure is fatal: the version must not pass `1.40.0` with a Progressive
 * system rolling events it never rolled. */
export function migrateGatheringProgressiveEvents(data) {
  try {
    const { gatheringConfig, marked } = markSlices(data?.gatheringConfig);
    const systems = Array.isArray(data?.systems) ? data.systems : [];
    const nameOf = (id) =>
      stringOrNull(systems.find((system) => String(system?.id) === id)?.name) ?? id;
    return {
      ...(marked.length > 0 && { gatheringConfig }),
      [GATHERING_PROGRESSIVE_EVENTS_REPORT_KEY]: {
        systems: marked.map((systemId) => ({ systemId, systemName: nameOf(systemId) })),
      },
    };
  } catch (error) {
    throw new FatalMigrationError(
      `Progressive gathering events could not be kept off: ${error.message}`,
      { downgradeTo: '1.39.0' }
    );
  }
}
