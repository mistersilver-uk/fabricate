/**
 * The Foundry edge of the region-first interactable model: one singleton wiring `dropCanvasData`,
 * the region enter/exit seam, the `controlToken` re-trigger and the keybinding to the pure modules
 * that hold every decision. Every Foundry global this feature reads is read here.
 */

import { getSetting, SETTING_KEYS } from '../config/settings.js';
import { resolvedComponentsFor, resolvedToolsFor } from '../systems/scopedEntityReads.js';
import { getFabricateAppClass, getInteractionPromptAppClass } from '../ui/appFactory.js';

import { promptDropEnvironment } from './environmentDialog.js';
import { interactWithExtension, refreshExtensionPrompt } from './extensionInteract.js';
import { createExtensionMarkerSync } from './extensionMarkerSync.js';
import { buildInteractableDragPayload } from './interactableDragPayload.js';
import { interactableExtensions } from './interactableExtensions.js';
import {
  denialMessage,
  openGrant as openGrantLocally,
  requestActivation,
  validateAndGrant as validateActivationAndGrant,
} from './interactableGrant.js';
import { resolveItemUuidToTool } from './interactableItemResolution.js';
import {
  canControlActor,
  dropPoint,
  gridSizeFrom,
  iconTextureFor,
  screenCenterToScene,
  shouldPromptForEnter,
  tokenInsideRegion,
  viewCenterFrom,
} from './interactablePredicates.js';
import {
  classifyInteractableDrop,
  isExtensionDrop,
  parseInteractableSourceUuid,
} from './interactableResolution.js';
import { INTERACTABLE_SOCKET } from './interactableSocket.js';
import {
  buildRegionSpawnRequest as buildSpawnRequest,
  spawnGatheringTask as spawnTask,
  spawnInteractableRegion as spawnRegion,
} from './interactableSpawner.js';
import {
  interactHere,
  onRegionEnter as raiseEnterPrompt,
  onRegionExit as dismissExitPrompt,
  promptForTokenInsideRegion as promptInsideRegion,
  repromptAfterClose,
} from './regionEnterPrompt.js';
import {
  regionEnvironmentIdsAtPoint,
  interactableBehaviorsContainingToken,
} from './regionHitTest.js';
import { isInteractableRegionBehavior } from './regions/interactableRegionFlags.js';

const INTERACT_KEYBINDING = 'fabricateInteractHere';

/**
 * Every collaborator below is a function resolved at call time, never at construction: this
 * singleton is built during page parse, before `game`, `canvas`, `ui.notifications` and `game.time`
 * exist. Each re-entry thunk goes through the manager method, so a patched method still wins.
 */
function spawnCollaborators(manager) {
  return {
    scene: () => globalThis.canvas?.scene,
    createRegion: (scene, data) => scene.createEmbeddedDocuments('Region', [data]),
    // Resolved in-call, so an `init`- or `setup`-time `CONFIG.Tile.documentClass` override wins.
    createTile: async (scene, data) => {
      const TileDocument =
        globalThis.foundry?.documents?.TileDocument ?? globalThis.CONFIG?.Tile?.documentClass;
      if (TileDocument?.create) return (await TileDocument.create(data, { parent: scene })) ?? null;
      const [created] = (await scene.createEmbeddedDocuments?.('Tile', [data])) ?? [];
      return created ?? null;
    },
    deleteRegion: (regionDoc) => regionDoc?.delete?.(),
    updateBehavior: (behavior, update) => behavior.update(update),
    buildRegionSpawnRequest: (...args) => manager._buildRegionSpawnRequest(...args),
    gridSize: () => manager._gridSize(),
    iconTexture: (classification) => manager._resolveIconTexture(classification),
    resolutionDeps: () => manager._resolutionDeps(),
    listEnvironments: (systemId) => manager._systemEnvironments(systemId),
    regionEnvironmentIdsAtPoint: (args) => manager._regionEnvironmentIdsAtPoint(args),
    promptDropEnvironment: (args) => manager._promptDropEnvironment(args),
    notifySpawnFailure: () => manager._notifySpawnFailure(),
    notifyInfo: (message) => globalThis.ui?.notifications?.info?.(message),
    localize: (key) => globalThis.game?.i18n?.localize?.(key),
    formatMessage: (key, data) => globalThis.game?.i18n?.format?.(key, data),
    spawnInteractableRegion: (request) => manager._spawnInteractableRegion(request),
  };
}

/** Has this client turned its canvas off? It then views no scene, and still gets region events. */
const canvasIsOff = () => globalThis.game?.settings?.get?.('core', 'noCanvas') === true;

function promptCollaborators(manager) {
  return {
    getPromptAppClass: () => manager._getPromptAppClass?.(),
    currentUser: () => globalThis.game?.user,
    currentUserId: () => globalThis.game?.user?.id ?? null,
    viewedScene: () => globalThis.canvas?.scene,
    viewsScene: (sceneId) =>
      canvasIsOff() || String(globalThis.canvas?.scene?.id ?? '') === String(sceneId ?? ''),
    getScene: (sceneId) => globalThis.game?.scenes?.get?.(String(sceneId)),
    controlledTokens: () => globalThis.canvas?.tokens?.controlled ?? [],
    requestActivation: (...args) => manager._requestActivation(...args),
    behaviorsContainingToken: (token) =>
      interactableBehaviorsContainingToken({
        scene: canvasIsOff() ? (token?.document ?? token)?.parent : globalThis.canvas?.scene,
        token,
        isInteractableBehavior: isInteractableRegionBehavior,
      }),
    promptForTokenInsideRegion: (token) => manager._promptForTokenInsideRegion(token),
    describeExtensionPrompt: (ids, ctx) => interactableExtensions.describePrompt(ids, ctx),
    pressExtension: (args) => manager._interactExtension(args),
    trackExtensionPrompt: (shown) => {
      manager._extensionPrompt = shown;
    },
    trackedExtensionPrompt: () => manager._extensionPrompt,
  };
}

/** What pressing or refreshing an Extension Interactable's prompt reads, over the prompt seams. */
function extensionCollaborators(manager) {
  const grant = manager._grantDeps;
  return {
    ...manager._promptDeps,
    resolveBehavior: (ref) => manager._resolveBehavior(ref),
    worldTime: () => grant.worldTime(),
    canControlActor: (...args) => grant.canControlActor(...args),
    tokenInside: (behavior, actorId) => grant.tokenInside(behavior, actorId),
    notifyWarn: (message) => grant.notifyWarn(message),
    localize: (key) => grant.localize(key) ?? key,
    onClose: (args) => manager._repromptAfterInteractableClose(args),
    interactExtension: (ids, ctx) => interactableExtensions.interact(ids, ctx),
  };
}

function grantCollaborators(manager) {
  return {
    getAppClass: () => manager._getAppClass?.(),
    resolveBehavior: (request) => manager._resolveBehavior(request),
    emit: (payload) => globalThis.game?.socket?.emit?.(INTERACTABLE_SOCKET, payload),
    isActiveGM: () => globalThis.game?.user === globalThis.game?.users?.activeGM,
    hasActiveGM: () => !!globalThis.game?.users?.activeGM,
    currentUserId: () => globalThis.game?.user?.id ?? null,
    worldTime: () => Number(globalThis.game?.time?.worldTime || 0),
    getUser: (userId) => globalThis.game?.users?.get?.(String(userId ?? '')),
    canControlActor: (...args) => manager._userCanControlActor(...args),
    sourceExists: (system) => manager._sourceExists(system),
    environmentExists: (environmentId) => manager._environmentExists(environmentId),
    tokenInside: (...args) => manager._tokenInsideRegion(...args),
    resolutionDeps: () => manager._resolutionDeps(),
    notifyWarn: (message) => globalThis.ui?.notifications?.warn?.(message),
    localize: (key) => globalThis.game?.i18n?.localize?.(key),
    now: () => Date.now(),
    onGrantClose: (args) => manager._repromptAfterInteractableClose(args),
    validateAndGrant: (request) => manager.validateAndGrant(request),
    openGrant: (payload) => manager.openGrant(payload),
  };
}

class InteractableManager {
  constructor({
    getAppClass = getFabricateAppClass,
    getPromptAppClass = getInteractionPromptAppClass,
    regionEnvironmentIdsAtPoint: regionHitTest = regionEnvironmentIdsAtPoint,
    promptDropEnvironment: promptEnvironment = promptDropEnvironment,
  } = {}) {
    this._getAppClass = getAppClass;
    this._getPromptAppClass = getPromptAppClass;
    this._regionEnvironmentIdsAtPoint = regionHitTest;
    this._promptDropEnvironment = promptEnvironment;
    this._spawnDeps = spawnCollaborators(this);
    this._promptDeps = promptCollaborators(this);
    this._grantDeps = grantCollaborators(this);
    this._extensionDeps = extensionCollaborators(this);
    this._extensionMarkers = createExtensionMarkerSync({
      scenes: () => globalThis.game?.scenes,
      isActiveGM: () => {
        const active = globalThis.game?.users?.activeGM;
        return Boolean(active) && globalThis.game?.user?.id === active.id;
      },
      update: (scene, documentName, updates) =>
        scene.updateEmbeddedDocuments(documentName, updates),
    });
    // Bind hook bodies once so they can be added/removed by identity.
    this._onDrop = this._onDrop.bind(this);
    this._onControlToken = this._onControlToken.bind(this);
  }

  /** Install the canvas hooks at `ready`. Idempotent. */
  register() {
    if (this._registered) return;
    const hooks = globalThis.Hooks;
    if (hooks?.on) {
      hooks.on('dropCanvasData', this._onDrop);
      // A token already inside a region on scene load never fires `tokenEnter`; control does.
      hooks.on('controlToken', this._onControlToken);
    }
    this._subscribeExtensionPrompt();
    this._registered = true;
  }

  /**
   * Keep a showing Extension Interactable prompt true to its row and kind: re-read it when a kind
   * refreshes or (un)registers, the canvas changes scene, or a behaviour changes.
   * All but a changed behaviour also reconcile the markers. Answers the unsubscribe.
   */
  _subscribeExtensionPrompt() {
    const prompt = (scope) => this._refreshExtensionPrompt(scope);
    const all = () => prompt({});
    const refresh = (scope) => {
      prompt(scope);
      this._extensionMarkers.schedule(scope);
    };
    const kinds = () => {
      all();
      this._extensionMarkers.schedule({});
    };
    const hooks = globalThis.Hooks;
    // No delete hook: a native delete is left to Foundry, and a press on a gone row opens nothing.
    const handlers = { canvasReady: kinds, updateRegionBehavior: all };
    const ids = hooks?.on
      ? Object.entries(handlers).map(([name, handler]) => [name, hooks.on(name, handler)])
      : [];
    const stops = [
      interactableExtensions.subscribeRefresh(refresh),
      interactableExtensions.subscribeKinds(kinds),
    ];
    return () => {
      for (const stop of stops) stop();
      for (const [name, id] of ids) hooks.off?.(name, id);
    };
  }

  /** Register "Fabricate: interact here" from `init`, as core refuses it later. Idempotent. */
  registerKeybinding() {
    const keybindings = globalThis.game?.keybindings;
    if (this._keybindingRegistered || typeof keybindings?.register !== 'function') return;
    try {
      keybindings.register('fabricate', INTERACT_KEYBINDING, {
        name: 'FABRICATE.Canvas.Interactable.Keybinding.Name',
        hint: 'FABRICATE.Canvas.Interactable.Keybinding.Hint',
        editable: [{ key: 'KeyE' }],
        // Consume the key only when a prompt was raised: core `ascend` shares KeyE.
        onDown: () => this._interactHere() === true,
        restricted: false,
      });
      this._keybindingRegistered = true;
    } catch (error) {
      console.warn('Fabricate | Could not register the interact keybinding.', error);
    }
  }

  /** `dropCanvasData`: false suppresses Foundry's drop (GM-only); undefined lets it through. */
  _onDrop(_canvas, data) {
    const isGM = globalThis.game?.user?.isGM === true;
    // A player's drop of a kind's entry is refused before its companion is asked for entries.
    if (!isGM && isExtensionDrop(data)) return this._refuseDrop();
    const classification = classifyInteractableDrop(data, this._resolutionDeps());
    if (!classification) return; // not ours — let Foundry handle it.
    if (!isGM) return this._refuseDrop();

    const point = dropPoint(data);
    // The browser's "Region only" action sets `visualMode:'none'`; a drag defaults to 'marker'.
    const visualMode = data?.fabricate?.visualMode === 'none' ? 'none' : 'marker';
    if (classification.interactableType === 'extension') {
      void this._spawnExtension({ classification, point, visualMode });
      return false;
    }
    if (classification.interactableType !== 'gatheringTask') {
      const spawnRequest = this._buildRegionSpawnRequest({ classification, point, visualMode });
      void this._spawnInteractableRegion(spawnRequest);
      return false;
    }

    // Alt held during the drop forces the GM dialog (override tiers 1 + 2).
    const forceDialog =
      data?.altKey === true || globalThis.game?.keyboard?.isModifierActive?.('Alt') === true;
    void this._spawnGatheringTask({ classification, point, forceDialog, visualMode });
    return false; // suppress Foundry's default item-drop handling.
  }

  /** A recognized drop from a player: spawning is GM-only, so warn and suppress Foundry's drop. */
  _refuseDrop() {
    globalThis.ui?.notifications?.warn?.(
      globalThis.game?.i18n?.localize?.('FABRICATE.Canvas.Interactable.GMOnlySpawn') ??
        'Only a GM can place Fabricate interactables on the canvas.'
    );
    return false;
  }

  /** Click-to-place a11y fallback: the same payload through {@link _onDrop} at the view centre. */
  placeInteractableAtViewCenter(request = {}) {
    const payload = buildInteractableDragPayload(request);
    if (!payload) return false;
    const center = this._viewCenter();
    return this._onDrop(globalThis.canvas, { ...payload, x: center.x, y: center.y }) === false;
  }

  _buildRegionSpawnRequest(args = {}) {
    return buildSpawnRequest(args, this._spawnDeps);
  }
  async _spawnGatheringTask(args) {
    return spawnTask(args, this._spawnDeps);
  }
  async _spawnInteractableRegion(spawnRequest) {
    return spawnRegion(spawnRequest, this._spawnDeps);
  }
  /** An Interactable Kind's entry: no environment step, and the GM is told where it went. */
  async _spawnExtension({ classification, point, visualMode }) {
    const spawnRequest = this._buildRegionSpawnRequest({ classification, point, visualMode });
    const regionDoc = await this._spawnInteractableRegion(spawnRequest);
    if (!regionDoc) return null;
    const i18n = globalThis.game?.i18n;
    const data = { name: classification.entry.name, scene: regionDoc.parent?.name ?? '' };
    const key = spawnRequest.tile?.hidden
      ? 'FABRICATE.Canvas.Interactable.ExtensionPlacedHidden'
      : 'FABRICATE.Canvas.Interactable.ExtensionPlaced';
    globalThis.ui?.notifications?.info?.(i18n?.format?.(key, data) ?? key);
    return regionDoc;
  }

  onRegionEnter(event, behavior) {
    raiseEnterPrompt(event, behavior, this._promptDeps);
  }
  onRegionExit(event, behavior) {
    dismissExitPrompt(event, behavior, this._promptDeps);
  }
  /** `controlToken` re-trigger for a token already inside, which `tokenEnter` never fires for. */
  _onControlToken(tokenPlaceable, controlled) {
    if (controlled !== true) return;
    this._promptForTokenInsideRegion(tokenPlaceable);
  }
  _interactHere() {
    return interactHere(this._promptDeps);
  }
  _promptForTokenInsideRegion(tokenPlaceable) {
    return promptInsideRegion(tokenPlaceable, this._promptDeps);
  }
  _repromptAfterInteractableClose(args = {}) {
    repromptAfterClose(args, this._promptDeps);
  }
  _interactExtension(args = {}) {
    return interactWithExtension(args, this._extensionDeps);
  }
  _refreshExtensionPrompt(scope = {}) {
    refreshExtensionPrompt(scope, this._extensionDeps);
  }

  _requestActivation(behavior, ctx = {}) {
    requestActivation(behavior, ctx, this._grantDeps);
  }
  async validateAndGrant(request) {
    return validateActivationAndGrant(request, this._grantDeps);
  }
  openGrant(payload) {
    openGrantLocally(payload, this._grantDeps);
  }
  /** Local-user body for `interactableActivationDenied`: warn WHY. No-throw. */
  notifyActivationDenied(reason) {
    this._grantDeps.notifyWarn(denialMessage(reason, this._grantDeps));
  }

  _resolveBehavior({ sceneId, regionId, behaviorId } = {}) {
    const scene = globalThis.game?.scenes?.get?.(String(sceneId ?? ''));
    const region = scene?.regions?.get?.(String(regionId ?? ''));
    return region?.behaviors?.get?.(String(behaviorId ?? '')) ?? null;
  }
  _shouldPromptForEnter(event, token) {
    return shouldPromptForEnter({ event, token, currentUser: globalThis.game?.user });
  }
  _userCanControlActor(userId, actorId) {
    if (!actorId) return false;
    return canControlActor({
      actor: globalThis.game?.actors?.get?.(String(actorId)) ?? null,
      user: globalThis.game?.users?.get?.(String(userId ?? '')) ?? null,
    });
  }
  _sourceExists(system) {
    const parsed = parseInteractableSourceUuid(system?.sourceUuid);
    if (!parsed) return false;
    const deps = this._resolutionDeps();
    return parsed.interactableType === 'tool'
      ? deps.getTool({ systemId: parsed.systemId, toolId: parsed.referenceId }) != null
      : deps.getTask({ systemId: parsed.systemId, taskId: parsed.referenceId }) != null;
  }

  _gatheringEnvironments() {
    const stored = globalThis.game?.fabricate?.getGatheringEnvironmentStore?.()?.list?.() ?? [];
    return Array.isArray(stored) ? stored : [];
  }
  _environmentExists(environmentId) {
    if (!environmentId) return false;
    return this._gatheringEnvironments().some((env) => String(env?.id) === String(environmentId));
  }
  /** The environments of one crafting system, as `{ id, name }` rows. */
  _systemEnvironments(systemId) {
    return this._gatheringEnvironments()
      .filter((env) => String(env?.craftingSystemId ?? '') === String(systemId))
      .map((env) => ({ id: String(env.id), name: String(env.name ?? env.id) }));
  }

  /**
   * Runs on the active GM's client for every player request, so it may execute against a scene that
   * client is not viewing and nothing canvas-rendered may be consulted (requirement 6).
   */
  _tokenInsideRegion(behavior, actorId, _userId) {
    return tokenInsideRegion({ behavior, actorId });
  }
  _notifySpawnFailure() {
    globalThis.ui?.notifications?.warn?.(
      globalThis.game?.i18n?.localize?.('FABRICATE.Canvas.Interactable.SpawnFailed') ??
        'Failed to place the Fabricate interactable on the canvas.'
    );
  }

  _viewCenter() {
    return viewCenterFrom({
      stageCenter: globalThis.canvas?.stage ? this._screenCenterToScene() : null,
      dimensions: globalThis.canvas?.scene?.dimensions ?? globalThis.canvas?.dimensions ?? null,
    });
  }
  _screenCenterToScene() {
    return screenCenterToScene({
      stage: globalThis.canvas?.stage,
      PointClass: globalThis.PIXI?.Point,
      width: globalThis.window?.innerWidth ?? 0,
      height: globalThis.window?.innerHeight ?? 0,
    });
  }
  _resolveIconTexture(classification) {
    const isTool = classification?.interactableType === 'tool';
    const systemManager = isTool ? globalThis.game?.fabricate?.getCraftingSystemManager?.() : null;
    const system = systemManager?.getSystem?.(classification?.systemId);
    return iconTextureFor({ classification, components: resolvedComponentsFor(system) });
  }
  _gridSize() {
    const canvas = globalThis.canvas;
    return gridSizeFrom(canvas?.scene?.grid?.size, canvas?.grid?.size, canvas?.dimensions?.size);
  }

  _resolutionDeps() {
    const systemManager = globalThis.game?.fabricate?.getCraftingSystemManager?.();
    return {
      getTool: ({ systemId, toolId }) =>
        resolvedToolsFor(systemManager?.getSystem?.(systemId)).find(
          (tool) => tool?.id === toolId
        ) ?? null,
      getComponents: ({ systemId }) => resolvedComponentsFor(systemManager?.getSystem?.(systemId)),
      getTask: ({ systemId, taskId }) =>
        this._readLibraryTasks(systemId).find((task) => task?.id === taskId) ?? null,
      getExtensionEntry: (ids) => interactableExtensions.findEntry(ids),
      resolveItemUuidToTool: (uuid) =>
        resolveItemUuidToTool(uuid, {
          resolveItem: (id) => globalThis.fromUuidSync?.(id) ?? null,
          getSystems: () => systemManager?.getSystems?.() ?? [],
        }),
    };
  }
  _readLibraryTasks(systemId) {
    if (!systemId) return [];
    const tasks = getSetting(SETTING_KEYS.GATHERING_CONFIG)?.systems?.[systemId]?.tasks;
    return Array.isArray(tasks) ? tasks : [];
  }

  _registered = false;
  _keybindingRegistered = false;
  _extensionPrompt = null;
}

/** The shared singleton, exposed as a static so callers use `InteractableManager.instance`. */
InteractableManager.instance = new InteractableManager();

export { InteractableManager };
export default InteractableManager;
export { parseInteractableSourceUuid } from './interactableResolution.js';
