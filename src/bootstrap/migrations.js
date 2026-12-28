/**
 * The startup migration pass: the primary-GM gate and every GM notice. The arithmetic lives in
 * `src/migration/`; what is here is the Foundry edge that localizes and dispatches it.
 */

import { getSetting, setSetting } from '../config/settings.js';
import { electUnelectedGatheringSystems } from '../migration/gatheringModeStartupElection.js';
import { buildRetiredCraftingModNotice } from '../migration/migrateRetireCraftingModToken.js';
import {
  composeMigrationNotice,
  logMigrationNoticeDetail,
} from '../migration/migrationNoticeDetail.js';
import { buildMigrationRecoveryPrompt } from '../migration/migrationRecoveryPrompt.js';
import { MIGRATION_DEFERRAL_REASONS, MigrationRunner } from '../migration/MigrationRunner.js';
import { buildGatheringModeElectionNotice } from '../systems/gatheringModeElectionNotice.js';
import { buildGatheringProgressiveEventsNotice } from '../systems/gatheringProgressiveEventsNotice.js';
import { buildGatheringRoutedTierNotice } from '../systems/gatheringRoutedTierNotice.js';
import { buildGatheringSystemRulesNotice } from '../systems/gatheringSystemRulesNotice.js';
import { buildScopedIdentityReconcileNotice } from '../systems/scopedIdentityReconcileNotice.js';
import {
  buildWorldEssenceMergeNotice,
  buildWorldScopeEntityNotice,
} from '../systems/worldScopeEntityNotice.js';

// One complete sentence per deferral reason: only the writeback failure instructs
// a reload, since only it leaves this session holding transformed values under an old version.
const MIGRATION_DEFERRAL_NOTICES = Object.freeze({
  [MIGRATION_DEFERRAL_REASONS.CORPUS_READ_FAILED]: 'FABRICATE.Migration.Deferred.CorpusUnreadable',
  [MIGRATION_DEFERRAL_REASONS.WRITEBACK_FAILED]: 'FABRICATE.Migration.Deferred.WritebackFailed',
});

// The two GM recovery repairs, declared in `src/main.js` and published here so no bootstrap module
// imports the entry.
let identityRepairs = {};

export function installIdentityRepairs(repairs) {
  identityRepairs = repairs ?? {};
}

/** An absent wire is silent, so the boot contract pins this. */
export function identityRepairsInstalled() {
  return (
    typeof identityRepairs.applyWorldScopeIdentityFlagRemap === 'function' &&
    typeof identityRepairs.applyWorldEssenceMergeFlagRemap === 'function'
  );
}

/** A missing repair throws rather than answering `null`, which a clean world also answers. */
function requireRepair(name) {
  const repair = identityRepairs[name];
  if (typeof repair !== 'function') {
    throw new TypeError(
      `Fabricate | ${name} was never installed, so the GM recovery action is dead`
    );
  }
  return repair;
}

export function applyWorldScopeIdentityFlagRemap(rekeyMap) {
  return requireRepair('applyWorldScopeIdentityFlagRemap')(rekeyMap);
}

export function applyWorldEssenceMergeFlagRemap(mergeMap) {
  return requireRepair('applyWorldEssenceMergeFlagRemap')(mergeMap);
}

/** The GM notice for a deferred or an aborted pass; `true` means nothing further is reported. */
function reportDeferralOrAbort(summary, localize) {
  // A deferred pass is not an abort: its own permanent notice, not the dialog.
  if (summary?.deferred === true) {
    const key =
      MIGRATION_DEFERRAL_NOTICES[summary.deferredReason] ??
      MIGRATION_DEFERRAL_NOTICES[MIGRATION_DEFERRAL_REASONS.CORPUS_READ_FAILED];
    const notice = composeMigrationNotice(key, undefined, localize);
    console.error(
      `Fabricate | migration pass deferred (${summary.deferredReason}): ${notice.detail}`,
      summary.deferredError ?? ''
    );
    if (game.user?.isGM) ui.notifications?.error?.(notice.message, { permanent: true });
    return true;
  }

  // An aborted pass persisted nothing, so no success notice follows; the runner logged guidance.
  if (summary?.aborted === true) {
    if (game.user?.isGM) {
      ui.notifications?.error?.(
        composeMigrationNotice('FABRICATE.Migration.Aborted.Notice', undefined, localize).message
      );
    }
    return true;
  }
  return false;
}

/** The 0.6.0 to 1.17.0 GM notices, in release order. */
function reportEarlyVersionNotices(summary, localize) {
  // 0.6.0 converted catalysts into library Tools.
  const migratedCount = Number(summary?.migratedCatalystCount || 0);
  if (migratedCount > 0 && game.user?.isGM) {
    const message =
      game.i18n?.format?.('FABRICATE.Migration.CatalystsToTools.Notice', {
        count: migratedCount,
      }) ||
      `Fabricate migrated ${migratedCount} catalyst(s) to the Tools library. Find them under the Tools tab.`;
    ui.notifications?.info?.(message);
  }

  // 0.9.0 unified legacy realms: name the systems so the GM can re-enable Travel & Realms.
  const unifiedRegionSystems = Array.isArray(summary?.unifiedRegionSystems)
    ? summary.unifiedRegionSystems
    : [];
  if (unifiedRegionSystems.length > 0 && game.user?.isGM) {
    const notice = composeMigrationNotice(
      'FABRICATE.Migration.UnifyRegions.Notice',
      { systems: unifiedRegionSystems.join(', ') },
      localize
    );
    logMigrationNoticeDetail('0.9.0 unified gathering realms', notice.detail);
    ui.notifications?.info?.(notice.message);
  }

  // 1.6.0 removed the legacy routed result-selection providers.
  const removedProviders = summary?.removedResultSelectionProviders ?? null;
  const droppedRollTableRecipes = Array.isArray(removedProviders?.droppedRollTableRecipes)
    ? removedProviders.droppedRollTableRecipes
    : [];
  const strippedGatheringTasks = Array.isArray(removedProviders?.strippedGatheringTasks)
    ? removedProviders.strippedGatheringTasks
    : [];
  if (
    (droppedRollTableRecipes.length > 0 || strippedGatheringTasks.length > 0) &&
    game.user?.isGM
  ) {
    console.warn(
      'Fabricate | 1.6.0 migration removed legacy result-selection providers. ' +
        'Populate gatheringCraftingCheck.routed.rollFormula for any stripped gathering task. Affected items:',
      { droppedRollTableRecipes, strippedGatheringTasks }
    );
  }

  // 1.17.0 disabled recipes to clear an alchemy signature collision.
  const essenceCollisionDisabledRecipes = Array.isArray(summary?.essenceCollisionDisabledRecipes)
    ? summary.essenceCollisionDisabledRecipes
    : [];
  if (essenceCollisionDisabledRecipes.length > 0 && game.user?.isGM) {
    const notice = composeMigrationNotice(
      'FABRICATE.Migration.EssenceGroups.CollisionNotice',
      {
        count: essenceCollisionDisabledRecipes.length,
        recipes: essenceCollisionDisabledRecipes.join(', '),
      },
      localize
    );
    logMigrationNoticeDetail('1.17.0 essence-group collisions', notice.detail);
    ui.notifications?.warn?.(notice.message);
  }
}

/** A severity-carrying notice: detail to the console, then an `info` or a permanent `warn` toast;
 * an empty message is silent. */
function dispatchSeverityNotice(label, notice) {
  if (!notice.message) return;
  logMigrationNoticeDetail(label, notice.detail);
  if (notice.severity === 'warn') ui.notifications?.warn?.(notice.message, { permanent: true });
  else ui.notifications?.info?.(notice.message);
}

/** The 1.21.0 to 1.28.0 GM notices, in release order. */
function reportLaterVersionNotices(summary, localize) {
  // 1.21.0 retired the check-modifier placeholder; the notice composes in the pure module.
  const retiredCraftingModCounts = Array.isArray(summary?.retiredCraftingModCounts)
    ? summary.retiredCraftingModCounts
    : [];
  if (retiredCraftingModCounts.length > 0 && game.user?.isGM) {
    const notice = buildRetiredCraftingModNotice(retiredCraftingModCounts, localize);
    logMigrationNoticeDetail('1.21.0 retired check-modifier placeholder', notice.detail);
    if (notice.severity === 'warn') ui.notifications?.warn?.(notice.message, { permanent: true });
    else ui.notifications?.info?.(notice.message);
  }

  // 1.23.0 re-keyed the gathering entry of an id in both libraries, a visible rename.
  const unifiedModifierCollisions = Array.isArray(summary?.unifiedModifierCollisions)
    ? summary.unifiedModifierCollisions
    : [];
  if (unifiedModifierCollisions.length > 0 && game.user?.isGM) {
    const notice = composeMigrationNotice(
      'FABRICATE.Migration.UnifyModifiers.CollisionNotice',
      {
        count: unifiedModifierCollisions.reduce((sum, entry) => sum + entry.collisions, 0),
        systems: unifiedModifierCollisions.map((entry) => entry.system).join(', '),
      },
      localize
    );
    logMigrationNoticeDetail('1.23.0 unified modifier collisions', notice.detail);
    ui.notifications?.warn?.(notice.message, { permanent: true });
  }

  // 1.28.0: identical copies are filtered upstream, so each collision here changed a
  // rule invisibly.
  const characterLibraryCollisions = Array.isArray(summary?.characterLibraryCollisions)
    ? summary.characterLibraryCollisions
    : [];
  if (characterLibraryCollisions.length > 0 && game.user?.isGM) {
    const notice = composeMigrationNotice(
      'FABRICATE.Migration.CharacterLibraries.CollisionNotice',
      {
        count: characterLibraryCollisions.length,
        entries: [...new Set(characterLibraryCollisions.map((entry) => entry.entryId))].join(', '),
      },
      localize
    );
    logMigrationNoticeDetail('1.28.0 character library collisions', notice.detail);
    ui.notifications?.warn?.(notice.message, { permanent: true });
  }
}

/** The 1.30.0 to 1.41.0 GM notices, in release order. */
function reportWorldScopeNotices(summary, localize) {
  // 1.30.0. The report is `null` unless the migration ran, so an omission is silent;
  // tests assert its presence.
  const worldScopeEntityReport = summary?.worldScopeEntityReport ?? null;
  if (worldScopeEntityReport && game.user?.isGM) {
    dispatchSeverityNotice(
      '1.30.0 world-scope entities',
      buildWorldScopeEntityNotice(worldScopeEntityReport, localize)
    );
  }

  // 1.34.0: always a permanent warning, as every message needs GM action.
  const worldEssenceMergeReport = summary?.worldEssenceMergeReport ?? null;
  if (worldEssenceMergeReport && game.user?.isGM) {
    const essenceNotice = buildWorldEssenceMergeNotice(worldEssenceMergeReport, localize);
    if (essenceNotice.message) {
      logMigrationNoticeDetail('1.34.0 equivalent essence merge', essenceNotice.detail);
      ui.notifications?.warn?.(essenceNotice.message, { permanent: true });
    }
  }

  // 1.36.0: silent when every list is empty.
  const scopedIdentityReconcileReport = summary?.scopedIdentityReconcileReport ?? null;
  if (scopedIdentityReconcileReport && game.user?.isGM) {
    dispatchSeverityNotice(
      '1.36.0 scoped identity reconciliation',
      buildScopedIdentityReconcileNotice(scopedIdentityReconcileReport, localize)
    );
  }

  // 1.38.0: silent unless an active gathering task was converted or switched off.
  const gatheringModeReport = summary?.gatheringModeReport ?? null;
  if (gatheringModeReport && game.user?.isGM) {
    dispatchSeverityNotice(
      '1.38.0 gathering system modes',
      buildGatheringModeElectionNotice(gatheringModeReport, localize)
    );
  }

  // 1.39.0: silent unless a Routed set has no outcome or an outcome has several sets.
  const gatheringRoutedTierReport = summary?.gatheringRoutedTierReport ?? null;
  if (gatheringRoutedTierReport && game.user?.isGM) {
    dispatchSeverityNotice(
      '1.39.0 gathering routed tier ids',
      buildGatheringRoutedTierNotice(gatheringRoutedTierReport, localize)
    );
  }

  // 1.40.0: silent unless a system keeps events off for its Progressive tasks.
  const gatheringProgressiveEventsReport = summary?.gatheringProgressiveEventsReport ?? null;
  if (gatheringProgressiveEventsReport && game.user?.isGM) {
    dispatchSeverityNotice(
      '1.40.0 gathering progressive events',
      buildGatheringProgressiveEventsNotice(gatheringProgressiveEventsReport, localize)
    );
  }

  reportGatheringSystemRules(summary, localize);
}

/**
 * 1.41.0: a toast only when a place or task now behaves differently; own values a system's stored
 * rules already overrode go to the console alone. A deferred pass carries the report when its
 * rules were saved before the failure, as places already behave differently.
 */
function reportGatheringSystemRules(summary, localize) {
  const gatheringSystemRulesReport = summary?.gatheringSystemRulesReport ?? null;
  if (!gatheringSystemRulesReport || !game.user?.isGM) return;
  const label = '1.41.0 gathering system rules';
  const notice = buildGatheringSystemRulesNotice(gatheringSystemRulesReport, localize);
  if (notice.message) dispatchSeverityNotice(label, notice);
  else if (notice.detail) logMigrationNoticeDetail(label, notice.detail);
}

export async function runMigrations(fabricate) {
  // `activeGM`, not `isGM`: assistant GMs hold SETTINGS_MODIFY, so `isGM` would let each of them
  // transform and write concurrently.
  if (game.users?.activeGM?.id !== game.user?.id) return;
  const runner = new MigrationRunner({
    getSetting,
    setSetting,
    // On a fatal abort. Informational only: the runner has kept existing data, and the GM repairs
    // and reloads; there is no same-pass retry.
    promptRecovery: (context) => fabricate._promptMigrationRecovery(context),
  });
  const summary = await runner.run();
  const localize = (key, data) =>
    data ? game.i18n?.format?.(key, data) : game.i18n?.localize?.(key);
  if (reportDeferralOrAbort(summary, localize)) {
    if (summary?.deferred === true) reportGatheringSystemRules(summary, localize);
    return;
  }
  reportEarlyVersionNotices(summary, localize);
  reportLaterVersionNotices(summary, localize);
  reportWorldScopeNotices(summary, localize);
  // After the pass: a system a released build made after a downgrade, which stores no mode.
  const gatheringModeReport = await electUnelectedGatheringSystems({
    getSetting,
    setSetting,
    craftingSystemCorpus: runner.craftingSystemCorpus,
  }).catch((error) =>
    console.error('Fabricate | the gathering mode election could not be saved', error)
  );
  if (gatheringModeReport) reportWorldScopeNotices({ gatheringModeReport }, localize);
}

/** GM-only and never throwing: the console guidance and abort notice have already fired. */
export async function promptMigrationRecovery(context) {
  try {
    if (!game.user?.isGM) return;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait && !DialogV2?.prompt) return;

    const localize = (key, data) =>
      data ? (game.i18n?.format?.(key, data) ?? key) : (game.i18n?.localize?.(key) ?? key);
    const config = buildMigrationRecoveryPrompt(context, localize);

    const buttons = config.buttons.map((button) => ({
      action: button.action,
      label: button.label,
      default: button.default,
    }));

    // Both choices are informational; closing the dialog equals keeping the data.
    await DialogV2.wait({
      window: { title: config.title },
      content: config.content,
      buttons,
      default: config.default,
      rejectClose: false,
    });
  } catch (error) {
    console.warn(
      `Fabricate | Failed to present migration recovery prompt: ${error?.message ?? error}`
    );
  }
}
