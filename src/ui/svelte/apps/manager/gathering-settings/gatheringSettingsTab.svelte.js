/**
 * Which Gathering settings tab is open, shared by the tab view and the snapshot rail so the rail's
 * headline can say where the findings are and its Show findings can open them. The tab is chosen
 * per system: another system reads Readiness at once, and `sync()` forgets the old system's tab.
 * `showFindings()` opens Readiness and asks the view to focus its first finding, by bumping
 * `focusRequest`.
 *
 * @param {() => string} systemId The selected system.
 */
export function createGatheringSettingsTab(systemId) {
  let chosen = $state({ systemId: null, tab: 'readiness' });
  let focusRequest = $state(0);
  return {
    get tab() {
      return chosen.systemId === systemId() ? chosen.tab : 'readiness';
    },
    get focusRequest() {
      return focusRequest;
    },
    select(tab) {
      chosen = { systemId: systemId(), tab };
    },
    sync() {
      if (chosen.systemId !== systemId()) chosen = { systemId: systemId(), tab: 'readiness' };
    },
    showFindings() {
      chosen = { systemId: systemId(), tab: 'readiness' };
      focusRequest += 1;
    },
  };
}
