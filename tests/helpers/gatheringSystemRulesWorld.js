/** The records and readers the `1.41.0` gathering rules upgrade tests share. */
import {
  GATHERING_SYSTEM_RULES_REPORT_KEY,
  migrateGatheringSystemRules,
} from '../../src/migration/migrateGatheringSystemRules.js';
import { normalizeGatheringRules } from '../../src/systems/gatheringRules.js';

export const DEFAULTS = normalizeGatheringRules({});
export const place = (id, systemId, own = {}) => ({
  id,
  name: `Place ${id}`,
  craftingSystemId: systemId,
  ...own,
});
export const task = (id, own = {}) => ({ id, name: `Task ${id}`, ...own });
export const settle = (data) => migrateGatheringSystemRules(structuredClone(data));
export const reportOf = (result) => result[GATHERING_SYSTEM_RULES_REPORT_KEY];
export const rulesOf = (result, id) => result.gatheringConfig?.systems?.[id]?.rules;
export const OWN_KEYS = [
  'eventSelectionMode',
  'eventLimit',
  'eventPolicy',
  'hazardPolicy',
  'hazardSelectionMode',
  'hazardLimit',
];
export const holdsOwn = (record) => OWN_KEYS.some((key) => Object.hasOwn(record, key));
export const NOTHING = { systems: [], places: [], tasks: [], ignoredPlaces: [], ignoredTasks: [] };
