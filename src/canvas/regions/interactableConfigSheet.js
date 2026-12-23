/**
 * Sheet registration and tile-discoverability decisions for the GM Interactable config panel,
 * kept pure so the live `DocumentSheetConfig.registerSheet` call and the HUD hook in `main.js`
 * stay thin.
 * The registered sheet subclasses the CORE `RegionBehaviorConfig`, because the rich
 * `InteractableConfigApp` is not a DocumentSheet: registering it would leave `behavior.sheet`
 * unresolvable and the edit pencil dead, so the panel is reached from the Tile/Token HUD entry.
 */

import { EXTENSION_INTERACTABLE_TYPE } from './extensionInteractableIdentity.js';
import {
  INTERACTABLE_BEHAVIOR_SUBTYPE,
  INTERACTABLE_TYPES,
  readLinkedVisualRef,
  isInteractableVisual,
} from './interactableRegionFlags.js';

const TYPE_PATH = 'system.interactableType';
const EXTENSION_PATH = 'system.extension';
// The identity an Extension Interactable's sheet never shows: its placement sets it.
const EXTENSION_HIDDEN_PATHS = Object.freeze([
  TYPE_PATH,
  'system.sourceUuid',
  'system.systemId',
  'system.toolId',
  'system.taskId',
  'system.environmentId',
  'system.taskNodeLink',
  'system.node',
]);

/**
 * PURE. The core sheet's form nodes without the `extension` fields. A tool or task row's type
 * select offers only the library types, and an extension row shows none of its identity fields.
 */
export function filterInteractableSheetFields(fieldsets, system) {
  const isExtension = system?.interactableType === EXTENSION_INTERACTABLE_TYPE;
  const keep = (node) => {
    const path = String(node?.field?.fieldPath ?? '');
    if (path === EXTENSION_PATH || path.startsWith(`${EXTENSION_PATH}.`)) return false;
    return !(isExtension && EXTENSION_HIDDEN_PATHS.includes(path));
  };
  const narrow = (node) =>
    !isExtension && node?.field?.fieldPath === TYPE_PATH
      ? { ...node, field: withChoices(node.field, INTERACTABLE_TYPES) }
      : node;
  return (Array.isArray(fieldsets) ? fieldsets : [])
    .map((node) =>
      Array.isArray(node?.fields) ? { ...node, fields: node.fields.filter(keep).map(narrow) } : node
    )
    .filter((node) => (Array.isArray(node?.fields) ? node.fields.length > 0 : keep(node)));
}

// The field itself, its `choices` alone shadowed, so its path, label and input type stay its own.
function withChoices(field, choices) {
  return Object.create(field, { choices: { value: [...choices], enumerable: true } });
}

/**
 * The registered sheet class: the core sheet with {@link filterInteractableSheetFields} applied.
 * Foundry builds the sheet's stored id from the class name, so it keeps the core class's name and a
 * world that chose this sheet as its default keeps it.
 */
export function createInteractableBehaviorConfigClass(CoreSheet) {
  return class RegionBehaviorConfig extends CoreSheet {
    _getFields() {
      const fieldsets = typeof super._getFields === 'function' ? super._getFields() : [];
      return filterInteractableSheetFields(fieldsets, this.document?._source?.system);
    }
  };
}

/** Hand an error to the injected reporter; a throwing reporter must not break the no-throw contract. */
function report(onError, error) {
  try {
    onError?.(error);
  } catch {
    // The reporter is a diagnostic only.
  }
}

/**
 * Register the core sheet for the subtype, with the registrar and document class injected so a
 * fake records the call. Defensive, idempotent and no-throw: registration is tracked by a private
 * marker on the registrar, because Foundry's `registerSheet` overwrites happily but re-running
 * `makeDefault` re-shuffles every sibling sheet's default flag. V14 also throws on a non-sheet
 * class, so any throw is caught to stay robust across versions.
 * The return is `true` only for a fresh registration. A thrown error and an API-shape refusal go to
 * the optional `onError(error)`; the already-registered marker never does, and a failed attempt
 * leaves no marker, so a retry reports again.
 */
export function assignInteractableConfigSheet({
  registrar,
  RegionBehavior,
  SheetClass,
  scope = 'fabricate',
  makeDefault = true,
  onError = null,
} = {}) {
  const refusal = [
    ['registrar.registerSheet', registrar?.registerSheet],
    ['RegionBehavior', RegionBehavior],
    ['SheetClass', SheetClass],
  ].find(([, value]) => typeof value !== 'function');
  if (refusal) {
    report(onError, new Error(`Sheet registration refused: ${refusal[0]} is not a function`));
    return false;
  }

  // Idempotent guard: avoid redundant `makeDefault` re-shuffle on repeat calls.
  const marker = '_fabricateInteractableConfigSheetRegistered';
  if (registrar[marker] === true) return false;

  try {
    registrar.registerSheet(RegionBehavior, scope, SheetClass, {
      types: [INTERACTABLE_BEHAVIOR_SUBTYPE],
      makeDefault: makeDefault === true,
      label: 'FABRICATE.Canvas.Interactable.Config.SheetLabel',
    });
  } catch (error) {
    // Defensive: a differing API shape, or a double-register race, must not throw into init.
    report(onError, error);
    return false;
  }

  try {
    Object.defineProperty(registrar, marker, { value: true, configurable: true });
  } catch {
    registrar[marker] = true;
  }
  return true;
}

/**
 * PURE. The owning `{ sceneId, regionId, behaviorId }` behind a linked visual, read from its
 * reverse flag with the Region-uuid lookup injected. Null when the document is not a Fabricate
 * visual or its region or behaviour no longer resolves.
 */
export function resolveInteractableConfigTarget(doc, { resolveRegion } = {}) {
  const ref = readLinkedVisualRef(doc);
  if (!ref) return null;
  if (typeof resolveRegion !== 'function') return null;
  const region = resolveRegion(ref.regionUuid);
  if (!region || !region.sceneId || !region.regionId) return null;
  return {
    sceneId: String(region.sceneId),
    regionId: String(region.regionId),
    behaviorId: String(ref.behaviorId),
  };
}

/**
 * PURE. Show the "Configure Fabricate Interactable" entry for a Tile: GM-only, and only when the
 * tile carries a well-formed reverse flag.
 */
export function shouldOfferInteractableConfigEntry(doc, { isGM } = {}) {
  if (isGM !== true) return false;
  return isInteractableVisual(doc);
}

export { INTERACTABLE_BEHAVIOR_SUBTYPE } from './interactableRegionFlags.js';
