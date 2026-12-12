/**
 * The "Repair / reinstall publications" settings-menu entry. It reaches the installer only
 * through the injected `runRepair` seam, which reconciles every registered pack and re-offers
 * every publication; it does nothing for a module this world authored.
 */

import { registerDialogSettingsMenu } from './settingsMenu.js';

const MENU_KEY = 'repairPublications';

/** Register the entry; without a `runRepair` seam its button does nothing. */
export function registerPublicationRepairMenu({ runRepair = null } = {}) {
  return registerDialogSettingsMenu({
    key: MENU_KEY,
    name: 'FABRICATE.Settings.RepairPublications.Name',
    label: 'FABRICATE.Settings.RepairPublications.Label',
    hint: 'FABRICATE.Settings.RepairPublications.Hint',
    icon: 'fas fa-box-archive',
    open: async () => {
      if (typeof runRepair === 'function') await runRepair();
    },
  });
}
