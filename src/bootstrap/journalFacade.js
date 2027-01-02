/**
 * The journal half of the `game.fabricate` facade: the run-command edge, the world-time reads and
 * the listing projector. Method shorthand, for the reason `./gatheringFacade.js` states.
 */

import {
  TOOL_IMAGE_SENTINEL,
  linkedComponentFor,
  resolveToolDisplayImage,
  resolveToolDisplayName,
} from '../models/toolDisplay.js';
import {
  affordsCurrencySpends,
  buildCurrencyAffordProbe,
  buildCurrencySpendsAffordProbe,
} from '../systems/currencyAffordance.js';
import { buildCurrencyBalanceProbe } from '../systems/currencyBalanceProbe.js';
import {
  daysPerYearFromCalendar,
  hoursPerDayFromCalendar,
  minutesPerHourFromCalendar,
  secondsPerDayFromCalendar,
} from '../systems/foundryCalendar.js';
import { gatheringAwardChoiceClaimability } from '../systems/gatheringAwardChoiceSettle.js';
import { runtimeTaskMode } from '../systems/gatheringResolutionMode.js';
import { authorityUnavailableRefusal } from '../systems/journalRunCommands.js';
import { resolvedComponentsFor, resolvedToolsFor } from '../systems/scopedEntityReads.js';
import { withStationPresence } from '../systems/stationPresence.js';
import { actorSupplies } from '../ui/presenters/iterative/iterativeSupply.js';
import { durationToSeconds } from '../ui/presenters/runJournalActions.js';
import { RunJournalBuilder } from '../ui/presenters/RunJournalBuilder.js';
import { findById, getDefinitionIndex } from '../utils/definitionIndex.js';
import { findMatchingComponent, resolveItemEssences } from '../utils/essenceResolver.js';

import {
  getBarSelectableActors,
  localizeGathering,
  getGatheringEngine,
} from './gatheringRuntime.js';
import { gatheringRunToolsMissing } from './journalGatheringTools.js';

/** The active-GM predicate Native Reconciliation's command and projection share; fails closed. */
export function isActiveJournalGM() {
  const userId = game.user?.id;
  return Boolean(userId) && userId === game.users?.activeGM?.id;
}

/**
 * The Journal's currency reads over the engine's `seams()`: the per-option probe, the selection's
 * aggregate, the resolver's joint purse predicate, and the balance a band's currency part reads.
 */
export function journalCurrencyReads(seams) {
  return {
    affordCurrency: ({ actor, recipe, match }) =>
      buildCurrencyAffordProbe(actor, recipe, seams())(match),
    affordCurrencySpends: ({ actor, recipe, currencySpends }) =>
      affordsCurrencySpends(actor, recipe, currencySpends, seams()),
    currencySpendsProbe: ({ actor, recipe }) =>
      buildCurrencySpendsAffordProbe(actor, recipe, seams()),
    currencyBalance: ({ actor, recipe }) => buildCurrencyBalanceProbe(actor, recipe, seams()),
  };
}

/**
 * The Journal projector's seams, over `recipeManager`: the shared one or a station view. A
 * gathering run's Tool readiness consults the same `presentTools` the station view carries.
 */
function createRunJournalBuilder(facade, recipeManager, presentTools = null) {
  return new RunJournalBuilder({
    craftingRunManager: facade.craftingRunManager,
    salvageRunManager: facade.salvageRunManager,
    gatheringRunSource: facade.gatheringRunManager,
    recipeManager,
    resolutionModeService: facade.resolutionModeService,
    recipeVisibility: facade.recipeVisibilityService,
    getSystem: (systemId) => facade.craftingSystemManager?.getSystem(systemId) ?? null,
    getTool: (systemId, toolId) => facade._resolveJournalTool(systemId, toolId),
    getGatheringTask: (environmentId, taskId) =>
      facade._resolveJournalGatheringTask(environmentId, taskId),
    // Consulted only for a GM viewer; a player sees the generic blind label.
    getGatheringBlindSecret: (runId) => facade.gatheringBlindRunStore?.get(runId) ?? null,
    // History names a blind task only once the reveal policy disclosed it, never because the
    // viewer owns the actor; the engine makes the chat card's identical decision.
    isGatheringIdentityHidden: (args) =>
      getGatheringEngine()?.isHistoricalBlindIdentityHidden?.(args) === true,
    getResultItem: (itemUuid) => facade._resolveJournalResultItem(itemUuid),
    getComponent: (systemId, componentId) => facade._resolveJournalComponent(systemId, componentId),
    getViewer: () => game.user,
    isActiveGM: isActiveJournalGM,
    localize: (key, data) => localizeGathering(key, data),
    nowWorldTime: () => facade.getWorldTime(),
    // Unread here, but the snapshot must match every other pass's.
    resolveComponentForItem: findMatchingComponent,
    getComponentSourceActors: ({ actor, run }) => {
      const uuids = Array.isArray(run?.componentSourceActorUuids)
        ? run.componentSourceActorUuids
        : [];
      const sources = uuids.map((uuid) => globalThis.fromUuidSync?.(uuid) ?? null).filter(Boolean);
      if (sources.length > 0) return sources;
      return actor ? [actor] : [];
    },
    resolveItemEssences: ({ item, recipe }) => {
      const system = facade.craftingSystemManager?.getSystem(recipe?.craftingSystemId);
      return resolveItemEssences(
        item,
        resolvedComponentsFor(system),
        recipe?.craftingSystemId,
        findMatchingComponent
      );
    },
    ...journalCurrencyReads(() => facade.craftingEngine?._currencySeams?.() ?? {}),
    getDismissedRunKeys: ({ actorUuid, viewerId }) =>
      facade.getDismissedJournalRunKeys({ actorUuid, viewerId }),
    getJournalActionAvailability: () => facade.getJournalRunAuthorityAvailability(),
    // The settle's own claimability, so a tile is disabled exactly when a pick would refuse.
    getAwardChoiceClaimability: ({ run, actor, runType }) =>
      (runType === 'gathering'
        ? gatheringAwardChoiceClaimability(getGatheringEngine(), run, actor)
        : facade.craftingEngine?.awardChoiceClaimability?.(run, actor)) ?? (() => null),
    gatheringToolsMissing: ({ actor, run }) =>
      gatheringRunToolsMissing({
        engine: getGatheringEngine(),
        craftingSystemManager: facade.craftingSystemManager,
        actor,
        run,
        presentTools,
      }),
  });
}

export const journalFacade = {
  /**
   * Submit a current-lifecycle operation through active-GM authority. Actor UUIDs address this
   * boundary, whose GM handler rechecks the attested sender's ownership; the player crafting
   * facades keep actor ids. A timeout is an unknown response, not failure and not permission to
   * replay. A start uses an empty runId and revision zero; alchemy uses runType `crafting`.
   * `options` must be forwarded: it carries `interactive`, without which a checked craft waits
   * forever.
   */
  executeJournalRunCommand(command, options) {
    this._requireReady();
    return (
      this.journalRunCommands?.executeJournalRunCommand(command, options) ??
      Promise.resolve(authorityUnavailableRefusal())
    );
  },

  /** Hide a terminal entry for this user, keeping actor history; the write can reject. */
  dismissJournalRun(options) {
    this._requireReady();
    return (
      this.journalRunCommands?.dismissJournalRun(options) ??
      Promise.resolve(authorityUnavailableRefusal())
    );
  },

  /** This user's hidden native run keys for one actor; a different viewer gets an empty set. */
  getDismissedJournalRunKeys(options) {
    return this.journalRunCommands?.getDismissedJournalRunKeys(options) ?? new Set();
  },

  /**
   * Ensure the private run-authority ledger exists, as the active GM. Idempotent: an existing
   * ledger is returned rather than refused, boot recovery and the command path already provision
   * automatically, and it never clears a retained execution claim.
   */
  setupJournalRunAuthority() {
    return (
      this.journalRunCommands?.setupJournalRunAuthority() ??
      Promise.resolve(authorityUnavailableRefusal())
    );
  },

  /**
   * Record a disposition for an exact retained claim, as the active GM, after confirming no
   * other GM realm is executing and checking actual receipts; planned amounts prove nothing.
   * `claimId` is the `journalRunClaimId` flag on the ledger's `FabRunAuthority1` page, never a
   * page or run id. It releases authority only: no replay, compensation or rollback, the request
   * stays non-replayable and an uncertain run effect stays recovery-required.
   */
  reconcileJournalRunAuthority(options) {
    return (
      this.journalRunCommands?.reconcileJournalRunAuthority(options) ??
      Promise.resolve(authorityUnavailableRefusal())
    );
  },

  /**
   * Native Reconciliation, as the active GM: archive an uncertain legacy crafting or salvage run
   * `cancelled` with a `reconciled` or `abandoned` disposition and an optional note readable by
   * everyone permitted on the actor. It replays, undoes and refunds nothing.
   */
  reconcileUncertainJournalRun(options) {
    return (
      this.journalRunReconciliation?.reconcileUncertainJournalRun(options) ??
      Promise.resolve(authorityUnavailableRefusal())
    );
  },

  /**
   * Calendar components plus `daysPerYear` where derivable, for the pure `worldTimeLabel`, and the
   * calendar's `hoursPerDay` and `minutesPerHour` for the time-of-day bar.
   */
  getWorldTimeComponents(worldTime = this.getWorldTime()) {
    const calendar = game.time?.calendar ?? null;
    if (typeof calendar?.timeToComponents !== 'function') return null;
    try {
      const components = calendar.timeToComponents(Number(worldTime) || 0);
      if (!components || typeof components !== 'object') return null;
      const daysPerYear = daysPerYearFromCalendar(calendar);
      if (daysPerYear !== null) components.daysPerYear = daysPerYear;
      components.secondsPerDay = secondsPerDayFromCalendar(calendar);
      components.hoursPerDay = hoursPerDayFromCalendar(calendar);
      components.minutesPerHour = minutesPerHourFromCalendar(calendar);
      return components;
    } catch {
      return null;
    }
  },

  _getRunJournalBuilder() {
    this._runJournalBuilder ??= createRunJournalBuilder(this, this.recipeManager);
    return this._runJournalBuilder;
  },

  /** The cached builder, or one over a per-call station presence view when `presentTools` names one. */
  _journalBuilderFor(presentTools = null) {
    const recipeManager = withStationPresence(this.recipeManager, presentTools);
    return recipeManager === this.recipeManager
      ? this._getRunJournalBuilder()
      : createRunJournalBuilder(this, recipeManager, presentTools);
  },

  /**
   * A Journal Tool's name and image, by the shared Tool display precedence. The snapshot rung is
   * load-bearing: an item-sourced Tool has a null `componentId`, so without it the raw id prints.
   */
  _resolveJournalTool(systemId, toolId) {
    const system = this.craftingSystemManager?.getSystem(systemId);
    if (!system || !toolId) return null;
    const tool = resolvedToolsFor(system).find((entry) => entry?.id === toolId);
    if (!tool) return null;
    const component = linkedComponentFor(tool, resolvedComponentsFor(system));
    const img = resolveToolDisplayImage(tool, component);
    return {
      id: tool.id,
      name: resolveToolDisplayName(tool, component, tool.id),
      // The Journal draws its own default artwork.
      img: img === TOOL_IMAGE_SENTINEL ? null : img,
    };
  },

  /** Only the composed environment carries the authored name and image; null keeps the raw id. */
  _resolveJournalGatheringTask(environmentId, taskId) {
    if (!environmentId || !taskId) return null;
    const environment = getGatheringEngine()?._findEnvironment?.(environmentId);
    const tasks = Array.isArray(environment?.tasks) ? environment.tasks : [];
    const task =
      getGatheringEngine()?.richState?.snapshotlessRunTask?.(environment, null, { taskId }) ??
      tasks.find((entry) => entry?.id === taskId);
    return task ? { name: task.name, img: task.img, resolutionMode: runtimeTaskMode(task) } : null;
  },

  /** Labels history written before awards captured name and img. Best-effort and synchronous. */
  _resolveJournalResultItem(itemUuid) {
    if (!itemUuid || typeof fromUuidSync !== 'function') return null;
    let doc = null;
    try {
      doc = fromUuidSync(itemUuid);
    } catch {
      // An unresolvable uuid keeps the raw-id fallback.
    }
    return doc ? { name: doc.name ?? null, img: doc.img ?? null } : null;
  },

  /** A salvage run's title, and the fallback for a result that captured neither field. */
  _resolveJournalComponent(systemId, componentId) {
    if (!systemId || !componentId) return null;
    const system = this.craftingSystemManager?.getSystem(systemId);
    const component = findById(getDefinitionIndex(resolvedComponentsFor(system)), componentId);
    return component ? { name: component.name ?? null, img: component.img ?? null } : null;
  },

  /** The remembered id among the bar-selectable actors, else the first of them. */
  _resolveJournalActor(rememberedActorId) {
    const selectable = getBarSelectableActors({ viewer: game.user });
    if (selectable.length === 0) return null;
    if (rememberedActorId) {
      const wanted = String(rememberedActorId);
      const match = selectable.find((actor) => actor?.id === wanted || actor?.uuid === wanted);
      if (match) return match;
    }
    return selectable[0];
  },

  /**
   * The unified Journal listing, through the same remembered-actor seam as the gathering listing,
   * with `sessionSupplies`, the actor's supply per enabled iterative-mode system. An Active Canvas
   * Tool `presentTools` answers stage Tool readiness for this listing only.
   */
  listJournalForActor(options = {}) {
    this._requireReady();
    const { rememberedActorId } = this._withRememberedActorDefault(options);
    const actor = this._resolveJournalActor(rememberedActorId);
    const builder = this._journalBuilderFor(options.presentTools);
    const sessionSupplies = actorSupplies({
      actor,
      systems: this.craftingSystemManager?.getSystems?.(),
      toSeconds: durationToSeconds,
    });
    return { ...builder.buildListing({ actor, viewer: game.user }), sessionSupplies };
  },
};
