/**
 * Where the player window has been: a bounded stack of tab, screen and opaque snapshot entries.
 * The screen's owner captures and restores each snapshot; the store never reads it.
 */

export const NAVIGATION_HISTORY_LIMIT = 50;

/**
 * @param {{ limit?: number }} [options]
 */
export function createNavigationHistory({ limit = NAVIGATION_HISTORY_LIMIT } = {}) {
  let entries = $state.raw([]);

  return {
    get size() {
      return entries.length;
    },

    /**
     * Push the screen the player is leaving; the oldest entry drops past the limit.
     *
     * @param {{ tab: string, screen?: string|null, snapshot?: unknown }} entry
     */
    record(entry) {
      if (!entry || typeof entry.tab !== 'string' || entry.tab === '') return;
      const next = [
        ...entries,
        { tab: entry.tab, screen: entry.screen ?? null, snapshot: entry.snapshot ?? null },
      ];
      entries = next.length > limit ? next.slice(next.length - limit) : next;
    },

    /**
     * The entry Back would return to, without removing it.
     *
     * @param {(entry: object) => boolean} [exists]
     * @returns {{ tab: string, screen: string|null, snapshot: unknown }|null}
     */
    peek(exists = () => true) {
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        if (exists(entries[index])) return entries[index];
      }
      return null;
    },

    /**
     * Remove and return the latest entry that still exists, discarding the newer ones that do not.
     *
     * @param {(entry: object) => boolean} [exists]
     * @returns {{ tab: string, screen: string|null, snapshot: unknown }|null}
     */
    back(exists = () => true) {
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        if (exists(entries[index])) {
          const found = entries[index];
          entries = entries.slice(0, index);
          return found;
        }
      }
      entries = [];
      return null;
    },

    clear() {
      entries = [];
    },
  };
}
