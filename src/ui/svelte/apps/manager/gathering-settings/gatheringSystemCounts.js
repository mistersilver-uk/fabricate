/** A gathering system's sizes, as the snapshot's counts and the manager's title bar read them. */
const list = (value) => (Array.isArray(value) ? value : []);

/** The system's environments and its enabled tasks. */
export function gatheringSystemCounts({ slice, environments } = {}) {
  return {
    environments: list(environments).length,
    tasks: list(slice?.tasks).filter((task) => task?.enabled !== false).length,
  };
}
