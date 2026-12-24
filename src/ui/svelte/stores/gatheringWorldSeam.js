/**
 * The world as gathering reads it through the manager's services: a world setting (the migration
 * version the mode resolver reads), the world clock's calendar components, and a system's
 * player-character stamina pools. Each read answers null or empty when its service is absent.
 */
export function gatheringWorldSeam(services) {
  return {
    getSetting: (key) => services?.getSetting?.(key),
    worldClock: () => services?.getWorldTimeComponents?.() ?? null,
    staminaPools: (systemId) => services?.getGatheringStaminaState?.({ systemId }) ?? [],
  };
}
